import { Image, Shader, ShaderEffect, ShaderTransition, signal, Text, View } from "nsh";
import { Button as BaseButton, Slider as BaseSlider } from "nsh/base";
import { PROVIDER_NAMES } from "../executionProvider";
import { uriToLocalPath } from "../fileUri";
import { headingTracking, t } from "../i18n";
import {
  activeTool,
  addFiles,
  appBooting,
  compressMode,
  compressPreviewBusy,
  computeResizeForItem,
  currentBgHex,
  currentItem,
  cutoutCanvasPreset,
  cutoutHasFraming,
  cutoutShowSafeGuide,
  focusMode,
  formatBytes,
  generateCutoutPreview,
  holdOriginal,
  lockAspect,
  maskOnlyPreview,
  modelMetaFor,
  pasteFromClipboard,
  previewBusy,
  previewMode,
  resetResizeToOriginal,
  resizeAxis,
  resizeCustomized,
  resizeFit,
  resizeMode,
  resizeOverLimit,
  resizePercent,
  resizeWidth,
  settings,
  splitPos,
  workspaceMode,
  zoomLevel,
} from "../store/appStore";
import {
  activeWorkflow,
  currentWorkflowOutputs,
  setWorkflowPreviewCheckpoint,
  STEP_META,
  workflowChangesGeometry,
  workflowPreviewBusy,
  workflowPreviewUpTo,
} from "../store/workflowStore";
import {
  Button,
  CHECKERBOARD_DARK_WGSL,
  CHECKERBOARD_LIGHT_WGSL,
  CUTOUT_REVEAL_WGSL,
  CUTOUT_SCAN_WGSL,
  DitherOrb,
  easeLayout,
  Icon,
  motion,
  Spinner,
  StableImage,
  tip,
} from "../ui";

export function Stage(props: { onPickFiles: () => void }) {
  const draggingFiles = signal(false);
  const gridShaderFailed = signal(false);
  const stageWidth = signal(720);
  const stageHeight = signal(520);
  let lastRevealItemId = "";

  const item = () => currentItem();
  const isWorkflow = () => workspaceMode() === "workflow" && !!item();
  const isCutout = () => workspaceMode() === "tool" && activeTool() === "cut" && !!item();
  const isCompress = () => workspaceMode() === "tool" && activeTool() === "compress" && !!item();
  const hasCutoutImg = () => !!item()?.previewCutoutPath;
  const hasCompressImg = () => !!item()?.compressPreviewPath;
  const wfOutputs = () => (isWorkflow() ? currentWorkflowOutputs() : []);
  const hasWfImg = () => wfOutputs().length > 0 && workflowPreviewUpTo() !== "orig";
  const isWfMulti = () =>
    isWorkflow() && wfOutputs().length > 1 && previewMode() !== "source" && workflowPreviewUpTo() !== "orig" && !holdOriginal();
  const isWfSideBySide = () =>
    isWorkflow() &&
    wfOutputs().length === 1 &&
    workflowPreviewUpTo() !== "orig" &&
    workflowChangesGeometry(activeWorkflow(), workflowPreviewUpTo()) &&
    previewMode() === "compare" &&
    !holdOriginal();
  const showWfCurtain = () =>
    isWorkflow() &&
    wfOutputs().length === 1 &&
    workflowPreviewUpTo() !== "orig" &&
    !workflowChangesGeometry(activeWorkflow(), workflowPreviewUpTo()) &&
    previewMode() === "compare" &&
    !holdOriginal();
  const showWfResultOnly = () =>
    isWorkflow() && wfOutputs().length === 1 && workflowPreviewUpTo() !== "orig" && previewMode() === "result" && !holdOriginal();

  const isSideBySideCutout = () =>
    isCutout() &&
    hasCutoutImg() &&
    cutoutHasFraming() &&
    previewMode() === "compare" &&
    !holdOriginal();

  const showCutoutCurtain = () =>
    isCutout() &&
    hasCutoutImg() &&
    !cutoutHasFraming() &&
    previewMode() === "compare" &&
    !holdOriginal();

  const showCompressCurtain = () =>
    isCompress() && hasCompressImg() && previewMode() === "compare" && !holdOriginal();

  const showCurtain = () => showCutoutCurtain() || showCompressCurtain() || showWfCurtain();

  const showCutoutResultOnly = () =>
    isCutout() && hasCutoutImg() && previewMode() === "result" && !holdOriginal();

  const showCompressResultOnly = () =>
    isCompress() && hasCompressImg() && previewMode() === "result" && !holdOriginal();

  const checkerShader = () =>
    settings().appearance === "light" ? CHECKERBOARD_LIGHT_WGSL : CHECKERBOARD_DARK_WGSL;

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
      onLayout={({ bounds }) => {
        if (bounds.size.width > 0) stageWidth.set(bounds.size.width);
        if (bounds.size.height > 0) stageHeight.set(bounds.size.height);
      }}
      class={`flex-1 min-h-0 overflow-hidden rounded-2xl relative border ${
        item()
          ? "border-border bg-surface-inset"
          : "border-dashed border-border bg-surface-inset"
      }`}
    >
      {/* Persistent Studio Canvas Grid Background */}
      <If when={!gridShaderFailed()}>
        <Shader
          source={checkerShader()}
          paused
          onError={() => gridShaderFailed.set(true)}
          class="absolute inset-0 pointer-events-none"
        />
      </If>

      {/* Non-shifting drag highlight overlay */}
      <If when={draggingFiles()}>
        <View class="absolute inset-0 z-10 rounded-2xl border-2 border-dashed border-primary bg-accent/35 pointer-events-none" />
      </If>

      <If
        when={item()}
        else={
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
        {(cur) => {
          const scale = () => zoomLevel() / 100;
          const bgHex = () => currentBgHex();
          const splitPx = () => Math.round((stageWidth() * splitPos()) / 100);
          const scanning = () => (isCutout() && previewBusy()) || (isWorkflow() && workflowPreviewBusy());

          const resizeComp = () => computeResizeForItem(cur());

          const resizeVisual = () => {
            const c = cur();
            const ow = c.info?.width;
            const oh = c.info?.height;
            if (
              activeTool() !== "resize" ||
              !resizeCustomized() ||
              holdOriginal() ||
              !ow ||
              !oh ||
              resizeMode() !== "pixels" ||
              lockAspect()
            ) {
              return null;
            }
            const comp = resizeComp();
            const availW = Math.max(100, stageWidth() - 32);
            const availH = Math.max(100, stageHeight() - 72);
            const origAspect = ow / oh;
            let drawW = availW;
            let drawH = drawW / origAspect;
            if (drawH > availH) {
              drawH = availH;
              drawW = drawH * origAspect;
            }

            const fit = resizeFit();
            if (fit === "cover") {
              const targetAspect = comp.w / Math.max(1, comp.h);
              let cropW = drawW;
              let cropH = cropW / targetAspect;
              if (cropH > drawH) {
                cropH = drawH;
                cropW = cropH * targetAspect;
              }
              return {
                kind: "cover" as const,
                drawW: Math.round(drawW),
                drawH: Math.round(drawH),
                cropW: Math.round(cropW),
                cropH: Math.round(cropH),
                padX: Math.max(0, Math.round((drawW - cropW) / 2)),
                padY: Math.max(0, Math.round((drawH - cropH) / 2)),
              };
            }
            if (fit === "fill") {
              const targetAspect = comp.w / Math.max(1, comp.h);
              let fillW = availW;
              let fillH = fillW / targetAspect;
              if (fillH > availH) {
                fillH = availH;
                fillW = fillH * targetAspect;
              }
              return {
                kind: "fill" as const,
                fillW: Math.round(fillW),
                fillH: Math.round(fillH),
              };
            }
            const boxAspect = comp.reqW / Math.max(1, comp.reqH);
            let boxW = drawW;
            let boxH = boxW / boxAspect;
            if (boxH < drawH) {
              boxH = drawH;
              boxW = boxH * boxAspect;
            }
            const fitScale = Math.min(1, availW / boxW, availH / boxH);
            return {
              kind: "contain" as const,
              boxW: Math.round(boxW * fitScale),
              boxH: Math.round(boxH * fitScale),
              imgW: Math.round(drawW * fitScale),
              imgH: Math.round(drawH * fitScale),
            };
          };

          const resizeHud = () => {
            if (activeTool() !== "resize") return null;
            const c = cur();
            const ow = c.info?.width;
            const oh = c.info?.height;
            if (!ow || !oh) return null;
            const overLimit = resizeOverLimit();
            const comp = resizeComp();
            const changed = comp.w !== ow || comp.h !== oh;
            if (!overLimit && !resizeCustomized()) return null;
            if (!overLimit && !changed && lockAspect() && !comp.keptOriginal) return null;

            const aspectDistort =
              resizeMode() === "pixels" &&
              !lockAspect() &&
              resizeFit() === "fill" &&
              Math.abs(comp.w / Math.max(1, comp.h) / (ow / oh) - 1) > 0.05;

            let tag = "";
            let tone: "normal" | "warn" | "kept" = "normal";
            if (overLimit) {
              tag = t("limitInline");
              tone = "warn";
            } else if (comp.keptOriginal) {
              tag = t("keptTag");
              tone = "kept";
            } else if (comp.upscaled) {
              const pctNow = Math.round(Math.max(comp.w / ow, comp.h / oh) * 100);
              tag = `↑ ${pctNow}% · ${t("upscaleTag")}`;
              tone = "warn";
            } else if (resizeMode() === "percent") {
              tag = `${resizePercent()}%`;
            } else if (!lockAspect()) {
              tag =
                resizeFit() === "cover"
                  ? t("fitCoverShort")
                  : resizeFit() === "contain"
                    ? t("fitContainShort")
                    : t("fitFillShort");
              if (aspectDistort) tone = "warn";
            } else if (resizeAxis() === "max") {
              tag = `≤ ${resizeWidth()} px`;
            } else {
              tag = `${Math.max(1, Math.round((comp.w / ow) * 100))}%`;
            }

            return {
              orig: `${ow} × ${oh}`,
              target: `${comp.w} × ${comp.h} px`,
              tag,
              tone,
            };
          };

          const compressHud = () => {
            if (!isCompress()) return null;
            const c = cur();
            const orig = c.info?.byteSize ?? 0;
            const est = c.compressPreviewResult;
            if (!est || orig <= 0) return null;
            const delta = Math.round(((est.outBytes - orig) / orig) * 100);
            return {
              orig: formatBytes(orig),
              out: formatBytes(est.outBytes),
              delta: delta <= 0 ? `${delta}%` : `+${delta}%`,
              isSavings: delta <= 0,
              q: est.usedQuality > 0 ? `Q${est.usedQuality}` : "",
              budget: compressMode() === "budget",
              hitBudget: est.hitBudget,
            };
          };

          const revealValue = () => {
            const c = cur();
            return isCutout() && c.previewCutoutPath
              ? `cutout:${c.id}:${c.maskKey}`
              : `source:${c.id}`;
          };
          const revealSource = () => {
            const c = cur();
            const sameItem = lastRevealItemId === c.id;
            lastRevealItemId = c.id;
            return sameItem && isCutout() && !!c.previewCutoutPath
              ? CUTOUT_REVEAL_WGSL
              : undefined;
          };

          const rightImageSrc = () => {
            const c = cur();
            if ((showWfCurtain() || showWfResultOnly()) && hasWfImg()) {
              return wfOutputs()[0].path;
            }
            if ((showCutoutCurtain() || showCutoutResultOnly()) && c.previewCutoutPath) {
              return c.previewCutoutPath;
            }
            if ((showCompressCurtain() || showCompressResultOnly()) && c.compressPreviewPath) {
              return c.compressPreviewPath;
            }
            return c.inputPath;
          };

          const wfTelemetry = () => {
            if (!isWorkflow()) return null;
            const outs = wfOutputs();
            if (outs.length === 0) return null;
            if (outs.length > 1) {
              return { text: `${outs.length} ${t("specsCountSuffix")}`, delta: "" };
            }
            const o = outs[0];
            const orig = cur().info?.byteSize ?? 0;
            const delta = orig > 0 ? Math.round(((o.outBytes - orig) / orig) * 100) : 0;
            return {
              text: `${o.outW}×${o.outH} · ${o.format.toUpperCase()} · ${formatBytes(o.outBytes)}`,
              delta: delta < 0 ? `${delta}%` : "",
            };
          };

          return (
            <View class="flex-1 relative items-center justify-center overflow-hidden">
              {/* Multi-Spec Fan-Out Grid (1-to-N Workflow Output Preview) */}
              <If
                when={isWfMulti()}
                else={
                  <If
                    when={isSideBySideCutout() || isWfSideBySide()}
                    else={
                  <ShaderTransition
                    value={revealValue()}
                    duration={560}
                    source={revealSource()}
                    fallback="none"
                    class="absolute inset-0"
                  >
                    <ShaderEffect
                      source={scanning() ? CUTOUT_SCAN_WGSL : undefined}
                      class="absolute inset-0"
                    >
                      {/* Main Result / Source / Resize WYSIWYG Canvas */}
                      <View
                        class="absolute inset-0 items-center justify-center p-4 pb-14"
                        style={
                          isCutout() &&
                          (showCutoutCurtain() || showCutoutResultOnly()) &&
                          bgHex() &&
                          !maskOnlyPreview()
                            ? { backgroundColor: bgHex() }
                            : undefined
                        }
                      >
                        <If
                          when={resizeVisual()}
                          else={
                            <View class="size-full items-center justify-center relative">
                              <StableImage
                                src={rightImageSrc()}
                                class="size-full object-contain"
                                style={{ transform: [{ scale: scale() }] }}
                              />
                              {/* Optional 85% Safe Margin Guide for E-commerce Framing */}
                              <If
                                when={
                                  isCutout() &&
                                  cutoutShowSafeGuide() &&
                                  cutoutCanvasPreset() !== "original"
                                }
                              >
                                <View class="absolute inset-[7.5%] rounded-md border border-dashed border-primary/70 pointer-events-none" />
                              </If>
                            </View>
                          }
                        >
                          {(vis) => (
                            <View style={{ transform: [{ scale: scale() }] }}>
                              {/* Cover: Darkroom center-crop viewfinder overlay */}
                              <If when={vis().kind === "cover"}>
                                {() => {
                                  const v = vis() as {
                                    kind: "cover";
                                    drawW: number;
                                    drawH: number;
                                    cropW: number;
                                    cropH: number;
                                    padX: number;
                                    padY: number;
                                  };
                                  return (
                                    <View
                                      testID="resize-crop-preview"
                                      class="relative overflow-hidden rounded-[3px]"
                                      style={{ width: v.drawW, height: v.drawH }}
                                    >
                                      <Image
                                        src={cur().inputPath}
                                        class="size-full object-contain"
                                      />
                                      <View
                                        class="absolute top-0 left-0 right-0 bg-black/60 pointer-events-none"
                                        style={{ height: v.padY }}
                                      />
                                      <View
                                        class="absolute bottom-0 left-0 right-0 bg-black/60 pointer-events-none"
                                        style={{ height: v.padY }}
                                      />
                                      <View
                                        class="absolute left-0 bg-black/60 pointer-events-none"
                                        style={{ top: v.padY, bottom: v.padY, width: v.padX }}
                                      />
                                      <View
                                        class="absolute right-0 bg-black/60 pointer-events-none"
                                        style={{ top: v.padY, bottom: v.padY, width: v.padX }}
                                      />
                                      <View
                                        class="absolute border border-white/85 pointer-events-none"
                                        style={{
                                          left: v.padX,
                                          top: v.padY,
                                          width: v.cropW,
                                          height: v.cropH,
                                        }}
                                      >
                                        <View
                                          class="absolute left-0 right-0 h-px bg-white/15"
                                          style={{ top: Math.round(v.cropH / 3) }}
                                        />
                                        <View
                                          class="absolute left-0 right-0 h-px bg-white/15"
                                          style={{ top: Math.round((v.cropH * 2) / 3) }}
                                        />
                                        <View
                                          class="absolute top-0 bottom-0 w-px bg-white/15"
                                          style={{ left: Math.round(v.cropW / 3) }}
                                        />
                                        <View
                                          class="absolute top-0 bottom-0 w-px bg-white/15"
                                          style={{ left: Math.round((v.cropW * 2) / 3) }}
                                        />
                                        <View class="absolute -top-px -left-px h-0.5 w-2.5 bg-white" />
                                        <View class="absolute -top-px -left-px w-0.5 h-2.5 bg-white" />
                                        <View class="absolute -top-px -right-px h-0.5 w-2.5 bg-white" />
                                        <View class="absolute -top-px -right-px w-0.5 h-2.5 bg-white" />
                                        <View class="absolute -bottom-px -left-px h-0.5 w-2.5 bg-white" />
                                        <View class="absolute -bottom-px -left-px w-0.5 h-2.5 bg-white" />
                                        <View class="absolute -bottom-px -right-px h-0.5 w-2.5 bg-white" />
                                        <View class="absolute -bottom-px -right-px w-0.5 h-2.5 bg-white" />
                                      </View>
                                    </View>
                                  );
                                }}
                              </If>

                              {/* Fill: Real-time aspect stretch preview */}
                              <If when={vis().kind === "fill"}>
                                {() => {
                                  const v = vis() as {
                                    kind: "fill";
                                    fillW: number;
                                    fillH: number;
                                  };
                                  return (
                                    <View
                                      testID="resize-fill-preview"
                                      class="overflow-hidden rounded-[3px]"
                                      style={{ width: v.fillW, height: v.fillH }}
                                    >
                                      <Image
                                        src={cur().inputPath}
                                        class="size-full"
                                        style={{ objectFit: "fill" }}
                                      />
                                    </View>
                                  );
                                }}
                              </If>

                              {/* Contain: Dashed target bounding box around intact original */}
                              <If when={vis().kind === "contain"}>
                                {() => {
                                  const v = vis() as {
                                    kind: "contain";
                                    boxW: number;
                                    boxH: number;
                                    imgW: number;
                                    imgH: number;
                                  };
                                  return (
                                    <View
                                      testID="resize-contain-preview"
                                      class="items-center justify-center rounded border border-dashed border-foreground/35"
                                      style={{ width: v.boxW, height: v.boxH }}
                                    >
                                      <Image
                                        src={cur().inputPath}
                                        style={{
                                          width: v.imgW,
                                          height: v.imgH,
                                          objectFit: "contain",
                                        }}
                                      />
                                    </View>
                                  );
                                }}
                              </If>
                            </View>
                          )}
                        </If>
                      </View>

                      {/* Left Clipped Original Layer in Curtain Compare Mode */}
                      <If when={showCurtain()}>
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
                              src={cur().inputPath}
                              class="size-full object-contain"
                              style={{ transform: [{ scale: scale() }] }}
                            />
                          </View>
                        </View>
                      </If>
                    </ShaderEffect>
                  </ShaderTransition>
                }
              >
                {/* Dual Artboard Side-by-Side view */}
                <View testID="cutout-side-by-side" class="flex-1 w-full flex-row gap-3 p-4 pb-16">
                  <View class="flex-1 min-w-0 rounded-xl border border-border bg-card/30 overflow-hidden relative items-center justify-center p-3">
                    <Image
                      src={cur().inputPath}
                      class="size-full object-contain"
                      style={{ transform: [{ scale: scale() }] }}
                    />
                    <View class="absolute top-2.5 left-2.5 rounded-md bg-black/55 px-2 py-0.5">
                      <Text class="text-[11px] font-medium text-white">{t("source")}</Text>
                    </View>
                  </View>
                  <View
                    class="flex-1 min-w-0 rounded-xl border border-border overflow-hidden relative items-center justify-center p-3"
                    style={bgHex() && !maskOnlyPreview() ? { backgroundColor: bgHex() } : undefined}
                  >
                    <If when={!bgHex() && !maskOnlyPreview() && !gridShaderFailed()}>
                      <Shader
                        source={checkerShader()}
                        paused
                        onError={() => gridShaderFailed.set(true)}
                        class="absolute inset-0 pointer-events-none"
                      />
                    </If>
                    <StableImage
                      src={isWfSideBySide() ? wfOutputs()[0].path : cur().previewCutoutPath!}
                      class="size-full object-contain"
                      style={{ transform: [{ scale: scale() }] }}
                    />
                    <If when={cutoutShowSafeGuide() && cutoutCanvasPreset() !== "original"}>
                      <View class="absolute inset-[7.5%] rounded-md border border-dashed border-primary/70 pointer-events-none" />
                    </If>
                    <View class="absolute top-2.5 right-2.5 rounded-md bg-black/55 px-2 py-0.5">
                      <Text class="text-[11px] font-medium text-white">{t("result")}</Text>
                    </View>
                  </View>
                </View>
              </If>
                }
              >
                {/* 1-to-N Multi-Spec Fan-Out Grid */}
                <View
                  testID="workflow-multi-grid"
                  class="flex-1 w-full flex-row items-center justify-center gap-3 p-6 pt-16 pb-16"
                >
                  <Each of={wfOutputs()} key="index">
                    {(o) => (
                      <View class="flex-1 max-w-52 rounded-xl border border-border bg-card p-2.5 gap-2 shadow-md">
                        <View class="h-44 w-full overflow-hidden rounded-lg border border-border bg-surface-inset items-center justify-center p-2">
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

              {/* Top-Center HUD Stack: Workflow Checkpoint Breadcrumb + AI Processing Capsule (stacked vertically so they never overlap) */}
              <If when={isWorkflow() || scanning()}>
                <View class="absolute top-3 inset-x-0 items-center gap-2 pointer-events-none z-15">
                  <If when={isWorkflow()}>
                    <View
                      testID="workflow-checkpoint-hud"
                      class="flex-row items-center gap-1 rounded-xl border border-white/14 bg-black/70 px-1.5 py-1 shadow-md pointer-events-auto"
                      style={{ backdropFilter: "blur(16px)" }}
                    >
                      <BaseButton
                        testID="wf-cp-orig"
                        onPress={() => setWorkflowPreviewCheckpoint("orig")}
                        class={`h-6 rounded-md px-2 items-center justify-center ${
                          workflowPreviewUpTo() === "orig" ? "bg-white/20" : "hover:bg-white/10"
                        }`}
                      >
                        <Text class="text-[11px] font-medium text-white">{t("source")}</Text>
                      </BaseButton>
                      <Each of={activeWorkflow().steps} key={(s) => s.id}>
                        {(step, idx) => {
                          const isLast = () => idx() === activeWorkflow().steps.length - 1;
                          const active = () =>
                            workflowPreviewUpTo() === step().id ||
                            (workflowPreviewUpTo() === null && isLast());
                          return (
                            <View class="flex-row items-center gap-1">
                              <Text class="text-[10px] text-white/40">›</Text>
                              <BaseButton
                                testID={`wf-cp-${step().id}`}
                                onPress={() =>
                                  setWorkflowPreviewCheckpoint(isLast() ? null : step().id)
                                }
                                class={`h-6 flex-row items-center gap-1.5 rounded-md px-2 ${
                                  active() ? "bg-white/20" : "hover:bg-white/10"
                                } ${step().enabled ? "opacity-100" : "opacity-40"}`}
                              >
                                <View
                                  class="size-1.5 rounded-full"
                                  style={{ backgroundColor: STEP_META[step().type].color }}
                                />
                                <Text class="text-[11px] font-medium text-white whitespace-nowrap">
                                  {`${idx() + 1}. ${t(STEP_META[step().type].labelKey)}`}
                                </Text>
                              </BaseButton>
                            </View>
                          );
                        }}
                      </Each>
                    </View>
                  </If>

                  <If when={scanning()}>
                    <View
                      class="h-8.5 flex-row items-center gap-2 rounded-full border border-white/15 bg-black/62 px-3.5 shadow-lg"
                      style={{ backdropFilter: "blur(18px)" }}
                    >
                      <DitherOrb size={18} />
                      <Text class="text-xs font-medium text-white whitespace-nowrap">
                        {isWorkflow() ? t("processingImage") : t("cuttingBgTitle")}
                      </Text>
                      <View class="h-3 w-px bg-white/20" />
                      <Text
                        class="text-[11px] text-white/75 whitespace-nowrap"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        {`${modelMetaFor(settings().selectedModel).name} · ${PROVIDER_NAMES[settings().ep]}`}
                      </Text>
                    </View>
                  </If>
                </View>
              </If>

              {/* Workflow Telemetry HUD */}
              <If when={wfTelemetry()}>
                {(tel) => (
                  <View
                    testID="workflow-telemetry-hud"
                    class="absolute top-12.5 right-3.5 h-7 flex-row items-center gap-1.5 rounded-lg border border-white/14 bg-black/68 px-2.5 z-14"
                    style={{ backdropFilter: "blur(14px)" }}
                  >
                    <Text
                      class="font-mono text-[11px] text-white whitespace-nowrap"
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

              {/* Compare Divider Line + Circular Handle + Interactive Slider */}
              <If when={showCurtain() && !scanning()}>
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

                {/* Corner Badges */}
                <View
                  class="absolute top-3.5 left-3.5 rounded-md bg-black/55 px-2.5 py-1"
                  style={{ backdropFilter: "blur(12px)" }}
                >
                  <Text class="text-xs font-medium text-white">{t("source")}</Text>
                </View>
                <If when={!isCompress()}>
                  <View
                    class="absolute top-3.5 right-3.5 rounded-md bg-black/55 px-2.5 py-1"
                    style={{ backdropFilter: "blur(12px)" }}
                  >
                    <Text class="text-xs font-medium text-white">{t("after")}</Text>
                  </View>
                </If>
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

              {/* Compress Size Estimator HUD Pill (top-right) */}
              <If when={compressHud()}>
                {(hud) => (
                  <View
                    testID="compress-stage-badge"
                    class="absolute top-3.5 right-3.5 h-7 flex-row items-center gap-1.5 rounded-lg border border-white/15 bg-black/68 px-2.5"
                    style={{ backdropFilter: "blur(14px)" }}
                  >
                    <If when={compressPreviewBusy()}>
                      <Spinner size={11} tone="white" />
                    </If>
                    <Text
                      class="font-mono text-xs text-white/60 whitespace-nowrap"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {hud().orig}
                    </Text>
                    <Text class="text-xs text-white/45">→</Text>
                    <Text
                      class="font-mono text-xs font-semibold text-white whitespace-nowrap"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {hud().out}
                    </Text>
                    <Text
                      class={`font-mono text-[11px] font-semibold whitespace-nowrap ${
                        hud().isSavings ? "text-success" : "text-warning"
                      }`}
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {hud().delta}
                    </Text>
                    <If when={hud().q}>
                      <View class="mx-0.5 h-3 w-px bg-white/20" />
                      <Text
                        class="font-mono text-[11px] text-white/80 whitespace-nowrap"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        {hud().q}
                      </Text>
                    </If>
                  </View>
                )}
              </If>

              {/* Upgraded Resize Darkroom HUD Pill */}
              <If when={resizeHud()}>
                {(hud) => (
                  <View
                    testID="resize-stage-badge"
                    class={`absolute top-3.5 right-3.5 h-7 flex-row items-center gap-1.5 rounded-lg border px-2.5 ${
                      hud().tone === "warn"
                        ? "border-warning/65 bg-black/78"
                        : "border-white/15 bg-black/68"
                    }`}
                    style={{ backdropFilter: "blur(14px)" }}
                  >
                    <Text
                      class="font-mono text-xs text-white/60 whitespace-nowrap"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {hud().orig}
                    </Text>
                    <Text class="text-xs text-white/45">→</Text>
                    <Text
                      class="font-mono text-xs font-semibold text-white whitespace-nowrap"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {hud().target}
                    </Text>
                    <View class="mx-0.5 h-3 w-px bg-white/20" />
                    <If when={hud().tone === "warn"}>
                      <View class="size-1.5 rounded-full bg-warning" />
                    </If>
                    <Text
                      class={`text-[11px] font-medium whitespace-nowrap ${
                        hud().tone === "warn"
                          ? "text-warning"
                          : hud().tone === "kept"
                            ? "text-success"
                            : "text-white/85"
                      }`}
                    >
                      {hud().tag}
                    </Text>
                    <If when={resizeCustomized()}>
                      <BaseButton
                        testID="resize-reset-btn"
                        tooltip={tip(t("resetSize"), "bottom")}
                        accessibilityLabel={t("resetSize")}
                        onPress={resetResizeToOriginal}
                        class="ml-0.5 size-5 items-center justify-center rounded hover:bg-white/15"
                      >
                        <Icon name="refresh" size={11} tone="white" />
                      </BaseButton>
                    </If>
                  </View>
                )}
              </If>

              {/* Cutout preview CTA when idle without cached cutout */}
              <If when={isCutout() && !hasCutoutImg() && !previewBusy()}>
                <View
                  class="absolute top-3.5 right-3.5 flex-row items-center gap-2 rounded-lg border border-white/12 bg-black/65 px-3 py-1.5"
                  style={{ backdropFilter: "blur(14px)" }}
                >
                  <BaseButton
                    accessibilityLabel={t("runCutoutPreview")}
                    onPress={() => {
                      void generateCutoutPreview(cur().id);
                    }}
                    class="flex-row items-center gap-1.5"
                  >
                    <Icon name="sparkles" size={13} tone="white" />
                    <Text class="text-xs font-medium text-white">{t("runCutoutPreview")}</Text>
                  </BaseButton>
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
  );
}
