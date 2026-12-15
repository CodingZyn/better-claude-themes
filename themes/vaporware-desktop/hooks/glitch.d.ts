/** A compaction glitch: when it started, when its compaction was done (null while it runs), and whether it is a short burst. Epoch ms. */
export type Glitch = { at: number; done: number | null; short: boolean }

/** Seconds: the glitch building in, settling, and clearing; a short burst's build and hold. */
export declare const GLITCH: { in: number; settle: number; out: number; burst: number; burstHold: number }
/** A compaction starts: the glitch builds in, unless one is under way already. */
export declare function glitchStart(glitch: Glitch | null, now: number): Glitch
/** The compaction is done: the glitch clears, once it has finished building in. */
export declare function glitchDone(glitch: Glitch | null, now: number): Glitch | null
/** A compaction noticed only afterwards: a short burst, unless a glitch is under way. */
export declare function glitchBurst(glitch: Glitch | null, now: number): Glitch
/** When a glitch is over, or null while its compaction runs. */
export declare function glitchEnd(glitch: Glitch): number | null
/** Whether a glitch is to be drawn at `now`. */
export declare function glitchShown(glitch: Glitch | null, now: number): glitch is Glitch
/** The glitch drawn at `now`: its defs, what goes over the desktop, and its CSS. */
export declare function glitchSvg(glitch: Glitch, now: number, loop: (period: number, ahead?: number) => string, width: number, height: number): { defs: string; over: string; css: string }
/** When the dialog shows, as a delay in seconds from `now`, while compaction runs; null for none. */
export declare function dialogFrom(glitch: Glitch, now: number): number | null
