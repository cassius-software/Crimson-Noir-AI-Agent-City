// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
//! Why does this file exist? A model writes tokens, and a token's bytes may end in the middle of a character, or spell
//! part of the template's own turn marker when the model writes it as text instead of as its special token, or be
//! the model's thinking (Qwen3.5 writes it between `<think>` and `</think>`), which is not its answer. Between the
//! model and the page the answer passes four small filters, each tested here without a model:
//! - `Utf8Hold` holds back the bytes of a character not yet complete, so the page only ever gets whole characters;
//! - `StopText` holds back a tail that could still become a turn marker (`<|im_end|>`, `<|im_start|>`), and ends the
//!   answer where one is spelled out, so a marker never reaches Sloane's card (inside a thinking block too);
//! - `ThinkText` drops a thinking block, its tags and the newlines after its close, and a stray tag, holding back a
//!   tail that could still become a tag, so no thinking and no think tag reach the card;
//! - `Batcher` gathers the pieces into text events of at most `TEXT_MAX` bytes, no more than one every `FLUSH_MS`
//!   (full pieces aside) while tokens come fast and each token at once when they come slower (there is no timer: held
//!   text goes out with the next token or at the end), so the page gets a steady stream without one message per token.
//!
//! `AnswerText` is the first three in that order, as an answer is made (`gen`).
//! What breaks if it is removed? Broken characters, stray turn markers, the model's thinking and a message per token
//! reach the page.

use std::time::{Duration, Instant};

use crate::wire::TEXT_MAX;

/// The least time between two text events, full `TEXT_MAX` pieces and the answer's last aside; text held meanwhile
/// goes out with the next token, or at the end.
pub const FLUSH_MS: u64 = 30;

/// The template's turn markers, which end an answer if the model spells one out as text.
pub const STOP_TEXT: [&str; 2] = ["<|im_end|>", "<|im_start|>"];

/// The tags around a thinking block, whether the model writes them as text or as their own tokens.
pub const THINK_TAGS: [&str; 2] = ["<think>", "</think>"];

/// How many bytes at the end of `held` could still become one of `markers`: the longest tail that is the start of
/// one (a whole marker is found before this is asked).
fn held_tail(held: &str, markers: &[&str]) -> usize {
    markers
        .iter()
        .map(|m| {
            (1..m.len().min(held.len() + 1))
                .rev()
                .find(|&n| held.is_char_boundary(held.len() - n) && m.starts_with(&held[held.len() - n..]))
                .unwrap_or(0)
        })
        .max()
        .unwrap_or(0)
}

/// Holds back an incomplete UTF-8 sequence at the end of what it was given; invalid bytes become U+FFFD.
#[derive(Default, Debug)]
pub struct Utf8Hold {
    held: Vec<u8>,
}

impl Utf8Hold {
    /// The whole characters now complete.
    pub fn push(&mut self, bytes: &[u8]) -> String {
        self.held.extend_from_slice(bytes);
        let mut out = String::new();
        loop {
            match std::str::from_utf8(&self.held) {
                Ok(s) => {
                    out.push_str(s);
                    self.held.clear();
                    return out;
                }
                Err(e) => {
                    let good = e.valid_up_to();
                    // The prefix up to `good` is valid UTF-8 by from_utf8's own word.
                    out.push_str(&String::from_utf8_lossy(&self.held[..good]));
                    match e.error_len() {
                        Some(bad) => {
                            out.push('\u{FFFD}');
                            self.held.drain(..good + bad);
                        }
                        None => {
                            // An incomplete character at the end: keep it for the next piece.
                            self.held.drain(..good);
                            return out;
                        }
                    }
                }
            }
        }
    }

    /// What is left at the end of the answer (an incomplete character becomes U+FFFD).
    pub fn finish(&mut self) -> String {
        let out = String::from_utf8_lossy(&self.held).into_owned();
        self.held.clear();
        out
    }
}

/// Ends the answer where the model spells out a turn marker, holding back any tail that could still become one.
#[derive(Default, Debug)]
pub struct StopText {
    held: String,
}

impl StopText {
    /// The text that is safe to show, and whether a marker was found (nothing after it is shown, nor the marker).
    pub fn push(&mut self, piece: &str) -> (String, bool) {
        self.held.push_str(piece);
        if let Some(at) = STOP_TEXT.iter().filter_map(|m| self.held.find(m)).min() {
            let out = self.held[..at].to_string();
            self.held.clear();
            return (out, true);
        }
        // The longest tail of what is held that is the start of a marker stays held.
        let cut = self.held.len() - held_tail(&self.held, &STOP_TEXT);
        let out = self.held[..cut].to_string();
        self.held.drain(..cut);
        (out, false)
    }

    /// What is held at the end of the answer: a tail that never became a marker is shown.
    pub fn finish(&mut self) -> String {
        std::mem::take(&mut self.held)
    }
}

/// Drops the model's thinking: everything from `<think>` to `</think>` and the newlines right after the close (the
/// official template trims them from an answer the same way), and a stray `</think>` with its newlines, holding back
/// a tail that could still become a tag.
#[derive(Default, Debug)]
pub struct ThinkText {
    /// Inside a thinking block: nothing is shown until its close.
    inside: bool,
    /// Just past a close: the newlines that follow it are dropped too.
    closed: bool,
    held: String,
}

impl ThinkText {
    /// For a prompt that left the block open (the model asked to think): the first words are thinking.
    pub fn inside() -> ThinkText {
        ThinkText { inside: true, ..ThinkText::default() }
    }

    /// The text that is safe to show.
    pub fn push(&mut self, piece: &str) -> String {
        self.held.push_str(piece);
        let mut out = String::new();
        loop {
            if self.closed {
                let newlines = self.held.len() - self.held.trim_start_matches('\n').len();
                self.held.drain(..newlines);
                if self.held.is_empty() {
                    return out;
                }
                self.closed = false;
            }
            let [open, close] = THINK_TAGS;
            if self.inside {
                if let Some(at) = self.held.find(close) {
                    self.held.drain(..at + close.len());
                    (self.inside, self.closed) = (false, true);
                    continue;
                }
                // Thinking is never shown: only a tail that could still become the close is kept.
                let cut = self.held.len() - held_tail(&self.held, &[close]);
                self.held.drain(..cut);
                return out;
            }
            let first = [open, close].into_iter().filter_map(|tag| self.held.find(tag).map(|at| (at, tag))).min();
            if let Some((at, tag)) = first {
                out.push_str(&self.held[..at]);
                self.held.drain(..at + tag.len());
                // An opening tag starts a block; a close with no block open is dropped like one that ends a block.
                if tag == open {
                    self.inside = true;
                } else {
                    self.closed = true;
                }
                continue;
            }
            let cut = self.held.len() - held_tail(&self.held, &THINK_TAGS);
            out.push_str(&self.held[..cut]);
            self.held.drain(..cut);
            return out;
        }
    }

    /// What is held at the end of the answer: a tail that never became a tag is shown; a block never closed is not.
    pub fn finish(&mut self) -> String {
        let held = std::mem::take(&mut self.held);
        if self.inside {
            String::new()
        } else {
            held
        }
    }
}

/// An answer's token bytes as the page may see them: whole characters (`Utf8Hold`), ended at a spelled-out turn
/// marker (`StopText`, which reads the thinking too, so a marker inside a block still ends the answer), and the
/// thinking dropped (`ThinkText`). Nothing is shown after a marker.
#[derive(Debug, Default)]
pub struct AnswerText {
    utf8: Utf8Hold,
    stop: StopText,
    think: ThinkText,
    ended: bool,
}

impl AnswerText {
    /// `inside`: the prompt left a thinking block open.
    pub fn new(inside: bool) -> AnswerText {
        AnswerText { think: if inside { ThinkText::inside() } else { ThinkText::default() }, ..AnswerText::default() }
    }

    /// The text now safe to show for one token's bytes, and whether a turn marker ended the answer there.
    pub fn push(&mut self, bytes: &[u8]) -> (String, bool) {
        if self.ended {
            return (String::new(), true);
        }
        let (text, marker) = self.stop.push(&self.utf8.push(bytes));
        self.ended = marker;
        let mut shown = self.think.push(&text);
        if marker {
            // What came before the marker is all there is: a tail the thinking filter held is shown now.
            shown += &self.think.finish();
        }
        (shown, marker)
    }

    /// Whether the answer is inside a thinking block now (the prompt's, or one the model opened).
    pub fn thinking(&self) -> bool {
        !self.ended && self.think.inside
    }

    /// What is left at the end of the answer.
    pub fn finish(&mut self) -> String {
        if self.ended {
            return String::new();
        }
        let (text, marker) = self.stop.push(&self.utf8.finish());
        let text = if marker { text } else { text + &self.stop.finish() };
        self.ended = true;
        self.think.push(&text) + &self.think.finish()
    }
}

/// Gathers text into events of at most `TEXT_MAX` bytes, cut on character boundaries.
#[derive(Debug)]
pub struct Batcher {
    buf: String,
    /// When the last event was sent; `None` before the first.
    last: Option<Instant>,
    flush: Duration,
}

impl Default for Batcher {
    fn default() -> Self {
        Batcher { buf: String::new(), last: None, flush: Duration::from_millis(FLUSH_MS) }
    }
}

impl Batcher {
    /// Adds text and answers the events due now: every full `TEXT_MAX` piece, and the rest when `FLUSH_MS` has passed
    /// since the last event (or none has been sent yet), so a slow token goes out as soon as it is made and fast ones
    /// are gathered.
    pub fn push(&mut self, text: &str, now: Instant) -> Vec<String> {
        self.buf.push_str(text);
        let mut out = Vec::new();
        while self.buf.len() >= TEXT_MAX {
            let mut cut = TEXT_MAX;
            while !self.buf.is_char_boundary(cut) {
                cut -= 1;
            }
            out.push(self.buf[..cut].to_string());
            self.buf.drain(..cut);
            self.last = Some(now);
        }
        if !self.buf.is_empty() && self.last.is_none_or(|last| now.duration_since(last) >= self.flush) {
            out.push(std::mem::take(&mut self.buf));
            self.last = Some(now);
        }
        out
    }

    /// Whatever is left, at the end of the answer.
    pub fn finish(&mut self) -> Option<String> {
        if self.buf.is_empty() {
            None
        } else {
            Some(std::mem::take(&mut self.buf))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utf8_hold_gives_whole_characters_only() {
        // "é" (2 bytes), "€" (3 bytes), "🙂" (4 bytes), split at every byte.
        let text = "aé€🙂z";
        let bytes = text.as_bytes();
        for cut_a in 0..bytes.len() {
            for cut_b in cut_a..bytes.len() {
                let mut h = Utf8Hold::default();
                let mut out = String::new();
                out += &h.push(&bytes[..cut_a]);
                out += &h.push(&bytes[cut_a..cut_b]);
                out += &h.push(&bytes[cut_b..]);
                out += &h.finish();
                assert_eq!(out, text, "cut at {cut_a} and {cut_b}");
            }
        }
    }

    #[test]
    fn utf8_hold_replaces_invalid_bytes_and_keeps_going() {
        let mut h = Utf8Hold::default();
        assert_eq!(h.push(b"a\xffb"), "a\u{FFFD}b");
        assert_eq!(h.push(b"\xe2\x82"), "");
        assert_eq!(h.finish(), "\u{FFFD}");
    }

    #[test]
    fn stop_text_ends_at_a_spelled_out_marker() {
        let mut s = StopText::default();
        let mut shown = String::new();
        let mut hit = false;
        for piece in ["Hello", " there", "<|im", "_e", "nd|>", "more"] {
            let (out, h) = s.push(piece);
            shown += &out;
            if h {
                hit = true;
                break;
            }
        }
        assert!(hit);
        assert_eq!(shown, "Hello there");
    }

    #[test]
    fn stop_text_shows_a_tail_that_never_became_a_marker() {
        let mut s = StopText::default();
        let (a, hit_a) = s.push("a <|i");
        assert_eq!((a.as_str(), hit_a), ("a ", false));
        let (b, hit_b) = s.push("s not");
        assert_eq!((b.as_str(), hit_b), ("<|is not", false));
        assert_eq!(s.push("<").0, "");
        assert_eq!(s.finish(), "<");
        // A marker in the middle of one piece ends the text there.
        let (c, hit_c) = StopText::default().push("yes<|im_start|>user");
        assert_eq!((c.as_str(), hit_c), ("yes", true));
    }

    /// What `ThinkText` shows of `text` given in three pieces, cut at `a` and `b`.
    fn think_shown(text: &str, a: usize, b: usize, inside: bool) -> String {
        let mut t = if inside { ThinkText::inside() } else { ThinkText::default() };
        t.push(&text[..a]) + &t.push(&text[a..b]) + &t.push(&text[b..]) + &t.finish()
    }

    /// Every way to give `text` in three pieces (cuts on character boundaries), with what `ThinkText` showed.
    fn think_every_split(text: &str, inside: bool) -> Vec<(usize, usize, String)> {
        let cuts: Vec<usize> = (0..=text.len()).filter(|&i| text.is_char_boundary(i)).collect();
        let mut out = Vec::new();
        for &a in &cuts {
            for &b in cuts.iter().filter(|&&b| b >= a) {
                out.push((a, b, think_shown(text, a, b, inside)));
            }
        }
        out
    }

    #[test]
    fn think_text_drops_an_empty_block_and_its_newlines_at_every_split() {
        for (a, b, shown) in think_every_split("<think>\n\n</think>\n\nYes", false) {
            assert_eq!(shown, "Yes", "cut at {a} and {b}");
        }
        // Text before the block is shown, the thinking and the newlines after its close are not.
        for (a, b, shown) in think_every_split("Hm <think>a plan…</think>\n\nok\n\nthen", false) {
            assert_eq!(shown, "Hm ok\n\nthen", "cut at {a} and {b}");
        }
    }

    #[test]
    fn think_text_started_inside_shows_only_what_follows_the_close_at_every_split() {
        for (a, b, shown) in think_every_split("reasoning…\n</think>\n\nAnswer", true) {
            assert_eq!(shown, "Answer", "cut at {a} and {b}");
        }
        // A block that never closes shows nothing, from the start or after an opening tag.
        for (a, b, shown) in think_every_split("still thinking… <|im", true) {
            assert_eq!(shown, "", "cut at {a} and {b}");
        }
        for (a, b, shown) in think_every_split("<think>\nstill thinking", false) {
            assert_eq!(shown, "", "cut at {a} and {b}");
        }
    }

    #[test]
    fn think_text_drops_a_stray_close_and_shows_a_tail_that_never_became_a_tag() {
        for (a, b, shown) in think_every_split("</think>\n\nYes", false) {
            assert_eq!(shown, "Yes", "cut at {a} and {b}");
        }
        for (a, b, shown) in think_every_split("Yes</think>\nno", false) {
            assert_eq!(shown, "Yesno", "cut at {a} and {b}");
        }
        let mut t = ThinkText::default();
        assert_eq!(t.push("a <thi"), "a ");
        assert_eq!(t.push("s"), "<this");
        assert_eq!(t.push(" </think"), " ");
        assert_eq!(t.push("er"), "</thinker");
        assert_eq!(t.push("<"), "");
        assert_eq!(t.finish(), "<");
        // Newlines not after a close are the answer's own.
        for (a, b, shown) in think_every_split("\n\nA <b> tag", false) {
            assert_eq!(shown, "\n\nA <b> tag", "cut at {a} and {b}");
        }
    }

    /// What the page is shown of `bytes` given in pieces cut at `cuts`, as gen.rs feeds `AnswerText` (it stops at a
    /// marker, then asks for what is left), and whether a marker ended it.
    fn answer_shown(bytes: &[u8], cuts: &[usize], inside: bool) -> (String, bool) {
        let mut a = AnswerText::new(inside);
        let mut shown = String::new();
        let mut at = 0;
        for &cut in cuts.iter().chain([bytes.len()].iter()) {
            let (s, marker) = a.push(&bytes[at..cut]);
            shown += &s;
            at = cut;
            if marker {
                let rest = a.finish();
                assert_eq!(rest, "", "nothing after a marker");
                return (shown, true);
            }
        }
        (shown + &a.finish(), false)
    }

    /// `answer_shown` for every way to cut `text`'s bytes in three pieces.
    fn answer_every_split(text: &str, inside: bool) -> Vec<(usize, usize, (String, bool))> {
        let bytes = text.as_bytes();
        let mut out = Vec::new();
        for a in 0..=bytes.len() {
            for b in a..=bytes.len() {
                out.push((a, b, answer_shown(bytes, &[a, b], inside)));
            }
        }
        out
    }

    #[test]
    fn answer_text_drops_the_thinking_and_ends_at_a_marker_at_every_byte_split() {
        let want = ("Yes, é".to_string(), true);
        for (a, b, got) in answer_every_split("<think>\nhmm…\n</think>\n\nYes, é<|im_end|>more", false) {
            assert_eq!(got, want, "cut at {a} and {b}");
        }
        for (a, b, got) in answer_every_split("why…</think>\n\nNo<|im_start|>user", true) {
            assert_eq!(got, ("No".to_string(), true), "cut at {a} and {b}");
        }
        // A marker spelled out inside the thinking still ends the answer, and shows nothing.
        for (a, b, got) in answer_every_split("<think>x<|im_end|>more", false) {
            assert_eq!(got, (String::new(), true), "cut at {a} and {b}");
        }
        // A tail the think filter held is shown when a marker or the end comes instead of a tag.
        for (a, b, got) in answer_every_split("a <thi<|im_end|>", false) {
            assert_eq!(got, ("a <thi".to_string(), true), "cut at {a} and {b}");
        }
        for (a, b, got) in answer_every_split("a <thi", false) {
            assert_eq!(got, ("a <thi".to_string(), false), "cut at {a} and {b}");
        }
        // Without think tags it is what Utf8Hold and StopText alone give.
        for (a, b, got) in answer_every_split("plain €<|im", false) {
            assert_eq!(got, ("plain €<|im".to_string(), false), "cut at {a} and {b}");
        }
    }

    #[test]
    fn answer_text_shows_nothing_after_a_marker() {
        let mut a = AnswerText::new(false);
        // The marker and a character cut after it in one token: the character is not shown, now or at the end.
        assert_eq!(a.push(b"ok<|im_end|>\xe2\x82"), ("ok".to_string(), true));
        assert_eq!(a.push(b"\xac more"), (String::new(), true));
        assert_eq!(a.finish(), "");
    }

    #[test]
    fn batcher_sends_a_slow_token_at_once() {
        let ms = Duration::from_millis;
        let t0 = Instant::now();
        let mut b = Batcher::default();
        // Nothing sent yet: the first text goes out at once, not with the next token.
        assert_eq!(b.push("Hello", t0), vec!["Hello".to_string()]);
        // Tokens slower than FLUSH_MS each go out in their own event; none waits for the next decode.
        for (i, t) in [",", " detective", "."].iter().enumerate() {
            assert_eq!(b.push(t, t0 + ms(200 * (i as u64 + 1))), vec![t.to_string()]);
        }
        assert_eq!(b.finish(), None);
    }

    #[test]
    fn batcher_sends_fast_tokens_at_most_one_event_per_flush_time() {
        let ms = Duration::from_millis;
        let t0 = Instant::now();
        let mut b = Batcher::default();
        assert_eq!(b.push("a", t0), vec!["a".to_string()]);
        // A token every 5 ms: held until FLUSH_MS has passed since the last event, then sent together.
        let mut events = Vec::new();
        for i in 1..=60u64 {
            for text in b.push("b", t0 + ms(5 * i)) {
                events.push((5 * i, text));
            }
        }
        assert!(events.windows(2).all(|w| w[1].0 - w[0].0 >= FLUSH_MS), "{events:?}");
        assert_eq!(events.first().map(|e| e.0), Some(FLUSH_MS));
        let sent: String = events.iter().map(|e| e.1.as_str()).collect::<String>() + &b.finish().unwrap_or_default();
        assert_eq!(sent, "b".repeat(60), "nothing lost or reordered");
        // An empty push sends what is held once it is due.
        assert!(b.push("c", t0 + ms(301)).is_empty());
        assert_eq!(b.push("", t0 + ms(301 + FLUSH_MS)), vec!["c".to_string()]);
    }

    #[test]
    fn batcher_cuts_full_pieces_on_character_boundaries_at_once() {
        let t0 = Instant::now();
        let mut b = Batcher::default();
        assert_eq!(b.push("x", t0), vec!["x".to_string()]);
        // 1 + 2 x TEXT_MAX bytes ("é" is 2): the first cut would fall inside an "é", so it comes one byte early.
        let big = format!("a{}", "é".repeat(TEXT_MAX));
        // Within FLUSH_MS of the last event, full pieces still go out at once; the short rest is held.
        let out = b.push(&big, t0);
        assert_eq!(out.iter().map(String::len).collect::<Vec<_>>(), vec![TEXT_MAX - 1, TEXT_MAX]);
        assert_eq!(b.finish(), Some("é".to_string()));
        assert_eq!(out.concat() + "é", big);
        assert_eq!(b.finish(), None);
    }
}
