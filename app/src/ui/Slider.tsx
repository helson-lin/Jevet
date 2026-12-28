import { Text, View } from "nsh";
import { Slider as BaseSlider } from "nsh/base";

export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  valueLabel?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  class?: string;
}) {
  return (
    <View class={`gap-1.5 ${props.class ?? ""}`}>
      <View class="flex-row items-center justify-between">
        <Text class="text-xs font-medium text-foreground">{props.label}</Text>
        <Text class="text-xs font-mono text-muted-foreground">
          {props.valueLabel ?? String(props.value)}
        </Text>
      </View>
      <BaseSlider
        value={props.value}
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        disabled={props.disabled}
        accessibilityLabel={props.label}
        onChange={({ value }) => {
          if (typeof value === "number") props.onChange(value);
        }}
        trackClass="h-5 justify-center"
        indicatorClass="h-1.5 rounded-full bg-muted"
        rangeClass="rounded-full bg-primary"
        thumbClass="size-4 rounded-full border border-primary bg-card shadow-xs hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      />
    </View>
  );
}
