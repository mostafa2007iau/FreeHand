# Freehand for Windows — `v0.1.5-win.2` (unofficial)

The first Windows desktop build of FreeHand, from this fork. It is **not** an official Microsoft release.

## What this is

The upstream engine is POSIX and refuses to run natively on Windows. Rather than fork the engine, this build runs the
**unchanged upstream CLI inside WSL2** and wraps it in the regular FreeHand desktop shell. The window talks to the
engine's local service on `127.0.0.1`, exactly like the macOS and Linux builds do.

Result: feature parity instead of a partial port.

- the single `bash` tool, with the model's own timeouts and detached jobs
- the integrated terminal (a real PTY)
- files, Git panel, diffs, undo/snapshots
- sessions, resume, export, model switching, cost/context meter
- MCP servers, skills, ACP, browser interface
- path translation both ways: Windows dialogs give Windows paths, the engine receives `/mnt/<drive>/...`

## Requirements

- Windows 10 2004+ or Windows 11, x64
- WSL2 with virtualization enabled
- Internet for the one-time setup (~500 MB: WSL2 if missing, Ubuntu 24.04, the engine)
- Administrator rights **once**, and only if WSL2 or a distribution is missing

## Install

1. Download `Freehand-0.1.5-win-x64.exe` below and run it (per-user install, no admin needed for the app).
2. Launch FreeHand. If the engine is missing, choose **Set up now**; an elevated PowerShell window installs WSL2,
   Ubuntu 24.04 and the engine, and can be re-run safely if anything fails. The engine is installed for the
   distribution's default user, which is also the account the integrated terminal uses.
3. Reopen FreeHand and sign in (ChatGPT plan, or an API key such as Gemini/Groq/OpenRouter for a free tier).

## Notes

- Sessions, settings and credentials live in the WSL distribution's home (`~/.freehand`), not on a Windows drive.
  Projects stay where they are on your drives.
- The build is unsigned, so SmartScreen may warn on first launch.
- Auto-update metadata points at this fork's releases, not upstream's.

## Checksums

```
SHA256  b5e7293650aa210557d1aa2e58b6aa01ed9fb316bb6f295c181d478b61bdf1ce  Freehand-0.1.5-win-x64.exe
```

MIT licensed, as upstream. Unofficial build: no Microsoft sponsorship or support is implied.
