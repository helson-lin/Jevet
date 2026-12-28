# Jevet NSH Client (`app/`)

Cross-platform **Native Shell (NSH)** desktop client written in **TSX + Tailwind** (`App.tsx`, `src/`) backed by a thin **Rust `nshm`** bridge (`ext/jevet-native`) that dynamically loads the **Blood `jevet_core` cdylib** (`../core`).

## Layered Architecture

```text
app/App.tsx + app/src/{ui,store,pages}/      TSX + Tailwind (QuickJS)
   │  typed imports from "jevet-native" (.nsh/types/jevet-native.d.ts)
   ▼
app/ext/jevet-native/                        Thin Rust nshm bridge
   │  nsh_core::prelude::blocking(...) + libloading + RAII BloodThreadGuard
   ▼
core/dist/libjevet_core.{dylib,so,dll}       Blood v0.0.25 cdylib (~1.6 MB)
   │  pure-Blood pkg/image + RFC 1321 MD5 + dlopen/LoadLibraryW
   ▼
libonnxruntime.{dylib,so,dll}                ONNX Runtime C API (CPU / CoreML / DirectML / CUDA)
```

## Run Locally on Your Computer

### Prerequisites

1. **Blood `v0.0.25+`** (`blood`): https://github.com/anomalyco/blood
2. **NSH CLI** (`nsh`):
   - macOS / Linux: `curl -fsSL https://nsh.longbridge.com/install.sh | sh`
   - Windows: see https://nsh.longbridge.com
3. **Rust / Cargo** (`cargo`): https://rustup.rs (used by NSH to compile `ext/jevet-native`; first run compiles the NSH host crates once and caches them in `app/target/`)

### One-Command Setup (macOS / Linux)

Builds `core/dist/libjevet_core.{dylib,so}`, downloads **ONNX Runtime 1.21.0** matching your OS/arch, and downloads **`silueta.onnx`** (44.2 MB, MIT) into `app/.local-runtime/` (gitignored):

```bash
./app/scripts/setup-local.sh
cd app && nsh run
```

Or pass `--run` to launch right after setup (`--no-model` skips downloading `silueta.onnx`):

```bash
./app/scripts/setup-local.sh --run
```

### One-Command Setup (Windows PowerShell)

```powershell
.\app\scripts\setup-local.ps1
cd app
nsh run
```

### Auto-Discovery Rules

At startup, `ext/jevet-native` automatically discovers your local binaries and models without manually configuring paths:

| Resource | Search Order |
| --- | --- |
| **Blood core (`libjevet_core`)** | `JEVET_CORE_LIB` → next to app binary / `Contents/Frameworks/` → `core/dist/` |
| **ONNX Runtime (`libonnxruntime`)** | `JEVET_ORT_LIB` → next to app binary / `Contents/Frameworks/` → `app/.local-runtime/onnxruntime/lib/` → Homebrew (`/opt/homebrew/lib`) / `/usr/local/lib` |
| **Models directory** | `JEVET_MODEL_DIR` → `app/.local-runtime/models/` (if present) → OS app data dir (`models/`) |

You can override any path anytime inside the app's **Settings** tab.

## Development & Verification Commands

```bash
cd app
nsh check          # cargo check ext/jevet-native + TypeScript check against generated .d.ts
nsh build          # bundle TSX + verify static Tailwind classes & capabilities
nsh test           # cargo test ext/jevet-native + headless App.test.tsx
nsh run            # launch native desktop app (AppKit on macOS / Win32 on Windows / GTK4 on Linux)
```

## Packaging Standalone Installers

```bash
cd app
nsh package --target macos
nsh package --target windows
nsh package --target linux
```

Place `libjevet_core.{dylib,dll,so}` and `libonnxruntime.{dylib,dll,so}` next to the app binary (or in `Contents/Frameworks/` on macOS); `ext/jevet-native` loads them dynamically without `LD_LIBRARY_PATH` / `DYLD_LIBRARY_PATH`.
