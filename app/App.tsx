import { keymap, mount, platform, Text, View } from "nsh";
import { Button as BaseButton, MenuButton, Scrollbar } from "nsh/base";
import { FileDialog, isAvailable as desktopAvailable, titleBar, Window } from "nsh/desktop";
import { ExportDialog } from "./src/components/ExportDialog";
import { OnboardingDialog } from "./src/components/OnboardingDialog";
import { SecondaryDialogs } from "./src/components/SecondaryDialogs";
import { SettingsDialog } from "./src/components/SettingsDialog";
import { Sidebar } from "./src/components/Sidebar";
import { Stage } from "./src/components/Stage";
import { StudioDock } from "./src/components/StudioDock";
import { headingTracking, t } from "./src/i18n";
import {
  activeTool,
  addFiles,
  bootstrapStore,
  clearQueue,
  currentItem,
  dismissToast,
  edgeEditorOpen,
  exportDialogBatch,
  exportDialogOpen,
  focusMode,
  onboardingOpen,
  openOnboarding,
  openSecondaryModal,
  openSettingsModal,
  type PreviewMode,
  previewMode,
  queue,
  resetCurrentTool,
  secondaryDialog,
  selectOffset,
  settingsOpen,
  sidebarOpen,
  sizeForItem,
  toastNotice,
  undoQueueChange,
} from "./src/store/appStore";
import { Button, easeLayout, Icon, motion, SegmentedTabs } from "./src/ui";

let bootstrapped = false;
let keymapBound = false;

async function pickImagesFromDialog(): Promise<void> {
  if (!desktopAvailable) return;
  const files = await FileDialog.openFiles({
    title: t("choose"),
    filters: [
      {
        name: "Images",
        extensions: [
          "png",
          "jpg",
          "jpeg",
          "webp",
          "heic",
          "heif",
          "avif",
          "tif",
          "tiff",
          "bmp",
          "gif",
          "qoi",
        ],
      },
    ],
  });
  if (files.length > 0) {
    await addFiles(files);
  }
}

function ensureBootstrapped(): void {
  if (!bootstrapped) {
    bootstrapped = true;
    try {
      Scrollbar.setTheme({
        mode: "scrolling",
        minThumbLength: 28,
        motion: {
          idle: 900,
          enter: 120,
          exit: 240,
          entrance: "fade",
        },
        vertical: {
          class: "absolute inset-y-1 right-0.5 w-2 p-0.5 group",
          thumbClass:
            "w-full rounded-full bg-foreground/20 group-hover:bg-foreground/38 transition-colors duration-150",
        },
        horizontal: {
          class: "absolute inset-x-1 bottom-0.5 h-2 p-0.5 group",
          thumbClass:
            "h-full rounded-full bg-foreground/20 group-hover:bg-foreground/38 transition-colors duration-150",
        },
      });
    } catch {
      // Safe no-op in headless/terminal test environments
    }
    void Promise.resolve().then(() => bootstrapStore());
  }
  if (!keymapBound) {
    keymapBound = true;
    try {
      keymap.bind("mod+o", () => {
        void pickImagesFromDialog();
      });
      keymap.bind("mod+e", () => {
        if (currentItem() && !settingsOpen() && !secondaryDialog()) {
          exportDialogBatch.set(false);
          exportDialogOpen.set(true);
        }
      });
      keymap.bind("mod+,", () => {
        openSettingsModal("general");
      });
      keymap.bind(
        "up",
        () => {
          if (!settingsOpen() && !exportDialogOpen() && !secondaryDialog()) {
            selectOffset(-1);
          }
        },
        { when: "notEditing" },
      );
      keymap.bind(
        "down",
        () => {
          if (!settingsOpen() && !exportDialogOpen() && !secondaryDialog()) {
            selectOffset(1);
          }
        },
        { when: "notEditing" },
      );
      keymap.bind("escape", () => {
        if (focusMode()) {
          easeLayout(200);
          focusMode.set(false);
        } else if (edgeEditorOpen()) {
          edgeEditorOpen.set(false);
        }
      });
    } catch {
      // Headless tests without full desktop keymap support ignore safely
    }
  }
}

export function App() {
  ensureBootstrapped();

  const cur = () => currentItem();
  const hasModal = () =>
    settingsOpen() || exportDialogOpen() || onboardingOpen() || secondaryDialog() !== null;

  const leftControlsInset = () => {
    if (sidebarOpen() && !focusMode()) return 0;
    const left = desktopAvailable ? titleBar().left : 0;
    if (left > 0) return Math.max(0, left - 14);
    return platform.os === "macos" ? 64 : 0;
  };
  // Three 46pt buttons until Windows reports its caption area. Count the
  // workspace's 8pt outer padding toward the 12pt gap next to those controls,
  // keeping at least 16pt header inset (24pt total) on platforms without right controls.
  const rightControlsInset = () => {
    const right = desktopAvailable ? titleBar().right : 0;
    const controls = right || (platform.os === "windows" ? 3 * 46 : 0);
    return Math.max(16, controls + 12 - 8);
  };

  return (
    <View class="flex-1 flex-row bg-background relative">
      {/* Left Inset Sidebar */}
      <If when={sidebarOpen() && !focusMode()}>
        <Sidebar onPickFiles={() => void pickImagesFromDialog()} />
      </If>

      {/* Main Studio Workspace */}
      <View class="flex-1 min-w-0 px-2 relative">
        {/* Top Workspace Header */}
        <View
          desktop={{ windowDrag: true }}
          class="h-14 flex-row items-center gap-3 pl-4"
          style={{ paddingRight: rightControlsInset() }}
        >
          {/* Left: Sidebar reopen button (with macOS traffic-light clearance when sidebar collapsed) + Title & metadata */}
          <View
            class="w-36 grow shrink min-w-0 flex-row items-center gap-2.5"
            style={{ paddingLeft: leftControlsInset() }}
          >
            <If when={!sidebarOpen() && !focusMode()}>
              <BaseButton
                accessibilityLabel={t("sidebar")}
                onPress={() => {
                  easeLayout(200);
                  sidebarOpen.set(true);
                }}
                class={`size-7 items-center justify-center rounded-(--radius) hover:bg-secondary/70 ${motion.colorFade}`}
              >
                <Icon name="panel-left" size={16} tone="muted" />
              </BaseButton>
            </If>
            <View class="flex-1 min-w-0 justify-center gap-0.5">
              <Text
                testID="header-title"
                role="header"
                class={`truncate text-base font-semibold text-foreground ${headingTracking()}`}
              >
                {t(activeTool())}
              </Text>
              <If when={cur()}>
                {(item) => {
                  const dims = () => {
                    const sz = sizeForItem(item());
                    return `${sz.w} × ${sz.h} px`;
                  };
                  return (
                    <View class="h-4.5 flex-row items-center gap-1.5 min-w-0 overflow-hidden">
                      <Text class="min-w-0 shrink truncate text-xs text-muted-foreground">
                        {item().fileName}
                      </Text>
                      <Text class="text-xs text-muted-foreground">·</Text>
                      <Text
                        class="text-xs text-muted-foreground whitespace-nowrap"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        {dims()}
                      </Text>
                    </View>
                  );
                }}
              </If>
            </View>
          </View>

          {/* Center: Reserved w-52 slot so left/right header zones never resize across tools */}
          <View class="w-52 shrink-0 items-center justify-center">
            <If when={activeTool() === "cut" && cur()}>
              <SegmentedTabs<PreviewMode>
                label={t("compare")}
                value={previewMode()}
                onChange={previewMode.set}
                options={[
                  { value: "source", label: t("source") },
                  { value: "compare", label: t("compare") },
                  { value: "result", label: t("result") },
                ]}
                class="w-52"
              />
            </If>
          </View>

          {/* Keep both actions at their natural width, even with longer translations. */}
          <View class="min-w-36 grow shrink-0 flex-row items-center justify-end gap-1.5">
            <If when={cur()}>
              <Button
                testID="header-add"
                label={t("add")}
                variant="secondary"
                icon="plus"
                onPress={() => void pickImagesFromDialog()}
                class="h-8.5 px-3"
              />
              <MenuButton
                accessibilityLabel={t("more")}
                items={[
                  { id: "reset", label: t("resetTool") },
                  { id: "shortcut", label: t("shortcut") },
                  { id: "logs", label: t("logs") },
                  { id: "guide", label: t("welcomeGuide") },
                  { id: "clear", label: t("clear"), destructive: true },
                ]}
                onSelect={({ id }) => {
                  if (id === "reset") resetCurrentTool();
                  else if (id === "shortcut") openSecondaryModal("shortcuts", false);
                  else if (id === "logs") openSecondaryModal("logs", false);
                  else if (id === "guide") openOnboarding();
                  else if (id === "clear") clearQueue();
                }}
                class={`size-8.5 items-center justify-center rounded-(--radius) hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
              >
                <Icon name="more" size={16} tone="muted" />
              </MenuButton>
            </If>
          </View>
        </View>

        {/* Center Image Canvas */}
        <Stage onPickFiles={() => void pickImagesFromDialog()} />

        {/* Unified Single-Row Studio Dock (hidden in focus mode or empty queue; h-2 aligns Stage bottom with Sidebar m-2) */}
        <If when={cur() && !focusMode()} else={<View class="h-2" />}>
          <StudioDock />
        </If>

        {/* Non-blocking Floating Toast centered over the main workspace (click to dismiss) */}
        <If when={!hasModal() ? toastNotice() : null}>
          {(toast) => (
            <View class="absolute top-18 inset-x-0 flex-row justify-center pointer-events-none">
              <View
                onPress={dismissToast}
                class="flex-row items-center gap-2.5 rounded-xl border border-border bg-popover/92 px-4 py-2 shadow-lg pointer-events-auto"
                style={{ backdropFilter: "blur(14px)" }}
              >
                <Text
                  class={`text-xs font-medium ${
                    toast().tone === "error"
                      ? "text-destructive"
                      : toast().tone === "success"
                        ? "text-success"
                        : "text-popover-foreground"
                  }`}
                >
                  {toast().text}
                </Text>
                <If when={toast().canUndo}>
                  <Button
                    label={t("undo")}
                    variant="ghost"
                    size="sm"
                    onPress={undoQueueChange}
                  />
                </If>
              </View>
            </View>
          )}
        </If>
      </View>

      {/* Modals */}
      <OnboardingDialog onPickFiles={() => void pickImagesFromDialog()} />
      <SettingsDialog />
      <ExportDialog />
      <SecondaryDialogs />
    </View>
  );
}

mount(() => (
  <Window
    id="main"
    title="Foldjay"
    titleBar={
      platform.os === "macos"
        ? { style: "hidden", height: 48, controlsOffset: { x: 22, y: 20 } }
        : { style: "hidden", height: 56 }
    }
    defaultSize={{ width: 1160, height: 760 }}
    minSize={{ width: 920, height: 620 }}
    defaultPosition="center"
  >
    {App}
  </Window>
));
