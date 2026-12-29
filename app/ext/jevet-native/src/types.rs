//! Strongly typed DTOs shared between Rust, Blood `jevet_core` JSON payloads, and NSH TSX.

use nsh_core::prelude::*;
use serde::{Deserialize, Serialize};

/// Status of the dynamically loaded Blood `libjevet_core` and ONNX Runtime libraries.
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct CoreStatus {
    /// Whether `libjevet_core` is currently loaded.
    pub core_loaded: bool,
    /// Resolved path of `libjevet_core`, if loaded.
    pub core_path: String,
    /// Semantic version reported by `jevet_version`.
    pub core_version: String,
    /// Whether ONNX Runtime has been initialized via `jevet_ort_init`.
    pub ort_initialized: bool,
    /// Resolved path of `libonnxruntime`, if initialized.
    pub ort_path: String,
    /// Number of currently cached ONNX sessions (0..3).
    pub cached_sessions: i32,
}

/// Metadata returned when probing an image header without full decode.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct ImageInfo {
    /// Canonical lowercase format name (e.g. `"png"`, `"jpeg"`, `"webp"`).
    pub format: String,
    /// MIME type string (e.g. `"image/png"`).
    pub mime: String,
    /// Pixel width.
    pub width: u32,
    /// Pixel height.
    pub height: u32,
    /// Source channel count.
    pub channels: u32,
    /// Whether the image carries transparency.
    pub has_alpha: bool,
    /// Encoded file size in bytes.
    pub byte_size: u64,
}

/// Options for pure-Blood image resizing, cropping, and transcoding.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsObject)]
pub struct CompressOptions {
    /// Target width in pixels (`0` keeps aspect ratio or original width).
    pub width: Option<u32>,
    /// Target height in pixels (`0` keeps aspect ratio or original height).
    pub height: Option<u32>,
    /// Resize fit mode: `"contain"`, `"cover"`, `"fill"`, or `"inside"`.
    pub fit: Option<String>,
    /// Resampling filter: `"lanczos"`, `"bicubic"`, `"bilinear"`, or `"nearest"`.
    pub filter: Option<String>,
    /// Output format: `"png"`, `"jpeg"`, `"webp"`, `"bmp"`, `"gif"`, `"qoi"`, or `"ico"`.
    pub format: Option<String>,
    /// Lossy output quality (`1..100`, used for JPEG / lossy WebP / quantized PNG).
    pub quality: Option<u32>,
    /// Hex background color (`"#ffffff"`) used when flattening alpha for opaque formats.
    pub bg_hex: Option<String>,
    /// Optional target maximum output size in bytes (`0` or `None` disables budget mode).
    pub max_bytes: Option<u64>,
    /// Enable lossy palette quantization (TinyPNG-style) when encoding PNG.
    pub png_quantize: Option<bool>,
    /// Enable lossy WebP encoding (uses `quality` / `max_bytes`) instead of lossless WebP.
    pub webp_lossy: Option<bool>,
    /// Embed multiple icon resolutions (`16..256`) when encoding ICO.
    pub multi_size_ico: Option<bool>,
}

/// Payload serialized to Blood's `jevet_compress_file` JSON parameter.
#[derive(Debug, Clone, Serialize)]
pub(crate) struct BloodCompressPayload {
    pub width: u32,
    pub height: u32,
    pub fit: String,
    pub filter: String,
    pub format: String,
    pub quality: u32,
    pub bg_hex: String,
    pub max_bytes: u64,
    pub multi_size_ico: bool,
}

impl From<CompressOptions> for BloodCompressPayload {
    fn from(o: CompressOptions) -> Self {
        Self {
            width: o.width.unwrap_or(0),
            height: o.height.unwrap_or(0),
            fit: o.fit.unwrap_or_else(|| "contain".to_owned()),
            filter: o.filter.unwrap_or_else(|| "lanczos".to_owned()),
            format: o.format.unwrap_or_else(|| "png".to_owned()),
            quality: o.quality.unwrap_or(85),
            bg_hex: o.bg_hex.unwrap_or_else(|| "#ffffff".to_owned()),
            max_bytes: o.max_bytes.unwrap_or(0),
            multi_size_ico: o.multi_size_ico.unwrap_or(false),
        }
    }
}

/// Statistics returned by a completed compression/transcoding job.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct CompressResult {
    /// Original pixel width.
    pub orig_w: u32,
    /// Original pixel height.
    pub orig_h: u32,
    /// Output pixel width.
    pub out_w: u32,
    /// Output pixel height.
    pub out_h: u32,
    /// Original file size in bytes.
    pub orig_bytes: u64,
    /// Encoded output file size in bytes.
    pub out_bytes: u64,
    /// Canonical output format written.
    pub format: String,
    /// End-to-end processing time in milliseconds.
    pub elapsed_ms: f64,
    /// Actual quality used (may be reduced during target-size budget search).
    #[serde(default)]
    pub used_quality: u32,
    /// Whether the target byte budget (`max_bytes`) was satisfied.
    #[serde(default)]
    pub hit_budget: bool,
}

/// Options for ONNX background removal executed in Blood + ONNX Runtime.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsObject)]
pub struct RemoveBgOptions {
    /// Output format: `"png"`, `"webp"`, `"jpeg"`, `"bmp"`, `"qoi"`, or `"ico"`.
    pub output_format: Option<String>,
    /// Output quality (`1..100`, used for JPEG).
    pub quality: Option<u32>,
    /// CPU intra-op threads for ONNX Runtime.
    pub threads: Option<i32>,
    /// Attempt hardware acceleration (CoreML / DirectML / CUDA) with CPU fallback.
    pub use_gpu: Option<bool>,
    /// Normalization mode: `"auto"`, `"imagenet"`, `"rmbg"`, or `"unit"`.
    pub norm_mode: Option<String>,
    /// `0` keeps smooth soft alpha; `1..255` applies a hard binary alpha threshold.
    pub alpha_threshold: Option<u32>,
    /// Optional solid hex background (e.g. `"#ffffff"`); empty preserves transparency.
    pub bg_hex: Option<String>,
}

/// Payload serialized to Blood's `jevet_remove_bg_file` JSON parameter.
#[derive(Debug, Clone, Serialize)]
pub(crate) struct BloodRemoveBgPayload {
    pub output_format: String,
    pub quality: u32,
    pub threads: i32,
    pub use_gpu: bool,
    pub norm_mode: String,
    pub alpha_threshold: u8,
    pub bg_hex: String,
}

impl From<RemoveBgOptions> for BloodRemoveBgPayload {
    fn from(o: RemoveBgOptions) -> Self {
        Self {
            output_format: o.output_format.unwrap_or_else(|| "png".to_owned()),
            quality: o.quality.unwrap_or(95),
            threads: o.threads.unwrap_or(4),
            use_gpu: o.use_gpu.unwrap_or(false),
            norm_mode: o.norm_mode.unwrap_or_else(|| "auto".to_owned()),
            alpha_threshold: o.alpha_threshold.unwrap_or(0).min(255) as u8,
            bg_hex: o.bg_hex.unwrap_or_default(),
        }
    }
}

/// Per-stage performance and quality metrics returned by background removal.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct RemoveBgResult {
    /// Original image width in pixels.
    pub orig_w: u32,
    /// Original image height in pixels.
    pub orig_h: u32,
    /// ONNX model input width.
    pub model_w: u32,
    /// ONNX model input height.
    pub model_h: u32,
    /// Output image size in bytes.
    pub out_bytes: u64,
    /// Canonical output format written.
    pub output_format: String,
    /// Active execution provider (`"cpu"`, `"coreml"`, `"directml"`, `"cuda"`).
    pub active_ep: String,
    /// Normalization mode applied (`"imagenet"`, `"rmbg"`, `"unit"`).
    pub norm_mode: String,
    /// Ratio of foreground pixels (`0.0..1.0`).
    pub fg_ratio: f64,
    /// Image decode time in milliseconds.
    pub decode_ms: f64,
    /// Preprocessing time in milliseconds.
    pub preprocess_ms: f64,
    /// ONNX Runtime inference time in milliseconds.
    pub infer_ms: f64,
    /// Postprocessing and compositing time in milliseconds.
    pub postprocess_ms: f64,
    /// Output image encoding time in milliseconds.
    pub encode_ms: f64,
    /// Total end-to-end duration in milliseconds.
    pub total_ms: f64,
}

/// Availability and MD5 integrity status of one built-in ONNX model.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct ModelStatus {
    /// Model filename (e.g. `"silueta.onnx"`).
    pub filename: String,
    /// Expected input width.
    pub width: u32,
    /// Expected input height.
    pub height: u32,
    /// Human-readable size label (e.g. `"44.2MB"`).
    pub size_label: String,
    /// Model license identifier.
    pub license: String,
    /// Expected lowercase MD5 hex digest.
    pub expected_md5: String,
    /// Default normalization mode.
    pub norm_mode: String,
    /// Whether the file exists in `model_dir`.
    pub exists: bool,
    /// Whether the file exists and matches `expected_md5`.
    pub downloaded: bool,
    /// Actual file size on disk in bytes (`0` if missing).
    pub file_size: u64,
    /// Full path to the model file.
    pub path: String,
}

/// Result of scanning a local model directory via `JeveCore.scanModels`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct ModelScanReport {
    /// Directory that was scanned.
    pub model_dir: String,
    /// Status of each built-in model.
    pub models: Vec<ModelStatus>,
}

/// Options for Stage 1 two-stage cutout mask inference.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct MaskInferOptions {
    /// CPU intra-op threads for ONNX Runtime.
    pub threads: Option<i32>,
    /// Attempt hardware acceleration (CoreML / DirectML / CUDA) with CPU fallback.
    pub use_gpu: Option<bool>,
    /// Normalization mode: `"auto"`, `"imagenet"`, `"rmbg"`, or `"unit"`.
    pub norm_mode: Option<String>,
}

/// Payload serialized to Blood's `jevet_infer_mask_file` JSON parameter.
#[derive(Debug, Clone, Serialize)]
pub(crate) struct BloodMaskInferPayload {
    pub threads: i32,
    pub use_gpu: bool,
    pub norm_mode: String,
}

impl From<MaskInferOptions> for BloodMaskInferPayload {
    fn from(o: MaskInferOptions) -> Self {
        Self {
            threads: o.threads.unwrap_or(4),
            use_gpu: o.use_gpu.unwrap_or(false),
            norm_mode: o.norm_mode.unwrap_or_else(|| "auto".to_owned()),
        }
    }
}

/// Timing & metadata returned by Stage 1 ONNX mask inference.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct MaskInferResult {
    pub orig_w: u32,
    pub orig_h: u32,
    pub model_w: u32,
    pub model_h: u32,
    pub active_ep: String,
    pub norm_mode: String,
    pub decode_ms: f64,
    pub preprocess_ms: f64,
    pub infer_ms: f64,
    pub mask_ms: f64,
    pub total_ms: f64,
}

/// Options for Stage 2 pure-CPU cutout recomposition (edge refine, framing, shadow, stroke, bg).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct ComposeCutoutOptions {
    pub output_format: Option<String>,
    pub quality: Option<u32>,
    pub max_bytes: Option<u64>,
    pub alpha_threshold: Option<u32>,
    pub decontaminate: Option<u32>,
    pub edge_shift: Option<i32>,
    pub edge_feather: Option<u32>,
    pub trim: Option<bool>,
    pub canvas_w: Option<u32>,
    pub canvas_h: Option<u32>,
    pub subject_scale: Option<f64>,
    pub align: Option<String>,
    pub shadow_opacity: Option<u32>,
    pub stroke_px: Option<u32>,
    pub stroke_hex: Option<String>,
    pub bg_hex: Option<String>,
    pub mask_only: Option<bool>,
}

/// Payload serialized to Blood's `jevet_compose_cutout_file` JSON parameter.
#[derive(Debug, Clone, Serialize)]
pub(crate) struct BloodComposeCutoutPayload {
    pub output_format: String,
    pub quality: u32,
    pub max_bytes: u64,
    pub alpha_threshold: u8,
    pub decontaminate: u8,
    pub edge_shift: i32,
    pub edge_feather: u32,
    pub trim: bool,
    pub canvas_w: u32,
    pub canvas_h: u32,
    pub subject_scale: f64,
    pub align: String,
    pub shadow_opacity: u8,
    pub stroke_px: u32,
    pub stroke_hex: String,
    pub bg_hex: String,
    pub mask_only: bool,
}

impl From<ComposeCutoutOptions> for BloodComposeCutoutPayload {
    fn from(o: ComposeCutoutOptions) -> Self {
        Self {
            output_format: o.output_format.unwrap_or_else(|| "png".to_owned()),
            quality: o.quality.unwrap_or(95),
            max_bytes: o.max_bytes.unwrap_or(0),
            alpha_threshold: o.alpha_threshold.unwrap_or(0).min(255) as u8,
            decontaminate: o.decontaminate.unwrap_or(0).min(100) as u8,
            edge_shift: o.edge_shift.unwrap_or(0).clamp(-8, 8),
            edge_feather: o.edge_feather.unwrap_or(0).min(12),
            trim: o.trim.unwrap_or(false),
            canvas_w: o.canvas_w.unwrap_or(0),
            canvas_h: o.canvas_h.unwrap_or(0),
            subject_scale: o.subject_scale.unwrap_or(0.85).clamp(0.1, 1.0),
            align: o.align.unwrap_or_else(|| "center".to_owned()),
            shadow_opacity: o.shadow_opacity.unwrap_or(0).min(100) as u8,
            stroke_px: o.stroke_px.unwrap_or(0).min(32),
            stroke_hex: o.stroke_hex.unwrap_or_else(|| "#ffffff".to_owned()),
            bg_hex: o.bg_hex.unwrap_or_default(),
            mask_only: o.mask_only.unwrap_or(false),
        }
    }
}

/// Statistics returned by Stage 2 cutout recomposition.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct ComposeCutoutResult {
    pub orig_w: u32,
    pub orig_h: u32,
    pub out_w: u32,
    pub out_h: u32,
    pub out_bytes: u64,
    pub output_format: String,
    pub fg_ratio: f64,
    pub used_quality: u32,
    pub hit_budget: bool,
    pub compose_ms: f64,
    pub encode_ms: f64,
    pub total_ms: f64,
}

/// One discovered image file returned by `JeveCore.expandInputPaths`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct ExpandedFile {
    /// Absolute file path on disk.
    pub path: String,
    /// Relative directory under the dropped folder (empty string for directly selected files).
    pub relative_dir: String,
}

/// One generated output artifact from executing a custom multi-step workflow.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct WorkflowOutputFile {
    /// Absolute file path written on disk.
    pub path: String,
    /// Human-readable spec label (e.g. `"800×800 白底"` or `"final"`).
    pub label: String,
    /// Canonical lowercase output format (`"jpeg"`, `"webp"`, `"png"`, `"ico"`, etc.).
    pub format: String,
    /// Output width in pixels.
    pub out_w: u32,
    /// Output height in pixels.
    pub out_h: u32,
    /// Encoded file size in bytes.
    pub out_bytes: u64,
    /// Actual lossy quality used (`0` when lossless).
    pub used_quality: u32,
    /// Whether target byte budget (`max_bytes`) was satisfied.
    pub hit_budget: bool,
}

/// Summary returned by `JeveCore.runWorkflowFile`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, JsObject)]
pub struct WorkflowRunResult {
    /// Source image width.
    pub orig_w: u32,
    /// Source image height.
    pub orig_h: u32,
    /// Source file byte size.
    pub orig_bytes: u64,
    /// Cached grayscale mask PNG path if cutout ran or was reused.
    pub mask_path: String,
    /// Active ONNX execution provider if cutout ran (`""` if CPU-only workflow).
    pub active_ep: String,
    /// Total pipeline elapsed time in milliseconds.
    pub elapsed_ms: f64,
    /// One or more output files produced by the pipeline (multiple for 1-to-N multi-spec).
    pub outputs: Vec<WorkflowOutputFile>,
}
