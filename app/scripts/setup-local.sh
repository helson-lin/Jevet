#!/usr/bin/env bash
set -euo pipefail

# One-command local setup for Jevet (Blood cdylib + ONNX Runtime 1.21.0 + silueta.onnx).
# Works on macOS (arm64 / x86_64) and Linux (x86_64 / aarch64).
#
# Usage:
#   ./app/scripts/setup-local.sh              # build core + download ORT 1.21.0 + download silueta.onnx
#   ./app/scripts/setup-local.sh --no-model   # skip downloading silueta.onnx
#   ./app/scripts/setup-local.sh --skip-tests # skip `blood test` during core build
#   ./app/scripts/setup-local.sh --run        # launch `nsh run` right after setup

ORT_VERSION="1.21.0"
SILUETA_URL="https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx"

SKIP_MODEL=0
SKIP_TESTS=0
RUN_AFTER=0

for arg in "$@"; do
  case "$arg" in
    --no-model) SKIP_MODEL=1 ;;
    --skip-tests) SKIP_TESTS=1 ;;
    --run) RUN_AFTER=1 ;;
    -h|--help)
      sed -n '4,12p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$APP_DIR/.." && pwd)"
CORE_DIR="$REPO_ROOT/core"
RUNTIME_DIR="$APP_DIR/.local-runtime"
ORT_DIR="$RUNTIME_DIR/onnxruntime"
MODEL_DIR="$RUNTIME_DIR/models"

# Make sure default install locations are on PATH
export PATH="$HOME/.blood/bin:$HOME/.local/bin:$HOME/.cargo/bin:$PATH"

check_tool() {
  local bin="$1"
  local hint="$2"
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "Missing required tool: $bin" >&2
    echo "  Install hint: $hint" >&2
    return 1
  fi
}

echo "==> Checking prerequisites (blood, nsh, cargo)..."
MISSING=0
check_tool blood "https://github.com/anomalyco/blood (v0.0.25+)" || MISSING=1
check_tool nsh "curl -fsSL https://nsh.longbridge.com/install.sh | sh" || MISSING=1
check_tool cargo "https://rustup.rs" || MISSING=1
if [ "$MISSING" -ne 0 ]; then
  exit 1
fi

OS="$(uname -s)"
ARCH="$(uname -m)"

case "$OS" in
  Darwin)
    CORE_LIB="libjevet_core.dylib"
    ORT_LIB="libonnxruntime.dylib"
    case "$ARCH" in
      arm64) ORT_ARCHIVE="onnxruntime-osx-arm64-${ORT_VERSION}.tgz" ;;
      x86_64) ORT_ARCHIVE="onnxruntime-osx-x86_64-${ORT_VERSION}.tgz" ;;
      *) echo "Unsupported macOS arch: $ARCH" >&2; exit 1 ;;
    esac
    ;;
  Linux)
    CORE_LIB="libjevet_core.so"
    ORT_LIB="libonnxruntime.so"
    case "$ARCH" in
      x86_64) ORT_ARCHIVE="onnxruntime-linux-x64-${ORT_VERSION}.tgz" ;;
      aarch64|arm64) ORT_ARCHIVE="onnxruntime-linux-aarch64-${ORT_VERSION}.tgz" ;;
      *) echo "Unsupported Linux arch: $ARCH" >&2; exit 1 ;;
    esac
    ;;
  *)
    echo "Unsupported OS for bash script: $OS (on Windows, run app/scripts/setup-local.ps1)" >&2
    exit 1
    ;;
esac

echo "==> [1/3] Building Blood cdylib ($CORE_LIB)..."
(
  cd "$CORE_DIR"
  mkdir -p dist
  blood pkg lock
  blood check --all-errors
  if [ "$SKIP_TESTS" -eq 0 ]; then
    blood test --engine native
  fi
  blood build jevet_core --emit cdylib --emit-header "./dist/jevet_core.h" -o "./dist/$CORE_LIB"
)
echo "    Built $CORE_DIR/dist/$CORE_LIB"

echo "==> [2/3] Ensuring ONNX Runtime $ORT_VERSION ($ORT_LIB)..."
mkdir -p "$ORT_DIR"
if [ -f "$ORT_DIR/lib/$ORT_LIB" ]; then
  echo "    Already present: $ORT_DIR/lib/$ORT_LIB"
else
  TMP_TGZ="$RUNTIME_DIR/$ORT_ARCHIVE"
  ORT_URL="https://github.com/microsoft/onnxruntime/releases/download/v${ORT_VERSION}/${ORT_ARCHIVE}"
  echo "    Downloading $ORT_URL ..."
  curl -fL --progress-bar "$ORT_URL" -o "$TMP_TGZ"
  rm -rf "$ORT_DIR"
  mkdir -p "$ORT_DIR"
  tar -xzf "$TMP_TGZ" -C "$ORT_DIR" --strip-components=1
  rm -f "$TMP_TGZ"
  echo "    Extracted ONNX Runtime -> $ORT_DIR/lib/$ORT_LIB"
fi

if [ "$SKIP_MODEL" -eq 0 ]; then
  echo "==> [3/3] Ensuring silueta.onnx (44.2 MB, MIT)..."
  mkdir -p "$MODEL_DIR"
  if [ -f "$MODEL_DIR/silueta.onnx" ]; then
    echo "    Already present: $MODEL_DIR/silueta.onnx"
  else
    echo "    Downloading $SILUETA_URL ..."
    curl -fL --progress-bar "$SILUETA_URL" -o "$MODEL_DIR/silueta.onnx.tmp"
    mv "$MODEL_DIR/silueta.onnx.tmp" "$MODEL_DIR/silueta.onnx"
    echo "    Saved -> $MODEL_DIR/silueta.onnx"
  fi
else
  echo "==> [3/3] Skipped model download (--no-model)"
fi

echo ""
echo "Local runtime ready!"
echo "  Blood core : $CORE_DIR/dist/$CORE_LIB"
echo "  ONNX RT    : $ORT_DIR/lib/$ORT_LIB"
echo "  Models dir : $MODEL_DIR"
echo ""

if [ "$RUN_AFTER" -eq 1 ]; then
  echo "==> Launching Jevet NSH app..."
  cd "$APP_DIR"
  exec nsh run
else
  echo "Next step:"
  echo "  cd app && nsh run"
fi
