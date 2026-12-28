import { Text, View } from "nsh";
import { Select as BaseSelect, type SelectItem as BaseSelectItem } from "nsh/base";
import { Icon, type IconName } from "./Icon";
import { motion } from "./motion";

export interface SelectItem extends BaseSelectItem {
  /** Optional secondary specialty/description line rendered inside the dropdown menu. */
  subtitle?: string;
  /** Optional short right-aligned tag badge (e.g. "推荐", "人像", "极速"). */
  badge?: string;
}

export function Select(props: {
  label?: string;
  accessibilityLabel?: string;
  items: SelectItem[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  leadingIcon?: IconName;
  disabled?: boolean;
  compact?: boolean;
  heightClass?: string;
  popupClass?: string;
  placement?: "top" | "bottom";
  class?: string;
}) {
  const selectedTitle = () => {
    const match = props.items.find((item) => item.value === props.value);
    return match ? match.title : (props.placeholder ?? "Select…");
  };

  const hasRichItems = () => props.items.some((item) => Boolean(item.subtitle || item.badge));
  const a11yLabel = () => props.accessibilityLabel ?? props.label ?? "Select";
  const triggerHeight = () => props.heightClass ?? (props.compact ? "h-8" : "h-9");

  const control = (
    <BaseSelect
      items={props.items}
      value={props.value}
      disabled={props.disabled}
      placement={props.placement}
      placeholder={props.placeholder ?? "Select…"}
      accessibilityLabel={a11yLabel()}
      onChange={({ value }) => {
        if (value !== null) props.onChange(value);
      }}
      popupClass={`rounded-xl border border-border bg-popover p-1.5 shadow-lg ${motion.popupTransition} ${props.popupClass ?? ""}`}
      popupStartingClass={motion.popupStart}
      popupEndingClass={motion.popupEnd}
      listClass="max-h-104"
      groupClass="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground"
      itemClass={
        hasRichItems()
          ? "group rounded-(--radius-inset) px-2.5 py-2 text-sm text-popover-foreground focus:bg-primary focus:text-primary-foreground selected:bg-secondary/70 disabled:opacity-40"
          : `group flex-row items-center justify-between rounded-(--radius-inset) px-2.5 py-1.5 ${
              props.compact ? "text-[13px]" : "text-sm"
            } text-popover-foreground focus:bg-primary focus:text-primary-foreground selected:font-medium disabled:opacity-40`
      }
      renderItem={
        hasRichItems()
          ? (entry) => {
              const rich = props.items.find((it) => it.value === entry.value);
              return (
                <View class="flex-1 min-w-0 gap-0.5">
                  <View class="flex-row items-center justify-between gap-2">
                    <Text class="truncate text-sm font-medium text-popover-foreground group-focus:text-primary-foreground">
                      {entry.title}
                    </Text>
                    <If when={rich?.badge}>
                      {(tag) => (
                        <View class="rounded bg-secondary px-1.5 py-0.5 group-focus:bg-primary-foreground/18">
                          <Text
                            class="text-[11px] font-medium text-muted-foreground group-focus:text-primary-foreground whitespace-nowrap"
                            style={{ fontVariant: ["tabular-nums"] }}
                          >
                            {tag()}
                          </Text>
                        </View>
                      )}
                    </If>
                  </View>
                  <If when={rich?.subtitle}>
                    {(sub) => (
                      <Text class="truncate text-[11px] text-muted-foreground group-focus:text-primary-foreground/80">
                        {sub()}
                      </Text>
                    )}
                  </If>
                </View>
              );
            }
          : undefined
      }
      trigger={
        <View
          class={`${triggerHeight()} flex-row items-center justify-between gap-2 rounded-(--radius) border border-input bg-card px-2.5 hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring ${motion.colorFade} ${props.class ?? ""}`}
        >
          <If when={props.leadingIcon}>
            {(ic) => <Icon name={ic()} size={14} tone="muted" />}
          </If>
          <Text
            class={`flex-1 truncate text-foreground ${
              props.compact ? "text-[13px] font-normal" : "text-sm font-medium"
            }`}
          >
            {selectedTitle()}
          </Text>
          <Icon name="chevron-down" size={13} tone="muted" />
        </View>
      }
    />
  );

  return (
    <If when={props.label} else={control}>
      {(lbl) => (
        <View class="gap-1.5">
          <Text class="text-xs font-medium text-muted-foreground">{lbl()}</Text>
          {control}
        </View>
      )}
    </If>
  );
}
