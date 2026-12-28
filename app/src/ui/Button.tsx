import { Text, View } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconName, type IconTone } from "./Icon";
import { motion } from "./motion";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type ButtonSize = "sm" | "md";

function variantClasses(variant: ButtonVariant): string {
  switch (variant) {
    case "primary":
      return "bg-primary hover:bg-primary/90 active:bg-primary/80 border border-primary shadow-xs";
    case "destructive":
      return "bg-destructive hover:bg-destructive/90 active:bg-destructive/85 border border-destructive";
    case "ghost":
      return "bg-transparent hover:bg-muted active:bg-muted/80 border border-transparent";
    default:
      return "bg-card hover:bg-secondary active:bg-secondary/80 border border-border shadow-2xs";
  }
}

function labelClasses(variant: ButtonVariant, size: ButtonSize): string {
  const weight =
    variant === "primary" || variant === "destructive"
      ? "font-medium"
      : variant === "ghost"
        ? "font-normal"
        : size === "sm"
          ? "font-normal"
          : "font-medium";
  const textSize = size === "sm" ? "text-xs" : "text-sm";
  switch (variant) {
    case "primary":
      return `${textSize} ${weight} text-primary-foreground`;
    case "destructive":
      return `${textSize} ${weight} text-destructive-foreground`;
    case "ghost":
      return `${textSize} ${weight} text-muted-foreground`;
    default:
      return `${textSize} ${weight} text-secondary-foreground`;
  }
}

function iconTone(variant: ButtonVariant): IconTone {
  switch (variant) {
    case "primary":
    case "destructive":
      return "primary-foreground";
    default:
      return "foreground";
  }
}

export function Button(props: {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
  class?: string;
  onPress?: () => void;
}) {
  const variant = () => props.variant ?? "secondary";
  const sizeClass = () =>
    (props.size ?? "md") === "sm" ? "h-7 px-2.5" : "h-8 px-3.5";
  const gapClass = () => ((props.size ?? "md") === "sm" ? "gap-1.5" : "gap-2");

  return (
    <BaseButton
      disabled={props.disabled || props.busy}
      busy={props.busy}
      testID={props.testID}
      accessibilityLabel={props.label}
      onPress={props.onPress}
      class={`relative flex-row items-center justify-center rounded-(--radius) focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${motion.controlPress} ${sizeClass()} ${variantClasses(variant())} ${props.class ?? ""}`}
    >
      <View
        class={`flex-row items-center justify-center ${gapClass()} ${motion.opacityFade} ${
          props.busy ? "opacity-0" : "opacity-100"
        }`}
      >
        <If when={props.icon}>
          <Icon name={props.icon!} size={14} tone={iconTone(variant())} />
        </If>
        <Text class={`whitespace-nowrap ${labelClasses(variant(), props.size ?? "md")}`}>
          {props.label}
        </Text>
      </View>
      <If when={props.busy}>
        <View class="absolute inset-0 items-center justify-center pointer-events-none">
          <Spinner size={14} tone={iconTone(variant())} />
        </View>
      </If>
    </BaseButton>
  );
}
