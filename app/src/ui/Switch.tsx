import { Text, View } from "nsh";
import { Switch as BaseSwitch } from "nsh/base";
import { motion } from "./motion";

export function Switch(props: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  class?: string;
}) {
  return (
    <View class={`flex-row items-center justify-between gap-3 ${props.class ?? ""}`}>
      <View class="flex-1 gap-0.5">
        <Text class="text-sm font-medium text-foreground">{props.label}</Text>
        <If when={props.description}>
          {(desc) => <Text class="text-xs text-muted-foreground">{desc()}</Text>}
        </If>
      </View>
      <BaseSwitch
        checked={props.checked}
        disabled={props.disabled}
        accessibilityLabel={props.label}
        onChange={({ checked }) => props.onChange(checked)}
        class="flex-row items-center focus-visible:ring-2 focus-visible:ring-ring rounded-full"
        trackClass={`h-5 w-9 flex-row items-center rounded-full bg-input p-0.5 checked:bg-primary disabled:opacity-50 ${motion.switchTrack}`}
        thumbClass={`size-4 rounded-full bg-card shadow-xs checked:translate-x-4 ${motion.switchThumb}`}
      />
    </View>
  );
}
