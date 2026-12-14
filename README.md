# EffectCraft Studio Suite

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![WASM Shaders](https://img.shields.io/badge/WASM%20Shaders-49%20Zero--Import-0ea5e9.svg)](#1-native-wasm-effect-plug-ins-49-shaders)
[![Presets & Templates](https://img.shields.io/badge/Presets-267%20Core%20%2F%20271%20Canary-10b981.svg)](#3-capcut-style-visual-studio-browser-preview-browser)
[![EffectCraft Host](https://img.shields.io/badge/EffectCraft-v0.10.0%20%26%20v0.26.0%2B-f59e0b.svg)](#quick-start-3-steps)
[![Local First](https://img.shields.io/badge/Telemetry-Zero%20%2F%20100%25%20Local-6366f1.svg)](#architecture--safety-guarantees)

**The free, open-source, all-in-one plugin ecosystem for [EffectCraft](https://github.com/codewithgyan467/Effect-Craft-best-plugins) — combining 49 portable WebAssembly GPU/raster shaders, 267+ customizable ScriptUI presets (91 full templates), a CapCut-style live visual browser, 65 royalty-free CC0 sound effects, audio beat-syncing, beginner timeline guardrails, and opt-in local AI, 3D & Physics studios.**

No subscriptions. No paid packs. No cloud lock-in. Runs 100% locally on **Windows, macOS, and Linux**.

---

## Why EffectCraft Studio Suite?

| Feature | EffectCraft Studio Suite | Typical Paid Plugin Packs |
| --- | --- | --- |
| **Native Shaders** | **49 `.wasm` plug-ins** (45 ABI-1 + 4 ABI-2 temporal) with **0 external imports** | Closed native binaries / subscription DRM |
| **Templates & Presets** | **267 Core / 271 Canary** presets (**91 full templates**) with Mode: Simple (<= 5 sliders) & Mode: Pro | Static `.ffx` / `.mogrt` files without search or visual preview |
| **Visual Browser** | Live 4:5 real-footage frame previews, Before/After clip slider, **Favorites ★**, **Recently Used**, **Brand Kit** | Text-only dropdowns |
| **Sound Design** | **65 built-in CC0 `.wav` SFX** + automatic matched SFX dropping (`Auto-SFX`) | Separate manual audio libraries |
| **Rhythm & Easing** | Browser Web Audio BPM / **Beat Detector** -> comp markers + **5 visual motion-feel curves** | Manual graph-editor tweaking |
| **Beginner Guardrails** | 1-click **Draft Mode**, **Safe Zones**, **Aspect Ratio Converter**, **Tidy Timeline**, **Pre-Flight Health Check** | Manual black-edge / clipping debugging |
| **Pro Extensibility** | 5 opt-in modules: **ABI-2 Temporal Shaders**, **Local AI Sidecar**, **Three.js + Matter.js + 2D Rig**, **Visual Node Graph**, **MCP AI Co-Director** | Expensive single-purpose addons |

---

## Quick Start (3 Steps)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/codewithgyan467/Effect-Craft-best-plugins.git
cd Effect-Craft-best-plugins
npm install
```

### 2. Deploy Plug-ins, Panel & Auto-Loader into EffectCraft

Run the non-destructive Windows PowerShell installer (supports optional `-Backup` zip and `-Target canary` for EffectCraft `v0.26.0+`):

```powershell
powershell -ExecutionPolicy Bypass -File .\install-to-effectcraft.ps1 -Target stable -Backup
```

This copies:

- All **45 ABI-1 `.wasm`** shaders into `%APPDATA%\EffectCraft\Plug-ins\` (plus 4 ABI-2 shaders when `-EnableAbi2` is passed for `v0.26.0+`)
- The dockable **`EffectCraft Studio Hub.jsx`** ScriptUI panel into `%APPDATA%\EffectCraft\Scripts\ScriptUI Panels\`
- Silent **`EffectCraft_Studio_AutoLoad.jsx`** into `%APPDATA%\EffectCraft\Scripts\Startup\`
- CC0 SFX, media assets, and starter sandboxes into `%APPDATA%\EffectCraft\Media\`

### 3. Launch EffectCraft + Visual Studio Browser

- **Windows 1-Click:** Double-click `launch-visual-browser.bat` (starts EffectCraft on `--control 9877` + Visual Browser at `http://127.0.0.1:47320`).
- **Cross-Platform / Canary CLI:**

  ```bash
  # Stable (v0.10.0 on port 9877)
  npm start -- --stable

  # Canary (v0.26.0+ on port 9878)
  npm start -- --canary
  ```

---

## Included Suite Modules

### 1. Native WASM Effect Plug-ins (49 Shaders)

Compiled with AssemblyScript (`--optimizeLevel 3 --runtime stub`) and verified with zero external WASM imports (`WebAssembly.Module.imports(mod).length === 0`):

- **45 Core ABI-1 Shaders (`dist/Plug-ins/`):**
  - *Cinematography & Optics:* `ecfx.deep-glow`, `ecfx.lens-bokeh`, `ecfx.film-halation`, `ecfx.film-damage-16mm`, `ecfx.light-sweep`, `ecfx.sapphire-glint`, `ecfx.sunburst-rays`, `ecfx.anamorphic-flare`, `ecfx.gradient-map`, `ecfx.look-lut`
  - *VFX, Distort & Compositing:* `ecfx.glass-refraction`, `ecfx.arc-motion-blur`, `ecfx.pixel-sorter`, `ecfx.motion-tile`, `ecfx.spill-lightwrap`, `ecfx.matte-defringe`, `ecfx.long-shadow`, `ecfx.rim-light-3d`, `ecfx.slit-scan`, `ecfx.risograph-print`, `ecfx.liquid-wave-warp`, `ecfx.fisheye-lens`, `ecfx.polar-vortex`, `ecfx.mosaic-grid`, `ecfx.crt-scanlines`, `ecfx.pixel-smear`, `ecfx.cyber-glitch`, `ecfx.kaleidoscope`, `ecfx.extrude-3d`, `ecfx.spotlight-2d`, `ecfx.fractal-noise`, `ecfx.pixelate`, `ecfx.vignette`
  - *Mixed Media, Neon & Stylized:* `ecfx.saber-glow`, `ecfx.tracery-bevel`, `ecfx.oil-impasto`, `ecfx.paper-collage`, `ecfx.halftone-dots`, `ecfx.sketch-ink`, `ecfx.duotone-invert`, `ecfx.threshold-glow`, `ecfx.thermal-vision`, `ecfx.rgb-split`, `ecfx.posterize-time`, `ecfx.pixel-rain`
- **4 Temporal ABI-2 Shaders (`dist/Plug-ins-ABI2/` for EffectCraft `v0.26.0+`):**
  - `ecfx.optical-motion-blur` — RSMB-style optical-flow directional blur
  - `ecfx.temporal-denoise` — motion-compensated temporal denoise & exposure deflicker
  - `ecfx.true-datamosh` — inter-frame motion-vector displacement datamosh
  - `ecfx.echo-trails` — velocity-gated glowing multi-frame trails

### 2. Dockable ES3 ScriptUI Panel (`EffectCraft Studio Hub.jsx`)

Runs natively inside EffectCraft (`Window -> EffectCraft Studio Hub.jsx`) with strict **ES3 ExtendScript** compatibility, atomic Undo groups, persistent **★ Favorites** filtering, **Auto-SFX**, **3D Multi-View & Smooth Camera**, **Smart Mask & Cutout** tools, and beginner `Mode: Simple` customization dialogs.

### 3. CapCut-Style Visual Studio Browser (`preview-browser/`)

- **Visual Preset Grid (`267 Core / 271 Canary`):** Hover to scrub animated 4:5 real-footage previews, star **★ Favorites**, jump back via the **Recently Used** quick-access strip, compare frames with live **Before / After**, and customize plain-English controls (`Mode: Simple` vs `Mode: Pro`).
- **Flagship Template Library (91 Templates):** Covers Documentary/Editorial (`tpl_vox_highlighter`, `tpl_magnates_chapter`, `tpl_red_string`, `tpl_lemmino_doc`, `tpl_wiki_callout`, `tpl_redacted_doc`, `tpl_case_file_folder`, `tpl_revenue_odometer`), Viral/Social (`tpl_hormozi_captions`, `tpl_devin_hook`, `tpl_reddit_story_card`, `tpl_tier_list_board`, `tpl_creator_lanyard_id`, `tpl_launch_countdown`, `tpl_imessage_thread`, `tpl_x_post_card`, `tpl_ios_notification`), SaaS & Ads (`tpl_saas_dashboard`, `tpl_apple_bento_grid`, `tpl_us_vs_them_card`, `tpl_review_stars_card`, `tpl_price_slash_promo`), 3D/Retro, and Showcase templates (`tpl_depth_photo_pop`, `tpl_physics_word_drop`, `tpl_3d_device_hero`, `tpl_avatar_commentary`).
- **Edit Recipes & Starter Sandboxes:** 8 curated multi-step Edit Recipes (MagnatesMedia Documentary, Viral Reel, Anime/Car Velocity, Sam Kolder Travel, SaaS Promo, Gaming & Reaction, 90s Retro Music, Desi Comedy) plus 3 complete 10-second **Starter Sandboxes**.
- **Pinned Project Brand Kit & Auto-SFX:** Automatically inject your Brand Font, Primary Color, and Accent Color into templates, and automatically drop matched CC0 SFX (`65` built-in `.wav` tracks) synced at CTI.
- **Timing & Rhythm:** Client-side Web Audio API beat detector -> comp markers, 1-click Beat-Snap cuts, 5 visual motion-feel easing cards (`Apple Smooth`, `Snappy Whip`, `Heavy Slam`, `Rubber Bounce`, `Smooth Glide`), and non-destructive Template Retiming.
- **Guardrails & Plain-English Export:** `Draft Mode` toggle, `Tidy Timeline`, Social Safe-Zone overlays, 1-click Aspect Ratio Converter (`16:9`, `9:16`, `1:1`, `4:5`), `Fix My Comp` Health Check, and goal-based Export presets (Reels/Shorts, YouTube 1080p/4K, ProRes Alpha, GIF/Lottie).

### 4. Opt-In Modular Pro Studios (`modules/`, `config/studio.modules.json`)

Enable any Pro Studio from the **Modules** button in the Visual Browser toolbar:

1. `wasm-abi2` — Temporal multi-frame shaders (`ecfx.optical-motion-blur`, `temporal-denoise`, `true-datamosh`, `echo-trails`) for EffectCraft `v0.26.0+`.
2. `ai-sidecar` — Ephemeral local AI child-worker manager (`whisper.cpp` auto-captions + silence jump-cut, `Video Depth Anything` depth maps, `MatAnyone`/`RVM` video matting, `Demucs` stem-locked drum beats, `RIFE` slow motion) that exits immediately after completion to return 100% VRAM/RAM.
3. `studio-3d-physics` — Interactive **Three.js 3D `.glb` Stage**, **Matter.js 2D Rigid-Body Physics Sandbox -> Keyframe Baker**, and **Modular 2D Character Auto-Rigger** (hair spring inertia, auto-blink, lip-sync driver, 360-degree turn slider).
4. `node-graph` — Visual DAG Shader Node Graph + Macro Slider publisher, open **`.ecpack`** community pack import/export, and append-only **`.ecproj` scene compiler** writing timestamped projects to `assets/generated/`.
5. `mcp-director` — Local-first AI Co-Director (Ollama / `llama.cpp` / OpenAI-compatible) with Dry-Run plan preview, queued deterministic studio tools, native `effectcraft-cli mcp` passthrough, and single-undo atomic timeline edits.

---

## Architecture & Safety Guarantees

- **Single-Queue Socket Monopoly (`gateway/control-queue.mjs`):** All browser actions and Pro modules serialize over a single queued TCP bridge (`127.0.0.1:9877` or `9878`) with client action locking (`runWithActionLock`) so rapid clicks never overload the host.
- **Atomic Undo Groups:** Every template, rig, keyframe bake, tidy pass, or MCP Director action executes inside `app.beginUndoGroup(...)` / `app.endUndoGroup()`.
- **Strict ES3 ExtendScript:** Every `.jsx` file uses ES3 syntax (`var`, `function () {}`) enforced automatically in CI/local smoke tests.
- **Append-Only Scene Output:** Compiled `.ecproj` and `.ecpack` exports never overwrite an active user project; all generated files go into `assets/generated/`.

---

## Developer Commands

| Command | Description |
| --- | --- |
| `npm run build:wasm` | Compile all 45 ABI-1 + 4 ABI-2 `.wasm` plug-ins |
| `npm run build:scriptui` | Sync ScriptUI Hub and Startup Auto-Loader into `dist/` |
| `npm run build:sfx` | Regenerate synthesized CC0 sound effect assets & manifest |
| `npm run build:previews -- --only=id1,id2` | Render real 4:5 previews via headless `effectcraft-cli` |
| `npm test` | Run all 5 verification suites (WASM, ES3, Catalog/Assets, Queue Monopoly, Dual-Profile Gateway E2E) |
| `npm start -- --stable` | Launch Visual Studio Browser targeting `--control 9877` |
| `npm start -- --canary` | Launch Visual Studio Browser targeting `--control 9878` |

---

## Contributing & License

Pull requests for new WASM shaders, ExtendScript templates, creator styles, and CC0 SFX are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting.

Released under the [MIT License](LICENSE).
