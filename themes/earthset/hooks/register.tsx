import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { sceneSvg, snapPercent } from './earth.js'
import { makeColors } from './make-colors.js'
import { ALT } from './scenes.js'

const SCENE_NAME = 'earthset'

// Session values: they survive a reload of this code, and a write redraws the backdrop.
const live = atom({ plugin: 'earthset', key: 'live' } as const, 0)
const pinned = atom({ plugin: 'earthset', key: 'pinned' } as const, -1)

// Deep navy with a violet lean, dark only, so text stays clear over the night sky.
// The app draws the scene across the whole window but paints its side panels solid with
// these surfaces (glass does not reach them), so the page and card colors match the
// scene's sky (#070712): the panels then read as more night sky rather than a seam.
const { theme, problems } = makeColors({
  label: 'Earthset',
  only: 'dark',
  roles: { accent: '#7aa8ff', danger: '#ff6b6b', success: '#7cc98a', warning: '#ffcf70', pro: '#b9a2ff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#070712',
        'surface-1': '#090a16',
        'surface-2': '#0e0f1e',
        'surface-3': '#141529',
        'text-primary': '#eef0fb',
        'text-secondary': '#cdd0e6',
        'text-muted': '#979bb8',
      },
    },
  },
})

// No blur on the glass: blurring a moving backdrop costs work on every change beneath it.
// A light veil on the panels the app frosts; the side panels are not among them.
const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE_NAME, glass: { blur: 0, tint: '#070712', opacity: 0.3 } },
}

const HELP =
  'Earthset commands: /earthset off, /earthset on, /earthset 0-100 (pin Earth to a percentage to preview), /earthset live (follow the context window again).'

async function isOn($: EngineInterface): Promise<boolean> {
  return (await $.store.get('isOn')) !== false
}

async function applyLook($: EngineInterface): Promise<void> {
  const set = await $.theme.set(LOOK)

  $.ui.status(set.isDrawn ? undefined : `earthset: ${set.reason}`)
}

// Reads the context window as the status line has it; writes only when Earth would move.
async function refresh($: EngineInterface): Promise<void> {
  const { context } = await $.session.usage()

  if (context.percent === undefined) {
    return
  }
  const next = snapPercent(context.percent)

  if ((await read($, live)) !== next) {
    await update($, live, () => next)
  }
}

async function summary($: EngineInterface): Promise<string> {
  const pin = await read($, pinned)
  const where = pin >= 0 ? `pinned at ${pin}% (run /earthset live to follow the context window)` : `following the context window, now about ${await read($, live)}%`

  return `Earthset is ${(await isOn($)) ? 'on' : 'off'}, Earth ${where}.`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    await $.command.register({
      name: 'earthset',
      description: 'Earthset theme: turn it off or on, or preview Earth at a percentage',
      argumentHint: 'off | on | live | 0-100',
    })
    // An earlier version kept a style choice here; there is one style now.
    await $.store.delete('style')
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

  // After each request on the main loop (never a subagent's), move Earth if the window changed.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)

    if (e.agentId === undefined) {
      await refresh($)
    }

    return result
  })

  on('command.run', { command: 'earthset' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase().replace(/%$/, '')

    if (arg === 'off') {
      await $.store.set('isOn', false)
      await $.theme.clear()

      return { text: 'Earthset is off, and stays off in new sessions until you run /earthset on.' }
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

      return { text: `Earthset: Earth pinned at ${value}%. Run /earthset live to follow the context window again.` }
    }

    return { text: `${await summary($)}\n${HELP}` }
  })

  // Drawn as a plain image; the scene's own CSS twinkles the stars and turns the galaxy.
  // It redraws only when a value it reads changes: after a request moves Earth, or a command.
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
    const source = sceneSvg(percent, await $.clock.now())

    return <Svg source={source} alt={ALT} />
  })
}
