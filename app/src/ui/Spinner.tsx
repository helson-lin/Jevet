import { View } from "nsh";
import { Icon, type IconTone } from "./Icon";

export function Spinner(props: {
  size?: number;
  tone?: IconTone;
  class?: string;
}) {
  const size = () => props.size ?? 16;
  return (
    <View
      class={`items-center justify-center animate-spin ${props.class ?? ""}`}
      style={{ width: size(), height: size() }}
    >
      <Icon name="loader" size={size()} tone={props.tone ?? "primary"} />
    </View>
  );
}
