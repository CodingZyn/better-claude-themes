import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { sceneSvg } from './scene-builder.js'

const SCENE_NAME = 'vaporwave-desktop'
const ALT =
  'A dim 90s computer desktop over a vaporwave sunset: a striped sun, palms and a neon grid, with Paint, ' +
  'Notepad and Starfield windows, and a Copying dialog whose progress bar shows how full the context window is.'

// Session values: they survive a reload of this code, and a write redraws the backdrop.
const live = atom({ plugin: 'vaporwave-desktop', key: 'live' } as const, 0)
const pinned = atom({ plugin: 'vaporwave-desktop', key: 'pinned' } as const, -1)

// ClaudeFolio's purples, a step darker: the side panels the app paints solid use these.
const { theme, problems } = makeColors({
  label: 'Vaporwave Desktop',
  only: 'dark',
  roles: { accent: '#ff6ad0', danger: '#ff5a6e', success: '#3aff9a', warning: '#ffe14a', pro: '#3ae8ff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#120a2e',
        'surface-1': '#160d34',
        'surface-2': '#1c123e',
        'surface-3': '#231846',
        'text-primary': '#fbf0ff',
        'text-secondary': '#e0d0ec',
        'text-muted': '#aa9abc',
      },
    },
  },
})

// No blur on the glass: blurring a moving backdrop costs work on every change beneath it.
const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE_NAME, glass: { blur: 0, tint: '#120a2e', opacity: 0.5 } },
}

const HELP =
  'Vaporwave commands: /vaporwave off, /vaporwave on, /vaporwave 0-100 (pin the progress bar to preview it), ' +
  '/vaporwave live (follow the context window again). One theme shows at a time, so turn other theme mods off first.'

const STEP = 5

async function isOn($: EngineInterface): Promise<boolean> {
  return (await $.store.get('isOn')) !== false
}

async function applyLook($: EngineInterface): Promise<void> {
  const set = await $.theme.set(LOOK)

  $.ui.status(set.isDrawn ? undefined : `vaporwave: ${set.reason}`)
}

// Reads the context window as the status line has it; writes only when a block would change.
async function refresh($: EngineInterface): Promise<void> {
  const { context } = await $.session.usage()

  if (context.percent === undefined) {
    return
  }
  const next = Math.max(0, Math.min(100, Math.round(context.percent / STEP) * STEP))

  if ((await read($, live)) !== next) {
    await update($, live, () => next)
  }
}

async function summary($: EngineInterface): Promise<string> {
  const pin = await read($, pinned)
  const where = pin >= 0 ? `pinned at ${pin}% (run /vaporwave live to follow the context window)` : `following the context window, now about ${await read($, live)}%`

  return `Vaporwave is ${(await isOn($)) ? 'on' : 'off'}, its progress bar ${where}.`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    await $.command.register({
      name: 'vaporwave',
      description: 'Vaporwave Desktop theme: turn it off or on, or preview the context bar at a percentage',
      argumentHint: 'off | on | live | 0-100',
    })
    await refresh($)

    if (await isOn($)) {
      await applyLook($)
    }

    return next(e)
  })

  // /clear, /resume and /branch reset every session value to its default, and session.start
  // doesn't run again after them: so set the theme again and show the context window as it now stands.
  on('classic.SessionStart', { source: ['clear', 'resume', 'fork'] }, async ($, e, next) => {
    await refresh($)

    if (await isOn($)) {
      await applyLook($)
    }

    return next(e)
  })

  // A client that joins late gets the theme too.
  on('session.attach', async ($, e, next) => {
    const result = await next(e)

    if (await isOn($)) {
      await applyLook($)
    }

    return result
  })

  // After each request on the main loop (never a subagent's), update the bar if the window changed.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)

    if (e.agentId === undefined) {
      await refresh($)
    }

    return result
  })

  on('command.run', { command: 'vaporwave' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase().replace(/%$/, '')

    if (arg === 'off') {
      await $.store.set('isOn', false)
      await $.theme.clear()

      return { text: 'Vaporwave is off, and stays off in new sessions until you run /vaporwave on.' }
    }
    if (arg === 'on') {
      await $.store.set('isOn', true)
      await applyLook($)

      return { text: await summary($) }
    }
    if (arg === 'live') {
      await update($, pinned, () => -1)
      await refresh($)

      return { text: await summary($) }
    }
    if (/^\d{1,3}$/.test(arg)) {
      const value = Math.min(100, Number(arg))

      await update($, pinned, () => value)

      return { text: `Vaporwave: progress bar pinned at ${value}%. Run /vaporwave live to follow the context window again.` }
    }

    return { text: `${await summary($)}\n${HELP}` }
  })

  // Drawn as a plain image; the scene's own CSS runs its slow animations.
  // It redraws only when a value it reads changes: after a request changes the bar, or a command.
  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== $.plugin.name || e.props.scene !== SCENE_NAME) {
      return next(e)
    }
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const { Svg } = $.ui.resolve(e)
    const pin = await read($, pinned)
    const percent = pin >= 0 ? pin : await read($, live)

    return <Svg source={sceneSvg(percent)} alt={ALT} />
  })
}
