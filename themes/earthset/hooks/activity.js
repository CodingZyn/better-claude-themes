// Live session effects for Earthset, as plain functions of a state value and the clock:
// - a rover for each subagent and each background shell command, at most three on screen: it
//   rolls in from the left, parks while its task runs, and drives off the right edge when the
//   task finishes, fails or goes away. An agent's rover is white with a blue solar panel; a
//   background shell command's is a gold cargo crawler on treads with a dish;
// - a rocket leaving the Earth for each git commit (small, white and red) and push (long,
//   silver-blue with a cool flame);
// - a slow shooting star for each message you send;
// - the crew: the red light on the astronaut's backpack pulses while Claude works, and the
//   alien turns to you and waves while Claude waits on your answer;
// - a supernova when the context window compacts: the galaxy collapses, spinning faster, into a
//   dark hole that waits while compaction runs, then bursts out in one bright flash and a shock
//   ring and settles back into its slow turn.
// The hooks module keeps the state and calls these. Every one-shot motion is drawn from where
// it is at the moment of drawing, over what is left of it, so a redraw can never send anything
// back; every step lands on a 0.1 s tick.
import { EARTH, FX } from './scenes.js'

export const LIMITS = { lanes: 3, rockets: 3, stars: 3 }

// Viewbox units per second: slow, so motion stays calm.
const SPEED = { enter: 36, exit: 40 }
const ROCKETS = {
  commit: { dur: 18, dist: 560, dir: [-0.33, -1] },
  push: { dur: 22, dist: 700, dir: [0.12, -1] },
}
const STAR_DUR = 6

const r1 = (n) => Math.round(n * 10) / 10
const clamp01 = (k) => Math.min(1, Math.max(0, k))
const smooth = (k) => k * k * (3 - 2 * k)

export function emptyActivity() {
  return { agents: [], rockets: [], stars: [], crew: 'idle', nova: null }
}

// The supernova's timing, in seconds: the collapse, the longest the hole waits for compaction to
// finish, and the burst and settling after.
const NOVA = { collapse: 6, holdMax: 120, settle: 13 }

// When the burst starts and the whole thing ends, in seconds after compaction started.
function novaTimes(nova) {
  const done = nova.done == null ? NOVA.holdMax : (nova.done - nova.start) / 1000
  const burst = Math.max(NOVA.collapse, Math.min(done, NOVA.holdMax))

  return { burst, end: burst + NOVA.settle }
}

// How long from `now` until the supernova is over and gone, in ms; null when there is none.
export function novaEndsIn(act, now) {
  if (!act.nova) {
    return null
  }
  return Math.max(0, act.nova.start + novaTimes(act.nova).end * 1000 - now)
}

// Compaction starts: the galaxy begins to collapse (unless a supernova is already under way).
export function novaStart(act, now) {
  const nova = act.nova

  if (nova && (now - nova.start) / 1000 < novaTimes(nova).end) {
    return act
  }
  return { ...act, nova: { start: now, done: null } }
}

// Compaction finishes: the hole bursts, once the collapse is complete.
export function novaDone(act, now) {
  return act.nova && act.nova.done == null ? { ...act, nova: { ...act.nova, done: now } } : act
}

// ---------------------------------------------------------------- state changes

function posAt(move, now) {
  if (!move) {
    return FX.track[0]
  }
  return move.from + (move.to - move.from) * smooth(clamp01((now - move.at) / (move.dur * 1000)))
}

function moveTo(agent, to, now, speed) {
  const from = posAt(agent.move, now)
  const dur = Math.max(4, r1(Math.abs(to - from) / speed))

  return { ...agent, move: { from: r1(from), to: r1(to), at: now, dur } }
}

function freeLane(agents) {
  for (let lane = 0; lane < LIMITS.lanes; lane++) {
    if (!agents.some((a) => a.lane === lane && a.status === 'running')) {
      return lane
    }
  }
  return -1
}

function isGone(agent, now) {
  return agent.status !== 'running' && (agent.lane < 0 || !agent.move || now >= agent.move.at + agent.move.dur * 1000)
}

export function prune(act, now) {
  return {
    ...act,
    agents: act.agents.filter((a) => !isGone(a, now)),
    rockets: act.rockets.filter((r) => now - r.at < (ROCKETS[r.kind]?.dur ?? 0) * 1000),
    stars: act.stars.filter((s) => now - s.at < STAR_DUR * 1000),
    nova: act.nova && (now - act.nova.start) / 1000 < novaTimes(act.nova).end ? act.nova : null,
  }
}

// A task starts, an agent or a background shell command: its rover rolls in to its lane's
// parking spot, or waits for a free lane.
export function spawnAgent(act, id, now, shell = false) {
  act = prune(act, now)
  // One rover per running task. A task that runs again while its old rover is still driving off
  // (a resumed subagent) gets a fresh rover; the old one finishes leaving.
  if (act.agents.some((a) => a.id === id && a.status === 'running')) {
    return act
  }
  let agent = { id, shell, at: now, lane: freeLane(act.agents), status: 'running', move: null }

  if (agent.lane >= 0) {
    agent = moveTo(agent, FX.parks[agent.lane], now, SPEED.enter)
  }
  return { ...act, agents: [...act.agents, agent] }
}

// A subagent ends: its rover drives off the right edge from wherever it is.
export function agentEnded(act, id, now, failed = false) {
  const ending = act.agents.find((a) => a.id === id && a.status === 'running')

  if (!ending) {
    return act
  }
  let agents = act.agents.map((a) => {
    if (a !== ending) {
      return a
    }
    const done = { ...a, status: failed ? 'failed' : 'done' }

    return done.lane >= 0 ? moveTo(done, FX.track[3], now, SPEED.exit) : done
  })
  // The freed lane goes to the agent that has waited longest.
  if (ending.lane >= 0) {
    const waiting = agents.find((a) => a.lane < 0 && a.status === 'running')

    if (waiting) {
      agents = agents.map((a) => (a === waiting ? moveTo({ ...a, lane: ending.lane }, FX.parks[ending.lane], now, SPEED.enter) : a))
    }
  }
  return prune({ ...act, agents }, now)
}

// Rovers `/earthset demo` makes up; the session never lists them.
export const DEMO = { agent: 'demo-agent', shell: 'demo-shell' }
const isDemo = (id) => id === DEMO.agent || id === DEMO.shell

// A background shell command the session never says ended still leaves after this long.
const SHELL_MAX_MS = 3 * 60 * 60 * 1000

// Agents the session no longer lists, or lists as finished, leave too. Background shell commands
// aren't in that list: they leave when their finish notice arrives or they are stopped.
export function reconcile(act, live, now) {
  let next = act

  for (const a of act.agents) {
    if (a.status !== 'running' || isDemo(a.id)) {
      continue
    }
    if (a.shell) {
      if (now - (a.at ?? now) > SHELL_MAX_MS) {
        next = agentEnded(next, a.id, now)
      }
      continue
    }
    const info = live.find((l) => l.id === a.id)

    if (!info || info.taskStatus === 'completed') {
      next = agentEnded(next, a.id, now)
    } else if (info.taskStatus === 'failed' || info.taskStatus === 'killed') {
      next = agentEnded(next, a.id, now, true)
    }
  }
  return prune(next, now)
}

export function addRocket(act, kind, now) {
  act = prune(act, now)
  return { ...act, rockets: [...act.rockets, { kind, at: now }].slice(-LIMITS.rockets) }
}

export function addStar(act, now) {
  act = prune(act, now)
  return { ...act, stars: [...act.stars, { at: now, seed: Math.floor(now / 100) % 9973 }].slice(-LIMITS.stars) }
}

export function setCrew(act, crew) {
  return act.crew === crew ? act : { ...act, crew }
}

// A background task's finish notice, as Claude receives it: the task's id and how it ended.
export function taskNotice(text) {
  const notice = String(text ?? '')
  const id = notice.match(/<task-id>\s*([^<\s]+)\s*<\/task-id>/)?.[1]
  const status = notice.match(/<status>\s*([^<\s]+)\s*<\/status>/)?.[1]?.toLowerCase()

  if (!id || !status || status === 'running' || status === 'pending') {
    return null
  }
  return { id, failed: status !== 'completed' }
}

// Which git command a shell command runs, if any: a commit, a push, or both.
export function gitLaunches(command) {
  const kinds = []
  const git = String(command ?? '')

  if (/\bgit\b(?:\s+-[cC]\s+\S+)*\s+commit\b/.test(git)) {
    kinds.push('commit')
  }
  if (/\bgit\b(?:\s+-[cC]\s+\S+)*\s+push\b/.test(git)) {
    kinds.push('push')
  }
  return kinds
}

// ---------------------------------------------------------------- drawing

// A looping animation's delay from the clock, so a redraw usually carries on where it was.
const loopDelay = (period, now) => -r1((now / 1000) % period)

// A one-shot motion from where it is now to its end: keyframes sample frame(t) over what is left
// of t in 0..1, and the animation runs only for the seconds left, from its first frame. Nothing
// depends on a negative delay, so a redraw that restarts the scene's animations can't rewind it.
function rest(name, total, elapsed, samples, frame) {
  const k0 = clamp01(elapsed / total)
  const left = r1(total - elapsed)

  if (left < 0.1) {
    return null
  }
  const frames = Array.from({ length: samples + 1 }, (_, j) => `${r1((j / samples) * 100)}%{${frame(k0 + ((1 - k0) * j) / samples)}}`).join('')

  return { css: `@keyframes ${name}{${frames}}`, style: `animation:${name} ${left}s steps(${Math.max(1, Math.round(left / samples / 0.1))}) 1 forwards` }
}

function drawRovers(act, now, out) {
  let i = 0

  // Lower lanes are nearer, so they draw last, in front.
  for (const a of [...act.agents].sort((p, q) => p.lane - q.lane)) {
    if (a.lane < 0 || !a.move || isGone(a, now)) {
      continue
    }
    const y = FX.lanes[a.lane]
    const m = a.move
    const xAt = (t) => r1(m.from + (m.to - m.from) * smooth(t))
    const glide = rest(`rv${i++}`, m.dur, (now - m.at) / 1000, 8, (t) => `transform:translate(${xAt(t)}px,${y}px)`)
    const [lx, ly] = a.shell ? FX.bgRoverLight : FX.roverLight
    const light = a.status === 'failed' ? '#ff5a5a' : a.status === 'done' ? '#eef2ff' : '#7dff9a'
    const blink = a.status === 'done' ? '' : ' class="lp"'

    if (glide) {
      out.css += glide.css
    }
    out.rovers += `<g transform="translate(${r1(posAt(m, now))} ${y})"${glide ? ` style="${glide.style}"` : ''}>` +
      `${a.shell ? FX.bgRover : FX.rover}<rect x="${lx}" y="${ly}" width="5" height="5" fill="${light}"${blink}/></g>`
  }
  // Agents waiting for a free lane: the lander's beacon glows amber.
  if (act.agents.some((a) => a.lane < 0 && a.status === 'running')) {
    const [bx, by] = FX.landerBeacon

    out.rovers += `<g class="lp"><g opacity=".25"><rect x="${bx - 5}" y="${by - 5}" width="15" height="15" fill="#ffb84a"/></g><rect x="${bx}" y="${by}" width="5" height="5" fill="#ffb84a"/></g>`
  }
}

function drawRockets(act, now, out) {
  let i = 0

  for (const r of act.rockets) {
    const spec = ROCKETS[r.kind]
    const elapsed = (now - r.at) / 1000

    if (!spec || elapsed < 0) {
      continue
    }
    const len = Math.hypot(spec.dir[0], spec.dir[1])
    const [dx, dy] = [spec.dir[0] / len, spec.dir[1] / len]
    const angle = r1((Math.atan2(dx, -dy) * 180) / Math.PI)
    const [w, h] = r.kind === 'push' ? FX.pushSize : FX.commitSize
    const startY = -EARTH.r - 6
    const at = (t) => {
      const d = spec.dist * t * t
      const o = t < 0.08 ? t / 0.08 : t > 0.82 ? (1 - t) / 0.18 : 1

      return { x: r1(dx * d), y: r1(startY + dy * d), o: Math.round(o * 100) / 100 }
    }
    const flight = rest(`rk${i++}`, spec.dur, elapsed, 12, (t) => { const p = at(t); return `transform:translate(${p.x}px,${p.y}px) rotate(${angle}deg);opacity:${p.o}` })

    if (!flight) {
      continue
    }
    const p0 = at(elapsed / spec.dur)
    const flame = r.kind === 'push' ? FX.pushFlame : FX.commitFlame
    const trail = r.kind === 'push'
      ? [0.45, 0.28, 0.14].map((o, j) => `<rect x="${w / 2 - 5}" y="${h + 25 + j * 14}" width="10" height="10" fill="#6ae6ff" opacity="${o}"/>`).join('')
      : ''

    out.css += flight.css
    out.earth += `<g transform="translate(${p0.x} ${p0.y}) rotate(${angle})" opacity="${p0.o}" style="${flight.style}">` +
      `<g transform="translate(${-w / 2} ${-h / 2})">${FX[r.kind === 'push' ? 'pushRocket' : 'commitRocket']}<g transform="translate(0 ${h})" class="fl">${flame}</g>${trail}</g></g>`
  }
}

function drawStars(act, now, out) {
  let i = 0

  for (const s of act.stars) {
    const elapsed = (now - s.at) / 1000

    if (elapsed < 0) {
      continue
    }
    const x0 = 220 + ((s.seed * 37) % 780)
    const y0 = 50 + ((s.seed * 53) % 150)
    const at = (t) => {
      const k = smooth(t)
      const o = t < 0.12 ? t / 0.12 : t > 0.6 ? (1 - t) / 0.4 : 1

      return { x: r1(x0 + 440 * k), y: r1(y0 + 140 * k), o: Math.round(o * 100) / 100 }
    }
    const glide = rest(`ss${i++}`, STAR_DUR, elapsed, 10, (t) => { const p = at(t); return `transform:translate(${p.x}px,${p.y}px) rotate(18deg);opacity:${p.o}` })

    if (!glide) {
      continue
    }
    const p0 = at(elapsed / STAR_DUR)
    const tail = [0.6, 0.42, 0.28, 0.16, 0.08].map((o, j) => `<rect x="${-10 - j * 9}" y="0" width="9" height="4" fill="#dfe8ff" opacity="${o}"/>`).join('')

    out.css += glide.css
    out.sky += `<g transform="translate(${p0.x} ${p0.y}) rotate(18)" opacity="${p0.o}" style="${glide.style}"><rect x="-1" y="-1" width="6" height="6" fill="#ffffff"/>${tail}</g>`
  }
}

function drawCrew(act, now, out) {
  if (act.crew === 'working') {
    const [x, y, w, h] = FX.astroPack

    // The glow's own faintness sits on an inner group, so the pulse fades it rather than replacing it.
    out.crew += `<g class="bp"><g opacity=".3"><rect x="${x - 5}" y="${y - 5}" width="${w + 10}" height="${h + 10}" fill="#ff4a3a"/></g>` +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ff6a50"/></g>`
  }
  if (act.crew === 'waiting') {
    const [ax, ay] = FX.alienAt
    const [sx, sy] = FX.alienShoulder

    out.css += '.alien{display:none}'
    out.crew += `<g transform="translate(${ax} ${ay})">${FX.alienFront}<g transform="translate(${sx} ${sy})"><g class="wv"><g transform="translate(0 -20)">${FX.alienArm}</g></g></g></g>`
  }
}

const easeIn = (k) => k * k
// Gentle on purpose: the app holds a backdrop still if it flashes or sweeps too fast, so the burst
// spreads its change over seconds rather than packing it into the first one.
const easeOut = (k) => 1 - (1 - k) ** 2

// A value made of phases [from, to, value or fn(0..1)] over seconds since compaction started.
function phaseAt(phases, t) {
  for (const [a, b, f] of phases) {
    if (t >= a && t < b) {
      return typeof f === 'function' ? f((t - a) / (b - a)) : f
    }
  }
  const last = phases[phases.length - 1][2]

  return typeof last === 'function' ? last(1) : last
}

// One animation of `phases` from `t0` to `t1` (seconds since compaction started): keyframes at
// each phase's ends and through its curves, the whole run stepping every 0.1 s. (A timing
// function inside the keyframes stops Chrome from playing the animation at all, so there is one
// for the whole run.)
function novaTrack(name, phases, t0, t1, css) {
  let times = [t0, t1]

  for (const [a, b, f] of phases) {
    const lo = Math.max(a, t0)
    const hi = Math.min(b, t1)

    if (hi <= lo) {
      continue
    }
    const n = typeof f === 'function' ? Math.min(16, Math.max(2, Math.ceil((hi - lo) / 0.4))) : 1

    for (let i = 0; i <= n; i++) {
      times.push(lo + ((hi - lo) * i) / n)
    }
  }
  times = [...new Set(times.map((t) => Math.round(t * 100) / 100))].sort((p, q) => p - q)
  const span = t1 - t0
  const frames = times.map((t) => `${Math.round(((t - t0) / span) * 10000) / 100}%{${css(phaseAt(phases, t))}}`)

  return {
    css: `@keyframes ${name}{${frames.join('')}}`,
    run: `animation:${name} ${r1(span)}s steps(${Math.max(1, Math.round(span / 0.1))}) 1 forwards`,
  }
}

function drawNova(act, now, out) {
  const nova = act.nova

  if (!nova) {
    return
  }
  const t = (now - nova.start) / 1000
  const { burst: B, end } = novaTimes(nova)
  // The whole timeline is drawn: until compaction finishes, the burst is set for the latest it
  // can be, and the finish redraws it sooner.
  const until = end

  if (until - t < 0.1) {
    return
  }
  const C = NOVA.collapse
  // The swirl: one eased turn as the galaxy spirals in, slow at both ends; then, as it bursts back
  // out, one more turn that starts briskly (about 63 degrees a second), is mostly done in nine
  // seconds, and brakes evenly to rest by twelve rather than stopping short. Two whole turns in
  // all, so the galaxy hands back to its own slow spin without a jump.
  const scale = [[0, C, (k) => 1 - 0.97 * easeIn(k)], [C, B, 0.03], [B, B + 7, (k) => 0.03 + 1.01 * easeOut(k)], [B + 7, B + 9.5, (k) => 1.04 - 0.04 * smooth(k)], [B + 9.5, 1e9, 1]]
  const swirl = [[0, C, (k) => 360 * smooth(k)], [C, B, 360], [B, B + 12, (k) => 360 + 360 * (1 - (1 - k) ** 2.1)], [B + 12, 1e9, 720]]
  const hole = [[0, C / 2, 0], [C / 2, C, (k) => smooth(k)], [C, B, 1], [B, B + 1.2, (k) => 1 - smooth(k)], [B + 1.2, 1e9, 0]]
  const holeSize = [[0, C / 2, 0.6], [C / 2, C, (k) => 0.6 + 0.4 * smooth(k)], [C, 1e9, 1]]
  const flash = [[0, B, 0], [B, B + 1, (k) => 0.85 * smooth(k)], [B + 1, B + 4, (k) => 0.85 * (1 - smooth(k))], [B + 4, 1e9, 0]]
  const flashSize = [[0, B, 0.5], [B, B + 4, (k) => 0.5 + 6.5 * easeOut(k)], [B + 4, 1e9, 7]]
  const ring = [[0, B, 0], [B, B + 0.6, (k) => 0.75 * smooth(k)], [B + 0.6, B + 6, (k) => 0.75 * (1 - k)], [B + 6, 1e9, 0]]
  // The shock ring starts as almost a point at the hole's centre (radius 2) and races out from there.
  const ringSize = [[0, B, 0.05], [B, B + 6, (k) => 0.05 + 15.45 * easeOut(k)], [B + 6, 1e9, 15.5]]
  const tracks = [
    ['nv', '.nv', scale, (v) => `transform:scale(${r1(v * 1000) / 1000})`],
    ['nw', '.sw', swirl, (v) => `transform:rotate(${r1(v)}deg)`],
  ]

  // When the app swaps this drawing for the next, it can show this one for a moment still, with
  // its animation stripped. So everything rests at the state it will be in when that next drawing
  // comes: while compaction runs, the galaxy collapsed into the hole (the finish redraws then);
  // after the burst, the supernova over (the cleanup redraws then).
  const restAt = nova.done == null ? Math.max(t, C) : end

  for (const [name, sel, phases, css] of tracks) {
    const k = novaTrack(name, phases, t, until, css)

    out.css += `${k.css}${sel}{${css(phaseAt(phases, restAt))};${k.run}}`
  }
  // The hole, the flash and the shock ring sit on the galaxy's centre, over it and behind the Earth.
  const [gx, gy] = FX.galaxy
  const merged = (opPhases, sizePhases) => {
    // Opacity and size change at different moments: track both on every breakpoint of either.
    const marks = [...new Set([...opPhases, ...sizePhases].flatMap(([a, b]) => [a, b]))].sort((p, q) => p - q)
    const phases = []

    for (let i = 0; i < marks.length - 1; i++) {
      const [a, b] = [marks[i], marks[i + 1]]

      phases.push([a, b, (k) => ({ o: phaseAt(opPhases, a + (b - a) * k), s: phaseAt(sizePhases, a + (b - a) * k) })])
    }
    return phases
  }
  // The hole, the ring and the flash rest the same way (see restAt above); the animation
  // overrides the rest state while it plays.
  const draw = (name, opPhases, sizePhases, body) => {
    const phases = merged(opPhases, sizePhases)
    const k = novaTrack(name, phases, t, until, (v) => `opacity:${Math.round(v.o * 100) / 100};transform:scale(${r1(v.s * 100) / 100})`)
    const rest = phaseAt(phases, restAt)

    out.css += k.css
    return `<g opacity="${Math.round(rest.o * 100) / 100}" transform="scale(${r1(rest.s * 100) / 100})" style="${k.run}">${body}</g>`
  }

  out.sky +=
    `<g transform="translate(${gx} ${gy})">` +
    '<defs><radialGradient id="nvg"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#fff1c8" stop-opacity=".9"/>' +
    '<stop offset=".7" stop-color="#ffb27a" stop-opacity=".35"/><stop offset="1" stop-color="#ff8ad0" stop-opacity="0"/></radialGradient></defs>' +
    draw('nh', hole, holeSize, '<circle r="30" fill="#020208"/><circle r="36" fill="none" stroke="#8a6ad8" stroke-width="3" opacity=".6" class="lp"/>') +
    draw('nr', ring, ringSize, '<circle r="40" fill="none" stroke="#ffe2b0" stroke-width="5" vector-effect="non-scaling-stroke"/>') +
    draw('nf', flash, flashSize, '<circle r="40" fill="url(#nvg)"/>') +
    '</g>'
}

// The effects for one drawing: CSS and SVG fragments for the scene's tokens.
export function fxParts(act, now) {
  const out = { css: '', sky: '', earth: '', crew: '', rovers: '' }

  drawNova(act, now, out)
  drawStars(act, now, out)
  drawRockets(act, now, out)
  drawCrew(act, now, out)
  drawRovers(act, now, out)
  // Looping motions take their phase from the clock, so a redraw doesn't make every star flash at once.
  out.css +=
    `.t1{animation-delay:${loopDelay(5, now)}s}.t2{animation-delay:${loopDelay(7, now)}s}` +
    `.t3{animation-delay:${loopDelay(9, now)}s}.t4{animation-delay:${loopDelay(11, now)}s}` +
    `.lp{animation:lp 2.4s steps(24) ${loopDelay(2.4, now)}s infinite}@keyframes lp{0%,100%{opacity:1}50%{opacity:.3}}` +
    `.bp{animation:bp 2.4s steps(24) ${loopDelay(2.4, now)}s infinite}@keyframes bp{0%,100%{opacity:1}50%{opacity:0}}` +
    `.fl{animation:fl 1.2s steps(12) ${loopDelay(1.2, now)}s infinite}@keyframes fl{0%,100%{opacity:1}50%{opacity:.55}}` +
    `.wv{animation:wv 3.2s steps(32) ${loopDelay(3.2, now)}s infinite}@keyframes wv{0%,100%{transform:rotate(-12deg)}50%{transform:rotate(22deg)}}`
  return out
}
