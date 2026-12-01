/** A percentage pinned with `/earthset <0-100>`, or -1 to follow the context window. */
export type EarthsetPin = number

/** One subagent's rover: `lane` -1 while it waits for a free lane; `bg` for a background agent. */
export type EarthsetRover = {
  id: string
  bg: boolean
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
}

declare module 'claude-code' {
  interface PluginState {
    earthset: {
      /** Context window use after the latest request, snapped to 5 %. */
      live: number
      pinned: EarthsetPin
      activity: Shaped<EarthsetActivity>
    }
  }
}
