import { Text, View } from "nsh";
import { Switch as BaseSwitch } from "nsh/base";
import { motion } from "./motion";

export function Switch(props: {
  label?: string;
  accessibilityLabel?: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  compact?: boolean;
  class?: string;
}) {
  const control = (
    <BaseSwitch
      checked={props.checked}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel ?? props.label ?? "Toggle"}
      onChange={({ checked }) => props.onChange(checked)}
      class="flex-row items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring"
      trackClass={`h-5 w-9 flex-row items-center rounded-full bg-input p-0.5 checked:bg-primary disabled:opacity-50 ${motion.switchTrack}`}
      thumbClass={`size-4 rounded-full bg-white checked:bg-primary-foreground shadow-xs checked:translate-x-4 ${motion.switchThumb}`}
    />
  );

  if (props.compact) {
    return (
      <View class={`flex-row items-center gap-2 ${props.class ?? ""}`}>
        {control}
        <If when={props.label}>
          {(lbl) => <Text class="text-sm font-medium text-foreground whitespace-nowrap">{lbl()}</Text>}
        </If>
      </View>
    );
  }

  return (
    <View class={`flex-row items-center justify-between gap-3 ${props.class ?? ""}`}>
      <If when={props.label}>
        {(lbl) => (
          <View class="flex-1 gap-0.5">
            <Text class="text-sm font-medium text-foreground">{lbl()}</Text>
            <If when={props.description}>
              {(desc) => <Text class="text-xs text-muted-foreground">{desc()}</Text>}
            </If>
          </View>
        )}
      </If>
      {control}
    </View>
  );
}
