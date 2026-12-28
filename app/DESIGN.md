# Foldjay NSH Design System & Architecture

## Target Platforms

- **Primary targets:** Desktop (`macos` AppKit, `windows` Win32, `linux` GTK 4).
- **Density & input:** Compact desktop controls (32pt control height, 12–16pt panel padding, keyboard shortcuts & focus rings, pointer hover feedback, native file drag-and-drop via `onFileDrop` and system dialogs via `FileDialog`).
- **Engine boundary:**
  - **UI & Screen State (TSX on QuickJS):** Navigation, batch file queue, tool options, interactive preview comparison, settings persistence (`Storage`), structured logs.
  - **Native Bridge (`ext/jevet-native`, Rust `nshm`):** Thin typed FFI bridge dynamically loading `libjevet_core` (`libloading`), executing all heavy I/O and ONNX inference off the engine thread via `nsh_core::prelude::blocking(...)`, with RAII `blood_thread_enter()` / `blood_thread_leave()`.
  - **Compute Kernel (`../core`, Blood `cdylib`):** Pure-Blood `pkg/image` decoding/resizing/transcoding/ICO, pure-Blood RFC 1321 MD5 verification, and cross-platform `dlopen`/`LoadLibrary` ONNX Runtime background removal with 3-slot LRU session cache and hardware EP fallback.

## Design Tokens (`theme.json`)

- **Palette:** Teal studio accent (`primary`) on cool slate neutrals (`background`, `card`, `sidebar`, `surface-inset`) with full light and dark parity.
- **Status roles:** `success` / `success-soft`, `warning` / `warning-soft`, `destructive`.
- **Radius hierarchy:** Outer cards `radius-card` (12pt), interactive controls `radius` (8pt), nested pills/insets `radius-inset` (6pt).
- **Icons:** Single Lucide-style stroke SVG set in `assets/icons/`, rendered through `src/ui/Icon.tsx` with `tintColor: token(...)`. No text/emoji icons.

## Motion Inventory

All motion honors reduced motion natively in NSH.

| Surface / Control | State Change | NSH Tool | Tokens / Classes |
| --- | --- | --- | --- |
| Primary sidebar `Tabs` | Active section indicator moves between Compress / Cutout / Models / Settings / Logs | `nsh/base` `Tabs` native spring indicator | `indicatorClass="inset-x-1.5 rounded-(--radius-inset) bg-accent"` |
| `ui/Button` | Hover wash & press tactile feedback | CSS/Tailwind native transition | `transition duration-150 active:scale-[0.98]` |
| `ui/Select` popup | Open / close menu from trigger | `nsh/base` `Select` `popupStartingClass` / `popupEndingClass` | `transition duration-150`, starting/ending `opacity-0 scale-95` |
| `ui/Switch` | Track color + thumb travel on toggle | `nsh/base` `Switch` `trackClass` / `thumbClass` | `transition-colors duration-150`, `transition-transform duration-150 checked:translate-x-4` |
| `ui/DropZone` | File drag enter / leave highlight | `onFileDragEnter` / `onFileDragLeave` + `classList` | `transition duration-150` border & accent tint swap |
| Batch processing `Progress` | Task progress bar fill | `nsh/base` `Progress` `indicatorClass` | `transition-all duration-200 bg-primary` |
| Preview Before/After toggle | Switch original vs cutout preview | `ui/Tabs` spring pill indicator | `indicatorClass="inset-y-1 rounded-(--radius-inset) bg-card shadow-xs"` |
