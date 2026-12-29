<div align="center">

<img src="app/assets/icons/logo.svg" width="88" height="88" alt="Foldjay" />

# Foldjay

オフラインで高速に動作する、無料・オープンソースのネイティブデスクトップ画像処理・AI 背景透過スタジオ。

[![Release](https://img.shields.io/github/v/release/helson-lin/Jevet?include_prereleases&style=flat-square)](https://github.com/helson-lin/Jevet/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/helson-lin/Jevet/total?style=flat-square)](https://github.com/helson-lin/Jevet/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/helson-lin/Jevet/build.yml?branch=main&style=flat-square)](https://github.com/helson-lin/Jevet/actions/workflows/build.yml)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue?style=flat-square)](#動作環境)
[![License](https://img.shields.io/github/license/helson-lin/Jevet?style=flat-square)](LICENSE)

[English](README.md) · [简体中文](README.zh-CN.md) · **日本語**

</div>

---

## スクリーンショット

![macOS 版 Foldjay で元画像と AI による背景透過の結果を分割表示](design/screenshots/macos-background-removal.webp)

## 主な機能

- **オフライン AI 背景透過**：6 種類の前景セグメンテーションモデルを内蔵。元画像の RGB 解像度を維持した高精細な切り抜き、リアルタイム分割比較、エッジしきい値調整、単色背景プレビューに対応します。
- **ハードウェア加速推論**：ONNX Runtime 1.21.0 C API を採用し、macOS の **CoreML**、Windows の **DirectML**、Linux の **CUDA** に対応。利用できない環境では自動的に CPU へフォールバックします。
- **圧縮・形式変換・リサイズ**：PNG、JPEG、WebP、BMP、GIF、QOI、ICO 出力（macOS では HEIC / HEIF / AVIF / TIFF 入力に対応）、画質調整、Lanczos リサイズ、縦横比固定をサポートします。
- **一括処理ワークフロー**：ドラッグ＆ドロップまたはファイル選択で複数画像を共通キューに追加し、4 つのツールをシームレスに切り替えながら単体・一括書き出しが可能です。
- **ネイティブデスクトップ体験**：[NSH](https://nsh.dev)（AppKit / Win32 / GTK 4）と軽量な [Blood](https://github.com/anomalyco/blood) ネイティブコア（`jevet_core`）で構成。日本語 / 英語 / 簡体字中国語と、システム連動 / ライト / ダークテーマに対応しています。

## 内蔵モデル

モデルはアプリ内の **設定 → AI モデル** からオンデマンドでダウンロードでき、RFC 1321 MD5 により自動で整合性を検証します。

| モデル | 入力解像度 | サイズ | おすすめ用途 |
| --- | --- | --- | --- |
| `silueta` | 320×320 | 44.2 MB | 軽量・高速。日常的な被写体やシンプルな背景向け |
| `rmbg-1.4` | 1024×1024 | 176 MB | 人物・髪・商品画像に強い総合バランス型（おすすめ） |
| `u2net` | 320×320 | 176 MB | 速度と精度のバランスが良い汎用モデル |
| `u2net_human_seg` | 320×320 | 176 MB | 証明写真や人物ポートレートに特化 |
| `isnet-general-use` | 1024×1024 | 176 MB | 細かい輪郭や毛並みに強い高解像度モデル |
| `bria-rmbg-2.0` | 1024×1024 | 1.02 GB | スタジオ品質の精密エッジ（メモリ消費大きめ） |

## インストール

[GitHub Releases](https://github.com/helson-lin/Jevet/releases) からお使いの OS 向けパッケージをダウンロードしてください。

| プラットフォーム | パッケージ | 備考 |
| --- | --- | --- |
| **macOS (Apple Silicon)** | `Foldjay-macos-arm64.dmg` / `.zip` | `Foldjay.app` を `Applications` にドラッグ |
| **Windows (x64)** | `Foldjay-setup.exe` | 標準 Windows インストーラー（推奨） |
| **Windows (x64)** | `Foldjay-windows-x64.zip` | 解凍してそのまま使えるポータブル版 |

起動後、初回ガイドまたは **設定 → AI モデル** から必要なモデルをダウンロードするとオフラインで背景透過を利用できます。

> [!TIP]
> プレリリース版の macOS ビルドは ad-hoc 署名です。初回起動時に Gatekeeper でブロックされた場合は、`Foldjay.app` を右クリックして「開く」を選ぶか、`xattr -cr /Applications/Foldjay.app` を実行してください。

## 動作環境

| OS | 最小バージョン | ハードウェア加速 |
| --- | --- | --- |
| **macOS** | macOS 12+ (Apple Silicon / Intel) | CoreML / CPU |
| **Windows** | Windows 10+ (x64) | DirectML / CPU |
| **Linux** | GTK 4 対応の x64 デスクトップ | CUDA / CPU |

- **メモリ**：8 GB 以上推奨（`bria-rmbg-2.0` 利用時は 16 GB 推奨）
- **ストレージ**：オフライン AI モデル保存用に 2 GB 以上の空き容量

## プライバシーとオフライン設計

- **完全ローカル処理**：画像のデコード、リサイズ、形式変換、AI 背景透過はすべて端末内で完結し、画像や利用統計を外部へ送信しません。
- **明示的な操作時のみ通信**：モデルをダウンロードする際や外部リンクを開いた際のみネットワークを使用します。
- **完全無料・オープンソース**：AGPL-3.0 ライセンスの下で無料公開されています。有償での再配布を見かけた場合は [Issues](https://github.com/helson-lin/Jevet/issues) よりご報告ください。

## アーキテクチャ

```text
app/App.tsx + app/src/             NSH ネイティブ UI（TSX + Tailwind）
   │
   ▼
app/ext/jevet-native/              Rust nshm ブリッジ（ブロッキングプール + libloading）
   │
   ▼
core/ (jevet_core cdylib)          Blood v0.0.25 コア（画像処理・MD5・モデル管理）
   │
   ▼
ONNX Runtime 1.21.0 (C API)        動的ロード（CoreML / DirectML / CUDA / CPU）
```

各モジュールの詳細は [app/README.md](app/README.md) と [core/README.md](core/README.md) をご覧ください。

## ソースからのビルドとコントリビュート

必要なツールチェーン（Blood・NSH・Rust）、ローカル開発手順、テストコマンド（`nsh check` / `nsh build` / `nsh test`）、および macOS / Windows 向けパッケージング手順は [CONTRIBUTING.md](CONTRIBUTING.md) にまとめています。

## ライセンス

[GNU AGPL v3.0](LICENSE) ライセンスの下で公開されています。
