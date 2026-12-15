# Better Claude Themes

**Claude themes that actually show you stuff.**

Two dark, lightly animated backdrops for **Claude Desktop’s Code tab**. The scene behind your chat shows what’s running, how close you are to your limits, and when Claude needs you.

They’re fun to linger on, but they won’t steal your attention.

**[Live demo](https://codingzyn.github.io/better-claude-themes/)** · **[Install](#install)** · [Earthset](#earthset) · [Vaporware Desktop](#vaporware-desktop) · [Privacy](#privacy)

## Same chat, two themes

**Earthset** (left) and **Vaporware Desktop** (right) show a fictional chat in a recreated Code tab. Click either mockup to zoom in. Click again to zoom out.

<!-- Each summary toggles its own picture. The zero-height image gives the open column more room without adding a second visible copy. -->
<table>
  <tr>
    <td align="center" valign="middle">
      <details name="chat-preview">
        <summary>
          <picture><img src="themes/earthset/.claude-plugin/icon.png" width="18" height="18" align="top" alt="Earthset"></picture><br>
          <picture><img src="demos/earthset-chat.png" width="100%" alt="Sample chat and code over Earthset’s lunar landscape, with the spinner “Charting a course”" title="Toggle Earthset zoom"></picture>
        </summary>
        <picture><img src="demos/earthset-chat.png" width="65535" height="0" alt=""></picture>
      </details>
    </td>
    <td align="center" valign="middle">
      <details name="chat-preview">
        <summary>
          <picture><img src="themes/vaporware-desktop/.claude-plugin/icon.png" width="18" height="18" align="top" alt="Vaporware Desktop"></picture><br>
          <picture><img src="demos/vaporware-desktop-chat.png" width="100%" alt="The same chat and code over Vaporware Desktop’s retro windows, with the spinner “Rewinding the tape”" title="Toggle Vaporware Desktop zoom"></picture>
        </summary>
        <picture><img src="demos/vaporware-desktop-chat.png" width="65535" height="0" alt=""></picture>
      </details>
    </td>
  </tr>
</table>

[Try both themes in your browser](https://codingzyn.github.io/better-claude-themes/). Switch themes, hide the chat, or simulate a Git push at normal speed. You can also [download the offline preview](https://github.com/CodingZyn/better-claude-themes/releases/download/v1.0.0/better-claude-themes.html).

## Earthset

**You’ve got company on the Moon.**

<p align="center">
  <em>Sped-up preview · Slower in Claude</em><br>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="demos/earthset.png">
    <img src="demos/earthset.svg" width="100%" alt="White rovers park, rockets lift off, and a little green alien waves as Earth sinks toward the lunar ridge.">
  </picture>
</p>

- **White rovers** = active subagents
- **Gold crawlers** = background commands
- **Waving alien** = Claude has a question for you
- **Fuel gauge** = remaining 5-hour allowance
- **Rocket launch** = Claude’s Git commit (red fins) or push (blue flame)
- **Sinking Earth** = context used (about 70% at the ridge)
- **Galaxy spiraling inward** = context compaction. A supernova marks the end.
- **Custom spinner text** = “Asking the aliens” or “Scanning the web from orbit”

**[Install Earthset](#install-earthset)** · [Earthset commands](themes/earthset/README.md)

## Vaporware Desktop

**Welcome back to the ’90s.**

<p align="center">
  <em>Sped-up preview · Slower in Claude</em><br>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="demos/vaporware-desktop.png">
    <img src="demos/vaporware-desktop.svg" width="100%" alt="Paint brushes in a sunset, Notepad checks off tasks and the starfield jumps to light speed on a retro desktop.">
  </picture>
</p>

- **Notepad** = subagents and background commands (✓ includes failed or stopped tasks)
- **Sunset in Paint** = 5-hour usage (nightfall means you’ve hit the limit)
- **Battery** = remaining weekly allowance
- **Starfield at light speed** = Claude’s Git commit or push
- **Copying bar** = context used (amber at 70%, red at 90%)
- **Glitching desktop** = context compaction. The scanlines fade when it’s done.
- **Custom spinner text** = “Rewinding the tape” or “Surfing the web at 56k”

**[Install Vaporware Desktop](#install-vaporware-desktop)** · [Vaporware commands](themes/vaporware-desktop/README.md)

*These 20-second previews show the backdrops alone, with fictional tasks. Notepad shows [numbered labels](#privacy) by default.*

<details>
<summary><strong>What are context, compaction, and usage?</strong></summary>

- **Context** is the space Claude has for this chat, files, and tool results.
- **Compaction** is when Claude summarizes earlier messages to make room.
- **Usage** tracks your 5-hour and weekly account limits across chats.

</details>

## Install

Install one or both directly from Claude Desktop. You can skip the ZIP download. **In the terminal**, you’ll see custom spinner text only.

Both themes run with your permissions. They make no network requests and run no commands. [What they read and store](#privacy)

### Install Earthset

In **Claude Desktop → Code**, paste this into a local chat. Choose **User** if asked.

```text
/plugin install earthset --marketplace CodingZyn/better-claude-themes
```

Start a **new session**. If the Moon isn’t visible, run `/earthset on`. Try `/earthset demo` to send out the rovers.

### Install Vaporware Desktop

In **Claude Desktop → Code**, paste this into a local chat. Choose **User** if asked.

```text
/plugin install vaporware-desktop --marketplace CodingZyn/better-claude-themes
```

Start a **new session**. If you don’t see Notepad, run `/vaporware on`. Try `/vaporware demo` for sample tasks.

### Switch or remove a theme

- **Switch** with `/earthset on` or `/vaporware on`. Each project remembers its theme.
- **Turn off** the active theme in this project with `/earthset off` or `/vaporware off`.
- **Uninstall** a theme from `/plugin`.

<details>
<summary><strong>Which theme opens in a new project?</strong></summary>

One theme shows at a time. If you install both and haven’t chosen one yet, Earthset appears first. New projects use the last theme you turned on. Existing choices, including **off**, stick.

</details>

<details>
<summary><strong>Missing the backdrop or a gauge?</strong></summary>

- **No backdrop?** Open a local session in Claude Desktop’s **Code** tab, run `/reload-plugins`, then turn on the theme. Check `/plugin` to make sure it’s enabled. Organization settings can restrict mods.
- **No usage reading?** Send a message first. Some accounts don’t report every limit.
- **Install command not recognized?** Run `/plugin marketplace add CodingZyn/better-claude-themes`, then `/plugin install earthset@better-claude-themes` or `/plugin install vaporware-desktop@better-claude-themes`.

[Claude’s installation guide](https://code.claude.com/docs/en/plugins/install)

</details>

<details>
<summary><strong>Prefer installing from a terminal?</strong></summary>

Run either command in a shell on the same machine as Claude Desktop, then start a new local **Code** session.

```sh
claude plugin install earthset --marketplace CodingZyn/better-claude-themes
```

```sh
claude plugin install vaporware-desktop --marketplace CodingZyn/better-claude-themes
```

</details>

## Privacy

**Sharing your screen?** Notepad uses labels like `Agent 1` by default. Run `/vaporware labels on` to show descriptions for new tasks this session. Switch back with `/vaporware labels off`. Usage readings stay visible.

<details>
<summary>What the themes read and store</summary>

[Claude Code mods](https://code.claude.com/docs/en/plugins/mods/overview#decide-whether-to-trust-a-mod) run with your permissions. Both themes read session activity, usage and task status. They check Bash commands and results for simple, successful Git commits and pushes. Neither theme saves command lines.

Task descriptions can include private details. They appear in this session’s backdrop and in session state that other loaded mods can read.

Each theme stores up to 200 project paths and preferences in Claude’s plugin store. The active theme’s `off` command stops task tracking in this session and saves the choice for future sessions here. Turn it off separately in other open sessions.

</details>

## Credits

[MIT](LICENSE). [ClaudeFolio’s themes](https://github.com/claudefoliothemes/claude-code-themes) inspired Earthset’s original artwork. Vaporware Desktop adapts ClaudeFolio’s work and retains [the original notice](themes/vaporware-desktop/LICENSE).
