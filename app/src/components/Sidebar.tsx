import { Image, List, openUrl, Text, View } from "nsh";
import { Button as BaseButton, ContextMenu, MenuButton, MenuItem, MenuSeparator } from "nsh/base";
import { GITHUB_REPO_URL } from "../appInfo";
import { LOCALE_OPTIONS, locale, t } from "../i18n";
import {
  activeTool,
  clearQueue,
  drawerOpen,
  formatBytes,
  middleEllipsis,
  openSettingsModal,
  pasteFromClipboard,
  previewBusy,
  queue,
  removeItem,
  retryFailedExports,
  selectedId,
  selectItem,
  setFormatForActiveTool,
  setTool,
  settings,
  type ToolKind,
  updateSettings,
  workspaceMode,
} from "../store/appStore";
import { activeWorkflowId, selectWorkflow, workflowPreviewBusy } from "../store/workflowStore";
import { Icon, type IconName, motion, Spinner, tip } from "../ui";

const TOOL_TILES: { id: ToolKind; icon: IconName; bg: string }[] = [
  { id: "cut", icon: "wand", bg: "#8a4ff0" },
  { id: "compress", icon: "compress", bg: "#0e84f1" },
  { id: "convert", icon: "convert", bg: "#17b886" },
  { id: "resize", icon: "resize", bg: "#f57c2d" },
];

export function Sidebar(props: { onPickFiles: () => void; isDrawer?: boolean }) {
  const toggleTheme = () => {
    const cur = settings().appearance;
    const next = cur === "light" ? "dark" : "light";
    void updateSettings({ appearance: next });
  };

  const failedCount = () => queue().filter((x) => x.status === "error").length;

  return (
    <View
      testID="sidebar-card"
      class={`w-52 shrink-0 justify-between rounded-2xl border border-sidebar-border bg-sidebar px-2.5 pt-2.5 overflow-hidden ${
        props.isDrawer ? "shadow-2xl" : ""
      }`}
    >
      <View class="flex-1 min-h-0">
        {/* Primary Navigation Menu (4 Tools + Independent Workflows Menu) */}
        <View class="gap-1">
          <Each of={TOOL_TILES} key={(item) => item.id}>
            {(item) => {
              const active = () => workspaceMode() === "tool" && activeTool() === item().id;
              const label = () => (item().id === "cut" ? t("cutShort") : t(item().id));
              return (
                <BaseButton
                  accessibilityLabel={label()}
                  onPress={() => {
                    setTool(item().id);
                    if (props.isDrawer) drawerOpen.set(false);
                  }}
                  class={`h-9 flex-row items-center gap-2.5 rounded-(--radius) px-2 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade} ${
                    active() ? "bg-accent" : "hover:bg-secondary/60"
                  }`}
                >
                  <View
                    class="size-6 items-center justify-center rounded-[6.5px]"
                    style={{ backgroundColor: item().bg }}
                  >
                    <Icon name={item().icon} size={14} tone="white" />
                  </View>
                  <Text
                    class={`flex-1 truncate text-[13px] whitespace-nowrap ${
                      active()
                        ? "font-medium text-accent-foreground"
                        : "font-normal text-sidebar-foreground"
                    }`}
                  >
                    {label()}
                  </Text>
                </BaseButton>
              );
            }}
          </Each>

          {/* Independent Workflows Menu Item */}
          <BaseButton
            testID="nav-workflow"
            accessibilityLabel={t("workflows")}
            onPress={() => {
              selectWorkflow(activeWorkflowId());
              if (props.isDrawer) drawerOpen.set(false);
            }}
            class={`h-9 flex-row items-center gap-2.5 rounded-(--radius) px-2 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade} ${
              workspaceMode() === "workflow" ? "bg-accent" : "hover:bg-secondary/60"
            }`}
          >
            <View
              class="size-6 items-center justify-center rounded-[6.5px]"
              style={{ backgroundColor: "#6366f1" }}
            >
              <Icon name="layers" size={14} tone="white" />
            </View>
            <Text
              class={`flex-1 truncate text-[13px] whitespace-nowrap ${
                workspaceMode() === "workflow"
                  ? "font-medium text-accent-foreground"
                  : "font-normal text-sidebar-foreground"
              }`}
            >
              {t("workflows")}
            </Text>
          </BaseButton>
        </View>

        {/* Queue Header */}
        <View class="mt-2.5 flex-row items-center justify-between border-t border-sidebar-border pt-2.5 pb-1.5 px-1">
          <View class="flex-row items-center gap-1.5">
            <Text class="text-xs font-medium text-muted-foreground">{t("files")}</Text>
            <If when={queue().length > 0}>
              <View class="min-w-4.5 items-center justify-center rounded bg-secondary px-1.5 py-0.5">
                <Text
                  class="text-[11px] font-medium text-muted-foreground"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {String(queue().length)}
                </Text>
              </View>
            </If>
          </View>
          <View class="flex-row items-center gap-0.5">
            <BaseButton
              tooltip={tip(t("pasteImage"))}
              accessibilityLabel={t("pasteImage")}
              onPress={() => void pasteFromClipboard()}
              class={`size-6.5 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
            >
              <Icon name="clipboard" size={12.5} tone="muted" />
            </BaseButton>
            <If when={queue().length > 0}>
              <BaseButton
                accessibilityLabel={t("clear")}
                onPress={clearQueue}
                class={`size-6.5 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
              >
                <Icon name="trash" size={12.5} tone="muted" />
              </BaseButton>
            </If>
            <BaseButton
              accessibilityLabel={t("add")}
              onPress={props.onPickFiles}
              class={`size-6.5 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
            >
              <Icon name="plus" size={14} tone="muted" />
            </BaseButton>
          </View>
        </View>

        {/* Retry Failed inline banner when errors exist */}
        <If when={failedCount() > 0}>
          <BaseButton
            onPress={() => void retryFailedExports()}
            class="mb-1.5 h-7 flex-row items-center justify-center gap-1.5 rounded-md border border-destructive/40 bg-destructive/12 px-2 hover:bg-destructive/20"
          >
            <Icon name="refresh" size={11} tone="destructive" />
            <Text class="text-[11px] font-medium text-destructive">
              {`${t("retryFailed")} (${failedCount()})`}
            </Text>
          </BaseButton>
        </If>

        {/* Queue List */}
        <View class="flex-1 min-h-0">
          <If
            when={queue().length > 0}
            else={
              <View class="px-2 py-3">
                <Text class="text-xs text-muted-foreground">{t("empty")}</Text>
              </View>
            }
          >
            <List
              each={queue()}
              keyExtractor={(item) => item.id}
              estimatedItemSize={52}
              class="flex-1"
            >
              {(item) => {
                const isSelected = () => selectedId() === item().id;
                const isWorking = () =>
                  item().status === "running" ||
                  (previewBusy() && isSelected() && workspaceMode() === "tool" && activeTool() === "cut") ||
                  (workflowPreviewBusy() && isSelected() && workspaceMode() === "workflow");
                const savingsBadge = () => {
                  if (item().workflowBadge) return item().workflowBadge;
                  const orig = item().info?.byteSize ?? 0;
                  const out =
                    item().compressPreviewResult?.outBytes ??
                    item().lastCompressResult?.outBytes ??
                    0;
                  if (orig <= 0 || out <= 0) return null;
                  const delta = Math.round(((out - orig) / orig) * 100);
                  if (delta >= 0) return null;
                  return `${delta}%`;
                };
                const subText = () => {
                  if (isWorking()) return t("processingImage");
                  if (item().status === "error") return item().error ?? "Error";
                  const info = item().info;
                  if (info) return formatBytes(info.byteSize);
                  return item().status === "done" ? t("done") : "";
                };
                return (
                  <ContextMenu
                    popupClass="rounded-xl border border-border bg-popover p-1.5 shadow-lg min-w-40"
                    trigger={
                      <View
                        onPress={() => {
                          selectItem(item().id);
                          if (props.isDrawer) drawerOpen.set(false);
                        }}
                        class={`group mb-0.5 h-13 flex-row items-center gap-2 rounded-lg px-1.5 ${motion.colorFade} ${
                          isSelected()
                            ? "border border-border bg-secondary/90"
                            : "border border-transparent hover:bg-secondary/50"
                        }`}
                      >
                        <View class="relative size-9 overflow-hidden rounded-md border border-border bg-surface-inset shrink-0">
                          <Image src={item().inputPath} class="size-full object-cover" />
                          <If when={isSelected()}>
                            <View class="absolute inset-0 rounded-[5px] border-2 border-primary pointer-events-none" />
                          </If>
                        </View>
                        <View class="flex-1 min-w-0 gap-0.5">
                          <Text
                            class={`truncate text-xs text-sidebar-foreground ${
                              isSelected() ? "font-medium" : "font-normal"
                            }`}
                          >
                            {middleEllipsis(item().fileName, 19)}
                          </Text>
                          <View class="h-4 flex-row items-center gap-1.5">
                            <Text
                              class={`truncate text-[11px] ${
                                item().status === "error"
                                  ? "text-destructive"
                                  : "text-muted-foreground"
                              }`}
                              style={{ fontVariant: ["tabular-nums"] }}
                            >
                              {subText() || "—"}
                            </Text>
                            <If when={savingsBadge()}>
                              {(badge) => (
                                <Text
                                  class="font-mono text-[10px] font-semibold text-success whitespace-nowrap"
                                  style={{ fontVariant: ["tabular-nums"] }}
                                >
                                  {badge()}
                                </Text>
                              )}
                            </If>
                          </View>
                        </View>
                        <View class="size-5.5 items-center justify-center shrink-0">
                          <If
                            when={isWorking()}
                            else={
                              <BaseButton
                                accessibilityLabel={t("remove")}
                                onPress={() => removeItem(item().id)}
                                class="size-5.5 items-center justify-center rounded-md opacity-60 hover:opacity-100 hover:bg-card"
                              >
                                <Icon name="x" size={11.5} tone="muted" />
                              </BaseButton>
                            }
                          >
                            <Spinner size={13} tone="primary" />
                          </If>
                        </View>
                      </View>
                    }
                  >
                    <MenuItem
                      onSelect={() => {
                        selectItem(item().id);
                        setTool("cut");
                      }}
                      class="flex-row items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-popover-foreground focus:bg-primary focus:text-primary-foreground"
                    >
                      <Text class="text-xs font-medium">{t("cut")}</Text>
                    </MenuItem>
                    <MenuItem
                      onSelect={() => {
                        selectItem(item().id);
                        setTool("compress");
                      }}
                      class="flex-row items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-popover-foreground focus:bg-primary focus:text-primary-foreground"
                    >
                      <Text class="text-xs font-medium">{t("compress")}</Text>
                    </MenuItem>
                    <MenuItem
                      onSelect={() => {
                        selectItem(item().id);
                        setTool("convert");
                        setFormatForActiveTool("JPEG");
                      }}
                      class="flex-row items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-popover-foreground focus:bg-primary focus:text-primary-foreground"
                    >
                      <Text class="text-xs font-medium">{t("toJpg")}</Text>
                    </MenuItem>
                    <MenuItem
                      onSelect={() => {
                        selectItem(item().id);
                        setTool("convert");
                        setFormatForActiveTool("PNG");
                      }}
                      class="flex-row items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-popover-foreground focus:bg-primary focus:text-primary-foreground"
                    >
                      <Text class="text-xs font-medium">{t("toPng")}</Text>
                    </MenuItem>
                    <MenuSeparator class="my-1 h-px bg-border" />
                    <MenuItem
                      destructive
                      onSelect={() => removeItem(item().id)}
                      class="flex-row items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-destructive focus:bg-destructive focus:text-destructive-foreground"
                    >
                      <Text class="text-xs font-medium">{t("remove")}</Text>
                    </MenuItem>
                  </ContextMenu>
                );
              }}
            </List>
          </If>
        </View>
      </View>

      {/* Sidebar Bottom Bar */}
      <View class="flex-row items-center justify-between border-t border-sidebar-border py-2">
        <BaseButton
          accessibilityLabel={t("settings")}
          onPress={() => openSettingsModal("general")}
          class={`h-8 flex-row items-center gap-2 rounded-(--radius) px-2 hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
        >
          <Icon name="settings" size={15} tone="muted" />
          <Text class="text-xs font-normal text-sidebar-foreground">{t("settings")}</Text>
        </BaseButton>

        <View class="flex-row items-center gap-0.5">
          <BaseButton
            accessibilityLabel={t("githubRepo")}
            onPress={() => {
              void openUrl(GITHUB_REPO_URL);
            }}
            class={`size-7.5 items-center justify-center rounded-(--radius) hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
          >
            <Icon name="github" size={14.5} tone="muted" />
          </BaseButton>

          <MenuButton
            accessibilityLabel={t("language")}
            items={LOCALE_OPTIONS.map((opt) => ({
              id: opt.value,
              label: opt.title,
              checked: locale() === opt.value,
            }))}
            onSelect={({ id }) => {
              if (id === "zh-CN" || id === "en" || id === "ja") {
                void updateSettings({ locale: id });
              }
            }}
            class={`size-7.5 items-center justify-center rounded-(--radius) hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
          >
            <Icon name="globe" size={14.5} tone="muted" />
          </MenuButton>

          <BaseButton
            accessibilityLabel={t("theme")}
            onPress={toggleTheme}
            class={`size-7.5 items-center justify-center rounded-(--radius) hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
          >
            <Icon
              name={settings().appearance === "light" ? "moon" : "sun"}
              size={14.5}
              tone="muted"
            />
          </BaseButton>
        </View>
      </View>
    </View>
  );
}
