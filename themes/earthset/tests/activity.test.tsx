import { expect, test } from 'claude-code/testing'

import {
  addRocket,
  addStar,
  agentEnded,
  compacted,
  emptyActivity,
  fxParts,
  gitLaunches,
  prune,
  reconcile,
  sceneTime,
  NOVA_LEAD,
  novaClock,
  novaDone,
  novaEndsIn,
  novaMode,
  novaNext,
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

test('a sharp fall in the context window reads as a compaction; a new model or a small change does not', () => {
  // 160k tokens down to 30k in a 200k window: compacted.
  expect(compacted(160_000, 30_000, 200_000)).toBe(true)
  // An early /compact, 50k down to 8k.
  expect(compacted(50_000, 8000, 200_000)).toBe(true)
  // The same tokens in a bigger window (a new model): the percentage falls, the tokens don't.
  expect(compacted(100_000, 100_000, 1_000_000)).toBe(false)
  // A small fall, or one that leaves most of the conversation.
  expect(compacted(60_000, 45_000, 200_000)).toBe(false)
  expect(compacted(190_000, 150_000, 200_000)).toBe(false)
  // In a 1M window a fall must be bigger to count.
  expect(compacted(160_000, 30_000, 1_000_000)).toBe(true)
  expect(compacted(90_000, 20_000, 1_000_000)).toBe(false)
})

// A supernova asked for at T0: its shader's timeline starts a second later, at S.
const S = T0 + NOVA_LEAD

test('a compaction starts the supernova clock; it bursts when compaction finishes and is gone once settled', () => {
  const started = novaStart(emptyActivity(), T0)

  // In the second before the shader, no shader numbers yet.
  expect(novaClock(started, T0 + 500)).toBe(null)
  // Collapsing, then the hole waiting: phase 1, with the seconds since the timeline started.
  expect(novaClock(started, S + 2000)).toEqual({ phase: 1, ago: 2, since: 0 })
  expect(novaClock(started, S + 60_000)).toEqual({ phase: 1, ago: 60, since: 0 })
  // Compaction finished: phase 2, with the seconds since the burst began.
  const done = novaDone(started, S + 60_000)

  expect(novaClock(done, S + 60_300)).toEqual({ phase: 2, ago: 60.3, since: 0.3 })
  // The shader's part is over 13 seconds after the burst.
  expect(novaClock(done, S + 72_900)).not.toBe(null)
  expect(novaClock(done, S + 73_000)).toBe(null)
  expect(novaClock(emptyActivity(), T0)).toBe(null)
  // The supernova itself leaves once the scene is moving again, a few seconds later.
  expect(prune(done, S + 74_000).nova).not.toBe(null)
  expect(prune(done, S + 76_000).nova).toBe(null)
})

test('around the shader the scene is drawn still: held a second before, still under it, then moving', () => {
  const done = novaDone(novaStart(emptyActivity(), T0), S + 10_000)

  expect(novaMode(emptyActivity(), T0)).toBe('moving')
  expect(novaMode(done, T0)).toBe('hold')
  expect(novaMode(done, S)).toBe('still')
  expect(novaMode(done, S + 22_900)).toBe('still')
  expect(novaMode(done, S + 23_000)).toBe('moving')
  // Redraws come when the shader comes, when it goes, and when the scene moves again.
  expect(novaNext(done, T0)).toBe(NOVA_LEAD)
  expect(novaNext(done, S)).toBe(23_000)
  expect(novaNext(done, S + 23_000)).toBe(2850)
  expect(novaNext(done, S + 26_000)).toBe(0)
  expect(novaNext(emptyActivity(), T0)).toBe(null)
})

test("the scene's slow loops stand still from the request until the scene moves again, then carry on", () => {
  expect(sceneTime(emptyActivity(), T0 + 5000)).toBe(T0 + 5000)
  const started = novaStart(emptyActivity(), T0)

  expect(sceneTime(started, T0 + 500)).toBe(T0)
  expect(sceneTime(started, S + 5000)).toBe(T0)
  // Finished 10 s in: the shader is over 23 s in, and the scene moves again 2.85 s after that.
  const done = novaDone(started, S + 10_000)
  const moves = S + 23_000 + 2850

  expect(sceneTime(done, moves - 100)).toBe(T0)
  // From then the scene carries on from where it stood, pruned or not.
  expect(sceneTime(done, moves + 500)).toBe(T0 + 500)
  const pruned = prune(done, moves + 500)

  expect(pruned.nova).toBe(null)
  expect(sceneTime(pruned, moves + 500)).toBe(T0 + 500)
  // A new supernova keeps the stillness of the last, pruned or not.
  expect(sceneTime(novaStart(done, moves + 4000), moves + 4000)).toBe(T0 + 4000)
  const again = novaStart(pruned, moves + 20_000)

  expect(sceneTime(again, moves + 25_000)).toBe(T0 + 20_000)
})

test('a compaction that finishes during the collapse bursts only once the collapse is over', () => {
  const done = novaDone(novaStart(emptyActivity(), T0), S + 2000)

  expect(novaClock(done, S + 3000)).toEqual({ phase: 2, ago: 3, since: 0 })
  expect(novaClock(done, S + 7000)).toEqual({ phase: 2, ago: 7, since: 1 })
  // Even one that finishes before the shader comes.
  expect(novaClock(novaDone(novaStart(emptyActivity(), T0), T0 + 200), S + 7000)).toEqual({ phase: 2, ago: 7, since: 1 })
})

test('a compaction that never reports finishing still bursts after two minutes', () => {
  const started = novaStart(emptyActivity(), T0)

  expect(novaClock(started, S + 119_000)?.phase).toBe(1)
  expect(novaClock(started, S + 121_000)).toEqual({ phase: 2, ago: 121, since: 1 })
})

test("the supernova's numbers stay inside the ranges the shader declares", () => {
  const started = novaStart(emptyActivity(), T0)

  for (const act of [started, novaDone(started, S + 2000), novaDone(started, S + 100_000)]) {
    for (let t = T0; t < T0 + 140_000; t += 500) {
      const n = novaClock(act, t)

      if (n) {
        expect(n.ago >= 0 && n.ago <= 150).toBe(true)
        expect(n.since >= 0 && n.since <= 20).toBe(true)
      }
    }
  }
})

test('the scene draws no supernova of its own: the shader draws it', () => {
  const started = novaStart(emptyActivity(), T0)

  for (const act of [started, novaDone(started, S + 10_000)]) {
    const fx = fxParts(act, S + 10_300)

    expect(fx.sky).toBe('')
    expect(/@keyframes n[vwfrh]\{/.test(fx.css)).toBe(false)
  }
})

test('no keyframe sets its own stepped timing, which stops Chrome playing the animation', () => {
  let act = novaDone(novaStart(emptyActivity(), T0), T0 + 30_000)

  act = addStar(addRocket(spawnAgent(act, 'a', T0), 'commit', T0), T0)
  for (const t of [T0 + 1000, T0 + 30_200, T0 + 33_000]) {
    expect(fxParts(act, t).css.includes('animation-timing-function')).toBe(false)
  }
})

test('the supernova knows when its shader is over, so the theme can redraw without it', () => {
  const started = novaStart(emptyActivity(), T0)

  expect(novaEndsIn(emptyActivity(), T0)).toBe(null)
  // Not yet finished: two minutes for the hole at most, then 13 seconds of burst and spin.
  expect(novaEndsIn(started, S)).toBe(133_000)
  // Finished 10 s in: the burst starts then and is gone 13 seconds later.
  expect(novaEndsIn(novaDone(started, S + 10_000), S + 10_000)).toBe(13_000)
  // Finished during the collapse: the burst waits for the collapse to end at 6 s.
  expect(novaEndsIn(novaDone(started, S + 2000), S + 2000)).toBe(17_000)
})
