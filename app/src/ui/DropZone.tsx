import { signal, Text, View } from "nsh";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { motion } from "./motion";

function uriToLocalPath(uri: string): string {
  if (!uri.startsWith("file://")) return uri;
  const raw = uri.slice("file://".length);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function DropZone(props: {
  title: string;
  subtitle: string;
  buttonLabel: string;
  onPickFiles: () => void;
  onDropPaths: (paths: string[]) => void;
  testID?: string;
  class?: string;
}) {
  const dragging = signal(false);

  return (
    <View
      testID={props.testID}
      onFileDragEnter={() => dragging.set(true)}
      onFileDragLeave={() => dragging.set(false)}
      onFileDrop={(e) => {
        dragging.set(false);
        const paths = e.uris.map(uriToLocalPath).filter((p) => p.length > 0);
        if (paths.length > 0) props.onDropPaths(paths);
      }}
      class={`items-center justify-center gap-2.5 rounded-(--radius-card) border border-dashed p-6 ${motion.colorFade} ${props.class ?? ""}`}
      classList={{
        "border-primary bg-accent": dragging(),
        "border-border bg-surface-inset": !dragging(),
      }}
    >
      <View class="size-10 items-center justify-center rounded-full bg-card border border-border">
        <Icon name="upload" size={18} tone={dragging() ? "primary" : "muted"} />
      </View>
      <View class="items-center gap-0.5">
        <Text class="text-sm font-medium text-foreground">{props.title}</Text>
        <Text class="text-xs text-muted-foreground">{props.subtitle}</Text>
      </View>
      <Button
        label={props.buttonLabel}
        variant="secondary"
        size="sm"
        icon="folder"
        onPress={props.onPickFiles}
      />
    </View>
  );
}
