import { Image, ShaderEffect, ShaderTransition, signal, Text, View } from "nsh";
import { Button as BaseButton, Slider as BaseSlider } from "nsh/base";
import { PROVIDER_NAMES } from "../executionProvider";
import { t } from "../i18n";
import {
  activeTool,
  addFiles,
  appBooting,
  currentBgHex,
  currentItem,
  focusMode,
  generateCutoutPreview,
  holdOriginal,
  modelMetaFor,
  previewBusy,
  previewMode,
  settings,
  splitPos,
  zoomLevel,
} from "../store/appStore";
import {
  Button,
  CUTOUT_REVEAL_WGSL,
  CUTOUT_SCAN_WGSL,
  DitherOrb,
  easeLayout,
  Icon,
  motion,
  Spinner,
} from "../ui";

function uriToLocalPath(uri: string): string {
  if (!uri.startsWith("file://")) return uri;
  const raw = uri.slice("file://".length);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function Stage(props: { onPickFiles: () => void }) {
  const draggingFiles = signal(false);
  const stageWidth = signal(720);
  let lastRevealItemId = "";

  const item = () => currentItem();
  const isCutout = () => activeTool() === "cut" && !!item();
  const hasCutoutImg = () => !!item()?.previewCutoutPath;
  const showCompare = () =>
    isCutout() && hasCutoutImg() && previewMode() === "compare" && !holdOriginal();
  const showResultOnly = () =>
    isCutout() && hasCutoutImg() && previewMode() === "result" && !holdOriginal();

  const zoomText = () => (zoomLevel() === 100 ? t("fit") : `${(zoomLevel() / 100).toFixed(2).replace(/\.?0+$/, "")}×`);

  const setZoom = (next: number) => {
    zoomLevel.set(Math.max(25, Math.min(300, next)));
  };

  return (
    <View
      onFileDragEnter={() => draggingFiles.set(true)}
      onFileDragLeave={() => draggingFiles.set(false)}
      onFileDrop={(e) => {
        draggingFiles.set(false);
        const paths = e.uris.map(uriToLocalPath).filter((p) => p.length > 0);
        if (paths.length > 0) void addFiles(paths);
      }}
      onLayout={({ bounds }) => {
        if (bounds.size.width > 0) stageWidth.set(bounds.size.width);
      }}
      class={`flex-1 min-h-0 overflow-hidden rounded-xl relative border ${
        item()
          ? "border-border bg-surface-inset"
          : "border-dashed border-border bg-surface-inset"
      }`}
    >
      {/* Non-shifting drag highlight overlay (constant outer 1px border) */}
      <If when={draggingFiles()}>
        <View class="absolute inset-0 z-10 rounded-xl border-2 border-dashed border-primary bg-accent/35 pointer-events-none" />
      </If>

      <If
        when={item()}
        else={
          <View class="flex-1 items-center justify-center gap-3 p-6">
            <View class="size-12 items-center justify-center rounded-2xl border border-border bg-card">
              <Icon name="image" size={24} tone={draggingFiles() ? "primary" : "muted"} />
            </View>
            <View class="items-center gap-1">
              <Text class="text-lg font-semibold text-foreground">{t("drop")}</Text>
              <Text class="text-xs text-muted-foreground">
                PNG · JPEG · WebP · HEIC · GIF · BMP
              </Text>
            </View>
            <Button
              label={t("choose")}
              variant="primary"
              onPress={props.onPickFiles}
              class="h-9.5 px-5"
            />
            <Text class="text-xs text-muted-foreground">{t("local")}</Text>
            {/* Reserved fixed-height slot so empty state never jumps when bootstrap finishes */}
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
          const scanning = () => isCutout() && previewBusy();

          // Run the dither-sweep reveal only when a cutout resolves for the same image
          // (switching between different queue items stays instant & interruptible).
          const revealValue = () => {
            const c = cur();
            const val = isCutout() && c.previewCutoutPath ? `cutout:${c.previewCutoutPath}` : `source:${c.id}`;
            return val;
          };
          const revealSource = () => {
            const c = cur();
            const sameItem = lastRevealItemId === c.id;
            lastRevealItemId = c.id;
            return sameItem && isCutout() && !!c.previewCutoutPath
              ? CUTOUT_REVEAL_WGSL
              : undefined;
          };

          return (
            <View class="flex-1 relative items-center justify-center overflow-hidden">
              {/* GPU ShaderTransition (dither-sweep reveal on cutout ready) + ShaderEffect (optical scan while busy) */}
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
                  {/* Background canvas for cutout result */}
                  <View
                    class="absolute inset-0 items-center justify-center p-4 pb-14"
                    style={
                      isCutout() && (showCompare() || showResultOnly()) && bgHex()
                        ? { backgroundColor: bgHex() }
                        : undefined
                    }
                  >
                    <Image
                      src={
                        (showCompare() || showResultOnly()) && cur().previewCutoutPath
                          ? cur().previewCutoutPath!
                          : cur().inputPath
                      }
                      class="size-full object-contain"
                      style={{ transform: [{ scale: scale() }] }}
                    />
                  </View>

                  {/* Left Clipped Original Layer in Compare Mode */}
                  <If when={showCompare()}>
                    <View
                      class="absolute left-0 top-0 bottom-0 overflow-hidden bg-surface-inset"
                      style={{ width: splitPx() }}
                    >
                      <View
                        class="h-full items-center justify-center p-4 pb-14"
                        style={{ width: stageWidth() }}
                      >
                        <Image
                          src={cur().inputPath}
                          class="size-full object-contain"
                          style={{ transform: [{ scale: scale() }] }}
                        />
                      </View>
                    </View>
                  </If>
                </ShaderEffect>
              </ShaderTransition>

              {/* Compare Divider Line + Circular Handle + Interactive Slider */}
              <If when={showCompare() && !scanning()}>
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

              {/* Compact Frosted-Glass AI Processing Capsule (top-center, leaves subject unobstructed) */}
              <If when={scanning()}>
                <View class="absolute top-3.5 inset-x-0 flex-row justify-center pointer-events-none">
                  <View
                    class="h-9 flex-row items-center gap-2.5 rounded-full border border-white/15 bg-black/62 px-3.5 shadow-lg"
                    style={{ backdropFilter: "blur(18px)" }}
                  >
                    <DitherOrb size={20} />
                    <Text class="text-xs font-medium text-white whitespace-nowrap">
                      {t("cuttingBgTitle")}
                    </Text>
                    <View class="h-3 w-px bg-white/20" />
                    <Text
                      class="text-[11px] font-mono text-white/75 whitespace-nowrap"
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
  );
}
