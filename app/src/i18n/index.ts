import { signal } from "nsh";
import { GPU_PROVIDER, PROVIDER_NAMES } from "../executionProvider";

const gpu = PROVIDER_NAMES[GPU_PROVIDER];

export type Locale = "zh-CN" | "en" | "ja";

export const LOCALE_OPTIONS: { value: Locale; title: string }[] = [
  { value: "zh-CN", title: "简体中文" },
  { value: "en", title: "English" },
  { value: "ja", title: "日本語" },
];

export const locale = signal<Locale>("zh-CN");

const DICT = {
  // Tools & navigation
  cut: ["智能抠图", "Remove Background", "背景を削除"],
  cutShort: ["智能抠图", "Cutout", "背景を削除"],
  compress: ["图片压缩", "Compress", "画像を圧縮"],
  convert: ["格式转换", "Convert", "形式を変換"],
  resize: ["调整尺寸", "Resize", "サイズ変更"],
  files: ["图片队列", "Images", "画像一覧"],
  add: ["添加图片", "Add images", "画像を追加"],
  shortAdd: ["添加", "Add", "追加"],
  settings: ["设置", "Settings", "設定"],
  sidebar: ["切换侧栏", "Toggle sidebar", "サイドバーを切替"],
  empty: ["暂无图片", "No images", "画像がありません"],
  drop: ["拖入图片即可开始", "Drop images here to start", "ここに画像をドロップ"],
  choose: ["选择图片", "Choose images", "画像を選択"],
  local: ["仅在本机处理 · 离线安全", "Processed locally on this device", "このデバイス内でオフライン処理"],
  clear: ["清空队列", "Clear queue", "一覧をクリア"],
  remove: ["从队列移除", "Remove from queue", "一覧から削除"],
  undo: ["撤销", "Undo", "元に戻す"],
  removed: ["已从队列移除", "Removed from queue", "一覧から削除しました"],
  unsupportedFormat: [
    "已忽略不支持的文件格式",
    "Skipped unsupported file format",
    "非対応のファイル形式をスキップしました",
  ],
  resetTool: ["重置当前工具", "Reset current tool", "現在のツールをリセット"],
  more: ["更多操作", "More actions", "その他の操作"],
  toJpg: ["转为 JPEG", "Convert to JPEG", "JPEG に変換"],
  toPng: ["转为 PNG", "Convert to PNG", "PNG に変換"],

  // Preview modes & zoom
  source: ["原图", "Original", "元画像"],
  compare: ["对比", "Compare", "比較"],
  result: ["效果", "Result", "仕上がり"],
  after: ["已抠图", "Cutout", "切り抜き後"],
  fit: ["适应窗口", "Fit", "全体表示"],
  bigger: ["放大", "Zoom in", "拡大"],
  smaller: ["缩小", "Zoom out", "縮小"],
  actual: ["重置缩放", "Reset zoom", "ズームをリセット"],
  focus: ["专注预览", "Focus preview", "プレビューを拡大"],
  exitFocus: ["退出专注预览", "Exit focus view", "プレビューを縮小"],
  pressSpace: ["按住空格查看原图", "Hold Space for original", "スペース長押しで元画像を表示"],
  generatingCutout: ["正在生成抠图预览…", "Generating cutout preview…", "切り抜きを生成中…"],
  runCutoutPreview: ["生成抠图预览", "Preview cutout", "切り抜きをプレビュー"],
  cutoutHint: ["点击生成预览或直接导出", "Click Preview or Export directly", "プレビュー生成または直接書き出し"],

  // Cutout controls
  bg: ["背景", "Background", "背景"],
  transparent: ["透明", "Transparent", "透明"],
  white: ["白色", "White", "白"],
  black: ["黑色", "Black", "黒"],
  sky: ["天蓝", "Sky", "空色"],
  purple: ["浅紫", "Lilac", "薄紫"],
  pink: ["浅粉", "Pink", "ピンク"],
  edges: ["边缘优化", "Refine edges", "境界を調整"],
  hard: ["硬边缘", "Hard edges", "境界を強調"],
  clip: ["阈值", "Cutoff", "しきい値"],
  edgeHelp: [
    "适合图标和轮廓清晰的物体，处理毛发建议关闭",
    "Best for solid shapes; leave off for hair and fur",
    "輪郭が明確な物向け。髪や毛並みにはオフ推奨",
  ],
  noAlpha: [
    "JPEG 不支持透明背景，已切换为白色背景",
    "JPEG uses white instead of transparency",
    "JPEG は透過不可のため白背景を使用します",
  ],
  switchedPNG: [
    "透明背景需要支持透明度的格式，已切换为 PNG",
    "Switched to PNG to preserve transparency",
    "透過背景を保持するため PNG に変更しました",
  ],

  // Compress / Convert / Resize controls
  quality: ["图片质量", "Quality", "画質"],
  lossless: ["无损压缩", "Lossless", "可逆圧縮"],
  keep: ["保留原尺寸", "Original size", "元のサイズ"],
  width: ["宽度", "Width", "幅"],
  height: ["高度", "Height", "高さ"],
  lock: ["锁定宽高比", "Lock aspect", "縦横比固定"],
  unlock: ["解除宽高比锁定", "Unlock aspect", "縦横比の固定を解除"],
  lockTip: ["已锁定宽高比 · 点击解锁", "Aspect locked · Click to unlock", "縦横比固定中 · クリックで解除"],
  unlockTip: ["自由比例 · 点击锁定", "Free aspect · Click to lock", "自由比率 · クリックで固定"],
  resizeMode: ["尺寸单位", "Resize unit", "サイズ単位"],
  resizeModePx: ["按像素调整", "Pixels", "ピクセル"],
  resizeModePct: ["按百分比缩放", "Percent", "パーセント"],
  scalePercent: ["缩放比例", "Scale percentage", "拡大・縮小率"],
  resizeFit: ["缩放方式", "Fit mode", "フィット方法"],
  fitFill: ["拉伸填充", "Stretch", "引き伸ばし"],
  fitCover: ["裁剪填充", "Crop to fit", "切り抜き"],
  fitContain: ["适应框内", "Fit inside", "枠内に収める"],
  fitFillShort: ["拉伸", "Stretch", "伸縮"],
  fitCoverShort: ["裁剪", "Crop", "切抜"],
  fitContainShort: ["适应", "Fit", "収める"],
  fitFillDesc: [
    "按目标宽高精确拉伸",
    "Stretch to exact dimensions",
    "指定サイズに引き伸ばす",
  ],
  fitCoverDesc: [
    "保持比例，居中裁剪填满",
    "Keep aspect, center-crop to fill",
    "比率を保ち中央で切り抜く",
  ],
  fitContainDesc: [
    "保持比例，完整容纳于框内",
    "Keep aspect, fit within bounds",
    "比率を保ち枠内に収める",
  ],
  presets: ["预设", "Presets", "プリセット"],
  presetsTip: ["常用尺寸与画幅预设", "Common size & frame presets", "定番サイズと画角プリセット"],
  presetOriginal: ["还原原尺寸", "Original size", "元のサイズに戻す"],
  presetGroupMaxEdge: ["最长边限制 · 不放大", "Max edge · No upscale", "長辺上限・拡大しない"],
  presetGroupFrames: ["常用画幅 · 裁剪", "Social frames · Crop", "定番画角・切り抜き"],
  presetGroupScale: ["按比例缩放", "Scale", "倍率"],
  resetSize: ["还原原尺寸", "Reset size", "元のサイズに戻す"],
  swapDims: ["互换宽高", "Swap width & height", "幅と高さを入替"],
  noUpscale: ["不放大", "No upscale", "拡大しない"],
  noUpscaleTip: ["小图保持原尺寸不放大", "Keep smaller images at original size", "小さい画像は原寸のまま維持"],
  formatOriginal: ["原格式", "Original", "元の形式"],
  formatOriginalSub: [
    "透明图保 PNG，照片保 JPEG",
    "Preserves PNG alpha & JPEG format",
    "透過 PNG や JPEG を維持",
  ],
  upscaleTag: ["放大", "Upscale", "拡大"],
  keptTag: ["未放大", "Original", "原寸維持"],
  clampedTag: ["已限幅", "Clamped", "上限補正"],
  limitInline: ["上限 16,384 px", "Max 16,384 px", "上限 16,384 px"],
  limit: ["最长边限制为 16,384 px", "Max dimension is 16,384 px", "長辺の上限は 16,384 px です"],

  // Export bar & dialog
  format: ["导出格式", "Format", "出力形式"],
  export: ["导出图片", "Export", "書き出す"],
  exportShort: ["导出", "Export", "書き出し"],
  single: ["导出此图", "Export image", "この画像を書き出す"],
  all: ["导出全部", "Export all", "すべて書き出す"],
  one: ["导出当前图片", "Export this image", "この画像を書き出す"],
  exportOptions: ["导出选项", "Export options", "書き出しオプション"],
  confirmExport: ["开始导出", "Export now", "書き出しを開始"],
  exporting: ["导出中…", "Exporting…", "書き出し中…"],
  saveTo: ["保存到", "Save to", "保存先"],
  browse: ["更改", "Browse", "変更"],
  shared: ["整批使用相同参数设置", "Same settings applied to all images", "全画像に同じ設定を適用"],
  exportDone: ["导出完成", "Export complete", "書き出しが完了しました"],
  exportPartial: ["部分导出失败", "Completed with errors", "一部エラーで完了しました"],
  countUnit: ["张图片", "images", "枚"],
  revealInFolder: ["在文件夹中显示", "Reveal in Folder", "フォルダで表示"],
  retryFailed: ["重试失败", "Retry failed", "失敗を再試行"],

  // Workbench, Inspector & Clipboard
  inspector: ["参数面板", "Inspector", "インスペクター"],
  toggleInspector: ["切换参数面板", "Toggle inspector", "インスペクター切替"],
  collapseInspector: ["收起参数面板", "Collapse inspector", "パネルを閉じる"],
  pasteImage: ["从剪贴板粘贴", "Paste image", "クリップボードから貼付"],
  copyResult: ["复制结果图片", "Copy result image", "結果をコピー"],
  exportMask: ["导出 Alpha 遮罩", "Export Alpha mask", "アルファマスクを書き出し"],
  copiedImage: ["已复制透明结果到剪贴板", "Copied result image to clipboard", "結果をクリップボードにコピーしました"],
  clipboardEmpty: ["剪贴板中未检测到图片", "No image found in clipboard", "クリップボードに画像がありません"],
  pasteKey: ["粘贴剪贴板图片", "Paste clipboard image", "クリップボードから貼付"],
  copyKey: ["复制当前结果", "Copy current result", "現在の結果をコピー"],

  // Workflows (Custom Multi-Step Pipelines)
  workflows: ["工作流", "Workflows", "ワークフロー"],
  selectWorkflow: ["切换工作流", "Select workflow", "ワークフローを選択"],
  workflowStepsUnit: ["步", "steps", "ステップ"],
  newWorkflow: ["新建工作流", "New workflow", "新規ワークフロー"],
  dupWorkflow: ["复制工作流", "Duplicate workflow", "ワークフローを複製"],
  delWorkflow: ["删除工作流", "Delete workflow", "ワークフローを削除"],
  importWorkflowJson: ["导入 / 分享 JSON", "Import / Share JSON", "JSON をインポート / 共有"],
  copyJson: ["复制 JSON", "Copy JSON", "JSON をコピー"],
  applyJson: ["导入并应用", "Import & Apply", "インポートして適用"],
  jsonCopied: ["已复制工作流 JSON 到剪贴板", "Copied workflow JSON", "ワークフロー JSON をコピーしました"],
  jsonImported: ["已导入工作流", "Imported workflow", "ワークフローをインポートしました"],
  jsonInvalid: ["JSON 格式无效或缺少 steps", "Invalid workflow JSON", "無効なワークフロー JSON です"],
  wfCreated: ["已创建自定义工作流", "Created custom workflow", "カスタムワークフローを作成しました"],
  wfStepCutout: ["智能抠图", "AI Cutout", "AI 切り抜き"],
  wfStepFrame: ["构图与背景", "Frame & BG", "構図と背景"],
  wfStepResize: ["尺寸调整", "Resize", "サイズ変更"],
  wfStepCompress: ["压缩与格式", "Compress & Format", "圧縮と形式"],
  wfStepMulti: ["多规格分发", "Multi-Spec Export", "マルチ仕様出力"],
  addStep: ["添加步骤", "Add step", "ステップを追加"],
  moveUp: ["上移", "Up", "上へ"],
  moveDown: ["下移", "Down", "下へ"],
  previewUpToHere: ["预览至此步", "Preview to here", "ここまでプレビュー"],
  runWorkflow: ["运行工作流", "Run workflow", "ワークフローを実行"],
  runWorkflowOne: ["运行工作流（当前图）", "Run on current image", "現在の画像で実行"],
  runWorkflowAll: ["运行全部", "Run on all", "すべて実行"],
  estOutput: ["预计输出", "Estimated output", "出力予測"],
  multiSpecOutputs: ["多规格同步产出", "Multi-spec outputs", "マルチ仕様出力"],
  specsCountSuffix: ["规格", "specs", "仕様"],
  wfTmallName: ["天猫 800 主图流水线", "Tmall 800 Studio Pipeline", "EC 800×800 白背景フロー"],
  wfSocialMultiName: ["社媒三端一键分发", "Social 3-Spec Fan-Out", "SNS 3仕様一括出力"],
  wfWebFastName: ["Web 极速切图压缩", "Web Fast Resize & WebP", "Web 高速リサイズ圧縮"],
  wfStickerName: ["透明贴纸 SKU 素材", "Transparent SKU Sticker", "透過ステッカー素材"],
  addSpec: ["添加规格", "Add spec", "仕様を追加"],
  wfViewFlow: ["流程图", "Flow", "フロー図"],
  wfViewPreview: ["大图预览", "Preview", "プレビュー"],
  wfInputNode: ["输入图片", "Input", "入力画像"],
  wfOutputNode: ["输出结果", "Output", "出力結果"],
  wfDropHint: ["拖入图片到此工作流即可实时预览并批量运行", "Drop images to preview & batch run this workflow", "画像をドロップしてプレビュー・一括実行"],
  wfNodeConfig: ["节点参数", "Node Settings", "ノード設定"],
  wfSelectNodeHint: ["点击中间流程图中的任意步骤节点以配置参数", "Select any step node on the flow canvas to configure", "フロー図上のステップを選択して設定を編集"],
  wfBypassed: ["已绕过", "Bypassed", "スキップ中"],
  wfPreviewActive: ["预览截止此步", "Preview up to here", "ここまでプレビュー中"],

  // Recipes (Presets)
  recipes: ["预设配方", "Recipes", "プリセットレシピ"],
  recipeActive: ["配方已应用", "Recipe active", "レシピ適用中"],
  recipeApplied: ["已应用配方", "Applied recipe", "レシピを適用しました"],
  recipeCleared: ["已退出配方模式", "Exited recipe", "レシピを解除しました"],
  saveRecipe: ["保存当前为配方", "Save current as recipe", "現在の設定を保存"],
  recipeSaved: ["已保存自定义配方", "Saved custom recipe", "カスタムレシピを保存しました"],
  recipeTaobaoName: ["淘宝 / 天猫 800 白底", "Taobao / Tmall 800 White", "EC 800×800 白背景"],
  recipeTaobaoSub: ["800×800 · #FFF · 85% 居中 · 阴影 · ≤500K", "800×800 · #FFF · 85% · Shadow · ≤500KB", "800×800 · 白 · 85% · 影 · ≤500KB"],
  recipeAmazonName: ["Amazon 2000 旗舰白底", "Amazon 2000 Studio White", "Amazon 2000 白背景"],
  recipeAmazonSub: ["2000×2000 · #FFF · 85% 居中 · Q92", "2000×2000 · #FFF · 85% · JPEG Q92", "2000×2000 · 白 · 85% · JPEG Q92"],
  recipeVerticalName: ["小红书 / 抖音 3:4 竖版", "Social 3:4 Vertical", "SNS 3:4 縦長"],
  recipeVerticalSub: ["1200×1600 · #F7F7F7 · 置底 · 阴影", "1200×1600 · #F7F7F7 · Bottom · Shadow", "1200×1600 · #F7F7F7 · 下揃え · 影"],
  recipeStickerName: ["透明贴纸 / SKU 素材", "Transparent Sticker / SKU", "透過ステッカー素材"],
  recipeStickerSub: ["去白边 Trim · 透明 PNG · 4px 描边", "Trim · Transparent PNG · 4px Stroke", "余白トリム · 透過 PNG · 4px 枠線"],
  recipeWebOptName: ["Web 极致压缩", "Web Fast Delivery", "Web 向け軽量圧縮"],
  recipeWebOptSub: ["WebP 有损 · Q82 · ≤200KB", "Lossy WebP · Q82 · ≤200KB", "非可逆 WebP · Q82 · ≤200KB"],
  recipeBudget500Name: ["平台限容 ≤500KB", "Platform Budget ≤500KB", "容量制限 ≤500KB"],
  recipeBudget500Sub: ["JPEG · 自动二分调质至 500KB 内", "JPEG · Auto-fit within 500KB", "JPEG · 500KB 以内に自動調整"],

  // Cutout Inspector sections
  sectionModelBg: ["模型与背景", "Model & Background", "モデルと背景"],
  sectionEdge: ["边缘精修", "Edge Refinement", "エッジ補正"],
  sectionFraming: ["智能构图与白边", "Smart Framing & Trim", "構図・余白トリム"],
  sectionEffects: ["阴影与描边", "Shadow & Stroke", "影と枠線"],
  decontaminate: ["去色溢", "Decontaminate", "色かぶり除去"],
  edgeShift: ["收缩 / 扩展", "Shrink / Expand", "収縮 / 拡張"],
  edgeFeather: ["边缘羽化", "Feather", "ぼかし"],
  alphaMask: ["Alpha 遮罩视图", "Alpha mask view", "アルファマスク表示"],
  alphaMaskSub: ["黑白预览透明通道细节", "Inspect grayscale matte", "グレースケールで透過確認"],
  trimMargins: ["自动裁除透明白边 (Trim)", "Auto-trim margins", "透明余白を自動トリム"],
  canvasPreset: ["电商标准画布", "Standard canvas", "標準キャンバス"],
  canvasOriginal: ["保持原画布", "Original canvas", "元サイズ維持"],
  fillRatio: ["主体占比", "Subject fill", "被写体比率"],
  alignMode: ["主体对齐", "Alignment", "配置"],
  alignCenter: ["视觉居中", "Center", "中央"],
  alignBottom: ["贴底摆放", "Bottom", "下揃え"],
  safeGuide: ["85% 安全框参考线", "85% safe guide", "85% セーフガイド"],
  contactShadow: ["真实接触阴影", "Contact shadow", "接地シャドウ"],
  shadowStrength: ["阴影强度", "Shadow opacity", "影の濃さ"],
  outerStroke: ["贴纸外描边", "Outer stroke", "外側ストローク"],
  strokeWidth: ["描边宽度", "Stroke width", "枠線の太さ"],
  strokeColor: ["描边颜色", "Stroke color", "枠線の色"],
  customHex: ["自定义色值", "Custom HEX", "カスタム色"],
  customColor: ["自定义取色", "Custom color picker", "カラーピッカー"],
  recentColors: ["最近取色", "Recent", "最近使った色"],

  // Compress Inspector sections
  sectionSizeMeter: ["体积预估", "Size Estimator", "サイズ予測"],
  sectionQuality: ["压缩策略", "Compression", "圧縮方式"],
  sectionFormatOpts: ["格式选项", "Format Options", "形式オプション"],
  compressModeQuality: ["按质量", "Quality", "画質指定"],
  compressModeBudget: ["目标体积", "Target size", "目標サイズ"],
  targetBudget: ["目标上限", "Max file size", "上限サイズ"],
  budgetFit: ["已满足目标体积", "Within target size", "目標サイズ達成"],
  budgetWarn: ["已降至最低画质仍超限", "Exceeds target at min quality", "最低画質でも上限超過"],
  pngQuantize: ["PNG 256 色有损量化", "PNG lossy palette", "PNG 256色減色圧縮"],
  pngQuantizeSub: ["TinyPNG 同类算法，体积直降 60%+", "TinyPNG-style 60%+ smaller", "透過を保ち約60%軽量化"],
  webpLossy: ["WebP 有损压缩", "Lossy WebP", "非可逆 WebP"],
  webpLossySub: ["按质量/目标体积高效压缩并保留透明", "Smaller with alpha preserved", "透過維持のまま高圧縮"],
  flattenBg: ["透明铺底色", "Alpha matte", "透過の背景色"],
  compressedLabel: ["压缩后", "Compressed", "圧縮後"],
  computingPreview: ["计算预估中…", "Estimating…", "計算中…"],
  multiSizeIco: ["多尺寸 ICO 图标集", "Multi-size ICO bundle", "マルチサイズ ICO"],
  multiSizeIcoSub: ["自动打包 16–256px 全套分辨率", "Embeds 16–256px PNG icons", "16–256px を一括格納"],
  sectionDimensions: ["目标尺寸", "Dimensions", "サイズ"],
  sectionOptions: ["适配与选项", "Fit & Options", "フィットと設定"],

  // Export Delivery Options
  deliveryOptions: ["高级交付设置", "Delivery Options", "書き出し詳細設定"],
  namingTemplate: ["命名模板", "Naming template", "ファイル名テンプレート"],
  conflictPolicy: ["同名文件处理", "If file exists", "同名ファイルの処理"],
  conflictIncrement: ["自动编号 (1)", "Auto number", "連番を付与"],
  conflictOverwrite: ["直接覆盖", "Overwrite", "上書き"],
  conflictSkip: ["跳过已存在", "Skip existing", "スキップ"],
  overwriteWarn: ["注意：同名目标文件将被直接覆盖", "Warning: existing files will be overwritten", "注意：既存ファイルが上書きされます"],
  useOrigDir: ["导出到原图所在目录", "Save alongside original", "元画像と同じフォルダに保存"],
  coExportMask: ["同时导出独立 Alpha 遮罩图", "Also export Alpha mask PNG", "アルファマスク PNG も同時に書き出す"],

  // Settings modal tabs & general
  tabGeneral: ["通用", "General", "一般"],
  tabModels: ["AI 模型", "AI Models", "AI モデル"],
  tabEngine: [`引擎与 ${gpu}`, `Engine & ${gpu}`, `エンジン / ${gpu}`],
  language: ["语言", "Language", "言語"],
  theme: ["外观", "Appearance", "外観"],
  system: ["跟随系统", "System", "システム"],
  light: ["浅色", "Light", "ライト"],
  dark: ["深色", "Dark", "ダーク"],
  destination: ["默认输出目录", "Default output folder", "既定の出力フォルダ"],
  model: ["抠图模型", "Cutout model", "切り抜きモデル"],
  manageModels: ["管理模型", "Manage", "管理"],
  moreModels: ["管理 / 下载更多模型…", "Manage / Download models…", "モデルを管理・ダウンロード…"],
  modelSwitched: ["已切换抠图模型", "Switched cutout model", "切り抜きモデルを変更しました"],
  modelNeedDownload: ["请先下载该模型后即可使用", "Download this model first to use it", "先にこのモデルをダウンロードしてください"],
  done: ["完成", "Done", "完了"],
  cancel: ["取消", "Cancel", "キャンセル"],
  close: ["关闭", "Close", "閉じる"],
  logs: ["运行日志", "Activity log", "ログ"],
  shortcut: ["快捷键", "Shortcuts", "ショートカット"],
  backSettings: ["返回设置", "Back to Settings", "設定に戻る"],
  version: ["版本", "Version", "バージョン"],
  githubRepo: ["GitHub 仓库", "GitHub Repository", "GitHub リポジトリ"],
  checkUpdates: ["检查更新", "Check for Updates", "アップデートを確認"],
  checkingUpdates: ["正在检查…", "Checking…", "確認中…"],
  updatesDevNotice: [
    "仅打包后的正式版本支持在线更新",
    "Online updates are available in packaged releases",
    "オンライン更新はパッケージ版で利用できます",
  ],

  // Settings -> AI Models
  dlConfig: ["模型下载配置", "Model Download", "モデルダウンロード設定"],
  mirror: ["下载源", "Download source", "ダウンロード元"],
  official: ["Foldjay 官方源（推荐）", "Foldjay Official (Recommended)", "Foldjay 公式（推奨）"],
  github: ["GitHub / ModelScope", "GitHub / ModelScope", "GitHub / ModelScope"],
  hfMirror: ["国内加速镜像（HF / MS）", "China Mirror (HF / MS)", "ミラー（HF / MS）"],
  customMirror: ["自定义镜像地址", "Custom mirror URL", "カスタムミラー URL"],
  mirrorUrlPlaceholder: [
    "https://mirror.example.com/foldjay/models/",
    "https://mirror.example.com/foldjay/models/",
    "https://mirror.example.com/foldjay/models/",
  ],
  modelDir: ["模型目录", "Models folder", "モデル保存先"],
  rescan: ["扫描", "Scan", "スキャン"],
  verifyMd5: ["下载后自动校验 MD5", "Verify MD5 after download", "ダウンロード後に MD5 を検証"],
  verifyMd5Sub: [
    "生成 .md5 缓存文件，防止模型损坏",
    "Writes .md5 sidecar to verify integrity",
    ".md5 サイドカーで破損を防止します",
  ],
  builtinModels: ["内置模型列表", "Built-in Models", "組み込みモデル"],
  inUse: ["使用中", "Active", "使用中"],
  ready: ["已安装", "Installed", "インストール済み"],
  checksumErr: ["校验异常", "Checksum mismatch", "検証エラー"],
  notInstalled: ["未下载", "Not installed", "未取得"],
  useModel: ["使用", "Use", "使用"],
  download: ["下载", "Download", "ダウンロード"],
  downloading: ["下载中", "Downloading", "ダウンロード中"],
  verifying: ["校验 MD5…", "Verifying MD5…", "MD5 検証中…"],
  warmup: ["预热", "Warmup", "予熱"],
  warmed: ["已预热", "Warmed", "予熱済み"],
  deleteModel: ["删除", "Delete", "削除"],
  modelReadyToast: ["模型下载并校验完成", "Model downloaded & verified", "モデルのダウンロード完了"],
  modelDownloadFail: ["模型下载失败", "Model download failed", "ダウンロードに失敗しました"],
  modelDeleted: ["已删除本地模型文件", "Deleted local model", "モデルを削除しました"],
  modelWarmed: ["模型已预热至会话缓存", "Warmed up in session cache", "セッションキャッシュに予熱済み"],

  // Built-in model tags, groups & specialty descriptions
  modelGroupInstalled: ["已安装模型", "Installed Models", "インストール済み"],
  modelGroupDownload: ["可下载模型", "Available to Download", "ダウンロード可能"],
  modelTagSilueta: ["极速", "Fast", "高速"],
  modelTagRmbg14: ["推荐", "Best", "おすすめ"],
  modelTagU2net: ["通用", "Balanced", "汎用"],
  modelTagHuman: ["人像", "Portrait", "人物"],
  modelTagIsnet: ["高清", "HD 1024", "高精細"],
  modelTagBria: ["极致", "Studio", "最高品質"],
  modelDescSilueta: [
    "轻量极速 · 日常物体与简单背景",
    "Fast & lightweight · Everyday objects",
    "軽量高速・日常の被写体向け",
  ],
  modelDescRmbg14: [
    "综合精度最佳 · 人物、发丝与电商图",
    "Best overall · Hair, people & products",
    "総合精度最高・人物や髪、商品に最適",
  ],
  modelDescU2net: [
    "通用均衡 · 常见物体与静物分割",
    "Balanced · General objects & stills",
    "汎用バランス・一般的な被写体向け",
  ],
  modelDescHuman: [
    "人像专精 · 证件照、半身与全身人物",
    "Portrait specialist · People & ID photos",
    "人物特化・証明写真やポートレート",
  ],
  modelDescIsnet: [
    "1024px 高清细节 · 复杂轮廓与毛发",
    "High-res 1024px · Fine edges & fur",
    "高解像度 1024px・細かい輪郭や毛並み",
  ],
  modelDescBria: [
    "工作室级边缘 · 极致细节（耗时较长）",
    "Studio-grade edges · Highest detail (slower)",
    "スタジオ品質・精密エッジ（処理長め）",
  ],

  // Settings -> Engine and hardware acceleration
  engineReady: ["已就绪", "Ready", "準備完了"],
  engineOffline: ["未加载", "Offline", "未読込"],
  epFallbackWarn: ["已回退至 CPU", "Using CPU fallback", "CPU に切替済み"],
  epCpuActive: ["CPU 模式", "CPU Mode", "CPU モード"],
  epSection: [`硬件加速（${gpu} / GPU）`, `Hardware Acceleration (${gpu} / GPU)`, `ハードウェア加速（${gpu} / GPU）`],
  ep: ["推理后端", "Execution provider", "推論バックエンド"],
  epCoreml: ["CoreML（Apple 神经引擎）", "CoreML (Apple Silicon)", "CoreML（Apple Silicon）"],
  epAuto: ["自动选择（优先硬件加速）", "Auto (Prefer hardware EP)", "自動（ハードウェア優先）"],
  epDirectml: ["DirectML（Windows GPU）", "DirectML (Windows GPU)", "DirectML（Windows GPU）"],
  epCuda: ["CUDA（NVIDIA GPU）", "CUDA (NVIDIA GPU)", "CUDA（NVIDIA GPU）"],
  epCpu: ["仅 CPU（高兼容性）", "CPU only (Compatibility)", "CPU のみ（互換性重視）"],
  coremlUnits: ["CoreML 计算单元", "CoreML compute units", "CoreML 計算ユニット"],
  unitsAll: ["全部（神经引擎 + GPU + CPU）", "All (Neural Engine + GPU + CPU)", "すべて（ANE + GPU + CPU）"],
  unitsAne: ["神经引擎 + CPU（低功耗）", "Neural Engine + CPU (Low power)", "ANE + CPU（省電力）"],
  unitsGpu: ["GPU + CPU", "GPU + CPU", "GPU + CPU"],
  coremlFp16: ["CoreML FP16 半精度推理", "CoreML FP16 precision", "CoreML FP16 半精度推論"],
  coremlFp16Sub: [
    "提升 Apple Silicon 推理速度并降低内存占用",
    "Faster inference and lower memory on Apple Silicon",
    "Apple Silicon での高速化と省メモリ化",
  ],
  cpuFallback: ["自动回退至 CPU", "Automatic CPU fallback", "CPU へ自動フォールバック"],
  cpuFallbackSub: [
    "硬件加速不可用或算子受限时自动切回 CPU",
    "Falls back to CPU if hardware EP is unavailable",
    "ハードウェア加速が使えない場合に CPU へ切替",
  ],
  cpuSection: ["CPU 推理与缓存", "CPU Inference & Cache", "CPU 推論とキャッシュ"],
  threads: ["CPU 线程数", "CPU threads", "CPU スレッド数"],
  threadsSub: [
    "建议设为物理核心数的一半以保持界面流畅",
    "Half of physical cores keeps UI responsive",
    "物理コア数の半分程度が快適です",
  ],
  graphOpt: ["图优化等级", "Graph optimization", "グラフ最適化"],
  optAll: ["全部优化（All）", "All optimizations", "すべて最適化（All）"],
  optExtended: ["扩展优化（Extended）", "Extended", "拡張（Extended）"],
  optBasic: ["基础优化（Basic · 稳健）", "Basic (Stable)", "基本（Basic・安定）"],
  optDisabled: ["关闭（Disabled）", "Disabled", "無効（Disabled）"],
  sessionCache: ["模型会话缓存（LRU）", "Session cache (LRU)", "セッションキャッシュ（LRU）"],
  cachedCount: ["已缓存", "Cached", "キャッシュ済み"],
  clearCache: ["清空缓存", "Clear", "クリア"],
  cacheCleared: ["已释放模型会话缓存", "Cleared ONNX session cache", "セッションキャッシュを解放しました"],
  advancedPaths: ["高级 · 本地动态库路径", "Advanced · Native Libraries", "詳細・ネイティブライブラリ"],
  coreLibLabel: ["Blood 核心库", "Blood Core Library", "Blood コアライブラリ"],
  ortLibLabel: ["ONNX Runtime 动态库", "ONNX Runtime Library", "ONNX Runtime ライブラリ"],
  autoDiscover: ["留空自动发现", "Leave blank to auto-discover", "空欄で自動検出"],
  reloadRuntime: ["重载引擎", "Reload Runtime", "再読込"],
  runtimeReloaded: ["引擎已重新加载", "Runtime reloaded", "エンジンを再読込しました"],

  // Logs & shortcuts
  filterAll: ["全部", "All", "すべて"],
  filterInfo: ["信息", "Info", "情報"],
  filterWarn: ["警告", "Warn", "警告"],
  filterError: ["错误", "Error", "エラー"],
  clearLogs: ["清空日志", "Clear logs", "ログをクリア"],
  noLogs: ["暂无匹配的日志记录", "No log entries match this filter", "一致するログはありません"],
  prevNext: ["切换图片", "Previous / next image", "前後の画像"],
  originalKey: ["按住查看原图", "Hold for original", "長押しで元画像を表示"],

  // Loading states
  bootingEngine: ["正在初始化本地引擎…", "Initializing local engine…", "ローカルエンジンを初期化中…"],
  cuttingBgTitle: ["正在智能抠图…", "Removing background…", "背景を切り抜き中…"],
  warmingUp: ["预热中", "Warming up", "予熱中"],
  processingImage: ["处理中…", "Processing…", "処理中…"],

  // Onboarding
  welcomeGuide: ["使用引导", "Welcome Guide", "はじめに"],
  obSkip: ["跳过", "Skip", "スキップ"],
  obBack: ["上一步", "Back", "戻る"],
  obNext: ["下一步", "Continue", "次へ"],
  obStart: ["开始使用 Foldjay", "Start Using Foldjay", "Foldjay を始める"],
  obPickFirst: ["立即选择图片", "Choose Images", "画像を選択"],
  obStep1Title: ["欢迎使用 Foldjay", "Welcome to Foldjay", "Foldjay へようこそ"],
  obStep1Sub: [
    "离线、快速的原生桌面图片处理与 AI 抠图工作室",
    "Fast, offline native image processing & AI cutout studio",
    "オフライン高速ネイティブ画像処理・AI 背景透過スタジオ",
  ],
  obFeatCut: ["离线 AI 抠图", "Offline AI Cutout", "オフライン AI 透過"],
  obFeatCutDesc: [`本地 ONNX 推理，支持 ${gpu} 加速`, `Local ONNX + ${gpu} acceleration`, `ローカル ONNX + ${gpu} 加速`],
  obFeatOpt: ["压缩与转换", "Compress & Convert", "圧縮・形式変換"],
  obFeatOptDesc: ["Lanczos 高清缩放与多格式导出", "Lanczos scaling & multi-format export", "Lanczos リサイズ・多形式書き出し"],
  obFeatPriv: ["隐私零上传", "100% Private", "完全ローカル処理"],
  obFeatPrivDesc: ["所有图片仅在本机处理，绝不上传", "Zero cloud upload, stays on device", "クラウド送信なし・端末内で完結"],
  obStep2Title: ["本地引擎与 AI 模型", "Engine & AI Models", "エンジンと AI モデル"],
  obStep2Sub: [
    "检查本机推理环境并准备至少一个抠图模型",
    "Verify local runtime and ensure an AI cutout model is ready",
    "ローカル実行環境と切り抜きモデルを確認します",
  ],
  obNativeEngine: ["本地推理引擎", "Local Compute Engine", "ローカル推論エンジン"],
  obChecking: ["检测中…", "Checking…", "確認中…"],
  obHardwareAccel: ["硬件加速", "Hardware Acceleration", "ハードウェア加速"],
  obHardwareAccelSub: [
    `优先使用 ${gpu}，不可用时自动回退至 CPU`,
    `Prefer ${gpu} and fall back to CPU if unavailable`,
    `${gpu} を優先し、利用できない場合は CPU に自動切替`,
  ],
  obRecModels: ["推荐抠图模型", "Recommended Models", "おすすめモデル"],
  obStep3Title: ["3 秒快速上手", "Ready in 3 Seconds", "3 秒で使い始める"],
  obStep3Sub: [
    "一套流畅的工作流，覆盖导入、对比与批量导出",
    "One unified workflow for importing, comparing, and batch export",
    "読み込み・比較・一括書き出しをひとつの流れで",
  ],
  obTip1Title: [
    "1. 拖入图片，四项工具共享队列",
    "1. Drop images once, switch tools freely",
    "1. 画像をドロップ、4 ツールで共通利用",
  ],
  obTip1Desc: [
    "支持 PNG / JPEG / WebP / HEIC / GIF / BMP，在抠图、压缩、转换与调尺寸间无缝切换。",
    "Supports PNG, JPEG, WebP, HEIC, GIF, and BMP across Cutout, Compress, Convert, and Resize.",
    "PNG / JPEG / WebP / HEIC / GIF / BMP に対応し、ツール切替もシームレス。",
  ],
  obTip2Title: [
    "2. 拖动分界线，精细对比边缘",
    "2. Drag divider to inspect edges",
    "2. 境界線をドラッグして細部を確認",
  ],
  obTip2Desc: [
    "实时对比原图与透明结果，支持一键换底色预览、边缘阈值调节与缩放查看。",
    "Compare original vs cutout live with backdrop swatches, alpha threshold, and zoom.",
    "元画像と透過結果をリアルタイム比較。背景色プレビューやエッジ調整にも対応。",
  ],
  obTip3Title: [
    "3. 默认导出至「下载」，支持批量处理",
    "3. Export to Downloads, single or batch",
    "3. ダウンロードへ書き出し、一括処理対応",
  ],
  obTip3Desc: [
    "右下角直接选择输出格式并一键导出，多张图片可通过下拉菜单整批导出。",
    "Pick your format right beside Export; batch export multiple files with one click.",
    "右下で形式を選んでワンクリック書き出し。複数枚の一括書き出しも可能です。",
  ],
} as const;

export type I18nKey = keyof typeof DICT;

const LOCALE_INDEX: Record<Locale, 0 | 1 | 2> = {
  "zh-CN": 0,
  en: 1,
  ja: 2,
};

export function t(key: I18nKey): string {
  return DICT[key][LOCALE_INDEX[locale()]];
}

/** Slight negative tracking suits large Latin headings, not CJK glyphs. */
export function headingTracking(): string {
  return locale() === "en" ? "tracking-tight" : "";
}

export function formatCount(n: number): string {
  const loc = locale();
  if (loc === "en") return `${n} ${n === 1 ? "image" : "images"}`;
  if (loc === "ja") return `${n}${t("countUnit")}`;
  return `${n} ${t("countUnit")}`;
}

export function formatResizeAxisSummary(axis: "w" | "h" | "max", value: number): string {
  const loc = locale();
  if (axis === "max") {
    if (loc === "en") return `Max edge ≤ ${value} px`;
    if (loc === "ja") return `長辺 ≤ ${value} px`;
    return `最长边 ≤ ${value} px`;
  }
  if (axis === "w") {
    if (loc === "en") return `Width ${value} px · Locked`;
    if (loc === "ja") return `幅 ${value} px · 比率固定`;
    return `按宽 ${value} px 等比`;
  }
  if (loc === "en") return `Height ${value} px · Locked`;
  if (loc === "ja") return `高さ ${value} px · 比率固定`;
  return `按高 ${value} px 等比`;
}
