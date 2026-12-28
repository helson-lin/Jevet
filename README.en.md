<div align="center">

<img src="app/assets/icons/logo.svg" width="96" height="96" alt="Foldjay" />

# Foldjay

Remove backgrounds, compress, convert, and resize images locally — one at a time or in batches. Free and open source.

[![GitHub license](https://img.shields.io/github/license/helson-lin/Jevet)](https://github.com/helson-lin/Jevet/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/helson-lin/Jevet)](https://github.com/helson-lin/Jevet/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/helson-lin/Jevet)](https://github.com/helson-lin/Jevet/network)
[![GitHub issues](https://img.shields.io/github/issues/helson-lin/Jevet)](https://github.com/helson-lin/Jevet/issues)

[English](README.en.md) | [中文](README.md)

</div>

---

## ⚠️ Important Notice

**Foldjay is completely free and open-source. Everyone can use it forever for free.**

- 🚫 Do not pay anyone for this software. If someone charges you, please [report it](https://github.com/helson-lin/Jevet/issues)
- 💝 If you find it helpful, please [Star ⭐ the project](https://github.com/helson-lin/Jevet)
- 🤝 Contributions, bug reports, and feature suggestions are welcome

## ✨ Features

### 🖼️ Image Transcoding, Compression & Resizing
- **Formats**: PNG, JPEG, WEBP, BMP, GIF, QOI, ICO (plus HEIC input on macOS)
- **Custom controls**: Quality, resize & crop fit modes (`contain` / `cover` / `fill` / `inside`), alpha background flattening
- **Batch processing**: Process multiple images locally with instant preview and one-click export

### 🎯 Offline AI Background Removal
- **Built-in model catalog**:
  - `rmbg-1.4` - Strong all-around quality for people, animals, and objects
  - `bria-rmbg-2.0` - Higher accuracy for demanding cutouts
  - `u2net` - General-purpose pretrained model with balanced speed and quality
  - `u2net_human_seg` - Optimized for portrait/human segmentation
  - `silueta` - Lightweight model (~44 MB) for fast startup and inference
  - `isnet-general-use` - Next-generation general foreground segmentation model
- **Hardware-accelerated inference**: Powered by the ONNX Runtime C API with **CoreML** (macOS), **DirectML** (Windows), and **CUDA** (Linux), with automatic CPU fallback
- **Model management**: In-app downloads, RFC 1321 MD5 verification, and high-resolution RGB-preserving cutout compositing

### 🛠️ Native Desktop Experience
- **Native UI**: Built with **NSH (Native Shell)** rendering native desktop windows (AppKit on macOS, Win32 on Windows, GTK4 on Linux)
- **Compact native core**: Image processing and inference live in a single **Blood `cdylib`** (`jevet_core`)
- **i18n & themes**: Chinese / English interface and light / dark themes

## 💻 System Requirements

| OS | Requirement | Acceleration |
| --- | --- | --- |
| 🍎 **macOS** | macOS 12+ (Apple Silicon / Intel) | CoreML / CPU |
| 🪟 **Windows** | Windows 10+ (x64) | DirectML / CPU |
| 🐧 **Linux** | x64 desktop (GTK4) | CUDA / CPU |

- **Memory**: 8 GB+ recommended (16 GB recommended for larger models such as `bria-rmbg-2.0`)
- **Storage**: At least 2 GB free space for offline AI models

## 🚀 Quick Start

### Download (Recommended)
1. Download the build for your OS from the [Releases page](https://github.com/helson-lin/Jevet/releases):
   - **macOS**: `Foldjay-macos-arm64.dmg` (or `.zip`)
   - **Windows**: `Foldjay-setup.exe` (installer) or `Foldjay-windows-x64.zip` (portable)
2. Install and launch Foldjay
3. Download your preferred AI model inside the app and start processing offline

### Run from Source

Prerequisites:
1. **Blood `v0.0.25+`**: https://github.com/anomalyco/blood
2. **NSH CLI**: https://nsh.dev
3. **Rust / Cargo**: https://rustup.rs

#### macOS / Linux
```bash
git clone https://github.com/helson-lin/Jevet.git Foldjay
cd Foldjay

# Build Blood cdylib, fetch ONNX Runtime 1.21.0, and download silueta.onnx
./app/scripts/setup-local.sh

# Launch the desktop app
cd app && nsh run
```

#### Windows (PowerShell)
```powershell
git clone https://github.com/helson-lin/Jevet.git Foldjay
cd Foldjay

# Build Blood core DLL, fetch ONNX Runtime 1.21.0, and download silueta.onnx
.\app\scripts\setup-local.ps1

# Launch the desktop app
cd app
nsh run
```

### Packaging

See [app/README.md](app/README.md) and [.github/workflows/build.yml](.github/workflows/build.yml):

```bash
cd app
nsh check
nsh package --target macos --out dist   # or windows / linux
```

> Bundle `libjevet_core.{dylib,dll,so}` and `libonnxruntime.{dylib,dll,so}` with the packaged binary (`Contents/Frameworks/` on macOS, alongside `Foldjay.exe` on Windows; on Windows, recompile `app\dist\Foldjay.iss` with Inno Setup `ISCC.exe` after copying the DLLs so `Foldjay-setup.exe` includes them).

## 📁 Project Structure

```text
Foldjay/
├── app/                         # NSH native desktop client (TSX + Tailwind)
│   ├── App.tsx                  # App entry point
│   ├── nsh.json                 # NSH manifest
│   ├── src/                     # UI components, store, and i18n
│   ├── ext/jevet-native/        # Thin Rust nshm bridge loading jevet_core
│   ├── assets/                  # App icons and assets
│   └── scripts/                 # Local setup and build scripts
├── core/                        # Blood native core library (cdylib)
│   ├── src/                     # Image ops, ONNX rembg, MD5, model catalog
│   ├── csrc/ort_shim.c          # ONNX Runtime C API shim
│   └── tests/                   # C-ABI integration tests
├── design/                      # Brand and visual design assets
└── .github/workflows/build.yml  # macOS & Windows CI build and release pipeline
```

For more architecture and API details, see [app/README.md](app/README.md) and [core/README.md](core/README.md).

## 🛠️ Tech Stack

- **Desktop client**: [NSH (Native Shell)](https://nsh.dev) (TSX + Tailwind on native OS widgets)
- **Native bridge**: Rust `nshm` + `libloading`
- **Core engine**: [Blood](https://github.com/anomalyco/blood) (`jevet_core` C11 ABI `cdylib`)
- **AI inference**: [ONNX Runtime](https://onnxruntime.ai/) (1.21.0 C API)

## ❓ FAQ

<details>
<summary><strong>Q: Is everything processed locally? Is any data uploaded?</strong></summary>

**A:** Yes. Foldjay runs completely offline — all image processing and AI background removal happen locally on your machine, and no images or personal data are uploaded (network access is only used when you explicitly download a model).
</details>

<details>
<summary><strong>Q: Model download fails or is slow?</strong></summary>

**A:** Check your network connection, or manually place the `.onnx` model file into the model directory configured in Settings; Foldjay will verify it via MD5 automatically.
</details>

<details>
<summary><strong>Q: High memory usage on very large images?</strong></summary>

**A:** Switch to a lighter model (`silueta` or `u2net`) and reduce the number of images processed simultaneously.
</details>

## 📄 License

Released under [AGPL-3.0](LICENSE).

## 📞 Contact

- **Repository**: [github.com/helson-lin/Jevet](https://github.com/helson-lin/Jevet)
- **Issues**: [github.com/helson-lin/Jevet/issues](https://github.com/helson-lin/Jevet/issues)
- **Maintainer**: [@helson-lin](https://github.com/helson-lin)
