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
        usedQuality: 85,
        hitBudget: true,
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
      "JeveCore.inferMaskFile": async () => ({
        origW: 1000,
        origH: 667,
        modelW: 320,
        modelH: 320,
        activeEp,
        normMode: "imagenet",
        decodeMs: 9.2,
        preprocessMs: 4.1,
        inferMs: 85.0,
        maskMs: 6.4,
        totalMs: 104.7,
      }),
      "JeveCore.composeCutoutFile": async () => ({
        origW: 1000,
        origH: 667,
        outW: 1000,
        outH: 667,
        outBytes: 420_000,
        outputFormat: "png",
        fgRatio: 0.28,
        usedQuality: 95,
        hitBudget: false,
        composeMs: 12.0,
        encodeMs: 18.5,
        totalMs: 30.5,
      }),
      "JeveCore.expandInputPaths": async (paths: string[]) =>
        paths.map((p) => ({ path: p, relativeDir: "" })),
      "JeveCore.resolveUniquePath": (p: string) => p,
      "JeveCore.fileExists": () => false,
      "JeveCore.revealInFolder": async () => true,
      "JeveCore.readClipboardImage": async () => null,
      "JeveCore.copyImageToClipboard": async () => true,
      "JeveCore.runWorkflowFile": async (
        _inPath: string,
        _outDir: string,
        outStem: string,
        _cachedMask: string | null,
        workflowJson: string,
      ) => {
        const parsed = JSON.parse(workflowJson) as {
          steps: Array<{ type: string; enabled?: boolean; specs?: Array<{ label: string; canvasW: number; canvasH: number; format: string }> }>;
        };
        const multiStep = parsed.steps.find((s) => s.type === "multi" && s.enabled !== false);
        const outputs = multiStep?.specs?.length
          ? multiStep.specs.map((sp, i) => ({
              path: `/mock/preview/${outStem}-m${i}.${sp.format || "png"}`,
              label: sp.label || `Spec ${i + 1}`,
              format: sp.format || "png",
              outW: sp.canvasW || 800,
              outH: sp.canvasH || 800,
              outBytes: 42_000 + i * 10_000,
              usedQuality: 85,
              hitBudget: true,
            }))
          : [
              {
                path: `/mock/preview/${outStem}-wf.jpeg`,
                label: "final",
                format: "jpeg",
                outW: 800,
                outH: 800,
                outBytes: 38_400,
                usedQuality: 86,
                hitBudget: true,
              },
            ];
        return {
          origW: 1000,
          origH: 667,
          origBytes: 138_435,
          maskPath: "/mock/preview/wf-mask.png",
          activeEp,
          elapsedMs: 24.5,
          outputs,
        };
      },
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
      const inspToggle = app.layout("id:inspector-toggle")!;
      const menu = app.layout(more)!;
      expect(dimensions.x + dimensions.width).toBeLessThanOrEqual(tabsStart.x);
      expect(tabsEnd.x + tabsEnd.width).toBeLessThanOrEqual(inspToggle.x);
      expect(inspToggle.x + inspToggle.width).toBeLessThanOrEqual(menu.x);
      expect(menu.x + menu.width).toBeLessThanOrEqual(width - (caption || 138) - 12);
      expect(Math.abs(centerY(inspToggle) - 28)).toBeLessThanOrEqual(1);
      expect(Math.abs(centerY(menu) - 28)).toBeLessThanOrEqual(1);
    };

    checkHeader();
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
  const baseInferMask = stubs["jevet-native"]["JeveCore.inferMaskFile"];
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
        "JeveCore.inferMaskFile": async (_modelPath: string, inPath: string) => {
          cutoutPaths.push(inPath);
          return baseInferMask();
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

test("resize pixel input supports clearing, live aspect lock, over-limit HUD, clamping, and HUD reset", async () => {
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
    storage: { "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, locale: "zh-CN" }) },
    modules: stubbedModules(),
  });

  await app.dropFiles("拖入图片即可开始", ["file:///Users/lin/photo.png"]);
  await app.waitFor("1000 × 667 px");
  await app.press("调整尺寸");

  expect(app.value("id:resize-width-input")).toBe("1000");
  expect(app.value("id:resize-height-input")).toBe("667");

  // Clearing width stays empty while editing instead of snapping back to the old value
  await app.clear("id:resize-width-input");
  expect(app.value("id:resize-width-input")).toBe("");

  // Typing new width live-updates locked height and stage HUD pill
  await app.type("id:resize-width-input", "500");
  expect(app.value("id:resize-width-input")).toBe("500");
  expect(app.value("id:resize-height-input")).toBe("334");
  await app.waitFor("id:resize-stage-badge");
  await app.waitFor("500 × 334 px");
  await app.submit("id:resize-width-input");
  expect(app.value("id:resize-width-input")).toBe("500");

  // Submitting an empty input reverts cleanly to the last valid dimension
  await app.clear("id:resize-width-input");
  expect(app.value("id:resize-width-input")).toBe("");
  await app.submit("id:resize-width-input");
  expect(app.value("id:resize-width-input")).toBe("500");

  // Exceeding 16,384 px shows inline HUD limit notice while typing, then clamps on commit
  await app.clear("id:resize-height-input");
  await app.type("id:resize-height-input", "20000");
  await app.waitFor("上限 16,384 px");
  await app.submit("id:resize-height-input");
  await app.waitFor("最长边限制为 16,384 px");
  expect(app.value("id:resize-width-input")).toBe("16384");
  expect(app.value("id:resize-height-input")).toBe("10928");

  // Quick reset button inside Stage HUD restores original dimensions
  await app.press("id:resize-reset-btn");
  expect(app.value("id:resize-width-input")).toBe("1000");
  expect(app.value("id:resize-height-input")).toBe("667");
});

test("unlocked resize defaults to cover with WYSIWYG previews, persistent presets, W↔H swap, and fit export", async () => {
  const calls: Array<{
    width?: number | null;
    height?: number | null;
    fit?: string | null;
    format?: string | null;
  }> = [];
  const stubs = stubbedModules();
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
    storage: { "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, locale: "zh-CN" }) },
    modules: {
      ...stubs,
      "jevet-native": {
        ...stubs["jevet-native"],
        "JeveCore.compressFile": async (
          _inPath: string,
          _outPath: string,
          opts: { width?: number | null; height?: number | null; fit?: string | null; format?: string | null },
        ) => {
          calls.push({ width: opts.width, height: opts.height, fit: opts.fit, format: opts.format });
          return {
            origW: 1000,
            origH: 667,
            outW: opts.width ?? 1000,
            outH: opts.height ?? 667,
            origBytes: 138_435,
            outBytes: 42_100,
            format: opts.format ?? "jpeg",
            elapsedMs: 9.2,
          };
        },
      },
    },
  });

  await app.dropFiles("拖入图片即可开始", ["file:///Users/lin/photo.jpg"]);
  await app.waitFor("1000 × 667 px");
  await app.press("调整尺寸");

  // Unlock aspect ratio -> default fit is cover, Presets button stays visible!
  await app.press("id:resize-lock-toggle");
  expect(app.shows("id:resize-presets-btn")).toBe(true);

  await app.clear("id:resize-width-input");
  await app.type("id:resize-width-input", "500");
  await app.submit("id:resize-width-input");
  await app.clear("id:resize-height-input");
  await app.type("id:resize-height-input", "800");
  await app.submit("id:resize-height-input");
  await app.waitFor("id:resize-crop-preview");

  // Swap W↔H turns 500 x 800 into 800 x 500
  await app.press("id:resize-swap-btn");
  expect(app.value("id:resize-width-input")).toBe("800");
  expect(app.value("id:resize-height-input")).toBe("500");

  // Export with default unlocked fit ("cover") and AUTO format (preserves jpeg)
  await app.press("导出图片");
  await app.waitFor("1000 × 667 → 800 × 500 px");
  await app.press("开始导出");
  await app.waitUntil(() => calls.length === 1);
  expect(calls[0]).toEqual({ width: 800, height: 500, fit: "cover", format: "jpeg" });

  // Switch fit mode to "fill" (拉伸) -> live fill preview appears
  await app.press("label:缩放方式");
  await app.press("拉伸");
  await app.waitFor("id:resize-fill-preview");
  await app.press("导出图片");
  await app.press("开始导出");
  await app.waitUntil(() => calls.length === 2);
  expect(calls[1]).toEqual({ width: 800, height: 500, fit: "fill", format: "jpeg" });

  // Switch fit mode to "contain" (适应) -> dashed bounding box preview + inputs keep 800x500
  await app.press("label:缩放方式");
  await app.press("适应");
  await app.waitFor("id:resize-contain-preview");
  expect(app.value("id:resize-width-input")).toBe("800");
  expect(app.value("id:resize-height-input")).toBe("500");
  await app.press("导出图片");
  await app.waitFor("1000 × 667 → 750 × 500 px");
  await app.press("开始导出");
  await app.waitUntil(() => calls.length === 3);
  expect(calls[2]).toEqual({ width: 800, height: 500, fit: "contain", format: "jpeg" });
});

test("percent mode, longest-edge no-upscale preset, and AUTO format work across mixed batch", async () => {
  const calls: Array<{
    inPath: string;
    width?: number | null;
    height?: number | null;
    fit?: string | null;
    format?: string | null;
  }> = [];
  const stubs = stubbedModules();
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
    storage: { "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, locale: "zh-CN" }) },
    modules: {
      ...stubs,
      "jevet-native": {
        ...stubs["jevet-native"],
        "JeveCore.probeImage": async (inPath: string) =>
          inPath.includes("badge")
            ? {
                format: "png",
                mime: "image/png",
                width: 480,
                height: 480,
                channels: 4,
                hasAlpha: true,
                byteSize: 45_000,
              }
            : {
                format: "jpeg",
                mime: "image/jpeg",
                width: 2400,
                height: 1600,
                channels: 3,
                hasAlpha: false,
                byteSize: 280_000,
              },
        "JeveCore.compressFile": async (
          inPath: string,
          _outPath: string,
          opts: { width?: number | null; height?: number | null; fit?: string | null; format?: string | null },
        ) => {
          calls.push({
            inPath,
            width: opts.width,
            height: opts.height,
            fit: opts.fit,
            format: opts.format,
          });
          return {
            origW: 2400,
            origH: 1600,
            outW: opts.width || 480,
            outH: opts.height || 480,
            origBytes: 100_000,
            outBytes: 40_000,
            format: opts.format ?? "jpeg",
            elapsedMs: 8.5,
          };
        },
      },
    },
  });

  await app.dropFiles("拖入图片即可开始", [
    "file:///Users/lin/landscape.jpg",
    "file:///Users/lin/badge.png",
  ]);
  await app.waitFor("2400 × 1600 px");
  await app.press("调整尺寸");

  // Pick longest-edge 1280 px preset (enables no-upscale inside mode)
  await app.press("id:resize-presets-btn");
  await app.chooseMenuItem("1280 px (HD)");
  await app.waitFor("1280 × 853 px");

  await app.press("label:导出选项");
  await app.chooseMenuItem("导出全部 (2)");
  await app.waitFor("2400 × 1600 → 1280 × 853 px");
  await app.waitFor("未放大");
  await app.press("开始导出");
  await app.waitUntil(() => calls.length === 2);
  expect(calls).toEqual([
    { inPath: "/Users/lin/landscape.jpg", width: 1280, height: 1280, fit: "inside", format: "jpeg" },
    { inPath: "/Users/lin/badge.png", width: 1280, height: 1280, fit: "inside", format: "png" },
  ]);

  // Percent mode: 50% scales both proportionally and 200% shows upscale warning
  await app.press("id:resize-mode-pct");
  await app.press("id:resize-pct-200");
  await app.waitFor("↑ 200% · 放大");

  await app.press("id:resize-pct-50");
  await app.waitFor("1200 × 800 px");
  await app.press("label:导出选项");
  await app.chooseMenuItem("导出全部 (2)");
  await app.waitFor("2400 × 1600 → 1200 × 800 px");
  await app.waitFor("480 × 480 → 240 × 240 px");
  await app.press("开始导出");
  await app.waitUntil(() => calls.length === 4);
  expect(calls.slice(2)).toEqual([
    { inPath: "/Users/lin/landscape.jpg", width: 1200, height: 800, fit: "fill", format: "jpeg" },
    { inPath: "/Users/lin/badge.png", width: 240, height: 240, fit: "fill", format: "png" },
  ]);
});

for (const { locale, resizeLabel, toggleLabel } of [
  { locale: "zh-CN", resizeLabel: "调整尺寸", toggleLabel: "切换侧栏" },
  { locale: "en", resizeLabel: "Resize", toggleLabel: "Toggle sidebar" },
  { locale: "ja", resizeLabel: "サイズ変更", toggleLabel: "サイドバーを切替" },
]) {
  test(`resize inspector & compact drawer fit cleanly at 920pt min width (${locale})`, async () => {
    const app = await open("./App.tsx", {
      width: 920,
      height: 620,
      platform: "macos",
      storage: { "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, locale }) },
      modules: stubbedModules(),
    });

    await app.dropFiles("id:stage-card", ["file:///Users/lin/photo.png"]);
    await app.waitFor("1000 × 667 px");

    // At 920pt with right inspector open, left sidebar folds cleanly into overlay drawer
    await app.press(toggleLabel);
    await app.press(resizeLabel);

    const assertCleanLayout = () => {
      const stage = app.layout("id:stage-card")!;
      const inspector = app.layout("id:inspector-card")!;
      const controls = app.layout("id:resize-dock-controls")!;
      const exportFooter = app.layout("id:export-dock-controls")!;
      // Equal-height top & bottom flush alignment between Stage and Right Docked Inspector
      expect(Math.abs(stage.y - inspector.y)).toBeLessThanOrEqual(1);
      expect(Math.abs((stage.y + stage.height) - (inspector.y + inspector.height))).toBeLessThanOrEqual(1);
      expect(stage.x + stage.width).toBeLessThanOrEqual(inspector.x);
      expect(controls.y + controls.height).toBeLessThanOrEqual(exportFooter.y + 1);
    };

    // Locked px mode
    await app.clear("id:resize-width-input");
    await app.type("id:resize-width-input", "500");
    await app.submit("id:resize-width-input");
    assertCleanLayout();

    // Unlocked px mode (Presets + Swap + Fit stay clean inside vertical inspector)
    await app.press("id:resize-lock-toggle");
    expect(app.shows("id:resize-presets-btn")).toBe(true);
    assertCleanLayout();

    // Percent mode
    await app.press("id:resize-mode-pct");
    assertCleanLayout();
  });
}

test("symmetric 3-column workbench aligns flush top/bottom and preserves Export CTA when inspector collapses", async () => {
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
    storage: { "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, locale: "zh-CN" }) },
    modules: stubbedModules(),
  });

  await app.dropFiles("id:stage-card", ["file:///Users/lin/product.png"]);
  await app.waitFor("1000 × 667 px");

  const side = app.layout("id:sidebar-card")!;
  const stage = app.layout("id:stage-card")!;
  const insp = app.layout("id:inspector-card")!;

  // Zero top & bottom border step across all three columns
  expect(Math.abs(side.y - stage.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(insp.y - stage.y)).toBeLessThanOrEqual(1);
  expect(Math.abs((side.y + side.height) - (stage.y + stage.height))).toBeLessThanOrEqual(1);
  expect(Math.abs((insp.y + insp.height) - (stage.y + stage.height))).toBeLessThanOrEqual(1);
  expect(app.shows("id:header-export-cta")).toBe(false);

  // Collapse right inspector -> persistent Export CTA immediately surfaces in top bar
  await app.press("id:inspector-collapse-btn");
  expect(app.shows("id:inspector-card")).toBe(false);
  expect(app.shows("id:header-export-cta")).toBe(true);

  // Re-open via header inspector toggle
  await app.press("id:inspector-toggle");
  expect(app.shows("id:inspector-card")).toBe(true);
  expect(app.shows("id:header-export-cta")).toBe(false);
});

test("custom workflows, step-through preview, multi-spec fan-out, compress budget, and export delivery work end-to-end", async () => {
  const wfCalls: Array<{ previewMode: boolean; upTo: string | null; stepCount: number }> = [];
  const compressCalls: Array<Record<string, unknown>> = [];
  const stubs = stubbedModules();
  const baseRunWf = stubs["jevet-native"]["JeveCore.runWorkflowFile"];
  const baseCompress = stubs["jevet-native"]["JeveCore.compressFile"];

  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
    storage: { "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, locale: "zh-CN" }) },
    modules: {
      ...stubs,
      "jevet-native": {
        ...stubs["jevet-native"],
        "JeveCore.runWorkflowFile": async (
          inPath: string,
          outDir: string,
          outStem: string,
          cachedMask: string | null,
          workflowJson: string,
        ) => {
          const parsed = JSON.parse(workflowJson) as {
            previewMode: boolean;
            previewUpToStepId: string | null;
            steps: unknown[];
          };
          wfCalls.push({
            previewMode: parsed.previewMode,
            upTo: parsed.previewUpToStepId,
            stepCount: parsed.steps.length,
          });
          return baseRunWf(inPath, outDir, outStem, cachedMask, workflowJson);
        },
        "JeveCore.compressFile": async (
          _inPath: string,
          _outPath: string,
          opts: Record<string, unknown>,
        ) => {
          compressCalls.push(opts);
          return baseCompress();
        },
      },
    },
  });

  await app.dropFiles("id:stage-card", ["file:///Users/lin/sku.png"]);
  await app.waitFor("1000 × 667 px");

  // 1. Open Export dialog in single-tool mode and verify delivery options
  await app.press("导出图片");
  await app.press("id:export-delivery-toggle");
  await app.waitFor("id:export-naming-input");
  await app.press("取消");

  // 2. Switch to Compress -> enable Target size budget mode (≤200K) and verify compressFile receives maxBytes
  await app.press("图片压缩");
  await app.press("id:compress-mode-budget");
  await app.press("id:compress-budget-200");
  await app.waitUntil(() => compressCalls.some((c) => c.maxBytes === 200 * 1024));
  await app.waitFor("id:compress-stage-badge");

  // 3. Enter Custom Workflow mode via independent left-sidebar menu item -> renders Visual Workflow Canvas
  await app.press("id:nav-workflow");
  await app.waitFor("id:workflow-flow-graph");
  await app.waitFor("id:workflow-inspector-card");
  await app.waitFor("id:workflow-checkpoint-hud");
  await app.waitUntil(() => wfCalls.some((c) => c.previewMode && c.stepCount === 3));
  await app.waitFor("id:workflow-telemetry-hud");

  // Verify equal-height flush alignment in Workflow mode
  const stage = app.layout("id:stage-card")!;
  const wfInsp = app.layout("id:workflow-inspector-card")!;
  expect(Math.abs(stage.y - wfInsp.y)).toBeLessThanOrEqual(1);
  expect(Math.abs((stage.y + stage.height) - (wfInsp.y + wfInsp.height))).toBeLessThanOrEqual(1);

  // 4. Step-through preview: pin Step 1 (cutout) right on the visual flow node
  await app.press("id:wf-pin-s-cut");
  await app.waitUntil(() => wfCalls.some((c) => c.previewMode && c.upTo === "s-cut"));

  // 5. Switch to 1-to-3 Social Multi-Spec workflow via canvas quick-switch tab -> renders full-stage multi-spec grid
  await app.press("id:wf-tab-wf-social-multi");
  await app.waitFor("id:workflow-multi-grid");
  await app.waitFor("id:workflow-flow-graph");

  // 6. Open Workflow JSON Share/Import modal
  await app.press("id:wf-share-json-btn");
  await app.waitFor("id:wf-json-input");
  await app.press("id:wf-json-import-btn");

  // 7. Run workflow on current image (previewMode: false)
  await app.press("id:wf-run-btn");
  await app.waitUntil(() => wfCalls.some((c) => !c.previewMode));
});

test("startup runs quiet update check and Settings triggers interactive promptForUpdate", async () => {
  const promptCalls: Array<{ quiet?: boolean | null; locale?: string | null }> = [];
  const app = await open("./App.tsx", {
    width: 1160,
    height: 760,
    platform: "macos",
    storage: { "jevet.settings.v2": JSON.stringify({ onboardingCompleted: true, locale: "zh-CN" }) },
    modules: {
      ...stubbedModules(),
      "nsh/updater": {
        promptForUpdate: async (opts?: { quiet?: boolean | null; locale?: string | null }) => {
          promptCalls.push({ quiet: opts?.quiet, locale: opts?.locale });
        },
        shellInfo: () => ({ version: "0.3.0", build: 2, nshVersion: "0.11.1", packages: false }),
      },
    },
  });

  await app.waitUntil(() => promptCalls.length === 1);
  expect(promptCalls[0]).toEqual({ quiet: true, locale: "zh-CN" });

  await app.press("设置");
  await app.press("id:settings-check-updates");
  await app.waitUntil(() => promptCalls.length === 2);
  expect(promptCalls[1]).toEqual({ quiet: false, locale: "zh-CN" });
});
