/**
 * Centralized motion tokens and native Tailwind transition classes for Jevet UI.
 * All transitions automatically respect platform reduced-motion preferences in NSH.
 */
export const motion = {
  controlPress: "transition duration-150 active:scale-[0.98]",
  colorFade: "transition-colors duration-150",
  popupTransition: "transition duration-150",
  popupStart: "opacity-0 scale-95",
  popupEnd: "opacity-0 scale-95",
  switchTrack: "transition-colors duration-150",
  switchThumb: "transition-transform duration-150",
  progressFill: "transition-all duration-200",
} as const;
