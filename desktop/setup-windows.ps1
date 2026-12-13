# FreeHand for Windows: installs the engine FreeHand runs on.
#
# FreeHand's engine is POSIX, so the Windows desktop app runs it inside WSL2. This script is started elevated by the
# app when WSL, a Linux distribution, or the `freehand` command inside it is missing. It is safe to run again: every
# step checks first and only does what is missing.
$ErrorActionPreference = "Continue"
$install = "curl -LsSf https://raw.githubusercontent.com/microsoft/FreeHand/main/install.sh | sh"

function Say($message) {
  Write-Host ""
  Write-Host "==> $message" -ForegroundColor Cyan
}
function Fail($message) {
  Write-Host ""
  Write-Host "FAILED: $message" -ForegroundColor Red
  Write-Host "Press Enter to close this window." -ForegroundColor Yellow
  Read-Host | Out-Null
  exit 1
}

Write-Host "FreeHand for Windows - setup" -ForegroundColor White
Write-Host "This window installs WSL2 (if needed), a Linux distribution, and the FreeHand engine inside it."

# 1. WSL itself.
Say "Checking Windows Subsystem for Linux"
$wsl = Join-Path $env:SystemRoot "System32\wsl.exe"
if (-not (Test-Path $wsl)) { Fail "wsl.exe is missing from this copy of Windows." }

$version = ((& $wsl --version 2>&1 | Out-String) -replace "`0", "")
if ($LASTEXITCODE -ne 0) {
  Say "Installing WSL2 (this can take a few minutes, and may ask for a restart)"
  & $wsl --install --no-distribution
  if ($LASTEXITCODE -eq 3010) {
    Fail "WSL2 was installed. Restart Windows, then open FreeHand again to finish the setup."
  }
  if ($LASTEXITCODE -ne 0) { Fail "WSL2 could not be installed. Enable virtualization in the BIOS and try again." }
} else {
  Write-Host "WSL2 is installed: $($version.Trim().Split("`n")[0])"
}

# 2. A distribution.
Say "Looking for a Linux distribution"
$distros = @(& $wsl -l -q 2>$null | ForEach-Object { ("$_" -replace "`0", "").Trim() } | Where-Object { $_ })
if (-not $distros -or $distros.Count -eq 0) {
  Say "Installing Ubuntu 24.04 LTS (about 500 MB)"
  & $wsl --install -d Ubuntu-24.04 --no-launch --web-download
  if ($LASTEXITCODE -ne 0) { Fail "Ubuntu could not be installed." }
  Start-Sleep -Seconds 3
  $distros = @(& $wsl -l -q 2>$null | ForEach-Object { ("$_" -replace "`0", "").Trim() } | Where-Object { $_ })
}
if (-not $distros -or $distros.Count -eq 0) { Fail "No Linux distribution is registered with WSL." }
Write-Host "Distributions: $($distros -join ', ')"

# 3. The engine. Every distro that already has it is used as is; otherwise it is installed into the first one.
# It is installed for the distribution's default user, never forced to root: on a normal install that is the account
# the app should run as, and the integrated terminal then behaves like a normal shell. A distribution created with
# --no-launch (as above) has root as its default user, so it still works there.
Say "Looking for the FreeHand engine"
$probe = 'for p in "$HOME/.local/bin/freehand" /root/.local/bin/freehand /usr/local/bin/freehand; do [ -x "$p" ] && echo "$p" && exit 0; done; command -v freehand 2>/dev/null; exit 0'
$target = $null
$engine = $null
$asRoot = $false
foreach ($distro in $distros) {
  $found = (& $wsl -d $distro --exec sh -c $probe 2>$null | Out-String).Trim()
  if (-not $found) {
    # An engine installed earlier by this app for root is still accepted.
    $found = (& $wsl -d $distro -u root --exec sh -c $probe 2>$null | Out-String).Trim()
    if ($found) { $asRoot = $true }
  }
  if ($found) { Write-Host "Found $found in $distro"; $engine = $found; $target = $distro; break }
}
if (-not $target) {
  $target = $distros[0]
  Say "Installing FreeHand in $target for its default user (this needs the internet)"
  & $wsl -d $target -- bash -lc $install
  if ($LASTEXITCODE -ne 0) { Fail "The FreeHand installer failed. Check the network connection and run setup again." }
  $engine = (& $wsl -d $target --exec sh -c $probe 2>$null | Out-String).Trim()
  if (-not $engine) {
    $engine = (& $wsl -d $target -u root --exec sh -c $probe 2>$null | Out-String).Trim()
    if ($engine) { $asRoot = $true }
  }
}
if (-not $engine) { Fail "The engine was installed but could not be found. Run this setup again." }

Say "Checking the installation"
$identity = @("-d", $target)
if ($asRoot) { $identity += @("-u", "root") }
$version = (& $wsl @identity --exec $engine --version 2>&1 | Out-String).Trim()
Write-Host "$engine"
Write-Host $version
if ($LASTEXITCODE -ne 0 -or -not $version) { Fail "The engine did not answer. Run this setup again." }

Write-Host ""
Write-Host "Setup finished. Close this window and open FreeHand again." -ForegroundColor Green
Write-Host "Press Enter to close this window." -ForegroundColor Yellow
Read-Host | Out-Null
