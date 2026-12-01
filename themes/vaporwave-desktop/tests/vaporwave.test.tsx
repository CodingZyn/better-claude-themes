import { expect, test } from 'claude-code/testing'

import { sceneSvg } from '../hooks/scene-builder.js'

const BACKDROP = {
  plugin: 'vaporwave-desktop',
  component: 'Backdrop',
  requestId: 'backdrop',
  props: { scene: 'vaporwave-desktop', plugin: 'vaporwave-desktop', glass: { blur: 0, tint: '#120a2e', opacity: 0.5 } },
} as const

// Stands in for the engine beneath the mod: each `$` call it makes is answered here.
function engine(on: any, percent: { value: number | undefined }, themes: unknown[]) {
  on('command.register', () => ({ value: { command: 'vaporwave' } }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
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
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 1, window: 200000, percent: percent.value }, rateLimits: {}, cost: {} },
  }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('classic.SessionStart', () => ({}))
  on('turn.complete', () => ({ text: '' }))
  on('command.run', () => ({ text: '' }))
}

const blocksIn = (svg: string) => ((svg.split('clip-path="url(#prog)"')[1] ?? '').split('</g>')[0] ?? '').split('<rect').length - 1

test('the scene stays inside what the engine draws', () => {
  const svg = sceneSvg(35)

  expect(svg.length).toBeLessThan(131072)
  expect(/<image|href|CDATA|&|<!--/.test(svg)).toBe(false)
  expect(svg).toContain('prefers-reduced-motion')
  expect(svg).toContain('fill="#07031a" opacity=".45"')
  // Calmer: nothing swaps whole frames fast; the grid and stars glide on the 0.1 s tick.
  for (const gone of ['animation:prog', 'animation:cur', 'animation:f6', 'animation:f4 3.2s', 'animation:f4 .8s']) {
    expect(svg.includes(gone)).toBe(false)
  }
  expect(svg).toContain('animation:roll 54s steps(45)')
  expect(svg).toContain('animation:fly 36s steps(36)')
  expect((svg.match(/animation:roll/g) ?? []).length).toBe(9)
  expect((svg.match(/animation:fly/g) ?? []).length).toBe(46)
  // The pointer rests by Cancel.
  expect(svg).toContain('translate(718 706)')
  // Every remaining animation cycle is at least 4 seconds long.
  for (const m of svg.matchAll(/animation:[a-z0-9]+ ([0-9.]+)s/g)) {
    expect(Number(m[1])).toBeGreaterThanOrEqual(4)
  }
})

test('the copy dialog shows the context window, one block per 5 %', () => {
  expect(sceneSvg(0)).toContain('Context window 0% full')
  expect(blocksIn(sceneSvg(0))).toBe(0)
  expect(blocksIn(sceneSvg(35))).toBe(7)
  expect(blocksIn(sceneSvg(100))).toBe(20)
  expect(sceneSvg(50)).toContain('fill="#0a0a82"')
  expect(sceneSvg(75)).toContain('fill="#b8740c"')
  expect(sceneSvg(95)).toContain('fill="#a0182a"')
})

test('the theme is set at start and the bar follows the context window after a request', async ($, on) => {
  const percent = { value: undefined as number | undefined }
  const themes: unknown[] = []

  engine(on, percent, themes)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(JSON.stringify(themes[0])).toContain('"scene":"vaporwave-desktop"')

  percent.value = 42
  await $.turn.complete({ answer: 'done', durationMs: 10, isAborted: false, turnId: 't1', reason: 'end_turn' } as any)

  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg: any = await ui.find({ type: 'Svg' })

  expect(String(svg?.props?.source)).toContain('Context window 40% full')
  await ui.unmount()
})

test('a pinned preview wins until live, and off clears the theme', async ($, on) => {
  engine(on, { value: 10 }, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'vaporwave', args: '90' } as any)

  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })

  expect(String(((await ui.find({ type: 'Svg' })) as any)?.props?.source)).toContain('Context window 90% full')
  await ui.unmount()

  const off: any = await $.command.run({ command: 'vaporwave', args: 'off' } as any)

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

test('Notepad types one character at a time, with no timing inside its keyframes', () => {
  const svg = sceneSvg(0)
  const first = svg.match(/@keyframes ty0\{(.*?)\}\}/)?.[1] ?? ''

  // 'TODO LIST' is 9 characters: a keyframe for each, plus the start, the pause and the reset.
  expect((first.match(/%\{/g) ?? []).length).toBe(9 + 4)
  expect(svg).toContain('animation:ty0 64s steps(1,end) infinite')
  // A timing function inside keyframes stops Chrome playing the animation.
  expect(svg.includes('animation-timing-function')).toBe(false)
})

test('after /clear, /resume or /branch the theme is set again', async ($, on) => {
  const themes: unknown[] = []

  engine(on, { value: 40 }, themes)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.classic.SessionStart({ source: 'resume' } as any)
  expect(themes.length).toBe(2)
  await $.classic.SessionStart({ source: 'startup' } as any)
  expect(themes.length).toBe(2)
})
