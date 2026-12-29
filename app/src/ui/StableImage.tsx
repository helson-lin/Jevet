import { Image, type ImageStyle, signal, type StyleProp } from "nsh";

/**
 * Flicker-free preview image that keeps the last decoded frame as `placeholder`
 * with `fadeDuration={0}` while a newly generated temp file swaps in.
 */
export function StableImage(props: {
  src: string;
  class?: string;
  style?: StyleProp<ImageStyle>;
}) {
  const settled = signal(props.src);

  return (
    <Image
      src={props.src}
      placeholder={settled()}
      fadeDuration={0}
      onLoad={() => {
        const next = props.src;
        if (next && next !== settled()) {
          settled.set(next);
        }
      }}
      class={props.class}
      style={props.style}
    />
  );
}
