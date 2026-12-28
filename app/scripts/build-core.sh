#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
CORE_DIR="$REPO_ROOT/core"

case "$(uname -s)" in
  Darwin) LIB_NAME="libjevet_core.dylib" ;;
  MINGW*|MSYS*|CYGWIN*) LIB_NAME="jevet_core.dll" ;;
  *) LIB_NAME="libjevet_core.so" ;;
esac

cd "$CORE_DIR"
mkdir -p dist
blood pkg lock
blood check --all-errors
blood lint
blood test --engine native
blood build jevet_core --emit cdylib --emit-header "./dist/jevet_core.h" -o "./dist/$LIB_NAME"
echo "Built Blood cdylib -> $CORE_DIR/dist/$LIB_NAME"
