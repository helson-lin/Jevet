# Foldjay v0.3 · 设计师 & 电商工作台 Handoff 文档（v4 最终定稿）

> **交接日期**：2026-12-28  
> **状态**：设计稿已通过 4 轮真机浏览器视觉与量化几何验收，所有核心指标实测归零（顶底对齐误差 `0px`、光学中轴误差 `0.0px`、`920×620` 画布占比 `70.4%`、全站 Popover `0` 越界）  
> **唯一视觉与交互真源**：[studio-pro-design.html](studio-pro-design.html)（v4 统一全宽顶栏 + 等高对称停靠三区工作台）  
> **参考规范**：[review.md](review.md)、[../app/theme.json](../app/theme.json)、[resize-design.html](resize-design.html)

---

## 1. 背景与最终架构决策

本轮升级面向 **设计师（UI / 平面 / 运营视觉）** 与 **电商用户（电商美工 / 店铺运营 / 跨境卖家）**，历经 4 轮迭代（底栏 → 画布内右浮层 → 对称停靠三区 → **统一全宽顶栏 + 等高对称停靠三区**），最终锁定以下 4 大架构决策：

1. **统一全宽顶栏（`52px`）+ 等高三栏主体行（`top` 与 `bottom` 均为 `0px` 绝对齐平）**：
   - 取消早期左栏探入顶栏造成的顶边高度差；左栏（`208px`）、中画布（`flex-1`）、右栏（`256px`）作为同级兄弟容器并列于统一顶栏下方，共享完全一致的 `top: 52px`、`bottom: 8px`、高度、`16px` 圆角与 `8px` 统一列间距。
2. **顶栏三轨同宽映射，光学中轴误差 `0.0px`**：
   - 顶栏左轨（`208px`：红绿灯 + Foldjay 品牌 + 侧栏开关）、中轨（`flex-1`：工具标题/单行文件名 + 绝对居中的 `原图 | 对比 | 结果`）、右轨（`256px`：`[复制图] [+ 添加] [右栏开关] [⋯]`）与下方三栏像素级同轨；无论左右栏展开或收起，**顶栏切换条、画布主体、底部缩放条永远严格沿同一条垂直中轴对齐（实测误差 `0.0px`）**。
3. **右栏扁平 3 层停靠架构 + 永续导出 CTA + `<1040px` 窄窗互斥抽屉**：
   - 右栏与左栏采用完全统一的 `--sidebar` 实底 + `1px` 描边 + 内部平铺细线分区（去掉套娃卡片与毛玻璃重影，彻底消灭 `12px` 棋盘格碎边，嵌套深度从 5 层降至 3 层）；
   - 右栏收起时，顶栏右侧自动平滑滑入紧凑主按钮 **`[ 导出 ▾ ]`**，确保主 CTA 100% 永续可达；
   - 窗口宽度 `< 1040px`（含 `920×620` 最小窗）时，左栏自动收为顶栏 `[◧ 5]` 触发的 **Overlay 浮动抽屉**，杜绝三栏挤压，使 `920×620` 画布宽度保持 **`648px`（70.4%）**、并排对比单图宽 **`288px`**。
4. **抠图两阶段流水线 + 所见即所得强压缩 + 一键配方交付闭环**：
   - ONNX 推理与像素合成解耦，支持毫秒级实时调参（去杂边/收缩扩张/羽化/纯 Alpha 蒙版、Trim 自动裁透明边、电商平台画布与 85% 占比、居中/贴底、双层接地影、独立贴纸描边、悬停试色 + 自定义 HEX/棚拍/证件色板）；
   - 压缩工具共享顶栏分屏质检，新增预计体积进度条仪表盘、WebP 有损、PNG 调色板量化、按目标体积上限自动二分命中 Q 值；
   - 补齐 `⌘V`/`⌘C` 剪贴板往返、拖入文件夹、批量多核并发与失败单独重试、以及导出命名模板/防重名/原目录/清 EXIF/同时导出 Alpha 蒙版/导出后「在文件夹中显示」。

---

## 2. 当前仓库状态提醒（交接必读）

- **保留已有 Resize WIP**：`app/App.tsx`、`app/src/components/{Stage,StudioDock,ExportDialog,SettingsDialog}.tsx`、`app/src/store/appStore.ts`、`app/src/i18n/index.ts`、`app/src/ui/Tooltip.tsx` 包含已完成的「尺寸调整」改进，**切勿丢弃**；在用 `DockedInspector.tsx` 替代底部 `StudioDock.tsx` 时，需将现有 Resize 状态与控件平滑迁入右侧平铺分区。
- **剪贴板权限已就绪**：[../app/nsh.json](../app/nsh.json) 已开启 `"clipboard": true`。
- **真机验收基线**：[studio-pro-design.html](studio-pro-design.html) 已在 `1160×760` 与 `920×620` 的 5 种组合态下全部验证 `sideTop === stageTop === inspTop === 52px`、`sideBot === stageBot === inspBot`、`diffTabsStage === 0px`、`cssClipped === false`。

---

## 3. 已锁定的设计 & 交互契约（实现时不得偏离）

### 3.1 空间与像素规格
| 区域 | `1160×760` 默认态 | `920×620` 窄窗态（`<1040px`） |
| --- | --- | --- |
| **统一全宽顶栏** | `height: 52px`，三轨同宽（`208px` / `flex-1` / `256px`，`gap: 8px`） | 左轨浮动为红绿灯 + `[◧ 队列数]`，隐藏顶部品牌字样与重复 `.ws-dims`，确保文件名零二次省略 |
| **左侧栏 `.sidebar`** | `208px` 停靠，与中/右栏顶底 `0px` 齐平，`16px` 圆角；工具置顶 → 冷静 `预设配方` 行 → 纵向队列（15 字符中间省略 + 悬停移除撤销）→ 底部设置/主题 | 自动转为 `224px` 绝对定位 **Overlay 抽屉**（带点击关闭遮罩），选图/切换工具后自动收起 |
| **中央画布 `.stage`** | 展开右栏 `664px`（57.2%），收起右栏 `928px`（80.0%）；纯净暗房，无寄生面板 | 展开右栏 `648px`（70.4%），收起右栏 `904px`（98.3%） |
| **右侧栏 `.docked-inspector`** | `256px` 平级停靠，与左栏同材质（`--sidebar` + `1px` 描边 + `16px` 圆角）；内部平铺细线分区（3 层嵌套）；顶部下方承载当前配方横幅；底部吸底「输出格式 + 全宽导出 CTA」 | `248px` 平级停靠；吸底 Footer 带轻量向上阴影提示滚动 |

### 3.2 核心交互铁律
1. **非原比例画布禁止强行卷帘对比**：当抠图画布非 `original`（如 `1000×1000`、`1200×1600`）或开启 `Trim` 时，默认进入 **`结果` 视图**；主动点 **`对比`** 时自动降级为 **左右并排双画板（Side-by-Side）**，杜绝主体错位撕裂。
2. **主 CTA 永续可达**：右栏展开时主导出按钮吸底于右栏底部；右栏收起或专注模式时，顶栏右轨自动滑入紧凑实心 Split-CTA `[ 导出 ▾ ]`，同时在顶栏 `⋯` 菜单提供导出兜底入口。
3. **浅色模式规范**：白底画布使用 `--shadow-artboard`（`1px solid rgba(15,23,42,0.13)` 清晰纸边 + 轻柔环境影）；浅色棋盘格严格对齐 `#E1E2E5 / #F0F1F3`；画布内 HUD/缩放条/角标切为浅色毛玻璃表面（`rgba(255,255,255,0.88)` + 深色字）。
4. **效果独立解耦与色板悬停试色**：安全占比线由构图分区内独立开关控制；双层接地投影与贴纸描边完全解耦；色板支持悬停实时试色、点击才应用。
5. **键盘与浮层安全**：
   - 全局热键：`I` 显隐右侧配置栏、按住 `Space` 瞬时看原图、`⌘V` 粘贴、`⌘C` 复制透明结果、`⌘E` 导出确认、`↑/↓` 切队列、`Esc` 关抽屉/退专注/关弹层；分屏竖线 `18px` 全高可拖，聚焦手柄 `←/→` 微调 `2%`。
   - **导出弹窗打开期间严格拦截全部底层全局快捷键**；Toast 固定在缩放条上方 `12px` 零撞顶部 HUD；全部 Popover 窗口顶层动态锚定防越界。

---

## 4. 三层核心代码改造清单

### Layer 1：Blood 原生核心（`core/src/`）

| 文件 | 改造目标 | 关键结构与函数 |
| --- | --- | --- |
| [../core/src/rembg.blood](../core/src/rembg.blood) | 拆分推理与合成两阶段；实现边缘精修、智能构图、双层接地影与外描边纯像素算子 | - `infer_mask_bytes(model_path, img_bytes, opts)` → 全分辨率 8-bit 灰度 Mask PNG + `MaskInferResult`<br>- `ComposeCutoutOptions`：`alpha_threshold`, `edge_shift (-8..8)`, `edge_feather (0..12)`, `decontaminate (0..100)`, `trim`, `canvas_w`, `canvas_h`, `subject_scale (0.5..0.98)`, `align ("center" \| "bottom")`, `shadow_opacity (0..100)`, `stroke_px`, `stroke_hex`, `bg_hex`, `output_format`, `quality`, `max_bytes`<br>- `compose_cutout_bytes(src_bytes, mask_bytes, opts)`<br>- 保留原 `remove_bg_bytes` 向后兼容 |
| [../core/src/image_ops.blood](../core/src/image_ops.blood) | 压缩增加目标体积二分搜索与多分辨率 ICO 打包 | - `CompressOptions` 新增 `max_bytes: u64 = 0`, `multi_size_ico: bool = false`<br>- `CompressResult` 新增 `used_quality: u32`, `hit_budget: bool`<br>- 新增 `encode_jpeg_within_budget(...)`（6 次二分命中最高 Q 值）<br>- `encode_ico` 支持多尺寸条目（`16/32/48/64/128/256`） |
| [../core/src/cabi.blood](../core/src/cabi.blood) | 导出 2 个新 C11 ABI 符号 | `@export("jevet_infer_mask_file")`、`@export("jevet_compose_cutout_file")` |
| `core/src/*_tests.blood` | 补充像素算子单元测试 | 覆盖去杂边、收缩/羽化、Trim、85% 居中/贴底、双层阴影、描边、二分限体积 |

### Layer 2：Rust `nshm` 桥接层（`app/ext/jevet-native/`）

| 文件 | 改造目标 | 关键细节 |
| --- | --- | --- |
| [../app/ext/jevet-native/Cargo.toml](../app/ext/jevet-native/Cargo.toml) | 引入轻量编码与桌面能力 crate | 有损 WebP（`webp`）、PNG 调色板量化（`imagequant` + `png`/`lodepng`）、系统剪贴板图像读写（`arboard`） |
| [../app/ext/jevet-native/src/types.rs](../app/ext/jevet-native/src/types.rs) | 同步 DTO | 新增 `MaskInfer*`/`ComposeCutout*`；扩展 `CompressOptions`/`CompressResult` |
| [../app/ext/jevet-native/src/ffi.rs](../app/ext/jevet-native/src/ffi.rs) | 绑定新 Blood C-ABI | 加载并封装 `jevet_infer_mask_file`、`jevet_compose_cutout_file`（保持 `BloodThreadGuard`） |
| [../app/ext/jevet-native/src/lib.rs](../app/ext/jevet-native/src/lib.rs) | 暴露原生接口与桌面闭环能力 | `infer_mask_file` / `compose_cutout_file`；`compress_file` 接入有损 WebP / PNG 量化与二分限体积；新增 `reveal_in_folder`、`read_clipboard_image`、`copy_image_to_clipboard`、`expand_input_paths`、`resolve_unique_path` |

### Layer 3：NSH 桌面前端（`app/`）

| 文件 | 改造目标 | 关键细节 |
| --- | --- | --- |
| [../app/src/store/appStore.ts](../app/src/store/appStore.ts) | 状态模型、两阶段缓存、压缩试算、配方与并发导出 | 扩展 `QueueItem`（`maskPath`/`compressPreviewPath`/`relativeDir`）；新增 `inspectorOpen`、折叠分区、抠图/压缩/配方 signals；`ensureCutoutMask` + `80ms` 防抖 `recomposeCutoutPreview`；`250ms` 防抖 `generateCompressPreview`；非 AI 4 并发导出池 + `retryFailedExports()` + Toast action 回调 |
| [../app/App.tsx](../app/App.tsx) | 改造成「统一全宽顶栏（52px）+ 等高三栏主体行」 | 顶部三轨同宽对齐下方三栏（macOS 红绿灯在左轨，Windows 控制区预留在右轨外侧）；`<1040px` 自动切换左栏为抽屉态；右栏收起时顶栏右轨显出紧凑 `[导出 ▾]`；移除底部 `StudioDock`；绑定 `I`/`Space`/`⌘V`/`⌘C` 并加弹窗热键拦截 |
| **新建** `app/src/components/DockedInspector.tsx`（取代 [../app/src/components/StudioDock.tsx](../app/src/components/StudioDock.tsx)） | 按 v4 定稿实现对称停靠右栏 | 与左栏同材质同圆角；顶部标题+重置+收起 → 配方横幅 → 扁平细线分区滚动区（抠图 4 分区、压缩体积条+策略、转码、迁入现有 Resize 完整控件）→ 吸底格式与全宽导出 Split-CTA |
| [../app/src/components/Sidebar.tsx](../app/src/components/Sidebar.tsx) | 移出原顶部的红绿灯/品牌至统一顶栏，释放队列高度 | 顶部直接起四大工具 → 冷静 `预设配方` 行 → 纵向队列（压缩徽标/失败红标/重试按钮/悬停移除撤销）→ 底部设置/主题；支持 `<1040px` Overlay 抽屉模式与文件夹拖入 |
| [../app/src/components/Stage.tsx](../app/src/components/Stage.tsx) & [../app/src/ui/shaders.ts](../app/src/ui/shaders.ts) | 纯净暗房画布 + 棋盘格 + 并排双画板 + 平移缩放 | 新增 `CHECKERBOARD_WGSL`；非原比例画布 `compare` 态切换 Side-by-Side 双画板；压缩态复用分屏与体积 HUD；支持放大拖拽平移、滚轮缩放与 `18px` 全高分屏热区 |
| [../app/src/components/ExportDialog.tsx](../app/src/components/ExportDialog.tsx) | 升级交付选项与配方预算展示 | 可折叠交付选项（命名模板、重名策略+覆盖警示、原图目录、清 EXIF、同时导出 Alpha 蒙版）；中间省略文件名；展示压缩/配方 `≤500KB` 预估体积 |
| [../app/src/i18n/index.ts](../app/src/i18n/index.ts) & [../app/App.test.tsx](../app/App.test.tsx) | 补齐三语文案与回归单测 | `zh-CN` / `en` / `ja` 全覆盖；补齐等高三栏、右侧停靠栏、两阶段抠图、构图、限体积压缩、配方与防重名测试 |

---

## 5. 分阶段实施路线与验证命令

- **Phase 1（骨架 + 底座 + 高频闭环）**：落地「统一顶栏 + 等高三栏 + `DockedInspector`」+ `CHECKERBOARD_WGSL` + Blood 两阶段 Mask/合成解耦 + 强压缩（WebP 有损/PNG 量化/限体积二分/分屏质检）+ 剪贴板 `⌘V`/`⌘C` + 导出防重名/原目录/显示文件/并发与失败重试。
- **Phase 2（设计师精修 + 电商智能构图）**：Blood 像素算子（去杂边、收缩羽化、Trim、画布占比与居中/贴底、双层接地影、独立描边）+ 悬停试色/自定义色板 + Side-by-Side 对比 + Alpha 蒙版预览/导出。
- **Phase 3（一键配方 + 文件夹批处理 + 进阶）**：6 套内置配方与自定义配方持久化 + 商品文件夹递归导入与保结构导出 +（后续）局部保留/擦除修补画笔。

```bash
# 1. Blood 核心校验与单元测试
cd core && blood check --all-errors && blood lint && blood test --engine native
mkdir -p dist && blood build jevet_core --emit cdylib --emit-header ./dist/jevet_core.h -o ./dist/libjevet_core.dylib

# 2. Rust 桥接层 + NSH 类型检查 + 无头单元测试 + 打包校验
cd ../app && nsh check && nsh test && nsh build
```

---

## 6. 关键工程预警

1. **CoreML 与 BRIA 2.0 回退规则**：macOS 上 `bria-rmbg-2.0.onnx` 必须沿用 `useGpuEnabled(modelFilename)` 走多线程 CPU，避免 CoreML 图拆分卡死。
2. **Blood FFI 线程守卫**：`app/ext/jevet-native` 在 `blocking(...)` 线程中调用新增 `jevet_*` 必须复用 `BloodThreadGuard`。
3. **Windows 无黑框调用 & 标题栏避让**：`reveal_in_folder` 等系统命令通过 `quiet_command` 调用；统一顶栏右侧需继续用 `rightControlsInset()` 为 Windows 原生窗口按钮预留 `138px` 安全区。
4. **防抖竞态保护**：快速拖动滑块时通过递增 `reqSeq` 丢弃过期异步预览返回，避免画布回跳闪烁。
5. **批处理并发控制**：非 AI 批处理限制 `Math.min(4, cores)` 防内存峰值；AI 抠图批处理保持串行复用已预热 ORT Session。
