import { expect, test } from 'claude-code/testing'

import {
  addRocket,
  addStar,
  agentEnded,
  agentToolCall,
  emptyActivity,
  fxParts,
  gitLaunches,
  prune,
  reconcile,
  setCrew,
  spawnAgent,
  workX,
} from '../hooks/activity.js'
import { FX } from '../hooks/scenes.js'

const T0 = 1_000_000

test('at most three rovers take lanes; the rest wait in the lander', () => {
  let act = emptyActivity()

  for (const id of ['a', 'b', 'c', 'd']) {
    act = spawnAgent(act, id, T0)
  }
  expect(act.agents.map((a) => a.lane)).toEqual([0, 1, 2, -1])
  const fx = fxParts(act, T0)

  expect(fx.rovers.split(FX.rover).length - 1).toBe(3)
  // The lander's beacon glows amber for the one waiting.
  expect(fx.rovers).toContain('#ffb84a')
})

test("a rover creeps forward with its agent's tool calls but never reaches the end", () => {
  let act = spawnAgent(emptyActivity(), 'a', T0)
  let last = act.agents[0]?.move?.to ?? 0

  for (let i = 1; i <= 60; i++) {
    act = agentToolCall(act, 'a', T0 + i * 1000)
    const to = act.agents[0]?.move?.to ?? 0

    expect(to).toBeGreaterThanOrEqual(last)
    last = to
  }
  expect(last).toBeLessThan(FX.track[2] + 1)
  expect(workX(0)).toBe(FX.track[1])
})

test('a finished agent drives off the right edge, frees its lane, and is gone after', () => {
  let act = emptyActivity()

  for (const id of ['a', 'b', 'c', 'd']) {
    act = spawnAgent(act, id, T0)
  }
  act = agentEnded(act, 'b', T0 + 10_000)
  const b = act.agents.find((a) => a.id === 'b')
  const d = act.agents.find((a) => a.id === 'd')

  expect(b?.move?.to).toBe(FX.track[3])
  expect(b?.status).toBe('done')
  expect(d?.lane).toBe(1)
  // Once its exit drive is over, it no longer exists.
  const exitEnds = T0 + 10_000 + (b?.move?.dur ?? 0) * 1000

  expect(prune(act, exitEnds + 1).agents.some((a) => a.id === 'b')).toBe(false)
  expect(fxParts(act, exitEnds + 1).rovers.split(FX.rover).length - 1).toBe(3)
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
  // Long gone after its flight.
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

  expect(working.crew).toContain('#bff0ff')
  expect(waiting.css).toContain('.alien{display:none}')
  expect(waiting.crew).toContain('class="wv"')
  expect(idle.crew).toBe('')
})

test('every effect moves slowly, on the 0.1 s tick, and loops take their phase from the clock', () => {
  let act = setCrew(addStar(addRocket(spawnAgent(emptyActivity(), 'a', T0), 'push', T0), T0), 'working')

  act = agentToolCall(act, 'a', T0 + 500)
  const css = fxParts(act, T0 + 1234).css

  for (const m of css.matchAll(/animation:[a-z0-9]+ ([0-9.]+)s steps\((\d+)\)/g)) {
    expect(Number(m[1])).toBeGreaterThanOrEqual(1.2)
  }
  // Two drawings a little apart put the twinkle at different phases, not both at zero.
  expect(fxParts(act, T0).css).not.toBe(fxParts(act, T0 + 2000).css)
})
