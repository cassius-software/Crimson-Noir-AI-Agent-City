// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
//! Why does this file exist? It is the shell's one answer when a web view asks whether a page may use something the
//! person has to allow (Tauri's permission request, which lib.rs hands here): the microphone, asked for by the app's
//! own window (the one src-tauri/tauri.conf.json labels `main`), is allowed; a microphone asked for by any other web
//! view is refused; every other kind (the camera, pointer lock, notifications, ...) is left to the web view's own
//! default: as before on Windows, Linux and Android; on macOS and iOS, where a web view with no answer said yes to
//! everything, that default is now WebKit's own prompt. Allowed here means the web view asks nobody else: WebView2
//! shows no prompt of its own naming a host the player never typed, and WebKitGTK no longer refuses the microphone
//! unasked.
//! The system's own question still comes first where the system has one (macOS and iOS read the sentence in
//! src-tauri/Info.plist, Android asks for RECORD_AUDIO at run time), so this answers for the web view, never for the
//! system. It reads the asking web view's label alone, never its address: on Android, Tauri's web view looks its
//! address up on the very thread that is asking, and would wait out a timeout first.
//! Nothing here knows Tauri, so the table is tried on its own (`rustc --edition 2021 --test` on this file, and
//! `cargo test` with the shell's other tests); lib.rs maps Tauri's kinds and answers onto these.
//! What breaks if it is removed? The Windows app shows the web view's own prompt for the microphone, the Linux app's
//! microphone is refused without a word, and a web view other than the app's window could ask for it.

/// The label of the app's one window (src-tauri/tauri.conf.json `app.windows[0].label`; desktopShell.test.ts holds
/// the two equal).
pub const MAIN: &str = "main";

/// What a web view asks for, as far as this answer tells kinds apart.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Microphone,
    /// Anything else: the camera, pointer lock, notifications, a kind Tauri adds later.
    Other,
}

/// The answer, as Tauri's three: allow it, refuse it, or leave it to the web view's own default.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Answer {
    Allow,
    Deny,
    Default,
}

/// The answer to `kind`, asked for by the web view labelled `label`.
pub fn answer(kind: Kind, label: &str) -> Answer {
    match kind {
        Kind::Microphone if label == MAIN => Answer::Allow,
        Kind::Microphone => Answer::Deny,
        Kind::Other => Answer::Default,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_main_window_may_use_the_microphone() {
        assert_eq!(answer(Kind::Microphone, "main"), Answer::Allow);
        assert_eq!(answer(Kind::Microphone, MAIN), Answer::Allow);
    }

    #[test]
    fn any_other_web_view_is_refused_the_microphone() {
        for label in ["", "Main", "main ", "main2", "popup", "settings"] {
            assert_eq!(answer(Kind::Microphone, label), Answer::Deny, "{label:?}");
        }
    }

    #[test]
    fn every_other_kind_keeps_the_web_view_default_whoever_asks() {
        for label in [MAIN, "", "popup"] {
            assert_eq!(answer(Kind::Other, label), Answer::Default, "{label:?}");
        }
    }
}
