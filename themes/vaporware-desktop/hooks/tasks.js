// The tasks Notepad lists: each subagent and each background shell command, numbered by default.
// Descriptions are optional. Notepad has four lines for them under its heading. A task types itself onto a
// free line, `[ ] name`; when it finishes, its box fills, `[x] name`; a few seconds later the
// line erases itself, right to left, and is free again. Tasks past four wait for a free line.
// One typist: a line types only once the line before has, and erases only while no other line
// types or erases, so one cursor moves at a time. Each time is set once and never moves.
// Plain functions of the list and the clock (epoch ms); the hooks module keeps the list, and
// hooks/scene-builder.js draws it from where each line is at the moment of drawing.

export const SLOTS = 4
// Seconds: to type one character, to erase one, and how long a checked-off line stays.
export const PACE = { type: 0.3, erase: 0.15, hold: 5 }
// The most characters of a name a line holds: the paper fits 26, the box takes 4, and two are
// left as a margin.
export const NAME_MAX = 20
// At most this many tasks are kept, waiting ones included; past it, the longest waiting go.
export const KEEP = 128
// A background shell command the session never says ended still goes after this long.
const SHELL_MAX_MS = 3 * 60 * 60 * 1000

const ms = (seconds) => Math.round(seconds * 1000)

// The same character filter runs again at the SVG boundary, including on old session values.
// Keep printable Unicode, but remove control characters, bidi overrides and lone surrogates.
export const plainText = (text) => typeof text === 'string'
  ? text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\ufffe\uffff]/gu, ' ')
  : ''

const clean = (text) => plainText(text).replace(/[<>\\]/g, ' ').replace(/&/g, '+').replace(/\s+/g, ' ').trim()

/** A task's name as a line can hold it: one line of plain text, cut to NAME_MAX with an ellipsis. */
export function taskName(text, fallback = 'task') {
  const name = clean(text) || clean(fallback) || 'task'
  if (name.length <= NAME_MAX) return name

  // Truncate by the scene's UTF-16 width without leaving half of a surrogate pair.
  return plainText(name.slice(0, NAME_MAX - 1)).trimEnd() + '…'
}

export const genericName = (shell, number) => (shell ? 'Command ' : 'Agent ') + number

/** What a task's line says. */
export const lineText = (task) => `[${task.done === null ? ' ' : 'x'}] ${task.name}`

/** When a task's line is typed out in full. */
export const typedAt = (task) => task.at + ms(lineText(task).length * PACE.type)

/** When a finished task's line starts to erase, or null while it runs. */
export function eraseFrom(task) {
  return task.done === null ? null : (task.erase ?? Math.max(task.done, typedAt(task)) + ms(PACE.hold))
}

/** When a finished task's line is erased and its line free, or null while it runs. */
export function erasedAt(task) {
  const from = eraseFrom(task)

  return from === null ? null : from + ms(lineText(task).length * PACE.erase)
}

const onLine = (task) => task.slot >= 0 && task.at !== null

// When the typist is free: once every line has typed and every erase has run.
function typistFree(list, now) {
  return list.filter(onLine).reduce((free, task) => Math.max(free, typedAt(task), erasedAt(task) ?? 0), now)
}

/**
 * The list as it stands at `now`: erased lines gone, tasks that ended while they waited gone,
 * and waiting tasks, longest waiting first, typing onto the lines that are free.
 */
export function sweep(list, now) {
  const kept = list.filter((task) => (onLine(task) ? !(erasedAt(task) !== null && erasedAt(task) <= now) : task.done === null))
  const used = new Set(kept.filter(onLine).map((task) => task.slot))

  for (let i = 0; i < kept.length; i++) {
    const task = kept[i]
    const slot = Array.from({ length: SLOTS }, (_, s) => s).find((s) => !used.has(s))

    if (onLine(task)) {
      continue
    }
    if (slot === undefined) {
      break
    }
    used.add(slot)
    // It types once the typist is free: after the lines placed before it.
    kept[i] = { ...task, slot, at: typistFree(kept, now) }
  }
  return kept
}

/** A task starts: it types itself onto a free line, or waits for one. One line per running task. */
export function started(list, task, now) {
  const swept = sweep(list, now)

  if (swept.some((t) => t.id === task.id && t.done === null)) {
    return swept
  }
  const next = [...swept, { ...task, since: now, slot: -1, at: null, done: null, erase: null }]

  while (next.length > KEEP) {
    const waiting = next.findIndex((t) => !onLine(t))

    if (waiting < 0) {
      break
    }
    next.splice(waiting, 1)
  }
  return sweep(next, now)
}

/** A task ends, however it ended: its box fills, and its line erases itself a little later. */
export function ended(list, id, now) {
  const swept = sweep(list, now)
  const i = swept.findIndex((t) => t.id === id && t.done === null)

  if (i < 0) {
    return swept
  }
  const task = swept[i]
  // A line on screen erases after it is typed and has stood checked a while, once the typist is free.
  const erase = onLine(task) ? Math.max(now + ms(PACE.hold), typedAt(task) + ms(PACE.hold), typistFree(swept.filter((t) => t !== task), now)) : null

  return sweep(
    swept.map((t, k) => (k === i ? { ...t, jumps: 0, done: now, erase } : t)),
    now,
  )
}

/** When the list next changes by itself (a line erased, so a waiting task may take it), or null. */
export function nextChange(list, now) {
  const times = list.filter(onLine).map(erasedAt).filter((at) => at !== null && at > now)

  return times.length === 0 ? null : Math.min(...times)
}

/**
 * Subagents the session no longer lists, or lists as finished, end. Background shell commands
 * aren't in that list: they end when their finish notice arrives, they are stopped, or after
 * SHELL_MAX_MS.
 */
export function reconcile(list, live, now) {
  let next = sweep(list, now)

  for (const task of next) {
    if (task.done !== null || task.id.startsWith('demo-')) {
      continue
    }
    if (task.shell) {
      if (now - task.since > SHELL_MAX_MS) {
        next = ended(next, task.id, now)
      }
      continue
    }
    const info = live.find((agent) => agent.id === task.id)

    if (!info || info.taskStatus === 'completed' || info.taskStatus === 'failed' || info.taskStatus === 'killed') {
      next = ended(next, task.id, now)
    }
  }
  return next
}

/** A background task's finish notice, as Claude receives it: the task's id and how it ended. */
export function taskNotice(text) {
  const notice = String(text ?? '')
  const id = notice.match(/<task-id>\s*([^<\s]+)\s*<\/task-id>/)?.[1]
  const status = notice.match(/<status>\s*([^<\s]+)\s*<\/status>/)?.[1]?.toLowerCase()

  if (!id || !status || status === 'running' || status === 'pending') {
    return null
  }
  return { id, failed: status !== 'completed' }
}
