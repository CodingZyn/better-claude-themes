import { expect, test } from 'claude-code/testing'

import {
  addRocket,
  addStar,
  agentEnded,
  emptyActivity,
  fxParts,
  gitLaunches,
  prune,
  reconcile,
  novaDone,
  novaEndsIn,
  novaStart,
  setCrew,
  spawnAgent,
  taskNotice,
} from '../hooks/activity.js'
import { FX } from '../hooks/scenes.js'

const T0 = 1_000_000

const roversIn = (svg: string) => svg.split(FX.rover).length - 1 + (svg.split(FX.bgRover).length - 1)

test('at most three rovers take lanes; the rest wait in the lander', () => {
  let act = emptyActivity()

  for (const id of ['a', 'b', 'c', 'd']) {
    act = spawnAgent(act, id, T0)
  }
  expect(act.agents.map((a) => a.lane)).toEqual([0, 1, 2, -1])
  const fx = fxParts(act, T0)

  expect(roversIn(fx.rovers)).toBe(3)
  // The lander's beacon glows amber for the one waiting.
  expect(fx.rovers).toContain('#ffb84a')
})

test('a rover rolls in to its parking spot and stays there while its agent runs', () => {
  const act = spawnAgent(emptyActivity(), 'a', T0)
  const move = act.agents[0]?.move

  expect(move?.from).toBe(FX.track[0])
  expect(move?.to).toBe(FX.parks[0])
  // Long after it parked, it is drawn standing still at its spot.
  const parked = fxParts(act, T0 + 600_000).rovers

  expect(parked).toContain(`translate(${FX.parks[0]} ${FX.lanes[0]})`)
  expect(parked.includes('animation:rv')).toBe(false)
})

test('agents get the white rover, background shell commands the gold crawler', () => {
  const act = spawnAgent(spawnAgent(emptyActivity(), 'agent', T0, false), 'shell', T0, true)
  const svg = fxParts(act, T0 + 1000).rovers

  expect(svg.split(FX.rover).length - 1).toBe(1)
  expect(svg.split(FX.bgRover).length - 1).toBe(1)
})

test('a finished agent drives off the right edge, frees its lane, and is gone after', () => {
  let act = emptyActivity()

  for (const id of ['a', 'b', 'c', 'd']) {
    act = spawnAgent(act, id, T0)
  }
  act = agentEnded(act, 'b', T0 + 60_000)
  const b = act.agents.find((a) => a.id === 'b')
  const d = act.agents.find((a) => a.id === 'd')

  expect(b?.move?.from).toBe(FX.parks[1])
  expect(b?.move?.to).toBe(FX.track[3])
  expect(b?.status).toBe('done')
  expect(d?.lane).toBe(1)
  expect(d?.move?.to).toBe(FX.parks[1])
  const exitEnds = T0 + 60_000 + (b?.move?.dur ?? 0) * 1000

  expect(prune(act, exitEnds + 1).agents.some((a) => a.id === 'b')).toBe(false)
  expect(roversIn(fxParts(act, exitEnds + 1).rovers)).toBe(3)
})

test('a redraw mid-glide draws the rest of it from where the rover is now, never from the start', () => {
  const act = spawnAgent(emptyActivity(), 'a', T0)
  const m = act.agents[0]?.move
  const half = T0 + ((m?.dur ?? 0) * 1000) / 2
  const css = fxParts(act, half).css
  const first = Number(css.match(/@keyframes rv0\{0%\{transform:translate\((-?[0-9.]+)px/)?.[1])

  // Halfway in time is halfway in distance on the eased path, nowhere near the left edge.
  expect(first).toBeGreaterThan(FX.track[0] + 100)
  expect(first).toBeLessThan(FX.parks[0] ?? 0)
  // The animation runs for what is left, with no negative delay.
  const rovers = fxParts(act, half).rovers

  expect(rovers).toContain(`animation:rv0 ${Math.round(((m?.dur ?? 0) / 2) * 10) / 10}s`)
  expect(rovers.includes('s -')).toBe(false)
})

test('agents the session no longer lists leave; failed ones leave with a red light', () => {
  let act = spawnAgent(spawnAgent(emptyActivity(), 'a', T0), 'b', T0)

  act = reconcile(act, [{ id: 'b', taskStatus: 'failed' }], T0 + 5000)
  expect(act.agents.find((a) => a.id === 'a')?.status).toBe('done')
  expect(act.agents.find((a) => a.id === 'b')?.status).toBe('failed')
  expect(fxParts(act, T0 + 5000).rovers).toContain('#ff5a5a')
})

test('git commits and pushes launch different rockets', () => {
  expect(gitLaunches('git commit -m "x"')).toEqual(['commit'])
  expect(gitLaunches('git -C repo push origin main')).toEqual(['push'])
  expect(gitLaunches('git add . && git commit -m x && git push')).toEqual(['commit', 'push'])
  expect(gitLaunches('echo committed; git status')).toEqual([])

  const act = addRocket(addRocket(emptyActivity(), 'commit', T0), 'push', T0)
  const earth = fxParts(act, T0 + 2000).earth

  expect(earth).toContain('#c0283c')
  expect(earth).toContain('#3ad6ff')
  expect(fxParts(act, T0 + 60_000).earth).toBe('')
})

test('a shooting star crosses for each message, three at most', () => {
  let act = emptyActivity()

  for (let i = 0; i < 5; i++) {
    act = addStar(act, T0 + i * 100)
  }
  expect(act.stars.length).toBe(3)
  expect(fxParts(act, T0 + 1000).sky).toContain('rotate(18)')
  expect(fxParts(act, T0 + 20_000).sky).toBe('')
})

test('the crew shows working and waiting', () => {
  const working = fxParts(setCrew(emptyActivity(), 'working'), T0)
  const waiting = fxParts(setCrew(emptyActivity(), 'waiting'), T0)
  const idle = fxParts(emptyActivity(), T0)

  expect(working.crew).toContain(`x="${FX.astroPack[0]}" y="${FX.astroPack[1]}"`)
  expect(working.crew).toContain('class="bp"')
  expect(waiting.css).toContain('.alien{display:none}')
  expect(waiting.crew).toContain('class="wv"')
  expect(idle.crew).toBe('')
})

test('every effect moves slowly and in steps of 0.1 s or more', () => {
  const act = setCrew(addStar(addRocket(spawnAgent(emptyActivity(), 'a', T0), 'push', T0), T0), 'working')
  const css = fxParts(act, T0 + 1234).css

  for (const m of css.matchAll(/animation:[a-z0-9]+ ([0-9.]+)s steps\((\d+)\)/g)) {
    expect(Number(m[1]) / Number(m[2])).toBeGreaterThanOrEqual(0.09)
  }
})

test('demo rovers stay until the demo ends them, whatever the session lists', () => {
  const act = spawnAgent(spawnAgent(emptyActivity(), 'demo-agent', T0, false), 'demo-shell', T0, true)

  expect(reconcile(act, [], T0 + 5000).agents.every((a) => a.status === 'running')).toBe(true)
})

test('a background shell command stays until its notice, however the agent list looks', () => {
  const act = spawnAgent(emptyActivity(), 'b7x2', T0, true)

  expect(reconcile(act, [], T0 + 60_000).agents[0]?.status).toBe('running')
  // One the session never reports on still leaves after three hours.
  expect(reconcile(act, [], T0 + 3 * 60 * 60 * 1000 + 1).agents[0]?.status).toBe('done')
})

test("a task's finish notice names the task and how it ended", () => {
  const done = '<task-notification>\n<task-id>b7x2</task-id>\n<status>completed</status>\n</task-notification>'
  const failed = '<task-notification><task-id>a1</task-id><status>failed</status></task-notification>'

  expect(taskNotice(done)).toEqual({ id: 'b7x2', failed: false })
  expect(taskNotice(failed)).toEqual({ id: 'a1', failed: true })
  expect(taskNotice('hello')).toBe(null)
})

test('a compaction collapses the galaxy into a hole that waits, then it goes supernova and settles', () => {
  const started = novaStart(emptyActivity(), T0)
  // Collapsing: the galaxy shrinks and swirls toward its centre.
  const collapsing = fxParts(started, T0 + 2000)

  expect(collapsing.css).toContain('.nv{animation:nv')
  expect(collapsing.css).toContain('.sw{animation:nw')
  // Still compacting a minute later: the dark hole waits, the galaxy shrunk away.
  const waiting = fxParts(started, T0 + 60_000)

  expect(waiting.sky).toContain('fill="#020208"')
  expect(waiting.css).toContain('@keyframes nh{0%{opacity:1;')
  // Compaction finished: one bright flash and a shock ring burst out.
  const done = novaDone(started, T0 + 60_000)
  const burst = fxParts(done, T0 + 60_300)

  expect(burst.sky).toContain('url(#nvg)')
  expect(burst.css).toContain('@keyframes nf{')
  // One flash only: its opacity rises once and falls once.
  const flash = burst.css.match(/@keyframes nf\{(.*?)\}\}/)?.[1] ?? ''
  const ops = [...flash.matchAll(/opacity:([0-9.]+)/g)].map((m) => Number(m[1]))
  const peak = ops.indexOf(Math.max(...ops))

  expect(ops.slice(0, peak + 1).every((o, i, a) => i === 0 || o >= (a[i - 1] ?? 0))).toBe(true)
  expect(ops.slice(peak).every((o, i, a) => i === 0 || o <= (a[i - 1] ?? 1))).toBe(true)
  // Settled and gone once the spin has eased out.
  expect(fxParts(done, T0 + 75_000).sky).toBe('')
  expect(prune(done, T0 + 75_000).nova).toBe(null)
})

test("a compaction that never reports finishing still bursts after two minutes", () => {
  const started = novaStart(emptyActivity(), T0)

  expect(fxParts(started, T0 + 121_000).sky).toContain('url(#nvg)')
})

test('no keyframe sets its own stepped timing, which stops Chrome playing the animation', () => {
  let act = novaDone(novaStart(emptyActivity(), T0), T0 + 30_000)

  act = addStar(addRocket(spawnAgent(act, 'a', T0), 'commit', T0), T0)
  for (const t of [T0 + 1000, T0 + 30_200, T0 + 33_000]) {
    expect(fxParts(act, t).css.includes('animation-timing-function')).toBe(false)
  }
})

test('the supernova knows when it is over, so the theme can redraw without it', () => {
  const started = novaStart(emptyActivity(), T0)

  expect(novaEndsIn(emptyActivity(), T0)).toBe(null)
  // Not yet finished: two minutes for the hole at most, then 13 seconds of burst and spin.
  expect(novaEndsIn(started, T0)).toBe(133_000)
  // Finished 10 s in: the burst starts then and is gone 13 seconds later.
  expect(novaEndsIn(novaDone(started, T0 + 10_000), T0 + 10_000)).toBe(13_000)
  // Finished during the collapse: the burst waits for the collapse to end at 6 s.
  expect(novaEndsIn(novaDone(started, T0 + 2000), T0 + 2000)).toBe(17_000)
})

test('the burst builds over seconds, not in a blink', () => {
  const done = novaDone(novaStart(emptyActivity(), T0), T0 + 10_000)
  const flash = fxParts(done, T0 + 10_000).css.match(/@keyframes nf\{(.*?)\}\}/)?.[1] ?? ''
  // Find when the flash peaks: no earlier than 0.8 s into the run.
  const frames = [...flash.matchAll(/([0-9.]+)%\{opacity:([0-9.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
  const peak = frames.reduce((a, b) => ((b[1] ?? 0) > (a[1] ?? 0) ? b : a), [0, 0])
  const run = (novaEndsIn(done, T0 + 10_000) ?? 0) / 1000

  expect(((peak[0] ?? 0) / 100) * run).toBeGreaterThanOrEqual(0.8)
  expect(peak[1]).toBeLessThanOrEqual(0.85)
})

test('every supernova part rests at its finished, invisible look', () => {
  const started = novaStart(emptyActivity(), T0)

  for (const act of [started, novaDone(started, T0 + 10_000)]) {
    for (const t of [T0 + 3000, T0 + 10_000, T0 + 12_000]) {
      const sky = fxParts(act, t).sky

      // The hole, the ring and the flash: each group's own opacity, before its animation, is 0.
      for (const m of sky.matchAll(/<g opacity="([0-9.]+)" transform="scale\(/g)) {
        expect(Number(m[1])).toBe(0)
      }
    }
  }
})

test('the swirl is one slow turn on the way in and one easing turn on the way out', () => {
  const started = novaStart(emptyActivity(), T0)
  const spiral = fxParts(started, T0).css.match(/@keyframes nw\{(.*?)\}\}/)?.[1] ?? ''
  const angles = [...spiral.matchAll(/rotate\(([0-9.]+)deg\)/g)].map((m) => Number(m[1]))

  // The way in ends at one full turn (the turn out, already set for the latest the burst could
  // come, follows later in the same run).
  const turnIn = angles.slice(0, angles.indexOf(360) + 1)

  expect(turnIn.length).toBeGreaterThan(2)
  // Eased: the first stretch turns far less than the fastest.
  const turns = turnIn.slice(1).map((a, i) => a - (turnIn[i] ?? 0)).filter((d) => d > 0)

  expect((turns[0] ?? 0) < Math.max(...turns) / 3).toBe(true)
  // On the way out: from one full turn to two, fastest at the burst and slowing to a stop.
  const out = fxParts(novaDone(started, T0 + 10_000), T0 + 10_000).css.match(/@keyframes nw\{(.*?)\}\}/)?.[1] ?? ''
  const outAngles = [...out.matchAll(/rotate\(([0-9.]+)deg\)/g)].map((m) => Number(m[1]))
  const outTurns = outAngles.slice(1).map((a, i) => a - (outAngles[i] ?? 0)).filter((d) => d > 0)

  expect(outAngles[0]).toBe(360)
  expect(outAngles[outAngles.length - 1]).toBe(720)
  expect((outTurns[0] ?? 0) > (outTurns[outTurns.length - 1] ?? 0)).toBe(true)
})

test("the outward spin eases into the galaxy's own slow turn instead of stopping short", () => {
  const done = novaDone(novaStart(emptyActivity(), T0), T0 + 10_000)
  const out = fxParts(done, T0 + 10_000).css.match(/@keyframes nw\{(.*?)\}\}/)?.[1] ?? ''
  const frames = [...out.matchAll(/([0-9.]+)%\{transform:rotate\(([0-9.]+)deg\)/g)].map((m) => [Number(m[1]), Number(m[2])])
  const run = (novaEndsIn(done, T0 + 10_000) ?? 0) / 1000
  const at = (sec: number) =>
    frames.reduce((a, b) => (Math.abs(((b[0] ?? 0) / 100) * run - sec) < Math.abs(((a[0] ?? 0) / 100) * run - sec) ? b : a), [0, 0])
  const [, a0] = at(0)
  const [, a9] = at(9)
  const [, a11] = at(11)
  const [, a12] = at(12)

  // One turn, mostly done by nine seconds as before.
  expect((a9 ?? 0) - (a0 ?? 0)).toBeGreaterThan(300)
  // Then it brakes evenly: still turning in the 9-11 s stretch, nearly still by the end.
  expect((a11 ?? 0) - (a9 ?? 0)).toBeGreaterThan(5)
  expect((a12 ?? 0) - (a11 ?? 0)).toBeLessThan((a11 ?? 0) - (a9 ?? 0))
})

test('the shock ring starts as a single point at the centre of the hole', () => {
  const done = novaDone(novaStart(emptyActivity(), T0), T0 + 10_000)
  const ring = fxParts(done, T0 + 10_000).css.match(/@keyframes nr\{(.*?)\}\}/)?.[1] ?? ''
  const first = Number(ring.match(/^0%\{opacity:[0-9.]+;transform:scale\(([0-9.]+)\)/)?.[1])

  // Its circle has a radius of 40, so it starts well under a unit across: a point.
  expect(40 * first).toBeLessThan(1)
})
