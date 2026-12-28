import { Image, List, openUrl, platform, Text, View } from "nsh";
import { Button as BaseButton, ContextMenu, MenuButton, MenuItem, MenuSeparator } from "nsh/base";
import { GITHUB_REPO_URL } from "../appInfo";
import { LOCALE_OPTIONS, locale, t } from "../i18n";
import {
  activeTool,
  clearQueue,
  formatBytes,
  openSettingsModal,
  previewBusy,
  queue,
  removeItem,
  selectedId,
  selectItem,
  setFormatForActiveTool,
  setTool,
  settings,
  sidebarOpen,
  type ToolKind,
  updateSettings,
} from "../store/appStore";
import { easeLayout, Icon, type IconName, motion, Spinner } from "../ui";

const TOOL_TILES: { id: ToolKind; icon: IconName; bg: string }[] = [
  { id: "cut", icon: "wand", bg: "#8a4ff0" },
  { id: "compress", icon: "compress", bg: "#0e84f1" },
  { id: "convert", icon: "convert", bg: "#17b886" },
  { id: "resize", icon: "resize", bg: "#f57c2d" },
];

export function Sidebar(props: { onPickFiles: () => void }) {
  const toggleTheme = () => {
    const cur = settings().appearance;
    const next = cur === "light" ? "dark" : "light";
    void updateSettings({ appearance: next });
  };

  return (
    <View
      testID="sidebar-card"
      class="w-56 m-2 mr-0 justify-between rounded-2xl border border-sidebar-border bg-sidebar px-2.5 overflow-hidden"
    >
      <View class="flex-1 min-h-0">
        {/* Draggable top strip: right-aligned on macOS (clears traffic lights), left-aligned on Windows/Linux */}
        <View
          desktop={{ windowDrag: true }}
          class={`${
            platform.os === "macos" ? "h-9 justify-end" : "h-9.5 justify-start pl-1"
          } flex-row items-center`}
        >
          <BaseButton
            accessibilityLabel={t("sidebar")}
            onPress={() => {
              easeLayout(200);
              sidebarOpen.set(false);
            }}
            class={`size-7 items-center justify-center rounded-(--radius) hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
          >
            <Icon name="panel-left" size={16} tone="muted" />
          </BaseButton>
        </View>

        {/* Brand */}
        <View desktop={{ windowDrag: true }} class="flex-row items-center gap-2.5 px-2 pt-1 pb-4">
          <Icon name="logo" size={34} tone="raw" />
          <View class="flex-row items-baseline gap-2">
            <Text class="text-xl font-bold tracking-tight text-sidebar-foreground">Foldjay</Text>
            <If when={locale() === "zh-CN"}>
              <Text class="text-sm font-medium text-muted-foreground">叠羽</Text>
            </If>
          </View>
        </View>

        {/* Primary 4 Tools */}
        <View class="gap-1">
          <Each of={TOOL_TILES} key={(item) => item.id}>
            {(item) => {
              const active = () => activeTool() === item().id;
              const label = () =>
                item().id === "cut" ? t("cutShort") : t(item().id);
              return (
                <BaseButton
                  accessibilityLabel={label()}
                  onPress={() => setTool(item().id)}
                  class={`h-9.5 flex-row items-center gap-2.5 rounded-(--radius) px-2.5 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade} ${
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
        </View>

        {/* Queue Header */}
        <View class="mt-4 flex-row items-center justify-between border-t border-sidebar-border pt-2.5 pb-1.5 px-1.5">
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
            <If when={queue().length > 0}>
              <BaseButton
                accessibilityLabel={t("clear")}
                onPress={clearQueue}
                class={`size-6.5 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
              >
                <Icon name="trash" size={13} tone="muted" />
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
                  (previewBusy() && isSelected() && activeTool() === "cut");
                const subText = () => {
                  if (isWorking()) return t("processingImage");
                  const info = item().info;
                  if (info) return formatBytes(info.byteSize);
                  return item().status === "done" ? t("done") : "";
                };
                return (
                  <ContextMenu
                    popupClass="rounded-xl border border-border bg-popover p-1.5 shadow-lg min-w-40"
                    trigger={
                      <View
                        onPress={() => selectItem(item().id)}
                        class={`group mb-0.5 h-13 flex-row items-center gap-2.5 rounded-lg px-2 ${motion.colorFade} ${
                          isSelected()
                            ? "border border-border bg-secondary/90"
                            : "border border-transparent hover:bg-secondary/50"
                        }`}
                      >
                        <View class="relative size-9 overflow-hidden rounded-md border border-border bg-surface-inset">
                          <Image
                            src={item().inputPath}
                            class="size-full object-cover"
                          />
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
                            {item().fileName}
                          </Text>
                          <Text
                            class="h-4 truncate text-[11px] text-muted-foreground"
                            style={{ fontVariant: ["tabular-nums"] }}
                          >
                            {subText() || "—"}
                          </Text>
                        </View>
                        <View class="size-6 items-center justify-center">
                          <If
                            when={isWorking()}
                            else={
                              <BaseButton
                                accessibilityLabel={t("remove")}
                                onPress={() => removeItem(item().id)}
                                class="size-6 items-center justify-center rounded-md opacity-60 hover:opacity-100 hover:bg-card"
                              >
                                <Icon name="x" size={12} tone="muted" />
                              </BaseButton>
                            }
                          >
                            <Spinner size={14} tone="primary" />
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
      <View class="flex-row items-center justify-between border-t border-sidebar-border py-2.5">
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
            class={`size-8 items-center justify-center rounded-(--radius) hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
          >
            <Icon name="github" size={15} tone="muted" />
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
            class={`size-8 items-center justify-center rounded-(--radius) hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
          >
            <Icon name="globe" size={15} tone="muted" />
          </MenuButton>

          <BaseButton
            accessibilityLabel={t("theme")}
            onPress={toggleTheme}
            class={`size-8 items-center justify-center rounded-(--radius) hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
          >
            <Icon
              name={settings().appearance === "light" ? "moon" : "sun"}
              size={15}
              tone="muted"
            />
          </BaseButton>
        </View>
      </View>
    </View>
  );
}
