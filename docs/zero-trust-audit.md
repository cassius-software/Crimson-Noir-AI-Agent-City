# Zero-trust containment: the audit

Phase 11.1, under the operator's order: "Ensure all API routing is mathematically locked to localhost. Sever any
arbitrary outbound fetch capabilities." This supersedes the Phase 8.3 and 10.2 orders that let the Claude provider and
`net join` leave the machine. File paths are relative to `src/`.

The question asked of every file in `02_Define_The_Rules` and `09_Cognition`, and of the operator `run` sandbox they
feed (`07_Execute_Actions/operator.ts`), was: through what could a prompt, a key, a token, a pose or anything else on
the page reach a server off this machine? For each vector: where it is, what it could reach, and what closes it.
The last section is honest about what cannot be closed from the page's scripts.

## The one principle

A script run by `run <skill>: <js>` is compiled with `new AsyncFunction(...)` (`operator.ts compile`). It therefore
runs in the page's own realm: it shares the page's global object, its `fetch`, its `WebSocket`, its `localStorage`,
its `document`. The facade it is handed as `sim` is frozen and narrow, but the facade is not the sandbox's boundary;
the global object is. `operator.ts exec` says so in its own comment ("the isolation here is structural ... not a
security boundary"). So no check inside a client, however careful, contains a script: a script need not call the
client. The containment therefore has to be at the global level, and that is what `02_Define_The_Rules/airgap.ts
installAirgap` does: it is called before anything else in `main.tsx`, in `physics.worker.ts` and in `speech.worker.ts`,
on each global, and
it replaces and freezes the outbound primitives themselves.

## The gate

`02_Define_The_Rules/airgap.ts`:

- `loopbackOnly(url)`: the origin of an http, https, ws or wss URL whose host is `localhost`, `127.0.0.0/8` (any
  spelling the URL parser reduces to it, `http://2130706433` included) or `[::1]`, with no user name or password; null
  for anything else. `loopbackServer` (http(s) only, origin) and `netServer` (ws(s) only, href with its path) are
  defined through it. `09_Cognition/localCompute.ts`, `09_Cognition/claudeApi.ts` and `10_Network/netClient.ts`
  re-export those names from the gate; the structural test checks that none of them parses a URL of its own.
- `installAirgap(g)`: on the global `g`, `fetch` (strings, `URL` objects, `Request` objects through the `url`
  getter captured at install time, relative URLs against the page's base), `WebSocket`, `EventSource`,
  `XMLHttpRequest.prototype.open` and `importScripts` are replaced by versions that admit a loopback URL, the page's
  own origin (so a relative URL under `npm run preview` still works; a page opened from a file has none) or a
  `blob:` or `data:` URL the page made, and refuse everything else with one sentence (`refusal(url)`).
  `RTCPeerConnection`, `webkitRTCPeerConnection`, `WebTransport` and `navigator.sendBeacon` are removed (deleted up
  the prototype chain, then shadowed by a frozen `undefined`). Every touched property is then non-writable and
  non-configurable; the guarded constructors share the originals' prototypes, and `prototype.constructor` is
  repointed, so the originals are unreachable through them. It installs once per global and reports what it did.
- `loopbackFetch(fetchFn)`: a fetch that rejects anything off this machine before calling `fetchFn`. `App.tsx` hands
  the model and speech clients `window.fetch` under it, so a prompt is held to loopback by the client's own check, by
  this wrapper, and by the installed guard.

`02_Define_The_Rules/airgap.test.ts` proves all of it on a fake global in Node. `10_Network/airgap.test.ts` reads the
source: no runtime file names an address off this machine; every file that names an outbound primitive is in an
allowlist (`App.tsx`: the `window.fetch` hand-off to the model and speech clients, under `loopbackFetch`, and the one
fetch of the page's own site, for the model and the speech pack the web copy serves beside the page, under `siteUrl`;
`netClient.ts`: the
one `new WebSocket`, after `netServer`, and a `typeof RTCPeerConnection` presence check); each allowlisted site's
enclosing function names the gate (the site's fetch names `siteUrl`, inside what the installed guard admits); the gate
itself imports nothing and defines every alias and the guard's admission through `loopbackOnly`; and `main.tsx`,
`physics.worker.ts` and `speech.worker.ts` import the gate first and call `installAirgap(globalThis)` as their first
statement.

## 02_Define_The_Rules

| File, function | What it could reach | What closes it |
|---|---|---|
| `laws.ts` (the Bouncer), `ring0.ts` (the audit), `civic.ts`, `collision.ts`, `degrees.ts` | Nothing. Pure functions over numbers and frozen tables; no import above 02, no I/O, no global. `ring0.ts` runs in the worker and never sees a URL. | Nothing to close. `collision.test.ts` and `ring0.test.ts` pin the shapes; `simCore.ts`'s import list is checked by `bootloader.test.ts`. |
| `ring0Panic.ts` | `console.error` and the hardware bus (`disconnect`), on a panic. No network. | Nothing to close. |
| `conduct.ts screen`, `AGENT_SYSTEM_PROMPT_CORE` | Nothing; a pure lexicon over normalised text. Its verdict decides whether a prompt reaches a client at all (`operator.ts gatedAsk`, `gatedSay`), so a weakened lexicon would let more text out, but only to where the clients can send it. | The clients can send only to loopback (below). `conduct.test.ts` pins the lexicon. |
| `airgap.ts` itself | It holds the originals of the primitives in closures. A script cannot read a closure. The guard admits the page's own origin: a page served from a host off this machine (the web copy on GitHub Pages or a tailnet; `dist/index.html` is opened from a file or `npm run preview` on localhost) could reach that host, and the web copy does, for the one model and the speech pack it serves beside the page (the `siteModel.ts` and `speechPack.ts` rows below). | The origin exception is deliberate (the page's own resources, the web copy's model and speech pack among them); `installAirgap` reports `own`, and the structural test does not depend on it. A deployment off this machine would narrow it by serving a Content-Security-Policy (below). |

The 02 stage has no outbound vector. Its contribution is the gate.

## 09_Cognition

| File, function | What it could reach | What closes it |
|---|---|---|
| `claudeApi.ts claudeAnswer`, `claudeModels` | Before: any https host, with the operator's key in `x-api-key`, the system prompt (the tethered people's skills and memories) and the prompt in the body. `ask server https://any.host` was enough; so was a saved `claude.server` in local storage (`civic-simulation:cognition:v2`), which `router.ts` reads at boot. This was the one place a key could leave the machine by design. | `claudeServer` is `loopbackServer`: http or https to loopback only, origin only. The default server is `CLAUDE_GATEWAY`, `http://localhost:8089`, a reverse proxy the operator runs. A saved server off this machine is dropped at boot and the default used. The `fetch` the client is handed is `loopbackFetch(window.fetch)`, and `window.fetch` is the guard's. `claudeApi.test.ts` flips every former acceptance of `https://api.anthropic.com` and `https://gateway.example.com` to a refusal and checks nothing was sent. |
| `claudeApi.ts headers` | The `anthropic-dangerous-direct-browser-access` header is still sent, so a transparent gateway can forward the request unchanged. It names no address. | Nothing to close; a gateway that adds the key itself may strip it. |
| `localCompute.ts generate`, `chat`, `installedModels`, `installedSizes`, `placementOf`, `diagnose` | A loopback origin plus the API's own path. `diagnose` makes a `no-cors` probe of `${server}/api/version`. Before Phase 11.1 the check was this file's own; a copy that drifted would have been a second definition of "this machine". `installedSizes` is the same GET of `/api/tags`; `placementOf` makes one GET of `${origin}/api/ps` (reading each model's bytes and, when Ollama gives it, its `context_length`) and returns nothing, without a request, for an address off this machine. `generate` sends `num_ctx` 8,192 and `num_predict` 2,048 unless the router asks for a larger context, and never more than 32,768 and 8,192. `chat` sends `max_tokens` 2,048; after a 400 in which the server says, in SGLang's or vLLM's own sentence, that the prompt and that cap are longer than its model's window, naming both numbers, it sends the same body once more to the same origin and path with `max_tokens` lowered to one token under the window less the prompt (from 255 to 2,047), once per answer and not after a stop. | `loopbackServer` is the gate's, re-exported; the structural test fails if this file parses a URL itself. `localCompute.test.ts` keeps its full table of accepted and refused addresses, now run against the gate. |
| `localCompute.ts createLocalCompute setServer`, the saved `server` | Same: a saved or typed address. | Both go through `loopbackServer`; an off-machine one is refused with the sentence the console prints. |
| `localSpeech.ts speak`, `voices`, `createLocalSpeech` | A loopback origin, `/v1/audio/speech` and `/v1/audio/voices`, with the line to be said. | `loopbackServer` from `localCompute.ts` (the gate's); the fetch is `loopbackFetch(window.fetch)`. |
| `localSpeech.ts synthesizeEleven`, `elevenVoices` (`say provider elevenlabs`, off by default) | A loopback origin (`http://localhost:8090` by default), `/v1/text-to-speech/<voice>` and `/v1/voices`, with the line to be said (never one of Sloane's that holds what she keeps of the person: its own row, below) and, only if one was typed to `say key`, an `xi-api-key` header. | The same `loopbackServer`, checked again on every request (a saved server off this machine is replaced by the default when the settings are read); the fetch is the same guarded one. The key is masked in every status line and setting and kept as dots in `history` (`redactForHistory`); `localSpeech.test.ts` checks a request to `https://api.elevenlabs.io` is refused before anything is sent. |
| `router.ts createMindRouter` | The chosen provider's settings. `setModel` takes a free string, sent in the body to a loopback origin only. The key is set and masked here. | `setServer` for the Claude provider refuses anything `claudeServer` refuses; the error names the rule. `router.test.ts` checks every provider's request URL is loopback. |
| `router.ts` auto provider (the default) | At an ask with nothing found yet, at an ask whose found server fails (not running, or refusing this page) before any of its answer arrived (one more look, within that ask), and at `ask` alone: a GET of each local provider's model list at the server that provider is set to (Ollama, llama.cpp and the OpenAI-compatible port; three requests at once, each given 2 s), and with them the same GET at the newer default addresses of a provider still set to one of its known ones (`KNOWN_SERVERS`: `http://localhost:9931` for llama.cpp, `http://localhost:8000` and `http://localhost:30000` for the OpenAI-compatible provider, or the provider's own default back when it was moved off it; at most three more, each given 2 s, none a server the look already asks (localhost and 127.0.0.1 at one port count as one) and never the gateway's port under any name for this machine, and called off once the first three have been heard and one lists a text model); only when none of the first three lists a text model is the second round read, the first that lists one (and any model kept for that provider) then kept as that provider's server as `ask server` would keep it; and only when that finds none either, the Claude gateway's (one more, 2 s), with a kept Claude key, as when that provider is chosen. Then the prompt goes to the first that listed a text model (Ollama's cloud models, marked in its list, excepted). A chat-format provider with no model chosen also asks its server which models it lists (LM Studio's `/api/v0/models`, which LM Studio is then asked again before every answer and at `ask` alone; else `/v1/models`, once per server). With a GPU figure (`ask vram`, `vram=`, or the Windows app's own reading) when it is sent and when it ends, after an Ollama answer under auto: at most one GET of `/api/ps` at the same loopback origin, given 2 s, whose answer is also read for the model's `context_length`; after an answer cut at its limit on a model measured all on the GPU, the generate body may carry `num_ctx` up to 32,768 and `num_predict` up to 8,192 (one doubling a visit, so 16,384 and 4,096 in this build), and an answer at such a context that Ollama refuses before any of it arrives may be answered once more, the same prompt to the same loopback server through the same client at 8,192, at most once per ask (none after a settings change, with a stop, or when that answer was itself the ask's one more) and never followed by the moved model's retry or a look, and one that fails after some of it arrived is not sent again (no new endpoint and no new address); and before an ask whose found Ollama has no list of sizes for its current server (found in the chat format, or `ask server`/`ask api` changed since): one GET of its `/api/tags`, given 2 s; never in the background, never for another provider. The figure and the measurements kept in the same store are read back checked (a measurement's server must be the gate's own origin, or it is dropped). | Each request goes through its own provider's client, so through the same `loopbackServer` gate and guarded fetch. The second round's addresses are fixed constants on the same loopback host, read with the same list function through the same guarded fetch, and one is kept only through the provider's own `setServer` (the same gate); the air gap's allowlist and the page's `connect-src` (any port on `localhost`) are unchanged. Nothing is asked in the background: only an ask looks. `router.auto.test.ts` drives every case against fake servers by port. Between the servers and the gateway the look reads the in-page provider's list of kept model files, which is no request at all (below). |
| `inPage.ts createInPageMind` (the `inpage` provider) | Nothing off the page. It reads the model files kept in the page's own storage, hands them to the runtime below and reads the answer back. It takes no URL (`setServer` refuses, and `ask connect inpage` refuses an address or a key), keeps its settings in its own slice of the router's record, and keeps the crash guard under `civic-simulation:inpage:loading:v1` in local storage. The model the web copy serves reaches it only once the page has downloaded and kept it, exactly as a picked file does (the `siteModel.ts` row below). | Nothing to close: it imports no client and no outbound primitive, and never imports wllama, so the structural test's allowlist is unchanged. The swarm's `LoopbackOnly` sees no endpoint for it, as for the script; the cloud fallback never moves its prompts to the gateway. |
| `wllamaRuntime.ts createWllamaRuntime` (the only file that names `@wllama/wllama` or `virtual:wllama-runtime`) | wllama itself could reach off the machine: its constructor points its compatibility build at `cdn.jsdelivr.net`, it can download models from Hugging Face (`loadModelFromHF`, `loadModelFromUrl`, its model manager), and without a cache of its own it builds one over the origin private file system. Its worker, and the thread workers that worker starts, have the browser's own `fetch`: the guard is not installed in them. | `setCompat(null)` is the statement right after the one `new lib.Wllama(`; the cache it is handed keeps nothing (`NO_STORAGE`: it reads nothing and refuses a write); no source names a download path; both modules are imported dynamically and only here; the module reaches wllama as a `blob:` URL the page makes from bytes the page itself carries, checked against the pinned sha256 first, never a `data:` URL. `10_Network/airgap.test.ts` pins every one of these. The workers are made from `blob:` URLs, so the page's Content-Security-Policy binds them, and nothing else does (last section). The dead `cdn.jsdelivr.net` and `huggingface.co` strings ship in the page; `tools/verify/page_dist.mjs` keeps them on its reviewed list of hosts the page names, and nothing calls them. The web copy's model is downloaded by the page itself from its own site (the `siteModel.ts` row below), never through wllama and never from Hugging Face; wllama is handed the kept file, as with any other. |
| `modelStore.ts`, `modelStore.worker.ts` | The origin private file system (`agent-city-models/`) and the files the operator picked, or the one the page downloaded from its own site (the next row). No network: the copy worker takes one `File` and a path of directory names, writes through a sync access handle, and names no primitive. `roomRefusal` is arithmetic over the browser's storage estimate, asked before a copy and before the site's model is downloaded. | Nothing to close. The copy worker installs no gate, as the lakefront worker does not, and the existing scan finds no primitive in it. On an origin other sites share (the web copy on GitHub Pages) the kept files are readable, and can be changed or deleted, by those sites (the installable copy, below); the site's model is checked against its pin as it arrives, not again at each load. |
| `siteModel.ts siteUrl`, `parseManifest`, `fetchSiteModel`; `App.tsx siteFetch` and the site host it builds (`offer`, `get`), for Sloane's card | The page's own origin, and in it only a file under `models/` beside the page: a GET of `models/manifest.json`, once a visit (again only after the site could not be reached or answered with an error), when Sloane's card first says no model answers (never at boot, never where this browser cannot run a model in the page, never off http or https, never on a page that names no web app manifest, so never on `dist/index.html`), and a GET of the pinned model file, only on the visitor's tap and only after the browser, a keep already running, a copy already kept, the device's limits (`inPagePlan.ts fits`) and the storage's room (`modelStore.ts roomRefusal`) have said yes. Neither request carries a body or anything of the visitor's; the response is about 0.4 GB, kept out of the browser's HTTP cache. On GitHub Pages that origin, `cassius-software.github.io`, is shared by the owner's other Pages sites, whose files sit under other paths of it (its root is another site). | `siteUrl` admits only `models/` and one plain file name, resolved against the page's own address (never the origin's root), over http or https, on the page's own origin, and throws for anything else; `siteModel.ts` names no address and fetches nothing itself (the fetch is handed in). `parseManifest` offers only the exact pin the page was built with. `fetchSiteModel` counts and hashes the body as it streams (`integrity.ts sha256Stream`), refuses it the moment it runs past the pinned size, and makes a `File` only once it is whole and its SHA-256 is the pin's, so nothing that is not the pinned model is ever kept or handed to the runtime. The one `window.fetch` that carries it is under the installed guard, which admits the page's own origin, and under `connect-src 'self'`. `10_Network/airgap.test.ts` allowlists exactly that call site, with `siteUrl` as its guard; `siteModel.test.ts`, `integrity.test.ts`, `chat.test.ts` (the order of the refusals before the download) and `webApp.test.ts` (the service worker leaves `models/` to the network; the model goes beside the web copy only) hold the rest. Not closed: what the site serves is what this repository's web workflow published (checked against the same pin before every upload), and a kept copy is not hashed again at each load (the row above). |
| `speechPack.ts speechPath`, `parseSpeechManifest`, `fetchSpeechFile`, `speechStore`; `speechEngine.ts SpeechEngine`; `App.tsx PAGE_SPEECH` (the same `siteFetch`) | The page's own origin, and in it only a file under `speech/` beside the page: a GET of `speech/manifest.json` and then of the pack's four files (the runtime's WebAssembly module, the model's two files, its vocabulary; 41 MB), only while the microphone is open (a mute stops a download under way), only over http or https on a page that links a web app manifest (the web copy: never on `dist/index.html` opened from a file or served by the launcher), and the manifest first: by itself the files only where the link is not a data saver's, mobile data or 2G (`linkHold`), and on a phone or tablet whose browser does not describe its link not at all (`App.tsx PAGE_SPEECH unknown`); there they wait until the visitor presses the microphone themselves. No request carries a body or anything of the visitor's. The files are then kept in the browser's Cache Storage under `speech-pack:<id>`, on this origin, and a later visit asks the network for nothing. On GitHub Pages that origin is shared by the owner's other Pages sites. | `speechPath` builds only `speech/` and one of the pin's own file names, and the fetch that carries it is the same allowlisted `window.fetch(siteUrl(...))` call site as the model's (`siteUrl` admits `models/` and `speech/` and one plain file name, on the page's own origin); `speechPack.ts` and `speechEngine.ts` name no address and no outbound primitive. `parseSpeechManifest` offers only the exact pin the page was built with. Every file, fetched or kept, is hashed in the worker against the pin's SHA-256 before any is run (`speechCore.ts holdChecked`); one that fails is dropped from the keep and fetched once more past every cache, and refused if it still fails. `speechPack.test.ts`, `speechEngine.test.ts`, `siteModel.test.ts` (`siteUrl`), `10_Network/airgap.test.ts` and `webApp.test.ts` (the service worker leaves `speech/` to the network and never clears the keep) hold it. Not closed: another Pages site of the organization can read, change or delete the kept files (they are checked again at every start, so a changed file is refused, not run). |
| `speech.worker.ts`, `speechOrt.ts`, `speechCore.ts` (the page's own speech recogniser; `speech.worker.ts` is the only file that names `onnxruntime-web`) | The worker has a global of its own, and it runs a third party's code: ONNX Runtime's script and its WebAssembly module, with the microphone's utterances (16 kHz samples) as input. The runtime can fetch its module by URL, start a proxy worker and thread workers, and its other builds reach WebGPU and WebNN. | The worker imports the gate first and calls `installAirgap(globalThis)` before anything else, and imports the runtime dynamically only after that; the runtime is handed its module as the bytes the worker just hashed (`env.wasm.wasmBinary`), so it fetches nothing; `numThreads = 1` and `proxy = false`, so it starts no worker; the build bundles the plain WebAssembly entry only (`onnxruntime-web/wasm`), whose two references to the module's file are unhooked at build time, so the page carries no module and the script names none it could ask for (`vite.config.ts leanSpeechRuntime`, `speechRuntimeLean.test.ts`). An utterance is read and dropped: nothing is stored, and the worker posts back only the text, its timing and its state. `10_Network/airgap.test.ts` holds each of these in the source (the gate first, the package named by this file alone and only in a dynamic import after the gate, the module as bytes, one thread, no outbound primitive in the three files), and ci's `speech` job watches a desktop Chromium read a sentence twice with the site asked for the pack exactly once. The worker is a `blob:` worker like the physics worker, so the page's Content-Security-Policy binds it as well. |
| What Sloane keeps of the person (`onboarding/acquaintance.ts`, in local storage under `civic-simulation:sloane-memory:v1`), through her prompts (`onboarding/voice.ts sloaneChat`) and her voice (`onboarding/speaker.ts`) | Whoever answers her or says her lines: the Claude gateway, a model Ollama runs on its own cloud, ElevenLabs through its gateway. | The notes ride only in `AnswerRequest.homePrompt`, which `localCompute.ts promptHere` alone asks for and only the providers whose model runs on this device call (`localCompute.ts`, except for a cloud model's name; `inPage.ts`; `nativeMind.ts`). Every other provider sends `prompt`, which never holds them, so one that does not know the field leaves them out. A reply made with them in sight is marked (`ChatTurn.home`) and is in no later `prompt`; while ElevenLabs says her lines no model is shown them (`ChatCity.away`), and a marked line is said only by a voice made here. `chat.test.ts` follows a note over the real router by every road to the gateway, `speaker.test.ts` to the voice. Not closed: any script on the page's origin can read the store, as with the key below (on GitHub Pages, the other pages of the same owner), and a server on this machine that hands its prompts on to a service elsewhere hands the notes on too. |
| The key in local storage (`App.tsx COGNITION_KEY`) | Any script on the page's origin can read it. With an outbound primitive it would leave; without one it cannot. | The installed guard leaves a script no `fetch`, `WebSocket`, `XMLHttpRequest`, `EventSource`, `sendBeacon`, `WebTransport` or `RTCPeerConnection` that reaches off this machine. The vectors the guard does not close (last section) remain the way out, and the README's advice stands: treat it as a testing key and clear it with `ask key none`. |

## The operator `run` sandbox (`07_Execute_Actions/operator.ts`)

| Where | What it could reach | What closes it |
|---|---|---|
| `compile`: `new AsyncFunction('sim', 'console', 'sleep', 'signal', ...)` | The page's realm: `globalThis`, `window`, `document`, `localStorage` (the key, the net token), `indexedDB` (the swarm's memory), every constructor. The `"use strict"` prefix and the four named parameters narrow nothing of that. | Not closable in `operator.ts` without a second realm (an iframe or a worker with no access to the page), which would also take `sim` away. The containment is `installAirgap` on the global: by the time a script runs, the outbound primitives are the guarded ones and cannot be restored (frozen, originals in closures). |
| `scriptApi`, `deepFreeze` | Only the validated facade: numbers, two mode names, cloned snapshots. A structural test pins that no member reaches the laws, the Bouncer, the Sanctuary or the nudge. | Already closed; unchanged. |
| `exec`: `sleep`, `signal`, the timeout | Timers only. A script that outlives its lease loses `sim`; it keeps the realm. | The realm's primitives are guarded regardless of the lease. |
| `gatedAsk`, `gatedSay` | The router and the speech client, with a screened prompt. | Both clients are loopback-only (above). |
| `askSet('server', ...)`, the console's `ask server` and `say server` | A typed address. | The provider's own `setServer`, through the gate. |
| `acts.ts` (the city actions an agent proposes) | The validated facade's catalogue calls and two engine knobs (rain mode, the sound), one `lease.use` each, under the proposer's lease. | The parser admits catalogue verbs only, with clamped values; nothing runs before the operator's OK; the gateway's lease; the hash-chained trail (`act log verify`). |

## 10_Network (the client the cognition stage shares its rule with)

| Where | What it could reach | What closes it |
|---|---|---|
| `netClient.ts connect` → `open(href, protocols)` → `new WebSocket(href, protocols)` | Before: wss to any host, carrying the session token in the first frame and then the player's walking input every frame. Since Phase 12 the token also rides the upgrade as a subprotocol (`auth.<token>`), and the inputs are the realm's steps and the pose they reached. | `netServer` is the gate's ws rule: ws or wss to `localhost` or `127.0.0.1` only (`ROOM_HOSTS`, exactly the socket sources of the page's `connect-src`; `02_Define_The_Rules/airgap.test.ts` fails if the two part in either direction). The default `open` checks `netServer` again before constructing the socket, and the socket constructor is the guard's. `netClient.test.ts` flips `wss://rooms.example.net` to a refusal; the Node host tests still drive a real socket to `127.0.0.1`. An authoritative server elsewhere (Phase 12) is reached only through a local end on this machine (a tunnel or a proxy), so the token and the poses leave the machine only through what the operator runs. |
| `netClient.ts offerVoice` | A `RTCPeerConnection` would carry media to a peer directly, outside every URL-based rule (a Content-Security-Policy cannot see it either, short of CSP3's `webrtc 'block'`). The scaffold never constructs one. | `installAirgap` removes `RTCPeerConnection` from the global; the stub reports it absent. |
| `terminal/commands.ts net` | A `ws(s)://` syntax check only, then the bridge. The terminal imports only types, so it cannot import the gate's value. | The client decides (`netServer`), and its refusal is what the console prints. |
| `replication.node.ts`, `mirror.node.ts` | Node-only, never bundled; the host listens, it does not connect, and its mirror (Phase 12) is a physics world of its own on the server. The host upgrades no connection without a token whose HMAC and expiry hold (401 before any socket; 429 for an address that keeps failing). | `10_Network/airgap.test.ts`: no page source imports either (a `.node.ts` may import another), neither names an address off this machine or opens a connection of its own, and each imports only what its allowlist names. |

## The physics worker

`physics.worker.ts` has a global of its own, so the page's guard does not cover it. It now imports the gate first and
calls `installAirgap(globalThis)` before its own imports' module bodies have anything to do. Rapier's WASM is embedded
as bytes and instantiated from them (no `fetch`), and the crowd runs on WebGPU. The worker is created by `simClient.ts`
from the inlined build (`?worker&inline`, a `blob:` URL), which the guard does not touch: `Worker` is not an outbound
primitive, and a worker's own `fetch` is governed by its own guard.

`speech.worker.ts` (the page's own speech recogniser) is made the same way from `App.tsx` and guarded the same way: the
gate first, then everything else, the third-party runtime included (its row is in the 09_Cognition table above).

## The API key

The Claude provider authenticates with an API key. Where it lives decides who can read it.

**Recommended: the gateway holds it, the page holds none.** The provider speaks only to a gateway on this machine
(`http://localhost:8089` by default). Run that gateway as a reverse proxy that listens on `127.0.0.1:8089`, forwards
`/v1/messages` and `/v1/models` to the Claude API over https, and adds the `x-api-key` header from its own
configuration, readable by the operator's account alone. With `ask key none` the page holds no key: it sends no
`x-api-key` header, and nothing in the browser can read a key that is not there. For example, with nginx (the key in
a file only the operator can read, included by the server block):

```
server {
  listen 127.0.0.1:8089;
  location /v1/ {
    proxy_pass https://api.anthropic.com;
    proxy_set_header Host api.anthropic.com;
    include /etc/nginx/claude-key.conf;   # proxy_set_header x-api-key "<key>";  (mode 600)
  }
}
```

The page sends `anthropic-dangerous-direct-browser-access: true`, so the API answers the browser's cross-origin
preflight through the proxy; a gateway that terminates CORS itself must allow the page's origin (`null` for a page
opened from a file) and the `anthropic-*` and `content-type` headers.

**Allowed: a key typed to the console.** `ask key <key>` keeps the key in this browser's local storage, in the
record `civic-simulation:cognition:v2` (`App.tsx COGNITION_KEY`, `09_Cognition/router.ts`), field `claude.key`, in
plain text. It is not encrypted: the key to decrypt it would have to sit on the same origin, readable by the same
scripts, so encryption would add no protection. What that means:

| Who | Can read the key? | Can send it off this machine? |
|---|---|---|
| The page's own code | Only `router.ts` reads it, to set the header on a request to the loopback gateway. The console shows it masked (first six and last four characters); `history` and the Up arrow never show the line that set it (`redactForHistory`); it is never sent to a local model server (`router.test.ts`). | No: the gate admits only loopback, the guard refuses every address but loopback and the page's own origin, and the Content-Security-Policy's `connect-src` names only those. On the web copy the page's own origin is a host off this machine that answers file reads (the installable copy, below). |
| An operator `run` script, or any script injected into the page | Yes, from `localStorage`. The script sandbox shares the page's realm. | Not by `fetch`, `WebSocket`, `EventSource`, XHR, `sendBeacon` or WebRTC (guarded or removed), nor by an image, a stylesheet, a frame or a worker (the Content-Security-Policy). It could still navigate the tab to an address with the key in it: navigation has no CSP directive a single file can carry. |
| Another page opened from a file in the same browser profile | In Chromium-based browsers, yes: every page opened from a file shares one storage area. | That page is not under this page's guard or policy. |
| Another site on the web | No: storage is per origin. | |
| Anyone with the operator's browser profile on disk | Yes: local storage is a file in the profile. | |

**The speech provider's key works the same way.** `say provider elevenlabs` speaks to a gateway on this machine
(`http://localhost:8090` by default), never to ElevenLabs directly. Recommended again: the gateway holds the key and
the page holds none. The ElevenLabs API wants the key in `xi-api-key`; unlike the Claude API it has no header that
makes it answer a browser's preflight through a plain proxy, so this gateway answers CORS itself, for the page's own
origin only (a gateway that allowed any origin would let any site you visit spend your credits through it):

```
map $http_origin $speech_origin {
  default "";
  "http://127.0.0.1:4180" $http_origin;   # the Nix launcher (nix run)
  "http://localhost:4173" $http_origin;   # npm run preview; add "null" for a page opened from a file,
                                          # and the desktop app's origin if you use it
}
server {
  listen 127.0.0.1:8090;
  location /v1/ {
    if ($speech_origin = "") { return 403; }
    add_header Access-Control-Allow-Origin $speech_origin always;
    add_header Access-Control-Allow-Headers "content-type, accept, xi-api-key" always;
    add_header Access-Control-Allow-Methods "GET, POST" always;
    if ($request_method = OPTIONS) { return 204; }
    proxy_pass https://api.elevenlabs.io;
    proxy_set_header Host api.elevenlabs.io;
    proxy_ssl_server_name on;
    include /etc/nginx/elevenlabs-key.conf;   # proxy_set_header xi-api-key "<key>";  (mode 600)
  }
}
```

`say key <key>` instead keeps the key in this browser's local storage (`civic-simulation:speech:v1`, the
`elevenlabs.key` field, in plain text), with exactly the readers in the table above; `say key none` deletes it.

So a key typed to the console should be a testing key: scoped, with a spending limit, revoked when the testing ends,
and cleared with `ask key none` (which also deletes it from storage). Serving the page from `npm run preview`
(`http://localhost:4173`), or from the Nix launcher (`http://127.0.0.1:4180`, which also gives its Chromium a
profile of its own and opens that profile only on a server that proves it holds this user's token), instead of
opening it as a file gives it an origin of its own, which closes the shared-file-storage row.

## The installable web copy (`tools/web/pwa.mjs`)

`npm run build:web` writes `dist-web/`, the same page made installable for a phone (MANUAL, On an iPhone): a manifest,
the icons and a service worker. It can be served from a host off this machine (GitHub Pages, or a tailnet).

| Where | What it could reach | What closes it |
|---|---|---|
| The service worker (`sw.js`, written by `pwa.mjs worker`) | It has a global of its own, which `installAirgap` never sees, and the browser hands it every request the page makes. It answers only GET requests for its own origin, from its cache or, for a file the cache lacks, from that origin. It builds addresses of its own origin only, each fixed and without a query: the files it keeps (asked for on install), and, on a page load, `build.txt` (the host's word for the published build) and `index.html`, when that word names another build than its copy's or, with no copy to compare, at once; the worker itself sends the address that was opened, with its query, to the host only as the browser's own load would have sent it, when it has neither a copy nor a page from the host to answer with (Chrome 140 and later may send that load itself while it starts a worker that was not running: the browser's request, to the page's own host, as without a worker). When it gives up a page from the host that stopped or crawled, it sends no page anywhere: it answers with its copy's body where nothing of the host's page was handed on yet, and otherwise ends the body, and the page itself loads its own address again, once (`index.html`, the boot watchdog; the moment is kept in the tab's session storage). A request for any other origin (a loopback model server, anything), and any request under `models/` (the site's model, its manifest and its licence) or `speech/` (the speech pack, its manifest and its licences), it leaves to the browser, so the page's guard and policy decide it as before and its cache never holds the model or the pack (the page keeps the pack in a cache of its own name, `speech-pack:<id>`, which the worker never clears). It stores nothing but its build's files, what it remembers of a page it gave up is one flag in its own memory, and while a page comes from the host it holds one named lock of its own origin (`agent-city-page-download`, a Web Lock: nothing is stored and nothing leaves the origin), which a newer worker's install waits for. | `src/webApp.test.ts` runs the worker against a fake cache and a scripted host: another origin, a POST and a file under `models/` or `speech/` are left alone; a page load asks only those two fixed addresses, whatever the query, and the opened address only as the browser's own load, with neither a copy nor a page from the host; no request it answers writes a cache; its text names no way of sending a page anywhere; and only its own older caches are dropped. `src/bootWatchdog.test.ts`: the page loads again only under a worker, once a minute a tab at most. |
| The policy of the web copy's page | `manifest-src 'self'` is added so the browser may read the manifest from the page's own origin. | `webApp.test.ts` holds every other directive equal to `index.html`'s; the builder refuses a page whose policy already names a manifest source. |
| The page's own origin, on a host off this machine | The guard admits the page's own origin (The gate). On GitHub Pages that is `cassius-software.github.io`, which answers file reads only. Every Pages site of the organization shares that origin, and so its local storage: a key typed to `ask key` on the published copy could be read by another Pages site of the organization. | By choice: publish only trusted Pages sites under the organization, or serve the copy through Tailscale instead (MANUAL says so). The same holds for model files kept in the page (the in-page provider) and their settings: they live in that origin's storage, which the organization's other Pages sites can read and delete. The model servers stay loopback only, and an iPhone runs none; the in-page model makes no request. The one request the page makes for a model is to this same origin, for the model the web copy serves beside the page (the `siteModel.ts` row above): the organization's other Pages sites share the origin, which is why `siteUrl` stays inside the page's own folder, and why that model, once kept, is as readable and as changeable by them as any kept file. |

## What cannot be closed from the page's scripts

These are vectors a script in the page's realm still has after `installAirgap`, because they are not functions a
script calls but machinery the browser runs. A page-level guard cannot wrap them. They are closed by a
Content-Security-Policy served with the page, which the browser enforces for the document, for iframes it creates
without a URL (`srcdoc`, `about:blank`) and for workers made from `blob:` URLs. That policy is not yet in
`index.html`; it is the next step, and the exact header is given below.

| Vector | What it could reach | What would close it |
|---|---|---|
| Elements the parser and CSS load: `<img src>`, `<script src>`, `<link>`, `<iframe src>`, `<video>`, `<audio>`, `<object>`, CSS `url()` and `@import`, `new Image().src`, `<a ping>`, `<link rel=prefetch>` | A GET to any host, with data in the query string: the classic exfiltration of a key read from local storage. | CSP `img-src`, `script-src`, `style-src`, `media-src`, `frame-src`, `object-src`, `prefetch-src`. |
| Navigation: `location.assign`, `location.href =`, `window.open`, a form submission, a clicked `<a href>` | A GET or POST to any host, ending the session. | CSP `form-action`; navigation itself has no shipped directive (`navigate-to` was dropped). A single-file page opened from a file cannot be stopped from navigating by the page. |
| Link hints: `<link rel=dns-prefetch>`, `<link rel=preconnect>` | A host name (so a few hundred bytes encoded in its labels) to a resolver, and for preconnect a TCP and TLS handshake with that host; no body. | No CSP directive governs them (`prefetch-src` was dropped; dns-prefetch and preconnect were never covered). `index.html` sets `x-dns-prefetch-control: off` for the implicit hints; an explicit hint an injected script inserts remains open, as navigation does. |
| `import('https://...')` | A module from any host, run in the page's realm. It is syntax, not a function on the global, so it cannot be wrapped. The structural test fails if any source names one; a `run` script can still write one. | CSP `script-src`. |
| A fresh realm: `document.createElement('iframe')` (`about:blank` or `srcdoc`), `new Worker(blobURL)`, `new SharedWorker` | Its `contentWindow` or its global has the browser's original `fetch` and `WebSocket`. This is the one way the guard's own closures can be bypassed, and it is why the guard alone is not "mathematical". | CSP `connect-src` is inherited by such iframes and blob workers, so the policy below closes it; `frame-src 'none'` and `worker-src blob:` narrow further. (The physics worker is itself a blob worker, so `worker-src` must keep `blob:`.) |
| The browser's own speech recognition (`08_Swarm/recruitment.ts speechEnv`, `recruit listen`) | In some browsers the Web Speech API sends the microphone's audio to the vendor's service. It is an API the page calls, not a URL the page names, so the guard cannot see it. Opt-in: nothing listens until `recruit listen`. | Only by not using it, or a browser whose recognition is on-device. The README states it. Not closed. The page's own recogniser (the `speech.worker.ts` row above) does not use this API: it reads the microphone's audio in a worker of the page, and that audio goes nowhere. |
| The in-page model's workers (wllama's worker and the thread workers it starts, `09_Cognition/wllamaRuntime.ts`) | Each is a fresh realm with the browser's own `fetch`, `WebSocket` and `importScripts`: the guard is never installed in them, since wllama makes them itself. Code in them is wllama's and the pinned module's; neither is handed an address, and the module imports nothing named for a socket or a request (`tools/verify/wasm_airgap.py`). | Only the Content-Security-Policy: they are made from `blob:` URLs, so they inherit the page's policy, and `connect-src` admits the page's own origin, loopback, `blob:` and `data:`. That is the browser's rule, not a check of ours, and CI's browser smoke (`tools/browser/smoke.mjs`, the `inpage` scenario, in Chrome) watches it: every worker the browser creates, wllama's worker and its thread workers among them, is attached, and over a load, answers, a stop, a reload and a swarm step every request from the page and from those workers stays on the page's origin, `blob:` or `data:`, no socket is opened and no security message is logged; a worker the page makes from a blob is then refused a fetch off this machine by the page's own policy. Checked by hand in a headless Chromium 141 with every host but `127.0.0.1` unresolvable, with the same result. Other engines are untried. |
| WebRTC through an iframe realm, `navigator.serviceWorker.register` of a same-origin script, `SharedArrayBuffer` side channels, hardware (WebHID, Web Serial, Web Bluetooth) | Peer media; a worker with its own fetch (same-origin script only, so not on a file page); a radio. | CSP `webrtc 'block'` (CSP3, where supported); `worker-src`; hardware needs the operator's permission prompt (`hal pair`). Out of scope here, listed for completeness. |
| `localhost` name resolution | The operating system's hosts file could point `localhost` elsewhere. | Browsers resolve `localhost` to loopback themselves (the "let localhost be localhost" rule); `127.0.0.0/8` and `[::1]` are addresses, not names. |
| ES module import order | `main.tsx`'s imports evaluate before its first statement, so a module body in `App.tsx`'s graph that addressed a server at load would run before the guard. | None does: the structural test allowlists every outbound call site, and each is inside a function called later. A side-effect import of the gate as the first import would make the order explicit; it was not needed. |

The policy that closes the first four rows, for `index.html` (a `<meta http-equiv="Content-Security-Policy">`,
which works for a page opened from a file; `frame-ancestors`, `report-uri` and `sandbox` are the directives a meta tag
cannot carry):

```
default-src 'none';
script-src 'self' 'unsafe-inline' blob:;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
media-src 'self' data: blob:;
font-src 'self' data:;
worker-src 'self' blob:;
connect-src 'self' http://localhost:* https://localhost:* ws://localhost:* wss://localhost:*
            http://127.0.0.1:* https://127.0.0.1:* ws://127.0.0.1:* wss://127.0.0.1:*
            http://[::1]:* https://[::1]:* ws://[::1]:* wss://[::1]:*;
frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none';
```

CSP cannot express `127.0.0.0/8` as a wildcard, so the policy names `127.0.0.1`; the gate accepts the whole block,
which is wider than the policy. Chromium also refuses an IPv6 literal (`[::1]`) as a source and logs a warning, so the policy
`index.html` ships (Phase 11, after this audit) names `localhost` and `127.0.0.1` only. The booted page was checked
headless in both tracks with a `securitypolicyviolation` listener: no violation, no new error. The single-file build inlines its scripts and styles, hence `'unsafe-inline'`; a
nonce would need the build to stamp one. `index.html` now carries this policy, without the `[::1]` sources (see above).

**Phase 13: the room gate is the policy's hosts.** A gate wider than the policy turned a typed `ws://[::1]:8787` or
`ws://127.0.0.2:8787` into a socket the browser refused with an error the player could not read. `netServer` now
admits a room only at `localhost` or `127.0.0.1` (`airgap.ts ROOM_HOSTS`), exactly the ws and wss sources of the
shipped policy, and refuses any other loopback address itself, with the reason; `airgap.test.ts` reads `index.html`
and fails if the two ever part. The model and speech gate (`loopbackServer`) is unchanged: its clients name their
servers by `localhost`, and a server at another loopback address is still refused by the policy, as above. On the
host side, the room's own defences against what reaches it over that socket (one connection per player, a session
ending with its token, metered pings, a header deadline, ended refusals) are described in the README, Networking.

## What changed, in one list

- New: `02_Define_The_Rules/airgap.ts` and its test; `docs/zero-trust-audit.md` (this file).
- `09_Cognition/localCompute.ts`, `claudeApi.ts`, `10_Network/netClient.ts`: `loopbackServer`, `claudeServer` and
  `netServer` are the gate's, re-exported under their old names; the Claude default is `CLAUDE_GATEWAY`
  (`http://localhost:8089`); refusals name the rule.
- `09_Cognition/router.ts`, `07_Execute_Actions/operator.ts`, `terminal/commands.ts`, `terminal/bridge.ts`: the
  wording (`ask provider claude`, `ask`, `net`); `net join <ws-url>`.
- `main.tsx`, `07_Execute_Actions/physics.worker.ts`: `installAirgap(globalThis)` first. `App.tsx`: the clients'
  fetch under `loopbackFetch`.
- `10_Network/airgap.test.ts`: the structural proof above. `claudeApi.test.ts`, `router.test.ts`,
  `netClient.test.ts`, `terminal/commands.test.ts`: every former acceptance of an address off this machine is now a
  refusal.
- Later, the in-page model (`ask provider inpage`): `09_Cognition/inPage.ts`, `modelStore.ts`,
  `modelStore.worker.ts` and `wllamaRuntime.ts` (rows above), with the pinned module in `third_party/wllama/3.8.1/`.
  `10_Network/airgap.test.ts` gains the adapter's structural checks (only it names wllama, `setCompat(null)` right
  after the constructor, the cache that keeps nothing, a `blob:` URL for the module, no download path anywhere);
  `tools/verify/wasm_airgap.py` a third policy for the pinned module; `tools/verify/page_dist.mjs` the check that
  `dist/` is one file naming only reviewed hosts. The gate, the guard, the allowlist and the shipped policy are
  unchanged.
- Later, city actions (PR C): `06_Make_Decisions/actions.ts`, `07_Execute_Actions/acts.ts`, `ActCard.tsx` (row above);
  the gate, the guard and the allowlist are unchanged.
- Later, auto's Ollama model by the GPU: `09_Cognition/modelFit.ts` (no request of its own), `localCompute.ts
  installedSizes` and `placementOf` (rows above: the same gate, one more path on the same origin), and
  `tools/web/launch.mjs gpuMemory` (`spawnSync` of `nvidia-smi` with an argv array, and the amdgpu files; no
  network). The gate, the guard and the allowlist are unchanged.
- Later, auto's second round: `09_Cognition/router.ts KNOWN_SERVERS`, `secondRound` and `adopt` (row above: the same
  list function, gate and guarded fetch, at fixed loopback addresses; one is kept only through the provider's own
  `setServer`). The gate, the guard, the allowlist and the shipped policy are unchanged.
- Later, Ollama's context by measurement: `09_Cognition/modelFit.ts widen` and `contextVerdict` (no request of their
  own), `localCompute.ts placementOf` reading `context_length` from the same `/api/ps` answer and `generate` sending
  a larger `num_ctx` and `num_predict` (at most 32,768 and 8,192), and the router's one same-prompt retry at 8,192
  through the same client (the `router.ts` auto row above). No new endpoint or address; the gate, the guard, the
  allowlist and the shipped policy are unchanged.
- Later, the web copy's model: `09_Cognition/siteModel.ts` (the row above: the pin, `siteUrl`, `parseManifest`,
  `fetchSiteModel`), `App.tsx siteFetch` and the site host it builds for Sloane's card,
  `07_Execute_Actions/Concierge.tsx` (the button, the progress and Stop; it imports only types and fetches nothing),
  `02_Define_The_Rules/integrity.ts sha256Stream`, `modelStore.ts roomRefusal`, `tools/web/pwa.mjs` (the service
  worker leaves `models/` to the network), and `tools/web/siteModel.mjs` with `.github/workflows/web.yml` and
  `site-model.yml` (the model fetched from Hugging Face at a pinned revision in CI, checked against the pin and placed
  beside the web copy only; never in `dist/`).
  `10_Network/airgap.test.ts` gains one allowlisted call site in `App.tsx`, `window.fetch(siteUrl(path,
  window.location.href), init)`, guarded by `siteUrl`. The gate, the guard and the shipped policy are unchanged: the
  guard already admitted the page's own origin, and `connect-src` already named `'self'`.
- Later, the Windows app's GPU reading: `src-tauri/src/gpu.rs gpu_memory`, one more command of the app's own (allowed
  to its one window by Tauri's default, as the HID commands are), which reads each DXGI adapter's description and
  returns byte counts; no file, socket or process, and nothing written. The page asks it once through
  `07_Execute_Actions/desktopShell.ts shellGpuMemory` (bounded at 2 s, never throws) and only sizes a model by it
  (`modelFit.ts figureFromAdapters`). The reading itself makes no request, but as a figure it lets the same loopback
  `/api/tags` and `/api/ps` requests start that `ask vram` does (the `router.ts` auto row above), with nothing typed;
  the gate, the guard, the allowlist, the capabilities' permissions and the shipped policy are unchanged.
- Later, the page's own speech recogniser (14 November 2026): `09_Cognition/speechPack.ts`, `speechEngine.ts`,
  `speech.worker.ts`, `speechOrt.ts` and `speechCore.ts` (rows above), `04_Connect_Hardware/utterance.ts` (the
  microphone's worklet hands whole utterances to the page; no request), `siteModel.ts siteUrl` (admits `speech/` beside
  `models/`), `tools/web/pwa.mjs` (the service worker leaves `speech/` to the network and never clears the page's keep
  of the pack) and `tools/web/speechPack.mjs` with `.github/workflows/web.yml` and ci's `speech` job (the pack checked
  against the pin and placed beside the web copy only; never in `dist/`). `10_Network/airgap.test.ts` gains a third
  gate installer and the worker's structural checks; the allowlist gains no call site (the pack goes through the
  model's), and the gate, the guard and the shipped policy are unchanged: the guard already admitted the page's own
  origin, `connect-src` already named `'self'`, and `worker-src` already named `blob:`.
