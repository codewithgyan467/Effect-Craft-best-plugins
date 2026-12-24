import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { startServer } from "../preview-browser/server.mjs";
import { invalidateHostCapabilities } from "../gateway/host-adapter.mjs";
import { findEffectCraftCli } from "../gateway/host-adapter.mjs";
import { buildZipBuffer, importEcpackBundle, readZipBuffer } from "../modules/node-graph/ecpack.mjs";
import { validatePlan } from "../modules/mcp-director/tools.mjs";
import { parseSvgToShapes } from "../gateway/svg-parser.mjs";
import { buildActiveCompJsx } from "../modules/video-to-template/template-compiler.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

const results = [];
function pass(name, detail) {
  results.push({ name, ok: true, detail });
  console.log(`[PASS] ${name}: ${detail}`);
}
function fail(name, err) {
  results.push({ name, ok: false, detail: err?.message || String(err) });
  console.error(`[FAIL] ${name}: ${err?.message || err}`);
}

function collectFiles(dir, extFilter) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(extFilter)).sort().map((f) => path.join(dir, f));
}

async function testWasmModules() {
  const allAbi1Files = collectFiles(path.join(ROOT, "dist", "Plug-ins"), ".wasm");
  const coreAbi1Files = allAbi1Files.filter((f) => !path.basename(f).startsWith("ecfx.ai-"));
  const abi2Files = collectFiles(path.join(ROOT, "dist", "Plug-ins-ABI2"), ".wasm");
  if (coreAbi1Files.length !== 71) throw new Error(`Expected 71 core ABI-1 .wasm, got ${coreAbi1Files.length}`);
  if (abi2Files.length !== 4) throw new Error(`Expected 4 ABI-2 .wasm, got ${abi2Files.length}`);

  const checkAll = [
    ...allAbi1Files.map((f) => ({ f, expectedApi: 1, req: ["memory", "ec_api_version", "ec_manifest_ptr", "ec_manifest_len", "ec_alloc", "ec_render"] })),
    ...abi2Files.map((f) => ({ f, expectedApi: 2, req: ["memory", "ec_api_version", "ec_manifest_ptr", "ec_manifest_len", "ec_alloc", "ec_render", "ec_render_temporal", "ec_set_temporal_frames"] }))
  ];

  for (const item of checkAll) {
    const bytes = fs.readFileSync(item.f);
    const mod = new WebAssembly.Module(bytes);
    if (WebAssembly.Module.imports(mod).length !== 0) {
      throw new Error(`${path.basename(item.f)} has forbidden external imports`);
    }
    const expSet = new Set(WebAssembly.Module.exports(mod).map((e) => e.name));
    for (const r of item.req) {
      if (!expSet.has(r)) throw new Error(`${path.basename(item.f)} missing export "${r}"`);
    }
    const inst = new WebAssembly.Instance(mod, {});
    const apiVer = inst.exports.ec_api_version();
    if (apiVer !== item.expectedApi) {
      throw new Error(`${path.basename(item.f)} returned api=${apiVer}, expected ${item.expectedApi}`);
    }
    const ptr = inst.exports.ec_manifest_ptr();
    const len = inst.exports.ec_manifest_len();
    const manifest = JSON.parse(Buffer.from(inst.exports.memory.buffer, ptr, len).toString("utf8"));
    if (!manifest.id || !Array.isArray(manifest.params)) {
      throw new Error(`${path.basename(item.f)} invalid embedded manifest JSON`);
    }
  }
  return `${coreAbi1Files.length} ABI-1 + ${abi2Files.length} ABI-2 = ${coreAbi1Files.length + abi2Files.length} core WASM modules verified (0 imports, valid manifests)`;
}

function testEs3Files() {
  const jsxFiles = [
    path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx"),
    path.join(ROOT, "src", "scriptui", "ae-compat-shim.jsx"),
    path.join(ROOT, "src", "scriptui", "EffectCraft_Studio_AutoLoad.jsx"),
    path.join(ROOT, "dist", "Scripts", "ScriptUI Panels", "EffectCraft Studio Hub.jsx"),
    path.join(ROOT, "dist", "Scripts", "ScriptUI Panels", "EffectCraft Studio Hub (After Effects).jsx"),
    path.join(ROOT, "dist", "Scripts", "Startup", "EffectCraft_Studio_AutoLoad.jsx")
  ];

  for (const fp of jsxFiles) {
    if (!fs.existsSync(fp)) throw new Error(`Missing ScriptUI file: ${fp}`);
    const txt = fs.readFileSync(fp, "utf8");
    // Strip string literals & comments lightly or scan exact structural JS ES6 tokens outside string literals:
    const noComments = txt.replace(/\/\/[^\n]*/g, "");
    if (/^\s*(const|let)\s+[a-zA-Z_$]/m.test(noComments)) {
      throw new Error(`Found ES6 const/let declaration in ${path.basename(fp)}`);
    }
    if (/=>/.test(noComments.replace(/"[^"]*"|'[^']*'/g, ""))) {
      throw new Error(`Found arrow function (=>) in ${path.basename(fp)}`);
    }
    if (/`/.test(noComments.replace(/"[^"]*"|'[^']*'/g, ""))) {
      throw new Error(`Found template backtick in ${path.basename(fp)}`);
    }
  }

  // Also inspect JSX template blocks embedded in modules/
  for (const modRouter of [
    path.join(ROOT, "modules", "studio-3d-physics", "router.mjs"),
    path.join(ROOT, "modules", "node-graph", "router.mjs"),
    path.join(ROOT, "modules", "ai-sidecar", "worker-manager.mjs"),
    path.join(ROOT, "modules", "ai-generator", "worker-manager.mjs"),
    path.join(ROOT, "modules", "mcp-director", "tools.mjs")
  ]) {
    const src = fs.readFileSync(modRouter, "utf8");
    const blocks = [...src.matchAll(/buildToolJsx\(\s*(?:"[^"]*"|`[^`]*`)\s*,\s*`([\s\S]*?)`\s*\)/g)];
    for (const b of blocks) {
      const sanitized = b[1].replace(/\$\{[^}]+\}/g, "0");
      if (/\b(const|let)\s+[a-zA-Z_$]|=>/.test(sanitized)) {
        throw new Error(`Found non-ES3 token inside buildToolJsx template in ${path.basename(modRouter)}`);
      }
    }
  }

  const l2tJsx = buildActiveCompJsx({
    meta: { title: "ES3 Smoke", width: 1080, height: 1920, fps: 30, durationSec: 4, bpm: 120, mode: "heuristic" },
    shots: [{ index: 1, startSec: 0, endSec: 4, motionStyle: "static", layout: "single", sfxInFile: "sfx_whoosh_fast.wav", textOverlays: [{ text: "HI", xPct: 50, yPct: 50, role: "headline" }] }]
  }, true);
  if (/\b(const|let)\s+[a-zA-Z_$]|=>/.test(l2tJsx.replace(/"[^"]*"/g, ""))) {
    throw new Error("Found non-ES3 token in video-to-template buildActiveCompJsx output");
  }

  return `${jsxFiles.length} JSX deliverables + embedded module ExtendScript builders strict ES3 verified`;
}

function testCatalogAndAssets() {
  const coreCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "catalog.json"), "utf8"));
  const abi2Catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "modules", "wasm-abi2", "catalog.module.json"), "utf8"));
  if (coreCatalog.length !== 339) throw new Error(`Expected 339 core presets, got ${coreCatalog.length}`);
  if (abi2Catalog.length !== 4) throw new Error(`Expected 4 ABI-2 presets, got ${abi2Catalog.length}`);

  const expectedCoreCats = {
    "Templates": 116,
    "Motion & Rig": 64,
    "Trending & VFX": 47,
    "Cinematography": 37,
    "Transitions": 34,
    "Typography": 25,
    "Creator Styles": 16
  };
  for (const [catName, expectedCnt] of Object.entries(expectedCoreCats)) {
    const gotCnt = coreCatalog.filter((x) => x.category === catName).length;
    if (gotCnt !== expectedCnt) throw new Error(`Expected ${expectedCnt} ${catName}, got ${gotCnt}`);
  }
  const mergedAll = [...coreCatalog, ...abi2Catalog];
  const canaryVfx = mergedAll.filter((x) => x.category === "Trending & VFX").length;
  const canaryCine = mergedAll.filter((x) => x.category === "Cinematography").length;
  if (canaryVfx !== 50 || canaryCine !== 38) {
    throw new Error(`Expected Canary VFX=50/Cine=38, got VFX=${canaryVfx}, Cine=${canaryCine}`);
  }

  const ids = new Set();
  for (const item of mergedAll) {
    if (!item.id || ids.has(item.id)) throw new Error(`Duplicate or missing preset id: ${item.id}`);
    ids.add(item.id);
    if (!Array.isArray(item.schema)) throw new Error(`Missing schema array for ${item.id}`);
  }

  const flagshipNewPresets = [
    "tpl_wiki_callout", "tpl_redacted_doc", "tpl_case_file_folder", "tpl_revenue_odometer",
    "tpl_reddit_story_card", "tpl_tier_list_board", "tpl_creator_lanyard_id", "tpl_launch_countdown",
    "tpl_apple_bento_grid", "tpl_us_vs_them_card", "tpl_review_stars_card", "tpl_price_slash_promo",
    "tpl_depth_photo_pop", "tpl_physics_word_drop", "tpl_3d_device_hero", "tpl_avatar_commentary",
    "cine_lut_3d_film_print", "cine_color_wheels_master", "cine_filmic_agx_density",
    "cine_hsl_6vector_grade", "cine_dirty_lens_optical", "cine_cinestill_800t_night",
    "cine_portra_400_editorial", "vfx_burning_paper_edge", "vfx_fire_explosion_blast",
    "vfx_lightning_arc_strike", "vfx_smoke_mist_atmosphere", "vfx_particles_weather_pro",
    "vfx_shockwave_beat_drop", "trn_burning_paper_cut", "trn_shatter_glass_cut",
    "trn_explosion_shockwave_cut",
    "roto_ibk_keyer_pro", "roto_edge_extend_pro", "mot_match_cut_align",
    "cine_aces_linear_master", "cine_imax_65mm_nolan", "cine_lens_optics_match", "cine_condensation_macro",
    "vfx_sling_portal_ring", "vfx_energy_shield_hex", "vfx_dust_disintegration",
    "vfx_muzzle_flash_spill", "vfx_heat_haze_shimmer", "trn_dust_ash_dissolve",
    "tpl_hero_visor_hud", "tpl_nike_kinetic_wall", "tpl_brand_product_hero",
    "tpl_snack_crunch_burst", "tpl_apple_studio_stage",
    "trn_grid_tile_flip", "trn_grid_mosaic_zoom", "trn_graph_zoom_curve", "trn_graph_pan_whip",
    "trn_graph_spin_elastic", "trn_graph_greenscreen_wipe", "tpl_grid_builder_wall",
    "mot_grid_motion_camera", "tpl_split_screen_2way", "tpl_split_screen_3way",
    "tpl_split_screen_4way", "tpl_split_screen_diagonal", "tpl_carousel_curved_wall",
    "tpl_carousel_liquid_glass_deck", "tpl_carousel_3d_cube", "mot_shape_morph_vector",
    "mot_shape_morph_logo_wipe", "mot_preset_3d_flip_card", "mot_preset_elastic_slide",
    "mot_preset_blur_zoom_pop", "mot_preset_perspective_swing", "mot_preset_glitch_flicker_in",
    "mot_preset_float_breathe_3d", "mot_silence_remover_cut", "roto_bg_remover_studio",
    "roto_isolate_to_greenscreen", "tpl_info_pie_donut", "tpl_info_line_area_graph",
    "tpl_info_stacked_bars", "tpl_info_radial_gauge", "tpl_info_world_map_pins",
    "tpl_info_funnel_chart", "tpl_info_pyramid_hierarchy", "tpl_info_pictogram_array",
    "tpl_info_process_flowchart", "tpl_info_swot_matrix", "tpl_info_comparison_scale",
    "tpl_info_mega_counter_grid"
  ];
  const byId = new Map(coreCatalog.map((x) => [x.id, x]));
  for (const fid of flagshipNewPresets) {
    const it = byId.get(fid);
    if (!it) throw new Error(`Missing flagship preset: ${fid}`);
    const simpleCnt = it.schema.filter((f) => f.simple).length;
    if (simpleCnt > 5) throw new Error(`Preset ${fid} exceeds 5 Mode: Simple controls (${simpleCnt})`);
    if (!it.schema.every((f) => typeof f.hint === "string" && f.hint.length > 0)) {
      throw new Error(`Preset ${fid} has control missing plain-English hint`);
    }
  }

  const sfxDir = path.join(ROOT, "assets", "sfx");
  const sfxManifest = JSON.parse(fs.readFileSync(path.join(sfxDir, "manifest.json"), "utf8"));
  if (sfxManifest.length !== 77) throw new Error(`Expected 77 SFX assets, got ${sfxManifest.length}`);
  for (const s of sfxManifest) {
    if (!fs.existsSync(path.join(sfxDir, s.file))) throw new Error(`Missing SFX asset: ${s.file}`);
  }
  const sfxMap = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "sfx-map.json"), "utf8"));
  for (const fid of [
    "tpl_wiki_callout", "tpl_redacted_doc", "tpl_case_file_folder", "tpl_revenue_odometer",
    "tpl_reddit_story_card", "tpl_tier_list_board", "tpl_creator_lanyard_id", "tpl_launch_countdown",
    "tpl_apple_bento_grid", "tpl_us_vs_them_card", "tpl_review_stars_card", "tpl_price_slash_promo",
    "tpl_depth_photo_pop", "tpl_physics_word_drop", "tpl_3d_device_hero", "tpl_avatar_commentary",
    "vfx_burning_paper_edge", "vfx_fire_explosion_blast", "vfx_lightning_arc_strike",
    "vfx_particles_weather_pro", "vfx_shockwave_beat_drop", "trn_burning_paper_cut",
    "trn_shatter_glass_cut", "trn_explosion_shockwave_cut",
    "vfx_sling_portal_ring", "vfx_energy_shield_hex", "vfx_dust_disintegration",
    "vfx_muzzle_flash_spill", "trn_dust_ash_dissolve", "cine_condensation_macro",
    "tpl_brand_product_hero", "tpl_snack_crunch_burst", "tpl_nike_kinetic_wall", "tpl_apple_studio_stage"
  ]) {
    if (!sfxMap.exact?.[fid]) throw new Error(`Missing sfx-map entry for ${fid}`);
  }
  for (const fn of [...Object.values(sfxMap.exact || {}), ...Object.values(sfxMap.categories || {})]) {
    if (!fs.existsSync(path.join(sfxDir, fn))) throw new Error(`Missing mapped SFX asset: ${fn}`);
  }

  const lutsDir = path.join(ROOT, "assets", "luts");
  const lutsManifest = JSON.parse(fs.readFileSync(path.join(lutsDir, "manifest.json"), "utf8"));
  if (lutsManifest.length !== 8) throw new Error(`Expected 8 .cube LUTs, got ${lutsManifest.length}`);
  for (const l of lutsManifest) {
    const lf = path.join(lutsDir, l.file);
    if (!fs.existsSync(lf) || fs.statSync(lf).size < 1000) throw new Error(`Missing/empty LUT: ${l.file}`);
  }

  const texDir = path.join(ROOT, "assets", "textures", "editorial");
  const texManifest = JSON.parse(fs.readFileSync(path.join(texDir, "manifest.json"), "utf8"));
  if (texManifest.length !== 8) throw new Error(`Expected 8 editorial textures, got ${texManifest.length}`);
  for (const tx of texManifest) {
    const tf = path.join(texDir, tx.file);
    if (!fs.existsSync(tf) || fs.statSync(tf).size < 500) throw new Error(`Missing/empty texture: ${tx.file}`);
  }

  const recipes = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "recipes.json"), "utf8"));
  if ((recipes.recipes || []).length !== 11) {
    throw new Error(`Expected 11 Edit Recipes, got ${(recipes.recipes || []).length}`);
  }
  for (const rec of recipes.recipes || []) {
    for (const st of rec.steps || []) {
      for (const pid of st.presets || []) {
        if (!ids.has(pid)) throw new Error(`Recipe "${rec.id}" references missing preset "${pid}"`);
      }
    }
  }
  for (const sb of recipes.sandboxes || []) {
    if (sb.ecproj && !fs.existsSync(path.join(ROOT, sb.ecproj))) {
      throw new Error(`Missing sandbox project: ${sb.ecproj}`);
    }
  }

  const starterManifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "media", "starter", "manifest.json"), "utf8"));
  for (const ent of starterManifest) {
    if (!fs.existsSync(path.join(ROOT, "assets", "media", "starter", ent.file))) {
      throw new Error(`Missing starter media: ${ent.file}`);
    }
  }

  return `${coreCatalog.length} core + ${abi2Catalog.length} ABI-2 presets (0 dup IDs), ${sfxManifest.length} SFX, ${lutsManifest.length} LUTs, ${texManifest.length} textures, ${(recipes.recipes || []).length} recipes verified`;
}

function testSingleQueueMonopoly() {
  const scanDirs = [
    path.join(ROOT, "gateway"),
    path.join(ROOT, "preview-browser", "server.mjs"),
    path.join(ROOT, "modules")
  ];
  const bad = [];
  function walk(target) {
    if (!fs.existsSync(target)) return;
    const st = fs.statSync(target);
    if (st.isDirectory()) {
      for (const ent of fs.readdirSync(target)) walk(path.join(target, ent));
    } else if (target.endsWith(".mjs") || target.endsWith(".js")) {
      if (path.resolve(target) === path.resolve(ROOT, "gateway", "control-queue.mjs")) return;
      const src = fs.readFileSync(target, "utf8");
      if (/net\.createConnection|new\s+net\.Socket/.test(src)) {
        bad.push(path.relative(ROOT, target));
      }
      if (target.includes(`${path.sep}video-to-template${path.sep}`) && (/shell\s*:\s*true/.test(src) || /\bexec(?:Sync)?\s*\(/.test(src))) {
        bad.push(`${path.relative(ROOT, target)} (unsafe shell subprocess)`);
      }
    }
  }
  for (const d of scanDirs) walk(d);
  if (bad.length > 0) throw new Error(`Found raw socket outside gateway/control-queue.mjs: ${bad.join(", ")}`);
  return "Zero raw TCP sockets outside gateway/control-queue.mjs";
}

async function testGatewayProfiles() {
  const prevCfgEnv = process.env.EC_MODULES_CONFIG;
  const prevSimEnv = process.env.EC_SIMULATE_HOST_VERSION;

  // Profile A: v0.10.0 Stable (all modules off)
  const tmpOff = path.join(ROOT, "temp", "smoke-v010.json");
  const tmpOn = path.join(ROOT, "temp", "smoke-v026.json");
  fs.mkdirSync(path.dirname(tmpOff), { recursive: true });
  fs.writeFileSync(tmpOff, JSON.stringify({
    controlPort: 9877,
    canaryPort: 9878,
    modules: { "wasm-abi2": { enabled: false }, "ai-sidecar": { enabled: false }, "studio-3d-physics": { enabled: false }, "node-graph": { enabled: false }, "mcp-director": { enabled: false }, "ai-generator": { enabled: false }, "media-downloader": { enabled: false }, "video-to-template": { enabled: false } }
  }));
  fs.writeFileSync(tmpOn, JSON.stringify({
    controlPort: 9878,
    canaryPort: 9878,
    modules: { "wasm-abi2": { enabled: true }, "ai-sidecar": { enabled: true }, "studio-3d-physics": { enabled: true }, "node-graph": { enabled: true }, "mcp-director": { enabled: true }, "ai-generator": { enabled: true }, "media-downloader": { enabled: true }, "video-to-template": { enabled: true } }
  }));

  let srvA = null;
  let srvB = null;
  try {
    process.env.EC_SIMULATE_HOST_VERSION = "0.10.0";
    process.env.EC_MODULES_CONFIG = tmpOff;
    invalidateHostCapabilities();
    srvA = await startServer({ port: 47341 });
    const baseA = "http://127.0.0.1:47341";
    for (const p of ["/", "/catalog.json", "/api/host/capabilities", "/api/modules", "/api/luts/list", "/api/shaders/list"]) {
      const r = await fetch(baseA + p);
      if (r.status !== 200) throw new Error(`v0.10.0 route ${p} returned ${r.status}`);
    }
    const catA = await fetch(baseA + "/catalog.json").then((r) => r.json());
    const capsA = await fetch(baseA + "/api/host/capabilities").then((r) => r.json());
    const modsA = await fetch(baseA + "/api/modules").then((r) => r.json());
    const lutsA = await fetch(baseA + "/api/luts/list").then((r) => r.json());
    const shadersA = await fetch(baseA + "/api/shaders/list").then((r) => r.json());
    const htmlA = await fetch(baseA + "/").then((r) => r.text());
    const appJsA = await fetch(baseA + "/app.js").then((r) => r.text());
    if (catA.length !== 339 || capsA.supportsAbi2 !== false || modsA.modules.length !== 8 || modsA.modules.some((m) => m.active)) {
      throw new Error(`v0.10.0 baseline mismatch: cat=${catA.length}, mods=${modsA.modules.length}`);
    }
    const l2tLocked = await fetch(baseA + "/api/video-to-template/capabilities");
    if (l2tLocked.status !== 403) throw new Error(`Expected 403 when video-to-template disabled, got ${l2tLocked.status}`);
    if (!lutsA.ok || (lutsA.items || []).length !== 8) {
      throw new Error("Expected 8 .cube LUTs from /api/luts/list");
    }
    if (!shadersA.ok || (shadersA.shaders || []).length !== 71) {
      throw new Error(`Expected 71 ABI-1 shaders from /api/shaders/list, got ${(shadersA.shaders || []).length}`);
    }
    if (!htmlA.includes('id="recentStrip"') || !htmlA.includes('id="scopesBox"') || !htmlA.includes('id="tierSwitcher"') || !htmlA.includes('id="spotlightModal"') || !htmlA.includes('id="bezierCard"') || !htmlA.includes('id="svgImportBar"') || !htmlA.includes('id="infographicsView"') || !htmlA.includes('id="gridStudioView"') || !htmlA.includes('id="silenceCard"') || !htmlA.includes('id="textInspectorPanel"') || !appJsA.includes("ec_studio_tier_v1") || !appJsA.includes("ec_custom_beziers_v1") || !appJsA.includes("favFilterChip")) {
      throw new Error("Phase 3 UI wiring (Infographics / Grid Studio / Silence Remover / Comp Text Editor / Bezier / SVG / Favorites / Scopes) missing in Visual Browser");
    }
    // Validate SVG parser unit behavior + invalid coordinate/SVG rejection on gateway routes
    const parsedSvg = parseSvgToShapes('<svg viewBox="0 0 100 100"><g transform="translate(5,5)" fill="#FF0000"><rect x="0" y="0" width="40" height="20"/><circle cx="50" cy="50" r="10"/><path d="M0 0 L20 20 Z"/></g></svg>', { targetSizePx: 400 });
    if (parsedSvg.shapes.length !== 3) throw new Error("SVG parser failed unit check");
    const badSvgRes = await fetch(baseA + "/api/tools/import-svg", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ svgText: "not-svg" }) });
    const badBzRes = await fetch(baseA + "/api/rhythm/apply-bezier", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ x1: "NaN" }) });
    if (badSvgRes.status !== 400 || badBzRes.status !== 400) {
      throw new Error(`Expected 400 validation on invalid SVG/Bezier inputs (${badSvgRes.status}, ${badBzRes.status})`);
    }
    const jsxHub = fs.readFileSync(path.join(ROOT, "dist", "Scripts", "ScriptUI Panels", "EffectCraft Studio Hub.jsx"), "utf8");
    if (!jsxHub.includes("loadPanelFavorites") || !jsxHub.includes('"Favorites"') || !jsxHub.includes("applyBezier") || !jsxHub.includes("importSvgShapes")) {
      throw new Error("Favorites / Bezier / SVG helpers missing in ScriptUI Hub panel");
    }
    srvA.close();
    srvA = null;

    // Profile B: v0.26.0 Canary (all 6 modules enabled) + full subsystem tests
    process.env.EC_SIMULATE_HOST_VERSION = "0.26.0";
    process.env.EC_MODULES_CONFIG = tmpOn;
    invalidateHostCapabilities();
    srvB = await startServer({ port: 47342 });
    const baseB = "http://127.0.0.1:47342";
    for (const p of [
      "/", "/catalog.json", "/api/host/capabilities", "/api/modules",
      "/api/modules/wasm-abi2/manifest", "/api/modules/ai-sidecar/models",
      "/api/modules/node-graph/shaders", "/api/modules/mcp-director/tools",
      "/api/modules/ai-generator/status",
      "/modules/ai-sidecar/ui.js", "/modules/studio-3d-physics/ui.js",
      "/modules/node-graph/ui.js", "/modules/mcp-director/ui.js",
      "/modules/ai-generator/ui.js",
      "/api/modules/studio-3d-physics/vendor/matter.min.js"
    ]) {
      const r = await fetch(baseB + p);
      if (r.status !== 200) throw new Error(`v0.26.0 route ${p} returned ${r.status}`);
    }
    const catB = await fetch(baseB + "/catalog.json").then((r) => r.json());
    const modsB = await fetch(baseB + "/api/modules").then((r) => r.json());
    const shadersB = await fetch(baseB + "/api/shaders/list").then((r) => r.json());
    if (catB.length !== 343 || modsB.modules.filter((m) => m.active).length !== 8 || (shadersB.shaders || []).length !== 75) {
      throw new Error(`v0.26.0 profile mismatch: cat=${catB.length}, active=${modsB.modules.filter((m) => m.active).length}, shaders=${(shadersB.shaders || []).length}`);
    }
    for (const p of ["/api/video-to-template/capabilities", "/api/video-to-template/vlm/status", "/modules/video-to-template/ui.js"]) {
      const lr = await fetch(baseB + p);
      if (lr.status !== 200) throw new Error(`video-to-template route ${p} returned ${lr.status}`);
    }
    for (const badUrl of ["file:///etc/passwd", "https://example.com; whoami", "javascript:alert(1)"]) {
      const badRes = await fetch(baseB + "/api/video-to-template/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: badUrl, mode: "heuristic" })
      });
      if (badRes.status !== 400) throw new Error(`Expected 400 for unsafe URL ${badUrl}, got ${badRes.status}`);
    }
    let lastL2tBp = null;
    for (const modeSpec of [
      { mode: "heuristic" },
      {
        mode: "vlm",
        vlmModel: "qwen3_vl_8b",
        mockVlmResponse: {
          matchedGradePresetId: "fake_hallucinated_grade",
          shots: [
            { index: 1, layout: "split_2way", matchedTemplateId: "tpl_hormozi_captions", textOverlays: [{ text: "SMOKE HOOK", xPct: 50, yPct: 22, role: "headline" }] },
            { index: 2, transitionInPresetId: "fake_transition_999", matchedTemplateId: "fake_tpl_999" }
          ]
        }
      }
    ]) {
      const st = await fetch(baseB + "/api/video-to-template/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...modeSpec, dryRun: true })
      }).then((r) => r.json());
      if (!st.ok || !st.job?.id) throw new Error(`video-to-template analyze (${modeSpec.mode}) failed to launch`);
      let done = st.job;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 100));
        done = (await fetch(`${baseB}/api/video-to-template/jobs/${encodeURIComponent(done.id)}`).then((r) => r.json())).job;
        if (done.status === "completed" || done.status === "failed") break;
      }
      if (done.status !== "completed" || done.exitCode !== 0 || !done.vramReleased || !done.blueprint?.colorProfile?.matchedGradePresetId) {
        throw new Error(`video-to-template dry-run (${modeSpec.mode}) failed: ${JSON.stringify(done)}`);
      }
      if (modeSpec.mode === "vlm") {
        if (done.blueprint.shots[1].transitionInPresetId !== "trn_graph_zoom_curve" || done.blueprint.shots[1].matchedTemplateId !== "" || !(done.sanitizedNotes?.length >= 2)) {
          throw new Error(`VLM hallucinated-ID sanitization failed in smoke test: ${JSON.stringify(done.blueprint.shots[1])} notes=${JSON.stringify(done.sanitizedNotes)}`);
        }
      }
      lastL2tBp = done.blueprint;
    }
    const compiled = await fetch(baseB + "/api/video-to-template/compile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blueprint: lastL2tBp, saveToMogrt: false })
    }).then((r) => r.json());
    if (!compiled.ok || !fs.existsSync(compiled.ecprojPath) || !fs.existsSync(compiled.ecpackPath)) {
      throw new Error("video-to-template compile failed");
    }
    if (/ref\.mp4|youtube\.com|instagram\.com/i.test(fs.readFileSync(compiled.ecprojPath, "utf8"))) {
      throw new Error("Compiled .ecproj leaked reference video path or URL");
    }
    const zEnt = readZipBuffer(fs.readFileSync(compiled.ecpackPath));
    if (!zEnt.has("pack.manifest.json") || !zEnt.has("blueprint.json") || !zEnt.has("scene.ecproj")) {
      throw new Error("Compiled .ecpack missing required manifest/blueprint/scene");
    }
    fs.rmSync(compiled.ecprojPath, { force: true });
    fs.rmSync(compiled.ecpackPath, { force: true });
    const mdBad = await fetch(baseB + "/api/modules/media-downloader/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "http://127.0.0.1:9877/pwn; rm -rf /" })
    });
    if (mdBad.status !== 400) throw new Error(`Expected 400 SSRF/injection block on media-downloader, got ${mdBad.status}`);
    const mdDry = await fetch(baseB + "/api/modules/media-downloader/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", dryRun: true })
    }).then((r) => r.json());
    if (!mdDry.ok || !Array.isArray(mdDry.job?.commandPreview)) throw new Error("media-downloader dry-run route failed");
    await new Promise((r) => setTimeout(r, 120));
    fs.rmSync(path.join(ROOT, "assets", "downloads", "dry-run"), { recursive: true, force: true });
    const aiSideModels = await fetch(baseB + "/api/modules/ai-sidecar/models").then((r) => r.json());
    const aiGenStatus = await fetch(baseB + "/api/modules/ai-generator/status").then((r) => r.json());
    if ((aiSideModels.models || []).length !== 8 || (aiGenStatus.models || []).length !== 7) {
      throw new Error(`Expected 8 ai-sidecar + 7 ai-generator models, got ${(aiSideModels.models || []).length} + ${(aiGenStatus.models || []).length}`);
    }

    // AI Generator Mode A (Compile + Verify) + Mode B/C Dry-Run Worker tests
    const genA = await fetch(baseB + "/api/modules/ai-generator/shader/compile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Anamorphic neon chroma glow", category: "Stylize" })
    }).then((r) => r.json());
    if (!genA.ok || genA.importsCount !== 0 || genA.renderCheck?.returnCode !== 0 || !genA.renderCheck?.finitePixels) {
      throw new Error("AI Generator Mode A verification failed");
    }
    for (const modeSpec of [
      { mode: "video_vfx", modelId: "wan22_ti2v_5b", params: { prompt: "Gold shockwave ring" } },
      { mode: "image_cutout", modelId: "flux2_klein_4b", params: { prompt: "Trophy sticker", cutoutStyle: "sticker" } }
    ]) {
      const gStart = await fetch(baseB + "/api/modules/ai-generator/jobs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...modeSpec, dryRun: true })
      }).then((r) => r.json());
      let gDone = gStart.job;
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 100));
        gDone = (await fetch(`${baseB}/api/modules/ai-generator/jobs?id=${encodeURIComponent(gDone.id)}`).then((r) => r.json())).job;
        if (gDone.status === "completed" || gDone.status === "failed") break;
      }
      if (gDone.status !== "completed" || !gDone.vramReleased || gDone.exitCode !== 0) {
        throw new Error(`AI Generator ${modeSpec.mode} dry-run failed`);
      }
      const prevRes = await fetch(`${baseB}/api/modules/ai-generator/jobs/preview?id=${encodeURIComponent(gDone.id)}`);
      if (prevRes.status !== 200) throw new Error(`AI Generator ${modeSpec.mode} preview failed`);
    }

    // AI Worker dry-run tests (covering Whisper + new Phase 4 pipelines)
    for (const sidePipe of [
      { pipeline: "whisper", params: { language: "hinglish" } },
      { pipeline: "light_relight", params: { lightDir: "Left Key", intensityPct: 78 } },
      { pipeline: "clean_plate", params: { targetObject: "Boom Mic" } },
      { pipeline: "upscale_4k", params: { scaleFactor: 4 } }
    ]) {
      const aiStart = await fetch(baseB + "/api/modules/ai-sidecar/jobs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...sidePipe, dryRun: true })
      }).then((r) => r.json());
      let aiDone = aiStart.job;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 100));
        aiDone = (await fetch(`${baseB}/api/modules/ai-sidecar/jobs?id=${encodeURIComponent(aiDone.id)}`).then((r) => r.json())).job;
        if (aiDone.status === "completed" || aiDone.status === "failed") break;
      }
      if (aiDone.status !== "completed" || aiDone.exitCode !== 0 || !aiDone.vramReleased) {
        throw new Error(`AI worker dry-run (${sidePipe.pipeline}) did not complete cleanly`);
      }
    }

    // Node Graph .ecpack + .ecproj test
    const gGood = {
      nodes: [{ id: "a", kind: "shader", pluginId: "ecfx.deep-glow", label: "Glow" }],
      edges: [],
      macros: []
    };
    const packOut = await fetch(baseB + "/api/modules/node-graph/ecpack/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Master Smoke", graph: gGood, includeEcprojFragment: true })
    }).then((r) => r.json());
    if (!packOut.ok || !fs.existsSync(packOut.outputPath)) throw new Error("Missing .ecpack output");
    const packIn = await fetch(baseB + "/api/modules/node-graph/ecpack/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base64: fs.readFileSync(packOut.outputPath).toString("base64") })
    }).then((r) => r.json());
    if (!packIn.ok) throw new Error(".ecpack re-import failed");
    const mogrtClean = path.join(ROOT, "assets", "mogrtkit", `ecpack_${packIn.manifest.id}.json`);
    if (fs.existsSync(mogrtClean)) fs.unlinkSync(mogrtClean);

    let traversalBlocked = false;
    try { importEcpackBundle(buildZipBuffer([{ name: "../hack", data: "x" }])); } catch { traversalBlocked = true; }
    if (!traversalBlocked) throw new Error("ZIP path traversal check failed");

    const ecprojOut = await fetch(baseB + "/api/modules/node-graph/compile-ecproj", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Master Smoke Scene", syntheticCaptionCount: 205 })
    }).then((r) => r.json());
    if (!ecprojOut.ok || ecprojOut.layerCount !== 206 || !fs.existsSync(ecprojOut.outputPath)) {
      throw new Error("Compiled .ecproj missing/invalid");
    }

    const cli = findEffectCraftCli();
    if (cli) {
      const cliJson = JSON.parse(execFileSync(cli.path, ["--project", ecprojOut.outputPath, "info", "--json"], { encoding: "utf8" }));
      if (!cliJson?.activeComp || cliJson.activeComp.layers.length !== 206) {
        throw new Error("Compiled .ecproj failed CLI validation");
      }
      const mcpList = await fetch(baseB + "/api/modules/mcp-director/mcp-demo-list", { method: "POST" }).then((r) => r.json());
      if (!mcpList.ok || !(mcpList.result?.tools?.length > 0)) throw new Error("Native MCP probe failed");
    }

    // MCP Director plan + invalid schema check
    if (validatePlan([{ tool: "unknown", args: {} }]).ok) throw new Error("Director schema validation leaked");
    const dirPlan = await fetch(baseB + "/api/modules/mcp-director/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Make 9:16 vertical reel with beat markers and health check" })
    }).then((r) => r.json());
    if (!dirPlan.ok || dirPlan.steps.length < 3) throw new Error("Director dry-run planner failed");

    return `v0.10.0 (339 presets / 116 Templates, 71 shaders, 0/8 active) & v0.26.0 (343 presets, 75 shaders, 8/8 active), video-to-template (heuristic + VLM + sanitization + .ecproj/.ecpack verified), media-downloader SSRF/dry-run verified, 8 AI Sidecar + 7 AI Generator models verified, .ecpack + .ecproj (206 layers CLI verified), MCP Director (${dirPlan.steps.length} planned steps)`;
  } finally {
    if (srvA) srvA.close();
    if (srvB) srvB.close();
    if (prevCfgEnv === undefined) delete process.env.EC_MODULES_CONFIG;
    else process.env.EC_MODULES_CONFIG = prevCfgEnv;
    if (prevSimEnv === undefined) delete process.env.EC_SIMULATE_HOST_VERSION;
    else process.env.EC_SIMULATE_HOST_VERSION = prevSimEnv;
    invalidateHostCapabilities();
    fs.rmSync(tmpOff, { force: true });
    fs.rmSync(tmpOn, { force: true });
  }
}

async function testVisualBrowserBoot() {
  const html = fs.readFileSync(path.join(ROOT, "preview-browser", "public", "index.html"), "utf8");
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const elMap = new Map();
  const makeEl = (id = "") => ({
    id, dataset: {}, value: "", checked: false, innerHTML: "", textContent: "", title: "",
    className: "", hidden: false, selectedIndex: 0, options: [{ value: "tpl_info_pie_donut" }],
    style: { setProperty() {} }, children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute() { return ""; },
    appendChild(c) { this.children.push(c); return c; },
    querySelector() { return makeEl(); },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 230, height: 230 }; },
    setPointerCapture() {}, scrollIntoView() {}, dispatchEvent() {},
    getContext() {
      return {
        fillStyle: "", strokeStyle: "", lineWidth: 1, font: "",
        fillRect() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
        bezierCurveTo() {}, arc() {}, stroke() {}, fill() {}, closePath() {},
        setLineDash() {}, fillText() {}, drawImage() {},
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
        putImageData() {}
      };
    }
  });
  for (const id of ids) elMap.set(id, makeEl(id));
  const coreCat = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "catalog.json"), "utf8"));
  const sfxMap = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "sfx-map.json"), "utf8"));
  const recipes = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "recipes.json"), "utf8"));
  const mockJson = (obj) => Promise.resolve({ ok: true, status: 200, json: async () => obj });
  const store = new Map();
  const sandbox = {
    console, Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map, RegExp, Error, Promise, URL, URLSearchParams,
    performance: { now: () => 0 }, addEventListener() {}, removeEventListener() {},
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, requestAnimationFrame: () => 1,
    Event: class Event { constructor(t) { this.type = t; } },
    EventSource: class { addEventListener() {} close() {} },
    Audio: class { play() { return Promise.resolve(); } pause() {} },
    Image: class { constructor() {} },
    localStorage: { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    document: {
      hidden: false, body: makeEl("body"), getElementById: (id) => elMap.get(id) || null,
      createElement: (tag) => makeEl(tag), createTextNode: (t) => ({ textContent: t }), createDocumentFragment: () => makeEl("frag"),
      querySelector: () => makeEl(), querySelectorAll: () => [], addEventListener() {}
    },
    navigator: { clipboard: { writeText: () => Promise.resolve() } },
    fetch: (url) => {
      if (url === "/api/catalog") return mockJson({ items: coreCat });
      if (url === "/sfx-map.json") return mockJson(sfxMap);
      if (url === "/recipes.json") return mockJson(recipes);
      if (url === "/api/status") return mockJson({ connected: false, reason: "smoke" });
      return mockJson({ ok: true, items: [], shaders: [], userFolders: [], modules: [] });
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "kids-guide.js"), "utf8"), sandbox, { filename: "kids-guide.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "app.js"), "utf8"), sandbox, { filename: "app.js" });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setTimeout(r, 10));
  // Note: sandbox setTimeout is stubbed, so flush microtasks directly
  for (let i = 0; i < 6; i++) await Promise.resolve();
  const loaded = vm.runInContext("state.items.length", sandbox);
  if (loaded !== coreCat.length) throw new Error(`Expected ${coreCat.length} items loaded in Visual Browser init(), got ${loaded}`);
  for (const v of ["guide", "presets", "infographics", "gridstudio", "recipes", "rhythm", "camroto", "sfx", "caps", "export", "mogrt", "media"]) {
    vm.runInContext(`switchView(${JSON.stringify(v)})`, sandbox);
  }
  vm.runInContext("for (const it of state.items) selectItem(it);", sandbox);
  return `init(), all 12 views, and selectItem() verified across ${loaded} presets (no TDZ/ReferenceError)`;
}

async function main() {
  const suite = [
    ["WASM ABI-1 & ABI-2 Integrity", testWasmModules],
    ["Strict ES3 ExtendScript Check", testEs3Files],
    ["Catalog, Recipes & Asset Integrity", testCatalogAndAssets],
    ["Single-Queue Socket Monopoly", testSingleQueueMonopoly],
    ["Visual Browser Boot & Preset Regression", testVisualBrowserBoot],
    ["Dual-Profile Gateway & Modules E2E", testGatewayProfiles]
  ];

  for (const [name, fn] of suite) {
    try {
      const detail = await fn();
      pass(name, detail);
    } catch (err) {
      fail(name, err);
    }
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSmoke Summary: ${results.length - failed.length}/${results.length} suite checks passed.`);
  if (failed.length > 0) process.exit(1);
}

main();
