# Earthset

An animated pixel-art backdrop for the Claude desktop app's Code tab. An astronaut and a small green alien sit side by side on a moon rock and watch the Earth set over the lunar horizon. A spiral galaxy turns almost imperceptibly and stars twinkle slowly. The Earth's height shows how full the session's context window is.

## Readability

- A dark veil over the whole scene keeps white text easy to read.
- The desktop app draws the scene across the whole window, but paints the left sidebar and the right panel solid on top of it. A mod can't make them see-through: theme colors must be six-digit hex, and the glass setting doesn't reach those panels. Instead, the theme paints them in the scene's night-sky color (`#070712`), so they read as more sky rather than a seam.

It is a Claude Code **mod**: a plugin with a hooks module that calls `$.theme.set` and draws the `Backdrop` render site. The terminal and editors draw no backdrop, so there it does nothing visible.

## What the Earth shows

| Context window | Earth |
| --- | --- |
| 0 % | High in the upper right |
| 0–70 % | Sinks steadily |
| 70 % | Its lower edge touches the horizon |
| 70–100 % | Slips behind the ridge |
| 100 % | A thin sliver left |

- It moves only when a request finishes, never on a timer. A subagent finishing doesn't move it.
- It moves in 5 % steps, so the backdrop redraws only when the change would actually show.
- The figure is the one the status line uses (`$.session.usage().context.percent`).
- After `/compact` or `/clear` the figure is unknown until the next reply. Earth then rises to match it.

## Motion

- **Stars:** most stars fade down and back up, in four groups of 5, 7, 9 and 11 seconds.
- **Galaxy:** one full turn every 10 minutes, gliding in a tiny step every 0.1 seconds. Set `GALAXY_TURN` in `tools/build_scenes.py` and `hooks/earth.js` to change it.
- **Repaints:** every change falls on a shared 0.1-second tick, so the scene repaints at most ten times a second.
- **No freezes:** the scene uses no `@media` rule except reduced motion, and no `shape-rendering`. Either one can freeze a desktop backdrop's animation.
- **Reduced motion:** with it turned on in your system settings, the app removes all animation. The scene still draws complete.

## Commands

Type these at the Code tab prompt:

| Command | What it does |
| --- | --- |
| `/earthset` | Shows the current state and the command list |
| `/earthset 85` | Pins Earth at 85 % (or any 0–100) to preview how it looks |
| `/earthset live` | Follows the context window again |
| `/earthset off` | Removes the theme now. It stays off in new sessions until `/earthset on` |
| `/earthset on` | Brings the theme back |

## Installing

```
/plugin install earthset --marketplace CodingZyn/better-claude-themes
```

Answer `y` to add the marketplace, then pick a scope. The theme shows in the desktop app's Code tab from the next session. Only one theme shows at a time, so turn other theme mods off first.

## Switching it off and removing it

1. **For now:** run `/earthset off`. The app's own look comes back right away, and stays until `/earthset on`.
2. **To remove it:** run `/plugin uninstall earthset`, or disable or uninstall it from **Manage plugins** in the desktop app. It changes no settings file, other plugin or project.

## Developing

To try changes from a local copy, start a session with `claude --plugin-dir <path to this folder>`. Rebuild the scene with `python3 tools/build_scenes.py` after editing that file, and run the tests with `claude plugin test <path to this folder>`.

## Files

| Path | What it is |
| --- | --- |
| `.claude-plugin/plugin.json` | Manifest |
| `hooks/hooks.json` | Names the hooks module |
| `hooks/register.tsx` | The mod: theme, Earth tracking, `/earthset` command, Backdrop drawing |
| `hooks/earth.js` | Maps a percentage to the Earth's position and fills the SVG template |
| `hooks/scenes.js` | Generated. The scene's SVG template |
| `hooks/make-colors.js` | The app's color helper, copied unchanged from the mod authoring kit |
| `types/index.d.ts` | The session values the mod keeps (`live`, `pinned`) |
| `tests/earthset.test.tsx` | Tests, run with `claude plugin test <folder>` |
| `tools/build_scenes.py` | Draws the scene. Run `python3 tools/build_scenes.py` after editing it, or add `--preview <dir>` for preview SVGs at 0, 35, 70, 85 and 100 % |

## Credits

The idea of an astronaut on the moon watching Earth, and of a spiral galaxy over a horizon, comes from the MIT-licensed `earthrise` and `galaxy-rise` themes by ClaudeFolio ([claudefoliothemes/claude-code-themes](https://github.com/claudefoliothemes/claude-code-themes)). All artwork here is drawn fresh in code. No files of theirs are copied.
