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

export type NavSection = "compress" | "removeBg" | "models" | "settings" | "logs";
export type AppearanceMode = "system" | "light" | "dark";
export type TaskState = "pending" | "running" | "done" | "error";

export interface AppSettings {
  coreLibPath: string;
  ortLibPath: string;
  modelDir: string;
  outputDir: string;
  selectedModel: string;
  threads: number;
  useGpu: boolean;
  appearance: AppearanceMode;
}

export interface CompressTask {
  id: string;
  inputPath: string;
  fileName: string;
  info: ImageInfo | null;
  outputPath: string | null;
  result: CompressResult | null;
  status: TaskState;
  error: string | null;
}

export interface CutoutTask {
  id: string;
  inputPath: string;
  fileName: string;
  outputPath: string | null;
  result: RemoveBgResult | null;
  status: TaskState;
  error: string | null;
}

export interface LogEntry {
  id: string;
  time: string;
  level: "info" | "warn" | "error";
  scope: string;
  message: string;
}

const SETTINGS_KEY = "jevet.settings.v1";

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
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now()}-${seq}`;
}

function timestampNow(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

// ---- Single-owner module-level store (survives TSX hot updates) ----

export const activeSection = signal<NavSection>("compress");

export const settings = signal<AppSettings>({
  coreLibPath: "",
  ortLibPath: "",
  modelDir: safeDefaultModelDir(),
  outputDir: safeDefaultOutputDir(),
  selectedModel: "silueta.onnx",
  threads: 4,
  useGpu: false,
  appearance: "system",
});

export const coreStatus = signal<CoreStatus>({
  coreLoaded: false,
  corePath: "",
  coreVersion: "",
  ortInitialized: false,
  ortPath: "",
  cachedSessions: 0,
});

export const models = signal<ModelStatus[]>([]);
export const modelsLoading = signal(false);

export const compressTasks = signal<CompressTask[]>([]);
export const compressBusy = signal(false);
export const compressProgress = signal(0);

export const cutoutTasks = signal<CutoutTask[]>([]);
export const cutoutBusy = signal(false);
export const cutoutProgress = signal(0);
export const selectedCutoutId = signal<string | null>(null);

export const logs = signal<LogEntry[]>([]);
export const bannerMessage = signal<{ tone: "info" | "success" | "error"; text: string } | null>(
  null,
);

export function appendLog(level: LogEntry["level"], scope: string, message: string): void {
  const entry: LogEntry = {
    id: nextId("log"),
    time: timestampNow(),
    level,
    scope,
    message,
  };
  logs.update((list) => [entry, ...list].slice(0, 500));
}

export function clearLogs(): void {
  logs.set([]);
}

export function setBanner(tone: "info" | "success" | "error", text: string): void {
  bannerMessage.set({ tone, text });
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  const merged = { ...settings(), ...patch };
  settings.set(merged);
  if (patch.appearance) {
    setColorScheme(patch.appearance);
  }
  try {
    await Storage.setItem(SETTINGS_KEY, JSON.stringify(merged));
  } catch (err) {
    appendLog("warn", "Settings", `Failed to persist settings: ${String(err)}`);
  }
}

export async function bootstrapStore(): Promise<void> {
  try {
    const raw = await Storage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      const merged = { ...settings(), ...parsed };
      settings.set(merged);
      setColorScheme(merged.appearance);
    }
  } catch (err) {
    appendLog("warn", "Bootstrap", `Could not read saved settings: ${String(err)}`);
  }

  await reloadCoreRuntime();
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
    await initializeOrt(cfg.ortLibPath.trim());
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
    if (showFeedback) {
      setBanner("success", "ONNX Runtime auto-detected");
    }
    return true;
  } catch (err) {
    const msg = String(err);
    appendLog(
      "info",
      "ONNX",
      `ONNX Runtime not auto-detected (run ./app/scripts/setup-local.sh or pick path in Settings): ${msg}`,
    );
    if (showFeedback) {
      setBanner("error", "ONNX Runtime not found automatically — browse for it or run setup-local.sh");
    }
    return false;
  }
}

export async function initializeOrt(ortPath: string): Promise<boolean> {
  try {
    const st = await JeveCore.initOrt(ortPath);
    coreStatus.set(st);
    appendLog("info", "ONNX", `Initialized ONNX Runtime: ${ortPath}`);
    setBanner("success", "ONNX Runtime initialized");
    return true;
  } catch (err) {
    const msg = String(err);
    appendLog("error", "ONNX", `Failed to initialize ONNX Runtime: ${msg}`);
    setBanner("error", `ONNX init failed: ${msg}`);
    return false;
  }
}

export async function refreshModels(): Promise<void> {
  const dir = settings().modelDir;
  modelsLoading.set(true);
  try {
    const report = await JeveCore.scanModels(dir);
    models.set(report.models);
    const readyCount = report.models.filter((m) => m.downloaded).length;
    appendLog("info", "Models", `Scanned ${dir}: ${readyCount}/${report.models.length} ready`);
  } catch (err) {
    appendLog("error", "Models", `Scan failed: ${String(err)}`);
  } finally {
    modelsLoading.set(false);
  }
}

export async function warmupModel(modelPath: string): Promise<void> {
  const cfg = settings();
  try {
    const count = await JeveCore.warmupSession(modelPath, cfg.threads, cfg.useGpu);
    coreStatus.update((prev) => ({ ...prev, cachedSessions: count }));
    appendLog("info", "ONNX", `Warmed up session ${basenameOf(modelPath)} (cached=${count})`);
    setBanner("success", `Loaded ${basenameOf(modelPath)} into session cache`);
  } catch (err) {
    const msg = String(err);
    appendLog("error", "ONNX", `Warmup failed: ${msg}`);
    setBanner("error", `Warmup failed: ${msg}`);
  }
}

export async function clearOrtSessionCache(): Promise<void> {
  try {
    await JeveCore.clearCache();
    coreStatus.update((prev) => ({ ...prev, cachedSessions: 0 }));
    appendLog("info", "ONNX", "Cleared cached ONNX sessions");
    setBanner("info", "Cleared ONNX session cache");
  } catch (err) {
    appendLog("error", "ONNX", `Failed to clear cache: ${String(err)}`);
  }
}

// ---- Compress workspace actions ----

export async function addCompressFiles(paths: string[]): Promise<void> {
  const existing = new Set(compressTasks().map((t) => t.inputPath));
  const fresh: CompressTask[] = [];
  for (const p of paths) {
    if (existing.has(p)) continue;
    existing.add(p);
    fresh.push({
      id: nextId("cmp"),
      inputPath: p,
      fileName: basenameOf(p),
      info: null,
      outputPath: null,
      result: null,
      status: "pending",
      error: null,
    });
  }
  if (fresh.length === 0) return;

  compressTasks.update((prev) => [...prev, ...fresh]);
  appendLog("info", "Compress", `Queued ${fresh.length} image(s)`);

  for (const item of fresh) {
    try {
      const info = await JeveCore.probeImage(item.inputPath);
      compressTasks.update((list) =>
        list.map((t) => (t.id === item.id ? { ...t, info } : t)),
      );
    } catch (err) {
      appendLog("warn", "Probe", `Could not probe ${item.fileName}: ${String(err)}`);
    }
  }
}

export function removeCompressTask(id: string): void {
  compressTasks.update((list) => list.filter((t) => t.id !== id));
}

export function clearCompressTasks(): void {
  batch(() => {
    compressTasks.set([]);
    compressProgress.set(0);
  });
}

export async function runCompressQueue(options: CompressOptions): Promise<void> {
  const list = compressTasks();
  if (list.length === 0 || compressBusy()) return;

  const outDir = settings().outputDir;
  const ext = (options.format ?? "png").toLowerCase();
  compressBusy.set(true);
  compressProgress.set(0);

  let okCount = 0;
  let errCount = 0;

  for (let i = 0; i < list.length; i += 1) {
    const task = list[i];
    const outPath = joinPath(outDir, `${stripExt(task.fileName)}.${ext}`);
    compressTasks.update((curr) =>
      curr.map((t) => (t.id === task.id ? { ...t, status: "running", error: null } : t)),
    );

    try {
      const result = await JeveCore.compressFile(task.inputPath, outPath, options);
      okCount += 1;
      compressTasks.update((curr) =>
        curr.map((t) =>
          t.id === task.id
            ? { ...t, status: "done", outputPath: outPath, result, error: null }
            : t,
        ),
      );
      appendLog(
        "info",
        "Compress",
        `${task.fileName} -> ${result.format} (${result.outW}x${result.outH}, ${formatBytes(result.outBytes)}, ${result.elapsedMs.toFixed(1)}ms)`,
      );
    } catch (err) {
      errCount += 1;
      const msg = String(err);
      compressTasks.update((curr) =>
        curr.map((t) => (t.id === task.id ? { ...t, status: "error", error: msg } : t)),
      );
      appendLog("error", "Compress", `${task.fileName} failed: ${msg}`);
    }
    compressProgress.set(((i + 1) / list.length) * 100);
  }

  compressBusy.set(false);
  if (errCount === 0) {
    setBanner("success", `Processed ${okCount} image(s) into ${outDir}`);
  } else {
    setBanner("error", `Completed with ${okCount} ok, ${errCount} failed`);
  }
}

// ---- RemoveBg workspace actions ----

export function addCutoutFiles(paths: string[]): void {
  const existing = new Set(cutoutTasks().map((t) => t.inputPath));
  const fresh: CutoutTask[] = [];
  for (const p of paths) {
    if (existing.has(p)) continue;
    existing.add(p);
    fresh.push({
      id: nextId("bg"),
      inputPath: p,
      fileName: basenameOf(p),
      outputPath: null,
      result: null,
      status: "pending",
      error: null,
    });
  }
  if (fresh.length === 0) return;

  batch(() => {
    cutoutTasks.update((prev) => [...prev, ...fresh]);
    if (!selectedCutoutId()) {
      selectedCutoutId.set(fresh[0].id);
    }
  });
  appendLog("info", "RemoveBg", `Queued ${fresh.length} image(s) for AI cutout`);
}

export function removeCutoutTask(id: string): void {
  cutoutTasks.update((list) => list.filter((t) => t.id !== id));
  if (selectedCutoutId() === id) {
    const remaining = cutoutTasks();
    selectedCutoutId.set(remaining.length > 0 ? remaining[0].id : null);
  }
}

export function clearCutoutTasks(): void {
  batch(() => {
    cutoutTasks.set([]);
    selectedCutoutId.set(null);
    cutoutProgress.set(0);
  });
}

export async function runCutoutQueue(options: RemoveBgOptions): Promise<void> {
  const list = cutoutTasks();
  if (list.length === 0 || cutoutBusy()) return;

  const cfg = settings();
  const modelPath = joinPath(cfg.modelDir, cfg.selectedModel);
  const outDir = cfg.outputDir;
  const ext = (options.outputFormat ?? "png").toLowerCase();

  cutoutBusy.set(true);
  cutoutProgress.set(0);

  let okCount = 0;
  let errCount = 0;

  for (let i = 0; i < list.length; i += 1) {
    const task = list[i];
    const outPath = joinPath(outDir, `${stripExt(task.fileName)}-cutout.${ext}`);
    cutoutTasks.update((curr) =>
      curr.map((t) => (t.id === task.id ? { ...t, status: "running", error: null } : t)),
    );

    try {
      const result = await JeveCore.removeBgFile(modelPath, task.inputPath, outPath, {
        ...options,
        threads: cfg.threads,
        useGpu: cfg.useGpu,
      });
      okCount += 1;
      cutoutTasks.update((curr) =>
        curr.map((t) =>
          t.id === task.id
            ? { ...t, status: "done", outputPath: outPath, result, error: null }
            : t,
        ),
      );
      selectedCutoutId.set(task.id);
      appendLog(
        "info",
        "RemoveBg",
        `${task.fileName} (${result.activeEp}) -> ${result.outputFormat} in ${result.totalMs.toFixed(0)}ms (infer=${result.inferMs.toFixed(0)}ms)`,
      );
    } catch (err) {
      errCount += 1;
      const msg = String(err);
      cutoutTasks.update((curr) =>
        curr.map((t) => (t.id === task.id ? { ...t, status: "error", error: msg } : t)),
      );
      appendLog("error", "RemoveBg", `${task.fileName} failed: ${msg}`);
    }
    cutoutProgress.set(((i + 1) / list.length) * 100);
  }

  cutoutBusy.set(false);
  if (errCount === 0) {
    setBanner("success", `Removed background from ${okCount} image(s)`);
  } else {
    setBanner("error", `Cutout finished with ${okCount} ok, ${errCount} failed`);
  }
}
