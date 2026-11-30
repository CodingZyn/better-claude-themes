/** A percentage pinned with `/earthset <0-100>`, or -1 to follow the context window. */
export type EarthsetPin = number

declare module 'claude-code' {
  interface PluginState {
    earthset: {
      /** Context window use after the latest request, snapped to 5 %. */
      live: number
      pinned: EarthsetPin
    }
  }
}
