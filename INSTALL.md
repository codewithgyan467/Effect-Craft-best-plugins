# How to Install & Use EffectCraft Studio Suite (EffectCraft v0.10.0)

This suite gives you **3 integrated tools** built specifically for your installed **EffectCraft `0.10.0`**:

1. **31 Native `.wasm` Visual Effect Plug-ins** (`dist/Plug-ins/*.wasm`) — zero-dependency WebAssembly ABI v1 effects (`Saber Energy`, `Sapphire Glints`, `Cosmo II Beauty`, `Pro Light Sweep`, `Orbit 3D Extrude`, `Pro Detail & HDR Enhance`, `Optical Morph Blur & Squash`, `Sketch & Manga Outline`, `Matrix Code Terminal`, `Volumetric God-Rays`, `Oil Paint Impasto`, `Kaleidoscope / Mirror`, `Radial Speed & Spin Blur`, `Sci-Fi Hologram`, `Liquid Wave Distort`, `Fisheye`, `Thermal IR`, `Sobel Neon Edge`, `8-Bit Pixel Mosaic`, `Cinematography`, `Stylize`, `Mixed Media`, `Retro UI`, `Transition`).
2. **Dockable 1-Click & Customizable Panel (`EffectCraft Studio Hub.jsx`)** — **231 one-click presets & multi-layer templates** across **7 categories**: **Templates (74)**, **Creator Styles (16)**, **Typography (25)**, **Motion & Rig (41)** (including Swap Selected Card Photo/Video, Smooth 3D Camera Orbit Rig + Multi-View, 3D Camera Tracker, Mocha Planar Pin, Lockdown Mesh, Guided Roto & Smart Masking, SoundKit SFX), **Cinematography (22)** (including Looks Mojo/Blockbuster pipelines), **Trending & VFX (30)** (including Saber, Tracery, Sapphire Glints/Rays/LensFlare, Continuum Damaged TV, Cosmo II Beauty), and **Transitions (23)**.
3. **Visual Browser, Simple Mode, Camera & Cutout Assist, 65 Template-Matched SFX, Auto Captions & Saved Packs (`launch-visual-browser.bat`)** — `4:5` previews, **Before / After split**, **Simple Mode** vs **Pro Mode**, **Camera & Cutout** 1/2/4-screen switcher + camera pad + click-to-cutout assistant, **65 CC0 Camera/Doc/VFX/Meme/Hindi-Desi SFX + Online CC0 Search**, **CaptionKit**, **MOGRTKit**, **Quick Ring (`O`)**, and serialized single-queue gateway control.

---

## Step 1: Install the Panel & Plug-ins into EffectCraft

### Option A — One-Click PowerShell Installer (Recommended)
Right-click PowerShell (or run in terminal):
```powershell
cd "e:\after effects plugins"
powershell -ExecutionPolicy Bypass -File .\install-to-effectcraft.ps1
```
This copies:
- All 31 `.wasm` files → `C:\Users\gyand\AppData\Roaming\EffectCraft\Plug-ins\`
- `EffectCraft Studio Hub.jsx` → `C:\Users\gyand\AppData\Roaming\EffectCraft\Scripts\ScriptUI Panels\`

### Option B — Manual Install inside EffectCraft UI
1. Open **EffectCraft** (`C:\Program Files\EffectCraft\effectcraft.exe`).
2. Install the dockable panel:
   - Go to **File ▸ Scripts ▸ Install ScriptUI Panel…**
   - Pick `E:\after effects plugins\dist\Scripts\ScriptUI Panels\EffectCraft Studio Hub.jsx`.
3. Open the panel:
   - Go to **Window ▸ EffectCraft Studio Hub.jsx** (dock it anywhere in your workspace!).
   - When the panel opens, it automatically loads all 31 `.wasm` plug-ins from `E:\after effects plugins\dist\Plug-ins`.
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
