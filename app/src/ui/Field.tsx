import type { InputRef, ViewRef } from "nsh";
import { signal, Text, View } from "nsh";
import { Input } from "nsh/base";

export function Field(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  help?: string;
  error?: string | null;
  disabled?: boolean;
  keyboardType?: "default" | "decimal-pad" | "email-address" | "url";
  onSubmit?: () => void;
  testID?: string;
  class?: string;
  ref?: (input: InputRef) => void;
}) {
  const hintRef = signal<ViewRef>();
  const message = () => props.error ?? props.help ?? null;

  return (
    <View class={`gap-1.5 ${props.class ?? ""}`}>
      <Text class="text-xs font-medium text-foreground">{props.label}</Text>
      <Input
        ref={props.ref}
        testID={props.testID}
        value={props.value}
        placeholder={props.placeholder}
        disabled={props.disabled}
        keyboardType={props.keyboardType}
        onChange={({ value }) => props.onChange(value)}
        onSubmit={() => props.onSubmit?.()}
        accessibilityLabel={props.label}
        accessibilityState={{ invalid: !!props.error }}
        accessibilityDescribedBy={message() ? (hintRef() ?? null) : null}
        class={`h-8 rounded-(--radius) border bg-background px-2.5 py-1 text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-50 ${
          props.error ? "border-destructive" : "border-input focus-visible:border-ring"
        }`}
      />
      <If when={message()}>
        {(msg) => (
          <Text
            ref={hintRef}
            class={`text-xs ${props.error ? "text-destructive" : "text-muted-foreground"}`}
          >
            {msg()}
          </Text>
        )}
      </If>
    </View>
  );
}
