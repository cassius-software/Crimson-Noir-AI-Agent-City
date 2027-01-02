// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? No browser a test can start has a headset, so the page's headset mode (WebXR over WebGPU:
 * src/07_Execute_Actions/xrSession.ts) had no check in a browser at all. This file builds the script the browser smoke
 * test (smoke.mjs, scenario `xr`) puts in front of the page's own scripts: a WebXR emulator (the dev dependency `iwer`,
 * MIT, read from node_modules when the script is built and never imported by anything under src/), one emulated
 * headset made from the description below, and a few helpers under `window.__headset` that the scenario drives it and
 * reads it back with. The emulator was chosen because, from its version 2.10.0, it is the first to carry the
 * WebXR/WebGPU binding (XRGPUBinding): headless Chromium offered no headset session of its own under any of the switches
 * tried, and the page has no WebGL renderer for the older emulators to bind.
 * What a run with it shows: the page asks for the session, three's real WebGPU session path runs against the
 * emulator's session, frames arrive on the session's own loop, and each eye's texture holds what the page drew.
 * What it cannot show: an emulated session on a software renderer has no tracking (the head stands where the test
 * puts it), no lenses or distortion, no compositor (so no reprojection, no real layer handling), no timing (its frames
 * ride the window's own animation frames, not a headset's refresh) and no real controller. The emulator also hands
 * out projection matrices in the WebGL form, keeps its textures valid after the frame and never checks that the
 * adapter was asked for as a headset's, where a real browser may differ on all three. The headset mode is
 * experimental and has not been run on a physical headset; nothing here changes that.
 * The device is described here by what it holds, never by a maker's name: the emulator ships ready-made devices, each
 * named after a product and each carrying that product's user agent string, and none of them is used.
 * What breaks if it is removed? The `xr` scenario cannot start, and the headset mode goes back to being checked only
 * against hand-written fakes in Node.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

/**
 * Text that stands in the emulator's code and nowhere else: its mark on the element it shows the eyes in, and the
 * data attribute of the canvas it draws them to. The scenario looks for them in the built page, which must hold none
 * of the emulator (it is a dev dependency, injected by the test alone).
 */
export const EMULATOR_MARKS = Object.freeze(['Immersive Web Emulation Runtime', 'iwerWebgpuLayer'])

/**
 * One hand's controller, in the xr-standard layout (the WebXR Gamepads Module): buttons 0 trigger, 1 squeeze, 2 the
 * touchpad's place (this controller has none, so the slot is empty), 3 the thumbstick's press, 4 the lower face button,
 * 5 the upper one; axes 0 and 1 the touchpad's (empty), 2 and 3 the thumbstick. It is the commonest shape: a
 * thumbstick, a trigger, a squeeze and two face buttons a hand. The trigger and the squeeze send the session's select
 * and squeeze events, as a real controller's do.
 */
const HAND = Object.freeze({
  gamepad: {
    mapping: 'xr-standard',
    buttons: [
      { id: 'trigger', type: 'analog', eventTrigger: 'select' },
      { id: 'squeeze', type: 'analog', eventTrigger: 'squeeze' },
      null,
      { id: 'thumbstick', type: 'binary' },
      { id: 'lower-button', type: 'binary' },
      { id: 'upper-button', type: 'binary' },
    ],
    axes: [null, null, { id: 'thumbstick', type: 'x-axis' }, { id: 'thumbstick', type: 'y-axis' }],
  },
  // The grip sits where the pointing ray starts (an identity offset): the scenario reads no grip pose yet.
  gripOffsetMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  numHapticActuators: 1,
})

/**
 * The emulated headset, as the emulator's device class reads it (node_modules/iwer/lib/device/XRDeviceBase.d.ts,
 * XRDeviceConfig). VR only: the scenario enters `immersive-vr`, and the emulator's passthrough would draw a room of
 * its own. The features are the floor and the hands a headset usually grants; `webgpu` is not listed because the
 * emulator grants it by itself wherever the page has WebGPU. The two rates are numbers a session reports and nothing
 * here keeps: the emulator's frames come when the window's do. `userAgent` is filled in on the page with the browser's
 * own (see `install`).
 */
export const HEADSET = Object.freeze({
  name: 'emulated headset',
  controllerConfig: {
    // The registry's generic profile for this shape; no maker's profile id is given, so the page must go by shape.
    profileId: 'generic-trigger-squeeze-thumbstick',
    fallbackProfileIds: [],
    layout: { left: HAND, right: HAND },
  },
  supportedSessionModes: ['inline', 'immersive-vr'],
  supportedFeatures: ['viewer', 'local', 'local-floor', 'bounded-floor', 'hand-tracking'],
  supportedFrameRates: [72, 90],
  isSystemKeyboardSupported: false,
  internalNominalFrameRate: 72,
  environmentBlendModes: { 'immersive-vr': 'opaque' },
  interactionMode: 'world-space',
})

/**
 * How the emulated head sees: both eyes drawn (the emulator draws one unless told), 63 mm apart and 90 degrees tall
 * (the emulator's own defaults, written here because the scenario's parallax check leans on the first). Each eye is
 * half the window wide and all of it tall.
 */
export const HEADSET_VIEW = Object.freeze({ stereoEnabled: true, ipd: 0.063, fovy: Math.PI / 2 })

/** The emulator's version, as installed (package.json pins it exactly; the scenario prints it). */
export function emulatorVersion() {
  return JSON.parse(readFileSync(require.resolve('iwer/package.json'), 'utf8')).version
}

/**
 * Runs in the page, before its scripts (it is turned to text by headsetShim, so it reaches nothing outside itself).
 * `lib` is the emulator's exports.
 */
function install(lib, config, view) {
  // The emulator writes its device's user agent over the browser's (an own property on navigator). Its ready-made
  // devices carry a product's string there; this device is given the browser's own, and the property is then taken
  // off again, so the page profiles the machine exactly as it does in every other scenario (and a later
  // Emulation.setUserAgentOverride still shows through). What a headset's browser really reports, and what the page
  // would take it for, is something only a headset can say.
  const ownAgent = navigator.userAgent
  const device = new lib.XRDevice({ ...config, userAgent: ownAgent }, view)
  // forceInstall: headless Chromium has a navigator.xr of its own (with no immersive session to give), and the
  // emulator leaves a native one alone unless told.
  device.installRuntime({ forceInstall: true })
  try { delete navigator.userAgent } catch { /* left as the emulator wrote it: the same string */ }

  const state = {
    /** Every requestSession the page made: what it asked for and whether a user's gesture was live. */
    requests: [],
    sessions: 0,
    mode: null,
    /** Frames the sessions' own loops delivered, all sessions together, and this session's. */
    frames: 0,
    sessionFrames: 0,
    lastFrame: null,
    grantedAt: 0,
    firstFrameMs: null,
    /** The first frame's eyes, read back as it ended (a promise of eyes' statistics, or null). */
    first: null,
    /** What a frame callback threw (the emulator catches it and logs it, so no uncaught exception would show). */
    thrown: [],
    rejections: [],
    /** The page's GPU device and the session's layer, learned from the binding three makes. */
    gpu: null,
    layer: null,
    texture: null,
    /** Canvas textures taken for a canvas of the page's own, and for the emulator's. */
    flat: 0,
    shown: 0,
  }

  window.addEventListener('unhandledrejection', (e) => {
    state.rejections.push(String((e.reason && (e.reason.stack || e.reason.message)) || e.reason).slice(0, 300))
  })

  // The request, noted: a real browser grants an immersive session only inside a user's gesture, and the emulator
  // grants it anywhere, so whether the gesture was live is recorded here for the scenario to judge.
  const system = navigator.xr
  const request = system.requestSession.bind(system)
  system.requestSession = (mode, options = {}) => {
    const activation = navigator.userActivation
    state.requests.push({
      mode,
      required: Array.from(options.requiredFeatures ?? []),
      optional: Array.from(options.optionalFeatures ?? []),
      gesture: activation ? activation.isActive === true : null,
    })
    return request(mode, options).then((session) => {
      state.sessions++
      state.mode = mode
      state.sessionFrames = 0
      state.grantedAt = performance.now()
      state.firstFrameMs = null
      state.first = null
      session.addEventListener('end', () => { state.mode = null; state.layer = null; state.texture = null })
      return session
    })
  }

  // Frames are counted where the session hands them out, so a count that rises is the session's loop running, not
  // the window's. A frame's callbacks share one XRFrame, which is what tells two callbacks from two frames.
  const sessionFrame = lib.XRSession.prototype.requestAnimationFrame
  lib.XRSession.prototype.requestAnimationFrame = function (callback) {
    return sessionFrame.call(this, (time, frame) => {
      const fresh = frame !== state.lastFrame
      if (fresh) { state.lastFrame = frame; state.frames++; state.sessionFrames++ }
      try { callback(time, frame) } catch (e) {
        state.thrown.push(String((e && (e.stack || e.message)) || e).slice(0, 400))
        throw e
      }
      if (fresh && state.sessionFrames === 1) {
        state.firstFrameMs = performance.now() - state.grantedAt
        // Read now, before the next frame clears the layer: three 0.186 is known to leave a session's first frame
        // black, and the scenario records whether this page's is.
        state.first = readEyes(false).catch(() => null)
      }
    })
  }

  // three makes the binding with the page's own GPU device and asks it for the layer: both are kept, so the eyes can
  // be read from the layer's texture itself, not from a picture of a canvas.
  const Binding = globalThis.XRGPUBinding
  if (typeof Binding === 'function') {
    globalThis.XRGPUBinding = class XRGPUBinding extends Binding {
      constructor(session, gpu) { super(session, gpu); state.gpu = gpu }
      createProjectionLayer(init) {
        const layer = super.createProjectionLayer(init)
        state.layer = layer
        state.texture = null
        return layer
      }
      getViewSubImage(layer, view) {
        const image = super.getViewSubImage(layer, view)
        if (layer === state.layer) state.texture = image.colorTexture
        return image
      }
    }
  }

  // Which canvas a frame was drawn to: the emulator shows the eyes in a canvas of its own, and the page's canvas is
  // every other. After a session ends, the page's count rising again is the flat page drawing.
  if (typeof GPUCanvasContext !== 'undefined') {
    const current = GPUCanvasContext.prototype.getCurrentTexture
    GPUCanvasContext.prototype.getCurrentTexture = function () {
      const canvas = this.canvas
      if (canvas && canvas.dataset && canvas.dataset.iwerWebgpuLayer === 'true') state.shown++
      else state.flat++
      return current.call(this)
    }
  }

  /** Both eyes' texels, copied out of the layer's texture: null with no session, or `{ unread }` for a format not read here. */
  async function texels() {
    const gpu = state.gpu, texture = state.texture
    if (!gpu || !texture || !state.layer) return null
    const format = texture.format
    if (!/^(?:rgba|bgra)8unorm(?:-srgb)?$/.test(format)) return { unread: format }
    const width = texture.width, height = texture.height, count = Math.min(2, texture.depthOrArrayLayers)
    // A copy's rows are padded to a multiple of 256 bytes.
    const stride = Math.ceil((width * 4) / 256) * 256
    const buffer = gpu.createBuffer({ size: stride * height * count, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
    const encoder = gpu.createCommandEncoder()
    for (let eye = 0; eye < count; eye++) {
      encoder.copyTextureToBuffer({ texture, origin: { x: 0, y: 0, z: eye } }, { buffer, offset: eye * stride * height, bytesPerRow: stride, rowsPerImage: height }, { width, height, depthOrArrayLayers: 1 })
    }
    gpu.queue.submit([encoder.finish()])
    await buffer.mapAsync(GPUMapMode.READ)
    const bytes = new Uint8Array(buffer.getMappedRange()).slice()
    buffer.unmap()
    buffer.destroy()
    const blueFirst = format.startsWith('bgra')
    const eyes = []
    for (let eye = 0; eye < count; eye++) {
      const rgba = new Uint8ClampedArray(width * height * 4)
      for (let y = 0; y < height; y++) {
        const from = eye * stride * height + y * stride
        rgba.set(bytes.subarray(from, from + width * 4), y * width * 4)
      }
      if (blueFirst) for (let i = 0; i < rgba.length; i += 4) { const b = rgba[i]; rgba[i] = rgba[i + 2]; rgba[i + 2] = b }
      eyes.push(rgba)
    }
    return { width, height, format, eyes }
  }

  const GRID = { across: 16, down: 12 }
  const light = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b

  /** One eye as numbers: its mean colour, how far apart its darkest and lightest grid cells are, how many colours the cells hold. */
  function eyeStats(rgba, width, height) {
    const cells = new Float64Array(GRID.across * GRID.down * 3)
    const counts = new Uint32Array(GRID.across * GRID.down)
    let alphaLow = 255, alphaHigh = 0
    for (let y = 0; y < height; y++) {
      const cy = Math.min(GRID.down - 1, Math.floor((y * GRID.down) / height))
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4, c = cy * GRID.across + Math.min(GRID.across - 1, Math.floor((x * GRID.across) / width))
        cells[c * 3] += rgba[i]; cells[c * 3 + 1] += rgba[i + 1]; cells[c * 3 + 2] += rgba[i + 2]
        counts[c]++
        const a = rgba[i + 3]
        if (a < alphaLow) alphaLow = a
        if (a > alphaHigh) alphaHigh = a
      }
    }
    const grid = []
    const colours = new Set()
    let low = 255, high = 0
    const mean = [0, 0, 0]
    for (let c = 0; c < counts.length; c++) {
      const n = Math.max(1, counts[c])
      const r = cells[c * 3] / n, g = cells[c * 3 + 1] / n, b = cells[c * 3 + 2] / n
      grid.push([Math.round(r), Math.round(g), Math.round(b)])
      // Sixteen steps a channel: two cells count as two colours only when they are visibly apart.
      colours.add(`${r >> 4},${g >> 4},${b >> 4}`)
      const l = light(r, g, b)
      if (l < low) low = l
      if (l > high) high = l
      mean[0] += r / counts.length; mean[1] += g / counts.length; mean[2] += b / counts.length
    }
    return { mean: mean.map(Math.round), spread: Math.round(high - low), colours: colours.size, alpha: [alphaLow, alphaHigh], grid }
  }

  /**
   * How far the right eye's picture stands to the left of the left eye's, in pixels, over the rows from `top` to
   * `bottom`: the shift of the right eye (tried from 2 * reach to the left to `reach` to the right) at which the two
   * differ least, and by how much less than with no shift. Something near is further left in the right eye than
   * something far, and by more the nearer it is: that is parallax, and swapped eyes would turn its sign.
   */
  function shiftOf(left, right, width, top, bottom, reach) {
    let best = 0, least = Infinity, unshifted = 0
    for (let s = -reach; s <= 2 * reach; s++) {
      let sum = 0, n = 0
      for (let y = top; y < bottom; y += 2) {
        for (let x = 2 * reach; x < width - 2 * reach; x += 2) {
          const i = (y * width + x) * 4, j = (y * width + x - s) * 4
          sum += Math.abs(light(left[i], left[i + 1], left[i + 2]) - light(right[j], right[j + 1], right[j + 2]))
          n++
        }
      }
      const cost = n ? sum / n : Infinity
      if (s === 0) unshifted = cost
      if (cost < least) { least = cost; best = s }
    }
    return { shift: best, cost: Number(least.toFixed(2)), unshifted: Number(unshifted.toFixed(2)) }
  }

  /** The two eyes against each other: the share of pixels that differ, how far apart the coarse grids are, and the shifts. */
  function between(a, b, width, height, gridA, gridB) {
    let differ = 0
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) > 16 || Math.abs(a[i + 1] - b[i + 1]) > 16 || Math.abs(a[i + 2] - b[i + 2]) > 16) differ++
    }
    let apart = 0
    for (let c = 0; c < gridA.length; c++) for (let k = 0; k < 3; k++) apart += Math.abs(gridA[c][k] - gridB[c][k]) / (gridA.length * 3)
    const reach = Math.max(4, Math.round(width / 20))
    return {
      differ: Number((differ / (a.length / 4)).toFixed(4)),
      apart: Number(apart.toFixed(2)),
      // The lowest third looks at the ground by the feet, the top third at what is far or sky.
      near: shiftOf(a, b, width, Math.floor((height * 2) / 3), height, reach),
      far: shiftOf(a, b, width, 0, Math.floor(height / 3), reach),
    }
  }

  /** Both eyes side by side as a PNG data URL (opaque: what the texture's colour holds, whatever its alpha). */
  function picture(eyes, width, height) {
    const canvas = document.createElement('canvas')
    canvas.width = width * eyes.length
    canvas.height = height
    const context = canvas.getContext('2d')
    eyes.forEach((rgba, k) => {
      const opaque = new Uint8ClampedArray(rgba)
      for (let i = 3; i < opaque.length; i += 4) opaque[i] = 255
      context.putImageData(new ImageData(opaque, width, height), k * width, 0)
    })
    return canvas.toDataURL('image/png')
  }

  /** A picture that is no eye, a data URL (the scenario's screenshot of the flat page), as texels. */
  async function texelsOf(url) {
    const image = new Image()
    image.src = url
    await image.decode()
    const width = image.naturalWidth, height = image.naturalHeight
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    return { width, height, rgba: context.getImageData(0, 0, width, height).data }
  }

  /** An eye's statistics for such a picture. */
  async function statsOf(url) {
    const { width, height, rgba } = await texelsOf(url)
    return { width, height, ...eyeStats(rgba, width, height) }
  }

  /**
   * The mean colours a picture holds over a grid of directions, `wide` and `tall` the tangents the grid reaches to either
   * side of straight ahead. `half` is the tangent the picture's own upper edge stands at, so two pictures of different
   * shapes and fields of view, taken from one place and one way, are read over the same directions.
   */
  function directions(rgba, width, height, half, wide, tall) {
    const cells = [], scale = height / (2 * half)
    const edge = (middle, reach, k, of, most) => Math.max(0, Math.min(most, Math.round(middle + scale * reach * ((2 * k) / of - 1))))
    for (let down = 0; down < GRID.down; down++) {
      for (let across = 0; across < GRID.across; across++) {
        const sum = [0, 0, 0]
        let n = 0
        for (let y = edge(height / 2, tall, down, GRID.down, height); y < edge(height / 2, tall, down + 1, GRID.down, height); y++) {
          for (let x = edge(width / 2, wide, across, GRID.across, width); x < edge(width / 2, wide, across + 1, GRID.across, width); x++, n++) {
            for (let k = 0; k < 3; k++) sum[k] += rgba[(y * width + x) * 4 + k]
          }
        }
        cells.push(sum.map((v) => v / Math.max(1, n)))
      }
    }
    return cells
  }

  /**
   * How much of what each eye sees a flat picture from the same place shows too: over the directions both look in, the
   * share whose mean colours lie within `apart` of 255 of each other on every channel. `fov` is the flat picture's
   * field of view, top to bottom, degrees. Null with no session's layer to read.
   */
  async function agreement(url, fov, apart) {
    const read = await texels(), flat = await texelsOf(url)
    if (!read || read.unread) return null
    const eyeHalf = Math.tan(view.fovy / 2), flatHalf = Math.tan((fov * Math.PI) / 360)
    const wide = Math.min((eyeHalf * read.width) / read.height, (flatHalf * flat.width) / flat.height), tall = Math.min(eyeHalf, flatHalf)
    const want = directions(flat.rgba, flat.width, flat.height, flatHalf, wide, tall)
    return read.eyes.map((rgba) => {
      const got = directions(rgba, read.width, read.height, eyeHalf, wide, tall)
      return Number((got.filter((cell, i) => cell.every((v, k) => Math.abs(v - want[i][k]) <= apart)).length / got.length).toFixed(3))
    })
  }

  async function readEyes(withPicture) {
    const read = await texels()
    if (!read || read.unread) return read
    const { width, height, format, eyes } = read
    const stats = eyes.map((rgba) => eyeStats(rgba, width, height))
    const out = { width, height, format, frame: state.sessionFrames, left: stats[0], right: stats[1] ?? null }
    if (eyes.length > 1) out.between = between(eyes[0], eyes[1], width, height, stats[0].grid, stats[1].grid)
    if (withPicture) out.png = picture(eyes, width, height)
    return out
  }

  const BUTTONS = { trigger: 'trigger', squeeze: 'squeeze', thumbstick: 'thumbstick', lower: 'lower-button', upper: 'upper-button' }
  const pose = (thing, x, y, z, yawDeg, pitchDeg) => {
    thing.position.set(x, y, z)
    const q = lib.eulerToQuat({ yaw: yawDeg, pitch: pitchDeg, roll: 0 })
    thing.quaternion.set(q.x, q.y, q.z, q.w)
  }

  window.__headset = Object.freeze({
    name: config.name,
    emulator: device.version,
    /** The user agent the browser gave before the emulator was installed, and whether navigator's is its own again. */
    agent: () => ({ own: ownAgent, now: navigator.userAgent, restored: !Object.hasOwn(navigator, 'userAgent') && navigator.userAgent === ownAgent }),
    /**
     * A hand's controller ('left' or 'right'). stick(x, y): the thumbstick, +x right and +y down as a pad's, each in
     * -1..1. press(button, on): 'trigger', 'squeeze', 'thumbstick', 'lower' or 'upper'; `on` true, false, or 0..1 for
     * the trigger and the squeeze. Both are read by the session's next frame. place(...) moves the hand.
     */
    controller(hand) {
      const c = device.controllers[hand]
      if (!c) throw new Error(`the emulated headset has no ${hand} controller`)
      return {
        stick(x, y) { c.updateAxes('thumbstick', x, y) },
        press(button, on = true) {
          if (!BUTTONS[button]) throw new Error(`no button '${button}': trigger, squeeze, thumbstick, lower or upper`)
          c.updateButtonValue(BUTTONS[button], on === true ? 1 : on === false ? 0 : Number(on))
        },
        place(x, y, z, yawDeg = 0, pitchDeg = 0) { pose(c, x, y, z, yawDeg, pitchDeg) },
        connect(on = true) { c.connected = on },
      }
    },
    /** The head in the headset's own space: metres (the floor is y = 0), then degrees, yaw to the left and pitch up. */
    head(x, y, z, yawDeg = 0, pitchDeg = 0) { pose(device, x, y, z, yawDeg, pitchDeg) },
    /**
     * Both eyes read back from the layer's texture: per eye its mean colour, `spread` (the lightest grid cell's
     * luminance less the darkest's, 0 for one flat colour), `colours` (distinct cell colours), its alpha range and
     * the 16 by 12 grid; `between` them the share of pixels that differ, how far apart the grids are, and the
     * sideways shift of what is near and what is far; `png` both eyes side by side as a data URL unless `picture` is
     * false. Null with no session's layer.
     */
    eyes: (picture = true) => readEyes(picture),
    /** What eyes() says of one eye, said of any picture handed in as a data URL: the scenario judges its screenshot of the flat page so. */
    look: (url) => statsOf(url),
    /**
     * Each eye against a picture of the flat page from the same place, looking the same way (a data URL, its vertical
     * field of view in degrees): the share of the view, 0 to 1, whose colours are within `apart` of 255 of the flat
     * page's, as [left, right]. The statistics above know a picture from none; only this knows the right one.
     */
    agree: (url, fov, apart = 20) => agreement(url, fov, apart),
    /** The same statistics for the session's first frame, read as it ended (no picture); null before one. */
    firstFrame: async () => ({ ms: state.firstFrameMs, eyes: state.first ? await state.first : null }),
    /** Frames the sessions' own loops have delivered since the page loaded. */
    frames: () => state.frames,
    /** The session as the page was given it, or null: its mode, its features, its sources by shape, its frames so far. */
    session() {
      const s = device.activeSession
      if (!s) return null
      return {
        mode: state.mode,
        features: Array.from(s.enabledFeatures ?? []),
        blend: s.environmentBlendMode,
        visibility: s.visibilityState,
        frames: state.sessionFrames,
        layer: state.layer ? { width: state.layer.textureWidth, height: state.layer.textureHeight, format: state.texture ? state.texture.format : null } : null,
        sources: Array.from(s.inputSources).map((src) => ({
          hand: src.handedness, ray: src.targetRayMode, profiles: Array.from(src.profiles),
          mapping: src.gamepad ? src.gamepad.mapping : null, buttons: src.gamepad ? src.gamepad.buttons.length : 0, axes: src.gamepad ? src.gamepad.axes.length : 0,
        })),
      }
    },
    /** Every session request the page made, with whether a user's gesture was live when it asked. */
    requests: () => state.requests.map((r) => ({ ...r })),
    sessions: () => state.sessions,
    /** Ends the session from the headset's side, as its system menu's Quit or taking it off does. */
    end() { const s = device.activeSession; return s ? s.end().then(() => true) : Promise.resolve(false) },
    /** The session's visibility, as the system's menu over the city changes it: 'visible', 'visible-blurred' or 'hidden'. */
    visibility(to) { device.updateVisibilityState(to) },
    /** The headset's own recentre: the head back over the origin facing forward, and the spaces told (their reset event). */
    recentre() { device.recenter() },
    /** Canvas textures taken so far: `flat` for the page's own canvases, `shown` for the emulator's picture of the eyes. */
    draws: () => ({ flat: state.flat, shown: state.shown }),
    /** What frame callbacks threw and what promises were rejected with nobody listening. */
    faults: () => ({ thrown: state.thrown.slice(), rejections: state.rejections.slice() }),
  })
}

/**
 * The script to run before the page's own (Page.addScriptToEvaluateOnNewDocument): the emulator's browser build, read
 * here from node_modules, then `install` with the headset above. The build is a universal module: with `exports` and
 * `module` in scope it fills `exports` and adds no global to the page. Built when asked for, so a run without this
 * scenario reads nothing.
 */
export function headsetShim() {
  const build = readFileSync(require.resolve('iwer/build/iwer.js'), 'utf8')
  // The semicolon is needed: the build opens with a parenthesis, which would otherwise call the line before it.
  return `(() => {
const exports = {}, module = { exports };
${build}
;(${install.toString()})(module.exports, ${JSON.stringify(HEADSET)}, ${JSON.stringify(HEADSET_VIEW)})
})()`
}
