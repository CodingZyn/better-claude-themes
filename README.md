# Better Claude Themes

**Claude themes that actually show you stuff.**

How much context is left? Is that job still running? Why is the little green guy waving at you?

[Earthset](#earthset) &nbsp; · &nbsp; [Vaporware Desktop](#vaporware-desktop) &nbsp; · &nbsp; **[Install](#install)**

## Earthset

**Your context window has a horizon.** Earth sinks as your chat fills. When it touches the ridge, you’re at 70%.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="demos/earthset.png">
    <img src="demos/earthset.svg" width="100%" alt="Earth sinks toward the lunar ridge as rovers park, rockets lift off and a little green alien waves.">
  </picture>
</p>

- **White rovers** park while subagents work. **Gold crawlers** track background commands.
- **The lander’s fuel gauge** shows how much of your five-hour allowance is left.
- **Rockets launch** when Claude commits or pushes code.
- **That little wave?** Claude’s waiting for your answer.
- **The spinner** can say “Asking the aliens” while Claude thinks or “Scanning the web from orbit” during a web search.

[Install Earthset](#install) · [Commands](themes/earthset/README.md)

## Vaporware Desktop

**The Copying bar finally means something.** It tracks your context, turning amber at 70% and red at 90%.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="demos/vaporware-desktop.png">
    <img src="demos/vaporware-desktop.svg" width="100%" alt="Paint brushes in a sunset, Notepad checks off tasks and the starfield jumps to light speed on a retro desktop.">
  </picture>
</p>

- **Paint** brushes in a sunset as you use your five-hour allowance. At reset, it paints a new morning.
- **Notepad** types out Claude’s tasks and checks them off as they finish.
- **The battery** shows how much of your weekly allowance is left.
- **Starfield** hits light speed when Claude commits or pushes code.
- **The spinner** can say “Rewinding the tape” while Claude thinks or “Surfing the web at 56k” during a web search.

[Install Vaporware Desktop](#install) · [Commands](themes/vaporware-desktop/README.md)

*These 20-second loops speed up the action and use fictional tasks.*

## Install

Paste either command into a local chat in Claude Desktop’s **Code** tab. Choose **User** if prompted, then start a new session.

**Earthset**

```text
/plugin install earthset --marketplace CodingZyn/better-claude-themes
```

**Vaporware Desktop**

```text
/plugin install vaporware-desktop --marketplace CodingZyn/better-claude-themes
```

Want both? Install them one at a time and pick a favorite for each project.

| Action | Earthset | Vaporware |
| --- | --- | --- |
| Switch on | `/earthset on` | `/vaporware on` |
| Try it | `/earthset demo` | `/vaporware demo` |
| Switch off | `/earthset off` | `/vaporware off` |

<details>
<summary><strong>Installing from a terminal or missing the backdrop?</strong></summary>

Run either command in a shell on the same machine as Claude Desktop.

```sh
claude plugin install earthset --marketplace CodingZyn/better-claude-themes
```

```sh
claude plugin install vaporware-desktop --marketplace CodingZyn/better-claude-themes
```

If your version doesn’t recognize `--marketplace`, run `/plugin marketplace add CodingZyn/better-claude-themes` inside Claude Code, then `/plugin install earthset@better-claude-themes` or `/plugin install vaporware-desktop@better-claude-themes`.

Open a local **Code** session in Claude Desktop to see the scene. The terminal shows themed spinner words. Run `/reload-plugins` if needed. Some gauges need a first reply and an account that reports usage. Check `/plugin` to enable, update or remove a theme. Organization settings can restrict mods. [Claude’s installation guide](https://code.claude.com/docs/en/plugins/install)

</details>

## Privacy

**Sharing your screen?** Notepad uses labels like `Agent 1` by default. Show descriptions for new tasks with `/vaporware labels on`. Switch back to numbers with `/vaporware labels off`. Usage readings stay visible.

<details>
<summary>What the themes read and store</summary>

[Claude Code mods](https://code.claude.com/docs/en/plugins/mods/overview#decide-whether-to-trust-a-mod) run with your permissions. Both themes read session activity, usage and task status. They check Bash commands and results for simple, successful Git commits and pushes. The theme code makes no network requests, runs no commands and saves no command lines.

Task descriptions can include private details. They appear in this session’s backdrop and in session state that other loaded mods can read.

Each theme stores up to 200 project paths and preferences in Claude’s plugin store. The active theme’s `off` command stops task tracking in this session and saves the choice for future sessions here. Turn it off separately in other open sessions.

</details>

## Credits

[MIT](LICENSE). [ClaudeFolio’s themes](https://github.com/claudefoliothemes/claude-code-themes) inspired Earthset’s original artwork. Vaporware Desktop adapts ClaudeFolio’s work and retains [the original notice](themes/vaporware-desktop/LICENSE).
