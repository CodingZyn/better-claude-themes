# Better Claude Themes

Animated themes for the Claude Code desktop app's Code tab. Each theme shows how full the session's context window is.

| Theme | What it is | Install |
| --- | --- | --- |
| [Earthset](themes/earthset) | Pixel art: an astronaut and a green alien sit on the moon and watch Earth set behind the horizon as the context window fills, under a slowly turning galaxy. | `/plugin install earthset --marketplace CodingZyn/better-claude-themes` |
| [Vaporwave Desktop](themes/vaporwave-desktop) | A darker, calmer 90s desktop over a vaporwave sunset. Its Copying dialog's progress bar fills with the context window. Modified from ClaudeFolio's theme. | `/plugin install vaporwave-desktop --marketplace CodingZyn/better-claude-themes` |

Run the install line in Claude Code, answer `y` to add the marketplace, then pick a scope. Only one theme shows at a time: turn one off (`/earthset off`, `/vaporwave off`) before turning another on. To remove one, run `/plugin uninstall <theme>` or use **Manage plugins** in the desktop app.

## Editing a theme

Each theme lives in `themes/<name>/`. To try changes, start a session with `claude --plugin-dir themes/<name>`, and run its tests with `claude plugin test themes/<name>`. Each theme's README says how its scene is built. Commit and push when you're happy with it.

## License

MIT (see `LICENSE`). Vaporwave Desktop is modified from [ClaudeFolio's claude-code-themes](https://github.com/claudefoliothemes/claude-code-themes) (MIT), and its own `LICENSE` keeps their copyright notice. Earthset's idea is inspired by their Earthrise and Galaxy Rise themes; its artwork is drawn fresh.
