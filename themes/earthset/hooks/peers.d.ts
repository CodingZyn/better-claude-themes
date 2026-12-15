// Vaporware Desktop's session value this theme reads, to agree with it on which theme a project
// shows (hooks/choice.js). Vaporware Desktop owns and declares it; this copy only types the read.
declare module 'claude-code' {
  interface PluginState {
    'vaporware-desktop': {
      claim: { here: { on: boolean; at: number } | null; global: { on: boolean; at: number } } | null
    }
  }
}

export {}
