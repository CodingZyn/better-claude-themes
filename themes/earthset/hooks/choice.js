// Which theme a project shows, when more than one of these themes is installed (Earthset and
// Vaporware Desktop keep the same copy of this file). Each theme keeps, in its own store, the
// projects you turned it on or off in and when, and when you last turned it on anywhere. It
// publishes that for the session's project as its `claim` session value, and each theme reads the
// others' claims, so they agree on one:
//
// - In a project where you've turned one of them on or off, the latest of those commands decides:
//   the theme it turned on shows, or after an off, none does.
// - In a project where you never have, the theme you turned on most recently anywhere shows.
// - A tie (themes never turned on since this was added) goes to the name first in A-Z order.

// The most projects a theme remembers; past it, the ones it heard of longest ago are forgotten.
const KEEP = 200

const isChoice = (value) => value !== null && typeof value === 'object' && typeof value.on === 'boolean' && typeof value.at === 'number'
const isClaim = (claim) => claim !== null && typeof claim === 'object' && (claim.here === null || isChoice(claim.here)) && isChoice(claim.global)
const asMap = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {})

/** The project a session belongs to: its root, less the folder of a desktop app worktree. */
export function projectKey(root) {
  const trimmed = String(root).replace(/\/+$/, '')

  return trimmed.replace(/\/\.claude\/worktrees\/[^/]+$/, '') || '/'
}

/** A theme's claim on a project, from what its store holds. */
export function claimOf(stored, key) {
  const projects = asMap(stored.projects)
  const here = Object.hasOwn(projects, key) && isChoice(projects[key]) ? { on: projects[key].on, at: projects[key].at } : null

  return { here, global: { on: stored.isOn !== false, at: typeof stored.onAt === 'number' ? stored.onAt : 0 } }
}

/** The projects a theme remembers, with this one's choice set and the oldest past KEEP dropped. */
export function remember(projects, key, on, at) {
  const others = Object.entries(asMap(projects)).filter(([name, choice]) => name !== key && isChoice(choice))

  others.sort((a, b) => b[1].at - a[1].at)

  return Object.fromEntries([[key, { on, at }], ...others.slice(0, KEEP - 1)])
}

const later = (a, b) => b === null || a.at > b.at || (a.at === b.at && a.name < b.name)

/** The name of the theme the project shows, from each theme's claim (null where it has none), or null for none. */
export function owner(claims) {
  let here = null
  let global = null

  for (const [name, claim] of Object.entries(claims)) {
    if (!isClaim(claim)) {
      continue
    }
    if (claim.here !== null && later({ name, ...claim.here }, here)) {
      here = { name, ...claim.here }
    }
    if (claim.global.on && later({ name, ...claim.global }, global)) {
      global = { name, ...claim.global }
    }
  }
  if (here !== null) {
    return here.on ? here.name : null
  }
  return global === null ? null : global.name
}
