// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
//! Why does this file exist? The tiny model proves the plumbing but has no special tokens, no attention and a
//! one-byte vocabulary. These tests run the real model the phones carry (the site's Qwen3.5 0.8B, Q4_K_M, the model
//! ladder's q0.8b: REAL_GGUF names it) on the processor: llama.cpp's hybrid qwen35 architecture (a running state in
//! three layers of four), its turn and think markers read as one token each, its template rendered as ChatML with its
//! thinking block closed exactly as the GGUF's own template source writes it (and left open when asked), its
//! quantized kernels answering and ending their turn by themselves with no thinking and no think tag in the text, an
//! answer asked to think showing no think tag and no turn marker and coming to its words (its thinking closed by the
//! runner at half the cap when the model does not close it) and ending at the cap or by itself with a short text
//! (a loose bound on its length), and the context kept from the last answer exactly up to the snapshot of its running
//! state taken as the assistant's turn opened (counted as the runner counts tokens; llama.cpp cannot cut that state
//! where two prompts part), giving the same greedy text as reading everything again. They are ignored by a plain
//! `cargo test` (the file is 0.58 GB); the native-llm workflow runs
//! them with `-- --ignored` on each runner it has. How a Jinja literal is looked for is tested on its own, with no
//! model.
//! What breaks if it is removed? Nothing checks that a real model answers through the runner.

mod common;

use std::path::PathBuf;
use std::time::Instant;

use common::*;
use crimson_noir_llm::text::THINK_TAGS;
use crimson_noir_llm::{backend, half_the_threads, template, Engine, Gpu, Plan, Reason, Role, Sampling, Source};
use llama_cpp_2::model::params::{LlamaModelParams, LlamaSplitMode};
use llama_cpp_2::model::LlamaModel;

/// The file the site serves and the phones carry (SITE_MODEL's name).
const SITE_FILE: &str = "Qwen_Qwen3.5-0.8B-Q4_K_M.gguf";

fn real() -> PathBuf {
    let path = std::env::var_os("REAL_GGUF").map(PathBuf::from).unwrap_or_default();
    assert!(path.is_file(), "REAL_GGUF must name the site's model ({SITE_FILE})");
    assert_eq!(path.file_name().and_then(|n| n.to_str()), Some(SITE_FILE), "REAL_GGUF names the site's file");
    path
}

/// Whether a Jinja template's source writes `text` as the end of a string literal, its newlines escaped (`\n`) as
/// Jinja sources write them.
fn ends_a_jinja_string(source: &str, text: &str) -> bool {
    let escaped = text.replace('\n', "\\n");
    ["'", "\""].iter().any(|quote| source.contains(&format!("{escaped}{quote}")))
}

/// No think tag in an answer's text.
fn no_think_tag(text: &str) -> bool {
    THINK_TAGS.iter().all(|tag| !text.contains(tag))
}

fn phone_plan() -> Plan {
    Plan { n_ctx: 4096, n_batch: 256, threads: half_the_threads(4), gpu: Gpu::Off, max_tokens: 512, sampling: Sampling::Greedy }
}

#[test]
fn a_jinja_literal_is_found_as_its_source_writes_it() {
    let source = concat!(
        r"{{- '<|im_start|>assistant\n' }}{%- if enable_thinking is defined and enable_thinking is false %}",
        r#"{{- '<think>\n\n</think>\n\n' }}{%- else %}{{- "<think>\n" }}"#
    );
    assert!(ends_a_jinja_string(source, template::THINK_OFF));
    assert!(ends_a_jinja_string(source, template::THINK_ON));
    assert!(ends_a_jinja_string(source, template::ASSISTANT_TURN));
    // Followed by more of the string, or with real newlines, it is not that literal.
    assert!(!ends_a_jinja_string(r"{{- '<think>\n\nx' }}", template::THINK_ON));
    assert!(!ends_a_jinja_string("{{- '<think>\n\n</think>\n\n' }}", template::THINK_OFF));
    assert!(no_think_tag("Yes.") && !no_think_tag("<think>") && !no_think_tag("a</think>b"));
}

#[test]
#[ignore = "needs REAL_GGUF: the site's Qwen3.5 0.8B, 0.58 GB"]
fn real_model_is_hybrid_reads_its_turn_and_think_markers_as_single_tokens_and_closes_its_thinking() {
    let params = LlamaModelParams::default().with_n_gpu_layers(0).with_split_mode(LlamaSplitMode::None).with_main_gpu(-1);
    let model = LlamaModel::load_from_file(backend().unwrap(), real(), &params).unwrap();
    let arch = model.meta_val_str("general.architecture").unwrap();
    println!(
        "real model: {arch}, hybrid {}, recurrent {}, trained context {}, vocabulary {}",
        model.is_hybrid(),
        model.is_recurrent(),
        model.n_ctx_train(),
        model.n_vocab()
    );
    assert_eq!(arch, "qwen35", "llama.cpp's Qwen3.5 architecture");
    assert!(model.is_hybrid(), "a running state beside the attention cache: the kept context goes through snapshots");
    let vocab = model.vocab();
    for marker in ["<|im_start|>", "<|im_end|>"] {
        assert_eq!(vocab.tokenize(marker.as_bytes(), false, true).len(), 1, "{marker} is one special token");
        assert!(vocab.tokenize(marker.as_bytes(), false, false).len() > 1, "{marker} as plain text is several");
    }
    // One token each, whatever their type (a CONTROL tag is spelled out for the filters; printed for the record).
    for tag in THINK_TAGS {
        let tokens = vocab.tokenize(tag.as_bytes(), false, true);
        assert_eq!(tokens.len(), 1, "{tag} is one token: {tokens:?}");
        println!("{tag}: token {}, control {}, end of turn {}", tokens[0], vocab.is_control(tokens[0]), vocab.is_eog(tokens[0]));
        assert!(!vocab.is_eog(tokens[0]), "{tag} does not end a turn");
    }
    // The GGUF's own template holds the thinking block's two forms exactly as the runner writes them, and the switch.
    let source = model.chat_template(None).unwrap().to_string().unwrap();
    let thinking: Vec<String> = source.lines().filter(|l| l.contains("think")).map(|l| l.chars().take(300).collect()).collect();
    for (name, form) in [("THINK_OFF", template::THINK_OFF), ("THINK_ON", template::THINK_ON)] {
        assert!(
            ends_a_jinja_string(&source, form),
            "the template writes {name} {form:?}; its lines on thinking:\n{}",
            thinking.join("\n")
        );
    }
    assert!(source.contains("enable_thinking"), "the template's switch; its lines on thinking:\n{}", thinking.join("\n"));
    assert!(template::thinks(&source));
    let chat = [msg(Role::System, "Be brief."), msg(Role::User, "Hi.")];
    let rendered = template::render(&model, &chat, false).unwrap();
    assert_eq!(
        rendered,
        "<|im_start|>system\nBe brief.<|im_end|>\n<|im_start|>user\nHi.<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"
    );
    assert!(rendered.ends_with(template::THINK_OFF));
    let asked = template::render(&model, &chat, true).unwrap();
    assert_eq!(asked, format!("{}{}", rendered.strip_suffix(template::THINK_OFF).unwrap(), template::THINK_ON));
    assert!(asked.ends_with("<|im_start|>assistant\n<think>\n"));
}

#[test]
#[ignore = "needs REAL_GGUF: the site's Qwen3.5 0.8B, 0.58 GB"]
fn real_model_answers_and_ends_its_turn_by_itself() {
    let path = real();
    let engine = Engine::start(pin_of(&path), Source::Path(path), phone_plan(), scratch("real"));
    let messages = vec![
        msg(Role::System, "You answer with one word."),
        msg(Role::User, "Is water wet? Answer yes or no."),
    ];
    let t0 = Instant::now();
    let (events, answer) = ask(&engine, req(1, messages, 64));
    let done = answer.unwrap();
    let text = text_of(&events);
    println!(
        "real model: {:?} in {} tokens ({} of prompt, {} ms reading, {} ms answering, {:.1} tokens/s, {} threads), {:?} all told",
        text,
        done.tokens,
        done.prompt_tokens,
        done.prefill_ms,
        done.gen_ms,
        f64::from(done.tokens) * 1000.0 / done.gen_ms.max(1) as f64,
        done.threads,
        t0.elapsed()
    );
    assert_eq!(done.reason, Reason::Eog, "the model ends its own turn: {text:?}");
    assert!(!text.trim().is_empty() && text.len() < 200, "{text:?}");
    assert!(!text.contains("<|im"), "no turn marker reaches the page: {text:?}");
    assert!(no_think_tag(&text), "no thinking or think tag reaches the page: {text:?}");
    assert!(done.prompt_tokens < 40, "the prompt's markers are single tokens: {done:?}");
}

#[test]
#[ignore = "needs REAL_GGUF: the site's Qwen3.5 0.8B, 0.58 GB"]
fn real_model_asked_to_think_shows_no_think_tag_or_turn_marker_and_comes_to_its_words_within_the_cap() {
    let path = real();
    let engine = Engine::start(pin_of(&path), Source::Path(path), phone_plan(), scratch("think"));
    let messages = vec![
        msg(Role::System, "You answer with one word."),
        msg(Role::User, "Is water wet? Answer yes or no."),
    ];
    let (events, answer) = ask(&engine, req_thinking(1, messages, 256));
    let done = answer.unwrap();
    let text = text_of(&events);
    println!("real model, asked to think: {text:?} after {} tokens in all ({} of prompt), {:?}", done.tokens, done.prompt_tokens, done.reason);
    assert!(no_think_tag(&text), "no thinking or think tag reaches the page: {text:?}");
    assert!(!text.contains("<|im"), "no turn marker reaches the page: {text:?}");
    // The thinking counts toward the cap, and the runner closes a block that reaches half of it (gen.rs
    // think_budget), so words come either way. An end of turn bounds them loosely, 300 bytes for an answer asked to
    // be one word: thinking that reached the page fails it only past that length.
    assert!(!text.trim().is_empty(), "words after the thinking, the block closed by the model or at its budget: {done:?}");
    match done.reason {
        Reason::Eog => assert!(text.len() < 300, "a short answer, {} bytes (a loose bound): {text:?}", text.len()),
        Reason::MaxTokens => assert_eq!(done.tokens, 256, "{done:?}"),
        other => panic!("it ends by itself or at the cap, not {other:?}: {done:?}"),
    }
}

#[test]
#[ignore = "needs REAL_GGUF: the site's Qwen3.5 0.8B, 0.58 GB"]
fn real_model_gives_the_same_greedy_answer_with_the_kept_context_as_without() {
    let path = real();
    // One token per decode in both engines. llama.cpp's CPU kernels for one token and for a batch round differently
    // (its server README: logits are not bit-for-bit identical across batch sizes), so only a wrong reuse can change
    // the text here.
    let plan = Plan { n_batch: 1, ..phone_plan() };
    let first = vec![msg(Role::System, "You are a helpful assistant."), msg(Role::User, "Name three colours.")];
    // Where the two snapshots of the first prompt fall, its tokens counted as gen.rs counts them (special tokens read
    // as such, a BOS only where the vocabulary asks for one): after the system turn, and after the assistant's
    // opening, which is the first prompt without its empty thinking block.
    let (system_turn, opened) = {
        let params = LlamaModelParams::default().with_n_gpu_layers(0).with_split_mode(LlamaSplitMode::None);
        let model = LlamaModel::load_from_file(backend().unwrap(), &path, &params.with_main_gpu(-1)).unwrap();
        let count = |text: &str| model.vocab().tokenize(text.as_bytes(), true, true).len() as u32;
        let prompt = template::render(&model, &first, false).unwrap();
        let system_turn = count("<|im_start|>system\nYou are a helpful assistant.<|im_end|>\n");
        (system_turn, count(prompt.strip_suffix(template::THINK_OFF).unwrap()))
    };
    let kept = Engine::start(pin_of(&path), Source::Path(path.clone()), plan, scratch("kept"));
    let (events, _) = ask(&kept, req(1, first.clone(), 24));
    let said = text_of(&events);
    assert!(no_think_tag(&said), "the first answer, which the history carries, holds no think tag: {said:?}");
    // The history carries it with no whitespace in front, so the newline that ends the assistant's opening stays a
    // token of its own (Qwen's pre-tokenizer joins it to any whitespace holding a newline at the start of what
    // follows).
    let mut second = first;
    second.push(msg(Role::Assistant, said.trim_start()));
    second.push(msg(Role::User, "Now name one animal."));
    let (with_events, with) = ask(&kept, req(2, second.clone(), 16));
    let with = with.unwrap();
    println!("kept context after {said:?}: {with:?}, the system turn {system_turn} tokens, the opening {opened}");
    // A hybrid model's running state cannot be cut where the two prompts part (the first held its empty thinking
    // block there), so what was kept came back through a snapshot: the one gen.rs takes as the assistant's turn
    // opens, not the one after the system turn.
    assert_eq!(
        with.reused, opened,
        "back to the snapshot after the assistant's opening, {opened} tokens in (the system turn's is {system_turn}): \
         {with:?}"
    );
    let fresh = Engine::start(pin_of(&path), Source::Path(path), plan, scratch("fresh"));
    let (fresh_events, fresh_done) = ask(&fresh, req(1, second, 16));
    assert_eq!(fresh_done.unwrap().reused, 0);
    assert_eq!(text_of(&with_events), text_of(&fresh_events), "the kept context changes nothing in the answer");
    assert!(no_think_tag(&text_of(&with_events)), "{with_events:?}");
}
