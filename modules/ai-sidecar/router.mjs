import { readJsonBody, sendJson } from "../../gateway/control-queue.mjs";
import {
  attachSseClient,
  cancelAiJob,
  detectHardwareAccelerator,
  downloadAiModel,
  enqueueAiJob,
  getJob,
  importAiJobToComp,
  listAiModels,
  listJobs,
  verifyAiModel
} from "./worker-manager.mjs";

export async function handleRequest(req, res, subPath, fullUrl, ctx) {
  if (req.method === "GET" && subPath === "/models") {
    return sendJson(res, 200, {
      ok: true,
      accelerator: detectHardwareAccelerator(),
      helperHost: Boolean(ctx?.capabilities?.supportsHelperHost),
      models: listAiModels()
    });
  }

  if (req.method === "POST" && subPath === "/models/download") {
    const { modelId } = await readJsonBody(req);
    try {
      const dl = await downloadAiModel(String(modelId || ""));
      return sendJson(res, 200, { ...dl, models: listAiModels() });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message, models: listAiModels() });
    }
  }

  if (req.method === "POST" && subPath === "/models/verify") {
    const { modelId } = await readJsonBody(req);
    try {
      const v = verifyAiModel(String(modelId || ""));
      return sendJson(res, 200, v);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "GET" && subPath === "/jobs") {
    const jobId = fullUrl.searchParams.get("id");
    if (jobId) {
      const job = getJob(jobId);
      if (!job) return sendJson(res, 404, { ok: false, error: "Job not found." });
      return sendJson(res, 200, { ok: true, job });
    }
    return sendJson(res, 200, { ok: true, jobs: listJobs() });
  }

  if (req.method === "GET" && subPath === "/jobs/stream") {
    attachSseClient(res);
    return true;
  }

  if (req.method === "POST" && subPath === "/jobs/start") {
    const body = await readJsonBody(req);
    const pipeline = String(body.pipeline || "");
    if (!["whisper", "depth", "matting", "stems", "rife", "light_relight", "clean_plate", "upscale_4k"].includes(pipeline)) {
      return sendJson(res, 400, { ok: false, error: "Invalid AI pipeline." });
    }
    const job = enqueueAiJob({
      pipeline,
      params: body.params || {},
      dryRun: Boolean(body.dryRun),
      capabilities: ctx?.capabilities || null
    });
    return sendJson(res, 200, { ok: true, job });
  }

  if (req.method === "POST" && subPath === "/jobs/cancel") {
    const { jobId } = await readJsonBody(req);
    try {
      const job = cancelAiJob(String(jobId || ""));
      return sendJson(res, 200, { ok: true, job });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/jobs/import") {
    const { jobId, action } = await readJsonBody(req);
    try {
      const out = await importAiJobToComp(String(jobId || ""), String(action || ""));
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  return false;
}
