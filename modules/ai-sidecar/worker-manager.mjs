import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { ROOT, TEMP_JOBS_DIR, execControl, buildToolJsx, invalidateStatusCache } from "../../gateway/control-queue.mjs";

const MODELS_MANIFEST = path.join(import.meta.dirname, "models.json");
const MODELS_DIR = path.join(ROOT, "assets", "ai-models");
const WORKER_ENTRY = path.join(import.meta.dirname, "worker-process.mjs");

fs.mkdirSync(MODELS_DIR, { recursive: true });
fs.mkdirSync(TEMP_JOBS_DIR, { recursive: true });

const jobs = new Map();
const jobQueue = [];
let activeJobId = null;
const sseClients = new Set();

export function detectHardwareAccelerator() {
  if (process.platform === "win32") return "DirectML / CPU (Windows)";
  if (process.platform === "darwin") return "CoreML / Metal (macOS)";
  return "CPU / ONNX Runtime (Linux)";
}

export function listAiModels() {
  const list = JSON.parse(fs.readFileSync(MODELS_MANIFEST, "utf8"));
  return list.map((m) => {
    const modelFile = path.join(MODELS_DIR, m.id, m.filename);
    const installed = fs.existsSync(modelFile);
    const bytes = installed ? fs.statSync(modelFile).size : 0;
    return {
      ...m,
      localPath: modelFile.replace(/\\/g, "/"),
      installed,
      bytesOnDisk: bytes,
      accelerator: detectHardwareAccelerator()
    };
  });
}

export async function downloadAiModel(modelId) {
  const models = JSON.parse(fs.readFileSync(MODELS_MANIFEST, "utf8"));
  const m = models.find((x) => x.id === modelId);
  if (!m) throw new Error(`Unknown AI model: ${modelId}`);
  const destDir = path.join(MODELS_DIR, m.id);
  fs.mkdirSync(destDir, { recursive: true });
  const destFile = path.join(destDir, m.filename);

  const res = await fetch(m.downloadUrl, {
    headers: { "User-Agent": "EffectCraftStudioSuite/2.0" },
    redirect: "follow"
  });
  if (!res.ok) {
    throw new Error(`Model download failed (HTTP ${res.status}). You can place "${m.filename}" manually in assets/ai-models/${m.id}/`);
  }
  const tmpFile = `${destFile}.download`;
  const writer = fs.createWriteStream(tmpFile);
  let received = 0;
  try {
    for await (const chunk of res.body) {
      writer.write(chunk);
      received += chunk.length;
    }
    await new Promise((resolve, reject) => {
      writer.on("finish", resolve);
      writer.on("error", reject);
      writer.end();
    });
    fs.renameSync(tmpFile, destFile);
  } catch (err) {
    writer.destroy();
    try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch {}
    throw err;
  }
  return { ok: true, modelId: m.id, localPath: destFile.replace(/\\/g, "/"), bytes: received };
}

export function verifyAiModel(modelId) {
  const models = JSON.parse(fs.readFileSync(MODELS_MANIFEST, "utf8"));
  const m = models.find((x) => x.id === modelId);
  if (!m) throw new Error(`Unknown AI model: ${modelId}`);
  const target = path.join(MODELS_DIR, m.id, m.filename);
  if (!fs.existsSync(target)) {
    return { ok: false, installed: false, message: `Not downloaded yet (place at assets/ai-models/${m.id}/${m.filename}).` };
  }
  const st = fs.statSync(target);
  const hash = crypto.createHash("sha256");
  const fd = fs.openSync(target, "r");
  const buf = Buffer.alloc(Math.min(st.size, 65536));
  fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);
  hash.update(buf);
  const validSize = st.size >= (m.minBytes || 1024);
  return {
    ok: validSize,
    installed: true,
    bytes: st.size,
    headSha256: hash.digest("hex").slice(0, 16),
    message: validSize ? `Verified ${m.filename} (${Math.round(st.size / 1024)} KB)` : `File looks incomplete (${st.size} bytes).`
  };
}

function broadcastJobEvent(job) {
  const payload = `data: ${JSON.stringify({
    id: job.id,
    pipeline: job.pipeline,
    status: job.status,
    progress: job.progress,
    message: job.message,
    pid: job.pid,
    exitCode: job.exitCode,
    vramReleased: job.vramReleased,
    output: job.output,
    error: job.error
  })}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}

export function attachSseClient(res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive"
  });
  res.write(`data: ${JSON.stringify({ type: "hello", jobs: listJobs() })}\n\n`);
  sseClients.add(res);
  res.on("close", () => sseClients.delete(res));
}

function startNextQueuedJob() {
  if (activeJobId || jobQueue.length === 0) return;
  const nextId = jobQueue.shift();
  const job = jobs.get(nextId);
  if (!job || job.status === "cancelled") {
    return startNextQueuedJob();
  }

  activeJobId = nextId;
  job.status = "running";
  job.progress = 5;
  job.message = "Launching isolated child worker...";
  broadcastJobEvent(job);

  const specPath = path.join(job.outDir, "job-spec.json");
  fs.writeFileSync(specPath, JSON.stringify({
    jobId: job.id,
    pipeline: job.pipeline,
    dryRun: job.dryRun,
    outDir: job.outDir,
    params: job.params,
    modelExists: job.modelExists,
    modelPath: job.modelPath,
    accelerator: detectHardwareAccelerator()
  }, null, 2), "utf8");

  const args = [WORKER_ENTRY, "--job", specPath];
  if (job.dryRun) args.push("--dry-run");

  const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  job.pid = child.pid;
  job._child = child;
  broadcastJobEvent(job);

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
          broadcastJobEvent(job);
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
      job.message = `Cancelled cleanly (PID ${job.pid} terminated, VRAM freed).`;
    } else if (code === 0) {
      job.status = "completed";
      job.progress = 100;
      job.message = `Completed & worker PID ${job.pid} exited cleanly (VRAM/RAM freed).`;
    } else {
      job.status = "failed";
      job.error = stderrBuf.trim() || `Worker exited with code ${code}`;
      job.message = job.error;
    }
    activeJobId = null;
    broadcastJobEvent(job);
    startNextQueuedJob();
  });
}

export function enqueueAiJob({ pipeline, params = {}, dryRun = false, capabilities = null }) {
  const models = listAiModels();
  const modelInfo = models.find((m) => m.pipeline === pipeline) || null;
  const id = `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const outDir = path.join(TEMP_JOBS_DIR, id);
  fs.mkdirSync(outDir, { recursive: true });

  const job = {
    id,
    pipeline,
    params,
    dryRun: Boolean(dryRun || !modelInfo?.installed),
    modelExists: Boolean(modelInfo?.installed),
    modelPath: modelInfo?.localPath || "",
    helperHostUsed: Boolean(capabilities?.supportsHelperHost),
    outDir,
    status: "queued",
    progress: 0,
    message: "Queued in AI Sidecar (max 1 GPU job at a time)...",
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
  broadcastJobEvent(job);
  startNextQueuedJob();
  return sanitizeJob(job);
}

export function cancelAiJob(jobId) {
  const job = jobs.get(jobId);
  if (!job) throw new Error(`Job not found: ${jobId}`);
  job.status = "cancelled";
  if (job._child && !job._child.killed) {
    try { job._child.kill(); } catch {}
  }
  job.vramReleased = true;
  broadcastJobEvent(job);
  return sanitizeJob(job);
}

function sanitizeJob(job) {
  const { _child, ...pub } = job;
  return pub;
}

export function listJobs() {
  return Array.from(jobs.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20)
    .map(sanitizeJob);
}

export function getJob(jobId) {
  const j = jobs.get(jobId);
  return j ? sanitizeJob(j) : null;
}

/**
 * Imports completed AI job artifacts into EffectCraft strictly through
 * gateway/control-queue.mjs inside one atomic undo group.
 */
export async function importAiJobToComp(jobId, actionOverride = "") {
  const job = jobs.get(jobId);
  if (!job || job.status !== "completed" || !job.output) {
    throw new Error("AI job is not completed yet.");
  }
  const out = job.output;
  let toolJs = "";
  let undoTitle = `AI Studio: ${job.pipeline}`;

  if (job.pipeline === "whisper") {
    undoTitle = "AI Whisper Captions & Silence Cut";
    const cues = out.cues || [];
    const style = job.params?.captionStyle || "Hormozi Highlight";
    toolJs = `
      var c = activeComp();
      var baseT = Number(c.time) || 0;
      var cues = ${JSON.stringify(cues)};
      var created = buildCaptionSequence(c, cues, { style: ${JSON.stringify(style)}, scale: 108, posY: 64, textColor: "#FFFFFF", accColor: "#FACC15", upper: true });
      "Imported " + created.length + " Whisper synced caption layer(s).";
    `;
  } else if (job.pipeline === "depth") {
    const mode = actionOverride || out.presetAction || "rack_focus";
    undoTitle = `AI Depth: ${mode}`;
    const depthPath = out.depthMapPath;
    if (mode === "text_behind") {
      toolJs = `
        var c = activeComp();
        var depthL = importMediaToComp(c, ${JSON.stringify(depthPath)}, false);
        if (!depthL) throw new Error("Failed to import AI depth map.");
        fitCover(c, depthL, 0);
        depthL.name = "AI Depth Matte";
        var txt = addTextLayer(c, { text: "BEHIND SUBJECT", name: "AI Depth Title", position: [c.width * 0.5, c.height * 0.45], size: Math.round(unitSize(c) * 0.11), fill: "#FFFFFF", justify: "center" });
        if (txt && depthL) {
          txt.moveAfter(depthL);
        }
        "Built 3D Text-Behind-Anything depth stack.";
      `;
    } else if (mode === "depth_fog") {
      toolJs = `
        var c = activeComp();
        var depthL = importMediaToComp(c, ${JSON.stringify(depthPath)}, false);
        if (!depthL) throw new Error("Failed to import AI depth map.");
        fitCover(c, depthL, 0);
        depthL.name = "Volumetric Depth Fog";
        try { depthL.blendingMode = BlendingMode.SCREEN; } catch (ignore) {}
        try { safeSetValue(c, depthL.transform.opacity, 42); } catch (ignore) {}
        "Added Volumetric Depth Fog pass from AI Depth map.";
      `;
    } else {
      toolJs = `
        var c = activeComp();
        var depthL = importMediaToComp(c, ${JSON.stringify(depthPath)}, false);
        if (!depthL) throw new Error("Failed to import AI depth map.");
        fitCover(c, depthL, 0);
        depthL.name = "AI Depth Reference (Hidden Guide)";
        try { depthL.enabled = false; } catch (ignore) {}
        var target = targetFootageOrAdjustment(c, "AI Rack Focus");
        ensureWasmPlugin("ecfx.lens-bokeh");
        var fx = target.effect.addProperty("ecfx.lens-bokeh");
        safeSetValue(c, fx.property(1), 22);
        "Built Post-Production Rack Focus rig with imported AI Depth pass.";
      `;
    }
  } else if (job.pipeline === "matting") {
    undoTitle = "AI Hair-Level Video Matting";
    toolJs = `
      var c = activeComp();
      var matteL = importMediaToComp(c, ${JSON.stringify(out.mattePath)}, false);
      if (!matteL) throw new Error("Failed to import AI alpha matte.");
      fitCover(c, matteL, 0);
      matteL.name = "AI Hair Alpha Matte";
      var target = targetFootageOrAdjustment(c, "AI Matte Subject");
      ensureWasmPlugin("ecfx.matte-defringe");
      target.effect.addProperty("ecfx.matte-defringe");
      ensureWasmPlugin("ecfx.spill-lightwrap");
      target.effect.addProperty("ecfx.spill-lightwrap");
      "Imported AI Alpha Matte + paired Matte De-Fringe & Spill Light-Wrap.";
    `;
  } else if (job.pipeline === "stems") {
    undoTitle = "AI Drum Stem + Beat Markers";
    const beats = out.beats || [];
    toolJs = `
      var c = activeComp();
      STUDIO_TOOLS.applyMarkers(${JSON.stringify(beats)}, true, ${JSON.stringify(out.drumsPath)}, -4);
      "Imported AI Drums Stem (" + ${beats.length} + " drum-locked beat markers).";
    `;
  } else if (job.pipeline === "rife") {
    undoTitle = "AI RIFE Optical-Flow Slow-Mo";
    toolJs = `
      var c = activeComp();
      var imp = importMediaToComp(c, ${JSON.stringify(out.interpolatedPath)}, false);
      if (!imp) throw new Error("Failed to import RIFE slow-mo asset.");
      fitCover(c, imp, 0);
      imp.name = "AI RIFE ${out.factor}x Slow-Mo";
      try { imp.stretch = ${Math.round(100 * (out.factor || 2))}; } catch (ignore) {}
      "Imported AI RIFE ${out.factor}x interpolated clip into active comp.";
    `;
  } else if (job.pipeline === "light_relight") {
    undoTitle = "AI Light-A-Video Relight";
    const opVal = Math.max(15, Math.min(100, Number(out.intensityPct || 75)));
    toolJs = `
      var c = activeComp();
      var imp = importMediaToComp(c, ${JSON.stringify(out.relitPath)}, false);
      if (!imp) throw new Error("Failed to import AI relighting pass.");
      fitCover(c, imp, 0);
      imp.name = "AI Relight (" + ${JSON.stringify(out.lightDir || "Left Key")} + ")";
      try { imp.blendingMode = BlendingMode.SCREEN; } catch (ignore) {}
      try { safeSetValue(c, imp.transform.opacity, ${opVal}); } catch (ignore) {}
      "Imported Light-A-Video temporal relight pass into active comp.";
    `;
  } else if (job.pipeline === "clean_plate") {
    undoTitle = "AI ProPainter Clean-Plate Eraser";
    toolJs = `
      var c = activeComp();
      var imp = importMediaToComp(c, ${JSON.stringify(out.cleanPlatePath)}, false);
      if (!imp) throw new Error("Failed to import ProPainter clean-plate pass.");
      fitCover(c, imp, 0);
      imp.name = "AI ProPainter Clean Plate (" + ${JSON.stringify(out.targetObject || "Erased Rig")} + ")";
      "Imported ProPainter temporal clean-plate fill into active comp.";
    `;
  } else if (job.pipeline === "upscale_4k") {
    undoTitle = "AI SeedVR2 4K Upscaler";
    toolJs = `
      var c = activeComp();
      var imp = importMediaToComp(c, ${JSON.stringify(out.upscaledPath)}, false);
      if (!imp) throw new Error("Failed to import SeedVR2 4K upscaled pass.");
      fitCover(c, imp, 0);
      imp.name = "AI SeedVR2 " + ${Number(out.targetHeight || 1080) >= 2160 ? "'4K'" : "'2K'"} + " Restored Pass";
      "Imported SeedVR2 restored upscale pass (" + ${Number(out.targetWidth || 1920)} + "x" + ${Number(out.targetHeight || 1080)} + ") into active comp.";
    `;
  } else {
    throw new Error(`Unsupported pipeline import: ${job.pipeline}`);
  }

  const jsx = buildToolJsx(undoTitle, toolJs);
  const res = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: undoTitle } }, 30000);
  if (res && (res.error || res.ok === false)) {
    throw new Error(res.error?.message || res.error || "EffectCraft import failed.");
  }
  invalidateStatusCache();
  return { ok: true, message: res?.result || `Imported ${job.pipeline} output into EffectCraft.` };
}
