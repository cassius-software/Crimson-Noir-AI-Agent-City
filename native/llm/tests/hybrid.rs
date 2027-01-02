// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
//! Why does this file exist? The site's and the desktop's models are Qwen3.5, which llama.cpp runs as its hybrid
//! qwen35 architecture: three layers in four keep a running state that llama.cpp cannot cut at any place, so the
//! runner keeps snapshots of it (src/gen.rs), and its think tags may be control tokens. The real files are tested in
//! CI only (tests/real.rs, tests/desktop.rs); these tests write a tiny qwen35 model of their own (4 layers, the last
//! with attention, 32 wide, f32, the tiny model's one-byte vocabulary plus `<|im_start|>`, `<|im_end|>`, `<think>` and
//! `</think>` as control tokens, a ChatML template with a thinking mode) and run it through the engine with any
//! `cargo test`: llama.cpp loads it as hybrid; the next question to the same system prompt reuses everything before
//! the user's turn, and a continuation everything before the closed thinking block, through a snapshot, each giving
//! the same greedy text as reading everything again; another system prompt is read again in full; and a model that
//! writes nothing but a control `<think>` shows nothing and is not ended by it. Its weights come from a fixed
//! pseudo-random sequence, with a slow decay in its recurrent layers, so its text depends on the whole prompt: when
//! this was written, a runner made to restore the earlier snapshot in place of the later one gave other text here, and
//! one that ended the turn at a control token failed the last test (both tried by hand, not kept as tests).
//! What breaks if it is removed? The snapshots and the think tags are checked only with the real models, in CI.

mod common;

use std::fs;
use std::path::PathBuf;

use common::*;
use crimson_noir_llm::{backend, template, think_budget, Engine, Gpu, Plan, Reason, Role, Sampling, Source, THINK_BUDGET_MESSAGE};
use llama_cpp_2::model::params::{LlamaModelParams, LlamaSplitMode};
use llama_cpp_2::model::LlamaModel;

const N_EMBD: u64 = 32;
const N_LAYER: u32 = 4;
const N_FF: u64 = 64;
const N_HEAD: u64 = 2;
const HEAD: u64 = 16;
/// The gated delta net's shape: a state of 16, two key heads and two value heads.
const D_STATE: u64 = 16;
const N_GROUP: u64 = 2;
const DT_RANK: u64 = 2;
const D_CONV: u64 = 4;
/// <unk>, <s>, </s>, the 256 bytes, then the four added tokens.
const SPECIALS: [&str; 4] = ["<|im_start|>", "<|im_end|>", "<think>", "</think>"];
const N_VOCAB: u64 = 3 + 256 + SPECIALS.len() as u64;
const THINK: u64 = 3 + 256 + 2;
const TEMPLATE: &str = "{% for message in messages %}{{ '<|im_start|>' + message['role'] + '\\n' + message['content'] + '<|im_end|>' + '\\n' }}\
                        {% endfor %}{% if add_generation_prompt %}{{ '<|im_start|>assistant\\n' }}{% if enable_thinking is defined and \
                        enable_thinking is false %}{{ '<think>\\n\\n</think>\\n\\n' }}{% else %}{{ '<think>\\n' }}{% endif %}{% endif %}";

/// A GGUF metadata value.
enum Kv {
    U32(u32),
    F32(f32),
    Bool(bool),
    Str(&'static str),
    I32s(Vec<i32>),
    F32s(Vec<f32>),
    Strs(Vec<String>),
}

fn string(out: &mut Vec<u8>, s: &str) {
    out.extend_from_slice(&(s.len() as u64).to_le_bytes());
    out.extend_from_slice(s.as_bytes());
}

/// A GGUF v3 file: its metadata, then its f32 tensors (name, shape with the fastest dimension first, values), each
/// aligned to 32 bytes.
fn gguf(kvs: &[(&str, Kv)], tensors: &[(String, Vec<u64>, Vec<f32>)]) -> Vec<u8> {
    let mut out = b"GGUF".to_vec();
    out.extend_from_slice(&3u32.to_le_bytes());
    out.extend_from_slice(&(tensors.len() as u64).to_le_bytes());
    out.extend_from_slice(&(kvs.len() as u64).to_le_bytes());
    for (key, value) in kvs {
        string(&mut out, key);
        let array = |out: &mut Vec<u8>, kind: u32, n: usize| {
            out.extend_from_slice(&9u32.to_le_bytes());
            out.extend_from_slice(&kind.to_le_bytes());
            out.extend_from_slice(&(n as u64).to_le_bytes());
        };
        match value {
            Kv::U32(v) => out.extend(4u32.to_le_bytes().iter().chain(&v.to_le_bytes())),
            Kv::F32(v) => out.extend(6u32.to_le_bytes().iter().chain(&v.to_le_bytes())),
            Kv::Bool(v) => out.extend(7u32.to_le_bytes().iter().chain(&[u8::from(*v)])),
            Kv::Str(v) => {
                out.extend_from_slice(&8u32.to_le_bytes());
                string(&mut out, v);
            }
            Kv::I32s(v) => {
                array(&mut out, 5, v.len());
                v.iter().for_each(|x| out.extend_from_slice(&x.to_le_bytes()));
            }
            Kv::F32s(v) => {
                array(&mut out, 6, v.len());
                v.iter().for_each(|x| out.extend_from_slice(&x.to_le_bytes()));
            }
            Kv::Strs(v) => {
                array(&mut out, 8, v.len());
                v.iter().for_each(|x| string(&mut out, x));
            }
        }
    }
    let pad = |n: usize| n.div_ceil(32) * 32;
    let mut offset = 0usize;
    for (name, shape, values) in tensors {
        assert_eq!(shape.iter().product::<u64>() as usize, values.len(), "{name}");
        string(&mut out, name);
        out.extend_from_slice(&(shape.len() as u32).to_le_bytes());
        shape.iter().for_each(|d| out.extend_from_slice(&d.to_le_bytes()));
        out.extend_from_slice(&0u32.to_le_bytes());
        out.extend_from_slice(&(offset as u64).to_le_bytes());
        offset += pad(values.len() * 4);
    }
    out.resize(pad(out.len()), 0);
    for (_, _, values) in tensors {
        let start = out.len();
        values.iter().for_each(|x| out.extend_from_slice(&x.to_le_bytes()));
        out.resize(start + pad(values.len() * 4), 0);
    }
    out
}

/// A fixed pseudo-random sequence in [-1, 1) (xorshift64*).
struct Noise(u64);

impl Noise {
    fn next(&mut self) -> f32 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        let x = self.0.wrapping_mul(0x2545_f491_4f6c_dd1d) >> 40;
        (x as f32 / (1u64 << 24) as f32) * 2.0 - 1.0
    }
}

/// The tiny qwen35 model. `thinker`: every block is zero and the embeddings are ones, so the output is the same at every
/// step, and only `<think>` scores; otherwise the weights are pseudo-random, and no special token and no NUL byte ever
/// scores (so the text never ends by itself and can always go back into a conversation).
fn tiny_qwen35(thinker: bool) -> Vec<u8> {
    let mut noise = Noise(0x5eed_cafe_f00d_1234);
    let mut tensors: Vec<(String, Vec<u64>, Vec<f32>)> = Vec::new();
    let mut add = |name: String, shape: Vec<u64>, fill: &mut dyn FnMut(usize) -> f32| {
        let n = shape.iter().product::<u64>() as usize;
        let values = (0..n).map(&mut *fill).collect();
        tensors.push((name, shape, values));
    };
    // A weight matrix [inputs, outputs]: pseudo-random, scaled by its inputs and `gain`, or zero for the thinker.
    type Add<'a> = dyn FnMut(String, Vec<u64>, &mut dyn FnMut(usize) -> f32) + 'a;
    let mut matrix = |name: String, inputs: u64, outputs: u64, gain: f32, add: &mut Add| {
        let scale = if thinker { 0.0 } else { gain / (inputs as f32).sqrt() };
        add(name, vec![inputs, outputs], &mut |_| noise.next() * scale);
    };
    let (key_dim, value_dim) = (D_STATE * N_GROUP, D_STATE * DT_RANK);
    let conv_dim = 2 * key_dim + value_dim;
    let mut embd = Noise(0x0123_4567_89ab_cdef);
    add("token_embd.weight".into(), vec![N_EMBD, N_VOCAB], &mut |_| if thinker { 1.0 } else { embd.next() });
    for il in 0..N_LAYER {
        let p = format!("blk.{il}.");
        add(format!("{p}attn_norm.weight"), vec![N_EMBD], &mut |_| 1.0);
        add(format!("{p}post_attention_norm.weight"), vec![N_EMBD], &mut |_| 1.0);
        if il + 1 == N_LAYER {
            matrix(format!("{p}attn_q.weight"), N_EMBD, HEAD * N_HEAD * 2, 1.0, &mut add);
            matrix(format!("{p}attn_k.weight"), N_EMBD, HEAD, 1.0, &mut add);
            matrix(format!("{p}attn_v.weight"), N_EMBD, HEAD, 1.0, &mut add);
            matrix(format!("{p}attn_output.weight"), HEAD * N_HEAD, N_EMBD, 1.0, &mut add);
            add(format!("{p}attn_q_norm.weight"), vec![HEAD], &mut |_| 1.0);
            add(format!("{p}attn_k_norm.weight"), vec![HEAD], &mut |_| 1.0);
        } else {
            matrix(format!("{p}attn_qkv.weight"), N_EMBD, conv_dim, 1.0, &mut add);
            matrix(format!("{p}attn_gate.weight"), N_EMBD, value_dim, 1.0, &mut add);
            matrix(format!("{p}ssm_conv1d.weight"), D_CONV, conv_dim, 1.0, &mut add);
            // A slow decay (softplus of about -3, times -0.01): the state remembers the whole prompt, so a wrong one
            // shows in the text.
            add(format!("{p}ssm_dt.bias"), vec![DT_RANK], &mut |_| -3.0);
            add(format!("{p}ssm_a"), vec![DT_RANK], &mut |i| -0.01 * (1 + i) as f32);
            matrix(format!("{p}ssm_beta.weight"), N_EMBD, DT_RANK, 1.0, &mut add);
            matrix(format!("{p}ssm_alpha.weight"), N_EMBD, DT_RANK, 1.0, &mut add);
            add(format!("{p}ssm_norm.weight"), vec![D_STATE], &mut |_| 1.0);
            matrix(format!("{p}ssm_out.weight"), value_dim, N_EMBD, 4.0, &mut add);
        }
        matrix(format!("{p}ffn_gate.weight"), N_EMBD, N_FF, 1.0, &mut add);
        matrix(format!("{p}ffn_up.weight"), N_EMBD, N_FF, 1.0, &mut add);
        matrix(format!("{p}ffn_down.weight"), N_FF, N_EMBD, 1.0, &mut add);
    }
    add("output_norm.weight".into(), vec![N_EMBD], &mut |_| 1.0);
    let mut out = Noise(0x0fed_cba9_8765_4321);
    add("output.weight".into(), vec![N_EMBD, N_VOCAB], &mut |i| {
        let token = i as u64 / N_EMBD;
        let byte = token.checked_sub(3).filter(|b| (1..256).contains(b));
        match (thinker, byte) {
            (true, _) => f32::from(token == THINK),
            (false, Some(_)) => out.next(),
            (false, None) => 0.0,
        }
    });
    let mut tokens = vec!["<unk>".to_string(), "<s>".to_string(), "</s>".to_string()];
    tokens.extend((0..256).map(|b| format!("<0x{b:02X}>")));
    tokens.extend(SPECIALS.iter().map(|s| s.to_string()));
    let mut types = vec![2, 3, 3];
    types.extend([6; 256]);
    types.extend([3; SPECIALS.len()]);
    let kvs = [
        ("general.architecture", Kv::Str("qwen35")),
        ("general.name", Kv::Str("tiny-qwen35")),
        ("general.file_type", Kv::U32(0)),
        ("general.alignment", Kv::U32(32)),
        ("qwen35.context_length", Kv::U32(4096)),
        ("qwen35.embedding_length", Kv::U32(N_EMBD as u32)),
        ("qwen35.block_count", Kv::U32(N_LAYER)),
        ("qwen35.feed_forward_length", Kv::U32(N_FF as u32)),
        ("qwen35.attention.head_count", Kv::U32(N_HEAD as u32)),
        ("qwen35.attention.head_count_kv", Kv::U32(1)),
        ("qwen35.attention.key_length", Kv::U32(HEAD as u32)),
        ("qwen35.attention.value_length", Kv::U32(HEAD as u32)),
        ("qwen35.attention.layer_norm_rms_epsilon", Kv::F32(1e-6)),
        ("qwen35.rope.dimension_count", Kv::U32(HEAD as u32)),
        ("qwen35.rope.freq_base", Kv::F32(10000.0)),
        ("qwen35.rope.dimension_sections", Kv::I32s(vec![3, 3, 2, 0])),
        ("qwen35.ssm.conv_kernel", Kv::U32(D_CONV as u32)),
        ("qwen35.ssm.inner_size", Kv::U32(value_dim as u32)),
        ("qwen35.ssm.state_size", Kv::U32(D_STATE as u32)),
        ("qwen35.ssm.time_step_rank", Kv::U32(DT_RANK as u32)),
        ("qwen35.ssm.group_count", Kv::U32(N_GROUP as u32)),
        ("qwen35.full_attention_interval", Kv::U32(4)),
        ("tokenizer.ggml.model", Kv::Str("llama")),
        ("tokenizer.ggml.tokens", Kv::Strs(tokens)),
        ("tokenizer.ggml.scores", Kv::F32s(vec![0.0; N_VOCAB as usize])),
        ("tokenizer.ggml.token_type", Kv::I32s(types)),
        ("tokenizer.ggml.unknown_token_id", Kv::U32(0)),
        ("tokenizer.ggml.bos_token_id", Kv::U32(1)),
        ("tokenizer.ggml.eos_token_id", Kv::U32(2)),
        ("tokenizer.ggml.add_bos_token", Kv::Bool(true)),
        ("tokenizer.ggml.add_eos_token", Kv::Bool(false)),
        ("tokenizer.chat_template", Kv::Str(TEMPLATE)),
    ];
    gguf(&kvs, &tensors)
}

/// The tiny qwen35 model written to a fresh folder.
fn write(name: &str, thinker: bool) -> PathBuf {
    let path = scratch(name).join(format!("{name}.gguf"));
    fs::write(&path, tiny_qwen35(thinker)).unwrap();
    path
}

/// One token per decode, greedy: two engines reading the same tokens compute the same numbers.
fn one_by_one() -> Plan {
    Plan { n_ctx: 1024, n_batch: 1, threads: 2, gpu: Gpu::Off, max_tokens: 64, sampling: Sampling::Greedy }
}

#[test]
fn a_tiny_qwen35_is_hybrid_its_think_tags_are_control_tokens_and_its_thinking_block_is_closed() {
    let params = LlamaModelParams::default().with_n_gpu_layers(0).with_split_mode(LlamaSplitMode::None).with_main_gpu(-1);
    let model = LlamaModel::load_from_file(backend().unwrap(), write("qwen35-load", false), &params).unwrap();
    assert_eq!(model.meta_val_str("general.architecture").unwrap(), "qwen35");
    assert!(model.is_hybrid() && !model.is_recurrent(), "llama.cpp's qwen35 is hybrid");
    let vocab = model.vocab();
    for tag in SPECIALS {
        let tokens = vocab.tokenize(tag.as_bytes(), false, true);
        assert_eq!(tokens.len(), 1, "{tag}");
        assert!(vocab.is_control(tokens[0]), "{tag} is a control token here");
    }
    let chat = [msg(Role::System, "Be brief."), msg(Role::User, "Hi.")];
    let chatml = "<|im_start|>system\nBe brief.<|im_end|>\n<|im_start|>user\nHi.<|im_end|>\n<|im_start|>assistant\n";
    assert_eq!(template::render(&model, &chat, false).unwrap(), format!("{chatml}{}", template::THINK_OFF));
    assert_eq!(template::render(&model, &chat, true).unwrap(), format!("{chatml}{}", template::THINK_ON));
}

#[test]
fn a_hybrid_models_kept_context_comes_back_through_a_snapshot_and_changes_nothing() {
    let path = write("qwen35-kept", false);
    // Where the snapshots fall, counted as the engine counts: the system turn after <s>, and the prompt up to its
    // thinking block.
    let params = LlamaModelParams::default().with_n_gpu_layers(0).with_split_mode(LlamaSplitMode::None).with_main_gpu(-1);
    let model = LlamaModel::load_from_file(backend().unwrap(), &path, &params).unwrap();
    let count = |text: &str| model.vocab().tokenize(text.as_bytes(), true, true).len() as u32;
    let opened = |messages: &[crimson_noir_llm::Message]| {
        let prompt = template::render(&model, messages, false).unwrap();
        count(prompt.strip_suffix(template::THINK_OFF).unwrap())
    };
    let system = msg(Role::System, "You are Sloane, a detective.");
    let system_turn = count("<|im_start|>system\nYou are Sloane, a detective.<|im_end|>\n");

    let kept = Engine::start(pin_of(&path), Source::Path(path.clone()), one_by_one(), scratch("qwen35-kept-engine"));
    let fresh = |messages: Vec<crimson_noir_llm::Message>| {
        let engine = Engine::start(pin_of(&path), Source::Path(path.clone()), one_by_one(), scratch("qwen35-fresh"));
        let (events, done) = ask(&engine, req(1, messages, 12));
        assert_eq!(done.unwrap().reused, 0);
        text_of(&events)
    };
    let first = vec![system.clone(), msg(Role::User, "Name three colours.")];
    let (events, done) = ask(&kept, req(1, first, 12));
    let done = done.unwrap();
    assert_eq!((done.reason, done.tokens, done.reused), (Reason::MaxTokens, 12, 0), "{done:?}");
    assert!(!text_of(&events).is_empty());

    // The page's next question to the same system prompt: everything before the user's turn, then the same text.
    let next = vec![system.clone(), msg(Role::User, "Now name one animal.")];
    let (events, done) = ask(&kept, req(2, next.clone(), 12));
    let said = text_of(&events);
    assert_eq!(done.unwrap().reused, system_turn, "back to the snapshot at the start of the user's turn");
    assert_eq!(said, fresh(next.clone()), "the kept context changes nothing in the answer");

    // Its continuation: everything up to where the assistant's turn opened (the first held its empty thinking block
    // there, the history holds the answer), then the same text.
    let mut more = next.clone();
    more.push(msg(Role::Assistant, &said));
    more.push(msg(Role::User, "And a bird?"));
    let (events, done) = ask(&kept, req(3, more.clone(), 12));
    let done = done.unwrap();
    assert_eq!(done.reused, opened(&next), "back to the snapshot after the assistant's opening: {done:?}");
    assert!(done.reused < done.prompt_tokens);
    assert_eq!(text_of(&events), fresh(more), "the kept context changes nothing in the answer");

    // Another system prompt shares no snapshot: the whole prompt is read again, and answers as a fresh engine does.
    let other = vec![msg(Role::System, "You are a clerk."), msg(Role::User, "Name three colours.")];
    let (events, done) = ask(&kept, req(4, other.clone(), 12));
    assert_eq!(done.unwrap().reused, 0);
    assert_eq!(text_of(&events), fresh(other));
}

#[test]
fn a_think_tag_that_is_a_control_token_never_ends_the_answer_and_never_reaches_the_page() {
    let path = write("qwen35-thinker", true);
    let engine = Engine::start(pin_of(&path), Source::Path(path), one_by_one(), scratch("qwen35-thinker-engine"));
    for think in [false, true] {
        let request = if think { req_thinking(1, chat(), 8) } else { req(1, chat(), 8) };
        let (events, done) = ask(&engine, request);
        let done = done.unwrap();
        // Eight `<think>` tokens: counted toward the cap, none an end of turn, none shown.
        assert_eq!((done.reason, done.tokens), (Reason::MaxTokens, 8), "think {think}: {done:?}");
        assert_eq!(text_of(&events), "", "think {think}");
    }
}

#[test]
fn an_answer_asked_to_think_has_its_block_closed_at_half_its_cap_and_comes_to_its_words() {
    // This model never writes the close tag itself (it writes byte tokens alone), so without the budget everything it
    // writes after the prompt's open block is thinking, and nothing reaches the page.
    let path = write("qwen35-budget", false);
    let plan = Plan { max_tokens: 256, ..one_by_one() };
    let engine = Engine::start(pin_of(&path), Source::Path(path), plan, scratch("qwen35-budget-engine"));
    assert_eq!((think_budget(256), think_budget(512), think_budget(1)), (128, 256, 0));
    let (events, done) = ask(&engine, req_thinking(1, chat(), 256));
    let done = done.unwrap();
    let text = text_of(&events);
    assert!(!text.is_empty(), "words after the block the runner closed: {done:?}");
    assert!(!text.contains("think>") && !text.contains(THINK_BUDGET_MESSAGE.trim()), "neither the close nor the runner's words show: {text:?}");
    assert!(done.tokens <= 256, "{done:?}");
    // Asked not to think, the same model shows its words from the first token, and the budget changes nothing.
    let (events, done) = ask(&engine, req(2, chat(), 16));
    assert_eq!(done.unwrap().tokens, 16);
    assert!(!text_of(&events).is_empty());
}
