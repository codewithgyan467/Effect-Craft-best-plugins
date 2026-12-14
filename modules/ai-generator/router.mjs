import fs from "node:fs";
import path from "node:path";
import { readJsonBody, sendJson } from "../../gateway/control-queue.mjs";
import {
  applyCompiledShaderToComp,
  attachGenSseClient,
  cancelGenJob,
  downloadGenModel,
  enqueueGenJob,
  getGenJob,
  importGenJobToComp,
  listGenJobs,
  listGenModels,
  listSavedCustomPlugins,
  readGeneratorConfig,
  runModeACompile,
  saveCustomShaderPlugin,
  saveGeneratorConfig,
  verifyGenModel
} from "./worker-manager.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const TEMP_JOBS_DIR = path.resolve(ROOT, "temp", "jobs");

export async function handleRequest(req, res, subPath, fullUrl) {
  if (req.method === "GET" && subPath === "/status") {
    return sendJson(res, 200, {
      ok: true,
      config: readGeneratorConfig(),
      models: listGenModels(),
      customPlugins: listSavedCustomPlugins(),
      jobs: listGenJobs()
    });
  }

  if (req.method === "POST" && subPath === "/config") {
    const body = await readJsonBody(req);
    const saved = saveGeneratorConfig(body);
    return sendJson(res, 200, { ok: true, config: saved });
  }

  if (req.method === "POST" && subPath === "/models/download") {
    const { modelId } = await readJsonBody(req);
    try {
      const dl = await downloadGenModel(String(modelId || ""));
      return sendJson(res, 200, { ...dl, models: listGenModels() });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message, models: listGenModels() });
    }
  }

  if (req.method === "POST" && subPath === "/models/verify") {
    const { modelId } = await readJsonBody(req);
    try {
      return sendJson(res, 200, verifyGenModel(String(modelId || "")));
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/shader/compile") {
    const body = await readJsonBody(req);
    try {
      const out = await runModeACompile({
        prompt: String(body.prompt || ""),
        pluginId: String(body.pluginId || ""),
        category: String(body.category || "Stylize"),
        customEffectTs: body.customEffectTs ? String(body.customEffectTs) : "",
        paramOverrides: body.paramOverrides || {}
      });
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/shader/save") {
    const body = await readJsonBody(req);
    try {
      const saved = saveCustomShaderPlugin({
        pluginId: body.pluginId,
        wasmPath: body.wasmPath,
        manifest: body.manifest,
        effectTs: body.effectTs
      });
      return sendJson(res, 200, saved);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/shader/apply") {
    const body = await readJsonBody(req);
    try {
      const applied = await applyCompiledShaderToComp({
        pluginId: body.pluginId,
        wasmPath: body.wasmPath,
        manifest: body.manifest,
        paramValues: body.paramValues || {}
      });
      return sendJson(res, 200, applied);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "GET" && subPath === "/custom-plugins") {
    return sendJson(res, 200, { ok: true, plugins: listSavedCustomPlugins() });
  }

  if (req.method === "GET" && subPath === "/jobs") {
    const id = fullUrl.searchParams.get("id");
    if (id) {
      const job = getGenJob(id);
      return job ? sendJson(res, 200, { ok: true, job }) : sendJson(res, 404, { ok: false, error: "Job not found." });
    }
    return sendJson(res, 200, { ok: true, jobs: listGenJobs() });
  }

  if (req.method === "GET" && subPath === "/jobs/stream") {
    attachGenSseClient(res);
    return true;
  }

  if (req.method === "POST" && subPath === "/jobs/start") {
    const body = await readJsonBody(req);
    const mode = String(body.mode || "");
    if (!["video_vfx", "image_cutout"].includes(mode)) {
      return sendJson(res, 400, { ok: false, error: "Invalid generator mode (use video_vfx or image_cutout)." });
    }
    const job = enqueueGenJob({
      mode,
      modelId: String(body.modelId || ""),
      params: body.params || {},
      dryRun: Boolean(body.dryRun)
    });
    return sendJson(res, 200, { ok: true, job });
  }

  if (req.method === "POST" && subPath === "/jobs/cancel") {
    const { jobId } = await readJsonBody(req);
    try {
      return sendJson(res, 200, { ok: true, job: cancelGenJob(String(jobId || "")) });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/jobs/import") {
    const body = await readJsonBody(req);
    try {
      const out = await importGenJobToComp(String(body.jobId || ""), { blendMode: body.blendMode });
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "GET" && subPath === "/jobs/preview") {
    const jobId = String(fullUrl.searchParams.get("id") || "").replace(/[^a-zA-Z0-9_-]/g, "");
    const job = getGenJob(jobId);
    const fp = job?.output?.previewPath ? path.resolve(job.output.previewPath) : "";
    if (!fp || !fp.startsWith(TEMP_JOBS_DIR + path.sep) || !fs.existsSync(fp)) {
      res.writeHead(404);
      res.end("Preview not ready");
      return true;
    }
    res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" });
    fs.createReadStream(fp).pipe(res);
    return true;
  }

  return false;
}
