// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
//! Why does this file exist? It is the reading half of the speech pack every app carries (speech.rs lends it to the
//! page): which files the page may name (the pack's manifest and its four files, the page's own pin,
//! src/09_Cognition/speechPack.ts SPEECH_PACK; desktopShell.test.ts holds the two lists equal), one bounded read of one
//! of them, and the decoded copy of each file held between reads. The pack is part of the app's page folder (dist-app/,
//! which tools/web/speechPack.mjs app writes), which Tauri's build embeds in the binary with every file compressed, and
//! Tauri's asset resolver decodes a whole file each time it is asked for one. The page reads a file of 20 MB in pieces
//! of at most 4 MiB, so the first read of a file decodes it once, the reads after it take their piece from that copy,
//! and the read at its end lets the copy go (a file the page stops reading half way is held until a read reaches its
//! end). Nothing here knows Tauri, so it is tried on its own (`rustc --edition 2021 --test` on this file, and
//! `cargo test` with the shell's other tests); speech.rs hands it the resolver and turns the bytes into text.
//! What breaks if it is removed? The macOS, Linux and iOS apps carry a speech pack their page cannot reach (their page
//! is on tauri://localhost, which the page's air gap does not fetch from), or each read decodes the whole file again.

use std::sync::{Arc, Mutex};

/// The folder the pack lies in, inside the app's page folder (the page's SPEECH_DIR).
pub const DIR: &str = "speech/";

/// Every file a read may name: the manifest, then the pack's four files in the pin's order. Nothing else of the app's
/// page folder is lent this way (the page itself is not).
pub const FILES: [&str; 5] = [
    "manifest.json",
    "ort-wasm-simd-threaded.wasm",
    "encoder_model.onnx",
    "decoder_model_merged.onnx",
    "tokens.json",
];

/// The answer for a file the app does not carry: a build made without the speech pack (the page takes it for no pack
/// at all, src/07_Execute_Actions/desktopShell.ts shellSpeechFetch).
pub const NONE: &str = "this build of the app carries no speech pack";

/// The files decoded and not yet read to their end, each with its bytes.
type Held = Vec<(&'static str, Arc<Vec<u8>>)>;

/// The pack as the page reads it: the most one read gives, and the files held between reads.
pub struct Pack {
    max: u64,
    held: Mutex<Held>,
}

impl Pack {
    /// A pack whose reads give at most `max` bytes each, holding nothing yet.
    pub const fn new(max: u64) -> Self {
        Pack { max, held: Mutex::new(Vec::new()) }
    }

    /// Up to `len` bytes (1 to the most a read gives) of `file` from `offset`: fewer only where the file ends first,
    /// none at its end (which lets the held copy go), an error past it. `load` decodes the named file whole, or answers
    /// None where the app does not carry it; it is asked once for a file until a read reaches that file's end, and
    /// while it decodes the other reads wait, so two reads of one file never decode it twice. Every error is a plain
    /// sentence.
    pub fn read(
        &self,
        file: &str,
        offset: u64,
        len: u64,
        load: impl FnOnce(&'static str) -> Option<Vec<u8>>,
    ) -> Result<Vec<u8>, String> {
        let name = FILES
            .iter()
            .copied()
            .find(|f| *f == file)
            .ok_or_else(|| format!("the app's speech pack has no file named {file:?}"))?;
        if len == 0 || len > self.max {
            return Err(format!("a read of the app's speech pack takes 1 to {} bytes, not {len}", self.max));
        }
        let bytes = {
            let mut held = self.held.lock().unwrap_or_else(|e| e.into_inner());
            match held.iter().find(|(f, _)| *f == name) {
                Some((_, b)) => Arc::clone(b),
                None => {
                    let b = Arc::new(load(name).ok_or_else(|| NONE.to_string())?);
                    held.push((name, Arc::clone(&b)));
                    b
                }
            }
        };
        let size = u64::try_from(bytes.len()).unwrap_or(u64::MAX);
        if offset > size {
            return Err(format!(
                "a read at {offset} is past the end of {name} in the app's speech pack ({size} bytes)"
            ));
        }
        if offset == size {
            self.release(name);
            return Ok(Vec::new());
        }
        let start = usize::try_from(offset)
            .map_err(|_| "this machine cannot hold one read".to_string())?;
        let end = usize::try_from(offset + len.min(size - offset))
            .map_err(|_| "this machine cannot hold one read".to_string())?;
        Ok(bytes[start..end].to_vec())
    }

    /// Lets the held copy of `name` go (a read reached its end).
    fn release(&self, name: &str) {
        self.held.lock().unwrap_or_else(|e| e.into_inner()).retain(|(f, _)| *f != name);
    }

    /// The files held now, in the order they were decoded.
    #[cfg(test)]
    fn holding(&self) -> Vec<&'static str> {
        self.held.lock().unwrap_or_else(|e| e.into_inner()).iter().map(|(f, _)| *f).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// A file of `n` bytes counting 0, 1, 2, … (mod 251, so no run repeats on a power of two).
    fn sample(n: usize) -> Vec<u8> {
        (0..n).map(|i| (i % 251) as u8).collect()
    }

    #[test]
    fn reads_every_byte_in_order_decoding_the_file_once_and_lets_it_go_at_its_end() {
        let pack = Pack::new(4096);
        let data = sample(10_000);
        let loads = AtomicUsize::new(0);
        let load = |name: &'static str| {
            assert_eq!(name, "encoder_model.onnx");
            loads.fetch_add(1, Ordering::SeqCst);
            Some(data.clone())
        };
        let mut got = Vec::new();
        let mut offset = 0u64;
        loop {
            let piece = pack.read("encoder_model.onnx", offset, 4096, load).unwrap();
            if piece.is_empty() {
                break;
            }
            assert!(piece.len() <= 4096);
            assert_eq!(pack.holding(), vec!["encoder_model.onnx"], "held between reads");
            offset += piece.len() as u64;
            got.extend_from_slice(&piece);
        }
        assert_eq!(got, data);
        assert_eq!(loads.load(Ordering::SeqCst), 1, "decoded once for the whole file");
        assert!(pack.holding().is_empty(), "the read at the end lets the copy go");
        // A later pass (the page asked for the file again) decodes it again, once.
        assert_eq!(pack.read("encoder_model.onnx", 9_000, 4096, load).unwrap(), data[9_000..].to_vec());
        assert_eq!(loads.load(Ordering::SeqCst), 2);
    }

    #[test]
    fn only_the_manifest_and_the_four_files_of_the_pin_are_lent() {
        let pin = ["ort-wasm-simd-threaded.wasm", "encoder_model.onnx", "decoder_model_merged.onnx", "tokens.json"];
        assert_eq!(FILES[0], "manifest.json");
        assert_eq!(FILES[1..], pin);
        assert_eq!(DIR, "speech/");
        let pack = Pack::new(4096);
        let others = [
            "index.html",
            "../index.html",
            "speech/manifest.json",
            "/manifest.json",
            "manifest.json/",
            "Manifest.json",
            "",
            "models/x.gguf",
            "MODEL-LICENSE",
        ];
        for name in others {
            let err = pack.read(name, 0, 1, |_| panic!("{name:?} must not be loaded")).unwrap_err();
            assert!(err.starts_with("the app's speech pack has no file named"), "{name:?}: {err}");
        }
        for name in FILES {
            assert_eq!(pack.read(name, 0, 2, |_| Some(vec![7, 8, 9])).unwrap(), vec![7, 8]);
        }
    }

    #[test]
    fn refuses_a_read_too_big_or_empty_and_a_read_past_the_end() {
        let pack = Pack::new(100);
        let load = |_: &'static str| Some(sample(50));
        assert!(pack.read("tokens.json", 0, 0, load).unwrap_err().contains("takes 1 to 100 bytes, not 0"));
        assert!(pack.read("tokens.json", 0, 101, load).unwrap_err().contains("not 101"));
        assert_eq!(pack.read("tokens.json", 0, 100, load).unwrap(), sample(50), "the most gives what there is");
        assert!(pack.read("tokens.json", 51, 1, load).unwrap_err().contains("past the end of tokens.json"));
        assert_eq!(pack.read("tokens.json", 50, 1, load).unwrap(), Vec::<u8>::new());
    }

    #[test]
    fn a_build_without_the_pack_says_so_and_holds_nothing() {
        let pack = Pack::new(100);
        assert_eq!(pack.read("manifest.json", 0, 10, |_| None).unwrap_err(), NONE);
        assert_eq!(NONE, "this build of the app carries no speech pack");
        assert!(pack.holding().is_empty());
    }

    #[test]
    fn reads_of_one_file_at_once_decode_it_once() {
        let pack = Arc::new(Pack::new(1000));
        let loads = Arc::new(AtomicUsize::new(0));
        let threads: Vec<_> = (0..8)
            .map(|k| {
                let (pack, loads) = (Arc::clone(&pack), Arc::clone(&loads));
                std::thread::spawn(move || {
                    pack.read("decoder_model_merged.onnx", k * 100, 100, |_| {
                        loads.fetch_add(1, Ordering::SeqCst);
                        std::thread::sleep(std::time::Duration::from_millis(20));
                        Some(sample(5_000))
                    })
                    .unwrap()
                })
            })
            .collect();
        for (k, t) in threads.into_iter().enumerate() {
            assert_eq!(t.join().unwrap(), sample(5_000)[k * 100..k * 100 + 100].to_vec());
        }
        assert_eq!(loads.load(Ordering::SeqCst), 1);
    }
}
