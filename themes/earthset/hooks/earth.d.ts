/** Earth moves in steps of this many percent. */
export declare const STEP: number
/** Rounds a context percentage to the nearest step, held to 0..100. */
export declare function snapPercent(percent: number): number
/** The Earth's centre height in the scene for a context percentage. */
export declare function earthY(percent: number): number
import type { EarthsetActivity } from '../types'

/** The scene's SVG document for a context percentage, the clock and the session's live effects. */
export declare function sceneSvg(percent: number, nowMs: number, activity?: EarthsetActivity): string
