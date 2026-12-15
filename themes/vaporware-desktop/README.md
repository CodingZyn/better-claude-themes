# Vaporware Desktop

**Welcome back to the ’90s.** Your context window is a Copying bar, your usage limit is a sunset and your task list lives in Notepad.

[Watch the loop](https://github.com/CodingZyn/better-claude-themes#vaporware-desktop) · [Privacy](https://github.com/CodingZyn/better-claude-themes#privacy)

## Boot it up

Install in a local Claude Desktop **Code** session, then open a new session.

```text
/plugin install vaporware-desktop --marketplace CodingZyn/better-claude-themes
```

Run `/vaporware on` to choose it for this project. Try `/vaporware demo` to watch five fictional tasks type themselves into Notepad.

## Read the desktop

- **Copying** fills one block for every 5% of context used. It turns amber at 70% and red at 90%.
- **Paint** adds a little more dusk as you use your five-hour allowance. At reset the brush gets to work on a new morning.
- **Notepad** shows four tasks at a time. The count includes jobs waiting for a line. A check means the task ended, including failures and stops.
- **The tray battery** tracks your weekly allowance. An empty outline means no reading yet. Red stripes mean you’ve used it up.
- **Starfield** takes off when Claude commits or pushes code in Bash.
- **The desktop glitches** during [context compaction](https://code.claude.com/docs/en/how-claude-code-works#the-context-window) as Claude summarizes the conversation to free up space. Scanlines roll past the “Compacting conversation” dialog, then fade away.

## Commands

| Command | Effect |
| --- | --- |
| `/vaporware labels on` | Show descriptions for new tasks in this session |
| `/vaporware labels off` | Restore numbered labels for current and future tasks |
| `/vaporware jump` | Preview the Git starfield effect |
| `/vaporware glitch` | Preview the compaction effect |
| `/vaporware 85` | Preview 85% context use |
| `/vaporware limit 85` | Preview 85% of the five-hour allowance used |
| `/vaporware live` | Resume both live readings |
| `/vaporware off` | Restore the default look here |

Notepad uses numbered labels by default. Descriptions can include private information. Turn them off before sharing your screen. Use `/vaporware` for help.

[Back to both themes](https://github.com/CodingZyn/better-claude-themes) · [MIT and ClaudeFolio attribution](LICENSE)
