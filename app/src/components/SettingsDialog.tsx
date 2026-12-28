import { JeveCore } from "jevet-native";
import { openUrl, Scroll, signal, Text, View } from "nsh";
import { Button as BaseButton, Dialog, Input } from "nsh/base";
import { FileDialog, isAvailable as desktopAvailable } from "nsh/desktop";
import { APP_NAME, APP_VERSION, GITHUB_REPO_URL } from "../appInfo";
import { type ExecutionProvider, GPU_PROVIDER, PROVIDER_NAMES, SUPPORTED_PROVIDERS } from "../executionProvider";
import { type I18nKey, LOCALE_OPTIONS, type Locale, t } from "../i18n";
import {
  type AppearanceMode,
  BUILTIN_MODEL_CATALOG,
  cancelModelDownload,
  checkAppUpdates,
  clearOrtSessionCache,
  closeSettingsModal,
  type CoreMLComputeUnits,
  coreStatus,
  deleteModelFile,
  flashSettingsNotice,
  type GraphOptLevel,
  highlightModel,
  isModelDownloaded,
  type MirrorSource,
  modelDownloads,
  modelMetaFor,
  modelsLoading,
  openOnboarding,
  openSecondaryModal,
  previewUsesCpuFallback,
  refreshModels,
  reloadCoreRuntime,
  scannedModels,
  type SettingsTab,
  settings,
  settingsNotice,
  settingsOpen,
  settingsTab,
  startModelDownload,
  updateChecking,
  updateSettings,
  warmedModels,
  warmingModel,
  warmupModel,
} from "../store/appStore";
import { Badge, Button, easeLayout, Icon, motion, SegmentedTabs, Select, Slider, Switch } from "../ui";

const PROVIDER_LABELS: Record<ExecutionProvider, I18nKey> = {
  coreml: "epCoreml",
  directml: "epDirectml",
  cuda: "epCuda",
  auto: "epAuto",
  cpu: "epCpu",
};

function PrefRow(props: {
  title: string;
  subtitle?: string;
  subtitleMono?: boolean;
  children?: any;
  borderTop?: boolean;
  disabled?: boolean;
}) {
  return (
    <View
      class={`min-h-10.5 flex-row items-center justify-between gap-3 px-3.5 py-2.5 ${motion.opacityFade} ${
        props.borderTop ? "border-t border-border" : ""
      } ${props.disabled ? "opacity-45" : ""}`}
    >
      <View class="flex-1 min-w-0 gap-0.5">
        <Text class="text-[13px] font-normal text-foreground">{props.title}</Text>
        <If when={props.subtitle}>
          {(sub) => (
            <Text
              class={
                props.subtitleMono
                  ? "truncate font-mono text-[11px] text-muted-foreground"
                  : "text-xs leading-relaxed text-muted-foreground"
              }
            >
              {sub()}
            </Text>
          )}
        </If>
      </View>
      {props.children}
    </View>
  );
}

export function SettingsDialog() {
  const advancedOpen = signal(false);
  const coreDraft = signal(settings().coreLibPath);
  const ortDraft = signal(settings().ortLibPath);

  const pickFolder = async (title: string, onPick: (dir: string) => void) => {
    if (!desktopAvailable) return;
    const dir = await FileDialog.openFolder({ title });
    if (dir) onPick(dir);
  };

  const pickFile = async (title: string, onPick: (p: string) => void) => {
    if (!desktopAvailable) return;
    const f = await FileDialog.openFile({ title });
    if (f) onPick(f);
  };

  const readyCount = () =>
    BUILTIN_MODEL_CATALOG.filter((m) => isModelDownloaded(m.filename)).length;

  return (
    <Dialog
      open={settingsOpen()}
      onOpenChange={({ open }) => {
        if (!open) closeSettingsModal();
      }}
      closeOnEscape
      closeOnBackdropPress
      backdropClass="bg-black/45"
      class="m-auto w-148 h-144 max-w-[94%] max-h-[90%] overflow-hidden rounded-2xl border border-border bg-popover shadow-2xl"
    >
      <View class="flex-1 min-h-0">
        {/* Pinned Header + Tabs */}
        <View class="border-b border-border px-5 pt-4 pb-3 gap-3">
          <View class="flex-row items-center justify-between">
            <View class="flex-row items-baseline gap-2">
              <Text class="text-[15px] font-semibold text-popover-foreground">{t("settings")}</Text>
              <Text
                class="text-xs text-muted-foreground"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {`v${APP_VERSION}`}
              </Text>
            </View>
            <BaseButton
              accessibilityLabel={t("close")}
              onPress={closeSettingsModal}
              class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
            >
              <Icon name="x" size={15} tone="muted" />
            </BaseButton>
          </View>

          <SegmentedTabs<SettingsTab>
            label={t("settings")}
            value={settingsTab()}
            onChange={(tab) => settingsTab.set(tab)}
            options={[
              { value: "general", label: t("tabGeneral") },
              { value: "models", label: t("tabModels") },
              { value: "engine", label: t("tabEngine") },
            ]}
          />
        </View>

        {/* Single Scrollable Content Area */}
        <Scroll class="flex-1 min-h-0 px-5 py-3.5">
          {/* TAB 1: GENERAL */}
          <If when={settingsTab() === "general"}>
            <View class="gap-3">
              <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
                <PrefRow title={t("language")}>
                  <Select
                    compact
                    accessibilityLabel={t("language")}
                    items={LOCALE_OPTIONS}
                    value={settings().locale}
                    onChange={(v) => {
                      void updateSettings({ locale: v as Locale });
                    }}
                    class="w-60"
                  />
                </PrefRow>

                <PrefRow title={t("theme")} borderTop>
                  <Select
                    compact
                    accessibilityLabel={t("theme")}
                    items={[
                      { value: "system", title: t("system") },
                      { value: "light", title: t("light") },
                      { value: "dark", title: t("dark") },
                    ]}
                    value={settings().appearance}
                    onChange={(v) => {
                      void updateSettings({ appearance: v as AppearanceMode });
                    }}
                    class="w-60"
                  />
                </PrefRow>

                <PrefRow
                  title={t("destination")}
                  subtitle={settings().outputDir}
                  subtitleMono
                  borderTop
                >
                  <Button
                    label={t("browse")}
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      void pickFolder(t("destination"), (dir) => {
                        void updateSettings({ outputDir: dir });
                      });
                    }}
                  />
                </PrefRow>
              </View>

              <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
                <PrefRow
                  title={t("model")}
                  subtitle={`${modelMetaFor(settings().selectedModel).name} (${modelMetaFor(settings().selectedModel).sizeLabel}) · ${PROVIDER_NAMES[settings().ep]}`}
                >
                  <Button
                    label={t("manageModels")}
                    variant="secondary"
                    size="sm"
                    onPress={() => settingsTab.set("models")}
                  />
                </PrefRow>

                <PrefRow
                  title={t("version")}
                  subtitle={`${APP_NAME} v${APP_VERSION}${coreStatus().coreLoaded ? ` · Blood Core v${coreStatus().coreVersion}` : ""}`}
                  borderTop
                >
                  <View class="flex-row items-center gap-1.5">
                    <Button
                      testID="settings-check-updates"
                      label={t("checkUpdates")}
                      icon="refresh"
                      variant="secondary"
                      size="sm"
                      busy={updateChecking()}
                      onPress={() => {
                        void checkAppUpdates(false);
                      }}
                    />
                    <Button
                      label="GitHub"
                      icon="github"
                      variant="secondary"
                      size="sm"
                      onPress={() => {
                        void openUrl(GITHUB_REPO_URL);
                      }}
                    />
                  </View>
                </PrefRow>
              </View>
            </View>
          </If>

          {/* TAB 2: AI MODELS */}
          <If when={settingsTab() === "models"}>
            <View class="gap-4">
              <View class="gap-1.5">
                <Text class="text-xs font-medium text-muted-foreground px-0.5">
                  {t("dlConfig")}
                </Text>
                <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
                <PrefRow title={t("mirror")}>
                  <Select
                    compact
                    accessibilityLabel={t("mirror")}
                    items={[
                      { value: "official", title: t("official") },
                      { value: "github", title: t("github") },
                      { value: "hfMirror", title: t("hfMirror") },
                      { value: "customMirror", title: t("customMirror") },
                    ]}
                    value={settings().mirror}
                    onChange={(v) => {
                      const next = v as MirrorSource;
                      if (
                        (settings().mirror === "customMirror") !==
                        (next === "customMirror")
                      ) {
                        easeLayout(180);
                      }
                      void updateSettings({ mirror: next });
                    }}
                    class="w-60"
                  />
                </PrefRow>

                <If when={settings().mirror === "customMirror"}>
                  <View class="border-t border-border px-3.5 py-2.5 gap-1.5">
                    <Text class="text-xs text-muted-foreground">{t("customMirror")}</Text>
                    <Input
                      value={settings().mirrorUrl}
                      placeholder={t("mirrorUrlPlaceholder")}
                      keyboardType="url"
                      accessibilityLabel={t("customMirror")}
                      onChange={({ value }) => {
                        void updateSettings({ mirrorUrl: value });
                      }}
                      class="h-8 rounded-(--radius) border border-input bg-card px-2.5 text-xs text-foreground"
                    />
                  </View>
                </If>

                <PrefRow
                  title={t("modelDir")}
                  subtitle={settings().modelDir}
                  subtitleMono
                  borderTop
                >
                  <View class="flex-row items-center gap-1.5">
                    <Button
                      label={t("rescan")}
                      variant="ghost"
                      size="sm"
                      busy={modelsLoading()}
                      onPress={() => {
                        void refreshModels();
                      }}
                    />
                    <Button
                      label={t("browse")}
                      variant="secondary"
                      size="sm"
                      onPress={() => {
                        void pickFolder(t("modelDir"), (dir) => {
                          void updateSettings({ modelDir: dir }).then(() => refreshModels());
                        });
                      }}
                    />
                  </View>
                </PrefRow>

                <PrefRow
                  title={t("verifyMd5")}
                  subtitle={t("verifyMd5Sub")}
                  borderTop
                >
                  <Switch
                    compact
                    accessibilityLabel={t("verifyMd5")}
                    checked={settings().verifyMd5}
                    onChange={(checked) => {
                      void updateSettings({ verifyMd5: checked });
                    }}
                  />
                </PrefRow>
              </View>
              </View>

              <View class="gap-1.5">
                <Text
                  class="text-xs font-medium text-muted-foreground px-0.5"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {`${t("builtinModels")} (${readyCount()}/${BUILTIN_MODEL_CATALOG.length})`}
                </Text>
                <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
                <Each of={BUILTIN_MODEL_CATALOG} key={(m) => m.filename}>
                  {(meta) => {
                    const status = () =>
                      scannedModels().find((s) => s.filename === meta().filename);
                    const downloaded = () => isModelDownloaded(meta().filename);
                    const mismatch = () => !!status()?.exists && !downloaded();
                    const isActive = () => settings().selectedModel === meta().filename;
                    const isWarmed = () => warmedModels().includes(meta().filename);
                    const dl = () => modelDownloads()[meta().filename] ?? null;
                    const isHighlighted = () => highlightModel() === meta().filename;

                    return (
                      <View
                        class={`border-b border-border px-3.5 pt-2.5 pb-1.5 gap-1.5 ${
                          isHighlighted() ? "bg-accent/60" : ""
                        }`}
                      >
                        <View class="flex-row items-center justify-between gap-2">
                          <View class="flex-1 min-w-0 gap-0.5">
                            <View class="flex-row items-center gap-1.5 flex-wrap">
                              <Text class="text-[13px] font-medium text-foreground">
                                {meta().name}
                              </Text>
                              <If when={isActive() && downloaded()}>
                                <Badge label={t("inUse")} tone="primary" />
                              </If>
                              <If when={!isActive() && downloaded()}>
                                <Badge label={t("ready")} tone="success" />
                              </If>
                              <If when={mismatch()}>
                                <Badge label={t("checksumErr")} tone="destructive" />
                              </If>
                              <If when={!downloaded() && !mismatch() && !dl()}>
                                <Badge label={t("notInstalled")} tone="neutral" />
                              </If>
                              <If when={dl()}>
                                {(d) => (
                                  <Badge
                                    label={
                                      d().phase === "verifying"
                                        ? t("verifying")
                                        : `${t("downloading")} ${d().progress}%`
                                    }
                                    tone="primary"
                                  />
                                )}
                              </If>
                            </View>
                            <Text
                              class="text-xs leading-relaxed text-muted-foreground"
                              style={{ fontVariant: ["tabular-nums"] }}
                            >
                              {`${t(meta().descKey)} · ${meta().dim} · ${meta().sizeLabel}`}
                            </Text>
                          </View>

                          <View class="flex-row items-center justify-end gap-1.5">
                            <If when={dl()}>
                              <Button
                                label={t("cancel")}
                                variant="secondary"
                                size="sm"
                                class="min-w-28"
                                onPress={() => cancelModelDownload(meta().filename)}
                              />
                            </If>

                            <If when={!dl() && !downloaded()}>
                              <Button
                                label={`${t("download")} (${meta().sizeLabel})`}
                                variant="secondary"
                                size="sm"
                                class="min-w-28"
                                onPress={() => {
                                  void startModelDownload(meta().filename);
                                }}
                              />
                            </If>

                            <If when={!dl() && downloaded()}>
                              <If when={!isActive()}>
                                <Button
                                  label={t("useModel")}
                                  variant="primary"
                                  size="sm"
                                  onPress={() => {
                                    void updateSettings({ selectedModel: meta().filename });
                                    flashSettingsNotice(`${t("modelSwitched")} · ${meta().name}`);
                                  }}
                                />
                              </If>
                              <If
                                when={isWarmed()}
                                else={
                                  <Button
                                    label={t("warmup")}
                                    variant="secondary"
                                    size="sm"
                                    class="min-w-16"
                                    busy={warmingModel() === meta().filename}
                                    disabled={!coreStatus().ortInitialized || (warmingModel() !== null && warmingModel() !== meta().filename)}
                                    onPress={() => {
                                      void warmupModel(meta().filename);
                                    }}
                                  />
                                }
                              >
                                <Badge label={t("warmed")} tone="success" class="h-7 min-w-16" />
                              </If>
                              <If when={readyCount() > 1}>
                                <Button
                                  label={t("deleteModel")}
                                  variant="ghost"
                                  size="sm"
                                  onPress={() => {
                                    void deleteModelFile(meta().filename);
                                  }}
                                />
                              </If>
                            </If>
                          </View>
                        </View>

                        {/* Always-reserved 4px progress slot so downloading never shifts lower model rows */}
                        <View
                          class={`h-1 w-full overflow-hidden rounded-full ${
                            dl() ? "bg-input" : "bg-transparent"
                          }`}
                        >
                          <If when={dl()}>
                            {(d) => (
                              <View
                                class="h-full rounded-full bg-primary"
                                style={{ width: `${d().phase === "verifying" ? 100 : d().progress}%` }}
                              />
                            )}
                          </If>
                        </View>
                      </View>
                    );
                  }}
                </Each>
              </View>
              </View>
            </View>
          </If>

          {/* TAB 3: ENGINE AND HARDWARE ACCELERATION */}
          <If when={settingsTab() === "engine"}>
            <View class="gap-4">
              {/* Runtime Status Banner */}
              {(() => {
                const isReady = () => coreStatus().coreLoaded && coreStatus().ortInitialized;
                const curMeta = () => modelMetaFor(settings().selectedModel);
                const warmed = () => warmedModels().includes(settings().selectedModel);
                return (
                  <View
                    class={`flex-row items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                      previewUsesCpuFallback()
                        ? "border-warning/40 bg-warning-soft"
                        : "border-primary/30 bg-accent"
                    }`}
                  >
                    <View class="flex-1 min-w-0 flex-row items-center gap-2.5">
                      <View
                        class={`size-2 rounded-full ${
                          previewUsesCpuFallback() ? "bg-warning" : isReady() ? "bg-success" : "bg-warning"
                        }`}
                      />
                      <View class="flex-1 min-w-0 gap-0.5">
                        <Text
                          class={`truncate text-[13px] font-medium ${
                            previewUsesCpuFallback() ? "text-warning" : "text-accent-foreground"
                          }`}
                        >
                          {`ONNX Runtime 1.21.0 · ${t(PROVIDER_LABELS[settings().ep])}`}
                        </Text>
                        <Text class="truncate text-xs text-muted-foreground">
                          {`${t("model")}: ${curMeta().name} · ${warmed() ? t("warmed") : t("ready")}`}
                        </Text>
                      </View>
                    </View>
                    <Badge
                      label={
                        previewUsesCpuFallback()
                          ? t("epFallbackWarn")
                          : settings().ep === "cpu"
                            ? t("epCpuActive")
                            : isReady()
                              ? t("engineReady")
                              : t("engineOffline")
                      }
                      tone={previewUsesCpuFallback() ? "warning" : isReady() ? "success" : "warning"}
                    />
                  </View>
                );
              })()}

              <View class="gap-1.5">
                <Text class="text-xs font-medium text-muted-foreground px-0.5">
                  {t("epSection")}
                </Text>
                <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
                <PrefRow title={t("ep")}>
                  <Select
                    compact
                    accessibilityLabel={t("ep")}
                    items={SUPPORTED_PROVIDERS.map((value) => ({
                      value,
                      title: t(PROVIDER_LABELS[value]),
                    }))}
                    value={settings().ep}
                    onChange={(v) => {
                      void updateSettings({ ep: v as ExecutionProvider });
                    }}
                    class="w-60"
                  />
                </PrefRow>

                <If when={GPU_PROVIDER === "coreml"}>
                  <PrefRow
                    title={t("coremlUnits")}
                    borderTop
                    disabled={settings().ep === "cpu"}
                  >
                    <Select
                      compact
                      disabled={settings().ep === "cpu"}
                      accessibilityLabel={t("coremlUnits")}
                      items={[
                        { value: "unitsAll", title: t("unitsAll") },
                        { value: "unitsAne", title: t("unitsAne") },
                        { value: "unitsGpu", title: t("unitsGpu") },
                      ]}
                      value={settings().coremlUnits}
                      onChange={(v) => {
                        void updateSettings({ coremlUnits: v as CoreMLComputeUnits });
                      }}
                      class="w-60"
                    />
                  </PrefRow>

                  <PrefRow
                    title={t("coremlFp16")}
                    subtitle={t("coremlFp16Sub")}
                    borderTop
                    disabled={settings().ep === "cpu"}
                  >
                    <Switch
                      compact
                      disabled={settings().ep === "cpu"}
                      accessibilityLabel={t("coremlFp16")}
                      checked={settings().coremlFp16}
                      onChange={(checked) => {
                        void updateSettings({ coremlFp16: checked });
                      }}
                    />
                  </PrefRow>
                </If>

                <PrefRow
                  title={t("cpuFallback")}
                  subtitle={t("cpuFallbackSub")}
                  borderTop
                  disabled={settings().ep === "cpu"}
                >
                  <Switch
                    compact
                    disabled={settings().ep === "cpu"}
                    accessibilityLabel={t("cpuFallback")}
                    checked={settings().cpuFallback}
                    onChange={(checked) => {
                      void updateSettings({ cpuFallback: checked });
                    }}
                  />
                </PrefRow>
              </View>
              </View>

              <View class="gap-1.5">
                <Text class="text-xs font-medium text-muted-foreground px-0.5">
                  {t("cpuSection")}
                </Text>
                <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
                <PrefRow title={t("threads")} subtitle={t("threadsSub")}>
                  <Slider
                    inline
                    accessibilityLabel={t("threads")}
                    value={settings().threads}
                    min={1}
                    max={16}
                    step={1}
                    valueLabel={String(settings().threads)}
                    onChange={(threads) => {
                      void updateSettings({ threads });
                    }}
                    class="w-60"
                  />
                </PrefRow>

                <PrefRow title={t("graphOpt")} borderTop>
                  <Select
                    compact
                    accessibilityLabel={t("graphOpt")}
                    items={[
                      { value: "optAll", title: t("optAll") },
                      { value: "optExtended", title: t("optExtended") },
                      { value: "optBasic", title: t("optBasic") },
                      { value: "optDisabled", title: t("optDisabled") },
                    ]}
                    value={settings().graphOpt}
                    onChange={(v) => {
                      void updateSettings({ graphOpt: v as GraphOptLevel });
                    }}
                    class="w-60"
                  />
                </PrefRow>

                <PrefRow title={t("sessionCache")} borderTop>
                  <View class="flex-row items-center gap-2">
                    <Badge
                      label={`${t("cachedCount")} ${Math.max(coreStatus().cachedSessions, warmedModels().length)}/3`}
                      tone={
                        coreStatus().cachedSessions > 0 || warmedModels().length > 0
                          ? "primary"
                          : "neutral"
                      }
                    />
                    <Button
                      label={t("clearCache")}
                      variant="secondary"
                      size="sm"
                      disabled={coreStatus().cachedSessions === 0 && warmedModels().length === 0}
                      onPress={() => {
                        void clearOrtSessionCache();
                      }}
                    />
                  </View>
                </PrefRow>
              </View>
              </View>

              {/* Collapsible Advanced Native Library Paths */}
              <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
                <BaseButton
                  accessibilityLabel={t("advancedPaths")}
                  onPress={() => {
                    easeLayout(180);
                    advancedOpen.set(!advancedOpen());
                  }}
                  class="flex-row items-center justify-between px-3.5 py-2.5 hover:bg-secondary/50"
                >
                  <View class="gap-0.5">
                    <Text class="text-xs font-medium text-foreground">{t("advancedPaths")}</Text>
                    <Text
                      class="text-[11px] text-muted-foreground"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {coreStatus().coreLoaded
                        ? `Blood Core v${coreStatus().coreVersion}`
                        : t("autoDiscover")}
                    </Text>
                  </View>
                  <Icon name="chevron-down" size={14} tone="muted" />
                </BaseButton>

                <If when={advancedOpen()}>
                  <View class="border-t border-border px-3.5 py-3 gap-2.5">
                    <View class="gap-1">
                      <Text class="text-xs text-muted-foreground">
                        {`${t("coreLibLabel")} (${JeveCore.coreLibraryName()})`}
                      </Text>
                      <View class="flex-row items-center gap-1.5">
                        <Input
                          value={coreDraft()}
                          placeholder={t("autoDiscover")}
                          onChange={({ value }) => coreDraft.set(value)}
                          class="flex-1 h-8 rounded-(--radius) border border-input bg-card px-2.5 text-xs font-mono text-foreground"
                        />
                        <Button
                          label={t("browse")}
                          variant="secondary"
                          size="sm"
                          onPress={() => {
                            void pickFile(t("coreLibLabel"), coreDraft.set);
                          }}
                        />
                      </View>
                    </View>

                    <View class="gap-1">
                      <Text class="text-xs text-muted-foreground">
                        {`${t("ortLibLabel")} (${JeveCore.ortLibraryName()})`}
                      </Text>
                      <View class="flex-row items-center gap-1.5">
                        <Input
                          value={ortDraft()}
                          placeholder={t("autoDiscover")}
                          onChange={({ value }) => ortDraft.set(value)}
                          class="flex-1 h-8 rounded-(--radius) border border-input bg-card px-2.5 text-xs font-mono text-foreground"
                        />
                        <Button
                          label={t("browse")}
                          variant="secondary"
                          size="sm"
                          onPress={() => {
                            void pickFile(t("ortLibLabel"), ortDraft.set);
                          }}
                        />
                      </View>
                    </View>

                    <View class="flex-row justify-end">
                      <Button
                        label={t("reloadRuntime")}
                        variant="secondary"
                        size="sm"
                        icon="refresh"
                        onPress={() => {
                          void updateSettings({
                            coreLibPath: coreDraft().trim(),
                            ortLibPath: ortDraft().trim(),
                          }).then(() => reloadCoreRuntime());
                        }}
                      />
                    </View>
                  </View>
                </If>
              </View>
            </View>
          </If>
        </Scroll>

        {/* Pinned Footer with Quiet Secondary Actions + Inline Feedback Notice + Done */}
        <View class="flex-row items-center justify-between gap-2 border-t border-border px-5 py-3">
          <View class="flex-1 min-w-0 flex-row items-center gap-1.5">
            <Button
              label={t("logs")}
              variant="ghost"
              size="sm"
              onPress={() => openSecondaryModal("logs", true)}
            />
            <Button
              label={t("shortcut")}
              variant="ghost"
              size="sm"
              onPress={() => openSecondaryModal("shortcuts", true)}
            />
            <Button
              label={t("welcomeGuide")}
              variant="ghost"
              size="sm"
              onPress={openOnboarding}
            />
            <If when={settingsNotice()}>
              {(msg) => (
                <Text class="flex-1 truncate text-xs font-medium text-success pl-1">
                  {`✓ ${msg()}`}
                </Text>
              )}
            </If>
          </View>
          <Button
            label={t("done")}
            variant="primary"
            size="sm"
            onPress={closeSettingsModal}
            class="px-4"
          />
        </View>
      </View>
    </Dialog>
  );
}
