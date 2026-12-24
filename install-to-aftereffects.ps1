<#
.SYNOPSIS
Non-destructive installer for Adobe After Effects (2022-2025+).
Installs the native ES3 ScriptUI panel ("EffectCraft Studio Hub (After Effects).jsx")
plus CC0 editorial textures and Rec.709 LUTs into each user After Effects profile folder.
No Administrator privileges required.
.PARAMETER Version
Optional specific AE profile version folder (e.g., "25.6"). Defaults to latest installed.
#>
param(
  [string]$Version = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$PanelSrc = Join-Path $RepoRoot "dist\Scripts\ScriptUI Panels\EffectCraft Studio Hub (After Effects).jsx"

if (-not (Test-Path $PanelSrc)) {
  throw "Missing AE panel build at $PanelSrc. Run 'npm run build:scriptui' first."
}

$AeRoot = Join-Path $env:APPDATA "Adobe\After Effects"
if (-not (Test-Path $AeRoot)) {
  throw "No Adobe After Effects user folder found at $AeRoot. Launch After Effects once first."
}

$Targets = @()
if ($Version) {
  $p = Join-Path $AeRoot $Version
  if (-not (Test-Path $p)) { throw "After Effects version folder not found: $p" }
  $Targets += Get-Item $p
} else {
  $Targets = Get-ChildItem -Path $AeRoot -Directory | Where-Object { $_.Name -match '^\d+\.\d+' } | Sort-Object Name -Descending
  if ($Targets.Count -eq 0) { throw "No versioned Adobe After Effects folders found under $AeRoot." }
}

foreach ($t in $Targets) {
  $PanelsDest = Join-Path $t.FullName "Scripts\ScriptUI Panels"
  $MediaDest = Join-Path $t.FullName "Media"
  New-Item -ItemType Directory -Force -Path $PanelsDest | Out-Null

  $TexSrc = Join-Path $RepoRoot "assets\textures\editorial"
  if (Test-Path $TexSrc) {
    $TexDest = Join-Path $MediaDest "textures\editorial"
    New-Item -ItemType Directory -Force -Path $TexDest | Out-Null
    Copy-Item -Force "$TexSrc\*" $TexDest
  }

  $LutsSrc = Join-Path $RepoRoot "assets\luts"
  if (Test-Path $LutsSrc) {
    $LutsDest = Join-Path $MediaDest "luts"
    New-Item -ItemType Directory -Force -Path $LutsDest | Out-Null
    Copy-Item -Force "$LutsSrc\*" $LutsDest
  }

  $PanelDest = Join-Path $PanelsDest "EffectCraft Studio Hub (After Effects).jsx"
  $TexUnix = (Join-Path $MediaDest "textures\editorial").Replace("\", "/")
  $LutsUnix = (Join-Path $MediaDest "luts").Replace("\", "/")
  $PanelText = [System.IO.File]::ReadAllText($PanelSrc).Replace(
    'var DEFAULT_TEXTURE_HINT = "E:/after effects plugins/assets/textures/editorial";',
    "var DEFAULT_TEXTURE_HINT = `"$TexUnix`";"
  ).Replace(
    'var DEFAULT_LUTS_HINT = "E:/after effects plugins/assets/luts";',
    "var DEFAULT_LUTS_HINT = `"$LutsUnix`";"
  )
  [System.IO.File]::WriteAllText($PanelDest, $PanelText, [System.Text.UTF8Encoding]::new($false))
  Write-Host "Installed After Effects $($t.Name) panel -> $PanelDest"
}

Write-Host "`nDone! Open Adobe After Effects and follow these 2 steps:"
Write-Host "  1. Edit -> Preferences -> Scripting & Expressions -> check 'Allow Scripts to Write Files and Access Network'"
Write-Host "  2. Window -> EffectCraft Studio Hub (After Effects).jsx (dock anywhere!)"
Write-Host "`nNote: Native EffectCraft .wasm shaders automatically fall back to built-in Adobe After Effects effects."
