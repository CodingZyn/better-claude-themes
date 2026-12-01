# Earthset

An animated pixel-art backdrop for the Claude desktop app's Code tab. An astronaut and a small green alien sit side by side on a moon rock and watch the Earth set over the lunar horizon. A spiral galaxy turns almost imperceptibly and stars twinkle slowly. The Earth's height shows how full the session's context window is.

## Readability

- A dark veil over the whole scene keeps white text easy to read.
- **Messages, kept quiet:** your own sit in a navy bubble with a faint violet edge and softly rounded corners, at 58 %: as see-through as the app keeps one. Over a picture it holds words readable against anything that could lie behind them, and draws its own bubble in place of one too faint for that, which for this navy is anything under 55 %. Claude's replies keep the app's own look. Messages keep the app's own fonts and sizes, and stay real text: selecting, copying and finding work as always.
- **The working spinner speaks space**, but only where it says no more than the kind of step Claude is on. On the desktop, "Thinking" and the fallback "Working" become a space word for the kind of step (thinking "Stargazing" or "Asking the aliens", working "Deploying the rover", answering "Transmitting"), and the plain phrases that only name the kind of step become space phrases that say the same: "Running a command" is "Sending a command to the rover", a subagent "Sending out a rover", the to-do list "Updating the mission checklist" (the full list is in `hooks/spinner.js`). A step that names what it works on ("Creating notes.md"), any other step's own phrase, and the app in another language are left as they are. In the terminal its playful verb changes the same way, while its messages are left alone. The words stay the same through a turn and change from one to the next, and `/earthset off` brings back the app's own.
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
- It glides to its new height rather than jumping: eased in and out, about 4 seconds for a 5 % step and up to 20 seconds for a long move, such as rising after a compaction. A new height mid-glide carries on from where Earth is, and the glide pauses while a supernova plays. As a session opens, Earth is simply put in its place.
- The figure is the one the status line uses (`$.session.usage().context.percent`).
- After `/compact` the app has no new figure until the next reply (for a moment it still shows the one from before), so Earth rises to the app's own estimate of the emptied window (the count `/context` makes) once the supernova settles, and the next reply corrects it. If that estimate hasn't fallen within about 10 seconds, Earth rises with the next reply instead. After `/clear` Earth rises with the next reply.

## What the scene shows of your session

| What happens | What you see |
| --- | --- |
| A subagent starts | A white rover with a blue solar panel rolls in from the left and parks, its green light pulsing. |
| A shell command runs in the background | A gold cargo crawler on treads, with a satellite dish, rolls in and parks. This covers commands started in the background, ones you move there with Ctrl+B, and ones moved there because they ran long. |
| Either finishes, fails or is stopped | Its rover drives off the right edge and is gone. Its light turns white when done, red when it failed or was stopped. A waiting rover takes its lane. |
| More than three are running | At most three rovers are on screen; the rest wait in the lander, whose beacon glows amber. |
| You use your 5-hour usage limit | A fuel gauge along the middle of the lander's gold band: full and green with nothing used, it shrinks and warms through yellow and orange as the limit is used, down to a one-pixel red sliver near the end. It reads the limit after each reply, in 5 % steps, and shows once there is a first reading. |
| A git commit works | A small white rocket with red fins leaves the Earth. |
| A git push works | A longer silver-blue rocket with a cool blue flame and a trail leaves the Earth. |
| You send a message | A slow shooting star crosses the sky. |
| Claude is working | The red light on the astronaut's backpack pulses. |
| Claude asks you a question | The alien turns to you and waves until you answer. |
| The conversation compacts its context window | The galaxy goes supernova. It spirals in over 6 seconds, one slow turn that eases to rest, into a dark hole with a violet ring that waits while compaction runs. When compaction finishes, it bursts in one bright flash and an expanding shock ring, and the galaxy grows back out over about 7 seconds, spinning one turn that starts briskly and brakes evenly to rest over 12 seconds, overshoots a little and settles into its slow turn. The burst builds over seconds rather than in a blink, since the app stops anything that flashes too fast. The supernova is a GPU shader played over the scene (see below), so the scene itself never changes for it. A subagent compacting sets off nothing, nor does a compaction computed ahead of time (a precompute), until it is used; if compaction never reports finishing, the hole bursts after 2 minutes. On Team and Enterprise plans the theme may not hear compaction itself (see below). It still hears `/compact`, so a typed `/compact` plays the full supernova there too; a compaction Claude Code starts on its own plays when the next reply shows the context window fallen, collapse and burst together. |

An agent leaves when the session stops listing it as running. A background shell command leaves when Claude receives its finish notice or it is stopped; one never reported on leaves after three hours.

Every effect glides slowly in small steps on a 0.1-second tick. The backdrop redraws only when something on screen changes: an agent starting or ending, a rocket, a star, or the crew. Each one-shot motion (a rover's drive, a rocket, a star) is drawn from wherever it is at that moment, over what is left of it, and the galaxy starts each drawing at its current angle, so a redraw never sends anything back.

## Motion

- **Stars:** most stars fade down and back up, in four groups of 5, 7, 9 and 11 seconds, each taking its place in the twinkle from the scene's clock, so a redraw never restarts it.
- **Day and night on Earth:** every 8 minutes the sun goes round once. Night creeps in from the lower left along the true day/night line, tilted as if the sun shines from the upper right, with a soft dusk edge; it covers the whole Earth, then draws back off the upper right. City lights fade on as night reaches them and off as day returns. Set `NIGHT_CYCLE` and `NIGHT_TILT` in `tools/build_scenes.py` to change its length and angle.
- **Clouds:** they glide steadily across the Earth, a tiny step every 0.1 seconds, a full lap every 15 minutes (`CLOUD_CYCLE`). Night darkens them too.
- **Galaxy:** one full turn every 10 minutes, gliding in a tiny step every 0.1 seconds. Set `GALAXY_TURN` in `tools/build_scenes.py` and `hooks/earth.js` to change it.
- **Repaints:** every change falls on a shared 0.1-second tick, so the scene repaints at most ten times a second.
- **No freezes:** the scene uses no `@media` rule except reduced motion, and no `shape-rendering`. Either one can freeze a desktop backdrop's animation.
- **Reduced motion:** with it turned on in your system settings, the app removes all animation. The scene still draws complete, without the supernova: each moving part holds where it was when the scene was drawn, night and city lights included.

## The supernova on the GPU

While the context window compacts, the theme wraps the scene in a shader, `hooks/nova.ts`, which the app runs on the graphics card. The shader reads the scene's own picture and redraws the galaxy's patch of sky through a shrink and a swirl, so the galaxy's stars and slow turn carry on inside it; it adds the dark hole, the flash and the shock ring on top. It keeps its own time from the moment it starts, so a redraw while it plays (compaction finishing) changes only its numbers, and the scene under it is handed back unchanged. Once the galaxy has settled the shader draws nothing, and the theme takes it away.

- **A still scene while it plays:** while a shader plays, the app stops playing the scene and shows its own still frame of it, with every animation taken out, and the shader's still copy over that. So:
  - The scene's plain markup holds every moving part where it is at the moment of drawing (the night and dusk, each city light, the clouds, each star group's brightness, the galaxy's angle), and a still copy looks just like the moving scene.
  - The scene is drawn still a second before the shader comes. The app keeps playing that drawing, so its still frame is up to date when the shader takes over; otherwise the frame would show the last drawing it had, from whenever that was.
  - Under the shader the scene has no animation at all, so the app copies it once, at full sharpness.
  - The scene's slow loops (the galaxy's turn, day and night, the clouds, the twinkle) stand still from that second until the app plays the scene again, 2.5 s after the shader goes, and carry on from where they stood. Nothing jumps as the shader comes or goes.

- **Cost:** `claude plugin validate` reports that it runs on any GPU, at 30 frames a second, about 10 ms a frame on a weak GPU, and only while a supernova plays.
- **When it doesn't show:** under reduced motion, on an app that plays no shaders, or after the app has stopped a shader for flashing or running slowly (it then turns shaders off for up to 5 minutes). The scene shows as it is.
- **When the theme doesn't hear compaction:** on Team and Enterprise plans, on machines with managed settings, and with the HIPAA mod on, Claude Code seats its built-in security default (`cc-plugin-sec-default`) in front of every plugin you install. It keeps the organization's hooks and Claude's prompt out of their reach, so it passes the compaction event on past them, and the `/clear` and `/resume` session-start event too. The theme still hears `/compact` as a command, so it plays the supernova around that. For a compaction Claude Code starts on its own, the theme watches the context window: when a reply shows it fallen sharply (by at least a tenth of the window, to 60 % or less of what it was), that was a compaction, and the supernova plays then, without the waiting hole, as compaction is already over. Where the theme hears compaction or `/compact`, that supernova leaves a note that lasts until the next reply, so the fall that reply shows sets off nothing and it never plays twice. (A `/compact` that compacts nothing uses the note up the same way, and the watch carries on from the reply after.) A new model with a bigger window changes the percentage but not the tokens, so it sets off nothing; `/clear`, `/resume` and `/branch` start the watch over. `/earthset nova` plays the full supernova anywhere.

## Commands

Type these at the Code tab prompt:

| Command | What it does |
| --- | --- |
| `/earthset` | Shows the current state and the command list |
| `/earthset nova` | Plays a pretend compaction: the collapse, 10 seconds of dark hole, then the supernova |
| `/earthset demo` | Plays every session effect once: an agent's rover and a shell command's crawler, both rockets, a shooting star, the alien waving, the backpack light, and the rovers driving off after a minute |
| `/earthset 85` | Pins Earth at 85 % (or any 0–100) to preview how it looks |
| `/earthset live` | Follows the context window again |
| `/earthset fuel 80` | Pins the lander's fuel gauge at 80 % (or any 0–100) of the 5-hour limit used, to preview it |
| `/earthset fuel live` | Follows the 5-hour limit again |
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
| `hooks/spinner.js` | The working spinner's space words, and when they may replace the app's own |
| `hooks/activity.js` | The session effects: rovers, rockets, shooting stars and the crew, as plain functions, and the supernova's clock |
| `hooks/nova.ts` | The supernova: a GPU shader the app plays over the scene while the context window compacts |
| `hooks/scenes.js` | Generated. The scene's SVG template |
| `hooks/make-colors.js` | The app's color helper, copied unchanged from the mod authoring kit |
| `types/index.d.ts` | The session values the mod keeps (`live`, `pinned`, `activity`) |
| `tests/earthset.test.tsx`, `tests/activity.test.tsx` | Tests, run with `claude plugin test <folder>` |
| `tools/build_scenes.py` | Draws the scene. Run `python3 tools/build_scenes.py` after editing it, or add `--preview <dir>` for preview SVGs at 0, 35, 70, 85 and 100 % |

## Credits

The idea of an astronaut on the moon watching Earth, and of a spiral galaxy over a horizon, comes from the MIT-licensed `earthrise` and `galaxy-rise` themes by ClaudeFolio ([claudefoliothemes/claude-code-themes](https://github.com/claudefoliothemes/claude-code-themes)). All artwork here is drawn fresh in code. No files of theirs are copied.
