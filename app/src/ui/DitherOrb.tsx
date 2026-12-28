import { Shader, signal, View } from "nsh";
import { DITHER_ORB_WGSL } from "./shaders";
import { Spinner } from "./Spinner";

/**
 * 1-bit Bayer dithered thinking orb powered by a native WGSL <Shader>.
 * Gracefully falls back to <Spinner /> if the host graphics pipeline rejects the shader.
 */
export function DitherOrb(props: { size?: number; paused?: boolean; class?: string }) {
  const failed = signal(false);
  const size = () => props.size ?? 20;

  return (
    <View
      class={`items-center justify-center overflow-hidden rounded-full ${props.class ?? ""}`}
      style={{ width: size(), height: size() }}
    >
      <If
        when={!failed()}
        else={<Spinner size={Math.max(12, size() - 4)} tone="white" />}
      >
        <Shader
          source={DITHER_ORB_WGSL}
          paused={props.paused}
          frameRate={60}
          onError={() => failed.set(true)}
          style={{ width: size(), height: size() }}
        />
      </If>
    </View>
  );
}
