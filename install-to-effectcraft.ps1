<#
.SYNOPSIS
Non-destructive installer for EffectCraft Studio Suite (Stable v0.10.0 & Canary v0.26.0+).
.PARAMETER Target
"stable" (default, %APPDATA%\EffectCraft) or "canary" (%APPDATA%\EffectCraft-Canary).
.PARAMETER EnableAbi2
Install ABI-2 temporal multi-frame plug-ins from dist\Plug-ins-ABI2 alongside ABI-1 plug-ins.
.PARAMETER Backup
Create a timestamped backup ZIP archive of the existing target folder in .\backups\ before installing.
#>
param(
  [ValidateSet("stable", "canary")]
  [string]$Target = "stable",
  [switch]$EnableAbi2,
  [switch]$Backup
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$FolderName = if ($Target -eq "canary") { "EffectCraft-Canary" } else { "EffectCraft" }
$AppDataEC = Join-Path $env:APPDATA $FolderName
$PlugInsDest = Join-Path $AppDataEC "Plug-ins"
$PlugInsAbi2Dest = Join-Path $AppDataEC "Plug-ins-ABI2"
$PanelsDest = Join-Path $AppDataEC "Scripts\ScriptUI Panels"
$StartupDest = Join-Path $AppDataEC "Scripts\Startup"

New-Item -ItemType Directory -Force -Path $AppDataEC | Out-Null
New-Item -ItemType Directory -Force -Path $PlugInsDest | Out-Null
New-Item -ItemType Directory -Force -Path $PanelsDest | Out-Null
New-Item -ItemType Directory -Force -Path $StartupDest | Out-Null

if ($Backup) {
  $BackupsDir = Join-Path $RepoRoot "backups"
  New-Item -ItemType Directory -Force -Path $BackupsDir | Out-Null
  $Stamp = (Get-Date).ToString("yyyyMMdd-HHmmss")
  $BackupZip = Join-Path $BackupsDir "effectcraft-$Target-$Stamp.zip"
  $StageBackup = Join-Path $RepoRoot "temp\backup_stage_$Stamp"
  New-Item -ItemType Directory -Force -Path $StageBackup | Out-Null
  foreach ($sub in @("Plug-ins", "Plug-ins-ABI2", "Scripts")) {
    $srcSub = Join-Path $AppDataEC $sub
    if (Test-Path $srcSub) {
      Copy-Item -Recurse -Force $srcSub (Join-Path $StageBackup $sub)
    }
  }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  if (Test-Path $BackupZip) { Remove-Item -Force $BackupZip }
  [System.IO.Compression.ZipFile]::CreateFromDirectory($StageBackup, $BackupZip)
  Remove-Item -Recurse -Force $StageBackup
  Write-Host "Backup created: $BackupZip"
}

$WasmFiles = Get-ChildItem -Path (Join-Path $RepoRoot "dist\Plug-ins") -Filter "*.wasm"
$LockedFiles = @()
foreach ($f in $WasmFiles) {
  try {
    Copy-Item -Force $f.FullName (Join-Path $PlugInsDest $f.Name)
  } catch {
    $LockedFiles += $f.Name
  }
}
Write-Host "Installed $($WasmFiles.Count - $LockedFiles.Count)/$($WasmFiles.Count) ABI-1 WASM effects -> $PlugInsDest"

$Abi2Count = 0
if ($EnableAbi2 -or $Target -eq "canary") {
  $Abi2SrcDir = Join-Path $RepoRoot "dist\Plug-ins-ABI2"
  if (Test-Path $Abi2SrcDir) {
    New-Item -ItemType Directory -Force -Path $PlugInsAbi2Dest | Out-Null
    $Abi2Files = Get-ChildItem -Path $Abi2SrcDir -Filter "*.wasm"
    foreach ($f in $Abi2Files) {
      Copy-Item -Force $f.FullName (Join-Path $PlugInsAbi2Dest $f.Name)
      $Abi2Count++
    }
    $LibManifest = Join-Path $Abi2SrcDir "plugin-library-manifest.json"
    if (Test-Path $LibManifest) {
      Copy-Item -Force $LibManifest (Join-Path $PlugInsAbi2Dest "plugin-library-manifest.json")
    }
    Write-Host "Installed $Abi2Count ABI-2 temporal WASM effects -> $PlugInsAbi2Dest"
  }
}

$MediaDest = Join-Path $AppDataEC "Media"
$TexSrc = Join-Path $RepoRoot "assets\textures\editorial"
if (Test-Path $TexSrc) {
  $TexDest = Join-Path $MediaDest "textures\editorial"
  New-Item -ItemType Directory -Force -Path $TexDest | Out-Null
  Copy-Item -Force "$TexSrc\*" $TexDest
  Write-Host "Installed CC0 editorial textures -> $TexDest"
}
$LutsSrc = Join-Path $RepoRoot "assets\luts"
if (Test-Path $LutsSrc) {
  $LutsDest = Join-Path $MediaDest "luts"
  New-Item -ItemType Directory -Force -Path $LutsDest | Out-Null
  Copy-Item -Force "$LutsSrc\*" $LutsDest
  Write-Host "Installed Rec.709 LUT pack -> $LutsDest"
}

$PanelSrc = Join-Path $RepoRoot "dist\Scripts\ScriptUI Panels\EffectCraft Studio Hub.jsx"
$PanelDest = Join-Path $PanelsDest "EffectCraft Studio Hub.jsx"
$InstalledPlugInsUnix = $PlugInsDest.Replace("\", "/")
$InstalledTexUnix = (Join-Path $MediaDest "textures\editorial").Replace("\", "/")
$InstalledLutsUnix = (Join-Path $MediaDest "luts").Replace("\", "/")
$PanelText = [System.IO.File]::ReadAllText($PanelSrc).Replace(
  'var DEFAULT_PLUGINS_HINT = "E:/after effects plugins/dist/Plug-ins";',
  "var DEFAULT_PLUGINS_HINT = `"$InstalledPlugInsUnix`";"
).Replace(
  'var DEFAULT_TEXTURE_HINT = "E:/after effects plugins/assets/textures/editorial";',
  "var DEFAULT_TEXTURE_HINT = `"$InstalledTexUnix`";"
).Replace(
  'var DEFAULT_LUTS_HINT = "E:/after effects plugins/assets/luts";',
  "var DEFAULT_LUTS_HINT = `"$InstalledLutsUnix`";"
)
[System.IO.File]::WriteAllText($PanelDest, $PanelText, [System.Text.UTF8Encoding]::new($false))
Write-Host "Installed ScriptUI Panel: EffectCraft Studio Hub.jsx (bound to $InstalledPlugInsUnix)"

$StartupSrc = Join-Path $RepoRoot "dist\Scripts\Startup\EffectCraft_Studio_AutoLoad.jsx"
if (Test-Path $StartupSrc) {
  $StartupFileDest = Join-Path $StartupDest "EffectCraft_Studio_AutoLoad.jsx"
  $StartupText = [System.IO.File]::ReadAllText($StartupSrc).Replace(
    'var DEFAULT_PLUGINS_HINT = "E:/after effects plugins/dist/Plug-ins";',
    "var DEFAULT_PLUGINS_HINT = `"$InstalledPlugInsUnix`";"
  )
  [System.IO.File]::WriteAllText($StartupFileDest, $StartupText, [System.Text.UTF8Encoding]::new($false))
  Write-Host "Installed Startup Auto-Loader: EffectCraft_Studio_AutoLoad.jsx"
}

if ($Target -eq "canary") {
  $PkgManifest = @{
    format = "effectcraft-install-package"
    target = "canary"
    minHostVersion = "0.26.0"
    installCommands = @(
      @{ method = "engine.execute"; params = @{ command = "effect.plugins.load"; params = @{ folder = $InstalledPlugInsUnix } } },
      @{ method = "engine.execute"; params = @{ command = "effect.plugins.load"; params = @{ folder = $PlugInsAbi2Dest.Replace("\", "/") } } }
    )
    abi2Enabled = $true
  } | ConvertTo-Json -Depth 5
  [System.IO.File]::WriteAllText((Join-Path $AppDataEC "studio-install-package.json"), $PkgManifest, [System.Text.UTF8Encoding]::new($false))
  Write-Host "Wrote Canary one-shot install package descriptor -> $AppDataEC\studio-install-package.json"
}

if ($LockedFiles.Count -gt 0) {
  Write-Warning "Close EffectCraft to update locked plugin file(s): $($LockedFiles -join ', ')"
}

Write-Host "`nDone ($Target target)! Launch with:"
if ($Target -eq "canary") {
  Write-Host "  npm start -- --canary"
} else {
  Write-Host "  npm start -- --stable   (or double-click launch-visual-browser.bat)"
}
