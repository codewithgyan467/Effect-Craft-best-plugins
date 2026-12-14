import fs from "node:fs";
import path from "node:path";
import { ROOT, execControl, buildToolJsx, invalidateStatusCache, readJsonBody, sendJson } from "../../gateway/control-queue.mjs";
import { validateDagGraph, exportEcpackBundle, importEcpackBundle } from "./ecpack.mjs";
import { compileEcprojScene } from "./ecproj-compiler.mjs";

const ABI1_MANIFESTS = path.join(ROOT, "src", "wasm", "effects");
const ABI2_MANIFESTS = path.join(ROOT, "modules", "wasm-abi2", "src");
const MOGRT_DIR = path.join(ROOT, "assets", "mogrtkit");

function listAllWasmShaders(supportsAbi2 = false) {
  const out = [];
  function readDir(dir, apiVer) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir).sort()) {
      if (!ent.endsWith(".manifest.json")) continue;
      try {
        const m = JSON.parse(fs.readFileSync(path.join(dir, ent), "utf8"));
        out.push({
          id: m.id,
          name: m.name,
          category: m.category,
          api: apiVer,
          disabled: apiVer === 2 && !supportsAbi2,
          params: m.params || []
        });
      } catch {}
    }
  }
  readDir(ABI1_MANIFESTS, 1);
  readDir(ABI2_MANIFESTS, 2);
  return out;
}

export async function handleRequest(req, res, subPath, fullUrl, ctx) {
  if (req.method === "GET" && subPath === "/shaders") {
    return sendJson(res, 200, {
      ok: true,
      shaders: listAllWasmShaders(Boolean(ctx?.capabilities?.supportsAbi2))
    });
  }

  if (req.method === "POST" && subPath === "/validate") {
    const graph = await readJsonBody(req);
    try {
      const check = validateDagGraph(graph);
      return sendJson(res, 200, check);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/apply") {
    const body = await readJsonBody(req);
    const graph = body.graph || body;
    let check;
    try {
      check = validateDagGraph(graph);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }

    const nodeMap = new Map((graph.nodes || []).map((n) => [n.id, n]));
    const macros = Array.isArray(graph.macros) ? graph.macros : [];
    const shaderNodes = [];

    for (const id of check.topoOrder) {
      const n = nodeMap.get(id);
      if (!n || n.kind !== "shader" || !n.pluginId) continue;
      const paramOverrides = { ...(n.paramValues || {}) };
      for (const m of macros) {
        if (m.nodeId === n.id && Number.isFinite(Number(m.value))) {
          paramOverrides[String(m.paramIdx)] = Number(m.value);
        }
      }
      shaderNodes.push({
        pluginId: String(n.pluginId),
        label: n.label || n.pluginId,
        paramValues: paramOverrides,
        audioReactive: Boolean(n.audioReactive)
      });
    }

    if (shaderNodes.length === 0) {
      return sendJson(res, 400, { ok: false, error: "Graph contains zero shader nodes to apply." });
    }

    const blendNode = (graph.nodes || []).find((n) => n.kind === "blend") || null;
    const blendName = String(blendNode?.mode || "Normal");
    const jsx = buildToolJsx(
      "Node Graph: Apply FX Chain",
      `
      var c = activeComp();
      var target = targetFootageOrAdjustment(c, "Node Graph FX");
      tryAutoLoadPlugins();
      var chain = ${JSON.stringify(shaderNodes)};
      var applied = 0;
      for (var i = 0; i < chain.length; i++) {
        var step = chain[i];
        if (!hasPluginLoaded(step.pluginId)) {
          try { app.run("effect.plugins.load", { folder: DEFAULT_PLUGINS_HINT }); } catch (e) {}
        }
        var fx = target.effect.addProperty(step.pluginId);
        if (!fx) continue;
        var pv = step.paramValues || {};
        for (var pk in pv) {
          if (pv.hasOwnProperty(pk)) {
            var pIdx = Number(pk) + 1;
            try {
              if (fx.property(pIdx)) safeSetValue(c, fx.property(pIdx), Number(pv[pk]));
            } catch (e2) {}
          }
        }
        if (step.audioReactive && fx.property(1) && fx.property(1).canSetExpression) {
          try {
            fx.property(1).expression = "var amp=0; try{ amp=thisComp.layer('Audio Amplitude').effect('Both Channels')(1); }catch(e){ amp=Math.abs(Math.sin(time*10))*25; } value + amp;";
          } catch (e3) {}
        }
        applied++;
      }
      var bm = ${JSON.stringify(blendName)};
      try {
        if (bm === "Screen") target.blendingMode = BlendingMode.SCREEN;
        else if (bm === "Add") target.blendingMode = BlendingMode.ADD;
        else if (bm === "Multiply") target.blendingMode = BlendingMode.MULTIPLY;
        else if (bm === "Overlay") target.blendingMode = BlendingMode.OVERLAY;
      } catch (eBm) {}
      "Applied " + applied + " chained WASM shader(s) cleanly in 1 undo group.";
      `
    );

    try {
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "NodeGraphApply" } }, 30000);
      if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error });
      invalidateStatusCache();
      return sendJson(res, 200, { ok: true, message: r?.result || `Applied ${shaderNodes.length} chained shader(s).` });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/ecpack/export") {
    const body = await readJsonBody(req, 10 * 1024 * 1024);
    try {
      const frag = body.includeEcprojFragment
        ? compileEcprojScene({ name: body.name || "Pack Scene Fragment", syntheticCaptionCount: 6, brandKit: body.brandKit || null, writeFile: false }).doc
        : null;
      const out = exportEcpackBundle({
        name: body.name || "Node Chain Pack",
        author: body.author || "EffectCraft Creator",
        description: body.description || "",
        graph: body.graph,
        brandKit: body.brandKit || null,
        sfxFiles: Array.isArray(body.sfxFiles) ? body.sfxFiles : [],
        previewPngBase64: body.previewPngBase64 || "",
        ecprojFragment: frag
      });
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/ecpack/import") {
    const body = await readJsonBody(req, 26 * 1024 * 1024);
    try {
      const b64 = String(body.base64 || "").replace(/^data:[^;]+;base64,/, "");
      if (!b64) return sendJson(res, 400, { ok: false, error: "Empty .ecpack payload." });
      const parsed = importEcpackBundle(Buffer.from(b64, "base64"));

      fs.mkdirSync(MOGRT_DIR, { recursive: true });
      const saveRecord = {
        id: `ecpack_${parsed.manifest.id}`,
        name: `[ecpack] ${parsed.manifest.name}`,
        presetId: "ecpack_bundle",
        desc: parsed.manifest.description || `Imported .ecpack (${parsed.dag.nodeCount} nodes)`,
        vars: { graph: parsed.graph, brandKit: parsed.brandKit },
        updatedAt: new Date().toISOString()
      };
      fs.writeFileSync(path.join(MOGRT_DIR, `${saveRecord.id}.json`), JSON.stringify(saveRecord, null, 2), "utf8");
      return sendJson(res, 200, parsed);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === "POST" && subPath === "/compile-ecproj") {
    const body = await readJsonBody(req, 5 * 1024 * 1024);
    try {
      const resCompile = compileEcprojScene({
        name: body.name || "Studio Compiled Scene",
        width: Number(body.width) || 1080,
        height: Number(body.height) || 1920,
        fps: Number(body.fps) || 30,
        brandKit: body.brandKit || null,
        cues: Array.isArray(body.cues) ? body.cues : null,
        syntheticCaptionCount: Number(body.syntheticCaptionCount || 220),
        writeFile: true
      });
      return sendJson(res, 200, resCompile);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  return false;
}
