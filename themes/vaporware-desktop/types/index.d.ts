/** A percentage pinned with `/vaporware <0-100>`, or -1 to follow the context window. */
export type VaporwarePin = number

/**
 * A task Notepad lists: a subagent or a background shell command. `slot` is its line (0-3), or
 * -1 while it waits for one; `at` is when its line starts typing, null while it waits; `done`
 * is when it ended and `erase` when its line starts to erase, null while it runs; `since` is
 * when it started. Epoch ms.
 */
export type VaporwareTask = { id: string; name: string; shell: boolean; number?: number; jumps?: number; since: number; slot: number; at: number | null; done: number | null; erase?: number | null }

declare module 'claude-code' {
  interface PluginState {
    'vaporware-desktop': {
      /** Context window use after the latest request, snapped to 5 %. */
      live: number
      pinned: VaporwarePin
      /** True from a /compact that emptied the bar until the next reply, the only reading that may move it then. */
      held: boolean
      /**
       * This theme's claim on the session's project: its choice there (null if none) and anywhere,
       * each `on` and when. Earthset reads it to agree on which theme the project shows; null before
       * the session publishes one.
       */
      claim: { here: { on: boolean; at: number } | null; global: { on: boolean; at: number } } | null
      /** Legacy task rows, discarded on upgrade. */
      tasks: VaporwareTask[]
      /** Session-only consent and rows change together so an opt-out discards descriptions. */
      notepad: { labels: boolean; rows: VaporwareTask[] }
      /** When the starfield's jumps to light speed start, epoch ms, one per git commit or push. */
      jumps: number[]
      /** The usage limits at the last reading: the 5-hour and weekly shares used (-1 when unknown), and when the 5-hour one resets. */
      limits: { five: number; week: number; resets: string | null }
      /** A share of the 5-hour limit pinned with `/vaporware limit <0-100>` to preview Paint's sunset, or -1 to follow the limit. */
      limitPinned: number
      /** Paint's canvas: the stage painted (-1 before the first) and the repaints under way or waiting. */
      canvas: { stage: number; paints: { to: number; at: number }[] }
      /** The compaction glitch under way: when it started, when compaction was done (null while it runs), and whether it is a short burst. */
      glitch: { at: number; done: number | null; short: boolean } | null
      /** The context window's tokens at the last reading (-1 before one), and whether a compaction hook already glitched for the next fall. */
      watch: { tokens: number; covered: boolean }
      /** The tray clock's minute (minutes since 1970), written as each minute turns. */
      minute: number
    }
  }
}
