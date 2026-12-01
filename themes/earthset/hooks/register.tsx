import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { EarthsetActivity } from '../types'
import { addRocket, addStar, agentEnded, agentToolCall, emptyActivity, gitLaunches, reconcile, setCrew, spawnAgent } from './activity.js'
import { sceneSvg, snapPercent } from './earth.js'
import { makeColors } from './make-colors.js'
import { ALT } from './scenes.js'

const SCENE_NAME = 'earthset'

// Session values: they survive a reload of this code, and a write redraws the backdrop.
const live = atom({ plugin: 'earthset', key: 'live' } as const, 0)
const pinned = atom({ plugin: 'earthset', key: 'pinned' } as const, -1)
// What the scene shows of the session: rovers, rockets, shooting stars and the crew.
const activity = atom({ plugin: 'earthset', key: 'activity' } as const, emptyActivity(), { shape: 'activity-1' })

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

// Activity changes. Rare ones (an agent starting or ending, a rocket, a star, the crew) redraw
// at once. A subagent's tool calls are batched into one redraw every few seconds, so a busy
// agent never keeps the backdrop redrawing.
const BATCH_MS = 4000
let draft: EarthsetActivity | undefined
let flushTimer: { cancel: () => void } | undefined

async function flush($: EngineInterface): Promise<void> {
  if (flushTimer) {
    flushTimer.cancel()
    flushTimer = undefined
  }
  const value = draft

  if (value) {
    await update($, activity, () => value)
  }
}

async function changeActivity(
  $: EngineInterface,
  change: (act: EarthsetActivity, now: number) => EarthsetActivity,
  batch = false,
): Promise<void> {
  const now = await $.clock.now()

  draft = change(draft ?? (await read($, activity)), now)
  if (!batch) {
    await flush($)
  } else if (!flushTimer) {
    flushTimer = $.clock.after(BATCH_MS, () => {
      flushTimer = undefined
      void flush($)
    })
  }
}

type LiveAgent = { id: string; kind: string; taskStatus: string }

async function liveAgents($: EngineInterface): Promise<LiveAgent[]> {
  return (await $.agent.list()).map((a) => ({ id: a.id, kind: a.kind, taskStatus: a.taskStatus }))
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
    // A reload starts the module over: rovers whose agents are gone leave, and nobody is busy yet.
    draft = undefined
    const live = await liveAgents($)

    await changeActivity($, (act, now) => reconcile(setCrew(act, 'idle'), live, now))

    if (await isOn($)) {
      await applyLook($)
    }

    return next(e)
  })

  // A subagent starts: its rover rolls in, or waits for a free lane.
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    const id = 'agentId' in result ? result.agentId : undefined

    if (typeof id === 'string') {
      await changeActivity($, (act, now) => spawnAgent(act, id, now))
    }

    return result
  })

  // Claude starts working on a request: the astronaut's helmet light comes on.
  on('turn.start', async ($, e, next) => {
    const result = await next(e)

    if (e.agentId === undefined) {
      await changeActivity($, (act) => setCrew(act, 'working'))
    }

    return result
  })

  // You send a message: a slow shooting star crosses the sky.
  on('prompt.submit', async ($, e, next) => {
    const result = await next(e)
    const kind = e.origin.kind

    if (e.isMeta !== true && e.command === undefined && (kind === 'composer' || kind === 'bridge' || kind === 'sdk')) {
      await changeActivity($, (act, now) => addStar(act, now))
    }

    return result
  })

  on('tool.call', async ($, e, next) => {
    // Claude asks you something: the alien turns to you and waves until you answer.
    const asks = e.tool === 'AskUserQuestion' && e.agentId === undefined

    if (asks) {
      await changeActivity($, (act) => setCrew(act, 'waiting'))
    }
    const result = await next(e)

    if (asks) {
      await changeActivity($, (act) => setCrew(act, 'working'))
    }
    // A subagent's tool call moves its rover a little further.
    const agentId = e.agentId

    if (agentId !== undefined) {
      await changeActivity($, (act, now) => agentToolCall(act, agentId, now), true)
    }
    // A git commit or push that worked: a rocket leaves the Earth.
    if (e.tool === 'Bash' && result.isError !== true && !('deny' in result && result.deny)) {
      const kinds = gitLaunches(e.command)

      if (kinds.length > 0) {
        await changeActivity($, (act, now) => kinds.reduce((a, kind) => addRocket(a, kind, now), act))
      }
    }

    return result
  })

  // A client that joins late gets the theme too.
  on('session.attach', async ($, e, next) => {
    const result = await next(e)

    if (await isOn($)) {
      await applyLook($)
    }

    return result
  })

  // After each request on the main loop, move Earth if the window changed, and the crew rests.
  // A subagent's run ending sends its rover off the edge.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    const live = await liveAgents($)
    const agentId = e.agentId

    if (agentId === undefined) {
      await refresh($)
      await changeActivity($, (act, now) => reconcile(setCrew(act, 'idle'), live, now))
    } else {
      const info = live.find((a) => a.id === agentId)
      const ended = !info || info.kind === 'local_agent' || info.taskStatus !== 'running'
      const failed = e.isAborted || info?.taskStatus === 'failed' || info?.taskStatus === 'killed'

      if (ended) {
        await changeActivity($, (act, now) => agentEnded(act, agentId, now, failed))
      }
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
    const source = sceneSvg(percent, await $.clock.now(), await read($, activity))

    return <Svg source={source} alt={ALT} />
  })
}
