# One-command local setup for Jevet on Windows (Blood cdylib + ONNX Runtime 1.21.0 + silueta.onnx).
# Usage:
#   .\app\scripts\setup-local.ps1
#   .\app\scripts\setup-local.ps1 -NoModel
#   .\app\scripts\setup-local.ps1 -SkipTests
#   .\app\scripts\setup-local.ps1 -Run

param(
    [switch]$NoModel,
    [switch]$SkipTests,
    [switch]$Run
)

$ErrorActionPreference = "Stop"

$OrtVersion = "1.21.0"
$SiluetaUrl = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppDir = Resolve-Path (Join-Path $ScriptDir "..")
$RepoRoot = Resolve-Path (Join-Path $AppDir "..")
$CoreDir = Join-Path $RepoRoot "core"
$RuntimeDir = Join-Path $AppDir ".local-runtime"
$OrtDir = Join-Path $RuntimeDir "onnxruntime"
$ModelDir = Join-Path $RuntimeDir "models"

function Require-Tool($Name, $Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        Write-Error "Missing required tool: $Name`n  Install hint: $Hint"
        exit 1
    }
}

Write-Host "==> Checking prerequisites (blood, nsh, cargo)..."
Require-Tool "blood" "https://github.com/anomalyco/blood (v0.0.25+)"
Require-Tool "nsh" "https://nsh.longbridge.com"
Require-Tool "cargo" "https://rustup.rs"

$Arch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLower()
if ($Arch -eq "arm64") {
    $OrtArchive = "onnxruntime-win-arm64-$OrtVersion.zip"
} else {
    $OrtArchive = "onnxruntime-win-x64-$OrtVersion.zip"
}

Write-Host "==> [1/3] Building Blood cdylib (jevet_core.dll)..."
Push-Location $CoreDir
try {
    New-Item -ItemType Directory -Force -Path "dist" | Out-Null
    & blood pkg lock
    & blood check --all-errors
    if (-not $SkipTests) {
        & blood test --engine native
    }
    & blood build jevet_core --emit cdylib --emit-header "./dist/jevet_core.h" -o "./dist/jevet_core.dll"
} finally {
    Pop-Location
}

Write-Host "==> [2/3] Ensuring ONNX Runtime $OrtVersion (onnxruntime.dll)..."
$OrtDll = Join-Path $OrtDir "lib\onnxruntime.dll"
if (Test-Path $OrtDll) {
    Write-Host "    Already present: $OrtDll"
} else {
    New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
    $TmpZip = Join-Path $RuntimeDir $OrtArchive
    $OrtUrl = "https://github.com/microsoft/onnxruntime/releases/download/v$OrtVersion/$OrtArchive"
    Write-Host "    Downloading $OrtUrl ..."
    Invoke-WebRequest -Uri $OrtUrl -OutFile $TmpZip
    if (Test-Path $OrtDir) { Remove-Item -Recurse -Force $OrtDir }
    $ExtractTmp = Join-Path $RuntimeDir "_ort_extract"
    if (Test-Path $ExtractTmp) { Remove-Item -Recurse -Force $ExtractTmp }
    Expand-Archive -Path $TmpZip -DestinationPath $ExtractTmp -Force
    $Inner = Get-ChildItem -Directory $ExtractTmp | Select-Object -First 1
    Move-Item -Path $Inner.FullName -Destination $OrtDir
    Remove-Item -Recurse -Force $ExtractTmp, $TmpZip
    Write-Host "    Extracted ONNX Runtime -> $OrtDll"
}

if (-not $NoModel) {
    Write-Host "==> [3/3] Ensuring silueta.onnx (44.2 MB, MIT)..."
    New-Item -ItemType Directory -Force -Path $ModelDir | Out-Null
    $SiluetaPath = Join-Path $ModelDir "silueta.onnx"
    if (Test-Path $SiluetaPath) {
        Write-Host "    Already present: $SiluetaPath"
    } else {
        Write-Host "    Downloading $SiluetaUrl ..."
        Invoke-WebRequest -Uri $SiluetaUrl -OutFile "$SiluetaPath.tmp"
        Move-Item -Force "$SiluetaPath.tmp" $SiluetaPath
        Write-Host "    Saved -> $SiluetaPath"
    }
}

Write-Host ""
Write-Host "Local runtime ready!"
Write-Host "  Blood core : $CoreDir\dist\jevet_core.dll"
Write-Host "  ONNX RT    : $OrtDll"
Write-Host "  Models dir : $ModelDir"
Write-Host ""

if ($Run) {
    Set-Location $AppDir
    & nsh run
} else {
    Write-Host "Next step:"
    Write-Host "  cd app; nsh run"
}
