<div align="center">

<img src="app/assets/icons/logo.svg" width="88" height="88" alt="Foldjay" />

# Foldjay

A free, open-source native desktop studio for offline AI background removal, image compression, format conversion, and resizing.

[![Release](https://img.shields.io/github/v/release/helson-lin/Jevet?include_prereleases&style=flat-square)](https://github.com/helson-lin/Jevet/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/helson-lin/Jevet/total?style=flat-square)](https://github.com/helson-lin/Jevet/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/helson-lin/Jevet/build.yml?branch=main&style=flat-square)](https://github.com/helson-lin/Jevet/actions/workflows/build.yml)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue?style=flat-square)](#requirements)
[![License](https://img.shields.io/github/license/helson-lin/Jevet?style=flat-square)](LICENSE)

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

</div>

---

## Screenshots

![Foldjay on macOS showing the original photo and the AI cutout in a split preview](design/screenshots/macos-background-removal.webp)

## Features

- **Offline AI Background Removal**: 6 built-in segmentation models with high-resolution RGB-preserving cutout compositing, live split-view comparison, optional hard-edge cutoff threshold, and solid backdrop swatches.
- **Hardware-Accelerated Inference**: Uses the ONNX Runtime 1.21.0 C API with **CoreML** on macOS, **DirectML** on Windows, and **CUDA** on Linux, automatically falling back to CPU when a GPU provider is unavailable.
- **Image Compression, Conversion & Resizing**: Export to PNG, JPEG, WebP, BMP, GIF, QOI, and ICO (plus HEIC, HEIF, AVIF, and TIFF input on macOS) with quality controls, Lanczos scaling, and aspect-ratio lock.
- **Batch Queue Workflow**: Drag and drop or pick multiple images into a shared queue across all four tools, with instant switching, single or batch export, and undo support.
- **Native Desktop Experience**: Built with [NSH](https://nsh.dev) on native OS widgets (AppKit, Win32, GTK 4) and a compact [Blood](https://github.com/anomalyco/blood) native core (`jevet_core`), localized in English, Simplified Chinese, and Japanese with System / Light / Dark themes.

## Built-in Models

Models are downloaded on demand inside **Settings → AI Models** and verified with RFC 1321 MD5 checksums:

| Model | Input Resolution | Size | Best For |
| --- | --- | --- | --- |
| `silueta` | 320×320 | 44.2 MB | Fast & lightweight for everyday objects |
| `rmbg-1.4` | 1024×1024 | 176 MB | Best all-around accuracy for people, hair, and products (Recommended) |
| `u2net` | 320×320 | 176 MB | General-purpose balance of speed and quality |
| `u2net_human_seg` | 320×320 | 176 MB | Portrait and full-body human segmentation |
| `isnet-general-use` | 1024×1024 | 176 MB | High-resolution details, fine edges, and fur |
| `bria-rmbg-2.0` | 1024×1024 | 1.02 GB | Studio-grade edge precision (higher memory usage) |

## Installation

Download the latest release from [GitHub Releases](https://github.com/helson-lin/Jevet/releases):

| Platform | Package | Notes |
| --- | --- | --- |
| **macOS (Apple Silicon)** | `Foldjay-macos-arm64.dmg` / `.zip` | Drag `Foldjay.app` into `Applications` |
| **Windows (x64)** | `Foldjay-setup.exe` | Standard Windows installer (Recommended) |
| **Windows (x64)** | `Foldjay-windows-x64.zip` | Portable build, extract and run |

After launching Foldjay, follow the onboarding guide or open **Settings → AI Models** to download a cutout model.

> [!TIP]
> Pre-release macOS builds are ad-hoc signed. If macOS Gatekeeper blocks the first launch, right-click `Foldjay.app` → **Open**, or run `xattr -cr /Applications/Foldjay.app`.

## Requirements

| OS | Minimum Version | Acceleration |
| --- | --- | --- |
| **macOS** | macOS 12+ (Apple Silicon / Intel) | CoreML / CPU |
| **Windows** | Windows 10+ (x64) | DirectML / CPU |
| **Linux** | x64 desktop with GTK 4 | CUDA / CPU |

- **Memory**: 8 GB+ recommended (16 GB recommended for `bria-rmbg-2.0`)
- **Disk Space**: 2 GB+ free space for offline AI models

## Privacy & Offline Design

- **100% Local Processing**: Every image decode, resize, conversion, and AI cutout runs locally on your machine. No images or telemetry are ever uploaded.
- **Explicit Network Access Only**: Network requests occur only when you explicitly download a model or open an external link.
- **Free & Open Source**: Foldjay is completely free under AGPL-3.0. Do not pay third parties for this software; report unauthorized paid copies in [Issues](https://github.com/helson-lin/Jevet/issues).

## Architecture

```text
app/App.tsx + app/src/             NSH native desktop UI (TSX + Tailwind)
   │
   ▼
app/ext/jevet-native/              Rust nshm bridge (blocking pool + libloading)
   │
   ▼
core/ (jevet_core cdylib)          Blood v0.0.25 core (image ops, MD5, model catalog)
   │
   ▼
ONNX Runtime 1.21.0 (C API)        Dynamic loading (CoreML / DirectML / CUDA / CPU)
```

For implementation details, see [app/README.md](app/README.md) and [core/README.md](core/README.md).

## Building from Source & Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for prerequisites (Blood, NSH, Rust), local setup scripts, test commands (`nsh check`, `nsh build`, `nsh test`), and macOS/Windows packaging instructions.

## License

Released under the [GNU AGPL v3.0](LICENSE).
