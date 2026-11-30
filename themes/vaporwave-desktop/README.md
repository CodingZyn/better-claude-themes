# Vaporwave Desktop (darker, calmer)

An animated backdrop for the Claude desktop app's Code tab. It shows a 90s computer desktop over a vaporwave sunset: a striped sun, palms and a neon grid. On the desktop, a Paint window doodles, Notepad types a to-do list, and a Starfield screensaver flies. The Copying dialog's progress bar shows how full the session's context window is.

This is a modified copy of [ClaudeFolio's Vaporwave Desktop](https://github.com/claudefoliothemes/claude-code-themes) (MIT). The changes:

- **Darker:** a dimmer sky and sun, darker window greys and paper, a dark veil over the whole scene, and deeper purple panels, so white chat text reads easily.
- **Calmer:** the neon grid and the starfield glide slowly and smoothly instead of swapping frames, which looked jittery. Each grid line rolls from the horizon to the bottom edge, one line spacing every 6 seconds. Each star flies out from the centre in 24 seconds. Both update ten times a second in steps of a pixel or less. The mouse pointer rests by Cancel. Notepad types four times slower, the Paint doodle redraws over 32 seconds, and the paper hops every 4 seconds. The `SLOW` constant at the top of `hooks/scene-builder.js` sets the typing pace; 1 is the original.
- **Context window gauge:** the Copying dialog reads "Context window N% full", and its bar fills one block per 5 % used. It turns amber from 70 % and red from 90 %. It updates after each request, not on a timer.

## Installing

```
/plugin install vaporwave-desktop --marketplace CodingZyn/better-claude-themes
```

Answer `y` to add the marketplace, then pick a scope. To remove it, run `/plugin uninstall vaporwave-desktop`, or use **Manage plugins** in the desktop app.

## Commands

| Command | What it does |
| --- | --- |
| `/vaporwave` | Shows the current state and the command list |
| `/vaporwave 85` | Pins the bar at 85 % (or any 0–100) to preview it |
| `/vaporwave live` | Follows the context window again |
| `/vaporwave off` | Removes the theme now. It stays off in new sessions until `/vaporwave on` |
| `/vaporwave on` | Brings the theme back |

Only one theme shows at a time. Turn any other theme off first, for example with `/earthset off`.

## Editing

The scene is built by `hooks/scene-builder.js` each time the backdrop draws, so there is no build step: edit that file and the mod reloads. `hooks/lib.js` holds ClaudeFolio's shared helpers. Run the tests with `claude plugin test <folder>`.

## License

MIT. ClaudeFolio's copyright notice and the modification notice are in `LICENSE`.
