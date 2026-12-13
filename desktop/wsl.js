// Windows backend: FreeHand's engine is POSIX, so on Windows the desktop shell runs the unchanged CLI inside WSL2 and
// talks to its local service over loopback, exactly as it does with the bundled binary on macOS and Linux.
//
// This module owns everything Windows-specific: finding WSL and an install of the CLI, starting the service inside the
// distro, translating paths between the two worlds, and the guided setup used when WSL or the CLI is missing.
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const WSL = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "wsl.exe");
const INSTALL = "curl -LsSf https://raw.githubusercontent.com/microsoft/FreeHand/main/install.sh | sh";
const RUN_TIMEOUT = 30000;

let cached = null;

// wsl.exe prints its own messages (--list, --status) as UTF-16LE; a Linux command's bytes come through as UTF-8.
function decode(buffer) {
  if (!buffer || !buffer.length) return "";
  let utf16 = false;
  for (let i = 0; i < Math.min(buffer.length, 64); i += 2) {
    if (buffer[i] !== 0 && buffer[i + 1] === 0) { utf16 = true; break; }
  }
  return buffer.toString(utf16 ? "utf16le" : "utf8").replace(/^\uFEFF/, "");
}

function wsl(args, options = {}) {
  return execFileSync(WSL, args, { windowsHide: true, timeout: options.timeout || RUN_TIMEOUT,
    stdio: ["ignore", "pipe", "pipe"], ...options });
}

function tryWsl(args, options) {
  try { return { ok: true, out: decode(wsl(args, options)) }; } catch (error) {
    const out = decode(error.stdout || "") + decode(error.stderr || "");
    return { ok: false, out: out.trim(), error };
  }
}

function distros() {
  if (process.platform !== "win32") return [];
  if (!fs.existsSync(WSL)) return [];
  const result = tryWsl(["-l", "-q"]);
  if (!result.ok) return [];
  return result.out.split(/\r?\n/).map((line) => line.replace(/\0/g, "").trim()).filter(Boolean);
}

// A distro's CLI, looked for where the installer puts it, for the default user first and then for root: a distro
// installed with --no-launch has no user yet, and the install then belongs to root.
function cliIn(distro) {
  const script = 'for p in "$HOME/.local/bin/freehand" /root/.local/bin/freehand /usr/local/bin/freehand; do ' +
    '[ -x "$p" ] && printf "%s\\n" "$p" && exit 0; done; command -v freehand 2>/dev/null; exit 0';
  const asUser = tryWsl(["-d", distro, "--exec", "sh", "-c", script]);
  const found = (asUser.out || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)[0];
  if (found) return { path: found, root: false };
  const asRoot = tryWsl(["-d", distro, "-u", "root", "--exec", "sh", "-c", script]);
  const rootFound = (asRoot.out || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)[0];
  if (rootFound) return { path: rootFound, root: true };
  return null;
}

// {kind: "wsl", distro, path, root} when the engine can run, otherwise {kind: "none", distros, wsl: boolean}.
function detect(force = false) {
  if (process.platform !== "win32") return { kind: "none", distros: [], wsl: false };
  if (cached && !force) return cached;
  const names = distros();
  for (const distro of names) {
    const cli = cliIn(distro);
    if (cli) { cached = { kind: "wsl", distro, ...cli }; return cached; }
  }
  cached = { kind: "none", distros: names, wsl: fs.existsSync(WSL) };
  return cached;
}

function baseArgs(cli, extra) {
  return ["-d", cli.distro, ...(cli.root ? ["-u", "root"] : []), ...extra];
}

// Starts the local service from *folder* (a Linux path inside the distro) and resolves to its printed address, the
// same contract the native CLI has.
function startServer(cli, folder) {
  return new Promise((resolve, reject) => {
    let out = "", err = "";
    const cwd = folder && folder.startsWith("/") ? folder : null;
    const args = baseArgs(cli, [...(cwd ? ["--cd", cwd] : []), "--exec", cli.path, "web", "--background"]);
    const run = spawn(WSL, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => { run.kill(); reject(new Error("Local service startup timed out (45 seconds).")); },
      45000);
    run.on("error", (error) => { clearTimeout(timer); reject(error); });
    run.stdout.on("data", (chunk) => { out += decode(chunk); });
    run.stderr.on("data", (chunk) => { err = (err + decode(chunk)).slice(-4000); });
    run.on("exit", (code) => {
      clearTimeout(timer);
      const line = out.split(/\r?\n/).map((l) => l.trim()).find((l) => l.startsWith("{"));
      try {
        const server = JSON.parse(line);
        const url = new URL(server.url);
        if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.searchParams.get("token"))
          throw new Error("The CLI returned an invalid local service address.");
        resolve({ url: url.href, stale: server.stale === true });
      } catch {
        reject(new Error(err.trim() || `freehand web --background exited with status ${code}`));
      }
    });
  });
}

// Paths: the page and the server speak Linux paths; native dialogs, thumbnails and the Windows shell speak Windows
// ones. wslpath is the authority, since a distro's mount points need not be the default /mnt/<drive>.
function toLinux(winPath, cli) {
  const target = cli || detect();
  if (!winPath) return winPath;
  if (winPath.startsWith("/")) return winPath;
  if (target.kind !== "wsl") return winPath.replace(/\\/g, "/");
  const result = tryWsl(baseArgs(target, ["--exec", "wslpath", "-a", "-u", winPath]), { timeout: 15000 });
  return result.ok && result.out.trim() ? result.out.trim() : null;
}

function toWindows(linuxPath, cli) {
  const target = cli || detect();
  if (!linuxPath) return linuxPath;
  if (/^[A-Za-z]:[\\/]/.test(linuxPath) || linuxPath.startsWith("\\\\")) return linuxPath;
  if (target.kind !== "wsl") return linuxPath;
  const result = tryWsl(baseArgs(target, ["--exec", "wslpath", "-a", "-w", linuxPath]), { timeout: 15000 });
  return result.ok && result.out.trim() ? result.out.trim() : null;
}

function isDir(folder, cli) {
  const target = cli || detect();
  if (target.kind !== "wsl") return false;
  const result = tryWsl(baseArgs(target, ["--exec", "test", "-d", folder]), { timeout: 15000 });
  return result.ok;
}

function home(cli) {
  const target = cli || detect();
  if (target.kind !== "wsl") return null;
  const result = tryWsl(baseArgs(target, ["--exec", "sh", "-c", 'printf "%s" "$HOME"']), { timeout: 15000 });
  return result.ok ? result.out.trim() : null;
}

// The engine's data folder as a Windows path the shell can open (\\wsl$ maps a running distro).
function dataFolderWindows(cli) {
  const target = cli || detect();
  if (target.kind !== "wsl") return path.join(os.homedir(), ".freehand");
  const folder = path.posix.join(home(target) || (target.root ? "/root" : "/home"), ".freehand");
  return `\\\\wsl$\\${target.distro}${folder.replace(/\//g, "\\")}`;
}

// The guided setup: a visible PowerShell window that installs WSL when needed, installs the distro, then installs the
// CLI inside it. Elevation is requested only for the part Windows requires it for.
function setupScript() {
  const bundled = path.join(process.resourcesPath || path.join(__dirname, ".."), "setup-windows.ps1");
  if (fs.existsSync(bundled)) return bundled;
  return path.join(__dirname, "setup-windows.ps1");
}

function runSetup() {
  const script = setupScript();
  const command = `Start-Process -FilePath powershell.exe -Verb RunAs -ArgumentList '-NoExit','-ExecutionPolicy','Bypass','-File','${script}'`;
  return spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command],
    { windowsHide: true, detached: true, stdio: "ignore" }).unref();
}

module.exports = { INSTALL, detect, distros, startServer, toLinux, toWindows, isDir, home, dataFolderWindows,
  runSetup, setupScript, decode };
