import { fxParts, sceneTime } from './activity.js'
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

// ---------------------------------------------------------------- Earth's glide

const clamp01 = (k) => Math.min(1, Math.max(0, k))
const smooth = (k) => k * k * (3 - 2 * k)

/** Where Earth sits for a percentage: whole art pixels, so it rests on the scene's pixel grid. */
export function earthTarget(percent) {
  return Math.round(earthY(percent) / EARTH.pixel) * EARTH.pixel
}

/** Where a glide has Earth at `sceneMs`: eased in and out from `from` to `to`. */
export function earthAt(glide, sceneMs) {
  const k = glide.dur > 0 ? clamp01((sceneMs - glide.at) / (glide.dur * 1000)) : 1

  return glide.from + (glide.to - glide.from) * smooth(k)
}

/**
 * Earth's move to `to` (a height from earthTarget), started at `sceneMs` on the scene's clock:
 * from wherever it is now, so a new height mid-glide carries on from there. A 5 % step (about
 * 31 units) takes 4 s, longer moves up to 20 s. The same `prev` when it is already headed there;
 * with no `prev` (the session just opened), Earth is put straight there.
 */
export function earthGlide(prev, to, sceneMs) {
  if (prev && prev.to === to) {
    return prev
  }
  const from = prev ? Math.round(earthAt(prev, sceneMs) * 100) / 100 : to
  const dur = from === to ? 0 : Math.min(20, Math.max(4, Math.abs(to - from) / 8))

  return { from, to, at: sceneMs, dur }
}

/** When a glide is over, on the scene's clock. */
export function earthGlideEnd(glide) {
  return glide.at + glide.dur * 1000
}

// The rest of a glide as CSS: from where Earth is at `sceneMs` to where it ends, over the seconds
// left, on the 0.1 s tick. Nothing when it is over.
function earthCss(glide, sceneMs) {
  const k0 = glide.dur > 0 ? clamp01((sceneMs - glide.at) / (glide.dur * 1000)) : 1
  const left = Math.round(glide.dur * (1 - k0) * 10) / 10

  if (left < 0.1) {
    return ''
  }
  const samples = 12
  const frames = Array.from({ length: samples + 1 }, (_, j) => {
    const k = k0 + ((1 - k0) * j) / samples
    const y = glide.from + (glide.to - glide.from) * smooth(k)

    return `${r((j / samples) * 100, 2)}%{transform:translate(${EARTH.x}px,${r(y, 2)}px)}`
  }).join('')

  return `@keyframes em{${frames}}.em{animation:em ${left}s steps(${Math.max(1, Math.round(left / samples / 0.1))}) 1 forwards}`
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
// when the night draws back past it, fading over a few seconds at each end. Its opacity at
// keyframe times 0..100, for a cycle that starts now at `deg0`.
function lightPoints(u, deg0) {
  const on = Math.acos(1 - 2 * u) / RAD
  const off = 360 - Math.acos(2 * u - 1) / RAD
  const at = (deg) => ((((deg - deg0) % 360) + 360) % 360) / 3.6
  const [tOn, tOff] = [at(on), at(off)]
  const fade = 1.5
  const points = tOn < tOff
    ? [[0, 0], [tOn, 0], [tOn + fade, 1], [tOff, 1], [tOff + fade, 0], [100, 0]]
    : [[0, 1], [tOff, 1], [tOff + fade, 0], [tOn, 0], [tOn + fade, 1], [100, 1]]

  return points.map(([t, o]) => [Math.min(100, Math.max(0, t)), o])
}

function lightFrames(u, deg0) {
  return lightPoints(u, deg0)
    .map(([t, o]) => `${r(t, 3)}%{opacity:${o}}`)
    .join('')
}

function nightDeg(nowMs) {
  const cycle = FX.earthNight.cycle

  return (((nowMs / 1000) % cycle) / cycle) * 360
}

function cloudX(nowMs) {
  const { cycle, period } = FX.earthNight.clouds

  return Math.round(((((nowMs / 1000) % cycle) / cycle) * period) * 100) / 100
}

/**
 * Where the night, the dusk, each city light and the clouds start a drawing at `nowMs`, written
 * into the plain markup: what a still copy of the scene shows, and reduced motion. The moving
 * scene starts from the same place, as its keyframes begin there.
 */
export function restState(nowMs) {
  const deg0 = nightDeg(nowMs)
  const strip = ([a, b]) => `translate(${r(a)} 0) scale(${r(b - a)} 1)`

  return {
    night: strip(nightSpan(deg0)),
    dusk: strip(duskSpan(deg0)),
    lights: FX.earthNight.lights.map((u) => lightPoints(u, deg0)[0]?.[1] ?? 0),
    clouds: cloudX(nowMs),
  }
}

/**
 * The day/night cycle for a drawing at `nowMs`: CSS that starts every strip and city light at
 * the phase the clock has reached and runs one full cycle from there, so no redraw can turn it
 * back. The cycle is FX.earthNight.cycle seconds long.
 */
export function nightCss(nowMs) {
  const cycle = FX.earthNight.cycle
  const deg0 = nightDeg(nowMs)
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
  const x0 = cloudX(nowMs)

  return `@keyframes cl{0%{transform:translateX(${x0}px)}100%{transform:translateX(${Math.round((x0 + period) * 100) / 100}px)}}` +
    `.cl{animation:cl ${cycle}s steps(${Math.round(cycle / 0.1)}) infinite}`
}

// ---------------------------------------------------------------- the lander's fuel gauge

function hslHex(hue, s, l) {
  const k = (n) => (n + hue / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const channel = (n) => Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))) * 255)

  return `#${[0, 8, 4].map((n) => channel(n).toString(16).padStart(2, '0')).join('')}`
}

/** The gauge's color with `used` % of the 5-hour limit used: green, through yellow and orange, to red at 99 %. */
export function fuelColor(used) {
  return hslHex(120 * (1 - Math.min(99, Math.max(0, used)) / 99), 0.62, 0.52)
}

/**
 * The 5-hour usage limit as the lander's fuel gauge, along the middle of its gold band: full and
 * green with nothing used, shorter and warmer as the limit is used, down to a one-pixel red sliver
 * at the end. `used` is a percentage, or -1 before the first reading, which draws no gauge.
 */
export function fuelSvg(used) {
  if (!(used >= 0)) {
    return ''
  }
  const [x, y, cells] = FX.fuelGauge
  const p = EARTH.pixel
  const u = Math.min(100, used)
  const filled = Math.max(1, Math.ceil(((100 - u) / 100) * cells - 1e-9))

  return `<rect x="${x}" y="${y}" width="${cells * p}" height="${p}" fill="#1b1d2e"/>` +
    `<rect x="${x}" y="${y}" width="${filled * p}" height="${p}" fill="${fuelColor(u)}"/>`
}

// ---------------------------------------------------------------- the twinkle

/**
 * Each star group's twinkle for a drawing at `sceneMs`: where in its period it starts (its
 * phase from the scene's clock, plus the group's own offset, on the 0.1 s tick) and its
 * brightness there, which the plain markup holds. The keyframes go 1, down to .15 halfway, and
 * back, stepping within each half.
 */
export function twinkle(sceneMs) {
  return FX.twinkle.map(([period, lead]) => {
    let at = Math.round(((((sceneMs / 1000 + lead) % period) + period) % period) * 10) / 10

    if (at >= period) {
      at = 0
    }
    const steps = period * 10
    const k = at / period
    const half = (q) => Math.floor(q * steps + 1e-9) / steps
    const level = k < 0.5 ? 1 - 0.85 * half(k / 0.5) : 0.15 + 0.85 * half((k - 0.5) / 0.5)

    return { period, at, level: Math.round(level * 100) / 100 }
  })
}

function twinkleCss(sceneMs) {
  return twinkle(sceneMs)
    .map(({ period, at }, i) => `.t${i + 1}{animation:tw ${period}s steps(${period * 10})${at > 0 ? ` -${at}s` : ''} infinite}`)
    .join('')
}

// A dim satellite coasts below the galaxy for 72 seconds every 12 minutes. It waits
// offstage for the rest of the orbit. The still frame uses the same 0.1 s tick.
function satellite(sceneMs) {
  const cycle = 720
  const flight = 72
  const tick = Math.round(sceneMs / 100) % (cycle * 10)
  const flightTicks = flight * 10
  const position = (k, unit) => `translate(${r(-40 + 1650 * k, 2)}${unit},${r(670 - 110 * k, 2)}${unit})`

  return {
    css: `@keyframes orbit{0%{transform:${position(0, 'px')}}${100 * flight / cycle}%,100%{transform:${position(1, 'px')}}}` +
      `.sat{animation:orbit ${cycle}s steps(${flightTicks}) -${tick / 10}s infinite}`,
    svg: `<g class="sat" opacity=".65" transform="${position(Math.min(1, tick / flightTicks), '')}">${FX.satellite}</g>`,
  }
}

// ---------------------------------------------------------------- the still scene

// What the app takes out of a scene to show it still: every animation and transition.
const MOTION_PROP = /^(?:-[a-z]+-)?(?:animation|transition)(?:-|$)/i

/** CSS with its motion taken out, as the app's still frame does: no @-rules, no animation. */
export function stillCss(css) {
  let out = ''
  let i = 0

  while (i < css.length) {
    const open = css.indexOf('{', i)

    if (open < 0) {
      break
    }
    let depth = 1
    let j = open + 1

    for (; j < css.length && depth > 0; j++) {
      depth += css[j] === '{' ? 1 : css[j] === '}' ? -1 : 0
    }
    const head = css.slice(i, open).trim()
    const body = css.slice(open + 1, j - 1)

    i = j
    if (head.startsWith('@')) {
      continue
    }
    const kept = body.split(';').filter((d) => d.trim() !== '' && !MOTION_PROP.test(d.split(':')[0]?.trim() ?? ''))

    if (kept.length > 0) {
      out += `${head}{${kept.join(';')}}`
    }
  }
  return out
}

// Markup with the motion taken out of its style attributes.
function stillMarkup(svg) {
  return svg.replace(/ style="([^"]*)"/g, (_, style) => {
    const kept = style.split(';').filter((d) => d.trim() !== '' && !MOTION_PROP.test(d.split(':')[0]?.trim() ?? ''))

    return kept.length > 0 ? ` style="${kept.join(';')}"` : ''
  })
}

// A rule that matches nothing: it makes a still-looking drawing count as moving, so the app keeps
// playing it (and keeps its still frame of the scene up to date) in the second before the shader.
const HOLD_CSS = '.hold-still{animation:hold-still 9s infinite}@keyframes hold-still{to{opacity:1}}'

/**
 * The scene as an SVG document. The slow loops carry on across redraws: the galaxy starts at the
 * angle its clock says it has reached, and the day/night cycle and the clouds at their phase, so a
 * redraw never turns any of them back. Their clock is the scene's own (sceneTime): it stands still
 * while a supernova plays. The session's effects (rovers, rockets, stars) run on `nowMs`.
 *
 * `mode` is how it shows (see novaMode): 'moving', or for a supernova 'hold' and 'still', the
 * scene with all its motion taken out. Every moving part's plain markup holds where it is at the
 * drawing's moment, so all three look the same then.
 */
export function sceneSvg(percent, nowMs, activity, mode = 'moving', fuel = -1, glide = null) {
  const sceneMs = activity ? sceneTime(activity, nowMs) : nowMs
  // Earth on its glide, or with none where the percentage puts it. A new percentage reaches Earth
  // only through its glide, so a drawing made before the glide catches up never jumps it there.
  const earth = glide ?? null
  const y = earth ? earthAt(earth, sceneMs) : earthTarget(percent)
  const angle = Math.round((((sceneMs / 1000) % GALAXY_TURN) / GALAXY_TURN) * 36000) / 100
  const rest = restState(sceneMs)
  const stars = twinkle(sceneMs)
  const pass = satellite(sceneMs)

  const fx = activity ? fxParts(activity, nowMs) : { css: '', sky: '', earth: '', crew: '', rovers: '' }
  const fill = {
    EY: String(Math.round(y * 100) / 100),
    GA: String(angle),
    CSS:
      mode === 'moving'
        ? FX.motionCss + twinkleCss(sceneMs) + pass.css + nightCss(sceneMs) + cloudCss(sceneMs) + (earth ? earthCss(earth, sceneMs) : '') + fx.css
        : stillCss(fx.css) + (mode === 'hold' ? HOLD_CSS : ''),
    SKYFX: pass.svg + fx.sky,
    EARTHFX: fx.earth,
    CREW: fx.crew,
    ROVERS: fx.rovers,
    NT: rest.night,
    DK: rest.dusk,
    CL: String(rest.clouds),
    FUEL: fuelSvg(fuel),
  }

  const svg = TEMPLATE.replace(/__(EY|GA|CSS|SKYFX|EARTHFX|CREW|ROVERS|NT|DK|CL|FUEL|L(\d+)|T(\d))__/g, (_, name, light, group) =>
    light !== undefined
      ? String(rest.lights[Number(light)] ?? 0)
      : group !== undefined
        ? String(stars[Number(group) - 1]?.level ?? 1)
        : fill[name],
  )

  return mode === 'moving' ? svg : stillMarkup(svg)
}
