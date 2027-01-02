# BloodCleaner in your terminal

Build the [Windows CLI](../README.md#quick-start) in `dist/` and install Node.js with `node` on PATH. Build the [MCP server](../README.md#mcp) too if you want to change settings by asking your agent. Keep the checkout in a trusted, stable folder. The adapters use Node's standard library and the local Blood CLI. Hermes also uses its own Python plugin runtime.

From the repository root, preview the notice with sample counts and check the current interval. Neither command scans your files.

```powershell
node integrations/alerts.mjs preview
.\dist\bloodcleaner.exe alerts
```

## Connect a client

**Opt in per client.** These commands print configuration fragments; merge them with your existing settings, keeping other hooks and plugins. Review the paths before trusting them. Only use local sessions: a project path received from a remote host can mean something different locally.

| Client | Print configuration from the repository root | Destination | Settings |
| --- | --- | --- | --- |
| OpenCode v2 terminal | `node integrations/config.mjs opencode` | `~/.config/opencode/cli.json` | `/bloodcleaner` opens a prompt, `/bloodcleaner 12` saves directly, `/bloodcleaner review` shows paths locally |
| Claude Code | `node integrations/config.mjs claude` | `~/.claude/settings.json` | Copy the `integrations/bloodcleaner` directory into `~/.claude/skills/` for `/bloodcleaner` |
| Codex CLI with hooks | `node integrations/config.mjs codex` | `$CODEX_HOME/hooks.json` (default `~/.codex/hooks.json`) | Copy `integrations/bloodcleaner` into `~/.agents/skills/` for `$bloodcleaner` |
| Gemini CLI | `node integrations/config.mjs gemini` | `~/.gemini/settings.json` | Copy `bloodcleaner.toml` from this folder into `~/.gemini/commands/` for `/bloodcleaner` |

The command hooks use quoted executable paths for a Bash-compatible shell. In a PowerShell hook host, prefix the quoted executable with `& `. Approve the hooks in the client if prompted. Remove the added entries and command files to disable them.

The Claude Code, Gemini CLI and Codex settings commands require the MCP connection. The OpenCode terminal and Hermes CLI can read and change the interval directly.

**Hermes CLI:** link the `integrations/hermes` folder as `~/.hermes/plugins/bloodcleaner` (on Windows, a directory junction preserves the path to the shared script). Run `hermes plugins enable bloodcleaner`. Use `/bloodcleaner` or `/bloodcleaner 12`. The plugin returns a local notice on session finalization, such as `/new` or exit, where the client displays it. It skips messaging gateways. Disable with `hermes plugins disable bloodcleaner`.

## Change the interval

For natural-language requests and the Claude, Codex and Gemini commands, connect the [MCP server](../README.md#mcp) as `bloodcleaner`. Allow `alerts` and require explicit approval for `run`. Use the same `BLOODCLEANER_HOME` for the hooks, CLI and MCP. The settings tool cannot enable hooks or start the Windows task.

Ask “Show my BloodCleaner settings” or “Set BloodCleaner computer scans to every 48 hours.” `alerts` accepts `{}` to read or `{"hours":48}` to set a whole number from 1 to 8760. The preference lives in `.bloodcleaner/alert-hours.txt` under the selected home. Changing it uses the time of the last successful computer scan, without resetting the timer.

## What the notice counts

* **Session:** matching paths first seen in the working folder since the start snapshot. Other processes may have created them. Without a complete baseline, matches count under project.
* **Project:** other new matches in the working folder. OpenCode watches busy → idle, Claude and Codex use `Stop`, Gemini uses `AfterAgent`. The folder is checked again at each such event.
* **Computer:** other matches under the configured home (`USERPROFILE` or `HOME` by default). The first completion checks immediately. Later checks are due every 24 hours by default, on the next eligible event across clients. If the working folder is the home itself, the computer interval takes priority. Nothing runs while the clients are closed.

Alerts invoke `scan` only. They inherit [scan limits and Git caveats](../README.md#rules). Counts refer to candidate paths, including whole directories. A visit limit can produce a partial scan. Empty and unchanged sets stay quiet; ignoring the notice dismisses it. Only counts and fixed text go into the notice. Local state in `.bloodcleaner/alerts/` stores timestamps and hashed identifiers, never conversation text or plain file paths. Session snapshots expire after 30 days on a computer check. To reset history, close clients and move that directory aside.

## Review matches locally

OpenCode users can run `/bloodcleaner review`. In any terminal, start in the project you want to check and replace the example path with your checkout:

```powershell
node "D:/path/to/bloodcleaner/integrations/alerts.mjs" review
```

This explicitly rescans the project and home and lists current paths, including older matches. Keep paths private. Review candidates before deciding what to delete. No alert grants permission to run cleanup.

`node integrations/alerts.mjs preview` prints sample counts with a red drop in a color terminal. Client messages default to plain text. Only for hosts that preserve ANSI, set `BLOODCLEANER_COLOR=always` in the client environment to request red. `NO_COLOR=1` takes priority. Some clients strip colors, collapse spaces or truncate notifications.

Run `node --test integrations/alerts.test.mjs` after building both binaries. The tests use disposable home directories.
