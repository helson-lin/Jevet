import { Scroll, Shader, signal, Text, View } from "nsh";
import { Button as BaseButton, MenuButton, type MenuButtonItem, Slider as BaseSlider } from "nsh/base";
import { PROVIDER_NAMES } from "../executionProvider";
import { uriToLocalPath } from "../fileUri";
import { headingTracking, t } from "../i18n";
import {
  addFiles,
  appBooting,
  currentItem,
  focusMode,
  formatBytes,
  holdOriginal,
  modelMetaFor,
  pasteFromClipboard,
  previewMode,
  settings,
  splitPos,
  zoomLevel,
} from "../store/appStore";
import {
  activeWorkflow,
  addWorkflowStep,
  createCustomWorkflow,
  currentWorkflowOutputs,
  selectWorkflow,
  setWorkflowPreviewCheckpoint,
  STEP_META,
  workflowChangesGeometry,
  workflowDisplayName,
  workflowExpandedStepId,
  workflowPreviewBusy,
  workflowPreviewUpTo,
  type WorkflowStepType,
  workflows,
} from "../store/workflowStore";
import {
  Button,
  CHECKERBOARD_DARK_WGSL,
  CHECKERBOARD_LIGHT_WGSL,
  DitherOrb,
  easeLayout,
  Icon,
  motion,
  Spinner,
  StableImage,
  tip,
} from "../ui";

/**
 * Unified Workflow Studio View:
 * - Compact Top Workflow Tabs + Visual Connected Pipeline Ribbon (always visible, zero view switching)
 * - Full-Stage Darkroom Dropzone (when empty) & Full-Size Interactive Preview (Curtain / Side-by-Side / Multi-Spec Grid + Zoom)
 */
export function WorkflowCanvas(props: { onPickFiles: () => void }) {
  const draggingFiles = signal(false);
  const gridShaderFailed = signal(false);
  const stageWidth = signal(720);

  const wf = () => activeWorkflow();
  const cur = () => currentItem();
  const outputs = () => currentWorkflowOutputs();

  const checkerShader = () =>
    settings().appearance === "light" ? CHECKERBOARD_LIGHT_WGSL : CHECKERBOARD_DARK_WGSL;

  const addStepItems = (): MenuButtonItem[] => [
    { id: "cutout", label: t("wfStepCutout") },
    { id: "frame", label: t("wfStepFrame") },
    { id: "resize", label: t("wfStepResize") },
    { id: "compress", label: t("wfStepCompress") },
    { id: "multi", label: t("wfStepMulti") },
  ];

  const telemetryInfo = () => {
    const outs = outputs();
    if (outs.length === 0) return null;
    if (outs.length > 1) {
      return { text: `${outs.length} ${t("specsCountSuffix")}`, delta: "" };
    }
    const o = outs[0];
    const orig = cur()?.info?.byteSize ?? 0;
    const delta = orig > 0 ? Math.round(((o.outBytes - orig) / orig) * 100) : 0;
    return {
      text: `${o.outW}×${o.outH} · ${o.format.toUpperCase()} · ${formatBytes(o.outBytes)}`,
      delta: delta < 0 ? `${delta}%` : "",
    };
  };

  const hasWfImg = () => outputs().length > 0 && workflowPreviewUpTo() !== "orig";
  const isWfMulti = () =>
    outputs().length > 1 &&
    previewMode() !== "source" &&
    workflowPreviewUpTo() !== "orig" &&
    !holdOriginal();
  const isWfSideBySide = () =>
    outputs().length === 1 &&
    workflowPreviewUpTo() !== "orig" &&
    workflowChangesGeometry(wf(), workflowPreviewUpTo()) &&
    previewMode() === "compare" &&
    !holdOriginal();
  const showWfCurtain = () =>
    outputs().length === 1 &&
    workflowPreviewUpTo() !== "orig" &&
    !workflowChangesGeometry(wf(), workflowPreviewUpTo()) &&
    previewMode() === "compare" &&
    !holdOriginal();
  const showWfResultOnly = () =>
    outputs().length === 1 &&
    workflowPreviewUpTo() !== "orig" &&
    previewMode() === "result" &&
    !holdOriginal();

  const zoomText = () =>
    zoomLevel() === 100
      ? t("fit")
      : `${(zoomLevel() / 100).toFixed(2).replace(/\.?0+$/, "")}×`;

  const setZoom = (next: number) => {
    zoomLevel.set(Math.max(25, Math.min(300, next)));
  };

  return (
    <View
      testID="stage-card"
      onFileDragEnter={() => draggingFiles.set(true)}
      onFileDragLeave={() => draggingFiles.set(false)}
      onFileDrop={(e) => {
        draggingFiles.set(false);
        const paths = e.uris.map(uriToLocalPath).filter((p) => p.length > 0);
        if (paths.length > 0) void addFiles(paths);
      }}
      class={`flex-1 min-h-0 overflow-hidden rounded-2xl relative border ${
        cur() ? "border-border bg-surface-inset" : "border-dashed border-border bg-surface-inset"
      }`}
    >
      {/* Top Bar 1: Quick Workflow Recipe Switcher + Live Telemetry */}
      <View class="h-10 flex-row items-center justify-between gap-2 border-b border-border/50 bg-background/92 px-3 z-10 shrink-0">
        <Scroll horizontal class="flex-1 min-w-0">
          <View class="h-10 flex-row items-center gap-1.5 pr-2">
            <Each of={workflows()} key={(w) => w.id}>
              {(item) => {
                const isActive = () => wf().id === item().id;
                const enabledSteps = () => item().steps.filter((s) => s.enabled);
                return (
                  <BaseButton
                    testID={`wf-tab-${item().id}`}
                    onPress={() => selectWorkflow(item().id)}
                    class={`h-7 flex-row items-center gap-1.5 rounded-lg border px-2.5 ${motion.colorFade} ${
                      isActive()
                        ? "border-primary/40 bg-accent"
                        : "border-transparent hover:bg-secondary/70"
                    }`}
                  >
                    <View class="flex-row items-center gap-0.5">
                      <Each of={enabledSteps()} key={(s) => s.id}>
                        {(s) => (
                          <View
                            class="size-1.5 rounded-full"
                            style={{ backgroundColor: STEP_META[s().type].color }}
                          />
                        )}
                      </Each>
                    </View>
                    <Text
                      class={`text-xs whitespace-nowrap ${
                        isActive()
                          ? "font-semibold text-accent-foreground"
                          : "font-normal text-muted-foreground"
                      }`}
                    >
                      {workflowDisplayName(item())}
                    </Text>
                  </BaseButton>
                );
              }}
            </Each>
            <BaseButton
              testID="wf-canvas-new-btn"
              tooltip={tip(t("newWorkflow"), "bottom")}
              accessibilityLabel={t("newWorkflow")}
              onPress={createCustomWorkflow}
              class={`size-7 items-center justify-center rounded-lg border border-dashed border-input hover:bg-secondary/70 ${motion.colorFade}`}
            >
              <Icon name="plus" size={13} tone="muted" />
            </BaseButton>
          </View>
        </Scroll>

        <If when={telemetryInfo()}>
          {(tel) => (
            <View
              testID="workflow-telemetry-hud"
              class="flex-row items-center gap-1.5 rounded-md border border-border/60 bg-card/80 px-2 py-0.5 shrink-0"
            >
              <Text
                class="font-mono text-[11px] text-muted-foreground whitespace-nowrap"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {tel().text}
              </Text>
              <If when={tel().delta}>
                <Text class="font-mono text-[11px] font-semibold text-success whitespace-nowrap">
                  {tel().delta}
                </Text>
              </If>
            </View>
          )}
        </If>
      </View>

      {/* Top Bar 2: Compact Connected Visual Pipeline Ribbon */}
      <View
        testID="workflow-checkpoint-hud"
        class="h-11.5 border-b border-border/60 bg-sidebar/90 px-3 justify-center z-10 shrink-0"
      >
        <Scroll horizontal class="w-full">
          <View
            testID="workflow-flow-graph"
            class="h-11.5 flex-row items-center gap-1 pr-2"
          >
            {/* Input / Original Source Pill */}
            <BaseButton
              testID="wf-cp-orig"
              onPress={() => setWorkflowPreviewCheckpoint("orig")}
              class={`h-7.5 flex-row items-center gap-1.5 rounded-lg border px-2.5 shrink-0 ${motion.colorFade} ${
                workflowPreviewUpTo() === "orig"
                  ? "border-primary bg-primary"
                  : "border-border/80 bg-card hover:bg-secondary/70"
              }`}
            >
              <Icon
                name="image"
                size={12}
                tone={workflowPreviewUpTo() === "orig" ? "primary-foreground" : "muted"}
              />
              <Text
                class={`text-[11.5px] font-medium whitespace-nowrap ${
                  workflowPreviewUpTo() === "orig" ? "text-primary-foreground" : "text-foreground"
                }`}
              >
                {t("source")}
              </Text>
            </BaseButton>

            {/* Step Nodes Chain */}
            <Each of={wf().steps} key={(s) => s.id}>
              {(step, idx) => {
                const meta = () => STEP_META[step().type];
                const isSelected = () => workflowExpandedStepId() === step().id;
                const isLast = () => idx() === wf().steps.length - 1;
                const isPinned = () => workflowPreviewUpTo() === step().id;
                const isCheckpointActive = () =>
                  isPinned() || (workflowPreviewUpTo() === null && isLast());

                return (
                  <View class="flex-row items-center gap-1 shrink-0">
                    <Icon name="chevron-right" size={12} tone="muted" />

                    <View
                      testID={`wf-step-card-${step().id}`}
                      class={`h-7.5 flex-row items-center rounded-lg border pl-1.5 pr-1 gap-1.5 ${motion.colorFade} ${
                        isSelected()
                          ? "border-primary bg-accent/80"
                          : "border-border/80 bg-card hover:border-ring/60"
                      } ${step().enabled ? "opacity-100" : "opacity-45"}`}
                    >
                      <BaseButton
                        onPress={() => {
                          workflowExpandedStepId.set(step().id);
                          if (workflowPreviewUpTo() === "orig") {
                            setWorkflowPreviewCheckpoint(null);
                          }
                        }}
                        class="h-full flex-row items-center gap-1.5"
                      >
                        <View
                          class="size-4.5 items-center justify-center rounded-[4px] shrink-0"
                          style={{ backgroundColor: meta().color }}
                        >
                          <Text class="font-mono text-[10px] font-bold text-white">
                            {String(idx() + 1)}
                          </Text>
                        </View>
                        <Text class="text-[11.5px] font-medium text-foreground whitespace-nowrap">
                          {t(meta().labelKey)}
                        </Text>
                      </BaseButton>

                      {/* Pin Preview Up-To-Here Button */}
                      <BaseButton
                        testID={`wf-pin-${step().id}`}
                        tooltip={tip(t("previewUpToHere"), "bottom")}
                        accessibilityLabel={t("previewUpToHere")}
                        onPress={() => {
                          workflowExpandedStepId.set(step().id);
                          setWorkflowPreviewCheckpoint(isPinned() ? null : step().id);
                        }}
                        class={`size-5.5 items-center justify-center rounded-md ${motion.colorFade} ${
                          isPinned()
                            ? "bg-primary"
                            : isCheckpointActive()
                              ? "bg-secondary/90 hover:bg-secondary"
                              : "hover:bg-secondary/70"
                        }`}
                      >
                        <Icon
                          name="focus"
                          size={11}
                          tone={isPinned() ? "primary-foreground" : "muted"}
                        />
                      </BaseButton>
                    </View>
                  </View>
                );
              }}
            </Each>

            {/* Add Step Trigger */}
            <View class="flex-row items-center gap-1 shrink-0">
              <Icon name="chevron-right" size={12} tone="muted" />
              <MenuButton
                testID="wf-add-step-btn"
                accessibilityLabel={t("addStep")}
                items={addStepItems()}
                onSelect={({ id }) => addWorkflowStep(id as WorkflowStepType)}
                class={`h-7.5 flex-row items-center gap-1 rounded-lg border border-dashed border-input bg-card/85 px-2.5 hover:bg-secondary ${motion.colorFade}`}
              >
                <Icon name="plus" size={12} tone="muted" />
                <Text class="text-[11.5px] font-medium text-muted-foreground whitespace-nowrap">
                  {t("addStep")}
                </Text>
              </MenuButton>
            </View>
          </View>
        </Scroll>
      </View>

      {/* Main Center Stage: Full-Size Darkroom Dropzone OR Live Interactive Preview */}
      <View
        onLayout={({ bounds }) => {
          if (bounds.size.width > 0) stageWidth.set(bounds.size.width);
        }}
        class="flex-1 min-h-0 relative overflow-hidden"
      >
        {/* Persistent 10px Studio Canvas Checkerboard */}
        <If when={!gridShaderFailed()}>
          <Shader
            source={checkerShader()}
            paused
            onError={() => gridShaderFailed.set(true)}
            class="absolute inset-0 pointer-events-none"
          />
        </If>

        {/* Full-Stage Drag Highlight Overlay */}
        <If when={draggingFiles()}>
          <View class="absolute inset-0 z-20 border-2 border-dashed border-primary bg-accent/35 pointer-events-none" />
        </If>

        <If
          when={cur()}
          else={
            /* Full-Size Effortless Dropzone matching single-tool Stage */
            <View class="flex-1 items-center justify-center gap-3 p-6">
              <View class="size-12 items-center justify-center rounded-2xl border border-border bg-card">
                <Icon name="image" size={24} tone={draggingFiles() ? "primary" : "muted"} />
              </View>
              <View class="items-center gap-1.5">
                <Text class={`text-lg font-semibold text-foreground ${headingTracking()}`}>
                  {t("drop")}
                </Text>
                <Text class="text-xs tracking-wide text-muted-foreground">
                  PNG · JPEG · WebP · HEIC · GIF · BMP
                </Text>
              </View>
              <View class="flex-row items-center gap-2">
                <Button
                  label={t("choose")}
                  variant="primary"
                  onPress={props.onPickFiles}
                  class="h-9.5 px-5"
                />
                <Button
                  label={t("pasteImage")}
                  variant="secondary"
                  icon="clipboard"
                  onPress={() => void pasteFromClipboard()}
                  class="h-9.5 px-3.5"
                />
              </View>
              <Text class="text-xs text-muted-foreground">{t("local")}</Text>
              <View class="h-7 items-center justify-center">
                <If when={appBooting()}>
                  <View class="flex-row items-center gap-2 rounded-full border border-border bg-card px-3 py-1">
                    <Spinner size={12} tone="primary" />
                    <Text class="text-xs text-muted-foreground">{t("bootingEngine")}</Text>
                  </View>
                </If>
              </View>
            </View>
          }
        >
          {(item) => {
            const scale = () => zoomLevel() / 100;
            const splitPx = () => Math.round((stageWidth() * splitPos()) / 100);
            const rightSrc = () =>
              (showWfCurtain() || showWfResultOnly()) && hasWfImg()
                ? outputs()[0].path
                : item().inputPath;

            return (
              <View class="flex-1 relative items-center justify-center overflow-hidden">
                {/* 1. Multi-Spec Fan-Out Grid (1-to-N Outputs) */}
                <If
                  when={isWfMulti()}
                  else={
                    /* 2. Dual Artboard Side-by-Side (when Trim/Canvas/Resize changes geometry) */
                    <If
                      when={isWfSideBySide()}
                      else={
                        /* 3. Single Image OR Interactive Curtain Compare */
                        <View class="absolute inset-0">
                          <View class="absolute inset-0 items-center justify-center p-4 pb-14">
                            <StableImage
                              src={rightSrc()}
                              class="size-full object-contain"
                              style={{ transform: [{ scale: scale() }] }}
                            />
                          </View>

                          {/* Left Clipped Original Layer in Curtain Compare */}
                          <If when={showWfCurtain()}>
                            <View
                              class="absolute left-0 top-0 bottom-0 overflow-hidden bg-surface-inset"
                              style={{ width: splitPx() }}
                            >
                              <If when={!gridShaderFailed()}>
                                <Shader
                                  source={checkerShader()}
                                  paused
                                  onError={() => gridShaderFailed.set(true)}
                                  class="absolute inset-0 pointer-events-none"
                                />
                              </If>
                              <View
                                class="h-full items-center justify-center p-4 pb-14"
                                style={{ width: stageWidth() }}
                              >
                                <StableImage
                                  src={item().inputPath}
                                  class="size-full object-contain"
                                  style={{ transform: [{ scale: scale() }] }}
                                />
                              </View>
                            </View>
                          </If>
                        </View>
                      }
                    >
                      <View class="flex-1 w-full flex-row gap-3 p-4 pb-16">
                        <View class="flex-1 min-w-0 rounded-xl border border-border bg-card/30 overflow-hidden relative items-center justify-center p-3">
                          <StableImage
                            src={item().inputPath}
                            class="size-full object-contain"
                            style={{ transform: [{ scale: scale() }] }}
                          />
                          <View class="absolute top-2.5 left-2.5 rounded-md bg-black/55 px-2 py-0.5">
                            <Text class="text-[11px] font-medium text-white">{t("source")}</Text>
                          </View>
                        </View>
                        <View class="flex-1 min-w-0 rounded-xl border border-border overflow-hidden relative items-center justify-center p-3">
                          <StableImage
                            src={outputs()[0]?.path ?? item().inputPath}
                            class="size-full object-contain"
                            style={{ transform: [{ scale: scale() }] }}
                          />
                          <View class="absolute top-2.5 right-2.5 rounded-md bg-black/55 px-2 py-0.5">
                            <Text class="text-[11px] font-medium text-white">{t("result")}</Text>
                          </View>
                        </View>
                      </View>
                    </If>
                  }
                >
                  <View
                    testID="workflow-multi-grid"
                    class="flex-1 w-full flex-row items-center justify-center gap-3 p-5 pb-16"
                  >
                    <Each of={outputs()} key="index">
                      {(o) => (
                        <View class="flex-1 max-w-60 rounded-xl border border-border bg-card p-2.5 gap-2 shadow-md">
                          <View class="h-52 w-full overflow-hidden rounded-lg border border-border bg-surface-inset items-center justify-center p-2">
                            <StableImage src={o().path} class="size-full object-contain" />
                          </View>
                          <View class="gap-0.5">
                            <Text class="truncate text-xs font-semibold text-foreground">
                              {o().label}
                            </Text>
                            <Text
                              class="truncate font-mono text-[10.5px] text-muted-foreground"
                              style={{ fontVariant: ["tabular-nums"] }}
                            >
                              {`${o().outW}×${o().outH} · ${o().format.toUpperCase()} · ${formatBytes(o().outBytes)}`}
                            </Text>
                          </View>
                        </View>
                      )}
                    </Each>
                  </View>
                </If>

                {/* Interactive Curtain Compare Divider & Slider */}
                <If when={showWfCurtain() && !workflowPreviewBusy()}>
                  <View
                    class="absolute top-0 bottom-0 w-10 items-center justify-center pointer-events-none"
                    style={{ left: Math.max(0, splitPx() - 20) }}
                  >
                    <View class="absolute top-0 bottom-0 w-0.5 bg-white shadow-sm" />
                    <View class="size-9 items-center justify-center rounded-full bg-white shadow-md">
                      <Icon name="drag" size={18} tone="dark-ink" />
                    </View>
                  </View>

                  <BaseSlider
                    value={splitPos()}
                    min={4}
                    max={96}
                    step={1}
                    accessibilityLabel={t("compare")}
                    onChange={({ value }) => {
                      if (typeof value === "number") splitPos.set(value);
                    }}
                    class="absolute inset-x-0 top-0 bottom-14 opacity-0"
                    trackClass="flex-1"
                    indicatorClass="flex-1"
                    rangeClass="flex-1"
                    thumbClass="size-10"
                  />

                  <View
                    class="absolute top-3.5 left-3.5 rounded-md bg-black/55 px-2.5 py-1"
                    style={{ backdropFilter: "blur(12px)" }}
                  >
                    <Text class="text-xs font-medium text-white">{t("source")}</Text>
                  </View>
                  <View
                    class="absolute top-3.5 right-3.5 rounded-md bg-black/55 px-2.5 py-1"
                    style={{ backdropFilter: "blur(12px)" }}
                  >
                    <Text class="text-xs font-medium text-white">{t("after")}</Text>
                  </View>
                </If>

                {/* Hold-Space Original Indicator */}
                <If when={holdOriginal()}>
                  <View
                    class="absolute top-3.5 right-3.5 rounded-md bg-black/70 px-2.5 py-1"
                    style={{ backdropFilter: "blur(12px)" }}
                  >
                    <Text class="text-xs font-medium text-white">{t("source")}</Text>
                  </View>
                </If>

                {/* First-Time AI Cutout Processing Capsule (never overlaps top pipeline ribbon!) */}
                <If when={workflowPreviewBusy()}>
                  <View class="absolute top-3 inset-x-0 items-center pointer-events-none z-15">
                    <View
                      class="h-8.5 flex-row items-center gap-2 rounded-full border border-white/15 bg-black/62 px-3.5 shadow-lg"
                      style={{ backdropFilter: "blur(18px)" }}
                    >
                      <DitherOrb size={18} />
                      <Text class="text-xs font-medium text-white whitespace-nowrap">
                        {t("cuttingBgTitle")}
                      </Text>
                      <View class="h-3 w-px bg-white/20" />
                      <Text
                        class="text-[11px] text-white/75 whitespace-nowrap"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        {`${modelMetaFor(settings().selectedModel).name} · ${PROVIDER_NAMES[settings().ep]}`}
                      </Text>
                    </View>
                  </View>
                </If>

                {/* Floating Zoom HUD Pill */}
                <View
                  class="absolute bottom-3.5 flex-row items-center rounded-xl border border-white/12 bg-black/68 px-1.5 py-1 shadow-md"
                  style={{ backdropFilter: "blur(14px)" }}
                >
                  <BaseButton
                    disabled={zoomLevel() <= 25}
                    accessibilityLabel={t("smaller")}
                    onPress={() => setZoom(zoomLevel() - 25)}
                    class="size-7 items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-45"
                  >
                    <Icon name="minus" size={14} tone="white" />
                  </BaseButton>
                  <BaseButton
                    accessibilityLabel={t("actual")}
                    onPress={() => setZoom(100)}
                    class="h-7 w-18 items-center justify-center rounded-lg px-2 hover:bg-white/15"
                  >
                    <Text
                      class="text-xs font-medium text-white whitespace-nowrap"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {zoomText()}
                    </Text>
                  </BaseButton>
                  <BaseButton
                    disabled={zoomLevel() >= 300}
                    accessibilityLabel={t("bigger")}
                    onPress={() => setZoom(zoomLevel() + 25)}
                    class="size-7 items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-45"
                  >
                    <Icon name="plus" size={14} tone="white" />
                  </BaseButton>
                  <View class="mx-1 h-3.5 w-px bg-white/25" />
                  <BaseButton
                    accessibilityLabel={focusMode() ? t("exitFocus") : t("focus")}
                    onPress={() => {
                      easeLayout(200);
                      focusMode.set(!focusMode());
                    }}
                    class={`size-7 items-center justify-center rounded-lg hover:bg-white/15 ${motion.colorFade}`}
                  >
                    <Icon name="focus" size={14} tone="white" />
                  </BaseButton>
                </View>
              </View>
            );
          }}
        </If>
      </View>
    </View>
  );
}
