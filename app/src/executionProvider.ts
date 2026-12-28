import { platform } from "nsh";

export const PROVIDER_NAMES = {
  coreml: "CoreML",
  directml: "DirectML",
  cuda: "CUDA",
  cpu: "CPU",
  auto: "Auto",
} as const;

export type ExecutionProvider = keyof typeof PROVIDER_NAMES;

// The native bridge passes a GPU switch to try_enable_hw_ep in ort_shim.c.
// That function tries exactly one hardware provider per desktop platform.
export const GPU_PROVIDER =
  platform.os === "macos" ? "coreml" : platform.os === "windows" ? "directml" : "cuda";
export const DEFAULT_PROVIDER = GPU_PROVIDER === "cuda" ? "auto" : GPU_PROVIDER;
export const SUPPORTED_PROVIDERS = [GPU_PROVIDER, "auto", "cpu"] as const;

export function normalizeProvider(value: unknown): ExecutionProvider {
  return SUPPORTED_PROVIDERS.find((provider) => provider === value) ?? DEFAULT_PROVIDER;
}
