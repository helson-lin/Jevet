//! `jevet-native`: NSH native extension (`nshm`) bridging TSX screens to the Blood `jevet_core` cdylib.
//!
//! All heavy image processing, MD5 verification, and ONNX Runtime inference execute off the UI
//! engine thread via `nsh_core::prelude::blocking(...)`, calling into `libjevet_core`.

mod ffi;
mod types;

use nsh_core::prelude::*;

pub use types::{
    CompressOptions, CompressResult, CoreStatus, ImageInfo, ModelScanReport, ModelStatus,
    RemoveBgOptions, RemoveBgResult,
};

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

    /// Returns the default per-app directory where Jevet stores downloaded ONNX models.
    pub fn default_model_dir() -> String {
        let base = nsh_core::data_dir().unwrap_or_else(|| std::env::temp_dir().join("jevet"));
        ffi::discover_default_model_dir(&base).display().to_string()
    }

    /// Returns the default per-app directory where Jevet writes processed image outputs.
    pub fn default_output_dir() -> String {
        let base = nsh_core::data_dir().unwrap_or_else(|| std::env::temp_dir().join("jevet"));
        base.join("output").display().to_string()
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
    pub async fn probe_image(in_path: String) -> Result<ImageInfo, String> {
        blocking(move || ffi::probe_image_file(&in_path))
            .await
            .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Resizes, crops, and transcodes an image file using pure-Blood `pkg/image`.
    pub async fn compress_file(
        in_path: String,
        out_path: String,
        options: Option<CompressOptions>,
    ) -> Result<CompressResult, String> {
        blocking(move || {
            if let Some(parent) = std::path::Path::new(&out_path).parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = std::fs::create_dir_all(parent);
                }
            }
            ffi::compress_file(&in_path, &out_path, options)
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Runs ONNX background removal on `in_path` and writes the cutout image to `out_path`.
    pub async fn remove_bg_file(
        model_path: String,
        in_path: String,
        out_path: String,
        options: Option<RemoveBgOptions>,
    ) -> Result<RemoveBgResult, String> {
        blocking(move || {
            if let Some(parent) = std::path::Path::new(&out_path).parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = std::fs::create_dir_all(parent);
                }
            }
            ffi::remove_bg_file(&model_path, &in_path, &out_path, options)
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Scans `model_dir` for all 6 built-in Jevet ONNX models and verifies MD5 checksums.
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
}
