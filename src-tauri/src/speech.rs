// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
//! Why does this file exist? Every app built with the speech pack carries it inside its own page folder (dist-app/:
//! the page, then speech/ with the pack's manifest, its four files and their licences; tools/web/speechPack.mjs app
//! writes it and src-tauri/tauri.speech.conf.json makes it the folder Tauri embeds). On Windows and Android the page is
//! served from http://tauri.localhost and fetches speech/ from its own origin like any site. On macOS, Linux and iOS it
//! is served from tauri://localhost, which the page's air gap does not fetch from (it admits its own origin only over
//! http or https), so the shell lends it one command instead: `app_speech_read` answers up to 4 MiB of one of the
//! pack's five files from an offset, as base64 text (the page's IPC answers arrive as text, as model.rs says). The page
//! names the file, and only the manifest and the pin's four are lent (speech_pack.rs FILES); nothing else of the page
//! folder and nothing of the disk. Each file is decoded once while the page reads it, not once a read
//! (speech_pack.rs). A build without the pack answers that it carries none: Tauri's resolver would answer a missing
//! file with the page itself, so only a file the app really holds is read.
//! The page reads it piece by piece (src/07_Execute_Actions/desktopShell.ts shellSpeechFetch) and checks each file's
//! size and SHA-256 against its pin as it does for the web copy's (src/09_Cognition/speechPack.ts). The command runs
//! off the main thread (`async`), so the window never waits on a decode.
//! UNCONFIRMED in a built app here: written from Tauri 2.12.3's sources (AssetResolver::get and iter); native-e2e.yml
//! builds it, lints it and reads the pack through it in the Linux app.
//! What breaks if it is removed? The macOS, Linux and iOS apps carry a speech pack their page cannot reach.

use base64::{engine::general_purpose::STANDARD, Engine as _};
use tauri::AppHandle;

use crate::model_file::MAX_READ;
use crate::speech_pack::{Pack, DIR};

/// The pack's decoded files, held between the page's reads (speech_pack.rs), one for the app; a read gives at most
/// what a read of the carried model gives.
static PACK: Pack = Pack::new(MAX_READ);

/// Up to `len` bytes (1 to 4 MiB) of `file` (the manifest or one of the pack's four) from `offset`, as base64 text;
/// empty text at its end.
#[tauri::command(async)]
pub fn app_speech_read(app: AppHandle, file: String, offset: u64, len: u64) -> Result<String, String> {
    let assets = app.asset_resolver();
    PACK.read(&file, offset, len, |name| {
        let key = format!("{DIR}{name}");
        // The resolver answers a file the page folder does not hold with index.html: only a file that is there is read.
        let embedded = format!("/{key}");
        if !assets.iter().any(|(k, _)| k == embedded.as_str()) {
            return None;
        }
        assets.get(key).map(|asset| asset.bytes)
    })
    .map(|bytes| STANDARD.encode(bytes))
}
