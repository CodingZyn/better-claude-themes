import type { EarthsetActivity } from '../types'

export declare const LIMITS: { lanes: number; rockets: number; stars: number; tasks: number }
/** The made-up tasks `/earthset demo` shows. */
export declare const DEMO: { agent: string; shell: string }
export declare function emptyActivity(): EarthsetActivity
export declare function prune(act: EarthsetActivity, now: number): EarthsetActivity
export declare function spawnAgent(act: EarthsetActivity, id: string, now: number, shell?: boolean, launches?: ('commit' | 'push')[]): EarthsetActivity
/** A background task's finish notice: its id and whether it failed, or null for any other text. */
export declare function taskNotice(text: unknown): { id: string; failed: boolean } | null
export declare function agentEnded(act: EarthsetActivity, id: string, now: number, failed?: boolean): EarthsetActivity
export declare function reconcile(
  act: EarthsetActivity,
  live: readonly { id: string; taskStatus: string }[],
  now: number,
): EarthsetActivity
export declare function addRocket(act: EarthsetActivity, kind: 'commit' | 'push', now: number): EarthsetActivity
export declare function addStar(act: EarthsetActivity, now: number): EarthsetActivity
/** What the supernova shader needs for a drawing at `now`, or null when there is none to draw. */
export declare function novaClock(act: EarthsetActivity, now: number): { phase: 1 | 2; ago: number; since: number } | null
/** Whether the context window falling from `before` to `after` tokens is a compaction. */
export declare function compacted(before: number, after: number, window: number): boolean
/** How long, in ms, the scene is drawn still before the supernova's shader comes. */
export declare const NOVA_LEAD: number
/** How a drawing at `now` shows the scene around a supernova. */
export declare function novaMode(act: EarthsetActivity, now: number): 'moving' | 'hold' | 'still'
/** How long from `now` until the drawing next changes for the supernova, in ms; null when none. */
export declare function novaNext(act: EarthsetActivity, now: number): number | null
/** The clock for the scene's slow loops: it stands still while a supernova plays. Epoch ms. */
export declare function sceneTime(act: EarthsetActivity, now: number): number
/** How long from `now` until the supernova is over, in ms; null when there is none. */
export declare function novaEndsIn(act: EarthsetActivity, now: number): number | null
/** Compaction starts: the galaxy begins to collapse. */
export declare function novaStart(act: EarthsetActivity, now: number): EarthsetActivity
/** Compaction finishes: the hole bursts once the collapse is complete. */
export declare function novaDone(act: EarthsetActivity, now: number): EarthsetActivity
export declare function setCrew(act: EarthsetActivity, crew: EarthsetActivity['crew']): EarthsetActivity
export declare function gitLaunches(command: unknown): ('commit' | 'push')[]
export declare function fxParts(
  act: EarthsetActivity,
  now: number,
): { css: string; sky: string; earth: string; crew: string; rovers: string }
