import { Text, View } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon } from "./Icon";
import { motion } from "./motion";

export function Checkbox(props: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  class?: string;
}) {
  return (
    <BaseButton
      disabled={props.disabled}
      accessibilityLabel={props.label}
      onPress={() => props.onChange(!props.checked)}
      class={`flex-row items-center gap-2 rounded-md py-1 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${props.class ?? ""}`}
    >
      <View
        class={`size-4.5 items-center justify-center rounded-[5px] border ${motion.colorFade} ${
          props.checked ? "border-primary bg-primary" : "border-input bg-card"
        }`}
      >
        <If when={props.checked}>
          <Icon name="check" size={11} tone="primary-foreground" />
        </If>
      </View>
      <Text class="text-sm font-medium text-foreground whitespace-nowrap">{props.label}</Text>
    </BaseButton>
  );
}
