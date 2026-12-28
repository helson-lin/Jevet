import { Image, Scroll, signal, Text, View } from "nsh";
import { Button as BaseButton, Dialog } from "nsh/base";
import { FileDialog, isAvailable as desktopAvailable } from "nsh/desktop";
import { formatCount, t } from "../i18n";
import {
  activeTool,
  BG_SWATCHES,
  bgSwatchId,
  currentFormat,
  currentItem,
  exportBusy,
  exportDialogBatch,
  exportDialogOpen,
  exportProgress,
  exportQueueItems,
  jpegQuality,
  modelMetaFor,
  queue,
  settings,
  sizeForItem,
  stripExt,
} from "../store/appStore";
import { Button, Icon, motion, ProgressBar } from "../ui";

export function ExportDialog() {
  const overrideDir = signal("");

  const targets = () => {
    if (exportDialogBatch()) return queue();
    const cur = currentItem();
    return cur ? [cur] : [];
  };

  const targetDir = () => overrideDir().trim() || settings().outputDir;

  const summaryText = () => {
    const kind = activeTool();
    const fmt = currentFormat();
    const parts = [t(kind), fmt];
    if (kind === "cut") {
      const sw = BG_SWATCHES.find((s) => s.id === bgSwatchId());
      parts.push(modelMetaFor(settings().selectedModel).name);
      if (sw) parts.push(t(sw.labelKey));
    } else if (kind === "compress") {
      parts.push(fmt === "JPEG" ? `${jpegQuality()}%` : t("lossless"));
    }
    return `${exportDialogBatch() ? `${formatCount(targets().length)} · ` : ""}${parts.join(" · ")}`;
  };

  const pickExportFolder = async () => {
    if (!desktopAvailable) return;
    const dir = await FileDialog.openFolder({ title: t("saveTo") });
    if (dir) overrideDir.set(dir);
  };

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
      class="m-auto w-112 max-w-[94%] max-h-[88%] overflow-hidden rounded-2xl border border-border bg-popover p-5 shadow-2xl"
    >
      <View class="gap-3.5">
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
        <Scroll class="max-h-56 rounded-xl border border-border bg-surface-inset">
          <Each of={targets()} key={(item) => item.id}>
            {(item) => {
              const outName = () =>
                `${stripExt(item().fileName)}-${activeTool()}.${currentFormat().toLowerCase()}`;
              const sz = () => sizeForItem(item());
              return (
                <View class="flex-row items-center gap-3 border-b border-border px-3 py-2">
                  <View class="size-10 overflow-hidden rounded-md border border-border bg-card">
                    <Image src={item().inputPath} class="size-full object-cover" />
                  </View>
                  <View class="flex-1 min-w-0 gap-0.5">
                    <Text class="truncate text-xs font-semibold text-foreground">
                      {outName()}
                    </Text>
                    <Text
                      class="text-[11px] font-mono text-muted-foreground"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {`${sz().w} × ${sz().h} px`}
                    </Text>
                  </View>
                </View>
              );
            }}
          </Each>
        </Scroll>

        {/* Destination override (single export only) */}
        <View class="flex-row items-center justify-between gap-2 rounded-xl border border-border bg-surface-inset px-3 py-2">
          <View class="flex-1 min-w-0 gap-0.5">
            <Text class="text-xs font-medium text-foreground">{t("saveTo")}</Text>
            <Text class="truncate text-[11px] font-mono text-muted-foreground">{targetDir()}</Text>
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

        {/* Reserved fixed-height progress/status slot so clicking Export never pushes footer down */}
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

        <View class="flex-row items-center justify-end gap-2 pt-1">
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
