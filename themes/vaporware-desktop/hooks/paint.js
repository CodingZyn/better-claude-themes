// Paint's canvas: a sunset whose time of day is how much of the 5-hour usage limit is left. The
// sun sits on the left and a palm on its island on the right. With most of the limit left it is a
// bright afternoon; the sun sinks through golden hour and dusk as the limit is used, touches the
// sea when it is nearly gone, and when it is used up it is night, with stars and a moon. Each
// tenth of the limit is a stage of the painting.
//
// When the stage changes, Paint repaints: a brush sweeps the sky in broad strokes, back and forth,
// over the picture already there, dabs in the sun, then repaints the sea. It starts from what is on
// the canvas, and each part is drawn from where it is at the moment of drawing.
//
// Plain functions of the clock (epoch ms); the hooks module keeps the canvas's state.

import { f, rng } from './lib.js'

// Seconds: one brushstroke, the sun's dab, and the brush's trips onto the canvas and back.
export const PAINT = { stroke: 0.6, dab: 0.6, trip: 0.4 }
const SKY = 6
const SEA = 4
/** How long a repaint takes, in seconds. */
export const PAINT_SECONDS = PAINT.trip + (SKY + SEA) * PAINT.stroke + PAINT.dab + PAINT.trip
// The stage painted while there is no usage-limit reading: golden hour.
export const NO_READING = 5
// The most repaints waiting at once, and the pause between one and the next.
const QUEUE = 3
const GAP_MS = 400

/** The painting's stage for a share of the 5-hour limit used: 0 (most left) to 10 (used up). */
export function stageOf(used) {
  if (typeof used !== 'number' || !(used >= 0)) {
    return NO_READING
  }
  return Math.max(0, Math.min(10, Math.floor(used / 10)))
}

const endOf = (paint) => paint.at + PAINT_SECONDS * 1000

/** The canvas at `now`: repaints that have ended folded into its stage. */
export function settle(canvas, now) {
  let stage = canvas.stage
  const paints = []

  for (const paint of canvas.paints) {
    if (endOf(paint) <= now) {
      stage = paint.to
    } else {
      paints.push(paint)
    }
  }
  return paints.length === canvas.paints.length ? canvas : { stage, paints }
}

/**
 * The canvas once it is to show `stage`: painted straight there the first time, else repainted,
 * now or once the repaints before it end. Unchanged if it already shows, or is to show, that stage.
 */
export function paintTo(canvas, stage, now) {
  const settled = settle(canvas, now)

  if (settled.stage < 0) {
    return { stage, paints: [] }
  }
  const last = settled.paints[settled.paints.length - 1]

  if ((last?.to ?? settled.stage) === stage || settled.paints.length >= QUEUE) {
    return settled
  }
  return { stage: settled.stage, paints: [...settled.paints, { to: stage, at: last === undefined ? now : Math.max(now, endOf(last) + GAP_MS) }] }
}

/** When the next waiting repaint is to be drawn (the one before it has ended), or null. */
export function nextRepaint(canvas, now) {
  const settled = settle(canvas, now)

  return settled.paints.length > 1 ? endOf(settled.paints[0]) : null
}

// Each stage's colours, mixed between these.
const KEYS = [
  [0, { skyTop: '#6cbcf0', skyLow: '#c4e6f6', seaTop: '#2f86cc', seaLow: '#1a5a9a', sun: '#fff2a6', trunk: '#6a4a2a', leaf: '#2a9a5a', sand: '#e6cf8c' }],
  [3, { skyTop: '#78b2e8', skyLow: '#ffe0a0', seaTop: '#3a7cc0', seaLow: '#22508a', sun: '#ffe066', trunk: '#5e4026', leaf: '#2a8a52', sand: '#e0c27e' }],
  [6, { skyTop: '#e88a62', skyLow: '#ffd27a', seaTop: '#b8607a', seaLow: '#56388a', sun: '#ffb04a', trunk: '#4a2e22', leaf: '#245a40', sand: '#c89a6a' }],
  [8, { skyTop: '#76388a', skyLow: '#ff7a5a', seaTop: '#64387a', seaLow: '#2a1a50', sun: '#ff6a3a', trunk: '#2e1a26', leaf: '#1a2a34', sand: '#8a5a62' }],
  [9, { skyTop: '#2e1f5e', skyLow: '#c0506a', seaTop: '#2a1a4a', seaLow: '#140c30', sun: '#e0402a', trunk: '#1a1022', leaf: '#121828', sand: '#4a3050' }],
  [10, { skyTop: '#0a0a28', skyLow: '#2a1a50', seaTop: '#0e0c28', seaLow: '#06051a', sun: '#f0ecd0', trunk: '#120a1c', leaf: '#0c1220', sand: '#262040' }],
]

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const mix = (a, b, k) => `#${hex(a).map((v, i) => Math.round(v + ((hex(b)[i] ?? v) - v) * k).toString(16).padStart(2, '0')).join('')}`

/** Where a stage's sun (or, at night, its moon) is drawn in the canvas `box`. */
export function sunAt(box, stage) {
  const horizon = box.y + 150

  return stage >= 10 ? { x: box.x + 236, y: box.y + 40 } : { x: box.x + 100, y: horizon - 100 + (86 * stage) / 9 }
}

/** The canvas as drawn at `now`: the stage on it, and the repaint under way or next, if any. */
export function shown(canvas, now) {
  const settled = settle(canvas, now)

  return { base: settled.stage < 0 ? NO_READING : settled.stage, paint: settled.paints[0] }
}

/** A stage's colours. */
export function paletteOf(stage) {
  const i = Math.max(0, KEYS.findIndex(([at]) => at >= stage) - 1)
  const [a, from] = KEYS[i] ?? KEYS[0]
  const [b, to] = KEYS[Math.min(i + 1, KEYS.length - 1)] ?? KEYS[0]
  const k = b === a ? 0 : Math.min(1, Math.max(0, (stage - a) / (b - a)))

  return Object.fromEntries(Object.keys(from).map((name) => [name, mix(from[name], to[name], k)]))
}

/**
 * Paint's canvas inside `box` ({ x, y, w, h }), drawn at `now`: `base` is the stage on the canvas,
 * `paint` the repaint under way or next ({ to, at }), if any. `loop(period, ahead)` places a loop
 * where the clock has it. Returns the SVG and the CSS it needs.
 */
export function canvasSvg(box, now, base, paint, loop) {
  const { x, y, w, h } = box
  const horizon = y + 150
  const S = PAINT.stroke
  const sunX = x + 100
  const moon = sunAt(box, 10)
  const stars = (() => {
    const rnd = rng(0x51ea)

    return Array.from({ length: 18 }, () => [x + 12 + rnd() * (w - 24), y + 8 + rnd() * 112])
  })()
  let css = ''
  const delay = (seconds) => f((paint ? (paint.at - now) / 1000 : 0) + seconds)
  const draw = (seconds) => ` style="animation:pd ${S}s linear ${delay(seconds)}s 1 both"`
  const fade = (seconds, dur) => ` style="animation:pf ${dur}s linear ${delay(seconds)}s 1 both"`

  // One stage's sky, stars, sun or moon, sea and its glints; animated, it is painted on.
  const layer = (stage, animated) => {
    const p = paletteOf(stage)
    const stroke = (i, cy, width, colour, at) => {
      const ltr = i % 2 === 0
      const [a, b] = ltr ? [x - 16, x + w + 16] : [x + w + 16, x - 16]

      return `<path d="M${a} ${f(cy)}Q${x + w / 2} ${f(cy + (i % 2 ? 3 : -3))} ${b} ${f(cy)}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" pathLength="100" stroke-dasharray="100 110"${animated ? draw(at) : ''}/>`
    }
    const skyAt = (i) => PAINT.trip + i * S
    const dabAt = PAINT.trip + SKY * S
    const seaAt = (j) => dabAt + PAINT.dab + j * S
    const sunY = stage >= 10 ? horizon + 40 : sunAt(box, stage).y
    const glow = stage >= 10 ? moon.x : sunX
    const starOpacity = stage >= 10 ? 1 : stage >= 9 ? 0.55 : stage >= 8 ? 0.25 : 0
    let out = ''

    for (let i = 0; i < SKY; i++) {
      out += stroke(i, y + 12.5 + 25 * i, 32, mix(p.skyTop, p.skyLow, (i + 0.5) / SKY), skyAt(i))
    }
    if (starOpacity > 0) {
      out += `<g${animated ? fade(dabAt, PAINT.dab) : ''}><g fill="#ffffff" opacity="${starOpacity}">${stars.map(([sx, sy]) => `<rect x="${f(sx)}" y="${f(sy)}" width="2.5" height="2.5"/>`).join('')}</g></g>`
    }
    out += `<g${animated ? fade(dabAt, PAINT.dab) : ''}>` +
      (stage >= 10
        ? `<circle cx="${moon.x}" cy="${moon.y}" r="15" fill="${p.sun}"/><circle cx="${moon.x + 7}" cy="${moon.y - 4}" r="13" fill="${mix(p.skyTop, p.skyLow, 1.5 / SKY)}"/>`
        : `<circle cx="${sunX}" cy="${f(sunY)}" r="54" fill="${p.sun}" opacity=".22"/><circle cx="${sunX}" cy="${f(sunY)}" r="38" fill="${p.sun}"/>`) +
      `</g>`
    for (let j = 0; j < SEA; j++) {
      out += stroke(j + 1, horizon + 11.5 + 23 * j, 30, mix(p.seaTop, p.seaLow, (j + 0.5) / SEA), seaAt(j))
    }
    // The sun's (or moon's) glints on the water, shimmering slowly.
    out += `<g${animated ? fade(seaAt(SEA), PAINT.trip) : ''}><g stroke="${p.sun}" stroke-linecap="round" opacity="${stage >= 10 ? 0.5 : 0.8}">` +
      [[10, 46, 4], [24, 34, 3.5], [40, 24, 3], [60, 16, 2.5]].map(([dy, half, sw], k) =>
        `<path d="M${glow - half} ${horizon + dy}H${glow + half}" stroke-width="${sw}" style="animation:gl 6s steps(30) ${loop(6, k * 1.5)} infinite"/>`,
      ).join('') + `</g></g>`
    return out
  }

  // The palm on its island, on the right, always in front: its colours for a stage.
  const palm = (stage) => {
    const p = paletteOf(stage)
    const top = [x + 318, y + 84]

    return `<ellipse cx="${x + 344}" cy="${y + 216}" rx="60" ry="12" fill="${p.sand}"/>` +
      `<path d="M${x + 340} ${y + 214}Q${x + 334} ${y + 146} ${top[0]} ${top[1]}" fill="none" stroke="${p.trunk}" stroke-width="9" stroke-linecap="round"/>` +
      [[-56, 22], [-34, -22], [12, -34], [52, -12], [62, 24]].map(([dx, dy]) =>
        `<path d="M${top[0]} ${top[1]}Q${top[0] + dx / 2} ${top[1] - 26 + dy / 2} ${top[0] + dx} ${top[1] + dy}" fill="none" stroke="${p.leaf}" stroke-width="8" stroke-linecap="round"/>`,
      ).join('')
  }

  css += `@keyframes gl{0%{opacity:.9}50%{opacity:.3}100%{opacity:.9}}`
  let body = layer(base, false)

  if (paint) {
    css += `@keyframes pd{from{stroke-dashoffset:101}to{stroke-dashoffset:0}}@keyframes pf{from{opacity:0}to{opacity:1}}`
    body += layer(paint.to, true)
  }
  body += palm(base)
  if (paint) {
    body += `<g${fade(0, PAINT_SECONDS)}>${palm(paint.to)}</g>`
  }
  return { body, css }
}

/**
 * The brush, drawn at `now`: resting at `rest` ({ x, y }), and while a repaint (`paint`) is under
 * way, sweeping each stroke of the canvas in `box`, dabbing the sun, and going back. Returns the
 * SVG and the CSS it needs.
 */
export function brushSvg(box, rest, now, paint) {
  const icon = `<path d="M3 -3L17 -17" stroke="#7a4a22" stroke-width="5" stroke-linecap="round"/><path d="M1 -1L5 -5" stroke="#c8c8d0" stroke-width="6"/><path d="M-1 1L2 -2" stroke="#101018" stroke-width="5" stroke-linecap="round"/>`

  if (!paint) {
    return { body: `<g transform="translate(${rest.x} ${rest.y})">${icon}</g>`, css: '' }
  }
  const { x, y, w } = box
  const S = PAINT.stroke
  const left = x + 8
  const right = x + w - 8
  const points = [[0, rest.x, rest.y]]
  let t = PAINT.trip

  for (let i = 0; i < SKY; i++) {
    const cy = y + 12.5 + 25 * i
    const [a, b] = i % 2 === 0 ? [left, right] : [right, left]

    points.push([t, a, cy], [t + S, b, cy])
    t += S
  }
  const target = sunAt(box, paint.to)
  const sun = [target.x, Math.min(target.y, y + 146)]

  points.push([t + PAINT.dab * 0.4, sun[0], sun[1]], [t + PAINT.dab, sun[0], sun[1]])
  t += PAINT.dab
  for (let j = 0; j < SEA; j++) {
    const cy = y + 150 + 11.5 + 23 * j
    const [a, b] = (j + 1) % 2 === 0 ? [left, right] : [right, left]

    points.push([t, a, cy], [t + S, b, cy])
    t += S
  }
  points.push([PAINT_SECONDS, rest.x, rest.y])
  const frames = points.map(([at, px, py]) => `${f((at / PAINT_SECONDS) * 100)}%{transform:translate(${f(px)}px,${f(py)}px)}`).join('')

  return {
    body: `<g transform="translate(${rest.x} ${rest.y})" style="animation:pb ${f(PAINT_SECONDS)}s linear ${f((paint.at - now) / 1000)}s 1 both">${icon}</g>`,
    css: `@keyframes pb{${frames}}`,
  }
}

/**
 * Paint's status bar: what is left of the 5-hour limit and when it resets, and the weekly limit
 * used. `limits` is { five, week, resets } (-1, -1 and null when unknown), `pinned` a preview
 * percentage (-1 for none), and `clock(iso)` the reset time as the person reads it.
 */
export function statusText(limits, pinned, clock) {
  if (pinned >= 0) {
    return `Preview: ${100 - pinned}% left · /vaporware live to follow the limit`
  }
  if (!(limits.five >= 0)) {
    return 'No usage limit reading yet'
  }
  const left = Math.max(0, Math.round(100 - limits.five))
  const when = limits.resets ? clock(limits.resets) : ''
  const week = limits.week >= 0 ? ` · Week: ${Math.round(limits.week)}% used` : ''

  return `5-hour limit: ${left}% left${when ? ` · resets ${when}` : ''}${week}`
}
