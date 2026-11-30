/** A percentage pinned with `/vaporwave <0-100>`, or -1 to follow the context window. */
export type VaporwavePin = number

declare module 'claude-code' {
  interface PluginState {
    'vaporwave-desktop': {
      /** Context window use after the latest request, snapped to 5 %. */
      live: number
      pinned: VaporwavePin
    }
  }
}
