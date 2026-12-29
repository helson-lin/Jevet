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
    ComposeCutoutOptions, ComposeCutoutResult, CompressOptions, CompressResult, CoreStatus,
    ExpandedFile, ImageInfo, MaskInferOptions, MaskInferResult, ModelScanReport, ModelStatus,
    RemoveBgOptions, RemoveBgResult, WorkflowOutputFile, WorkflowRunResult,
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

/// Decodes a PNG file from disk into tightly packed RGBA8 `(width, height, rgba_bytes)`.
fn decode_png_rgba(path: &Path) -> Result<(u32, u32, Vec<u8>), String> {
    let file = std::fs::File::open(path).map_err(|e| format!("open png failed: {e}"))?;
    let mut decoder = png::Decoder::new(std::io::BufReader::new(file));
    decoder.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    let mut reader = decoder
        .read_info()
        .map_err(|e| format!("decode png header failed: {e}"))?;
    let mut buf = vec![0u8; reader.output_buffer_size()];
    let info = reader
        .next_frame(&mut buf)
        .map_err(|e| format!("decode png frame failed: {e}"))?;
    let raw = &buf[..info.buffer_size()];
    let px_count = (info.width as usize) * (info.height as usize);
    let mut rgba = Vec::with_capacity(px_count * 4);
    match info.color_type {
        png::ColorType::Rgba => rgba.extend_from_slice(raw),
        png::ColorType::Rgb => {
            for chunk in raw.chunks_exact(3) {
                rgba.extend_from_slice(&[chunk[0], chunk[1], chunk[2], 255]);
            }
        }
        png::ColorType::GrayscaleAlpha => {
            for chunk in raw.chunks_exact(2) {
                rgba.extend_from_slice(&[chunk[0], chunk[0], chunk[0], chunk[1]]);
            }
        }
        png::ColorType::Grayscale => {
            for &g in raw {
                rgba.extend_from_slice(&[g, g, g, 255]);
            }
        }
        other => return Err(format!("unsupported decoded PNG color type: {other:?}")),
    }
    Ok((info.width, info.height, rgba))
}

/// Encodes an RGBA8 image into an indexed-palette PNG (`PLTE` + `tRNS`) using NeuQuant.
fn encode_quantized_png_bytes(
    w: u32,
    h: u32,
    rgba: &[u8],
    colors: usize,
) -> Result<Vec<u8>, String> {
    let ncolors = colors.clamp(16, 256);
    // samplefac 10 is fast and high-quality; lower for small images
    let samplefac = if (w as u64) * (h as u64) < 65_536 { 1 } else { 10 };
    let nq = color_quant::NeuQuant::new(samplefac, ncolors, rgba);
    let color_map = nq.color_map_rgba();

    let mut palette = Vec::with_capacity(ncolors * 3);
    let mut trns = Vec::with_capacity(ncolors);
    let mut has_alpha = false;
    for chunk in color_map.chunks_exact(4) {
        palette.push(chunk[0]);
        palette.push(chunk[1]);
        palette.push(chunk[2]);
        trns.push(chunk[3]);
        if chunk[3] < 255 {
            has_alpha = true;
        }
    }

    let mut indexed = Vec::with_capacity((w as usize) * (h as usize));
    for px in rgba.chunks_exact(4) {
        indexed.push(nq.index_of(px) as u8);
    }

    let mut out = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut out, w, h);
        encoder.set_color(png::ColorType::Indexed);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Best);
        encoder.set_filter(png::FilterType::Paeth);
        encoder.set_palette(palette);
        if has_alpha {
            encoder.set_trns(trns);
        }
        let mut writer = encoder
            .write_header()
            .map_err(|e| format!("write quantized png header failed: {e}"))?;
        writer
            .write_image_data(&indexed)
            .map_err(|e| format!("write quantized png data failed: {e}"))?;
    }
    Ok(out)
}

/// Quantizes a PNG file in-place (with optional `max_bytes` palette step-down), returning `(bytes, used_quality, hit_budget)`.
fn quantize_png_file(
    png_path: &Path,
    quality: u32,
    max_bytes: u64,
) -> Result<(u64, u32, bool), String> {
    let (w, h, rgba) = decode_png_rgba(png_path)?;
    let orig_len = std::fs::metadata(png_path).map(|m| m.len()).unwrap_or(u64::MAX);
    let start_colors = match quality {
        85..=100 => 256usize,
        65..=84 => 192,
        45..=64 => 128,
        25..=44 => 64,
        _ => 32,
    };

    if max_bytes == 0 {
        let q_bytes = encode_quantized_png_bytes(w, h, &rgba, start_colors)?;
        if (q_bytes.len() as u64) < orig_len {
            std::fs::write(png_path, &q_bytes)
                .map_err(|e| format!("write quantized png failed: {e}"))?;
            return Ok((q_bytes.len() as u64, quality, false));
        }
        return Ok((orig_len, quality, false));
    }

    // Budget mode: try descending palette sizes until <= max_bytes
    let tiers: &[(usize, u32)] = &[
        (256, 90),
        (192, 75),
        (128, 60),
        (64, 40),
        (32, 25),
        (16, 12),
    ];
    let mut smallest: Option<(Vec<u8>, u32)> = None;
    for &(cols, q_label) in tiers {
        if cols > start_colors {
            continue;
        }
        let bytes = encode_quantized_png_bytes(w, h, &rgba, cols)?;
        let len = bytes.len() as u64;
        if len <= max_bytes {
            std::fs::write(png_path, &bytes)
                .map_err(|e| format!("write quantized png failed: {e}"))?;
            return Ok((len, q_label, true));
        }
        if smallest.as_ref().map(|(b, _)| bytes.len() < b.len()).unwrap_or(true) {
            smallest = Some((bytes, q_label));
        }
    }
    if let Some((best, q_label)) = smallest {
        if (best.len() as u64) <= orig_len {
            std::fs::write(png_path, &best)
                .map_err(|e| format!("write quantized png failed: {e}"))?;
            return Ok((best.len() as u64, q_label, false));
        }
    }
    Ok((orig_len, 10, orig_len <= max_bytes))
}

/// Encodes an RGBA8 PNG temp file into lossy WebP with optional `max_bytes` binary search.
fn encode_lossy_webp_from_png(
    tmp_png: &Path,
    out_path: &Path,
    quality: u32,
    max_bytes: u64,
) -> Result<(u64, u32, bool), String> {
    let (w, h, rgba) = decode_png_rgba(tmp_png)?;
    let encoder = webp::Encoder::from_rgba(&rgba, w, h);
    let hi_q = quality.clamp(10, 100);

    let hi_mem = encoder.encode(hi_q as f32);
    if max_bytes == 0 || (hi_mem.len() as u64) <= max_bytes {
        std::fs::write(out_path, &*hi_mem)
            .map_err(|e| format!("write lossy webp failed: {e}"))?;
        return Ok((hi_mem.len() as u64, hi_q, max_bytes > 0));
    }

    let min_mem = encoder.encode(10.0);
    if (min_mem.len() as u64) > max_bytes {
        std::fs::write(out_path, &*min_mem)
            .map_err(|e| format!("write lossy webp failed: {e}"))?;
        return Ok((min_mem.len() as u64, 10, false));
    }

    let mut best_bytes: Vec<u8> = min_mem.to_vec();
    let mut best_q = 10u32;
    let mut lo = 11u32;
    let mut hi = hi_q.saturating_sub(1);
    for _ in 0..7 {
        if lo > hi {
            break;
        }
        let mid = (lo + hi) / 2;
        let cand = encoder.encode(mid as f32);
        if (cand.len() as u64) <= max_bytes {
            best_bytes = cand.to_vec();
            best_q = mid;
            lo = mid + 1;
        } else {
            if mid <= 10 {
                break;
            }
            hi = mid - 1;
        }
    }

    std::fs::write(out_path, &best_bytes)
        .map_err(|e| format!("write lossy webp failed: {e}"))?;
    Ok((best_bytes.len() as u64, best_q, true))
}

fn is_supported_image_ext(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
        return false;
    };
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "png"
            | "jpg"
            | "jpeg"
            | "webp"
            | "bmp"
            | "gif"
            | "qoi"
            | "ico"
            | "heic"
            | "heif"
            | "hif"
            | "avif"
            | "tif"
            | "tiff"
    )
}

fn walk_image_dir(
    root: &Path,
    dir: &Path,
    depth: usize,
    out: &mut Vec<ExpandedFile>,
) {
    if depth > 5 {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let mut children: Vec<PathBuf> = entries
        .filter_map(|e| e.ok().map(|de| de.path()))
        .collect();
    children.sort();
    for p in children {
        let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if name.starts_with('.') {
            continue;
        }
        if p.is_dir() {
            walk_image_dir(root, &p, depth + 1, out);
        } else if p.is_file() && is_supported_image_ext(&p) {
            let rel_dir = p
                .parent()
                .and_then(|par| par.strip_prefix(root).ok())
                .map(|r| r.to_string_lossy().replace('\\', "/"))
                .unwrap_or_default();
            out.push(ExpandedFile {
                path: p.display().to_string(),
                relative_dir: rel_dir,
            });
        }
    }
}

fn unique_path_for(path: &Path) -> PathBuf {
    if !path.exists() {
        return path.to_path_buf();
    }
    let parent = path.parent().unwrap_or_else(|| Path::new(""));
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("image");
    let ext = path.extension().and_then(|e| e.to_str());
    for i in 1..10_000 {
        let candidate = match ext {
            Some(e) if !e.is_empty() => parent.join(format!("{stem} ({i}).{e}")),
            _ => parent.join(format!("{stem} ({i})")),
        };
        if !candidate.exists() {
            return candidate;
        }
    }
    path.to_path_buf()
}

/// Extracts the alpha channel of a PNG file into a grayscale RGBA mask PNG so standalone `frame`
/// (Trim / canvas framing / shadow / stroke) works on transparent PNGs without AI cutout.
fn write_alpha_mask_from_png(src_png: &Path, mask_out: &Path) -> Result<(), String> {
    let (w, h, rgba) = decode_png_rgba(src_png)?;
    let mut gray_rgba = Vec::with_capacity(rgba.len());
    for px in rgba.chunks_exact(4) {
        let a = px[3];
        gray_rgba.extend_from_slice(&[a, a, a, 255]);
    }
    let file = std::fs::File::create(mask_out).map_err(|e| format!("create mask png failed: {e}"))?;
    let mut encoder = png::Encoder::new(std::io::BufWriter::new(file), w, h);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder
        .write_header()
        .map_err(|e| format!("write mask png header failed: {e}"))?;
    writer
        .write_image_data(&gray_rgba)
        .map_err(|e| format!("write mask png data failed: {e}"))?;
    Ok(())
}

/// Synchronous compress helper shared by `JeveCore::compress_file` and `JeveCore::run_workflow_file`.
fn run_compress_sync(
    decodable: &str,
    out_path: &str,
    options: Option<CompressOptions>,
    orig_bytes_override: Option<u64>,
) -> Result<CompressResult, String> {
    let t0 = std::time::Instant::now();
    if let Some(parent) = Path::new(out_path).parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
        }
    }
    let fmt_lower = options
        .as_ref()
        .and_then(|o| o.format.as_deref())
        .unwrap_or("png")
        .trim()
        .to_ascii_lowercase();
    let want_lossy_webp = fmt_lower == "webp"
        && options
            .as_ref()
            .map(|o| o.webp_lossy.unwrap_or(false) || o.max_bytes.unwrap_or(0) > 0)
            .unwrap_or(false);
    let want_quant_png = (fmt_lower.is_empty() || fmt_lower == "png")
        && options
            .as_ref()
            .map(|o| o.png_quantize.unwrap_or(false))
            .unwrap_or(false);
    let req_quality = options.as_ref().and_then(|o| o.quality).unwrap_or(85);
    let req_max_bytes = options.as_ref().and_then(|o| o.max_bytes).unwrap_or(0);

    let mut res = if want_lossy_webp {
        let tmp_png = preview_cache_dir().join(format!(
            "webp-stage-{}-{}.png",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        let mut stage_opts = options.clone().unwrap_or(CompressOptions {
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
        });
        stage_opts.format = Some("png".to_owned());
        stage_opts.max_bytes = Some(0);
        let stage_res = ffi::compress_file(decodable, &tmp_png.display().to_string(), Some(stage_opts));
        let mut stage_res = match stage_res {
            Ok(r) => r,
            Err(e) => {
                let _ = std::fs::remove_file(&tmp_png);
                return Err(e);
            }
        };
        let enc_res = encode_lossy_webp_from_png(&tmp_png, Path::new(out_path), req_quality, req_max_bytes);
        let _ = std::fs::remove_file(&tmp_png);
        let (out_len, used_q, hit) = enc_res?;
        stage_res.out_bytes = out_len;
        stage_res.format = "webp".to_owned();
        stage_res.used_quality = used_q;
        stage_res.hit_budget = hit;
        stage_res.elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;
        stage_res
    } else {
        let mut r = ffi::compress_file(decodable, out_path, options)?;
        if want_quant_png {
            let (out_len, used_q, hit) = quantize_png_file(Path::new(out_path), req_quality, req_max_bytes)?;
            r.out_bytes = out_len;
            r.used_quality = used_q;
            r.hit_budget = hit;
            r.elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;
        }
        r
    };

    if let Some(bytes) = orig_bytes_override {
        res.orig_bytes = bytes;
    }
    Ok(res)
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkflowMultiSpec {
    #[serde(default)]
    label: String,
    #[serde(default)]
    suffix: String,
    #[serde(default)]
    canvas_w: u32,
    #[serde(default)]
    canvas_h: u32,
    #[serde(default)]
    trim: bool,
    #[serde(default = "default_subject_scale")]
    subject_scale: f64,
    #[serde(default = "default_align")]
    align: String,
    #[serde(default)]
    bg_hex: String,
    #[serde(default)]
    shadow_opacity: u32,
    #[serde(default)]
    stroke_px: u32,
    #[serde(default = "default_white_hex")]
    stroke_hex: String,
    #[serde(default = "default_png_fmt")]
    format: String,
    #[serde(default = "default_quality")]
    quality: u32,
    #[serde(default)]
    max_bytes: u64,
    #[serde(default)]
    png_quantize: bool,
    #[serde(default)]
    webp_lossy: bool,
}

fn default_subject_scale() -> f64 { 0.85 }
fn default_align() -> String { "center".to_owned() }
fn default_white_hex() -> String { "#ffffff".to_owned() }
fn default_png_fmt() -> String { "png".to_owned() }
fn default_quality() -> u32 { 88 }
fn default_fit() -> String { "inside".to_owned() }
fn default_true() -> bool { true }
fn default_threads() -> i32 { 4 }

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkflowStepPayload {
    id: String,
    #[serde(rename = "type")]
    step_type: String,
    #[serde(default = "default_true")]
    enabled: bool,
    // cutout
    #[serde(default)]
    model: String,
    #[serde(default)]
    decontaminate: u32,
    #[serde(default)]
    edge_shift: i32,
    #[serde(default)]
    edge_feather: u32,
    #[serde(default)]
    hard_edge: bool,
    #[serde(default)]
    alpha_threshold: u32,
    // frame
    #[serde(default)]
    trim: bool,
    #[serde(default)]
    canvas_w: u32,
    #[serde(default)]
    canvas_h: u32,
    #[serde(default = "default_subject_scale")]
    subject_scale: f64,
    #[serde(default = "default_align")]
    align: String,
    #[serde(default)]
    bg_hex: String,
    #[serde(default)]
    shadow_opacity: u32,
    #[serde(default)]
    stroke_px: u32,
    #[serde(default = "default_white_hex")]
    stroke_hex: String,
    // resize
    #[serde(default)]
    width: u32,
    #[serde(default)]
    height: u32,
    #[serde(default = "default_fit")]
    fit: String,
    #[serde(default)]
    no_upscale: bool,
    // compress
    #[serde(default = "default_png_fmt")]
    format: String,
    #[serde(default = "default_quality")]
    quality: u32,
    #[serde(default)]
    max_bytes: u64,
    #[serde(default)]
    png_quantize: bool,
    #[serde(default)]
    webp_lossy: bool,
    #[serde(default)]
    multi_size_ico: bool,
    // multi
    #[serde(default)]
    specs: Vec<WorkflowMultiSpec>,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkflowRunPayload {
    steps: Vec<WorkflowStepPayload>,
    #[serde(default)]
    model_dir: String,
    #[serde(default)]
    default_model: String,
    #[serde(default = "default_threads")]
    threads: i32,
    #[serde(default)]
    use_gpu: bool,
    #[serde(default)]
    conflict_policy: String,
    #[serde(default)]
    preview_mode: bool,
    #[serde(default)]
    preview_up_to_step_id: Option<String>,
}

fn execute_workflow_sync(
    in_path: &str,
    out_dir: &str,
    out_stem: &str,
    cached_mask_path: Option<&str>,
    workflow_json: &str,
) -> Result<WorkflowRunResult, String> {
    let t0 = std::time::Instant::now();
    let payload: WorkflowRunPayload =
        serde_json::from_str(workflow_json).map_err(|e| format!("invalid workflow JSON: {e}"))?;

    let orig_bytes = std::fs::metadata(in_path).map(|m| m.len()).unwrap_or(0);
    let (decodable, _) = resolve_decodable_input(in_path)?;
    let orig_info = ffi::probe_image_file(&decodable)?;

    let cache_dir = preview_cache_dir();
    let run_nonce = format!(
        "wf-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    );
    let mut temp_files: Vec<PathBuf> = Vec::new();
    let make_tmp = |tag: &str, ext: &str, temps: &mut Vec<PathBuf>| -> String {
        let p = cache_dir.join(format!("{run_nonce}-{tag}.{ext}"));
        temps.push(p.clone());
        p.display().to_string()
    };

    // Collect enabled steps up to optional checkpoint
    let mut active_steps: Vec<WorkflowStepPayload> = Vec::new();
    for step in payload.steps {
        let stop_here = payload
            .preview_up_to_step_id
            .as_deref()
            .map(|id| id == step.id)
            .unwrap_or(false);
        if step.enabled {
            active_steps.push(step);
        }
        if stop_here {
            break;
        }
    }

    let mut current_img = decodable.clone();
    let mut current_mask: String = cached_mask_path
        .filter(|p| !p.trim().is_empty() && Path::new(p).is_file())
        .map(str::to_owned)
        .unwrap_or_default();
    let mut active_ep = String::new();
    let mut final_outputs: Vec<WorkflowOutputFile> = Vec::new();
    let mut last_compress_step: Option<WorkflowStepPayload> = None;

    let target_dir = if payload.preview_mode {
        cache_dir.clone()
    } else {
        let d = PathBuf::from(out_dir);
        let _ = std::fs::create_dir_all(&d);
        d
    };

    let resolve_dest = |leaf: &str| -> Option<String> {
        let raw = target_dir.join(leaf);
        if payload.preview_mode {
            return Some(raw.display().to_string());
        }
        match payload.conflict_policy.as_str() {
            "skip" if raw.exists() => None,
            "overwrite" => Some(raw.display().to_string()),
            _ => Some(unique_path_for(&raw).display().to_string()),
        }
    };

    let mut idx = 0usize;
    while idx < active_steps.len() {
        let step = &active_steps[idx];
        match step.step_type.as_str() {
            "cutout" => {
                let model_file = if !step.model.trim().is_empty() {
                    step.model.trim()
                } else if !payload.default_model.trim().is_empty() {
                    payload.default_model.trim()
                } else {
                    "silueta.onnx"
                };
                let model_path = Path::new(&payload.model_dir).join(model_file);
                if current_mask.is_empty() {
                    let mask_file = cache_dir.join(format!("{run_nonce}-mask.png"));
                    let mres = ffi::infer_mask_file(
                        &model_path.display().to_string(),
                        &current_img,
                        &mask_file.display().to_string(),
                        Some(MaskInferOptions {
                            threads: Some(payload.threads),
                            use_gpu: Some(payload.use_gpu),
                            norm_mode: Some("auto".to_owned()),
                        }),
                    )?;
                    active_ep = mres.active_ep;
                    current_mask = mask_file.display().to_string();
                }

                // Fuse immediately following `frame` step into a single high-res Blood compose pass
                let next_is_frame = active_steps
                    .get(idx + 1)
                    .map(|n| n.step_type == "frame")
                    .unwrap_or(false);
                let next_img = make_tmp(&format!("s{idx}"), "png", &mut temp_files);

                let compose_opts = if next_is_frame {
                    let f = &active_steps[idx + 1];
                    idx += 1;
                    ComposeCutoutOptions {
                        output_format: Some("png".to_owned()),
                        quality: Some(95),
                        max_bytes: Some(0),
                        alpha_threshold: Some(if step.hard_edge { step.alpha_threshold } else { 0 }),
                        decontaminate: Some(step.decontaminate),
                        edge_shift: Some(step.edge_shift),
                        edge_feather: Some(step.edge_feather),
                        trim: Some(f.trim),
                        canvas_w: Some(f.canvas_w),
                        canvas_h: Some(f.canvas_h),
                        subject_scale: Some(f.subject_scale),
                        align: Some(f.align.clone()),
                        shadow_opacity: Some(f.shadow_opacity),
                        stroke_px: Some(f.stroke_px),
                        stroke_hex: Some(f.stroke_hex.clone()),
                        bg_hex: Some(f.bg_hex.clone()),
                        mask_only: Some(false),
                    }
                } else {
                    ComposeCutoutOptions {
                        output_format: Some("png".to_owned()),
                        quality: Some(95),
                        max_bytes: Some(0),
                        alpha_threshold: Some(if step.hard_edge { step.alpha_threshold } else { 0 }),
                        decontaminate: Some(step.decontaminate),
                        edge_shift: Some(step.edge_shift),
                        edge_feather: Some(step.edge_feather),
                        bg_hex: Some(String::new()),
                        ..Default::default()
                    }
                };
                ffi::compose_cutout_file(&current_img, &current_mask, &next_img, Some(compose_opts))?;
                current_img = next_img;
            }
            "frame" => {
                // Standalone frame (e.g., on an already transparent PNG without AI cutout)
                let src_png = if current_img.to_ascii_lowercase().ends_with(".png") {
                    current_img.clone()
                } else {
                    let converted = make_tmp(&format!("fsrc{idx}"), "png", &mut temp_files);
                    ffi::compress_file(
                        &current_img,
                        &converted,
                        Some(CompressOptions {
                            width: None,
                            height: None,
                            fit: None,
                            filter: None,
                            format: Some("png".to_owned()),
                            quality: None,
                            bg_hex: None,
                            max_bytes: None,
                            png_quantize: None,
                            webp_lossy: None,
                            multi_size_ico: None,
                        }),
                    )?;
                    converted
                };
                let mask_tmp = make_tmp(&format!("fmask{idx}"), "png", &mut temp_files);
                write_alpha_mask_from_png(Path::new(&src_png), Path::new(&mask_tmp))?;
                let next_img = make_tmp(&format!("frame{idx}"), "png", &mut temp_files);
                ffi::compose_cutout_file(
                    &src_png,
                    &mask_tmp,
                    &next_img,
                    Some(ComposeCutoutOptions {
                        output_format: Some("png".to_owned()),
                        quality: Some(95),
                        max_bytes: Some(0),
                        trim: Some(step.trim),
                        canvas_w: Some(step.canvas_w),
                        canvas_h: Some(step.canvas_h),
                        subject_scale: Some(step.subject_scale),
                        align: Some(step.align.clone()),
                        shadow_opacity: Some(step.shadow_opacity),
                        stroke_px: Some(step.stroke_px),
                        stroke_hex: Some(step.stroke_hex.clone()),
                        bg_hex: Some(step.bg_hex.clone()),
                        ..Default::default()
                    }),
                )?;
                current_img = next_img;
            }
            "resize" => {
                let next_img = make_tmp(&format!("rsz{idx}"), "png", &mut temp_files);
                let fit_mode = if step.no_upscale && (step.fit == "contain" || step.fit == "inside") {
                    "inside".to_owned()
                } else {
                    step.fit.clone()
                };
                ffi::compress_file(
                    &current_img,
                    &next_img,
                    Some(CompressOptions {
                        width: Some(step.width),
                        height: Some(step.height),
                        fit: Some(fit_mode),
                        filter: Some("lanczos".to_owned()),
                        format: Some("png".to_owned()),
                        quality: Some(95),
                        bg_hex: Some("#ffffff".to_owned()),
                        max_bytes: Some(0),
                        png_quantize: Some(false),
                        webp_lossy: Some(false),
                        multi_size_ico: Some(false),
                    }),
                )?;
                current_img = next_img;
            }
            "compress" => {
                last_compress_step = Some(step.clone());
            }
            "multi" => {
                // 1-to-N multi-spec fan-out from current lossless RGBA stage
                let src_png = if current_img.to_ascii_lowercase().ends_with(".png") {
                    current_img.clone()
                } else {
                    let converted = make_tmp(&format!("msrc{idx}"), "png", &mut temp_files);
                    ffi::compress_file(
                        &current_img,
                        &converted,
                        Some(CompressOptions {
                            width: None,
                            height: None,
                            fit: None,
                            filter: None,
                            format: Some("png".to_owned()),
                            quality: None,
                            bg_hex: None,
                            max_bytes: None,
                            png_quantize: None,
                            webp_lossy: None,
                            multi_size_ico: None,
                        }),
                    )?;
                    converted
                };
                let spec_mask = if !current_mask.is_empty() && current_img == decodable {
                    current_mask.clone()
                } else {
                    let m = make_tmp(&format!("mmask{idx}"), "png", &mut temp_files);
                    write_alpha_mask_from_png(Path::new(&src_png), Path::new(&m))?;
                    m
                };

                for (si, spec) in step.specs.iter().enumerate() {
                    let fmt = {
                        let f = spec.format.trim().to_ascii_lowercase();
                        if f == "jpg" {
                            "jpeg".to_owned()
                        } else if f.is_empty() {
                            "png".to_owned()
                        } else {
                            f
                        }
                    };
                    let suffix = if spec.suffix.trim().is_empty() {
                        format!("spec{}", si + 1)
                    } else {
                        spec.suffix.trim().to_owned()
                    };
                    let leaf = if payload.preview_mode {
                        format!("{run_nonce}-m{si}.{fmt}")
                    } else {
                        format!("{out_stem}-{suffix}.{fmt}")
                    };
                    let Some(dest_path) = resolve_dest(&leaf) else {
                        continue;
                    };

                    let staged_png = make_tmp(&format!("mstage{si}"), "png", &mut temp_files);
                    ffi::compose_cutout_file(
                        &src_png,
                        &spec_mask,
                        &staged_png,
                        Some(ComposeCutoutOptions {
                            output_format: Some("png".to_owned()),
                            quality: Some(95),
                            max_bytes: Some(0),
                            trim: Some(spec.trim),
                            canvas_w: Some(spec.canvas_w),
                            canvas_h: Some(spec.canvas_h),
                            subject_scale: Some(spec.subject_scale),
                            align: Some(spec.align.clone()),
                            shadow_opacity: Some(spec.shadow_opacity),
                            stroke_px: Some(spec.stroke_px),
                            stroke_hex: Some(spec.stroke_hex.clone()),
                            bg_hex: Some(spec.bg_hex.clone()),
                            ..Default::default()
                        }),
                    )?;
                    let c_res = run_compress_sync(
                        &staged_png,
                        &dest_path,
                        Some(CompressOptions {
                            width: Some(0),
                            height: Some(0),
                            fit: Some("contain".to_owned()),
                            filter: Some("lanczos".to_owned()),
                            format: Some(fmt.clone()),
                            quality: Some(spec.quality),
                            bg_hex: Some(if spec.bg_hex.trim().is_empty() {
                                "#ffffff".to_owned()
                            } else {
                                spec.bg_hex.clone()
                            }),
                            max_bytes: Some(spec.max_bytes),
                            png_quantize: Some(spec.png_quantize),
                            webp_lossy: Some(spec.webp_lossy),
                            multi_size_ico: Some(false),
                        }),
                        Some(orig_bytes),
                    )?;
                    final_outputs.push(WorkflowOutputFile {
                        path: dest_path,
                        label: if spec.label.trim().is_empty() {
                            suffix
                        } else {
                            spec.label.clone()
                        },
                        format: c_res.format,
                        out_w: c_res.out_w,
                        out_h: c_res.out_h,
                        out_bytes: c_res.out_bytes,
                        used_quality: c_res.used_quality,
                        hit_budget: c_res.hit_budget,
                    });
                }
            }
            _ => {}
        }
        idx += 1;
    }

    // If no `multi` step ran, emit the single final output file using optional `compress` settings
    if final_outputs.is_empty() {
        let fmt = last_compress_step
            .as_ref()
            .map(|c| {
                let f = c.format.trim().to_ascii_lowercase();
                if f == "jpg" {
                    "jpeg".to_owned()
                } else if f.is_empty() {
                    "png".to_owned()
                } else {
                    f
                }
            })
            .unwrap_or_else(|| "png".to_owned());
        let leaf = if payload.preview_mode {
            format!("{run_nonce}-out.{fmt}")
        } else {
            format!("{out_stem}.{fmt}")
        };
        if let Some(dest_path) = resolve_dest(&leaf) {
            let opts = if let Some(c) = last_compress_step {
                CompressOptions {
                    width: Some(0),
                    height: Some(0),
                    fit: Some("contain".to_owned()),
                    filter: Some("lanczos".to_owned()),
                    format: Some(fmt.clone()),
                    quality: Some(c.quality),
                    bg_hex: Some(if c.bg_hex.trim().is_empty() {
                        "#ffffff".to_owned()
                    } else {
                        c.bg_hex
                    }),
                    max_bytes: Some(c.max_bytes),
                    png_quantize: Some(c.png_quantize),
                    webp_lossy: Some(c.webp_lossy),
                    multi_size_ico: Some(c.multi_size_ico),
                }
            } else {
                CompressOptions {
                    width: Some(0),
                    height: Some(0),
                    fit: Some("contain".to_owned()),
                    filter: Some("lanczos".to_owned()),
                    format: Some(fmt.clone()),
                    quality: Some(95),
                    bg_hex: Some("#ffffff".to_owned()),
                    max_bytes: Some(0),
                    png_quantize: Some(false),
                    webp_lossy: Some(false),
                    multi_size_ico: Some(false),
                }
            };
            let c_res = run_compress_sync(&current_img, &dest_path, Some(opts), Some(orig_bytes))?;
            final_outputs.push(WorkflowOutputFile {
                path: dest_path,
                label: "final".to_owned(),
                format: c_res.format,
                out_w: c_res.out_w,
                out_h: c_res.out_h,
                out_bytes: c_res.out_bytes,
                used_quality: c_res.used_quality,
                hit_budget: c_res.hit_budget,
            });
        }
    }

    // Clean up temporary stage files (keep final outputs & cached mask)
    for tmp in temp_files {
        let s = tmp.display().to_string();
        if s != current_mask && !final_outputs.iter().any(|o| o.path == s) {
            let _ = std::fs::remove_file(tmp);
        }
    }

    Ok(WorkflowRunResult {
        orig_w: orig_info.width,
        orig_h: orig_info.height,
        orig_bytes,
        mask_path: current_mask,
        active_ep,
        elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
        outputs: final_outputs,
    })
}

fn read_clipboard_images_sync() -> Result<Vec<String>, String> {
    let ts = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let out_png = preview_cache_dir().join(format!("clipboard-{ts}.png"));
    let out_png_str = out_png.display().to_string();

    #[cfg(target_os = "macos")]
    {
        let out_jpg = preview_cache_dir().join(format!("clipboard-{ts}.jpg"));
        let out_jpg_str = out_jpg.display().to_string();
        #[derive(serde::Deserialize)]
        struct MacClipResult {
            kind: String,
            paths: Vec<String>,
        }

        let jxa = format!(
            r#"ObjC.import("AppKit");
const pb = $.NSPasteboard.generalPasteboard;
const outPng = {out_png_json};
const outJpg = {out_jpg_json};
const classes = $.NSArray.arrayWithObject($.NSURL);
const opts = $.NSDictionary.dictionaryWithObjectForKey($(true), $.NSPasteboardURLReadingFileURLsOnlyKey);
const urls = pb.readObjectsForClassesOptions(classes, opts);
let result = {{ kind: "none", paths: [] }};
if (urls && urls.count > 0) {{
  const paths = [];
  for (let i = 0; i < urls.count; i++) {{
    const p = ObjC.unwrap(urls.objectAtIndex(i).path);
    if (p) paths.push(p);
  }}
  result = {{ kind: "files", paths }};
}} else {{
  const pngData = pb.dataForType($.NSPasteboardTypePNG);
  if (pngData && pngData.length > 0 && pngData.writeToFileAtomically($(outPng), true)) {{
    result = {{ kind: "image", paths: [outPng] }};
  }} else {{
    const jpgData = pb.dataForType($("public.jpeg"));
    if (jpgData && jpgData.length > 0 && jpgData.writeToFileAtomically($(outJpg), true)) {{
      result = {{ kind: "image", paths: [outJpg] }};
    }} else {{
      const tiffData = pb.dataForType($.NSPasteboardTypeTIFF);
      if (tiffData && tiffData.length > 0) {{
        const rep = $.NSBitmapImageRep.imageRepWithData(tiffData);
        if (rep) {{
          const converted = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({{}}));
          if (converted && converted.length > 0 && converted.writeToFileAtomically($(outPng), true)) {{
            result = {{ kind: "image", paths: [outPng] }};
          }}
        }}
      }}
    }}
  }}
}}
JSON.stringify(result);"#,
            out_png_json = serde_json::to_string(&out_png_str).unwrap_or_else(|_| "\"\"".to_owned()),
            out_jpg_json = serde_json::to_string(&out_jpg_str).unwrap_or_else(|_| "\"\"".to_owned()),
        );

        let out = Command::new("/usr/bin/osascript")
            .args(["-l", "JavaScript", "-e", &jxa])
            .output();
        if let Ok(res) = out {
            let stdout = String::from_utf8_lossy(&res.stdout);
            if let Ok(parsed) = serde_json::from_str::<MacClipResult>(stdout.trim()) {
                if parsed.kind == "files" {
                    // Clipboard contains copied file URL(s) (e.g. Finder/Framecho Cmd+C).
                    // Use the actual image files and NEVER fall back to Finder's 1024px file-type icon!
                    let mut collected = Vec::new();
                    for raw in parsed.paths {
                        let p = PathBuf::from(&raw);
                        if p.is_file() && is_supported_image_ext(&p) {
                            collected.push(p.display().to_string());
                        } else if p.is_dir() {
                            let mut expanded = Vec::new();
                            walk_image_dir(&p, &p, 0, &mut expanded);
                            for ef in expanded {
                                collected.push(ef.path);
                            }
                        }
                    }
                    return Ok(collected);
                }
                if parsed.kind == "image" {
                    let valid: Vec<String> = parsed
                        .paths
                        .into_iter()
                        .filter(|s| {
                            let p = Path::new(s);
                            p.is_file() && std::fs::metadata(p).map(|m| m.len()).unwrap_or(0) > 0
                        })
                        .collect();
                    if !valid.is_empty() {
                        return Ok(valid);
                    }
                }
            }
        }
        let _ = std::fs::remove_file(&out_png);
        let _ = std::fs::remove_file(&out_jpg);
        Ok(Vec::new())
    }

    #[cfg(target_os = "windows")]
    {
        let ps = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
            if ([System.Windows.Forms.Clipboard]::ContainsFileDropList()) {{ \
                [System.Windows.Forms.Clipboard]::GetFileDropList() | ForEach-Object {{ Write-Output ('FILE:' + $_) }} \
            }} elseif ([System.Windows.Forms.Clipboard]::ContainsImage()) {{ \
                $img = [System.Windows.Forms.Clipboard]::GetImage(); \
                $img.Save('{}', [System.Drawing.Imaging.ImageFormat]::Png); \
                Write-Output 'IMG:ok' \
            }}",
            out_png_str.replace('\'', "''")
        );
        let out = quiet_command("powershell")
            .stdout(Stdio::piped())
            .args(["-NoProfile", "-Sta", "-Command", &ps])
            .output();
        if let Ok(res) = out {
            let stdout = String::from_utf8_lossy(&res.stdout);
            let mut file_paths = Vec::new();
            let mut saw_files = false;
            for line in stdout.lines() {
                let t = line.trim();
                if let Some(fp) = t.strip_prefix("FILE:") {
                    saw_files = true;
                    let p = PathBuf::from(fp.trim());
                    if p.is_file() && is_supported_image_ext(&p) {
                        file_paths.push(p.display().to_string());
                    }
                }
            }
            if saw_files {
                return Ok(file_paths);
            }
            if stdout.contains("IMG:ok") && out_png.exists() {
                return Ok(vec![out_png_str]);
            }
        }
        let _ = std::fs::remove_file(&out_png);
        Ok(Vec::new())
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        if let Ok(uri_out) = quiet_command("wl-paste")
            .stdout(Stdio::piped())
            .args(["--type", "text/uri-list"])
            .output()
        {
            if uri_out.status.success() {
                let text = String::from_utf8_lossy(&uri_out.stdout);
                let mut found = Vec::new();
                let mut saw_uri = false;
                for line in text.lines() {
                    let t = line.trim();
                    if let Some(rest) = t.strip_prefix("file://") {
                        saw_uri = true;
                        let decoded = rest.replace("%20", " ");
                        let p = PathBuf::from(&decoded);
                        if p.is_file() && is_supported_image_ext(&p) {
                            found.push(p.display().to_string());
                        }
                    }
                }
                if saw_uri {
                    return Ok(found);
                }
            }
        }
        let status = quiet_command("wl-paste")
            .args(["--type", "image/png"])
            .stdout(Stdio::from(
                std::fs::File::create(&out_png).map_err(|e| e.to_string())?,
            ))
            .status();
        if status.map(|s| s.success()).unwrap_or(false)
            && std::fs::metadata(&out_png).map(|m| m.len()).unwrap_or(0) > 0
        {
            return Ok(vec![out_png_str]);
        }
        let _ = std::fs::remove_file(&out_png);
        Ok(Vec::new())
    }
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

    /// Resizes, crops, and transcodes an image file using pure-Blood `pkg/image`,
    /// enhanced with Rust-native lossy WebP, NeuQuant palette PNG quantization, and byte-budget search.
    pub async fn compress_file(
        in_path: String,
        out_path: String,
        options: Option<CompressOptions>,
    ) -> Result<CompressResult, String> {
        blocking(move || {
            let t0 = std::time::Instant::now();
            if let Some(parent) = Path::new(&out_path).parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = std::fs::create_dir_all(parent);
                }
            }
            let orig_bytes = std::fs::metadata(&in_path).map(|m| m.len()).ok();
            let (decodable, orig_fmt) = resolve_decodable_input(&in_path)?;

            let fmt_lower = options
                .as_ref()
                .and_then(|o| o.format.as_deref())
                .unwrap_or("png")
                .trim()
                .to_ascii_lowercase();
            let want_lossy_webp = fmt_lower == "webp"
                && options
                    .as_ref()
                    .map(|o| o.webp_lossy.unwrap_or(false) || o.max_bytes.unwrap_or(0) > 0)
                    .unwrap_or(false);
            let want_quant_png = (fmt_lower.is_empty() || fmt_lower == "png")
                && options
                    .as_ref()
                    .map(|o| o.png_quantize.unwrap_or(false))
                    .unwrap_or(false);
            let req_quality = options.as_ref().and_then(|o| o.quality).unwrap_or(85);
            let req_max_bytes = options.as_ref().and_then(|o| o.max_bytes).unwrap_or(0);

            let mut res = if want_lossy_webp {
                let tmp_png = preview_cache_dir().join(format!(
                    "webp-stage-{}-{}.png",
                    std::process::id(),
                    t0.elapsed().as_nanos()
                ));
                let mut stage_opts = options.clone().unwrap_or(CompressOptions {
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
                });
                stage_opts.format = Some("png".to_owned());
                stage_opts.max_bytes = Some(0);
                let stage_res = ffi::compress_file(
                    &decodable,
                    &tmp_png.display().to_string(),
                    Some(stage_opts),
                );
                let mut stage_res = match stage_res {
                    Ok(r) => r,
                    Err(e) => {
                        let _ = std::fs::remove_file(&tmp_png);
                        return Err(e);
                    }
                };
                let enc_res = encode_lossy_webp_from_png(
                    &tmp_png,
                    Path::new(&out_path),
                    req_quality,
                    req_max_bytes,
                );
                let _ = std::fs::remove_file(&tmp_png);
                let (out_len, used_q, hit) = enc_res?;
                stage_res.out_bytes = out_len;
                stage_res.format = "webp".to_owned();
                stage_res.used_quality = used_q;
                stage_res.hit_budget = hit;
                stage_res.elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;
                stage_res
            } else {
                let mut r = ffi::compress_file(&decodable, &out_path, options)?;
                if want_quant_png {
                    let (out_len, used_q, hit) =
                        quantize_png_file(Path::new(&out_path), req_quality, req_max_bytes)?;
                    r.out_bytes = out_len;
                    r.used_quality = used_q;
                    r.hit_budget = hit;
                    r.elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;
                }
                r
            };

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

    /// Stage 1 of two-stage cutout: runs ONNX inference once and caches an 8-bit grayscale mask PNG.
    pub async fn infer_mask_file(
        model_path: String,
        in_path: String,
        mask_out_path: String,
        options: Option<MaskInferOptions>,
    ) -> Result<MaskInferResult, String> {
        blocking(move || {
            if let Some(parent) = Path::new(&mask_out_path).parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = std::fs::create_dir_all(parent);
                }
            }
            let (decodable, _) = resolve_decodable_input(&in_path)?;
            ffi::infer_mask_file(&model_path, &decodable, &mask_out_path, options)
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Stage 2 of two-stage cutout: pure-CPU recomposition from a cached mask PNG and source image.
    pub async fn compose_cutout_file(
        in_path: String,
        mask_path: String,
        out_path: String,
        options: Option<ComposeCutoutOptions>,
    ) -> Result<ComposeCutoutResult, String> {
        blocking(move || {
            if let Some(parent) = Path::new(&out_path).parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = std::fs::create_dir_all(parent);
                }
            }
            let (decodable, _) = resolve_decodable_input(&in_path)?;
            ffi::compose_cutout_file(&decodable, &mask_path, &out_path, options)
        })
        .await
        .map_err(|e| format!("background task failed: {e}"))?
    }

    /// Reveals a file or folder in the OS file manager (Finder / Explorer / xdg-open).
    pub async fn reveal_in_folder(path: String) -> Result<bool, String> {
        blocking(move || {
            let p = Path::new(&path);
            if !p.exists() {
                return Ok(false);
            }
            #[cfg(target_os = "macos")]
            {
                let status = if p.is_dir() {
                    quiet_command("/usr/bin/open").arg(&path).status()
                } else {
                    quiet_command("/usr/bin/open").args(["-R", &path]).status()
                };
                Ok(status.map(|s| s.success()).unwrap_or(false))
            }
            #[cfg(target_os = "windows")]
            {
                let status = if p.is_dir() {
                    quiet_command("explorer.exe").arg(&path).status()
                } else {
                    quiet_command("explorer.exe")
                        .arg(format!("/select,{path}"))
                        .status()
                };
                Ok(status.map(|s| s.success()).unwrap_or(false))
            }
            #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
            {
                let target = if p.is_dir() {
                    p.to_path_buf()
                } else {
                    p.parent().unwrap_or(p).to_path_buf()
                };
                let status = quiet_command("xdg-open").arg(target).status();
                Ok(status.map(|s| s.success()).unwrap_or(false))
            }
        })
        .await
        .map_err(|e| format!("reveal task failed: {e}"))?
    }

    /// Reads an image from the system clipboard (prefers copied image file URLs over OS file icons).
    /// Returns `Ok(Some(path))` if an image was found, or `Ok(None)` if clipboard has no image.
    pub async fn read_clipboard_image() -> Result<Option<String>, String> {
        blocking(move || Ok(read_clipboard_images_sync()?.into_iter().next()))
            .await
            .map_err(|e| format!("clipboard read failed: {e}"))?
    }

    /// Reads one or more images from the system clipboard (supports multi-file Finder/Explorer copy + raw clipboard images).
    pub async fn read_clipboard_images() -> Result<Vec<String>, String> {
        blocking(read_clipboard_images_sync)
            .await
            .map_err(|e| format!("clipboard read failed: {e}"))?
    }

    /// Copies an image file to the system clipboard as PNG (preserving transparency when supported).
    pub async fn copy_image_to_clipboard(path: String) -> Result<bool, String> {
        blocking(move || {
            let p = Path::new(&path);
            if !p.is_file() {
                return Err(format!("image file not found: {path}"));
            }
            let is_png = p
                .extension()
                .and_then(|e| e.to_str())
                .map(|s| s.eq_ignore_ascii_case("png"))
                .unwrap_or(false);
            let mut cleanup_tmp: Option<PathBuf> = None;
            let png_path = if is_png {
                path.clone()
            } else {
                let tmp = preview_cache_dir().join(format!(
                    "clip-copy-{}.png",
                    std::time::SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .map(|d| d.as_millis())
                        .unwrap_or(0)
                ));
                let (decodable, _) = resolve_decodable_input(&path)?;
                ffi::compress_file(
                    &decodable,
                    &tmp.display().to_string(),
                    Some(CompressOptions {
                        width: None,
                        height: None,
                        fit: None,
                        filter: None,
                        format: Some("png".to_owned()),
                        quality: None,
                        bg_hex: None,
                        max_bytes: None,
                        png_quantize: None,
                        webp_lossy: None,
                        multi_size_ico: None,
                    }),
                )?;
                let s = tmp.display().to_string();
                cleanup_tmp = Some(tmp);
                s
            };

            let ok = {
                #[cfg(target_os = "macos")]
                {
                    let script = format!(
                        "set the clipboard to (read (POSIX file \"{}\") as «class PNGf»)",
                        png_path.replace('\\', "\\\\").replace('"', "\\\"")
                    );
                    quiet_command("/usr/bin/osascript")
                        .args(["-e", &script])
                        .status()
                        .map(|s| s.success())
                        .unwrap_or(false)
                }
                #[cfg(target_os = "windows")]
                {
                    let ps = format!(
                        "Add-Type -AssemblyName System.Windows.Forms; $img = [System.Drawing.Image]::FromFile('{}'); [System.Windows.Forms.Clipboard]::SetImage($img); $img.Dispose()",
                        png_path.replace('\'', "''")
                    );
                    quiet_command("powershell")
                        .args(["-NoProfile", "-Sta", "-Command", &ps])
                        .status()
                        .map(|s| s.success())
                        .unwrap_or(false)
                }
                #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
                {
                    if let Ok(file) = std::fs::File::open(&png_path) {
                        quiet_command("wl-copy")
                            .args(["--type", "image/png"])
                            .stdin(Stdio::from(file))
                            .status()
                            .map(|s| s.success())
                            .unwrap_or(false)
                    } else {
                        false
                    }
                }
            };

            if let Some(tmp) = cleanup_tmp {
                let _ = std::fs::remove_file(tmp);
            }
            Ok(ok)
        })
        .await
        .map_err(|e| format!("clipboard copy failed: {e}"))?
    }

    /// Recursively expands dropped file and directory paths into supported images with relative subfolder paths.
    pub async fn expand_input_paths(paths: Vec<String>) -> Result<Vec<ExpandedFile>, String> {
        blocking(move || {
            let mut out = Vec::new();
            for raw in paths {
                let p = PathBuf::from(&raw);
                if p.is_dir() {
                    walk_image_dir(&p, &p, 0, &mut out);
                } else if p.is_file() && is_supported_image_ext(&p) {
                    out.push(ExpandedFile {
                        path: p.display().to_string(),
                        relative_dir: String::new(),
                    });
                }
            }
            Ok(out)
        })
        .await
        .map_err(|e| format!("expand paths failed: {e}"))?
    }

    /// Executes a custom multi-step workflow pipeline (`cutout`, `frame`, `resize`, `compress`, `multi`)
    /// on a single input image, keeping intermediate stages lossless and supporting 1-to-N multi-spec outputs.
    pub async fn run_workflow_file(
        in_path: String,
        out_dir: String,
        out_stem: String,
        cached_mask_path: Option<String>,
        workflow_json: String,
    ) -> Result<WorkflowRunResult, String> {
        blocking(move || {
            execute_workflow_sync(
                &in_path,
                &out_dir,
                &out_stem,
                cached_mask_path.as_deref(),
                &workflow_json,
            )
        })
        .await
        .map_err(|e| format!("workflow task failed: {e}"))?
    }

    /// Resolves a non-colliding output path (`foo.png` -> `foo (1).png`, etc.).
    pub fn resolve_unique_path(path: String) -> String {
        unique_path_for(Path::new(&path)).display().to_string()
    }

    /// Returns whether a file currently exists at `path`.
    pub fn file_exists(path: String) -> bool {
        Path::new(&path).exists()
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
            max_bytes: None,
            png_quantize: None,
            webp_lossy: None,
            multi_size_ico: None,
        };
        let payload = types::BloodCompressPayload::from(opts);
        assert_eq!(payload.width, 640);
        assert_eq!(payload.height, 0);
        assert_eq!(payload.fit, "contain");
        assert_eq!(payload.filter, "lanczos");
        assert_eq!(payload.format, "webp");
        assert_eq!(payload.quality, 85);
        assert_eq!(payload.bg_hex, "#ffffff");
        assert_eq!(payload.max_bytes, 0);
        assert!(!payload.multi_size_ico);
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

        // Probe the app icon PNG (`app/assets/icon-macos.png`) via Blood cdylib
        let app_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .parent()
            .unwrap()
            .to_path_buf();
        let sample = app_root.join("assets").join("icon-macos.png");
        if sample.is_file() {
            let info =
                ffi::probe_image_file(sample.to_str().unwrap()).expect("probe icon-macos.png");
            assert_eq!(info.format, "png");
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
                    max_bytes: None,
                    png_quantize: None,
                    webp_lossy: None,
                    multi_size_ico: None,
                }),
            )
            .expect("compress icon-macos.png -> webp");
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
                max_bytes: None,
                png_quantize: None,
                webp_lossy: None,
                multi_size_ico: None,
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
                max_bytes: None,
                png_quantize: None,
                webp_lossy: None,
                multi_size_ico: None,
            }),
        )
        .expect("convert heic -> webp");
        assert_eq!(webp.format, "webp");
        assert!(webp.out_bytes > 0);

        let _ = std::fs::remove_file(heic_path);
        let _ = std::fs::remove_file(jpg_out);
        let _ = std::fs::remove_file(webp_out);
    }

    #[test]
    fn quantize_png_and_lossy_webp_and_unique_path_work() {
        let app_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .parent()
            .unwrap()
            .to_path_buf();
        let sample = app_root.join("assets").join("icon-macos.png");
        if !sample.is_file() {
            return;
        }
        // Quantized PNG reduces file size cleanly
        let tmp_png = std::env::temp_dir().join("foldjay_test_quant.png");
        std::fs::copy(&sample, &tmp_png).expect("copy sample png");
        let orig_len = std::fs::metadata(&tmp_png).unwrap().len();
        let (q_len, _, _) = quantize_png_file(&tmp_png, 80, 0).expect("quantize png");
        assert!(q_len > 0 && q_len <= orig_len);

        // Lossy WebP with tight budget hits target
        let tmp_webp = std::env::temp_dir().join("foldjay_test_lossy.webp");
        let (w_len, used_q, hit) =
            encode_lossy_webp_from_png(&sample, &tmp_webp, 85, 40_000).expect("lossy webp");
        assert!(w_len > 0 && w_len <= 40_000);
        assert!(hit);
        assert!(used_q >= 10 && used_q <= 85);

        // Unique path avoids collision
        let uniq = unique_path_for(&tmp_png);
        assert_ne!(uniq, tmp_png);
        assert!(uniq.to_string_lossy().contains("(1)"));

        let _ = std::fs::remove_file(tmp_png);
        let _ = std::fs::remove_file(tmp_webp);
    }

    #[test]
    fn workflow_pipeline_executes_linear_and_multi_spec_outputs() {
        let Ok(_core) = ffi::ensure_core_loaded(None) else {
            return;
        };
        let app_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .parent()
            .unwrap()
            .to_path_buf();
        let sample = app_root.join("assets").join("icon-macos.png");
        if !sample.is_file() {
            return;
        }
        let out_dir = std::env::temp_dir().join("foldjay_wf_test_out");
        let _ = std::fs::create_dir_all(&out_dir);

        // 1. Linear pipeline: standalone frame (Trim + 400x400 white + shadow) -> compress (JPEG <= 60KB)
        let linear_json = r##"{
          "steps": [
            { "id": "s1", "type": "frame", "enabled": true, "trim": true, "canvasW": 400, "canvasH": 400, "subjectScale": 0.85, "align": "center", "bgHex": "#ffffff", "shadowOpacity": 35, "strokePx": 0 },
            { "id": "s2", "type": "compress", "enabled": true, "format": "jpeg", "quality": 90, "maxBytes": 61440 }
          ],
          "conflictPolicy": "overwrite",
          "previewMode": false
        }"##;
        let res = execute_workflow_sync(
            sample.to_str().unwrap(),
            out_dir.to_str().unwrap(),
            "test-linear",
            None,
            linear_json,
        )
        .expect("linear workflow");
        assert_eq!(res.outputs.len(), 1);
        assert_eq!(res.outputs[0].out_w, 400);
        assert_eq!(res.outputs[0].out_h, 400);
        assert_eq!(res.outputs[0].format, "jpeg");
        assert!(res.outputs[0].out_bytes <= 61_440);
        assert!(res.outputs[0].hit_budget);

        // 2. Multi-spec fan-out (1 input -> 2 specs: 300x300 white JPG + transparent WebP)
        let multi_json = r##"{
          "steps": [
            {
              "id": "m1",
              "type": "multi",
              "enabled": true,
              "specs": [
                { "label": "Square", "suffix": "sq", "canvasW": 300, "canvasH": 300, "trim": true, "bgHex": "#ffffff", "format": "jpeg", "quality": 85 },
                { "label": "Sticker", "suffix": "stk", "canvasW": 0, "canvasH": 0, "trim": true, "bgHex": "", "strokePx": 2, "format": "webp", "quality": 82, "webpLossy": true }
              ]
            }
          ],
          "conflictPolicy": "overwrite",
          "previewMode": false
        }"##;
        let mres = execute_workflow_sync(
            sample.to_str().unwrap(),
            out_dir.to_str().unwrap(),
            "test-multi",
            None,
            multi_json,
        )
        .expect("multi workflow");
        assert_eq!(mres.outputs.len(), 2);
        assert_eq!(mres.outputs[0].out_w, 300);
        assert_eq!(mres.outputs[0].format, "jpeg");
        assert_eq!(mres.outputs[1].format, "webp");

        let _ = std::fs::remove_dir_all(out_dir);
    }
}
