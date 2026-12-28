import { Text, View } from "nsh";

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "destructive";

function containerClass(tone: BadgeTone): string {
  switch (tone) {
    case "primary":
      return "bg-accent border-primary/20";
    case "success":
      return "bg-success-soft border-success/20";
    case "warning":
      return "bg-warning-soft border-warning/20";
    case "destructive":
      return "bg-destructive/15 border-destructive/25";
    default:
      return "bg-muted border-border";
  }
}

function textClass(tone: BadgeTone): string {
  switch (tone) {
    case "primary":
      return "text-accent-foreground";
    case "success":
      return "text-success";
    case "warning":
      return "text-warning";
    case "destructive":
      return "text-destructive";
    default:
      return "text-muted-foreground";
  }
}

export function Badge(props: { label: string; tone?: BadgeTone; class?: string; labelClass?: string }) {
  const tone = () => props.tone ?? "neutral";
  return (
    <View
      class={`flex-row items-center justify-center rounded-(--radius-inset) border px-2 py-0.5 ${containerClass(tone())} ${props.class ?? ""}`}
    >
      <Text
        class={`text-[11px] font-medium whitespace-nowrap ${textClass(tone())} ${props.labelClass ?? ""}`}
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {props.label}
      </Text>
    </View>
  );
}
