/**
 * GPU WGSL shaders for Foldjay's optical darkroom & 1-bit Bayer dither motion language.
 * Inspired by Fabric Kit's dithered Ripple/Moon orb, Skeleton shimmer, and Secret Reveal.
 */

const BAYER4_WGSL = /* wgsl */ `
fn bayer4(cell: vec2f) -> f32 {
  let c = max(cell, vec2f(0.0));
  let x = u32(floor(c.x)) & 3u;
  let y = u32(floor(c.y)) & 3u;
  let b0 = ((x & 1u) ^ (y & 1u)) * 8u + (y & 1u) * 4u;
  let b1 = (((x >> 1u) & 1u) ^ ((y >> 1u) & 1u)) * 2u + ((y >> 1u) & 1u);
  return (f32(b0 + b1) + 0.5) / 16.0;
}
`;

/**
 * 1-bit Bayer dithered "Moon + Ripple" AI thinking orb.
 * Renders crisp monochrome dots over a soft circular sphere with a gliding lunar eclipse
 * and subtle fabric-like wave creases.
 */
export const DITHER_ORB_WGSL = /* wgsl */ `
${BAYER4_WGSL}

fn shade(uv: vec2f) -> vec4f {
  let px = uv * nsh.size;
  let cell_size = 1.65;
  let cell = floor(px / cell_size);
  let cell_uv = ((cell + 0.5) * cell_size) / max(nsh.size, vec2f(1.0));

  // Centered coordinates in [-1, 1]
  let p = (cell_uv - 0.5) * 2.0;
  let r = length(p);

  // Smooth circular silhouette mask (using raw uv for clean anti-aliased outer edge)
  let raw_r = length((uv - 0.5) * 2.0);
  let edge_alpha = 1.0 - smoothstep(0.84, 0.98, raw_r);
  if (edge_alpha <= 0.001) {
    return vec4f(0.0, 0.0, 0.0, 0.0);
  }

  let t = nsh.time;

  // 3D sphere normal approximation
  let z = sqrt(max(0.0, 1.0 - min(r * r, 1.0)));
  let n = normalize(vec3f(p.x, p.y, max(z, 0.08)));

  // Soft overhead studio light
  let light_dir = normalize(vec3f(-0.35, -0.45, 0.82));
  let diff = clamp(dot(n, light_dir) * 0.55 + 0.45, 0.0, 1.0);

  // Traveling fabric-like ripple wave across the sphere
  let wave = 0.5 + 0.5 * sin(p.x * 5.5 - t * 3.8 + sin(p.y * 4.5 + t * 2.2) * 1.15);

  // Gliding lunar eclipse shadow
  let ec_center = vec2f(cos(t * 1.55) * 0.52, sin(t * 1.05) * 0.16);
  let ec_dist = length(p - ec_center);
  let eclipse = smoothstep(0.28, 0.72, ec_dist);

  // Subtle bright rim highlight so sphere reads crisp even during eclipse
  let rim = pow(1.0 - z, 2.2) * 0.48;

  let lum = clamp(diff * (0.45 + 0.55 * eclipse) + wave * 0.24 + rim - 0.12, 0.0, 1.0);
  let threshold = bayer4(cell);
  let dot_on = select(0.0, 1.0, lum > threshold);

  // Subtle dark sphere backing + crisp white 1-bit dots
  let col = mix(vec3f(0.18, 0.19, 0.22), vec3f(1.0, 1.0, 1.0), dot_on);
  let alpha = mix(0.28, 0.98, dot_on) * edge_alpha;
  return vec4f(col, alpha);
}
`;

/**
 * Image-surface optical darkroom scan effect (ShaderEffect) while AI cutout inference runs.
 * Combines subtle darkroom contrast softening, a diagonal sweeping optical light crest with
 * micro reeded-glass refraction, and a trailing 4x4 Bayer dither pixel shimmer.
 */
export const CUTOUT_SCAN_WGSL = /* wgsl */ `
${BAYER4_WGSL}

fn shade(uv: vec2f) -> vec4f {
  let base = sample_content(uv);
  if (base.a <= 0.005) {
    return base;
  }

  let t = nsh.time;
  // Continuous ping-pong / sweeping cycle across [-0.22, 1.22]
  let cycle = fract(t * 0.46);
  let sweep = -0.22 + 1.44 * (cycle * cycle * (3.0 - 2.0 * cycle));

  // Slightly angled optical scan line
  let axis = uv.x * 0.84 + uv.y * 0.16;
  let dist = axis - sweep;

  // Tight optical crest + trailing wake behind the scan line
  let crest = exp(-abs(dist) * 46.0);
  let trail_raw = clamp(1.0 - (-dist) / 0.28, 0.0, 1.0) * select(0.0, 1.0, dist <= 0.0);
  let trail = trail_raw * trail_raw;

  // Subtle reeded-glass micro-refraction along the crest
  let px = uv * nsh.size;
  let reed = sin(px.x * 0.45) * 0.0022 * crest;
  let refracted = sample_content(clamp(uv + vec2f(reed, reed * 0.4), vec2f(0.001), vec2f(0.999)));

  // Gentle darkroom dimming so the optical scan reads clearly without hiding the subject
  let luma = dot(refracted.rgb, vec3f(0.299, 0.587, 0.114));
  let dimmed = mix(refracted.rgb, vec3f(luma), 0.16) * 0.88;

  // Ordered 4x4 Bayer dither veil across the trailing wake
  let cell = floor(px / 3.0);
  let dither_thresh = bayer4(cell);
  let dither_density = trail * 0.58 + crest * 0.35;
  let dither_dot = select(0.0, 1.0, dither_density > dither_thresh);

  // Subtle neutral silver-white optical highlights (monochrome Obsidian palette)
  let with_dither = mix(dimmed, dimmed + vec3f(0.16, 0.17, 0.19), dither_dot * 0.65);
  let with_crest = with_dither + vec3f(0.22, 0.23, 0.26) * crest;

  return vec4f(clamp(with_crest, vec3f(0.0), vec3f(1.0)), base.a);
}
`;

/**
 * Cutout completion reveal transition (ShaderTransition).
 * Sweeps left-to-right with an eased curve, dissolving the original backdrop into the
 * cutout result through a crisp 4x4 Bayer ordered dither feather edge and subtle light rim.
 */
export const CUTOUT_REVEAL_WGSL = /* wgsl */ `
${BAYER4_WGSL}

fn shade(uv: vec2f) -> vec4f {
  let from_col = sample_from(uv);
  let to_col = sample_to(uv);

  // Cubic ease-out progression
  let p = clamp(nsh.progress, 0.0, 1.0);
  let eased = 1.0 - pow(1.0 - p, 3.0);

  // Diagonal sweep front from -0.14 to 1.14
  let axis = uv.x * 0.88 + uv.y * 0.12;
  let front = -0.14 + 1.28 * eased;
  let band = 0.14;

  // Continuous mask: 1.0 where revealed (to_col), 0.0 where still original (from_col)
  let raw_mask = clamp((front - axis) / band + 0.5, 0.0, 1.0);

  // Quantize transition zone with 4x4 Bayer dither for tactile pixel-dissolve edge
  let cell = floor((uv * nsh.size) / 2.5);
  let thresh = bayer4(cell);
  let dithered = select(0.0, 1.0, raw_mask > thresh);

  // Blend slightly with smooth mask so hard edges stay refined and never harsh
  let mix_factor = mix(raw_mask, dithered, 0.68);
  var out_col = mix(from_col, to_col, mix_factor);

  // Faint optical rim right on the moving reveal edge (fades out at start & end)
  let edge_band = exp(-abs(axis - front) * 42.0) * sin(p * 3.14159265);
  out_col = vec4f(clamp(out_col.rgb + vec3f(0.18, 0.19, 0.21) * edge_band, vec3f(0.0), vec3f(1.0)), out_col.a);

  return out_col;
}
`;

/**
 * Crisp 10px studio canvas grid / transparency checkerboard shader (dark & light themes).
 */
export const CHECKERBOARD_DARK_WGSL = /* wgsl */ `
fn shade(uv: vec2f) -> vec4f {
  let px = uv * nsh.size;
  let cell = floor(px / 10.0);
  let parity = (u32(cell.x) + u32(cell.y)) & 1u;
  let a = vec3f(0.125, 0.130, 0.152); // #202127
  let b = vec3f(0.094, 0.098, 0.116); // #18191e
  return vec4f(select(b, a, parity == 0u), 1.0);
}
`;

export const CHECKERBOARD_LIGHT_WGSL = /* wgsl */ `
fn shade(uv: vec2f) -> vec4f {
  let px = uv * nsh.size;
  let cell = floor(px / 10.0);
  let parity = (u32(cell.x) + u32(cell.y)) & 1u;
  let a = vec3f(0.894, 0.900, 0.918); // #e4e6ea
  let b = vec3f(0.949, 0.953, 0.965); // #f2f3f6
  return vec4f(select(b, a, parity == 0u), 1.0);
}
`;

/**
 * Architectural 18px studio dot-grid shader for the Visual Workflow Pipeline Canvas.
 */
export const DOT_GRID_DARK_WGSL = /* wgsl */ `
fn shade(uv: vec2f) -> vec4f {
  let px = uv * nsh.size;
  let step_px = 18.0;
  let cell = fract(px / step_px) * step_px - vec2f(step_px * 0.5);
  let d = length(cell);
  let dot_a = 1.0 - smoothstep(0.85, 1.45, d);
  let bg = vec3f(0.098, 0.102, 0.118);   // #191a1e
  let fg = vec3f(0.220, 0.228, 0.262);   // #383a43
  return vec4f(mix(bg, fg, dot_a), 1.0);
}
`;

export const DOT_GRID_LIGHT_WGSL = /* wgsl */ `
fn shade(uv: vec2f) -> vec4f {
  let px = uv * nsh.size;
  let step_px = 18.0;
  let cell = fract(px / step_px) * step_px - vec2f(step_px * 0.5);
  let d = length(cell);
  let dot_a = 1.0 - smoothstep(0.85, 1.45, d);
  let bg = vec3f(0.968, 0.970, 0.980);   // #f7f7fa
  let fg = vec3f(0.805, 0.816, 0.848);   // #cdd0d8
  return vec4f(mix(bg, fg, dot_a), 1.0);
}
`;

const HSV_HELPER_WGSL = /* wgsl */ `
fn hsv_to_rgb(h: f32, s: f32, v: f32) -> vec3f {
  let k = vec3f(1.0, 2.0 / 3.0, 1.0 / 3.0);
  let p = abs(fract(vec3f(h) + k) * 6.0 - 3.0);
  return v * mix(vec3f(1.0), clamp(p - 1.0, vec3f(0.0), vec3f(1.0)), s);
}
`;

/**
 * 2D Saturation × Brightness spectrum shader for the custom color picker.
 */
export const COLOR_SV_WGSL = /* wgsl */ `
struct Uniforms {
  hue: f32,
}
${HSV_HELPER_WGSL}

fn shade(uv: vec2f) -> vec4f {
  let s = clamp(uv.x, 0.0, 1.0);
  let v = clamp(1.0 - uv.y, 0.0, 1.0);
  return vec4f(hsv_to_rgb(uniforms.hue, s, v), 1.0);
}
`;

/**
 * 1D full-spectrum rainbow Hue slider bar shader.
 */
export const COLOR_HUE_WGSL = /* wgsl */ `
${HSV_HELPER_WGSL}

fn shade(uv: vec2f) -> vec4f {
  return vec4f(hsv_to_rgb(clamp(uv.x, 0.0, 1.0), 1.0, 1.0), 1.0);
}
`;

/**
 * Conical rainbow color-wheel swatch icon shader (macOS / Figma style).
 */
export const COLOR_WHEEL_ICON_WGSL = /* wgsl */ `
${HSV_HELPER_WGSL}

fn shade(uv: vec2f) -> vec4f {
  let p = (uv - 0.5) * 2.0;
  let r = length(p);
  let alpha = 1.0 - smoothstep(0.88, 1.0, r);
  let angle = fract((atan2(p.y, p.x) / 6.2831853) + 1.0);
  let col = hsv_to_rgb(angle, clamp(r * 1.15, 0.0, 1.0), 1.0);
  return vec4f(col, alpha);
}
`;
