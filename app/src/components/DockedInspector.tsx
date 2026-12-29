import { type InputRef, keymap, Scroll, signal, Text, View } from "nsh";
import { Button as BaseButton, Input, MenuButton, type MenuButtonItem } from "nsh/base";
import { t } from "../i18n";
import {
  activeRecipeId,
  activeTool,
  allRecipes,
  alphaThreshold,
  applyResizePreset,
  BG_SWATCHES,
  bgSwatchId,
  BUILTIN_MODEL_CATALOG,
  captureResizeSnapshot,
  clearActiveRecipe,
  compressMode,
  compressPreviewBusy,
  computeResizeForItem,
  copyCurrentResultToClipboard,
  currentFormat,
  currentItem,
  customBgHex,
  CUTOUT_CANVAS_PRESETS,
  type CutoutCanvasPresetId,
  cutoutAlign,
  cutoutCanvasPreset,
  cutoutFillRatio,
  cutoutShadowOn,
  cutoutShadowStrength,
  cutoutShowSafeGuide,
  cutoutStrokeHex,
  cutoutStrokeOn,
  cutoutStrokePx,
  cutoutTrim,
  edgeDecontaminate,
  edgeFeather,
  edgeShift,
  exportBusy,
  exportCurrentAlphaMask,
  exportDialogBatch,
  exportDialogOpen,
  flashSettingsNotice,
  flattenBgHex,
  formatBytes,
  formatDisplayLabel,
  generateCutoutPreview,
  hardEdge,
  hoverBgHex,
  inspectorOpen,
  inspSections,
  isModelDownloaded,
  jpegQuality,
  lockAspect,
  maskOnlyPreview,
  MAX_RESIZE_DIM,
  MAX_RESIZE_PERCENT,
  modelDownloads,
  modelMetaFor,
  multiSizeIco,
  openSettingsModal,
  pngQuantize,
  queue,
  resetCurrentTool,
  resizeCustomized,
  resizeFit,
  resizeHeight,
  resizeMode,
  resizeNoUpscale,
  resizeOverLimit,
  resizePercent,
  resizeResetSeq,
  type ResizeSnapshot,
  resizeWidth,
  restoreResizeSnapshot,
  scheduleCompressPreview,
  scheduleCutoutRecompose,
  setBgSwatch,
  setFormatForActiveTool,
  setResizeDimension,
  setResizeMode,
  setResizePercentValue,
  settings,
  showToast,
  sizeForItem,
  swapResizeDimensions,
  targetMaxKb,
  toggleInspSection,
  toggleLockAspect,
  toggleResizeNoUpscale,
  TOOL_FORMATS,
  type ToolKind,
  updateSettings,
  webpLossy,
} from "../store/appStore";
import { Button, ColorPickerButton, easeLayout, Icon, motion, Select, type SelectItem, Slider, Spinner, Switch, tip } from "../ui";

type ResizeFieldId = "w" | "h" | "pct";
const SCALE_PRESETS = [25, 50, 75, 100, 200] as const;
const BUDGET_PRESETS = [200, 500, 1024, 3072] as const;
const STROKE_SWATCHES = ["#ffffff", "#161618", "#ffd23f", "#ff4d6d", "#3b82f6"] as const;
const FLATTEN_SWATCHES = ["#ffffff", "#161618", "#f3f4f6"] as const;

const TOOL_DOT_COLORS: Record<ToolKind, string> = {
  cut: "#8a4ff0",
  compress: "#0e84f1",
  convert: "#17b886",
  resize: "#f57c2d",
};

function SectionBlock(props: {
  sectionKey: string;
  title: string;
  badge?: string;
  divider?: boolean;
  children: unknown;
}) {
  const open = () => !!inspSections()[props.sectionKey];
  return (
    <View>
      <If when={props.divider !== false}>
        <View class="mx-3.5 my-0.5 h-px bg-sidebar-border/45" />
      </If>
      <View class="px-1.5 py-0.5">
        <BaseButton
          accessibilityLabel={props.title}
          accessibilityState={{ expanded: open() }}
          onPress={() => {
            easeLayout(150);
            toggleInspSection(props.sectionKey);
          }}
          class={`h-8.5 flex-row items-center justify-between gap-2 rounded-lg px-2 hover:bg-accent/65 ${motion.colorFade}`}
        >
          <Text
            class={`flex-1 min-w-0 truncate text-xs font-semibold ${
              open() ? "text-sidebar-foreground" : "text-sidebar-foreground/85"
            }`}
          >
            {props.title}
          </Text>
          <View class="flex-row items-center gap-1.5 shrink-0">
            <If when={props.badge}>
              <Text
                class="text-[11px] font-mono text-muted-foreground whitespace-nowrap"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {props.badge}
              </Text>
            </If>
            <Icon name={open() ? "chevron-down" : "chevron-right"} size={12} tone="muted" />
          </View>
        </BaseButton>
      </View>
      <If when={open()}>
        <View class="px-3.5 pb-3.5 pt-1.5 gap-3">{props.children as any}</View>
      </If>
    </View>
  );
}

export function DockedInspector(props: { compact?: boolean }) {
  const editingField = signal<ResizeFieldId | null>(null);
  const editingItemId = signal<string | null>(null);
  const editingSeq = signal(0);
  const draftText = signal("");

  let wInputRef: InputRef | null = null;
  let hInputRef: InputRef | null = null;
  let pctInputRef: InputRef | null = null;
  let editSnapshot: ResizeSnapshot | null = null;
  let unbindEditKeys: (() => void) | null = null;

  const item = () => currentItem();
  const tool = () => activeTool();
  const fmt = () => currentFormat();

  const activeEditingField = (): ResizeFieldId | null => {
    const field = editingField();
    if (!field) return null;
    if (editingItemId() !== (item()?.id ?? null) || editingSeq() !== resizeResetSeq()) {
      return null;
    }
    return field;
  };

  const formatItems = (): SelectItem[] =>
    TOOL_FORMATS[tool()].map((f) =>
      f === "AUTO"
        ? { value: f, title: t("formatOriginal"), subtitle: t("formatOriginalSub") }
        : { value: f, title: formatDisplayLabel(f) },
    );

  const modelItems = (): SelectItem[] => {
    const dls = modelDownloads();
    const installed = BUILTIN_MODEL_CATALOG.filter((m) => isModelDownloaded(m.filename));
    const missing = BUILTIN_MODEL_CATALOG.filter((m) => !isModelDownloaded(m.filename));
    return [
      ...installed.map((m) => ({
        value: m.filename,
        title: m.name,
        badge: t(m.tagKey),
        subtitle: t(m.descKey),
        group: missing.length > 0 ? t("modelGroupInstalled") : undefined,
      })),
      ...missing.map((m) => {
        const dl = dls[m.filename];
        const status = dl
          ? dl.phase === "verifying"
            ? t("verifying")
            : `${t("downloading")} ${dl.progress}%`
          : `${t("notInstalled")} · ${m.sizeLabel}`;
        return {
          value: `dl:${m.filename}`,
          title: m.name,
          badge: status,
          subtitle: t(m.descKey),
          group: t("modelGroupDownload"),
        };
      }),
      { value: "__manage__", title: t("moreModels") },
    ];
  };

  const onModelChange = (val: string) => {
    if (val === "__manage__") {
      openSettingsModal("models");
      return;
    }
    if (val.startsWith("dl:")) {
      const target = val.slice(3);
      openSettingsModal("models", target);
      flashSettingsNotice(t("modelNeedDownload"));
      return;
    }
    void updateSettings({ selectedModel: val }).then(() => {
      const meta = BUILTIN_MODEL_CATALOG.find((m) => m.filename === val);
      showToast(`${t("modelSwitched")} · ${meta?.name ?? val}`, "info");
      if (currentItem()) void generateCutoutPreview(currentItem()!.id);
    });
  };

  // ---- Resize editing helpers (100% preserved from StudioDock) ----
  const refForField = (field: ResizeFieldId): InputRef | null => {
    if (field === "w") return wInputRef;
    if (field === "h") return hInputRef;
    return pctInputRef;
  };

  const clearEditKeyBindings = () => {
    if (unbindEditKeys) {
      unbindEditKeys();
      unbindEditKeys = null;
    }
  };

  const computeOverLimit = (field: ResizeFieldId, raw: string): boolean => {
    if (!raw) return false;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return false;
    const cur = item();
    const ow = cur?.info?.width ?? 1200;
    const oh = cur?.info?.height ?? 800;
    if (field === "pct") {
      if (parsed > MAX_RESIZE_PERCENT) return true;
      return Math.max(ow, oh) * (parsed / 100) > MAX_RESIZE_DIM + 0.5;
    }
    if (parsed > MAX_RESIZE_DIM) return true;
    if (lockAspect()) {
      const base = field === "w" ? ow : oh;
      const other = field === "w" ? oh : ow;
      return other * (parsed / Math.max(1, base)) > MAX_RESIZE_DIM + 0.5;
    }
    return false;
  };

  const canonicalW = () => {
    const cur = item();
    if (resizeMode() === "pixels" && !lockAspect() && resizeCustomized()) {
      return Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(resizeWidth())));
    }
    return sizeForItem(cur).w;
  };

  const canonicalH = () => {
    const cur = item();
    if (resizeMode() === "pixels" && !lockAspect() && resizeCustomized()) {
      return Math.max(1, Math.min(MAX_RESIZE_DIM, Math.round(resizeHeight())));
    }
    return sizeForItem(cur).h;
  };

  const fieldCanonical = (field: ResizeFieldId): number => {
    if (field === "w") return canonicalW();
    if (field === "h") return canonicalH();
    return resizePercent();
  };

  const commitResizeField = (field: ResizeFieldId) => {
    const raw = draftText().trim();
    clearEditKeyBindings();
    editingField.set(null);
    editSnapshot = null;
    resizeOverLimit.set(false);
    if (!raw) return;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    if (field === "pct") {
      const res = setResizePercentValue(parsed, true);
      if (res.clamped) showToast(t("limit"), "info");
    } else {
      const res = setResizeDimension(field, parsed, true);
      if (res.clamped) showToast(t("limit"), "info");
    }
  };

  const cancelResizeField = (field: ResizeFieldId) => {
    const snap = editSnapshot;
    clearEditKeyBindings();
    editingField.set(null);
    editSnapshot = null;
    draftText.set("");
    if (snap) restoreResizeSnapshot(snap);
    else resizeOverLimit.set(false);
    refForField(field)?.blur();
  };

  const stepResizeField = (field: ResizeFieldId, delta: number) => {
    const baseNum =
      Number.parseInt(draftText() || String(fieldCanonical(field)), 10) || fieldCanonical(field);
    const cap = field === "pct" ? MAX_RESIZE_PERCENT : MAX_RESIZE_DIM;
    const next = Math.min(cap, Math.max(1, baseNum + delta));
    const nextStr = String(next);
    editingField.set(field);
    editingItemId.set(item()?.id ?? null);
    editingSeq.set(resizeResetSeq());
    draftText.set(nextStr);
    resizeOverLimit.set(computeOverLimit(field, nextStr));
    if (field === "pct") setResizePercentValue(next, false);
    else setResizeDimension(field, next, false);
  };

  const bindFieldKeyShortcuts = (field: ResizeFieldId) => {
    clearEditKeyBindings();
    try {
      const u1 = keymap.bind("escape", () => cancelResizeField(field), {
        forFocus: true,
        overFocused: true,
      });
      const u2 = keymap.bind(
        {
          up: () => stepResizeField(field, 1),
          down: () => stepResizeField(field, -1),
          "shift+up": () => stepResizeField(field, 10),
          "shift+down": () => stepResizeField(field, -10),
        },
        { forFocus: true, overFocused: true, repeat: true },
      );
      unbindEditKeys = () => {
        u1();
        u2();
      };
    } catch {
      // ignore in headless tests
    }
  };

  const onResizeFocus = (field: ResizeFieldId) => {
    const prev = activeEditingField();
    if (prev && prev !== field) commitResizeField(prev);
    editSnapshot = captureResizeSnapshot();
    const initial = String(fieldCanonical(field));
    editingField.set(field);
    editingItemId.set(item()?.id ?? null);
    editingSeq.set(resizeResetSeq());
    draftText.set(initial);
    resizeOverLimit.set(false);
    bindFieldKeyShortcuts(field);
  };

  const onResizeChange = (field: ResizeFieldId, raw: string) => {
    const prev = activeEditingField();
    if (prev && prev !== field) commitResizeField(prev);
    if (!editSnapshot) editSnapshot = captureResizeSnapshot();
    const digits = raw.replace(/[^\d]/g, "");
    editingField.set(field);
    editingItemId.set(item()?.id ?? null);
    editingSeq.set(resizeResetSeq());
    draftText.set(digits);
    resizeOverLimit.set(computeOverLimit(field, digits));

    if (digits.length === 0) return;
    const parsed = Number.parseInt(digits, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    if (field === "pct") setResizePercentValue(parsed, false);
    else setResizeDimension(field, parsed, false);
  };

  const onResizeBlur = (field: ResizeFieldId) => {
    if (activeEditingField() === field) {
      commitResizeField(field);
    } else if (editingField() === field) {
      clearEditKeyBindings();
      editingField.set(null);
      editSnapshot = null;
      resizeOverLimit.set(false);
    }
  };

  const isFieldOverLimit = (field: ResizeFieldId): boolean =>
    activeEditingField() === field && computeOverLimit(field, draftText());

  const presetMenuItems = (): MenuButtonItem[] => {
    const groups: MenuButtonItem[] = [];
    if (resizeCustomized()) {
      const cur = item();
      const origLabel = cur?.info
        ? `${t("presetOriginal")} (${cur.info.width}×${cur.info.height})`
        : t("presetOriginal");
      groups.push({
        id: "grp-reset",
        label: "",
        inline: true,
        items: [{ id: "orig", label: origLabel }],
      });
    }
    groups.push(
      {
        id: "grp-max",
        label: t("presetGroupMaxEdge"),
        inline: true,
        items: [
          { id: "max:1920", label: "1920 px (FHD)" },
          { id: "max:1280", label: "1280 px (HD)" },
          { id: "max:800", label: "800 px" },
        ],
      },
      {
        id: "grp-frames",
        label: t("presetGroupFrames"),
        inline: true,
        items: [
          { id: "frame:1080x1080", label: `1080 × 1080 (1:1 · ${t("fitCoverShort")})` },
          { id: "frame:1920x1080", label: `1920 × 1080 (16:9 · ${t("fitCoverShort")})` },
          { id: "frame:1080x1920", label: `1080 × 1920 (9:16 · ${t("fitCoverShort")})` },
          { id: "frame:1080x1350", label: `1080 × 1350 (4:5 · ${t("fitCoverShort")})` },
        ],
      },
      {
        id: "grp-scale",
        label: t("presetGroupScale"),
        inline: true,
        items: [
          { id: "pct:50", label: "50%" },
          { id: "pct:75", label: "75%" },
          { id: "pct:200", label: "200%" },
        ],
      },
    );
    return groups;
  };

  const openExport = (batchMode: boolean) => {
    const active = activeEditingField();
    if (active) commitResizeField(active);
    exportDialogBatch.set(batchMode);
    exportDialogOpen.set(true);
  };

  const activeRecipe = () => {
    const id = activeRecipeId();
    if (!id) return null;
    return allRecipes().find((r) => r.id === id) ?? null;
  };

  const exportMenuItems = (): MenuButtonItem[] => {
    const items: MenuButtonItem[] = [{ id: "one", label: t("one") }];
    if (queue().length > 1) {
      items.push({ id: "all", label: `${t("all")} (${queue().length})` });
    }
    items.push({ id: "copy", label: t("copyResult") });
    if (tool() === "cut") {
      items.push({ id: "mask", label: t("exportMask") });
    }
    return items;
  };

  const canvasItems = (): SelectItem[] =>
    CUTOUT_CANVAS_PRESETS.map((p) => ({
      value: p.id,
      title: p.id === "original" ? t("canvasOriginal") : p.label,
    }));

  return (
    <View
      testID="inspector-card"
      class={`${props.compact ? "w-62" : "w-64"} shrink-0 justify-between rounded-2xl border border-sidebar-border bg-sidebar overflow-hidden`}
    >
      {/* Inspector Header */}
      <View class="h-11 flex-row items-center justify-between border-b border-sidebar-border/55 px-3.5">
        <View class="flex-row items-center gap-2 min-w-0">
          <View
            class="size-2 rounded-full shrink-0"
            style={{ backgroundColor: TOOL_DOT_COLORS[tool()] }}
          />
          <Text class="truncate text-[13px] font-semibold text-sidebar-foreground">
            {t(tool())}
          </Text>
        </View>
        <View class="-mr-1.5 flex-row items-center gap-0.5 shrink-0">
          <BaseButton
            tooltip={tip(t("resetTool"), "bottom")}
            accessibilityLabel={t("resetTool")}
            onPress={resetCurrentTool}
            class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
          >
            <Icon name="refresh" size={13} tone="muted" />
          </BaseButton>
          <BaseButton
            testID="inspector-collapse-btn"
            tooltip={tip(t("collapseInspector"), "bottom")}
            accessibilityLabel={t("collapseInspector")}
            onPress={() => {
              easeLayout(180);
              inspectorOpen.set(false);
            }}
            class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
          >
            <Icon name="panel-right" size={14} tone="muted" />
          </BaseButton>
        </View>
      </View>

      {/* Active Recipe Banner */}
      <If when={activeRecipe()}>
        {(rec) => (
          <View class="flex-row items-center justify-between gap-2 border-b border-sidebar-border/55 bg-accent/55 px-3.5 py-2">
            <View class="flex-1 min-w-0 flex-row items-center gap-1.5">
              <Icon name="sparkles" size={12} tone="primary" />
              <Text class="truncate text-[11px] font-medium text-accent-foreground">
                {rec().nameKey ? t(rec().nameKey!) : rec().customName ?? rec().id}
              </Text>
            </View>
            <BaseButton
              accessibilityLabel={t("close")}
              onPress={clearActiveRecipe}
              class="size-5 items-center justify-center rounded hover:bg-secondary/70"
            >
              <Icon name="x" size={11} tone="muted" />
            </BaseButton>
          </View>
        )}
      </If>

      {/* Scrollable Tool Parameters */}
      <Scroll class="flex-1 min-h-0">
        <View class="py-1">
        {/* ================= CUTOUT ================= */}
        <If when={tool() === "cut"}>
          <SectionBlock
            sectionKey="modelBg"
            title={t("sectionModelBg")}
            badge={modelMetaFor(settings().selectedModel).name}
            divider={false}
          >
            <Select
              accessibilityLabel={t("model")}
              leadingIcon="sparkles"
              items={modelItems()}
              value={
                isModelDownloaded(settings().selectedModel)
                  ? settings().selectedModel
                  : `dl:${settings().selectedModel}`
              }
              placeholder={modelMetaFor(settings().selectedModel).name}
              onChange={onModelChange}
              heightClass="h-8.5"
              popupClass="w-64"
            />

            <View class="gap-1.5">
              <Text class="text-xs font-medium text-muted-foreground">{t("bg")}</Text>
              <View class="flex-row flex-wrap items-center gap-2">
                <Each of={BG_SWATCHES} key={(sw) => String(sw.id)}>
                  {(sw) => {
                    const selected = () => bgSwatchId() === sw().id;
                    return (
                      <BaseButton
                        accessibilityLabel={t(sw().labelKey)}
                        onPress={() => setBgSwatch(sw().id)}
                        onMouseEnter={() => hoverBgHex.set(sw().hex)}
                        onMouseLeave={() => hoverBgHex.set(null)}
                        class={`size-6 items-center justify-center rounded-full border-2 ${motion.controlPress} ${
                          selected()
                            ? "border-primary"
                            : "border-input hover:border-muted-foreground"
                        }`}
                        style={{ backgroundColor: sw().swatchBg }}
                      >
                        <If when={sw().id === 0}>
                          <View class="size-2.5 rounded-full bg-white/80" />
                        </If>
                      </BaseButton>
                    );
                  }}
                </Each>
                {/* Custom Color Picker Popover */}
                <ColorPickerButton
                  testID="cutout-bg-custom-picker"
                  size="md"
                  value={customBgHex()}
                  active={bgSwatchId() === 6}
                  accessibilityLabel={t("customColor")}
                  onOpen={() => setBgSwatch(6)}
                  onMouseEnter={() => hoverBgHex.set(customBgHex())}
                  onMouseLeave={() => hoverBgHex.set(null)}
                  onChange={(hex) => {
                    customBgHex.set(hex);
                    if (bgSwatchId() !== 6) setBgSwatch(6);
                    else scheduleCutoutRecompose(currentItem()?.id, 90);
                  }}
                />
              </View>
            </View>
          </SectionBlock>

          <SectionBlock
            sectionKey="edge"
            title={t("sectionEdge")}
            badge={
              edgeDecontaminate() > 0 || edgeShift() !== 0 || edgeFeather() > 0 || hardEdge()
                ? `${edgeDecontaminate()}%`
                : undefined
            }
          >
            <Slider
              label={t("decontaminate")}
              value={edgeDecontaminate()}
              min={0}
              max={100}
              step={5}
              valueLabel={`${edgeDecontaminate()}%`}
              onChange={(v) => {
                edgeDecontaminate.set(v);
                scheduleCutoutRecompose(currentItem()?.id, 90);
              }}
            />
            <Slider
              label={t("edgeShift")}
              value={edgeShift()}
              min={-8}
              max={8}
              step={1}
              valueLabel={`${edgeShift() > 0 ? `+${edgeShift()}` : edgeShift()} px`}
              onChange={(v) => {
                edgeShift.set(v);
                scheduleCutoutRecompose(currentItem()?.id, 90);
              }}
            />
            <Slider
              label={t("edgeFeather")}
              value={edgeFeather()}
              min={0}
              max={12}
              step={1}
              valueLabel={`${edgeFeather()} px`}
              onChange={(v) => {
                edgeFeather.set(v);
                scheduleCutoutRecompose(currentItem()?.id, 90);
              }}
            />
            <Switch
              dense
              label={t("hard")}
              checked={hardEdge()}
              onChange={(checked) => {
                hardEdge.set(checked);
                scheduleCutoutRecompose(currentItem()?.id, 60);
              }}
            />
            <If when={hardEdge()}>
              <Slider
                label={t("clip")}
                value={alphaThreshold()}
                min={1}
                max={254}
                step={2}
                valueLabel={String(alphaThreshold())}
                onChange={(v) => {
                  alphaThreshold.set(v);
                  scheduleCutoutRecompose(currentItem()?.id, 90);
                }}
              />
            </If>
            <Switch
              dense
              label={t("alphaMask")}
              checked={maskOnlyPreview()}
              onChange={(checked) => {
                maskOnlyPreview.set(checked);
                scheduleCutoutRecompose(currentItem()?.id, 50);
              }}
            />
          </SectionBlock>

          <SectionBlock
            sectionKey="framing"
            title={t("sectionFraming")}
            badge={
              cutoutCanvasPreset() !== "original"
                ? cutoutCanvasPreset()
                : cutoutTrim()
                  ? "Trim"
                  : undefined
            }
          >
            <Switch
              dense
              label={t("trimMargins")}
              checked={cutoutTrim()}
              onChange={(checked) => {
                cutoutTrim.set(checked);
                scheduleCutoutRecompose(currentItem()?.id, 70);
              }}
            />
            <View class="gap-1.5">
              <Text class="text-xs font-medium text-muted-foreground">{t("canvasPreset")}</Text>
              <Select
                accessibilityLabel={t("canvasPreset")}
                items={canvasItems()}
                value={cutoutCanvasPreset()}
                onChange={(val) => {
                  cutoutCanvasPreset.set(val as CutoutCanvasPresetId);
                  if (val !== "original") cutoutTrim.set(true);
                  scheduleCutoutRecompose(currentItem()?.id, 70);
                }}
                heightClass="h-8.5"
              />
            </View>
            <If when={cutoutCanvasPreset() !== "original"}>
              <Slider
                label={t("fillRatio")}
                value={cutoutFillRatio()}
                min={50}
                max={100}
                step={1}
                valueLabel={`${cutoutFillRatio()}%`}
                onChange={(v) => {
                  cutoutFillRatio.set(v);
                  scheduleCutoutRecompose(currentItem()?.id, 90);
                }}
              />
              <View class="flex-row items-center justify-between gap-2">
                <Text class="text-xs font-medium text-foreground">{t("alignMode")}</Text>
                <View class="h-7.5 flex-row items-center rounded-md border border-border bg-muted p-0.5">
                  <BaseButton
                    onPress={() => {
                      cutoutAlign.set("center");
                      scheduleCutoutRecompose(currentItem()?.id, 70);
                    }}
                    class={`h-6 px-2.5 items-center justify-center rounded ${
                      cutoutAlign() === "center" ? "bg-card shadow-2xs" : ""
                    }`}
                  >
                    <Text class="text-[11px] font-medium text-foreground">{t("alignCenter")}</Text>
                  </BaseButton>
                  <BaseButton
                    onPress={() => {
                      cutoutAlign.set("bottom");
                      scheduleCutoutRecompose(currentItem()?.id, 70);
                    }}
                    class={`h-6 px-2.5 items-center justify-center rounded ${
                      cutoutAlign() === "bottom" ? "bg-card shadow-2xs" : ""
                    }`}
                  >
                    <Text class="text-[11px] font-medium text-foreground">{t("alignBottom")}</Text>
                  </BaseButton>
                </View>
              </View>
              <Switch
                dense
                label={t("safeGuide")}
                checked={cutoutShowSafeGuide()}
                onChange={cutoutShowSafeGuide.set}
              />
            </If>
          </SectionBlock>

          <SectionBlock
            sectionKey="effects"
            title={t("sectionEffects")}
            badge={
              cutoutShadowOn() || cutoutStrokeOn()
                ? [
                    cutoutShadowOn() ? `S${cutoutShadowStrength()}` : "",
                    cutoutStrokeOn() ? `${cutoutStrokePx()}px` : "",
                  ]
                    .filter(Boolean)
                    .join("·")
                : undefined
            }
          >
            <Switch
              dense
              label={t("contactShadow")}
              checked={cutoutShadowOn()}
              onChange={(checked) => {
                cutoutShadowOn.set(checked);
                scheduleCutoutRecompose(currentItem()?.id, 80);
              }}
            />
            <If when={cutoutShadowOn()}>
              <Slider
                label={t("shadowStrength")}
                value={cutoutShadowStrength()}
                min={10}
                max={90}
                step={5}
                valueLabel={`${cutoutShadowStrength()}%`}
                onChange={(v) => {
                  cutoutShadowStrength.set(v);
                  scheduleCutoutRecompose(currentItem()?.id, 90);
                }}
              />
            </If>
            <Switch
              dense
              label={t("outerStroke")}
              checked={cutoutStrokeOn()}
              onChange={(checked) => {
                cutoutStrokeOn.set(checked);
                scheduleCutoutRecompose(currentItem()?.id, 80);
              }}
            />
            <If when={cutoutStrokeOn()}>
              <Slider
                label={t("strokeWidth")}
                value={cutoutStrokePx()}
                min={1}
                max={24}
                step={1}
                valueLabel={`${cutoutStrokePx()} px`}
                onChange={(v) => {
                  cutoutStrokePx.set(v);
                  scheduleCutoutRecompose(currentItem()?.id, 90);
                }}
              />
              <View class="flex-row items-center justify-between gap-2">
                <Text class="text-xs font-medium text-foreground">{t("strokeColor")}</Text>
                <View class="flex-row items-center gap-1.5">
                  <Each of={STROKE_SWATCHES} key={(hex) => hex}>
                    {(hex) => (
                      <BaseButton
                        accessibilityLabel={hex()}
                        onPress={() => {
                          cutoutStrokeHex.set(hex());
                          scheduleCutoutRecompose(currentItem()?.id, 70);
                        }}
                        class={`size-5 rounded-full border-2 ${
                          cutoutStrokeHex() === hex() ? "border-primary" : "border-input"
                        }`}
                        style={{ backgroundColor: hex() }}
                      />
                    )}
                  </Each>
                  <ColorPickerButton
                    testID="cutout-stroke-custom-picker"
                    size="sm"
                    value={cutoutStrokeHex()}
                    active={!(STROKE_SWATCHES as readonly string[]).includes(cutoutStrokeHex().toLowerCase())}
                    accessibilityLabel={t("customColor")}
                    onChange={(hex) => {
                      cutoutStrokeHex.set(hex);
                      scheduleCutoutRecompose(currentItem()?.id, 90);
                    }}
                  />
                </View>
              </View>
            </If>
          </SectionBlock>
        </If>

        {/* ================= COMPRESS ================= */}
        <If when={tool() === "compress"}>
          <SectionBlock sectionKey="sizeMeter" title={t("sectionSizeMeter")} divider={false}>
            {() => {
              const cur = item();
              const origBytes = cur?.info?.byteSize ?? 0;
              const est = cur?.compressPreviewResult;
              const outBytes = est?.outBytes ?? 0;
              const pctDelta =
                origBytes > 0 && outBytes > 0
                  ? Math.round(((outBytes - origBytes) / origBytes) * 100)
                  : 0;
              const ratio =
                origBytes > 0 && outBytes > 0
                  ? Math.min(100, Math.max(4, Math.round((outBytes / origBytes) * 100)))
                  : 50;
              return (
                <View class="gap-2">
                  <View class="flex-row items-baseline justify-between">
                    <Text
                      class="font-mono text-xs text-muted-foreground"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {origBytes > 0 ? formatBytes(origBytes) : "—"}
                    </Text>
                    <If
                      when={!compressPreviewBusy()}
                      else={
                        <View class="flex-row items-center gap-1.5">
                          <Spinner size={11} tone="primary" />
                          <Text class="text-[11px] text-muted-foreground">
                            {t("computingPreview")}
                          </Text>
                        </View>
                      }
                    >
                      <View class="flex-row items-center gap-1.5">
                        <Text
                          class="font-mono text-xs font-semibold text-foreground"
                          style={{ fontVariant: ["tabular-nums"] }}
                        >
                          {outBytes > 0 ? formatBytes(outBytes) : "—"}
                        </Text>
                        <If when={outBytes > 0 && origBytes > 0}>
                          <Text
                            class={`font-mono text-[11px] font-semibold ${
                              pctDelta <= 0 ? "text-success" : "text-warning"
                            }`}
                            style={{ fontVariant: ["tabular-nums"] }}
                          >
                            {pctDelta <= 0 ? `${pctDelta}%` : `+${pctDelta}%`}
                          </Text>
                        </If>
                      </View>
                    </If>
                  </View>

                  <View class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <View
                      class={`h-full rounded-full ${
                        pctDelta <= 0 ? "bg-success" : "bg-warning"
                      }`}
                      style={{ width: `${ratio}%` }}
                    />
                  </View>

                  <If when={compressMode() === "budget" && est}>
                    <Text
                      class={`text-[11px] ${est!.hitBudget ? "text-success" : "text-warning"}`}
                    >
                      {`${est!.hitBudget ? t("budgetFit") : t("budgetWarn")} · Q${est!.usedQuality}`}
                    </Text>
                  </If>
                </View>
              );
            }}
          </SectionBlock>

          <SectionBlock sectionKey="quality" title={t("sectionQuality")}>
            <View class="h-8 flex-row items-center rounded-(--radius) border border-border bg-muted p-0.5">
              <BaseButton
                testID="compress-mode-quality"
                onPress={() => {
                  compressMode.set("quality");
                  scheduleCompressPreview(currentItem()?.id, 80);
                }}
                class={`flex-1 h-6.5 items-center justify-center rounded-[5px] ${
                  compressMode() === "quality" ? "bg-card shadow-2xs" : ""
                }`}
              >
                <Text class="text-xs font-medium text-foreground">{t("compressModeQuality")}</Text>
              </BaseButton>
              <BaseButton
                testID="compress-mode-budget"
                onPress={() => {
                  compressMode.set("budget");
                  scheduleCompressPreview(currentItem()?.id, 80);
                }}
                class={`flex-1 h-6.5 items-center justify-center rounded-[5px] ${
                  compressMode() === "budget" ? "bg-card shadow-2xs" : ""
                }`}
              >
                <Text class="text-xs font-medium text-foreground">{t("compressModeBudget")}</Text>
              </BaseButton>
            </View>

            <If when={compressMode() === "quality"}>
              <Slider
                label={t("quality")}
                value={jpegQuality()}
                min={10}
                max={100}
                step={1}
                valueLabel={`${jpegQuality()}%`}
                onChange={(v) => {
                  jpegQuality.set(v);
                  scheduleCompressPreview(currentItem()?.id, 140);
                }}
              />
            </If>

            <If when={compressMode() === "budget"}>
              <View class="gap-2">
                <View class="flex-row items-center gap-1.5">
                  <Each of={BUDGET_PRESETS} key={(kb) => String(kb)}>
                    {(kb) => {
                      const active = () => targetMaxKb() === kb();
                      const label = () => (kb() >= 1024 ? `${kb() / 1024}M` : `${kb()}K`);
                      return (
                        <BaseButton
                          testID={`compress-budget-${kb()}`}
                          onPress={() => {
                            targetMaxKb.set(kb());
                            scheduleCompressPreview(currentItem()?.id, 90);
                          }}
                          class={`flex-1 h-7 items-center justify-center rounded-md border ${
                            active()
                              ? "border-primary bg-accent"
                              : "border-input bg-card hover:bg-secondary/70"
                          }`}
                        >
                          <Text
                            class={`font-mono text-[11px] font-medium ${
                              active() ? "text-accent-foreground" : "text-foreground"
                            }`}
                          >
                            {`≤${label()}`}
                          </Text>
                        </BaseButton>
                      );
                    }}
                  </Each>
                </View>
                <Slider
                  label={t("targetBudget")}
                  value={targetMaxKb()}
                  min={50}
                  max={3072}
                  step={50}
                  valueLabel={targetMaxKb() >= 1024 ? `${(targetMaxKb() / 1024).toFixed(1)} MB` : `${targetMaxKb()} KB`}
                  onChange={(v) => {
                    targetMaxKb.set(v);
                    scheduleCompressPreview(currentItem()?.id, 150);
                  }}
                />
              </View>
            </If>
          </SectionBlock>

          <SectionBlock sectionKey="formatOpts" title={t("sectionFormatOpts")}>
            <If when={fmt() === "PNG"}>
              <Switch
                dense
                label={t("pngQuantize")}
                checked={pngQuantize()}
                onChange={(checked) => {
                  pngQuantize.set(checked);
                  scheduleCompressPreview(currentItem()?.id, 80);
                }}
              />
              <Text class="-mt-1.5 text-[11px] leading-4 text-muted-foreground">
                {t("pngQuantizeSub")}
              </Text>
            </If>
            <If when={fmt() === "WebP"}>
              <Switch
                dense
                label={t("webpLossy")}
                checked={webpLossy()}
                onChange={(checked) => {
                  webpLossy.set(checked);
                  scheduleCompressPreview(currentItem()?.id, 80);
                }}
              />
              <Text class="-mt-1.5 text-[11px] leading-4 text-muted-foreground">
                {t("webpLossySub")}
              </Text>
            </If>
            <If when={fmt() === "JPEG"}>
              <View class="flex-row items-center justify-between gap-2">
                <Text class="text-xs font-medium text-foreground">{t("flattenBg")}</Text>
                <View class="flex-row items-center gap-1.5">
                  <Each of={FLATTEN_SWATCHES} key={(hex) => hex}>
                    {(hex) => (
                      <BaseButton
                        accessibilityLabel={hex()}
                        onPress={() => {
                          flattenBgHex.set(hex());
                          scheduleCompressPreview(currentItem()?.id, 80);
                        }}
                        class={`size-5 rounded-full border-2 ${
                          flattenBgHex() === hex() ? "border-primary" : "border-input"
                        }`}
                        style={{ backgroundColor: hex() }}
                      />
                    )}
                  </Each>
                  <ColorPickerButton
                    testID="compress-flatten-custom-picker"
                    size="sm"
                    value={flattenBgHex()}
                    active={!(FLATTEN_SWATCHES as readonly string[]).includes(flattenBgHex().toLowerCase())}
                    accessibilityLabel={t("customColor")}
                    onChange={(hex) => {
                      flattenBgHex.set(hex);
                      scheduleCompressPreview(currentItem()?.id, 100);
                    }}
                  />
                </View>
              </View>
            </If>
          </SectionBlock>
        </If>

        {/* ================= CONVERT ================= */}
        <If when={tool() === "convert"}>
          <SectionBlock sectionKey="formatOpts" title={t("sectionFormatOpts")} divider={false}>
            <Text class="text-xs text-muted-foreground">{t("keep")}</Text>
            <If when={fmt() === "ICO"}>
              <Switch
                dense
                label={t("multiSizeIco")}
                checked={multiSizeIco()}
                onChange={multiSizeIco.set}
              />
              <Text class="-mt-1.5 text-[11px] leading-4 text-muted-foreground">
                {t("multiSizeIcoSub")}
              </Text>
            </If>
          </SectionBlock>
        </If>

        {/* ================= RESIZE ================= */}
        <If when={tool() === "resize"}>
          <View testID="resize-dock-controls">
            <SectionBlock sectionKey="dimensions" title={t("sectionDimensions")} divider={false}>
              {/* Unit switcher [px | %] */}
              <View
                accessibilityLabel={t("resizeMode")}
                class="h-8 flex-row items-center rounded-(--radius) border border-border bg-muted p-0.5"
              >
                <BaseButton
                  testID="resize-mode-px"
                  accessibilityLabel={t("resizeModePx")}
                  accessibilityState={{ selected: resizeMode() === "pixels" }}
                  onPress={() => {
                    const active = activeEditingField();
                    if (active) commitResizeField(active);
                    setResizeMode("pixels");
                  }}
                  class={`flex-1 h-6.5 items-center justify-center rounded-[6px] ${motion.colorFade} ${
                    resizeMode() === "pixels" ? "bg-card shadow-2xs" : "hover:bg-card/50"
                  }`}
                >
                  <Text
                    class={`font-mono text-xs ${
                      resizeMode() === "pixels"
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    px
                  </Text>
                </BaseButton>
                <BaseButton
                  testID="resize-mode-pct"
                  accessibilityLabel={t("resizeModePct")}
                  accessibilityState={{ selected: resizeMode() === "percent" }}
                  onPress={() => {
                    const active = activeEditingField();
                    if (active) commitResizeField(active);
                    setResizeMode("percent");
                  }}
                  class={`flex-1 h-6.5 items-center justify-center rounded-[6px] ${motion.colorFade} ${
                    resizeMode() === "percent" ? "bg-card shadow-2xs" : "hover:bg-card/50"
                  }`}
                >
                  <Text
                    class={`font-mono text-xs ${
                      resizeMode() === "percent"
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    %
                  </Text>
                </BaseButton>
              </View>

              {/* Pixels: [W | 🔗 | H] */}
              <If when={resizeMode() === "pixels"}>
                <View
                  class={`h-8.5 flex-row items-center overflow-hidden rounded-(--radius) border bg-card ${motion.colorFade} ${
                    isFieldOverLimit("w") || isFieldOverLimit("h")
                      ? "border-warning"
                      : activeEditingField() === "w" || activeEditingField() === "h"
                        ? "border-ring"
                        : "border-input"
                  }`}
                >
                  <View class="flex-1 min-w-0 h-full flex-row items-center gap-1 px-2">
                    <Text
                      class={`text-[11px] font-semibold ${
                        activeEditingField() === "w" ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      W
                    </Text>
                    <Input
                      ref={(r) => {
                        wInputRef = r;
                      }}
                      testID="resize-width-input"
                      value={activeEditingField() === "w" ? draftText() : String(canonicalW())}
                      placeholder={String(item()?.info?.width ?? 1200)}
                      keyboardType="number-pad"
                      selectTextOnFocus
                      submitBehavior="blurAndSubmit"
                      accessibilityLabel={t("width")}
                      onFocus={() => onResizeFocus("w")}
                      onBlur={() => onResizeBlur("w")}
                      onChange={({ value }) => onResizeChange("w", value)}
                      onSubmit={() => commitResizeField("w")}
                      class="flex-1 min-w-0 h-full bg-transparent text-right font-mono text-[13px] text-foreground placeholder:text-muted-foreground/50"
                      style={{ fontVariant: ["tabular-nums"] }}
                    />
                  </View>

                  <View class="h-full w-px bg-border" />

                  <BaseButton
                    testID="resize-lock-toggle"
                    focusable={false}
                    tooltip={tip(lockAspect() ? t("lockTip") : t("unlockTip"))}
                    accessibilityLabel={lockAspect() ? t("lock") : t("unlock")}
                    accessibilityState={{ pressed: lockAspect() }}
                    onPress={() => {
                      const active = activeEditingField();
                      if (active) commitResizeField(active);
                      toggleLockAspect();
                    }}
                    class={`h-full w-7.5 items-center justify-center ${motion.colorFade} ${
                      lockAspect() ? "bg-accent" : "hover:bg-secondary/70"
                    }`}
                  >
                    <Icon
                      name={lockAspect() ? "link" : "unlink"}
                      size={14}
                      tone={lockAspect() ? "accent-foreground" : "muted"}
                    />
                  </BaseButton>

                  <View class="h-full w-px bg-border" />

                  <View class="flex-1 min-w-0 h-full flex-row items-center gap-1 px-2">
                    <Text
                      class={`text-[11px] font-semibold ${
                        activeEditingField() === "h" ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      H
                    </Text>
                    <Input
                      ref={(r) => {
                        hInputRef = r;
                      }}
                      testID="resize-height-input"
                      value={activeEditingField() === "h" ? draftText() : String(canonicalH())}
                      placeholder={String(item()?.info?.height ?? 800)}
                      keyboardType="number-pad"
                      selectTextOnFocus
                      submitBehavior="blurAndSubmit"
                      accessibilityLabel={t("height")}
                      onFocus={() => onResizeFocus("h")}
                      onBlur={() => onResizeBlur("h")}
                      onChange={({ value }) => onResizeChange("h", value)}
                      onSubmit={() => commitResizeField("h")}
                      class="flex-1 min-w-0 h-full bg-transparent text-right font-mono text-[13px] text-foreground placeholder:text-muted-foreground/50"
                      style={{ fontVariant: ["tabular-nums"] }}
                    />
                  </View>
                </View>

                {/* Presets + W↔H Swap */}
                <View class="flex-row items-center gap-1.5">
                  <MenuButton
                    testID="resize-presets-btn"
                    tooltip={tip(t("presetsTip"))}
                    accessibilityLabel={t("presets")}
                    items={presetMenuItems()}
                    onSelect={({ id }) => {
                      clearEditKeyBindings();
                      editingField.set(null);
                      editSnapshot = null;
                      if (id === "orig") applyResizePreset({ kind: "original" });
                      else if (id.startsWith("max:")) {
                        applyResizePreset({ kind: "maxEdge", maxEdge: Number(id.slice(4)) });
                      } else if (id.startsWith("pct:")) {
                        applyResizePreset({ kind: "percent", percent: Number(id.slice(4)) });
                      } else if (id === "frame:1080x1080") {
                        applyResizePreset({ kind: "frame", width: 1080, height: 1080, fit: "cover" });
                      } else if (id === "frame:1920x1080") {
                        applyResizePreset({ kind: "frame", width: 1920, height: 1080, fit: "cover" });
                      } else if (id === "frame:1080x1920") {
                        applyResizePreset({ kind: "frame", width: 1080, height: 1920, fit: "cover" });
                      } else if (id === "frame:1080x1350") {
                        applyResizePreset({ kind: "frame", width: 1080, height: 1350, fit: "cover" });
                      }
                    }}
                    class={`flex-1 h-8.5 flex-row items-center justify-between rounded-(--radius) border border-input bg-card px-2.5 hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
                  >
                    <View class="flex-row items-center gap-1.5">
                      <Icon name="sparkles" size={13} tone="muted" />
                      <Text class="text-xs font-medium text-foreground whitespace-nowrap">
                        {t("presets")}
                      </Text>
                    </View>
                    <Icon name="chevron-down" size={12} tone="muted" />
                  </MenuButton>

                  <If when={!lockAspect()}>
                    <BaseButton
                      testID="resize-swap-btn"
                      tooltip={tip(t("swapDims"))}
                      accessibilityLabel={t("swapDims")}
                      onPress={() => {
                        const active = activeEditingField();
                        if (active) commitResizeField(active);
                        swapResizeDimensions();
                      }}
                      class={`size-8.5 items-center justify-center rounded-(--radius) border border-input bg-card hover:bg-secondary/70 ${motion.controlPress}`}
                    >
                      <Icon name="swap" size={14} tone="muted" />
                    </BaseButton>
                  </If>
                </View>
              </If>

              {/* Percent mode */}
              <If when={resizeMode() === "percent"}>
                <View class="flex-row items-center gap-2">
                  <View
                    class={`h-8.5 w-20 flex-row items-center rounded-(--radius) border bg-card pl-1.5 pr-2 ${motion.colorFade} ${
                      isFieldOverLimit("pct")
                        ? "border-warning"
                        : activeEditingField() === "pct"
                          ? "border-ring"
                          : "border-input"
                    }`}
                  >
                    <Input
                      ref={(r) => {
                        pctInputRef = r;
                      }}
                      testID="resize-percent-input"
                      value={activeEditingField() === "pct" ? draftText() : String(resizePercent())}
                      placeholder="100"
                      keyboardType="number-pad"
                      selectTextOnFocus
                      submitBehavior="blurAndSubmit"
                      accessibilityLabel={t("scalePercent")}
                      onFocus={() => onResizeFocus("pct")}
                      onBlur={() => onResizeBlur("pct")}
                      onChange={({ value }) => onResizeChange("pct", value)}
                      onSubmit={() => commitResizeField("pct")}
                      class="flex-1 min-w-0 h-full bg-transparent pr-1 text-right font-mono text-[13px] text-foreground placeholder:text-muted-foreground/50"
                      style={{ fontVariant: ["tabular-nums"] }}
                    />
                    <Text class="text-[11px] font-semibold text-muted-foreground">%</Text>
                  </View>
                  <Text
                    class={`flex-1 text-right font-mono text-xs ${
                      computeResizeForItem(item()).upscaled
                        ? "text-warning"
                        : "text-muted-foreground"
                    }`}
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {`→ ${sizeForItem(item()).w} × ${sizeForItem(item()).h}`}
                  </Text>
                </View>

                <View class="h-8 flex-row items-center rounded-(--radius) border border-border bg-muted p-0.5">
                  <Each of={SCALE_PRESETS} key={(p) => String(p)}>
                    {(pct) => {
                      const active = () => resizePercent() === pct();
                      return (
                        <BaseButton
                          testID={`resize-pct-${pct()}`}
                          accessibilityLabel={`${pct()}%`}
                          accessibilityState={{ selected: active() }}
                          onPress={() => {
                            clearEditKeyBindings();
                            editingField.set(null);
                            editSnapshot = null;
                            const res = setResizePercentValue(pct(), true);
                            if (res.clamped) showToast(t("limit"), "info");
                          }}
                          class={`flex-1 h-6.5 items-center justify-center rounded-[5px] ${motion.colorFade} ${
                            active() ? "bg-card shadow-2xs" : "hover:bg-card/50"
                          }`}
                        >
                          <Text
                            class={`font-mono text-[11px] ${
                              active()
                                ? "font-semibold text-foreground"
                                : "text-muted-foreground"
                            }`}
                            style={{ fontVariant: ["tabular-nums"] }}
                          >
                            {`${pct()}%`}
                          </Text>
                        </BaseButton>
                      );
                    }}
                  </Each>
                </View>
              </If>
            </SectionBlock>

            <SectionBlock sectionKey="resizeOpts" title={t("sectionOptions")}>
              <If when={resizeMode() === "pixels" && !lockAspect()}>
                <View class="gap-1.5">
                  <Text class="text-xs font-medium text-muted-foreground">{t("resizeFit")}</Text>
                  <Select
                    accessibilityLabel={t("resizeFit")}
                    items={[
                      { value: "cover", title: t("fitCoverShort"), subtitle: t("fitCoverDesc") },
                      { value: "contain", title: t("fitContainShort"), subtitle: t("fitContainDesc") },
                      { value: "fill", title: t("fitFillShort"), subtitle: t("fitFillDesc") },
                    ]}
                    value={resizeFit()}
                    onChange={(val) => {
                      if (val === "fill" || val === "cover" || val === "contain") {
                        resizeFit.set(val);
                        resizeCustomized.set(true);
                      }
                    }}
                    heightClass="h-8.5"
                    popupClass="w-58"
                  />
                </View>
              </If>

              <If when={lockAspect() || resizeFit() === "contain" || resizeMode() === "percent"}>
                <BaseButton
                  testID="resize-no-upscale-btn"
                  tooltip={tip(t("noUpscaleTip"))}
                  accessibilityLabel={t("noUpscale")}
                  accessibilityState={{ pressed: resizeNoUpscale() }}
                  onPress={toggleResizeNoUpscale}
                  class={`h-8.5 flex-row items-center justify-between rounded-(--radius) border px-2.5 ${motion.controlPress} ${
                    resizeNoUpscale()
                      ? "border-primary/40 bg-accent"
                      : "border-input bg-card hover:bg-secondary/70"
                  }`}
                >
                  <View class="flex-row items-center gap-1.5">
                    <Icon
                      name="shield"
                      size={13}
                      tone={resizeNoUpscale() ? "accent-foreground" : "muted"}
                    />
                    <Text
                      class={`text-xs font-medium ${
                        resizeNoUpscale() ? "text-accent-foreground" : "text-foreground"
                      }`}
                    >
                      {t("noUpscale")}
                    </Text>
                  </View>
                  <Text class="text-[11px] text-muted-foreground">
                    {resizeNoUpscale() ? "ON" : "OFF"}
                  </Text>
                </BaseButton>
              </If>
            </SectionBlock>
          </View>
        </If>
        </View>
      </Scroll>

      {/* Pinned Inspector Footer: Output Format + Full-Width Primary Split Export CTA */}
      <View
        testID="export-dock-controls"
        class="border-t border-sidebar-border/65 px-3.5 py-3 gap-2"
      >
        <View class="flex-row items-center justify-between gap-2">
          <Text class="text-xs font-medium text-muted-foreground">{t("format")}</Text>
          <Select
            accessibilityLabel={t("format")}
            items={formatItems()}
            value={fmt()}
            onChange={setFormatForActiveTool}
            placement="top"
            heightClass="h-8"
            popupClass={tool() === "resize" ? "w-56" : undefined}
            class="w-30"
          />
        </View>

        <View class="h-9 flex-row items-center overflow-hidden rounded-[9px] bg-primary shadow-sm">
          <BaseButton
            disabled={!item() || exportBusy()}
            accessibilityLabel={queue().length > 1 ? t("one") : t("export")}
            onPress={() => openExport(false)}
            class={`relative flex-1 h-9 flex-row items-center justify-center px-3 hover:opacity-90 active:opacity-80 disabled:opacity-50 ${motion.colorFade}`}
          >
            <View
              class={`flex-row items-center gap-1.5 ${motion.opacityFade} ${
                exportBusy() ? "opacity-0" : "opacity-100"
              }`}
            >
              <Icon name="export" size={14} tone="primary-foreground" />
              <Text class="text-sm font-semibold text-primary-foreground whitespace-nowrap">
                {t("export")}
              </Text>
            </View>
            <If when={exportBusy()}>
              <View class="absolute inset-0 items-center justify-center pointer-events-none">
                <Spinner size={14} tone="primary-foreground" />
              </View>
            </If>
          </BaseButton>

          <View class="h-4.5 w-px bg-primary-foreground/20" />
          <MenuButton
            disabled={!item() || exportBusy()}
            accessibilityLabel={t("exportOptions")}
            items={exportMenuItems()}
            onSelect={({ id }) => {
              if (id === "one") openExport(false);
              else if (id === "all") openExport(true);
              else if (id === "copy") void copyCurrentResultToClipboard();
              else if (id === "mask") void exportCurrentAlphaMask();
            }}
            class={`h-9 w-8.5 items-center justify-center hover:opacity-90 active:opacity-80 disabled:opacity-50 ${motion.colorFade}`}
          >
            <Icon name="chevron-down" size={13} tone="primary-foreground" />
          </MenuButton>
        </View>
      </View>
    </View>
  );
}
