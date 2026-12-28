import { expect, open, test } from "nsh/test";

const MOCK_CORE_STATUS = {
  coreLoaded: true,
  corePath: "/mock/libjevet_core.so",
  coreVersion: "0.1.0",
  ortInitialized: true,
  ortPath: "/mock/libonnxruntime.so",
  cachedSessions: 1,
};

const MOCK_MODELS = {
  modelDir: "/mock/models",
  models: [
    {
      filename: "silueta.onnx",
      width: 320,
      height: 320,
      sizeLabel: "44.2MB",
      license: "MIT",
      expectedMd5: "55e59e0d8062d2f5d013f4725ee84782",
      normMode: "imagenet",
      exists: true,
      downloaded: true,
      fileSize: 44_200_000,
      path: "/mock/models/silueta.onnx",
    },
    {
      filename: "rmbg-1.4.onnx",
      width: 1024,
      height: 1024,
      sizeLabel: "176MB",
      license: "bria-rmbg-1.4",
      expectedMd5: "8bb9b16ff49cda31e7784852873cfd0d",
      normMode: "rmbg",
      exists: false,
      downloaded: false,
      fileSize: 0,
      path: "/mock/models/rmbg-1.4.onnx",
    },
  ],
};

function stubbedModules() {
  return {
    "jevet-native": {
      "JeveCore.coreLibraryName": "libjevet_core.so",
      "JeveCore.ortLibraryName": "libonnxruntime.so",
      "JeveCore.defaultModelDir": "/mock/models",
      "JeveCore.defaultOutputDir": "/mock/output",
      "JeveCore.status": MOCK_CORE_STATUS,
      "JeveCore.loadCore": async () => MOCK_CORE_STATUS,
      "JeveCore.initOrt": async () => MOCK_CORE_STATUS,
      "JeveCore.scanModels": async () => MOCK_MODELS,
      "JeveCore.warmupSession": async () => 2,
      "JeveCore.clearCache": async () => undefined,
      "JeveCore.probeImage": async () => ({
        format: "jpeg",
        mime: "image/jpeg",
        width: 1000,
        height: 667,
        channels: 3,
        hasAlpha: false,
        byteSize: 138_435,
      }),
      "JeveCore.compressFile": async () => ({
        origW: 1000,
        origH: 667,
        outW: 500,
        outH: 334,
        origBytes: 138_435,
        outBytes: 42_100,
        format: "jpeg",
        elapsedMs: 11.4,
      }),
      "JeveCore.removeBgFile": async () => ({
        origW: 1000,
        origH: 667,
        modelW: 320,
        modelH: 320,
        outBytes: 991_914,
        outputFormat: "png",
        activeEp: "cpu",
        normMode: "imagenet",
        fgRatio: 0.244,
        decodeMs: 10.1,
        preprocessMs: 4.9,
        inferMs: 850.0,
        postprocessMs: 9.3,
        encodeMs: 50.6,
        totalMs: 925.0,
      }),
    },
  };
}

test("navigates across all 5 workspaces and drives Select, Switch, and Tabs controls", async () => {
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
    modules: stubbedModules(),
  });

  // 1. Default workspace is Compress; Blood Core v0.1.0 badge appears after bootstrap
  await app.waitFor("Image Compress & Convert");
  await app.waitFor("v0.1.0");

  // Exercise Output Format Select control -> reveals JPEG Quality & Alpha Background fields
  await app.press("label:Output Format");
  await app.press("JPEG (Lossy)");
  await app.waitFor("JPEG Quality");
  await app.waitFor("Alpha Background (Hex)");

  // 2. Switch to AI Background Removal workspace & exercise Switch + Select
  await app.press("Remove BG");
  await app.waitFor("AI Background Removal");
  await app.waitFor("ORT Ready");

  await app.press("label:Hard Alpha Threshold");
  await app.waitFor("Alpha Cutoff");

  // 3. Switch to Models workspace & verify scanned model statuses
  await app.press("Models");
  await app.waitFor("ONNX Models & Session Cache");
  await app.waitFor("silueta.onnx");
  await app.waitFor("Verified");
  await app.waitFor("Not Downloaded");

  // 4. Switch to Settings workspace & exercise Appearance segmented tabs
  await app.press("Settings");
  await app.waitFor("Settings & Runtime");
  await app.press("Dark");

  // 5. Switch to Logs workspace & verify runtime logs recorded bootstrap events
  await app.press("Logs");
  await app.waitFor("Runtime Logs");
  await app.waitFor("BloodCore");
  await app.press("Clear Logs");
  await app.waitFor("No log entries match this filter.");
});

test("real jevet-native crate bootstraps live Blood cdylib without stubs", async () => {
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
  });
  await app.waitFor("Image Compress & Convert");
  await app.waitFor("v0.1.0");
});
