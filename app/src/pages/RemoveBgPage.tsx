import { Image, List, Scroll, signal, Text, View } from "nsh";
import { FileDialog, isAvailable as desktopAvailable } from "nsh/desktop";
import {
  addCutoutFiles,
  clearCutoutTasks,
  coreStatus,
  cutoutBusy,
  cutoutProgress,
  cutoutTasks,
  formatBytes,
  models,
  removeCutoutTask,
  runCutoutQueue,
  selectedCutoutId,
  settings,
  updateSettings,
} from "../store/appStore";
import {
  Badge,
  Button,
  Card,
  DropZone,
  Field,
  ProgressBar,
  SectionHeader,
  SegmentedTabs,
  Select,
  type SelectItem,
  Slider,
  Switch,
} from "../ui";

const OUTPUT_FORMATS: SelectItem[] = [
  { value: "png", title: "PNG (Transparent)" },
  { value: "webp", title: "WebP (Transparent)" },
  { value: "jpeg", title: "JPEG (Solid Background)" },
  { value: "ico", title: "ICO (Transparent Icon)" },
];

const FALLBACK_MODELS: SelectItem[] = [
  { value: "silueta.onnx", title: "silueta.onnx (44 MB · Fast)" },
  { value: "u2net.onnx", title: "u2net.onnx (176 MB · General)" },
  { value: "u2net_human_seg.onnx", title: "u2net_human_seg.onnx (176 MB · Portrait)" },
  { value: "isnet-general-use.onnx", title: "isnet-general-use.onnx (176 MB · HD)" },
  { value: "rmbg-1.4.onnx", title: "rmbg-1.4.onnx (176 MB · Balanced)" },
  { value: "bria-rmbg-2.0.onnx", title: "bria-rmbg-2.0.onnx (1.03 GB · Studio)" },
];

export function RemoveBgPage() {
  const outputFormat = signal("png");
  const hardThreshold = signal(false);
  const thresholdValue = signal(128);
  const solidBgEnabled = signal(false);
  const bgHex = signal("#ffffff");
  const previewMode = signal<"after" | "before">("after");

  const modelItems = (): SelectItem[] => {
    const scanned = models();
    if (scanned.length === 0) return FALLBACK_MODELS;
    return scanned.map((m) => ({
      value: m.filename,
      title: `${m.filename} (${m.sizeLabel}${m.downloaded ? " · Ready" : ""})`,
    }));
  };

  const activeTask = () => {
    const id = selectedCutoutId();
    const list = cutoutTasks();
    if (id) {
      const found = list.find((t) => t.id === id);
      if (found) return found;
    }
    return list.length > 0 ? list[0] : null;
  };

  const pickImages = async () => {
    if (!desktopAvailable) return;
    const files = await FileDialog.openFiles({
      title: "Select images for background removal",
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp"] }],
    });
    if (files.length > 0) addCutoutFiles(files);
  };

  const runCutout = async () => {
    await runCutoutQueue({
      outputFormat: outputFormat(),
      alphaThreshold: hardThreshold() ? thresholdValue() : 0,
      bgHex: solidBgEnabled() || outputFormat() === "jpeg" ? bgHex().trim() || "#ffffff" : "",
      normMode: "auto",
    });
  };

  return (
    <View class="flex-1 bg-background">
      <SectionHeader
        title="AI Background Removal"
        subtitle="Blood cdylib + ONNX Runtime (preserves full original RGB resolution, CoreML / DirectML / CPU)"
        action={
          <View class="flex-row items-center gap-2">
            <Badge
              label={coreStatus().ortInitialized ? "ORT Ready" : "ORT Not Initialized"}
              tone={coreStatus().ortInitialized ? "success" : "warning"}
            />
            <Button
              label="Clear"
              variant="ghost"
              size="sm"
              icon="trash"
              disabled={cutoutTasks().length === 0 || cutoutBusy()}
              onPress={clearCutoutTasks}
            />
            <Button
              label="Remove Background"
              variant="primary"
              icon="scissors"
              busy={cutoutBusy()}
              disabled={cutoutTasks().length === 0}
              onPress={runCutout}
            />
          </View>
        }
      />

      <View class="flex-1 flex-row gap-4 p-5">
        {/* Center: Preview + DropZone + Queue */}
        <View class="flex-1 gap-4">
          <If
            when={activeTask()}
            else={
              <DropZone
                testID="cutout-dropzone"
                title="Drop photos to remove background"
                subtitle="High-resolution RGB is preserved — only the alpha mask is upsampled with Lanczos"
                buttonLabel="Choose Photos"
                onPickFiles={pickImages}
                onDropPaths={addCutoutFiles}
                class="flex-1"
              />
            }
          >
            {(task) => (
              <Card
                title={task().fileName}
                description={
                  task().result
                    ? `${task().result!.origW}×${task().result!.origH} · EP: ${task().result!.activeEp.toUpperCase()} · ${task().result!.totalMs.toFixed(0)}ms (infer ${task().result!.inferMs.toFixed(0)}ms) · ${formatBytes(task().result!.outBytes)}`
                    : "Ready for ONNX inference"
                }
                action={
                  <View class="flex-row items-center gap-2">
                    <SegmentedTabs
                      label="Preview Mode"
                      value={previewMode()}
                      onChange={previewMode.set}
                      options={[
                        { value: "before", label: "Original" },
                        { value: "after", label: "Cutout" },
                      ]}
                      class="w-36"
                    />
                    <Button
                      label="Add More"
                      variant="secondary"
                      size="sm"
                      icon="upload"
                      onPress={pickImages}
                    />
                  </View>
                }
                class="flex-1"
              >
                <View class="flex-1 items-center justify-center overflow-hidden rounded-(--radius) border border-border bg-surface-inset p-3">
                  <If
                    when={previewMode() === "after" ? task().outputPath : null}
                    else={
                      <Image
                        src={task().inputPath}
                        class="flex-1 w-full object-contain"
                      />
                    }
                  >
                    {(outPath) => (
                      <Image
                        src={outPath()}
                        class="flex-1 w-full object-contain"
                      />
                    )}
                  </If>
                </View>
              </Card>
            )}
          </If>

          <If when={cutoutBusy() || cutoutProgress() > 0}>
            <ProgressBar label="Cutout Progress" value={cutoutProgress()} />
          </If>

          <If when={cutoutTasks().length > 0}>
            <Card title={`Batch Items (${cutoutTasks().length})`} class="h-44">
              <List
                each={cutoutTasks()}
                keyExtractor={(item) => item.id}
                estimatedItemSize={44}
                class="flex-1"
              >
                {(item) => (
                  <View
                    onPress={() => selectedCutoutId.set(item().id)}
                    class="flex-row items-center justify-between gap-2 rounded-(--radius-inset) px-2.5 py-1.5"
                    classList={{ "bg-accent": selectedCutoutId() === item().id }}
                  >
                    <Text class="flex-1 truncate text-sm text-foreground">{item().fileName}</Text>
                    <Badge
                      label={item().status.toUpperCase()}
                      tone={
                        item().status === "done"
                          ? "success"
                          : item().status === "error"
                            ? "destructive"
                            : item().status === "running"
                              ? "primary"
                              : "neutral"
                      }
                    />
                    <Button
                      label="Remove"
                      variant="ghost"
                      size="sm"
                      disabled={cutoutBusy()}
                      onPress={() => removeCutoutTask(item().id)}
                    />
                  </View>
                )}
              </List>
            </Card>
          </If>
        </View>

        {/* Right: ONNX Model & Mask controls */}
        <Scroll class="w-72">
          <Card title="Inference Options" description="Powered by Blood jevet_remove_bg_file">
            <Select
              label="ONNX Model"
              items={modelItems()}
              value={settings().selectedModel}
              onChange={(model) => {
                void updateSettings({ selectedModel: model });
              }}
            />

            <Select
              label="Output Format"
              items={OUTPUT_FORMATS}
              value={outputFormat()}
              onChange={outputFormat.set}
            />

            <Switch
              label="Hard Alpha Threshold"
              description="Off keeps feathered soft edges; on snaps pixels to 0 or 255"
              checked={hardThreshold()}
              onChange={hardThreshold.set}
            />

            <If when={hardThreshold()}>
              <Slider
                label="Alpha Cutoff"
                value={thresholdValue()}
                min={16}
                max={240}
                step={8}
                valueLabel={String(thresholdValue())}
                onChange={thresholdValue.set}
              />
            </If>

            <Switch
              label="Replace Background Color"
              description="Composite cutout onto a solid color (e.g. ID photo)"
              checked={solidBgEnabled() || outputFormat() === "jpeg"}
              disabled={outputFormat() === "jpeg"}
              onChange={solidBgEnabled.set}
            />

            <If when={solidBgEnabled() || outputFormat() === "jpeg"}>
              <Field
                label="Background Color (Hex)"
                value={bgHex()}
                onChange={bgHex.set}
                placeholder="#ffffff"
              />
            </If>
          </Card>
        </Scroll>
      </View>
    </View>
  );
}
