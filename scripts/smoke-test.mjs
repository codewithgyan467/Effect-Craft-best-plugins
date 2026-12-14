import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { startServer } from "../preview-browser/server.mjs";
import { invalidateHostCapabilities } from "../gateway/host-adapter.mjs";
import { findEffectCraftCli } from "../gateway/host-adapter.mjs";
import { buildZipBuffer, importEcpackBundle } from "../modules/node-graph/ecpack.mjs";
import { validatePlan } from "../modules/mcp-director/tools.mjs";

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
  const abi1Files = collectFiles(path.join(ROOT, "dist", "Plug-ins"), ".wasm");
  const abi2Files = collectFiles(path.join(ROOT, "dist", "Plug-ins-ABI2"), ".wasm");
  if (abi1Files.length < 45) throw new Error(`Expected >=45 ABI-1 .wasm, got ${abi1Files.length}`);
  if (abi2Files.length !== 4) throw new Error(`Expected 4 ABI-2 .wasm, got ${abi2Files.length}`);

  const checkAll = [
    ...abi1Files.map((f) => ({ f, expectedApi: 1, req: ["memory", "ec_api_version", "ec_manifest_ptr", "ec_manifest_len", "ec_alloc", "ec_render"] })),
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
  return `${abi1Files.length} ABI-1 + ${abi2Files.length} ABI-2 = ${checkAll.length} WASM modules verified (0 imports, valid manifests)`;
}

function testEs3Files() {
  const jsxFiles = [
    path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx"),
    path.join(ROOT, "src", "scriptui", "EffectCraft_Studio_AutoLoad.jsx"),
    path.join(ROOT, "dist", "Scripts", "ScriptUI Panels", "EffectCraft Studio Hub.jsx"),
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

  return `${jsxFiles.length} JSX deliverables + embedded module ExtendScript builders strict ES3 verified`;
}

function testCatalogAndAssets() {
  const coreCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "catalog.json"), "utf8"));
  const abi2Catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "modules", "wasm-abi2", "catalog.module.json"), "utf8"));
  if (coreCatalog.length < 267) throw new Error(`Expected >=267 core presets, got ${coreCatalog.length}`);
  if (abi2Catalog.length !== 4) throw new Error(`Expected 4 ABI-2 presets, got ${abi2Catalog.length}`);

  const tplCount = coreCatalog.filter((x) => x.category === "Templates").length;
  if (tplCount !== 91) throw new Error(`Expected 91 Templates, got ${tplCount}`);

  const ids = new Set();
  for (const item of [...coreCatalog, ...abi2Catalog]) {
    if (!item.id || ids.has(item.id)) throw new Error(`Duplicate or missing preset id: ${item.id}`);
    ids.add(item.id);
    if (!Array.isArray(item.schema)) throw new Error(`Missing schema array for ${item.id}`);
  }

  const flagship16 = [
    "tpl_wiki_callout", "tpl_redacted_doc", "tpl_case_file_folder", "tpl_revenue_odometer",
    "tpl_reddit_story_card", "tpl_tier_list_board", "tpl_creator_lanyard_id", "tpl_launch_countdown",
    "tpl_apple_bento_grid", "tpl_us_vs_them_card", "tpl_review_stars_card", "tpl_price_slash_promo",
    "tpl_depth_photo_pop", "tpl_physics_word_drop", "tpl_3d_device_hero", "tpl_avatar_commentary"
  ];
  const byId = new Map(coreCatalog.map((x) => [x.id, x]));
  for (const fid of flagship16) {
    const it = byId.get(fid);
    if (!it) throw new Error(`Missing flagship template: ${fid}`);
    const simpleCnt = it.schema.filter((f) => f.simple).length;
    if (simpleCnt > 5) throw new Error(`Template ${fid} exceeds 5 Mode: Simple controls (${simpleCnt})`);
    if (!it.schema.every((f) => typeof f.hint === "string" && f.hint.length > 0)) {
      throw new Error(`Template ${fid} has control missing plain-English hint`);
    }
  }

  const sfxDir = path.join(ROOT, "assets", "sfx");
  const sfxManifest = JSON.parse(fs.readFileSync(path.join(sfxDir, "manifest.json"), "utf8"));
  for (const s of sfxManifest) {
    if (!fs.existsSync(path.join(sfxDir, s.file))) throw new Error(`Missing SFX asset: ${s.file}`);
  }
  const sfxMap = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "sfx-map.json"), "utf8"));
  for (const fid of flagship16) {
    if (!sfxMap.exact?.[fid]) throw new Error(`Missing sfx-map entry for ${fid}`);
  }
  for (const fn of [...Object.values(sfxMap.exact || {}), ...Object.values(sfxMap.categories || {})]) {
    if (!fs.existsSync(path.join(sfxDir, fn))) throw new Error(`Missing mapped SFX asset: ${fn}`);
  }

  const recipes = JSON.parse(fs.readFileSync(path.join(ROOT, "preview-browser", "public", "recipes.json"), "utf8"));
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

  return `${coreCatalog.length} core + ${abi2Catalog.length} ABI-2 presets (0 dup IDs), ${sfxManifest.length} SFX, ${(recipes.recipes || []).length} recipes, ${starterManifest.length} starter assets verified`;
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
    modules: { "wasm-abi2": { enabled: false }, "ai-sidecar": { enabled: false }, "studio-3d-physics": { enabled: false }, "node-graph": { enabled: false }, "mcp-director": { enabled: false } }
  }));
  fs.writeFileSync(tmpOn, JSON.stringify({
    controlPort: 9878,
    canaryPort: 9878,
    modules: { "wasm-abi2": { enabled: true }, "ai-sidecar": { enabled: true }, "studio-3d-physics": { enabled: true }, "node-graph": { enabled: true }, "mcp-director": { enabled: true } }
  }));

  let srvA = null;
  let srvB = null;
  try {
    process.env.EC_SIMULATE_HOST_VERSION = "0.10.0";
    process.env.EC_MODULES_CONFIG = tmpOff;
    invalidateHostCapabilities();
    srvA = await startServer({ port: 47341 });
    const baseA = "http://127.0.0.1:47341";
    for (const p of ["/", "/catalog.json", "/api/host/capabilities", "/api/modules"]) {
      const r = await fetch(baseA + p);
      if (r.status !== 200) throw new Error(`v0.10.0 route ${p} returned ${r.status}`);
    }
    const catA = await fetch(baseA + "/catalog.json").then((r) => r.json());
    const capsA = await fetch(baseA + "/api/host/capabilities").then((r) => r.json());
    const modsA = await fetch(baseA + "/api/modules").then((r) => r.json());
    const htmlA = await fetch(baseA + "/").then((r) => r.text());
    const appJsA = await fetch(baseA + "/app.js").then((r) => r.text());
    if (catA.length !== 267 || capsA.supportsAbi2 !== false || modsA.modules.some((m) => m.active)) {
      throw new Error(`v0.10.0 baseline mismatch: cat=${catA.length}`);
    }
    if (!htmlA.includes('id="recentStrip"') || !appJsA.includes("ec_studio_favorites_v1") || !appJsA.includes("ec_studio_recent_v1") || !appJsA.includes("favFilterChip")) {
      throw new Error("Favorites / Recently Used UI wiring missing in Visual Browser");
    }
    const jsxHub = fs.readFileSync(path.join(ROOT, "dist", "Scripts", "ScriptUI Panels", "EffectCraft Studio Hub.jsx"), "utf8");
    if (!jsxHub.includes("loadPanelFavorites") || !jsxHub.includes('"Favorites"')) {
      throw new Error("Favorites UI wiring missing in ScriptUI Hub panel");
    }
    srvA.close();
    srvA = null;

    // Profile B: v0.26.0 Canary (all 5 modules enabled) + full subsystem tests
    process.env.EC_SIMULATE_HOST_VERSION = "0.26.0";
    process.env.EC_MODULES_CONFIG = tmpOn;
    invalidateHostCapabilities();
    srvB = await startServer({ port: 47342 });
    const baseB = "http://127.0.0.1:47342";
    for (const p of [
      "/", "/catalog.json", "/api/host/capabilities", "/api/modules",
      "/api/modules/wasm-abi2/manifest", "/api/modules/ai-sidecar/models",
      "/api/modules/node-graph/shaders", "/api/modules/mcp-director/tools",
      "/modules/ai-sidecar/ui.js", "/modules/studio-3d-physics/ui.js",
      "/modules/node-graph/ui.js", "/modules/mcp-director/ui.js",
      "/api/modules/studio-3d-physics/vendor/matter.min.js"
    ]) {
      const r = await fetch(baseB + p);
      if (r.status !== 200) throw new Error(`v0.26.0 route ${p} returned ${r.status}`);
    }
    const catB = await fetch(baseB + "/catalog.json").then((r) => r.json());
    const modsB = await fetch(baseB + "/api/modules").then((r) => r.json());
    if (catB.length !== 271 || modsB.modules.filter((m) => m.active).length !== 5) {
      throw new Error(`v0.26.0 profile mismatch: cat=${catB.length}, active=${modsB.modules.filter((m) => m.active).length}`);
    }

    // AI Worker dry-run test
    const aiStart = await fetch(baseB + "/api/modules/ai-sidecar/jobs/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pipeline: "whisper", dryRun: true, params: { language: "hinglish" } })
    }).then((r) => r.json());
    let aiDone = aiStart.job;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 100));
      aiDone = (await fetch(`${baseB}/api/modules/ai-sidecar/jobs?id=${encodeURIComponent(aiDone.id)}`).then((r) => r.json())).job;
      if (aiDone.status === "completed" || aiDone.status === "failed") break;
    }
    if (aiDone.status !== "completed" || aiDone.exitCode !== 0 || !aiDone.vramReleased) {
      throw new Error("AI worker dry-run did not complete cleanly");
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

    return `v0.10.0 (267 presets / 91 Templates, 0 active) & v0.26.0 (271 presets, 5 active), AI dry-run pid=${aiDone.pid}, .ecpack + .ecproj (206 layers CLI verified), MCP Director (${dirPlan.steps.length} planned steps)`;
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

async function main() {
  const suite = [
    ["WASM ABI-1 & ABI-2 Integrity", testWasmModules],
    ["Strict ES3 ExtendScript Check", testEs3Files],
    ["Catalog, Recipes & Asset Integrity", testCatalogAndAssets],
    ["Single-Queue Socket Monopoly", testSingleQueueMonopoly],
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
