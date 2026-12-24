import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
const SHIM_SRC = path.join(ROOT, "src", "scriptui", "ae-compat-shim.jsx");
const DEST_DIR = path.join(ROOT, "dist", "Scripts", "ScriptUI Panels");
const DEST = path.join(DEST_DIR, "EffectCraft Studio Hub.jsx");
const AE_DEST = path.join(DEST_DIR, "EffectCraft Studio Hub (After Effects).jsx");

const STARTUP_SRC = path.join(ROOT, "src", "scriptui", "EffectCraft_Studio_AutoLoad.jsx");
const STARTUP_DIR = path.join(ROOT, "dist", "Scripts", "Startup");
const STARTUP_DEST = path.join(STARTUP_DIR, "EffectCraft_Studio_AutoLoad.jsx");

fs.mkdirSync(DEST_DIR, { recursive: true });
fs.copyFileSync(SRC, DEST);
console.log(`Synced ScriptUI Hub -> ${path.relative(ROOT, DEST)}`);

if (fs.existsSync(SHIM_SRC)) {
  const srcText = fs.readFileSync(SRC, "utf8");
  const shimText = fs.readFileSync(SHIM_SRC, "utf8");
  const marker = "// ==STUDIO_CORE_START==";
  const idx = srcText.indexOf(marker);
  if (idx < 0) {
    throw new Error("Missing // ==STUDIO_CORE_START== marker in EffectCraft Studio Hub.jsx");
  }
  const bodyBefore = srcText.slice(0, idx + marker.length);
  const bodyAfter = srcText
    .slice(idx + marker.length)
    .replace(/\bapp\.run\(/g, "studioRun(")
    .replace(/([A-Za-z0-9_.\[\]]+)\.effect\.addProperty\(/g, "studioAddEffect($1, ")
    .replace(
      'new Window("palette", "EffectCraft Studio Hub", undefined, { resizeable: true })',
      'new Window("palette", "Studio Hub (After Effects)", undefined, { resizeable: true })'
    )
    .replace(
      'var statusLbl = ui.add("statictext", undefined, "1. Click video in timeline · 2. Pick effect box · 3. Click Put On Video!");',
      'var statusLbl = ui.add("statictext", undefined, IS_AFTER_EFFECTS ? "After Effects mode ready — WASM FX use built-in AE fallbacks." : "1. Click video in timeline · 2. Pick effect box · 3. Click Put On Video!");'
    )
    .replace(
      '  function srgb(c) {',
      '  function srgb(c) {\n    if (IS_AFTER_EFFECTS) return [c[0], c[1], c[2], c.length > 3 ? c[3] : 1];'
    )
    .replace(
      '  ui.onDraw = function () {\n    var s = sz(ui);\n    drawRoundBox(this.graphics, 0, 0, s[0], s[1], C.bg, null, 0);\n  };',
      '  if (!IS_AFTER_EFFECTS) {\n    ui.onDraw = function () {\n      var s = sz(ui);\n      drawRoundBox(this.graphics, 0, 0, s[0], s[1], C.bg, null, 0);\n    };\n  }'
    )
    .replace(
      '  var gallery = ui.add("group", undefined, undefined, { name: "gallery" });',
      '  var gallery = ui.add("listbox", undefined, [], { name: "gallery", multiselect: false });'
    )
    .replace(
      '  gallery.onDraw = function () {',
      '  function _syncAeListbox() {\n    var list = filteredItems();\n    var keepIdx = -1;\n    gallery.removeAll();\n    for (var ai = 0; ai < list.length; ai++) {\n      var itA = list[ai];\n      var star = (state.favorites && state.favorites[itA.id]) ? "* " : "";\n      var row = gallery.add("item", star + "[" + itA.category + "] " + itA.name);\n      if (itA.id === state.selectedId) keepIdx = ai;\n    }\n    if (keepIdx >= 0) { try { gallery.selection = keepIdx; } catch (eSel) {} }\n    else if (list.length > 0) { try { gallery.selection = 0; } catch (eSel0) {} }\n  }\n  gallery.onChange = function () {\n    var list = filteredItems();\n    if (!gallery.selection) return;\n    var idx = gallery.selection.index;\n    if (idx >= 0 && idx < list.length) {\n      state.selectedId = list[idx].id;\n      updateLabels();\n    }\n  };\n  gallery.onDoubleClick = function () { runAction(false); };\n  if (!IS_AFTER_EFFECTS) gallery.onDraw = function () {'
    )
    .replace(
      '  function redrawGallery() {\n    if (gallery && typeof gallery.notify === "function") {\n      try { gallery.notify("onDraw"); } catch (ignore) {}\n    }\n  }',
      '  function redrawGallery() {\n    if (IS_AFTER_EFFECTS) { _syncAeListbox(); return; }\n    if (gallery && typeof gallery.notify === "function") {\n      try { gallery.notify("onDraw"); } catch (ignore) {}\n    }\n  }'
    )
    .replace(
      '  upBtn.onClick = function () {\n    state.scrollRow = Math.max(0, state.scrollRow - 1);\n    redrawGallery();\n  };',
      '  upBtn.onClick = function () {\n    if (IS_AFTER_EFFECTS && gallery.items.length > 0) {\n      var pi = gallery.selection ? Math.max(0, gallery.selection.index - 1) : 0;\n      gallery.selection = pi;\n      return;\n    }\n    state.scrollRow = Math.max(0, state.scrollRow - 1);\n    redrawGallery();\n  };'
    )
    .replace(
      '  downBtn.onClick = function () {\n    var list = filteredItems();\n    var m = metrics(list.length);\n    state.scrollRow = Math.min(Math.max(0, m.rows - m.visible), state.scrollRow + 1);\n    redrawGallery();\n  };',
      '  downBtn.onClick = function () {\n    if (IS_AFTER_EFFECTS && gallery.items.length > 0) {\n      var ni = gallery.selection ? Math.min(gallery.items.length - 1, gallery.selection.index + 1) : 0;\n      gallery.selection = ni;\n      return;\n    }\n    var list = filteredItems();\n    var m = metrics(list.length);\n    state.scrollRow = Math.min(Math.max(0, m.rows - m.visible), state.scrollRow + 1);\n    redrawGallery();\n  };'
    )
    .replace(
      '  gallery.addEventListener("mousedown", function (e) {',
      '  if (!IS_AFTER_EFFECTS) gallery.addEventListener("mousedown", function (e) {'
    )
    .replace(
      '  gallery.addEventListener("mousemove", function (e) {',
      '  if (!IS_AFTER_EFFECTS) gallery.addEventListener("mousemove", function (e) {'
    )
    .replace(
      '  gallery.addEventListener("mouseout", function () {',
      '  if (!IS_AFTER_EFFECTS) gallery.addEventListener("mouseout", function () {'
    )
    .replace(
      '  gallery.addEventListener("click", function (e) {',
      '  if (!IS_AFTER_EFFECTS) gallery.addEventListener("click", function (e) {'
    )
    .replace(
      '  tryAutoLoadPlugins();\n  updateLabels();',
      '  tryAutoLoadPlugins();\n  updateLabels();\n  if (IS_AFTER_EFFECTS) {\n    loadWasmBtn.text = "AE Mode";\n    loadWasmBtn.helpTip = "After Effects uses built-in native effects for WASM shaders automatically.";\n    _syncAeListbox();\n  }'
    );
  fs.writeFileSync(AE_DEST, `${bodyBefore}\n${shimText}\n${bodyAfter}`, "utf8");
  console.log(`Built After Effects ScriptUI Hub -> ${path.relative(ROOT, AE_DEST)}`);
}

if (fs.existsSync(STARTUP_SRC)) {
  fs.mkdirSync(STARTUP_DIR, { recursive: true });
  fs.copyFileSync(STARTUP_SRC, STARTUP_DEST);
  console.log(`Synced Startup Auto-Loader -> ${path.relative(ROOT, STARTUP_DEST)}`);
}
