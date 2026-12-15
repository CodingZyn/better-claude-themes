/** A percentage pinned with `/earthset <0-100>`, or -1 to follow the context window. */
export type EarthsetPin = number

/**
 * One task's rover: a subagent's, or with `shell` a background shell command's. `lane` is -1
 * while it waits for a free lane; `at` is when the task started, in epoch milliseconds.
 */
export type EarthsetRover = {
  id: string
  shell: boolean
  /** Rockets waiting for this shell command's completion notice. */
  launches?: ('commit' | 'push')[]
  at: number
  lane: number
  status: 'running' | 'done' | 'failed'
  /** The rover's latest glide, in viewBox units and epoch milliseconds; null before it enters. */
  move: { from: number; to: number; at: number; dur: number } | null
}

/** What the scene shows of the session besides the context window. */
export type EarthsetActivity = {
  agents: EarthsetRover[]
  rockets: { kind: 'commit' | 'push'; at: number }[]
  stars: { at: number; seed: number }[]
  crew: 'idle' | 'working' | 'waiting'
  /**
   * A supernova for a compaction (epoch ms): when it was asked for, when its shader's timeline
   * starts (a second later), and once known, when compaction finished.
   */
  nova: { at?: number; start: number; done: number | null } | null
  /** How long, in ms, the scene's slow loops have stood still for supernovas so far. */
  paused?: number
}

/**
 * The context window at the last reading, to see a compaction the compaction hook didn't hear:
 * its tokens (-1 before the first reading), and whether the hook already played the supernova
 * for the next fall.
 */
export type EarthsetWatch = { tokens: number; covered: boolean }

declare module 'claude-code' {
  interface PluginState {
    earthset: {
      /** Context window use after the latest request, snapped to 5 %. */
      live: number
      pinned: EarthsetPin
      activity: Shaped<EarthsetActivity>
      watch: EarthsetWatch
      /** The 5-hour usage limit's percentage used, in 5 % steps, at the last reading; -1 before one. */
      fuel: number
      /** A percentage pinned with `/earthset fuel <0-100>`, or -1 to follow the limit. */
      fuelPinned: number
      /** Earth's move to its height, on the scene's clock; null until the session places it. */
      earth: { from: number; to: number; at: number; dur: number } | null
      /**
       * This theme's claim on the session's project: its choice there (null if none) and anywhere,
       * each `on` and when. Vaporware Desktop reads it to agree on which theme the project shows;
       * null before the session publishes one.
       */
      claim: { here: { on: boolean; at: number } | null; global: { on: boolean; at: number } } | null
    }
  }
}
