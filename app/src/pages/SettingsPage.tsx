import { JeveCore } from "jevet-native";
import { Scroll, signal, Text, View } from "nsh";
import { FileDialog, isAvailable as desktopAvailable } from "nsh/desktop";
import {
  type AppearanceMode,
  autoInitializeOrt,
  coreStatus,
  initializeOrt,
  refreshModels,
  reloadCoreRuntime,
  settings,
  updateSettings,
} from "../store/appStore";
import {
  Badge,
  Button,
  Card,
  Field,
  SectionHeader,
  SegmentedTabs,
  Slider,
  Switch,
} from "../ui";

export function SettingsPage() {
  const corePathDraft = signal(settings().coreLibPath);
  const ortPathDraft = signal(settings().ortLibPath);
  const modelDirDraft = signal(settings().modelDir);
  const outputDirDraft = signal(settings().outputDir);
  const saving = signal(false);

  const pickFileInto = async (title: string, onPicked: (p: string) => void) => {
    if (!desktopAvailable) return;
    const picked = await FileDialog.openFile({ title });
    if (picked) onPicked(picked);
  };

  const pickFolderInto = async (title: string, onPicked: (p: string) => void) => {
    if (!desktopAvailable) return;
    const picked = await FileDialog.openFolder({ title });
    if (picked) onPicked(picked);
  };

  const applyAndInit = async () => {
    saving.set(true);
    try {
      await updateSettings({
        coreLibPath: corePathDraft().trim(),
        ortLibPath: ortPathDraft().trim(),
        modelDir: modelDirDraft().trim() || settings().modelDir,
        outputDir: outputDirDraft().trim() || settings().outputDir,
      });
      await reloadCoreRuntime();
    } finally {
      saving.set(false);
    }
  };

  const loadOrtOnly = async () => {
    const p = ortPathDraft().trim();
    if (!p) {
      await autoInitializeOrt(true);
      return;
    }
    await updateSettings({ ortLibPath: p });
    await initializeOrt(p);
  };

  return (
    <View class="flex-1 bg-background">
      <SectionHeader
        title="Settings & Runtime"
        subtitle="Configure Blood cdylib, ONNX Runtime dynamic library, hardware EP, and directories"
        action={
          <Button
            label="Save & Reload"
            variant="primary"
            icon="check"
            busy={saving()}
            onPress={applyAndInit}
          />
        }
      />

      <Scroll class="flex-1 p-5">
        <View class="gap-4 max-w-3xl">
          {/* Runtime Health */}
          <Card
            title="Native Compute Runtime"
            description="Dynamic bindings between NSH (Rust nshm) -> Blood cdylib -> ONNX Runtime C API"
          >
            <View class="flex-row flex-wrap items-center gap-2">
              <Badge
                label={
                  coreStatus().coreLoaded
                    ? `Blood Core v${coreStatus().coreVersion}`
                    : "Blood Core Not Loaded"
                }
                tone={coreStatus().coreLoaded ? "success" : "warning"}
              />
              <Badge
                label={coreStatus().ortInitialized ? "ONNX Runtime Ready" : "ONNX Runtime Pending"}
                tone={coreStatus().ortInitialized ? "success" : "neutral"}
              />
              <Badge
                label={`Sessions: ${coreStatus().cachedSessions}/3`}
                tone="primary"
              />
            </View>
            <If when={coreStatus().corePath}>
              {(p) => <Text class="text-xs font-mono text-muted-foreground">{`Core: ${p()}`}</Text>}
            </If>
            <If when={coreStatus().ortPath}>
              {(p) => <Text class="text-xs font-mono text-muted-foreground">{`ORT: ${p()}`}</Text>}
            </If>
          </Card>

          {/* Library paths */}
          <Card
            title="Dynamic Libraries"
            description="Leave blank to auto-discover from app bundle, ../core/dist, or .local-runtime"
          >
            <View class="flex-row items-end gap-2">
              <Field
                label={`Blood Core Library (${JeveCore.coreLibraryName()})`}
                value={corePathDraft()}
                onChange={corePathDraft.set}
                placeholder="Auto-discover from app bundle or ../core/dist"
                class="flex-1"
              />
              <Button
                label="Browse"
                variant="secondary"
                icon="folder"
                onPress={() => {
                  void pickFileInto("Select libjevet_core", corePathDraft.set);
                }}
              />
            </View>

            <View class="flex-row items-end gap-2">
              <Field
                label={`ONNX Runtime Library (${JeveCore.ortLibraryName()})`}
                value={ortPathDraft()}
                onChange={ortPathDraft.set}
                placeholder="Auto-discover from .local-runtime, Homebrew, or system lib"
                class="flex-1"
              />
              <Button
                label="Browse"
                variant="secondary"
                icon="folder"
                onPress={() => {
                  void pickFileInto("Select ONNX Runtime library", ortPathDraft.set);
                }}
              />
              <Button
                label={ortPathDraft().trim().length > 0 ? "Init ORT" : "Auto-detect"}
                variant="primary"
                onPress={() => {
                  void loadOrtOnly();
                }}
              />
            </View>
          </Card>

          {/* Storage Directories */}
          <Card title="Directories">
            <View class="flex-row items-end gap-2">
              <Field
                label="ONNX Model Directory"
                value={modelDirDraft()}
                onChange={modelDirDraft.set}
                class="flex-1"
              />
              <Button
                label="Browse"
                variant="secondary"
                icon="folder"
                onPress={() => {
                  void pickFolderInto("Select model directory", (dir) => {
                    modelDirDraft.set(dir);
                    void updateSettings({ modelDir: dir }).then(() => refreshModels());
                  });
                }}
              />
            </View>

            <View class="flex-row items-end gap-2">
              <Field
                label="Default Output Directory"
                value={outputDirDraft()}
                onChange={outputDirDraft.set}
                class="flex-1"
              />
              <Button
                label="Browse"
                variant="secondary"
                icon="folder"
                onPress={() => {
                  void pickFolderInto("Select output directory", (dir) => {
                    outputDirDraft.set(dir);
                    void updateSettings({ outputDir: dir });
                  });
                }}
              />
            </View>
          </Card>

          {/* Execution & Appearance */}
          <Card title="Inference & Appearance">
            <Slider
              label="CPU Intra-Op Threads"
              value={settings().threads}
              min={1}
              max={16}
              step={1}
              valueLabel={`${settings().threads} threads`}
              onChange={(threads) => {
                void updateSettings({ threads });
              }}
            />

            <Switch
              label="Hardware Acceleration (CoreML / DirectML / CUDA)"
              description="Automatically falls back to CPU when unavailable"
              checked={settings().useGpu}
              onChange={(useGpu) => {
                void updateSettings({ useGpu });
              }}
            />

            <View class="gap-1.5">
              <Text class="text-xs font-medium text-foreground">Appearance</Text>
              <SegmentedTabs<AppearanceMode>
                label="Appearance"
                value={settings().appearance}
                onChange={(appearance) => {
                  void updateSettings({ appearance });
                }}
                options={[
                  { value: "system", label: "System" },
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ]}
                class="w-64"
              />
            </View>
          </Card>
        </View>
      </Scroll>
    </View>
  );
}
