import fs from "node:fs";

const CAT_PATH = "preview-browser/public/catalog.json";
const catalog = JSON.parse(fs.readFileSync(CAT_PATH, "utf8"));

const HINT_BY_KEY = {
  threshold: "Controls how bright pixels must be before the effect reacts.",
  threshLow: "Minimum brightness or level before the effect starts sorting.",
  threshHigh: "Maximum brightness ceiling where sorting or bloom stops.",
  radius: "Higher values spread the glow or blur across a wider area.",
  softness: "Feathers hard edges smoothly so transitions blend naturally.",
  exposure: "Controls overall brightness boost of light rays or glow.",
  intensity: "Controls overall strength of the applied effect.",
  boost: "Amplifies specular highlights into bright iris bokeh discs.",
  blurAmt: "Adjusts how blurry or dreamy the frame becomes.",
  blurPeak: "Peak blur strength right at the transition midpoint.",
  amount: "Overall intensity of displacement, shake, or distortion.",
  strength: "Controls distortion, glow, or color separation intensity.",
  mix: "Blends between the original video (0%) and full effect (100%).",
  animSpeed: "Higher speed plays animations faster; lower slows them down.",
  angleDeg: "Direction angle in degrees for streaks, smears, or shadows.",
  curvature: "Bends the motion smear along a curved arc instead of straight.",
  fontScale: "Scales typography size up or down while staying crisp.",
  cardScale: "Scales the whole card graphic proportionally.",
  posY: "Vertical screen placement (15% near top, 50% center, 85% lower).",
  headline: "Main large display text shown in the title or card.",
  subtitle: "Supporting secondary line placed under the headline.",
  textColor: "Primary text fill color.",
  accentColor: "Secondary highlight, pill, or glow accent color.",
  strokeColor: "Outline color around letters for contrast on busy backgrounds.",
  strokeWidth: "Thickness of the outline border around text.",
  enableShadow: "Adds a soft dark shadow underneath for easy legibility.",
  enableGlow: "Adds a subtle neon glow halo around bright elements.",
  choke_px: "Negative values shrink cutout edges inward to remove halo fringes.",
  chokePx: "Negative values shrink cutout edges inward to remove halo fringes.",
  inpaintRad: "Replaces fringed border pixels with clean interior subject colors.",
  suppress: "Removes green or blue color spill from edges while preserving skin tones.",
  wrapWidth: "Controls how far ambient background light bleeds onto subject edges.",
  vignette: "Darkens frame corners gently to draw attention toward the center.",
  zStep: "Depth gap in pixels placed between stacked 3D layers.",
  gravity: "Downward acceleration or spring stiffness for physics motion.",
  bouncePct: "How much bounce energy remains after hitting the floor (0-92%).",
  staggerFrames: "Delay in frames between consecutive split words or layers."
};

function buildHint(f) {
  if (HINT_BY_KEY[f.key]) return HINT_BY_KEY[f.key];
  const lbl = String(f.label || f.key);
  if (f.type === "color") return `Pick a custom hex color for ${lbl.toLowerCase()}.`;
  if (f.type === "media") return "Leave blank for starter artwork, paste a path, or click Use Pinned.";
  if (f.type === "select") return `Choose between built-in styles for ${lbl.toLowerCase()}.`;
  if (f.type === "toggle") return `Turn ${lbl.toLowerCase()} on or off.`;
  if (f.type === "text") return `Type custom words for ${lbl.toLowerCase()}.`;
  if (f.type === "range") {
    if (/opacity|alpha/i.test(lbl)) return "Adjust transparency from invisible (0%) to solid (100%).";
    if (/seed/i.test(lbl)) return "Change number to get a different random pattern layout.";
    if (/fps|rate/i.test(lbl)) return "Controls playback step rate for stop-motion / film cadence.";
    return `Adjust ${lbl.toLowerCase()} between ${f.min} and ${f.max}.`;
  }
  return `Customize ${lbl.toLowerCase()}.`;
}

function toSimpleLabel(f) {
  let s = String(f.label || f.key);
  s = s
    .replace(/\s+px\b/i, " (px)")
    .replace(/\s+deg\b/i, " Angle")
    .replace(/\s+sec\b/i, " (sec)")
    .replace(/\bInpaint Radius\b/i, "Edge Clean Blur")
    .replace(/\bThreshold Low %\b/i, "Dark Cutoff %")
    .replace(/\bThreshold High %\b/i, "Bright Cutoff %")
    .replace(/\bChoke px\b/i, "Edge Shrink / Grow")
    .replace(/\bTilt-Shift Focus Y %\b/i, "Sharp Focus Height %")
    .replace(/\bLuma Preserve %\b/i, "Keep Brightness %");
  return s;
}

for (const it of catalog) {
  const fields = it.schema || [];
  const g0 = fields[0] ? fields[0].group : "";
  let simpleBudget = 0;
  for (const f of fields) {
    f.hint = buildHint(f);
    f.simpleLabel = toSimpleLabel(f);
    const isEasyGroup = (f.group === "Text & Copy" || f.group === "Media Slots" || f.group === g0);
    if (isEasyGroup && (f.group === "Text & Copy" || f.group === "Media Slots" || simpleBudget < 5)) {
      f.simple = true;
      simpleBudget++;
    } else {
      f.simple = false;
    }
  }
}

fs.writeFileSync(CAT_PATH, JSON.stringify(catalog, null, 2), "utf8");
console.log(`Enriched ${catalog.length} catalog items with hints & simple flags.`);
