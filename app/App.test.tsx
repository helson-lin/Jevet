import { expect, open, test } from "nsh/test";

const MOCK_CORE_STATUS = {
  coreLoaded: true,
  corePath: "/mock/libjevet_core.dylib",
  coreVersion: "0.1.0",
  ortInitialized: true,
  ortPath: "/mock/libonnxruntime.dylib",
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
      "JeveCore.coreLibraryName": "libjevet_core.dylib",
      "JeveCore.ortLibraryName": "libonnxruntime.dylib",
      "JeveCore.defaultModelDir": "/mock/models",
      "JeveCore.defaultOutputDir": "/mock/output",
      "JeveCore.tempPreviewDir": "/mock/preview",
      "JeveCore.downloadProgress": 0,
      "JeveCore.cancelDownload": false,
      "JeveCore.downloadModel": async () => 176_000_000,
      "JeveCore.deleteModel": async () => undefined,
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
        activeEp: "coreml",
        normMode: "imagenet",
        fgRatio: 0.244,
        decodeMs: 10.1,
        preprocessMs: 4.9,
        inferMs: 120.0,
        postprocessMs: 9.3,
        encodeMs: 50.6,
        totalMs: 194.9,
      }),
    },
  };
}

test("switches tools, opens Settings 3 tabs (General / AI Models / Engine & CoreML), and changes language", async () => {
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
    modules: stubbedModules(),
  });

  // 0. First-run Onboarding appears automatically; step through all 3 steps and finish
  await app.waitFor("欢迎使用 Foldjay");
  await app.press("下一步");
  await app.waitFor("本地引擎与 AI 模型");
  await app.press("下一步");
  await app.waitFor("3 秒快速上手");
  await app.press("开始使用 Foldjay");

  // 1. Default workspace is Cutout in Chinese
  await app.waitFor("Foldjay");
  await app.waitFor("叠羽");
  await app.waitFor("智能抠图");
  await app.waitFor("拖入图片即可开始");

  // 2. Switch across all 4 tools in the sidebar
  await app.press("图片压缩");
  await app.waitFor("图片压缩");
  await app.press("格式转换");
  await app.waitFor("格式转换");
  await app.press("调整尺寸");
  await app.waitFor("调整尺寸");
  await app.press("智能抠图");

  // 3. Open Settings -> inspect AI Models tab & Engine/CoreML tab
  await app.press("设置");
  await app.waitFor("默认输出目录");

  await app.press("AI 模型");
  await app.waitFor("模型下载配置");
  await app.waitFor("Silueta");
  await app.waitFor("RMBG 1.4");

  await app.press("引擎与 CoreML");
  await app.waitFor("硬件加速（CoreML / GPU）");
  await app.waitFor("CoreML 计算单元");
  await app.waitFor("CPU 线程数");

  // 4. Switch language to English and verify reactive UI update
  await app.press("通用");
  await app.press("简体中文");
  await app.press("English");
  await app.waitFor("Default output folder");
  await app.press("Done");
  await app.waitFor("Remove Background");
  await app.waitFor("Drop images here to start");

  // 5. Open Activity Log from Settings and return cleanly
  await app.press("Settings");
  await app.press("Activity log");
  await app.waitFor("BloodCore");
  await app.press("Back to Settings");
  await app.waitFor("Default output folder");
  await app.press("Done");
  expect(true).toBe(true);
});

test("real jevet-native crate bootstraps live Blood cdylib without stubs", async () => {
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
  });
  await app.waitFor("欢迎使用 Foldjay");
  await app.press("跳过");
  await app.waitFor("智能抠图");
  await app.press("设置");
  await app.press("引擎与 CoreML");
  await app.waitFor("Blood Core v0.1.0");
  await app.waitFor("已就绪");
});
