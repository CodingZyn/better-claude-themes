import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { EarthsetActivity } from '../types'
import { DEMO, NOVA_LEAD, addRocket, addStar, agentEnded, compacted, emptyActivity, gitLaunches, novaClock, novaDone, novaMode, novaNext, novaStart, prune, reconcile, sceneTime, setCrew, spawnAgent, taskNotice } from './activity.js'
import { earthGlide, earthGlideEnd, earthTarget, sceneSvg, snapPercent } from './earth.js'
import { makeColors } from './make-colors.js'
import { spaceWord } from './spinner.js'
import { ALT } from './scenes.js'

const SCENE_NAME = 'earthset'

// Session values: they survive a reload of this code, and a write redraws the backdrop.
const live = atom({ plugin: 'earthset', key: 'live' } as const, 0)
const pinned = atom({ plugin: 'earthset', key: 'pinned' } as const, -1)
// What the scene shows of the session: rovers, rockets, shooting stars and the crew.
// The tag changes with the value's fields, so a value an earlier version stored is declined.
const activity = atom({ plugin: 'earthset', key: 'activity' } as const, emptyActivity(), { shape: 'activity-4' })
// The context window's tokens at the last reading (-1 before the first, as after /clear), and
// whether the compaction hook has already played the supernova for the next fall.
const watch = atom({ plugin: 'earthset', key: 'watch' } as const, { tokens: -1, covered: false })
// The 5-hour usage limit for the lander's fuel gauge, and a percentage pinned to preview it.
const fuel = atom({ plugin: 'earthset', key: 'fuel' } as const, -1)
const fuelPinned = atom({ plugin: 'earthset', key: 'fuelPinned' } as const, -1)
// Earth's glide to its height, on the scene's clock (hooks/earth.js).
const earth = atom({ plugin: 'earthset', key: 'earth' } as const, null as { from: number; to: number; at: number; dur: number } | null)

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
// The messages, kept quiet. Your own sit in a navy bubble with a faint violet edge, as see-through
// as the app keeps one: over a backdrop it holds words at 3:1 against anything that could lie behind
// them, and draws its own bubble in place of one too faint for that. For this navy its check keeps
// 55 % and up, so it is 58 %. It keeps the app's fonts, and Claude's replies keep the app's own look.

const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE_NAME, glass: { blur: 0, tint: '#070712', opacity: 0.3 } },
  style: {
    UserMessage: { color: 'text-primary', backgroundColor: '#12142c94', borderColor: '#7a6cc04d', borderWidth: 1, radius: 14 },
  },
}

// Whether the theme is on, for the spinner's words (read at start and by the on/off commands), and
// the main conversation's turns so far, which picks the words for each turn.
let themeOn = true
let spinnerTurn = 0

const HELP =
  'Earthset commands: /earthset demo (play every effect once), /earthset nova (play a compaction supernova), /earthset off, /earthset on, /earthset 0-100 (pin Earth to a percentage to preview), /earthset live (follow the context window again), /earthset fuel 0-100 (pin the lander\'s fuel gauge to a share of the 5-hour limit used, to preview it), /earthset fuel live (follow the limit again).'

async function isOn($: EngineInterface): Promise<boolean> {
  themeOn = (await $.store.get('isOn')) !== false

  return themeOn
}

async function applyLook($: EngineInterface): Promise<void> {
  const set = await $.theme.set(LOOK)

  $.ui.status(set.isDrawn ? undefined : `earthset: ${set.reason}`)
}

// Earth goes where the shown percentage (pinned, or the context window) puts it: gliding there from
// wherever it is, or, as a session opens (`glide` false), put straight there. A redraw once the
// glide is over leaves it at rest there, for reduced motion and the app's still frame.
let earthSweep: { cancel: () => void } | undefined

async function placeEarth($: EngineInterface, glide: boolean): Promise<void> {
  const pin = await read($, pinned)
  const percent = pin >= 0 ? pin : await read($, live)
  const sceneMs = sceneTime(draft ?? (await read($, activity)), await $.clock.now())
  const prev = await read($, earth)
  const next = earthGlide(glide ? prev : null, earthTarget(percent), sceneMs)

  if (prev === null || next.to !== prev.to || next.dur !== prev.dur || !glide) {
    await update($, earth, () => next)
    await sweepEarthLater($)
  }
}

async function sweepEarthLater($: EngineInterface): Promise<void> {
  const glide = await read($, earth)

  earthSweep?.cancel()
  earthSweep = undefined
  if (glide === null || glide.dur === 0) {
    return
  }
  const left = earthGlideEnd(glide) - sceneTime(draft ?? (await read($, activity)), await $.clock.now())

  earthSweep = $.clock.after(Math.max(0, left) + 100, () => {
    earthSweep = undefined
    void (async () => {
      const g = await read($, earth)

      if (g === null || earthGlideEnd(g) <= sceneTime(draft ?? (await read($, activity)), await $.clock.now())) {
        $.ui.invalidate('ui.render')
      } else {
        await sweepEarthLater($)
      }
    })()
  })
}

// Reads the context window as the status line has it; writes only when Earth would move. Reads the
// 5-hour usage limit too, for the lander's fuel gauge, in 5 % steps for the same reason. Then Earth
// glides to its new place, or with `glide` false (as a session opens) is put straight there.
// `reply` is a reading at the end of a reply, the only one the backup below looks for a fall in.
async function refresh($: EngineInterface, glide = true, reply = false): Promise<void> {
  const { context, rateLimits } = await $.session.usage()
  const fiveHour = rateLimits.find((limit) => limit.kind === 'five_hour')

  if (fiveHour !== undefined) {
    const used = snapPercent(fiveHour.percentUsed)

    if ((await read($, fuel)) !== used) {
      await update($, fuel, () => used)
    }
  }
  if (context.percent !== undefined) {
    await watchForCompaction($, context.tokens, context.window, reply)
    const next = snapPercent(context.percent)

    if ((await read($, live)) !== next) {
      await update($, live, () => next)
    }
  }
  await placeEarth($, glide)
}

// Where an organization runs Claude Code's security default (Team and Enterprise plans, managed
// settings), it passes session.compact on past the plugins a person installs, so Earthset may never
// hear a compaction. It does see the context window fall. A sharp fall between two readings is a
// compaction, and when the compaction hook hasn't already played the supernova for it, this does:
// collapse and burst together, as compaction is over by the time the next reply shows the fall.
// /clear, /resume and /branch reset the last reading, so their fall sets off nothing.
//
// `covered` says a compaction hook has played the supernova already: the first reply after it
// uses it up, whether or not its reading fell (a /compact can compact nothing). Readings outside a
// reply (a reload, a command) only give the watch its first reading, since just after /compact the
// app can still hold the one from before it.
async function watchForCompaction($: EngineInterface, tokens: number | undefined, window: number, reply: boolean): Promise<void> {
  if (tokens === undefined) {
    return
  }
  const seen = await read($, watch)

  if (!reply) {
    if (seen.tokens < 0) {
      await update($, watch, (w) => ({ ...w, tokens }))
    }
    return
  }
  if (!seen.covered && seen.tokens >= 0 && compacted(seen.tokens, tokens, window)) {
    await changeActivity($, (act, now) => novaDone(novaStart(act, now), now))
    await sweepNovaLater($)
  }
  if (seen.tokens !== tokens || seen.covered) {
    await update($, watch, () => ({ tokens, covered: false }))
  }
}

// A compaction just finished, and the next reply is the app's next reading of the context window,
// so Earth goes where the app's own estimate of the emptied window puts it (the count /context
// makes, which sends nothing). Just after /compact the app can still hold the old reading, and its
// estimate the old count: then it looks again every few seconds, for a while, until the estimate
// shows the window fallen; failing that, the next reply moves Earth. The scene stands still for the
// supernova, so Earth starts rising as the scene moves again, and the next reply corrects it.
let compactCheck: { cancel: () => void } | undefined

async function placeAfterCompaction($: EngineInterface, tries = 4): Promise<void> {
  compactCheck?.cancel()
  compactCheck = undefined
  const before = (await read($, watch)).tokens
  const { context } = await $.session.usage({ breakdown: 'summary' })
  const used = (context.breakdown?.categories ?? []).filter((row) => row.kind === 'used').reduce((sum, row) => sum + row.tokens, 0)
  const fallen = context.tokens === undefined || (before >= 0 && compacted(before, used, context.window))

  if (fallen && used > 0 && context.window > 0) {
    const next = snapPercent((100 * used) / context.window)

    if ((await read($, live)) !== next) {
      await update($, live, () => next)
    }
    await placeEarth($, true)
  } else if (tries > 1) {
    compactCheck = $.clock.after(3000, () => {
      compactCheck = undefined
      void placeAfterCompaction($, tries - 1)
    })
  }
}

// Activity changes redraw at once. They are rare: an agent starting or ending, a rocket, a star,
// the crew starting or stopping. A subagent's tool calls change nothing on screen.
let draft: EarthsetActivity | undefined

async function changeActivity($: EngineInterface, change: (act: EarthsetActivity, now: number) => EarthsetActivity): Promise<void> {
  const now = await $.clock.now()
  const before = draft ?? (await read($, activity))
  const after = change(before, now)

  draft = after
  if (after !== before) {
    await update($, activity, () => after)
  }
}

// Redraw at each point where the supernova changes what is drawn: its shader comes a second after
// the request, goes once the galaxy has settled, and then the scene moves again. The last one
// clears the supernova away.
let novaSweep: { cancel: () => void } | undefined

async function sweepNovaLater($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  const wait = novaNext(draft ?? (await read($, activity)), now)

  novaSweep?.cancel()
  novaSweep = wait === null ? undefined : $.clock.after(wait + 50, () => {
    novaSweep = undefined
    void (async () => {
      await changeActivity($, (act, at) => prune(act, at))
      $.ui.invalidate('ui.render')
      await sweepNovaLater($)
    })()
  })
}

// The last scene drawn, and what it was drawn from. While the supernova's shader plays, a redraw
// that only moves the supernova on (compaction finishing) hands back the very same scene, so the
// shader keeps running and only its numbers change.
let lastScene: { key: string; source: string } | undefined

type LiveAgent = { id: string; kind: string; taskStatus: string }

async function liveAgents($: EngineInterface): Promise<LiveAgent[]> {
  return (await $.agent.list()).map((a) => ({ id: a.id, kind: a.kind, taskStatus: a.taskStatus }))
}

async function summary($: EngineInterface): Promise<string> {
  const pin = await read($, pinned)
  const where = pin >= 0 ? `pinned at ${pin}% (run /earthset live to follow the context window)` : `following the context window, now about ${await read($, live)}%`
  const fuelPin = await read($, fuelPinned)
  const used = await read($, fuel)
  const gauge =
    fuelPin >= 0
      ? `the lander's fuel gauge pinned at ${fuelPin}% used (run /earthset fuel live to follow the 5-hour limit)`
      : used >= 0
        ? `the lander's fuel gauge showing about ${used}% of the 5-hour limit used`
        : "no 5-hour limit reading yet, so no fuel gauge"

  return `Earthset is ${(await isOn($)) ? 'on' : 'off'}, Earth ${where}, ${gauge}.`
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
      argumentHint: 'demo | nova | off | on | live | 0-100 | fuel 0-100 | fuel live',
    })
    // An earlier version kept a style choice here; there is one style now.
    await $.store.delete('style')
    // A new session puts Earth straight where it belongs; a reload of this code, which keeps
    // Earth's place, glides it on from there.
    await refresh($, (await read($, earth)) !== null)
    // A reload starts the module over: rovers whose agents are gone leave, and nobody is busy yet.
    draft = undefined
    const live = await liveAgents($)

    await changeActivity($, (act, now) => reconcile(setCrew(act, 'idle'), live, now))
    // A reload ends the old code's timers, so a supernova or a glide under way gets its redraws again.
    await sweepNovaLater($)
    await sweepEarthLater($)

    if (await isOn($)) {
      await applyLook($)
    }

    return next(e)
  })

  // The main conversation compacts its context window: the galaxy collapses into a dark hole that
  // waits while compaction runs, then goes supernova when it finishes. A subagent's own
  // compaction sets off nothing, and nor does a precompute, which compacts nothing yet (its result
  // waits for the next compaction, which comes through here again). The note on `watch` keeps
  // the backup above from playing it a second time when the context window falls.
  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined || e.trigger === 'precompute') {
      return next(e)
    }
    await update($, watch, (w) => ({ ...w, covered: true }))
    await changeActivity($, (act, now) => novaStart(act, now))
    await sweepNovaLater($)
    try {
      return await next(e)
    } finally {
      await changeActivity($, (act, now) => novaDone(act, now))
      await sweepNovaLater($)
      await update($, watch, (w) => ({ ...w, covered: true }))
    }
  })

  // /compact, typed: the same supernova, around the command itself, which reaches the theme even
  // where the compaction hook above doesn't. The galaxy starts collapsing as /compact starts and
  // bursts as it finishes; then Earth rises to where the emptied window puts it. Either hook notes
  // the supernova again as compaction ends, so the backup skips the fall the next reply shows.
  on('command.run', { command: 'compact' }, async ($, e, next) => {
    await update($, watch, (w) => ({ ...w, covered: true }))
    await changeActivity($, (act, now) => novaStart(act, now))
    await sweepNovaLater($)
    try {
      return await next(e)
    } finally {
      await changeActivity($, (act, now) => novaDone(act, now))
      await sweepNovaLater($)
      await update($, watch, (w) => ({ ...w, covered: true }))
      await placeAfterCompaction($)
    }
  }).catch(($, e, next) => next(e)) // the theme failing never stops /compact

  // A subagent starts, in the background or not: its white rover rolls in and parks, or waits
  // for a free lane. A finished subagent that Claude wakes again (SendMessage) is the same agent
  // coming back: it keeps its own id, so it gets one rover, never a second.
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    const spawned = 'agentId' in result ? result.agentId : undefined
    const id = e.resume?.agentId ?? spawned

    if (typeof id === 'string') {
      await changeActivity($, (act, now) => spawnAgent(act, id, now))
    }

    return result
  })

  // Claude starts working on a request: the red light on the astronaut's backpack pulses.
  on('turn.start', async ($, e, next) => {
    const result = await next(e)

    if (e.agentId === undefined) {
      spinnerTurn += 1
      await changeActivity($, (act) => setCrew(act, 'working'))
    }

    return result
  })

  // You send a message: a slow shooting star crosses the sky.
  // A background task's finish notice reaches Claude: its rover drives off.
  on('prompt.submit', async ($, e, next) => {
    const result = await next(e)
    const kind = e.origin.kind

    if (kind === 'task-notification') {
      const notice = taskNotice(e.text)

      if (notice) {
        await changeActivity($, (act, now) => agentEnded(act, notice.id, now, notice.failed))
      }
    }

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
    // A shell command that runs in the background, started so or moved there: its gold crawler
    // rolls in. Stopping a background task sends its rover off.
    const output: unknown = 'result' in result ? result.result : undefined
    const taskId = typeof output === 'object' && output !== null && 'backgroundTaskId' in output ? output.backgroundTaskId : undefined

    if (e.tool === 'Bash' && typeof taskId === 'string') {
      await changeActivity($, (act, now) => spawnAgent(act, taskId, now, true))
    }
    if (e.tool === 'TaskStop') {
      const input: Record<string, unknown> = { ...e }
      const stopped = input.task_id ?? input.shell_id

      if (typeof stopped === 'string') {
        await changeActivity($, (act, now) => agentEnded(act, stopped, now, true))
      }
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

  // /clear, /resume and /branch reset every session value to its default, and session.start
  // doesn't run again after them: so set the theme again, put Earth where the context window now
  // stands, and start the session's effects over.
  on('classic.SessionStart', { source: ['clear', 'resume', 'fork'] }, async ($, e, next) => {
    draft = undefined
    await refresh($, false)
    const live = await liveAgents($)

    await changeActivity($, (act, now) => reconcile(setCrew(act, 'idle'), live, now))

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

  // After each request on the main loop, move Earth if the window changed, and the crew rests.
  // A subagent's run ending sends its rover off the edge.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    const live = await liveAgents($)
    const agentId = e.agentId

    if (agentId === undefined) {
      await refresh($, true, true)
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

    // Plays every session effect once, so each can be checked without waiting for it to happen:
    // an agent's rover and a shell command's crawler, both rockets, a shooting star, the alien
    // waving, then the backpack light, then the rovers driving off.
    if (arg === 'demo') {
      await changeActivity($, (act, now) =>
        setCrew(addStar(addRocket(addRocket(spawnAgent(spawnAgent(act, DEMO.agent, now, false), DEMO.shell, now, true), 'commit', now), 'push', now), now), 'waiting'),
      )
      $.clock.after(20_000, () => void changeActivity($, (act) => setCrew(act, 'working')))
      $.clock.after(40_000, () => void changeActivity($, (act) => setCrew(act, 'idle')))
      $.clock.after(60_000, () => void changeActivity($, (act, now) => agentEnded(agentEnded(act, DEMO.agent, now), DEMO.shell, now)))

      return {
        text:
          'Earthset demo: a white rover (a subagent) and a gold crawler (a background shell command) roll in and park, ' +
          'a commit rocket and a push rocket leave the Earth, and a shooting star crosses. The alien waves for 20 seconds, ' +
          'then the backpack light pulses for 20, and after a minute both rovers drive off.',
      }
    }
    // A pretend compaction of 10 seconds: the collapse, the hole, then the supernova.
    if (arg === 'nova') {
      await changeActivity($, (act, now) => novaStart(act, now))
      await sweepNovaLater($)
      $.clock.after(NOVA_LEAD + 10_000, () => {
        void changeActivity($, (act, now) => novaDone(act, now)).then(() => sweepNovaLater($))
      })

      return { text: 'Earthset: a pretend compaction. The galaxy collapses into a dark hole, waits 10 seconds, then goes supernova and settles.' }
    }
    if (arg === 'off') {
      await $.store.set('isOn', false)
      themeOn = false
      await $.theme.clear()

      return { text: 'Earthset is off, and stays off in new sessions until you run /earthset on.' }
    }
    if (arg === 'on') {
      await $.store.set('isOn', true)
      themeOn = true
      await applyLook($)

      return { text: await summary($) }
    }
    if (arg === 'fuel live') {
      await update($, fuelPinned, () => -1)
      await refresh($)

      return { text: await summary($) }
    }
    const fuelArg = /^fuel (\d{1,3})%?$/.exec(arg)

    if (fuelArg) {
      const value = Math.min(100, Number(fuelArg[1]))

      await update($, fuelPinned, () => value)

      return { text: `Earthset: the lander's fuel gauge pinned at ${value}% of the 5-hour limit used. Run /earthset fuel live to follow the limit again.` }
    }
    if (arg === 'live') {
      await update($, pinned, () => -1)
      await refresh($)

      return { text: await summary($) }
    }
    if (/^\d{1,3}$/.test(arg)) {
      const value = Math.min(100, Number(arg))

      await update($, pinned, () => value)
      await placeEarth($, true)

      return { text: `Earthset: Earth pinned at ${value}%. Run /earthset live to follow the context window again.` }
    }

    return { text: `${await summary($)}\n${HELP}` }
  })

  // The working spinner speaks space, but only where it would say nothing of what Claude is doing:
  // the desktop's "Working" and the terminal's playful verb (hooks/spinner.js). A step's own words
  // and any message are left as they are.
  on('ui.render', { component: 'Spinner' }, ($, e, next) => {
    const word = themeOn ? spaceWord(e.props, e.surface, spinnerTurn) : null

    return word === null ? next(e) : next({ ...e, props: { ...e.props, word } })
  })

  // Drawn as a plain image; the scene's own CSS twinkles the stars and turns the galaxy.
  // It redraws only when a value it reads changes: after a request moves Earth, or a command.
  // While the context window compacts, the scene is wrapped in a shader that draws the supernova
  // over it on the GPU (hooks/nova.ts); with reduced motion, or if the app has stopped shaders,
  // the scene shows as it is. Around the shader the scene is drawn still (novaMode), as the app
  // shows it still then.
  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== $.plugin.name || e.props.scene !== SCENE_NAME) {
      return next(e)
    }
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)
    const pin = await read($, pinned)
    const percent = pin >= 0 ? pin : await read($, live)
    const fuelPin = await read($, fuelPinned)
    const used = fuelPin >= 0 ? fuelPin : await read($, fuel)
    const glide = await read($, earth)
    const act = await read($, activity)
    const now = await $.clock.now()
    const mode = novaMode(act, now)
    const nova = mode === 'still' ? novaClock(act, now) : null
    const key = JSON.stringify([percent, { ...act, nova: null }, mode, used, glide])
    const source = mode === 'still' && lastScene?.key === key ? lastScene.source : sceneSvg(percent, now, act, mode, used, glide)

    lastScene = { key, source }
    const scene = <Svg source={source} alt={ALT} />

    if (!nova) {
      return scene
    }
    return (
      <Shader module="./nova.ts" values={nova}>
        {scene}
      </Shader>
    )
  })
}
