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
// - a supernova when the context window compacts (its state here; hooks/nova.ts draws it on the GPU):
//   the galaxy spirals into a dark hole that waits while compaction runs, then bursts out in one
//   bright flash and a shock ring and settles back into its slow turn.
// The hooks module keeps the state and calls these. Every one-shot motion is drawn from where
// it is at the moment of drawing, over what is left of it, so a redraw can never send anything
// back; every step lands on a 0.1 s tick.
import { EARTH, FX } from './scenes.js'

export const LIMITS = { lanes: 3, rockets: 3, stars: 3, tasks: 128 }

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
  return { agents: [], rockets: [], stars: [], crew: 'idle', nova: null, paused: 0 }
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

// Around the shader, in ms. The app shows its still frame of the scene while a shader plays, and
// that frame holds the last drawing it has loaded. So the scene is drawn still a second before the
// shader comes, and the frame is up to date when it shows. After the shader goes, the app waits
// 2.5 s before playing the scene again; the scene stays still until then.
export const NOVA_LEAD = 1000
const NOVA_TAIL = 2850

// The scene stands still from the request until the tail is over.
const stillFrom = (nova) => nova.at ?? nova.start
const stillUntil = (nova) => nova.start + novaTimes(nova).end * 1000 + NOVA_TAIL

// How long from `now` until the supernova's shader is over, in ms; null when there is none.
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
  return { ...withoutNova(act, now), nova: { at: now, start: now + NOVA_LEAD, done: null } }
}

// While a supernova plays, the app shows a still copy of the scene under the shader, so the
// scene's slow loops (the galaxy's turn, day and night, the clouds, the twinkle) stand still with
// it. This is their clock: it stops for each supernova, from the second before its shader to the
// moment the app plays the scene again, and carries on from there, so nothing jumps when the
// shader comes or goes. Effects tied to the session (rovers, rockets, shooting stars) keep the
// real clock.
export function sceneTime(act, now) {
  const nova = act.nova
  const still = nova ? Math.min(Math.max(0, now - stillFrom(nova)), stillUntil(nova) - stillFrom(nova)) : 0

  return now - (act.paused ?? 0) - still
}

// A supernova leaves, and the time the scene stood still for it is kept.
function withoutNova(act, now) {
  const nova = act.nova

  if (!nova) {
    return act
  }
  const held = Math.max(0, Math.min(now, stillUntil(nova)) - stillFrom(nova))

  return { ...act, nova: null, paused: (act.paused ?? 0) + held }
}

// How a drawing at `now` shows the scene: 'hold' still, in the second before the shader (the app
// keeps playing it, so it keeps its frame of the scene up to date); 'still', with no animation at
// all, under the shader; 'moving' otherwise.
export function novaMode(act, now) {
  const nova = act.nova

  if (!nova) {
    return 'moving'
  }
  if (now < nova.start) {
    return 'hold'
  }
  return novaClock(act, now) ? 'still' : 'moving'
}

// How long from `now` until the next point where the drawing changes for the supernova: the
// shader comes, it goes, and the scene moves again. Null when there is none.
export function novaNext(act, now) {
  const nova = act.nova

  if (!nova) {
    return null
  }
  const next = [nova.start, nova.start + novaTimes(nova).end * 1000, stillUntil(nova)].find((t) => t > now)

  return next === undefined ? 0 : next - now
}

// Whether the context window falling from `before` to `after` tokens is a compaction: a fall of at
// least a tenth of the window that leaves at most 60 % of what there was. A new model with a
// bigger window changes the percentage but not the tokens, so it sets off nothing.
export function compacted(before, after, window) {
  return before - after >= 0.1 * (window > 0 ? window : 200_000) && after <= 0.6 * before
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
  const novaOver = Boolean(act.nova) && now >= stillUntil(act.nova)
  // A batch can finish faster than rovers can leave. Bound only overlapping exit
  // animations so the SVG stays within the host limit. Keep every running task.
  const leaving = Array(LIMITS.lanes).fill(0)

  return {
    ...(novaOver ? withoutNova(act, now) : act),
    agents: act.agents.filter((a) => !isGone(a, now) && (a.status === 'running' || ++leaving[a.lane] <= 3)),
    rockets: act.rockets.filter((r) => now - r.at < (ROCKETS[r.kind]?.dur ?? 0) * 1000),
    stars: act.stars.filter((s) => now - s.at < STAR_DUR * 1000),
  }
}

// A task starts, an agent or a background shell command: its rover rolls in to its lane's
// parking spot, or waits for a free lane.
export function spawnAgent(act, id, now, shell = false, launches = []) {
  act = prune(act, now)
  // One rover per running task. A task that runs again while its old rover is still driving off
  // (a resumed subagent) gets a fresh rover; the old one finishes leaving.
  if (act.agents.some((a) => a.id === id && a.status === 'running')) {
    return act
  }
  // A missing completion event must not let the queue grow indefinitely.
  // Keep the visible rovers and favor recent tasks over stale waiting entries.
  if (act.agents.filter(a => a.status === 'running').length >= LIMITS.tasks) {
    const oldest = act.agents.find(a => a.lane < 0 && a.status === 'running')

    act = { ...act, agents: act.agents.filter(a => a !== oldest) }
  }
  let agent = { id, shell, at: now, lane: freeLane(act.agents), status: 'running', move: null }

  if (shell && launches.length) {
    agent.launches = launches
  }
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
    delete done.launches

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
    const elapsed = (now - m.at) / 1000
    const xAt = (t) => r1(m.from + (m.to - m.from) * smooth(t))
    const glide = rest(`rv${i}`, m.dur, elapsed, 8, (t) => `transform:translate(${xAt(t)}px,${y}px)`)
    const [lx, ly] = a.shell ? FX.bgRoverLight : FX.roverLight
    const light = a.status === 'failed' ? '#ff5a5a' : a.status === 'done' ? '#eef2ff' : '#7dff9a'
    const blink = a.status === 'done' ? '' : ' class="lp"'

    if (glide) {
      out.css += glide.css
    }
    // One small arc of dust where the rear tread left the ground. Without motion
    // the flecks stay invisible, so a still frame never leaves them hanging.
    if (a.status !== 'running' && elapsed >= 0) {
      const dust = rest(`dust${i}`, 2.4, elapsed, 4, (t) => {
        const arc = 4 * t * (1 - t)

        return `transform:translate(${r1(m.from - 18 * t)}px,${r1(y + 35 - 10 * arc)}px);opacity:${r1(0.5 * arc)}`
      })

      if (dust) {
        out.css += dust.css
        out.rovers += `<g opacity="0" style="${dust.style}">${FX.roverDust}</g>`
      }
    }
    out.rovers += `<g transform="translate(${r1(posAt(m, now))} ${y})"${glide ? ` style="${glide.style}"` : ''}>` +
      `${a.shell ? FX.bgRover : FX.rover}<rect x="${lx}" y="${ly}" width="5" height="5" fill="${light}"${blink}/></g>`
    i++
  }
  // Keep the pulsing beacon. Steady lamps below the windows count the queue, then a plus.
  const waiting = act.agents.filter((a) => a.lane < 0 && a.status === 'running').length

  if (waiting > 0) {
    const [bx, by] = FX.landerBeacon
    const [x, y] = FX.landerLights
    const lamps = Array.from({ length: Math.min(waiting, 5) }, (_, j) =>
      `<rect x="${j * 10}" y="0" width="5" height="5" fill="#ffbd52"/>`).join('')
    const plus = waiting > 5 ? '<path fill="#ffbd52" d="M54 -3h4v4h4v4h-4v4h-4V5h-4V1h4z"/>' : ''

    out.rovers += `<g class="lp"><g opacity=".25"><rect x="${bx - 5}" y="${by - 5}" width="15" height="15" fill="#ffb84a"/></g><rect x="${bx}" y="${by}" width="5" height="5" fill="#ffb84a"/></g>`
    out.rovers += `<g transform="translate(${x} ${y})"><rect x="-10" y="-3" width="80" height="13" fill="#24263a"/>${lamps}${plus}</g>`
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

// The supernova is drawn on the GPU by hooks/nova.ts. What it needs from a drawing: the phase (1
// while compacting, 2 once finished), seconds since compaction started, and seconds since the burst.
export function novaClock(act, now) {
  const nova = act.nova

  if (!nova) {
    return null
  }
  const ago = (now - nova.start) / 1000
  const { burst, end } = novaTimes(nova)

  if (ago < 0 || ago >= end) {
    return null
  }
  const bursting = nova.done != null || ago >= NOVA.holdMax
  const r2 = (n) => Math.round(n * 100) / 100

  return { phase: bursting ? 2 : 1, ago: r2(Math.min(150, Math.max(0, ago))), since: r2(bursting ? Math.min(20, Math.max(0, ago - burst)) : 0) }
}

// The effects for one drawing: CSS and SVG fragments for the scene's tokens.
export function fxParts(act, now) {
  const out = { css: '', sky: '', earth: '', crew: '', rovers: '' }

  drawStars(act, now, out)
  drawRockets(act, now, out)
  drawCrew(act, now, out)
  drawRovers(act, now, out)
  // Looping motions take their phase from the clock, so a redraw doesn't restart them. (The
  // twinkle takes its phase from the scene's clock, in hooks/earth.js.)
  out.css +=
    `.lp{animation:lp 2.4s steps(24) ${loopDelay(2.4, now)}s infinite}@keyframes lp{0%,100%{opacity:1}50%{opacity:.3}}` +
    `.bp{animation:bp 2.4s steps(24) ${loopDelay(2.4, now)}s infinite}@keyframes bp{0%,100%{opacity:1}50%{opacity:0}}` +
    `.fl{animation:fl 1.2s steps(12) ${loopDelay(1.2, now)}s infinite}@keyframes fl{0%,100%{opacity:1}50%{opacity:.55}}` +
    `.wv{animation:wv 3.2s steps(32) ${loopDelay(3.2, now)}s infinite}@keyframes wv{0%,100%{transform:rotate(-12deg)}50%{transform:rotate(22deg)}}`
  return out
}
