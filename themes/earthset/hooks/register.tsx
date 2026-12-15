import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { EarthsetActivity } from '../types'
import { DEMO, NOVA_LEAD, addRocket, addStar, agentEnded, compacted, emptyActivity, gitLaunches, novaClock, novaDone, novaMode, novaNext, novaStart, prune, reconcile, sceneTime, setCrew, spawnAgent, taskNotice } from './activity.js'
import { claimOf, owner, projectKey, remember } from './choice.js'
import type { ThemeClaim } from './choice.js'
import { earthGlide, earthGlideEnd, earthTarget, sceneSvg, snapPercent } from './earth.js'
import { makeColors } from './make-colors.js'
import { spaceWord } from './spinner.js'
import { ALT } from './scenes.js'

const NAME = 'earthset'
const SCENE_NAME = 'earthset'

// Session values: they survive a reload of this code, and a write redraws the backdrop.
const live = atom({ plugin: 'earthset', key: 'live' } as const, 0)
const pinned = atom({ plugin: 'earthset', key: 'pinned' } as const, -1)
// What the scene shows of the session: rovers, rockets, shooting stars and the crew.
// The tag changes with the value's fields, so a value an earlier version stored is declined.
const activity = atom({ plugin: 'earthset', key: 'activity' } as const, emptyActivity(), { shape: 'activity-5' })
// The context window's tokens at the last reading (-1 before the first, as after /clear), and
// whether the compaction hook has already played the supernova for the next fall.
const watch = atom({ plugin: 'earthset', key: 'watch' } as const, { tokens: -1, covered: false })
// The 5-hour usage limit for the lander's fuel gauge, and a percentage pinned to preview it.
const fuel = atom({ plugin: 'earthset', key: 'fuel' } as const, -1)
const fuelPinned = atom({ plugin: 'earthset', key: 'fuelPinned' } as const, -1)
// Earth's glide to its height, on the scene's clock (hooks/earth.js).
const earth = atom({ plugin: 'earthset', key: 'earth' } as const, null as { from: number; to: number; at: number; dur: number } | null)
// This theme's claim on the session's project, and Vaporware Desktop's: each theme reads the
// other's, so they agree on which one the project shows (hooks/choice.js).
const CLAIM = { plugin: 'earthset', key: 'claim' } as const
const VAPORWARE_CLAIM = { plugin: 'vaporware-desktop', key: 'claim' } as const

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

// The main conversation's turns so far, which picks the spinner's words for each turn.
let spinnerTurn = 0

const HELP =
  'Earthset commands: /earthset demo (play every effect once), /earthset nova (play a compaction supernova), /earthset on (make it this project\'s theme), /earthset off (no theme in this project), /earthset 0-100 (pin Earth to a percentage to preview), /earthset live (follow the context window again), /earthset fuel 0-100 (pin the lander\'s fuel gauge to a share of the 5-hour limit used, to preview it), /earthset fuel live (follow the limit again). Each project keeps its own theme; a project you never chose one in shows the theme you turned on most recently.'

// The session's project, as the themes key their choices (hooks/choice.js).
async function project($: EngineInterface): Promise<string> {
  try {
    return projectKey(await $.session.root())
  } catch {
    return projectKey(await $.session.cwd())
  }
}

// Works out this theme's claim on the session's project from its store, and publishes it where it
// changed. Vaporware Desktop reads it too.
async function publish($: EngineInterface): Promise<void> {
  const stored = { projects: await $.store.get('projects'), isOn: await $.store.get('isOn'), onAt: await $.store.get('onAt') }
  const next = claimOf(stored, await project($))

  if (JSON.stringify((await $.state.get(CLAIM)).value ?? null) !== JSON.stringify(next)) {
    await $.state.set(CLAIM, next)
  }
}

// Each theme's claim on the session's project: null where a theme has published none (it isn't
// installed, or hasn't started yet).
async function claims($: EngineInterface): Promise<Record<string, ThemeClaim | null>> {
  let vaporware: ThemeClaim | null = null

  try {
    vaporware = (await $.state.get(VAPORWARE_CLAIM)).value ?? null
  } catch {
    vaporware = null
  }
  return { [NAME]: (await $.state.get(CLAIM)).value ?? null, 'vaporware-desktop': vaporware }
}

// Whether the session's project shows this theme.
async function shows($: EngineInterface): Promise<boolean> {
  return owner(await claims($)) === NAME
}

// A switch can happen during a tool call. Discard its result even if the user
// switches back before it finishes. Keep only the user's preview pins.
let inactive = false
let generation = 0
const previews = new Set<{ cancel: () => void }>()

async function stop($: EngineInterface): Promise<void> {
  if (inactive) return
  inactive = true
  generation++
  earthSweep?.cancel()
  novaSweep?.cancel()
  compactCheck?.cancel()
  earthSweep = novaSweep = compactCheck = undefined
  for (const preview of previews) preview.cancel()
  previews.clear()
  draft = undefined
  lastScene = undefined
  spinnerTurn = 0
  await update($, activity, () => emptyActivity())
  await update($, watch, () => ({ tokens: -1, covered: false }))
  await update($, earth, () => null)
  await update($, live, () => 0)
  await update($, fuel, () => -1)
}

async function selected($: EngineInterface): Promise<boolean> {
  if (!(await shows($))) {
    await stop($)
    return false
  }
  inactive = false
  return true
}

function previewLater($: EngineInterface, delay: number, callback: () => void): void {
  const current = generation
  const timer = $.clock.after(delay, () => {
    previews.delete(timer)
    void selected($).then(active => {
      if (active && generation === current) callback()
    }).catch(() => undefined)
  })

  previews.add(timer)
}

async function applyLook($: EngineInterface): Promise<void> {
  const set = await $.theme.set(LOOK)

  $.ui.status(set.isDrawn ? undefined : `earthset: ${set.reason}`)
}

// Sets the look where the project shows this theme. Vaporware Desktop may not have published its
// claim yet when this runs (its own hook may run after this one): then this looks once more
// shortly after, and sets the look again if Vaporware, judging without this theme's claim, set its
// own meanwhile.
async function decide($: EngineInterface): Promise<void> {
  const now = await claims($)

  if (owner(now) !== NAME) {
    await stop($)
    return
  }
  if (inactive) {
    inactive = false
    await refresh($, false)
  }
  await applyLook($)
  if (now['vaporware-desktop'] === null) {
    previewLater($, 1500, () => {
      void (async () => {
        const later = await claims($)

        if (owner(later) !== NAME) {
          await stop($)
        } else if (later['vaporware-desktop'] !== null) {
          await applyLook($)
        }
      })().catch(() => undefined)
    })
  }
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
      if (!(await selected($))) return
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
  if (!(await selected($))) return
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
  const current = generation
  const now = await $.clock.now()
  const before = draft ?? (await read($, activity))
  if (inactive || current !== generation) return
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
      if (!(await selected($))) return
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

  const who = owner(await claims($))
  const state =
    who === NAME
      ? "this project's theme"
      : who === 'vaporware-desktop'
        ? 'not showing in this project, whose theme is Vaporware Desktop (run /earthset on to switch)'
        : 'off in this project (run /earthset on to turn it on)'

  return who === NAME ? `Earthset is ${state}, Earth ${where}, ${gauge}.` : `Earthset is ${state}.`
}

// After /clear, /resume or /branch: a new conversation, which has lost every session value, the
// themes' claims included. Publish the claim again, put Earth where the context window now stands,
// start the session's effects over, and set the theme again if the project shows it.
async function recover($: EngineInterface): Promise<void> {
  inactive = false
  draft = undefined
  await publish($)
  if (!(await selected($))) return
  await refresh($, false)
  const live = await liveAgents($)

  await changeActivity($, (act, now) => {
    const agents = act.agents.map(a => a.launches ? { ...a, launches: [] } : a)

    return reconcile(setCrew({ ...act, agents }, 'idle'), live, now)
  })
  await decide($)
}

export const register: Register = on => {
  // Effects only observe the session. A gating hook that fails passes through
  // the original event. Claude replays an existing result without running it twice.
  // Everything here waits for the hooks beneath, Vaporware Desktop's among them, so its claim is
  // published by the time this theme decides which one the project shows.
  on('session.start', async ($, e, next) => {
    const result = await next(e)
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
    inactive = false
    await publish($)
    if (!(await selected($))) return result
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
    await decide($)

    return result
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
    if (!(await selected($))) return next(e)
    const current = generation
    await update($, watch, (w) => ({ ...w, covered: true }))
    await changeActivity($, (act, now) => novaStart(act, now))
    await sweepNovaLater($)
    try {
      return await next(e)
    } finally {
      if (current === generation && (await selected($))) {
        await changeActivity($, (act, now) => novaDone(act, now))
        await sweepNovaLater($)
        await update($, watch, (w) => ({ ...w, covered: true }))
      }
    }
  }).catch(($, e, next) => next(e))

  // /compact, typed: the same supernova, around the command itself, which reaches the theme even
  // where the compaction hook above doesn't. The galaxy starts collapsing as /compact starts and
  // bursts as it finishes; then Earth rises to where the emptied window puts it. Either hook notes
  // the supernova again as compaction ends, so the backup skips the fall the next reply shows.
  on('command.run', { command: 'compact' }, async ($, e, next) => {
    if (!(await selected($))) return next(e)
    const current = generation
    await update($, watch, (w) => ({ ...w, covered: true }))
    await changeActivity($, (act, now) => novaStart(act, now))
    await sweepNovaLater($)
    try {
      return await next(e)
    } finally {
      if (current === generation && (await selected($))) {
        await changeActivity($, (act, now) => novaDone(act, now))
        await sweepNovaLater($)
        await update($, watch, (w) => ({ ...w, covered: true }))
        await placeAfterCompaction($)
      }
    }
  }).catch(($, e, next) => next(e)) // the theme failing never stops /compact

  // A subagent starts, in the background or not: its white rover rolls in and parks, or waits
  // for a free lane. A finished subagent that Claude wakes again (SendMessage) is the same agent
  // coming back: it keeps its own id, so it gets one rover, never a second.
  on('agent.spawn', async ($, e, next) => {
    if (!(await selected($))) return next(e)
    const current = generation
    const result = await next(e)
    if (current !== generation || !(await selected($))) return result
    const spawned = 'agentId' in result ? result.agentId : undefined
    const id = e.resume?.agentId ?? spawned

    if (typeof id === 'string') {
      await changeActivity($, (act, now) => spawnAgent(act, id, now))
    }

    return result
  }).catch(($, e, next) => next(e))

  // Claude starts working on a request: the red light on the astronaut's backpack pulses.
  on('turn.start', async ($, e, next) => {
    if (!(await selected($))) return next(e)
    const current = generation
    const result = await next(e)
    if (current !== generation || !(await selected($))) return result

    if (e.agentId === undefined) {
      spinnerTurn += 1
      await changeActivity($, (act) => setCrew(act, 'working'))
    }

    return result
  })

  // You send a message: a slow shooting star crosses the sky.
  // A background task's finish notice reaches Claude: its rover drives off.
  on('prompt.submit', async ($, e, next) => {
    if (!(await selected($))) return next(e)
    const current = generation
    const result = await next(e)
    if (current !== generation || !(await selected($))) return result
    const kind = e.origin.kind

    if (kind === 'task-notification') {
      const notice = taskNotice(e.text)

      if (notice) {
        await changeActivity($, (act, now) => {
          const task = act.agents.find(a => a.id === notice.id && a.shell && a.status === 'running')
          const kinds = notice.failed ? [] : task?.launches ?? []
          const done = agentEnded(act, notice.id, now, notice.failed)

          return kinds.reduce((a, kind) => addRocket(a, kind, now), done)
        })
      }
    }

    if (e.isMeta !== true && e.command === undefined && (kind === 'composer' || kind === 'bridge' || kind === 'sdk')) {
      await changeActivity($, (act, now) => addStar(act, now))
    }

    return result
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    if (e.tool !== 'Bash' && e.tool !== 'TaskStop' && e.tool !== 'AskUserQuestion') return next(e)
    if (!(await selected($))) return next(e)
    const current = generation
    // Claude asks you something: the alien turns to you and waves until you answer.
    const asks = e.tool === 'AskUserQuestion' && e.agentId === undefined

    if (asks) {
      await changeActivity($, (act) => setCrew(act, 'waiting'))
    }
    const result = await next(e)
    if (current !== generation || !(await selected($))) return result

    if (asks) {
      await changeActivity($, (act) => setCrew(act, 'working'))
    }
    // A shell command that runs in the background, started so or moved there: its gold crawler
    // rolls in. Stopping a background task sends its rover off.
    const input = e as { run_in_background?: unknown; task_id?: unknown; shell_id?: unknown }
    const output: unknown = 'result' in result ? result.result : undefined

    // A background id acknowledges the start only. Keep the effect on the running task
    // until its completion notice, even if Bash moved it to the background on its own.
    if (e.tool === 'Bash' && !result.isError && !('deny' in result && result.deny) &&
        typeof output === 'object' && output !== null && !('interrupted' in output && output.interrupted) &&
        !('exitCode' in output && output.exitCode !== 0)) {
      const taskId = 'backgroundTaskId' in output ? output.backgroundTaskId : undefined
      const kinds = gitLaunches(e.command)

      if (typeof taskId === 'string' && taskId) {
        await changeActivity($, (act, now) => spawnAgent(act, taskId, now, true, kinds))
      } else if (taskId == null && !input.run_in_background && kinds.length) {
        await changeActivity($, (act, now) => kinds.reduce((a, kind) => addRocket(a, kind, now), act))
      }
    }
    if (e.tool === 'TaskStop') {
      const stopped = input.task_id ?? input.shell_id

      if (typeof stopped === 'string') {
        await changeActivity($, (act, now) => agentEnded(act, stopped, now, true))
      }
    }

    return result
  }).catch(($, e, next) => next(e))

  // /clear, /resume and /branch reset every session value to its default, and session.start
  // doesn't run again after them: so set the theme again, put Earth where the context window now
  // stands, and start the session's effects over.
  on('classic.SessionStart', { source: ['clear', 'resume', 'fork'] }, async ($, e, next) => {
    const result = await next(e)

    await recover($)

    return result
  }).catch(($, e, next) => next(e)) // the theme failing never stops the session starting

  // Where an organization runs Claude Code's security default (Team and Enterprise plans), the hook
  // above is passed on past this theme, but /clear still reaches it as a command: so the same
  // recovery runs as /clear finishes, and the project keeps its theme. Where both run, the second
  // changes nothing.
  on('command.run', { command: 'clear' }, async ($, e, next) => {
    try {
      return await next(e)
    } finally {
      await recover($)
    }
  }).catch(($, e, next) => next(e)) // the theme failing never stops /clear

  // A client that joins late, or comes back to this session, gets the theme too, where the project
  // shows it.
  on('session.attach', async ($, e, next) => {
    const result = await next(e)

    await publish($)
    await decide($)

    return result
  })

  // After each request on the main loop, move Earth if the window changed, and the crew rests.
  // A subagent's run ending sends its rover off the edge.
  on('turn.complete', async ($, e, next) => {
    if (!(await selected($))) return next(e)
    const current = generation
    const result = await next(e)
    if (current !== generation || !(await selected($))) return result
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

  // A peer can take over without another turn or a new session.
  on('state.set', { plugin: 'vaporware-desktop', key: 'claim' }, async ($, e, next) => {
    const result = await next(e)

    // Other state reads in this dispatch can still see the previous claim.
    if (result.value?.isSet && owner({ [NAME]: (await $.state.get(CLAIM)).value ?? null, 'vaporware-desktop': e.value }) !== NAME) {
      await stop($)
    }
    return result
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'earthset' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase().replace(/%$/, '')

    if (arg !== 'on' && arg !== 'off' && !(await selected($))) {
      return { text: `${await summary($)}\n${HELP}` }
    }

    // Plays every session effect once, so each can be checked without waiting for it to happen:
    // an agent's rover and a shell command's crawler, both rockets, a shooting star, the alien
    // waving, then the backpack light, then the rovers driving off.
    if (arg === 'demo') {
      await changeActivity($, (act, now) =>
        setCrew(addStar(addRocket(addRocket(spawnAgent(spawnAgent(act, DEMO.agent, now, false), DEMO.shell, now, true), 'commit', now), 'push', now), now), 'waiting'),
      )
      previewLater($, 20_000, () => void changeActivity($, (act) => setCrew(act, 'working')))
      previewLater($, 40_000, () => void changeActivity($, (act) => setCrew(act, 'idle')))
      previewLater($, 60_000, () => void changeActivity($, (act, now) => agentEnded(agentEnded(act, DEMO.agent, now), DEMO.shell, now)))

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
      previewLater($, NOVA_LEAD + 10_000, () => {
        void changeActivity($, (act, now) => novaDone(act, now)).then(() => sweepNovaLater($))
      })

      return { text: 'Earthset: a pretend compaction. The galaxy collapses into a dark hole, waits 10 seconds, then goes supernova and settles.' }
    }
    if (arg === 'off') {
      if (!(await selected($))) {
        return { text: `Nothing to turn off: ${await summary($)}` }
      }
      const at = await $.clock.now()

      await $.store.set('projects', remember(await $.store.get('projects'), await project($), false, at))
      await publish($)
      await stop($)
      await $.theme.clear()

      return { text: 'Earthset is off in this project, and stays off in its new sessions until you run /earthset on here. Other projects keep their own themes.' }
    }
    if (arg === 'on') {
      const at = await $.clock.now()

      await $.store.set('projects', remember(await $.store.get('projects'), await project($), true, at))
      await $.store.set('isOn', true)
      await $.store.set('onAt', at)
      await publish($)
      await decide($)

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

  // The working spinner speaks space, but only where the project shows this theme and the line
  // would say nothing of what Claude is doing: the desktop's "Working" and the terminal's playful
  // verb (hooks/spinner.js). A step's own words and any message are left as they are. Reading the
  // claims here draws the line again when either theme's changes.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    const word = (await shows($)) ? spaceWord(e.props, e.surface, spinnerTurn) : null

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
    if (!(await shows($))) return next(e)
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
