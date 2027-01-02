---
name: bloodcleaner
description: Show BloodCleaner notification settings or change the computer scan interval on explicit request.
---

Use the BloodCleaner MCP `alerts` tool. With no requested change, call it with `{}` and show the current settings, including a usage example (`/bloodcleaner 12` in Claude Code or `$bloodcleaner 12` in Codex). For an explicit interval in whole hours from 1 to 8760, call it with `{"hours":N}` and report the returned setting. Ask for clarification if the interval is ambiguous. If the tool is unavailable, report that the BloodCleaner MCP server needs to be connected. Do not run other tools, scan, move, delete, schedule, or install anything.
