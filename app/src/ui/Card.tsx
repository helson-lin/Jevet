import type { JSX } from "nsh";
import { Text, View } from "nsh";

export function Card(props: {
  title?: string;
  description?: string;
  action?: JSX.Element;
  class?: string;
  children?: JSX.Element;
}) {
  return (
    <View
      class={`gap-3 rounded-(--radius-card) border border-border bg-card p-4 ${props.class ?? ""}`}
    >
      <If when={props.title || props.action}>
        <View class="flex-row items-center justify-between gap-2">
          <View class="flex-1 min-w-0 gap-0.5">
            <If when={props.title}>
              {(title) => (
                <Text class="text-sm font-semibold text-card-foreground">{title()}</Text>
              )}
            </If>
            <If when={props.description}>
              {(desc) => <Text class="text-xs text-muted-foreground">{desc()}</Text>}
            </If>
          </View>
          {props.action}
        </View>
      </If>
      {props.children}
    </View>
  );
}

export function SectionHeader(props: {
  title: string;
  subtitle?: string;
  action?: JSX.Element;
}) {
  return (
    <View class="flex-row items-center justify-between gap-4 border-b border-border px-6 py-4">
      <View class="flex-1 min-w-0 gap-0.5">
        <Text role="header" class="text-lg font-semibold text-foreground">
          {props.title}
        </Text>
        <If when={props.subtitle}>
          {(sub) => <Text class="text-xs text-muted-foreground">{sub()}</Text>}
        </If>
      </View>
      {props.action}
    </View>
  );
}
