import type { EarthsetActivity } from '../types'

export declare const LIMITS: { lanes: number; rockets: number; stars: number }
export declare function emptyActivity(): EarthsetActivity
export declare function workX(calls: number): number
export declare function prune(act: EarthsetActivity, now: number): EarthsetActivity
export declare function spawnAgent(act: EarthsetActivity, id: string, now: number): EarthsetActivity
export declare function agentToolCall(act: EarthsetActivity, id: string, now: number): EarthsetActivity
export declare function agentEnded(act: EarthsetActivity, id: string, now: number, failed?: boolean): EarthsetActivity
export declare function reconcile(
  act: EarthsetActivity,
  live: readonly { id: string; taskStatus: string }[],
  now: number,
): EarthsetActivity
export declare function addRocket(act: EarthsetActivity, kind: 'commit' | 'push', now: number): EarthsetActivity
export declare function addStar(act: EarthsetActivity, now: number): EarthsetActivity
export declare function setCrew(act: EarthsetActivity, crew: EarthsetActivity['crew']): EarthsetActivity
export declare function gitLaunches(command: unknown): ('commit' | 'push')[]
export declare function fxParts(
  act: EarthsetActivity,
  now: number,
): { css: string; sky: string; earth: string; crew: string; rovers: string }
