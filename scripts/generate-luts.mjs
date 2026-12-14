import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const LUTS_DIR = path.join(ROOT, "assets", "luts");
fs.mkdirSync(LUTS_DIR, { recursive: true });

const SIZE = 33;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
};
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function scurve(x, contrast, pivot = 0.45, toeLift = 0.0, shoulder = 1.0) {
  const centered = (x - pivot) * contrast;
  const sig = 1 / (1 + Math.exp(-centered * 4.2));
  const lo = 1 / (1 + Math.exp(-(-pivot * contrast) * 4.2));
  const hi = 1 / (1 + Math.exp(-((1 - pivot) * contrast) * 4.2));
  const norm = clamp01((sig - lo) / Math.max(1e-5, hi - lo));
  return clamp01(toeLift + norm * (shoulder - toeLift));
}

function subtractiveDensity(r, g, b, amt) {
  const y = luma(r, g, b);
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  const dark = 1 - amt * sat * 0.24;
  return [
    clamp01(lerp(y, r, 1 + amt * 0.32) * dark),
    clamp01(lerp(y, g, 1 + amt * 0.30) * dark),
    clamp01(lerp(y, b, 1 + amt * 0.28) * dark)
  ];
}

function splitTone(r, g, b, shCol, hiCol, shAmt, hiAmt) {
  const y = luma(r, g, b);
  const shMask = (1 - smoothstep(0.05, 0.52, y)) * shAmt;
  const hiMask = smoothstep(0.48, 0.95, y) * hiAmt;
  return [
    clamp01(r + (shCol[0] - 0.5) * shMask + (hiCol[0] - 0.5) * hiMask),
    clamp01(g + (shCol[1] - 0.5) * shMask + (hiCol[1] - 0.5) * hiMask),
    clamp01(b + (shCol[2] - 0.5) * shMask + (hiCol[2] - 0.5) * hiMask)
  ];
}

const PRESETS = [
  {
    id: "kodak_2383_rec709",
    file: "kodak_2383_rec709.cube",
    title: "Kodak 2383 Print Rec709",
    desc: "Classic 2383 cinema print contrast with deep teal shadows, rich reds, & creamy highlights.",
    grade(r, g, b) {
      let [cr, cg, cb] = subtractiveDensity(r, g, b, 0.42);
      cr = scurve(cr, 1.18, 0.44, 0.012, 0.985);
      cg = scurve(cg, 1.16, 0.45, 0.015, 0.985);
      cb = scurve(cb, 1.14, 0.46, 0.018, 0.975);
      return splitTone(cr, cg, cb, [0.36, 0.52, 0.58], [0.58, 0.52, 0.43], 0.26, 0.24);
    }
  },
  {
    id: "cinestill_800t_rec709",
    file: "cinestill_800t_rec709.cube",
    title: "CineStill 800T Night Tungsten",
    desc: "Cool cyan night shadows balanced with warm amber sodium street highlights.",
    grade(r, g, b) {
      let [cr, cg, cb] = subtractiveDensity(r, g, b, 0.25);
      cr = scurve(cr, 1.10, 0.44, 0.018, 0.985);
      cg = scurve(cg, 1.12, 0.46, 0.020, 0.985);
      cb = scurve(cb, 1.08, 0.44, 0.028, 0.995);
      return splitTone(cr, cg, cb, [0.32, 0.50, 0.65], [0.62, 0.50, 0.38], 0.34, 0.28);
    }
  },
  {
    id: "portra_400_rec709",
    file: "portra_400_rec709.cube",
    title: "Kodak Portra 400 Natural",
    desc: "Luminous natural skin tones, soft highlight shoulder, & delicate pastel editorial warmth.",
    grade(r, g, b) {
      let [cr, cg, cb] = subtractiveDensity(r, g, b, 0.20);
      cr = scurve(cr, 0.98, 0.46, 0.024, 0.99);
      cg = scurve(cg, 0.96, 0.46, 0.022, 0.985);
      cb = scurve(cb, 0.94, 0.46, 0.020, 0.975);
      return splitTone(cr, cg, cb, [0.49, 0.51, 0.48], [0.57, 0.52, 0.44], 0.16, 0.22);
    }
  },
  {
    id: "kodachrome_64_rec709",
    file: "kodachrome_64_rec709.cube",
    title: "Kodachrome 64 Archival Slide",
    desc: "Punchy mid-century archival contrast with deep iron blacks and dense nostalgic warmth.",
    grade(r, g, b) {
      let [cr, cg, cb] = subtractiveDensity(r, g, b, 0.48);
      cr = scurve(cr, 1.24, 0.43, 0.008, 0.98);
      cg = scurve(cg, 1.20, 0.44, 0.009, 0.97);
      cb = scurve(cb, 1.18, 0.46, 0.006, 0.945);
      return splitTone(cr, cg, cb, [0.46, 0.44, 0.38], [0.59, 0.53, 0.41], 0.22, 0.25);
    }
  },
  {
    id: "fuji_eterna_250d",
    file: "fuji_eterna_250d.cube",
    title: "Fuji Eterna 250D Soft Print",
    desc: "Low-contrast documentary film latitude with crisp emerald greens & silky roll-off.",
    grade(r, g, b) {
      let [cr, cg, cb] = subtractiveDensity(r, g, b, 0.14);
      cr = scurve(cr, 0.88, 0.48, 0.032, 0.975);
      cg = scurve(cg, 0.90, 0.48, 0.034, 0.985);
      cb = scurve(cb, 0.89, 0.48, 0.036, 0.978);
      return splitTone(cr, cg, cb, [0.42, 0.52, 0.50], [0.52, 0.52, 0.47], 0.18, 0.14);
    }
  },
  {
    id: "35mm_matte_fade",
    file: "35mm_matte_fade.cube",
    title: "35mm Editorial Matte Fade",
    desc: "Lifted matte charcoal blacks, gentle highlight compression & muted warm cream highlights.",
    grade(r, g, b) {
      let [cr, cg, cb] = subtractiveDensity(r, g, b, 0.12);
      cr = scurve(cr, 0.92, 0.46, 0.068, 0.955);
      cg = scurve(cg, 0.92, 0.46, 0.064, 0.948);
      cb = scurve(cb, 0.90, 0.46, 0.058, 0.928);
      return [cr, cg, cb];
    }
  },
  {
    id: "teal_amber_cinema",
    file: "teal_amber_cinema.cube",
    title: "Teal & Amber Blockbuster Rec709",
    desc: "Modern anamorphic cinema separation pushing shadows teal-slate while holding amber skin highlights.",
    grade(r, g, b) {
      let [cr, cg, cb] = subtractiveDensity(r, g, b, 0.36);
      cr = scurve(cr, 1.15, 0.44, 0.010, 0.99);
      cg = scurve(cg, 1.14, 0.45, 0.012, 0.985);
      cb = scurve(cb, 1.12, 0.45, 0.015, 0.98);
      return splitTone(cr, cg, cb, [0.30, 0.52, 0.62], [0.64, 0.53, 0.38], 0.36, 0.30);
    }
  },
  {
    id: "noir_silver_print",
    file: "noir_silver_print.cube",
    title: "Noir Silver Gelatin Print",
    desc: "Rich selenium-toned monochrome silver gelatin contrast curve for archival photography.",
    grade(r, g, b) {
      const y = clamp01(0.28 * r + 0.62 * g + 0.10 * b);
      const tone = scurve(y, 1.32, 0.43, 0.014, 0.985);
      return [
        clamp01(tone * 1.015),
        clamp01(tone * 1.002),
        clamp01(tone * 0.975)
      ];
    }
  }
];

const manifest = [];
for (const p of PRESETS) {
  const lines = [
    `TITLE "${p.title}"`,
    `LUT_3D_SIZE ${SIZE}`,
    "DOMAIN_MIN 0.0 0.0 0.0",
    "DOMAIN_MAX 1.0 1.0 1.0"
  ];
  for (let b = 0; b < SIZE; b++) {
    const fb = b / (SIZE - 1);
    for (let g = 0; g < SIZE; g++) {
      const fg = g / (SIZE - 1);
      for (let r = 0; r < SIZE; r++) {
        const fr = r / (SIZE - 1);
        const [or, og, ob] = p.grade(fr, fg, fb);
        lines.push(`${or.toFixed(6)} ${og.toFixed(6)} ${ob.toFixed(6)}`);
      }
    }
  }
  const outPath = path.join(LUTS_DIR, p.file);
  fs.writeFileSync(outPath, lines.join("\n") + "\n", "utf8");
  manifest.push({
    id: p.id,
    file: p.file,
    title: p.title,
    size: SIZE,
    desc: p.desc,
    license: "CC0"
  });
}
fs.writeFileSync(path.join(LUTS_DIR, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`Generated ${manifest.length} Rec.709 33x33x33 .cube LUTs in assets/luts/`);
