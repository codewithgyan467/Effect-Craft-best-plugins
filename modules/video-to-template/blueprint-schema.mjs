import fs from "node:fs";
import path from "node:path";
import { validateMediaUrl, detectPlatform } from "../media-downloader/downloader.mjs";
import { ROOT } from "../../gateway/control-queue.mjs";

export const VALID_MODES = new Set(["heuristic", "vlm"]);
export const VALID_DETECTORS = new Set(["auto", "transnetv2", "pyscenedetect", "ffmpeg_scdet"]);
export const VALID_MOTIONS = new Set(["static", "zoom_in", "zoom_out", "pan", "shake", "velocity"]);
export const VALID_LAYOUTS = new Set(["single", "split_2way", "split_3way", "grid_2x2", "grid_3x3", "pip_reaction"]);
export const VALID_TEXT_ROLES = new Set(["headline", "caption", "badge", "label"]);

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

let cachedSets = null;

export function loadCatalogReferenceSets() {
  if (cachedSets) return cachedSets;
  const catPath = path.join(ROOT, "preview-browser", "public", "catalog.json");
  const sfxPath = path.join(ROOT, "assets", "sfx", "manifest.json");
  const cat = fs.existsSync(catPath) ? JSON.parse(fs.readFileSync(catPath, "utf8")) : [];
  const sfx = fs.existsSync(sfxPath) ? JSON.parse(fs.readFileSync(sfxPath, "utf8")) : [];
  const presetIds = new Set(cat.map((x) => x.id).filter(Boolean));
  const cineIds = new Set(cat.filter((x) => x.category === "Cinematography").map((x) => x.id));
  const transitionIds = new Set(cat.filter((x) => x.category === "Transitions").map((x) => x.id));
  const templateIds = new Set(cat.filter((x) => x.category === "Templates").map((x) => x.id));
  const sfxFiles = new Set(sfx.map((x) => x.file).filter(Boolean));
  cachedSets = { presetIds, cineIds, transitionIds, templateIds, sfxFiles };
  return cachedSets;
}

export function resetCatalogCache() {
  cachedSets = null;
}

export function safeSlug(raw, fallback = "ref_template") {
  const s = String(raw || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36);
  return s || fallback;
}

export function validateReferenceSource({ url = "", localPath = "" }) {
  const cleanUrl = String(url || "").trim();
  const cleanPath = String(localPath || "").trim().replace(/^["']+|["']+$/g, "");
  if (cleanUrl) {
    const validated = validateMediaUrl(cleanUrl);
    return {
      kind: "url",
      url: validated.url,
      platform: validated.platform,
      title: `${validated.platform}_reference`
    };
  }
  if (cleanPath) {
    if (/[`$;|&<>\0]/.test(cleanPath)) {
      throw new Error("Rejected local path containing unsafe characters.");
    }
    const resolved = path.resolve(cleanPath);
    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      throw new Error(`Local reference video not found: ${resolved}`);
    }
    const ext = path.extname(resolved).toLowerCase();
    if (![".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"].includes(ext)) {
      throw new Error(`Unsupported video extension "${ext}".`);
    }
    return {
      kind: "local",
      localPath: resolved,
      platform: "local",
      title: path.basename(resolved, ext)
    };
  }
  throw new Error("Provide either a public video URL (http/https) or a local reference video path.");
}

export function sanitizeHex(val, fallback = "#38BDF8") {
  const s = String(val || "").trim();
  return HEX_RE.test(s) ? s.toUpperCase() : fallback;
}

function clamp(n, lo, hi, fb) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fb;
  return Math.max(lo, Math.min(hi, v));
}

function sanitizeRgbTriplet(arr, fallback) {
  if (!Array.isArray(arr) || arr.length < 3) return fallback;
  return [
    Math.round(clamp(arr[0], 0, 255, fallback[0])),
    Math.round(clamp(arr[1], 0, 255, fallback[1])),
    Math.round(clamp(arr[2], 0, 255, fallback[2]))
  ];
}

export function sanitizeBlueprint(raw, refs = null) {
  const r = refs || loadCatalogReferenceSets();
  if (!raw || typeof raw !== "object") {
    throw new Error("Blueprint must be a JSON object.");
  }

  const m = raw.meta || {};
  const width = Math.round(clamp(m.width, 320, 4096, 1080));
  const height = Math.round(clamp(m.height, 320, 4096, 1920));
  const fps = Math.round(clamp(m.fps, 12, 120, 30));
  const durationSec = Number(clamp(m.durationSec, 0.5, 600, 12).toFixed(2));
  const aspectRatio = m.aspectRatio
    ? String(m.aspectRatio).slice(0, 12)
    : (height > width ? "9:16" : (width === height ? "1:1" : "16:9"));
  const mode = VALID_MODES.has(m.mode) ? m.mode : "heuristic";

  const b = raw.brandKit || {};
  const brandKit = {
    primaryColor: sanitizeHex(b.primaryColor, "#F8FAFC"),
    accentColor: sanitizeHex(b.accentColor, "#38BDF8"),
    bgColor: sanitizeHex(b.bgColor, "#0B0F1A"),
    textColor: sanitizeHex(b.textColor, "#FFFFFF"),
    suggestedFont: String(b.suggestedFont || "Inter").trim().slice(0, 48) || "Inter"
  };

  const cp = raw.colorProfile || {};
  const rawGrade = String(cp.matchedGradePresetId || "cine_kodak_2383");
  const matchedGradePresetId = r.cineIds.has(rawGrade) || r.presetIds.has(rawGrade)
    ? rawGrade
    : "cine_kodak_2383";

  const colorProfile = {
    shadowsRgb: sanitizeRgbTriplet(cp.shadowsRgb, [18, 22, 34]),
    midtonesRgb: sanitizeRgbTriplet(cp.midtonesRgb, [118, 124, 138]),
    highlightsRgb: sanitizeRgbTriplet(cp.highlightsRgb, [226, 224, 218]),
    contrast: Number(clamp(cp.contrast, 0, 2, 1.0).toFixed(2)),
    saturation: Number(clamp(cp.saturation, 0, 2, 1.0).toFixed(2)),
    matchedGradePresetId,
    lutSuggestion: String(cp.lutSuggestion || "Kodak_2383_Print.cube").slice(0, 80)
  };

  const beats = Array.isArray(raw.beats)
    ? raw.beats.map((t) => Number(clamp(t, 0, durationSec, 0).toFixed(3))).filter((t, i, arr) => i === 0 || t > arr[i - 1]).slice(0, 300)
    : [];

  const shotsIn = Array.isArray(raw.shots) && raw.shots.length > 0
    ? raw.shots
    : [{ index: 1, startSec: 0, endSec: durationSec, slotName: "Slot 01", motionStyle: "static", layout: "single" }];

  const shots = shotsIn.slice(0, 80).map((s, idx) => {
    const startSec = Number(clamp(s.startSec, 0, durationSec - 0.05, 0).toFixed(3));
    const endSec = Number(clamp(s.endSec, startSec + 0.1, durationSec, Math.min(durationSec, startSec + 2.0)).toFixed(3));
    const duration = Number((endSec - startSec).toFixed(3));
    const trnCand = String(s.transitionInPresetId || "trn_whip_zoom");
    const transitionInPresetId = idx === 0 && !s.transitionInPresetId
      ? ""
      : (r.transitionIds.has(trnCand) ? trnCand : "trn_whip_zoom");
    const sfxCand = String(s.sfxInFile || "sfx_whoosh_fast.wav");
    const sfxInFile = r.sfxFiles.has(sfxCand) ? sfxCand : "sfx_whoosh_fast.wav";
    const tplCand = String(s.matchedTemplateId || "");
    const matchedTemplateId = tplCand && r.templateIds.has(tplCand) ? tplCand : "";

    const overlays = Array.isArray(s.textOverlays)
      ? s.textOverlays.slice(0, 8).map((o) => ({
          text: String(o?.text || "HEADLINE").trim().slice(0, 120) || "HEADLINE",
          xPct: Number(clamp(o?.xPct, 5, 95, 50).toFixed(1)),
          yPct: Number(clamp(o?.yPct, 8, 92, 50).toFixed(1)),
          widthPct: Number(clamp(o?.widthPct, 15, 96, 80).toFixed(1)),
          role: VALID_TEXT_ROLES.has(o?.role) ? o.role : "headline",
          styleHint: String(o?.styleHint || "clean_sans").slice(0, 32),
          colorHex: sanitizeHex(o?.colorHex, brandKit.textColor)
        }))
      : [];

    return {
      index: idx + 1,
      startSec,
      endSec,
      durationSec: duration,
      slotName: String(s.slotName || `Slot ${String(idx + 1).padStart(2, "0")}`).trim().slice(0, 48),
      motionStyle: VALID_MOTIONS.has(s.motionStyle) ? s.motionStyle : "static",
      layout: VALID_LAYOUTS.has(s.layout) ? s.layout : "single",
      transitionInPresetId,
      sfxInFile,
      matchedTemplateId,
      textOverlays: overlays
    };
  });

  const meta = {
    title: String(m.title || "Link Template").trim().slice(0, 80) || "Link Template",
    sourcePlatform: String(m.sourcePlatform || (raw.sourceUrl ? detectPlatform(new URL(raw.sourceUrl).hostname) : "local")).slice(0, 32),
    fps,
    width,
    height,
    aspectRatio,
    durationSec,
    bpm: Math.round(clamp(m.bpm, 40, 220, 120)),
    mode
  };

  return {
    version: 1,
    meta,
    brandKit,
    colorProfile,
    beats,
    shots
  };
}
