![Blood Cleaner — Clear agent logs and caches.](assets/cover-1bit.png)

<p align="center">
  <strong>Review the files your coding agent leaves behind.</strong><br>
  Windows CLI and MCP server written in <a href="https://github.com/anomalyco/blood">Blood</a>. Local scans require no API key.
</p>

<p align="center">
  <a href="https://github.com/ygorxwzs-ui/bloodcleaner/releases/download/v0.1.0-beta.1/bloodcleaner-windows-x64.zip"><img src="assets/download.svg" width="266" height="44" alt="Download for Windows x64 (ZIP)"></a><br>
  <a href="https://github.com/ygorxwzs-ui/bloodcleaner/releases/tag/v0.1.0-beta.1">v0.1.0-beta.1 · Release notes and SHA-256 checksums</a>
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> &ensp;
  <a href="#agent-alerts">Agent alerts</a> &ensp;
  <a href="#cli">CLI</a> &ensp;
  <a href="#mcp">MCP</a> &ensp;
  <a href="#rules">Rules</a> &ensp;
  <a href="#recovery">Recovery</a> &ensp;
  <a href="#schedule">Schedule</a> &ensp;
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/ygorxwzs0"><img src="assets/support/buy-me-a-coffee.svg" width="156" height="44" alt="Buy Me a Coffee"></a> &nbsp;
  <a href="https://github.com/sponsors/ygorxwzs-ui"><img src="assets/support/github-sponsors.svg" width="156" height="44" alt="GitHub Sponsors"></a>
</p>

## <img src="assets/icons/square-terminal.svg" width="32" height="24" alt="">Quick start

> [!CAUTION]
> **Start with `scan`.** With no arguments, the CLI displays help. `run` moves every match and permanently deletes up to **10** stored items by default, including files it may have just moved. Deletion bypasses the Recycle Bin.

**Windows x64:** [Download the ZIP](https://github.com/ygorxwzs-ui/bloodcleaner/releases/download/v0.1.0-beta.1/bloodcleaner-windows-x64.zip), extract it into a new folder and open PowerShell in the folder containing `dist`. No installer or Blood compiler is needed. Keep Git on `PATH` so BloodCleaner can check tracked files.

```powershell
.\dist\bloodcleaner.exe help
```

Use `bloodcleaner.exe` in the terminal. `bloodcleaner-mcp.exe` is optional and runs through an [MCP client](#mcp). Neither opens a desktop window. If Windows reports a missing `VCRUNTIME140.dll`, install Microsoft's [Visual C++ Redistributable for x64](https://aka.ms/vs/17/release/vc_redist.x64.exe).

<details>
<summary><strong>Build from source instead</strong></summary>

Use PowerShell with [Blood 0.0.30](https://github.com/anomalyco/blood/tree/v0.0.30), its native Clang/LLVM toolchain and Git on `PATH`.

```powershell
$repo = 'ygorxwzs-ui/bloodcleaner'
git clone "https://github.com/$repo.git"
cd bloodcleaner
New-Item -ItemType Directory -Force dist | Out-Null

blood build bloodcleaner.main -o dist\bloodcleaner.exe
```

</details>

### Try a read-only scan

Create two files in a fresh test folder. Both should stay in place.

```powershell
$name = [IO.Path]::GetRandomFileName()
$demo = Join-Path $env:TEMP $name
$dir = Join-Path $demo Downloads
New-Item -ItemType Directory $dir `
  -ErrorAction Stop | Out-Null
Set-Content "$dir\draft.tmp" "sample"
Set-Content "$dir\notes.md" "keep"

.\dist\bloodcleaner.exe scan --home $demo
```

Look for `candidates=1`. The `[temp]` entry points to `draft.tmp`. `notes.md` stays out of the list.

To preview your configured home directory, omit `--home`. The output includes local paths. Redact them before sharing.

```powershell
.\dist\bloodcleaner.exe scan --limit 100
```

**Before you clean up:** [exclude files you want to keep](#protect-a-path), then scan again. `run --purge 0` still moves every match into the [store](#recovery).

## Agent alerts

[Connect your terminal](integrations/README.md) to see new matches after a task. The notice shows counts only. Ignoring it leaves your files in place.

![Sample BloodCleaner notice with a red pixel drop and 23 matches: 3 from the session, 8 from the project and 12 elsewhere in the home folder.](assets/agent-alert.png)

The optional hooks require Node.js. Open `/bloodcleaner` in OpenCode, Claude Code, Gemini CLI or Hermes CLI. Use `$bloodcleaner` in Codex. Hermes reports at session close. Colors depend on the client.

| Scope | What counts as new |
| :--- | :--- |
| Session | Matches absent from the first scan of the working folder. Other processes may have created them. |
| Project | Other newly reported matches in the working folder. |
| Computer | Matches elsewhere in your configured home folder. Checked on first use, then every **24 hours** during use. |

<details>
<summary><strong>Change the computer scan interval</strong></summary>

With [MCP](#mcp) connected, ask **“Set BloodCleaner computer scans to every 48 hours.”** You can also read or change the setting directly:

```powershell
.\dist\bloodcleaner.exe alerts
.\dist\bloodcleaner.exe alerts --hours 48
```

The interval applies across clients using the same home. It won't start a background process or change the [Windows cleanup task](#schedule).

</details>

## <img src="assets/icons/terminal.svg" width="32" height="24" alt="">CLI

| Command | Effect |
| :--- | :--- |
| `scan` | Preview matches. `--limit N` controls how many paths you see (default **50**). |
| `status` | Inspect the store: item count, recorded bytes and oldest collection date. |
| `alerts` | Show [agent alert settings](#agent-alerts). `--hours N` changes the computer check interval (1–8760 whole hours). |
| `run` | **Move** all matches, then **delete** up to 10 stored items. Set `--purge N` to change the count. |
| `run -p 0` | Same as `run --purge 0`. Move all matches and keep every stored item. |
| `schedule` | Register a recurring [Windows task](#schedule). |
| `unschedule` | Remove the task. Stored files stay in place. |
| `help` | Print command syntax and options. |

**The purge limit only controls deletion.** With an empty store, three matches and `--purge 2`, all three move and one remains. A later run can purge that last entry even if the scan finds nothing new.

<details>
<summary><strong>Paths, aliases and report fields</strong></summary>

- `scan`, `run` and `status` resolve the root in this order: `--home PATH`, `BLOODCLEANER_HOME`, `USERPROFILE`, `HOME`. Each root has its own `.bloodcleaner` directory.
- `dry-run` aliases `scan`. `-p` means `--purge`; `-q` means `--quiet`. Use `help`, `-h` or `--help` for usage. Options such as `--home` require an explicit command. Update older scripts that relied on implicit cleanup.
- `--quiet` suppresses the summary when nothing moves or gets purged. Check `failed` and `audit.log` for collection errors. `run` can exit successfully with failed moves.
- The walker visits up to 60,000 entries. `truncated=true` signals the visit cap. The depth limit of 16 and unreadable directories can also prevent a complete scan without setting that flag.
- `--limit` only shortens the preview. A subsequent `run` scans again and processes all matches it finds. `skipped_tracked` counts candidates skipped because of the Git check.

</details>

## <img src="assets/icons/list-filter.svg" width="32" height="24" alt="">Rules

BloodCleaner matches names, so a `.bak` file can be a valuable backup and a `.crdownload` can still be downloading. Review the paths before moving anything.

| Category | Examples |
| :--- | :--- |
| `temp` | `draft.tmp`, `report.bak`, `photo - Copy.jpg`, `download.part` |
| `cache` | `__pycache__`, `.next`, `.gradle`, `*.pyc`, `*.tsbuildinfo` |
| `cache` · build output | `dist`, `build`, `target`, `out`, `coverage` only beside a recognized manifest such as `package.json` or `Cargo.toml` |
| `agent` | `.playwright-mcp`, `.aider.chat.history.md`, `claude-debug.log`, `mcp-debug-*` |

### Protect a path

Create `.bloodcleaner/whitelist.txt` under the selected root. Add one path per line, using either slash style. Lines beginning with `#` are comments.

```text
# Keep a project and a backup
Projects/portfolio
Downloads/report.bak
```

**Protect the entire directory if its name matches a rule.** BloodCleaner moves a matching directory as one item, without checking each file inside. For example, protect `.gradle` to keep the configuration inside it. Scan again to verify your exclusions.

<details>
<summary><strong>Git checks, skipped folders and exact patterns</strong></summary>

The scanner skips entries marked hidden by the filesystem and folders such as `.git`, `.bloodcleaner`, `node_modules`, `OneDrive*`, `AppData`, `.ssh`, `.config`, `.codex` and `.claude`. Desktop and Downloads are in scope by default.

Inside a detected repository, BloodCleaner checks `git ls-files -- <path>` **before adding a match to the candidate list**. A tracked file or a directory containing tracked files is skipped when Git lists it. `run` finishes scanning before moving anything. Untracked and ignored files can still match. Nested repositories and Git errors can leave files unprotected.

An exclusion can be an absolute path, a path relative to the root or a project key. The key is the first directory under the root, or `home` for direct matches. Exclusions affect future scans. They do not protect entries already in the store from purging.

See [the matching rules](rules.blood) for all names and manifests, [the walker](engine.blood) for traversal and [the tests](rules_tests.blood) for examples of names that must stay, including `temp_dir.py`.

</details>

## <img src="assets/icons/archive.svg" width="32" height="24" alt="">Recovery

Here’s what `run --purge 0` does in the [test folder](#try-a-read-only-scan). `notes.md` stays in place. BloodCleaner moves `draft.tmp` into `payload/` and records its original path in `meta.txt`.

![Downloads/draft.tmp moves to the payload folder of entry 0001. The store keeps its metadata alongside the payload.](assets/collection.svg)

```text
.bloodcleaner/
├── whitelist.txt
├── audit.log
└── store/
    └── YYYY-MM-DD/         UTC date
        └── Downloads/      project key
            └── 0001/       entry
                ├── meta.txt
                └── payload/
                    └── draft.tmp
```

### Restore a file before the next purge

1. Pause cleanup. If you enabled the task, run `.\dist\bloodcleaner.exe unschedule` and verify it stopped.
2. Find the entry in `store/`. Read `path=` in `meta.txt` and check whether the original path is already occupied.
3. Move the item from `payload/` back manually. Keep both copies if a new file exists there. [Exclude the path](#protect-a-path) before the next run.

Once a purge removes an entry, BloodCleaner cannot restore it. Check your backups.

<details>
<summary><strong>Purge order, storage size and audit log</strong></summary>

The engine sorts directory names by UTC collection date, then project key, then entry name. Within one date, the project name takes priority over the exact collection time. There is no grace period or automatic size limit.

`meta.txt` records `path`, `rel`, `project`, `category`, `bytes` and `collected_at`. Directories count as one item with zero recorded bytes, so `status` can understate disk usage. A manual restore leaves the entry's metadata behind.

Collection uses a filesystem rename. Locked files or moves across volumes can fail. `audit.log` records `collect`, `collect_failed` and `purge` events as tab-separated lines. It contains local paths; redact them before sharing.

</details>

## <img src="assets/icons/plug.svg" width="32" height="24" alt="">MCP

The Windows ZIP includes `dist\bloodcleaner-mcp.exe`. If you’re building from source, run this from the repository root after [Quick start](#quick-start):

```powershell
blood build bloodcleaner.mcp.main `
  -o dist\bloodcleaner-mcp.exe
```

For clients that use `mcpServers`, replace the example paths with absolute paths to the executable and a **dedicated test folder**. Use the same `BLOODCLEANER_HOME` for the hooks and the server so settings apply to both. The server uses stdio and reads one JSON-RPC message per line.

```json
{
  "mcpServers": {
    "bloodcleaner": {
      "command": "D:\\tools\\bloodcleaner-mcp.exe",
      "env": {
        "BLOODCLEANER_HOME": "D:\\demo"
      }
    }
  }
}
```

| Tool | Input | Behavior |
| :--- | :--- | :--- |
| `scan` | `{"limit":25}` | Preview up to 500 matches. Default: 50. |
| `status` | `{}` | Read the store summary. |
| `alerts` | `{}` or `{"hours":12}` | Read settings or change the interval for read-only computer scans. Default: 24 hours. |
| `run` | `{"purge":0}` | Move matches. Omitting `purge` also deletes up to 10 stored items. |

Require approval for `run` in your client. The server rejects unknown fields, including a per-call `home` override. Without `BLOODCLEANER_HOME`, it falls back to `USERPROFILE` or `HOME`.

## <img src="assets/icons/calendar-clock.svg" width="32" height="24" alt="">Schedule

Windows scheduling is opt-in. The `BloodCleaner` task runs without a console window every **60 minutes** by default. Each default run can permanently delete **10** items.

<details>
<summary><strong>Configure, verify or remove the Windows task</strong></summary>

Review a scan of the account's home first. The launcher does **not** forward `--home` to future runs. The task resolves its root from its own environment. Registering it replaces any existing task named `BloodCleaner`.

`schedule` looks for `.bloodcleaner\bin\bloodcleaner.exe` by default. To use a different stable location, pass its absolute path with `--exe`. This example moves files every hour with deletion disabled. The store can keep growing.

```powershell
$bin = '.\dist\bloodcleaner.exe'
$exe = (Resolve-Path $bin).Path
& $exe schedule --exe "$exe" `
  --interval 60 --purge 0
schtasks /query /tn BloodCleaner
```

Verify the task in Windows Task Scheduler. The CLI does not check the exit code of `schtasks.exe`. The task requires Windows Script Host to run `.bloodcleaner\run-hidden.vbs`.

To remove the schedule:

```powershell
.\dist\bloodcleaner.exe unschedule
schtasks /query /tn BloodCleaner
```

The query should report that the task no longer exists.

</details>

## <img src="assets/icons/folder-tree.svg" width="32" height="24" alt="">Repository

<details>
<summary><strong>Source files, integrations and artwork</strong></summary>

```text
bloodcleaner/
├── main.blood          CLI and scheduler
├── mcp.blood           Stdio server
├── alerts.blood        Shared alert preferences
├── integrations/       Optional client hooks and commands
├── engine.blood        Scan and storage
├── rules.blood         Match and skip
├── rules_tests.blood   Rule tests
├── package.blood       Manifest
├── package.lock        Dependency pins
├── assets/
│   ├── cover-1bit.svg  Editable pixel artwork
│   ├── cover-1bit.png  Transparent README cover
│   ├── cover.svg       Original artwork
│   ├── cover.png       Original cover
│   ├── agent-alert.png Sample terminal notice
│   ├── collection.svg  Store diagram
│   ├── icons/          Lucide and license
│   └── support/        Support buttons
├── .github/            PR template
├── LICENSE             MIT license
├── CONTRIBUTING.md     Contributor guide
├── AGENTS.md           Build notes
└── README.md
```

</details>

Both [the CLI](main.blood) and [the MCP server](mcp.blood) use [the same engine](engine.blood). To check the package and run its tests:

```powershell
blood check --all-errors
blood test
```

After building the [CLI](#quick-start) and [MCP server](#mcp), run `node --test integrations/alerts.test.mjs` to check interval changes, Git exclusions and duplicate notices in disposable folders.

BloodCleaner is available under the [MIT License](LICENSE). The [icons](assets/icons/LICENSE.txt) and [support buttons](assets/support/NOTICE.txt) have their own notices.

### Help improve BloodCleaner

Found a file that `scan` should leave alone? [Report a false positive](https://github.com/ygorxwzs-ui/bloodcleaner/issues/new) with a made-up path and the expected result. Please keep real paths and logs private.

For a rule change, include a test for a file that should match and one that must stay. Test only in a disposable folder.

**[Contribution guide](CONTRIBUTING.md)** · [Fork the repository](https://github.com/ygorxwzs-ui/bloodcleaner/fork) · **[Open a pull request](https://github.com/ygorxwzs-ui/bloodcleaner/compare)** · [Review open PRs](https://github.com/ygorxwzs-ui/bloodcleaner/pulls)

---

<p align="center">
  <a href="#quick-start">Back to quick start</a> &nbsp;·&nbsp;
  <a href="#repository">Repository</a> &nbsp;·&nbsp;
  <a href="https://github.com/ygorxwzs-ui/bloodcleaner/issues">Report an issue</a> &nbsp;·&nbsp;
  <a href="assets/icons/LICENSE.txt">Icon credits</a>
</p>
