import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { ROOT, readJsonBody, sendJson, execControl, invalidateStatusCache } from "../../gateway/control-queue.mjs";
import { validateReferenceSource, sanitizeBlueprint, VALID_MODES, VALID_DETECTORS } from "./blueprint-schema.mjs";
import { detectCutCapabilities } from "./cut-detector.mjs";
import { probeOllamaVlmStatus, runVlmBlueprintPass } from "./vlm-blueprint.mjs";
import { compileBlueprintArtifacts, buildActiveCompJsx } from "./template-compiler.mjs";

const WORKER_SCRIPT = path.join(import.meta.dirname, "analyzer-worker.mjs");
const TEMP_JOBS_DIR = path.join(ROOT, "temp", "jobs");

const jobs = new Map();
const sseByJob = new Map();

function pushSse(jobId, event, data) {
  const clients = sseByJob.get(jobId);
  if (!clients || clients.size === 0) return;
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    try { res.write(frame); } catch {}
  }
}

function publicJob(j) {
  if (!j) return null;
  const { _child, _jobDir, ...pub } = j;
  return pub;
}

function cleanupJobTempDir(jobDir, keepFrames = false) {
  if (!jobDir || !fs.existsSync(jobDir)) return;
  try {
    if (!keepFrames) {
      fs.rmSync(jobDir, { recursive: true, force: true });
    } else {
      const refFile = path.join(jobDir, "ref.mp4");
      if (fs.existsSync(refFile)) fs.unlinkSync(refFile);
      const pay = path.join(jobDir, "payload.json");
      if (fs.existsSync(pay)) fs.unlinkSync(pay);
    }
  } catch {}
}

export function startAnalysisJob({
  url = "",
  localPath = "",
  mode = "heuristic",
  detector = "auto",
  vlmModel = "qwen3_vl_8b",
  maxDurationSec = 60,
  autoPurgeRef = true,
  dryRun = false,
  mockVlmResponse = null,
  ollamaEndpoint = ""
}) {
  const src = dryRun && !url && !localPath
    ? { kind: "url", url: "https://www.youtube.com/watch?v=dryrun00001", platform: "youtube", title: "Dry-Run Reference Edit" }
    : validateReferenceSource({ url, localPath });

  const safeMode = VALID_MODES.has(mode) ? mode : "heuristic";
  const safeDetector = VALID_DETECTORS.has(detector) ? detector : "auto";
  const id = `l2t_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const jobDir = path.join(TEMP_JOBS_DIR, id);
  fs.mkdirSync(jobDir, { recursive: true });

  const payloadPath = path.join(jobDir, "payload.json");
  fs.writeFileSync(payloadPath, JSON.stringify({
    jobId: id,
    jobDir,
    kind: src.kind,
    url: src.url || "",
    localPath: src.localPath || "",
    platform: src.platform,
    title: src.title,
    mode: safeMode,
    detector: safeDetector,
    maxDurationSec: Math.max(10, Math.min(90, Number(maxDurationSec) || 60)),
    autoPurgeRef: autoPurgeRef !== false,
    dryRun: Boolean(dryRun)
  }), "utf8");

  const job = {
    id,
    status: "running",
    stage: "init",
    percent: 2,
    message: "Spawning ephemeral analyzer worker...",
    mode: safeMode,
    detector: safeDetector,
    vlmModel,
    platform: src.platform,
    dryRun: Boolean(dryRun),
    vramReleased: false,
    exitCode: null,
    refPurged: false,
    vlmNotice: "",
    sanitizedNotes: [],
    blueprint: null,
    createdAt: new Date().toISOString(),
    _child: null,
    _jobDir: jobDir
  };
  jobs.set(id, job);

  const child = spawn(process.execPath, [WORKER_SCRIPT, payloadPath], {
    cwd: ROOT,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });
  job._child = child;

  let stdoutBuf = "";
  let stderrBuf = "";
  let workerResult = null;

  child.stdout.on("data", (chunk) => {
    stdoutBuf += chunk.toString("utf8");
    const lines = stdoutBuf.split(/\r?\n/);
    stdoutBuf = lines.pop() || "";
    for (const ln of lines) {
      if (!ln.trim()) continue;
      try {
        const evt = JSON.parse(ln);
        if (evt.type === "progress") {
          job.stage = evt.stage || job.stage;
          job.percent = Math.min(90, Number(evt.percent) || job.percent);
          job.message = evt.message || job.message;
          pushSse(id, "progress", publicJob(job));
        } else if (evt.type === "done") {
          workerResult = evt;
        } else if (evt.type === "error") {
          job.message = evt.message || "Analyzer worker error.";
        }
      } catch {}
    }
  });

  child.stderr.on("data", (chunk) => { stderrBuf += chunk.toString("utf8"); });

  child.on("close", async (code) => {
    job._child = null;
    job.exitCode = code;
    job.vramReleased = true;

    if (job.status === "cancelled") {
      cleanupJobTempDir(jobDir, false);
      pushSse(id, "cancelled", publicJob(job));
      return;
    }

    if (code !== 0 || !workerResult || !workerResult.blueprint) {
      job.status = "failed";
      job.message = job.message || stderrBuf.slice(0, 260) || `Worker exited with code ${code}`;
      cleanupJobTempDir(jobDir, false);
      pushSse(id, "error", publicJob(job));
      return;
    }

    let bp = workerResult.blueprint;
    job.refPurged = Boolean(workerResult.refPurged);

    if (safeMode === "vlm") {
      job.stage = "vlm";
      job.percent = 92;
      job.message = `Enhancing blueprint with local VLM (${vlmModel})...`;
      pushSse(id, "progress", publicJob(job));
      const vRes = await runVlmBlueprintPass({
        blueprint: bp,
        frameFiles: workerResult.frameFiles || [],
        modelId: vlmModel,
        ollamaEndpoint,
        mockResponse: mockVlmResponse
      });
      bp = vRes.blueprint;
      job.vlmNotice = vRes.notice || "";
      job.sanitizedNotes = vRes.sanitizedNotes || [];
    }

    job.blueprint = bp;
    job.status = "completed";
    job.stage = "done";
    job.percent = 100;
    job.message = job.vlmNotice || workerResult.message || "Blueprint ready.";
    cleanupJobTempDir(jobDir, false);
    pushSse(id, "done", publicJob(job));
  });

  return publicJob(job);
}

export function getAnalysisJob(jobId) {
  return publicJob(jobs.get(jobId));
}

export function cancelAnalysisJob(jobId) {
  const j = jobs.get(jobId);
  if (!j) throw new Error(`Job not found: ${jobId}`);
  j.status = "cancelled";
  j.message = "Analysis cancelled by user.";
  if (j._child && !j._child.killed) {
    try { j._child.kill(); } catch {}
  }
  j.vramReleased = true;
  cleanupJobTempDir(j._jobDir, false);
  return publicJob(j);
}

export async function handleRequest(req, res, subPath, fullUrl) {
  if (req.method === "GET" && subPath === "/capabilities") {
    const [cutCaps, vlm] = await Promise.all([
      Promise.resolve(detectCutCapabilities()),
      probeOllamaVlmStatus(fullUrl.searchParams.get("ollamaUrl") || "")
    ]);
    return sendJson(res, 200, { ok: true, detectors: cutCaps, vlm });
  }

  if (req.method === "GET" && subPath === "/vlm/status") {
    const vlm = await probeOllamaVlmStatus(fullUrl.searchParams.get("ollamaUrl") || "");
    return sendJson(res, 200, vlm);
  }

  if (req.method === "POST" && subPath === "/analyze") {
    const body = await readJsonBody(req);
    try {
      const job = startAnalysisJob({
        url: body.url || "",
        localPath: body.localPath || "",
        mode: body.mode || "heuristic",
        detector: body.detector || "auto",
        vlmModel: body.vlmModel || "qwen3_vl_8b",
        maxDurationSec: body.maxDurationSec || 60,
        autoPurgeRef: body.autoPurgeRef !== false,
        dryRun: Boolean(body.dryRun),
        mockVlmResponse: body.mockVlmResponse ?? null,
        ollamaEndpoint: body.ollamaEndpoint || ""
      });
      return sendJson(res, 200, { ok: true, job });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "GET" && subPath === "/jobs") {
    const list = Array.from(jobs.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20).map(publicJob);
    return sendJson(res, 200, { ok: true, jobs: list });
  }

  const evtMatch = subPath.match(/^\/jobs\/([^/]+)\/events$/);
  if (req.method === "GET" && evtMatch) {
    const jobId = decodeURIComponent(evtMatch[1]);
    const j = jobs.get(jobId);
    if (!j) return sendJson(res, 404, { ok: false, error: "Job not found." });
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    });
    res.write(`event: progress\ndata: ${JSON.stringify(publicJob(j))}\n\n`);
    if (["completed", "failed", "cancelled"].includes(j.status)) {
      res.write(`event: ${j.status === "completed" ? "done" : j.status}\ndata: ${JSON.stringify(publicJob(j))}\n\n`);
      res.end();
      return true;
    }
    if (!sseByJob.has(jobId)) sseByJob.set(jobId, new Set());
    sseByJob.get(jobId).add(res);
    req.on("close", () => {
      const set = sseByJob.get(jobId);
      if (set) {
        set.delete(res);
        if (set.size === 0) sseByJob.delete(jobId);
      }
    });
    return true;
  }

  const cancelMatch = subPath.match(/^\/jobs\/([^/]+)\/cancel$/);
  if (req.method === "POST" && cancelMatch) {
    try {
      return sendJson(res, 200, { ok: true, job: cancelAnalysisJob(decodeURIComponent(cancelMatch[1])) });
    } catch (err) {
      return sendJson(res, 404, { ok: false, error: err.message });
    }
  }

  const jobMatch = subPath.match(/^\/jobs\/([^/]+)$/);
  if (req.method === "GET" && jobMatch) {
    const j = getAnalysisJob(decodeURIComponent(jobMatch[1]));
    if (!j) return sendJson(res, 404, { ok: false, error: "Job not found." });
    return sendJson(res, 200, { ok: true, job: j });
  }

  if (req.method === "POST" && subPath === "/compile") {
    const body = await readJsonBody(req);
    try {
      const out = compileBlueprintArtifacts(body.blueprint, { saveToMogrt: Boolean(body.saveToMogrt) });
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/apply") {
    const body = await readJsonBody(req);
    try {
      const bp = sanitizeBlueprint(body.blueprint);
      const jsx = buildActiveCompJsx(bp, body.includeSfx !== false);
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Link-to-Template Build" } }, 45000);
      if (r && (r.error || r.ok === false)) {
        return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Active comp build failed." });
      }
      invalidateStatusCache();
      return sendJson(res, 200, { ok: true, message: r?.result || `Built '${bp.meta.title}' in active comp.` });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  return false;
}
