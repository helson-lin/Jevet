import { Text, View } from "nsh";
import { Button as BaseButton, Input, MenuButton } from "nsh/base";
import { t } from "../i18n";
import {
  activeTool,
  alphaThreshold,
  BG_SWATCHES,
  bgSwatchId,
  BUILTIN_MODEL_CATALOG,
  currentFormat,
  currentItem,
  edgeEditorOpen,
  exportBusy,
  exportDialogBatch,
  exportDialogOpen,
  flashSettingsNotice,
  generateCutoutPreview,
  hardEdge,
  isModelDownloaded,
  jpegQuality,
  lockAspect,
  MAX_RESIZE_DIM,
  modelDownloads,
  modelMetaFor,
  openSettingsModal,
  queue,
  resizeAxis,
  resizeHeight,
  resizeWidth,
  setBgSwatch,
  setFormatForActiveTool,
  settings,
  showToast,
  sizeForItem,
  TOOL_FORMATS,
  updateSettings,
} from "../store/appStore";
import { Button, Checkbox, Icon, motion, Select, type SelectItem, Slider, Spinner, Switch } from "../ui";

export function StudioDock() {
  const item = () => currentItem();
  const tool = () => activeTool();
  const fmt = () => currentFormat();

  const formatItems = (): SelectItem[] =>
    TOOL_FORMATS[tool()].map((f) => ({ value: f, title: f }));

  const modelItems = (): SelectItem[] => {
    const dls = modelDownloads();
    const installed = BUILTIN_MODEL_CATALOG.filter((m) => isModelDownloaded(m.filename));
    const missing = BUILTIN_MODEL_CATALOG.filter((m) => !isModelDownloaded(m.filename));
    const list: SelectItem[] = [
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
    return list;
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

  const onResizeInput = (axis: "w" | "h", raw: string) => {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const clamped = Math.min(MAX_RESIZE_DIM, Math.max(1, parsed));
    resizeAxis.set(axis);
    if (axis === "w") resizeWidth.set(clamped);
    else resizeHeight.set(clamped);

    const cur = currentItem();
    if (lockAspect() && cur?.info) {
      const sz = sizeForItem(cur);
      resizeWidth.set(sz.w);
      resizeHeight.set(sz.h);
    }
  };

  const openExport = (batchMode: boolean) => {
    exportDialogBatch.set(batchMode);
    exportDialogOpen.set(true);
  };

  return (
    <View class="h-13.5 mb-2 flex-row items-center justify-between gap-3 px-1">
      {/* Left Cluster: Active Tool Controls */}
      <View class="flex-1 min-w-0 flex-row items-center gap-2.5">
        {/* CUTOUT: Edge Editor inline */}
        <If when={tool() === "cut" && edgeEditorOpen()}>
          <View class="flex-1 flex-row items-center gap-3">
            <Switch
              compact
              label={t("hard")}
              checked={hardEdge()}
              onChange={(checked) => {
                hardEdge.set(checked);
                if (currentItem()) void generateCutoutPreview(currentItem()!.id);
              }}
            />
            <If
              when={hardEdge()}
              else={
                <Text class="flex-1 truncate text-xs text-muted-foreground">
                  {t("edgeHelp")}
                </Text>
              }
            >
              <Slider
                inline
                label={t("clip")}
                value={alphaThreshold()}
                min={1}
                max={254}
                step={2}
                valueLabel={String(alphaThreshold())}
                onChange={(v) => alphaThreshold.set(v)}
                class="flex-1 max-w-64"
              />
            </If>
            <Button
              label={t("done")}
              variant="secondary"
              size="sm"
              icon="check"
              onPress={() => {
                edgeEditorOpen.set(false);
                if (currentItem()) void generateCutoutPreview(currentItem()!.id);
              }}
            />
          </View>
        </If>

        {/* CUTOUT: Swatches + Model Selector + Refine Edges */}
        <If when={tool() === "cut" && !edgeEditorOpen()}>
          <Text class="text-xs font-medium text-muted-foreground whitespace-nowrap">
            {t("bg")}
          </Text>
          <View class="flex-row items-center gap-2">
            <Each of={BG_SWATCHES} key={(sw) => String(sw.id)}>
              {(sw) => {
                const selected = () => bgSwatchId() === sw().id;
                return (
                  <BaseButton
                    accessibilityLabel={t(sw().labelKey)}
                    onPress={() => setBgSwatch(sw().id)}
                    class={`size-5.5 items-center justify-center rounded-full border-2 ${motion.controlPress} ${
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
          </View>

          <View class="mx-1 h-4.5 w-px bg-border" />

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
            placement="top"
            heightClass="h-8.5"
            popupClass="w-76"
            class="w-34"
          />

          <Button
            label={t("edges")}
            variant="secondary"
            icon="sliders"
            onPress={() => edgeEditorOpen.set(true)}
            class={`h-8.5 px-3 ${hardEdge() ? "border-primary bg-accent" : ""}`}
          />
        </If>

        {/* COMPRESS */}
        <If when={tool() === "compress"}>
          <If
            when={fmt() === "JPEG"}
            else={
              <View class="flex-row items-center gap-2">
                <Text class="truncate text-sm font-medium text-foreground">
                  {`${item()?.fileName ?? ""} → ${fmt()}`}
                </Text>
                <Text class="text-xs text-muted-foreground">{t("lossless")}</Text>
              </View>
            }
          >
            <Slider
              inline
              label={t("quality")}
              value={jpegQuality()}
              min={10}
              max={100}
              step={1}
              valueLabel={`${jpegQuality()}%`}
              onChange={(v) => jpegQuality.set(v)}
              class="flex-1 max-w-80"
            />
          </If>
        </If>

        {/* CONVERT */}
        <If when={tool() === "convert"}>
          <View class="flex-row items-center gap-2 min-w-0">
            <Text class="truncate text-sm font-medium text-foreground">
              {`${item()?.fileName ?? ""} → ${fmt()}`}
            </Text>
            <Text class="text-xs text-muted-foreground whitespace-nowrap">{t("keep")}</Text>
          </View>
        </If>

        {/* RESIZE */}
        <If when={tool() === "resize"}>
          <View class="flex-row items-center gap-2.5">
            <View class="flex-row items-center gap-1.5">
              <Text class="text-xs font-medium text-muted-foreground whitespace-nowrap">{t("width")}</Text>
              <Input
                value={String(sizeForItem(item()).w)}
                keyboardType="decimal-pad"
                accessibilityLabel={t("width")}
                onChange={({ value }) => onResizeInput("w", value)}
                class="h-8.5 w-20 rounded-(--radius) border border-input bg-card px-2 text-right font-mono text-sm text-foreground"
                style={{ fontVariant: ["tabular-nums"] }}
              />
            </View>
            <View class="flex-row items-center gap-1.5">
              <Text class="text-xs font-medium text-muted-foreground whitespace-nowrap">{t("height")}</Text>
              <Input
                value={String(sizeForItem(item()).h)}
                keyboardType="decimal-pad"
                accessibilityLabel={t("height")}
                onChange={({ value }) => onResizeInput("h", value)}
                class="h-8.5 w-20 rounded-(--radius) border border-input bg-card px-2 text-right font-mono text-sm text-foreground"
                style={{ fontVariant: ["tabular-nums"] }}
              />
            </View>
            <Text class="text-xs text-muted-foreground whitespace-nowrap">px</Text>
            <Checkbox
              label={t("lock")}
              checked={lockAspect()}
              onChange={(checked) => {
                const sz = sizeForItem(item());
                resizeWidth.set(sz.w);
                resizeHeight.set(sz.h);
                lockAspect.set(checked);
              }}
            />
          </View>
        </If>
      </View>

      {/* Right Cluster: Unified Format + Split Export CTA (36px height parity) */}
      <View class="flex-row items-center gap-2">
        <Select
          accessibilityLabel={t("format")}
          items={formatItems()}
          value={fmt()}
          onChange={setFormatForActiveTool}
          heightClass="h-9"
          class="w-24"
        />

        <View class="h-9 flex-row items-center overflow-hidden rounded-[9px] bg-primary shadow-sm">
          <BaseButton
            disabled={!item() || exportBusy()}
            accessibilityLabel={queue().length > 1 ? t("one") : t("export")}
            onPress={() => openExport(false)}
            class={`relative h-9 min-w-28 flex-row items-center justify-center px-4 hover:opacity-90 active:opacity-80 disabled:opacity-50 ${motion.colorFade}`}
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
            items={
              queue().length > 1
                ? [
                    { id: "one", label: t("one") },
                    { id: "all", label: `${t("all")} (${queue().length})` },
                  ]
                : [{ id: "one", label: t("one") }]
            }
            onSelect={({ id }) => openExport(id === "all")}
            class={`h-9 w-8 items-center justify-center hover:opacity-90 active:opacity-80 disabled:opacity-50 ${motion.colorFade}`}
          >
            <Icon name="chevron-down" size={13} tone="primary-foreground" />
          </MenuButton>
        </View>
      </View>
    </View>
  );
}
