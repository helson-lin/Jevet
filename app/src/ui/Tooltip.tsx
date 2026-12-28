import { Text } from "nsh";
import { Tooltip as BaseTooltip } from "nsh/base";
import { motion } from "./motion";

/** Compact desktop tooltip bubble for icon buttons and terse studio controls. */
export function tip(text: string, placement: "top" | "bottom" = "top") {
  return (
    <BaseTooltip
      placement={placement}
      delay={350}
      offset={6}
      class={`rounded-md border border-border bg-popover px-2 py-1 shadow-md ${motion.popupTransition}`}
      startingClass={motion.popupStart}
      endingClass={motion.popupEnd}
    >
      <Text class="text-[11px] font-medium text-popover-foreground whitespace-nowrap">
        {text}
      </Text>
    </BaseTooltip>
  );
}
