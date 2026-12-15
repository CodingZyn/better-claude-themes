// The Starfield window's jump to light speed, for each git commit or push, in one smooth go: the
// stars stretch into lines while barely speeding up, pick up speed slowly and then all at once,
// stream past as a tunnel of lines fills the window, and ease back down to their slow drift.
//
// The stars never start over for it. During a jump each star flies exactly LAPS more trips across
// the window than it would have, so when it ends every star is where it would have been without
// one, and its own flight (hooks/scene-builder.js) carries on as if nothing had happened. Its path
// through the jump is drawn from where it is when the jump starts. The tunnel's lines are drawn
// only during a jump, and fade in and out with its speed.
//
// Plain functions of the clock (epoch ms); the hooks module keeps the list of jumps.

import { f } from './lib.js'

// Seconds: the build-up, slow at first and then all at once; the time at full speed; the easing back
// down to the stars' drift; and the whole jump.
export const JUMP = { up: 2.6, cruise: 1.4, down: 1.2, end: 5.2 }
// The extra trips each star flies in a jump: whole ones, so each ends where it would have been.
const LAPS = 2
// The longest a star's line grows, in its own units before its size (the outer stars are drawn
// larger, so their lines are longer), short enough that no line reaches back past the centre.
const LINE = 12
// The tunnel: how many lines, and how long one takes from the centre to past the window's edge.
const TUNNEL = { lines: 64, trip: 0.9 }
// The most jumps waiting at once; one waits for the last to end, with a short pause between.
const QUEUE = 3
const GAP_MS = 600

const smooth = (k) => k * k * (3 - 2 * k)
const clamp01 = (k) => Math.min(1, Math.max(0, k))
const r1 = (n) => Math.round(n * 10) / 10

// Only simple, literal commands. In an && chain a successful Bash result covers each
// step. Skip other shell syntax (including ||, pipes and substitutions) where it may not.
// Kept identical in both themes so each can be installed on its own.
export function gitLaunches(command) {
  // Ignore unusually long input and keep only the three effects the scene can show.
  if (typeof command !== 'string' || command.length > 16384 || !command.includes('git')) {
    return []
  }
  const kinds = []
  const text = command + ' &&'
  const token = /[ \t]+|&&|'([^']*)'|"((?:[^"\\$`]|\\["\\$`])*)"|\\([ \t"'\\])|[a-zA-Z0-9_./+,:=@%~-]+/y
  let words = []
  let word

  while (token.lastIndex < text.length) {
    const part = token.exec(text)

    if (!part) {
      return []
    }
    if (part[0] !== '&&' && !/^[ \t]/.test(part[0])) {
      word = (word ?? '') + (part[1] ?? part[2] ?? part[3] ?? part[0])
      continue
    }
    if (word !== undefined) {
      words.push(word)
      word = undefined
    }
    if (part[0] !== '&&') {
      continue
    }
    if (words[0] === 'git' || words[0] === '/usr/bin/git') {
      let j = 1

      while (words[j] === '-C' || words[j] === '-c' || words[j] === '--no-pager') {
        j += words[j] === '--no-pager' ? 1 : 2
      }
      const kind = words[j]
      const args = words.slice(j + 1)

      if ((kind === 'commit' || kind === 'push') && !args.some(arg => preview(kind, arg))) {
        kinds.push(kind)
        if (kinds.length > 3) kinds.shift()
      }
    } else if (words[0] !== 'cd') {
      return []
    }
    words = []
  }
  return kinds
}

// -n means dry run for push, but skips verification for commit. A commit's status
// formats also imply a dry run. Git accepts unambiguous long option prefixes.
function preview(kind, arg) {
  const flags = kind === 'commit' ? ['--dry-run', '--help', '--short', '--porcelain', '--long', '--null'] : ['--dry-run', '--help']

  return (arg.startsWith('--') && arg.length > 2 && flags.some(flag => flag.startsWith(arg))) ||
    (kind === 'commit' ? /^-[aqvnsieop]*[zh]/ : /^-[46vqdfu]*[nh]/).test(arg)
}

const endOf = (at) => at + JUMP.end * 1000

/** The jumps still to draw at `now`: those under way or waiting. */
export const pending = (jumps, now) => jumps.filter((at) => endOf(at) > now)

/** A commit or push: a jump starts now, or once the jumps before it have ended. */
export function addJump(jumps, now) {
  const left = pending(jumps, now)

  if (left.length >= QUEUE) {
    return left
  }
  const last = left[left.length - 1]

  return [...left, last === undefined ? now : Math.max(now, endOf(last) + GAP_MS)]
}

const DOWN_FROM = JUMP.up + JUMP.cruise

/**
 * How fast the jump is going `t` seconds in, from 0 (the stars' own drift) to 1 (full speed): a
 * cube through the build-up, so it creeps at first and surges at the end, then full speed, then a
 * smooth ease back down.
 */
export function speedAt(t) {
  if (t <= 0 || t >= JUMP.end) {
    return 0
  }
  if (t < JUMP.up) {
    return (t / JUMP.up) ** 3
  }
  return t < DOWN_FROM ? 1 : smooth((JUMP.end - t) / JUMP.down)
}

/** How far the stars' lines have stretched `t` seconds in, from 0 to 1: ahead of the speed while it builds. */
export function stretchAt(t) {
  return t > 0 && t < JUMP.up ? (t / JUMP.up) ** 1.5 : speedAt(t)
}

// What speedAt comes to from the start to `t` seconds in: a cube's integral is x^4 / 4, and a
// smoothstep's x^3 - x^4 / 2.
function heldTo(t) {
  const tc = Math.min(Math.max(t, 0), JUMP.end)
  const easing = (x) => JUMP.down * (x ** 3 - x ** 4 / 2)
  const built = JUMP.up / 4

  if (tc < JUMP.up) {
    return JUMP.up * ((tc / JUMP.up) ** 4 / 4)
  }
  if (tc < DOWN_FROM) {
    return built + (tc - JUMP.up)
  }
  return built + JUMP.cruise + JUMP.down / 2 - easing((JUMP.end - tc) / JUMP.down)
}

// Full speed, as many times the stars' own: set so the extra flight comes to exactly LAPS trips.
const fullSpeed = (trip) => 1 + (LAPS * trip) / heldTo(JUMP.end)

// The extra seconds of flight a star has had `t` seconds into a jump, beyond its own.
const extraAt = (t, trip) => (fullSpeed(trip) - 1) * heldTo(t)

/**
 * A star's path through a jump, as keyframes: `base` is where its own flight is when the jump
 * starts (seconds into its trip of `trip` seconds), and `at(g)` where a star is a share `g` of the
 * way through a trip. A keyframe every 0.4 s, played straight through, and one on each side of
 * each moment it passes the edge and starts again from the centre.
 */
export function warpFrames(base, trip, at) {
  const place = (t) => base + t + extraAt(t, trip)
  const frame = (t, g) => {
    const v = at(g)

    return `${r1((t / JUMP.end) * 100)}%{transform:translateX(${r1(v.r)}px) scale(${f(v.s)});opacity:${r1(v.o)}}`
  }
  const PER = 2.5
  const steps = Math.round(JUMP.end * PER)
  let out = ''

  for (let i = 0; i <= steps; i++) {
    const t = i / PER

    if (i > 0) {
      // Each time the star passes the edge between this keyframe and the last, it starts over.
      let lap = Math.floor(place((i - 1) / PER) / trip)

      while (Math.floor(place(t) / trip) > lap) {
        lap += 1
        let lo = (i - 1) / PER
        let hi = t

        for (let k = 0; k < 24; k++) {
          const mid = (lo + hi) / 2

          if (place(mid) >= lap * trip) {
            hi = mid
          } else {
            lo = mid
          }
        }
        out += frame(Math.max(lo - 0.001, 0), 1) + frame(Math.min(hi, JUMP.end), 0)
      }
    }
    out += frame(t, (place(t) % trip) / trip)
  }
  return out
}

// A keyframe every tenth of a second, for what follows the jump's time alone.
function byTime(value) {
  const steps = Math.round(JUMP.end * 10)

  return Array.from({ length: steps + 1 }, (_, i) => `${f((i / steps) * 100)}%{${value(i / 10)}}`).join('')
}

// The tunnel line's trip: out from the centre, faster as it nears the edge, growing longer and
// thicker, and fading in as it leaves the centre.
function tunnelFrames() {
  return Array.from({ length: 11 }, (_, i) => {
    const u = i / 10
    const r = 8 * (260 / 8) ** u

    return `${f(u * 100)}%{transform:translateX(${r1(r)}px) scale(${r1(r * 0.4)},${f(0.5 + 2 * u)});opacity:${f(clamp01(u / 0.2))}}`
  }).join('')
}

/** The jump's keyframes shared by every star: each one's line, and the tunnel's. */
export const JUMP_CSS =
  `@keyframes jline{${byTime((t) => `transform:scaleX(${f(Math.max(0.001, LINE * stretchAt(t)))});opacity:${f(Math.min(1, stretchAt(t) * 4))}`)}}` +
  `@keyframes jtun{${byTime((t) => `opacity:${f(speedAt(t))}`)}}` +
  `@keyframes tun{${tunnelFrames()}}`

/** The jump to draw at `now`: the one under way, or else the next to start; undefined for none. */
export const current = (jumps, now) => pending(jumps, now)[0]

/** The rules that play the jump starting at `at` (epoch ms), drawn at `now`. */
export function jumpRules(at, now) {
  const delay = f((at - now) / 1000)

  return JUMP_CSS + `.jl{animation:jline ${JUMP.end}s linear ${delay}s 1}.jt{animation:jtun ${JUMP.end}s linear ${delay}s 1}`
}

/**
 * The tunnel's lines for the jump starting at `at`, drawn at `now`, each on its own ray from the
 * centre and at its own point in its trip, running only while the jump does. `rnd` is the scene's
 * seeded random numbers.
 */
export function tunnel(at, now, rnd) {
  const delay = (at - now) / 1000

  return Array.from({ length: TUNNEL.lines }, () => {
    const deg = f(rnd() * 360)
    const ahead = rnd() * TUNNEL.trip

    return `<g transform="rotate(${deg})"><rect x="-1" y="-.5" width="1" height="1" opacity="0" style="animation:tun ${TUNNEL.trip}s linear ${f(delay - ahead)}s ${f((JUMP.end + ahead) / TUNNEL.trip)}"/></g>`
  }).join('')
}
