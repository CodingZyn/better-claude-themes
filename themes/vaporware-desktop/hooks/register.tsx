import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { claimOf, owner, projectKey, remember } from './choice.js'
import { JUMP, addJump, gitLaunches, pending } from './jump.js'
import type { ThemeClaim } from './choice.js'
import { glitchBurst, glitchDone, glitchEnd, glitchShown, glitchStart } from './glitch.js'
import type { Glitch } from './glitch.js'
import { makeColors } from './make-colors.js'
import { nextRepaint, paintTo, settle, stageOf, statusText } from './paint.js'
import type { PaintCanvas, PaintLimits } from './paint.js'
import { sceneSvg } from './scene-builder.js'
import { vaporWord } from './spinner.js'
import { ended, genericName, nextChange, reconcile, started, sweep, taskName, taskNotice } from './tasks.js'
import type { VaporTask } from './tasks.js'

const NAME = 'vaporware-desktop'
const SCENE_NAME = 'vaporware-desktop'
const ALT =
  'A dim 90s computer desktop over a neon sunset: a striped sun, palms and a neon grid, with Paint, ' +
  'Notepad and Starfield windows, and a Copying dialog whose progress bar shows how full the context window is.'

// Session values: they survive a reload of this code, and a write redraws the backdrop.
const live = atom({ plugin: 'vaporware-desktop', key: 'live' } as const, 0)
const pinned = atom({ plugin: 'vaporware-desktop', key: 'pinned' } as const, -1)
// True from a /compact that emptied the bar until the next reply. Until that reply the app still
// reports the window as it was before compaction, so nothing else (a reload of this code,
// /vaporware live) may put that old figure back on the bar.
const held = atom({ plugin: 'vaporware-desktop', key: 'held' } as const, false)
// Notepad's list: the session's subagents and background shell commands (hooks/tasks.js).
const blank = { labels: false, rows: [] as VaporTask[] }
const notepad = atom({ plugin: 'vaporware-desktop', key: 'notepad' } as const, blank)
// Old versions kept unredacted task names here. Never use these rows for drawing.
const OLD_TASKS = { plugin: 'vaporware-desktop', key: 'tasks' } as const
// When the starfield's jumps to light speed start, one per git commit or push (hooks/jump.js).
const jumps = atom({ plugin: 'vaporware-desktop', key: 'jumps' } as const, [] as number[])
// The usage limits at the last reading, a share of the 5-hour one pinned to preview Paint's
// sunset (-1 for none), and Paint's canvas: the stage painted and the repaints under way (hooks/paint.js).
const limits = atom({ plugin: 'vaporware-desktop', key: 'limits' } as const, { five: -1, week: -1, resets: null } as PaintLimits)
const limitPinned = atom({ plugin: 'vaporware-desktop', key: 'limitPinned' } as const, -1)
const canvas = atom({ plugin: 'vaporware-desktop', key: 'canvas' } as const, { stage: -1, paints: [] } as PaintCanvas)
// The compaction glitch under way, if any (hooks/glitch.js); and the context window's tokens at the
// last reading (-1 before one), with whether a compaction hook already glitched for the next fall.
const glitch = atom({ plugin: 'vaporware-desktop', key: 'glitch' } as const, null as Glitch | null)
const watch = atom({ plugin: 'vaporware-desktop', key: 'watch' } as const, { tokens: -1, covered: false })
// The tray clock's minute, written as each minute turns, which redraws the backdrop.
const minute = atom({ plugin: 'vaporware-desktop', key: 'minute' } as const, 0)
// This theme's claim on the session's project, and Earthset's: each theme reads the other's, so
// they agree on which one the project shows (hooks/choice.js).
const CLAIM = { plugin: 'vaporware-desktop', key: 'claim' } as const
const EARTHSET_CLAIM = { plugin: 'earthset', key: 'claim' } as const

// ClaudeFolio's purples, a step darker: the side panels the app paints solid use these.
const { theme, problems } = makeColors({
  label: 'Vaporware Desktop',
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
  'Vaporware commands: /vaporware on (make it this project\'s theme), /vaporware off (no theme in this project), ' +
  '/vaporware 0-100 (pin the progress bar to preview it), /vaporware live (follow the context window and the 5-hour limit again), ' +
  '/vaporware labels on | off (show new task descriptions this session or switch back to numbered labels), ' +
  '/vaporware demo (five pretend tasks in Notepad), /vaporware jump (a jump to light speed in the starfield), ' +
  "/vaporware limit 0-100 (preview Paint's sunset at that share of the 5-hour limit used), /vaporware limit live (follow the limit again), " +
  '/vaporware glitch (the compaction glitch, for 8 seconds). ' +
  'Each project keeps its own theme; a project you never chose one in shows the theme you turned on most recently.'

const STEP = 5

// The main conversation's turns so far, which picks the spinner's words for each turn.
let spinnerTurn = 0

// The session's project, as the themes key their choices (hooks/choice.js).
async function project($: EngineInterface): Promise<string> {
  try {
    return projectKey(await $.session.root())
  } catch {
    return projectKey(await $.session.cwd())
  }
}

// Works out this theme's claim on the session's project from its store, and publishes it where it
// changed. Earthset reads it too.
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
  let earthset: ThemeClaim | null = null

  try {
    earthset = (await $.state.get(EARTHSET_CLAIM)).value ?? null
  } catch {
    earthset = null
  }
  return { [NAME]: (await $.state.get(CLAIM)).value ?? null, earthset }
}

// Whether the session's project shows this theme.
async function shows($: EngineInterface): Promise<boolean> {
  return owner(await claims($)) === NAME
}

async function applyLook($: EngineInterface): Promise<void> {
  const set = await $.theme.set(LOOK)

  $.ui.status(set.isDrawn ? undefined : `vaporware: ${set.reason}`)
}

// Keep even one-shot preview timers cancellable. Check ownership again before each wake-up,
// including if Earthset was loaded later and its original claim went unseen.
type Wake = { cancel: () => void }
const wakes = new Set<Wake>()
let tracking = false
// A tool or subagent may finish after a switch away and back. Drop events spanning an
// ownership change and use only a number for tasks spanning a consent change.
let generation = 0
let consent = 0

function later($: EngineInterface, wait: number, work: () => void): Wake {
  if (!tracking) return { cancel: () => undefined }
  const current = generation
  const timer = $.clock.after(wait, () => {
    wakes.delete(wake)
    void active($, current).then(ok => { if (ok) work() }).catch(() => undefined)
  })
  const wake = {
    cancel() {
      timer.cancel()
      wakes.delete(wake)
    },
  }

  wakes.add(wake)
  return wake
}

async function suspend($: EngineInterface): Promise<void> {
  tracking = false
  generation++
  spinnerTurn = 0
  for (const wake of wakes) wake.cancel()
  taskSweep = jumpSweep = glitchTimer = repaintTimer = resetTimer = minuteTimer = compactCheck = undefined
  await update($, notepad, () => blank)
  await update($, jumps, () => [])
  await update($, glitch, () => null)
  await update($, held, () => false)
  await update($, watch, () => ({ tokens: -1, covered: false }))
  await update($, live, () => 0)
  await update($, pinned, () => -1)
  await update($, limitPinned, () => -1)
  await update($, limits, () => ({ five: -1, week: -1, resets: null }))
  await update($, canvas, () => ({ stage: -1, paints: [] }))
  await update($, minute, () => 0)
}

async function active($: EngineInterface, current = generation): Promise<boolean> {
  if (!tracking || current !== generation) return false
  const visible = await shows($)
  if (!tracking || current !== generation) return false
  if (visible) return true
  await suspend($)
  return false
}

// Run at startup, on a project change and when explicitly selected. Read usage and agents
// only once we know this theme owns the project. Resume timers after a hot reload.
async function decide($: EngineInterface): Promise<void> {
  const now = await claims($)

  if (owner(now) !== NAME) {
    await suspend($)
    return
  }
  tracking = true
  await applyLook($)
  await refresh($)
  await readLimits($)
  const agents = await liveAgents($)

  await changeTasks($, (list, at) => reconcile(list, agents, at))
  await sweepJumpsLater($)
  await watchCompaction($, false)
  await clearGlitchLater($)
  await tickClock($)

  // Earthset may start later and set its own look before seeing this theme's claim.
  if (now.earthset === null) {
    later($, 1500, () => {
      void (async () => {
        if ((await claims($)).earthset !== null) await applyLook($)
      })().catch(() => undefined)
    })
  }
}

// Changes Notepad's list, as it stands now, and wakes again when a line next erases, so a waiting
// task takes its line. Writes only when the list changed: a write redraws the backdrop.
let taskSweep: { cancel: () => void } | undefined

async function changeTasks($: EngineInterface, change: (list: VaporTask[], now: number, labels: boolean) => VaporTask[] = (list) => list): Promise<void> {
  const currentGeneration = generation
  const now = await $.clock.now()
  const before = await read($, notepad)
  if (!tracking || currentGeneration !== generation) return
  let after = change(sweep(before.rows, now), now, before.labels)

  if (JSON.stringify(after) !== JSON.stringify(before.rows)) {
    await update($, notepad, (current) => {
      if (!tracking || currentGeneration !== generation) return current
      after = change(sweep(current.rows, now), now, current.labels)

      return { labels: current.labels, rows: after }
    })
  }
  if (!tracking || currentGeneration !== generation) return
  taskSweep?.cancel()
  taskSweep = undefined
  const at = nextChange(after, now)

  if (at !== null) {
    taskSweep = later($, at - now + 100, () => {
      taskSweep = undefined
      void changeTasks($).catch(() => undefined)
    })
  }
}

// Number each kind independently. Reuse numbers only after the old line has gone.
// Read a description only with consent, never falling back to the command or agent type.
function listTask($: EngineInterface, id: string, shell: boolean, description: () => unknown, jumps = 0): Promise<void> {
  return changeTasks($, (list, now, labels) => {
    const number = 1 + list.reduce((n, t) => t.shell === shell ? Math.max(n, t.number ?? 0) : n, 0)
    const fallback = genericName(shell, number)
    const name = labels ? taskName(description(), fallback) : fallback

    return started(list, { id, name, shell, number, jumps }, now)
  })
}

// A git commit or push: the starfield jumps to light speed, now or once the jumps before it end.
async function jumpNow($: EngineInterface, count = 1): Promise<void> {
  const now = await $.clock.now()

  await update($, jumps, (list) => {
    let queue = pending(list ?? [], now)

    for (let i = 0; i < count; i++) {
      queue = addJump(queue, now)
    }
    return queue
  })
  await sweepJumpsLater($)
}

// The scene draws one jump at a time, so when one ends with another waiting, the list drops the
// one that ended, which draws the next.
let jumpSweep: { cancel: () => void } | undefined

async function sweepJumpsLater($: EngineInterface): Promise<void> {
  jumpSweep?.cancel()
  jumpSweep = undefined
  const now = await $.clock.now()
  const [first, next] = pending(await read($, jumps), now)

  if (first !== undefined && next !== undefined) {
    jumpSweep = later($, first + JUMP.end * 1000 - now + 50, () => {
      jumpSweep = undefined
      void (async () => {
        const at = await $.clock.now()

        await update($, jumps, (list) => pending(list ?? [], at))
        await sweepJumpsLater($)
      })().catch(() => undefined)
    })
  }
}

// The conversation starts compacting: the desktop glitches out, and the next reply's fall is covered.
async function glitchOn($: EngineInterface): Promise<void> {
  const now = await $.clock.now()

  await update($, watch, (w) => ({ ...(w ?? { tokens: -1 }), covered: true }))
  await update($, glitch, (g) => glitchStart(g ?? null, now))
}

// Compaction is done: the glitch clears, and once it has, the desktop drops its copies.
let glitchTimer: { cancel: () => void } | undefined

async function glitchOff($: EngineInterface): Promise<void> {
  const now = await $.clock.now()

  await update($, glitch, (g) => glitchDone(g ?? null, now))
  await update($, watch, (w) => ({ ...(w ?? { tokens: -1 }), covered: true }))
  await clearGlitchLater($)
}

async function clearGlitchLater($: EngineInterface): Promise<void> {
  glitchTimer?.cancel()
  glitchTimer = undefined
  const now = await $.clock.now()
  const g = await read($, glitch)

  if (g === null) {
    return
  }
  if (!glitchShown(g, now)) {
    await update($, glitch, () => null)
    return
  }
  const end = glitchEnd(g)

  if (end !== null) {
    glitchTimer = later($, end - now + 100, () => {
      glitchTimer = undefined
      void update($, glitch, () => null).catch(() => undefined)
    })
  }
}

// A compaction the theme didn't hear (Claude Code compacting by itself, where an organization's
// security default passes the compaction event on past plugins) shows as the context window
// falling sharply between one reply and the next: a short glitch then. Readings outside a reply
// only give the watch its first reading, since just after /compact the app can still hold the
// reading from before it.
async function watchCompaction($: EngineInterface, reply: boolean): Promise<void> {
  const { context } = await $.session.usage()
  const tokens = context.tokens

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
  if (!seen.covered && seen.tokens >= 0 && compacted(seen.tokens, tokens, context.window)) {
    const now = await $.clock.now()

    await update($, glitch, (g) => glitchBurst(g ?? null, now))
    await clearGlitchLater($)
  }
  if (seen.tokens !== tokens || seen.covered) {
    await update($, watch, () => ({ tokens, covered: false }))
  }
}

// Paint's sunset follows the 5-hour limit (or a preview): when its stage changes, Paint repaints,
// now or once the repaint before it ends; the first time, it is painted straight there.
let repaintTimer: { cancel: () => void } | undefined

async function repaint($: EngineInterface): Promise<void> {
  const pin = await read($, limitPinned)
  const stage = stageOf(pin >= 0 ? pin : (await read($, limits)).five)
  const now = await $.clock.now()
  const before = await read($, canvas)
  const after = paintTo(before, stage, now)

  if (JSON.stringify(after) !== JSON.stringify(before)) {
    await update($, canvas, () => after)
  }
  // The scene draws one repaint at a time: when one ends with another waiting, settling the canvas
  // draws the next.
  repaintTimer?.cancel()
  repaintTimer = undefined
  const next = nextRepaint(after, now)

  if (next !== null) {
    repaintTimer = later($, next - now + 50, () => {
      repaintTimer = undefined
      void (async () => {
        const at = await $.clock.now()

        await update($, canvas, (current) => settle(current, at))
        await repaint($)
      })().catch(() => undefined)
    })
  }
}

// Reads the usage limits, as the status line has them, and repaints Paint's sunset if its stage
// changed. When the 5-hour window resets, the limit is all there again: Paint paints a new morning
// then, with no reading needed.
let resetTimer: { cancel: () => void } | undefined

async function readLimits($: EngineInterface): Promise<void> {
  const usage = await $.session.usage()
  const rates = Array.isArray(usage.rateLimits) ? usage.rateLimits : []
  const five = rates.find((l) => l.kind === 'five_hour')
  const week = rates.find((l) => l.kind === 'seven_day')
  const reading: PaintLimits = { five: five?.percentUsed ?? -1, week: week?.percentUsed ?? -1, resets: five?.resetsAt ?? null }

  if (JSON.stringify(await read($, limits)) !== JSON.stringify(reading)) {
    await update($, limits, () => reading)
  }
  await repaint($)
  resetTimer?.cancel()
  resetTimer = undefined
  const resets = reading.resets === null ? NaN : Date.parse(reading.resets)
  const now = await $.clock.now()

  if (resets > now && resets - now < 6 * 60 * 60 * 1000) {
    resetTimer = later($, resets - now + 2000, () => {
      resetTimer = undefined
      void (async () => {
        await update($, limits, (current) => ({ ...(current ?? reading), five: 0, resets: null }))
        await repaint($)
      })().catch(() => undefined)
    })
  }
}

// The time a limit resets, as the person reads a clock.
function clockOf(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  } catch {
    return ''
  }
}

// The tray clock ticks over as each minute turns.
let minuteTimer: { cancel: () => void } | undefined

async function tickClock($: EngineInterface): Promise<void> {
  minuteTimer?.cancel()
  minuteTimer = undefined
  const now = await $.clock.now()
  const at = Math.floor(now / 60_000)

  if ((await read($, minute)) !== at) {
    await update($, minute, () => at)
  }
  minuteTimer = later($, (at + 1) * 60_000 - now + 50, () => {
    minuteTimer = undefined
    void tickClock($).catch(() => undefined)
  })
}

type LiveAgent = { id: string; kind: string; taskStatus: string }

async function liveAgents($: EngineInterface): Promise<LiveAgent[]> {
  return (await $.agent.list()).map((a) => ({ id: a.id, kind: a.kind, taskStatus: a.taskStatus }))
}

// Pretend tasks for /vaporware demo: the session never lists them, so only the demo ends them.
const DEMO = [
  { name: 'Explore auth code', shell: false, ends: 20 },
  { name: 'Run test suite', shell: true, ends: 32 },
  { name: 'Review the diff', shell: false, ends: 44 },
  { name: 'Build the docs', shell: true, ends: 56 },
  { name: 'Check the types', shell: false, ends: 68 },
]

// Puts the bar at a percentage, in its 5 % blocks; writes only when a block would change.
async function setLive($: EngineInterface, percent: number): Promise<void> {
  const next = Math.max(0, Math.min(100, Math.round(percent / STEP) * STEP))

  if ((await read($, live)) !== next) {
    await update($, live, () => next)
  }
}

// The app's own count of what the context window holds, the one /context shows: its used rows.
async function estimate($: EngineInterface): Promise<{ used: number; window: number; hasMessages: boolean }> {
  const { context } = await $.session.usage({ breakdown: 'summary' })
  const rows = (context.breakdown?.categories ?? []).filter((row) => row.kind === 'used')
  const used = rows.reduce((sum, row) => sum + row.tokens, 0)

  return { used, window: context.window, hasMessages: rows.some(row => row.id === 'messages' && row.tokens > 0) }
}

// Reads the context window as the status line has it. `reply` marks a reading at the end of a
// reply, the only kind that may move the bar while a /compact holds it. Before a session's first
// reply the app has no reading: a resumed conversation then shows the app's own count of it, and
// a new one stays empty.
async function refresh($: EngineInterface, reply = false): Promise<void> {
  if (await read($, held)) {
    if (!reply) {
      return
    }
    await update($, held, () => false)
  }
  const { context } = await $.session.usage()

  if (context.percent !== undefined) {
    await setLive($, context.percent)

    return
  }
  // A host without category IDs can wait for the first reply. Never request transcript text.
  const { used, window, hasMessages } = await estimate($)

  if (hasMessages && used > 0 && window > 0) {
    await setLive($, (100 * used) / window)
  }
}

// Whether the window falling from `before` to `after` tokens is a compaction: a fall of at least a
// tenth of the window that leaves at most 60 % of what there was (Earthset's test for the same).
function compacted(before: number, after: number, window: number): boolean {
  return before - after >= 0.1 * (window > 0 ? window : 200_000) && after <= 0.6 * before
}

// Once /compact finishes, the bar empties to the app's own count of the compacted window and holds
// there until the next reply. That count can lag behind too, so this looks again every 3 seconds,
// four looks in all. A /compact that compacts nothing shows no fall, and the bar waits for the next
// reply, as it always has.
let compactCheck: { cancel: () => void } | undefined

async function emptyAfterCompaction($: EngineInterface, before: number, tries = 4): Promise<void> {
  compactCheck?.cancel()
  compactCheck = undefined
  const { used, window } = await estimate($)

  if (used > 0 && window > 0 && compacted(before, used, window)) {
    await setLive($, (100 * used) / window)
    await update($, held, () => true)
  } else if (tries > 1) {
    compactCheck = later($, 3000, () => {
      compactCheck = undefined
      void emptyAfterCompaction($, before, tries - 1)
    })
  }
}

// After /clear, /resume or /branch: a new conversation, which has lost every session value, the
// themes' claims included, and no /compact holds the bar any more. Publish the claim again, show
// the window as it now stands, and set the theme again if the project shows it.
async function recover($: EngineInterface): Promise<void> {
  await suspend($)
  await publish($)
  await decide($)
}

async function summary($: EngineInterface): Promise<string> {
  const pin = await read($, pinned)
  const where = pin >= 0 ? `pinned at ${pin}% (run /vaporware live to follow the context window)` : `following the context window, now about ${await read($, live)}%`
  const who = owner(await claims($))
  const state =
    who === NAME
      ? "this project's theme"
      : who === 'earthset'
        ? "not showing in this project, whose theme is Earthset (run /vaporware on to switch)"
        : 'off in this project (run /vaporware on to turn it on)'

  const paint = statusText(await read($, limits), await read($, limitPinned), clockOf)
  const names = (await read($, notepad)).labels ? 'descriptions on for new tasks this session' : 'numbered labels'

  return `Vaporware is ${state}, its progress bar ${where}. Paint: ${paint}. Notepad: ${names}.`
}

export const register: Register = on => {
  // Everything here waits for the hooks beneath, Earthset's among them, so its claim is published
  // by the time this theme decides which one the project shows.
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    await $.command.register({
      name: 'vaporware',
      description: "Vaporware Desktop theme: make it this project's theme or turn it off, or preview the context bar at a percentage",
      argumentHint: 'off | on | labels on | labels off | live | demo | jump | glitch | limit 0-100 | limit live | 0-100',
    })
    if ((await $.state.get(OLD_TASKS)).value?.length) await $.state.set(OLD_TASKS, [])
    await publish($)
    await decide($)

    return result
  })

  // /clear, /resume and /branch reset every session value to its default, and session.start
  // doesn't run again after them: so set the theme again and show the context window as it now stands.
  on('classic.SessionStart', { source: ['clear', 'resume', 'fork'] }, async ($, e, next) => {
    const result = await next(e)

    await recover($)

    return result
  }).catch(($, e, next) => next(e)) // the theme failing never stops the session starting

  // Where an organization runs Claude Code's security default (Team and Enterprise plans), the hook
  // above is passed on past this theme, but /clear still reaches it as a command: so the same
  // recovery runs as /clear finishes. Where both run, setting the theme twice changes nothing.
  on('command.run', { command: 'clear' }, async ($, e, next) => {
    try {
      return await next(e)
    } finally {
      await recover($)
    }
  }).catch(($, e, next) => next(e)) // the theme failing never stops /clear

  // /compact, typed: as it finishes, the bar empties to match the compacted window instead of
  // waiting for the next reply. A compaction Claude Code starts on its own happens inside a reply,
  // whose end updates the bar anyway.
  on('command.run', { command: 'compact' }, async ($, e, next) => {
    const current = generation
    if (!(await active($, current))) return next(e)
    const before = (await estimate($)).used

    await glitchOn($)
    try {
      return await next(e)
    } finally {
      if (await active($, current)) {
        await glitchOff($)
        await emptyAfterCompaction($, before)
      }
    }
  }).catch(($, e, next) => next(e)) // the theme failing never stops /compact

  // The main conversation compacting, typed or by itself, where the event reaches this theme: the
  // desktop glitches for as long as it takes. A subagent's own compaction, or one computed ahead of
  // time, sets off nothing.
  on('session.compact', async ($, e, next) => {
    const current = generation
    if (e.agentId !== undefined || e.trigger === 'precompute' || !(await active($, current))) {
      return next(e)
    }
    await glitchOn($)
    try {
      return await next(e)
    } finally {
      if (await active($, current)) await glitchOff($)
    }
  }).catch(($, e, next) => next(e)) // the theme failing never stops compaction

  // A client that joins late, or comes back to this session, gets the theme too, where the project
  // shows it.
  on('session.attach', async ($, e, next) => {
    const result = await next(e)

    await publish($)
    await decide($)

    return result
  })

  // A subagent starts, in the background or not: it types itself onto a line of Notepad's list, by
  // number or, by request, description. A finished subagent woken again keeps its id, and gets a line again.
  on('agent.spawn', async ($, e, next) => {
    const current = generation
    const requested = consent
    if (!(await active($, current))) return next(e)
    const result = await next(e)
    if (!(await active($, current))) return result
    const spawned = 'agentId' in result ? result.agentId : undefined
    const id = e.resume?.agentId ?? spawned

    if (typeof id === 'string') {
      await listTask($, id, false, () => requested === consent ? e.description : undefined)
    }

    return result
  }).catch(($, e, next) => next(e)) // the theme failing never stops a subagent

  // A shell command that runs in the background, started so or moved there, gets a line too, by
  // number or description. Stopping a background task checks its line off. A git commit or push that
  // worked sends the starfield to light speed.
  on('tool.call', async ($, e, next) => {
    if (e.tool !== 'Bash' && e.tool !== 'TaskStop') return next(e)
    const current = generation
    const requested = consent
    if (!(await active($, current))) return next(e)
    const result = await next(e)
    if (!(await active($, current))) return result
    const output: unknown = 'result' in result ? result.result : undefined

    // A background id acknowledges the start only. Keep the effect on the running task
    // until its completion notice, even if Bash moved it to the background on its own.
    if (e.tool === 'Bash' && !result.isError && !('deny' in result && result.deny) &&
        typeof output === 'object' && output !== null && !('interrupted' in output && output.interrupted) &&
        !('exitCode' in output && output.exitCode !== 0)) {
      const taskId = 'backgroundTaskId' in output ? output.backgroundTaskId : undefined
      const count = gitLaunches(e.command).length

      if (typeof taskId === 'string' && taskId) {
        await listTask($, taskId, true, () => requested === consent ? e.description : undefined, count)
      } else if (taskId == null && !e.run_in_background && count) {
        await jumpNow($, count)
      }
    }
    if (e.tool === 'TaskStop') {
      const stopped = e.task_id ?? e.shell_id

      if (typeof stopped === 'string') {
        await changeTasks($, (list, now) => ended(list, stopped, now))
      }
    }

    return result
  }).catch(($, e, next) => next(e)) // the theme failing never stops a tool call

  // A background task's finish notice reaches Claude: its line is checked off.
  on('prompt.submit', async ($, e, next) => {
    if (e.origin.kind !== 'task-notification') return next(e)
    const current = generation
    if (!(await active($, current))) return next(e)
    const result = await next(e)

    if (await active($, current)) {
      const notice = taskNotice(e.text)

      if (notice) {
        let count = 0

        await changeTasks($, (list, now) => {
          const task = list.find(t => t.id === notice.id && t.shell && t.done === null)

          count = notice.failed ? 0 : task?.jumps ?? 0
          return ended(list, notice.id, now)
        })
        if (count) {
          await jumpNow($, count)
        }
      }
    }

    return result
  }).catch(($, e, next) => next(e)) // the theme failing never stops a prompt

  // Claude starts on a request in the main conversation: the spinner's words change.
  on('turn.start', async ($, e, next) => {
    const current = generation
    if (!(await active($, current))) return next(e)
    const result = await next(e)

    if (e.agentId === undefined && await active($, current)) {
      spinnerTurn += 1
    }

    return result
  })

  // Earthset can take over while this session is idle. Do not wait for another task to
  // discard descriptions. The event carries the new claim even on a snapshot of older state.
  on('state.set', { plugin: 'earthset', key: 'claim' }, async ($, e, next) => {
    const result = await next(e)

    if (tracking && result.value?.isSet &&
        owner({ [NAME]: (await $.state.get(CLAIM)).value ?? null, earthset: e.value }) !== NAME) {
      await suspend($)
    }
    return result
  }).catch(($, e, next) => next(e))

  // After each request on the main loop (never a subagent's), update the bar if the window changed,
  // and check off subagents the session no longer runs. A subagent's own run ending checks its
  // line off.
  on('turn.complete', async ($, e, next) => {
    const current = generation
    if (!(await active($, current))) return next(e)
    const result = await next(e)
    if (!(await active($, current))) return result
    const agentId = e.agentId
    const live = await liveAgents($)

    if (agentId === undefined) {
      await refresh($, true)
      await readLimits($)
      await watchCompaction($, true)
      await changeTasks($, (list, now) => reconcile(list, live, now))
    } else {
      const info = live.find((a) => a.id === agentId)

      if (!info || info.kind === 'local_agent' || info.taskStatus !== 'running') {
        await changeTasks($, (list, now) => ended(list, agentId, now))
      }
    }

    return result
  })

  on('command.run', { command: 'vaporware' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase().replace(/(\d)%$/, '$1')
    const visible = await active($)

    if (arg === 'off') {
      if (!visible) {
        return { text: `Nothing to turn off: ${await summary($)}` }
      }
      const at = await $.clock.now()

      await $.store.set('projects', remember(await $.store.get('projects'), await project($), false, at))
      await publish($)
      await suspend($)
      await $.theme.clear()

      return { text: 'Vaporware is off in this project, and stays off in its new sessions until you run /vaporware on here. Other projects keep their own themes.' }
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
    if (!visible) return { text: `${await summary($)}\n${HELP}` }
    if (arg === 'labels on') {
      const ownerGeneration = generation
      consent++
      await update($, notepad, current => tracking && generation === ownerGeneration ? { ...current, labels: true } : current)

      return { text: 'Notepad will show descriptions for new tasks this session. They may include sensitive information. Run /vaporware labels off to remove them.' }
    }
    if (arg === 'labels off') {
      consent++
      await update($, notepad, current => ({
        labels: false,
        rows: current.rows.map((task, index) => {
          const demo = task.number === undefined ? DEMO.find((_, i) => task.id === `demo-${i + 1}`) : undefined

          return { ...task, name: demo?.name ?? genericName(task.shell, task.number ?? index + 1) }
        }),
      }))
      await changeTasks($)

      return { text: 'Notepad uses numbered labels. Task descriptions have been removed.' }
    }
    if (arg === 'demo') {
      const ids = DEMO.map((_, i) => `demo-${i + 1}`)

      await changeTasks($, (list, now) => DEMO.reduce((l, task, i) => started(l, { id: ids[i] ?? 'demo', name: task.name, shell: task.shell }, now), list))
      DEMO.forEach((task, i) => {
        later($, task.ends * 1000, () => void changeTasks($, (list, now) => ended(list, ids[i] ?? 'demo', now)).catch(() => undefined))
      })

      return { text: 'Vaporware demo: five pretend tasks type themselves into Notepad, four lines at a time. Every 12 seconds one finishes: its box fills, and a few seconds later its line erases and the waiting task takes it.' }
    }
    const limitArg = arg.match(/^limit\s+(live|\d{1,3})%?$/)

    if (limitArg) {
      const value = limitArg[1] === 'live' ? -1 : Math.min(100, Number(limitArg[1]))

      await update($, limitPinned, () => value)
      await readLimits($)

      return {
        text:
          value < 0
            ? `Vaporware: Paint's sunset follows the 5-hour limit again. ${statusText(await read($, limits), -1, clockOf)}.`
            : `Vaporware: Paint repaints its sunset for ${value}% of the 5-hour limit used. Run /vaporware live to follow the limit again.`,
      }
    }
    if (arg === 'glitch') {
      await glitchOn($)
      later($, 8000, () => void glitchOff($).catch(() => undefined))

      return { text: 'Vaporware: the desktop glitches out for 8 seconds, as it does while the conversation compacts, then clears.' }
    }
    if (arg === 'jump') {
      await jumpNow($)

      return { text: 'Vaporware: the starfield jumps to light speed, as it does for each git commit or push. The stars speed up into streaks, stream past, and ease back to their drift.' }
    }
    // Live again: the progress bar follows the context window, and Paint the 5-hour limit, ending
    // both previews.
    if (arg === 'live') {
      await update($, pinned, () => -1)
      await update($, limitPinned, () => -1)
      await refresh($)
      await readLimits($)

      return { text: await summary($) }
    }
    if (/^\d{1,3}$/.test(arg)) {
      const value = Math.min(100, Number(arg))

      await update($, pinned, () => value)

      return { text: `Vaporware: progress bar pinned at ${value}%. Run /vaporware live to follow the context window again.` }
    }

    return { text: `${await summary($)}\n${HELP}` }
  })

  // The working spinner speaks 90s, but only where the project shows this theme and the line would
  // say nothing of what Claude is doing: the desktop's "Working" and the terminal's playful verb
  // (hooks/spinner.js). A step's own words and any message are left as they are. Reading the
  // claims here draws the line again when either theme's changes.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    const word = (await shows($)) ? vaporWord(e.props, e.surface, spinnerTurn) : null

    return word === null ? next(e) : next({ ...e, props: { ...e.props, word } })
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
    if (!(await shows($))) return next(e)
    const { Svg } = $.ui.resolve(e)
    const pin = await read($, pinned)
    const percent = pin >= 0 ? pin : await read($, live)
    const list = (await read($, notepad)).rows
    const now = await $.clock.now()
    const warps = pending(await read($, jumps), now)
    const painted = await read($, canvas)
    const status = statusText(await read($, limits), await read($, limitPinned), clockOf)
    const glitching = await read($, glitch)
    // Reading the minute redraws the clock as it turns.
    const clockAt = (await read($, minute)) * 60_000
    const time = clockOf(new Date(Math.max(clockAt, now - (now % 60_000))).toISOString())
    const week = (await read($, limits)).week

    return <Svg source={sceneSvg(percent, { now, tasks: list, jumps: warps, canvas: painted, status, glitch: glitching, time, week })} alt={ALT} />
  })
}
