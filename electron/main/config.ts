import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { app } from "electron";

// Keep existing models, preferences and browser storage together on upgrade.
// This module runs before the logger reads userData at import time.
const legacyDir = path.join(app.getPath("appData"), "Jevet");
const dataDir = app.getPath("userData");
if (
  dataDir === path.join(app.getPath("appData"), app.getName()) &&
  !fs.existsSync(path.join(dataDir, "config.json")) &&
  fs.existsSync(path.join(legacyDir, "config.json"))
) {
  app.setPath("userData", legacyDir);
  app.setPath("sessionData", legacyDir);
}

const require = createRequire(import.meta.url);
export const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.APP_ROOT = path.join(__dirname, "../..");
export const MAIN_DIST = path.join(process.env.APP_ROOT, "dist-electron");
export const RENDERER_DIST = path.join(process.env.APP_ROOT, "dist");
export const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

export const PUBLIC_DIR = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, "public")
  : RENDERER_DIST;
export const WINDOW_ICON = path.join(PUBLIC_DIR, "logo.png");
