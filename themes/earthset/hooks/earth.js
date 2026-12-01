import { fxParts } from './activity.js'
import { EARTH, FX, TEMPLATE } from './scenes.js'

/** Earth moves in 5 % steps, so the backdrop redraws only when the change shows. */
export const STEP = 5

/** One full turn of the galaxy, in seconds (the scene's CSS says the same). */
const GALAXY_TURN = 600

export function snapPercent(percent) {
  return Math.max(0, Math.min(100, Math.round(percent / STEP) * STEP))
}

/** 0 % high in the sky; 70 % its lower edge meets the horizon; 100 % a sliver left. */
export function earthY(percent) {
  const p = Math.max(0, Math.min(100, percent))

  if (p <= 70) {
    return EARTH.high + (EARTH.touch - EARTH.high) * (p / 70)
  }

  return EARTH.touch + (EARTH.set - EARTH.touch) * ((p - 70) / 30)
}

// ---------------------------------------------------------------- day and night

const r = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d
const RAD = Math.PI / 180
// Samples of the cycle; each stretch between them steps every 0.1 s.
const NIGHT_SAMPLES = 48

/**
 * Where the night lies on each pixel row, in the row's own 0..1 units, when the sun has moved
 * `deg` degrees round from behind the viewer: for the first half night reaches in from the left
 * limb, for the second it draws back off the right one. Every row shares the fraction, which is
 * where a sphere's day/night line falls.
 */
export function nightSpan(deg) {
  const d = ((deg % 360) + 360) % 360
  const c = Math.cos(d * RAD)

  return d <= 180 ? [0, (1 - c) / 2] : [(1 + c) / 2, 1]
}

// The dusk: a little wider than the night, on the day side, and only as wide as there is night.
function duskSpan(deg) {
  const [a, b] = nightSpan(deg)
  const reach = 0.08 * Math.min(1, (b - a) * 5)
  const d = ((deg % 360) + 360) % 360

  return d <= 180 ? [0, Math.min(1, b + reach)] : [Math.max(0, a - reach), 1]
}

// Keyframe times (0..100) for a cycle that starts now at `deg0`, with the wrap at 360 degrees
// pinned exactly so the strip jumps from one empty end to the other unseen.
function cycleFrames(deg0, span) {
  const frames = []

  for (let j = 0; j <= NIGHT_SAMPLES; j++) {
    frames.push([(j / NIGHT_SAMPLES) * 100, deg0 + (360 * j) / NIGHT_SAMPLES])
  }
  const wrapAt = ((360 - deg0) / 360) * 100

  if (wrapAt > 0 && wrapAt < 100) {
    frames.push([wrapAt, 359.999], [wrapAt + 0.001, 360])
  }
  return frames
    .sort((p, q) => p[0] - q[0])
    .map(([t, deg]) => {
      const [a, b] = span(deg)

      return `${r(t, 3)}%{transform:translateX(${r(a)}px) scaleX(${r(b - a)})}`
    })
    .join('')
}

// Each city light is on while the night covers its spot: from when the night reaches it to
// when the night draws back past it, fading over a few seconds at each end.
function lightFrames(u, deg0) {
  const on = Math.acos(1 - 2 * u) / RAD
  const off = 360 - Math.acos(2 * u - 1) / RAD
  const at = (deg) => ((((deg - deg0) % 360) + 360) % 360) / 3.6
  const [tOn, tOff] = [at(on), at(off)]
  const fade = 1.5
  const points = tOn < tOff
    ? [[0, 0], [tOn, 0], [tOn + fade, 1], [tOff, 1], [tOff + fade, 0], [100, 0]]
    : [[0, 1], [tOff, 1], [tOff + fade, 0], [tOn, 0], [tOn + fade, 1], [100, 1]]

  return points
    .map(([t, o]) => [Math.min(100, Math.max(0, t)), o])
    .map(([t, o]) => `${r(t, 3)}%{opacity:${o}}`)
    .join('')
}

/**
 * The day/night cycle for a drawing at `nowMs`: CSS that starts every strip and city light at
 * the phase the clock has reached and runs one full cycle from there, so no redraw can turn it
 * back. The cycle is FX.earthNight.cycle seconds long.
 */
export function nightCss(nowMs) {
  const cycle = FX.earthNight.cycle
  const deg0 = (((nowMs / 1000) % cycle) / cycle) * 360
  const steps = Math.max(1, Math.round(cycle / NIGHT_SAMPLES / 0.1))
  let css =
    `@keyframes nt{${cycleFrames(deg0, nightSpan)}}@keyframes dk{${cycleFrames(deg0, duskSpan)}}` +
    `.nt{animation:nt ${cycle}s steps(${steps}) infinite}.dk{animation:dk ${cycle}s steps(${steps}) infinite}`

  FX.earthNight.lights.forEach((u, i) => {
    css += `@keyframes c${i}{${lightFrames(u, deg0)}}.c${i}{animation:c${i} ${cycle}s steps(${steps * 2}) infinite}`
  })
  return css
}

/**
 * The clouds' drift for a drawing at `nowMs`: a steady glide, a tiny step every 0.1 s, a full lap
 * of the repeating pattern per cycle, starting from where the clock says the drift has got to.
 */
export function cloudCss(nowMs) {
  const { cycle, period } = FX.earthNight.clouds
  const x0 = Math.round(((((nowMs / 1000) % cycle) / cycle) * period) * 100) / 100

  return `@keyframes cl{0%{transform:translateX(${x0}px)}100%{transform:translateX(${Math.round((x0 + period) * 100) / 100}px)}}` +
    `.cl{animation:cl ${cycle}s steps(${Math.round(cycle / 0.1)}) infinite}`
}

/**
 * The scene as an SVG document. `nowMs` keeps the slow motions going across redraws: the
 * galaxy starts at the angle the clock says it has reached, and the day/night cycle and the
 * clouds at their phase, so a redraw never turns any of them back.
 */
export function sceneSvg(percent, nowMs, activity) {
  // Whole art pixels, so the Earth stays on the scene's pixel grid.
  const y = Math.round(earthY(percent) / EARTH.pixel) * EARTH.pixel
  const angle = Math.round((((nowMs / 1000) % GALAXY_TURN) / GALAXY_TURN) * 36000) / 100

  const fx = activity ? fxParts(activity, nowMs) : { css: '', sky: '', earth: '', crew: '', rovers: '' }
  const fill = {
    __EY__: String(Math.round(y)),
    __GA__: String(angle),
    __FXCSS__: nightCss(nowMs) + cloudCss(nowMs) + fx.css,
    __SKYFX__: fx.sky,
    __EARTHFX__: fx.earth,
    __CREW__: fx.crew,
    __ROVERS__: fx.rovers,
  }

  return TEMPLATE.replace(/__(EY|GA|FXCSS|SKYFX|EARTHFX|CREW|ROVERS)__/g, (token) => fill[token])
}
