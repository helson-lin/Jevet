import {
  type CompressOptions,
  type CompressResult,
  type CoreStatus,
  type ImageInfo,
  JeveCore,
  type ModelStatus,
  type RemoveBgOptions,
  type RemoveBgResult,
} from "jevet-native";
import { batch, setColorScheme, signal, Storage } from "nsh";
import { DEFAULT_PROVIDER, type ExecutionProvider, GPU_PROVIDER, normalizeProvider } from "../executionProvider";
import { uriToLocalPath } from "../fileUri";
import { type I18nKey, type Locale, locale, t } from "../i18n";
import { easeLayout } from "../ui/motion";

export type ToolKind = "cut" | "compress" | "convert" | "resize";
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
  resize: ["JPEG", "PNG", "WebP"],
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

export interface QueueItem {
  id: string;
  inputPath: string;
  fileName: string;
  info: ImageInfo | null;
  previewCutoutPath: string | null;
  previewCutoutKey: string;
  previewResult: RemoveBgResult | null;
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
}

const SETTINGS_KEY = "jevet.settings.v2";
export const MAX_RESIZE_DIM = 16384;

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
export const sidebarOpen = signal(true);
export const focusMode = signal(false);
export const previewMode = signal<PreviewMode>("compare");
export const splitPos = signal(46);
export const zoomLevel = signal(100);
export const holdOriginal = signal(false);
export const edgeEditorOpen = signal(false);

// Tool parameters
export const toolFormats = signal<Record<ToolKind, string>>({
  cut: "PNG",
  compress: "JPEG",
  convert: "WebP",
  resize: "JPEG",
});
export const bgSwatchId = signal(0);
export const hardEdge = signal(false);
export const alphaThreshold = signal(128);
export const jpegQuality = signal(85);
export const resizeWidth = signal(1200);
export const resizeHeight = signal(800);
export const lockAspect = signal(true);
export const resizeAxis = signal<"w" | "h">("w");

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

export function currentBgHex(): string {
  const sw = BG_SWATCHES.find((s) => s.id === bgSwatchId());
  return sw ? sw.hex : "";
}

export function useGpuEnabled(modelFilename?: string): boolean {
  if (settings().ep === "cpu") return false;
  // BRIA RMBG 2.0 (BiRefNet Swin Transformer, 7k+ nodes) fractures into 248+ CoreML
  // partitions and stalls CoreML compilation; native multi-threaded CPU is 2.4x faster.
  if (GPU_PROVIDER === "coreml" && modelFilename === "bria-rmbg-2.0.onnx") return false;
  return true;
}

export function sizeForItem(item: QueueItem | null): { w: number; h: number } {
  const ow = item?.info?.width ?? 1200;
  const oh = item?.info?.height ?? 800;
  if (activeTool() !== "resize") return { w: ow, h: oh };
  const w = resizeWidth();
  const h = resizeHeight();
  if (!lockAspect()) {
    return {
      w: Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(w))),
      h: Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(h))),
    };
  }
  const axis = resizeAxis();
  const target = axis === "w" ? w : h;
  const base = axis === "w" ? ow : oh;
  const maxScale = MAX_RESIZE_DIM / Math.max(1, ow, oh);
  const scale = Math.min(target / Math.max(1, base), maxScale);
  return {
    w: Math.max(1, Math.round(ow * scale)),
    h: Math.max(1, Math.round(oh * scale)),
  };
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
): void {
  if (toastTimer) clearTimeout(toastTimer);
  if (!canUndo) undoSnapshot = null;
  toastNotice.set({ text, tone, canUndo });
  const durationMs = canUndo ? 3500 : tone === "error" ? 2800 : 1800;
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

export async function addFiles(paths: string[]): Promise<void> {
  const existing = new Set(queue().map((item) => item.inputPath));
  const fresh: QueueItem[] = [];
  let skippedUnsupported = 0;
  for (const rawPath of paths) {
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
      info: null,
      previewCutoutPath: null,
      previewCutoutKey: "",
      previewResult: null,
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
      if (selectedId() === item.id && info.width > 0 && info.height > 0) {
        resizeWidth.set(info.width);
        resizeHeight.set(info.height);
      }
    } catch (err) {
      appendLog("warn", "Probe", `Could not probe ${item.fileName}: ${String(err)}`);
    }
  }

  // Trigger live cutout preview automatically if Cutout tool is active & model ready
  if (activeTool() === "cut" && coreStatus().ortInitialized && isModelDownloaded(settings().selectedModel)) {
    void generateCutoutPreview(fresh[0].id);
  }
}

export function selectItem(id: string): void {
  const target = queue().find((x) => x.id === id);
  if (!target) return;
  batch(() => {
    selectedId.set(id);
    zoomLevel.set(100);
    if (target.info && activeTool() === "resize") {
      const sz = sizeForItem(target);
      resizeWidth.set(sz.w);
      resizeHeight.set(sz.h);
    }
  });
  if (
    activeTool() === "cut" &&
    !target.previewCutoutPath &&
    coreStatus().ortInitialized &&
    isModelDownloaded(settings().selectedModel)
  ) {
    void generateCutoutPreview(target.id);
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
    activeTool.set(kind);
  });
  const cur = currentItem();
  if (kind === "resize" && cur?.info) {
    resizeWidth.set(cur.info.width);
    resizeHeight.set(cur.info.height);
  }
  if (
    kind === "cut" &&
    cur &&
    !cur.previewCutoutPath &&
    coreStatus().ortInitialized &&
    isModelDownloaded(settings().selectedModel)
  ) {
    void generateCutoutPreview(cur.id);
  }
}

export function setFormatForActiveTool(nextFmt: string): void {
  const kind = activeTool();
  toolFormats.update((prev) => ({ ...prev, [kind]: nextFmt }));
  if (kind === "cut" && nextFmt === "JPEG" && bgSwatchId() === 0) {
    bgSwatchId.set(1);
    showToast(t("noAlpha"), "info");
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
}

export function resetCurrentTool(): void {
  const kind = activeTool();
  batch(() => {
    if (kind === "cut") {
      toolFormats.update((p) => ({ ...p, cut: "PNG" }));
      bgSwatchId.set(0);
      hardEdge.set(false);
      alphaThreshold.set(128);
      edgeEditorOpen.set(false);
      previewMode.set("compare");
      splitPos.set(46);
    } else if (kind === "compress") {
      toolFormats.update((p) => ({ ...p, compress: "JPEG" }));
      jpegQuality.set(85);
    } else if (kind === "convert") {
      toolFormats.update((p) => ({ ...p, convert: "WebP" }));
    } else if (kind === "resize") {
      toolFormats.update((p) => ({ ...p, resize: "JPEG" }));
      lockAspect.set(true);
      const cur = currentItem();
      resizeWidth.set(cur?.info?.width ?? 1200);
      resizeHeight.set(cur?.info?.height ?? 800);
    }
    zoomLevel.set(100);
  });
}

// ---- Live Cutout Preview & Real Batch Export ----

function cutoutPreviewKey(): string {
  const cfg = settings();
  return `${cfg.selectedModel}|${cfg.ep}|${hardEdge() ? alphaThreshold() : 0}`;
}

export function previewUsesCpuFallback(): boolean {
  const item = currentItem();
  return settings().ep !== "cpu" &&
    item?.previewCutoutKey === cutoutPreviewKey() &&
    item.previewResult?.activeEp === "cpu";
}

export async function generateCutoutPreview(itemId?: string): Promise<void> {
  const item = itemId ? queue().find((x) => x.id === itemId) : currentItem();
  if (!item || previewBusy()) return;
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

  previewBusy.set(true);
  const modelPath = joinPath(cfg.modelDir, cfg.selectedModel);
  const outPath = joinPath(safeTempPreviewDir(), `${item.id}-${Date.now()}.png`);
  try {
    const result = await JeveCore.removeBgFile(modelPath, item.inputPath, outPath, {
      outputFormat: "png",
      alphaThreshold: hardEdge() ? alphaThreshold() : 0,
      bgHex: "",
      normMode: "auto",
      threads: cfg.threads,
      useGpu: useGpuEnabled(cfg.selectedModel),
    });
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
  } catch (err) {
    const msg = String(err);
    appendLog("error", "Cutout", `Preview failed for ${item.fileName}: ${msg}`);
    showToast(msg, "error");
  } finally {
    previewBusy.set(false);
  }
}

export async function exportQueueItems(batchMode: boolean, targetDir: string): Promise<boolean> {
  if (exportBusy()) return false;
  const cur = currentItem();
  const targets = batchMode ? queue() : cur ? [cur] : [];
  if (targets.length === 0) return false;

  const kind = activeTool();
  const fmt = currentFormat().toLowerCase();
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

  for (let i = 0; i < targets.length; i += 1) {
    const item = targets[i];
    const outPath = joinPath(outDir, `${stripExt(item.fileName)}-${kind}.${fmt}`);
    queue.update((list) =>
      list.map((x) => (x.id === item.id ? { ...x, status: "running", error: null } : x)),
    );

    try {
      if (kind === "cut") {
        const modelPath = joinPath(cfg.modelDir, cfg.selectedModel);
        const bgHex = fmt === "jpeg" ? currentBgHex() || "#ffffff" : currentBgHex();
        const opts: RemoveBgOptions = {
          outputFormat: fmt,
          quality: 95,
          alphaThreshold: hardEdge() ? alphaThreshold() : 0,
          bgHex,
          normMode: "auto",
          threads: cfg.threads,
          useGpu: useGpuEnabled(cfg.selectedModel),
        };
        const res = await JeveCore.removeBgFile(modelPath, item.inputPath, outPath, opts);
        okCount += 1;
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
      } else {
        const sz = sizeForItem(item);
        const opts: CompressOptions = {
          format: fmt,
          quality: kind === "compress" && fmt === "jpeg" ? jpegQuality() : 90,
          width: kind === "resize" ? sz.w : 0,
          height: kind === "resize" ? sz.h : 0,
          fit: "contain",
          filter: "lanczos",
          bgHex: "#ffffff",
        };
        const res = await JeveCore.compressFile(item.inputPath, outPath, opts);
        okCount += 1;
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
    exportProgress.set(((i + 1) / targets.length) * 100);
  }

  exportBusy.set(false);
  exportDialogOpen.set(false);
  if (errCount === 0) {
    showToast(`${t("exportDone")} · ${okCount} → ${outDir}`, "success");
    return true;
  }
  showToast(`${t("exportPartial")} (${okCount}/${targets.length})`, "error");
  return false;
}
