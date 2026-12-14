# One-Click Installer for EffectCraft Studio Suite (Windows)
# Copies the ScriptUI Hub panel and compiled .wasm effect plugins into %APPDATA%\EffectCraft

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppDataEC = Join-Path $env:APPDATA "EffectCraft"
$PlugInsDest = Join-Path $AppDataEC "Plug-ins"
$PanelsDest = Join-Path $AppDataEC "Scripts\ScriptUI Panels"
$StartupDest = Join-Path $AppDataEC "Scripts\Startup"

New-Item -ItemType Directory -Force -Path $PlugInsDest | Out-Null
New-Item -ItemType Directory -Force -Path $PanelsDest | Out-Null
New-Item -ItemType Directory -Force -Path $StartupDest | Out-Null

$WasmFiles = Get-ChildItem -Path (Join-Path $RepoRoot "dist\Plug-ins") -Filter "*.wasm"
foreach ($f in $WasmFiles) {
  Copy-Item -Force $f.FullName (Join-Path $PlugInsDest $f.Name)
  Write-Host "Installed WASM effect: $($f.Name)"
}

$PanelSrc = Join-Path $RepoRoot "dist\Scripts\ScriptUI Panels\EffectCraft Studio Hub.jsx"
$PanelDest = Join-Path $PanelsDest "EffectCraft Studio Hub.jsx"
$InstalledPlugInsUnix = $PlugInsDest.Replace("\", "/")
$PanelText = [System.IO.File]::ReadAllText($PanelSrc).Replace(
  'var DEFAULT_PLUGINS_HINT = "E:/after effects plugins/dist/Plug-ins";',
  "var DEFAULT_PLUGINS_HINT = `"$InstalledPlugInsUnix`";"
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
  Write-Host "Installed Startup Script: EffectCraft_Studio_AutoLoad.jsx (bound to $InstalledPlugInsUnix)"
}

Write-Host "`nDone! Next steps:"
Write-Host "1. Open EffectCraft."
Write-Host "2. Open Window -> EffectCraft Studio Hub.jsx (it auto-loads all $($WasmFiles.Count) .wasm plugins!)."
Write-Host "3. Or double-click launch-visual-browser.bat for the CapCut-style Visual Preview Browser."
