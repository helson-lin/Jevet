import { Shader, signal, Text, View } from "nsh";
import { Button as BaseButton, Input, Popover } from "nsh/base";
import { t } from "../i18n";
import { motion } from "./motion";
import { COLOR_HUE_WGSL, COLOR_SV_WGSL, COLOR_WHEEL_ICON_WGSL } from "./shaders";
import { tip } from "./Tooltip";

const QUICK_PALETTE = [
  "#ffffff",
  "#f5f5f7",
  "#161618",
  "#ef4444",
  "#f59e0b",
  "#10b981",
  "#3b82f6",
  "#8b5cf6",
] as const;

const recentCustomColors = signal<string[]>([]);

function recordRecentColor(hex: string): void {
  const norm = normalizeHex(hex);
  if (!norm) return;
  recentCustomColors.update((prev) => [norm, ...prev.filter((c) => c !== norm)].slice(0, 7));
}

export function normalizeHex(raw: string): string | null {
  const s = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(s)) {
    return `#${s.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    const [a, b, c] = s.toLowerCase().split("");
    return `#${a}${a}${b}${b}${c}${c}`;
  }
  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) ?? "#ffffff";
  return {
    r: Number.parseInt(norm.slice(1, 3), 16),
    g: Number.parseInt(norm.slice(3, 5), 16),
    b: Number.parseInt(norm.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hh = ((h % 1) + 1) % 1;
  const i = Math.floor(hh * 6);
  const f = hh * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const tt = v * (1 - (1 - f) * s);
  let rn = 0;
  let gn = 0;
  let bn = 0;
  switch (i % 6) {
    case 0:
      rn = v;
      gn = tt;
      bn = p;
      break;
    case 1:
      rn = q;
      gn = v;
      bn = p;
      break;
    case 2:
      rn = p;
      gn = v;
      bn = tt;
      break;
    case 3:
      rn = p;
      gn = q;
      bn = v;
      break;
    case 4:
      rn = tt;
      gn = p;
      bn = v;
      break;
    default:
      rn = v;
      gn = p;
      bn = q;
      break;
  }
  return {
    r: Math.round(rn * 255),
    g: Math.round(gn * 255),
    b: Math.round(bn * 255),
  };
}

function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

/**
 * Reusable Figma/macOS-style Custom Color Picker trigger + floating HSV/HEX/RGB Popover.
 */
export function ColorPickerButton(props: {
  value: string;
  active?: boolean;
  size?: "sm" | "md";
  accessibilityLabel?: string;
  testID?: string;
  onChange: (hex: string) => void;
  onOpen?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}) {
  const open = signal(false);
  const h = signal(0.6);
  const s = signal(0.75);
  const v = signal(0.95);
  const hexDraft = signal(normalizeHex(props.value) ?? "#ffffff");
  const svW = signal(208);
  const svH = signal(136);
  const hueW = signal(208);
  const shaderFailed = signal(false);

  const syncFromHex = (raw: string) => {
    const norm = normalizeHex(raw) ?? "#ffffff";
    const rgb = hexToRgb(norm);
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    if (hsv.s > 0.001) h.set(hsv.h);
    s.set(hsv.s);
    v.set(hsv.v);
    hexDraft.set(norm.toUpperCase());
  };

  const emitHsv = (nh: number, ns: number, nv: number) => {
    const ch = Math.max(0, Math.min(1, nh));
    const cs = Math.max(0, Math.min(1, ns));
    const cv = Math.max(0, Math.min(1, nv));
    h.set(ch);
    s.set(cs);
    v.set(cv);
    const nextHex = hsvToHex(ch, cs, cv);
    hexDraft.set(nextHex.toUpperCase());
    props.onChange(nextHex);
  };

  const pickExactHex = (hex: string) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    syncFromHex(norm);
    props.onChange(norm);
    recordRecentColor(norm);
  };

  const updateSvAt = (x: number, y: number) => {
    const w = Math.max(1, svW());
    const hh = Math.max(1, svH());
    emitHsv(h(), x / w, 1 - y / hh);
  };

  const updateHueAt = (x: number) => {
    const w = Math.max(1, hueW());
    emitHsv(x / w, s(), v());
  };

  const currentHex = () => hsvToHex(h(), s(), v());
  const currentRgb = () => hsvToRgb(h(), s(), v());
  const pureHueHex = () => hsvToHex(h(), 1, 1);

  const updateRgbChannel = (ch: "r" | "g" | "b", raw: string) => {
    const digits = raw.replace(/[^\d]/g, "");
    if (!digits) return;
    const val = Math.max(0, Math.min(255, Number.parseInt(digits, 10) || 0));
    const cur = currentRgb();
    const next = { ...cur, [ch]: val };
    const nextHex = rgbToHex(next.r, next.g, next.b);
    syncFromHex(nextHex);
    props.onChange(nextHex);
  };

  const sizeClass = () => (props.size === "sm" ? "size-5" : "size-6");
  const displayHex = () => normalizeHex(props.value) ?? "#ffffff";

  return (
    <Popover
      open={open()}
      placement="left"
      align="center"
      offset={10}
      margin={12}
      onOpenChange={({ open: next }) => {
        if (next) {
          syncFromHex(props.value);
          props.onOpen?.();
        } else {
          recordRecentColor(currentHex());
        }
        open.set(next);
      }}
      popupClass={`w-58 rounded-xl border border-border bg-popover p-3 shadow-xl ${motion.popupTransition}`}
      popupStartingClass={motion.popupStart}
      popupEndingClass={motion.popupEnd}
      trigger={
        <BaseButton
          testID={props.testID}
          tooltip={tip(props.accessibilityLabel ?? t("customColor"), "top")}
          accessibilityLabel={props.accessibilityLabel ?? t("customColor")}
          onMouseEnter={props.onMouseEnter}
          onMouseLeave={props.onMouseLeave}
          class={`${sizeClass()} items-center justify-center rounded-full overflow-hidden border-2 relative ${motion.controlPress} ${
            props.active || open()
              ? "border-primary"
              : "border-input hover:border-muted-foreground"
          }`}
          style={{ backgroundColor: props.active ? displayHex() : "#8b5cf6" }}
        >
          <If when={!props.active && !shaderFailed()}>
            <Shader
              source={COLOR_WHEEL_ICON_WGSL}
              paused
              onError={() => shaderFailed.set(true)}
              class="absolute inset-0 pointer-events-none"
            />
          </If>
          <If when={props.active}>
            <View class="size-2 rounded-full border border-white/80 bg-black/20 pointer-events-none" />
          </If>
        </BaseButton>
      }
    >
      <View testID="color-picker-popover" class="gap-3">
        {/* 2D Saturation / Brightness Spectrum Plane */}
        <View
          onLayout={({ bounds }) => {
            if (bounds.size.width > 0) svW.set(bounds.size.width);
            if (bounds.size.height > 0) svH.set(bounds.size.height);
          }}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => {
            updateSvAt(e.locationX, e.locationY);
            return true;
          }}
          onResponderMove={(e) => updateSvAt(e.locationX, e.locationY)}
          onResponderRelease={() => recordRecentColor(currentHex())}
          class="h-34 w-full rounded-lg overflow-hidden relative border border-border/80"
          style={{ backgroundColor: pureHueHex() }}
        >
          <If when={!shaderFailed()}>
            <Shader
              source={COLOR_SV_WGSL}
              uniforms={{ hue: h() }}
              paused
              onError={() => shaderFailed.set(true)}
              class="absolute inset-0 pointer-events-none"
            />
          </If>

          {/* Spectrum Crosshair Thumb */}
          <View
            class="absolute size-4 rounded-full border-2 border-white shadow-md pointer-events-none"
            style={{
              left: Math.round(s() * svW()) - 8,
              top: Math.round((1 - v()) * svH()) - 8,
              backgroundColor: currentHex(),
            }}
          />
        </View>

        {/* 1D Full-Spectrum Rainbow Hue Slider */}
        <View
          onLayout={({ bounds }) => {
            if (bounds.size.width > 0) hueW.set(bounds.size.width);
          }}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => {
            updateHueAt(e.locationX);
            return true;
          }}
          onResponderMove={(e) => updateHueAt(e.locationX)}
          onResponderRelease={() => recordRecentColor(currentHex())}
          class="h-3.5 w-full rounded-full overflow-hidden relative border border-border/70 justify-center"
          style={{ backgroundColor: "#3b82f6" }}
        >
          <If when={!shaderFailed()}>
            <Shader
              source={COLOR_HUE_WGSL}
              paused
              onError={() => shaderFailed.set(true)}
              class="absolute inset-0 pointer-events-none"
            />
          </If>
          <View
            class="absolute size-3.5 rounded-full border-2 border-white shadow-sm pointer-events-none"
            style={{
              left: Math.max(0, Math.min(hueW() - 14, Math.round(h() * hueW()) - 7)),
              backgroundColor: pureHueHex(),
            }}
          />
        </View>

        {/* Live Color Preview + HEX Input */}
        <View class="flex-row items-center gap-2">
          <View
            class="size-7.5 rounded-lg border border-border shrink-0"
            style={{ backgroundColor: currentHex() }}
          />
          <View class="flex-1 h-7.5 flex-row items-center rounded-md border border-input bg-card px-2 gap-1">
            <Text class="font-mono text-[10.5px] font-semibold text-muted-foreground">HEX</Text>
            <Input
              testID="color-picker-hex-input"
              value={hexDraft()}
              placeholder="#FFFFFF"
              selectTextOnFocus
              accessibilityLabel="HEX"
              onChange={({ value }) => {
                hexDraft.set(value);
                const sClean = value.trim().replace(/^#/, "");
                if (/^[0-9a-fA-F]{6}$/.test(sClean)) {
                  const norm = `#${sClean.toLowerCase()}`;
                  const rgb = hexToRgb(norm);
                  const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
                  if (hsv.s > 0.001) h.set(hsv.h);
                  s.set(hsv.s);
                  v.set(hsv.v);
                  props.onChange(norm);
                }
              }}
              onBlur={() => {
                const norm = normalizeHex(hexDraft());
                if (norm) {
                  pickExactHex(norm);
                } else {
                  hexDraft.set(currentHex().toUpperCase());
                }
              }}
              onSubmit={() => {
                const norm = normalizeHex(hexDraft());
                if (norm) pickExactHex(norm);
              }}
              class="flex-1 min-w-0 h-full bg-transparent text-right font-mono text-xs text-foreground"
            />
          </View>
        </View>

        {/* R / G / B Numeric Inputs */}
        <View class="flex-row items-center gap-1.5">
          {(["r", "g", "b"] as const).map((ch) => (
            <View class="flex-1 h-7 flex-row items-center rounded-md border border-input bg-card px-1.5 gap-1">
              <Text class="font-mono text-[10px] font-semibold text-muted-foreground">
                {ch.toUpperCase()}
              </Text>
              <Input
                value={String(currentRgb()[ch])}
                keyboardType="number-pad"
                selectTextOnFocus
                accessibilityLabel={ch.toUpperCase()}
                onChange={({ value }) => updateRgbChannel(ch, value)}
                class="flex-1 min-w-0 h-full bg-transparent text-right font-mono text-[11px] text-foreground"
                style={{ fontVariant: ["tabular-nums"] }}
              />
            </View>
          ))}
        </View>

        {/* Quick Studio Swatches */}
        <View class="gap-1.5 pt-0.5 border-t border-border/70">
          <View class="flex-row items-center justify-between gap-1 pt-1">
            <Each of={[...QUICK_PALETTE]} key={(c) => c}>
              {(c) => (
                <BaseButton
                  accessibilityLabel={c()}
                  onPress={() => pickExactHex(c())}
                  class={`size-5 rounded-full border-2 ${motion.controlPress} ${
                    currentHex() === c() ? "border-primary" : "border-input"
                  }`}
                  style={{ backgroundColor: c() }}
                />
              )}
            </Each>
          </View>

          <If when={recentCustomColors().length > 0}>
            <View class="gap-1 pt-0.5">
              <Text class="text-[10px] font-medium text-muted-foreground">{t("recentColors")}</Text>
              <View class="flex-row items-center gap-1.5">
                <Each of={recentCustomColors()} key={(c) => c}>
                  {(c) => (
                    <BaseButton
                      accessibilityLabel={c()}
                      onPress={() => pickExactHex(c())}
                      class={`size-4.5 rounded-full border ${motion.controlPress} ${
                        currentHex() === c() ? "border-primary" : "border-input"
                      }`}
                      style={{ backgroundColor: c() }}
                    />
                  )}
                </Each>
              </View>
            </View>
          </If>
        </View>
      </View>
    </Popover>
  );
}
