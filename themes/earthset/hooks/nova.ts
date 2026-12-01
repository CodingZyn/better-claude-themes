// The compaction supernova, on the GPU, over Earthset's scene.
//
// While the context window compacts, the galaxy spirals in (one eased turn) and shrinks into a dark
// hole with a violet ring; when compaction finishes it bursts: one bright flash, a shock ring racing
// out from a point at the centre, and the galaxy growing back out with one turn that brakes to rest.
//
// The galaxy itself is the scene's own: this shader reads the picture of the scene under it and
// redraws the galaxy's patch of sky through a warp (shrink and swirl about its centre), so the stars
// and the galaxy's own slow spin carry on inside it.
//
// The hooks module sets three numbers: `phase` (1 compacting, 2 finished), `ago` (seconds since
// compaction started) and `since` (seconds since the burst began), all as of the drawing. The shader
// reads `ago` and `since` on its first frame only, then keeps its own time in `clock`, so a redraw
// that restarts it carries on where it was rather than starting over.
import { PI, abs, clamp, cos, first, floor, length, max, min, mix, picture, scene, shader, sin, size, smoothstep, values, vec2, vec3, vec4, buffer, dt, pow } from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

const { phase, ago, since } = values({ phase: [0, 2], ago: [0, 150], since: [0, 20] })

// The scene's geometry, in its 1600 x 1000 viewBox (kept in step with tools/build_scenes.py).
const GX = 700
const GY = 300
const TILT = (-18 * PI) / 180
const SQUASH = 0.58
const DISC = 345
// Timing, in seconds (kept in step with hooks/activity.js).
const COLLAPSE = 6
const HOLD_MAX = 120
const SETTLE = 13

// x: seconds since compaction started. y: when the burst started, or -1 before it. w: 1 once set,
// so a buffer the app has cleared starts again from the drawing's numbers, not from nothing.
const clock: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, () => {
  const prev = clock.at(vec2(0, 0))
  const ph = floor(phase + 0.5)
  let x = prev.x + dt
  let b = prev.y

  if (first || prev.w < 0.5) {
    x = ago
    // A burst never comes before the collapse is over.
    b = ph >= 2 ? max(COLLAPSE, ago - since) : -1
  } else if (ph >= 2 && b < 0) {
    b = max(COLLAPSE, x)
  }
  if (b < 0 && x >= HOLD_MAX) {
    b = HOLD_MAX
  }
  return vec4(x, b, ph, 1)
})

function smooth(k: number): number {
  const c = clamp(k, 0, 1)
  return c * c * (3 - 2 * c)
}

function rot(v: vec2, a: number): vec2 {
  return vec2(v.x * cos(a) - v.y * sin(a), v.x * sin(a) + v.y * cos(a))
}

// The scene's sky, darkened by its veil, at a viewBox height.
function sky(y: number): vec3 {
  const t = clamp(y / 1000, 0, 1)
  const c0 = vec3(5, 6, 15) / 255
  const c1 = vec3(9, 10, 28) / 255
  const c2 = vec3(17, 18, 42) / 255
  const c = t < 0.55 ? mix(c0, c1, t / 0.55) : mix(c1, c2, clamp((t - 0.55) / 0.25, 0, 1))

  return vec3(c * 0.68 + (vec3(3, 4, 11) / 255) * 0.32)
}

const nova = picture((p) => {
  const c = clock.at(vec2(0, 0))
  const x = c.x
  const b = c.y
  const e = b >= 0 ? x - b : -1
  // Over: once the galaxy has settled, nothing; the scene shows as it is.
  const over = b >= 0 && e > SETTLE

  // This pixel in the scene's viewBox: the scene fills the window, cropped to keep its centre.
  const s = max(size.x / 1600, size.y / 1000)
  const pt = vec2(p.uv * size)
  const vb = vec2((pt.x - size.x / 2) / s + 800, (size.y / 2 - pt.y) / s + 500)
  const d = vec2(vb.x - GX, vb.y - GY)
  const dist = length(d)

  // The galaxy's size and swirl.
  const k0 = clamp(x / COLLAPSE, 0, 1)
  const kOut = clamp(e / 7, 0, 1)
  let scale = 1 - 0.97 * k0 * k0
  let swirl = 360 * smooth(k0)

  if (e >= 0) {
    scale = e < 7 ? 0.03 + 1.01 * (1 - (1 - kOut) * (1 - kOut)) : 1.04 - 0.04 * smooth((e - 7) / 2.5)
    swirl = 360 + 360 * (1 - pow(1 - clamp(e / 12, 0, 1), 2.1))
  }
  const turn = (swirl * PI) / 180

  // Undo the disc's tilt and squash, undo the swirl and the shrink, and redo the tilt: where in the
  // scene this pixel of the warped galaxy comes from.
  const d1 = rot(d, -TILT)
  const d2 = vec2(d1.x, d1.y / SQUASH)
  const r2 = length(d2)
  const d3 = rot(vec2(d2 / scale), -turn)
  const r3 = length(d3)
  const d5 = rot(vec2(d3.x, d3.y * SQUASH), TILT)
  const src = vec2(GX + d5.x, GY + d5.y)
  const srcUv = vec2(((src.x - 800) * s + size.x / 2) / size.x, (size.y / 2 - (src.y - 500) * s) / size.y)

  let rgb = vec3(0)
  let a = 0

  if (r3 < DISC) {
    rgb = vec3(scene.sample(srcUv).rgb)
    a = 1
  } else if (r2 < DISC) {
    rgb = sky(vb.y)
    a = 1
  }
  rgb = vec3(rgb * a)

  // The dark hole, with its faint violet ring.
  const holeIn = smooth((x - COLLAPSE / 2) / (COLLAPSE / 2))
  const holeOp = e >= 0 ? 1 - smooth(e / 1.2) : holeIn
  const holeR = 30 * (0.6 + 0.4 * holeIn)
  const holeA = holeOp * (1 - smoothstep(holeR - 1.5, holeR + 1.5, dist))

  rgb = vec3((vec3(2, 2, 8) / 255) * holeA + rgb * (1 - holeA))
  a = holeA + a * (1 - holeA)
  const violet = holeOp * 0.6 * (1 - smoothstep(0, 2.5, abs(dist - holeR * 1.2)))

  rgb = vec3(rgb + (vec3(138, 106, 216) / 255) * violet)
  a = min(1, a + violet)

  // The burst: one bright bloom, and a shock ring racing out from a point.
  if (e >= 0) {
    const flashOp = e < 1 ? 0.85 * smooth(e) : 0.85 * (1 - smooth((e - 1) / 3))
    const flashR = 40 * (0.5 + 6.5 * (1 - (1 - clamp(e / 4, 0, 1)) * (1 - clamp(e / 4, 0, 1))))
    const f = clamp(1 - dist / flashR, 0, 1)
    const warm = mix(vec3(1, 0.54, 0.82), mix(vec3(1, 0.7, 0.48), vec3(1, 0.95, 0.82), smooth(f * 1.6)), smooth(f * 2))
    const bloom = flashOp * f * f

    rgb = vec3(rgb + warm * bloom)
    a = min(1, a + bloom)
    const ringOp = e < 0.6 ? 0.75 * smooth(e / 0.6) : 0.75 * clamp(1 - (e - 0.6) / 5.4, 0, 1)
    const ringR = 40 * (0.05 + 15.45 * (1 - (1 - clamp(e / 6, 0, 1)) * (1 - clamp(e / 6, 0, 1))))
    const ring = ringOp * (1 - smoothstep(0, 4 / s, abs(dist - ringR)))

    rgb = vec3(rgb + vec3(1, 0.886, 0.69) * ring)
    a = min(1, a + ring)
  }
  return over ? vec4(0) : vec4(rgb, a)
})

export default shader({ fps: 30, passes: [clock, nova] })
