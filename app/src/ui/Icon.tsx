import type { ImageAsset } from "nsh";
import { Image, token } from "nsh";

import checkIcon from "../../assets/icons/check.svg";
import chevronDownIcon from "../../assets/icons/chevron-down.svg";
import cpuIcon from "../../assets/icons/cpu.svg";
import folderIcon from "../../assets/icons/folder.svg";
import imageIcon from "../../assets/icons/image.svg";
import refreshIcon from "../../assets/icons/refresh.svg";
import scissorsIcon from "../../assets/icons/scissors.svg";
import settingsIcon from "../../assets/icons/settings.svg";
import sparklesIcon from "../../assets/icons/sparkles.svg";
import terminalIcon from "../../assets/icons/terminal.svg";
import trashIcon from "../../assets/icons/trash.svg";
import uploadIcon from "../../assets/icons/upload.svg";

const ICONS = {
  check: checkIcon,
  "chevron-down": chevronDownIcon,
  cpu: cpuIcon,
  folder: folderIcon,
  image: imageIcon,
  refresh: refreshIcon,
  scissors: scissorsIcon,
  settings: settingsIcon,
  sparkles: sparklesIcon,
  terminal: terminalIcon,
  trash: trashIcon,
  upload: uploadIcon,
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
  | "destructive";

function toneToToken(tone: IconTone): string {
  switch (tone) {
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
  return (
    <Image
      src={ICONS[props.name]}
      accessible={false}
      style={{
        width: size(),
        height: size(),
        tintColor: toneToToken(props.tone ?? "foreground"),
      }}
    />
  );
}
