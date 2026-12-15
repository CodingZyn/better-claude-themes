/** A jump to light speed, in seconds: the build-up, the time at full speed, the easing down, and the whole jump. */
export declare const JUMP: { up: number; cruise: number; down: number; end: number }
/** Which git commands a shell command runs, if any: a commit, a push, or both. */
export declare function gitLaunches(command: unknown): ('commit' | 'push')[]
/** The jumps still to draw at `now` (their start times, epoch ms): those under way or waiting. */
export declare function pending(jumps: readonly number[], now: number): number[]
/** A commit or push: a jump starts now, or once the jumps before it have ended. */
export declare function addJump(jumps: readonly number[], now: number): number[]
/** How fast a jump is going `t` seconds in, from 0 (the stars' own drift) to 1 (full speed). */
export declare function speedAt(t: number): number
/** How far the stars' lines have stretched `t` seconds into a jump, from 0 to 1. */
export declare function stretchAt(t: number): number
/** A star's path through a jump, as keyframes, from `base` seconds into its trip of `trip` seconds. */
export declare function warpFrames(base: number, trip: number, at: (g: number) => { r: number; s: number; o: number }): string
/** The jump's keyframes shared by every star. */
export declare const JUMP_CSS: string
/** The jump to draw at `now`: the one under way, or else the next to start. */
export declare function current(jumps: readonly number[], now: number): number | undefined
/** The rules that play the jump starting at `at`, drawn at `now`. */
export declare function jumpRules(at: number, now: number): string
/** The tunnel's lines for the jump starting at `at`, drawn at `now`. */
export declare function tunnel(at: number, now: number, rnd: () => number): string
