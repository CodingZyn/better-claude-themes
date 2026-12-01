import { expect, test } from 'claude-code/testing'

import { NOVA_LEAD, emptyActivity, novaStart } from '../hooks/activity.js'
import { cloudCss, earthAt, earthGlide, earthTarget, earthY, fuelColor, fuelSvg, nightCss, nightSpan, sceneSvg, snapPercent, stillCss, twinkle } from '../hooks/earth.js'
import { EARTH, FX } from '../hooks/scenes.js'
import { SPACE_PHRASES, SPACE_WORDS } from '../hooks/spinner.js'

const BACKDROP = {
  plugin: 'earthset',
  component: 'Backdrop',
  requestId: 'backdrop',
  props: { scene: 'earthset', plugin: 'earthset', glass: { blur: 0, tint: "#070712", opacity: 0.3 } },
} as const

// Stands in for the engine beneath the mod: each `$` call it makes is answered here.
// `tokens` set to undefined is the app with no reading, as the app says it has just after a
// compaction; `estimate` is what its own count of the window comes to. `compact` runs while
// /compact does.
function engine(
  on: any,
  percent: { value: number | undefined; tokens?: number; estimate?: number; limits?: { kind: string; percentUsed: number }[]; compact?: () => void },
  themes: unknown[],
) {
  clockNow = 1_000_000
  on('command.register', () => ({ value: { command: 'earthset' } }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.delete', () => ({ value: undefined }))
  on('theme.set', (_: unknown, e: unknown) => {
    themes.push(e)

    return { value: { isDrawn: true } }
  })
  on('theme.clear', () => ({ value: { isCleared: true } }))
  on('ui.status', () => ({ value: undefined }))
  // The mod toasts only when Desktop would refuse to paint its colors.
  on('ui.toast', (_: unknown, e: unknown) => {
    throw new Error(`unexpected toast: ${JSON.stringify(e)}`)
  })
  on('clock.now', () => ({ value: clockNow }))
  on('session.usage', (_: unknown, e: any) => {
    const tokens = 'tokens' in percent ? percent.tokens : 1
    const breakdown =
      e?.breakdown && percent.estimate !== undefined
        ? {
            categories: [
              { name: 'System prompt', tokens: percent.estimate / 2, kind: 'used' },
              { name: 'Messages', tokens: percent.estimate / 2, kind: 'used' },
              { name: 'Free space', tokens: 120_000, kind: 'free' },
              { name: 'Autocompact buffer', tokens: 33_000, kind: 'buffer' },
            ],
          }
        : undefined

    return { value: { startedAt: 0, context: { tokens, window: 200000, percent: percent.value, breakdown }, rateLimits: percent.limits ?? [], cost: {} } }
  })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('classic.SessionStart', () => ({}))
  on('turn.complete', () => ({ text: '' }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  on('command.run', (_: unknown, e: any) => {
    if (e.command === 'compact') {
      percent.compact?.()

      return { text: 'Compacted' }
    }
    return { text: '' }
  })
  on('agent.list', () => ({ value: agents }))
  on('agent.spawn', () => ({ model: 'test-model', agentId: 'agent-1' }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  on('tool.call', (_: unknown, e: any) => ({ result: e.run_in_background ? { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'shell-9' } : {} }))
  on('clock.after', () => ({ value: { cancel: () => {} } }))
}

// The subagents the engine lists, as each test sets them.
let agents: { id: string; kind: string; taskStatus: string }[] = []
// The time the engine's clock reads, as each test sets it.
let clockNow = 1_000_000

async function drawn($: any): Promise<string> {
  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg: any = await ui.find({ type: 'Svg' })

  await ui.unmount()
  return String(svg?.props?.source)
}

// The backdrop as drawn: the scene, and the supernova's shader over it if there is one.
async function backdrop($: any): Promise<{ svg: string; shader: { module: string; values: Record<string, number> } | null }> {
  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg: any = await ui.find({ type: 'Svg' })
  const shader: any = await ui.find({ type: 'Shader' })

  await ui.unmount()
  return { svg: String(svg?.props?.source), shader: shader?.props ?? null }
}

function earthIn(svg: string): number {
  const match = svg.match(new RegExp(`translate\\(${EARTH.x} (-?[\\d.]+)\\)`))

  return Number(match?.[1])
}

test('Earth is high at 0 %, meets the horizon at 70 %, nearly set at 100 %', () => {
  expect(earthY(0)).toBe(EARTH.high)
  expect(earthY(70)).toBe(EARTH.touch)
  expect(earthY(100)).toBe(EARTH.set)
  expect(EARTH.set - EARTH.touch).toBeGreaterThan(1.5 * EARTH.r)
  for (let p = 0; p < 100; p += 5) {
    expect(earthY(p + 5)).toBeGreaterThan(earthY(p))
  }
  expect(snapPercent(72)).toBe(70)
  expect(snapPercent(73)).toBe(75)
  expect(snapPercent(140)).toBe(100)
})

test('Earth glides gently to a new height, from wherever it is, eased in and out', () => {
  const T = 1_000_000
  const from = earthTarget(40)
  const to = earthTarget(45)
  const step = earthGlide({ from, to: from, at: 0, dur: 0 }, to, T)

  // A 5 % step (30 or 35 units on the pixel grid) takes 4 to 4.4 s; a long move 20 s at most.
  expect(to - from).toBe(35)
  expect(step).toEqual({ from, to, at: T, dur: 4.375 })
  expect(earthGlide({ from: earthTarget(0), to: earthTarget(0), at: 0, dur: 0 }, earthTarget(95), T).dur).toBe(20)
  // Eased: slow to start, halfway at half time, there at the end.
  expect(earthAt(step, T + 400) - from).toBeLessThan((to - from) * 0.05)
  expect(earthAt(step, T + 2187.5)).toBe((from + to) / 2)
  expect(earthAt(step, T + 4375)).toBe(to)
  // Already headed there: the same glide. A new height mid-glide carries on from where Earth is.
  expect(earthGlide(step, to, T + 1000)).toBe(step)
  const turned = earthGlide(step, earthTarget(50), T + 2187.5)

  expect(turned.from).toBe((from + to) / 2)
  // With no glide yet (the session just opened), Earth is put straight there.
  expect(earthGlide(null, to, T)).toEqual({ from: to, to, at: T, dur: 0 })
})

test('a drawing mid-glide starts Earth where it is and ends it where it goes; still, it just holds', () => {
  const T = 1_000_000
  const glide = earthGlide({ from: earthTarget(40), to: earthTarget(40), at: 0, dur: 0 }, earthTarget(45), T)
  const mid = earthAt(glide, T + 1000)
  const act = emptyActivity()
  const moving = sceneSvg(45, T + 1000, act, 'moving', -1, glide)

  expect(earthIn(moving)).toBe(Math.round(mid * 100) / 100)
  expect(moving).toContain(`0%{transform:translate(${EARTH.x}px,${Math.round(mid * 100) / 100}px)}`)
  expect(moving).toContain(`100%{transform:translate(${EARTH.x}px,${earthTarget(45)}px)}`)
  expect(moving).toContain(`.em{animation:em ${Math.round((glide.dur - 1) * 10) / 10}s steps(`)
  // Under the supernova's shader the scene is still: Earth holds where it is.
  const still = sceneSvg(45, T + 1000, act, 'still', -1, glide)

  expect(earthIn(still)).toBe(Math.round(mid * 100) / 100)
  expect(still.includes('@keyframes em')).toBe(false)
  // Over: at rest where it went.
  const done = sceneSvg(45, T + 5000, act, 'moving', -1, glide)

  expect(earthIn(done)).toBe(earthTarget(45))
  expect(done.includes('@keyframes em')).toBe(false)
})

test('the scene fills its tokens and stays inside what the engine draws', () => {
  const svg = sceneSvg(50, 123_456)

  expect(svg.includes('__EY__') || svg.includes('__GD__')).toBe(false)
  expect(svg.length).toBeLessThan(131072)
  expect(/<image|href|CDATA|&|<!--/.test(svg)).toBe(false)
  expect(svg.includes('prefers-reduced-motion')).toBe(true)
  // The dark veil over everything, the alien's green, the flag's red.
  expect(svg).toContain('fill="#03040b" opacity=".32"')
  expect(svg).toContain('#7fd463')
  expect(svg).toContain('#c0283c')
  // Nothing that can freeze a desktop backdrop: no layout @media rule, no shape-rendering.
  expect(svg.includes('shape-rendering')).toBe(false)
  expect((svg.match(/@media/g) ?? []).length).toBe(1)
  // The galaxy turns once in 10 minutes and the stars twinkle, all on a 0.1 s tick.
  expect(svg).toContain('animation:sp 600s steps(6000)')
  expect(svg).toContain('animation:tw 5s steps(50)')
  // The galaxy starts each drawing at the angle the clock says: 1234.567 s is 34.567 s into a
  // 600 s turn, 20.74 degrees.
  expect(sceneSvg(0, 1_234_567)).toContain('rotate(20.74)')
})

test('the theme is set at start and the Earth follows the context window after a request', async ($, on) => {
  const percent = { value: undefined as number | undefined }
  const themes: unknown[] = []

  engine(on, percent, themes)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(themes.length).toBe(1)
  expect(JSON.stringify(themes[0])).toContain('"scene":"earthset"')
  expect(JSON.stringify(themes[0])).toContain('"opacity":0.3')

  let ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const before = await ui.find({ type: 'Svg' })

  expect(before !== undefined).toBe(true)
  await ui.unmount()

  percent.value = 72
  await $.turn.complete({ answer: 'done', durationMs: 10, isAborted: false, turnId: 't1', reason: 'end_turn' } as any)

  // Earth glides down to where 72 % puts it: drawn from where it was, its keyframes ending there.
  const target = Math.round(EARTH.touch / EARTH.pixel) * EARTH.pixel
  const gliding = await drawn($)

  expect(earthIn(gliding)).toBe(earthTarget(0))
  expect(gliding).toMatch(new RegExp(`100%\\{transform:translate\\(${EARTH.x}px,${target}px\\)\\}`))
  // Once it is there, it rests there.
  clockNow += 30_000
  const after = await drawn($)

  expect(earthIn(after)).toBe(target)
  expect(after.includes('@keyframes em')).toBe(false)
})

test('a subagent finishing does not move the Earth', async ($, on) => {
  const percent = { value: 10 as number | undefined }

  engine(on, percent, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  percent.value = 90
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't2', agentId: 'a1', reason: 'end_turn' } as any)

  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg: any = await ui.find({ type: 'Svg' })

  expect(earthIn(String(svg?.props?.source))).toBe(Math.round(earthY(10) / EARTH.pixel) * EARTH.pixel)
  await ui.unmount()
})

test('commands pin a preview and turn the theme off', async ($, on) => {
  const themes: unknown[] = []

  engine(on, { value: 0 }, themes)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  // The old style words now just show the status and help.
  const old: any = await $.command.run({ command: 'earthset', args: 'vector' } as any)

  expect(String(old.text)).toContain('Earthset commands')

  await $.command.run({ command: 'earthset', args: '85' } as any)
  clockNow += 30_000
  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg: any = await ui.find({ type: 'Svg' })

  expect(earthIn(String(svg?.props?.source))).toBe(Math.round(earthY(85) / EARTH.pixel) * EARTH.pixel)
  await ui.unmount()

  const off: any = await $.command.run({ command: 'earthset', args: 'off' } as any)

  expect(String(off.text)).toContain('off')
})

test('the terminal and editors draw no backdrop', async ($, on) => {
  engine(on, { value: 0 }, [])
  for (const surface of ['terminal', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...BACKDROP, surface } as any)

    expect((await ui.find({ type: 'Svg' })) === undefined).toBe(true)
    await ui.unmount()
  }
})

test('a subagent gets a rover that drives off when its run ends', async ($, on) => {
  agents = [{ id: 'agent-1', kind: 'local_agent', taskStatus: 'running' }]
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await drawn($)).includes(FX.rover)).toBe(false)

  await $.agent.spawn({ prompt: 'look around', description: 'Look around', subagentType: 'Explore' } as any)
  const rolling = await drawn($)

  expect(rolling.includes(FX.rover)).toBe(true)
  expect(rolling).toContain('animation:rv0')

  agents = []
  await $.turn.complete({ answer: 'found it', durationMs: 10, isAborted: false, turnId: 't9', agentId: 'agent-1', reason: 'end_turn' } as any)
  // Still on screen, now heading for the right edge with a white light.
  const leaving = await drawn($)

  expect(leaving).toContain(`${FX.track[3]}px`)
  expect(leaving).toContain('#eef2ff')
})

test('a git commit launches a rocket, a message a shooting star, and work pulses the backpack light', async ($, on) => {
  agents = []
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  await $.tool.call({ tool: 'Bash', command: 'git commit -m "add rovers"' } as any)
  expect(await drawn($)).toContain(FX.commitRocket)

  await $.prompt.submit({ text: 'hello', origin: { kind: 'composer' }, args: '' } as any)
  expect(await drawn($)).toContain('rotate(18)')

  await $.turn.start({ turnId: 't1', text: 'go' } as any)
  expect(await drawn($)).toContain('#ff6a50')
})

test('/earthset demo shows both rover styles, both rockets, a star and the alien waving', async ($, on) => {
  agents = []
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const reply: any = await $.command.run({ command: 'earthset', args: 'demo' } as any)
  const svg = await drawn($)

  expect(String(reply.text)).toContain('gold crawler (a background shell command)')
  expect(svg).toContain(FX.rover)
  expect(svg).toContain(FX.bgRover)
  expect(svg).toContain(FX.commitRocket)
  expect(svg).toContain(FX.pushRocket)
  expect(svg).toContain('rotate(18)')
  expect(svg).toContain('.alien{display:none}')
})

test('a background shell command gets a gold crawler that leaves on its finish notice', async ($, on) => {
  agents = []
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  await $.tool.call({ tool: 'Bash', command: 'sleep 90', run_in_background: true } as any)
  const parked = await drawn($)

  expect(parked).toContain(FX.bgRover)
  expect(parked.includes(FX.rover)).toBe(false)

  await $.prompt.submit({
    text: '<task-notification>\n<task-id>shell-9</task-id>\n<status>completed</status>\n</task-notification>',
    origin: { kind: 'task-notification' },
    args: '',
    isMeta: true,
  } as any)
  const leaving = await drawn($)

  expect(leaving).toContain(`${FX.track[3]}px`)
  expect(leaving).toContain('#eef2ff')
})

test('stopping a background task sends its crawler off with a red light', async ($, on) => {
  agents = []
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm run dev', run_in_background: true } as any)
  await $.tool.call({ tool: 'TaskStop', task_id: 'shell-9' } as any)

  expect(await drawn($)).toContain('#ff5a5a')
})

test('night sweeps across the Earth and back, along the day/night line', () => {
  expect(nightSpan(0)).toEqual([0, 0])
  expect(nightSpan(90).map((n) => Math.round(n * 100) / 100)).toEqual([0, 0.5])
  expect(nightSpan(180)).toEqual([0, 1])
  expect(nightSpan(270).map((n) => Math.round(n * 100) / 100)).toEqual([0.5, 1])
  // Every city light gets its own on and off times, and the cycle starts where the clock is,
  // with no negative delay a redraw could lose.
  const css = nightCss(123_456_789)

  expect((css.match(/@keyframes c\d+\{/g) ?? []).length).toBe(FX.earthNight.lights.length)
  expect(FX.earthNight.lights.length).toBeGreaterThan(10)
  expect(css).toContain(`animation:nt ${FX.earthNight.cycle}s steps(`)
  expect(/infinite[^}]*-\d/.test(css) || /s -\d/.test(css)).toBe(false)
  // At rest, a drawing at the start of the cycle shows full daylight.
  expect(sceneSvg(20, 0)).toContain('class="nt" transform="translate(0 0) scale(0 1)"')
})

test('at rest every moving part holds where the drawing starts it, so a still copy matches the moving scene', () => {
  // Two minutes into the 8-minute cycle: night covers half of each strip.
  const svg = sceneSvg(20, 120_000)
  const css = nightCss(120_000)
  const first = (name: string) => css.match(new RegExp(`@keyframes ${name}\\{0%\\{([^}]*)\\}`))?.[1] ?? ''
  const strip = (name: string) => first(name).match(/translateX\(([-0-9.]+)px\) scaleX\(([-0-9.]+)\)/) ?? []

  // The night and the dusk hold their keyframes' first frame.
  const [, a, w] = strip('nt')
  const [, da, dw] = strip('dk')

  expect(Number(w)).toBeGreaterThan(0.4)
  expect(svg).toContain(`class="nt" transform="translate(${a} 0) scale(${w} 1)"`)
  expect(svg).toContain(`class="dk" transform="translate(${da} 0) scale(${dw} 1)"`)
  // Each city light holds its first frame's opacity, and the ones in the night are on.
  const lights = FX.earthNight.lights.map((_, i) => first(`c${i}`).match(/opacity:([0-9.]+)/)?.[1])

  lights.forEach((o, i) => expect(svg).toContain(`class="c${i}" opacity="${o}"`))
  expect(lights.some((o) => o === '1')).toBe(true)
  // The clouds hold where their glide starts, and the stars where their twinkle starts.
  const x0 = cloudCss(120_000).match(/0%\{transform:translateX\(([-0-9.]+)px\)/)?.[1]

  expect(svg).toContain(`class="cl" opacity=".9" transform="translate(${x0} 0)"`)
  expect(/__[A-Z0-9]+__/.test(svg)).toBe(false)
})

test("the stars twinkle from the scene's clock, and rest at the brightness their twinkle starts at", () => {
  // 120 s in: the 5 s group is at the top of its twinkle, the 7 s group (2.3 s ahead) 3.3 s in,
  // just before its dimmest.
  const svg = sceneSvg(20, 120_000)
  const stars = twinkle(120_000)

  expect(stars.map((t) => t.at)).toEqual([0, 3.3, 8.1, 6.7])
  expect(stars[0]?.level).toBe(1)
  expect(stars[1]?.level).toBe(0.2)
  stars.forEach(({ period, at, level }, i) => {
    expect(svg).toContain(`class="t${i + 1}" opacity="${level}"`)
    expect(svg).toContain(`.t${i + 1}{animation:tw ${period}s steps(${period * 10})${at > 0 ? ` -${at}s` : ''} infinite}`)
  })
  // Going on: half a second later each group is half a second further in.
  expect(twinkle(120_500).map((t) => t.at)).toEqual([0.5, 3.8, 8.6, 7.2])
})

test('the still drawings hold every part where the moving one starts it, with no motion the app would see', () => {
  const act = novaStart(emptyActivity(), 120_000)
  const moving = sceneSvg(20, 120_000, act, 'moving')
  const still = sceneSvg(20, 120_000, act, 'still')
  const hold = sceneSvg(20, 120_000, act, 'hold')
  const body = (svg: string) => svg.replace(/<style>.*?<\/style>/s, '')

  // The app counts a scene as moving when its CSS names an animation, a transition or keyframes.
  expect(/animation|transition|@keyframes/i.test(still)).toBe(false)
  // The held one still counts as moving, so the app keeps playing it, but looks the same.
  expect(/animation/.test(hold)).toBe(true)
  expect(body(hold)).toBe(body(still))
  // And both are the moving scene with its motion taken out.
  expect(body(still)).toBe(body(moving).replace(/ style="[^"]*animation[^"]*"/g, ''))
  expect(stillCss('.a{opacity:.5;animation:x 1s}.b{animation:y 2s}@keyframes x{to{opacity:1}}.c{display:none}')).toBe(
    '.a{opacity:.5}.c{display:none}',
  )
})

test('the night is tilted like the old crescent, and the clouds glide slowly and steadily', () => {
  const svg = sceneSvg(20, 0)

  expect(svg).toContain('<g transform="rotate(-25)">')
  expect(svg).toContain('clip-path="url(#edisk)"')
  const { cycle, period } = FX.earthNight.clouds
  const css = cloudCss(123_456_789)
  const x0 = Number(css.match(/0%\{transform:translateX\((-?[0-9.]+)px\)/)?.[1])
  const x1 = Number(css.match(/100%\{transform:translateX\((-?[0-9.]+)px\)/)?.[1])

  // Laps the pattern once per cycle, in a step every 0.1 s: no pauses, no jumps.
  expect(Math.round((x1 - x0) * 100) / 100).toBe(period)
  expect(css).toContain(`animation:cl ${cycle}s steps(${cycle * 10}) infinite`)
  // Each step moves far less than an art pixel.
  expect(period / (cycle * 10)).toBeLessThan(EARTH.pixel / 50)
})

test('compacting the main conversation sets off the supernova on the GPU; a subagent compacting does not', async ($, on) => {
  agents = []
  engine(on, { value: 10 }, [])
  on('session.compact', (_: unknown, e: any) => ({ messages: e.messages }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const before = await backdrop($)

  expect(before.shader).toBe(null)
  await $.session.compact({ trigger: 'auto', agentId: 'sub-1', messages: [{ role: 'user', text: 'hello', toolUses: [] }] } as any)
  expect((await backdrop($)).shader).toBe(null)

  // The main conversation compacts: first the scene is held still for a second, then the shader
  // comes over it (compaction already finished by then).
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hello', toolUses: [] }] } as any)
  const held = await backdrop($)

  expect(held.shader).toBe(null)
  clockNow += NOVA_LEAD
  const during = await backdrop($)

  expect(String(during.shader?.module).endsWith('nova.ts')).toBe(true)
  expect(during.shader?.values).toEqual({ phase: 2, ago: 0, since: 0 })
  // The scene under it is the same scene drawn still, with nothing of the supernova in it.
  expect(/animation|@keyframes/.test(during.svg)).toBe(false)
  expect(during.svg).toBe(held.svg.replace(/<style>.*?<\/style>/s, '<style></style>'))
  expect(held.svg.replace(/<style>.*?<\/style>/s, '')).toBe(before.svg.replace(/<style>.*?<\/style>/s, '').replace(/ style="[^"]*animation[^"]*"/g, ''))
})

// A reply finishing on the main conversation.
const REPLY = { answer: 'done', durationMs: 10, isAborted: false, turnId: 't1', reason: 'end_turn' } as any
const MESSAGES = [{ role: 'user', text: 'hello', toolUses: [] }]

test('a compaction the theme never hears still sets off the supernova, once the context window falls', async ($, on) => {
  // As under an organization's security default: session.compact never reaches the theme.
  agents = []
  const usage: { value: number | undefined; tokens?: number } = { value: 80, tokens: 160_000 }

  engine(on, usage, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.complete(REPLY)
  expect((await backdrop($)).shader).toBe(null)
  // A reply that only grows the window sets off nothing.
  usage.value = 85
  usage.tokens = 170_000
  await $.turn.complete(REPLY)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader).toBe(null)
  // The next reply shows the window fallen: the scene is held, then the supernova bursts at once.
  usage.value = 15
  usage.tokens = 30_000
  await $.turn.complete(REPLY)
  expect(/hold-still/.test((await backdrop($)).svg)).toBe(true)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader?.values).toEqual({ phase: 2, ago: 0, since: 0 })
})

test('a compaction the theme hears plays the supernova once, never again when the window falls', async ($, on) => {
  agents = []
  const usage: { value: number | undefined; tokens?: number } = { value: 80, tokens: 160_000 }

  engine(on, usage, [])
  on('session.compact', (_: unknown, e: any) => ({ messages: e.messages }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.complete(REPLY)
  await $.session.compact({ trigger: 'auto', messages: MESSAGES } as any)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader?.values).toEqual({ phase: 2, ago: 0, since: 0 })
  // A minute on, that supernova is over, and the reply after the compaction shows the window fallen.
  clockNow += 60_000
  usage.value = 15
  usage.tokens = 30_000
  await $.turn.complete(REPLY)
  expect(/hold-still/.test((await backdrop($)).svg)).toBe(false)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader).toBe(null)
  // A later compaction the theme doesn't hear is still caught.
  usage.value = 80
  usage.tokens = 160_000
  await $.turn.complete(REPLY)
  usage.value = 15
  usage.tokens = 30_000
  await $.turn.complete(REPLY)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader?.values).toEqual({ phase: 2, ago: 0, since: 0 })
})

test('a precompute compacts nothing yet, so it sets off nothing and leaves the backup watching', async ($, on) => {
  agents = []
  const usage: { value: number | undefined; tokens?: number } = { value: 80, tokens: 160_000 }

  engine(on, usage, [])
  on('session.compact', (_: unknown, e: any) => ({ messages: e.messages }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.compact({ trigger: 'precompute', messages: MESSAGES } as any)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader).toBe(null)
  usage.value = 15
  usage.tokens = 30_000
  await $.turn.complete(REPLY)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader?.values).toEqual({ phase: 2, ago: 0, since: 0 })
})

test('/compact collapses the galaxy as it starts and bursts it as it finishes; then Earth rises, once', async ($, on) => {
  // As under an organization's security default: session.compact never reaches the theme, but
  // /compact does. It takes 20 seconds, and as it ends the app still holds the reading from
  // before it, as the app did in use; only its own count of the window has fallen.
  agents = []
  const usage: Parameters<typeof engine>[1] = { value: 80, tokens: 160_000 }

  engine(on, usage, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.complete(REPLY)
  const low = earthIn(await drawn($))

  usage.compact = () => {
    clockNow += 20_000
    usage.estimate = 40_000
  }
  const reply: any = await $.command.run({ command: 'compact', args: '' } as any)

  expect(reply.text).toBe('Compacted')
  // The collapse began a second after /compact did, and the burst comes as it finishes.
  expect((await backdrop($)).shader?.values).toEqual({ phase: 2, ago: 19, since: 0 })
  // Earth holds still under the supernova, then rises to where the estimate (20 %) puts it.
  expect(earthIn((await backdrop($)).svg)).toBe(low)
  clockNow += 90_000
  const risen = await backdrop($)

  expect(risen.shader).toBe(null)
  expect(earthIn(risen.svg)).toBe(earthTarget(20))
  // The reply after shows the window fallen: no second supernova, and Earth stays put.
  usage.value = 21
  usage.tokens = 42_000
  await $.turn.complete(REPLY)
  expect(/hold-still/.test((await backdrop($)).svg)).toBe(false)
  clockNow += NOVA_LEAD
  const after = await backdrop($)

  expect(after.shader).toBe(null)
  expect(earthIn(after.svg)).toBe(earthTarget(20))
})

test('a /compact that compacts nothing still plays, and leaves the backup watching after the next reply', async ($, on) => {
  agents = []
  const usage: Parameters<typeof engine>[1] = { value: 80, tokens: 160_000, estimate: 160_000 }

  engine(on, usage, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.complete(REPLY)
  const low = earthIn(await drawn($))

  usage.compact = () => {
    clockNow += 3_000
  }
  await $.command.run({ command: 'compact', args: '' } as any)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader?.values.phase).toBe(2)
  // Nothing fell, so Earth stays where it is; the next reply shows the window a little fuller.
  clockNow += 60_000
  expect(earthIn(await drawn($))).toBe(low)
  usage.value = 82
  usage.tokens = 164_000
  await $.turn.complete(REPLY)
  expect(/hold-still/.test((await backdrop($)).svg)).toBe(false)
  // A minute on, a fall the theme never heard of is caught again.
  clockNow += 60_000
  usage.value = 15
  usage.tokens = 30_000
  await $.turn.complete(REPLY)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader?.values).toEqual({ phase: 2, ago: 0, since: 0 })
})

test('a reload between /compact and the next reply still plays the supernova only once', async ($, on) => {
  // The app's own count hasn't caught up as /compact ends either, so Earth waits for the reply.
  agents = []
  const usage: Parameters<typeof engine>[1] = { value: 80, tokens: 160_000, estimate: 160_000 }

  engine(on, usage, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.complete(REPLY)
  const low = earthIn(await drawn($))

  usage.compact = () => {
    clockNow += 20_000
  }
  await $.command.run({ command: 'compact', args: '' } as any)
  clockNow += 90_000
  expect(earthIn(await drawn($))).toBe(low)
  // The code reloads, reading the window as the app still has it from before /compact.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The reply after shows the window fallen: Earth rises, and no second supernova.
  usage.value = 21
  usage.tokens = 42_000
  await $.turn.complete(REPLY)
  expect(/hold-still/.test((await backdrop($)).svg)).toBe(false)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader).toBe(null)
  clockNow += 60_000
  expect(earthIn(await drawn($))).toBe(earthTarget(20)) // 21 %, in the 5 % steps Earth moves by
  expect(earthIn(await drawn($)) === low).toBe(false)
})

test('a reload of the code mid-glide carries Earth on from where it is', async ($, on) => {
  agents = []
  const usage: Parameters<typeof engine>[1] = { value: 10, tokens: 20_000 }

  engine(on, usage, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  usage.value = 70
  usage.tokens = 140_000
  await $.turn.complete(REPLY)
  clockNow += 2_000
  const before = await drawn($)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const reloaded = await drawn($)

  expect(reloaded).toBe(before)
  expect(reloaded.includes('@keyframes em')).toBe(true)
  expect(earthIn(reloaded) === earthTarget(70)).toBe(false)
})

// The gauge's fill: how many of its 12 cells, and its color.
function gaugeIn(svg: string): { cells: number; color: string } | null {
  const [x, y] = FX.fuelGauge
  const m = svg.match(new RegExp(`<rect x="${x}" y="${y}" width="(\\d+)" height="${EARTH.pixel}" fill="(#[0-9a-f]{6})"/>(?!.*<rect x="${x}" y="${y}")`))

  return m ? { cells: Number(m[1]) / EARTH.pixel, color: String(m[2]) } : null
}

test('the fuel gauge is full and green with nothing used, and shrinks to a red sliver near the limit', () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const cells = (used: number) => gaugeIn(`<g>${fuelSvg(used)}</g>`)?.cells

  expect(cells(0)).toBe(12)
  expect(cells(50)).toBe(6)
  expect(cells(75)).toBe(3)
  expect(cells(95)).toBe(1)
  expect(cells(100)).toBe(1)
  // Green at 0 %, yellow halfway, red at 99 % and past.
  const [r0, g0] = rgb(fuelColor(0))
  const [r50, g50, b50] = rgb(fuelColor(50))
  const [r99, g99] = rgb(fuelColor(99))

  expect((g0 ?? 0) > 150 && (r0 ?? 0) < 80).toBe(true)
  expect((r50 ?? 0) > 150 && (g50 ?? 0) > 150 && (b50 ?? 0) < 80).toBe(true)
  expect((r99 ?? 0) > 150 && (g99 ?? 0) < 80).toBe(true)
  expect(fuelColor(100)).toBe(fuelColor(99))
  // Warmer at every step on the way.
  const hues = [0, 20, 40, 60, 80, 99].map((u) => rgb(fuelColor(u))).map(([r, g]) => (g ?? 0) - (r ?? 0))

  expect(hues.every((h, i) => i === 0 || h < (hues[i - 1] ?? 0))).toBe(true)
  // No reading yet: no gauge, and the lander's gold band shows as it is.
  expect(fuelSvg(-1)).toBe('')
  expect(gaugeIn(sceneSvg(20, 0))).toBe(null)
})

test('the fuel gauge follows the 5-hour limit after each reply, and /earthset fuel pins it to preview', async ($, on) => {
  agents = []
  const usage: { value: number | undefined; limits?: { kind: string; percentUsed: number }[] } = { value: 20, limits: [] }

  engine(on, usage, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(gaugeIn((await backdrop($)).svg)).toBe(null)
  // 42.3 % used reads as 40 %: 8 of the 12 cells left. The 7-day window doesn't count.
  usage.limits = [{ kind: 'seven_day', percentUsed: 90 }, { kind: 'five_hour', percentUsed: 42.3 }]
  await $.turn.complete(REPLY)
  expect(gaugeIn((await backdrop($)).svg)).toEqual({ cells: 8, color: fuelColor(40) })
  // Pinned to preview, then following the limit again.
  await $.command.run({ command: 'earthset', args: 'fuel 90' } as any)
  expect(gaugeIn((await backdrop($)).svg)).toEqual({ cells: 2, color: fuelColor(90) })
  const reply: any = await $.command.run({ command: 'earthset', args: 'fuel live' } as any)

  expect(String(reply.text)).toContain('40% of the 5-hour limit used')
  expect(gaugeIn((await backdrop($)).svg)).toEqual({ cells: 8, color: fuelColor(40) })
})

test('the spinner speaks space only where it would say nothing of what Claude is doing', async ($, on) => {
  agents = []
  engine(on, { value: 10 }, [])
  // What the theme hands the engine to draw.
  const words: string[] = []

  on('ui.render', { component: 'Spinner' }, (_: unknown, e: any, next: any) => {
    words.push(e.props.word)

    return next(e)
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const draw = async (props: { word: string; mode: string; message?: string }, surface = 'desktop') => {
    const ui: any = await $.ui.mount({ plugin: 'earthset', component: 'Spinner', requestId: 'spinner', surface, props: { message: null, suffix: '…', ...props } } as any)

    await ui.drawn()
    await ui.unmount()

    return words[words.length - 1]
  }

  // The desktop's "Working" says nothing, so it gets a word for its kind of step.
  const thinking = await draw({ word: 'Working', mode: 'thinking' })

  expect(SPACE_WORDS.thinking).toContain(thinking)
  expect(SPACE_WORDS['tool-use']).toContain(await draw({ word: 'Working', mode: 'tool-use' }))
  // The same word all through a turn; the next turn, another.
  expect(await draw({ word: 'Working', mode: 'thinking' })).toBe(thinking)
  await $.turn.start({ turnId: 't2', prompt: 'next' } as any)
  const next = await draw({ word: 'Working', mode: 'thinking' })

  expect(SPACE_WORDS.thinking).toContain(next)
  expect(next === thinking).toBe(false)
  // "Thinking" says nothing more either; a plain phrase for the kind of step gets a space one
  // that says the same.
  expect(SPACE_WORDS.thinking).toContain(await draw({ word: 'Thinking', mode: 'thinking' }))
  expect(await draw({ word: 'Running a command', mode: 'tool-use' })).toBe('Sending a command to the rover')
  expect(await draw({ word: 'Running agent', mode: 'tool-use' })).toBe('Sending out a rover')
  expect(await draw({ word: 'Updating todos', mode: 'tool-use' })).toBe('Updating the mission checklist')
  // A step that names what it works on, a rare step's own phrase, or a message, is left as it is.
  expect(await draw({ word: 'Creating notes.md', mode: 'tool-use' })).toBe('Creating notes.md')
  expect(await draw({ word: 'Running npm test', mode: 'tool-use' })).toBe('Running npm test')
  expect(await draw({ word: 'Changing notification sound', mode: 'tool-use' })).toBe('Changing notification sound')
  expect(await draw({ word: 'Working', mode: 'thinking', message: 'Compacting conversation' })).toBe('Working')
  // The terminal's playful verb says nothing, so it goes; elsewhere an unknown word stays.
  expect(SPACE_WORDS.responding).toContain(await draw({ word: 'Sauteing', mode: 'responding' }, 'terminal'))
  expect(await draw({ word: 'Sauteing', mode: 'responding' }, 'vscode')).toBe('Sauteing')
  // With the theme off, the app's own words come back.
  await $.command.run({ command: 'earthset', args: 'off' } as any)
  expect(await draw({ word: 'Working', mode: 'thinking' })).toBe('Working')
})

test('every space phrase still says the kind of step it stands for', () => {
  // What each one must still say. A new phrase needs a line here too.
  const keeps: Record<string, RegExp> = {
    'Running a command': /command/,
    'Running a command on your computer': /command.*computer/,
    'Starting command in terminal': /command.*terminal/,
    'Checking command output': /command/,
    'Running code': /code/,
    Running: /Launching/,
    'Running agent': /rover/,
    'Running workflow': /mission/,
    'Listing files': /files/,
    Searching: /Scanning/,
    'Searching files': /Scanning the files/,
    'Searching web': /Scanning the web/,
    'Loading tools': /tools/,
    Waiting: /Holding/,
    'Waiting for results': /Waiting/,
    'Asking a question': /question/,
    'Starting a plan': /plan/,
    'Proposing a plan': /Proposing a .*plan/,
    'Writing draft': /Drafting/,
    'Sending message': /message/,
    'Updating todos': /Updating .*checklist/,
    'Reading memory': /Reading .*log/,
    'Checking memory': /Checking .*log/,
    'Updating memory': /Updating .*log/,
  }

  expect(Object.keys(SPACE_PHRASES).sort()).toEqual(Object.keys(keeps).sort())
  for (const [plain, space] of Object.entries(SPACE_PHRASES)) {
    expect([plain, space, keeps[plain]?.test(space)]).toEqual([plain, space, true])
  }
})

test('your messages are styled quietly: a see-through navy bubble with a faint violet edge', async ($, on) => {
  const themes: any[] = []

  engine(on, { value: 10 }, themes)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const style = themes[0]?.style

  // Your bubble: navy at 58 %, filled to its faint violet edge. The app's check keeps a navy bubble
  // from 55 % over a backdrop, and draws its own in place of a fainter one.
  expect(style?.UserMessage).toEqual({ color: 'text-primary', backgroundColor: '#12142c94', borderColor: '#7a6cc04d', borderWidth: 1, radius: 14 })
  // Claude's replies, and the app's own fonts and sizes, as they are.
  expect(style?.AssistantMessage).toBe(undefined)
  expect(style?.Text).toBe(undefined)
})

test('/earthset nova plays a pretend compaction', async ($, on) => {
  agents = []
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const reply: any = await $.command.run({ command: 'earthset', args: 'nova' } as any)

  expect(String(reply.text)).toContain('supernova')
  expect((await backdrop($)).shader).toBe(null)
  clockNow += NOVA_LEAD
  expect((await backdrop($)).shader?.values).toEqual({ phase: 1, ago: 0, since: 0 })
})

test('while the supernova plays, a redraw that only moves it on keeps the very same scene', async ($, on) => {
  agents = []
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'earthset', args: 'nova' } as any)
  clockNow += NOVA_LEAD
  const first = await backdrop($)

  // Five seconds on, the shader's numbers move and the scene stays as it was drawn.
  clockNow += 5000
  const later = await backdrop($)

  expect(later.shader?.values).toEqual({ phase: 1, ago: 5, since: 0 })
  expect(later.svg).toBe(first.svg)
  // Once it is over the shader goes, and the scene is drawn moving again. Its slow loops stood
  // still from the request until the app plays the scene again: 1 s, then 133 s (this compaction
  // never reported finishing), then 2.85 s. So 150 s on, the galaxy has turned for 13.15 s since.
  clockNow += 144_000
  const after = await backdrop($)
  const angle = (ms: number) => Math.round((((ms / 1000) % 600) / 600) * 36000) / 100

  expect(after.shader).toBe(null)
  expect(first.svg).toContain(`rotate(${angle(1_000_000)})`)
  expect(after.svg).toContain(`rotate(${angle(1_013_150)})`)
  expect(/@keyframes nt/.test(after.svg)).toBe(true)
})

test('after /clear, /resume or /branch the theme is set again and Earth follows the new context', async ($, on) => {
  agents = []
  const percent = { value: 80 as number | undefined }
  const themes: unknown[] = []

  engine(on, percent, themes)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(themes.length).toBe(1)

  percent.value = 5
  await $.classic.SessionStart({ source: 'clear' } as any)
  expect(themes.length).toBe(2)
  expect(earthIn(await drawn($))).toBe(Math.round(earthY(5) / EARTH.pixel) * EARTH.pixel)

  // Startup and compaction don't reset anything, so they set nothing again.
  await $.classic.SessionStart({ source: 'compact' } as any)
  expect(themes.length).toBe(2)
})

test('a resumed subagent comes back as the same agent, with one rover', async ($, on) => {
  agents = [{ id: 'agent-1', kind: 'local_agent', taskStatus: 'running' }]
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({ prompt: 'look', description: 'Look', subagentType: 'Explore' } as any)
  // Woken again while still running: still one rover.
  await $.agent.spawn({ prompt: 'more', description: 'Look', subagentType: 'Explore', resume: { agentId: 'agent-1' } } as any)
  expect((await drawn($)).split(FX.rover).length - 1).toBe(1)
  // It finishes and drives off; woken again, a fresh rover rolls in while the old one leaves.
  agents = []
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't3', agentId: 'agent-1', reason: 'end_turn' } as any)
  await $.agent.spawn({ prompt: 'again', description: 'Look', subagentType: 'Explore', resume: { agentId: 'agent-1' } } as any)
  const svg = await drawn($)

  expect(svg.split(FX.rover).length - 1).toBe(2)
  expect(svg).toContain('#7dff9a')
})
