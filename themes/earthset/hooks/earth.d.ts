/** Earth moves in steps of this many percent. */
export declare const STEP: number
/** Rounds a context percentage to the nearest step, held to 0..100. */
export declare function snapPercent(percent: number): number
/** The Earth's centre height in the scene for a context percentage. */
export declare function earthY(percent: number): number
import type { EarthsetActivity } from '../types'

/** Where the night lies on each pixel row (0..1) when the sun has moved `deg` degrees round. */
export declare function nightSpan(deg: number): [number, number]
/** The clouds' drift CSS for a drawing at `nowMs`. */
export declare function cloudCss(nowMs: number): string
/** The day/night cycle's CSS for a drawing at `nowMs`. */
export declare function nightCss(nowMs: number): string
/** The scene's SVG document for a context percentage, the clock and the session's live effects. */
/** Where the night, dusk, each city light and the clouds start a drawing at `nowMs`. */
export declare function restState(nowMs: number): { night: string; dusk: string; lights: number[]; clouds: number }
/** Each star group's twinkle at `sceneMs`: where it starts in its period, and its brightness there. */
export declare function twinkle(sceneMs: number): { period: number; at: number; level: number }[]
/** CSS with every animation and transition taken out, as the app's still frame shows it. */
export declare function stillCss(css: string): string
export declare function sceneSvg(percent: number, nowMs: number, activity?: EarthsetActivity, mode?: 'moving' | 'hold' | 'still'): string
