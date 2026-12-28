import { platform, signal, Text, View } from "nsh";
import { Dialog } from "nsh/base";
import { DEFAULT_PROVIDER } from "../executionProvider";
import { headingTracking, type Locale, LOCALE_OPTIONS, t } from "../i18n";
import {
  appBooting,
  type AppearanceMode,
  BUILTIN_MODEL_CATALOG,
  cancelModelDownload,
  completeOnboarding,
  coreStatus,
  isModelDownloaded,
  modelDownloads,
  onboardingOpen,
  settings,
  startModelDownload,
  updateSettings,
} from "../store/appStore";
import { Badge, Button, Icon, SegmentedTabs, Spinner, Switch } from "../ui";

const RECOMMENDED_MODELS = ["silueta.onnx", "rmbg-1.4.onnx"];

export function OnboardingDialog(props: { onPickFiles: () => void }) {
  const step = signal<0 | 1 | 2>(0);

  const tipTitle = (idx: 1 | 2 | 3) =>
    idx === 1 ? t("obTip1Title") : idx === 2 ? t("obTip2Title") : t("obTip3Title");

  const finishAndPick = async () => {
    await completeOnboarding();
    step.set(0);
    props.onPickFiles();
  };

  const finishOnly = async () => {
    await completeOnboarding();
    step.set(0);
  };

  return (
    <Dialog
      open={onboardingOpen()}
      onOpenChange={({ open }) => {
        if (!open) void finishOnly();
      }}
      closeOnEscape
      closeOnBackdropPress={false}
      backdropClass="bg-black/50"
      class="m-auto w-136 h-132 max-w-[94%] max-h-[90%] overflow-hidden rounded-2xl border border-border bg-popover shadow-2xl"
    >
      <View class="flex-1 min-h-0 p-6 gap-4">
        <View class="flex-1 min-h-0">
        {/* STEP 1: Welcome + Language & Theme */}
        <If when={step() === 0}>
          <View class="flex-1 justify-center gap-5">
            <View class="items-center gap-2 pt-1">
              <Icon name="logo" size={50} tone="raw" />
              <Text class={`text-xl font-bold text-popover-foreground ${headingTracking()}`}>
                {t("obStep1Title")}
              </Text>
              <Text class="max-w-108 text-center text-xs leading-relaxed text-muted-foreground">
                {t("obStep1Sub")}
              </Text>
            </View>

            {/* 3 crisp feature cards with uniform min-h across zh/en/ja */}
            <View class="flex-row gap-2.5">
              <View class="flex-1 min-h-30 gap-2 rounded-xl border border-border bg-surface-inset p-3.5">
                <View
                  class="size-7 items-center justify-center rounded-lg"
                  style={{ backgroundColor: "#8a4ff0" }}
                >
                  <Icon name="wand" size={15} tone="white" />
                </View>
                <Text class="text-xs font-semibold text-foreground">{t("obFeatCut")}</Text>
                <Text class="text-[11px] leading-relaxed text-muted-foreground">{t("obFeatCutDesc")}</Text>
              </View>

              <View class="flex-1 min-h-30 gap-2 rounded-xl border border-border bg-surface-inset p-3.5">
                <View
                  class="size-7 items-center justify-center rounded-lg"
                  style={{ backgroundColor: "#0e84f1" }}
                >
                  <Icon name="compress" size={15} tone="white" />
                </View>
                <Text class="text-xs font-semibold text-foreground">{t("obFeatOpt")}</Text>
                <Text class="text-[11px] leading-relaxed text-muted-foreground">{t("obFeatOptDesc")}</Text>
              </View>

              <View class="flex-1 min-h-30 gap-2 rounded-xl border border-border bg-surface-inset p-3.5">
                <View
                  class="size-7 items-center justify-center rounded-lg"
                  style={{ backgroundColor: "#17b886" }}
                >
                  <Icon name="shield" size={15} tone="white" />
                </View>
                <Text class="text-xs font-semibold text-foreground">{t("obFeatPriv")}</Text>
                <Text class="text-[11px] leading-relaxed text-muted-foreground">{t("obFeatPrivDesc")}</Text>
              </View>
            </View>

            {/* Quick Language & Theme picker */}
            <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
              <View class="flex-row items-center justify-between gap-3 px-3.5 py-2.5">
                <Text class="text-xs font-medium text-foreground">{t("language")}</Text>
                <SegmentedTabs<Locale>
                  label={t("language")}
                  value={settings().locale}
                  onChange={(loc) => {
                    void updateSettings({ locale: loc });
                  }}
                  options={LOCALE_OPTIONS.map((o) => ({ value: o.value, label: o.title }))}
                  class="w-60"
                />
              </View>
              <View class="flex-row items-center justify-between gap-3 border-t border-border px-3.5 py-2.5">
                <Text class="text-xs font-medium text-foreground">{t("theme")}</Text>
                <SegmentedTabs<AppearanceMode>
                  label={t("theme")}
                  value={settings().appearance}
                  onChange={(appearance) => {
                    void updateSettings({ appearance });
                  }}
                  options={[
                    { value: "system", label: t("system") },
                    { value: "light", label: t("light") },
                    { value: "dark", label: t("dark") },
                  ]}
                  class="w-60"
                />
              </View>
            </View>
          </View>
        </If>

        {/* STEP 2: Engine & Recommended Models */}
        <If when={step() === 1}>
          <View class="flex-1 gap-4 pt-1">
            <View class="gap-1">
              <Text class={`text-lg font-bold text-popover-foreground ${headingTracking()}`}>
                {t("obStep2Title")}
              </Text>
              <Text class="text-xs leading-relaxed text-muted-foreground">{t("obStep2Sub")}</Text>
            </View>

            {/* Engine and hardware acceleration */}
            <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
              <View class="flex-row items-center justify-between gap-3 px-3.5 py-3">
                <View class="flex-1 min-w-0 gap-0.5">
                  <Text class="text-sm font-medium text-foreground">{t("obNativeEngine")}</Text>
                  <Text
                    class="text-xs text-muted-foreground"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {coreStatus().coreLoaded
                      ? `Blood Core v${coreStatus().coreVersion} · ONNX Runtime 1.21.0`
                      : t("obChecking")}
                  </Text>
                </View>
                <View class="min-w-22 items-end">
                  <If
                    when={appBooting()}
                    else={
                      <Badge
                        label={
                          coreStatus().coreLoaded && coreStatus().ortInitialized
                            ? t("engineReady")
                            : t("engineOffline")
                        }
                        tone={
                          coreStatus().coreLoaded && coreStatus().ortInitialized
                            ? "success"
                            : "warning"
                        }
                      />
                    }
                  >
                    <View class="flex-row items-center gap-1.5">
                      <Spinner size={14} tone="primary" />
                      <Text class="text-xs text-muted-foreground">{t("obChecking")}</Text>
                    </View>
                  </If>
                </View>
              </View>

              <View class="flex-row items-center justify-between gap-3 border-t border-border px-3.5 py-3">
                <View class="flex-1 min-w-0 gap-0.5">
                  <Text class="text-sm font-medium text-foreground">{t("obHardwareAccel")}</Text>
                  <Text class="text-xs text-muted-foreground">{t("obHardwareAccelSub")}</Text>
                </View>
                <Switch
                  compact
                  accessibilityLabel={t("obHardwareAccel")}
                  checked={settings().ep !== "cpu"}
                  onChange={(on) => {
                    void updateSettings({ ep: on ? DEFAULT_PROVIDER : "cpu" });
                  }}
                />
              </View>
            </View>

            {/* Recommended Models */}
            <View class="gap-2">
              <Text class="text-xs font-semibold text-muted-foreground px-0.5">
                {t("obRecModels")}
              </Text>
              <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
                <Each of={RECOMMENDED_MODELS} key={(f) => f}>
                  {(filename, idx) => {
                    const meta = () =>
                      BUILTIN_MODEL_CATALOG.find((m) => m.filename === filename())!;
                    const installed = () => isModelDownloaded(filename());
                    const dl = () => modelDownloads()[filename()] ?? null;
                    return (
                      <View
                        class={`px-3.5 py-3 gap-2 ${
                          idx() > 0 ? "border-t border-border" : ""
                        }`}
                      >
                        <View class="flex-row items-center justify-between gap-3">
                          <View class="flex-1 min-w-0 gap-0.5">
                            <View class="flex-row items-center gap-1.5">
                              <Text class="text-sm font-semibold text-foreground">
                                {meta().name}
                              </Text>
                              <If when={installed()}>
                                <Badge label={t("ready")} tone="success" />
                              </If>
                              <If when={dl()}>
                                {(d) => (
                                  <Badge
                                    label={
                                      d().phase === "verifying"
                                        ? t("verifying")
                                        : `${d().progress}%`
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
                              {`${t(meta().descKey)} · ${meta().sizeLabel}`}
                            </Text>
                          </View>

                          <View class="min-w-32 flex-row items-center justify-end">
                            <If when={dl()}>
                              <Button
                                label={t("cancel")}
                                variant="secondary"
                                size="sm"
                                class="min-w-28"
                                onPress={() => cancelModelDownload(filename())}
                              />
                            </If>
                            <If when={!dl() && !installed()}>
                              <Button
                                label={`${t("download")} (${meta().sizeLabel})`}
                                variant="secondary"
                                size="sm"
                                class="min-w-28"
                                onPress={() => {
                                  void startModelDownload(filename());
                                }}
                              />
                            </If>
                            <If when={!dl() && installed()}>
                              <View class="h-7 flex-row items-center justify-end gap-1 px-1">
                                <Icon name="check" size={14} tone="success" />
                                <Text class="text-xs font-medium text-success">{t("engineReady")}</Text>
                              </View>
                            </If>
                          </View>
                        </View>

                        {/* Always-reserved 4px progress track so starting download never shifts rows below */}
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

        {/* STEP 3: 3-Second Quick Workflow */}
        <If when={step() === 2}>
          <View class="flex-1 gap-4 pt-1">
            <View class="gap-1">
              <Text class={`text-lg font-bold text-popover-foreground ${headingTracking()}`}>
                {t("obStep3Title")}
              </Text>
              <Text class="text-xs leading-relaxed text-muted-foreground">{t("obStep3Sub")}</Text>
            </View>

            <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
              <View class="gap-1 px-4 py-3">
                <Text class="text-sm font-semibold text-foreground">{tipTitle(1)}</Text>
                <Text class="text-xs leading-relaxed text-muted-foreground">{t("obTip1Desc")}</Text>
              </View>
              <View class="gap-1 border-t border-border px-4 py-3">
                <Text class="text-sm font-semibold text-foreground">{tipTitle(2)}</Text>
                <Text class="text-xs leading-relaxed text-muted-foreground">{t("obTip2Desc")}</Text>
              </View>
              <View class="gap-1 border-t border-border px-4 py-3">
                <Text class="text-sm font-semibold text-foreground">{tipTitle(3)}</Text>
                <Text class="text-xs leading-relaxed text-muted-foreground">{t("obTip3Desc")}</Text>
              </View>
            </View>

            <View class="flex-row items-center justify-between gap-3 pt-1">
              <View class="flex-row items-center gap-3">
                <View class="flex-row items-center gap-1.5">
                  <View class="rounded border border-border bg-surface-inset px-1.5 py-0.5">
                    <Text class="font-mono text-[11px] font-medium text-muted-foreground">
                      {`${platform.os === "macos" ? "⌘" : "Ctrl+"}O`}
                    </Text>
                  </View>
                  <Text class="text-xs text-muted-foreground">{t("shortAdd")}</Text>
                </View>
                <View class="flex-row items-center gap-1.5">
                  <View class="rounded border border-border bg-surface-inset px-1.5 py-0.5">
                    <Text class="font-mono text-[11px] font-medium text-muted-foreground">
                      {`${platform.os === "macos" ? "⌘" : "Ctrl+"}E`}
                    </Text>
                  </View>
                  <Text class="text-xs text-muted-foreground">{t("export")}</Text>
                </View>
                <View class="flex-row items-center gap-1.5">
                  <View class="rounded border border-border bg-surface-inset px-1.5 py-0.5">
                    <Text class="font-mono text-[11px] font-medium text-muted-foreground">
                      {`${platform.os === "macos" ? "⌘" : "Ctrl+"},`}
                    </Text>
                  </View>
                  <Text class="text-xs text-muted-foreground">{t("settings")}</Text>
                </View>
              </View>
              <Button
                label={t("obPickFirst")}
                variant="secondary"
                size="sm"
                icon="plus"
                onPress={() => void finishAndPick()}
              />
            </View>
          </View>
        </If>

        </View>

        {/* Pinned Bottom Stepper Dots (truly centered regardless of right button count) & Actions */}
        <View class="relative h-11 flex-row items-center justify-between border-t border-border pt-4">
          <View class="flex-row items-center gap-2">
            <If when={step() > 0} else={
              <Button
                label={t("obSkip")}
                variant="ghost"
                size="sm"
                onPress={() => void finishOnly()}
              />
            }>
              <Button
                label={t("obBack")}
                variant="ghost"
                size="sm"
                onPress={() => step.set((step() - 1) as 0 | 1 | 2)}
              />
            </If>
          </View>

          {/* Progress Dots: pinned to exact horizontal center */}
          <View class="absolute inset-x-0 bottom-0 h-7 flex-row items-center justify-center gap-1.5 pointer-events-none">
            <View
              class={`h-1.5 rounded-full ${step() === 0 ? "w-5 bg-primary" : "w-1.5 bg-input"}`}
            />
            <View
              class={`h-1.5 rounded-full ${step() === 1 ? "w-5 bg-primary" : "w-1.5 bg-input"}`}
            />
            <View
              class={`h-1.5 rounded-full ${step() === 2 ? "w-5 bg-primary" : "w-1.5 bg-input"}`}
            />
          </View>

          <View class="flex-row items-center gap-2">
            <If when={step() < 2}>
              <Button
                label={t("obNext")}
                variant="primary"
                size="sm"
                onPress={() => step.set((step() + 1) as 0 | 1 | 2)}
                class="px-4"
              />
            </If>
            <If when={step() === 2}>
              <Button
                label={t("obStart")}
                variant="primary"
                size="sm"
                onPress={() => void finishOnly()}
                class="px-4"
              />
            </If>
          </View>
        </View>
      </View>
    </Dialog>
  );
}
