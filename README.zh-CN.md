<div align="center">

<img src="app/assets/icons/logo.svg" width="88" height="88" alt="Foldjay" />

# Foldjay 叠羽

免费、开源的原生桌面图片工作室，支持离线 AI 抠图、图片压缩、格式转换与尺寸调整。

[![Release](https://img.shields.io/github/v/release/helson-lin/Jevet?include_prereleases&style=flat-square)](https://github.com/helson-lin/Jevet/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/helson-lin/Jevet/total?style=flat-square)](https://github.com/helson-lin/Jevet/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/helson-lin/Jevet/build.yml?branch=main&style=flat-square)](https://github.com/helson-lin/Jevet/actions/workflows/build.yml)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue?style=flat-square)](#系统要求)
[![License](https://img.shields.io/github/license/helson-lin/Jevet?style=flat-square)](LICENSE)

[English](README.md) · **简体中文** · [日本語](README.ja.md)

</div>

---

## 软件截图

![Foldjay 叠羽在 macOS 上分屏对比原图和 AI 抠图结果](design/screenshots/macos-background-removal.webp)

## 功能特性

- **离线 AI 智能抠图**：内置 6 款主流前景分割模型，高分辨率保留原图 RGB 细节，支持实时分屏对比、硬边缘阈值调节与自定义背景色填充。
- **硬件加速推理**：基于 ONNX Runtime 1.21.0 C API，支持 macOS **CoreML**、Windows **DirectML** 与 Linux **CUDA**，硬件不可用时自动回退至 CPU。
- **图片压缩、转码与尺寸调整**：支持导出 PNG、JPEG、WebP、BMP、GIF、QOI、ICO（macOS 支持 HEIC、HEIF、AVIF、TIFF 输入），提供质量控制、Lanczos 缩放与宽高比锁定。
- **批量队列工作流**：拖拽或选择多张图片进入四项工具共享队列，支持快捷切换、单张/整批导出与操作撤销。
- **原生桌面体验**：基于 [NSH](https://nsh.dev) 原生桌面组件（AppKit / Win32 / GTK 4）与轻量 [Blood](https://github.com/anomalyco/blood) 原生核心（`jevet_core`），支持简体中文 / English / 日本語以及跟随系统 / 浅色 / 深色主题。

## 内置模型

所有模型均可在 **设置 → AI 模型** 内按需下载，并自动执行 RFC 1321 MD5 完整性校验：

| 模型 | 输入分辨率 | 体积 | 适用场景 |
| --- | --- | --- | --- |
| `silueta` | 320×320 | 44.2 MB | 轻量极速，适合日常物体与简单背景 |
| `rmbg-1.4` | 1024×1024 | 176 MB | 综合精度高，人物、发丝与电商图（推荐） |
| `u2net` | 320×320 | 176 MB | 通用场景，速度与质量均衡 |
| `u2net_human_seg` | 320×320 | 176 MB | 人像专精，证件照、半身与全身人物 |
| `isnet-general-use` | 1024×1024 | 176 MB | 高清细节，复杂轮廓与毛发 |
| `bria-rmbg-2.0` | 1024×1024 | 1.02 GB | 工作室级边缘精度（内存占用较高） |

## 下载与安装

前往 [GitHub Releases](https://github.com/helson-lin/Jevet/releases) 下载对应平台安装包：

| 平台 | 安装包 | 说明 |
| --- | --- | --- |
| **macOS（Apple Silicon）** | `Foldjay-macos-arm64.dmg` / `.zip` | 将 `Foldjay.app` 拖入「应用程序」目录 |
| **Windows（x64）** | `Foldjay-setup.exe` | 标准 Windows 安装程序（推荐） |
| **Windows（x64）** | `Foldjay-windows-x64.zip` | 免安装便携压缩包，解压即用 |

首次启动后，按引导或前往 **设置 → AI 模型** 下载至少一个抠图模型即可离线使用。

> [!TIP]
> 预发布版 macOS 安装包使用本地 ad-hoc 签名。若首次打开遇到系统拦截，可右键 `Foldjay.app` 选择「打开」，或在终端执行 `xattr -cr /Applications/Foldjay.app`。

## 系统要求

| 操作系统 | 最低版本 | 硬件加速 |
| --- | --- | --- |
| **macOS** | macOS 12+（Apple Silicon / Intel） | CoreML / CPU |
| **Windows** | Windows 10+（x64） | DirectML / CPU |
| **Linux** | x64 桌面发行版（GTK 4） | CUDA / CPU |

- **内存**：建议 8 GB 及以上（使用 `bria-rmbg-2.0` 建议 16 GB）
- **磁盘空间**：建议预留 2 GB 以上用于存放离线 AI 模型

## 隐私与离线设计

- **100% 本地处理**：所有图片解码、压缩、转码、缩放与 AI 抠图均在本机完成，绝不上传任何图片或遥测数据。
- **仅在显式操作时联网**：仅在您主动下载模型或点击外部链接时访问网络。
- **永久免费开源**：本项目基于 AGPL-3.0 协议完全免费开源，请勿向任何第三方付费购买；如遇收费倒卖，欢迎在 [Issues](https://github.com/helson-lin/Jevet/issues) 反馈。

## 架构概览

```text
app/App.tsx + app/src/             NSH 原生桌面界面（TSX + Tailwind）
   │
   ▼
app/ext/jevet-native/              Rust nshm 桥接层（阻塞任务池 + libloading）
   │
   ▼
core/ (jevet_core cdylib)          Blood v0.0.25 核心库（图像处理、MD5、模型目录）
   │
   ▼
ONNX Runtime 1.21.0 (C API)        动态加载（CoreML / DirectML / CUDA / CPU）
```

更多模块与 API 说明请参阅 [app/README.md](app/README.md) 与 [core/README.md](core/README.md)。

## 从源码构建与参与贡献

前置依赖（Blood、NSH、Rust）、本地初始化脚本、测试命令（`nsh check` / `nsh build` / `nsh test`）以及 macOS / Windows 打包流程请参阅 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 开源协议

本项目基于 [GNU AGPL v3.0](LICENSE) 开源协议发布。
