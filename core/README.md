# `jevet_core` — Blood Native Core (`cdylib`)

Native C11 ABI core library for **Foldjay**, written in **Blood (`v0.0.25`)**.
Replaces Node.js `sharp`, `png2icons`, and `onnxruntime-node` with a single ~1.4 MB shared library (`libjevet_core.{so,dylib,dll}`) that loads `libonnxruntime` dynamically via `dlopen` / `LoadLibraryW`.

## Capabilities

- **Image Processing (`src/image_ops.blood`)**: Pure-Blood `pkg/image` probing, resize/crop (`contain` / `cover` / `fill` / `inside`, Lanczos / Bicubic / Bilinear / Nearest), alpha background flattening, format transcoding (`png`, `jpeg`, `webp`, `bmp`, `gif`, `qoi`, `ico`).
- **ONNX Background Removal (`src/rembg.blood`, `csrc/ort_shim.c`)**:
  - Cross-platform `dlopen` / `LoadLibraryW` loading of ONNX Runtime (`1.21.x` C API).
  - Thread-safe 3-slot LRU `OrtSession` cache (`jevet_ort_session_warmup`, `jevet_ort_clear_cache`).
  - Hardware EP probing (`CoreML` on macOS, `DirectML` on Windows, `CUDA` on Linux) with automatic CPU fallback.
  - Auto-detection of input/output tensor names, spatial dimensions, and `NCHW`/`NHWC` layout.
  - High-resolution RGB-preserving cutout (upsamples only the alpha mask via Lanczos), optional hard alpha threshold, and optional solid hex background replacement.
- **Model Registry & Integrity (`src/models.blood`, `src/md5.blood`)**:
  - Built-in catalog of all 6 Foldjay models (`u2net`, `u2net_human_seg`, `silueta`, `isnet-general-use`, `rmbg-1.4`, `bria-rmbg-2.0`).
  - Pure-Blood RFC 1321 MD5 verification with `.md5` sidecar cache.

## Build & Test

```bash
cd core

# 1. Lock Blood dependencies & typecheck + lint
blood pkg lock
blood check --all-errors
blood lint

# 2. Run Blood native unit tests (15 tests)
blood test --engine native

# 3. Build shared library + auto-generated C11 header
mkdir -p dist
blood build jevet_core --emit cdylib --emit-header ./dist/jevet_core.h -o ./dist/libjevet_core.so
# macOS: -o ./dist/libjevet_core.dylib
# Windows: -o ./dist/jevet_core.dll

# 4. Run end-to-end C-ABI integration tests
gcc -O2 -Wall -Wextra -Werror -I./dist ./tests/cabi_integration_test.c \
  -L./dist -ljevet_core -Wl,-rpath,'$ORIGIN' -o ./dist/cabi_integration_test
./dist/cabi_integration_test /path/to/libonnxruntime.so /path/to/model_dir /path/to/sample.jpg
```

## Exported C11 API (`dist/jevet_core.h`)

All byte-slice parameters use Blood's standard `(const uint8_t* ptr, size_t len)` pair (UTF-8, no NUL termination required). Every function returns `>= 0` on success (or byte count written to `out_buf`) and a negative error code on failure (call `jevet_last_error` for the thread-local error message).

| Function | Purpose |
| --- | --- |
| `jevet_version(out, cap)` | Returns semantic version string (`"0.1.0"`) |
| `jevet_last_error(out, cap)` | Reads calling thread's last error message (`cap=0` queries length) |
| `jevet_ort_init(lib_path)` | Dynamically loads `libonnxruntime.{so,dylib,dll}` |
| `jevet_ort_session_warmup(model_path, threads, use_gpu)` | Loads & caches an ONNX session |
| `jevet_ort_cached_sessions()` | Returns cached session count (`0..3`) |
| `jevet_ort_clear_cache()` | Releases all cached ONNX sessions |
| `jevet_probe_image_file(in_path, json_out, cap)` | Inspects image metadata (`ImageInfo` JSON) |
| `jevet_compress_file(in_path, out_path, opts_json, res_json, cap)` | Resizes/transcodes/compresses image (`CompressOptions` → `CompressResult`) |
| `jevet_remove_bg_file(model_path, in_path, out_path, opts_json, res_json, cap)` | Runs ONNX background removal (`RemoveBgOptions` → `RemoveBgResult`) |
| `jevet_models_scan(model_dir, json_out, cap)` | Scans model directory & checks MD5 (`ModelScanReport` JSON) |
| `jevet_verify_md5(file_path, expected_md5)` | Returns `1` (match), `0` (mismatch/missing), `<0` (error) |

### Error Codes

| Code | Meaning |
| ---: | --- |
| `-1` | `ERR_INVALID_UTF8` |
| `-2` | `ERR_INVALID_JSON` |
| `-3` | `ERR_INVALID_ARGUMENT` |
| `-4` | `ERR_IO` |
| `-5` | `ERR_IMAGE` |
| `-6` | `ERR_BUFFER_TOO_SMALL` |
| `-10` | `ERR_ORT_NOT_INIT` |
| `-11` | `ERR_ORT_LOAD` |
| `-12` | `ERR_ORT_SESSION` |
| `-13` | `ERR_ORT_INFERENCE` |

### Threading Note for Foreign Callers (NSH / NSGo / Swift / C)

Call `blood_thread_enter()` once on a foreign worker thread before invoking `jevet_*` and `blood_thread_leave()` before that thread exits (both are declared in `jevet_core.h`).
