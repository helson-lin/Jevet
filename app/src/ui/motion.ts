import { LayoutAnimation } from "nsh";

/**
 * Centralized motion tokens and native Tailwind transition classes for Foldjay UI.
 * All transitions automatically respect platform reduced-motion preferences in NSH.
 */
export const motion = {
  controlPress: "transition duration-150 active:scale-[0.98]",
  colorFade: "transition-colors duration-150",
  opacityFade: "transition-opacity duration-150",
  popupTransition: "transition duration-150",
  popupStart: "opacity-0 scale-95",
  popupEnd: "opacity-0 scale-95",
  switchTrack: "transition-colors duration-150",
  switchThumb: "transition-transform duration-150",
  progressFill: "transition-all duration-200",
} as const;

/**
 * Smoothly eases genuine layout geometry changes (sidebar collapse, focus mode,
 * collapsible sections) so surfaces glide instead of snapping.
 */
export function easeLayout(duration = 200): void {
  try {
    LayoutAnimation.configureNext({
      duration,
      update: { type: "easeOut" },
      create: { type: "easeOut", property: "opacity" },
      delete: { type: "easeOut", property: "opacity" },
    });
  } catch {
    // Safe no-op in environments without native layout animation support
  }
}
