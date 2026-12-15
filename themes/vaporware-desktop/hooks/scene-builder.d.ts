import type { PaintCanvas } from './paint.js'
import type { VaporTask } from './tasks.js'

/**
 * The Vaporware Desktop scene as one SVG document, its copy dialog showing `percent` of the context
 * window used, Notepad listing `tasks`, the starfield playing `jumps` (their start times) and Paint
 * painting `canvas` above its `status` bar, every loop, line, jump and stroke drawn where it stands
 * at `now` (epoch ms).
 */
export declare function sceneSvg(
  percent?: number,
  at?: {
    now?: number
    tasks?: readonly VaporTask[]
    jumps?: readonly number[]
    canvas?: PaintCanvas
    status?: string
    glitch?: { at: number; done: number | null; short: boolean } | null
    time?: string
    week?: number
  },
): string
