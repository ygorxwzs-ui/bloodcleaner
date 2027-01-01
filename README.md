![BloodCleaner: BLOOD CLEANER in red and white Anton on near-black, with a glossy red blood drop holding residue names — .tmp, .bak, .swp, __pycache__, .gradle, ~$draft.docx — and the command bloodcleaner run --purge 10](assets/cover.png)

# bloodcleaner

A deterministic residue cleaner for your home directory, written in [Blood](https://github.com/anomalyco/blood).

AI tools and builds leave a trail: `.tmp` files, `__pycache__`, `.next`, agent debug logs. `bloodcleaner` finds that residue with fixed rules, moves it into a central store, and permanently deletes the N oldest stored items on every run. No model, no tokens, no judgement calls — the same home produces the same result every time.

[What it does](#what-it-does) · [Quick start](#quick-start) · [CLI](#cli) · [Rules](#rules) · [What it leaves alone](#what-it-leaves-alone) · [The store](#the-store) · [MCP server](#mcp-server) · [Hidden schedule](#hidden-schedule) · [Repository](#repository) · [Limits](#limits)

## What it does

Every run is three steps, in this order:

1. **Scan** — walk the home directory and classify each candidate with the rules in `rules.blood`.
2. **Store** — rename each candidate into `~/.bloodcleaner/store/YYYY-MM-DD/<project>/NNNN/` and record where it came from, then append to `audit.log`.
3. **Purge** — permanently delete the N oldest stored entries (date, project, sequence order). `--purge` defaults to `10`.

The store is a bounded queue, not an archive. When a run collects fewer than N items, it deletes what it just collected. The store only keeps the overflow, and later runs drain it N items at a time. Use `--purge 0` to collect without deleting anything, or `scan` to look without touching anything.

Nothing is sent to a network and no LLM is involved. Deletion does not go to the Recycle Bin.

## Quick start

Requirements: Windows (the scheduler uses Task Scheduler and WScript), [Blood](https://github.com/anomalyco/blood) 0.0.30 with its clang/LLVM toolchain, and `git` on `PATH` for the tracked-file check.

```powershell
blood pkg update
blood build bloodcleaner.main -o dist\bloodcleaner.exe
blood build bloodcleaner.mcp.main -o dist\bloodcleaner-mcp.exe
```

Point it at a throwaway directory first, then at your real home:

```powershell
$fakeHome = "D:\Temp\cleaner-try"
dist\bloodcleaner.exe scan --home $fakeHome       # read-only: what would be collected
dist\bloodcleaner.exe run  --home $fakeHome --purge 5
dist\bloodcleaner.exe scan                        # your real home, still read-only
dist\bloodcleaner.exe run --purge 10              # collect, then delete the 10 oldest
```

`dist\` is ignored by Git; build the binaries locally.

## CLI

`bloodcleaner` with no command runs `run`. A leading flag (`bloodcleaner --purge 5`) also means `run`.

| Command | What it does | Defaults |
|---|---|---|
| `run [--purge N] [--home PATH] [--quiet]` | Scan, collect into the store, then delete the N oldest stored items. `--quiet` prints only when something was collected or purged. | `N=10` |
| `scan [--limit N] [--home PATH]` | List candidates and exit. Alias: `dry-run`. Touches nothing. | `N=50` |
| `status [--home PATH]` | Show the store path, items waiting, original bytes, number of dates and the oldest date. | |
| `schedule [--interval MIN] [--purge N] [--exe PATH]` | Register the hidden per-user scheduled task `BloodCleaner` running `run --quiet --purge N`. See [Hidden schedule](#hidden-schedule). | `60` min, `10` |
| `unschedule` | Delete the `BloodCleaner` task. | |
| `help` (`--help`, `-h`) | Print usage. Exit code is `0` on success and `1` on bad input or a missing home. | |

Home is resolved in this order: `--home`, `BLOODCLEANER_HOME`, `USERPROFILE`, `HOME`. Both `scan` and `run` report `candidates`, `skipped_tracked`, `visited` and `truncated`; `run` also reports `collected`, `failed` and `purged/N`.

## Rules

Rules live in `rules.blood`, match names case-insensitively, and have three categories:

| Category | Matches | Where |
|---|---|---|
| `temp` | Files with prefix `~$` or `.~`; suffix `.tmp`, `.temp`, `.bak`, `.orig`, `.swp`, `.swo`, `.part`, `.crdownload`, `~`; names `.DS_Store`, `Thumbs.db`; names containing `-copy.`, ` - copy.`, `_copy.`, `(copy).` | Anywhere outside protected paths |
| `cache` | Directories `__pycache__`, `.pytest_cache`, `.mypy_cache`, `.ruff_cache`, `.tox`, `.nox`, `.next`, `.nuxt`, `.turbo`, `.parcel-cache`, `.vite`, `.svelte-kit`, `.angular`, `.gradle`, `.eggs`, `.hypothesis`, `.output`; files `.pyc`, `.pyo`, `.tsbuildinfo` | Anywhere outside protected paths |
| `cache` | Build directories `dist`, `build`, `target`, `out`, `coverage` | Only beside a project manifest such as `package.json`, `Cargo.toml`, `pyproject.toml`, `go.mod`, `Makefile`, `CMakeLists.txt`, `build.gradle`, `tsconfig.json` |
| `agent` | Directories `.playwright-mcp`, `.aider.tags.cache.*`; files `aider.chat.history.md`, `aider.input.history`, `aider.llm.history` (with or without a leading dot), `claude-debug.log`, `gemini-debug.log`, `codex-debug.log`, `mcp-debug.log`, `claude-code-debug.log`, `copilot-debug.log`, and names starting with `claude-debug-` or `mcp-debug-` | Anywhere outside protected paths |

Everything else is left where it is. Real names such as `temp_dir.py`, `tmp_notes.md` or `Untitled.figcraft` are not residue; the tests pin that down.

## What it leaves alone

- **Files tracked by Git.** Inside any directory containing `.git`, a candidate is skipped when `git ls-files -- <path>` lists it. If `git` cannot run, the candidate is treated as tracked and protected.
- **Protected directories.** The walker never enters these: `AppData` and Windows shell folders, `OneDrive*` (deleting there would sync everywhere), secrets and tool state (`.ssh`, `.gnupg`, `.aws`, `.azure`, `.kube`, `.docker`, `.config`, `.cache`, `.local`, `.vscode`, `.cursor`, `.git`, `.bloodcleaner`), installed dependencies and agent state (`node_modules`, `.codex`, `.claude`, `.gemini`, `.agents`, `.aider`, `.9remote`), plus `Vencord` and `Saved Games`. The full list is in `is_skip_dir` in `rules.blood`.
- **Hidden entries** reported as hidden by the filesystem.
- **Whitelisted paths.** `~/.bloodcleaner/whitelist.txt`, one path relative to home per line; `#` starts a comment. A line protects that path and everything below it. A line equal to a project key (the first folder under home, or `home` for items directly in home) protects that whole project:

  ```text
  # keep the build folder of this project
  Projects\precious\build

  # keep everything under Desktop\keep-me
  Desktop\keep-me
  ```

- **Scan limits.** At most 60,000 entries visited and 16 levels deep. Reaching the visit cap sets `truncated=true` and stops the scan.

There is no TTL and no size heuristic. Age only sets the purge order.

## The store

```text
%USERPROFILE%\.bloodcleaner\          ($HOME/.bloodcleaner)
├── bin\
│   └── bloodcleaner.exe              binary used by the hidden task (you copy it here)
├── run-hidden.vbs                    launcher that runs the cleaner with no window
├── whitelist.txt                     paths to protect, one per line (# comments)
├── audit.log                         TSV log: collect / collect_failed / purge
└── store\
    └── 2027-01-01\                   UTC date of the run that collected the item
        ├── home\                     item that sat directly in home
        │   └── 0001\
        │       ├── meta.txt          where it came from, what it is, how big
        │       └── payload\
        │           └── draft.tmp     the moved item, original file or folder name
        └── Downloads\                first folder under home = project
            └── 0001\
                ├── meta.txt
                └── payload\
                    └── report - Copy.docx
```

`meta.txt` looks like this:

```text
path=C:\Users\you\Downloads\draft.tmp
rel=Downloads\draft.tmp
project=Downloads
category=temp
bytes=18432
collected_at=2027-01-01T12:00:00Z
```

`audit.log` appends one tab-separated line per event:

```text
2027-01-01T12:00:00Z	collect	temp	Downloads	C:\Users\you\Downloads\draft.tmp	18432
2027-01-01T12:00:00Z	purge	Downloads	C:\Users\you\Downloads\draft.tmp	18432
```

Collection is a `rename`, so a candidate that is locked or on another volume stays in place and is logged as `collect_failed`. `bytes` is the file size at collection; directories are recorded as `0`, so `status` totals cover files only.

## MCP server

`bloodcleaner-mcp.exe` is a stdio MCP server: one JSON-RPC message per line, same engine and same home resolution (`BLOODCLEANER_HOME`, `USERPROFILE`, `HOME`).

| Tool | Arguments | Result |
|---|---|---|
| `scan` | `limit`: integer ≥ 1, default 50, max 500 | Candidate list, one line per item |
| `run` | `purge`: integer ≥ 0, default 10 | Same summary as the CLI `run` |
| `status` | none | Same summary as the CLI `status` |

Arguments reject unknown fields (`additionalProperties: false`), and an unknown tool name returns an error instead of being ignored. Example client configuration:

```json
{
  "mcpServers": {
    "bloodcleaner": {
      "command": "C:\\path\\to\\bloodcleaner\\dist\\bloodcleaner-mcp.exe"
    }
  }
}
```

`run` from MCP performs the same collect-and-purge as the CLI. There is no dry-run flag inside MCP; call `scan` first.

## Hidden schedule

Scheduling is opt-in and Windows-only. Copy the binary to `%USERPROFILE%\.bloodcleaner\bin\bloodcleaner.exe` (or pass `--exe PATH`), then:

```powershell
dist\bloodcleaner.exe schedule --interval 60 --purge 10
dist\bloodcleaner.exe unschedule
```

`schedule` writes `%USERPROFILE%\.bloodcleaner\run-hidden.vbs`:

```vbscript
Set sh = CreateObject("WScript.Shell")
sh.Run Chr(34) & "C:\Users\you\.bloodcleaner\bin\bloodcleaner.exe" & Chr(34) & " run --quiet --purge 10", 0, False
```

and registers a per-user task named `BloodCleaner`:

```text
schtasks /create /tn BloodCleaner /tr "wscript.exe \"...\run-hidden.vbs\"" /sc minute /mo 60 /f
```

The `0` in `Run` hides the console window; `--quiet` keeps runs silent unless something was collected or purged. The task belongs to the current user and the tool never asks for elevation. Nothing registers it automatically — building or running `run` leaves the scheduler untouched.

## Repository

```text
bloodcleaner\
├── assets\
│   ├── cover.svg              cover source; Anton + IBM Plex Mono embedded
│   └── cover.png              1600 × 900 render for the README
├── rules.blood                categories, name rules, manifest and skip rules
├── rules_tests.blood          5 tests: names, cache/build dirs, manifests, agent, skips
├── engine.blood               scan, git check, store layout, collect, purge, status, run
├── main.blood                 CLI: parsing, formatting, schedule/unschedule
├── mcp.blood                  MCP stdio server: scan, run, status
├── package.blood              entry bloodcleaner.main; deps mcp, mcp.stdio
├── package.lock               pinned to Blood v0.0.30
├── AGENTS.md                  Blood package reminder: check and test after edits
├── .gitattributes             LF line endings
└── .gitignore                 .blood\, compiled artifacts, /bloodcleaner
```

Dependencies flow one way: `main.blood` and `mcp.blood` call `engine.blood`, which calls `rules.blood`. `rules.blood` is pure functions over names, so its tests need no filesystem.

The cover follows Blood's own visual identity — condensed red wordmark on near-black, one glossy drop — and makes the drop hold what the tool drains: `.tmp`, `.bak`, `.swp`, `__pycache__`, `.gradle`, `.next`, `~$draft.docx` settle inside it like sediment.

To check the package locally (both commands are headless):

```powershell
blood check --all-errors
blood test
```

## Limits

- Permanent means permanent: purged items are deleted from disk, not moved to the Recycle Bin. The store exists for transparency and ordering, not as a backup.
- Purging is FIFO by stored date, project name and sequence number — not by file age, size or category.
- Name rules are intentionally generic. A `.bak` file you care about needs a whitelist line, and collecting `.gradle` or `.next` costs a rebuild the next time the tool runs.
- `schedule` and `unschedule` shell out to `schtasks.exe` and `wscript.exe`; they assume a normal Windows user profile where per-user tasks are allowed.
- `scan` walks up to 60,000 entries and 16 levels. A truncated scan is reported, never silently treated as complete.
- The MCP server has no `--home` override; point it at another directory only through `BLOODCLEANER_HOME`.

---

Written in Blood.
