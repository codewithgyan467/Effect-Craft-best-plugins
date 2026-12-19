import fs from "node:fs";
import path from "node:path";
import { loadCatalogReferenceSets, sanitizeBlueprint, VALID_LAYOUTS } from "./blueprint-schema.mjs";

const MODELS_PATH = path.join(import.meta.dirname, "models.json");
const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";

export function listVlmModels() {
  try {
    return JSON.parse(fs.readFileSync(MODELS_PATH, "utf8"));
  } catch {
    return [];
  }
}

export function validateLocalVlmEndpoint(rawUrl) {
  const s = String(rawUrl || process.env.EC_OLLAMA_URL || DEFAULT_OLLAMA_URL).trim().replace(/\/+$/, "");
  let u;
  try {
    u = new URL(s);
  } catch {
    throw new Error("Invalid Ollama endpoint URL.");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Ollama endpoint must use http or https.");
  }
  const h = u.hostname.toLowerCase();
  if (h !== "127.0.0.1" && h !== "localhost" && h !== "::1") {
    throw new Error("For privacy & SSRF safety, VLM endpoint must remain local (127.0.0.1 / localhost).");
  }
  return u.origin;
}

export async function probeOllamaVlmStatus(rawEndpoint) {
  const catalog = listVlmModels();
  let endpoint = DEFAULT_OLLAMA_URL;
  try {
    endpoint = validateLocalVlmEndpoint(rawEndpoint);
  } catch (err) {
    return { ok: false, reachable: false, endpoint, error: err.message, models: catalog.map((m) => ({ ...m, pulled: false, matchedTag: "" })) };
  }

  let pulledTags = [];
  let reachable = false;
  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 1800);
    const r = await fetch(`${endpoint}/api/tags`, { signal: ac.signal });
    clearTimeout(timer);
    if (r.ok) {
      reachable = true;
      const data = await r.json();
      pulledTags = (data.models || []).map((m) => String(m.name || "").toLowerCase()).filter(Boolean);
    }
  } catch {
    reachable = false;
  }

  const models = catalog.map((m) => {
    const want1 = m.ollamaTag.toLowerCase();
    const want2 = (m.altTag || "").toLowerCase();
    const hit = pulledTags.find((t) => t === want1 || t.startsWith(want1) || (want2 && (t === want2 || t.startsWith(want2)))) || "";
    return { ...m, pulled: Boolean(hit), matchedTag: hit };
  });

  return {
    ok: true,
    reachable,
    endpoint,
    pulledCount: models.filter((m) => m.pulled).length,
    models
  };
}

function extractJsonObject(rawText) {
  const s = String(rawText || "").trim();
  if (!s) throw new Error("Empty VLM response.");
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  if (first < 0 || last <= first) {
    throw new Error("VLM response did not contain a JSON object.");
  }
  return JSON.parse(candidate.slice(first, last + 1));
}

export function parseAndSanitizeVlmJson(rawTextOrObj, baseBlueprint, refs = null) {
  const r = refs || loadCatalogReferenceSets();
  const parsed = typeof rawTextOrObj === "string" ? extractJsonObject(rawTextOrObj) : rawTextOrObj;
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid VLM JSON structure.");

  const sanitizedNotes = [];
  const merged = structuredClone(baseBlueprint);
  merged.meta.mode = "vlm";

  if (parsed.brandKit && typeof parsed.brandKit === "object") {
    merged.brandKit = { ...merged.brandKit, ...parsed.brandKit };
  }
  if (parsed.matchedGradePresetId) {
    const gid = String(parsed.matchedGradePresetId);
    if (r.cineIds.has(gid) || r.presetIds.has(gid)) {
      merged.colorProfile.matchedGradePresetId = gid;
    } else {
      sanitizedNotes.push(`Sanitized unknown grade "${gid}" -> "${merged.colorProfile.matchedGradePresetId}"`);
    }
  }

  const vShots = Array.isArray(parsed.shots) ? parsed.shots : [];
  for (let i = 0; i < merged.shots.length; i++) {
    const base = merged.shots[i];
    const v = vShots.find((x) => Number(x?.index) === base.index) || vShots[i];
    if (!v || typeof v !== "object") continue;

    if (v.layout && VALID_LAYOUTS.has(v.layout)) base.layout = v.layout;
    if (v.transitionInPresetId) {
      const tid = String(v.transitionInPresetId);
      if (r.transitionIds.has(tid)) {
        base.transitionInPresetId = tid;
      } else {
        sanitizedNotes.push(`Sanitized hallucinated transition "${tid}" on Shot ${base.index} -> "${base.transitionInPresetId || "trn_whip_zoom"}"`);
        if (i > 0) base.transitionInPresetId = base.transitionInPresetId || "trn_whip_zoom";
      }
    }
    if (v.matchedTemplateId) {
      const tpl = String(v.matchedTemplateId);
      if (r.templateIds.has(tpl)) {
        base.matchedTemplateId = tpl;
      } else {
        sanitizedNotes.push(`Dropped unknown template "${tpl}" on Shot ${base.index}`);
        base.matchedTemplateId = "";
      }
    }
    if (Array.isArray(v.textOverlays) && v.textOverlays.length > 0) {
      base.textOverlays = v.textOverlays;
    }
  }

  const clean = sanitizeBlueprint(merged, r);
  return { blueprint: clean, sanitizedNotes };
}

export async function runVlmBlueprintPass({ blueprint, frameFiles = [], modelId = "qwen3_vl_8b", ollamaEndpoint, mockResponse = null }) {
  const models = listVlmModels();
  const chosen = models.find((m) => m.id === modelId) || models[0];
  const refs = loadCatalogReferenceSets();

  if (mockResponse !== null) {
    const res = parseAndSanitizeVlmJson(mockResponse, blueprint, refs);
    return {
      ok: true,
      usedVlm: true,
      modelTag: chosen ? chosen.ollamaTag : modelId,
      blueprint: res.blueprint,
      sanitizedNotes: res.sanitizedNotes,
      notice: res.sanitizedNotes.length
        ? `VLM blueprint parsed (${res.sanitizedNotes.length} unknown preset ID(s) safely replaced).`
        : "VLM blueprint applied cleanly."
    };
  }

  const status = await probeOllamaVlmStatus(ollamaEndpoint);
  if (!status.reachable) {
    return {
      ok: true,
      usedVlm: false,
      modelTag: "",
      blueprint,
      sanitizedNotes: [],
      notice: `Ollama not reachable at ${status.endpoint}; fell back cleanly to Fast Offline Heuristic Mode.`
    };
  }

  const pulledModel = status.models.find((m) => m.id === (chosen?.id || modelId));
  const tagToRun = pulledModel?.matchedTag || chosen?.ollamaTag || "qwen3-vl:8b";
  if (!pulledModel?.pulled) {
    return {
      ok: true,
      usedVlm: false,
      modelTag: tagToRun,
      blueprint,
      sanitizedNotes: [],
      notice: `Local model "${tagToRun}" not pulled yet (run: ${chosen?.pullCmd || `ollama pull ${tagToRun}`}). Fell back to Heuristic Mode.`
    };
  }

  const images = [];
  for (const fp of frameFiles.slice(0, 6)) {
    try {
      if (fs.existsSync(fp)) images.push(fs.readFileSync(fp).toString("base64"));
    } catch {}
  }

  const allowedTrn = Array.from(refs.transitionIds).slice(0, 24).join(", ");
  const allowedTpl = Array.from(refs.templateIds).slice(0, 24).join(", ");
  const prompt = [
    "Return ONLY strict JSON describing this reference edit's reusable template structure (no commentary, no copyrighted quotes verbatim beyond short placeholder labels).",
    `Valid transitionInPresetId values: ${allowedTrn}.`,
    `Valid matchedTemplateId values (optional): ${allowedTpl}.`,
    'Schema: {"matchedGradePresetId":"...","shots":[{"index":1,"layout":"single|split_2way|split_3way|grid_2x2|grid_3x3|pip_reaction","transitionInPresetId":"...","matchedTemplateId":"","textOverlays":[{"text":"HOOK","xPct":50,"yPct":25,"widthPct":80,"role":"headline|caption|badge|label","styleHint":"bold_condensed|editorial_serif|clean_sans|mono_terminal","colorHex":"#FFFFFF"}]}]}'
  ].join("\n");

  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 30000);
    const r = await fetch(`${status.endpoint}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ac.signal,
      body: JSON.stringify({
        model: tagToRun,
        stream: false,
        format: "json",
        messages: [{ role: "user", content: prompt, images }]
      })
    });
    clearTimeout(timer);
    if (!r.ok) throw new Error(`Ollama returned HTTP ${r.status}`);
    const out = await r.json();
    const text = out?.message?.content || "";
    const parsed = parseAndSanitizeVlmJson(text, blueprint, refs);
    return {
      ok: true,
      usedVlm: true,
      modelTag: tagToRun,
      blueprint: parsed.blueprint,
      sanitizedNotes: parsed.sanitizedNotes,
      notice: `Enhanced blueprint using local ${tagToRun}.`
    };
  } catch (err) {
    return {
      ok: true,
      usedVlm: false,
      modelTag: tagToRun,
      blueprint,
      sanitizedNotes: [],
      notice: `Local VLM call failed (${err.message}); fell back cleanly to Fast Offline Heuristic Mode.`
    };
  }
}
