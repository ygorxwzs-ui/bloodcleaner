# Contributing to BloodCleaner

[Report a bug](https://github.com/ygorxwzs-ui/bloodcleaner/issues/new) · [Fork](https://github.com/ygorxwzs-ui/bloodcleaner/fork) · [Open a pull request](https://github.com/ygorxwzs-ui/bloodcleaner/compare)

The most helpful bug report is a small example of a file that should have stayed in place. Documentation fixes, tests and new detection rules are welcome too.

## Report an unexpected match

Check [existing issues](https://github.com/ygorxwzs-ui/bloodcleaner/issues) first. Include your Windows and Blood versions, the command or MCP tool you used, the actual result and what you expected. Use invented names and a small folder tree. Mention whether Git tracks the path and whether a project manifest is present.

For example: “In a folder without a project manifest, `scan` should leave `Downloads/build/notes.md` alone.” A read-only scan is enough to demonstrate the problem. Never run cleanup just to reproduce data loss.

## Rules for changes

1. **Keep each PR focused.** Separate unrelated fixes. Discuss changes to default cleanup, purge order or scheduling in an issue first.
2. **Keep matching local and deterministic.** Explain which tool produces the artifact. Prefer a specific name or a project marker over a broad prefix. Keep shared behavior consistent across the CLI and MCP.
3. **Show what stays.** For each matching rule, add a positive case and a similar name that must stay in [rules_tests.blood](rules_tests.blood). For example, `draft.tmp` matches while `temp_dir.py` stays. For directory changes, check the contents too: the engine can move an entire directory as one item.
4. **Test in isolation.** Use disposable files outside your real projects. Never test cleanup against your profile, synced folders or a live scheduled task. Keep Git and whitelist protections intact.
5. **Protect private data.** Remove usernames, absolute paths, secrets and real agent conversations from reports and screenshots. Leave executables, stores and audit logs out of your commits.

## Check your work

Build from your fork using the [Windows setup](README.md#quick-start). From the repository root, run:

```powershell
blood check --all-errors
blood test
git diff --check
```

For a manual check, follow the [read-only example](README.md#try-a-read-only-scan). Use a fresh PowerShell session. After creating `$demo`, set `$env:BLOODCLEANER_HOME = $demo` in that session and pass `--home $demo` to the CLI. Confirm the `home=` line in `scan` points to the test folder. For MCP, start a new server with the same environment variable. PowerShell reserves `$HOME`; use `$demo` for your test path.

> [!CAUTION]
> Starting the CLI without arguments shows help. `scan` only lists matches. `run --purge 0` still moves them. An explicit `run` without a purge limit can permanently delete up to ten stored items.

## Submit a pull request

Create a branch from `main` in your fork and push your changes there. [Open the comparison](https://github.com/ygorxwzs-ui/bloodcleaner/compare), choose **compare across forks**, select your fork and branch, and keep `ygorxwzs-ui/bloodcleaner:main` as the base.

Fill in the [PR template](.github/pull_request_template.md). Include the commands you ran and their results. Name any checks you skipped and why. Update the README if the behavior or command syntax changed.
