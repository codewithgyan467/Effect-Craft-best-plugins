import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  TOOL_REGISTRY,
  TOOL_HANDLERS,
  validateToolStep,
  validatePlan,
  executeDirectorStep
} from "../modules/mcp-director/tools.mjs";
import { handleRequest } from "../modules/mcp-director/router.mjs";

const EXPECTED_TOOLS = [
  "apply_edit_recipe",
  "set_brand_kit",
  "apply_preset_with_sfx",
  "run_whisper_captions_and_cut_silences",
  "detect_beats_and_add_markers",
  "snap_cuts_to_beats",
  "convert_aspect_ratio",
  "toggle_draft_mode",
  "tidy_timeline",
  "run_health_check",
  "rig_2d_character",
  "compile_ecpack",
  "effectcraft_mcp_call"
];

const EXPECTED_ANNOTATIONS = {
  apply_edit_recipe: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  set_brand_kit: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  apply_preset_with_sfx: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  run_whisper_captions_and_cut_silences: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  detect_beats_and_add_markers: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  snap_cuts_to_beats: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  convert_aspect_ratio: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  toggle_draft_mode: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  tidy_timeline: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  run_health_check: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  rig_2d_character: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  compile_ecpack: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  effectcraft_mcp_call: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
};

function makeControlStub(responder) {
  const calls = [];
  const execControl = async (method, reqParams, timeoutMs) => {
    calls.push({ method, reqParams, timeoutMs });
    return responder ? responder(reqParams, calls.length) : { ok: true, result: "OK" };
  };
  let cacheInvalidations = 0;
  const invalidateStatusCache = () => { cacheInvalidations++; };
  return {
    calls,
    getCacheInvalidations: () => cacheInvalidations,
    deps: { execControl, invalidateStatusCache }
  };
}

describe("MCP Director Tool Schemas & Explicit Annotations", () => {
  it("declares all 13 expected tools with valid descriptions and parameter schemas", () => {
    const names = Object.keys(TOOL_REGISTRY);
    assert.equal(names.length, 13);
    assert.deepEqual([...names].sort(), [...EXPECTED_TOOLS].sort());

    const allowedTypes = new Set(["string", "number", "boolean", "object", "array"]);
    for (const name of EXPECTED_TOOLS) {
      const spec = TOOL_REGISTRY[name];
      assert.equal(typeof spec.description, "string");
      assert.ok(spec.description.trim().length > 10, `${name} should have meaningful description`);
      assert.ok(spec.params && typeof spec.params === "object", `${name} missing params object`);
      for (const [paramName, def] of Object.entries(spec.params)) {
        assert.ok(allowedTypes.has(def.type), `${name}.${paramName} has invalid type "${def.type}"`);
        if (def.required !== undefined) assert.equal(typeof def.required, "boolean");
        if (def.enum !== undefined) assert.ok(Array.isArray(def.enum) && def.enum.length > 0);
        if (def.min !== undefined) assert.equal(typeof def.min, "number");
        if (def.max !== undefined) assert.equal(typeof def.max, "number");
      }
    }
  });

  it("defines all 4 explicit boolean MCP annotations on every declared tool matching handler semantics", () => {
    const hintKeys = ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"];
    for (const name of EXPECTED_TOOLS) {
      const ann = TOOL_REGISTRY[name].annotations;
      assert.ok(ann && typeof ann === "object", `${name} missing annotations object`);
      for (const key of hintKeys) {
        assert.equal(typeof ann[key], "boolean", `${name}.annotations.${key} must be an explicit boolean`);
      }
      assert.deepEqual(ann, EXPECTED_ANNOTATIONS[name], `Annotation mismatch on ${name}`);
      assert.equal(ann.openWorldHint, false, `Local-only tool ${name} must set openWorldHint: false`);
    }
  });

  it("maps every tool in TOOL_REGISTRY 1:1 to a direct function inside TOOL_HANDLERS", () => {
    assert.deepEqual(Object.keys(TOOL_HANDLERS).sort(), [...EXPECTED_TOOLS].sort());
    for (const name of EXPECTED_TOOLS) {
      assert.equal(typeof TOOL_HANDLERS[name], "function", `${name} missing static handler mapping`);
    }
  });

  it("exposes explicit annotations on GET /api/modules/mcp-director/tools", async () => {
    let statusCode = 0;
    let body = "";
    const res = {
      writeHead(code) { statusCode = code; },
      end(chunk) { body = String(chunk || ""); }
    };
    const handled = await handleRequest({ method: "GET" }, res, "/tools", new URL("http://127.0.0.1/tools"), { capabilities: { supportsMcp: true } });
    assert.notEqual(handled, false);
    assert.equal(statusCode, 200);
    const parsed = JSON.parse(body);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.tools.length, 13);
    for (const tool of parsed.tools) {
      assert.ok(tool.annotations, `HTTP /tools entry missing annotations for ${tool.name}`);
      assert.deepEqual(tool.annotations, EXPECTED_ANNOTATIONS[tool.name]);
    }
  });

  it("validates tool step arguments strictly via validateToolStep and validatePlan", () => {
    assert.equal(validateToolStep(null).ok, false);
    assert.equal(validateToolStep({ tool: "nonexistent_tool", args: {} }).ok, false);
    assert.equal(validateToolStep({ tool: "apply_edit_recipe", args: {} }).ok, false);
    assert.equal(validateToolStep({ tool: "convert_aspect_ratio", args: { aspect: "21:9" } }).ok, false);
    assert.equal(validateToolStep({ tool: "detect_beats_and_add_markers", args: { bpm: 999 } }).ok, false);
    assert.equal(validateToolStep({ tool: "compile_ecpack", args: { name: "Pack", pluginIds: "not-array" } }).ok, false);

    const plan = validatePlan([
      { tool: "set_brand_kit", args: { font: "Inter", primaryColor: "#FFFFFF", accentColor: "#38BDF8" } },
      { tool: "run_health_check", args: { autoFix: false } }
    ]);
    assert.equal(plan.ok, true);
    assert.equal(plan.steps.length, 2);
  });
});

describe("MCP Director Tool Handlers (Stubbed Execution)", () => {
  it("apply_edit_recipe loads recipe steps and runs batched ExtendScript through execControl", async () => {
    const stub = makeControlStub(() => ({ ok: true, result: "Applied recipe MagnatesMedia Documentary (2 layer step(s))." }));
    const out = await executeDirectorStep(
      { tool: "apply_edit_recipe", args: { recipeId: "recipe_magnates_doc", maxSteps: 2 } },
      null,
      stub.deps
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, true);
    assert.equal(stub.calls.length, 1);
    assert.equal(stub.getCacheInvalidations(), 1);
    assert.match(stub.calls[0].reqParams.params.code, /ITEM_BY_ID\[/);

    await assert.rejects(
      () => executeDirectorStep({ tool: "apply_edit_recipe", args: { recipeId: "missing_recipe_xyz" } }, null, stub.deps),
      /Unknown recipeId/
    );
  });

  it("set_brand_kit returns deterministic clientAction payload without mutating comp", async () => {
    const out = await executeDirectorStep({
      tool: "set_brand_kit",
      args: { font: "Georgia", primaryColor: "#F8FAFC", accentColor: "#FACC15", enabled: true }
    });
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, false);
    assert.equal(out.clientAction, "setBrandKit");
    assert.deepEqual(out.brandKit, {
      font: "Georgia",
      primaryColor: "#F8FAFC",
      accentColor: "#FACC15",
      enabled: true
    });
  });

  it("apply_preset_with_sfx resolves catalog category + SFX and dispatches JSX", async () => {
    const stub = makeControlStub(() => ({ ok: true, result: "Applied cine_deep_glow" }));
    const out = await executeDirectorStep(
      { tool: "apply_preset_with_sfx", args: { presetId: "cine_deep_glow", vars: { exposure: 1.2 }, gainDb: -4 } },
      null,
      stub.deps
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, true);
    assert.equal(stub.calls.length, 1);
    assert.equal(stub.getCacheInvalidations(), 1);
    assert.match(stub.calls[0].reqParams.params.name, /cine_deep_glow/);
  });

  it("run_whisper_captions_and_cut_silences orchestrates enqueue, poll, and import stubs", async () => {
    let importedJobId = "";
    const deps = {
      enqueueAiJob: ({ pipeline, dryRun }) => {
        assert.equal(pipeline, "whisper");
        assert.equal(dryRun, true);
        return { id: "job_test_whisper", status: "queued" };
      },
      getJob: (id) => ({ id, status: "completed" }),
      importAiJobToComp: async (id) => {
        importedJobId = id;
        return { ok: true, message: "Imported 3 Whisper captions." };
      }
    };
    const out = await executeDirectorStep(
      { tool: "run_whisper_captions_and_cut_silences", args: { language: "hinglish", cutSilences: true, wordsPerCue: 2 } },
      null,
      deps
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, true);
    assert.equal(importedJobId, "job_test_whisper");
    assert.match(out.message, /Whisper captions/);
  });

  it("detect_beats_and_add_markers computes beat array and calls STUDIO_TOOLS.applyMarkers", async () => {
    const stub = makeControlStub(() => ({ ok: true, result: "Added 9 Beat Marker(s)." }));
    const out = await executeDirectorStep(
      { tool: "detect_beats_and_add_markers", args: { bpm: 120, durationSec: 4, clearExisting: false } },
      null,
      stub.deps
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, true);
    assert.equal(stub.getCacheInvalidations(), 1);
    assert.match(stub.calls[0].reqParams.params.code, /STUDIO_TOOLS\.applyMarkers\(\[0,0\.5,1,1\.5,2,2\.5,3,3\.5,4\], false/);
  });

  it("snap_cuts_to_beats dispatches STUDIO_TOOLS.snapToBeats with chosen mode", async () => {
    const stub = makeControlStub(() => ({ ok: true, result: "Snapped 2 layers." }));
    const out = await executeDirectorStep(
      { tool: "snap_cuts_to_beats", args: { mode: "pulse" } },
      null,
      stub.deps
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, true);
    assert.match(stub.calls[0].reqParams.params.code, /STUDIO_TOOLS\.snapToBeats\("pulse"\)/);
  });

  it("convert_aspect_ratio dispatches STUDIO_TOOLS.convertAspect", async () => {
    const stub = makeControlStub(() => ({ ok: true, result: "Converted comp to 9:16" }));
    const out = await executeDirectorStep(
      { tool: "convert_aspect_ratio", args: { aspect: "9:16" } },
      null,
      stub.deps
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, true);
    assert.equal(stub.getCacheInvalidations(), 1);
    assert.match(stub.calls[0].reqParams.params.code, /STUDIO_TOOLS\.convertAspect\("9:16"\)/);
  });

  it("toggle_draft_mode parses JSON state response and handles undefined vs explicit booleans", async () => {
    const stub = makeControlStub(() => ({ ok: true, result: JSON.stringify({ draft: true, message: "Draft Mode ON" }) }));
    const out1 = await executeDirectorStep({ tool: "toggle_draft_mode", args: {} }, null, stub.deps);
    assert.equal(out1.ok, true);
    assert.equal(out1.mutatedComp, true);
    assert.equal(out1.message, "Draft Mode ON");
    assert.match(stub.calls[0].reqParams.params.code, /toggleDraftMode\(undefined\)/);

    const out2 = await executeDirectorStep({ tool: "toggle_draft_mode", args: { enabled: false } }, null, stub.deps);
    assert.equal(out2.ok, true);
    assert.match(stub.calls[1].reqParams.params.code, /toggleDraftMode\(false\)/);
  });

  it("tidy_timeline dispatches STUDIO_TOOLS.tidyTimeline respecting trimDeadTails", async () => {
    const stub = makeControlStub(() => ({ ok: true, result: "Tidied timeline." }));
    const out = await executeDirectorStep(
      { tool: "tidy_timeline", args: { trimDeadTails: false } },
      null,
      stub.deps
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, true);
    assert.equal(stub.getCacheInvalidations(), 1);
    assert.match(stub.calls[0].reqParams.params.code, /STUDIO_TOOLS\.tidyTimeline\(false\)/);
  });

  it("run_health_check leaves comp unmutated on scan and mutates only when autoFix is true", async () => {
    const stub = makeControlStub((reqParams) => {
      if (reqParams.params.code.includes("STUDIO_TOOLS.fixHealth")) {
        return { ok: true, result: JSON.stringify({ fixed: 2, message: "Fixed 2 issues." }) };
      }
      return { ok: true, result: JSON.stringify({ issues: [{ id: "audio_clip_1" }], message: "Found 1 issue." }) };
    });

    const scanOut = await executeDirectorStep({ tool: "run_health_check", args: { autoFix: false } }, null, stub.deps);
    assert.equal(scanOut.ok, true);
    assert.equal(scanOut.mutatedComp, false);
    assert.equal(stub.getCacheInvalidations(), 0);
    assert.equal(scanOut.data.issues.length, 1);

    const fixOut = await executeDirectorStep({ tool: "run_health_check", args: { autoFix: true } }, null, stub.deps);
    assert.equal(fixOut.ok, true);
    assert.equal(fixOut.mutatedComp, true);
    assert.equal(stub.getCacheInvalidations(), 1);
    assert.equal(fixOut.message, "Fixed 2 issues.");
  });

  it("rig_2d_character creates Character Master Rig via ES3 ExtendScript", async () => {
    const stub = makeControlStub(() => ({ ok: true, result: "Built 2D Character Master Rig in active comp." }));
    const out = await executeDirectorStep(
      { tool: "rig_2d_character", args: { cleanupMatte: true, addTurn360: true, enableLipSync: false } },
      null,
      stub.deps
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, true);
    assert.equal(stub.getCacheInvalidations(), 1);
    assert.match(stub.calls[0].reqParams.params.code, /Character Master Null/);
  });

  it("compile_ecpack builds linear DAG graph and passes bundle payload to exporter", async () => {
    let captured = null;
    const out = await executeDirectorStep(
      { tool: "compile_ecpack", args: { name: "Unit Test Pack", pluginIds: ["ecfx.deep-glow", "ecfx.lut-3d-pro", "ecfx.imax-emulsion-65mm"] } },
      null,
      {
        exportEcpackBundle: (spec) => {
          captured = spec;
          return { fileName: "unit_test_pack-abc.ecpack", bytes: 1024, outputPath: "assets/generated/unit_test_pack-abc.ecpack" };
        }
      }
    );
    assert.equal(out.ok, true);
    assert.equal(out.mutatedComp, false);
    assert.equal(captured.name, "Unit Test Pack");
    assert.equal(captured.graph.nodes.length, 3);
    assert.equal(captured.graph.edges.length, 2);
    assert.deepEqual(captured.graph.edges, [
      { from: "fx_0", to: "fx_1" },
      { from: "fx_1", to: "fx_2" }
    ]);
  });

  it("effectcraft_mcp_call guards missing host support and forwards JSON-RPC when supported", async () => {
    const unavail = await executeDirectorStep(
      { tool: "effectcraft_mcp_call", args: { method: "tools/list" } },
      { supportsMcp: false }
    );
    assert.equal(unavail.ok, false);
    assert.equal(unavail.mutatedComp, false);
    assert.match(unavail.message, /unavailable/);

    let forwarded = null;
    const avail = await executeDirectorStep(
      { tool: "effectcraft_mcp_call", args: { method: "tools/call", toolName: "list_commands", args: { filter: "layer" } } },
      { supportsMcp: true },
      {
        runNativeMcpJsonRpc: async (req) => {
          forwarded = req;
          return { ok: true, result: { content: [{ type: "text", text: "ok" }] } };
        }
      }
    );
    assert.equal(avail.ok, true);
    assert.equal(avail.mutatedComp, false);
    assert.deepEqual(forwarded, { method: "tools/call", toolName: "list_commands", args: { filter: "layer" } });
  });
});
