//! Dynamic C11 FFI loader for the Blood `jevet_core` shared library (`libjevet_core.{so,dylib,dll}`).
//!
//! Uses `libloading` so the crate compiles and runs cleanly across macOS, Windows, and Linux
//! without compile-time rpath coupling, and manages Blood's foreign-thread lifecycle via RAII.

use std::ffi::CStr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};

use libloading::Library;

use crate::types::{
    BloodComposeCutoutPayload, BloodCompressPayload, BloodMaskInferPayload, BloodRemoveBgPayload,
    ComposeCutoutOptions, ComposeCutoutResult, CompressOptions, CompressResult, CoreStatus,
    ImageInfo, MaskInferOptions, MaskInferResult, ModelScanReport, RemoveBgOptions, RemoveBgResult,
};

type FnVersion = unsafe extern "C" fn(*mut u8, usize) -> i64;
type FnLastError = unsafe extern "C" fn(*mut u8, usize) -> i64;
type FnOrtInit = unsafe extern "C" fn(*const u8, usize) -> i32;
type FnOrtWarmup = unsafe extern "C" fn(*const u8, usize, i32, i32) -> i32;
type FnOrtClearCache = unsafe extern "C" fn() -> i32;
type FnOrtCachedSessions = unsafe extern "C" fn() -> i32;
type FnProbeImage = unsafe extern "C" fn(*const u8, usize, *mut u8, usize) -> i64;
type FnCompressFile = unsafe extern "C" fn(
    *const u8,
    usize,
    *const u8,
    usize,
    *const u8,
    usize,
    *mut u8,
    usize,
) -> i64;
type FnRemoveBgFile = unsafe extern "C" fn(
    *const u8,
    usize,
    *const u8,
    usize,
    *const u8,
    usize,
    *const u8,
    usize,
    *mut u8,
    usize,
) -> i64;
type FnInferMaskFile = unsafe extern "C" fn(
    *const u8,
    usize,
    *const u8,
    usize,
    *const u8,
    usize,
    *const u8,
    usize,
    *mut u8,
    usize,
) -> i64;
type FnComposeCutoutFile = unsafe extern "C" fn(
    *const u8,
    usize,
    *const u8,
    usize,
    *const u8,
    usize,
    *const u8,
    usize,
    *mut u8,
    usize,
) -> i64;
type FnModelsScan = unsafe extern "C" fn(*const u8, usize, *mut u8, usize) -> i64;
type FnVerifyMd5 = unsafe extern "C" fn(*const u8, usize, *const u8, usize) -> i32;
type FnThreadEnter = unsafe extern "C" fn() -> i32;
type FnThreadLeave = unsafe extern "C" fn();
type FnLastTrapCode = unsafe extern "C" fn() -> i32;
type FnLastTrapMsg = unsafe extern "C" fn() -> *const std::ffi::c_char;

pub(crate) struct LoadedCore {
    _lib: Library,
    path: String,
    version: String,
    jevet_version: FnVersion,
    jevet_last_error: FnLastError,
    jevet_ort_init: FnOrtInit,
    jevet_ort_session_warmup: FnOrtWarmup,
    jevet_ort_clear_cache: FnOrtClearCache,
    jevet_ort_cached_sessions: FnOrtCachedSessions,
    jevet_probe_image_file: FnProbeImage,
    jevet_compress_file: FnCompressFile,
    jevet_remove_bg_file: FnRemoveBgFile,
    jevet_infer_mask_file: FnInferMaskFile,
    jevet_compose_cutout_file: FnComposeCutoutFile,
    jevet_models_scan: FnModelsScan,
    jevet_verify_md5: FnVerifyMd5,
    blood_thread_enter: FnThreadEnter,
    blood_thread_leave: FnThreadLeave,
    blood_last_trap_code: FnLastTrapCode,
    blood_last_trap_msg: FnLastTrapMsg,
}

// SAFETY: All function pointers live as long as `_lib` (which is held inside an `Arc`
// stored in a process-wide static). Blood's cdylib uses per-thread arenas registered via
// `blood_thread_enter` / `blood_thread_leave`, and ORT state in `ort_shim.c` is mutex-guarded.
unsafe impl Send for LoadedCore {}
unsafe impl Sync for LoadedCore {}

#[derive(Default)]
struct RuntimeHolder {
    core: Option<Arc<LoadedCore>>,
    ort_initialized: bool,
    ort_path: String,
}

fn holder() -> &'static Mutex<RuntimeHolder> {
    static HOLDER: OnceLock<Mutex<RuntimeHolder>> = OnceLock::new();
    HOLDER.get_or_init(|| Mutex::new(RuntimeHolder::default()))
}

struct BloodThreadGuard<'a> {
    core: &'a LoadedCore,
}

impl<'a> BloodThreadGuard<'a> {
    fn enter(core: &'a LoadedCore) -> Self {
        unsafe {
            (core.blood_thread_enter)();
        }
        Self { core }
    }

    fn check_trap(&self) -> Result<(), String> {
        let trap = unsafe { (self.core.blood_last_trap_code)() };
        if trap != 0 {
            let msg_ptr = unsafe { (self.core.blood_last_trap_msg)() };
            let msg = if msg_ptr.is_null() {
                format!("Blood runtime trap (code={trap})")
            } else {
                unsafe { CStr::from_ptr(msg_ptr) }
                    .to_string_lossy()
                    .into_owned()
            };
            return Err(format!("Blood cdylib trapped (code={trap}): {msg}"));
        }
        Ok(())
    }

    fn last_error(&self, fallback_code: i64) -> String {
        let mut buf = vec![0u8; 1024];
        let n = unsafe { (self.core.jevet_last_error)(buf.as_mut_ptr(), buf.len()) };
        if n > 0 {
            let len = (n as usize).min(buf.len());
            String::from_utf8_lossy(&buf[..len]).into_owned()
        } else {
            format!("jevet_core returned error code {fallback_code}")
        }
    }
}

impl Drop for BloodThreadGuard<'_> {
    fn drop(&mut self) {
        unsafe {
            (self.core.blood_thread_leave)();
        }
    }
}

/// Platform filename of the Blood core shared library.
pub fn core_library_filename() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "libjevet_core.dylib"
    }
    #[cfg(target_os = "windows")]
    {
        "jevet_core.dll"
    }
    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        "libjevet_core.so"
    }
}

/// Platform filename of the ONNX Runtime shared library.
pub fn ort_library_filename() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "libonnxruntime.dylib"
    }
    #[cfg(target_os = "windows")]
    {
        "onnxruntime.dll"
    }
    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        "libonnxruntime.so"
    }
}

/// Candidate paths searched automatically when no explicit `libjevet_core` path is given.
pub fn discover_core_candidates() -> Vec<PathBuf> {
    let fname = core_library_filename();
    let mut out = Vec::new();

    if let Ok(env_path) = std::env::var("JEVET_CORE_LIB") {
        let trimmed = env_path.trim();
        if !trimmed.is_empty() {
            out.push(PathBuf::from(trimmed));
        }
    }

    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            out.push(dir.join(fname));
            out.push(dir.join("lib").join(fname));
            #[cfg(target_os = "macos")]
            {
                if let Some(contents) = dir.parent() {
                    out.push(contents.join("Frameworks").join(fname));
                    out.push(contents.join("Resources").join(fname));
                }
            }
        }
    }

    // Repository / development tree fallbacks (relative to cwd or crate manifest dir)
    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    if let Some(repo_root) = manifest_dir.parent().and_then(Path::parent).and_then(Path::parent) {
        out.push(repo_root.join("core").join("dist").join(fname));
    }
    if let Ok(cwd) = std::env::current_dir() {
        out.push(cwd.join("core").join("dist").join(fname));
        out.push(cwd.join("..").join("core").join("dist").join(fname));
    }

    out
}

/// Candidate paths searched automatically when no explicit ONNX Runtime path is given.
pub fn discover_ort_candidates() -> Vec<PathBuf> {
    let fname = ort_library_filename();
    let mut out = Vec::new();

    if let Ok(env_path) = std::env::var("JEVET_ORT_LIB") {
        let trimmed = env_path.trim();
        if !trimmed.is_empty() {
            out.push(PathBuf::from(trimmed));
        }
    }

    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            out.push(dir.join(fname));
            out.push(dir.join("lib").join(fname));
            #[cfg(target_os = "macos")]
            {
                if let Some(contents) = dir.parent() {
                    out.push(contents.join("Frameworks").join(fname));
                    out.push(contents.join("Resources").join(fname));
                }
            }
        }
    }

    // Local development runtime downloaded by app/scripts/setup-local.{sh,ps1}
    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    if let Some(app_dir) = manifest_dir.parent().and_then(Path::parent) {
        out.push(
            app_dir
                .join(".local-runtime")
                .join("onnxruntime")
                .join("lib")
                .join(fname),
        );
    }
    if let Ok(cwd) = std::env::current_dir() {
        out.push(
            cwd.join(".local-runtime")
                .join("onnxruntime")
                .join("lib")
                .join(fname),
        );
        out.push(
            cwd.join("app")
                .join(".local-runtime")
                .join("onnxruntime")
                .join("lib")
                .join(fname),
        );
    }

    // Standard system / Homebrew locations
    #[cfg(target_os = "macos")]
    {
        out.push(PathBuf::from("/opt/homebrew/lib").join(fname));
        out.push(PathBuf::from("/usr/local/lib").join(fname));
    }
    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        out.push(PathBuf::from("/usr/local/lib").join(fname));
        out.push(PathBuf::from("/usr/lib").join(fname));
        out.push(PathBuf::from("/usr/lib/x86_64-linux-gnu").join(fname));
        out.push(PathBuf::from("/usr/lib/aarch64-linux-gnu").join(fname));
    }

    out
}

/// Resolves default ONNX model directory, preferring `JEVET_MODEL_DIR` or `app/.local-runtime/models`.
pub fn discover_default_model_dir(fallback_data_dir: &Path) -> PathBuf {
    if let Ok(env_dir) = std::env::var("JEVET_MODEL_DIR") {
        let trimmed = env_dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }

    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    if let Some(app_dir) = manifest_dir.parent().and_then(Path::parent) {
        let local_models = app_dir.join(".local-runtime").join("models");
        if local_models.is_dir() {
            return local_models;
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        for cand in [
            cwd.join(".local-runtime").join("models"),
            cwd.join("app").join(".local-runtime").join("models"),
        ] {
            if cand.is_dir() {
                return cand;
            }
        }
    }

    fallback_data_dir.join("models")
}

fn load_symbol<T: Copy>(lib: &Library, name: &[u8]) -> Result<T, String> {
    unsafe {
        lib.get::<T>(name)
            .map(|sym| *sym)
            .map_err(|e| format!("missing symbol {}: {e}", String::from_utf8_lossy(name)))
    }
}

fn open_core_at(path: &Path) -> Result<Arc<LoadedCore>, String> {
    let lib = unsafe { Library::new(path) }
        .map_err(|e| format!("failed to open {}: {e}", path.display()))?;

    let jevet_version: FnVersion = load_symbol(&lib, b"jevet_version\0")?;
    let jevet_last_error: FnLastError = load_symbol(&lib, b"jevet_last_error\0")?;
    let jevet_ort_init: FnOrtInit = load_symbol(&lib, b"jevet_ort_init\0")?;
    let jevet_ort_session_warmup: FnOrtWarmup = load_symbol(&lib, b"jevet_ort_session_warmup\0")?;
    let jevet_ort_clear_cache: FnOrtClearCache = load_symbol(&lib, b"jevet_ort_clear_cache\0")?;
    let jevet_ort_cached_sessions: FnOrtCachedSessions =
        load_symbol(&lib, b"jevet_ort_cached_sessions\0")?;
    let jevet_probe_image_file: FnProbeImage = load_symbol(&lib, b"jevet_probe_image_file\0")?;
    let jevet_compress_file: FnCompressFile = load_symbol(&lib, b"jevet_compress_file\0")?;
    let jevet_remove_bg_file: FnRemoveBgFile = load_symbol(&lib, b"jevet_remove_bg_file\0")?;
    let jevet_infer_mask_file: FnInferMaskFile = load_symbol(&lib, b"jevet_infer_mask_file\0")?;
    let jevet_compose_cutout_file: FnComposeCutoutFile =
        load_symbol(&lib, b"jevet_compose_cutout_file\0")?;
    let jevet_models_scan: FnModelsScan = load_symbol(&lib, b"jevet_models_scan\0")?;
    let jevet_verify_md5: FnVerifyMd5 = load_symbol(&lib, b"jevet_verify_md5\0")?;
    let blood_thread_enter: FnThreadEnter = load_symbol(&lib, b"blood_thread_enter\0")?;
    let blood_thread_leave: FnThreadLeave = load_symbol(&lib, b"blood_thread_leave\0")?;
    let blood_last_trap_code: FnLastTrapCode = load_symbol(&lib, b"blood_last_trap_code\0")?;
    let blood_last_trap_msg: FnLastTrapMsg = load_symbol(&lib, b"blood_last_trap_msg\0")?;

    let mut core = LoadedCore {
        _lib: lib,
        path: path.display().to_string(),
        version: String::new(),
        jevet_version,
        jevet_last_error,
        jevet_ort_init,
        jevet_ort_session_warmup,
        jevet_ort_clear_cache,
        jevet_ort_cached_sessions,
        jevet_probe_image_file,
        jevet_compress_file,
        jevet_remove_bg_file,
        jevet_infer_mask_file,
        jevet_compose_cutout_file,
        jevet_models_scan,
        jevet_verify_md5,
        blood_thread_enter,
        blood_thread_leave,
        blood_last_trap_code,
        blood_last_trap_msg,
    };

    let guard = BloodThreadGuard::enter(&core);
    let mut ver_buf = vec![0u8; 64];
    let n = unsafe { (core.jevet_version)(ver_buf.as_mut_ptr(), ver_buf.len()) };
    guard.check_trap()?;
    if n <= 0 {
        return Err(guard.last_error(n));
    }
    drop(guard);

    core.version = String::from_utf8_lossy(&ver_buf[..n as usize]).into_owned();
    Ok(Arc::new(core))
}

/// Ensures `libjevet_core` is loaded (optionally from an explicit path).
pub fn ensure_core_loaded(explicit_path: Option<&str>) -> Result<Arc<LoadedCore>, String> {
    let mut state = holder().lock().map_err(|_| "runtime lock poisoned".to_owned())?;
    if let Some(ref existing) = state.core {
        if explicit_path.is_none() {
            return Ok(Arc::clone(existing));
        }
        if let Some(p) = explicit_path {
            if p.trim().is_empty() || existing.path == p {
                return Ok(Arc::clone(existing));
            }
        }
    }

    if let Some(p) = explicit_path {
        let trimmed = p.trim();
        if !trimmed.is_empty() {
            let loaded = open_core_at(Path::new(trimmed))?;
            state.core = Some(Arc::clone(&loaded));
            return Ok(loaded);
        }
    }

    let candidates = discover_core_candidates();
    let mut tried = Vec::new();
    for cand in candidates {
        if cand.is_file() {
            match open_core_at(&cand) {
                Ok(loaded) => {
                    state.core = Some(Arc::clone(&loaded));
                    return Ok(loaded);
                }
                Err(e) => tried.push(format!("{}: {e}", cand.display())),
            }
        } else {
            tried.push(format!("{} (not found)", cand.display()));
        }
    }

    Err(format!(
        "could not locate {}; build `core/` with `blood build jevet_core --emit cdylib` or set JEVET_CORE_LIB. Checked: {}",
        core_library_filename(),
        tried.join("; ")
    ))
}

/// Returns current status of both `libjevet_core` and ONNX Runtime.
pub fn get_status() -> CoreStatus {
    let state = match holder().lock() {
        Ok(s) => s,
        Err(_) => return CoreStatus::default(),
    };
    match &state.core {
        Some(core) => {
            let guard = BloodThreadGuard::enter(core);
            let cached = unsafe { (core.jevet_ort_cached_sessions)() };
            drop(guard);
            CoreStatus {
                core_loaded: true,
                core_path: core.path.clone(),
                core_version: core.version.clone(),
                ort_initialized: state.ort_initialized,
                ort_path: state.ort_path.clone(),
                cached_sessions: cached.max(0),
            }
        }
        None => CoreStatus::default(),
    }
}

fn init_ort_at(core: &Arc<LoadedCore>, ort_lib_path: &str) -> Result<CoreStatus, String> {
    let guard = BloodThreadGuard::enter(core);
    let rc = unsafe { (core.jevet_ort_init)(ort_lib_path.as_ptr(), ort_lib_path.len()) };
    guard.check_trap()?;
    if rc != 0 {
        return Err(guard.last_error(rc as i64));
    }
    drop(guard);

    if let Ok(mut state) = holder().lock() {
        state.ort_initialized = true;
        state.ort_path = ort_lib_path.to_owned();
    }
    Ok(get_status())
}

/// Initializes ONNX Runtime inside Blood `jevet_core` from `explicit_path` (or auto-discovers it).
pub fn init_ort(explicit_path: Option<&str>) -> Result<CoreStatus, String> {
    let core = ensure_core_loaded(None)?;

    if let Some(p) = explicit_path {
        let trimmed = p.trim();
        if !trimmed.is_empty() {
            return init_ort_at(&core, trimmed);
        }
    }

    if let Ok(state) = holder().lock() {
        if state.ort_initialized {
            drop(state);
            return Ok(get_status());
        }
    }

    let candidates = discover_ort_candidates();
    let mut tried = Vec::new();
    for cand in candidates {
        if cand.is_file() {
            let s = cand.display().to_string();
            match init_ort_at(&core, &s) {
                Ok(status) => return Ok(status),
                Err(e) => tried.push(format!("{s}: {e}")),
            }
        } else {
            tried.push(format!("{} (not found)", cand.display()));
        }
    }

    Err(format!(
        "could not auto-locate {}; run ./app/scripts/setup-local.sh or set JEVET_ORT_LIB. Checked: {}",
        ort_library_filename(),
        tried.join("; ")
    ))
}

/// Warms up and caches an ONNX model session.
pub fn warmup_session(model_path: &str, threads: i32, use_gpu: bool) -> Result<i32, String> {
    let core = ensure_core_loaded(None)?;
    let guard = BloodThreadGuard::enter(&core);
    let rc = unsafe {
        (core.jevet_ort_session_warmup)(
            model_path.as_ptr(),
            model_path.len(),
            threads,
            if use_gpu { 1 } else { 0 },
        )
    };
    guard.check_trap()?;
    if rc != 0 {
        return Err(guard.last_error(rc as i64));
    }
    let count = unsafe { (core.jevet_ort_cached_sessions)() };
    guard.check_trap()?;
    Ok(count)
}

/// Clears all cached ONNX sessions.
pub fn clear_cache() -> Result<(), String> {
    let core = ensure_core_loaded(None)?;
    let guard = BloodThreadGuard::enter(&core);
    let rc = unsafe { (core.jevet_ort_clear_cache)() };
    guard.check_trap()?;
    if rc != 0 {
        return Err(guard.last_error(rc as i64));
    }
    Ok(())
}

/// Probes image file metadata without full pixel decode.
pub fn probe_image_file(in_path: &str) -> Result<ImageInfo, String> {
    let core = ensure_core_loaded(None)?;
    let guard = BloodThreadGuard::enter(&core);
    let mut out = vec![0u8; 4096];
    let n = unsafe {
        (core.jevet_probe_image_file)(in_path.as_ptr(), in_path.len(), out.as_mut_ptr(), out.len())
    };
    guard.check_trap()?;
    if n < 0 {
        return Err(guard.last_error(n));
    }
    serde_json::from_slice(&out[..n as usize]).map_err(|e| format!("invalid ImageInfo JSON: {e}"))
}

/// Resizes, crops, and transcodes an image file via Blood `pkg/image`.
pub fn compress_file(
    in_path: &str,
    out_path: &str,
    options: Option<CompressOptions>,
) -> Result<CompressResult, String> {
    let core = ensure_core_loaded(None)?;
    let payload: BloodCompressPayload = options
        .unwrap_or(CompressOptions {
            width: None,
            height: None,
            fit: None,
            filter: None,
            format: None,
            quality: None,
            bg_hex: None,
            max_bytes: None,
            png_quantize: None,
            webp_lossy: None,
            multi_size_ico: None,
        })
        .into();
    let opts_json = serde_json::to_string(&payload).map_err(|e| e.to_string())?;

    let guard = BloodThreadGuard::enter(&core);
    let mut out = vec![0u8; 4096];
    let n = unsafe {
        (core.jevet_compress_file)(
            in_path.as_ptr(),
            in_path.len(),
            out_path.as_ptr(),
            out_path.len(),
            opts_json.as_ptr(),
            opts_json.len(),
            out.as_mut_ptr(),
            out.len(),
        )
    };
    guard.check_trap()?;
    if n < 0 {
        return Err(guard.last_error(n));
    }
    serde_json::from_slice(&out[..n as usize])
        .map_err(|e| format!("invalid CompressResult JSON: {e}"))
}

/// Removes image background using Blood + ONNX Runtime.
pub fn remove_bg_file(
    model_path: &str,
    in_path: &str,
    out_path: &str,
    options: Option<RemoveBgOptions>,
) -> Result<RemoveBgResult, String> {
    let core = ensure_core_loaded(None)?;
    let payload: BloodRemoveBgPayload = options
        .unwrap_or(RemoveBgOptions {
            output_format: None,
            quality: None,
            threads: None,
            use_gpu: None,
            norm_mode: None,
            alpha_threshold: None,
            bg_hex: None,
        })
        .into();
    let opts_json = serde_json::to_string(&payload).map_err(|e| e.to_string())?;

    let guard = BloodThreadGuard::enter(&core);
    let mut out = vec![0u8; 4096];
    let n = unsafe {
        (core.jevet_remove_bg_file)(
            model_path.as_ptr(),
            model_path.len(),
            in_path.as_ptr(),
            in_path.len(),
            out_path.as_ptr(),
            out_path.len(),
            opts_json.as_ptr(),
            opts_json.len(),
            out.as_mut_ptr(),
            out.len(),
        )
    };
    guard.check_trap()?;
    if n < 0 {
        return Err(guard.last_error(n));
    }
    serde_json::from_slice(&out[..n as usize])
        .map_err(|e| format!("invalid RemoveBgResult JSON: {e}"))
}

/// Runs Stage 1 ONNX mask inference and writes an upsampled grayscale PNG mask file.
pub fn infer_mask_file(
    model_path: &str,
    in_path: &str,
    mask_out_path: &str,
    options: Option<MaskInferOptions>,
) -> Result<MaskInferResult, String> {
    let core = ensure_core_loaded(None)?;
    let payload: BloodMaskInferPayload = options.unwrap_or_default().into();
    let opts_json = serde_json::to_string(&payload).map_err(|e| e.to_string())?;

    let guard = BloodThreadGuard::enter(&core);
    let mut out = vec![0u8; 4096];
    let n = unsafe {
        (core.jevet_infer_mask_file)(
            model_path.as_ptr(),
            model_path.len(),
            in_path.as_ptr(),
            in_path.len(),
            mask_out_path.as_ptr(),
            mask_out_path.len(),
            opts_json.as_ptr(),
            opts_json.len(),
            out.as_mut_ptr(),
            out.len(),
        )
    };
    guard.check_trap()?;
    if n < 0 {
        return Err(guard.last_error(n));
    }
    serde_json::from_slice(&out[..n as usize])
        .map_err(|e| format!("invalid MaskInferResult JSON: {e}"))
}

/// Runs Stage 2 pure-CPU cutout recomposition from a cached alpha mask and source image.
pub fn compose_cutout_file(
    in_path: &str,
    mask_path: &str,
    out_path: &str,
    options: Option<ComposeCutoutOptions>,
) -> Result<ComposeCutoutResult, String> {
    let core = ensure_core_loaded(None)?;
    let payload: BloodComposeCutoutPayload = options.unwrap_or_default().into();
    let opts_json = serde_json::to_string(&payload).map_err(|e| e.to_string())?;

    let guard = BloodThreadGuard::enter(&core);
    let mut out = vec![0u8; 4096];
    let n = unsafe {
        (core.jevet_compose_cutout_file)(
            in_path.as_ptr(),
            in_path.len(),
            mask_path.as_ptr(),
            mask_path.len(),
            out_path.as_ptr(),
            out_path.len(),
            opts_json.as_ptr(),
            opts_json.len(),
            out.as_mut_ptr(),
            out.len(),
        )
    };
    guard.check_trap()?;
    if n < 0 {
        return Err(guard.last_error(n));
    }
    serde_json::from_slice(&out[..n as usize])
        .map_err(|e| format!("invalid ComposeCutoutResult JSON: {e}"))
}

/// Scans `model_dir` for all built-in Foldjay ONNX models and verifies their MD5 hashes.
pub fn scan_models(model_dir: &str) -> Result<ModelScanReport, String> {
    let core = ensure_core_loaded(None)?;
    let guard = BloodThreadGuard::enter(&core);
    let mut out = vec![0u8; 32768];
    let n = unsafe {
        (core.jevet_models_scan)(
            model_dir.as_ptr(),
            model_dir.len(),
            out.as_mut_ptr(),
            out.len(),
        )
    };
    guard.check_trap()?;
    if n < 0 {
        return Err(guard.last_error(n));
    }
    serde_json::from_slice(&out[..n as usize])
        .map_err(|e| format!("invalid ModelScanReport JSON: {e}"))
}

/// Verifies a file's MD5 checksum against `expected_md5`.
pub fn verify_md5(file_path: &str, expected_md5: &str) -> Result<bool, String> {
    let core = ensure_core_loaded(None)?;
    let guard = BloodThreadGuard::enter(&core);
    let rc = unsafe {
        (core.jevet_verify_md5)(
            file_path.as_ptr(),
            file_path.len(),
            expected_md5.as_ptr(),
            expected_md5.len(),
        )
    };
    guard.check_trap()?;
    if rc < 0 {
        return Err(guard.last_error(rc as i64));
    }
    Ok(rc == 1)
}
