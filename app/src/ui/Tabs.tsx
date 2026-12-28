import { Text, View } from "nsh";
import { Tab as BaseTab, Tabs as BaseTabs } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import { motion } from "./motion";

export interface NavTabItem<T extends string = string> {
  id: T;
  label: string;
  icon: IconName;
  badge?: string;
}

export function SidebarTabs<T extends string>(props: {
  items: NavTabItem<T>[];
  selected: T;
  onSelect: (id: T) => void;
}) {
  return (
    <BaseTabs
      orientation="vertical"
      accessibilityLabel="Main navigation"
      class="gap-1 px-2"
      indicatorClass="inset-x-2 rounded-(--radius-inset) bg-accent"
    >
      <Each of={props.items} key={(item) => item.id}>
        {(item) => {
          const active = () => props.selected === item().id;
          return (
            <BaseTab
              selected={active()}
              onPress={() => props.onSelect(item().id)}
              accessibilityLabel={item().label}
              class={`group flex-row items-center gap-2.5 rounded-(--radius-inset) px-2.5 py-2 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
            >
              <Icon
                name={item().icon}
                size={16}
                tone={active() ? "accent-foreground" : "muted"}
              />
              <Text
                class={`flex-1 text-sm font-medium whitespace-nowrap ${
                  active()
                    ? "text-accent-foreground"
                    : "text-sidebar-foreground"
                }`}
              >
                {item().label}
              </Text>
              <If when={item().badge}>
                {(b) => (
                  <View class="rounded-full bg-muted px-1.5 py-0.5">
                    <Text
                      class="text-xs text-muted-foreground"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {b()}
                    </Text>
                  </View>
                )}
              </If>
            </BaseTab>
          );
        }}
      </Each>
    </BaseTabs>
  );
}

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
}

export function SegmentedTabs<T extends string>(props: {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  class?: string;
}) {
  return (
    <BaseTabs
      orientation="horizontal"
      accessibilityLabel={props.label}
      class={`flex-row rounded-(--radius) bg-muted p-1 ${props.class ?? ""}`}
      indicatorClass="inset-y-1 rounded-(--radius-inset) bg-card shadow-xs"
    >
      <Each of={props.options} key={(opt) => opt.value}>
        {(opt) => {
          const active = () => props.value === opt().value;
          return (
            <BaseTab
              selected={active()}
              onPress={() => props.onChange(opt().value)}
              accessibilityLabel={opt().label}
              class="flex-1 items-center justify-center rounded-(--radius-inset) px-3 py-1 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Text
                class={`text-xs whitespace-nowrap ${
                  active() ? "font-medium text-foreground" : "font-normal text-muted-foreground"
                }`}
              >
                {opt().label}
              </Text>
            </BaseTab>
          );
        }}
      </Each>
    </BaseTabs>
  );
}
