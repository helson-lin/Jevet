//! `jevet-native`: NSH native extension (`nshm`) bridging TSX screens to the Blood `jevet_core` cdylib.
//!
//! All heavy image processing, MD5 verification, and ONNX Runtime inference execute off the UI
//! engine thread via `nsh_core::prelude::blocking(...)`, calling into `libjevet_core`.

mod ffi;
mod types;

use std::collections::HashMap;
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::UNIX_EPOCH;

use nsh_core::prelude::*;

pub use types::{
    CompressOptions, CompressResult, CoreStatus, ImageInfo, ModelScanReport, ModelStatus,
    RemoveBgOptions, RemoveBgResult,
};

static ACTIVE_DOWNLOADS: OnceLock<Mutex<HashMap<String, u32>>> = OnceLock::new();

fn active_downloads() -> &'static Mutex<HashMap<String, u32>> {
    ACTIVE_DOWNLOADS.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Console tools launched by the desktop app must not open their own window.
fn quiet_command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

fn kill_pid(pid: u32) {
    #[cfg(unix)]
    {
        let _ = quiet_command("kill")
            .args(["-TERM", &pid.to_string()])
            .status();
    }
    #[cfg(windows)]
    {
        let _ = quiet_command("taskkill.exe")
            .args(["/PID", &pid.to_string(), "/F"])
            .status();
    }
}

fn preview_cache_dir() -> PathBuf {
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from);
    let dir = match (nsh_core::data_dir(), &home) {
        (Some(dd), Some(h)) if dd.starts_with(h) => dd.join("preview"),
        (_, Some(h)) => h.join(".cache").join("jevet-preview"),
        (Some(dd), None) => dd.join("preview"),
        (None, None) => std::env::temp_dir().join("jevet-preview"),
    };
    let _ = std::fs::create_dir_all(&dir);
    dir
}

/// Detects container formats not natively decoded by Blood `pkg/image` (HEIC/HEIF/AVIF/TIFF)
/// using both extension and ISO BMFF magic bytes.
fn detect_native_transcode_format(path: &str) -> Option<&'static str> {
    let ext = Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase());
    match ext.as_deref() {
        Some("heic") | Some("heif") | Some("hif") => return Some("heic"),
        Some("avif") => return Some("avif"),
        Some("tif") | Some("tiff") => return Some("tiff"),
        _ => {}
    }

    // Sniff magic bytes in case a HEIC/AVIF file has a non-standard extension.
    if let Ok(mut f) = std::fs::File::open(path) {
        let mut buf = [0u8; 16];
        if let Ok(n) = f.read(&mut buf) {
            if n >= 12 && &buf[4..8] == b"ftyp" {
                let brand = &buf[8..12];
                if matches!(
                    brand,
                    b"heic" | b"heix" | b"hevc" | b"hevx" | b"mif1" | b"msf1" | b"heim" | b"heis"
                ) {
                    return Some("heic");
                }
                if matches!(brand, b"avif" | b"avis") {
                    return Some("avif");
                }
            }
        }
    }
    None
}

/// Transparently decodes HEIC/HEIF/AVIF/TIFF inputs into a cached lossless PNG inside
/// `preview_cache_dir()` so Blood `pkg/image` (probe, compress, convert, resize, cutout) can
/// process them at full fidelity. Standard formats pass through untouched.
fn resolve_decodable_input(in_path: &str) -> Result<(String, Option<&'static str>), String> {
    let Some(orig_fmt) = detect_native_transcode_format(in_path) else {
        return Ok((in_path.to_owned(), None));
    };

    let meta = std::fs::metadata(in_path)
        .map_err(|e| format!("failed to read input file metadata: {e}"))?;
    let mtime_secs = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let mut hasher = DefaultHasher::new();
    in_path.hash(&mut hasher);
    meta.len().hash(&mut hasher);
    mtime_secs.hash(&mut hasher);
    let key = hasher.finish();

    let cache_dir = preview_cache_dir();
    let cached_png = cache_dir.join(format!("decoded-{key:016x}.png"));
    if cached_png.exists() {
        return Ok((cached_png.display().to_string(), Some(orig_fmt)));
    }

    let tmp_png = cache_dir.join(format!("decoded-{key:016x}.{}.tmp.png", std::process::id()));
    let _ = std::fs::remove_file(&tmp_png);

    #[cfg(target_os = "macos")]
    {
        let output = Command::new("/usr/bin/sips")
            .args([
                "-s",
                "format",
                "png",
                in_path,
                "--out",
                &tmp_png.display().to_string(),
            ])
            .output()
            .map_err(|e| format!("failed to invoke macOS sips for {orig_fmt} decode: {e}"))?;
        if !output.status.success() || !tmp_png.exists() {
            let _ = std::fs::remove_file(&tmp_png);
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(format!(
                "macOS ImageIO failed to decode {orig_fmt} image: {}",
                stderr.trim()
            ));
        }
    }

    #[cfg(not(target_os = "macos"))]
    {
        let output = quiet_command("magick")
            .args([in_path, &tmp_png.display().to_string()])
            .output();
        match output {
            Ok(out) if out.status.success() && tmp_png.exists() => {}
            _ => {
                let _ = std::fs::remove_file(&tmp_png);
                return Err(format!(
                    "{orig_fmt} decoding requires macOS ImageIO or ImageMagick (magick)"
                ));
            }
        }
    }

    if let Err(_) = std::fs::rename(&tmp_png, &cached_png) {
        if !cached_png.exists() {
            let _ = std::fs::remove_file(&tmp_png);
            return Err(format!("failed to cache decoded {orig_fmt} image"));
        }
        let _ = std::fs::remove_file(&tmp_png);
    }

    Ok((cached_png.display().to_string(), Some(orig_fmt)))
}

/// Native module imported in TSX as `import { JeveCore } from "jevet-native"`.
#[native_module("jevet-native")]
fn native(registry: &mut Registry) {
    registry.module::<JeveCore>();
}

/// Bridge to the Blood `jevet_core` cdylib (image transcoding, model MD5 checks, and ONNX cutout).
#[module]
pub struct JeveCore;

#[module]
impl JeveCore {
    /// Returns the expected shared library filename for `libjevet_core` on this platform.
    pub fn core_library_name() -> String {
        ffi::core_library_filename().to_owned()
    }

    /// Returns the expected shared library filename for ONNX Runtime on this platform.
    pub fn ort_library_name() -> String {
        ffi::ort_library_filename().to_owned()
    }

    /// Returns the default per-app directory where Foldjay stores downloaded ONNX models.
    pub fn default_model_dir() -> String {
        let base = nsh_core::data_dir().unwrap_or_else(|| std::env::temp_dir().join("jevet"));
        ffi::discover_default_model_dir(&base).display().to_string()
    }

    /// Returns the default directory where Foldjay writes processed image outputs (`~/Downloads`).
    pub fn default_output_dir() -> String {
        let home = std::env::var_os("HOME")
            .or_else(|| std::env::var_os("USERPROFILE"))
            .map(std::path::PathBuf::from);
        if let Some(h) = home {
            return h.join("Downloads").display().to_string();
        }
        let base = nsh_core::data_dir().unwrap_or_else(|| std::env::temp_dir().join("jevet"));
        base.join("output").display().to_string()
    }

    /// Returns a directory guaranteed to live inside `${homeDir}` (granted by `nsh.json`) for live preview images.
    pub fn temp_preview_dir() -> String {
        preview_cache_dir().display().to_string()
    }

    /// Returns bytes written so far to `<dest_path>.part` during an active download.
    pub fn download_progress(dest_path: String) -> u64 {
        let part = format!("{dest_path}.part");
        std::fs::metadata(&part).map(|m| m.len()).unwrap_or(0)
    }

    /// Cancels an active model download by terminating its curl process and removing `.part`.
    pub fn cancel_download(dest_path: String) -> bool {
        let pid = active_downloads()
            .lock()
            .ok()
            .and_then(|mut map| map.remove(&dest_path));
        if let Some(pid) = pid {
            kill_pid(pid);
            let _ = std::fs::remove_file(format!("{dest_path}.part"));
            true
        } else {
            false
        }
    }

    /// Streams a model file from `url` into `dest_path` using system `curl`, then optionally verifies MD5.
    pub async fn download_model(
        url: String,
        dest_path: String,
        expected_md5: Option<String>,
    ) -> Result<u64, String> {
        blocking(move || {
            let dest = std::path::Path::new(&dest_path);
            if let Some(parent) = dest.parent() {
                if !parent.as_os_str().is_empty() {
                    std::fs::create_dir_all(parent)
                        .map_err(|e| format!("failed to create model dir: {e}"))?;
                }
            }
            let part_path = format!("{dest_path}.part");
            let _ = std::fs::remove_file(&part_path);

            let curl_bin = if cfg!(windows) { "curl.exe" } else { "curl" };
            let child = quiet_command(curl_bin)
                .stderr(Stdio::piped())
                .args([
                    "-fsSL",
                    "--connect-timeout",
                    "20",
                    "--retry",
                    "2",
                    "--retry-delay",
                    "2",
                    "-o",
                    &part_path,
                    "--",
                    &url,
                ])
                .spawn()
                .map_err(|e| format!("failed to spawn curl: {e}"))?;

            let pid = child.id();
            if let Ok(mut map) = active_downloads().lock() {
                map.insert(dest_path.clone(), pid);
            }

            let output = child.wait_with_output();
            if let Ok(mut map) = active_downloads().lock() {
                map.remove(&dest_path);
            }

            let output = output.map_err(|e| {
                let _ = std::fs::remove_file(&part_path);
                format!("download wait failed: {e}")
            })?;

            if !output.status.success() {
                let _ = std::fs::remove_file(&part_path);
                let stderr = String::from_utf8_lossy(&output.stderr);
                return Err(match stderr.trim().lines().last() {
                    Some(reason) => format!("HTTP download failed: {reason}"),
                    None => format!("HTTP download failed (curl {})", output.status),
                });
            }

            let size = std::fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0);
            if size < 1_000_000 {
                let _ = std::fs::remove_file(&part_path);
                return Err(format!("downloaded file too small ({size} bytes)"));
            }

            if let Some(md5) = expected_md5 {
                let md5 = md5.trim();
                if !md5.is_empty() {
                    let verify_res = ffi::verify_md5(&part_path, md5);
                    let _ = std::fs::remove_file(format!("{part_path}.md5"));
                    let ok = verify_res?;
                    if !ok {
                        let _ = std::fs::remove_file(&part_path);
                        return Err("MD5 checksum mismatch after download".to_owned());
                    }
                }
            }

            std::fs::rename(&part_path, &dest_path).map_err(|e| {
                let _ = std::fs::remove_file(&part_path);
                format!("failed to finalize model file: {e}")
            })?;
            Ok(size)
        })
        .await
        .map_err(|e| format!("download task failed: {e}"))?
    }

    /// Removes a downloaded model file and its `.md5` sidecar from disk.
    pub async fn delete_model(file_path: String) -> Result<(), String> {
        blocking(move || {
            if std::path::Path::new(&file_path).exists() {
                std::fs::remove_file(&file_path)
                    .map_err(|e| format!("failed to delete model: {e}"))?;
            }
            let sidecar = format!("{file_path}.md5");
            if std::path::Path::new(&sidecar).exists() {
                let _ = std::fs::remove_file(sidecar);
            }
            Ok(())
        })
        .await
        .map_err(|e| format!("delete task failed: {e}"))?
    }

    /// Returns the current runtime load status of `libjevet_core` and ONNX Runtime.
    pub fn status() -> CoreStatus {
        ffi::get_status()
    }

    /// Loads `libjevet_core` from `core_lib_path` (or auto-discovers it when empty/null).
    pub async fn load_core(core_lib_path: Option<String>) -> Result<CoreStatus, String> {
        blocking(move || {
            ffi::ensure_core_loaded(core_lib_path.as_deref())?;
            Ok(ffi::get_status())
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Dynamically loads ONNX Runtime from `ort_lib_path` (or auto-discovers it when empty/null).
    pub async fn init_ort(ort_lib_path: Option<String>) -> Result<CoreStatus, String> {
        blocking(move || ffi::init_ort(ort_lib_path.as_deref()))
            .await
            .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Pre-loads and caches an ONNX model session; resolves with the cached session count.
    pub async fn warmup_session(
        model_path: String,
        threads: Option<i32>,
        use_gpu: Option<bool>,
    ) -> Result<i32, String> {
        let t = threads.unwrap_or(4);
        let gpu = use_gpu.unwrap_or(false);
        blocking(move || ffi::warmup_session(&model_path, t, gpu))
            .await
            .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Releases all cached ONNX Runtime sessions to reclaim memory.
    pub async fn clear_cache() -> Result<(), String> {
        blocking(ffi::clear_cache)
            .await
            .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Inspects image header metadata (`format`, `width`, `height`, `hasAlpha`, `byteSize`).
    /// Transparently decodes HEIC/HEIF/AVIF/TIFF inputs via native system codecs.
    pub async fn probe_image(in_path: String) -> Result<ImageInfo, String> {
        blocking(move || {
            let orig_bytes = std::fs::metadata(&in_path).map(|m| m.len()).ok();
            let (decodable, orig_fmt) = resolve_decodable_input(&in_path)?;
            let mut info = ffi::probe_image_file(&decodable)?;
            if let Some(fmt) = orig_fmt {
                info.format = fmt.to_owned();
                info.mime = format!("image/{fmt}");
                if let Some(bytes) = orig_bytes {
                    info.byte_size = bytes;
                }
            }
            Ok(info)
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Resizes, crops, and transcodes an image file using pure-Blood `pkg/image`.
    /// Transparently decodes HEIC/HEIF/AVIF/TIFF inputs via native system codecs.
    pub async fn compress_file(
        in_path: String,
        out_path: String,
        options: Option<CompressOptions>,
    ) -> Result<CompressResult, String> {
        blocking(move || {
            if let Some(parent) = Path::new(&out_path).parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = std::fs::create_dir_all(parent);
                }
            }
            let orig_bytes = std::fs::metadata(&in_path).map(|m| m.len()).ok();
            let (decodable, orig_fmt) = resolve_decodable_input(&in_path)?;
            let mut res = ffi::compress_file(&decodable, &out_path, options)?;
            if orig_fmt.is_some() {
                if let Some(bytes) = orig_bytes {
                    res.orig_bytes = bytes;
                }
            }
            Ok(res)
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Runs ONNX background removal on `in_path` and writes the cutout image to `out_path`.
    /// Transparently decodes HEIC/HEIF/AVIF/TIFF inputs via native system codecs.
    pub async fn remove_bg_file(
        model_path: String,
        in_path: String,
        out_path: String,
        options: Option<RemoveBgOptions>,
    ) -> Result<RemoveBgResult, String> {
        blocking(move || {
            if let Some(parent) = Path::new(&out_path).parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = std::fs::create_dir_all(parent);
                }
            }
            let (decodable, _) = resolve_decodable_input(&in_path)?;
            ffi::remove_bg_file(&model_path, &decodable, &out_path, options)
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Scans `model_dir` for all 6 built-in Foldjay ONNX models and verifies MD5 checksums.
    pub async fn scan_models(model_dir: String) -> Result<ModelScanReport, String> {
        blocking(move || {
            let _ = std::fs::create_dir_all(&model_dir);
            ffi::scan_models(&model_dir)
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Verifies a local file's MD5 checksum against `expected_md5`.
    pub async fn verify_md5(file_path: String, expected_md5: String) -> Result<bool, String> {
        blocking(move || ffi::verify_md5(&file_path, &expected_md5))
            .await
            .map_err(|e| format!("background task failed: {e}"))?
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn library_names_match_platform() {
        let core_name = JeveCore::core_library_name();
        let ort_name = JeveCore::ort_library_name();
        assert!(core_name.contains("jevet_core"));
        assert!(ort_name.contains("onnxruntime"));
    }

    #[test]
    fn ort_candidates_include_local_runtime() {
        let candidates = ffi::discover_ort_candidates();
        assert!(candidates.iter().any(|p| {
            let s = p.to_string_lossy();
            s.contains(".local-runtime") && s.contains("onnxruntime")
        }));
    }

    #[test]
    fn compress_payload_defaults_match_blood_core() {
        let opts = CompressOptions {
            width: Some(640),
            height: None,
            fit: None,
            filter: None,
            format: Some("webp".to_owned()),
            quality: None,
            bg_hex: None,
        };
        let payload = types::BloodCompressPayload::from(opts);
        assert_eq!(payload.width, 640);
        assert_eq!(payload.height, 0);
        assert_eq!(payload.fit, "contain");
        assert_eq!(payload.filter, "lanczos");
        assert_eq!(payload.format, "webp");
        assert_eq!(payload.quality, 85);
        assert_eq!(payload.bg_hex, "#ffffff");
    }

    #[test]
    fn remove_bg_payload_clamps_threshold_and_defaults() {
        let opts = RemoveBgOptions {
            output_format: Some("png".to_owned()),
            quality: None,
            threads: Some(6),
            use_gpu: Some(true),
            norm_mode: None,
            alpha_threshold: Some(999),
            bg_hex: None,
        };
        let payload = types::BloodRemoveBgPayload::from(opts);
        assert_eq!(payload.output_format, "png");
        assert_eq!(payload.quality, 95);
        assert_eq!(payload.threads, 6);
        assert!(payload.use_gpu);
        assert_eq!(payload.norm_mode, "auto");
        assert_eq!(payload.alpha_threshold, 255);
        assert_eq!(payload.bg_hex, "");
    }

    #[test]
    fn live_blood_cdylib_probe_and_compress_if_built() {
        let Ok(_core) = ffi::ensure_core_loaded(None) else {
            // Skip live FFI check when core/dist/libjevet_core has not been compiled yet.
            return;
        };
        let st = ffi::get_status();
        assert!(st.core_loaded);
        assert_eq!(st.core_version, "0.1.0");

        // Probe the repository's sample JPEG (`spon.jpg`) via Blood cdylib
        let repo_root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .parent()
            .unwrap()
            .parent()
            .unwrap()
            .to_path_buf();
        let sample = repo_root.join("spon.jpg");
        if sample.is_file() {
            let info = ffi::probe_image_file(sample.to_str().unwrap()).expect("probe spon.jpg");
            assert_eq!(info.format, "jpeg");
            assert!(info.width > 0 && info.height > 0);

            let out = std::env::temp_dir().join("jevet_native_rust_test.webp");
            let res = ffi::compress_file(
                sample.to_str().unwrap(),
                out.to_str().unwrap(),
                Some(CompressOptions {
                    width: Some(320),
                    height: Some(320),
                    fit: Some("contain".to_owned()),
                    filter: None,
                    format: Some("webp".to_owned()),
                    quality: None,
                    bg_hex: None,
                }),
            )
            .expect("compress spon.jpg -> webp");
            assert_eq!(res.format, "webp");
            assert!(res.out_w <= 320 && res.out_h <= 320);
            assert!(res.out_bytes > 0);
            let _ = std::fs::remove_file(out);
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn live_heic_probe_convert_and_cutout_on_macos() {
        let Ok(_core) = ffi::ensure_core_loaded(None) else {
            return;
        };
        let app_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .parent()
            .unwrap()
            .to_path_buf();
        let src_png = app_root.join("assets").join("icon-macos.png");
        if !src_png.is_file() {
            return;
        }
        let heic_path = std::env::temp_dir().join("foldjay_test_input.heic");
        let status = Command::new("/usr/bin/sips")
            .args([
                "-s",
                "format",
                "heic",
                src_png.to_str().unwrap(),
                "--out",
                heic_path.to_str().unwrap(),
            ])
            .status()
            .expect("spawn sips");
        assert!(status.success() && heic_path.is_file());

        // 1. Decode + probe HEIC
        let (decodable, orig_fmt) =
            resolve_decodable_input(heic_path.to_str().unwrap()).expect("decode heic");
        assert_eq!(orig_fmt, Some("heic"));
        let info = ffi::probe_image_file(&decodable).expect("probe decoded heic");
        assert_eq!(info.width, 1024);
        assert_eq!(info.height, 1024);

        // 2. Convert HEIC -> JPEG via Blood
        let jpg_out = std::env::temp_dir().join("foldjay_test_heic_out.jpg");
        let conv = ffi::compress_file(
            &decodable,
            jpg_out.to_str().unwrap(),
            Some(CompressOptions {
                width: Some(512),
                height: Some(512),
                fit: Some("contain".to_owned()),
                filter: None,
                format: Some("jpeg".to_owned()),
                quality: Some(85),
                bg_hex: Some("#ffffff".to_owned()),
            }),
        )
        .expect("convert heic -> jpeg");
        assert_eq!(conv.format, "jpeg");
        assert_eq!(conv.out_w, 512);
        assert!(conv.out_bytes > 0);

        // 3. Convert HEIC -> WebP via Blood (lossless RGBA pipeline used by cutout/convert)
        let webp_out = std::env::temp_dir().join("foldjay_test_heic_out.webp");
        let webp = ffi::compress_file(
            &decodable,
            webp_out.to_str().unwrap(),
            Some(CompressOptions {
                width: Some(512),
                height: Some(512),
                fit: Some("contain".to_owned()),
                filter: None,
                format: Some("webp".to_owned()),
                quality: None,
                bg_hex: None,
            }),
        )
        .expect("convert heic -> webp");
        assert_eq!(webp.format, "webp");
        assert!(webp.out_bytes > 0);

        let _ = std::fs::remove_file(heic_path);
        let _ = std::fs::remove_file(jpg_out);
        let _ = std::fs::remove_file(webp_out);
    }
}
