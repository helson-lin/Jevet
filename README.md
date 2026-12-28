<div align="center">

<img src="app/assets/icons/logo.svg" width="96" height="96" alt="Foldjay" />

# Foldjay 叠羽

在本机为图片抠图、压缩、转换格式和调整尺寸。免费开源，支持批量处理。

[![GitHub license](https://img.shields.io/github/license/helson-lin/Jevet)](https://github.com/helson-lin/Jevet/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/helson-lin/Jevet)](https://github.com/helson-lin/Jevet/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/helson-lin/Jevet)](https://github.com/helson-lin/Jevet/network)
[![GitHub issues](https://img.shields.io/github/issues/helson-lin/Jevet)](https://github.com/helson-lin/Jevet/issues)

[English](README.en.md) | [中文](README.md)

</div>

---

## ⚠️ 重要声明

**Foldjay 是完全免费的开源软件，任何人都可以永久免费使用！**

- 🚫 **切勿为此软件付费**！如有人向您收费，请立即[举报](https://github.com/helson-lin/Jevet/issues)
- 💝 如果这个软件对您有帮助，欢迎 [Star ⭐](https://github.com/helson-lin/Jevet) 支持项目
- 🤝 欢迎贡献代码、反馈问题或建议功能改进

## ✨ 功能特性

### 🖼️ 图片转码 / 压缩 / 尺寸调整
- **多格式支持**：PNG、JPEG、WEBP、BMP、GIF、QOI、ICO（macOS 支持 HEIC 输入）
- **灵活参数**：质量控制、尺寸缩放与裁剪模式（`contain` / `cover` / `fill` / `inside`）、透明背景填充
- **批量处理**：原生并行处理多张图片，快速预览与一键导出

### 🎯 AI 智能抠图（离线）
- **内置多模型目录**：
  - `rmbg-1.4` - 综合效果优秀，适用于人物、动物、物体
  - `bria-rmbg-2.0` - 精度更高，适合高质量抠图
  - `u2net` - 通用场景预训练模型，速度与质量均衡
  - `u2net_human_seg` - 针对人像分割优化
  - `silueta` - 轻量版模型（约 44 MB），启动与推理快
  - `isnet-general-use` - 新一代通用前景分割模型
- **硬件加速推理**：基于 ONNX Runtime C API，支持 **CoreML**（macOS）、**DirectML**（Windows）、**CUDA**（Linux），并自动回退 CPU
- **智能模型管理**：应用内下载、RFC 1321 MD5 完整性校验、高分辨率保留原图 RGB 抠图

### 🛠️ 原生桌面体验
- **原生 UI 架构**：基于 **NSH（Native Shell）** 渲染原生窗口（macOS AppKit / Windows Win32 / Linux GTK4）
- **低内存占用**：核心图像处理与推理封装为单个 **Blood `cdylib`** 原生动态库（`jevet_core`）
- **国际化与主题**：中英文界面切换、明暗主题切换

## 💻 系统要求

| 系统 | 说明 | 硬件加速 |
| --- | --- | --- |
| 🍎 **macOS** | macOS 12+（Apple Silicon / Intel） | CoreML / CPU |
| 🪟 **Windows** | Windows 10+（x64） | DirectML / CPU |
| 🐧 **Linux** | x64 桌面发行版（GTK4） | CUDA / CPU |

- **内存**：建议 8 GB+（使用 `bria-rmbg-2.0` 等大模型建议 16 GB）
- **磁盘空间**：至少预留 2 GB 用于存放离线 AI 模型

## 🚀 快速开始

### 下载安装包（推荐）
1. 前往 [Releases 页面](https://github.com/helson-lin/Jevet/releases) 下载对应平台产物：
   - **macOS**：`Foldjay-macos-arm64.dmg`（或 `.zip`）
   - **Windows**：`Foldjay-setup.exe`（安装程序）或 `Foldjay-windows-x64.zip`（便携版）
2. 安装并启动应用
3. 在应用内下载所需的 AI 模型即可离线使用

### 从源码运行

开发前置依赖：
1. **Blood `v0.0.25+`**：https://github.com/anomalyco/blood
2. **NSH CLI**：https://nsh.dev
3. **Rust / Cargo**：https://rustup.rs

#### macOS / Linux
```bash
git clone https://github.com/helson-lin/Jevet.git Foldjay
cd Foldjay

# 编译 Blood 核心库、下载 ONNX Runtime 1.21.0 与默认 silueta 模型
./app/scripts/setup-local.sh

# 启动应用
cd app && nsh run
```

#### Windows（PowerShell）
```powershell
git clone https://github.com/helson-lin/Jevet.git Foldjay
cd Foldjay

# 编译 Blood 核心 DLL、下载 ONNX Runtime 1.21.0 与默认 silueta 模型
.\app\scripts\setup-local.ps1

# 启动应用
cd app
nsh run
```

### 打包发布

详见 [app/README.md](app/README.md) 与 [.github/workflows/build.yml](.github/workflows/build.yml)：

```bash
cd app
nsh check
nsh package --target macos --out dist   # 或 windows / linux
```

> 打包后需将 `libjevet_core.{dylib,dll,so}` 与 `libonnxruntime.{dylib,dll,so}` 放入应用包内（macOS 放于 `Contents/Frameworks/`，Windows 放于 `Foldjay.exe` 同级目录；Windows 若需生成包含 DLL 的安装程序，使用 Inno Setup `ISCC.exe` 重新编译 `app\dist\Foldjay.iss`）。

## 📁 项目结构

```text
Foldjay/
├── app/                         # NSH 原生桌面客户端（TSX + Tailwind）
│   ├── App.tsx                  # 应用入口
│   ├── nsh.json                 # NSH 应用配置
│   ├── src/                     # 界面组件、状态管理与国际化
│   ├── ext/jevet-native/        # Rust nshm 桥接层（动态加载 jevet_core）
│   ├── assets/                  # 图标与应用资源
│   └── scripts/                 # 本地环境准备与编译脚本
├── core/                        # Blood 原生核心库（cdylib）
│   ├── src/                     # 图像处理、ONNX 抠图、MD5、模型管理
│   ├── csrc/ort_shim.c          # ONNX Runtime C API 适配层
│   └── tests/                   # C-ABI 集成测试
├── design/                      # 品牌与视觉设计稿
└── .github/workflows/build.yml  # macOS & Windows 自动构建与发布流水线
```

更多开发与 API 细节请参阅 [app/README.md](app/README.md) 和 [core/README.md](core/README.md)。

## 🛠️ 技术栈

- **客户端框架**：[NSH (Native Shell)](https://nsh.dev)（TSX + Tailwind，原生桌面渲染）
- **原生桥接**：Rust `nshm` + `libloading`
- **核心引擎**：[Blood](https://github.com/anomalyco/blood) (`jevet_core` C11 ABI `cdylib`)
- **AI 推理**：[ONNX Runtime](https://onnxruntime.ai/)（1.21.0 C API）

## ❓ 常见问题

<details>
<summary><strong>Q：所有图片处理都在本地完成吗？会上传数据吗？</strong></summary>

**A：** 是的，Foldjay 完全离线运行。所有图片转码、压缩和 AI 抠图均在本地设备完成，不会上传您的任何图片或隐私数据（仅在您主动下载模型时访问模型下载地址）。
</details>

<details>
<summary><strong>Q：模型下载慢或失败怎么办？</strong></summary>

**A：** 可检查网络环境，或手动下载对应 `.onnx` 模型放到应用设置中指定的模型目录，程序会自动执行 MD5 校验。
</details>

<details>
<summary><strong>Q：大图抠图内存占用过高怎么办？</strong></summary>

**A：** 建议切换为轻量模型（如 `silueta` 或 `u2net`），并减少同时处理的图片数量。
</details>

## 📄 开源协议

本项目基于 [AGPL-3.0](LICENSE) 协议开源。

## 📞 联系与反馈

- **项目仓库**：[github.com/helson-lin/Jevet](https://github.com/helson-lin/Jevet)
- **问题反馈**：[Issues](https://github.com/helson-lin/Jevet/issues)
- **维护者**：[@helson-lin](https://github.com/helson-lin)
