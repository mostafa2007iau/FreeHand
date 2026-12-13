# Freehand for Windows (unofficial build)

This is an **unofficial Windows desktop build** of [microsoft/FreeHand](https://github.com/microsoft/FreeHand), made
from [this fork](https://github.com/mostafa2007iau/FreeHand). It is not published, endorsed or supported by Microsoft.

FreeHand's engine is POSIX: it needs a real `bash`, PTYs and POSIX process groups. Upstream therefore refuses to run
natively on Windows and tells you to use WSL2. This build does the same thing, but wraps it in the desktop app:

- the **desktop window** is the regular FreeHand Electron app (same UI, same pages, same shortcuts);
- the **engine** is the unchanged upstream CLI, running inside WSL2;
- the two talk over the engine's local HTTP service on `127.0.0.1`, exactly as the macOS and Linux builds do.

Because the engine is not a port but the upstream program itself, every feature behaves as it does on Linux: the single
`bash` tool, the integrated terminal (a real PTY), files, Git, snapshots/undo, sessions, MCP servers, skills, ACP.

## Requirements

- Windows 10 2004+ or Windows 11, x64.
- WSL2 with virtualization enabled in the BIOS/UEFI.
- Internet access for the one-time setup (WSL2, Ubuntu 24.04, and the engine: roughly 500 MB).
- Administrator rights **once**, only if WSL2 or the distribution is missing.

## Install

1. Download `Freehand-<version>-win-x64.exe` from [Releases](https://github.com/mostafa2007iau/FreeHand/releases).
2. Run it. It installs per user, no administrator rights needed for the app itself.
3. On first launch the app offers **Set up now**. That opens an elevated PowerShell window which:
   - installs WSL2 if it is missing (a restart may be required, then run FreeHand again);
   - installs Ubuntu 24.04 if no distribution is registered;
   - installs the FreeHand engine inside the distribution with the official `install.sh`, for the distribution's
     default user. The integrated terminal runs as that user; it is root only when the distribution has no user of
     its own (for example one created with `--no-launch`).
4. When setup finishes, open FreeHand again and sign in (ChatGPT plan, or an API key).

The setup is idempotent: it skips whatever already exists and can be run again safely.

## Paths, sessions and settings

- The engine sees your Windows drives under `/mnt/<drive>/`, so a project at `G:\Work\app` is
  `/mnt/g/Work/app`. The app translates paths for its own dialogs (folder picker, save-as, thumbnails) in both
  directions, so you keep using Windows paths in Windows dialogs while the engine works with its own.
- Sessions, settings and credentials live in the distribution's home folder (`~/.freehand`), not on a Windows drive.
  That keeps the engine fast and avoids permission problems on mounted drives. Use **Open data folder** in the
  recovery dialog to reach it through `\\wsl$\...`.

## Differences from the macOS/Linux builds

- The Windows build does not bundle the engine; setup installs it into WSL2 instead.
- Updates: this fork publishes its own releases. Auto-update metadata points at this fork, not at Microsoft's repo.
- The app is unsigned (no code-signing certificate), so SmartScreen may warn on first run.

## Build from source

```powershell
git clone https://github.com/mostafa2007iau/FreeHand.git
cd FreeHand\desktop
npm install
npm run dist:win      # -> dist\Freehand-<version>-win-x64.exe
```

`npm start` runs the app from source against the engine already installed in WSL2. There is intentionally no
`bundle:cli` step: the Windows build never packages the Linux engine.

## Licence and trademarks

MIT, as upstream. Keep the licence and notices when redistributing. "Freehand" and Microsoft marks belong to their
owners; this fork is unofficial and must not suggest Microsoft sponsorship.
