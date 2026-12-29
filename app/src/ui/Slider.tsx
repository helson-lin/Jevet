import { Text, View } from "nsh";
import { Slider as BaseSlider } from "nsh/base";

export function Slider(props: {
  label?: string;
  accessibilityLabel?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  valueLabel?: string;
  inline?: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
  class?: string;
}) {
  const a11yLabel = () => props.accessibilityLabel ?? props.label ?? "Slider";

  const track = (
    <BaseSlider
      value={props.value}
      min={props.min}
      max={props.max}
      step={props.step ?? 1}
      disabled={props.disabled}
      accessibilityLabel={a11yLabel()}
      onChange={({ value }) => {
        if (typeof value === "number") props.onChange(value);
      }}
      class="flex-1"
      trackClass="h-5 justify-center"
      indicatorClass="h-1 rounded-full bg-input"
      rangeClass="h-1 rounded-full bg-primary"
      thumbClass="size-3.5 rounded-full border border-border bg-white shadow-sm hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    />
  );

  const badge = (
    <View class="min-w-11 h-6 items-center justify-center rounded-md border border-border bg-surface-inset px-1.5 shrink-0">
      <Text
        class="font-mono text-[11px] font-medium text-foreground"
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {props.valueLabel ?? String(props.value)}
      </Text>
    </View>
  );

  if (props.inline) {
    return (
      <View class={`flex-row items-center gap-2.5 ${props.class ?? ""}`}>
        <If when={props.label}>
          {(lbl) => <Text class="text-xs font-medium text-foreground whitespace-nowrap">{lbl()}</Text>}
        </If>
        {track}
        {badge}
      </View>
    );
  }

  return (
    <View class={`gap-1 ${props.class ?? ""}`}>
      <View class="flex-row items-center justify-between gap-2">
        <If when={props.label}>
          {(lbl) => <Text class="flex-1 min-w-0 truncate text-xs font-medium text-foreground">{lbl()}</Text>}
        </If>
        {badge}
      </View>
      {track}
    </View>
  );
}
