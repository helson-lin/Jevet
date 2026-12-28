import { mount, Text, View } from "nsh";
import { Window } from "nsh/desktop";
import { CompressPage } from "./src/pages/CompressPage";
import { LogsPage } from "./src/pages/LogsPage";
import { ModelsPage } from "./src/pages/ModelsPage";
import { RemoveBgPage } from "./src/pages/RemoveBgPage";
import { SettingsPage } from "./src/pages/SettingsPage";
import {
  activeSection,
  bannerMessage,
  bootstrapStore,
  compressTasks,
  coreStatus,
  cutoutTasks,
  logs,
  type NavSection,
} from "./src/store/appStore";
import { Badge, Button, Icon, type NavTabItem, SidebarTabs } from "./src/ui";

let bootstrapped = false;
function ensureBootstrapped(): void {
  if (bootstrapped) return;
  bootstrapped = true;
  void bootstrapStore();
}

export function App() {
  ensureBootstrapped();

  const navItems = (): NavTabItem<NavSection>[] => [
    {
      id: "compress",
      label: "Compress",
      icon: "image",
      badge: compressTasks().length > 0 ? String(compressTasks().length) : undefined,
    },
    {
      id: "removeBg",
      label: "Remove BG",
      icon: "scissors",
      badge: cutoutTasks().length > 0 ? String(cutoutTasks().length) : undefined,
    },
    {
      id: "models",
      label: "Models",
      icon: "cpu",
    },
    {
      id: "settings",
      label: "Settings",
      icon: "settings",
    },
    {
      id: "logs",
      label: "Logs",
      icon: "terminal",
      badge: logs().length > 0 ? String(logs().length) : undefined,
    },
  ];

  return (
    <View class="flex-1 flex-row bg-background">
      {/* Left Sidebar */}
      <View class="w-56 justify-between border-r border-sidebar-border bg-sidebar py-4">
        <View class="gap-4">
          <View class="flex-row items-center gap-2.5 px-4">
            <View class="size-8 items-center justify-center rounded-(--radius) bg-primary">
              <Icon name="sparkles" size={16} tone="primary-foreground" />
            </View>
            <View class="flex-1">
              <Text class="text-sm font-semibold text-sidebar-foreground">Jevet</Text>
              <Text class="text-xs text-muted-foreground">Blood + ONNX Studio</Text>
            </View>
          </View>

          <SidebarTabs<NavSection>
            items={navItems()}
            selected={activeSection()}
            onSelect={activeSection.set}
          />
        </View>

        <View class="gap-2 border-t border-sidebar-border px-4 pt-3">
          <View class="flex-row items-center justify-between">
            <Text class="text-xs text-muted-foreground">Blood Core</Text>
            <Badge
              label={coreStatus().coreLoaded ? `v${coreStatus().coreVersion}` : "Offline"}
              tone={coreStatus().coreLoaded ? "success" : "warning"}
            />
          </View>
          <View class="flex-row items-center justify-between">
            <Text class="text-xs text-muted-foreground">ONNX Runtime</Text>
            <Badge
              label={coreStatus().ortInitialized ? "Ready" : "Idle"}
              tone={coreStatus().ortInitialized ? "success" : "neutral"}
            />
          </View>
        </View>
      </View>

      {/* Main Workspace */}
      <View class="flex-1 bg-background">
        <If when={bannerMessage()}>
          {(banner) => (
            <View
              class={`flex-row items-center justify-between border-b border-border px-5 py-2 ${
                banner().tone === "error"
                  ? "bg-destructive/15"
                  : banner().tone === "success"
                    ? "bg-success-soft"
                    : "bg-accent"
              }`}
            >
              <Text
                class={`text-xs font-medium ${
                  banner().tone === "error"
                    ? "text-destructive"
                    : banner().tone === "success"
                      ? "text-success"
                      : "text-accent-foreground"
                }`}
              >
                {banner().text}
              </Text>
              <Button
                label="Dismiss"
                variant="ghost"
                size="sm"
                onPress={() => bannerMessage.set(null)}
              />
            </View>
          )}
        </If>

        <If when={activeSection() === "compress"}>
          <CompressPage />
        </If>
        <If when={activeSection() === "removeBg"}>
          <RemoveBgPage />
        </If>
        <If when={activeSection() === "models"}>
          <ModelsPage />
        </If>
        <If when={activeSection() === "settings"}>
          <SettingsPage />
        </If>
        <If when={activeSection() === "logs"}>
          <LogsPage />
        </If>
      </View>
    </View>
  );
}

mount(() => (
  <Window
    id="main"
    title="Jevet — Native Image & AI Cutout Studio"
    defaultSize={{ width: 1160, height: 760 }}
    minSize={{ width: 920, height: 620 }}
    defaultPosition="center"
  >
    {App}
  </Window>
));
