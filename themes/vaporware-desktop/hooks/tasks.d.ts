/**
 * A task Notepad lists: a subagent or a background shell command. `slot` is its line (0-3), or
 * -1 while it waits for one; `at` is when its line starts typing, null while it waits; `done`
 * is when it ended and `erase` when its line starts to erase, null while it runs; `since` is
 * when it started. Epoch ms.
 */
export type VaporTask = { id: string; name: string; shell: boolean; number?: number; jumps?: number; since: number; slot: number; at: number | null; done: number | null; erase?: number | null }

export declare const SLOTS: number
export declare const KEEP: number
export declare const PACE: { type: number; erase: number; hold: number }
export declare const NAME_MAX: number
export declare function plainText(text: unknown): string
export declare function genericName(shell: boolean, number: number): string
export declare function taskName(text: unknown, fallback?: string): string
export declare function lineText(task: VaporTask): string
export declare function typedAt(task: VaporTask & { at: number }): number
export declare function eraseFrom(task: VaporTask & { at: number }): number | null
export declare function erasedAt(task: VaporTask & { at: number }): number | null
export declare function sweep(list: readonly VaporTask[], now: number): VaporTask[]
export declare function started(list: readonly VaporTask[], task: { id: string; name: string; shell: boolean; number?: number; jumps?: number }, now: number): VaporTask[]
export declare function ended(list: readonly VaporTask[], id: string, now: number): VaporTask[]
export declare function nextChange(list: readonly VaporTask[], now: number): number | null
export declare function reconcile(list: readonly VaporTask[], live: readonly { id: string; taskStatus: string }[], now: number): VaporTask[]
export declare function taskNotice(text: unknown): { id: string; failed: boolean } | null
