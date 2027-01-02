import json
import os
from pathlib import Path
import subprocess


SCRIPT = Path(__file__).resolve().parents[1] / "alerts.mjs"
PROJECTS = {}


def invoke(*args, payload=None):
    return subprocess.run(
        ["node", str(SCRIPT), *args], cwd=SCRIPT.parent,
        input=json.dumps(payload), capture_output=True, encoding="utf-8",
        timeout=30, check=True,
    ).stdout.strip()


def update(phase, session_id, cwd):
    try:
        result = invoke(phase, "hermes", payload={"session_id": session_id, "cwd": cwd})
        return json.loads(result).get("systemMessage")
    except (OSError, subprocess.SubprocessError, ValueError):
        return None


def start(session_id, platform, **kwargs):
    if platform == "cli" and session_id:
        PROJECTS[session_id] = os.getcwd()
        update("start", session_id, PROJECTS[session_id])


def finish(session_id, platform, **kwargs):
    if platform == "cli" and session_id:
        return update("finish", session_id, PROJECTS.pop(session_id, os.getcwd()))


def configure(raw_args, *, platform="", **kwargs):
    if platform != "cli":
        return "BloodCleaner settings are available in the local CLI only."
    try:
        return invoke("settings", raw_args.strip()) + "\n/bloodcleaner <hours> to change"
    except (OSError, subprocess.SubprocessError):
        return "Check Node, the BloodCleaner build and the interval (1–8760 hours)."


def register(ctx):
    ctx.register_hook("on_session_start", start)
    ctx.register_hook("on_session_finalize", finish)
    ctx.register_command("bloodcleaner", configure, description="Show or set the computer scan interval")
