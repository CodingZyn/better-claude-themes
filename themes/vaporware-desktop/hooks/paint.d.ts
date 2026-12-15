/** Paint's canvas: the stage it shows (-1 before the first), and the repaints under way or waiting, each to a stage from a moment (epoch ms). */
export type PaintCanvas = { stage: number; paints: { to: number; at: number }[] }
/** The usage limits: the 5-hour and weekly shares used (-1 when unknown), and when the 5-hour one resets (ISO 8601). */
export type PaintLimits = { five: number; week: number; resets: string | null }

/** Seconds: one brushstroke, the sun's dab, and the brush's trips onto the canvas and back. */
export declare const PAINT: { stroke: number; dab: number; trip: number }
/** How long a repaint takes, in seconds. */
export declare const PAINT_SECONDS: number
/** The stage painted while there is no usage-limit reading. */
export declare const NO_READING: number
/** The painting's stage for a share of the 5-hour limit used: 0 (most left) to 10 (used up). */
export declare function stageOf(used: unknown): number
/** The canvas at `now`: repaints that have ended folded into its stage. */
export declare function settle(canvas: PaintCanvas, now: number): PaintCanvas
/** The canvas once it is to show `stage`: painted straight there the first time, else repainted. */
export declare function paintTo(canvas: PaintCanvas, stage: number, now: number): PaintCanvas
/** When the next waiting repaint is to be drawn, or null. */
export declare function nextRepaint(canvas: PaintCanvas, now: number): number | null
/** Where a stage's sun (or moon) is drawn in the canvas `box`. */
export declare function sunAt(box: { x: number; y: number }, stage: number): { x: number; y: number }
/** The canvas as drawn at `now`: the stage on it, and the repaint under way or next. */
export declare function shown(canvas: PaintCanvas, now: number): { base: number; paint: { to: number; at: number } | undefined }
/** A stage's colours. */
export declare function paletteOf(stage: number): Record<string, string>
/** Paint's canvas inside `box`, drawn at `now`. */
export declare function canvasSvg(box: { x: number; y: number; w: number; h: number }, now: number, base: number, paint: { to: number; at: number } | undefined, loop: (period: number, ahead?: number) => string): { body: string; css: string }
/** The brush, resting at `rest` or sweeping the canvas while a repaint is under way. */
export declare function brushSvg(box: { x: number; y: number; w: number; h: number }, rest: { x: number; y: number }, now: number, paint: { to: number; at: number } | undefined): { body: string; css: string }
/** Paint's status bar text. */
export declare function statusText(limits: PaintLimits, pinned: number, clock: (iso: string) => string): string
