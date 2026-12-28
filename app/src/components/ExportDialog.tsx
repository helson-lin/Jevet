import { Image, Scroll, signal, Text, View } from "nsh";
import { Button as BaseButton, Dialog, Input } from "nsh/base";
import { FileDialog, isAvailable as desktopAvailable } from "nsh/desktop";
import { formatCount, formatResizeAxisSummary, t } from "../i18n";
import {
  activeTool,
  BG_SWATCHES,
  bgSwatchId,
  compressMode,
  computeResizeForItem,
  type ConflictPolicy,
  currentCutoutCanvas,
  currentFormat,
  currentItem,
  cutoutBudgetKb,
  cutoutCanvasPreset,
  exportAlphaMask,
  exportBusy,
  exportConflictPolicy,
  exportDialogBatch,
  exportDialogOpen,
  exportNamingTpl,
  exportProgress,
  exportQueueItems,
  exportUseOrigDir,
  formatDisplayLabel,
  formatOutputFileName,
  jpegQuality,
  lockAspect,
  middleEllipsis,
  modelMetaFor,
  queue,
  resizeAxis,
  resizeCustomized,
  resizeFit,
  resizeHeight,
  resizeMode,
  resizeNoUpscale,
  resizePercent,
  resizeWidth,
  resolveExportFormat,
  settings,
  targetMaxKb,
} from "../store/appStore";
import { Badge, Button, easeLayout, Icon, motion, ProgressBar, Switch } from "../ui";

export function ExportDialog() {
  const overrideDir = signal("");
  const deliveryExpanded = signal(false);

  const targets = () => {
    if (exportDialogBatch()) return queue();
    const cur = currentItem();
    return cur ? [cur] : [];
  };

  const targetDir = () => overrideDir().trim() || settings().outputDir;

  const summaryText = () => {
    const kind = activeTool();
    const fmt = currentFormat();
    const parts = [t(kind), formatDisplayLabel(fmt)];
    if (kind === "cut") {
      const sw = BG_SWATCHES.find((s) => s.id === bgSwatchId());
      parts.push(modelMetaFor(settings().selectedModel).name);
      if (sw) parts.push(t(sw.labelKey));
      if (cutoutCanvasPreset() !== "original") parts.push(cutoutCanvasPreset());
      if (cutoutBudgetKb() > 0) parts.push(`≤${cutoutBudgetKb()}KB`);
    } else if (kind === "compress") {
      parts.push(
        compressMode() === "budget"
          ? `≤${targetMaxKb()}KB`
          : fmt === "JPEG"
            ? `${jpegQuality()}%`
            : `Q${jpegQuality()}`,
      );
    } else if (kind === "resize") {
      if (resizeMode() === "percent") {
        parts.push(`${resizePercent()}%`);
      } else if (!lockAspect()) {
        const fit = resizeFit();
        parts.push(
          fit === "cover" ? t("fitCover") : fit === "contain" ? t("fitContain") : t("fitFill"),
        );
      } else if (resizeCustomized()) {
        const axis = resizeAxis();
        parts.push(formatResizeAxisSummary(axis, axis === "h" ? resizeHeight() : resizeWidth()));
      } else {
        parts.push(t("keep"));
      }
      if (resizeNoUpscale() && (lockAspect() || resizeFit() === "contain")) {
        parts.push(t("noUpscale"));
      }
    }
    return `${exportDialogBatch() ? `${formatCount(targets().length)} · ` : ""}${parts.join(" · ")}`;
  };

  const pickExportFolder = async () => {
    if (!desktopAvailable) return;
    const dir = await FileDialog.openFolder({ title: t("saveTo") });
    if (dir) overrideDir.set(dir);
  };

  const conflictChoices: { id: ConflictPolicy; label: string }[] = [
    { id: "increment", label: t("conflictIncrement") },
    { id: "overwrite", label: t("conflictOverwrite") },
    { id: "skip", label: t("conflictSkip") },
  ];

  return (
    <Dialog
      open={exportDialogOpen()}
      onOpenChange={({ open }) => {
        if (!open && !exportBusy()) {
          overrideDir.set("");
          exportDialogOpen.set(false);
        }
      }}
      closeOnEscape={!exportBusy()}
      closeOnBackdropPress={!exportBusy()}
      backdropClass="bg-black/45"
      class="m-auto w-116 max-w-[94%] max-h-[88%] overflow-hidden rounded-2xl border border-border bg-popover p-5 shadow-2xl"
    >
      <View class="gap-3">
        <View class="flex-row items-center justify-between">
          <Text class="text-base font-semibold text-popover-foreground">
            {exportDialogBatch() ? t("all") : t("one")}
          </Text>
          <BaseButton
            disabled={exportBusy()}
            accessibilityLabel={t("close")}
            onPress={() => {
              overrideDir.set("");
              exportDialogOpen.set(false);
            }}
            class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 disabled:opacity-40 ${motion.colorFade}`}
          >
            <Icon name="x" size={15} tone="muted" />
          </BaseButton>
        </View>

        <View class="gap-0.5">
          <Text class="text-sm font-medium text-foreground">{summaryText()}</Text>
          <If when={exportDialogBatch()}>
            <Text class="text-xs text-muted-foreground">{t("shared")}</Text>
          </If>
        </View>

        {/* Per-file output preview list */}
        <Scroll class="max-h-50 rounded-xl border border-border bg-surface-inset">
          <Each of={targets()} key={(item) => item.id}>
            {(item, idx) => {
              const comp = () => computeResizeForItem(item());
              const cutCanvas = () => currentCutoutCanvas();
              const outName = () => {
                const ext = resolveExportFormat(activeTool(), item());
                const w = activeTool() === "cut" && cutCanvas().w > 0 ? cutCanvas().w : comp().w;
                const h = activeTool() === "cut" && cutCanvas().h > 0 ? cutCanvas().h : comp().h;
                return formatOutputFileName(item(), activeTool(), ext, idx(), w, h);
              };
              const dimText = () => {
                const s = comp();
                const info = item().info;
                if (activeTool() === "cut" && cutCanvas().w > 0) {
                  return `${info?.width ?? s.w} × ${info?.height ?? s.h} → ${cutCanvas().w} × ${cutCanvas().h} px`;
                }
                if (
                  activeTool() === "resize" &&
                  info &&
                  (s.w !== info.width || s.h !== info.height)
                ) {
                  return `${info.width} × ${info.height} → ${s.w} × ${s.h} px`;
                }
                return `${s.w} × ${s.h} px`;
              };
              const statusBadge = () => {
                if (activeTool() === "resize") {
                  const s = comp();
                  if (s.clamped) return { label: t("clampedTag"), tone: "warning" as const };
                  if (s.upscaled) return { label: `↑ ${t("upscaleTag")}`, tone: "warning" as const };
                  if (s.keptOriginal) return { label: t("keptTag"), tone: "success" as const };
                }
                if (activeTool() === "compress" && compressMode() === "budget") {
                  return { label: `≤${targetMaxKb()}KB`, tone: "neutral" as const };
                }
                if (activeTool() === "cut" && cutoutBudgetKb() > 0) {
                  return { label: `≤${cutoutBudgetKb()}KB`, tone: "neutral" as const };
                }
                return null;
              };
              return (
                <View class="flex-row items-center gap-3 border-b border-border px-3 py-2">
                  <View class="size-9.5 overflow-hidden rounded-md border border-border bg-card shrink-0">
                    <Image src={item().inputPath} class="size-full object-cover" />
                  </View>
                  <View class="flex-1 min-w-0 gap-0.5">
                    <Text class="truncate text-xs font-semibold text-foreground">
                      {middleEllipsis(outName(), 34)}
                    </Text>
                    <Text
                      class="text-[11px] text-muted-foreground"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {dimText()}
                    </Text>
                  </View>
                  <If when={statusBadge()}>
                    {(b) => <Badge label={b().label} tone={b().tone} />}
                  </If>
                </View>
              );
            }}
          </Each>
        </Scroll>

        {/* Destination Folder */}
        <If when={!exportUseOrigDir()}>
          <View class="flex-row items-center justify-between gap-2 rounded-xl border border-border bg-surface-inset px-3 py-2">
            <View class="flex-1 min-w-0 gap-0.5">
              <Text class="text-xs font-medium text-foreground">{t("saveTo")}</Text>
              <Text class="truncate text-[11px] font-mono text-muted-foreground">
                {targetDir()}
              </Text>
            </View>
            <Button
              label={t("browse")}
              variant="secondary"
              size="sm"
              disabled={exportBusy()}
              onPress={() => {
                void pickExportFolder();
              }}
            />
          </View>
        </If>

        {/* Collapsible Delivery Options */}
        <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
          <BaseButton
            testID="export-delivery-toggle"
            accessibilityLabel={t("deliveryOptions")}
            onPress={() => {
              easeLayout(150);
              deliveryExpanded.set(!deliveryExpanded());
            }}
            class={`h-9 flex-row items-center justify-between px-3 hover:bg-secondary/60 ${motion.colorFade}`}
          >
            <View class="flex-row items-center gap-1.5">
              <Icon
                name={deliveryExpanded() ? "chevron-down" : "chevron-right"}
                size={12}
                tone="muted"
              />
              <Text class="text-xs font-medium text-foreground">{t("deliveryOptions")}</Text>
            </View>
            <Text class="font-mono text-[11px] text-muted-foreground">{exportNamingTpl()}</Text>
          </BaseButton>

          <If when={deliveryExpanded()}>
            <View class="gap-2.5 border-t border-border px-3 py-2.5">
              <View class="gap-1">
                <Text class="text-[11px] font-medium text-muted-foreground">
                  {t("namingTemplate")}
                </Text>
                <Input
                  testID="export-naming-input"
                  value={exportNamingTpl()}
                  placeholder="{name}-{tool}"
                  onChange={({ value }) => exportNamingTpl.set(value)}
                  class="h-8 rounded-md border border-input bg-card px-2.5 font-mono text-xs text-foreground"
                />
              </View>

              <View class="gap-1">
                <Text class="text-[11px] font-medium text-muted-foreground">
                  {t("conflictPolicy")}
                </Text>
                <View class="h-8 flex-row items-center rounded-md border border-border bg-muted p-0.5">
                  <Each of={conflictChoices} key={(c) => c.id}>
                    {(choice) => (
                      <BaseButton
                        onPress={() => exportConflictPolicy.set(choice().id)}
                        class={`flex-1 h-6.5 items-center justify-center rounded-[5px] ${
                          exportConflictPolicy() === choice().id ? "bg-card shadow-2xs" : ""
                        }`}
                      >
                        <Text class="text-[11px] font-medium text-foreground">
                          {choice().label}
                        </Text>
                      </BaseButton>
                    )}
                  </Each>
                </View>
                <If when={exportConflictPolicy() === "overwrite"}>
                  <Text class="text-[11px] text-destructive">{t("overwriteWarn")}</Text>
                </If>
              </View>

              <Switch
                compact
                label={t("useOrigDir")}
                checked={exportUseOrigDir()}
                onChange={exportUseOrigDir.set}
              />

              <If when={activeTool() === "cut"}>
                <Switch
                  compact
                  label={t("coExportMask")}
                  checked={exportAlphaMask()}
                  onChange={exportAlphaMask.set}
                />
              </If>
            </View>
          </If>
        </View>

        {/* Reserved fixed-height progress/status slot */}
        <View class="h-8 justify-center">
          <If
            when={exportBusy()}
            else={
              <View class="flex-row items-center gap-1.5 px-0.5">
                <Icon name="shield" size={12} tone="muted" />
                <Text class="text-xs text-muted-foreground">{t("local")}</Text>
              </View>
            }
          >
            <ProgressBar
              label={t("exporting")}
              value={exportProgress()}
              caption={`${Math.round(exportProgress())}%`}
            />
          </If>
        </View>

        <View class="flex-row items-center justify-end gap-2 pt-0.5">
          <Button
            label={t("cancel")}
            variant="secondary"
            disabled={exportBusy()}
            onPress={() => {
              overrideDir.set("");
              exportDialogOpen.set(false);
            }}
          />
          <Button
            label={t("confirmExport")}
            variant="primary"
            icon="export"
            busy={exportBusy()}
            onPress={() => {
              const dir = targetDir();
              void exportQueueItems(exportDialogBatch(), dir).then(() => {
                overrideDir.set("");
              });
            }}
          />
        </View>
      </View>
    </Dialog>
  );
}
