import { computed, List, platform, signal, Text, View } from "nsh";
import { Button as BaseButton, Dialog } from "nsh/base";
import { t } from "../i18n";
import {
  clearLogs,
  closeSecondaryModal,
  logs,
  returnToSettingsAfterDialog,
  secondaryDialog,
} from "../store/appStore";
import { Badge, Button, Icon, motion, SegmentedTabs } from "../ui";

type LevelFilter = "all" | "info" | "warn" | "error";

export function SecondaryDialogs() {
  const filter = signal<LevelFilter>("all");

  const filteredLogs = computed(() => {
    const mode = filter();
    const all = logs();
    if (mode === "all") return all;
    return all.filter((e) => e.level === mode);
  });

  const modKey = platform.os === "macos" ? "⌘" : "Ctrl+";
  const shortcutRows = () => [
    { label: t("add"), keys: `${modKey} O` },
    { label: t("pasteKey"), keys: `${modKey} V` },
    { label: t("copyKey"), keys: `${modKey} C` },
    { label: t("toggleInspector"), keys: "I" },
    { label: t("prevNext"), keys: "↑  ↓" },
    { label: t("originalKey"), keys: "Space" },
    { label: t("one"), keys: `${modKey} E` },
    { label: t("settings"), keys: `${modKey} ,` },
    { label: t("close"), keys: "Esc" },
  ];

  return (
    <Dialog
      open={secondaryDialog() !== null}
      onOpenChange={({ open }) => {
        if (!open) closeSecondaryModal(false);
      }}
      closeOnEscape
      closeOnBackdropPress
      backdropClass="bg-black/45"
      class="m-auto w-132 max-w-[94%] max-h-[86%] overflow-hidden rounded-2xl border border-border bg-popover p-5 shadow-2xl"
    >
      <If when={secondaryDialog() === "logs"}>
        <View class="gap-3.5 h-112">
          <View class="flex-row items-center justify-between gap-2">
            <Text class="text-base font-semibold text-popover-foreground">{t("logs")}</Text>
            <BaseButton
              accessibilityLabel={t("close")}
              onPress={() => closeSecondaryModal(false)}
              class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
            >
              <Icon name="x" size={15} tone="muted" />
            </BaseButton>
          </View>

          <View class="flex-row items-center justify-between gap-2">
            <SegmentedTabs<LevelFilter>
              label={t("logs")}
              value={filter()}
              onChange={filter.set}
              options={[
                { value: "all", label: t("filterAll") },
                { value: "info", label: t("filterInfo") },
                { value: "warn", label: t("filterWarn") },
                { value: "error", label: t("filterError") },
              ]}
              class="w-64"
            />
            <Button
              label={t("clearLogs")}
              variant="secondary"
              size="sm"
              icon="trash"
              disabled={logs().length === 0}
              onPress={clearLogs}
            />
          </View>

          <View class="flex-1 min-h-0 rounded-xl border border-border bg-surface-inset px-3">
            <If
              when={filteredLogs().length > 0}
              else={
                <View class="flex-1 items-center justify-center">
                  <Text class="text-sm text-muted-foreground">{t("noLogs")}</Text>
                </View>
              }
            >
              <List
                each={filteredLogs()}
                keyExtractor={(entry) => entry.id}
                estimatedItemSize={34}
                class="flex-1"
              >
                {(entry) => (
                  <View class="flex-row items-center gap-2 border-b border-border py-2">
                    <Text
                      class="w-14 font-mono text-[11px] text-muted-foreground"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {entry().time}
                    </Text>
                    <Badge
                      label={entry().level.toUpperCase()}
                      class="w-15"
                      labelClass="text-[11px] font-semibold tracking-wider"
                      tone={
                        entry().level === "error"
                          ? "destructive"
                          : entry().level === "warn"
                            ? "warning"
                            : "neutral"
                      }
                    />
                    <Text class="w-16 truncate font-mono text-[11px] font-semibold text-foreground">
                      {entry().scope}
                    </Text>
                    <Text class="flex-1 truncate font-mono text-[11px] text-foreground">
                      {entry().message}
                    </Text>
                  </View>
                )}
              </List>
            </If>
          </View>

          <View class="flex-row items-center justify-between">
            <If when={returnToSettingsAfterDialog()} else={<View />}>
              <Button
                label={t("backSettings")}
                variant="secondary"
                size="sm"
                icon="arrow-left"
                onPress={() => closeSecondaryModal(true)}
              />
            </If>
            <Button
              label={t("done")}
              variant="primary"
              size="sm"
              onPress={() => closeSecondaryModal(false)}
              class="px-4"
            />
          </View>
        </View>
      </If>

      <If when={secondaryDialog() === "shortcuts"}>
        <View class="gap-3.5">
          <View class="flex-row items-center justify-between">
            <Text class="text-base font-semibold text-popover-foreground">{t("shortcut")}</Text>
            <BaseButton
              accessibilityLabel={t("close")}
              onPress={() => closeSecondaryModal(false)}
              class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
            >
              <Icon name="x" size={15} tone="muted" />
            </BaseButton>
          </View>

          <View class="rounded-xl border border-border bg-surface-inset overflow-hidden">
            <Each of={shortcutRows()} key={(row) => row.keys}>
              {(row) => (
                <View class="flex-row items-center justify-between border-b border-border px-3.5 py-2.5">
                  <Text class="text-sm text-foreground">{row().label}</Text>
                  <View class="rounded-md border border-border bg-card px-2 py-0.5">
                    <Text class="font-mono text-xs font-semibold text-muted-foreground">
                      {row().keys}
                    </Text>
                  </View>
                </View>
              )}
            </Each>
          </View>

          <View class="flex-row items-center justify-between pt-1">
            <If when={returnToSettingsAfterDialog()} else={<View />}>
              <Button
                label={t("backSettings")}
                variant="secondary"
                size="sm"
                icon="arrow-left"
                onPress={() => closeSecondaryModal(true)}
              />
            </If>
            <Button
              label={t("done")}
              variant="primary"
              size="sm"
              onPress={() => closeSecondaryModal(false)}
              class="px-4"
            />
          </View>
        </View>
      </If>
    </Dialog>
  );
}
