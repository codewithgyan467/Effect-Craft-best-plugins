import { readJsonBody, sendJson } from "../../gateway/control-queue.mjs";
import {
  DOWNLOADS_DIR,
  BIN_DIR,
  detectDownloaderBinaries,
  installDownloaderBinary,
  enqueueDownloadJob,
  cancelDownloadJob,
  getJob,
  listJobs,
  listHistory,
  importDownloadedFileToComp
} from "./downloader.mjs";

export async function handleRequest(req, res, subPath) {
  if (req.method === "GET" && subPath === "/status") {
    return sendJson(res, 200, {
      ok: true,
      downloadsDir: DOWNLOADS_DIR.replace(/\\/g, "/"),
      binDir: BIN_DIR.replace(/\\/g, "/"),
      binaries: detectDownloaderBinaries(),
      jobs: listJobs(),
      history: listHistory()
    });
  }

  if (req.method === "POST" && subPath === "/install-binary") {
    const { toolId } = await readJsonBody(req);
    try {
      const out = await installDownloaderBinary(String(toolId || ""));
      return sendJson(res, 200, { ...out, binaries: detectDownloaderBinaries() });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/start") {
    const body = await readJsonBody(req);
    try {
      const job = enqueueDownloadJob({
        url: body.url,
        engine: body.engine || "auto",
        format: body.format || "best_mp4",
        startTime: body.startTime || "",
        endTime: body.endTime || "",
        cookieSource: body.cookieSource || "none",
        cookieFile: body.cookieFile || "",
        dryRun: Boolean(body.dryRun)
      });
      return sendJson(res, 200, { ok: true, job });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "GET" && subPath === "/jobs") {
    return sendJson(res, 200, { ok: true, jobs: listJobs(), history: listHistory() });
  }

  if (req.method === "POST" && subPath === "/cancel") {
    const { jobId } = await readJsonBody(req);
    try {
      const job = cancelDownloadJob(String(jobId || ""));
      return sendJson(res, 200, { ok: true, job });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "GET" && subPath === "/job") {
    const urlObj = new URL(req.url || "/", "http://127.0.0.1");
    const j = getJob(urlObj.searchParams.get("id") || "");
    if (!j) return sendJson(res, 404, { ok: false, error: "Job not found." });
    return sendJson(res, 200, { ok: true, job: j });
  }

  if (req.method === "POST" && subPath === "/import") {
    const { filePath } = await readJsonBody(req);
    try {
      const out = await importDownloadedFileToComp(String(filePath || ""));
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  return false;
}
