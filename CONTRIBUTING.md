# Contributing to Foldjay

Thank you for your interest in contributing to Foldjay! This guide covers local setup, verification, packaging, and pull request conventions.

## Prerequisites

1. **Blood `v0.0.25+`**: https://github.com/anomalyco/blood
2. **NSH CLI**: https://nsh.dev
3. **Rust / Cargo**: https://rustup.rs (compiles `app/ext/jevet-native` and NSH host targets)
4. **Windows installer packaging only**: [Inno Setup 6](https://jrsoftware.org/isinfo.php) (`ISCC.exe`, pre-installed on GitHub Actions `windows-latest`)

## Local Setup

### macOS / Linux

```bash
git clone https://github.com/helson-lin/Jevet.git Foldjay
cd Foldjay

# Builds core/dist/libjevet_core.{dylib,so}, fetches ONNX Runtime 1.21.0,
# and downloads silueta.onnx into app/.local-runtime/
./app/scripts/setup-local.sh

# Launch the native desktop app
cd app && nsh run
```

Pass `--no-model` to skip downloading `silueta.onnx`, or `--skip-tests` to skip `blood test`.

### Windows (PowerShell)

```powershell
git clone https://github.com/helson-lin/Jevet.git Foldjay
cd Foldjay

# Builds core\dist\jevet_core.dll, fetches ONNX Runtime 1.21.0,
# and downloads silueta.onnx into app\.local-runtime\
.\app\scripts\setup-local.ps1

# Launch the native desktop app
cd app
nsh run
```

## Verification & Tests

Run these checks before opening a pull request:

```bash
# 1. Blood core library checks & native tests
cd core
blood pkg lock
blood check --all-errors
blood test --engine native

# 2. NSH app typecheck, static Tailwind/capability check & headless UI tests
cd ../app
nsh check
nsh build
nsh test
```

## Packaging Releases

Full CI packaging steps are defined in [`.github/workflows/build.yml`](.github/workflows/build.yml).

### macOS

```bash
./app/scripts/setup-local.sh --no-model
cd app
nsh check
nsh package --target macos --sign - --out dist
cd ..

# Inject Blood core & ONNX Runtime into Contents/Frameworks/ and re-sign ad-hoc
APP_BUNDLE="$(find app/dist -maxdepth 2 -name '*.app' -type d | head -n 1)"
mkdir -p "$APP_BUNDLE/Contents/Frameworks"
cp -f core/dist/libjevet_core.dylib "$APP_BUNDLE/Contents/Frameworks/"
cp -a app/.local-runtime/onnxruntime/lib/libonnxruntime*.dylib "$APP_BUNDLE/Contents/Frameworks/"
codesign --force --deep --sign - "$APP_BUNDLE"
```

### Windows (PowerShell)

```powershell
.\app\scripts\setup-local.ps1 -NoModel
Push-Location app
nsh check
nsh package --target windows --out dist
Pop-Location

# Copy native DLLs beside Foldjay.exe
$pkgDir = (Get-Item -LiteralPath "app\dist\Foldjay\Foldjay.exe").Directory.FullName
Copy-Item -Force "core\dist\jevet_core.dll" -Destination $pkgDir
Copy-Item -Force "app\.local-runtime\onnxruntime\lib\*.dll" -Destination $pkgDir

# Rebuild installer with Inno Setup 6 so Foldjay-setup.exe includes the DLLs
$release = (New-Item -ItemType Directory -Force -Path "release").FullName
$iscc = (Get-Command ISCC.exe -ErrorAction SilentlyContinue).Source
if (-not $iscc) { $iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" }
& $iscc /Q "/O$release" "app\dist\Foldjay.iss"
```

## Pull Request Guidelines

- Keep changes focused and well-scoped; include regression tests in `app/App.test.tsx` or `core/src/*_tests.blood` when fixing UI layout, platform behavior, or image processing bugs.
- Update `README.md`, `README.zh-CN.md`, and `README.ja.md` together when user-facing capabilities or supported platforms change.
- Follow conventional commit messages (e.g. `feat:`, `fix:`, `docs:`, `chore:`).
