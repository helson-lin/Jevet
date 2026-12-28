import { Text, View } from "nsh";
import { Select as BaseSelect, type SelectItem } from "nsh/base";
import { Icon } from "./Icon";
import { motion } from "./motion";

export type { SelectItem };

export function Select(props: {
  label: string;
  items: SelectItem[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  class?: string;
}) {
  const selectedTitle = () => {
    const match = props.items.find((item) => item.value === props.value);
    return match ? match.title : (props.placeholder ?? "Select…");
  };

  return (
    <View class={`gap-1.5 ${props.class ?? ""}`}>
      <Text class="text-xs font-medium text-foreground">{props.label}</Text>
      <BaseSelect
        items={props.items}
        value={props.value}
        disabled={props.disabled}
        placeholder={props.placeholder ?? "Select…"}
        accessibilityLabel={props.label}
        onChange={({ value }) => {
          if (value !== null) props.onChange(value);
        }}
        popupClass={`rounded-(--radius) border border-border bg-popover p-1 shadow-md ${motion.popupTransition}`}
        popupStartingClass={motion.popupStart}
        popupEndingClass={motion.popupEnd}
        listClass="max-h-60"
        itemClass="group flex-row items-center justify-between rounded-(--radius-inset) px-2.5 py-1.5 text-sm text-popover-foreground focus:bg-accent focus:text-accent-foreground selected:font-medium disabled:opacity-40"
        trigger={
          <View
            class={`h-8 flex-row items-center justify-between gap-2 rounded-(--radius) border border-input bg-background px-2.5 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade}`}
          >
            <Text class="flex-1 truncate text-sm text-foreground">{selectedTitle()}</Text>
            <Icon name="chevron-down" size={14} tone="muted" />
          </View>
        }
      />
    </View>
  );
}
