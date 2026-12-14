import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const ASC_JS = path.join(ROOT, "node_modules", "assemblyscript", "bin", "asc.js");
const CONFIG_PATH = path.join(ROOT, "config", "ai-generator.local.json");
const TEMP_JOBS_DIR = path.join(ROOT, "temp", "jobs");

const DEFAULT_CONFIG = {
  provider: "offline_heuristic",
  endpointUrl: "http://127.0.0.1:11434/v1/chat/completions",
  model: "qwen2.5-coder:7b",
  apiKey: ""
};

export function readGeneratorConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
      return {
        provider: String(parsed.provider || DEFAULT_CONFIG.provider),
        endpointUrl: String(parsed.endpointUrl || DEFAULT_CONFIG.endpointUrl),
        model: String(parsed.model || DEFAULT_CONFIG.model),
        apiKey: String(parsed.apiKey || ""),
        hasApiKey: Boolean(parsed.apiKey)
      };
    }
  } catch {}
  return { ...DEFAULT_CONFIG, hasApiKey: false };
}

export function saveGeneratorConfig(input = {}) {
  const prev = readGeneratorConfig();
  const next = {
    provider: ["offline_heuristic", "ollama", "llamacpp", "openai_compat"].includes(input.provider)
      ? input.provider
      : prev.provider,
    endpointUrl: String(input.endpointUrl || prev.endpointUrl).trim() || DEFAULT_CONFIG.endpointUrl,
    model: String(input.model || prev.model).trim() || DEFAULT_CONFIG.model,
    apiKey: typeof input.apiKey === "string" && input.apiKey.trim()
      ? input.apiKey.trim()
      : (input.clearApiKey ? "" : prev.apiKey)
  };
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), "utf8");
  return {
    provider: next.provider,
    endpointUrl: next.endpointUrl,
    model: next.model,
    hasApiKey: Boolean(next.apiKey)
  };
}

export function sanitizePluginId(raw) {
  const clean = String(raw || "")
    .toLowerCase()
    .replace(/^ecfx\.ai-/, "")
    .replace(/^ecfx\./, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "custom-fx";
  return `ecfx.ai-${clean}`;
}

export function staticAuditAssemblyScript(tsSource) {
  const code = String(tsSource || "");
  if (!code.trim()) {
    throw new Error("Generated shader source is empty.");
  }
  const forbiddenPatterns = [
    { re: /@external\s*\(/i, msg: "Disallowed @external host import attribute" },
    { re: /\bdeclare\s+function\b/, msg: "Disallowed external declare function" },
    { re: /\b(fetch|XMLHttpRequest|WebSocket|eval|Function|process|child_process)\b/, msg: "Disallowed runtime global or I/O call" },
    { re: /\bfs\./, msg: "Disallowed filesystem reference" },
    { re: /import\s+[\s\S]*?from\s+["']([^"']+)["']/g, msg: "check-import" }
  ];
  for (const rule of forbiddenPatterns) {
    if (rule.msg === "check-import") {
      for (const m of code.matchAll(rule.re)) {
        const mod = m[1];
        if (!mod.endsWith("/common/ec_abi") && !mod.endsWith("/ec_abi")) {
          throw new Error(`Disallowed import module "${mod}". Only ec_abi helpers are allowed.`);
        }
      }
    } else if (rule.re.test(code)) {
      throw new Error(`Security check blocked shader: ${rule.msg}`);
    }
  }
  if (!/export\s+function\s+ec_render\s*\(/.test(code)) {
    throw new Error("Shader must export `ec_render(pixels, width, height, params, nparams, time, scale): i32`.");
  }
  return true;
}

export function countParamSlots(params = []) {
  let slots = 0;
  for (const p of params) {
    if (p.type === "point") slots += 2;
    else if (p.type === "color") slots += 4;
    else slots += 1;
  }
  return slots;
}

function hexToRgba01(hex) {
  const clean = String(hex || "#FF6B35").replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean.padEnd(6, "0").slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1.0];
}

export function encodeParamBuffer(params = [], overrides = {}) {
  const slots = Math.max(1, countParamSlots(params));
  const vals = new Float64Array(slots);
  let idx = 0;
  for (const p of params) {
    const raw = overrides[p.name] !== undefined ? overrides[p.name] : p.default;
    if (p.type === "point") {
      const arr = Array.isArray(raw) ? raw : [0.5, 0.5];
      vals[idx++] = Number(arr[0] ?? 0.5);
      vals[idx++] = Number(arr[1] ?? 0.5);
    } else if (p.type === "color") {
      const rgba = Array.isArray(raw) ? raw : hexToRgba01(raw);
      vals[idx++] = Number(rgba[0] ?? 1.0);
      vals[idx++] = Number(rgba[1] ?? 0.5);
      vals[idx++] = Number(rgba[2] ?? 0.2);
      vals[idx++] = Number(rgba[3] ?? 1.0);
    } else {
      vals[idx++] = Number(raw ?? 0);
    }
  }
  return vals;
}

function writeMinimalPngBuffer(width, height, rgbaBytes) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowOff = y * (1 + width * 4);
    raw[rowOff] = 0;
    rgbaBytes.copy(raw, rowOff + 1, y * width * 4, (y + 1) * width * 4);
  }
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const t = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

function f32Lit(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "(0.0 as f32)";
  const s = Number.isInteger(num) ? `${num}.0` : String(num);
  return `(${s} as f32)`;
}

export function buildProceduralEffectSpec(prompt, opts = {}) {
  const text = String(prompt || "Cinematic neon glow and edge chroma").trim();
  const low = text.toLowerCase();

  const wantsChroma = /chroma|prism|rgb|aberration|split|3d|anaglyph|cyber|glitch/.test(low);
  const wantsScanline = /crt|scanline|vhs|retro|tv|lcd|interlace|analog/.test(low);
  const wantsWarp = /warp|wave|ripple|liquid|glitch|vhs|tear|swirl|melt/.test(low);
  const wantsGlow = /glow|halation|bloom|neon|dream|soft|flare|warm|gold/.test(low);
  const wantsTone = /duotone|thermal|infra|noir|bw|sepia|sunset|cyber|tint|vintage|vapor|matrix|gold/.test(low);
  const wantsGrain = /grain|film|35mm|16mm|dust|analog|vhs|noise/.test(low);
  const wantsVig = /vignette|cinema|dark|moody|tunnel|retro|crt/.test(low);
  const wantsPoster = /poster|comic|pop|8bit|pixel|halftone|retro/.test(low);

  // Pick crisp title from prompt
  const titleWords = text.replace(/[^a-zA-Z0-9 +&-]+/g, " ").trim().split(/\s+/).slice(0, 4);
  const cleanTitle = (titleWords.join(" ") || "AI Custom Look").slice(0, 32);
  const pluginId = opts.pluginId ? sanitizePluginId(opts.pluginId) : sanitizePluginId(titleWords.join("-"));

  // Theme color pair from keywords
  let shColor = "#120826";
  let hiColor = "#38BDF8";
  if (/fire|lava|ember|warm|gold|sunset|amber|thermal/.test(low)) {
    shColor = "#2A0A0A";
    hiColor = "#FF9E2C";
  } else if (/matrix|emerald|acid|tox|hacker/.test(low)) {
    shColor = "#041A0F";
    hiColor = "#22C55E";
  } else if (/vapor|synth|magenta|pink|neon/.test(low)) {
    shColor = "#1E0B36";
    hiColor = "#F472B6";
  } else if (/noir|mono|silver|ink/.test(low)) {
    shColor = "#0D0E12";
    hiColor = "#ECEFF4";
  }

  const defIntensity = wantsGlow || wantsChroma ? 65 : 55;
  const defChroma = wantsChroma ? 6 : 2;
  const defScan = wantsScanline ? 45 : 0;
  const defWarp = wantsWarp ? 38 : 0;
  const defTone = wantsTone ? 60 : 18;
  const defGrain = wantsGrain ? 26 : 8;
  const defVig = wantsVig ? 38 : 16;
  const defPoster = wantsPoster ? 6 : 0;

  const params = [
    { name: "Intensity %", type: "scalar", min: 0, max: 150, default: defIntensity },
    { name: "Chroma Split px", type: "scalar", min: 0, max: 32, default: defChroma },
    { name: "Wave / Scanline %", type: "scalar", min: 0, max: 100, default: Math.max(defScan, defWarp) },
    { name: "Tint & Glow %", type: "scalar", min: 0, max: 100, default: defTone },
    { name: "Shadow Tint", type: "color", default: hexToRgba01(shColor) },
    { name: "Highlight Tint", type: "color", default: hexToRgba01(hiColor) },
    { name: "Grain & Vignette %", type: "scalar", min: 0, max: 100, default: Math.max(defGrain, defVig) },
    { name: "Mix %", type: "scalar", min: 0, max: 100, default: 100 }
  ];

  const enableScanFlag = wantsScanline ? "true" : "false";
  const enableWarpFlag = wantsWarp ? "true" : "false";
  const enablePosterLevels = defPoster > 0 ? f32Lit(defPoster) : "(0.0 as f32)";
  const enableGlowBoost = wantsGlow ? f32Lit(0.48) : f32Lit(0.18);

  const effectTs = `import {
  allocScratch,
  clampf,
  expBlurRGB,
  fractf,
  hash21,
  lerpf,
  luma,
  paramF32,
  sampleBilinear,
  smoothstep
} from "../../../src/wasm/common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 14 || width <= 0 || height <= 0) return 1;

  const intensity: f32 = clampf(paramF32(params, 0) / (100.0 as f32), (0.0 as f32), (1.5 as f32));
  const chromaPx: f32 = Mathf.max((0.0 as f32), paramF32(params, 1) * (scale as f32));
  const waveScan: f32 = clampf(paramF32(params, 2) / (100.0 as f32), (0.0 as f32), (1.0 as f32));
  const toneAmt: f32 = clampf(paramF32(params, 3) / (100.0 as f32), (0.0 as f32), (1.0 as f32));

  const shR: f32 = clampf(paramF32(params, 4), (0.0 as f32), (1.0 as f32));
  const shG: f32 = clampf(paramF32(params, 5), (0.0 as f32), (1.0 as f32));
  const shB: f32 = clampf(paramF32(params, 6), (0.0 as f32), (1.0 as f32));

  const hiR: f32 = clampf(paramF32(params, 8), (0.0 as f32), (1.0 as f32));
  const hiG: f32 = clampf(paramF32(params, 9), (0.0 as f32), (1.0 as f32));
  const hiB: f32 = clampf(paramF32(params, 10), (0.0 as f32), (1.0 as f32));

  const grainVig: f32 = clampf(paramF32(params, 12) / (100.0 as f32), (0.0 as f32), (1.0 as f32));
  const mixAmt: f32 = clampf(paramF32(params, 13) / (100.0 as f32), (0.0 as f32), (1.0 as f32));
  if (mixAmt <= (0.0001 as f32)) return 0;

  const count: i32 = width * height;
  const pxBase: usize = pixels as usize;
  const origBytes: usize = (count as usize) * 16;
  const scratchBase: usize = allocScratch(origBytes + (count as usize) * 12 + 48);
  const copyBase: usize = scratchBase;
  const glowBase: usize = scratchBase + origBytes;
  const tapR: usize = glowBase + (count as usize) * 12;
  const tapG: usize = tapR + 16;
  const tapB: usize = tapG + 16;

  memory.copy(copyBase, pxBase, origBytes);

  const glowGain: f32 = ${enableGlowBoost} * intensity;
  for (let i: i32 = 0; i < count; i++) {
    const sp: usize = copyBase + ((i as usize) << 4);
    const gp: usize = glowBase + (i as usize) * 12;
    const a: f32 = load<f32>(sp + 12);
    if (a <= (1e-5 as f32)) {
      store<f32>(gp, (0.0 as f32));
      store<f32>(gp + 4, (0.0 as f32));
      store<f32>(gp + 8, (0.0 as f32));
      continue;
    }
    const r: f32 = load<f32>(sp) / a;
    const g: f32 = load<f32>(sp + 4) / a;
    const b: f32 = load<f32>(sp + 8) / a;
    const y: f32 = luma(r, g, b);
    const m: f32 = smoothstep((0.35 as f32), (0.95 as f32), y) * a * glowGain;
    store<f32>(gp, lerpf(r, hiR, (0.35 as f32)) * m);
    store<f32>(gp + 4, lerpf(g, hiG, (0.35 as f32)) * m);
    store<f32>(gp + 8, lerpf(b, hiB, (0.35 as f32)) * m);
  }
  const rad: f32 = Mathf.max((1.0 as f32), ((10.0 as f32) * intensity) * (scale as f32));
  expBlurRGB(glowBase, width, height, rad, rad);

  const fw: f32 = width as f32;
  const fh: f32 = height as f32;
  const tF: f32 = time as f32;
  const useScan: bool = ${enableScanFlag};
  const useWarp: bool = ${enableWarpFlag};
  const posterLvl: f32 = ${enablePosterLevels};

  for (let y: i32 = 0; y < height; y++) {
    const ny: f32 = ((y as f32) + (0.5 as f32)) / fh;
    const rowWave: f32 = useWarp
      ? Mathf.sin(ny * (22.0 as f32) + tF * (5.5 as f32)) * waveScan * (10.0 as f32) * (scale as f32)
      : (0.0 as f32);
    const scanFactor: f32 = useScan
      ? ((1.0 as f32) - waveScan * (0.38 as f32) * ((0.5 as f32) + (0.5 as f32) * Mathf.sin((y as f32) * (3.14159 as f32))))
      : (1.0 as f32);

    for (let x: i32 = 0; x < width; x++) {
      const idx: i32 = y * width + x;
      const dst: usize = pxBase + ((idx as usize) << 4);
      const orig: usize = copyBase + ((idx as usize) << 4);

      const sx: f32 = (x as f32) + rowWave;
      const sy: f32 = y as f32;
      const shift: f32 = chromaPx * ((0.35 as f32) + (0.65 as f32) * intensity);

      sampleBilinear(copyBase, width, height, sx + shift, sy, tapR);
      sampleBilinear(copyBase, width, height, sx, sy, tapG);
      sampleBilinear(copyBase, width, height, sx - shift, sy, tapB);
      const sA: f32 = load<f32>(orig + 12);
      if (sA <= (1e-5 as f32)) continue;

      const sR: f32 = load<f32>(tapR);
      const sG: f32 = load<f32>(tapG + 4);
      const sB: f32 = load<f32>(tapB + 8);
      let r: f32 = clampf(sR / sA, (0.0 as f32), (2.0 as f32));
      let g: f32 = clampf(sG / sA, (0.0 as f32), (2.0 as f32));
      let b: f32 = clampf(sB / sA, (0.0 as f32), (2.0 as f32));

      if (posterLvl >= (2.0 as f32)) {
        r = Mathf.floor(r * posterLvl + (0.5 as f32)) / posterLvl;
        g = Mathf.floor(g * posterLvl + (0.5 as f32)) / posterLvl;
        b = Mathf.floor(b * posterLvl + (0.5 as f32)) / posterLvl;
      }

      const gp: usize = glowBase + (idx as usize) * 12;
      r = r + load<f32>(gp);
      g = g + load<f32>(gp + 4);
      b = b + load<f32>(gp + 8);

      const lum: f32 = clampf(luma(r, g, b), (0.0 as f32), (1.0 as f32));
      const toneR: f32 = lerpf(shR, hiR, lum);
      const toneG: f32 = lerpf(shG, hiG, lum);
      const toneB: f32 = lerpf(shB, hiB, lum);
      r = lerpf(r, toneR, toneAmt * (0.75 as f32));
      g = lerpf(g, toneG, toneAmt * (0.75 as f32));
      b = lerpf(b, toneB, toneAmt * (0.75 as f32));

      const nx: f32 = ((x as f32) + (0.5 as f32)) / fw - (0.5 as f32);
      const cy: f32 = ny - (0.5 as f32);
      const d2: f32 = nx * nx + cy * cy;
      const vig: f32 = (1.0 as f32) - grainVig * smoothstep((0.08 as f32), (0.52 as f32), d2) * (0.65 as f32);
      const grn: f32 = (hash21(x as f32, y as f32, tF * (24.0 as f32)) - (0.5 as f32)) * grainVig * (0.14 as f32);

      r = clampf((r * scanFactor * vig + grn), (0.0 as f32), (1.0 as f32));
      g = clampf((g * scanFactor * vig + grn), (0.0 as f32), (1.0 as f32));
      b = clampf((b * scanFactor * vig + grn), (0.0 as f32), (1.0 as f32));

      const outR: f32 = lerpf(load<f32>(orig), r * sA, mixAmt);
      const outG: f32 = lerpf(load<f32>(orig + 4), g * sA, mixAmt);
      const outB: f32 = lerpf(load<f32>(orig + 8), b * sA, mixAmt);
      store<f32>(dst, outR);
      store<f32>(dst + 4, outG);
      store<f32>(dst + 8, outB);
    }
  }
  return 0;
}
`;

  return {
    engine: "Offline Procedural AssemblyScript Synthesizer",
    pluginId,
    name: `AI ${cleanTitle}`,
    category: String(opts.category || "Stylize"),
    description: `Synthesized from prompt: "${text}"`,
    params,
    effectTs
  };
}

export async function generateShaderSourceFromPrompt(prompt, opts = {}) {
  const cfg = readGeneratorConfig();
  if (cfg.provider === "offline_heuristic") {
    return buildProceduralEffectSpec(prompt, opts);
  }

  const sysPrompt = `You write zero-import AssemblyScript effect kernels for EffectCraft ABI-1.
Respond ONLY with strict JSON: {"name":"short name","category":"Stylize|Cinematography|Color|Distort|VFX","params":[{"name":"Strength %","type":"scalar","min":0,"max":100,"default":75}],"effectTs":"..."}.
Rules for effectTs:
- First line MUST import only from "../../../src/wasm/common/ec_abi" (available helpers: allocScratch, clampf, lerpf, smoothstep, fractf, luma, hash21(x,y,seed), paramF32, sampleBilinear(src,w,h,fx,fy,outPtr), expBlurRGB).
- Export \`export function ec_render(pixels: i32, width: i32, height: i32, params: i32, nparams: i32, time: f64, scale: f64): i32\`.
- Always cast float literals cleanly with \`as f32\` and use \`Mathf.*\` instead of \`Math.*\`. Return 0 on success.`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    const headers = { "Content-Type": "application/json" };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    const resp = await fetch(cfg.endpointUrl, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.25,
        messages: [
          { role: "system", content: sysPrompt },
          { role: "user", content: `Prompt: ${prompt}\nBuild clean real-time shader.` }
        ]
      })
    });
    clearTimeout(timer);
    if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}`);
    const data = await resp.json();
    const raw = data?.choices?.[0]?.message?.content || "";
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("LLM did not return JSON shader payload");
    const parsed = JSON.parse(jsonMatch[0]);
    if (!parsed.effectTs || !Array.isArray(parsed.params)) throw new Error("Incomplete LLM shader JSON");
    const pluginId = sanitizePluginId(opts.pluginId || parsed.name || prompt);
    return {
      engine: `Local LLM (${cfg.provider}:${cfg.model})`,
      pluginId,
      name: String(parsed.name || "AI Shader").slice(0, 40),
      category: String(parsed.category || "Stylize"),
      description: `LLM-generated from prompt: "${prompt}"`,
      params: parsed.params,
      effectTs: parsed.effectTs
    };
  } catch (err) {
    const fb = buildProceduralEffectSpec(prompt, opts);
    fb.engine = `Offline Fallback (${err.message})`;
    return fb;
  }
}

export function compileAndVerifyShader({
  jobId,
  pluginId,
  name,
  category = "Stylize",
  description = "Prompt-generated ABI-1 WASM effect",
  params = [],
  effectTs,
  outWasmPath = "",
  paramOverrides = {}
}) {
  staticAuditAssemblyScript(effectTs);

  const safeId = sanitizePluginId(pluginId);
  const manifest = {
    id: safeId,
    name: String(name || safeId),
    category: String(category || "Stylize"),
    version: "1.0.0",
    author: "EffectCraft AI Generator",
    description: String(description || ""),
    params
  };

  const buildDir = path.join(TEMP_JOBS_DIR, jobId || `wasm_${Date.now().toString(36)}`, "build");
  fs.mkdirSync(buildDir, { recursive: true });

  const effectPath = path.join(buildDir, "effect.ts");
  const entryPath = path.join(buildDir, "entry.ts");
  const wasmOut = outWasmPath
    ? path.resolve(outWasmPath)
    : path.join(buildDir, `${safeId}.wasm`);
  fs.mkdirSync(path.dirname(wasmOut), { recursive: true });

  const relAbi = path.relative(buildDir, path.join(ROOT, "src", "wasm", "common", "ec_abi")).replace(/\\/g, "/");
  const fixedEffect = effectTs.replace(/["'][^"']*common\/ec_abi["']/g, JSON.stringify(relAbi));
  fs.writeFileSync(effectPath, fixedEffect, "utf8");

  const manifestBytes = Array.from(Buffer.from(JSON.stringify(manifest), "utf8"));
  const entryTs = `import { ec_api_version, ec_alloc } from ${JSON.stringify(relAbi)};
import { ec_render } from "./effect";

export { ec_api_version, ec_alloc, ec_render };

const MANIFEST_DATA_PTR: usize = memory.data<u8>([${manifestBytes.join(",")}]);

export function ec_manifest_ptr(): i32 {
  return MANIFEST_DATA_PTR as i32;
}

export function ec_manifest_len(): i32 {
  return ${manifestBytes.length};
}
`;
  fs.writeFileSync(entryPath, entryTs, "utf8");

  if (!fs.existsSync(ASC_JS)) {
    throw new Error(`AssemblyScript compiler not found at ${ASC_JS}`);
  }
  const relEntry = path.relative(ROOT, entryPath);
  const relOut = path.relative(ROOT, wasmOut);

  const ascRes = spawnSync(
    process.execPath,
    [
      ASC_JS,
      relEntry,
      "--outFile",
      relOut,
      "--runtime",
      "stub",
      "--noAssert",
      "--optimizeLevel",
      "3",
      "--shrinkLevel",
      "1",
      "--use",
      "abort=src/wasm/common/ec_abi/ecAbort",
      "--exportStart",
      ""
    ],
    { cwd: ROOT, encoding: "utf8", timeout: 45000 }
  );

  if (ascRes.status !== 0) {
    throw new Error(`AssemblyScript compile failed:\n${ascRes.stderr || ascRes.stdout}`);
  }

  const wasmBytes = fs.readFileSync(wasmOut);
  const mod = new WebAssembly.Module(wasmBytes);
  const imports = WebAssembly.Module.imports(mod);
  if (imports.length !== 0) {
    throw new Error(`Verification failed: WASM has ${imports.length} forbidden external import(s).`);
  }

  const exportsSet = new Set(WebAssembly.Module.exports(mod).map((e) => e.name));
  for (const reqExp of ["memory", "ec_api_version", "ec_manifest_ptr", "ec_manifest_len", "ec_alloc", "ec_render"]) {
    if (!exportsSet.has(reqExp)) {
      throw new Error(`Verification failed: missing export "${reqExp}"`);
    }
  }

  const inst = new WebAssembly.Instance(mod, {});
  const apiVer = inst.exports.ec_api_version();
  if (apiVer !== 1) {
    throw new Error(`Verification failed: ec_api_version() returned ${apiVer}, expected 1`);
  }

  const mPtr = inst.exports.ec_manifest_ptr();
  const mLen = inst.exports.ec_manifest_len();
  const parsedManifest = JSON.parse(Buffer.from(inst.exports.memory.buffer, mPtr, mLen).toString("utf8"));
  if (!parsedManifest || parsedManifest.id !== safeId || !Array.isArray(parsedManifest.params)) {
    throw new Error("Verification failed: embedded manifest JSON mismatch.");
  }

  // Headless 32x32 synthetic RGBA verification frame render
  const w = 32;
  const h = 32;
  const pxCount = w * h;
  const pxBytes = pxCount * 16;
  const f64Vals = encodeParamBuffer(params, paramOverrides);
  const basePtr = inst.exports.ec_alloc(pxBytes + f64Vals.byteLength);
  const pxPtr = basePtr;
  const paramPtr = basePtr + pxBytes;

  const beforePngBytes = Buffer.alloc(pxCount * 4);
  const afterPngBytes = Buffer.alloc(pxCount * 4);

  {
    const pxView = new Float32Array(inst.exports.memory.buffer, pxPtr, pxCount * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const dx = x / w - 0.5;
        const dy = y / h - 0.5;
        const ring = Math.exp(-(dx * dx + dy * dy) * 14.0);
        const alpha = x === 0 && y === 0 ? 0.0 : Math.min(1.0, 0.25 + ring * 0.75);
        const r = Math.min(1.0, (x / w) * 0.8 + ring * 0.45) * alpha;
        const g = Math.min(1.0, (y / h) * 0.65 + ring * 0.35) * alpha;
        const b = Math.min(1.0, 0.35 + ring * 0.65) * alpha;
        pxView[i * 4] = r;
        pxView[i * 4 + 1] = g;
        pxView[i * 4 + 2] = b;
        pxView[i * 4 + 3] = alpha;

        beforePngBytes[i * 4] = Math.round(r * 255);
        beforePngBytes[i * 4 + 1] = Math.round(g * 255);
        beforePngBytes[i * 4 + 2] = Math.round(b * 255);
        beforePngBytes[i * 4 + 3] = Math.round(alpha * 255);
      }
    }
    const pView = new Float64Array(inst.exports.memory.buffer, paramPtr, f64Vals.length);
    pView.set(f64Vals);
  }

  const rc = inst.exports.ec_render(pxPtr, w, h, paramPtr, f64Vals.length, 0.5, 1.0);
  if (rc !== 0) {
    throw new Error(`Verification failed: ec_render returned non-zero code ${rc}`);
  }

  const outView = new Float32Array(inst.exports.memory.buffer, pxPtr, pxCount * 4);
  let nonZeroDiffs = 0;
  let totalDelta = 0;
  for (let i = 0; i < pxCount * 4; i++) {
    const v = outView[i];
    if (!Number.isFinite(v)) {
      throw new Error(`Verification failed: non-finite float output at component index ${i} (${v})`);
    }
    const bVal = beforePngBytes[i] / 255;
    const d = Math.abs(v - bVal);
    if (d > 0.01) nonZeroDiffs++;
    totalDelta += d;
    afterPngBytes[i] = Math.max(0, Math.min(255, Math.round(v * 255)));
  }

  const beforePng = writeMinimalPngBuffer(w, h, beforePngBytes);
  const afterPng = writeMinimalPngBuffer(w, h, afterPngBytes);
  fs.writeFileSync(path.join(buildDir, "verify_before.png"), beforePng);
  fs.writeFileSync(path.join(buildDir, "verify_after.png"), afterPng);

  return {
    ok: true,
    pluginId: safeId,
    manifest: parsedManifest,
    wasmPath: wasmOut.replace(/\\/g, "/"),
    wasmBytes: wasmBytes.length,
    importsCount: imports.length,
    exportsVerified: ["memory", "ec_api_version", "ec_manifest_ptr", "ec_manifest_len", "ec_alloc", "ec_render"],
    renderCheck: {
      dimensions: "32x32",
      returnCode: rc,
      finitePixels: true,
      changedComponents: nonZeroDiffs,
      avgDelta: Number((totalDelta / (pxCount * 4)).toFixed(4))
    },
    beforeDataUrl: `data:image/png;base64,${beforePng.toString("base64")}`,
    afterDataUrl: `data:image/png;base64,${afterPng.toString("base64")}`,
    effectTs: fixedEffect
  };
}
