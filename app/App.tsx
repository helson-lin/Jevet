import { keymap, mount, platform, signal, Text, View } from "nsh";
import { Button as BaseButton, MenuButton, Scrollbar } from "nsh/base";
import { FileDialog, isAvailable as desktopAvailable, titleBar, Window } from "nsh/desktop";
import { DockedInspector } from "./src/components/DockedInspector";
import { ExportDialog } from "./src/components/ExportDialog";
import { OnboardingDialog } from "./src/components/OnboardingDialog";
import { SecondaryDialogs } from "./src/components/SecondaryDialogs";
import { SettingsDialog } from "./src/components/SettingsDialog";
import { Sidebar } from "./src/components/Sidebar";
import { Stage } from "./src/components/Stage";
import { WorkflowCanvas } from "./src/components/WorkflowCanvas";
import { WorkflowInspector } from "./src/components/WorkflowInspector";
import { WorkflowJsonDialog } from "./src/components/WorkflowJsonDialog";
import { headingTracking, t } from "./src/i18n";
import {
  activeTool,
  addFiles,
  bootstrapStore,
  checkAppUpdates,
  clearQueue,
  copyCurrentResultToClipboard,
  currentItem,
  dismissToast,
  drawerOpen,
  edgeEditorOpen,
  exportBusy,
  exportCurrentAlphaMask,
  exportDialogBatch,
  exportDialogOpen,
  focusMode,
  holdOriginal,
  inspectorOpen,
  middleEllipsis,
  onboardingOpen,
  openOnboarding,
  openSecondaryModal,
  openSettingsModal,
  pasteFromClipboard,
  type PreviewMode,
  previewMode,
  queue,
  resetCurrentTool,
  saveCustomRecipe,
  secondaryDialog,
  selectOffset,
  settingsOpen,
  sidebarOpen,
  sizeForItem,
  toastNotice,
  undoQueueChange,
  workspaceMode,
} from "./src/store/appStore";
import {
  activeWorkflow,
  runWorkflowQueue,
  workflowDisplayName,
  workflowJsonModalOpen,
  workflowRunBusy,
} from "./src/store/workflowStore";
import { Button, easeLayout, Icon, motion, SegmentedTabs, Spinner, tip } from "./src/ui";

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

function isModalOpen(): boolean {
  return (
    settingsOpen() ||
    exportDialogOpen() ||
    onboardingOpen() ||
    workflowJsonModalOpen() ||
    secondaryDialog() !== null
  );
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
        if (!isModalOpen()) void pickImagesFromDialog();
      });
      keymap.bind("mod+e", () => {
        if (currentItem() && !isModalOpen()) {
          exportDialogBatch.set(false);
          exportDialogOpen.set(true);
        }
      });
      keymap.bind("mod+,", () => {
        openSettingsModal("general");
      });
      keymap.bind(
        "mod+v",
        () => {
          if (!isModalOpen()) void pasteFromClipboard();
        },
        { when: "notEditing" },
      );
      keymap.bind(
        "mod+c",
        () => {
          if (currentItem() && !isModalOpen()) void copyCurrentResultToClipboard();
        },
        { when: "notEditing" },
      );
      keymap.bind(
        "i",
        () => {
          if (currentItem() && !isModalOpen()) {
            easeLayout(180);
            inspectorOpen.set(!inspectorOpen());
          }
        },
        { when: "notEditing" },
      );
      keymap.bind(
        "space",
        () => {
          if (currentItem() && !isModalOpen()) {
            holdOriginal.set(!holdOriginal());
          }
        },
        { when: "notEditing" },
      );
      keymap.bind(
        "up",
        () => {
          if (!isModalOpen()) selectOffset(-1);
        },
        { when: "notEditing" },
      );
      keymap.bind(
        "down",
        () => {
          if (!isModalOpen()) selectOffset(1);
        },
        { when: "notEditing" },
      );
      keymap.bind("escape", () => {
        if (holdOriginal()) {
          holdOriginal.set(false);
        } else if (drawerOpen()) {
          easeLayout(180);
          drawerOpen.set(false);
        } else if (focusMode()) {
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

  const windowWidth = signal(1160);
  const cur = () => currentItem();
  const hasModal = () => isModalOpen();

  // Compact mode (<1040pt): when both Stage + Right Inspector are active (non-empty queue),
  // Left Sidebar automatically switches to an overlay drawer so Stage never squeezes below ~620pt.
  const isCompact = () => windowWidth() < 1040;
  const showInspector = () =>
    (!!cur() || workspaceMode() === "workflow") && inspectorOpen() && !focusMode();
  const useCompactDrawer = () => isCompact() && showInspector();
  const showInlineSidebar = () => sidebarOpen() && !focusMode() && !useCompactDrawer();

  const toggleLeftSidebar = () => {
    easeLayout(180);
    if (useCompactDrawer()) {
      drawerOpen.set(!drawerOpen());
    } else {
      sidebarOpen.set(!sidebarOpen());
    }
  };

  // macOS traffic-light clearance in Unified Top Bar left track
  const leftControlsInset = () => {
    const left = desktopAvailable ? titleBar().left : 0;
    if (left > 0) return Math.max(0, left - 4);
    return platform.os === "macos" ? 74 : 0;
  };

  // Windows caption button clearance in Unified Top Bar right track
  const rightControlsInset = () => {
    const right = desktopAvailable ? titleBar().right : 0;
    const controls = right || (platform.os === "windows" ? 3 * 46 : 0);
    return Math.max(12, controls + 12);
  };

  // Show compare SegmentedTabs for Cutout, Compress, and Workflow modes whenever an image is loaded
  const showCompareTabs = () =>
    !!cur() &&
    (workspaceMode() === "workflow" ||
      (workspaceMode() === "tool" && (activeTool() === "cut" || activeTool() === "compress")));

  // Persistent Header Export CTA whenever the Right Inspector is collapsed or in Focus Mode
  const showHeaderExport = () => !!cur() && (!inspectorOpen() || focusMode());

  const openExport = (batchMode: boolean) => {
    exportDialogBatch.set(batchMode);
    exportDialogOpen.set(true);
  };

  return (
    <View
      onLayout={({ bounds }) => {
        if (bounds.size.width > 0) windowWidth.set(bounds.size.width);
      }}
      class="flex-1 bg-background relative"
    >
      {/* Unified Full-Width Top Bar (52px macOS / 56px Windows to match caption buttons, synced with equal-height 3-column body) */}
      <View
        testID="unified-topbar"
        desktop={{ windowDrag: true }}
        class={`${platform.os === "windows" ? "h-14" : "h-13"} flex-row items-center gap-2 pl-2 shrink-0`}
        style={{ paddingRight: rightControlsInset() }}
      >
        {/* Track 1: Brand + Sidebar Toggle (synced to 208px when sidebar is inline) */}
        <View
          class="h-full flex-row items-center justify-between shrink-0"
          style={
            showInlineSidebar()
              ? { width: 208, paddingLeft: leftControlsInset() }
              : { paddingLeft: leftControlsInset() }
          }
        >
          <If
            when={platform.os === "macos"}
            else={
              <View class="flex-row items-center gap-2 pl-1">
                <BaseButton
                  accessibilityLabel={t("sidebar")}
                  onPress={toggleLeftSidebar}
                  class={`size-7.5 items-center justify-center rounded-(--radius) hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
                >
                  <Icon name="panel-left" size={15.5} tone="muted" />
                </BaseButton>
                <View class="flex-row items-center gap-1.5">
                  <Icon name="logo" size={22} tone="raw" />
                  <Text class="text-[15px] font-bold tracking-tight text-foreground whitespace-nowrap">
                    Foldjay
                  </Text>
                </View>
              </View>
            }
          >
            <View class="flex-row items-center gap-1.5 min-w-0">
              <Icon name="logo" size={22} tone="raw" />
              <Text class="text-[15px] font-bold tracking-tight text-foreground whitespace-nowrap">
                Foldjay
              </Text>
            </View>
            <BaseButton
              accessibilityLabel={t("sidebar")}
              onPress={toggleLeftSidebar}
              class={`size-7.5 items-center justify-center rounded-(--radius) hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
            >
              <Icon name="panel-left" size={15.5} tone="muted" />
            </BaseButton>
          </If>
        </View>

        {/* Track 2: Stage-Aligned Center Track (Title+Dims left · Optically Centered Compare Tabs) */}
        <View class="flex-1 min-w-0 h-full flex-row items-center gap-2 px-1">
          <View class="flex-1 min-w-0 justify-center gap-0.5">
            <View class="flex-row items-center gap-1.5 min-w-0">
              <Text
                testID="header-title"
                role="header"
                class={`truncate text-sm font-semibold text-foreground ${headingTracking()}`}
              >
                {workspaceMode() === "workflow"
                  ? workflowDisplayName(activeWorkflow())
                  : t(activeTool())}
              </Text>
              <If when={workspaceMode() === "workflow"}>
                <View class="rounded bg-secondary px-1.5 py-0.5 shrink-0">
                  <Text
                    class="text-[10px] font-medium text-muted-foreground"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {`${activeWorkflow().steps.filter((s) => s.enabled).length} ${t("workflowStepsUnit")}`}
                  </Text>
                </View>
              </If>
            </View>
            <If when={cur()}>
              {(item) => {
                const dims = () => {
                  const sz = sizeForItem(item());
                  return `${sz.w} × ${sz.h} px`;
                };
                return (
                  <View class="h-4 flex-row items-center gap-1.5 min-w-0 overflow-hidden">
                    <Text class="min-w-0 shrink truncate text-[11px] text-muted-foreground">
                      {middleEllipsis(item().fileName, 22)}
                    </Text>
                    <Text class="text-[11px] text-muted-foreground">·</Text>
                    <Text
                      class="text-[11px] text-muted-foreground whitespace-nowrap"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {dims()}
                    </Text>
                  </View>
                );
              }}
            </If>
          </View>

          <If when={showCompareTabs()}>
            <View class="w-46 shrink-0 items-center justify-center">
              <SegmentedTabs<PreviewMode>
                label={t("compare")}
                value={previewMode()}
                onChange={previewMode.set}
                options={[
                  { value: "source", label: t("source") },
                  { value: "compare", label: t("compare") },
                  { value: "result", label: t("result") },
                ]}
                class="w-46"
              />
            </View>
          </If>
        </View>

        {/* Track 3: Right Actions (Persistent Header Export when Inspector collapsed, Add, Inspector Toggle, More) */}
        <View class="shrink-0 flex-row items-center justify-end gap-1.5">
          <If when={showHeaderExport()}>
            <View
              testID="header-export-cta"
              class="h-8 flex-row items-center overflow-hidden rounded-[8px] bg-primary shadow-xs"
            >
              <BaseButton
                disabled={exportBusy() || workflowRunBusy()}
                accessibilityLabel={workspaceMode() === "workflow" ? t("runWorkflow") : t("export")}
                onPress={() => {
                  if (workspaceMode() === "workflow") void runWorkflowQueue(false);
                  else openExport(false);
                }}
                class={`relative h-8 flex-row items-center gap-1.5 px-3 hover:opacity-90 disabled:opacity-50 ${motion.colorFade}`}
              >
                <If
                  when={!(exportBusy() || workflowRunBusy())}
                  else={<Spinner size={12} tone="primary-foreground" />}
                >
                  <Icon name="export" size={13} tone="primary-foreground" />
                </If>
                <Text class="text-xs font-semibold text-primary-foreground whitespace-nowrap">
                  {workspaceMode() === "workflow" ? t("runWorkflow") : t("exportShort")}
                </Text>
              </BaseButton>
              <View class="h-4 w-px bg-primary-foreground/20" />
              <MenuButton
                disabled={exportBusy() || workflowRunBusy()}
                accessibilityLabel={t("exportOptions")}
                items={[
                  { id: "one", label: workspaceMode() === "workflow" ? t("runWorkflowOne") : t("one") },
                  ...(queue().length > 1
                    ? [
                        {
                          id: "all",
                          label: `${workspaceMode() === "workflow" ? t("runWorkflowAll") : t("all")} (${queue().length})`,
                        },
                      ]
                    : []),
                  { id: "copy", label: t("copyResult") },
                  ...(workspaceMode() === "tool" && activeTool() === "cut"
                    ? [{ id: "mask", label: t("exportMask") }]
                    : []),
                ]}
                onSelect={({ id }) => {
                  if (id === "one") {
                    if (workspaceMode() === "workflow") void runWorkflowQueue(false);
                    else openExport(false);
                  } else if (id === "all") {
                    if (workspaceMode() === "workflow") void runWorkflowQueue(true);
                    else openExport(true);
                  } else if (id === "copy") void copyCurrentResultToClipboard();
                  else if (id === "mask") void exportCurrentAlphaMask();
                }}
                class="h-8 w-7 items-center justify-center hover:opacity-90"
              >
                <Icon name="chevron-down" size={12} tone="primary-foreground" />
              </MenuButton>
            </View>
          </If>

          <If when={cur() || workspaceMode() === "workflow"}>
            <BaseButton
              testID="inspector-toggle"
              tooltip={tip(t("toggleInspector"), "bottom")}
              accessibilityLabel={t("toggleInspector")}
              accessibilityState={{ pressed: inspectorOpen() }}
              onPress={() => {
                easeLayout(180);
                if (focusMode()) focusMode.set(false);
                inspectorOpen.set(!inspectorOpen());
              }}
              class={`size-8 items-center justify-center rounded-(--radius) border focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade} ${
                inspectorOpen() && !focusMode()
                  ? "border-border bg-secondary/90"
                  : "border-transparent hover:bg-secondary/80"
              }`}
            >
              <Icon
                name="panel-right"
                size={15.5}
                tone={inspectorOpen() && !focusMode() ? "foreground" : "muted"}
              />
            </BaseButton>
            <MenuButton
              accessibilityLabel={t("more")}
              items={[
                { id: "copy", label: t("copyResult") },
                { id: "paste", label: t("pasteImage") },
                { id: "saveRecipe", label: t("saveRecipe") },
                { id: "reset", label: t("resetTool") },
                { id: "update", label: t("checkUpdates") },
                { id: "shortcut", label: t("shortcut") },
                { id: "logs", label: t("logs") },
                { id: "guide", label: t("welcomeGuide") },
                { id: "clear", label: t("clear"), destructive: true },
              ]}
              onSelect={({ id }) => {
                if (id === "copy") void copyCurrentResultToClipboard();
                else if (id === "paste") void pasteFromClipboard();
                else if (id === "saveRecipe") void saveCustomRecipe();
                else if (id === "reset") resetCurrentTool();
                else if (id === "update") void checkAppUpdates(false);
                else if (id === "shortcut") openSecondaryModal("shortcuts", false);
                else if (id === "logs") openSecondaryModal("logs", false);
                else if (id === "guide") openOnboarding();
                else if (id === "clear") clearQueue();
              }}
              class={`size-8 items-center justify-center rounded-(--radius) hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
            >
              <Icon name="more" size={15.5} tone="muted" />
            </MenuButton>
          </If>
        </View>
      </View>

      {/* Equal-Height 3-Column Body Row: Sidebar (208px) + Pure Stage (flex-1) + Docked Inspector (256/248px) */}
      <View class="flex-1 min-h-0 flex-row gap-2 px-2 pb-2 relative">
        <If when={showInlineSidebar()}>
          <Sidebar onPickFiles={() => void pickImagesFromDialog()} />
        </If>

        {/* Center Region: Image Darkroom Stage (tools) OR Visual Workflow Pipeline Canvas (workflows) */}
        <View class="flex-1 min-w-0 min-h-0 relative">
          <If
            when={workspaceMode() === "workflow"}
            else={<Stage onPickFiles={() => void pickImagesFromDialog()} />}
          >
            <WorkflowCanvas onPickFiles={() => void pickImagesFromDialog()} />
          </If>

          {/* Non-blocking Floating Toast anchored above Zoom Pill inside Stage */}
          <If when={!hasModal() ? toastNotice() : null}>
            {(toast) => (
              <View class="absolute bottom-16 inset-x-0 flex-row justify-center pointer-events-none z-20">
                <View
                  onPress={dismissToast}
                  class="flex-row items-center gap-2.5 rounded-xl border border-border bg-popover/94 px-3.5 py-2 shadow-lg pointer-events-auto"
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
                  <If when={toast().actionLabel && toast().onAction}>
                    <Button
                      label={toast().actionLabel!}
                      variant="secondary"
                      size="sm"
                      onPress={() => {
                        const fn = toast().onAction;
                        dismissToast();
                        if (fn) fn();
                      }}
                    />
                  </If>
                </View>
              </View>
            )}
          </If>
        </View>

        <If when={showInspector()}>
          <If
            when={workspaceMode() === "workflow"}
            else={<DockedInspector compact={isCompact()} />}
          >
            <WorkflowInspector compact={isCompact()} />
          </If>
        </If>

        {/* Compact Mode (<1040pt) Left Overlay Drawer */}
        <If when={drawerOpen() && useCompactDrawer() && !focusMode()}>
          <View
            onPress={() => {
              easeLayout(180);
              drawerOpen.set(false);
            }}
            class="absolute inset-0 z-30 bg-black/40"
          />
          <View class="absolute top-0 bottom-2 left-2 z-40">
            <Sidebar isDrawer onPickFiles={() => void pickImagesFromDialog()} />
          </View>
        </If>
      </View>

      {/* Modals */}
      <OnboardingDialog onPickFiles={() => void pickImagesFromDialog()} />
      <SettingsDialog />
      <ExportDialog />
      <WorkflowJsonDialog />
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
        ? { style: "hidden", height: 52, controlsOffset: { x: 18, y: 18 } }
        : { style: "hidden", height: 56 }
    }
    defaultSize={{ width: 1160, height: 760 }}
    minSize={{ width: 920, height: 620 }}
    defaultPosition="center"
  >
    {App}
  </Window>
));
