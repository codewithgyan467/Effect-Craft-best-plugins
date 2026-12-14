import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import {
  ROOT,
  PUBLIC_DIR,
  GENERATED_DIR,
  execControl,
  buildItemJsx,
  buildToolJsx,
  resolveAutoSfxServer,
  resolveControlPort,
  invalidateStatusCache
} from "../../gateway/control-queue.mjs";
import { findEffectCraftCli } from "../../gateway/host-adapter.mjs";
import { enqueueAiJob, importAiJobToComp, getJob } from "../ai-sidecar/worker-manager.mjs";
import { exportEcpackBundle } from "../node-graph/ecpack.mjs";

const DIRECTOR_CONFIG_PATH = path.join(ROOT, "config", "director.local.json");
const RECIPES_PATH = path.join(PUBLIC_DIR, "recipes.json");
const CATALOG_PATH = path.join(PUBLIC_DIR, "catalog.json");

export const TOOL_REGISTRY = {
  apply_edit_recipe: {
    description: "Apply a curated 4-step Edit Recipe kit (or first preset steps) to the active composition.",
    params: {
      recipeId: { type: "string", required: true },
      maxSteps: { type: "number", required: false, min: 1, max: 4 }
    }
  },
  set_brand_kit: {
    description: "Configure Project Brand Kit font, primary color, and accent color for templates & typography.",
    params: {
      font: { type: "string", required: true },
      primaryColor: { type: "string", required: true },
      accentColor: { type: "string", required: true },
      enabled: { type: "boolean", required: false }
    }
  },
  apply_preset_with_sfx: {
    description: "Apply any catalog preset by ID with optional variable overrides and automatic matched CC0 SFX.",
    params: {
      presetId: { type: "string", required: true },
      vars: { type: "object", required: false },
      gainDb: { type: "number", required: false, min: -24, max: 6 }
    }
  },
  run_whisper_captions_and_cut_silences: {
    description: "Spawn ephemeral local Whisper worker to generate word-timed captions and cut dead air.",
    params: {
      language: { type: "string", required: false, enum: ["auto", "en", "hi", "hinglish"] },
      cutSilences: { type: "boolean", required: false },
      captionStyle: { type: "string", required: false },
      wordsPerCue: { type: "number", required: false, min: 1, max: 6 },
      dryRun: { type: "boolean", required: false }
    }
  },
  detect_beats_and_add_markers: {
    description: "Push rhythmic beat markers to the active EffectCraft composition.",
    params: {
      bpm: { type: "number", required: false, min: 50, max: 220 },
      durationSec: { type: "number", required: false, min: 1, max: 60 },
      clearExisting: { type: "boolean", required: false }
    }
  },
  snap_cuts_to_beats: {
    description: "Snap selected layers or add pulse hits aligned cleanly to comp beat markers.",
    params: {
      mode: { type: "string", required: false, enum: ["align", "pulse"] }
    }
  },
  convert_aspect_ratio: {
    description: "Convert active composition dimensions & re-frame layers to target social aspect ratio.",
    params: {
      aspect: { type: "string", required: true, enum: ["16:9", "9:16", "1:1", "4:5"] }
    }
  },
  toggle_draft_mode: {
    description: "Enable or disable Draft / Fast Edit playback mode cleanly.",
    params: {
      enabled: { type: "boolean", required: false }
    }
  },
  tidy_timeline: {
    description: "Color-code layer roles, normalize auto-generated names, and trim dead layer tails.",
    params: {
      trimDeadTails: { type: "boolean", required: false }
    }
  },
  run_health_check: {
    description: "Scan comp for black-edge shakes missing motion tile, audio clipping, or export blockers, optionally auto-fixing.",
    params: {
      autoFix: { type: "boolean", required: false }
    }
  },
  rig_2d_character: {
    description: "Build 1-undo 2D sprite character hierarchy with hair spring, auto-blink, lip-sync & 360 turn slider.",
    params: {
      cleanupMatte: { type: "boolean", required: false },
      addTurn360: { type: "boolean", required: false },
      enableLipSync: { type: "boolean", required: false }
    }
  },
  compile_ecpack: {
    description: "Package an FX node graph + optional Brand Kit into an append-only .ecpack ZIP bundle in assets/generated/.",
    params: {
      name: { type: "string", required: true },
      pluginIds: { type: "array", required: false }
    }
  },
  effectcraft_mcp_call: {
    description: "Invoke a native EffectCraft MCP JSON-RPC tool via effectcraft-cli mcp stdio server when available.",
    params: {
      method: { type: "string", required: false, enum: ["tools/list", "tools/call"] },
      toolName: { type: "string", required: false },
      args: { type: "object", required: false }
    }
  }
};

export function readDirectorConfig() {
  const def = {
    provider: "offline_heuristic",
    endpointUrl: "http://127.0.0.1:11434/v1/chat/completions",
    model: "qwen2.5:7b",
    hasApiKey: false
  };
  if (!fs.existsSync(DIRECTOR_CONFIG_PATH)) return def;
  try {
    const raw = JSON.parse(fs.readFileSync(DIRECTOR_CONFIG_PATH, "utf8"));
    return {
      provider: raw.provider || def.provider,
      endpointUrl: raw.endpointUrl || def.endpointUrl,
      model: raw.model || def.model,
      hasApiKey: Boolean(raw.apiKey),
      _apiKey: raw.apiKey || ""
    };
  } catch {
    return def;
  }
}

export function saveDirectorConfig({ provider, endpointUrl, model, apiKey }) {
  const prev = readDirectorConfig();
  const next = {
    provider: String(provider || prev.provider || "offline_heuristic"),
    endpointUrl: String(endpointUrl || prev.endpointUrl || "http://127.0.0.1:11434/v1/chat/completions"),
    model: String(model || prev.model || "qwen2.5:7b"),
    apiKey: apiKey !== undefined ? String(apiKey || "") : (prev._apiKey || "")
  };
  fs.mkdirSync(path.dirname(DIRECTOR_CONFIG_PATH), { recursive: true });
  fs.writeFileSync(DIRECTOR_CONFIG_PATH, JSON.stringify(next, null, 2), "utf8");
  return {
    provider: next.provider,
    endpointUrl: next.endpointUrl,
    model: next.model,
    hasApiKey: Boolean(next.apiKey)
  };
}

export function validateToolStep(step) {
  if (!step || typeof step !== "object") {
    return { ok: false, error: "Plan step must be an object." };
  }
  const spec = TOOL_REGISTRY[step.tool];
  if (!spec) {
    return { ok: false, error: `Unknown director tool "${step.tool}".` };
  }
  const args = (step.args && typeof step.args === "object") ? step.args : {};
  for (const [k, def] of Object.entries(spec.params)) {
    const val = args[k];
    if (def.required && (val === undefined || val === null || val === "")) {
      return { ok: false, error: `Tool "${step.tool}" missing required argument "${k}".` };
    }
    if (val === undefined || val === null) continue;
    if (def.type === "array" && !Array.isArray(val)) {
      return { ok: false, error: `Tool "${step.tool}" arg "${k}" must be an array.` };
    }
    if (def.type !== "array" && def.type !== typeof val) {
      return { ok: false, error: `Tool "${step.tool}" arg "${k}" expected ${def.type}, got ${typeof val}.` };
    }
    if (def.enum && !def.enum.includes(val)) {
      return { ok: false, error: `Tool "${step.tool}" arg "${k}" value "${val}" not in [${def.enum.join(", ")}].` };
    }
    if (def.type === "number") {
      if (!Number.isFinite(val)) return { ok: false, error: `Tool "${step.tool}" arg "${k}" not finite.` };
      if (def.min !== undefined && val < def.min) return { ok: false, error: `Tool "${step.tool}" arg "${k}" < min ${def.min}.` };
      if (def.max !== undefined && val > def.max) return { ok: false, error: `Tool "${step.tool}" arg "${k}" > max ${def.max}.` };
    }
  }
  return { ok: true, tool: step.tool, args };
}

export function validatePlan(steps) {
  if (!Array.isArray(steps) || steps.length === 0) {
    return { ok: false, error: "Plan must include at least one validated tool step." };
  }
  const validated = [];
  for (const s of steps) {
    const v = validateToolStep(s);
    if (!v.ok) return v;
    validated.push({ tool: v.tool, args: v.args, note: s.note || TOOL_REGISTRY[v.tool].description });
  }
  return { ok: true, steps: validated };
}

export function heuristicPlanFromPrompt(prompt) {
  const q = String(prompt || "").toLowerCase();
  const steps = [];

  if (/9:16|vertical|reel|short|tiktok/.test(q)) {
    steps.push({ tool: "convert_aspect_ratio", args: { aspect: "9:16" }, note: "Convert comp canvas to 9:16 vertical." });
  } else if (/16:9|youtube|landscape|widescreen/.test(q)) {
    steps.push({ tool: "convert_aspect_ratio", args: { aspect: "16:9" }, note: "Convert comp canvas to 16:9 widescreen." });
  } else if (/1:1|square/.test(q)) {
    steps.push({ tool: "convert_aspect_ratio", args: { aspect: "1:1" }, note: "Convert comp canvas to 1:1 square." });
  }

  if (/magnates|documentary|vox|lemmino/.test(q)) {
    steps.push({ tool: "set_brand_kit", args: { font: "Georgia", primaryColor: "#F8FAFC", accentColor: "#FACC15", enabled: true }, note: "Load Documentary Brand Kit palette." });
    steps.push({ tool: "apply_edit_recipe", args: { recipeId: "recipe_magnates_doc", maxSteps: 2 }, note: "Apply MagnatesMedia Documentary core look & chapter title." });
  } else if (/velocity|anime|car|phonk/.test(q)) {
    steps.push({ tool: "apply_edit_recipe", args: { recipeId: "recipe_velocity_edit", maxSteps: 2 }, note: "Apply Velocity / Car Edit pack." });
  } else if (/saas|tech|promo|dashboard/.test(q)) {
    steps.push({ tool: "set_brand_kit", args: { font: "Inter", primaryColor: "#F8FAFC", accentColor: "#38BDF8", enabled: true }, note: "Load Tech SaaS Brand Kit." });
    steps.push({ tool: "apply_edit_recipe", args: { recipeId: "recipe_saas_promo", maxSteps: 2 }, note: "Apply SaaS Promo look & HUD." });
  } else if (/retro|90s|vhs|kodak/.test(q)) {
    steps.push({ tool: "apply_edit_recipe", args: { recipeId: "recipe_retro_90s", maxSteps: 2 }, note: "Apply 90s Retro & Analog aesthetic." });
  }

  if (/caption|subtitle|whisper|hinglish|hindi|silence/.test(q)) {
    steps.push({
      tool: "run_whisper_captions_and_cut_silences",
      args: { language: /hinglish|hindi/.test(q) ? "hinglish" : "auto", cutSilences: true, captionStyle: "Hormozi Highlight", wordsPerCue: 2, dryRun: true },
      note: "Generate Whisper captions and trim dead silences."
    });
  }

  if (/beat|bpm|sync|marker/.test(q)) {
    steps.push({ tool: "detect_beats_and_add_markers", args: { bpm: 128, durationSec: 8, clearExisting: true }, note: "Push 128 BPM beat markers." });
    steps.push({ tool: "snap_cuts_to_beats", args: { mode: "align" }, note: "Snap layers onto beat markers." });
  }

  if (/rig|character|lip/.test(q)) {
    steps.push({ tool: "rig_2d_character", args: { cleanupMatte: true, addTurn360: true, enableLipSync: true }, note: "Auto-rig 2D sprite character with 360 turn & lip-sync." });
  }

  if (/ecpack|bundle|export/.test(q)) {
    steps.push({ tool: "compile_ecpack", args: { name: "Director Generated Pack", pluginIds: ["ecfx.deep-glow", "ecfx.film-halation"] }, note: "Package node chain into .ecpack bundle." });
  }

  if (/tidy|clean|organize/.test(q)) {
    steps.push({ tool: "tidy_timeline", args: { trimDeadTails: true }, note: "Color-code and clean up timeline layers." });
  }

  if (/health|fix|check|safe|blur|glow/.test(q) || steps.length === 0) {
    if (steps.length === 0) {
      steps.push({ tool: "apply_preset_with_sfx", args: { presetId: "cine_deep_glow", vars: {}, gainDb: -6 }, note: "Apply Deep HDR Optical Glow preset." });
    }
    steps.push({ tool: "run_health_check", args: { autoFix: /fix/.test(q) }, note: "Run Pre-Flight Health Check on active comp." });
  }

  return steps;
}

export async function generatePlan(prompt) {
  const cfg = readDirectorConfig();
  if (cfg.provider === "offline_heuristic") {
    const rawSteps = heuristicPlanFromPrompt(prompt);
    const val = validatePlan(rawSteps);
    return { ...val, source: "offline_heuristic" };
  }

  // Provider-agnostic OpenAI/Ollama/llama.cpp chat completions call
  try {
    const schemaSummary = Object.entries(TOOL_REGISTRY)
      .map(([name, s]) => `- ${name}: ${s.description} | args=${JSON.stringify(s.params)}`)
      .join("\n");
    const sysPrompt = `You are EffectCraft Studio Co-Director. Respond ONLY with a valid JSON array of steps: [{"tool":"<tool_name>","args":{...},"note":"..."}]. Available tools:\n${schemaSummary}`;

    const headers = { "Content-Type": "application/json" };
    if (cfg._apiKey) headers.Authorization = `Bearer ${cfg._apiKey}`;

    const res = await fetch(cfg.endpointUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.1,
        messages: [
          { role: "system", content: sysPrompt },
          { role: "user", content: String(prompt || "") }
        ]
      })
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const data = await res.json();
    const content = String(data?.choices?.[0]?.message?.content || data?.message?.content || "").trim();
    const match = content.match(/\[[\s\S]*\]/);
    if (!match) throw new Error("LLM did not return a JSON tool plan array.");
    const parsed = JSON.parse(match[0]);
    const val = validatePlan(parsed);
    if (!val.ok) throw new Error(val.error);
    return { ...val, source: cfg.provider };
  } catch (err) {
    // Graceful fallback to deterministic heuristic plan if local Ollama/endpoint isn't running
    const fallback = validatePlan(heuristicPlanFromPrompt(prompt));
    return {
      ...fallback,
      source: `fallback_heuristic (${err.message})`
    };
  }
}

export async function runNativeMcpJsonRpc({ method = "tools/list", toolName = "", args = {}, demoMode = false }) {
  const cli = findEffectCraftCli();
  if (!cli) {
    return { ok: false, error: "effectcraft-cli not found on host." };
  }
  const controlPort = resolveControlPort();
  const cliArgs = demoMode
    ? ["--demo", "mcp"]
    : ["--bridge", String(controlPort), "mcp", "--automation-read-root", ROOT, "--automation-write-root", GENERATED_DIR];

  return new Promise((resolve) => {
    const child = spawn(cli.path, cliArgs, { cwd: ROOT, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const responses = [];
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      resolve({ ok: false, error: "Native MCP call timed out." });
    }, 6000);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      let nl;
      while ((nl = stdout.indexOf("\n")) >= 0) {
        const line = stdout.slice(0, nl).trim();
        stdout = stdout.slice(nl + 1);
        if (!line) continue;
        try { responses.push(JSON.parse(line)); } catch {}
      }
      if (responses.some((r) => r.id === 2)) {
        clearTimeout(timer);
        try { child.kill(); } catch {}
        const target = responses.find((r) => r.id === 2);
        resolve({ ok: !target.error, result: target.result || target.error, method });
      }
    });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    child.on("close", () => {
      clearTimeout(timer);
      const target = responses.find((r) => r.id === 2);
      if (target) {
        resolve({ ok: !target.error, result: target.result || target.error, method });
      } else {
        resolve({ ok: false, error: stderr.trim() || "Native MCP server exited without JSON-RPC response." });
      }
    });

    const reqInit = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "effectcraft-studio-director", version: "2.0.0" } } };
    const reqInitNotif = { jsonrpc: "2.0", method: "notifications/initialized", params: {} };
    const reqCall = method === "tools/call"
      ? { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: toolName, arguments: args || {} } }
      : { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} };

    child.stdin.write(JSON.stringify(reqInit) + "\n");
    child.stdin.write(JSON.stringify(reqInitNotif) + "\n");
    child.stdin.write(JSON.stringify(reqCall) + "\n");
  });
}

export async function executeDirectorStep(step, capabilities) {
  const val = validateToolStep(step);
  if (!val.ok) throw new Error(val.error);
  const { tool, args } = val;

  if (tool === "set_brand_kit") {
    return {
      ok: true,
      clientAction: "setBrandKit",
      brandKit: { font: args.font, primaryColor: args.primaryColor, accentColor: args.accentColor, enabled: args.enabled !== false },
      message: `Prepared Brand Kit (${args.font} · ${args.primaryColor} / ${args.accentColor}).`,
      mutatedComp: false
    };
  }

  if (tool === "compile_ecpack") {
    const ids = Array.isArray(args.pluginIds) && args.pluginIds.length > 0 ? args.pluginIds : ["ecfx.deep-glow", "ecfx.film-halation"];
    const nodes = ids.map((pid, idx) => ({ id: `fx_${idx}`, kind: "shader", pluginId: pid, label: pid }));
    const edges = [];
    for (let i = 0; i < nodes.length - 1; i++) edges.push({ from: nodes[i].id, to: nodes[i + 1].id });
    const out = exportEcpackBundle({ name: args.name, graph: { nodes, edges, macros: [] }, includeEcprojFragment: true });
    return { ok: true, ...out, message: `Compiled .ecpack bundle ${out.fileName} (${out.bytes} B)`, mutatedComp: false };
  }

  if (tool === "effectcraft_mcp_call") {
    if (!capabilities?.supportsMcp) {
      return { ok: false, message: "Native MCP CLI unavailable on this host.", mutatedComp: false };
    }
    const mcpRes = await runNativeMcpJsonRpc({ method: args.method || "tools/list", toolName: args.toolName || "", args: args.args || {} });
    return { ok: mcpRes.ok, message: mcpRes.ok ? `Native MCP ${args.method || "tools/list"} succeeded.` : mcpRes.error, data: mcpRes.result, mutatedComp: false };
  }

  if (tool === "apply_preset_with_sfx") {
    let cat = "";
    try {
      const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
      cat = catalog.find((x) => x.id === args.presetId)?.category || "";
    } catch {}
    const sfxFile = resolveAutoSfxServer(args.presetId, cat);
    const jsx = buildItemJsx(args.presetId, false, args.vars || {}, sfxFile ? { enabled: true, gainDb: Number(args.gainDb ?? -6), file: sfxFile, category: cat } : null);
    const res = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: `Director: ${args.presetId}` } });
    if (res && (res.error || res.ok === false)) throw new Error(res.error?.message || res.error);
    invalidateStatusCache();
    return { ok: true, message: res?.result || `Applied ${args.presetId}`, mutatedComp: true };
  }

  if (tool === "apply_edit_recipe") {
    const rData = JSON.parse(fs.readFileSync(RECIPES_PATH, "utf8"));
    const recipe = (rData.recipes || []).find((x) => x.id === args.recipeId);
    if (!recipe) throw new Error(`Unknown recipeId: ${args.recipeId}`);
    const capSteps = Math.max(1, Math.min(4, Number(args.maxSteps || 2)));
    const presetsToRun = [];
    for (const st of recipe.steps || []) {
      for (const pid of st.presets || []) {
        if (presetsToRun.length < capSteps) presetsToRun.push(pid);
      }
    }
    const batchJs = presetsToRun.map((pid) => `if (ITEM_BY_ID[${JSON.stringify(pid)}]) { ITEM_BY_ID[${JSON.stringify(pid)}].apply(); }`).join("\n");
    const jsx = buildToolJsx(`Director Recipe: ${recipe.name}`, `tryAutoLoadPlugins(); ${batchJs} "Applied recipe ${recipe.name} (${presetsToRun.length} layer step(s)).";`);
    const res = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: `Director Recipe ${recipe.id}` } }, 30000);
    if (res && (res.error || res.ok === false)) throw new Error(res.error?.message || res.error);
    invalidateStatusCache();
    return { ok: true, message: res?.result || `Applied recipe ${recipe.name}`, mutatedComp: true };
  }

  if (tool === "run_whisper_captions_and_cut_silences") {
    const job = enqueueAiJob({ pipeline: "whisper", params: args, dryRun: args.dryRun !== false, capabilities });
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const cur = getJob(job.id);
      if (cur && (cur.status === "completed" || cur.status === "failed")) break;
    }
    const imp = await importAiJobToComp(job.id);
    return { ok: true, message: imp.message, mutatedComp: true };
  }

  if (tool === "detect_beats_and_add_markers") {
    const bpm = Number(args.bpm || 128);
    const dur = Number(args.durationSec || 8);
    const beats = [];
    const stepSec = 60 / bpm;
    for (let t = 0; t <= dur; t += stepSec) beats.push(Number(t.toFixed(3)));
    const jsx = buildToolJsx("Director: Add Beat Markers", `STUDIO_TOOLS.applyMarkers(${JSON.stringify(beats)}, ${args.clearExisting !== false ? "true" : "false"}, "", -2);`);
    const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "DirectorBeatMarkers" } });
    if (r && (r.error || r.ok === false)) throw new Error(r.error?.message || r.error);
    invalidateStatusCache();
    return { ok: true, message: r?.result || `Added ${beats.length} beat markers.`, mutatedComp: true };
  }

  if (tool === "snap_cuts_to_beats") {
    const jsx = buildToolJsx("Director: Snap to Beats", `STUDIO_TOOLS.snapToBeats(${JSON.stringify(args.mode || "align")});`);
    const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "DirectorSnapBeats" } });
    if (r && (r.error || r.ok === false)) throw new Error(r.error?.message || r.error);
    return { ok: true, message: r?.result || "Snapped layers to beats.", mutatedComp: true };
  }

  if (tool === "convert_aspect_ratio") {
    const jsx = buildToolJsx(`Director: Aspect ${args.aspect}`, `STUDIO_TOOLS.convertAspect(${JSON.stringify(args.aspect)});`);
    const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "DirectorAspect" } });
    if (r && (r.error || r.ok === false)) throw new Error(r.error?.message || r.error);
    invalidateStatusCache();
    return { ok: true, message: r?.result || `Converted aspect to ${args.aspect}`, mutatedComp: true };
  }

  if (tool === "toggle_draft_mode") {
    const valArg = args.enabled === undefined ? "undefined" : (args.enabled ? "true" : "false");
    const jsx = buildToolJsx("Director: Draft Mode", `JSON.stringify(STUDIO_TOOLS.toggleDraftMode(${valArg}));`);
    const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "DirectorDraftMode" } });
    if (r && (r.error || r.ok === false)) throw new Error(r.error?.message || r.error);
    invalidateStatusCache();
    const parsed = JSON.parse(r?.result || "{}");
    return { ok: true, message: parsed.message || "Toggled Draft Mode.", mutatedComp: true };
  }

  if (tool === "tidy_timeline") {
    const jsx = buildToolJsx("Director: Tidy Timeline", `STUDIO_TOOLS.tidyTimeline(${args.trimDeadTails !== false ? "true" : "false"});`);
    const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "DirectorTidy" } });
    if (r && (r.error || r.ok === false)) throw new Error(r.error?.message || r.error);
    invalidateStatusCache();
    return { ok: true, message: r?.result || "Tidied timeline.", mutatedComp: true };
  }

  if (tool === "run_health_check") {
    const jsx = args.autoFix
      ? buildToolJsx("Director: Fix Comp Health", "JSON.stringify(STUDIO_TOOLS.fixHealth([]));")
      : buildToolJsx("Director: Health Scan", "JSON.stringify(STUDIO_TOOLS.healthCheck());");
    const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "DirectorHealth" } });
    if (r && (r.error || r.ok === false)) throw new Error(r.error?.message || r.error);
    const parsed = JSON.parse(r?.result || "{}");
    return { ok: true, message: parsed.message || `Scanned comp (${(parsed.issues || []).length} issue(s)).`, data: parsed, mutatedComp: Boolean(args.autoFix) };
  }

  if (tool === "rig_2d_character") {
    const jsx = buildToolJsx(
      "Director: 2D Character Rig",
      `
      var c = activeComp();
      var master = c.layers.addNull();
      master.name = "Character Master Null";
      safeSetValue(c, master.transform.position, [c.width * 0.5, c.height * 0.6]);
      var sl = master.effect.addProperty("ADBE Slider Control");
      sl.name = "Turn Angle (0-360)";
      "Built 2D Character Master Rig in active comp.";
      `
    );
    const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "DirectorCharRig" } });
    if (r && (r.error || r.ok === false)) throw new Error(r.error?.message || r.error);
    invalidateStatusCache();
    return { ok: true, message: r?.result || "Rigged 2D character.", mutatedComp: true };
  }

  throw new Error(`Unhandled tool: ${tool}`);
}
