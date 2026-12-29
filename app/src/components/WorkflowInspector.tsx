import { Scroll, Text, View } from "nsh";
import { Button as BaseButton, Input, MenuButton, type MenuButtonItem } from "nsh/base";
import { t } from "../i18n";
import {
  BUILTIN_MODEL_CATALOG,
  copyCurrentResultToClipboard,
  currentItem,
  exportConflictPolicy,
  inspectorOpen,
  isModelDownloaded,
  queue,
} from "../store/appStore";
import {
  activeWorkflow,
  createCustomWorkflow,
  deleteActiveWorkflow,
  duplicateActiveWorkflow,
  moveWorkflowStep,
  openWorkflowJsonModal,
  removeWorkflowStep,
  renameActiveWorkflow,
  runWorkflowQueue,
  setWorkflowPreviewCheckpoint,
  STEP_META,
  toggleWorkflowStep,
  updateWorkflowStep,
  workflowDisplayName,
  workflowEstimatedSummary,
  workflowExpandedStepId,
  workflowPreviewUpTo,
  workflowRunBusy,
  workflowRunProgress,
  type WorkflowStep,
  workflows,
} from "../store/workflowStore";
import {
  ColorPickerButton,
  easeLayout,
  Icon,
  motion,
  ProgressBar,
  Select,
  type SelectItem,
  Slider,
  Spinner,
  Switch,
  tip,
} from "../ui";

const FRAME_SWATCHES = ["", "#ffffff", "#f5f5f7", "#161618", "#afe0ff", "#ffb7cb"] as const;
const WF_STROKE_SWATCHES = ["#ffffff", "#161618", "#ffd23f", "#ff4d6d", "#3b82f6"] as const;
const RESIZE_QUICK = [800, 1280, 1920, 2000] as const;
const BUDGET_QUICK = [200, 500, 1024] as const;
const FORMAT_QUICK: Array<"jpeg" | "webp" | "png" | "ico"> = ["jpeg", "webp", "png", "ico"];

const CANVAS_CHOICES: { id: string; label: string; w: number; h: number }[] = [
  { id: "original", label: "Original", w: 0, h: 0 },
  { id: "800x800", label: "800 × 800 (1:1 电商)", w: 800, h: 800 },
  { id: "2000x2000", label: "2000 × 2000 (Amazon)", w: 2000, h: 2000 },
  { id: "1200x1600", label: "1200 × 1600 (3:4 竖版)", w: 1200, h: 1600 },
  { id: "1080x1080", label: "1080 × 1080 (1:1 社媒)", w: 1080, h: 1080 },
];

export function WorkflowInspector(props: { compact?: boolean }) {
  const wf = () => activeWorkflow();
  const item = () => currentItem();

  const selectedStep = (): WorkflowStep | null => {
    const steps = wf().steps;
    if (steps.length === 0) return null;
    const id = workflowExpandedStepId();
    return steps.find((s) => s.id === id) ?? steps[0];
  };

  const selectedStepIndex = (): number => {
    const sel = selectedStep();
    if (!sel) return -1;
    return wf().steps.findIndex((s) => s.id === sel.id);
  };

  const modelChoices = (): SelectItem[] => [
    { value: "", title: `${t("model")} (${t("system")})` },
    ...BUILTIN_MODEL_CATALOG.filter((m) => isModelDownloaded(m.filename)).map((m) => ({
      value: m.filename,
      title: m.name,
      badge: t(m.tagKey),
    })),
  ];

  const canvasItems = (): SelectItem[] =>
    CANVAS_CHOICES.map((c) => ({
      value: c.id,
      title: c.id === "original" ? t("canvasOriginal") : c.label,
    }));

  const runMenuItems = (): MenuButtonItem[] => {
    const items: MenuButtonItem[] = [{ id: "one", label: t("runWorkflowOne") }];
    if (queue().length > 1) {
      items.push({ id: "all", label: `${t("runWorkflowAll")} (${queue().length})` });
    }
    items.push({ id: "copy", label: t("copyResult") });
    items.push({ id: "json", label: t("importWorkflowJson") });
    return items;
  };

  const canvasKeyFor = (s: WorkflowStep): string => {
    if ((s.canvasW ?? 0) > 0 && (s.canvasH ?? 0) > 0) {
      const k = `${s.canvasW}x${s.canvasH}`;
      if (CANVAS_CHOICES.some((c) => c.id === k)) return k;
    }
    return "original";
  };

  return (
    <View
      testID="workflow-inspector-card"
      class={`${props.compact ? "w-62" : "w-64"} shrink-0 justify-between rounded-2xl border border-sidebar-border bg-sidebar overflow-hidden`}
    >
      {/* Inspector Header */}
      <View class="h-11 flex-row items-center justify-between gap-1.5 border-b border-sidebar-border/55 px-3.5">
        <View class="flex-row items-center gap-2 min-w-0">
          <View class="size-2 rounded-full shrink-0" style={{ backgroundColor: "#6366f1" }} />
          <Text class="truncate text-[13px] font-semibold text-sidebar-foreground">
            {t("wfNodeConfig")}
          </Text>
        </View>
        <View class="-mr-1.5 flex-row items-center gap-0.5 shrink-0">
          <BaseButton
            testID="wf-new-btn"
            tooltip={tip(t("newWorkflow"), "bottom")}
            accessibilityLabel={t("newWorkflow")}
            onPress={createCustomWorkflow}
            class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
          >
            <Icon name="plus" size={13.5} tone="muted" />
          </BaseButton>
          <BaseButton
            testID="wf-share-json-btn"
            tooltip={tip(t("importWorkflowJson"), "bottom")}
            accessibilityLabel={t("importWorkflowJson")}
            onPress={() => openWorkflowJsonModal()}
            class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
          >
            <Icon name="upload" size={13} tone="muted" />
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

      {/* Workflow Name & Duplicate/Delete Strip */}
      <View class="flex-row items-center gap-1.5 border-b border-sidebar-border/55 px-3.5 py-2.5">
        <Input
          testID="wf-name-input"
          value={workflowDisplayName(wf())}
          onChange={({ value }) => renameActiveWorkflow(value)}
          class="flex-1 min-w-0 h-7.5 rounded-md border border-input bg-card px-2 text-xs font-medium text-foreground"
        />
        <BaseButton
          tooltip={tip(t("dupWorkflow"), "bottom")}
          accessibilityLabel={t("dupWorkflow")}
          onPress={duplicateActiveWorkflow}
          class={`size-7.5 items-center justify-center rounded-md border border-input bg-card hover:bg-secondary/80 ${motion.colorFade}`}
        >
          <Icon name="copy" size={12.5} tone="muted" />
        </BaseButton>
        <If when={workflows().length > 1 && !wf().builtin}>
          <BaseButton
            tooltip={tip(t("delWorkflow"), "bottom")}
            accessibilityLabel={t("delWorkflow")}
            onPress={deleteActiveWorkflow}
            class={`size-7.5 items-center justify-center rounded-md border border-input bg-card hover:bg-destructive/15 ${motion.colorFade}`}
          >
            <Icon name="trash" size={12.5} tone="muted" />
          </BaseButton>
        </If>
      </View>

      {/* Focused Selected Step Parameters */}
      <Scroll class="flex-1 min-h-0">
        <If
          when={selectedStep()}
          else={
            <View class="p-4">
              <Text class="text-xs text-muted-foreground">{t("wfSelectNodeHint")}</Text>
            </View>
          }
        >
          {(step) => {
            const meta = () => STEP_META[step().type];
            const idx = () => selectedStepIndex();
            const isPinned = () => workflowPreviewUpTo() === step().id;
            const isFirst = () => idx() <= 0;
            const isLast = () => idx() >= wf().steps.length - 1;

            return (
              <View class="px-3.5 py-3 gap-3">
                {/* Selected Node Banner */}
                <View class="flex-row items-center justify-between gap-2 pb-2.5 border-b border-sidebar-border/45">
                  <View class="flex-row items-center gap-2 min-w-0">
                    <View
                      class="size-5.5 items-center justify-center rounded-md shrink-0"
                      style={{ backgroundColor: meta().color }}
                    >
                      <Text class="font-mono text-[11px] font-bold text-white">
                        {String(idx() + 1)}
                      </Text>
                    </View>
                    <Text class="truncate text-xs font-semibold text-foreground">
                      {t(meta().labelKey)}
                    </Text>
                  </View>
                  <Switch
                    dense
                    accessibilityLabel={t(meta().labelKey)}
                    checked={step().enabled}
                    onChange={() => toggleWorkflowStep(step().id)}
                  />
                </View>

                {/* CUTOUT STEP */}
                <If when={step().type === "cutout"}>
                  <View class="gap-3">
                    <Select
                      accessibilityLabel={t("model")}
                      items={modelChoices()}
                      value={step().model ?? ""}
                      onChange={(v) => updateWorkflowStep(step().id, { model: v })}
                      heightClass="h-8.5"
                    />
                    <Slider
                      label={t("decontaminate")}
                      value={step().decontaminate ?? 35}
                      min={0}
                      max={100}
                      step={5}
                      valueLabel={`${step().decontaminate ?? 35}%`}
                      onChange={(v) => updateWorkflowStep(step().id, { decontaminate: v })}
                    />
                    <Slider
                      label={t("edgeShift")}
                      value={step().edgeShift ?? 0}
                      min={-8}
                      max={8}
                      step={1}
                      valueLabel={`${(step().edgeShift ?? 0) > 0 ? `+${step().edgeShift}` : step().edgeShift ?? 0} px`}
                      onChange={(v) => updateWorkflowStep(step().id, { edgeShift: v })}
                    />
                    <Slider
                      label={t("edgeFeather")}
                      value={step().edgeFeather ?? 0}
                      min={0}
                      max={12}
                      step={1}
                      valueLabel={`${step().edgeFeather ?? 0} px`}
                      onChange={(v) => updateWorkflowStep(step().id, { edgeFeather: v })}
                    />
                  </View>
                </If>

                {/* FRAME STEP */}
                <If when={step().type === "frame"}>
                  <View class="gap-3">
                    <Switch
                      dense
                      label={t("trimMargins")}
                      checked={!!step().trim}
                      onChange={(checked) => updateWorkflowStep(step().id, { trim: checked })}
                    />
                    <View class="gap-1.5">
                      <Text class="text-xs font-medium text-muted-foreground">
                        {t("canvasPreset")}
                      </Text>
                      <Select
                        accessibilityLabel={t("canvasPreset")}
                        items={canvasItems()}
                        value={canvasKeyFor(step())}
                        onChange={(val) => {
                          const hit = CANVAS_CHOICES.find((c) => c.id === val);
                          updateWorkflowStep(step().id, {
                            canvasW: hit?.w ?? 0,
                            canvasH: hit?.h ?? 0,
                            trim: val !== "original" ? true : step().trim,
                          });
                        }}
                        heightClass="h-8.5"
                      />
                    </View>
                    <View class="gap-1.5">
                      <Text class="text-xs font-medium text-muted-foreground">{t("bg")}</Text>
                      <View class="flex-row flex-wrap items-center gap-2">
                        <Each of={[...FRAME_SWATCHES]} key={(hex) => hex || "trans"}>
                          {(hex) => (
                            <BaseButton
                              accessibilityLabel={hex() || t("transparent")}
                              onPress={() => updateWorkflowStep(step().id, { bgHex: hex() })}
                              class={`size-6 items-center justify-center rounded-full border-2 ${
                                (step().bgHex ?? "") === hex()
                                  ? "border-primary"
                                  : "border-input"
                              }`}
                              style={{ backgroundColor: hex() || "#e5e7eb" }}
                            >
                              <If when={hex() === ""}>
                                <View class="size-2.5 rounded-full bg-white/85" />
                              </If>
                            </BaseButton>
                          )}
                        </Each>
                        <ColorPickerButton
                          testID="wf-frame-bg-custom-picker"
                          size="md"
                          value={step().bgHex || "#f5f5f7"}
                          active={
                            Boolean(step().bgHex) &&
                            !(FRAME_SWATCHES as readonly string[]).includes((step().bgHex ?? "").toLowerCase())
                          }
                          accessibilityLabel={t("customColor")}
                          onChange={(hex) => updateWorkflowStep(step().id, { bgHex: hex })}
                        />
                      </View>
                    </View>
                    <Slider
                      label={t("fillRatio")}
                      value={Math.round((step().subjectScale ?? 0.85) * 100)}
                      min={55}
                      max={100}
                      step={1}
                      valueLabel={`${Math.round((step().subjectScale ?? 0.85) * 100)}%`}
                      onChange={(v) => updateWorkflowStep(step().id, { subjectScale: v / 100 })}
                    />
                    <Slider
                      label={t("contactShadow")}
                      value={step().shadowOpacity ?? 0}
                      min={0}
                      max={85}
                      step={5}
                      valueLabel={`${step().shadowOpacity ?? 0}%`}
                      onChange={(v) => updateWorkflowStep(step().id, { shadowOpacity: v })}
                    />
                    <Slider
                      label={t("outerStroke")}
                      value={step().strokePx ?? 0}
                      min={0}
                      max={16}
                      step={1}
                      valueLabel={`${step().strokePx ?? 0} px`}
                      onChange={(v) => updateWorkflowStep(step().id, { strokePx: v })}
                    />
                    <If when={(step().strokePx ?? 0) > 0}>
                      <View class="flex-row items-center justify-between gap-2">
                        <Text class="text-xs font-medium text-foreground">{t("strokeColor")}</Text>
                        <View class="flex-row items-center gap-1.5">
                          <Each of={[...WF_STROKE_SWATCHES]} key={(hex) => hex}>
                            {(hex) => (
                              <BaseButton
                                accessibilityLabel={hex()}
                                onPress={() => updateWorkflowStep(step().id, { strokeHex: hex() })}
                                class={`size-5 rounded-full border-2 ${
                                  (step().strokeHex ?? "#ffffff").toLowerCase() === hex()
                                    ? "border-primary"
                                    : "border-input"
                                }`}
                                style={{ backgroundColor: hex() }}
                              />
                            )}
                          </Each>
                          <ColorPickerButton
                            testID="wf-frame-stroke-custom-picker"
                            size="sm"
                            value={step().strokeHex || "#ffffff"}
                            active={
                              !(WF_STROKE_SWATCHES as readonly string[]).includes(
                                (step().strokeHex ?? "#ffffff").toLowerCase(),
                              )
                            }
                            accessibilityLabel={t("customColor")}
                            onChange={(hex) => updateWorkflowStep(step().id, { strokeHex: hex })}
                          />
                        </View>
                      </View>
                    </If>
                  </View>
                </If>

                {/* RESIZE STEP */}
                <If when={step().type === "resize"}>
                  <View class="gap-3">
                    <View class="gap-1.5">
                      <Text class="text-xs font-medium text-muted-foreground">
                        {t("presetGroupMaxEdge")}
                      </Text>
                      <View class="flex-row items-center gap-1.5">
                        <Each of={[...RESIZE_QUICK]} key={(w) => String(w)}>
                          {(w) => (
                            <BaseButton
                              onPress={() =>
                                updateWorkflowStep(step().id, { width: w(), height: w() })
                              }
                              class={`flex-1 h-7.5 items-center justify-center rounded-md border ${
                                (step().width ?? 1280) === w()
                                  ? "border-primary bg-accent"
                                  : "border-input bg-card"
                              }`}
                            >
                              <Text class="font-mono text-[11px] text-foreground">
                                {String(w())}
                              </Text>
                            </BaseButton>
                          )}
                        </Each>
                      </View>
                    </View>
                    <Switch
                      dense
                      label={t("noUpscale")}
                      checked={!!step().noUpscale}
                      onChange={(checked) => updateWorkflowStep(step().id, { noUpscale: checked })}
                    />
                  </View>
                </If>

                {/* COMPRESS STEP */}
                <If when={step().type === "compress"}>
                  <View class="gap-3">
                    <View class="flex-row items-center gap-1.5">
                      <Each of={FORMAT_QUICK} key={(f) => f}>
                        {(f) => (
                          <BaseButton
                            onPress={() => updateWorkflowStep(step().id, { format: f() })}
                            class={`flex-1 h-7.5 items-center justify-center rounded-md border ${
                              (step().format ?? "jpeg") === f()
                                ? "border-primary bg-accent"
                                : "border-input bg-card"
                            }`}
                          >
                            <Text class="font-mono text-[10.5px] font-medium text-foreground">
                              {f().toUpperCase()}
                            </Text>
                          </BaseButton>
                        )}
                      </Each>
                    </View>

                    <View class="h-8 flex-row items-center rounded-md border border-border bg-muted p-0.5">
                      <BaseButton
                        onPress={() => updateWorkflowStep(step().id, { mode: "quality" })}
                        class={`flex-1 h-6.5 items-center justify-center rounded ${
                          (step().mode ?? "quality") === "quality" ? "bg-card shadow-2xs" : ""
                        }`}
                      >
                        <Text class="text-[11px] font-medium text-foreground">
                          {t("compressModeQuality")}
                        </Text>
                      </BaseButton>
                      <BaseButton
                        onPress={() =>
                          updateWorkflowStep(step().id, {
                            mode: "budget",
                            maxBytes: step().maxBytes || 500 * 1024,
                          })
                        }
                        class={`flex-1 h-6.5 items-center justify-center rounded ${
                          step().mode === "budget" ? "bg-card shadow-2xs" : ""
                        }`}
                      >
                        <Text class="text-[11px] font-medium text-foreground">
                          {t("compressModeBudget")}
                        </Text>
                      </BaseButton>
                    </View>

                    <If
                      when={step().mode === "budget"}
                      else={
                        <Slider
                          label={t("quality")}
                          value={step().quality ?? 85}
                          min={15}
                          max={100}
                          step={1}
                          valueLabel={`${step().quality ?? 85}%`}
                          onChange={(v) => updateWorkflowStep(step().id, { quality: v })}
                        />
                      }
                    >
                      <View class="flex-row items-center gap-1.5">
                        <Each of={[...BUDGET_QUICK]} key={(kb) => String(kb)}>
                          {(kb) => (
                            <BaseButton
                              onPress={() =>
                                updateWorkflowStep(step().id, { maxBytes: kb() * 1024 })
                              }
                              class={`flex-1 h-7.5 items-center justify-center rounded-md border ${
                                Math.round((step().maxBytes ?? 0) / 1024) === kb()
                                  ? "border-primary bg-accent"
                                  : "border-input bg-card"
                              }`}
                            >
                              <Text class="font-mono text-[11px] text-foreground">
                                {kb() >= 1024 ? "≤1M" : `≤${kb()}K`}
                              </Text>
                            </BaseButton>
                          )}
                        </Each>
                      </View>
                    </If>
                  </View>
                </If>

                {/* MULTI-SPEC OUTPUT STEP */}
                <If when={step().type === "multi"}>
                  <View class="gap-2">
                    <Text class="text-[11px] font-medium text-muted-foreground">
                      {t("multiSpecOutputs")}
                    </Text>
                    <Each of={step().specs ?? []} key={(sp) => sp.id}>
                      {(sp) => (
                        <View class="flex-row items-center justify-between rounded-lg border border-border bg-card px-2.5 py-2">
                          <View class="flex-1 min-w-0">
                            <Text class="truncate text-xs font-medium text-foreground">
                              {sp().label}
                            </Text>
                            <Text class="font-mono text-[10.5px] text-muted-foreground">
                              {`${sp().canvasW > 0 ? `${sp().canvasW}×${sp().canvasH}` : "Trim"} · ${sp().format.toUpperCase()}`}
                            </Text>
                          </View>
                          <If when={(step().specs?.length ?? 0) > 1}>
                            <BaseButton
                              accessibilityLabel={t("remove")}
                              onPress={() =>
                                updateWorkflowStep(step().id, {
                                  specs: (step().specs ?? []).filter((x) => x.id !== sp().id),
                                })
                              }
                              class="size-6 items-center justify-center rounded hover:bg-secondary"
                            >
                              <Icon name="x" size={12} tone="muted" />
                            </BaseButton>
                          </If>
                        </View>
                      )}
                    </Each>
                  </View>
                </If>

                {/* Node Actions Footer */}
                <View class="gap-1.5 border-t border-sidebar-border/45 pt-3">
                  <View class="flex-row items-center gap-1.5">
                    <BaseButton
                      disabled={isFirst()}
                      onPress={() => moveWorkflowStep(step().id, -1)}
                      class="flex-1 h-7 rounded-md border border-border bg-card px-2 items-center justify-center hover:bg-secondary/70 disabled:opacity-40"
                    >
                      <Text class="text-[11px] text-muted-foreground">{`← ${t("moveUp")}`}</Text>
                    </BaseButton>
                    <BaseButton
                      disabled={isLast()}
                      onPress={() => moveWorkflowStep(step().id, 1)}
                      class="flex-1 h-7 rounded-md border border-border bg-card px-2 items-center justify-center hover:bg-secondary/70 disabled:opacity-40"
                    >
                      <Text class="text-[11px] text-muted-foreground">{`→ ${t("moveDown")}`}</Text>
                    </BaseButton>
                  </View>
                  <View class="flex-row items-center gap-1.5">
                    <BaseButton
                      onPress={() =>
                        setWorkflowPreviewCheckpoint(isPinned() ? null : step().id)
                      }
                      class={`flex-1 h-7 rounded-md border px-2 items-center justify-center ${
                        isPinned()
                          ? "border-primary bg-primary"
                          : "border-border bg-card hover:bg-secondary/70"
                      }`}
                    >
                      <Text
                        class={`text-[11px] ${
                          isPinned() ? "text-primary-foreground font-medium" : "text-muted-foreground"
                        }`}
                      >
                        {t("previewUpToHere")}
                      </Text>
                    </BaseButton>
                    <BaseButton
                      disabled={wf().steps.length <= 1}
                      onPress={() => removeWorkflowStep(step().id)}
                      class="h-7 rounded-md border border-border bg-card px-2.5 items-center justify-center hover:bg-destructive/15 disabled:opacity-40"
                    >
                      <Text class="text-[11px] text-destructive">{t("deleteModel")}</Text>
                    </BaseButton>
                  </View>
                </View>
              </View>
            );
          }}
        </If>
      </Scroll>

      {/* Pinned Workflow Footer */}
      <View class="border-t border-sidebar-border/65 px-3.5 py-3 gap-2">
        <View class="flex-row items-center justify-between gap-2">
          <Text class="text-[11px] text-muted-foreground">{t("estOutput")}</Text>
          <Text
            class="truncate font-mono text-[11px] font-semibold text-foreground"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {workflowEstimatedSummary()}
          </Text>
        </View>

        <View class="flex-row items-center justify-between gap-2">
          <Text class="text-[10.5px] text-muted-foreground">{t("conflictPolicy")}</Text>
          <Text class="text-[10.5px] text-muted-foreground">
            {exportConflictPolicy() === "overwrite"
              ? t("conflictOverwrite")
              : exportConflictPolicy() === "skip"
                ? t("conflictSkip")
                : t("conflictIncrement")}
          </Text>
        </View>

        <If when={workflowRunBusy()}>
          <ProgressBar
            label={t("exporting")}
            value={workflowRunProgress()}
            caption={`${Math.round(workflowRunProgress())}%`}
          />
        </If>

        <View class="h-9 flex-row items-center overflow-hidden rounded-[9px] bg-primary shadow-sm">
          <BaseButton
            testID="wf-run-btn"
            disabled={!item() || workflowRunBusy()}
            accessibilityLabel={t("runWorkflow")}
            onPress={() => void runWorkflowQueue(false)}
            class={`relative flex-1 h-9 flex-row items-center justify-center px-3 hover:opacity-90 disabled:opacity-50 ${motion.colorFade}`}
          >
            <View
              class={`flex-row items-center gap-1.5 ${
                workflowRunBusy() ? "opacity-0" : "opacity-100"
              }`}
            >
              <Icon name="export" size={14} tone="primary-foreground" />
              <Text class="text-sm font-semibold text-primary-foreground whitespace-nowrap">
                {t("runWorkflow")}
              </Text>
            </View>
            <If when={workflowRunBusy()}>
              <View class="absolute inset-0 items-center justify-center pointer-events-none">
                <Spinner size={14} tone="primary-foreground" />
              </View>
            </If>
          </BaseButton>

          <View class="h-4.5 w-px bg-primary-foreground/20" />
          <MenuButton
            testID="wf-run-menu-btn"
            disabled={!item() || workflowRunBusy()}
            accessibilityLabel={t("exportOptions")}
            items={runMenuItems()}
            onSelect={({ id }) => {
              if (id === "one") void runWorkflowQueue(false);
              else if (id === "all") void runWorkflowQueue(true);
              else if (id === "copy") void copyCurrentResultToClipboard();
              else if (id === "json") openWorkflowJsonModal();
            }}
            class="h-9 w-8.5 items-center justify-center hover:opacity-90 disabled:opacity-50"
          >
            <Icon name="chevron-down" size={13} tone="primary-foreground" />
          </MenuButton>
        </View>
      </View>
    </View>
  );
}
