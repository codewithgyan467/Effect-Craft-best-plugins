# EffectCraft Studio Suite

Open-source **WebAssembly Effect Plug-ins**, **Fully Customizable 1-Click ScriptUI Automation Hub**, and **CapCut-Style Visual Preview Browser** for [EffectCraft](https://github.com/storytold/effectcraft) (`v0.10.0+`).

## Included Modules

### 1. Native WASM Effect Plug-ins (`dist/Plug-ins/`)
Compiled from AssemblyScript (`src/wasm/effects/*.ts`) with **zero imports** for EffectCraft WebAssembly ABI v1 (`45` plug-ins total):
- **Cinematography, Beauty & Lighting**
  - `ecfx.saber-energy.wasm` — **Saber Neon Energy & Tracery**: White-hot plasma contours, crackling electricity & outer energy aura.
  - `ecfx.sapphire-glint.wasm` — **Sapphire Star Glints & Rays**: 4/6/8-point optical star diffraction spikes & diamond flares.
  - `ecfx.cosmo-beauty.wasm` — **Cosmo II Skin & Portrait Retouch**: Skin-hue bilateral smoothing protecting eyes & fine hair details.
  - `ecfx.pro-enhance.wasm` — **Pro Detail, HDR & Shadow Enhance**: Local micro-clarity, optical unsharp detail, skin-safe vibrance, non-linear shadow rescue (`Natural Balance`, `HDR Punch`, `Vibrant Pop`, `Low Light Rescue`, `Crisp Sharpen`).
  - `ecfx.light-sweep.wasm` — **Pro Light Sweep (KineType)**: Animated metallic/neon angled specular beam sweep with alpha rim shimmer.
  - `ecfx.extrude-3d.wasm` — **Orbit 3D Extrude (OrbitKit)**: Directional 3D bevel depth extrusion with metallic/chrome/neon shading.
  - `ecfx.film-halation.wasm` — **Film Halation & Bloom**: Red-orange highlight halation glow + subtle 35mm grain.
  - `ecfx.cine-grade.wasm` — **Cinema Split-Tone & Bleach**: Presets (Kodak 2383, Teal & Orange, Moody Noir, Pastel Indie, Cyber Neon), bleach bypass, S-curve contrast, vignette.
  - `ecfx.anamorphic-streak.wasm` — **Anamorphic Lens Streak**: Horizontal cyan/amber optical flare across bright specular highlights.
  - `ecfx.kolder-glow.wasm` — **Sun-Kissed Travel Light Leak**: Golden corner light-leak wash with soft dreamy highlight bloom.
  - `ecfx.sunburst-rays.wasm` — **Volumetric God-Ray Light Beams**: Radial crepuscular sunbeams casting luminous light shafts outward from any X/Y focal origin.
- **Stylize, Painterly, Distort, Optical Blur, Hologram, Thermal & Mixed Media**
  - `ecfx.pencil-sketch.wasm` — **Ink Sketch & Manga Outline**: Hand-drawn graphite sketch, charcoal contours, manga ink, or blueprint schematic contours with crosshatching.
  - `ecfx.ascii-matrix.wasm` — **Matrix Code Terminal**: Cascading phosphor micro-glyph code rasterizer with Matrix Green, Cyan, Amber, or Crisp Mono palettes.
  - `ecfx.oil-impasto.wasm` — **Oil Paint & Brush Impasto**: Edge-preserving Kuwahara oil painting filter smoothing imagery into rich brush strokes.
  - `ecfx.mirror-kaleido.wasm` — **Kaleidoscope & Mirror Tiles**: Symmetrical mandala kaleidoscope (2–16 segments) & quad/split axis mirrors with auto spin drift.
  - `ecfx.radial-blur.wasm` — **Radial Zoom & Spin Blur**: Multi-tap Zoom Burst or Spin Vortex optical motion blur anchored at any focus center.
  - `ecfx.hologram-hud.wasm` — **Sci-Fi Hologram Projection**: Luminous futuristic projection with tint color, phosphor scanlines, flicker & beam tear.
  - `ecfx.liquid-wave-warp.wasm` — **Liquid Wave & Ripple Distort**: Water ripples, dreamy heat mirage, flag sine warp & acid chromatic refraction.
  - `ecfx.fisheye-lens.wasm` — **90s Skate Fisheye Barrel**: Concentric radial barrel/pincushion distortion + zoom + edge chromatic aberration + dark vignette.
  - `ecfx.thermal-vision.wasm` — **IR Thermal Heat Vision**: Predatory heat-map color ramps (Ironbow / Predator / Arctic / Hazard) with contrast & scanline noise.
  - `ecfx.glow-edge-neon.wasm` — **Sobel Neon Edge Glow**: Sobel edge detector glowing outline (Cyber Cyan / Synth Magenta / Acid Lime / Solar Gold) with blend control.
  - `ecfx.pixel-mosaic-blur.wasm` — **8-Bit Pixel Mosaic & Censor**: Adjustable block pixelation, pixel grid border & bit-depth posterization.
  - `ecfx.vhs-crt.wasm` — **VHS & CRT Signal**: Time-animated tape wobble, rolling tracking tear, chroma bleed, CRT phosphor scanlines, barrel curvature, snow.
  - `ecfx.rgb-prism.wasm` — **RGB Prism & Beat Shake**: Radial/directional chromatic dispersion + beat impact shake.
  - `ecfx.halftone-duotone.wasm` — **Halftone Pop & Duotone**: Anti-aliased rotated dot screen + 2-color pop-art mapping.
  - `ecfx.glitch-blocks.wasm` — **Cyber Glitch & Pixel Sort**: Horizontal block displacement, pixel-sort highlight smear, RGB split, bit-crush.
  - `ecfx.negative-xray.wasm` — **Negative, Solarize & X-Ray**: Pure negative, Cyber invert, Sabattier solarize, Thermal X-Ray, Duo negative.
  - `ecfx.paper-collage.wasm` — **Mixed Media Paper & Ink**: Organic paper fiber texture, print ink quantization, vintage newsprint warmth & edge burn.
  - `ecfx.crt-xp-bevel.wasm` — **Retro 90s LCD & Dither**: Ordered 4x4 Bayer dithering, color quantization & LCD pixel grid.
- **Transitions & Morph Engine**
  - `ecfx.pro-morph-blur.wasm` — **Optical Morph Blur & Squash Engine**: Elastic jelly squash, zoom-through push, spiral twist, heartbeat pump, multi-tap radial motion blur & chromatic split.
  - `ecfx.whip-flash.wasm` — **Whip Zoom & Flash**: 1-slider speed zoom / directional whip blur with RGB burst & impact flash.

- **Optics, Relighting, Matte Utilities, Film & Print (`14` Additional Shaders)**
  - `ecfx.deep-glow.wasm` — **Deep HDR Optical Glow**: 4-octave inverse-square optical glow pyramid with Reinhard rolloff & chroma spread.
  - `ecfx.lens-bokeh.wasm` — **Camera Lens Blur & Shaped Bokeh**: 6/8-blade iris bokeh disc blur with highlight boost & tilt-shift focus falloff.
  - `ecfx.long-shadow.wasm` — **2D Directional & Radial Long Shadow**: Alpha raymarched flat/radial shadows with start-to-end color gradient & decay.
  - `ecfx.rim-light-3d.wasm` — **Alpha Normal-Map 3D Relighting**: Sobel alpha heightfield normals with Blinn-Phong rim highlights.
  - `ecfx.glass-refraction.wasm` — **Liquid Glass & Acrylic Displacer**: Frosted, fluted rib, bubble, and faceted refractive dispersion.
  - `ecfx.arc-motion-blur.wasm` — **Curved Arc Motion Blur**: Tapered quadratic Bezier multi-tap arc smear with Mirror/Clamp/Wrap modes.
  - `ecfx.pixel-sorter.wasm` — **Directional Threshold Pixel Sorter**: Rotated scanline pixel sorting by luma, hue, saturation, or red channel.
  - `ecfx.motion-tile.wasm` — **Seamless Motion Tile & Edge Mirror**: Mirror/wrap UV edge padding preventing black shake borders.
  - `ecfx.spill-lightwrap.wasm` — **Chroma Spill Suppressor & Light-Wrap**: Luma-preserving green/blue/cyan spill cleanup + ambient inward edge wrap.
  - `ecfx.matte-defringe.wasm` — **Alpha Choker & Edge De-Fringe**: Separable sub-pixel matte choker with core color inpainting to strip cutout halos.
  - `ecfx.gradient-map.wasm` — **Multi-Stop Colorama & Filmic Tone Map**: 4-stop luminance Colorama gradient remapper with cyclic phase & skin-hue protection.
  - `ecfx.film-damage-16mm.wasm` — **16mm Dust, Scratches & Gate Weave**: Frame-seeded emulsion scratches, cellular dust hairs, gate weave & flicker.
  - `ecfx.risograph-print.wasm` — **Risograph & Screenprint Misregistration**: 3-plate spot-ink separation with stipple screening & uncoated paper tooth.
  - `ecfx.slit-scan.wasm` — **Temporal & Spatial Slit-Scan Stretch**: Horizontal, vertical, diagonal, and radial pixel-stretch optical warps.

### 2. Dockable 1-Click & Customizable Hub (`dist/Scripts/ScriptUI Panels/EffectCraft Studio Hub.jsx`)
**251 one-click, fully customizable presets, motion rigs & multi-layer templates** across **7 categories** (`Templates (75)`, `Creator Styles (16)`, `Typography (25)`, `Motion & Rig (49)`, `Cinematography (26)`, `Trending & VFX (36)`, `Transitions (24)`):
- Covers clean-room open-source workflows inspired by **NuproFx**, **Motionsfly**, **Saber**, **Sapphire**, **Continuum (BCC)**, **Mocha**, **Lockdown**, **Magic Bullet Looks / Cosmo II**, and **Tracery**.
- Includes **Smooth Zero-Anchor 3D Camera Rig & Multi-View** (`2-View`/`4-View Quad`), **1-Click 3D Camera Tracker**, and **Friendly Roto/Masking Assistants**.
- Every preset includes a **Detailed Breakdown & Creator Guide** (`Summary`, `Builds / Layers`, `How To Use`, `Creator Pro Tip`).
- Click **`Customize (...)`** directly inside EffectCraft (or inspect any preset inside the Visual Browser) to edit texts, colors, numeric sliders, animation speeds, dropdown modes, shadows/glows, and multiple media slots before previewing (`Try / Keep / Revert`).

### 3. CapCut-Style Visual Browser, Edit Recipes, Timing & Rhythm, Guardrails & Export (`preview-browser/`)
- `4:5` real-footage animated EffectCraft preview cards + live **Before / After** split slider on your open EffectCraft composition over `--control 9877`, with **`Mode: Simple`** beginner hints and **`Mode: Pro`** controls.
- **Project Brand Kit & Auto-Drop Matched SFX:** Persistent font/primary/accent Brand Kit toolbar plus 1-click **Auto-SFX** matched automatically to presets (`preview-browser/public/sfx-map.json`).
- **8 Edit Recipes & 3 Starter Sandboxes (`assets/sandboxes/`):** Guided 4-step creator kits (`MagnatesMedia Documentary`, `Viral Reel`, `Anime/Car Velocity`, `Sam Kolder Travel`, `SaaS/Tech`, `Gaming/Reaction`, `90s Retro`, `Desi Comedy`) + launchable 10s starter projects (`Documentary Opener`, `Viral Reel Hook`, `Car Velocity Edit`).
- **Timing & Rhythm:** Offline Web Audio API beat detector pushing comp markers, sequential beat snapping, 5 visual motion-feel curve cards (`Apple Smooth`, `Snappy Whip`, `Heavy Slam`, `Rubber Bounce`, `Smooth Glide`), and non-destructive template retiming.
- **Beginner Guardrails & Plain-English Export:** `Draft Mode` toggle, `Tidy Timeline`, Social Safe-Zone overlays, 1-click Aspect Ratio Converter (`16:9`, `9:16`, `1:1`, `4:5`), `Fix My Comp` Health Check, and goal-based Export presets (`Reels/Shorts`, `YouTube 1080p/4K`, `ProRes 4444 Alpha`, `GIF / Lottie JSON`).
- **Camera & Cutout Assist:** 1-click **2-View / 4-View Quad** viewport switcher, **Smooth Zero-Anchor 3D Orbit Camera Rig + Live Yaw/Pitch/Dolly Controls**, **1-Click 3D Camera Tracker**, plus an interactive click-to-aim **Crosshair Roto & Mask Assistant** (with built-in Apache-2.0 **MobileSAM** installer & Perspective Mask Tracking).
- **SoundKit SFX Studio (`assets/sfx/`):** 65 synthesized copyright-free CC0 `.wav` SFX matched to EffectCraft templates across **Camera & Tech** (`DSLR Shutter`, `3-Shot Burst`, `Y2K Digicam Flash`, `MiniDV REC`, `35mm Projector Reel`, `SMPTE Countdown`, `WinXP Error`, `Receipt Print`, `iMessage Swoosh`, `iOS Push`, `UI Toggle`, `Money Counter`, `Radar Ping`), **Doc & Paper** (`Paper Rip`, `Highlighter Swipe`, `Page Turn`, `News Teletype`, `Pin Thwack`, `Magnates Drone`, `Carousel Slide Clack`, `Clock Ticking`), **VFX & Glow** (`Saber Ignite`, `Sapphire Shimmer`, `Film Burn`, `360° Whip Spin`, `Anime Slash`, `Electric Arc`, `Map Flight`, `YouTube Subscribe + Bell`, `Heartbeat`), **Meme & Comedy** (`16` sounds incl. `Vine Boom`, `Record Scratch`, `Censor Bleep`, `Rimshot`, `Crowd Applause`, `Crickets`), **Hindi / Desi Vibes** (`6` CC0 sounds), and **Whoosh & Impact** (`7` sounds), plus live Wikimedia/Archive CC0 audio search and local MP3/WAV folder support!
- **CaptionKit SRT / Voiceover Builder:** Paste raw voiceover text or load `.srt` files, preview timeline cues, choose `Hormozi Highlight` / `Highlighter Pill` / `Neon Outline` / `Minimal Clean`, and generate timed animated EffectCraft caption layers at CTI.
- **MOGRTKit Packs & OrbitKit Radial Ring (`O`):** Save customized templates locally (`assets/mogrtkit/`) for 1-click reuse and press `O` to open the OrbitKit radial quick-action launcher.
- **Aesthetic Media Board (CC0 / Local):** browse the curated offline starter pack (`assets/media/starter/`), search open-source **CC0 / Public Domain** photos & videos (Openverse, Wikimedia Commons, Internet Archive), or mount any local folder of images/videos on your PC and pin directly to specific template slots.

### 4. Opt-In Modular Master Studio Pro Extension (`modules/`, `gateway/`, `config/studio.modules.json`)
Supports both **EffectCraft v0.10.0 (Stable)** (`--control 9877`) and **EffectCraft v0.26.0+ (Canary / ABI-2 / MCP)** (`--control 9878`) via a single serialized control queue (`gateway/control-queue.mjs`) and runtime host capability adapter (`gateway/host-adapter.mjs`). All 5 heavy pro modules default to `enabled: false` and lazy-load only when opened from **Modules & Host Capabilities**:
1. **`wasm-abi2` (`dist/Plug-ins-ABI2/`):** `4` multi-frame temporal WebAssembly plug-ins (`ecfx.optical-motion-blur.wasm`, `ecfx.temporal-denoise.wasm`, `ecfx.true-datamosh.wasm`, `ecfx.echo-trails.wasm`) + `4` merged presets (`255` total when active on v0.26.0+), with zero imports and `plugin-library-manifest.json`.
2. **`ai-sidecar` (`modules/ai-sidecar/`):** Ephemeral child-process AI worker hub (`whisper.cpp` EN/HI captions & silence cutter, Video Depth Anything rack-focus/text-behind/fog, RVM/MatAnyone hair matting, Demucs/ClearerVoice stems + drum-locked beats, RIFE 2x/4x slow-mo) with 1-click Model Manager & SSE streaming.
3. **`studio-3d-physics` (`modules/studio-3d-physics/`):** Three.js 3D Stage (`.glb`/`.gltf` + camera sync + RGBA/Z-Depth pass import), Matter.js 2D Rigid-Body Physics sandbox & keyframe baker, and Modular 2D Character & Lip-Sync Auto-Rigger (`360°` turn slider, hair spring, eye-blink).
4. **`node-graph` (`modules/node-graph/`):** DAG visual shader wiring editor with Macro Sliders, open `.ecpack` ZIP bundle export/import, and append-only `.ecproj` scene compiler (`assets/generated/`).
5. **`mcp-director` (`modules/mcp-director/`):** Provider-agnostic AI Co-Director (Zero-Key Heuristic, Ollama, llama.cpp, OpenAI-compatible) executing deterministic Studio tools & native `effectcraft-cli mcp` JSON-RPC calls with dry-run plan preview and atomic undo.

## Developer Build, Test & Launch Commands
```sh
npm start -- --stable   # Cross-platform launcher for EffectCraft Stable (--control 9877)
npm start -- --canary   # Cross-platform launcher for EffectCraft Canary v0.26.0+ (--control 9878)
npm test                # Master smoke suite (49 WASM modules, ES3, assets, dual host profiles, AI, ecpack/ecproj, MCP)
npm run build:wasm      # Compile all 45 ABI-1 + 4 ABI-2 .wasm plug-ins
npm run build:sfx       # Generate 12 CC0 SoundKit .wav files -> assets/sfx/
npm run build:scriptui  # Sync dockable ScriptUI Hub & Startup Auto-Loader -> dist/Scripts/
npm run build:previews  # Render preview PNG loops using effectcraft-cli.exe
npm run build           # Run all four build steps above
npm run browser         # Start Visual Browser server at http://127.0.0.1:47321
```

On Windows, deploy cleanly to either target with optional ZIP backup:
```powershell
powershell -ExecutionPolicy Bypass -File .\install-to-effectcraft.ps1 -Target stable -Backup
powershell -ExecutionPolicy Bypass -File .\install-to-effectcraft.ps1 -Target canary -EnableAbi2 -Backup
```

See [INSTALL.md](INSTALL.md) for installation and usage instructions.
