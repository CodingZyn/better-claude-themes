/** A theme turned on or off, and when (epoch milliseconds). */
export type ThemeChoice = { on: boolean; at: number }
/** A theme's claim on the session's project: its choice there, if any, and its choice anywhere. */
export type ThemeClaim = { here: ThemeChoice | null; global: ThemeChoice }

/** The project a session belongs to: its root, less the folder of a desktop app worktree. */
export declare function projectKey(root: string): string
/** A theme's claim on a project, from what its store holds. */
export declare function claimOf(stored: { projects: unknown; isOn: unknown; onAt: unknown }, key: string): ThemeClaim
/** The projects a theme remembers, with this one's choice set and the oldest dropped. */
export declare function remember(projects: unknown, key: string, on: boolean, at: number): Record<string, ThemeChoice>
/** The name of the theme the project shows, from each theme's claim, or null for none. */
export declare function owner(claims: Record<string, ThemeClaim | null>): string | null
