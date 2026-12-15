// The desktop glitches out while the conversation compacts: bands of it tear sideways with pink
// and cyan fringes, scanlines come up, and a tracking line rolls slowly down, building over a
// couple of seconds and settling to a gentle drift; a "Compacting conversation" dialog waits in
// the middle (hooks/scene-builder.js draws it). When compaction is done the dialog closes and the
// bands slide back, one after another, until the desktop is clean.
//
// Nothing strobes: each band moves at most a few times a second, and everything fades rather than
// flashes. The desktop runs on underneath the whole time; the tears are copies of it, so when they
// go everything is where it would have been.
//
// A compaction the theme only notices afterwards (in the next reply) gets a short burst instead,
// with no dialog. Plain functions of the clock (epoch ms); the hooks module keeps the state.

import { f } from './lib.js'

// Seconds: the glitch building in, settling to its drift, and clearing; a short burst's build and
// hold. A compaction that never says it finished stops glitching after STUCK_MS.
export const GLITCH = { in: 2, settle: 1, out: 1.5, burst: 1, burstHold: 0.8 }
const STUCK_MS = 10 * 60 * 1000

/** A compaction starts: the glitch builds in, unless one is under way already. */
export function glitchStart(glitch, now) {
  return glitchShown(glitch, now) && glitch.done === null ? glitch : { at: now, done: null, short: false }
}

/** The compaction is done: the glitch clears, once it has finished building in. */
export function glitchDone(glitch, now) {
  return glitch && glitch.done === null ? { ...glitch, done: Math.max(now, glitch.at + GLITCH.in * 1000) } : glitch
}

/** A compaction noticed only afterwards: a short burst, unless a glitch is under way. */
export function glitchBurst(glitch, now) {
  return glitchShown(glitch, now) ? glitch : { at: now, done: now + (GLITCH.burst + GLITCH.burstHold) * 1000, short: true }
}

/** When a glitch is over, or null while its compaction runs. */
export function glitchEnd(glitch) {
  return glitch.done === null ? null : glitch.done + GLITCH.out * 1000
}

/** Whether a glitch is to be drawn at `now`. */
export function glitchShown(glitch, now) {
  if (!glitch) {
    return false
  }
  const end = glitchEnd(glitch)

  return end === null ? now - glitch.at < STUCK_MS : now < end
}

// The torn bands: where each lies (y and height), how far it tears at most, and which fringe it
// takes. Each tears on its own loop of a few seconds, at most about two moves a second.
const BANDS = [
  [96, 44, 22, 0],
  [300, 30, -16, 1],
  [452, 64, 28, 0],
  [618, 36, -20, 1],
  [806, 52, 14, 0],
]
const TEAR = [0, 0.35, -0.6, 1, 0, -0.8, 0.45, 0]
const TEAR_SECONDS = 3.6

// How strongly band `k` shows `t` seconds into the glitch, while compaction runs: in one after
// another, then easing back to a drift.
function bandLevel(k, t, short) {
  const build = short ? GLITCH.burst : GLITCH.in
  const from = (k / BANDS.length) * build * 0.7
  const rise = build - from

  if (t <= from) {
    return 0
  }
  if (t < build) {
    return (t - from) / rise
  }
  return short ? 1 : 1 - 0.4 * Math.min(1, (t - build) / GLITCH.settle)
}

/**
 * The glitch drawn at `now`, over the desktop group `#desk`: `defs` for the scene's defs, `over`
 * for above the desktop, and the CSS. `loop(period, ahead)` places a loop where the clock has it.
 */
export function glitchSvg(glitch, now, loop, width, height) {
  const t0 = (glitch.at - now) / 1000
  const short = glitch.short === true
  let defs =
    `<filter id="gpk"><feColorMatrix type="matrix" values="1 0 0 0 .08 0 .35 0 0 0 0 0 1 0 .1 0 0 0 1 0"/></filter>` +
    `<filter id="gcy"><feColorMatrix type="matrix" values=".3 0 0 0 0 0 1 0 0 .06 0 0 1 0 .1 0 0 0 1 0"/></filter>` +
    `<pattern id="gscan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.5" fill="#000000"/></pattern>` +
    `<linearGradient id="gtrack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset=".5" stop-color="#d8e8ff" stop-opacity=".14"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>`
  let css = ''
  let over = ''
  const done = glitch.done === null ? null : (glitch.done - now) / 1000
  const build = short ? GLITCH.burst : GLITCH.in

  BANDS.forEach(([y, h, reach, tint], k) => {
    defs += `<clipPath id="gb${k}"><rect x="0" y="${y}" width="${width}" height="${h}"/></clipPath>`
    css += `@keyframes gt${k}{${TEAR.map((v, i) => `${f((i / (TEAR.length - 1)) * 100)}%{transform:translateX(${f(v * reach)}px)}`).join('')}}`
    // Its strength: in and settling while compaction runs; from wherever it stands then down to
    // nothing once it is done, the last band in going first.
    const steps = 12
    const total = build + (short ? 0 : GLITCH.settle)
    let envelope = `@keyframes ge${k}{${Array.from({ length: steps + 1 }, (_, i) => `${f((i / steps) * 100)}%{opacity:${f(bandLevel(k, (i / steps) * total, short))}}`).join('')}}`
    let play = `ge${k} ${f(total)}s linear ${f(t0)}s 1 both`

    if (done !== null) {
      const level = bandLevel(k, done - t0, short)
      const lag = ((BANDS.length - 1 - k) / BANDS.length) * GLITCH.out * 0.5

      envelope += `@keyframes go${k}{0%{opacity:${f(level)}}${f((lag / GLITCH.out) * 100)}%{opacity:${f(level)}}100%{opacity:0}}`
      play = `go${k} ${GLITCH.out}s linear ${f(done)}s 1 both`
    }
    css += envelope
    over += `<g clip-path="url(#gb${k})" opacity="0" style="animation:${play}"><use href="#desk" filter="url(#${tint ? 'gcy' : 'gpk'})" style="animation:gt${k} ${TEAR_SECONDS}s steps(1,end) ${loop(TEAR_SECONDS, k * 0.9)} infinite"/></g>`
  })

  // The scanlines and the rolling tracking line, fading in with the glitch and out after it.
  const total = build + (short ? 0 : GLITCH.settle)
  const veilFrames = (peak, rest) =>
    done === null
      ? `0%{opacity:0}${f((build / total) * 100)}%{opacity:${peak}}100%{opacity:${rest}}`
      : `0%{opacity:${rest}}100%{opacity:0}`
  const veilPlay = (name) => (done === null ? `${name} ${f(total)}s linear ${f(t0)}s 1 both` : `${name} ${GLITCH.out}s linear ${f(done)}s 1 both`)

  css += `@keyframes gsv{${veilFrames(0.24, short ? 0.24 : 0.16)}}@keyframes gtv{${veilFrames(1, short ? 1 : 0.7)}}@keyframes groll{from{transform:translateY(-80px)}to{transform:translateY(${height + 80}px)}}`
  over += `<rect width="${width}" height="${height}" fill="url(#gscan)" opacity="0" style="animation:${veilPlay('gsv')}"/>`
  over += `<g opacity="0" style="animation:${veilPlay('gtv')}"><rect width="${width}" height="70" fill="url(#gtrack)" style="animation:groll 8s steps(80) ${loop(8)} infinite"/></g>`

  return { defs, over, css }
}

/** When the dialog shows, as a delay in seconds from `now`, while compaction runs; null for none. */
export function dialogFrom(glitch, now) {
  if (glitch.short === true || glitch.done !== null) {
    return null
  }
  return f((glitch.at - now) / 1000 + GLITCH.in * 0.6)
}
