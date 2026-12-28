import { List, Scroll, signal, Text, View } from "nsh";
import { FileDialog, isAvailable as desktopAvailable } from "nsh/desktop";
import {
  addCompressFiles,
  clearCompressTasks,
  compressBusy,
  compressProgress,
  compressTasks,
  formatBytes,
  removeCompressTask,
  runCompressQueue,
} from "../store/appStore";
import {
  Badge,
  Button,
  Card,
  DropZone,
  Field,
  ProgressBar,
  SectionHeader,
  Select,
  type SelectItem,
  Slider,
} from "../ui";

const FORMAT_ITEMS: SelectItem[] = [
  { value: "webp", title: "WebP (Lossless)" },
  { value: "png", title: "PNG (Lossless)" },
  { value: "jpeg", title: "JPEG (Lossy)" },
  { value: "ico", title: "ICO (Windows Icon)" },
  { value: "bmp", title: "BMP (32-bit)" },
  { value: "qoi", title: "QOI (Fast Lossless)" },
];

const FIT_ITEMS: SelectItem[] = [
  { value: "contain", title: "Contain (keep aspect)" },
  { value: "cover", title: "Cover (center crop)" },
  { value: "inside", title: "Inside (no upscale)" },
  { value: "fill", title: "Fill (exact stretch)" },
];

const FILTER_ITEMS: SelectItem[] = [
  { value: "lanczos", title: "Lanczos3 (Sharpest)" },
  { value: "bicubic", title: "Bicubic (Balanced)" },
  { value: "bilinear", title: "Bilinear (Fast)" },
  { value: "nearest", title: "Nearest (Pixel art)" },
];

export function CompressPage() {
  const format = signal("webp");
  const fit = signal("contain");
  const filter = signal("lanczos");
  const quality = signal(85);
  const widthText = signal("");
  const heightText = signal("");
  const bgHex = signal("#ffffff");

  const pickImages = async () => {
    if (!desktopAvailable) return;
    const files = await FileDialog.openFiles({
      title: "Select images to process",
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "gif", "qoi"] }],
    });
    if (files.length > 0) {
      await addCompressFiles(files);
    }
  };

  const startBatch = async () => {
    const w = Number.parseInt(widthText().trim(), 10);
    const h = Number.parseInt(heightText().trim(), 10);
    await runCompressQueue({
      format: format(),
      fit: fit(),
      filter: filter(),
      quality: quality(),
      width: Number.isFinite(w) && w > 0 ? w : 0,
      height: Number.isFinite(h) && h > 0 ? h : 0,
      bgHex: bgHex().trim() || "#ffffff",
    });
  };

  return (
    <View class="flex-1 bg-background">
      <SectionHeader
        title="Image Compress & Convert"
        subtitle="Pure-Blood pkg/image decoding, Lanczos scaling, format transcoding & ICO export"
        action={
          <View class="flex-row items-center gap-2">
            <Button
              label="Clear"
              variant="ghost"
              size="sm"
              icon="trash"
              disabled={compressTasks().length === 0 || compressBusy()}
              onPress={clearCompressTasks}
            />
            <Button
              label="Process Batch"
              variant="primary"
              icon="sparkles"
              busy={compressBusy()}
              disabled={compressTasks().length === 0}
              onPress={startBatch}
            />
          </View>
        }
      />

      <View class="flex-1 flex-row gap-4 p-5">
        {/* Left: Queue & DropZone */}
        <View class="flex-1 gap-4">
          <DropZone
            testID="compress-dropzone"
            title="Drop images here"
            subtitle="PNG, JPEG, WebP, BMP, GIF, QOI — processed locally with zero cloud upload"
            buttonLabel="Add Images"
            onPickFiles={pickImages}
            onDropPaths={(paths) => {
              void addCompressFiles(paths);
            }}
          />

          <If when={compressBusy() || compressProgress() > 0}>
            <ProgressBar
              label="Batch Progress"
              value={compressProgress()}
              caption={`${Math.round(compressProgress())}%`}
            />
          </If>

          <Card
            title={`Queue (${compressTasks().length})`}
            description="Header dimensions probed via Blood cdylib without full pixel decode"
            class="flex-1"
          >
            <If
              when={compressTasks().length > 0}
              else={
                <View class="flex-1 items-center justify-center py-10">
                  <Text class="text-sm text-muted-foreground">
                    No images queued yet. Drop files above or click Add Images.
                  </Text>
                </View>
              }
            >
              <List
                each={compressTasks()}
                keyExtractor={(item) => item.id}
                estimatedItemSize={56}
                class="flex-1"
              >
                {(task) => (
                  <View class="flex-row items-center justify-between gap-3 border-b border-border py-2.5">
                    <View class="flex-1 gap-0.5">
                      <Text class="truncate text-sm font-medium text-foreground">
                        {task().fileName}
                      </Text>
                      <Text class="text-xs font-mono text-muted-foreground">
                        {task().result
                          ? `${task().result!.origW}×${task().result!.origH} → ${task().result!.outW}×${task().result!.outH} · ${formatBytes(task().result!.outBytes)} · ${task().result!.elapsedMs.toFixed(1)}ms`
                          : task().info
                            ? `${task().info!.format.toUpperCase()} · ${task().info!.width}×${task().info!.height} · ${formatBytes(task().info!.byteSize)}`
                            : task().inputPath}
                      </Text>
                      <If when={task().error}>
                        {(err) => <Text class="text-xs text-destructive">{err()}</Text>}
                      </If>
                    </View>
                    <View class="flex-row items-center gap-2">
                      <Badge
                        label={task().status.toUpperCase()}
                        tone={
                          task().status === "done"
                            ? "success"
                            : task().status === "error"
                              ? "destructive"
                              : task().status === "running"
                                ? "primary"
                                : "neutral"
                        }
                      />
                      <Button
                        label="Remove"
                        variant="ghost"
                        size="sm"
                        disabled={compressBusy()}
                        onPress={() => removeCompressTask(task().id)}
                      />
                    </View>
                  </View>
                )}
              </List>
            </If>
          </Card>
        </View>

        {/* Right: Parameters panel */}
        <Scroll class="w-72">
          <Card title="Output Options" description="Sent as JSON to jevet_compress_file">
            <Select
              label="Output Format"
              items={FORMAT_ITEMS}
              value={format()}
              onChange={format.set}
            />

            <If when={format() === "jpeg"}>
              <Slider
                label="JPEG Quality"
                value={quality()}
                min={10}
                max={100}
                step={5}
                valueLabel={`${quality()}%`}
                onChange={quality.set}
              />
              <Field
                label="Alpha Background (Hex)"
                value={bgHex()}
                onChange={bgHex.set}
                placeholder="#ffffff"
                help="Used to flatten transparent areas in JPEG output"
              />
            </If>

            <View class="flex-row gap-2">
              <Field
                label="Width (px)"
                value={widthText()}
                onChange={widthText.set}
                placeholder="Auto"
                keyboardType="decimal-pad"
                class="flex-1"
              />
              <Field
                label="Height (px)"
                value={heightText()}
                onChange={heightText.set}
                placeholder="Auto"
                keyboardType="decimal-pad"
                class="flex-1"
              />
            </View>

            <Select label="Resize Fit" items={FIT_ITEMS} value={fit()} onChange={fit.set} />
            <Select
              label="Resampling Filter"
              items={FILTER_ITEMS}
              value={filter()}
              onChange={filter.set}
            />
          </Card>
        </Scroll>
      </View>
    </View>
  );
}
