// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
//! Why does this file exist? A chat model answers well only in the format it was trained on. The conversation is
//! rendered with the model's own chat template (the GGUF's tokenizer.chat_template), through llama.cpp's built-in
//! template engine, which reads Qwen3.5's as ChatML (it finds `<|im_start|>`); a model with no template, or one the
//! engine does not know, is rendered as ChatML. The rendered prompt ends by opening the assistant's turn, so the model
//! answers rather than continuing the user's words. The built-in engine has no thinking mode, so for a template that
//! has one (it writes `<think>`, as Qwen3.5's does, the test llama.cpp's own Qwen3.5 parser uses) the turn is opened
//! the way that template opens it: with the empty block `THINK_OFF` when the model is not asked to think (its
//! enable_thinking false), with `THINK_ON` when it is. The ChatML fallback, and a template without the tag, get none.
//! What breaks if it is removed? The model is given raw text and answers off format.

use llama_cpp_2::model::{LlamaChatMessage, LlamaChatTemplate, LlamaModel};

use crate::wire::Message;

/// How a template with a thinking mode opens the assistant's turn when the model is not to think: an empty block.
pub const THINK_OFF: &str = "<think>\n\n</think>\n\n";
/// How it opens the turn when the model is to think first: the block left open.
pub const THINK_ON: &str = "<think>\n";
/// ChatML's start of a turn, one special token in a model trained on it.
pub const TURN: &str = "<|im_start|>";
/// ChatML's opening of the assistant's turn, which a rendered prompt ends with (before any thinking block).
pub const ASSISTANT_TURN: &str = "<|im_start|>assistant\n";

/// Whether a chat template has a thinking mode: it writes `<think>`.
pub fn thinks(template: &str) -> bool {
    template.contains("<think>")
}

/// The rendered prompt with its assistant turn opened as a template with a thinking mode opens it: `THINK_ON` when
/// the model is asked to think, else `THINK_OFF`; unchanged for a template without one.
pub fn open_turn(rendered: String, thinks: bool, think: bool) -> String {
    match (thinks, think) {
        (false, _) => rendered,
        (true, true) => rendered + THINK_ON,
        (true, false) => rendered + THINK_OFF,
    }
}

/// Whether a prompt rendered here left a thinking block open, so the model's first words are its thinking.
pub fn opens_thinking(prompt: &str) -> bool {
    prompt.ends_with(THINK_ON)
}

/// The conversation as the model's prompt; `think` asks a model with a thinking mode to think before it answers.
pub fn render(model: &LlamaModel, messages: &[Message], think: bool) -> Result<String, String> {
    let chat = messages
        .iter()
        .map(|m| LlamaChatMessage::new(m.role.as_str().to_string(), m.content.clone()))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|_| "a message holds a NUL character, which the model cannot read".to_string())?;
    // The model's own template first; one llama.cpp's engine does not know falls back to ChatML too.
    if let Ok(own) = model.chat_template(None) {
        if let Ok(prompt) = model.apply_chat_template(&own, &chat, true) {
            return Ok(open_turn(prompt, own.to_str().is_ok_and(thinks), think));
        }
    }
    let chatml = LlamaChatTemplate::new("chatml").map_err(|_| "the ChatML template could not be named".to_string())?;
    model
        .apply_chat_template(&chatml, &chat, true)
        .map_err(|e| format!("the conversation could not be put in the model's format ({e})"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The generation prompt of a template with a thinking mode, as Qwen3-style Jinja sources write it.
    const THINKING: &str = "{%- if add_generation_prompt %}{{- '<|im_start|>assistant\\n' }}{%- if enable_thinking is defined and \
                            enable_thinking is false %}{{- '<think>\\n\\n</think>\\n\\n' }}{%- else %}{{- '<think>\\n' }}{%- endif %}{%- endif %}";
    /// tools/browser/tinyGguf.mjs CHAT_TEMPLATE, the tiny model's.
    const TINY: &str = "{% for message in messages %}{{ '<|im_start|>' + message['role'] + '\\n' + message['content'] + '<|im_end|>' + '\\n' }}\
                        {% endfor %}{% if add_generation_prompt %}{{ '<|im_start|>assistant\\n' }}{% endif %}";
    /// A Qwen2.5-style template's ending: ChatML with no thinking mode.
    const QWEN25: &str = "{%- if add_generation_prompt %}\n    {{- '<|im_start|>assistant\\n' }}\n{%- endif %}\n";
    const CHATML: &str = "<|im_start|>system\nBe brief.<|im_end|>\n<|im_start|>user\nHi.<|im_end|>\n<|im_start|>assistant\n";

    #[test]
    fn a_template_has_a_thinking_mode_when_it_writes_the_think_tag() {
        assert!(thinks(THINKING));
        assert!(!thinks(TINY));
        assert!(!thinks(QWEN25));
        assert!(!thinks(""));
    }

    #[test]
    fn the_assistant_turn_is_opened_as_a_thinking_template_opens_it() {
        assert_eq!(THINK_OFF, "<think>\n\n</think>\n\n");
        assert_eq!(THINK_ON, "<think>\n");
        let off = open_turn(CHATML.to_string(), true, false);
        assert!(off.ends_with("<|im_start|>assistant\n<think>\n\n</think>\n\n"), "{off:?}");
        assert_eq!(off.strip_suffix(THINK_OFF), Some(CHATML));
        let on = open_turn(CHATML.to_string(), true, true);
        assert!(on.ends_with("<|im_start|>assistant\n<think>\n"), "{on:?}");
        assert_eq!(on.strip_suffix(THINK_ON), Some(CHATML));
        // A template without a thinking mode is rendered as it is, whatever is asked.
        assert_eq!(open_turn(CHATML.to_string(), false, false), CHATML);
        assert_eq!(open_turn(CHATML.to_string(), false, true), CHATML);
        // Only an open block starts the answer inside one.
        assert!(opens_thinking(&on));
        assert!(!opens_thinking(&off));
        assert!(!opens_thinking(CHATML));
        assert!(CHATML.ends_with(ASSISTANT_TURN) && ASSISTANT_TURN.starts_with(TURN));
    }
}
