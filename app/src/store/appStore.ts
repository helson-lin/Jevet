import {
  type ComposeCutoutOptions,
  type ComposeCutoutResult,
  type CompressOptions,
  type CompressResult,
  type CoreStatus,
  type ImageInfo,
  JeveCore,
  type MaskInferOptions,
  type ModelStatus,
  type RemoveBgOptions,
  type RemoveBgResult,
  type WorkflowOutputFile,
} from "jevet-native";
import { batch, Image, setColorScheme, signal, Storage } from "nsh";
import { promptForUpdate, shellInfo } from "nsh/updater";
import { DEFAULT_PROVIDER, type ExecutionProvider, GPU_PROVIDER, normalizeProvider } from "../executionProvider";
import { uriToLocalPath } from "../fileUri";
import { type I18nKey, type Locale, locale, t } from "../i18n";
import { easeLayout } from "../ui/motion";

export type ToolKind = "cut" | "compress" | "convert" | "resize";
export type WorkspaceMode = "tool" | "workflow";
export type ResizeMode = "pixels" | "percent";
export type ResizeFit = "fill" | "cover" | "contain";
export type ResizeAxis = "w" | "h" | "max";
export type ResizePreset =
  | { kind: "original" }
  | { kind: "percent"; percent: number }
  | { kind: "width"; width: number }
  | { kind: "maxEdge"; maxEdge: number }
  | { kind: "frame"; width: number; height: number; fit: ResizeFit };
export interface ResizeComputation {
  w: number;
  h: number;
  clamped: boolean;
  upscaled: boolean;
  keptOriginal: boolean;
  reqW: number;
  reqH: number;
}
export interface ResizeSnapshot {
  mode: ResizeMode;
  width: number;
  height: number;
  percent: number;
  lock: boolean;
  fit: ResizeFit;
  axis: ResizeAxis;
  noUpscale: boolean;
  customized: boolean;
}
export type PreviewMode = "source" | "compare" | "result";
export type AppearanceMode = "system" | "light" | "dark";
export type SettingsTab = "general" | "models" | "engine";
export type CoreMLComputeUnits = "unitsAll" | "unitsAne" | "unitsGpu";
export type GraphOptLevel = "optAll" | "optExtended" | "optBasic" | "optDisabled";
export type MirrorSource = "official" | "github" | "hfMirror" | "customMirror";
export type TaskState = "pending" | "running" | "done" | "error";

export interface ModelMeta {
  filename: string;
  name: string;
  dim: string;
  sizeLabel: string;
  approxBytes: number;
  tagKey: I18nKey;
  descKey: I18nKey;
  officialUrl: string;
  githubUrl: string;
  hfMirrorUrl: string;
  expectedMd5: string;
}

export const BUILTIN_MODEL_CATALOG: ModelMeta[] = [
  {
    filename: "silueta.onnx",
    name: "Silueta",
    dim: "320×320",
    sizeLabel: "44.2 MB",
    approxBytes: 44_173_029,
    tagKey: "modelTagSilueta",
    descKey: "modelDescSilueta",
    officialUrl: "https://storage.helson-lin.cn/models/silueta.onnx",
    githubUrl: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx",
    hfMirrorUrl: "https://storage.helson-lin.cn/models/silueta.onnx",
    expectedMd5: "55e59e0d8062d2f5d013f4725ee84782",
  },
  {
    filename: "rmbg-1.4.onnx",
    name: "RMBG 1.4",
    dim: "1024×1024",
    sizeLabel: "176 MB",
    approxBytes: 176_153_355,
    tagKey: "modelTagRmbg14",
    descKey: "modelDescRmbg14",
    officialUrl: "https://storage.helson-lin.cn/models/rmbg-1.4.onnx",
    githubUrl: "https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model.onnx",
    hfMirrorUrl: "https://hf-mirror.com/briaai/RMBG-1.4/resolve/main/onnx/model.onnx",
    expectedMd5: "8bb9b16ff49cda31e7784852873cfd0d",
  },
  {
    filename: "u2net.onnx",
    name: "U2-Net",
    dim: "320×320",
    sizeLabel: "176 MB",
    approxBytes: 175_997_641,
    tagKey: "modelTagU2net",
    descKey: "modelDescU2net",
    officialUrl: "https://storage.helson-lin.cn/models/u2net.onnx",
    githubUrl: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net.onnx",
    hfMirrorUrl: "https://storage.helson-lin.cn/models/u2net.onnx",
    expectedMd5: "60024c5c889badc19c04ad937298a77b",
  },
  {
    filename: "u2net_human_seg.onnx",
    name: "U2-Net Human",
    dim: "320×320",
    sizeLabel: "176 MB",
    approxBytes: 175_997_641,
    tagKey: "modelTagHuman",
    descKey: "modelDescHuman",
    officialUrl: "https://storage.helson-lin.cn/models/u2net_human_seg.onnx",
    githubUrl: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net_human_seg.onnx",
    hfMirrorUrl: "https://storage.helson-lin.cn/models/u2net_human_seg.onnx",
    expectedMd5: "c09ddc2e0104f800e3e1bb4652583d1f",
  },
  {
    filename: "isnet-general-use.onnx",
    name: "ISNet General",
    dim: "1024×1024",
    sizeLabel: "176 MB",
    approxBytes: 176_213_804,
    tagKey: "modelTagIsnet",
    descKey: "modelDescIsnet",
    officialUrl: "https://storage.helson-lin.cn/models/isnet-general-use.onnx",
    githubUrl: "https://storage.helson-lin.cn/models/isnet-general-use.onnx",
    hfMirrorUrl: "https://storage.helson-lin.cn/models/isnet-general-use.onnx",
    expectedMd5: "80bb0d6616a2085b2f264913e01fafa2",
  },
  {
    filename: "bria-rmbg-2.0.onnx",
    name: "BRIA RMBG 2.0",
    dim: "1024×1024",
    sizeLabel: "1.02 GB",
    approxBytes: 1_024_331_469,
    tagKey: "modelTagBria",
    descKey: "modelDescBria",
    officialUrl: "https://www.modelscope.cn/models/AI-ModelScope/RMBG-2.0/resolve/master/onnx/model.onnx",
    githubUrl: "https://www.modelscope.cn/models/AI-ModelScope/RMBG-2.0/resolve/master/onnx/model.onnx",
    hfMirrorUrl: "https://www.modelscope.cn/models/AI-ModelScope/RMBG-2.0/resolve/master/onnx/model.onnx",
    expectedMd5: "55913f5ac5540eb64a069204a8bee870",
  },
];

export const TOOL_FORMATS: Record<ToolKind, string[]> = {
  cut: ["PNG", "WebP", "JPEG", "ICO"],
  compress: ["JPEG", "WebP", "PNG"],
  convert: ["WebP", "PNG", "JPEG", "ICO", "BMP", "QOI"],
  resize: ["AUTO", "JPEG", "PNG", "WebP"],
};

export interface SwatchDef {
  id: number;
  labelKey: I18nKey;
  hex: string; // "" for transparent
  swatchBg: string;
}

export const BG_SWATCHES: SwatchDef[] = [
  { id: 0, labelKey: "transparent", hex: "", swatchBg: "#e5e7eb" },
  { id: 1, labelKey: "white", hex: "#ffffff", swatchBg: "#ffffff" },
  { id: 2, labelKey: "black", hex: "#161618", swatchBg: "#161618" },
  { id: 3, labelKey: "sky", hex: "#afe0ff", swatchBg: "#afe0ff" },
  { id: 4, labelKey: "purple", hex: "#cabaff", swatchBg: "#cabaff" },
  { id: 5, labelKey: "pink", hex: "#ffb7cb", swatchBg: "#ffb7cb" },
];

export interface AppSettings {
  locale: Locale;
  appearance: AppearanceMode;
  coreLibPath: string;
  ortLibPath: string;
  modelDir: string;
  outputDir: string;
  selectedModel: string;
  ep: ExecutionProvider;
  coremlUnits: CoreMLComputeUnits;
  coremlFp16: boolean;
  cpuFallback: boolean;
  threads: number;
  graphOpt: GraphOptLevel;
  mirror: MirrorSource;
  mirrorUrl: string;
  verifyMd5: boolean;
  onboardingCompleted: boolean;
}

export type ConflictPolicy = "increment" | "overwrite" | "skip";
export type CompressMode = "quality" | "budget";
export type CutoutAlign = "center" | "bottom";
export type CutoutCanvasPresetId =
  | "original"
  | "800x800"
  | "2000x2000"
  | "1200x1600"
  | "1080x1080"
  | "1920x1080"
  | "1080x1920";

export interface CutoutCanvasPreset {
  id: CutoutCanvasPresetId;
  label: string;
  w: number;
  h: number;
}

export const CUTOUT_CANVAS_PRESETS: CutoutCanvasPreset[] = [
  { id: "original", label: "Original", w: 0, h: 0 },
  { id: "800x800", label: "800 × 800 (1:1 电商)", w: 800, h: 800 },
  { id: "2000x2000", label: "2000 × 2000 (Amazon)", w: 2000, h: 2000 },
  { id: "1200x1600", label: "1200 × 1600 (3:4 竖版)", w: 1200, h: 1600 },
  { id: "1080x1080", label: "1080 × 1080 (1:1 社媒)", w: 1080, h: 1080 },
  { id: "1920x1080", label: "1920 × 1080 (16:9)", w: 1920, h: 1080 },
  { id: "1080x1920", label: "1080 × 1920 (9:16)", w: 1080, h: 1920 },
];

export interface RecipePreset {
  id: string;
  nameKey?: I18nKey;
  subKey?: I18nKey;
  customName?: string;
  customSub?: string;
  tool: ToolKind;
  format: string;
  // Cutout params
  bgSwatchId?: number;
  customBgHex?: string;
  decontaminate?: number;
  edgeShift?: number;
  edgeFeather?: number;
  trim?: boolean;
  canvasPreset?: CutoutCanvasPresetId;
  fillRatio?: number;
  align?: CutoutAlign;
  shadowOn?: boolean;
  shadowStrength?: number;
  strokeOn?: boolean;
  strokePx?: number;
  strokeHex?: string;
  cutoutBudgetKb?: number;
  // Compress params
  compressMode?: CompressMode;
  quality?: number;
  targetMaxKb?: number;
  pngQuantize?: boolean;
  webpLossy?: boolean;
}

export const BUILTIN_RECIPES: RecipePreset[] = [
  {
    id: "taobao-800",
    nameKey: "recipeTaobaoName",
    subKey: "recipeTaobaoSub",
    tool: "cut",
    format: "JPEG",
    bgSwatchId: 1,
    decontaminate: 35,
    edgeShift: 0,
    edgeFeather: 1,
    trim: true,
    canvasPreset: "800x800",
    fillRatio: 85,
    align: "center",
    shadowOn: true,
    shadowStrength: 35,
    strokeOn: false,
    cutoutBudgetKb: 500,
  },
  {
    id: "amazon-2000",
    nameKey: "recipeAmazonName",
    subKey: "recipeAmazonSub",
    tool: "cut",
    format: "JPEG",
    bgSwatchId: 1,
    decontaminate: 40,
    edgeShift: 0,
    edgeFeather: 0,
    trim: true,
    canvasPreset: "2000x2000",
    fillRatio: 85,
    align: "center",
    shadowOn: false,
    strokeOn: false,
    cutoutBudgetKb: 0,
  },
  {
    id: "social-34",
    nameKey: "recipeVerticalName",
    subKey: "recipeVerticalSub",
    tool: "cut",
    format: "JPEG",
    bgSwatchId: 6,
    customBgHex: "#f7f7f7",
    decontaminate: 30,
    edgeShift: 0,
    edgeFeather: 1,
    trim: true,
    canvasPreset: "1200x1600",
    fillRatio: 82,
    align: "bottom",
    shadowOn: true,
    shadowStrength: 40,
    strokeOn: false,
    cutoutBudgetKb: 0,
  },
  {
    id: "sticker-sku",
    nameKey: "recipeStickerName",
    subKey: "recipeStickerSub",
    tool: "cut",
    format: "PNG",
    bgSwatchId: 0,
    decontaminate: 45,
    edgeShift: 0,
    edgeFeather: 0,
    trim: true,
    canvasPreset: "original",
    fillRatio: 85,
    align: "center",
    shadowOn: false,
    strokeOn: true,
    strokePx: 4,
    strokeHex: "#ffffff",
    cutoutBudgetKb: 0,
  },
  {
    id: "web-opt",
    nameKey: "recipeWebOptName",
    subKey: "recipeWebOptSub",
    tool: "compress",
    format: "WebP",
    compressMode: "budget",
    quality: 82,
    targetMaxKb: 200,
    webpLossy: true,
    pngQuantize: true,
  },
  {
    id: "budget-500",
    nameKey: "recipeBudget500Name",
    subKey: "recipeBudget500Sub",
    tool: "compress",
    format: "JPEG",
    compressMode: "budget",
    quality: 88,
    targetMaxKb: 500,
  },
];

export interface QueueItem {
  id: string;
  inputPath: string;
  fileName: string;
  relativeDir?: string;
  info: ImageInfo | null;
  maskPath: string | null;
  maskKey: string;
  previewCutoutPath: string | null;
  previewCutoutKey: string;
  previewResult: RemoveBgResult | null;
  previewComposeResult: ComposeCutoutResult | null;
  compressPreviewPath: string | null;
  compressPreviewKey: string;
  compressPreviewResult: CompressResult | null;
  workflowPreviewOutputs?: WorkflowOutputFile[];
  workflowPreviewKey?: string;
  workflowBadge?: string;
  lastOutputPath: string | null;
  lastCompressResult: CompressResult | null;
  status: TaskState;
  error: string | null;
}

export interface ModelDownloadProgress {
  phase: "downloading" | "verifying";
  progress: number;
  downloadedBytes: number;
}

export interface LogEntry {
  id: string;
  time: string;
  level: "info" | "warn" | "error";
  scope: string;
  message: string;
}

export interface ToastNotice {
  text: string;
  tone: "info" | "success" | "error";
  canUndo?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

const SETTINGS_KEY = "jevet.settings.v2";
const CUSTOM_RECIPES_KEY = "jevet.recipes.v1";
export const MAX_RESIZE_DIM = 16384;
export const MAX_RESIZE_PERCENT = 1600;

export function middleEllipsis(name: string, maxLen = 22): string {
  if (name.length <= maxLen) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 && name.length - dot <= 6 ? name.slice(dot) : "";
  const stem = ext ? name.slice(0, dot) : name;
  const budget = Math.max(6, maxLen - ext.length - 1);
  const head = Math.ceil(budget * 0.62);
  const tail = Math.max(2, budget - head);
  return `${stem.slice(0, head)}…${stem.slice(-tail)}${ext}`;
}

function safeDefaultModelDir(): string {
  try {
    return JeveCore.defaultModelDir();
  } catch {
    return "./models";
  }
}

function safeDefaultOutputDir(): string {
  try {
    return JeveCore.defaultOutputDir();
  } catch {
    return "./output";
  }
}

function safeTempPreviewDir(): string {
  try {
    return JeveCore.tempPreviewDir();
  } catch {
    return joinPath(safeDefaultOutputDir(), ".preview");
  }
}

let onWorkflowPreviewNeeded: ((itemId: string) => void) | null = null;
let onWorkflowBootstrap: (() => Promise<void>) | null = null;

export function registerWorkflowHooks(hooks: {
  onPreviewNeeded: (itemId: string) => void;
  onBootstrap: () => Promise<void>;
}): void {
  onWorkflowPreviewNeeded = hooks.onPreviewNeeded;
  onWorkflowBootstrap = hooks.onBootstrap;
}

export function getTempPreviewDir(): string {
  return safeTempPreviewDir();
}

export function basenameOf(filePath: string): string {
  const norm = filePath.replace(/\\/g, "/");
  const idx = norm.lastIndexOf("/");
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

export function stripExt(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx > 0 ? fileName.slice(0, idx) : fileName;
}

export function joinPath(dir: string, leaf: string): string {
  const cleanDir = dir.replace(/[\\/]+$/, "");
  return cleanDir.length > 0 ? `${cleanDir}/${leaf}` : leaf;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function modelMetaFor(filename: string): ModelMeta {
  return (
    BUILTIN_MODEL_CATALOG.find((m) => m.filename === filename) ?? {
      filename,
      name: stripExt(filename),
      dim: "1024×1024",
      sizeLabel: "",
      approxBytes: 176_000_000,
      tagKey: "modelTagU2net",
      descKey: "modelDescSilueta",
      officialUrl: "",
      githubUrl: "",
      hfMirrorUrl: "",
      expectedMd5: "",
    }
  );
}

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now()}-${seq}`;
}

function timestampNow(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

// ---- Workspace State (single-owner module-level store) ----

export const activeTool = signal<ToolKind>("cut");
export const workspaceMode = signal<WorkspaceMode>("tool");
export const sidebarOpen = signal(true);
export const inspectorOpen = signal(true);
export const drawerOpen = signal(false);
export const focusMode = signal(false);
export const previewMode = signal<PreviewMode>("compare");
export const splitPos = signal(46);
export const zoomLevel = signal(100);
export const holdOriginal = signal(false);
export const edgeEditorOpen = signal(false);

// Inspector collapsible section states
export const inspSections = signal<Record<string, boolean>>({
  modelBg: true,
  edge: false,
  framing: false,
  effects: false,
  sizeMeter: true,
  quality: true,
  formatOpts: true,
  dimensions: true,
  resizeOpts: true,
});

// Active recipe & custom recipes
export const activeRecipeId = signal<string | null>(null);
export const customRecipes = signal<RecipePreset[]>([]);
export const recipesExpanded = signal(false);

// Tool parameters
export const toolFormats = signal<Record<ToolKind, string>>({
  cut: "PNG",
  compress: "JPEG",
  convert: "WebP",
  resize: "AUTO",
});
export const bgSwatchId = signal(0);
export const customBgHex = signal("#f7f7f7");
export const hoverBgHex = signal<string | null>(null);
export const hardEdge = signal(false);
export const alphaThreshold = signal(128);
export const edgeDecontaminate = signal(0);
export const edgeShift = signal(0);
export const edgeFeather = signal(0);
export const maskOnlyPreview = signal(false);
export const cutoutTrim = signal(false);
export const cutoutCanvasPreset = signal<CutoutCanvasPresetId>("original");
export const cutoutFillRatio = signal(85);
export const cutoutAlign = signal<CutoutAlign>("center");
export const cutoutShowSafeGuide = signal(false);
export const cutoutShadowOn = signal(false);
export const cutoutShadowStrength = signal(35);
export const cutoutStrokeOn = signal(false);
export const cutoutStrokePx = signal(4);
export const cutoutStrokeHex = signal("#ffffff");
export const cutoutBudgetKb = signal(0);

// Compress & Convert parameters
export const jpegQuality = signal(85);
export const compressMode = signal<CompressMode>("quality");
export const targetMaxKb = signal(500);
export const pngQuantize = signal(true);
export const webpLossy = signal(true);
export const flattenBgHex = signal("#ffffff");
export const multiSizeIco = signal(true);
export const compressPreviewBusy = signal(false);

// Export delivery parameters
export const exportNamingTpl = signal("{name}-{tool}");
export const exportConflictPolicy = signal<ConflictPolicy>("increment");
export const exportUseOrigDir = signal(false);
export const exportAlphaMask = signal(false);

// Resize parameters
export const resizeMode = signal<ResizeMode>("pixels");
export const resizeWidth = signal(1200);
export const resizeHeight = signal(800);
export const resizePercent = signal(100);
export const lockAspect = signal(true);
export const resizeFit = signal<ResizeFit>("cover");
export const resizeAxis = signal<ResizeAxis>("w");
export const resizeNoUpscale = signal(false);
export const resizeCustomized = signal(false);
export const resizeOverLimit = signal(false);
export const resizeResetSeq = signal(0);

// Unified queue
export const queue = signal<QueueItem[]>([]);
export const selectedId = signal<string | null>(null);
export const previewBusy = signal(false);
export const exportBusy = signal(false);
export const exportProgress = signal(0);

// Undo buffer
interface UndoSnapshot {
  items: QueueItem[];
  selectedId: string | null;
}
let undoSnapshot: UndoSnapshot | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const toastNotice = signal<ToastNotice | null>(null);

// Modals
export const settingsOpen = signal(false);
export const settingsTab = signal<SettingsTab>("general");
export const highlightModel = signal<string>("");
export const settingsNotice = signal<string>("");
let settingsNoticeTimer: ReturnType<typeof setTimeout> | null = null;

export const exportDialogOpen = signal(false);
export const exportDialogBatch = signal(false);
export const secondaryDialog = signal<"logs" | "shortcuts" | null>(null);
export const returnToSettingsAfterDialog = signal(false);
export const onboardingOpen = signal(false);
export const appBooting = signal(true);
export const warmingModel = signal<string | null>(null);
export const updateChecking = signal(false);

// Persistent settings
export const settings = signal<AppSettings>({
  locale: "zh-CN",
  appearance: "dark",
  coreLibPath: "",
  ortLibPath: "",
  modelDir: safeDefaultModelDir(),
  outputDir: safeDefaultOutputDir(),
  selectedModel: "silueta.onnx",
  ep: DEFAULT_PROVIDER,
  coremlUnits: "unitsAll",
  coremlFp16: true,
  cpuFallback: true,
  threads: 6,
  graphOpt: "optBasic",
  mirror: "official",
  mirrorUrl: "",
  verifyMd5: true,
  onboardingCompleted: false,
});

export const coreStatus = signal<CoreStatus>({
  coreLoaded: false,
  corePath: "",
  coreVersion: "",
  ortInitialized: false,
  ortPath: "",
  cachedSessions: 0,
});

export const scannedModels = signal<ModelStatus[]>([]);
export const modelsLoading = signal(false);
export const warmedModels = signal<string[]>([]);
export const modelDownloads = signal<Record<string, ModelDownloadProgress>>({});
export const logs = signal<LogEntry[]>([]);

// ---- Helpers ----

export function currentItem(): QueueItem | null {
  const list = queue();
  if (list.length === 0) return null;
  const id = selectedId();
  if (id) {
    const hit = list.find((item) => item.id === id);
    if (hit) return hit;
  }
  return list[0];
}

export function currentFormat(): string {
  return toolFormats()[activeTool()];
}

const BLOOD_ENCODABLE_FORMATS = new Set(["png", "jpeg", "webp", "bmp", "gif", "qoi"]);

export function formatDisplayLabel(fmt: string): string {
  return fmt === "AUTO" ? t("formatOriginal") : fmt;
}

export function resolveExportFormat(kind: ToolKind, item: QueueItem): string {
  const chosen = toolFormats()[kind];
  if (chosen !== "AUTO") return chosen.toLowerCase();
  const srcFmt = item.info?.format?.toLowerCase() ?? "";
  if (srcFmt === "jpg") return "jpeg";
  if (BLOOD_ENCODABLE_FORMATS.has(srcFmt)) return srcFmt;
  return item.info?.hasAlpha ? "png" : "jpeg";
}

export function currentBgHex(): string {
  const hovered = hoverBgHex();
  if (hovered !== null) return hovered;
  if (bgSwatchId() === 6) return customBgHex();
  const sw = BG_SWATCHES.find((s) => s.id === bgSwatchId());
  return sw ? sw.hex : "";
}

export function committedBgHex(): string {
  if (bgSwatchId() === 6) return customBgHex();
  const sw = BG_SWATCHES.find((s) => s.id === bgSwatchId());
  return sw ? sw.hex : "";
}

export function currentCutoutCanvas(): { w: number; h: number } {
  const id = cutoutCanvasPreset();
  const hit = CUTOUT_CANVAS_PRESETS.find((p) => p.id === id);
  return hit ? { w: hit.w, h: hit.h } : { w: 0, h: 0 };
}

export function toggleInspSection(key: string): void {
  inspSections.update((prev) => ({ ...prev, [key]: !prev[key] }));
}

export function allRecipes(): RecipePreset[] {
  return [...BUILTIN_RECIPES, ...customRecipes()];
}

export function useGpuEnabled(modelFilename?: string): boolean {
  if (settings().ep === "cpu") return false;
  // BRIA RMBG 2.0 (BiRefNet Swin Transformer, 7k+ nodes) fractures into 248+ CoreML
  // partitions and stalls CoreML compilation; native multi-threaded CPU is 2.4x faster.
  if (GPU_PROVIDER === "coreml" && modelFilename === "bria-rmbg-2.0.onnx") return false;
  return true;
}

export function computeResizeFor(ow: number, oh: number): ResizeComputation {
  const safeOw = Math.max(1, Math.round(ow));
  const safeOh = Math.max(1, Math.round(oh));
  if (activeTool() !== "resize" || !resizeCustomized()) {
    return {
      w: safeOw,
      h: safeOh,
      clamped: false,
      upscaled: false,
      keptOriginal: false,
      reqW: safeOw,
      reqH: safeOh,
    };
  }
  const maxScale = MAX_RESIZE_DIM / Math.max(safeOw, safeOh);
  const noUpscale = resizeNoUpscale();

  if (resizeMode() === "percent") {
    const reqScale = Math.max(0.01, resizePercent() / 100);
    if (noUpscale && reqScale >= 1) {
      return {
        w: safeOw,
        h: safeOh,
        clamped: false,
        upscaled: false,
        keptOriginal: true,
        reqW: safeOw,
        reqH: safeOh,
      };
    }
    const clamped = reqScale > maxScale + 1e-9;
    const scale = clamped ? maxScale : reqScale;
    const w = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOw * scale)));
    const h = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOh * scale)));
    return {
      w,
      h,
      clamped,
      upscaled: w > safeOw || h > safeOh,
      keptOriginal: false,
      reqW: w,
      reqH: h,
    };
  }

  const reqW = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(resizeWidth())));
  const reqH = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(resizeHeight())));

  if (lockAspect() && resizeAxis() === "max") {
    const longest = Math.max(safeOw, safeOh);
    if (noUpscale && longest <= reqW) {
      return {
        w: safeOw,
        h: safeOh,
        clamped: false,
        upscaled: false,
        keptOriginal: true,
        reqW,
        reqH: reqW,
      };
    }
    const reqScale = reqW / longest;
    const clamped = reqScale > maxScale + 1e-9;
    const scale = clamped ? maxScale : reqScale;
    const w = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOw * scale)));
    const h = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOh * scale)));
    return {
      w,
      h,
      clamped,
      upscaled: w > safeOw || h > safeOh,
      keptOriginal: false,
      reqW,
      reqH: reqW,
    };
  }

  if (!lockAspect()) {
    if (resizeFit() === "contain") {
      const rawScale = Math.min(reqW / safeOw, reqH / safeOh);
      if (noUpscale && rawScale >= 1) {
        return {
          w: safeOw,
          h: safeOh,
          clamped: false,
          upscaled: false,
          keptOriginal: true,
          reqW,
          reqH,
        };
      }
      const scale = Math.min(rawScale, maxScale);
      const w = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOw * scale)));
      const h = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOh * scale)));
      return {
        w,
        h,
        clamped: false,
        upscaled: w > safeOw || h > safeOh,
        keptOriginal: false,
        reqW,
        reqH,
      };
    }
    return {
      w: reqW,
      h: reqH,
      clamped: false,
      upscaled: reqW > safeOw || reqH > safeOh,
      keptOriginal: false,
      reqW,
      reqH,
    };
  }

  const axis = resizeAxis();
  const target = axis === "w" ? reqW : reqH;
  const base = axis === "w" ? safeOw : safeOh;
  const reqScale = target / base;
  if (noUpscale && reqScale >= 1) {
    return {
      w: safeOw,
      h: safeOh,
      clamped: false,
      upscaled: false,
      keptOriginal: true,
      reqW: safeOw,
      reqH: safeOh,
    };
  }
  const clamped = reqScale > maxScale + 1e-9;
  if (clamped) {
    const w = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOw * maxScale)));
    const h = Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOh * maxScale)));
    return {
      w,
      h,
      clamped: true,
      upscaled: w > safeOw || h > safeOh,
      keptOriginal: false,
      reqW: w,
      reqH: h,
    };
  }
  const w = axis === "w" ? target : Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOw * reqScale)));
  const h = axis === "h" ? target : Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(safeOh * reqScale)));
  return {
    w,
    h,
    clamped: false,
    upscaled: w > safeOw || h > safeOh,
    keptOriginal: false,
    reqW: w,
    reqH: h,
  };
}

export function computeResizeForItem(item: QueueItem | null): ResizeComputation {
  const ow = item?.info?.width ?? 1200;
  const oh = item?.info?.height ?? 800;
  return computeResizeFor(ow, oh);
}

export function sizeForItem(item: QueueItem | null): { w: number; h: number } {
  const res = computeResizeForItem(item);
  return { w: res.w, h: res.h };
}

export function captureResizeSnapshot(): ResizeSnapshot {
  return {
    mode: resizeMode(),
    width: resizeWidth(),
    height: resizeHeight(),
    percent: resizePercent(),
    lock: lockAspect(),
    fit: resizeFit(),
    axis: resizeAxis(),
    noUpscale: resizeNoUpscale(),
    customized: resizeCustomized(),
  };
}

export function restoreResizeSnapshot(snap: ResizeSnapshot): void {
  batch(() => {
    resizeMode.set(snap.mode);
    resizeWidth.set(snap.width);
    resizeHeight.set(snap.height);
    resizePercent.set(snap.percent);
    lockAspect.set(snap.lock);
    resizeFit.set(snap.fit);
    resizeAxis.set(snap.axis);
    resizeNoUpscale.set(snap.noUpscale);
    resizeCustomized.set(snap.customized);
    resizeOverLimit.set(false);
  });
}

export function setResizeDimension(
  axis: "w" | "h",
  rawValue: number,
  commit = false,
): { w: number; h: number; clamped: boolean } {
  const overMax = rawValue > MAX_RESIZE_DIM;
  const safe = Math.min(MAX_RESIZE_DIM, Math.max(1, Math.round(rawValue)));
  const cur = currentItem();
  const ow = cur?.info?.width ?? 1200;
  const oh = cur?.info?.height ?? 800;

  batch(() => {
    resizeMode.set("pixels");
    resizeAxis.set(axis);
    resizeCustomized.set(true);
    if (axis === "w") resizeWidth.set(safe);
    else resizeHeight.set(safe);
  });

  const computed = computeResizeFor(ow, oh);
  const clamped = overMax || computed.clamped;

  if (commit && lockAspect() && computed.clamped) {
    batch(() => {
      resizeWidth.set(computed.w);
      resizeHeight.set(computed.h);
    });
  } else if (lockAspect()) {
    if (axis === "w") resizeHeight.set(computed.h);
    else resizeWidth.set(computed.w);
  }
  return { w: computed.w, h: computed.h, clamped };
}

export function setResizePercentValue(
  rawPct: number,
  commit = false,
): { w: number; h: number; clamped: boolean } {
  const overMax = rawPct > MAX_RESIZE_PERCENT;
  const safe = Math.min(MAX_RESIZE_PERCENT, Math.max(1, Math.round(rawPct)));
  const cur = currentItem();
  const ow = cur?.info?.width ?? 1200;
  const oh = cur?.info?.height ?? 800;

  batch(() => {
    resizeMode.set("percent");
    resizePercent.set(safe);
    resizeCustomized.set(safe !== 100);
    if (safe > 100 && resizeNoUpscale()) resizeNoUpscale.set(false);
  });

  const computed = computeResizeFor(ow, oh);
  const clamped = overMax || computed.clamped;
  if (commit && computed.clamped) {
    const maxPct = Math.max(1, Math.floor((MAX_RESIZE_DIM / Math.max(1, ow, oh)) * 100));
    resizePercent.set(Math.min(MAX_RESIZE_PERCENT, maxPct));
  }
  return { w: computed.w, h: computed.h, clamped };
}

export function setResizeMode(mode: ResizeMode): void {
  if (resizeMode() === mode) return;
  const cur = currentItem();
  const ow = cur?.info?.width ?? 1200;
  const sz = sizeForItem(cur);
  batch(() => {
    resizeOverLimit.set(false);
    if (mode === "percent") {
      const pct = resizeCustomized()
        ? Math.min(MAX_RESIZE_PERCENT, Math.max(1, Math.round((sz.w / Math.max(1, ow)) * 100)))
        : 100;
      resizePercent.set(pct);
      resizeMode.set("percent");
    } else {
      resizeWidth.set(sz.w);
      resizeHeight.set(sz.h);
      if (resizeAxis() === "max") resizeAxis.set("w");
      resizeMode.set("pixels");
    }
  });
}

export function toggleLockAspect(next?: boolean): void {
  const target = next ?? !lockAspect();
  if (target === lockAspect()) return;
  const cur = currentItem();
  const sz = sizeForItem(cur);
  easeLayout(150);
  batch(() => {
    resizeWidth.set(sz.w);
    resizeHeight.set(sz.h);
    if (target && resizeAxis() === "max") resizeAxis.set("w");
    else if (!target) resizeAxis.set("w");
    lockAspect.set(target);
  });
}

export function swapResizeDimensions(): void {
  const w = resizeWidth();
  const h = resizeHeight();
  batch(() => {
    resizeWidth.set(h);
    resizeHeight.set(w);
    resizeCustomized.set(true);
    resizeResetSeq.update((n) => n + 1);
  });
}

export function toggleResizeNoUpscale(): void {
  resizeNoUpscale.set(!resizeNoUpscale());
}

export function resetResizeToOriginal(): void {
  const cur = currentItem();
  const ow = cur?.info?.width ?? 1200;
  const oh = cur?.info?.height ?? 800;
  batch(() => {
    resizeMode.set("pixels");
    resizeWidth.set(ow);
    resizeHeight.set(oh);
    resizePercent.set(100);
    resizeAxis.set("w");
    lockAspect.set(true);
    resizeFit.set("cover");
    resizeNoUpscale.set(false);
    resizeCustomized.set(false);
    resizeOverLimit.set(false);
    resizeResetSeq.update((n) => n + 1);
  });
}

export function applyResizePreset(preset: ResizePreset): void {
  if (preset.kind === "original") {
    resetResizeToOriginal();
    return;
  }
  if (preset.kind === "percent") {
    const res = setResizePercentValue(preset.percent, true);
    resizeResetSeq.update((n) => n + 1);
    if (res.clamped) showToast(t("limit"), "info");
    return;
  }
  if (preset.kind === "maxEdge") {
    const safe = Math.min(MAX_RESIZE_DIM, Math.max(1, Math.round(preset.maxEdge)));
    batch(() => {
      resizeMode.set("pixels");
      lockAspect.set(true);
      resizeAxis.set("max");
      resizeNoUpscale.set(true);
      resizeWidth.set(safe);
      resizeHeight.set(safe);
      resizeCustomized.set(true);
      resizeOverLimit.set(false);
      resizeResetSeq.update((n) => n + 1);
    });
    if (preset.maxEdge > MAX_RESIZE_DIM) showToast(t("limit"), "info");
    return;
  }
  if (preset.kind === "width") {
    batch(() => {
      resizeMode.set("pixels");
      lockAspect.set(true);
    });
    const res = setResizeDimension("w", preset.width, true);
    resizeResetSeq.update((n) => n + 1);
    if (res.clamped) showToast(t("limit"), "info");
    return;
  }
  if (lockAspect()) easeLayout(150);
  batch(() => {
    resizeMode.set("pixels");
    lockAspect.set(false);
    resizeFit.set(preset.fit);
    resizeWidth.set(Math.min(MAX_RESIZE_DIM, Math.max(1, preset.width)));
    resizeHeight.set(Math.min(MAX_RESIZE_DIM, Math.max(1, preset.height)));
    resizeCustomized.set(true);
    resizeOverLimit.set(false);
    resizeResetSeq.update((n) => n + 1);
  });
  if (preset.width > MAX_RESIZE_DIM || preset.height > MAX_RESIZE_DIM) {
    showToast(t("limit"), "info");
  }
}

export function appendLog(level: LogEntry["level"], scope: string, message: string): void {
  const entry: LogEntry = {
    id: nextId("log"),
    time: timestampNow(),
    level,
    scope,
    message,
  };
  logs.update((list) => [entry, ...list].slice(0, 400));
}

export function clearLogs(): void {
  logs.set([]);
}

export function dismissToast(): void {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastNotice.set(null);
  undoSnapshot = null;
}

export function showToast(
  text: string,
  tone: ToastNotice["tone"] = "info",
  canUndo = false,
  action?: { label: string; onAction: () => void },
): void {
  if (toastTimer) clearTimeout(toastTimer);
  if (!canUndo) undoSnapshot = null;
  toastNotice.set({
    text,
    tone,
    canUndo,
    actionLabel: action?.label,
    onAction: action?.onAction,
  });
  const durationMs = canUndo || action ? 4200 : tone === "error" ? 2800 : 1800;
  toastTimer = setTimeout(() => {
    toastNotice.set(null);
    undoSnapshot = null;
  }, durationMs);
}

export function flashSettingsNotice(text: string): void {
  if (settingsNoticeTimer) clearTimeout(settingsNoticeTimer);
  settingsNotice.set(text);
  settingsNoticeTimer = setTimeout(() => {
    settingsNotice.set("");
  }, 1800);
}

export function openSettingsModal(tab: SettingsTab = "general", focusModel = ""): void {
  batch(() => {
    secondaryDialog.set(null);
    settingsTab.set(tab);
    highlightModel.set(focusModel);
    settingsOpen.set(true);
  });
}

export function closeSettingsModal(): void {
  batch(() => {
    settingsOpen.set(false);
    highlightModel.set("");
  });
}

export function openSecondaryModal(kind: "logs" | "shortcuts", fromSettings = false): void {
  batch(() => {
    returnToSettingsAfterDialog.set(fromSettings);
    settingsOpen.set(false);
    secondaryDialog.set(kind);
  });
}

export function closeSecondaryModal(goBackToSettings = false): void {
  const back = goBackToSettings && returnToSettingsAfterDialog();
  batch(() => {
    secondaryDialog.set(null);
    returnToSettingsAfterDialog.set(false);
    if (back) settingsOpen.set(true);
  });
}

export function openOnboarding(): void {
  batch(() => {
    settingsOpen.set(false);
    secondaryDialog.set(null);
    exportDialogOpen.set(false);
    onboardingOpen.set(true);
  });
}

export async function completeOnboarding(): Promise<void> {
  onboardingOpen.set(false);
  await updateSettings({ onboardingCompleted: true });
}

// ---- Settings Persistence & Runtime Bootstrap ----

function mergeSettings(patch: Partial<AppSettings>): AppSettings {
  const merged = { ...settings(), ...patch };
  merged.ep = normalizeProvider(merged.ep);
  return merged;
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  const merged = mergeSettings(patch);
  settings.set(merged);
  if (patch.locale) {
    locale.set(patch.locale);
  }
  if (patch.appearance) {
    setColorScheme(patch.appearance);
  }
  await persistSettings(merged);
}

async function persistSettings(value: AppSettings): Promise<void> {
  try {
    await Storage.setItem(SETTINGS_KEY, JSON.stringify(value));
  } catch (err) {
    appendLog("warn", "Settings", `Failed to persist settings: ${String(err)}`);
  }
}

export async function bootstrapStore(): Promise<void> {
  appBooting.set(true);
  try {
    const raw = await Storage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      if (
        typeof parsed.outputDir === "string" &&
        parsed.outputDir.endsWith("/com.helsonlin.jevet/output")
      ) {
        parsed.outputDir = safeDefaultOutputDir();
      }
      const merged = mergeSettings(parsed);
      settings.set(merged);
      locale.set(merged.locale);
      setColorScheme(merged.appearance);
      if (parsed.ep !== undefined && parsed.ep !== merged.ep) {
        // Older builds saved CoreML on every OS, including during onboarding.
        await persistSettings(merged);
      }
    } else {
      setColorScheme(settings().appearance);
    }
    const rawRecipes = await Storage.getItem(CUSTOM_RECIPES_KEY);
    if (rawRecipes) {
      const parsed = JSON.parse(rawRecipes) as RecipePreset[];
      if (Array.isArray(parsed)) customRecipes.set(parsed);
    }
    if (onWorkflowBootstrap) {
      await onWorkflowBootstrap();
    }
  } catch (err) {
    appendLog("warn", "Bootstrap", `Could not read saved settings: ${String(err)}`);
  }

  if (!settings().onboardingCompleted) {
    onboardingOpen.set(true);
  }

  try {
    await reloadCoreRuntime();
  } finally {
    appBooting.set(false);
  }

  if (settings().onboardingCompleted) {
    void checkAppUpdates(true);
  }
}

export async function checkAppUpdates(quiet = false): Promise<void> {
  if (updateChecking()) return;
  updateChecking.set(true);
  try {
    const info = shellInfo();
    if (!quiet) {
      appendLog("info", "Updater", "Checking for application updates…");
    }
    await promptForUpdate({ quiet, locale: locale() });
    if (!quiet && info.version == null) {
      if (settingsOpen()) flashSettingsNotice(t("updatesDevNotice"));
      else showToast(t("updatesDevNotice"), "info");
    }
  } catch (err) {
    appendLog("warn", "Updater", `Update check failed: ${String(err)}`);
  } finally {
    updateChecking.set(false);
  }
}

export async function reloadCoreRuntime(): Promise<boolean> {
  const cfg = settings();
  try {
    const st = await JeveCore.loadCore(cfg.coreLibPath.trim() ? cfg.coreLibPath.trim() : null);
    coreStatus.set(st);
    appendLog("info", "BloodCore", `Loaded libjevet_core v${st.coreVersion} (${st.corePath})`);
  } catch (err) {
    appendLog("warn", "BloodCore", `Blood core not loaded yet: ${String(err)}`);
    return false;
  }

  if (cfg.ortLibPath.trim().length > 0) {
    await initializeOrt(cfg.ortLibPath.trim(), false);
  } else {
    await autoInitializeOrt(false);
  }
  await refreshModels();
  return true;
}

export async function autoInitializeOrt(showFeedback = true): Promise<boolean> {
  try {
    const st = await JeveCore.initOrt(null);
    coreStatus.set(st);
    appendLog("info", "ONNX", `Auto-discovered ONNX Runtime: ${st.ortPath}`);
    if (showFeedback) flashSettingsNotice(t("runtimeReloaded"));
    return true;
  } catch (err) {
    appendLog("info", "ONNX", `ONNX Runtime not auto-detected: ${String(err)}`);
    return false;
  }
}

export async function initializeOrt(ortPath: string, showFeedback = true): Promise<boolean> {
  try {
    const st = await JeveCore.initOrt(ortPath);
    coreStatus.set(st);
    appendLog("info", "ONNX", `Initialized ONNX Runtime: ${ortPath}`);
    if (showFeedback) flashSettingsNotice(t("runtimeReloaded"));
    return true;
  } catch (err) {
    appendLog("error", "ONNX", `Failed to initialize ONNX Runtime: ${String(err)}`);
    return false;
  }
}

// ---- Model Catalog, Download, Warmup & Cache ----

export async function refreshModels(): Promise<void> {
  const dir = settings().modelDir;
  modelsLoading.set(true);
  try {
    const report = await JeveCore.scanModels(dir);
    scannedModels.set(report.models);
    const readyCount = report.models.filter((m) => m.downloaded).length;
    appendLog("info", "Models", `Scanned ${dir}: ${readyCount}/${report.models.length} ready`);

    // Auto-pick a downloaded model if current selection isn't installed yet
    const cur = settings().selectedModel;
    const curStatus = report.models.find((m) => m.filename === cur);
    if (!curStatus?.downloaded) {
      const firstReady = report.models.find((m) => m.downloaded);
      if (firstReady) {
        await updateSettings({ selectedModel: firstReady.filename });
      }
    }
  } catch (err) {
    appendLog("error", "Models", `Scan failed: ${String(err)}`);
  } finally {
    modelsLoading.set(false);
  }
}

export function isModelDownloaded(filename: string): boolean {
  const hit = scannedModels().find((m) => m.filename === filename);
  if (!hit) return false;
  if (hit.downloaded) return true;
  // Allow using an existing valid-sized ONNX file if MD5 check is disabled or for mirror-sourced BRIA 2.0
  return (!settings().verifyMd5 || filename === "bria-rmbg-2.0.onnx") && hit.exists && hit.fileSize > 1_000_000;
}

function resolveModelUrl(meta: ModelMeta): string {
  const cfg = settings();
  if (cfg.mirror === "customMirror" && cfg.mirrorUrl.trim().length > 0) {
    const base = cfg.mirrorUrl.trim().replace(/\/+$/, "");
    return `${base}/${meta.filename}`;
  }
  if (cfg.mirror === "hfMirror") return meta.hfMirrorUrl;
  if (cfg.mirror === "github") return meta.githubUrl;
  return meta.officialUrl;
}

export async function startModelDownload(filename: string): Promise<void> {
  if (modelDownloads()[filename]) return;
  const meta = modelMetaFor(filename);
  const cfg = settings();
  const url = resolveModelUrl(meta);
  if (!url) return;

  const destPath = joinPath(cfg.modelDir, filename);
  modelDownloads.update((prev) => ({
    ...prev,
    [filename]: { phase: "downloading", progress: 2, downloadedBytes: 0 },
  }));
  appendLog("info", "Models", `Downloading ${filename} from ${url}`);

  const poll = setInterval(() => {
    try {
      const bytes = JeveCore.downloadProgress(destPath);
      const pct = Math.min(98, Math.max(2, Math.round((bytes / Math.max(1, meta.approxBytes)) * 100)));
      modelDownloads.update((prev) => {
        if (!prev[filename]) return prev;
        return {
          ...prev,
          [filename]: { phase: pct >= 98 ? "verifying" : "downloading", progress: pct, downloadedBytes: bytes },
        };
      });
    } catch {
      // Ignore transient poll errors in stubbed test environments
    }
  }, 350);

  try {
    const checkMd5 =
      cfg.verifyMd5 && filename !== "bria-rmbg-2.0.onnx" ? meta.expectedMd5 : null;
    await JeveCore.downloadModel(url, destPath, checkMd5);
    clearInterval(poll);
    modelDownloads.update((prev) => {
      const next = { ...prev };
      delete next[filename];
      return next;
    });
    await refreshModels();
    flashSettingsNotice(`${meta.name} · ${t("modelReadyToast")}`);
    appendLog("info", "Models", `Downloaded and verified ${filename}`);
  } catch (err) {
    clearInterval(poll);
    modelDownloads.update((prev) => {
      const next = { ...prev };
      delete next[filename];
      return next;
    });
    const reason = String(err);
    appendLog("error", "Models", `Download failed for ${filename}: ${reason}`);
    flashSettingsNotice(`${meta.name} · ${t("modelDownloadFail")} (${reason})`);
  }
}

export function cancelModelDownload(filename: string): void {
  const destPath = joinPath(settings().modelDir, filename);
  try {
    JeveCore.cancelDownload(destPath);
  } catch {
    // ignore
  }
  modelDownloads.update((prev) => {
    const next = { ...prev };
    delete next[filename];
    return next;
  });
  appendLog("info", "Models", `Canceled download for ${filename}`);
}

export async function deleteModelFile(filename: string): Promise<void> {
  const destPath = joinPath(settings().modelDir, filename);
  try {
    await JeveCore.deleteModel(destPath);
    warmedModels.update((list) => list.filter((x) => x !== filename));
    await refreshModels();
    flashSettingsNotice(t("modelDeleted"));
    appendLog("info", "Models", `Deleted ${filename}`);
  } catch (err) {
    appendLog("error", "Models", `Delete failed for ${filename}: ${String(err)}`);
  }
}

export async function warmupModel(filename: string): Promise<void> {
  if (warmingModel()) return;
  const cfg = settings();
  const modelPath = joinPath(cfg.modelDir, filename);
  warmingModel.set(filename);
  try {
    const count = await JeveCore.warmupSession(modelPath, cfg.threads, useGpuEnabled(filename));
    coreStatus.update((prev) => ({ ...prev, cachedSessions: count }));
    warmedModels.update((list) => {
      const filtered = list.filter((x) => x !== filename);
      return [...filtered, filename].slice(-3);
    });
    appendLog("info", "ONNX", `Warmed up session ${filename} (cached=${count})`);
    flashSettingsNotice(`${t("modelWarmed")} (${count}/3)`);
  } catch (err) {
    appendLog("error", "ONNX", `Warmup failed for ${filename}: ${String(err)}`);
    flashSettingsNotice(String(err));
  } finally {
    warmingModel.set(null);
  }
}

export async function clearOrtSessionCache(): Promise<void> {
  try {
    await JeveCore.clearCache();
    coreStatus.update((prev) => ({ ...prev, cachedSessions: 0 }));
    warmedModels.set([]);
    appendLog("info", "ONNX", "Cleared cached ONNX sessions");
    flashSettingsNotice(t("cacheCleared"));
  } catch (err) {
    appendLog("error", "ONNX", `Failed to clear cache: ${String(err)}`);
  }
}

// ---- Unified Queue Operations ----

const SUPPORTED_IMAGE_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "heic",
  "heif",
  "hif",
  "avif",
  "tif",
  "tiff",
  "gif",
  "bmp",
  "qoi",
]);

function isSupportedImagePath(p: string): boolean {
  const dot = p.lastIndexOf(".");
  if (dot < 0) return false;
  return SUPPORTED_IMAGE_EXTS.has(p.slice(dot + 1).toLowerCase());
}

export async function addFiles(
  paths: string[],
  relativeDirMap?: Record<string, string>,
): Promise<void> {
  let resolvedPaths = paths;
  const relMap: Record<string, string> = { ...(relativeDirMap ?? {}) };
  if (typeof JeveCore.expandInputPaths === "function") {
    try {
      const localPaths = paths.map(uriToLocalPath).filter((p) => p.length > 0);
      const expanded = await JeveCore.expandInputPaths(localPaths);
      if (expanded && expanded.length > 0) {
        resolvedPaths = expanded.map((e) => e.path);
        for (const e of expanded) {
          if (e.relativeDir) relMap[e.path] = e.relativeDir;
        }
      }
    } catch {
      // Fall back to direct file path parsing in test/stubbed environments
    }
  }

  const existing = new Set(queue().map((item) => item.inputPath));
  const fresh: QueueItem[] = [];
  let skippedUnsupported = 0;
  for (const rawPath of resolvedPaths) {
    const p = uriToLocalPath(rawPath);
    if (!p || existing.has(p)) continue;
    if (!isSupportedImagePath(p)) {
      skippedUnsupported += 1;
      continue;
    }
    existing.add(p);
    fresh.push({
      id: nextId("img"),
      inputPath: p,
      fileName: basenameOf(p),
      relativeDir: relMap[p] ?? "",
      info: null,
      maskPath: null,
      maskKey: "",
      previewCutoutPath: null,
      previewCutoutKey: "",
      previewResult: null,
      previewComposeResult: null,
      compressPreviewPath: null,
      compressPreviewKey: "",
      compressPreviewResult: null,
      lastOutputPath: null,
      lastCompressResult: null,
      status: "pending",
      error: null,
    });
  }
  if (skippedUnsupported > 0) {
    showToast(t("unsupportedFormat"), "error");
  }
  if (fresh.length === 0) return;

  if (queue().length === 0) easeLayout(200);
  batch(() => {
    queue.update((prev) => [...prev, ...fresh]);
    selectedId.set(fresh[0].id);
    zoomLevel.set(100);
  });
  appendLog("info", "Queue", `Added ${fresh.length} image(s)`);

  for (const item of fresh) {
    try {
      const info = await JeveCore.probeImage(item.inputPath);
      queue.update((list) => list.map((x) => (x.id === item.id ? { ...x, info } : x)));
      if (!resizeCustomized() && selectedId() === item.id && info.width > 0 && info.height > 0) {
        resizeWidth.set(info.width);
        resizeHeight.set(info.height);
      }
    } catch (err) {
      appendLog("warn", "Probe", `Could not probe ${item.fileName}: ${String(err)}`);
    }
  }

  // Trigger live preview automatically
  if (workspaceMode() === "workflow") {
    onWorkflowPreviewNeeded?.(fresh[0].id);
  } else if (activeTool() === "cut" && coreStatus().ortInitialized && isModelDownloaded(settings().selectedModel)) {
    void generateCutoutPreview(fresh[0].id);
  } else if (activeTool() === "compress") {
    scheduleCompressPreview(fresh[0].id, 60);
  }
}

export function selectItem(id: string): void {
  const target = queue().find((x) => x.id === id);
  if (!target) return;
  batch(() => {
    selectedId.set(id);
    zoomLevel.set(100);
    if (target.info && !resizeCustomized()) {
      resizeWidth.set(target.info.width);
      resizeHeight.set(target.info.height);
    }
  });
  if (workspaceMode() === "workflow") {
    onWorkflowPreviewNeeded?.(target.id);
  } else if (
    activeTool() === "cut" &&
    coreStatus().ortInitialized &&
    isModelDownloaded(settings().selectedModel)
  ) {
    void generateCutoutPreview(target.id);
  } else if (activeTool() === "compress") {
    scheduleCompressPreview(target.id, 60);
  }
}

export function selectOffset(delta: number): void {
  const list = queue();
  if (list.length <= 1) return;
  const curId = selectedId();
  const idx = Math.max(0, list.findIndex((x) => x.id === curId));
  const next = list[(idx + delta + list.length) % list.length];
  if (next) selectItem(next.id);
}

export function removeItem(id: string): void {
  const list = queue();
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) return;
  undoSnapshot = { items: [...list], selectedId: selectedId() };
  const next = list.filter((x) => x.id !== id);
  if (next.length === 0) easeLayout(200);
  batch(() => {
    queue.set(next);
    if (selectedId() === id) {
      selectedId.set(next.length > 0 ? next[Math.min(idx, next.length - 1)].id : null);
    }
    if (next.length === 0) focusMode.set(false);
  });
  showToast(t("removed"), "info", true);
}

export function clearQueue(): void {
  const list = queue();
  if (list.length === 0) return;
  undoSnapshot = { items: [...list], selectedId: selectedId() };
  easeLayout(200);
  batch(() => {
    queue.set([]);
    selectedId.set(null);
    focusMode.set(false);
    resizeCustomized.set(false);
    resizeResetSeq.update((n) => n + 1);
  });
  showToast(t("removed"), "info", true);
}

export function undoQueueChange(): void {
  if (!undoSnapshot) return;
  const snap = undoSnapshot;
  undoSnapshot = null;
  if ((queue().length === 0) !== (snap.items.length === 0)) easeLayout(200);
  batch(() => {
    queue.set(snap.items);
    selectedId.set(snap.selectedId);
    toastNotice.set(null);
  });
}

// ---- Tool & Option Actions ----

export function setTool(kind: ToolKind): void {
  batch(() => {
    edgeEditorOpen.set(false);
    focusMode.set(false);
    workspaceMode.set("tool");
    activeTool.set(kind);
  });
  const cur = currentItem();
  if (kind === "resize" && cur?.info && !resizeCustomized()) {
    resizeWidth.set(cur.info.width);
    resizeHeight.set(cur.info.height);
  }
  if (
    kind === "cut" &&
    cur &&
    coreStatus().ortInitialized &&
    isModelDownloaded(settings().selectedModel)
  ) {
    void generateCutoutPreview(cur.id);
  } else if (kind === "compress" && cur) {
    scheduleCompressPreview(cur.id, 60);
  }
}

export function setFormatForActiveTool(nextFmt: string): void {
  const kind = activeTool();
  toolFormats.update((prev) => ({ ...prev, [kind]: nextFmt }));
  if (kind === "cut" && nextFmt === "JPEG" && bgSwatchId() === 0) {
    bgSwatchId.set(1);
    showToast(t("noAlpha"), "info");
  }
  if (kind === "compress" && currentItem()) {
    scheduleCompressPreview(currentItem()!.id, 80);
  }
}

export function setBgSwatch(id: number): void {
  bgSwatchId.set(id);
  if (id === 0 && activeTool() === "cut" && currentFormat() === "JPEG") {
    toolFormats.update((prev) => ({ ...prev, cut: "PNG" }));
    showToast(t("switchedPNG"), "info");
  }
  if (previewMode() === "source") {
    previewMode.set("result");
  }
  if (activeTool() === "cut" && currentItem()) {
    scheduleCutoutRecompose(currentItem()!.id, 50);
  }
}

export function applyRecipe(recipeId: string): void {
  const rec = allRecipes().find((r) => r.id === recipeId);
  if (!rec) return;
  batch(() => {
    activeRecipeId.set(rec.id);
    activeTool.set(rec.tool);
    toolFormats.update((p) => ({ ...p, [rec.tool]: rec.format }));
    if (rec.tool === "cut") {
      bgSwatchId.set(rec.bgSwatchId ?? 0);
      if (rec.customBgHex) customBgHex.set(rec.customBgHex);
      edgeDecontaminate.set(rec.decontaminate ?? 0);
      edgeShift.set(rec.edgeShift ?? 0);
      edgeFeather.set(rec.edgeFeather ?? 0);
      maskOnlyPreview.set(false);
      cutoutTrim.set(rec.trim ?? false);
      cutoutCanvasPreset.set(rec.canvasPreset ?? "original");
      cutoutFillRatio.set(rec.fillRatio ?? 85);
      cutoutAlign.set(rec.align ?? "center");
      cutoutShadowOn.set(rec.shadowOn ?? false);
      cutoutShadowStrength.set(rec.shadowStrength ?? 35);
      cutoutStrokeOn.set(rec.strokeOn ?? false);
      cutoutStrokePx.set(rec.strokePx ?? 4);
      cutoutStrokeHex.set(rec.strokeHex ?? "#ffffff");
      cutoutBudgetKb.set(rec.cutoutBudgetKb ?? 0);
      inspSections.update((s) => ({
        ...s,
        modelBg: true,
        framing: !!(rec.trim || (rec.canvasPreset && rec.canvasPreset !== "original")),
        effects: !!(rec.shadowOn || rec.strokeOn),
      }));
    } else if (rec.tool === "compress") {
      compressMode.set(rec.compressMode ?? "quality");
      if (rec.quality) jpegQuality.set(rec.quality);
      if (rec.targetMaxKb) targetMaxKb.set(rec.targetMaxKb);
      if (rec.pngQuantize !== undefined) pngQuantize.set(rec.pngQuantize);
      if (rec.webpLossy !== undefined) webpLossy.set(rec.webpLossy);
    }
  });
  const label = rec.nameKey ? t(rec.nameKey) : rec.customName ?? rec.id;
  showToast(`${t("recipeApplied")} · ${label}`, "success");
  const cur = currentItem();
  if (cur) {
    if (rec.tool === "cut" && coreStatus().ortInitialized && isModelDownloaded(settings().selectedModel)) {
      scheduleCutoutRecompose(cur.id, 60);
    } else if (rec.tool === "compress") {
      scheduleCompressPreview(cur.id, 60);
    }
  }
}

export function clearActiveRecipe(): void {
  if (!activeRecipeId()) return;
  activeRecipeId.set(null);
  showToast(t("recipeCleared"), "info");
}

export async function saveCustomRecipe(name?: string): Promise<void> {
  const kind = activeTool();
  const fmt = currentFormat();
  const idx = customRecipes().length + 1;
  const recipe: RecipePreset = {
    id: `custom-${Date.now()}`,
    customName: name?.trim() || `${t(kind)} #${idx}`,
    customSub:
      kind === "cut"
        ? `${cutoutCanvasPreset() !== "original" ? cutoutCanvasPreset() : "原尺寸"} · ${fmt}`
        : `${fmt} · ${compressMode() === "budget" ? `≤${targetMaxKb()}KB` : `Q${jpegQuality()}`}`,
    tool: kind,
    format: fmt,
    bgSwatchId: bgSwatchId(),
    customBgHex: customBgHex(),
    decontaminate: edgeDecontaminate(),
    edgeShift: edgeShift(),
    edgeFeather: edgeFeather(),
    trim: cutoutTrim(),
    canvasPreset: cutoutCanvasPreset(),
    fillRatio: cutoutFillRatio(),
    align: cutoutAlign(),
    shadowOn: cutoutShadowOn(),
    shadowStrength: cutoutShadowStrength(),
    strokeOn: cutoutStrokeOn(),
    strokePx: cutoutStrokePx(),
    strokeHex: cutoutStrokeHex(),
    cutoutBudgetKb: cutoutBudgetKb(),
    compressMode: compressMode(),
    quality: jpegQuality(),
    targetMaxKb: targetMaxKb(),
    pngQuantize: pngQuantize(),
    webpLossy: webpLossy(),
  };
  const next = [...customRecipes(), recipe];
  customRecipes.set(next);
  activeRecipeId.set(recipe.id);
  try {
    await Storage.setItem(CUSTOM_RECIPES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors in tests
  }
  showToast(`${t("recipeSaved")} · ${recipe.customName}`, "success");
}

export async function pasteFromClipboard(): Promise<void> {
  const native = JeveCore as typeof JeveCore & {
    readClipboardImages?: () => Promise<string[]>;
  };
  try {
    let paths: string[] = [];
    if (typeof native.readClipboardImages === "function") {
      paths = (await native.readClipboardImages()) ?? [];
    } else if (typeof JeveCore.readClipboardImage === "function") {
      const single = await JeveCore.readClipboardImage();
      if (single) paths = [single];
    }
    if (paths.length === 0) {
      showToast(t("clipboardEmpty"), "info");
      return;
    }
    await addFiles(paths);
  } catch (err) {
    showToast(String(err), "error");
  }
}

export async function copyCurrentResultToClipboard(): Promise<void> {
  const cur = currentItem();
  if (!cur) return;
  if (typeof JeveCore.copyImageToClipboard !== "function") return;
  const kind = activeTool();
  let targetPath = cur.inputPath;
  if (workspaceMode() === "workflow" && cur.workflowPreviewOutputs?.[0]?.path) {
    targetPath = cur.workflowPreviewOutputs[0].path;
  } else if (kind === "cut" && cur.previewCutoutPath) {
    targetPath = cur.previewCutoutPath;
  } else if (kind === "compress" && cur.compressPreviewPath) {
    targetPath = cur.compressPreviewPath;
  } else if (cur.lastOutputPath) {
    targetPath = cur.lastOutputPath;
  }
  try {
    const ok = await JeveCore.copyImageToClipboard(targetPath);
    if (ok) showToast(t("copiedImage"), "success");
    else showToast(t("clipboardEmpty"), "error");
  } catch (err) {
    showToast(String(err), "error");
  }
}

export async function revealPathInFolder(path: string): Promise<void> {
  if (typeof JeveCore.revealInFolder !== "function") return;
  try {
    await JeveCore.revealInFolder(path);
  } catch {
    // ignore
  }
}

export function resetCurrentTool(): void {
  const kind = activeTool();
  batch(() => {
    activeRecipeId.set(null);
    if (kind === "cut") {
      toolFormats.update((p) => ({ ...p, cut: "PNG" }));
      bgSwatchId.set(0);
      hardEdge.set(false);
      alphaThreshold.set(128);
      edgeDecontaminate.set(0);
      edgeShift.set(0);
      edgeFeather.set(0);
      maskOnlyPreview.set(false);
      cutoutTrim.set(false);
      cutoutCanvasPreset.set("original");
      cutoutFillRatio.set(85);
      cutoutAlign.set("center");
      cutoutShowSafeGuide.set(false);
      cutoutShadowOn.set(false);
      cutoutShadowStrength.set(35);
      cutoutStrokeOn.set(false);
      cutoutStrokePx.set(4);
      cutoutStrokeHex.set("#ffffff");
      cutoutBudgetKb.set(0);
      edgeEditorOpen.set(false);
      previewMode.set("compare");
      splitPos.set(46);
    } else if (kind === "compress") {
      toolFormats.update((p) => ({ ...p, compress: "JPEG" }));
      compressMode.set("quality");
      jpegQuality.set(85);
      targetMaxKb.set(500);
      pngQuantize.set(true);
      webpLossy.set(true);
      flattenBgHex.set("#ffffff");
    } else if (kind === "convert") {
      toolFormats.update((p) => ({ ...p, convert: "WebP" }));
      multiSizeIco.set(true);
    } else if (kind === "resize") {
      toolFormats.update((p) => ({ ...p, resize: "AUTO" }));
      resizeMode.set("pixels");
      resizePercent.set(100);
      lockAspect.set(true);
      resizeFit.set("cover");
      resizeAxis.set("w");
      resizeNoUpscale.set(false);
      resizeCustomized.set(false);
      resizeOverLimit.set(false);
      resizeResetSeq.update((n) => n + 1);
      const cur = currentItem();
      resizeWidth.set(cur?.info?.width ?? 1200);
      resizeHeight.set(cur?.info?.height ?? 800);
    }
    zoomLevel.set(100);
  });
  const cur = currentItem();
  if (cur && kind === "cut" && cur.maskPath) scheduleCutoutRecompose(cur.id, 40);
  if (cur && kind === "compress") scheduleCompressPreview(cur.id, 40);
}

// ---- Two-Stage Live Cutout Preview, Live Compress Preview & Real Batch Export ----

function cutoutMaskKey(): string {
  const cfg = settings();
  return `${cfg.selectedModel}|${cfg.ep}`;
}

export function cutoutHasFraming(): boolean {
  const canvas = currentCutoutCanvas();
  return cutoutTrim() || (canvas.w > 0 && canvas.h > 0);
}

function currentComposeOptions(forExport: boolean, resolvedFmt = "png"): ComposeCutoutOptions {
  const canvas = currentCutoutCanvas();
  const bg = forExport
    ? resolvedFmt === "jpeg"
      ? committedBgHex() || "#ffffff"
      : committedBgHex()
    : committedBgHex();
  return {
    outputFormat: forExport ? resolvedFmt : "png",
    quality: forExport ? (cutoutBudgetKb() > 0 ? 92 : 95) : 95,
    maxBytes: forExport && cutoutBudgetKb() > 0 ? cutoutBudgetKb() * 1024 : 0,
    alphaThreshold: hardEdge() ? alphaThreshold() : 0,
    decontaminate: edgeDecontaminate(),
    edgeShift: edgeShift(),
    edgeFeather: edgeFeather(),
    trim: cutoutTrim(),
    canvasW: canvas.w,
    canvasH: canvas.h,
    subjectScale: cutoutFillRatio() / 100,
    align: cutoutAlign(),
    shadowOpacity: cutoutShadowOn() ? cutoutShadowStrength() : 0,
    strokePx: cutoutStrokeOn() ? cutoutStrokePx() : 0,
    strokeHex: cutoutStrokeHex(),
    bgHex: forExport ? bg : cutoutHasFraming() || cutoutShadowOn() ? bg : "",
    maskOnly: forExport ? false : maskOnlyPreview(),
  };
}

function cutoutPreviewKey(): string {
  const opts = currentComposeOptions(false, "png");
  return `${cutoutMaskKey()}|${JSON.stringify(opts)}`;
}

export function previewUsesCpuFallback(): boolean {
  const item = currentItem();
  return (
    settings().ep !== "cpu" &&
    item?.previewCutoutKey.startsWith(`${cutoutMaskKey()}|`) === true &&
    item.previewResult?.activeEp === "cpu"
  );
}

let cutoutComposeSeq = 0;
let cutoutDebounceTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleCutoutRecompose(itemId?: string, delayMs = 90): void {
  if (cutoutDebounceTimer) clearTimeout(cutoutDebounceTimer);
  cutoutDebounceTimer = setTimeout(() => {
    cutoutDebounceTimer = null;
    void generateCutoutPreview(itemId);
  }, delayMs);
}

export async function prefetchPreviewImage(path: string): Promise<void> {
  if (!path) return;
  try {
    const fn = (Image as unknown as { prefetch?: (s: string) => Promise<void> }).prefetch;
    if (typeof fn === "function") {
      await fn(path);
    }
  } catch {
    // Ignore in headless tests where mock preview paths do not exist on disk
  }
}

export async function generateCutoutPreview(itemId?: string): Promise<void> {
  const targetId = itemId ?? currentItem()?.id;
  if (!targetId) return;
  const item = queue().find((x) => x.id === targetId);
  if (!item) return;
  const cfg = settings();
  if (!coreStatus().ortInitialized) {
    showToast(t("engineOffline"), "error");
    return;
  }
  if (!isModelDownloaded(cfg.selectedModel)) {
    openSettingsModal("models", cfg.selectedModel);
    flashSettingsNotice(t("modelNeedDownload"));
    return;
  }

  const key = cutoutPreviewKey();
  if (item.previewCutoutPath && item.previewCutoutKey === key) return;

  const mySeq = ++cutoutComposeSeq;
  const modelPath = joinPath(cfg.modelDir, cfg.selectedModel);
  const mKey = cutoutMaskKey();
  const hasTwoStage =
    typeof JeveCore.inferMaskFile === "function" &&
    typeof JeveCore.composeCutoutFile === "function";
  const needsMaskInference = !hasTwoStage || !item.maskPath || item.maskKey !== mKey;

  if (needsMaskInference) {
    previewBusy.set(true);
  }
  try {
    if (hasTwoStage) {
      let maskPath = item.maskPath;
      let activeEp = item.previewResult?.activeEp ?? cfg.ep;
      let maskInferRes = item.previewResult;

      if (!maskPath || item.maskKey !== mKey) {
        const nextMaskPath = joinPath(safeTempPreviewDir(), `${item.id}-mask-${Date.now()}.png`);
        const inferOpts: MaskInferOptions = {
          threads: cfg.threads,
          useGpu: useGpuEnabled(cfg.selectedModel),
          normMode: "auto",
        };
        const mRes = await JeveCore.inferMaskFile(modelPath, item.inputPath, nextMaskPath, inferOpts);
        if (mySeq !== cutoutComposeSeq) return;
        maskPath = nextMaskPath;
        activeEp = mRes.activeEp;
        maskInferRes = {
          origW: mRes.origW,
          origH: mRes.origH,
          modelW: mRes.modelW,
          modelH: mRes.modelH,
          outBytes: 0,
          outputFormat: "png",
          activeEp: mRes.activeEp,
          normMode: mRes.normMode,
          fgRatio: 0,
          decodeMs: mRes.decodeMs,
          preprocessMs: mRes.preprocessMs,
          inferMs: mRes.inferMs,
          postprocessMs: mRes.maskMs,
          encodeMs: 0,
          totalMs: mRes.totalMs,
        };
        queue.update((list) =>
          list.map((x) =>
            x.id === item.id
              ? { ...x, maskPath, maskKey: mKey, previewResult: maskInferRes }
              : x,
          ),
        );
        warmedModels.update((list) =>
          list.includes(cfg.selectedModel) ? list : [...list, cfg.selectedModel].slice(-3),
        );
      }

      const outPath = joinPath(safeTempPreviewDir(), `${item.id}-cut-${Date.now()}.png`);
      const composeOpts = currentComposeOptions(false, "png");
      const cRes = await JeveCore.composeCutoutFile(item.inputPath, maskPath, outPath, composeOpts);
      if (mySeq !== cutoutComposeSeq) return;
      await prefetchPreviewImage(outPath);
      if (mySeq !== cutoutComposeSeq) return;
      queue.update((list) =>
        list.map((x) =>
          x.id === item.id
            ? {
                ...x,
                maskPath,
                maskKey: mKey,
                previewCutoutPath: outPath,
                previewCutoutKey: key,
                previewComposeResult: cRes,
                previewResult: maskInferRes
                  ? {
                      ...maskInferRes,
                      outBytes: cRes.outBytes,
                      fgRatio: cRes.fgRatio,
                      postprocessMs: cRes.composeMs,
                      encodeMs: cRes.encodeMs,
                    }
                  : x.previewResult,
                error: null,
              }
            : x,
        ),
      );
      appendLog(
        "info",
        "Cutout",
        `Preview ${item.fileName} (${activeEp}) compose ${cRes.totalMs.toFixed(0)}ms`,
      );
    } else {
      const outPath = joinPath(safeTempPreviewDir(), `${item.id}-${Date.now()}.png`);
      const result = await JeveCore.removeBgFile(modelPath, item.inputPath, outPath, {
        outputFormat: "png",
        alphaThreshold: hardEdge() ? alphaThreshold() : 0,
        bgHex: "",
        normMode: "auto",
        threads: cfg.threads,
        useGpu: useGpuEnabled(cfg.selectedModel),
      });
      if (mySeq !== cutoutComposeSeq) return;
      await prefetchPreviewImage(outPath);
      if (mySeq !== cutoutComposeSeq) return;
      queue.update((list) =>
        list.map((x) =>
          x.id === item.id
            ? {
                ...x,
                previewCutoutPath: outPath,
                previewCutoutKey: key,
                previewResult: result,
                error: null,
              }
            : x,
        ),
      );
      warmedModels.update((list) =>
        list.includes(cfg.selectedModel) ? list : [...list, cfg.selectedModel].slice(-3),
      );
      appendLog(
        "info",
        "Cutout",
        `Preview ${item.fileName} (${result.activeEp}) in ${result.totalMs.toFixed(0)}ms`,
      );
    }
  } catch (err) {
    if (mySeq !== cutoutComposeSeq) return;
    const msg = String(err);
    appendLog("error", "Cutout", `Preview failed for ${item.fileName}: ${msg}`);
    showToast(msg, "error");
  } finally {
    if (needsMaskInference && mySeq === cutoutComposeSeq) {
      previewBusy.set(false);
    }
  }
}

let compressPreviewSeq = 0;
let compressDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function buildCompressOptionsFor(resolvedFmt: string): CompressOptions {
  return {
    format: resolvedFmt,
    quality: jpegQuality(),
    width: 0,
    height: 0,
    fit: "contain",
    filter: "lanczos",
    bgHex: flattenBgHex() || "#ffffff",
    maxBytes: compressMode() === "budget" ? Math.max(10, targetMaxKb()) * 1024 : 0,
    pngQuantize: pngQuantize(),
    webpLossy: webpLossy(),
    multiSizeIco: false,
  };
}

function compressPreviewKeyFor(item: QueueItem): string {
  const fmt = resolveExportFormat("compress", item);
  return `${fmt}|${JSON.stringify(buildCompressOptionsFor(fmt))}`;
}

export function scheduleCompressPreview(itemId?: string, delayMs = 160): void {
  if (compressDebounceTimer) clearTimeout(compressDebounceTimer);
  compressDebounceTimer = setTimeout(() => {
    compressDebounceTimer = null;
    void generateCompressPreview(itemId);
  }, delayMs);
}

export async function generateCompressPreview(itemId?: string): Promise<void> {
  const targetId = itemId ?? currentItem()?.id;
  if (!targetId) return;
  const item = queue().find((x) => x.id === targetId);
  if (!item) return;

  const key = compressPreviewKeyFor(item);
  if (item.compressPreviewPath && item.compressPreviewKey === key) return;

  const mySeq = ++compressPreviewSeq;
  compressPreviewBusy.set(true);
  const fmt = resolveExportFormat("compress", item);
  const outPath = joinPath(safeTempPreviewDir(), `${item.id}-cmp-${Date.now()}.${fmt}`);
  try {
    const res = await JeveCore.compressFile(item.inputPath, outPath, buildCompressOptionsFor(fmt));
    if (mySeq !== compressPreviewSeq) return;
    await prefetchPreviewImage(outPath);
    if (mySeq !== compressPreviewSeq) return;
    queue.update((list) =>
      list.map((x) =>
        x.id === item.id
          ? {
              ...x,
              compressPreviewPath: outPath,
              compressPreviewKey: key,
              compressPreviewResult: res,
            }
          : x,
      ),
    );
  } catch (err) {
    if (mySeq !== compressPreviewSeq) return;
    appendLog("warn", "Compress", `Preview estimate failed: ${String(err)}`);
  } finally {
    if (mySeq === compressPreviewSeq) {
      compressPreviewBusy.set(false);
    }
  }
}

export function formatOutputFileName(
  item: QueueItem,
  kind: ToolKind,
  resolvedFmt: string,
  seqIndex: number,
  outW?: number,
  outH?: number,
): string {
  const stem = stripExt(item.fileName);
  const tpl = exportNamingTpl().trim() || "{name}-{tool}";
  const w = outW ?? item.info?.width ?? 0;
  const h = outH ?? item.info?.height ?? 0;
  const rendered = tpl
    .replace(/\{name\}/g, stem)
    .replace(/\{tool\}/g, kind)
    .replace(/\{w\}/g, String(w))
    .replace(/\{h\}/g, String(h))
    .replace(/\{seq\}/g, String(seqIndex + 1).padStart(3, "0"));
  const safe = rendered.replace(/[<>:"/\\|?*]+/g, "_") || `${stem}-${kind}`;
  return `${safe}.${resolvedFmt}`;
}

function parentDirOf(filePath: string): string {
  const norm = filePath.replace(/\\/g, "/");
  const idx = norm.lastIndexOf("/");
  return idx > 0 ? norm.slice(0, idx) : "";
}

export async function exportQueueItems(
  batchMode: boolean,
  targetDir: string,
  onlyFailed = false,
): Promise<boolean> {
  if (exportBusy()) return false;
  const cur = currentItem();
  const baseTargets = onlyFailed
    ? queue().filter((x) => x.status === "error")
    : batchMode
      ? queue()
      : cur
        ? [cur]
        : [];
  if (baseTargets.length === 0) return false;

  const kind = activeTool();
  const cfg = settings();
  const outDir = targetDir.trim() || cfg.outputDir;

  if (kind === "cut" && !isModelDownloaded(cfg.selectedModel)) {
    exportDialogOpen.set(false);
    openSettingsModal("models", cfg.selectedModel);
    flashSettingsNotice(t("modelNeedDownload"));
    return false;
  }

  exportBusy.set(true);
  exportProgress.set(0);
  let okCount = 0;
  let errCount = 0;
  let completed = 0;
  let firstOutputPath: string | null = null;

  const hasTwoStage =
    typeof JeveCore.inferMaskFile === "function" &&
    typeof JeveCore.composeCutoutFile === "function";

  const processOne = async (item: QueueItem, idx: number) => {
    const resolvedFmt = resolveExportFormat(kind, item);
    const computed = computeResizeForItem(item);
    const cutCanvas = currentCutoutCanvas();
    const estW = kind === "cut" && cutCanvas.w > 0 ? cutCanvas.w : computed.w;
    const estH = kind === "cut" && cutCanvas.h > 0 ? cutCanvas.h : computed.h;
    const leaf = formatOutputFileName(item, kind, resolvedFmt, idx, estW, estH);
    const baseDir = exportUseOrigDir()
      ? parentDirOf(item.inputPath) || outDir
      : item.relativeDir
        ? joinPath(outDir, item.relativeDir)
        : outDir;
    let outPath = joinPath(baseDir, leaf);

    const policy = exportConflictPolicy();
    if (policy === "skip" && typeof JeveCore.fileExists === "function" && JeveCore.fileExists(outPath)) {
      okCount += 1;
      completed += 1;
      exportProgress.set((completed / baseTargets.length) * 100);
      return;
    }
    if (policy === "increment" && typeof JeveCore.resolveUniquePath === "function") {
      try {
        outPath = JeveCore.resolveUniquePath(outPath);
      } catch {
        // ignore in stubbed tests
      }
    }

    queue.update((list) =>
      list.map((x) => (x.id === item.id ? { ...x, status: "running", error: null } : x)),
    );

    try {
      if (kind === "cut") {
        const modelPath = joinPath(cfg.modelDir, cfg.selectedModel);
        const mKey = cutoutMaskKey();
        if (hasTwoStage) {
          let maskPath = item.maskPath;
          if (!maskPath || item.maskKey !== mKey) {
            const nextMask = joinPath(safeTempPreviewDir(), `${item.id}-mask-${Date.now()}.png`);
            await JeveCore.inferMaskFile(modelPath, item.inputPath, nextMask, {
              threads: cfg.threads,
              useGpu: useGpuEnabled(cfg.selectedModel),
              normMode: "auto",
            });
            maskPath = nextMask;
          }
          const cOpts = currentComposeOptions(true, resolvedFmt);
          const res = await JeveCore.composeCutoutFile(item.inputPath, maskPath, outPath, cOpts);
          if (exportAlphaMask()) {
            const maskOut = joinPath(baseDir, `${stripExt(leaf)}-mask.png`);
            await JeveCore.composeCutoutFile(item.inputPath, maskPath, maskOut, {
              ...cOpts,
              outputFormat: "png",
              maskOnly: true,
            });
          }
          okCount += 1;
          if (!firstOutputPath) firstOutputPath = outPath;
          queue.update((list) =>
            list.map((x) =>
              x.id === item.id
                ? {
                    ...x,
                    status: "done",
                    maskPath,
                    maskKey: mKey,
                    lastOutputPath: outPath,
                    previewComposeResult: res,
                    error: null,
                  }
                : x,
            ),
          );
          appendLog(
            "info",
            "Export",
            `${item.fileName} -> ${outPath} (${res.outW}×${res.outH}, ${formatBytes(res.outBytes)}, ${res.totalMs.toFixed(0)}ms)`,
          );
        } else {
          const bgHex = resolvedFmt === "jpeg" ? committedBgHex() || "#ffffff" : committedBgHex();
          const opts: RemoveBgOptions = {
            outputFormat: resolvedFmt,
            quality: 95,
            alphaThreshold: hardEdge() ? alphaThreshold() : 0,
            bgHex,
            normMode: "auto",
            threads: cfg.threads,
            useGpu: useGpuEnabled(cfg.selectedModel),
          };
          const res = await JeveCore.removeBgFile(modelPath, item.inputPath, outPath, opts);
          okCount += 1;
          if (!firstOutputPath) firstOutputPath = outPath;
          queue.update((list) =>
            list.map((x) =>
              x.id === item.id
                ? {
                    ...x,
                    status: "done",
                    lastOutputPath: outPath,
                    previewCutoutPath: bgHex ? x.previewCutoutPath : outPath,
                    previewResult: res,
                    error: null,
                  }
                : x,
            ),
          );
          appendLog(
            "info",
            "Export",
            `${item.fileName} -> ${outPath} (${res.activeEp}, ${res.totalMs.toFixed(0)}ms)`,
          );
        }
      } else {
        const unlockedPixels = kind === "resize" && resizeMode() === "pixels" && !lockAspect();
        const maxEdgeMode =
          kind === "resize" && resizeMode() === "pixels" && lockAspect() && resizeAxis() === "max";
        let width = 0;
        let height = 0;
        let fit = "fill";
        if (kind === "resize") {
          if (unlockedPixels) {
            width = computed.reqW;
            height = computed.reqH;
            fit =
              resizeFit() === "contain" && resizeNoUpscale()
                ? "inside"
                : resizeFit();
          } else if (maxEdgeMode) {
            width = computed.reqW;
            height = computed.reqW;
            fit = resizeNoUpscale() ? "inside" : "contain";
          } else if (computed.keptOriginal) {
            width = 0;
            height = 0;
            fit = "inside";
          } else {
            width = computed.w;
            height = computed.h;
            fit = "fill";
          }
        }
        const opts: CompressOptions =
          kind === "compress"
            ? {
                ...buildCompressOptionsFor(resolvedFmt),
                width: 0,
                height: 0,
                fit: "contain",
              }
            : {
                format: resolvedFmt,
                quality: 90,
                width,
                height,
                fit,
                filter: "lanczos",
                bgHex: "#ffffff",
                multiSizeIco: kind === "convert" && resolvedFmt === "ico" ? multiSizeIco() : false,
              };
        const res = await JeveCore.compressFile(item.inputPath, outPath, opts);
        okCount += 1;
        if (!firstOutputPath) firstOutputPath = outPath;
        queue.update((list) =>
          list.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  status: "done",
                  lastOutputPath: outPath,
                  lastCompressResult: res,
                  error: null,
                }
              : x,
          ),
        );
        appendLog(
          "info",
          "Export",
          `${item.fileName} -> ${res.format} (${res.outW}×${res.outH}, ${formatBytes(res.outBytes)}, ${res.elapsedMs.toFixed(1)}ms)`,
        );
      }
    } catch (err) {
      errCount += 1;
      const msg = String(err);
      queue.update((list) =>
        list.map((x) => (x.id === item.id ? { ...x, status: "error", error: msg } : x)),
      );
      appendLog("error", "Export", `${item.fileName} failed: ${msg}`);
    }
    completed += 1;
    exportProgress.set((completed / baseTargets.length) * 100);
  };

  // Non-AI tools run concurrently (pool of 4); AI cutout runs sequentially to protect ONNX memory
  const concurrency = kind === "cut" ? 1 : Math.min(4, baseTargets.length);
  let cursor = 0;
  const workers: Promise<void>[] = [];
  for (let w = 0; w < concurrency; w += 1) {
    workers.push(
      (async () => {
        while (cursor < baseTargets.length) {
          const i = cursor;
          cursor += 1;
          await processOne(baseTargets[i], i);
        }
      })(),
    );
  }
  await Promise.all(workers);

  exportBusy.set(false);
  exportDialogOpen.set(false);
  const revealTarget = firstOutputPath ?? outDir;
  if (errCount === 0) {
    showToast(`${t("exportDone")} · ${okCount} → ${outDir}`, "success", false, {
      label: t("revealInFolder"),
      onAction: () => void revealPathInFolder(revealTarget),
    });
    return true;
  }
  showToast(`${t("exportPartial")} (${okCount}/${baseTargets.length})`, "error");
  return false;
}

export async function retryFailedExports(): Promise<boolean> {
  return exportQueueItems(true, settings().outputDir, true);
}

export async function exportCurrentAlphaMask(): Promise<boolean> {
  const cur = currentItem();
  if (!cur) return false;
  const prev = maskOnlyPreview();
  const prevCo = exportAlphaMask();
  if (typeof JeveCore.composeCutoutFile === "function" && cur.maskPath) {
    const outPath = joinPath(settings().outputDir, `${stripExt(cur.fileName)}-mask.png`);
    try {
      await JeveCore.composeCutoutFile(cur.inputPath, cur.maskPath, outPath, {
        ...currentComposeOptions(true, "png"),
        outputFormat: "png",
        maskOnly: true,
      });
      showToast(`${t("exportDone")} · ${basenameOf(outPath)}`, "success", false, {
        label: t("revealInFolder"),
        onAction: () => void revealPathInFolder(outPath),
      });
      return true;
    } catch (err) {
      showToast(String(err), "error");
      return false;
    }
  }
  maskOnlyPreview.set(prev);
  exportAlphaMask.set(prevCo);
  return false;
}
