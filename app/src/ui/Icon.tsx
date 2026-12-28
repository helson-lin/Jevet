import type { ImageAsset } from "nsh";
import { Image, token } from "nsh";

import arrowLeftIcon from "../../assets/icons/arrow-left.svg";
import checkIcon from "../../assets/icons/check.svg";
import chevronDownIcon from "../../assets/icons/chevron-down.svg";
import chevronRightIcon from "../../assets/icons/chevron-right.svg";
import clipboardIcon from "../../assets/icons/clipboard.svg";
import compressIcon from "../../assets/icons/compress.svg";
import convertIcon from "../../assets/icons/convert.svg";
import copyIcon from "../../assets/icons/copy.svg";
import cpuIcon from "../../assets/icons/cpu.svg";
import dragIcon from "../../assets/icons/drag.svg";
import exportIcon from "../../assets/icons/export.svg";
import focusIcon from "../../assets/icons/focus.svg";
import folderIcon from "../../assets/icons/folder.svg";
import githubIcon from "../../assets/icons/github.svg";
import globeIcon from "../../assets/icons/globe.svg";
import imageIcon from "../../assets/icons/image.svg";
import keyboardIcon from "../../assets/icons/keyboard.svg";
import layersIcon from "../../assets/icons/layers.svg";
import linkIcon from "../../assets/icons/link.svg";
import loaderIcon from "../../assets/icons/loader.svg";
import logoIcon from "../../assets/icons/logo.svg";
import minusIcon from "../../assets/icons/minus.svg";
import moonIcon from "../../assets/icons/moon.svg";
import moreIcon from "../../assets/icons/more.svg";
import panelLeftIcon from "../../assets/icons/panel-left.svg";
import panelRightIcon from "../../assets/icons/panel-right.svg";
import plusIcon from "../../assets/icons/plus.svg";
import refreshIcon from "../../assets/icons/refresh.svg";
import resizeIcon from "../../assets/icons/resize.svg";
import scissorsIcon from "../../assets/icons/scissors.svg";
import settingsIcon from "../../assets/icons/settings.svg";
import shieldIcon from "../../assets/icons/shield.svg";
import slidersIcon from "../../assets/icons/sliders.svg";
import sparklesIcon from "../../assets/icons/sparkles.svg";
import sunIcon from "../../assets/icons/sun.svg";
import swapIcon from "../../assets/icons/swap.svg";
import terminalIcon from "../../assets/icons/terminal.svg";
import trashIcon from "../../assets/icons/trash.svg";
import unlinkIcon from "../../assets/icons/unlink.svg";
import uploadIcon from "../../assets/icons/upload.svg";
import wandIcon from "../../assets/icons/wand.svg";
import xIcon from "../../assets/icons/x.svg";

const ICONS = {
  "arrow-left": arrowLeftIcon,
  check: checkIcon,
  "chevron-down": chevronDownIcon,
  "chevron-right": chevronRightIcon,
  clipboard: clipboardIcon,
  compress: compressIcon,
  convert: convertIcon,
  copy: copyIcon,
  cpu: cpuIcon,
  drag: dragIcon,
  export: exportIcon,
  focus: focusIcon,
  folder: folderIcon,
  github: githubIcon,
  globe: globeIcon,
  image: imageIcon,
  keyboard: keyboardIcon,
  layers: layersIcon,
  link: linkIcon,
  loader: loaderIcon,
  logo: logoIcon,
  minus: minusIcon,
  moon: moonIcon,
  more: moreIcon,
  "panel-left": panelLeftIcon,
  "panel-right": panelRightIcon,
  plus: plusIcon,
  refresh: refreshIcon,
  resize: resizeIcon,
  scissors: scissorsIcon,
  settings: settingsIcon,
  shield: shieldIcon,
  sliders: slidersIcon,
  sparkles: sparklesIcon,
  sun: sunIcon,
  swap: swapIcon,
  terminal: terminalIcon,
  trash: trashIcon,
  unlink: unlinkIcon,
  upload: uploadIcon,
  wand: wandIcon,
  x: xIcon,
} satisfies Record<string, ImageAsset>;

export type IconName = keyof typeof ICONS;

export type IconTone =
  | "foreground"
  | "muted"
  | "primary"
  | "primary-foreground"
  | "accent-foreground"
  | "success"
  | "warning"
  | "destructive"
  | "white"
  | "dark-ink"
  | "raw";

function toneToToken(tone: IconTone): string | undefined {
  switch (tone) {
    case "raw":
      return undefined;
    case "white":
      return "#ffffff";
    case "dark-ink":
      return "#202124";
    case "muted":
      return token("muted-foreground");
    case "primary":
      return token("primary");
    case "primary-foreground":
      return token("primary-foreground");
    case "accent-foreground":
      return token("accent-foreground");
    case "success":
      return token("success");
    case "warning":
      return token("warning");
    case "destructive":
      return token("destructive");
    default:
      return token("foreground");
  }
}

export function Icon(props: {
  name: IconName;
  size?: number;
  tone?: IconTone;
}) {
  const size = () => props.size ?? 16;
  const tint = () => toneToToken(props.tone ?? "foreground");
  return (
    <Image
      src={ICONS[props.name]}
      accessible={false}
      style={
        tint()
          ? {
              width: size(),
              height: size(),
              tintColor: tint(),
            }
          : {
              width: size(),
              height: size(),
            }
      }
    />
  );
}
