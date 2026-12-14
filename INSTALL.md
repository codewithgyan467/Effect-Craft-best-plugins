# How to Install & Use EffectCraft Studio Suite (EffectCraft v0.10.0 & v0.26.0+)

This suite gives you **3 integrated tools** built specifically for **EffectCraft `0.10.0` (Stable)** and **EffectCraft `v0.26.0+` (Canary)**:

1. **49 Native `.wasm` Visual Effect Plug-ins** (`dist/Plug-ins/*.wasm` + `dist/Plug-ins-ABI2/*.wasm`) — zero-dependency WebAssembly shaders (`Deep HDR Glow`, `Lens Bokeh`, `Glass Refraction`, `Arc Motion Blur`, `Pixel Sorter`, `Motion Tile`, `Spill Suppress & Light-Wrap`, `Matte De-Fringe`, `Gradient Map`, `16mm Film Damage`, `Risograph Print`, `Slit-Scan`, `Saber Energy`, `Sapphire Glints`, `Cosmo II Beauty`, `Pro Light Sweep`, `Orbit 3D Extrude`, `Optical-Flow Motion Blur`, `Temporal Denoise`, `True Datamosh`, `Echo Trails`, and more).
2. **Dockable 1-Click & Customizable Panel (`EffectCraft Studio Hub.jsx`)** — **267 Core / 271 Canary presets & multi-layer templates (91 full templates)** across **7 categories** plus **Favorites ★** filtering: **Templates (91)**, **Creator Styles**, **Typography**, **Motion & Rig** (Swap Selected Card Photo/Video, Smooth 3D Camera Orbit Rig + Multi-View, 3D Camera Tracker, Mocha Planar Pin, Lockdown Mesh, Guided Roto & Smart Masking, SoundKit SFX, 2-Bone IK, Physics Baker, Text Splitter), **Cinematography**, **Trending & VFX**, and **Transitions**.
3. **Visual Browser, Edit Recipes, Beat-Sync, Brand Kit, Guardrails & Opt-In Pro Studios (`launch-visual-browser.bat`)** — `4:5` previews, **Favorites ★ & Recently Used**, **Before / After split**, **Mode: Simple (<= 5 sliders)** vs **Mode: Pro**, **Camera & Cutout** 1/2/4-screen switcher, **65 CC0 SFX** + **Auto-SFX**, **Beat Detector**, **Draft Mode & Health Check**, **Export Presets**, and opt-in **AI Sidecar / 3D & Physics / Node Graph / MCP Director** studios.

---

## Step 1: Install the Panel & Plug-ins into EffectCraft

### Option A — One-Click PowerShell Installer (Recommended)

Right-click PowerShell (or run in terminal):

```powershell
cd "e:\after effects plugins"
powershell -ExecutionPolicy Bypass -File .\install-to-effectcraft.ps1 -Target stable -Backup
```

This copies:

- All **45 ABI-1 `.wasm`** files -> `C:\Users\gyand\AppData\Roaming\EffectCraft\Plug-ins\`
- `EffectCraft Studio Hub.jsx` -> `C:\Users\gyand\AppData\Roaming\EffectCraft\Scripts\ScriptUI Panels\`
- `EffectCraft_Studio_AutoLoad.jsx` -> `C:\Users\gyand\AppData\Roaming\EffectCraft\Scripts\Startup\`

### Option B — Manual Install inside EffectCraft UI

1. Open **EffectCraft** (`C:\Program Files\EffectCraft\effectcraft.exe`).
2. Install the dockable panel:
   - Go to **File ▸ Scripts ▸ Install ScriptUI Panel…**
   - Pick `E:\after effects plugins\dist\Scripts\ScriptUI Panels\EffectCraft Studio Hub.jsx`.
3. Open the panel:
   - Go to **Window ▸ EffectCraft Studio Hub.jsx** (dock it anywhere in your workspace!).
   - When the panel opens (or via `EffectCraft_Studio_AutoLoad.jsx` at startup), all `.wasm` plug-ins from `Plug-ins` auto-register once.
   - *(You can also click **Load .wasm** at the top of the panel or use **Effect ▸ Load Effect Plug-in…** to load any `.wasm` directly.)*

---

## Step 2: Using the Dockable Hub Inside EffectCraft

1. Open any composition and select a layer (or for Templates/Typography presets, even with no layer selected it creates layers for you).
2. Filter by category (`Templates`, `Creator Styles`, `Typography`, `Motion & Rig`, `Cinematography`, `Trending & VFX`, `Transitions`) or type in the search box.
3. **Customize every part before applying:**
   - Select any card and click **`Customize (...)`** at the top of the panel to adjust its texts, colors, scale/speed sliders, toggles, dropdowns, or media slots, plus view its complete layer breakdown & Pro Tip.
4. **Preview before keeping (CapCut-style):**
   - Click any card → click **Try (Preview)**.
   - Scrub or play your EffectCraft timeline to inspect it on your footage.
   - Click another card + **Try (Preview)** to swap cleanly (the previous preview is automatically undone!), click **Apply / Keep** to lock it in, or **Revert** to cancel.
   - Double-clicking a card applies it immediately in one undo step.

---

## Step 3: Using the CapCut-Style Visual Preview Browser (With Live Before / After)

1. Double-click **`launch-visual-browser.bat`** in `E:\after effects plugins\`.
   - This launches EffectCraft with its local control channel (`--control 9877`), starts the Node visual browser server (`http://127.0.0.1:47321`), and opens your browser.
2. **Hover any card** to watch the animated multi-frame EffectCraft render preview.
3. Open **Detailed Breakdown & Creator Guide** + **Customize Every Part** in the right Inspector to tweak texts, colors, sliders, effect intensities, or pin images/videos into individual media slots.
4. Open your comp & select a layer inside EffectCraft, then in the Visual Browser:
   - Click **Preview on My Clip** to render a **live Before / After split slider** of that preset on your actual footage without modifying your timeline.
   - Click **Apply in 1 Click** (or double-click any card) to apply it live inside EffectCraft.
   - Click **Undo** anytime to revert.
5. *(Open-Source Media Note)* Standard Pinterest posts are user-copyrighted, so the Visual Browser's online **Aesthetic Media Board** searches **CC0 / Public Domain** images & videos via Openverse, Wikimedia Commons, and Internet Archive. To use photos/videos you already saved locally, switch to **My Local / Pinterest Folder** inside the Media Board tab and paste your folder path.
