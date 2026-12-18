import { execControl, invalidateStatusCache, readJsonBody, sendJson } from "../../gateway/control-queue.mjs";
import {
  TOOL_REGISTRY,
  readDirectorConfig,
  saveDirectorConfig,
  generatePlan,
  validatePlan,
  executeDirectorStep,
  runNativeMcpJsonRpc
} from "./tools.mjs";

let lastUndoStepsCount = 0;
const auditLog = [];

function recordAudit(entry) {
  auditLog.unshift({ ...entry, ts: new Date().toISOString() });
  if (auditLog.length > 40) auditLog.length = 40;
}

export async function handleRequest(req, res, subPath, fullUrl, ctx) {
  if (req.method === "GET" && subPath === "/tools") {
    const toolList = Object.entries(TOOL_REGISTRY).map(([name, spec]) => ({
      name,
      description: spec.description,
      annotations: spec.annotations,
      params: spec.params
    }));
    return sendJson(res, 200, {
      ok: true,
      supportsMcp: Boolean(ctx?.capabilities?.supportsMcp),
      tools: toolList,
      config: (() => {
        const c = readDirectorConfig();
        return { provider: c.provider, endpointUrl: c.endpointUrl, model: c.model, hasApiKey: c.hasApiKey };
      })(),
      auditLog
    });
  }

  if (req.method === "POST" && subPath === "/settings") {
    const body = await readJsonBody(req);
    const saved = saveDirectorConfig(body);
    return sendJson(res, 200, { ok: true, config: saved });
  }

  if (req.method === "POST" && subPath === "/plan") {
    const { prompt } = await readJsonBody(req);
    if (!prompt || !String(prompt).trim()) {
      return sendJson(res, 400, { ok: false, error: "Enter an editing goal for the Co-Director." });
    }
    const plan = await generatePlan(String(prompt));
    return sendJson(res, plan.ok ? 200 : 400, plan);
  }

  if (req.method === "POST" && subPath === "/execute") {
    const body = await readJsonBody(req);
    const val = validatePlan(body.steps || []);
    if (!val.ok) return sendJson(res, 400, val);

    const results = [];
    let undoCounter = 0;
    for (const s of val.steps) {
      try {
        const out = await executeDirectorStep(s, ctx?.capabilities || null);
        if (out.mutatedComp) undoCounter++;
        results.push({ tool: s.tool, ok: out.ok, message: out.message, clientAction: out.clientAction || null, brandKit: out.brandKit || null, data: out.data || null });
        recordAudit({ tool: s.tool, args: s.args, ok: out.ok, message: out.message });
      } catch (err) {
        results.push({ tool: s.tool, ok: false, error: err.message });
        recordAudit({ tool: s.tool, args: s.args, ok: false, message: err.message });
      }
    }
    lastUndoStepsCount = undoCounter;
    return sendJson(res, 200, {
      ok: true,
      executed: results.length,
      mutatedSteps: undoCounter,
      results,
      auditLog
    });
  }

  if (req.method === "POST" && subPath === "/undo-last") {
    const stepsToUndo = Math.max(1, lastUndoStepsCount);
    try {
      for (let i = 0; i < stepsToUndo; i++) {
        await execControl("engine.execute", { command: "edit.undo", params: {} });
      }
      lastUndoStepsCount = 0;
      invalidateStatusCache();
      recordAudit({ tool: "edit.undo", args: { count: stepsToUndo }, ok: true, message: `Undid ${stepsToUndo} Director step(s).` });
      return sendJson(res, 200, { ok: true, message: `Undid last ${stepsToUndo} Co-Director step(s).`, auditLog });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/mcp-demo-list") {
    const out = await runNativeMcpJsonRpc({ method: "tools/list", demoMode: true });
    return sendJson(res, out.ok ? 200 : 400, out);
  }

  return false;
}
