# Contributing to EffectCraft Studio Suite

Contributions that expand open-source WASM shaders, ExtendScript templates, creator motion rigs, CC0 sound effects, or workflow tools are welcome.

## Development Setup

```bash
git clone https://github.com/codewithgyan467/Effect-Craft-best-plugins.git
cd Effect-Craft-best-plugins
npm install
npm test
```

Running `npm test` executes the 5-part automated verification suite covering WASM ABI integrity (`0` external imports), strict ES3 syntax checks, catalog/asset integrity, gateway single-queue isolation, and dual-profile (`v0.10.0` / `v0.26.0`) E2E routes.

## Architecture & Contribution Rules

### 1. Native WASM Effect Shaders (`src/wasm/effects/` & `modules/wasm-abi2/`)

- Compile with `--optimizeLevel 3 --runtime stub` (`npm run build:wasm`).
- **Zero external imports:** `WebAssembly.Module.imports(mod).length === 0` is strictly enforced.
- Export all required ABI symbols: `ec_api_version`, `ec_manifest_ptr`, `ec_manifest_len`, `ec_alloc`, `ec_render`, and `memory`.
- Guard all buffer indexing, pixel divisions, and math against out-of-bounds memory access, division by zero, `NaN`, and `Infinity`.
- Use deterministic pixel/frame-seeded hashing for procedural grain or noise.

### 2. ScriptUI Hub Templates & Rigs (`src/scriptui/EffectCraft Studio Hub.jsx`)

- **Strict ES3 ExtendScript only:** use `var` and `function () {}`. Do **not** use `let`, `const`, arrow functions (`=>`), template literals, destructuring, spread syntax, or trailing commas.
- Wrap every timeline mutation inside `app.beginUndoGroup(...)` and `app.endUndoGroup(...)`.
- Expose Brand Kit compatible fields (`fontFamily`, `primaryColor`, `accentColor`, `bgColor`, `textColor`).
- Mark **5 or fewer** beginner-facing parameters with `simple: true` and provide plain-English `hint` strings via `fHint(...)`.
- Run `npm run build:scriptui` to sync `dist/Scripts/`.

### 3. Previews, Auto-SFX & Recipes

- Map new preset IDs to existing or new CC0 `.wav` files in `preview-browser/public/sfx-map.json` (and `SFX_EXACT_MAP` in ScriptUI).
- Ensure any newly added audio file in `assets/sfx/` is genuinely royalty-free / CC0 and registered in `assets/sfx/manifest.json`.
- Render scoped previews before opening a Pull Request:

  ```bash
  node scripts/generate-previews.mjs --only=your_new_template_id
  ```

### 4. Visual Browser & Gateway Modules (`preview-browser/`, `gateway/`, `modules/`)

- All communication with EffectCraft (`127.0.0.1:9877` / `9878`) must flow through `gateway/control-queue.mjs` (`runQueuedControl`).
- Wrap UI action triggers with `runWithActionLock`.
- Keep HTML free of inline `style="..."` attributes and add explicit `type="button"` on all non-submit buttons.

## Pull Request Checklist

1. `npm run build:wasm` and `npm run build:scriptui` complete cleanly.
2. `npm test` passes **5/5** checks with zero warnings or skipped assertions.
3. No `.bak`, `backups/`, or temporary `temp/jobs/` build artifacts are staged.
