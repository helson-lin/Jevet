import { Text, View } from "nsh";
import { Progress as BaseProgress } from "nsh/base";
import { motion } from "./motion";

export function ProgressBar(props: {
  label: string;
  value: number;
  caption?: string;
  class?: string;
}) {
  const clamped = () => Math.max(0, Math.min(100, Math.round(props.value)));
  return (
    <View class={`gap-1.5 ${props.class ?? ""}`}>
      <View class="flex-row items-center justify-between">
        <Text class="text-xs font-medium text-foreground">{props.label}</Text>
        <Text
          class="text-xs font-mono text-muted-foreground"
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {props.caption ?? `${clamped()}%`}
        </Text>
      </View>
      <BaseProgress
        value={clamped()}
        accessibilityLabel={props.label}
        trackClass="h-2 overflow-hidden rounded-full bg-muted"
        indicatorClass={`h-full rounded-full bg-primary ${motion.progressFill}`}
      />
    </View>
  );
}
