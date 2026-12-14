import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { buildToolJsx, execControl, invalidateStatusCache } from "../../gateway/control-queue.mjs";
import {
  compileAndVerifyShader,
  generateShaderSourceFromPrompt,
  readGeneratorConfig,
  sanitizePluginId,
  saveGeneratorConfig
} from "./shader-verifier.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const MODELS_FILE = path.join(import.meta.dirname, "models.json");
const AI_MODELS_DIR = path.join(ROOT, "assets", "ai-models");
const CUSTOM_PLUGINS_DIR = path.join(AI_MODELS_DIR, "custom-plugins");
const CUSTOM_REGISTRY_PATH = path.join(CUSTOM_PLUGINS_DIR, "registry.json");
const DIST_PLUGINS_DIR = path.join(ROOT, "dist", "Plug-ins");
const MOGRT_DIR = path.join(ROOT, "assets", "mogrtkit");
const TEMP_JOBS_DIR = path.join(ROOT, "temp", "jobs");
const WORKER_SCRIPT = path.join(import.meta.dirname, "worker.mjs");

fs.mkdirSync(AI_MODELS_DIR, { recursive: true });
fs.mkdirSync(CUSTOM_PLUGINS_DIR, { recursive: true });
fs.mkdirSync(TEMP_JOBS_DIR, { recursive: true });

const jobs = new Map();
const jobQueue = [];
let activeJobId = null;
const sseClients = new Set();

export { readGeneratorConfig, saveGeneratorConfig };

export function listGenModels() {
  const specs = JSON.parse(fs.readFileSync(MODELS_FILE, "utf8"));
  return specs.map((m) => {
    const fp = path.join(AI_MODELS_DIR, m.id, m.filename);
    const exists = fs.existsSync(fp);
    const bytes = exists ? fs.statSync(fp).size : 0;
    return {
      ...m,
      localPath: fp.replace(/\\/g, "/"),
      installed: exists && bytes >= Number(m.minBytes || 128),
      bytesOnDisk: bytes
    };
  });
}

export async function downloadGenModel(modelId) {
  const model = listGenModels().find((m) => m.id === modelId);
  if (!model) throw new Error(`Unknown model id: ${modelId}`);
  const destDir = path.join(AI_MODELS_DIR, model.id);
  fs.mkdirSync(destDir, { recursive: true });
  const destPath = path.join(destDir, model.filename);
  const res = await fetch(model.downloadUrl, { redirect: "follow" });
  if (!res.ok) throw new Error(`Download HTTP ${res.status} for ${model.downloadUrl}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
  return { ok: true, modelId: model.id, bytes: buf.length, localPath: destPath.replace(/\\/g, "/") };
}

export function verifyGenModel(modelId) {
  const m = listGenModels().find((x) => x.id === modelId);
  if (!m) throw new Error(`Unknown model id: ${modelId}`);
  if (!m.installed) {
    return { ok: false, installed: false, message: `Model "${m.name}" not yet downloaded to ${m.localPath}` };
  }
  return { ok: true, installed: true, message: `Verified ${m.filename} (${m.bytesOnDisk} bytes).` };
}

export function attachGenSseClient(res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive"
  });
  res.write(`data: ${JSON.stringify({ type: "snapshot", jobs: listGenJobs() })}\n\n`);
  sseClients.add(res);
  res.on("close", () => sseClients.delete(res));
}

function broadcast(job) {
  const data = JSON.stringify({ type: "job", job: sanitizeJob(job) });
  for (const client of sseClients) {
    try { client.write(`data: ${data}\n\n`); } catch {}
  }
}

function sanitizeJob(job) {
  const { _child, ...pub } = job;
  return pub;
}

export function listGenJobs() {
  return Array.from(jobs.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20)
    .map(sanitizeJob);
}

export function getGenJob(jobId) {
  const j = jobs.get(jobId);
  return j ? sanitizeJob(j) : null;
}

function pumpQueue() {
  if (activeJobId || jobQueue.length === 0) return;
  const nextId = jobQueue.shift();
  const job = jobs.get(nextId);
  if (!job || job.status === "cancelled") return pumpQueue();

  activeJobId = nextId;
  job.status = "running";
  job.progress = 5;
  job.message = `Spawning ephemeral worker for ${job.mode}...`;
  broadcast(job);

  const specPath = path.join(job.outDir, "job.json");
  fs.writeFileSync(specPath, JSON.stringify({
    jobId: job.id,
    mode: job.mode,
    modelId: job.modelId,
    modelExists: job.modelExists,
    modelPath: job.modelPath,
    dryRun: job.dryRun,
    params: job.params,
    outDir: job.outDir
  }, null, 2), "utf8");

  const wArgs = [WORKER_SCRIPT, "--job", specPath];
  if (job.dryRun) wArgs.push("--dry-run");
  const child = spawn(process.execPath, wArgs, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  job.pid = child.pid;
  job._child = child;
  broadcast(job);

  let stdoutBuf = "";
  let stderrBuf = "";
  child.stdout.on("data", (chunk) => {
    stdoutBuf += chunk.toString("utf8");
    let nl;
    while ((nl = stdoutBuf.indexOf("\n")) >= 0) {
      const line = stdoutBuf.slice(0, nl).trim();
      stdoutBuf = stdoutBuf.slice(nl + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.type === "progress") {
          job.progress = Number(msg.progress) || job.progress;
          job.message = msg.message || job.message;
          broadcast(job);
        } else if (msg.type === "complete") {
          job.output = msg.output;
        }
      } catch {}
    }
  });
  child.stderr.on("data", (chunk) => { stderrBuf += chunk.toString("utf8"); });

  child.on("close", (code) => {
    job._child = null;
    job.exitCode = code;
    job.vramReleased = true;
    if (job.status === "cancelled") {
      job.message = `Cancelled (PID ${job.pid} stopped, RAM/VRAM freed).`;
    } else if (code === 0) {
      job.status = "completed";
      job.progress = 100;
      job.message = `Completed & worker PID ${job.pid} exited (RAM/VRAM released).`;
    } else {
      job.status = "failed";
      job.error = stderrBuf.trim() || `Worker exited with code ${code}`;
      job.message = job.error;
    }
    activeJobId = null;
    broadcast(job);
    pumpQueue();
  });
}

export function enqueueGenJob({ mode, modelId = "", params = {}, dryRun = false }) {
  const models = listGenModels().filter((m) => m.mode === mode);
  const picked = models.find((m) => m.id === modelId) || models[0] || null;
  const id = `gen_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const outDir = path.join(TEMP_JOBS_DIR, id);
  fs.mkdirSync(outDir, { recursive: true });

  const job = {
    id,
    mode,
    modelId: picked ? picked.id : modelId,
    modelExists: Boolean(picked?.installed),
    modelPath: picked?.localPath || "",
    dryRun: Boolean(dryRun || !picked?.installed),
    params,
    outDir,
    status: "queued",
    progress: 0,
    message: "Queued (max 1 GPU worker active at a time)...",
    pid: null,
    exitCode: null,
    vramReleased: false,
    output: null,
    error: "",
    createdAt: new Date().toISOString(),
    _child: null
  };

  jobs.set(id, job);
  jobQueue.push(id);
  broadcast(job);
  pumpQueue();
  return sanitizeJob(job);
}

export function cancelGenJob(jobId) {
  const job = jobs.get(jobId);
  if (!job) throw new Error(`Job not found: ${jobId}`);
  job.status = "cancelled";
  if (job._child && !job._child.killed) {
    try { job._child.kill(); } catch {}
  }
  job.vramReleased = true;
  broadcast(job);
  return sanitizeJob(job);
}

export async function runModeACompile({ prompt, pluginId, category, customEffectTs, paramOverrides }) {
  const jobId = `modea_${Date.now().toString(36)}`;
  let spec;
  if (customEffectTs && String(customEffectTs).trim()) {
    spec = {
      engine: "Custom User/Edited AssemblyScript",
      pluginId: sanitizePluginId(pluginId || prompt || "custom-fx"),
      name: String(prompt || "AI Custom Shader").slice(0, 36),
      category: String(category || "Stylize"),
      description: "Compiled via Prompt-to-Effect AI Studio Mode A",
      params: Array.isArray(paramOverrides?.schemaParams)
        ? paramOverrides.schemaParams
        : [{ name: "Intensity %", type: "scalar", min: 0, max: 150, default: 75 }, { name: "Mix %", type: "scalar", min: 0, max: 100, default: 100 }],
      effectTs: String(customEffectTs)
    };
  } else {
    spec = await generateShaderSourceFromPrompt(prompt, { pluginId, category });
  }

  const compiled = compileAndVerifyShader({
    jobId,
    pluginId: spec.pluginId,
    name: spec.name,
    category: spec.category,
    description: spec.description,
    params: spec.params,
    effectTs: spec.effectTs,
    paramOverrides: paramOverrides || {}
  });

  return {
    ok: true,
    jobId,
    engine: spec.engine,
    ...compiled
  };
}

export function listSavedCustomPlugins() {
  if (!fs.existsSync(CUSTOM_REGISTRY_PATH)) return [];
  try {
    const arr = JSON.parse(fs.readFileSync(CUSTOM_REGISTRY_PATH, "utf8"));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveCustomShaderPlugin({ pluginId, wasmPath, manifest, effectTs }) {
  const safeId = sanitizePluginId(pluginId || manifest?.id);
  const srcWasm = path.resolve(String(wasmPath || ""));
  if (!srcWasm || !fs.existsSync(srcWasm)) {
    throw new Error("Compiled .wasm file not found. Compile and verify shader first.");
  }
  fs.mkdirSync(DIST_PLUGINS_DIR, { recursive: true });
  const distWasm = path.join(DIST_PLUGINS_DIR, `${safeId}.wasm`);
  fs.copyFileSync(srcWasm, distWasm);

  const savedTs = path.join(CUSTOM_PLUGINS_DIR, `${safeId}.ts`);
  if (effectTs) fs.writeFileSync(savedTs, String(effectTs), "utf8");

  const entry = {
    pluginId: safeId,
    name: String(manifest?.name || safeId),
    category: String(manifest?.category || "Stylize"),
    description: String(manifest?.description || ""),
    params: Array.isArray(manifest?.params) ? manifest.params : [],
    wasmPath: distWasm.replace(/\\/g, "/"),
    wasmBytes: fs.statSync(distWasm).size,
    savedAt: new Date().toISOString()
  };

  const prev = listSavedCustomPlugins().filter((x) => x.pluginId !== safeId);
  prev.unshift(entry);
  fs.writeFileSync(CUSTOM_REGISTRY_PATH, JSON.stringify(prev.slice(0, 50), null, 2), "utf8");

  // Also mirror into Saved Packs (assets/mogrtkit) so editors can discover & reuse quickly
  try {
    fs.mkdirSync(MOGRT_DIR, { recursive: true });
    const packId = `mogrt_ai_${safeId.replace(/[^a-z0-9]+/g, "_")}`;
    fs.writeFileSync(path.join(MOGRT_DIR, `${packId}.json`), JSON.stringify({
      id: packId,
      name: `[AI WASM] ${entry.name}`,
      presetId: "vfx_gradient_glow_custom",
      note: `Custom compiled shader ${safeId} (${entry.wasmBytes} bytes)`,
      pluginId: safeId,
      wasmPath: entry.wasmPath,
      savedAt: entry.savedAt
    }, null, 2), "utf8");
  } catch {}

  return { ok: true, plugin: entry, plugins: listSavedCustomPlugins() };
}

export async function applyCompiledShaderToComp({ pluginId, wasmPath, manifest, paramValues = {} }) {
  const safeId = sanitizePluginId(pluginId || manifest?.id);
  const wasmFile = String(wasmPath || path.join(DIST_PLUGINS_DIR, `${safeId}.wasm`)).replace(/\\/g, "/");
  if (!fs.existsSync(wasmFile)) {
    throw new Error(`Compiled shader .wasm not found: ${wasmFile}`);
  }
  const wasmDir = path.dirname(wasmFile).replace(/\\/g, "/");
  const params = Array.isArray(manifest?.params) ? manifest.params : [];
  const toolJs = `
    var c = activeComp();
    var pMap = getLoadedPluginMap();
    if (!pMap[${JSON.stringify(safeId)}]) {
      try {
        app.run("effect.plugins.load", { folder: ${JSON.stringify(wasmDir)} });
      } catch (eLoad) {}
    }
    var target = targetFootageOrAdjustment(c, ${JSON.stringify(String(manifest?.name || safeId))});
    var fx = target.effect.addProperty(${JSON.stringify(safeId)});
    if (!fx) throw new Error("Failed to add compiled shader effect " + ${JSON.stringify(safeId)} + " from " + ${JSON.stringify(wasmDir)});
    var specs = ${JSON.stringify(params)};
    var vals = ${JSON.stringify(paramValues)};
    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i];
      if (!sp || vals[sp.name] === undefined) continue;
      try { safeSetValue(c, fx.property(i + 1), vals[sp.name]); } catch (ignore) {}
    }
    "Applied verified AI WASM shader " + ${JSON.stringify(safeId)} + " to layer.";
  `;
  const jsx = buildToolJsx(`Apply AI WASM: ${safeId}`, toolJs);
  const res = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: `Apply AI WASM ${safeId}` } }, 25000);
  if (res && (res.error || res.ok === false)) {
    throw new Error(res.error?.message || res.error || "EffectCraft failed to apply custom WASM shader.");
  }
  invalidateStatusCache();
  return { ok: true, message: res?.result || `Applied ${safeId} to active comp.` };
}

export async function importGenJobToComp(jobId, opts = {}) {
  const job = jobs.get(jobId);
  if (!job || job.status !== "completed" || !job.output) {
    throw new Error("Generator job is not completed yet.");
  }
  const out = job.output;
  let undoTitle = `AI Generator Import (${job.mode})`;
  let toolJs = "";

  if (out.mode === "video_vfx") {
    const blend = String(opts.blendMode || out.blendMode || "SCREEN").toUpperCase();
    const imgPath = out.framePaths?.[Math.floor((out.framePaths?.length || 1) / 2)] || out.previewPath;
    undoTitle = `AI VFX Overlay (${blend})`;
    toolJs = `
      var c = activeComp();
      var vfxL = importMediaToComp(c, ${JSON.stringify(imgPath)}, false);
      if (!vfxL) throw new Error("Failed to import AI VFX overlay asset.");
      fitCover(c, vfxL, 0);
      vfxL.name = "AI VFX Overlay (${blend})";
      try {
        vfxL.blendingMode = ${blend === "ADD" ? "BlendingMode.ADD" : "BlendingMode.SCREEN"};
      } catch (ignore) {}
      "Imported AI VFX overlay on pure black BG with ${blend} blend mode.";
    `;
  } else if (out.mode === "image_cutout") {
    const pngPath = out.cutoutPath || out.previewPath;
    undoTitle = "AI Transparent RGBA Cutout Import";
    toolJs = `
      var c = activeComp();
      var cutL = importMediaToComp(c, ${JSON.stringify(pngPath)}, false);
      if (!cutL) throw new Error("Failed to import transparent RGBA PNG cutout.");
      cutL.name = "AI RGBA Cutout Sticker";
      try {
        var fitScale = Math.round((Math.min(c.width, c.height) * 0.42 / Math.max(1, cutL.width || 320)) * 100);
        safeSetValue(c, cutL.transform.scale, [fitScale, fitScale]);
        safeSetValue(c, cutL.transform.position, [c.width * 0.5, c.height * 0.5]);
      } catch (ignore) {}
      "Imported transparent 32-bit RGBA PNG cutout centered at CTI.";
    `;
  } else {
    throw new Error(`Unsupported import mode: ${out.mode}`);
  }

  const jsx = buildToolJsx(undoTitle, toolJs);
  const res = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: undoTitle } }, 25000);
  if (res && (res.error || res.ok === false)) {
    throw new Error(res.error?.message || res.error || "EffectCraft import failed.");
  }
  invalidateStatusCache();
  return { ok: true, message: res?.result || `Imported ${out.mode} asset into EffectCraft.` };
}
