import { expect, open, test } from "nsh/test";
import { APP_VERSION, GITHUB_REPO_URL } from "./src/appInfo";
import { uriToLocalPath } from "./src/fileUri";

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

function stubbedModules(activeEp = "coreml") {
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
        activeEp,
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

  // 3. Open Settings -> inspect version, AI Models tab & Engine/CoreML tab
  await app.press("GitHub 仓库");
  expect(app.openedUrls()).toEqual([GITHUB_REPO_URL]);

  await app.press("设置");
  await app.waitFor("默认输出目录");
  await app.waitFor(`v${APP_VERSION}`);
  await app.waitFor(`Foldjay v${APP_VERSION} · Blood Core v0.1.0`);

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

for (const { width, caption, locale, choose, first, last, more, toggle, reset } of [
  {
    width: 1160, caption: 180, locale: "zh-CN",
    choose: "选择图片", first: "原图", last: "效果",
    more: "更多操作", toggle: "切换侧栏", reset: "重置当前工具",
  },
  {
    width: 920, caption: 0, locale: "en",
    choose: "Choose images", first: "Original", last: "Result",
    more: "More actions", toggle: "Toggle sidebar", reset: "Reset current tool",
  },
  {
    width: 920, caption: 138, locale: "ja",
    choose: "画像を選択", first: "元画像", last: "仕上がり",
    more: "その他の操作", toggle: "サイドバーを切替", reset: "現在のツールをリセット",
  },
]) {
  test(`Windows header keeps actions clear of caption buttons (${locale}, ${width}pt)`, async () => {
    let picks = 0;
    const app = await open("./App.tsx", {
      width,
      height: 760,
      platform: "windows",
      storage: { "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, locale }) },
      modules: {
        ...stubbedModules("directml"),
        "nsh/desktop": {
          titleBar: { left: 0, right: caption, height: 56 },
          "FileDialog.openFiles": async () => {
            picks++;
            return picks === 1 ? ["C:/Pictures/IMG_3921-long-image-file-name-convert.png"] : [];
          },
        },
      },
    });
    await app.waitFor(choose);

    const centerY = (box: { y: number; height: number }) => box.y + box.height / 2;

    // Empty state: stage card bottom aligns flush with the inset sidebar card bottom (8pt inset).
    const sidebarBox = app.layout("sidebar-card")!;
    const stageBox = app.layout("stage-card")!;
    expect(Math.abs((stageBox.y + stageBox.height) - (sidebarBox.y + sidebarBox.height))).toBeLessThanOrEqual(1);

    // Open sidebar on Windows: toggle icon is left-aligned and shares the 28pt centerline.
    const openToggle = app.layout(toggle)!;
    expect(openToggle.x).toBeLessThan(40);
    expect(Math.abs(centerY(openToggle) - 28)).toBeLessThanOrEqual(1);

    // Empty state + collapsed sidebar: toggle icon stays aligned with the open toggle and title (28pt).
    await app.press(toggle);
    const collapsedToggle = app.layout(toggle)!;
    const emptyTitle = app.layout("header-title")!;
    expect(Math.abs(collapsedToggle.x - openToggle.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(centerY(collapsedToggle) - 28)).toBeLessThanOrEqual(1);
    expect(Math.abs(centerY(emptyTitle) - 28)).toBeLessThanOrEqual(1);
    expect(Math.abs(centerY(emptyTitle) - centerY(collapsedToggle))).toBeLessThanOrEqual(1);
    await app.press(toggle);

    await app.press(choose);
    await app.waitFor("1000 × 667 px");

    const checkHeader = () => {
      const dimensions = app.layout("1000 × 667 px")!;
      const tabsStart = app.layout(first)!;
      const tabsEnd = app.layout(last)!;
      const add = app.layout("header-add")!;
      const menu = app.layout(more)!;
      expect(dimensions.x + dimensions.width).toBeLessThanOrEqual(tabsStart.x);
      expect(tabsEnd.x + tabsEnd.width).toBeLessThanOrEqual(add.x);
      expect(add.x + add.width).toBeLessThanOrEqual(menu.x);
      expect(menu.x + menu.width).toBeLessThanOrEqual(width - (caption || 138) - 12);
      expect(Math.abs(centerY(add) - 28)).toBeLessThanOrEqual(1);
      expect(Math.abs(centerY(menu) - 28)).toBeLessThanOrEqual(1);
    };

    checkHeader();
    await app.press("header-add");
    expect(picks).toBe(2);
    await app.press(toggle);
    checkHeader();
    await app.press(more);
    await app.chooseMenuItem(reset);
  });
}

test("Windows onboarding enables DirectML again after switching to CPU", async () => {
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "windows",
    modules: stubbedModules("directml"),
  });

  await app.waitFor("欢迎使用 Foldjay");
  expect(app.texts().join(" ")).not.toMatch(/CoreML|Apple/);
  await app.press("下一步");
  await app.waitFor("优先使用 DirectML，不可用时自动回退至 CPU");
  const savedProvider = () => JSON.parse(app.storage()["jevet.settings.v2"]).ep;
  await app.press("label:硬件加速");
  expect(savedProvider()).toBe("cpu");
  await app.press("label:硬件加速");
  expect(savedProvider()).toBe("directml");
});

test("Windows prefers DirectML and reports a CPU fallback only after inference", async () => {
  const probedPaths: string[] = [];
  const cutoutPaths: string[] = [];
  const stubs = stubbedModules("cpu");
  const baseProbe = stubs["jevet-native"]["JeveCore.probeImage"];
  const baseRemoveBg = stubs["jevet-native"]["JeveCore.removeBgFile"];
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "windows",
    modules: {
      ...stubs,
      "jevet-native": {
        ...stubs["jevet-native"],
        "JeveCore.probeImage": async (inPath: string) => {
          probedPaths.push(inPath);
          return baseProbe();
        },
        "JeveCore.removeBgFile": async (modelPath: string, inPath: string) => {
          cutoutPaths.push(inPath);
          return baseRemoveBg();
        },
      },
    },
  });
  await app.waitFor("欢迎使用 Foldjay");
  await app.press("跳过");
  expect(JSON.parse(app.storage()["jevet.settings.v2"]).ep).toBe("directml");
  await app.dropFiles("拖入图片即可开始", ["file:///C:/Pictures/My%20Photo.png"]);
  await app.waitFor("已抠图");
  expect(probedPaths).toEqual(["C:\\Pictures\\My Photo.png"]);
  expect(cutoutPaths).toEqual(["C:\\Pictures\\My Photo.png"]);
  await app.press("设置");
  await app.press("引擎与 DirectML");
  await app.waitFor("已回退至 CPU");
});

test("uriToLocalPath converts Windows and POSIX file URIs accurately", () => {
  expect(uriToLocalPath("file:///C:/Pictures/My%20Photo.png")).toBe("C:\\Pictures\\My Photo.png");
  expect(uriToLocalPath("file:///C%3A/Users/Alice/100%25%20done.png")).toBe(
    "C:\\Users\\Alice\\100% done.png",
  );
  expect(uriToLocalPath("file:///D:/%E5%9B%BE%E7%89%87/%E6%B5%8B%E8%AF%95.webp")).toBe(
    "D:\\图片\\测试.webp",
  );
  expect(uriToLocalPath("file://localhost/C:/Pictures/preview.png")).toBe(
    "C:\\Pictures\\preview.png",
  );
  expect(uriToLocalPath("file://C:/Pictures/preview.png")).toBe("C:\\Pictures\\preview.png");
  expect(uriToLocalPath("file://server/share/My%20Dir/a.png")).toBe(
    "\\\\server\\share\\My Dir\\a.png",
  );
  expect(uriToLocalPath("file:////server/share/a.png")).toBe("\\\\server\\share\\a.png");
  expect(uriToLocalPath("file:///Users/lin/My%20Photo.png")).toBe("/Users/lin/My Photo.png");
  expect(uriToLocalPath("C:\\Pictures\\plain.png")).toBe("C:\\Pictures\\plain.png");
});

for (const [saved, expected] of [
  ["coreml", "directml"],
  ["cpu", "cpu"],
  ["auto", "auto"],
]) {
  test(`Windows migrates incompatible settings and keeps explicit choices (${saved})`, async () => {
    const app = await open("./App.tsx", {
      width: 1160,
      height: 760,
      platform: "windows",
      storage: {
        "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, ep: saved, threads: 4 }),
      },
      modules: stubbedModules("directml"),
    });
    await app.waitFor("设置");
    await app.press("设置");
    await app.press("引擎与 DirectML");
    await app.waitFor("硬件加速（DirectML / GPU）");
    expect(JSON.parse(app.storage()["jevet.settings.v2"])).toMatchObject({ ep: expected, threads: 4 });
    expect(app.texts().join(" ")).not.toMatch(/CoreML|Apple|非本机后端|已回退至 CPU/);
    await app.press("label:推理后端");
    await app.waitFor("DirectML（Windows GPU）");
    await app.waitFor("仅 CPU（高兼容性）");
    expect(app.texts().join(" ")).not.toMatch(/CoreML|CUDA/);
  });
}
