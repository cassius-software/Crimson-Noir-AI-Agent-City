// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
//! Why does this file exist? It makes one answer on the model thread. The conversation is rendered with the model's
//! template (its thinking block closed unless the request asks it to think) and tokenized with its special tokens read
//! as such (so `<|im_start|>` is one token, not eleven letters). What the context still holds from the last answer is
//! kept: only the tokens after the common prefix are read, in chunks of the plan's batch, the stop flag read between
//! chunks. A recurrent or hybrid model (Qwen3.5: three layers in four keep a running state, not a cache llama.cpp can
//! cut at any place) keeps at most two snapshots of that state, taken while it reads a ChatML prompt at the start of
//! the final message's turn and just after the assistant's turn opens, and the next answer goes back to the latest
//! one its prompt still shares; without one, or on any failure, the whole prompt is read again. Then one token at a
//! time: sampled, ended at the model's end-of-turn (or any control token, which starts another turn, but a think tag,
//! which is the model's own text), passed through the text filters (`text`: no thinking and no think tag reach the
//! page) and streamed, decoded, and the stop flag read again. Thinking tokens count toward the caps like any other,
//! and a thinking block that reaches half the cap (`think_budget`) is closed by the runner: it writes
//! `THINK_BUDGET_MESSAGE` and the close tag into the answer as if the model had, so an answer asked to think always
//! comes to its words (Qwen3.5 0.8B thought through all 2,048 tokens of the page's cap in CI without an answer).
//! Once the stop flag is set nothing more is sent, not even the text the filters still hold. The context never holds
//! a token it was not given, so the next answer can trust what it keeps; a failed decode clears it.
//! What breaks if it is removed? The runner has no way to make an answer.

use std::collections::VecDeque;
use std::ops::Range;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use llama_cpp_2::context::LlamaContext;
use llama_cpp_2::llama_batch::LlamaBatch;
use llama_cpp_2::model::LlamaModel;
use llama_cpp_2::sampling::LlamaSampler;
use llama_cpp_2::token::LlamaToken;
use llama_cpp_2::{LlamaStateSeqFlags, SeqState};

use crate::engine::{untouched, Answer, Plan, Sampling, Sink};
use crate::template;
use crate::text::{AnswerText, Batcher, THINK_TAGS};
use crate::wire::{ErrorCode, GenDone, GenRequest, Reason, RunError, RunEvent};

pub(crate) struct State<'m> {
    model: &'m LlamaModel,
    ctx: LlamaContext<'m>,
    plan: Plan,
    /// The tokens the context holds for sequence 0, in order.
    cached: Vec<LlamaToken>,
    /// The think tags (`<think>`, `</think>`) that are one token each of this model's, looked up once.
    tags: Vec<LlamaToken>,
    /// For a recurrent or hybrid model only: ChatML's turn start and its opening of the assistant's turn as this
    /// model's tokens, which place its snapshots (`marks`); `None` for any other model, or one without them.
    chatml: Option<(LlamaToken, Vec<LlamaToken>)>,
    /// At most two snapshots of that model's running state, each at a mark of the last prompt read.
    snaps: Vec<Snap>,
}

/// What the runner writes into a thinking block that reached its budget, before the close tag: the page's runtime
/// writes the same words (src/09_Cognition/inPagePlan.ts THINK_BUDGET_MESSAGE; a test holds the two equal).
pub const THINK_BUDGET_MESSAGE: &str = "\n\nThat is enough thinking: time to answer.\n";

/// How many tokens one thinking block may take of an answer capped at `cap`: half, the rest left for the words (the
/// page's runtime has the same rule, src/09_Cognition/inPagePlan.ts thinkBudget).
pub fn think_budget(cap: u32) -> u32 {
    cap / 2
}

/// A recurrent or hybrid model's running state (its recurrent part alone: the attention cache stays in the context)
/// after it read the first `at` tokens of `cached`. src/09_Cognition/modelLadder.ts estimates it at 19 MiB for Qwen3.5
/// 0.8B and 2B.
struct Snap {
    at: usize,
    state: SeqState,
}

/// Where a recurrent or hybrid model's running state is kept while it reads `prompt`, counted in tokens read: at the
/// start of the final message's turn (the last `turn` before the last `opener`), which the next answer to the same
/// system prompt goes back to, and just after that `opener` (before any thinking block), which a continuation of
/// this conversation goes back to. In order, never 0; none without the opener.
pub(crate) fn marks<T: PartialEq>(prompt: &[T], turn: &T, opener: &[T]) -> Vec<usize> {
    if opener.is_empty() || opener.len() > prompt.len() {
        return Vec::new();
    }
    let Some(open) = (0..=prompt.len() - opener.len()).rev().find(|&i| prompt[i..].starts_with(opener)) else {
        return Vec::new();
    };
    let mut at: Vec<usize> = prompt[..open].iter().rposition(|t| t == turn).into_iter().collect();
    at.push(open + opener.len());
    at.retain(|&p| p > 0);
    at
}

/// The pieces the prompt's tokens `from..to` are read in: at most `n_batch` each (at least one), cut at every mark
/// between, so the running state can be kept there.
pub(crate) fn chunks(from: usize, to: usize, n_batch: usize, marks: &[usize]) -> Vec<Range<usize>> {
    let n_batch = n_batch.max(1);
    let mut out = Vec::new();
    let mut at = from;
    while at < to {
        let mut end = (at + n_batch).min(to);
        if let Some(&m) = marks.iter().filter(|&&m| m > at && m < end).min() {
            end = m;
        }
        out.push(at..end);
        at = end;
    }
    out
}

/// Of the places snapshots were taken, the latest at or before `keep`: where the context can go back to.
pub(crate) fn back_to(places: &[usize], keep: usize) -> Option<usize> {
    places.iter().copied().filter(|&at| at <= keep).max()
}

fn sampler(sampling: Sampling) -> LlamaSampler {
    match sampling {
        Sampling::Greedy => LlamaSampler::greedy(),
        Sampling::Chat { seed } => {
            let seed = seed.unwrap_or_else(|| {
                SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.subsec_nanos() ^ (d.as_secs() as u32)).unwrap_or(0x5eed)
            });
            LlamaSampler::chain_simple([
                LlamaSampler::top_k(40),
                LlamaSampler::top_p(0.95, 1),
                LlamaSampler::min_p(0.05, 1),
                LlamaSampler::temp(0.8),
                LlamaSampler::dist(seed),
            ])
        }
    }
}

fn model_error(what: &str, e: impl std::fmt::Display) -> RunError {
    RunError::new(ErrorCode::Model, format!("the model failed {what} ({e})"))
}

impl<'m> State<'m> {
    pub(crate) fn new(model: &'m LlamaModel, ctx: LlamaContext<'m>, plan: Plan) -> State<'m> {
        let vocab = model.vocab();
        let one = |text: &str| match vocab.tokenize(text.as_bytes(), false, true).as_slice() {
            [token] => Some(*token),
            _ => None,
        };
        let tags = THINK_TAGS.iter().filter_map(|tag| one(tag)).collect();
        let chatml = if model.is_hybrid() || model.is_recurrent() {
            one(template::TURN).and_then(|turn| {
                let opener = vocab.tokenize(template::ASSISTANT_TURN.as_bytes(), false, true);
                (opener.first() == Some(&turn)).then_some((turn, opener))
            })
        } else {
            None
        };
        State { model, ctx, plan, cached: Vec::new(), tags, chatml, snaps: Vec::new() }
    }

    /// Forgets the context after a failure, so the next answer reads its whole prompt again.
    fn reset(&mut self) {
        self.ctx.clear_kv_cache();
        self.cached.clear();
        self.snaps.clear();
    }

    /// The context holds its first `n` tokens alone now; snapshots past them are dropped.
    fn kept(&mut self, n: usize) {
        self.cached.truncate(n);
        self.snaps.retain(|s| s.at <= n);
    }

    /// Forgets what the context holds past its first `keep` tokens, and answers how many it kept. A recurrent or
    /// hybrid memory cannot cut its running state at any place (llama.cpp refuses and leaves it as it was), so that
    /// state goes back to the latest snapshot at or before `keep` and the attention cache is cut there; with none, or
    /// on any failure, the whole context is forgotten.
    fn cut(&mut self, keep: usize) -> usize {
        if let Ok(true) = self.ctx.clear_kv_cache_seq(Some(0), Some(keep as u32), None) {
            self.kept(keep);
            return keep;
        }
        let places: Vec<usize> = self.snaps.iter().map(|s| s.at).collect();
        if let Some(at) = back_to(&places, keep) {
            let restored = match self.snaps.iter().find(|s| s.at == at) {
                Some(snap) => self.ctx.state_seq_set(&snap.state, 0).is_ok(),
                None => false,
            };
            // The running state now ends at `at`, so llama.cpp can cut there.
            if restored && matches!(self.ctx.clear_kv_cache_seq(Some(0), Some(at as u32), None), Ok(true)) {
                self.kept(at);
                return at;
            }
        }
        self.reset();
        0
    }

    pub(crate) fn answer(&mut self, req: &GenRequest, sink: &mut Sink, stop: &AtomicBool) -> Answer {
        let t0 = Instant::now();
        let model = self.model;
        let prompt = template::render(model, &req.messages, req.think).map_err(|m| RunError::new(ErrorCode::Model, m))?;
        let vocab = model.vocab();
        let tokens = vocab.tokenize(prompt.as_bytes(), true, true);
        let n_ctx = self.plan.n_ctx as usize;
        if tokens.is_empty() {
            return Err(RunError::new(ErrorCode::Model, "the conversation is empty"));
        }
        if tokens.len() >= n_ctx {
            return Err(RunError::new(
                ErrorCode::Model,
                format!("the conversation is {} tokens, more than the {} the model can hold", tokens.len(), n_ctx),
            ));
        }
        let total = u32::try_from(tokens.len()).unwrap_or(u32::MAX);

        // Keep what the context already holds of this prompt (never all of it: the last token is read for its logits).
        let mut common = self.cached.iter().zip(&tokens).take_while(|(a, b)| a == b).count().min(tokens.len() - 1);
        if common < self.cached.len() {
            common = self.cut(common);
        }
        let reused = common as u32;
        // Where a recurrent or hybrid model's state is kept while this prompt is read: only snapshots at those places
        // stay, the ones already held among them and the ones taken below.
        let marks = self.chatml.as_ref().map(|(turn, opener)| marks(&tokens, turn, opener)).unwrap_or_default();
        self.snaps.retain(|s| s.at <= common && marks.contains(&s.at));
        let n_batch = self.plan.n_batch.max(1) as usize;
        // A stopped job is told nothing more: not how far the prompt is read, and not the text held back below.
        let mut read = |done: usize, alive: &mut bool| {
            if *alive && !stop.load(Ordering::Relaxed) {
                *alive = sink(RunEvent::Read { done: u32::try_from(done).unwrap_or(u32::MAX), total });
            }
        };
        let mut alive = true;
        read(common, &mut alive);
        let mut batch = LlamaBatch::new(n_batch, 1);
        for chunk in chunks(common, tokens.len(), n_batch, &marks) {
            if stop.load(Ordering::Relaxed) || !alive {
                return Ok(self.done(req.id, Reason::Stopped, 0, total, reused, t0, None));
            }
            batch.clear();
            for at in chunk.clone() {
                if let Err(e) = batch.add(tokens[at], at as i32, &[0], at == tokens.len() - 1) {
                    self.reset();
                    return Err(model_error("to read the prompt", e));
                }
            }
            if let Err(e) = self.ctx.decode(&mut batch) {
                self.reset();
                return Err(model_error("to read the prompt", e));
            }
            self.cached.extend_from_slice(&tokens[chunk.clone()]);
            read(chunk.end, &mut alive);
            if marks.contains(&chunk.end) {
                // A snapshot that cannot be taken only means a longer read next time.
                if let Ok(state) = self.ctx.state_seq_get(0, LlamaStateSeqFlags::PARTIAL_ONLY) {
                    self.snaps.push(Snap { at: chunk.end, state });
                }
            }
        }
        let t1 = Instant::now();

        let cap = match (req.max_tokens, self.plan.max_tokens) {
            (0, plan) => plan,
            (asked, plan) => asked.min(plan),
        };
        let mut sampler = sampler(self.plan.sampling);
        let (mut text, mut batcher) = (AnswerText::new(template::opens_thinking(&prompt)), Batcher::default());
        let mut one = LlamaBatch::new(1, 1);
        let mut made = 0u32;
        // The tokens of the current thinking block, and the close the runner is writing once it reached its budget.
        let (budget, mut thought, mut forced) = (think_budget(cap), 0u32, VecDeque::<LlamaToken>::new());
        let mut send = |piece: String, alive: &mut bool| {
            if !piece.is_empty() && *alive && !stop.load(Ordering::Relaxed) {
                *alive = sink(RunEvent::Text { text: piece });
            }
        };
        let reason = loop {
            if stop.load(Ordering::Relaxed) || !alive {
                break Reason::Stopped;
            }
            if made >= cap {
                break Reason::MaxTokens;
            }
            if self.cached.len() >= n_ctx {
                break Reason::Context;
            }
            // The last decode asked for logits on its last token only; -1 is that one. A close being written comes
            // first, told to the sampler as a token it took.
            let token = match forced.pop_front() {
                Some(token) => {
                    sampler.accept(token);
                    token
                }
                None => sampler.sample(&self.ctx, -1),
            };
            // A think tag is the model's own text even where its vocabulary marks it a control token: it is spelled out
            // for the filters, which drop it, and never ends the turn.
            let tag = self.tags.contains(&token);
            if vocab.is_eog(token) || (vocab.is_control(token) && !tag) {
                break Reason::Eog;
            }
            let (shown, marker) = text.push(&vocab.token_to_piece(token, tag, None));
            for piece in batcher.push(&shown, Instant::now()) {
                send(piece, &mut alive);
            }
            made += 1;
            if marker {
                break Reason::Eog;
            }
            thought = if text.thinking() { thought + 1 } else { 0 };
            if text.thinking() && thought >= budget && forced.is_empty() {
                let close = format!("{THINK_BUDGET_MESSAGE}{}\n\n", THINK_TAGS[1]);
                forced.extend(vocab.tokenize(close.as_bytes(), false, true));
            }
            one.clear();
            if let Err(e) = one.add(token, self.cached.len() as i32, &[0], true) {
                self.reset();
                return Err(model_error("to answer", e));
            }
            if let Err(e) = self.ctx.decode(&mut one) {
                self.reset();
                return Err(model_error("to answer", e));
            }
            self.cached.push(token);
        };
        for piece in batcher.push(&text.finish(), Instant::now()) {
            send(piece, &mut alive);
        }
        if let Some(piece) = batcher.finish() {
            send(piece, &mut alive);
        }
        Ok(self.done(req.id, reason, made, total, reused, t0, Some(t1)))
    }

    #[allow(clippy::too_many_arguments)]
    fn done(&self, id: u32, reason: Reason, tokens: u32, prompt_tokens: u32, reused: u32, t0: Instant, t1: Option<Instant>) -> GenDone {
        let now = Instant::now();
        let (prefill, gen) = match t1 {
            Some(t1) => (t1.duration_since(t0), now.duration_since(t1)),
            None => (now.duration_since(t0), Default::default()),
        };
        GenDone {
            tokens,
            prompt_tokens,
            reused,
            prefill_ms: prefill.as_millis() as u64,
            gen_ms: gen.as_millis() as u64,
            ..untouched(id, reason, &self.plan)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Tokens as numbers: 1 starts a turn, 2 ends one, 10 is a newline, 9 "assistant", 20 "system", 21 "user".
    const TURN: u32 = 1;
    const OPENER: [u32; 3] = [1, 9, 10];
    /// The empty thinking block, as four tokens.
    const OFF: [u32; 4] = [50, 10, 51, 10];
    const SYSTEM: [u32; 8] = [1, 20, 10, 30, 31, 32, 2, 10];

    fn turn(role: u32, text: &[u32]) -> Vec<u32> {
        [&[TURN, role, 10][..], text, &[2, 10]].concat()
    }

    fn prompt(messages: &[Vec<u32>]) -> Vec<u32> {
        [messages.concat(), OPENER.to_vec(), OFF.to_vec()].concat()
    }

    #[test]
    fn the_marks_are_the_final_messages_turn_and_the_assistants_opening() {
        let user = turn(21, &[40, 41]);
        let p = prompt(&[SYSTEM.to_vec(), user.clone()]);
        let open = SYSTEM.len() + user.len();
        assert_eq!(marks(&p, &TURN, &OPENER), vec![SYSTEM.len(), open + OPENER.len()]);
        // The last opener counts, not one inside the history.
        let history = [SYSTEM.to_vec(), user.clone(), turn(9, &[60]), turn(21, &[42])];
        let long = prompt(&history);
        let last = history.iter().map(Vec::len).sum::<usize>();
        assert_eq!(marks(&long, &TURN, &OPENER), vec![last - 6, last + OPENER.len()]);
        // A model without a thinking block: the prompt ends with the opener, the second mark is its end.
        let bare = [SYSTEM.to_vec(), user.clone(), OPENER.to_vec()].concat();
        assert_eq!(marks(&bare, &TURN, &OPENER), vec![SYSTEM.len(), bare.len()]);
        // No mark at 0 (a conversation with no system message), none without the opener.
        let alone = prompt(std::slice::from_ref(&user));
        assert_eq!(marks(&alone, &TURN, &OPENER), vec![user.len() + OPENER.len()]);
        assert_eq!(marks(&SYSTEM, &TURN, &OPENER), Vec::<usize>::new());
        assert_eq!(marks(&[1, 9], &TURN, &OPENER), Vec::<usize>::new());
        assert_eq!(marks(&p, &TURN, &[]), Vec::<usize>::new());
    }

    #[test]
    fn the_prompt_is_read_in_batches_cut_at_every_mark() {
        assert_eq!(chunks(0, 10, 4, &[]), vec![0..4, 4..8, 8..10]);
        assert_eq!(chunks(0, 10, 4, &[3, 6]), vec![0..3, 3..6, 6..10]);
        assert_eq!(chunks(5, 5, 4, &[5]), Vec::<Range<usize>>::new());
        assert_eq!(chunks(2, 5, 0, &[]), vec![2..3, 3..4, 4..5]);
        // Marks at the ends of the read, or outside it, cut nothing.
        assert_eq!(chunks(3, 9, 100, &[1, 3, 9, 12]), vec![3..9]);
        // Every batch size and mark: the pieces cover the read in order, none longer than the batch, each mark an end.
        for n_batch in 1..7 {
            for from in 0..6 {
                let marks = [2, 5, 8];
                let pieces = chunks(from, 12, n_batch, &marks);
                assert_eq!(pieces.first().map(|r| r.start), Some(from));
                assert_eq!(pieces.last().map(|r| r.end), Some(12));
                assert!(pieces.windows(2).all(|w| w[0].end == w[1].start));
                assert!(pieces.iter().all(|r| !r.is_empty() && r.len() <= n_batch));
                for m in marks.iter().filter(|&&m| m > from) {
                    assert!(pieces.iter().any(|r| r.end == *m), "{n_batch} {from} {pieces:?}");
                }
            }
        }
    }

    #[test]
    fn the_context_goes_back_to_the_latest_snapshot_it_still_shares() {
        assert_eq!(back_to(&[8, 19], 30), Some(19));
        assert_eq!(back_to(&[8, 19], 19), Some(19));
        assert_eq!(back_to(&[19, 8], 18), Some(8));
        assert_eq!(back_to(&[8, 19], 7), None);
        assert_eq!(back_to(&[], 7), None);
    }

    /// gen.rs's bookkeeping on a hybrid model, with llama.cpp's rule that its running state is cut only at 0: the
    /// tokens the context holds, the places of its snapshots, and an answer that reads `tokens` then makes `made`,
    /// answering how many tokens it reused.
    #[derive(Default)]
    struct Hybrid {
        cached: Vec<u32>,
        snaps: Vec<usize>,
    }

    impl Hybrid {
        fn answer(&mut self, tokens: &[u32], made: &[u32]) -> usize {
            let mut common = self.cached.iter().zip(tokens).take_while(|(a, b)| a == b).count().min(tokens.len() - 1);
            if common < self.cached.len() {
                common = if common == 0 { 0 } else { back_to(&self.snaps, common).unwrap_or(0) };
                self.cached.truncate(common);
                self.snaps.retain(|&s| s <= common);
            }
            let m = marks(tokens, &TURN, &OPENER);
            self.snaps.retain(|s| *s <= common && m.contains(s));
            for piece in chunks(common, tokens.len(), 4, &m) {
                self.cached.extend_from_slice(&tokens[piece.clone()]);
                if m.contains(&piece.end) {
                    self.snaps.push(piece.end);
                }
            }
            assert!(self.snaps.len() <= 2, "{:?}", self.snaps);
            assert_eq!(self.cached, tokens, "the context holds exactly the prompt");
            self.cached.extend_from_slice(made);
            common
        }
    }

    #[test]
    fn a_hybrid_model_rereads_only_the_new_question_or_the_continuation() {
        let mut ctx = Hybrid::default();
        let first = [SYSTEM.to_vec(), turn(21, &[40, 41])];
        assert_eq!(ctx.answer(&prompt(&first), &[70, 71]), 0);
        // The page's next question, with the same system prompt: everything before the user's turn is kept.
        let next = [SYSTEM.to_vec(), turn(21, &[42])];
        assert_eq!(ctx.answer(&prompt(&next), &[72, 73]), SYSTEM.len());
        // Its continuation: everything up to the assistant's opening, where the empty thinking block began.
        let mut more = next.to_vec();
        more.push(turn(9, &[72, 73]));
        more.push(turn(21, &[43]));
        let opened = next.iter().map(Vec::len).sum::<usize>() + OPENER.len();
        assert_eq!(ctx.answer(&prompt(&more), &[74]), opened);
        // Another system prompt shares no snapshot: everything is read again.
        let other = [[1, 20, 10, 33, 2, 10].to_vec(), turn(21, &[40])];
        assert_eq!(ctx.answer(&prompt(&other), &[]), 0);
        // The same prompt again keeps all but its last token, which is read for its logits: from its last snapshot.
        let again = prompt(&other);
        assert_eq!(ctx.answer(&again, &[]), again.len() - OFF.len());
    }
}
