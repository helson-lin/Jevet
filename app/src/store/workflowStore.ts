import { JeveCore, type WorkflowOutputFile } from "jevet-native";
import { batch, signal, Storage } from "nsh";
import { type I18nKey, t } from "../i18n";
import {
  appendLog,
  coreStatus,
  currentItem,
  exportConflictPolicy,
  exportNamingTpl,
  exportUseOrigDir,
  flashSettingsNotice,
  formatBytes,
  isModelDownloaded,
  joinPath,
  openSettingsModal,
  prefetchPreviewImage,
  queue,
  registerWorkflowHooks,
  revealPathInFolder,
  settings,
  showToast,
  stripExt,
  useGpuEnabled,
  workspaceMode,
} from "./appStore";

export type WorkflowStepType = "cutout" | "frame" | "resize" | "compress" | "multi";

export interface WorkflowMultiSpec {
  id: string;
  label: string;
  suffix: string;
  canvasW: number;
  canvasH: number;
  trim: boolean;
  subjectScale: number;
  align: "center" | "bottom";
  bgHex: string;
  shadowOpacity: number;
  strokePx: number;
  strokeHex: string;
  format: "jpeg" | "webp" | "png";
  quality: number;
  maxBytes: number;
  pngQuantize: boolean;
  webpLossy: boolean;
}

export interface WorkflowStep {
  id: string;
  type: WorkflowStepType;
  enabled: boolean;
  // cutout
  model?: string;
  decontaminate?: number;
  edgeShift?: number;
  edgeFeather?: number;
  hardEdge?: boolean;
  alphaThreshold?: number;
  // frame
  trim?: boolean;
  canvasW?: number;
  canvasH?: number;
  subjectScale?: number;
  align?: "center" | "bottom";
  bgHex?: string;
  shadowOpacity?: number;
  strokePx?: number;
  strokeHex?: string;
  // resize
  width?: number;
  height?: number;
  fit?: "inside" | "contain" | "cover" | "fill";
  noUpscale?: boolean;
  // compress
  format?: "jpeg" | "webp" | "png" | "ico";
  mode?: "quality" | "budget";
  quality?: number;
  maxBytes?: number;
  pngQuantize?: boolean;
  webpLossy?: boolean;
  multiSizeIco?: boolean;
  // multi
  specs?: WorkflowMultiSpec[];
}

export interface Workflow {
  id: string;
  nameKey?: I18nKey;
  name: string;
  builtin?: boolean;
  namingTpl?: string;
  steps: WorkflowStep[];
}

export const STEP_META: Record<WorkflowStepType, { labelKey: I18nKey; color: string }> = {
  cutout: { labelKey: "wfStepCutout", color: "#8a4ff0" },
  frame: { labelKey: "wfStepFrame", color: "#17b886" },
  resize: { labelKey: "wfStepResize", color: "#f57c2d" },
  compress: { labelKey: "wfStepCompress", color: "#0e84f1" },
  multi: { labelKey: "wfStepMulti", color: "#ec4899" },
};

export const BUILTIN_WORKFLOWS: Workflow[] = [
  {
    id: "wf-tmall",
    nameKey: "wfTmallName",
    name: "天猫 800 主图流水线",
    builtin: true,
    namingTpl: "{name}-800",
    steps: [
      {
        id: "s-cut",
        type: "cutout",
        enabled: true,
        model: "",
        decontaminate: 35,
        edgeShift: 0,
        edgeFeather: 1,
        hardEdge: false,
        alphaThreshold: 128,
      },
      {
        id: "s-frame",
        type: "frame",
        enabled: true,
        trim: true,
        canvasW: 800,
        canvasH: 800,
        subjectScale: 0.85,
        align: "center",
        bgHex: "#ffffff",
        shadowOpacity: 35,
        strokePx: 0,
        strokeHex: "#ffffff",
      },
      {
        id: "s-cmp",
        type: "compress",
        enabled: true,
        format: "jpeg",
        mode: "budget",
        quality: 88,
        maxBytes: 500 * 1024,
        pngQuantize: true,
        webpLossy: true,
        multiSizeIco: false,
      },
    ],
  },
  {
    id: "wf-social-multi",
    nameKey: "wfSocialMultiName",
    name: "社媒三端一键分发",
    builtin: true,
    namingTpl: "{name}",
    steps: [
      {
        id: "s-cut",
        type: "cutout",
        enabled: true,
        model: "",
        decontaminate: 40,
        edgeShift: 0,
        edgeFeather: 1,
        hardEdge: false,
        alphaThreshold: 128,
      },
      {
        id: "s-multi",
        type: "multi",
        enabled: true,
        specs: [
          {
            id: "sp-1",
            label: "1:1 白底主图",
            suffix: "800x800",
            canvasW: 800,
            canvasH: 800,
            trim: true,
            subjectScale: 0.85,
            align: "center",
            bgHex: "#ffffff",
            shadowOpacity: 30,
            strokePx: 0,
            strokeHex: "#ffffff",
            format: "jpeg",
            quality: 88,
            maxBytes: 500 * 1024,
            pngQuantize: false,
            webpLossy: false,
          },
          {
            id: "sp-2",
            label: "3:4 小红书竖版",
            suffix: "1200x1600",
            canvasW: 1200,
            canvasH: 1600,
            trim: true,
            subjectScale: 0.82,
            align: "bottom",
            bgHex: "#f5f5f7",
            shadowOpacity: 35,
            strokePx: 0,
            strokeHex: "#ffffff",
            format: "jpeg",
            quality: 88,
            maxBytes: 0,
            pngQuantize: false,
            webpLossy: false,
          },
          {
            id: "sp-3",
            label: "透明 PNG 贴纸",
            suffix: "sticker",
            canvasW: 0,
            canvasH: 0,
            trim: true,
            subjectScale: 0.9,
            align: "center",
            bgHex: "",
            shadowOpacity: 0,
            strokePx: 4,
            strokeHex: "#ffffff",
            format: "png",
            quality: 85,
            maxBytes: 0,
            pngQuantize: true,
            webpLossy: false,
          },
        ],
      },
    ],
  },
  {
    id: "wf-web-fast",
    nameKey: "wfWebFastName",
    name: "Web 极速切图压缩",
    builtin: true,
    namingTpl: "{name}-web",
    steps: [
      {
        id: "s-rsz",
        type: "resize",
        enabled: true,
        width: 1280,
        height: 1280,
        fit: "inside",
        noUpscale: true,
      },
      {
        id: "s-cmp",
        type: "compress",
        enabled: true,
        format: "webp",
        mode: "budget",
        quality: 82,
        maxBytes: 200 * 1024,
        pngQuantize: true,
        webpLossy: true,
        multiSizeIco: false,
      },
    ],
  },
  {
    id: "wf-sticker",
    nameKey: "wfStickerName",
    name: "透明贴纸 SKU 素材",
    builtin: true,
    namingTpl: "{name}-sku",
    steps: [
      {
        id: "s-cut",
        type: "cutout",
        enabled: true,
        model: "",
        decontaminate: 45,
        edgeShift: 0,
        edgeFeather: 0,
        hardEdge: false,
        alphaThreshold: 128,
      },
      {
        id: "s-frame",
        type: "frame",
        enabled: true,
        trim: true,
        canvasW: 0,
        canvasH: 0,
        subjectScale: 0.9,
        align: "center",
        bgHex: "",
        shadowOpacity: 0,
        strokePx: 4,
        strokeHex: "#ffffff",
      },
      {
        id: "s-cmp",
        type: "compress",
        enabled: true,
        format: "png",
        mode: "quality",
        quality: 85,
        maxBytes: 0,
        pngQuantize: true,
        webpLossy: true,
        multiSizeIco: false,
      },
    ],
  },
];

const WORKFLOWS_STORAGE_KEY = "jevet.workflows.v1";

function cloneWorkflows(list: Workflow[]): Workflow[] {
  return JSON.parse(JSON.stringify(list)) as Workflow[];
}

export const workflows = signal<Workflow[]>(cloneWorkflows(BUILTIN_WORKFLOWS));
export const activeWorkflowId = signal<string>(BUILTIN_WORKFLOWS[0].id);
export const workflowsExpanded = signal<boolean>(true);
export const workflowExpandedStepId = signal<string | null>(BUILTIN_WORKFLOWS[0].steps[0].id);
export const workflowCanvasView = signal<"flow" | "preview">("flow");
export const workflowPreviewUpTo = signal<string | null>(null); // null = final, "orig" = source, or step.id
export const workflowPreviewBusy = signal<boolean>(false);
export const workflowRunBusy = signal<boolean>(false);
export const workflowRunProgress = signal<number>(0);
export const workflowJsonModalOpen = signal<boolean>(false);
export const workflowJsonDraft = signal<string>("");

export function openWorkflowJsonModal(): void {
  batch(() => {
    workflowJsonDraft.set(serializeActiveWorkflowJson());
    workflowJsonModalOpen.set(true);
  });
}

export function activeWorkflow(): Workflow {
  const id = activeWorkflowId();
  const list = workflows();
  return list.find((w) => w.id === id) ?? list[0];
}

export function workflowDisplayName(wf: Workflow): string {
  return wf.nameKey ? t(wf.nameKey) : wf.name;
}

export function workflowStepSummary(step: WorkflowStep): string {
  if (step.type === "cutout") {
    const model = step.model?.trim() ? step.model.replace(/\.onnx$/i, "") : settings().selectedModel.replace(/\.onnx$/i, "");
    return `${model} · ${t("decontaminate")} ${step.decontaminate ?? 0}%`;
  }
  if (step.type === "frame") {
    const dims =
      (step.canvasW ?? 0) > 0 && (step.canvasH ?? 0) > 0
        ? `${step.canvasW}×${step.canvasH}`
        : step.trim
          ? "Trim"
          : t("canvasOriginal");
    const bg = step.bgHex ? step.bgHex.toUpperCase() : t("transparent");
    const extra =
      (step.strokePx ?? 0) > 0
        ? ` · ${step.strokePx}px`
        : (step.shadowOpacity ?? 0) > 0
          ? ` · ${t("contactShadow")}`
          : "";
    return `${dims} · ${bg}${extra}`;
  }
  if (step.type === "resize") {
    return `≤ ${step.width ?? 1280} px · ${step.noUpscale ? t("noUpscale") : step.fit ?? "inside"}`;
  }
  if (step.type === "compress") {
    const fmt = (step.format ?? "jpeg").toUpperCase();
    if (step.mode === "budget" && (step.maxBytes ?? 0) > 0) {
      return `${fmt} · ≤${Math.round((step.maxBytes ?? 0) / 1024)}KB`;
    }
    return `${fmt} · Q${step.quality ?? 85}`;
  }
  if (step.type === "multi") {
    const n = step.specs?.length ?? 0;
    return `${n} ${t("specsCountSuffix")}`;
  }
  return "";
}

async function persistWorkflows(): Promise<void> {
  try {
    await Storage.setItem(WORKFLOWS_STORAGE_KEY, JSON.stringify(workflows()));
  } catch {
    // ignore in headless tests
  }
}

export async function loadSavedWorkflows(): Promise<void> {
  try {
    const raw = await Storage.getItem(WORKFLOWS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Workflow[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      workflows.set(parsed);
      if (!parsed.some((w) => w.id === activeWorkflowId())) {
        activeWorkflowId.set(parsed[0].id);
      }
    }
  } catch {
    // keep built-ins on parse error
  }
}

export function selectWorkflow(id: string): void {
  const hit = workflows().find((w) => w.id === id);
  if (!hit) return;
  batch(() => {
    workspaceMode.set("workflow");
    activeWorkflowId.set(hit.id);
    workflowExpandedStepId.set(hit.steps[0]?.id ?? null);
    workflowPreviewUpTo.set(null);
  });
  const cur = currentItem();
  if (cur) scheduleWorkflowPreview(cur.id, 40);
}

export function createCustomWorkflow(): void {
  const idx = workflows().length + 1;
  const wf: Workflow = {
    id: `wf-custom-${Date.now()}`,
    name: `${t("workflows")} #${idx}`,
    namingTpl: "{name}-out",
    steps: [
      {
        id: `s-${Date.now()}-1`,
        type: "cutout",
        enabled: true,
        model: "",
        decontaminate: 30,
        edgeShift: 0,
        edgeFeather: 1,
        hardEdge: false,
        alphaThreshold: 128,
      },
      {
        id: `s-${Date.now()}-2`,
        type: "compress",
        enabled: true,
        format: "webp",
        mode: "quality",
        quality: 85,
        maxBytes: 0,
        pngQuantize: true,
        webpLossy: true,
        multiSizeIco: false,
      },
    ],
  };
  workflows.update((list) => [...list, wf]);
  void persistWorkflows();
  selectWorkflow(wf.id);
  showToast(`${t("wfCreated")} · ${wf.name}`, "success");
}

export function duplicateActiveWorkflow(): void {
  const src = activeWorkflow();
  const copy = JSON.parse(JSON.stringify(src)) as Workflow;
  copy.id = `wf-copy-${Date.now()}`;
  copy.nameKey = undefined;
  copy.builtin = false;
  copy.name = `${workflowDisplayName(src)} Copy`;
  workflows.update((list) => [...list, copy]);
  void persistWorkflows();
  selectWorkflow(copy.id);
}

export function deleteActiveWorkflow(): void {
  const list = workflows();
  if (list.length <= 1) return;
  const id = activeWorkflowId();
  const next = list.filter((w) => w.id !== id);
  workflows.set(next);
  activeWorkflowId.set(next[0].id);
  workflowExpandedStepId.set(next[0].steps[0]?.id ?? null);
  workflowPreviewUpTo.set(null);
  void persistWorkflows();
  if (currentItem()) scheduleWorkflowPreview(currentItem()!.id, 40);
}

function mutateActiveWorkflow(mutator: (wf: Workflow) => Workflow, triggerPreview = true): void {
  const id = activeWorkflowId();
  workflows.update((list) =>
    list.map((w) => (w.id === id ? mutator(JSON.parse(JSON.stringify(w)) as Workflow) : w)),
  );
  void persistWorkflows();
  if (triggerPreview && workspaceMode() === "workflow" && currentItem()) {
    scheduleWorkflowPreview(currentItem()!.id, 90);
  }
}

export function renameActiveWorkflow(name: string): void {
  mutateActiveWorkflow(
    (wf) => ({
      ...wf,
      nameKey: undefined,
      name: name.trim() || wf.name,
    }),
    false,
  );
}

export function addWorkflowStep(type: WorkflowStepType): void {
  const id = `s-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const defaults: Record<WorkflowStepType, WorkflowStep> = {
    cutout: {
      id,
      type: "cutout",
      enabled: true,
      model: "",
      decontaminate: 35,
      edgeShift: 0,
      edgeFeather: 1,
      hardEdge: false,
      alphaThreshold: 128,
    },
    frame: {
      id,
      type: "frame",
      enabled: true,
      trim: true,
      canvasW: 800,
      canvasH: 800,
      subjectScale: 0.85,
      align: "center",
      bgHex: "#ffffff",
      shadowOpacity: 30,
      strokePx: 0,
      strokeHex: "#ffffff",
    },
    resize: {
      id,
      type: "resize",
      enabled: true,
      width: 1280,
      height: 1280,
      fit: "inside",
      noUpscale: true,
    },
    compress: {
      id,
      type: "compress",
      enabled: true,
      format: "webp",
      mode: "budget",
      quality: 82,
      maxBytes: 500 * 1024,
      pngQuantize: true,
      webpLossy: true,
      multiSizeIco: false,
    },
    multi: {
      id,
      type: "multi",
      enabled: true,
      specs: cloneWorkflows(BUILTIN_WORKFLOWS)[1].steps[1].specs,
    },
  };
  mutateActiveWorkflow((wf) => ({ ...wf, steps: [...wf.steps, defaults[type]] }));
  workflowExpandedStepId.set(id);
}

export function removeWorkflowStep(stepId: string): void {
  mutateActiveWorkflow((wf) => {
    if (wf.steps.length <= 1) return wf;
    const nextSteps = wf.steps.filter((s) => s.id !== stepId);
    if (workflowExpandedStepId() === stepId) {
      workflowExpandedStepId.set(nextSteps[0]?.id ?? null);
    }
    if (workflowPreviewUpTo() === stepId) {
      workflowPreviewUpTo.set(null);
    }
    return { ...wf, steps: nextSteps };
  });
}

export function moveWorkflowStep(stepId: string, delta: -1 | 1): void {
  mutateActiveWorkflow((wf) => {
    const idx = wf.steps.findIndex((s) => s.id === stepId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= wf.steps.length) return wf;
    const steps = [...wf.steps];
    const [picked] = steps.splice(idx, 1);
    steps.splice(target, 0, picked);
    return { ...wf, steps };
  });
}

export function toggleWorkflowStep(stepId: string): void {
  mutateActiveWorkflow((wf) => ({
    ...wf,
    steps: wf.steps.map((s) => (s.id === stepId ? { ...s, enabled: !s.enabled } : s)),
  }));
}

export function updateWorkflowStep(stepId: string, patch: Partial<WorkflowStep>): void {
  mutateActiveWorkflow((wf) => ({
    ...wf,
    steps: wf.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
  }));
}

export function setWorkflowPreviewCheckpoint(stepId: string | null): void {
  workflowPreviewUpTo.set(stepId);
  const cur = currentItem();
  if (cur && stepId !== "orig") {
    scheduleWorkflowPreview(cur.id, 30);
  }
}

export function serializeActiveWorkflowJson(): string {
  const wf = activeWorkflow();
  return JSON.stringify(
    {
      version: 1,
      name: workflowDisplayName(wf),
      namingTpl: wf.namingTpl ?? "{name}-out",
      steps: wf.steps,
    },
    null,
    2,
  );
}

export function importWorkflowJson(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as Partial<Workflow>;
    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      showToast(t("jsonInvalid"), "error");
      return false;
    }
    const wf: Workflow = {
      id: `wf-imp-${Date.now()}`,
      name: (parsed.name ?? "").trim() || `${t("workflows")} #${workflows().length + 1}`,
      namingTpl: parsed.namingTpl ?? "{name}-out",
      steps: parsed.steps.map((s, i) => ({
        ...s,
        id: s.id || `imp-s-${i + 1}`,
        enabled: s.enabled !== false,
      })),
    };
    workflows.update((list) => [...list, wf]);
    void persistWorkflows();
    selectWorkflow(wf.id);
    showToast(`${t("jsonImported")} · ${wf.name}`, "success");
    return true;
  } catch {
    showToast(t("jsonInvalid"), "error");
    return false;
  }
}

export function workflowHasEnabledCutout(wf: Workflow, upToId?: string | null): boolean {
  if (upToId === "orig") return false;
  for (const s of wf.steps) {
    if (s.enabled && s.type === "cutout") return true;
    if (upToId && s.id === upToId) break;
  }
  return false;
}

export function workflowChangesGeometry(wf: Workflow, upToId?: string | null): boolean {
  if (upToId === "orig") return false;
  for (const s of wf.steps) {
    if (s.enabled) {
      if (s.type === "frame" && (s.trim || ((s.canvasW ?? 0) > 0 && (s.canvasH ?? 0) > 0))) {
        return true;
      }
      if (s.type === "resize" && ((s.width ?? 0) > 0 || (s.height ?? 0) > 0)) {
        return true;
      }
    }
    if (upToId && s.id === upToId) break;
  }
  return false;
}

function buildWorkflowPayloadJson(
  wf: Workflow,
  previewMode: boolean,
  previewUpToStepId: string | null,
): string {
  const cfg = settings();
  const cutoutStep = wf.steps.find((s) => s.enabled && s.type === "cutout");
  const modelName = cutoutStep?.model?.trim() || cfg.selectedModel;
  return JSON.stringify({
    steps: wf.steps.map((s) => ({
      ...s,
      maxBytes: s.type === "compress" && s.mode !== "budget" ? 0 : s.maxBytes ?? 0,
    })),
    modelDir: cfg.modelDir,
    defaultModel: cfg.selectedModel,
    threads: cfg.threads,
    useGpu: useGpuEnabled(modelName),
    conflictPolicy: exportConflictPolicy(),
    previewMode,
    previewUpToStepId: previewUpToStepId && previewUpToStepId !== "orig" ? previewUpToStepId : null,
  });
}

let workflowPreviewSeq = 0;
let workflowPreviewTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleWorkflowPreview(itemId?: string, delayMs = 100): void {
  if (workflowPreviewTimer) clearTimeout(workflowPreviewTimer);
  workflowPreviewTimer = setTimeout(() => {
    workflowPreviewTimer = null;
    void generateWorkflowPreview(itemId);
  }, delayMs);
}

export async function generateWorkflowPreview(itemId?: string): Promise<void> {
  const targetId = itemId ?? currentItem()?.id;
  if (!targetId) return;
  const item = queue().find((x) => x.id === targetId);
  if (!item) return;
  if (typeof JeveCore.runWorkflowFile !== "function") return;

  const wf = activeWorkflow();
  const upTo = workflowPreviewUpTo();
  if (upTo === "orig") return;

  const cfg = settings();
  if (workflowHasEnabledCutout(wf, upTo)) {
    if (!coreStatus().ortInitialized) {
      showToast(t("engineOffline"), "error");
      return;
    }
    const cutoutStep = wf.steps.find((s) => s.enabled && s.type === "cutout");
    const reqModel = cutoutStep?.model?.trim() || cfg.selectedModel;
    if (!isModelDownloaded(reqModel)) {
      openSettingsModal("models", reqModel);
      flashSettingsNotice(t("modelNeedDownload"));
      return;
    }
  }

  const payloadJson = buildWorkflowPayloadJson(wf, true, upTo);
  const key = `${wf.id}|${payloadJson}`;
  if (item.workflowPreviewKey === key && (item.workflowPreviewOutputs?.length ?? 0) > 0) {
    return;
  }

  const mySeq = ++workflowPreviewSeq;
  const needsCutoutInference = workflowHasEnabledCutout(wf, upTo) && !item.maskPath;
  if (needsCutoutInference) {
    workflowPreviewBusy.set(true);
  }
  try {
    const res = await JeveCore.runWorkflowFile(
      item.inputPath,
      "",
      stripExt(item.fileName),
      item.maskPath ?? null,
      payloadJson,
    );
    if (mySeq !== workflowPreviewSeq) return;
    await Promise.all(res.outputs.map((o) => prefetchPreviewImage(o.path)));
    if (mySeq !== workflowPreviewSeq) return;
    queue.update((list) =>
      list.map((x) =>
        x.id === item.id
          ? {
              ...x,
              maskPath: res.maskPath || x.maskPath,
              workflowPreviewOutputs: res.outputs,
              workflowPreviewKey: key,
              error: null,
            }
          : x,
      ),
    );
  } catch (err) {
    if (mySeq !== workflowPreviewSeq) return;
    const msg = String(err);
    appendLog("error", "Workflow", `Preview failed for ${item.fileName}: ${msg}`);
    showToast(msg, "error");
  } finally {
    if (needsCutoutInference && mySeq === workflowPreviewSeq) {
      workflowPreviewBusy.set(false);
    }
  }
}

function parentDirOf(filePath: string): string {
  const norm = filePath.replace(/\\/g, "/");
  const idx = norm.lastIndexOf("/");
  return idx > 0 ? norm.slice(0, idx) : "";
}

export async function runWorkflowQueue(batchMode: boolean, targetDir?: string): Promise<boolean> {
  if (workflowRunBusy()) return false;
  const cur = currentItem();
  const targets = batchMode ? queue() : cur ? [cur] : [];
  if (targets.length === 0) return false;
  if (typeof JeveCore.runWorkflowFile !== "function") return false;

  const wf = activeWorkflow();
  const cfg = settings();
  const outDir = (targetDir ?? "").trim() || cfg.outputDir;

  if (workflowHasEnabledCutout(wf)) {
    const cutoutStep = wf.steps.find((s) => s.enabled && s.type === "cutout");
    const reqModel = cutoutStep?.model?.trim() || cfg.selectedModel;
    if (!isModelDownloaded(reqModel)) {
      openSettingsModal("models", reqModel);
      flashSettingsNotice(t("modelNeedDownload"));
      return false;
    }
  }

  workflowRunBusy.set(true);
  workflowRunProgress.set(0);
  const payloadJson = buildWorkflowPayloadJson(wf, false, null);

  let okCount = 0;
  let errCount = 0;
  let completed = 0;
  let firstOutputPath: string | null = null;
  let totalFiles = 0;

  const processOne = async (item: (typeof targets)[number], idx: number) => {
    const stem = stripExt(item.fileName);
    const tpl = (wf.namingTpl ?? exportNamingTpl()).trim() || "{name}-out";
    const renderedStem = tpl
      .replace(/\{name\}/g, stem)
      .replace(/\{tool\}/g, "flow")
      .replace(/\{seq\}/g, String(idx + 1).padStart(3, "0"))
      .replace(/[<>:"/\\|?*]+/g, "_");
    const baseDir = exportUseOrigDir()
      ? parentDirOf(item.inputPath) || outDir
      : item.relativeDir
        ? joinPath(outDir, item.relativeDir)
        : outDir;

    queue.update((list) =>
      list.map((x) => (x.id === item.id ? { ...x, status: "running", error: null } : x)),
    );
    try {
      const res = await JeveCore.runWorkflowFile(
        item.inputPath,
        baseDir,
        renderedStem || stem,
        item.maskPath ?? null,
        payloadJson,
      );
      okCount += 1;
      totalFiles += res.outputs.length;
      if (!firstOutputPath && res.outputs[0]?.path) {
        firstOutputPath = res.outputs[0].path;
      }
      const badge =
        res.outputs.length > 1
          ? `${res.outputs.length} ${t("specsCountSuffix")}`
          : res.outputs[0] && res.origBytes > 0
            ? `${Math.round(((res.outputs[0].outBytes - res.origBytes) / res.origBytes) * 100)}%`
            : "";
      queue.update((list) =>
        list.map((x) =>
          x.id === item.id
            ? {
                ...x,
                status: "done",
                maskPath: res.maskPath || x.maskPath,
                lastOutputPath: res.outputs[0]?.path ?? x.lastOutputPath,
                workflowBadge: badge,
                error: null,
              }
            : x,
        ),
      );
      appendLog(
        "info",
        "Workflow",
        `${item.fileName} -> ${res.outputs.length} output(s) (${res.elapsedMs.toFixed(0)}ms)`,
      );
    } catch (err) {
      errCount += 1;
      const msg = String(err);
      queue.update((list) =>
        list.map((x) => (x.id === item.id ? { ...x, status: "error", error: msg } : x)),
      );
      appendLog("error", "Workflow", `${item.fileName} failed: ${msg}`);
    }
    completed += 1;
    workflowRunProgress.set((completed / targets.length) * 100);
  };

  const concurrency = workflowHasEnabledCutout(wf) ? 1 : Math.min(4, targets.length);
  let cursor = 0;
  const workers: Promise<void>[] = [];
  for (let w = 0; w < concurrency; w += 1) {
    workers.push(
      (async () => {
        while (cursor < targets.length) {
          const i = cursor;
          cursor += 1;
          await processOne(targets[i], i);
        }
      })(),
    );
  }
  await Promise.all(workers);

  workflowRunBusy.set(false);
  const revealTarget = firstOutputPath ?? outDir;
  if (errCount === 0) {
    showToast(
      `${t("exportDone")} · ${workflowDisplayName(wf)} (${totalFiles})`,
      "success",
      false,
      {
        label: t("revealInFolder"),
        onAction: () => void revealPathInFolder(revealTarget),
      },
    );
    return true;
  }
  showToast(`${t("exportPartial")} (${okCount}/${targets.length})`, "error");
  return false;
}

export function currentWorkflowOutputs(): WorkflowOutputFile[] {
  return currentItem()?.workflowPreviewOutputs ?? [];
}

export function workflowEstimatedSummary(): string {
  const outputs = currentWorkflowOutputs();
  if (outputs.length > 1) {
    return `${outputs.length} ${t("specsCountSuffix")} · ${t("multiSpecOutputs")}`;
  }
  if (outputs.length === 1) {
    const o = outputs[0];
    return `${o.outW}×${o.outH} ${o.format.toUpperCase()} · ${formatBytes(o.outBytes)}`;
  }
  const wf = activeWorkflow();
  const enabled = wf.steps.filter((s) => s.enabled).length;
  return `${enabled} ${t("workflowStepsUnit")}`;
}

// Register lifecycle hooks with appStore
registerWorkflowHooks({
  onPreviewNeeded: (itemId) => scheduleWorkflowPreview(itemId, 60),
  onBootstrap: () => loadSavedWorkflows(),
});
