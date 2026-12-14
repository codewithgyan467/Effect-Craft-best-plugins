import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const STARTER_DIR = path.join(ROOT, "assets", "media", "starter");
fs.mkdirSync(STARTER_DIR, { recursive: true });

const HEADERS = { "User-Agent": "EffectCraftStudioSuite/1.0 (https://github.com/local)" };

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

async function downloadFile(url, dest) {
  const r = await fetch(url, { headers: HEADERS, redirect: "follow" });
  if (!r.ok) throw new Error(`Download HTTP ${r.status} for ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 4096) throw new Error(`File too small (${buf.length} bytes)`);
  fs.writeFileSync(dest, buf);
  return buf.length;
}

// Curated CC0 / Public Domain search queries spanning Pinterest-style Reels aesthetics
const IMAGE_SLOTS = [
  { filename: "01_neon_tokyo.jpg", q: "Neon Tokyo", preferPortrait: true, tag: "Neon / Cyberpunk" },
  { filename: "02_leica_camera.jpg", q: "Analog Camera Leica R7", preferPortrait: true, tag: "Vintage Camera" },
  { filename: "03_mountain_golden.jpg", q: "mountain sunset", preferPortrait: false, tag: "Travel / Golden Hour" },
  { filename: "04_street_portrait.jpg", q: "street fashion portrait", preferPortrait: true, tag: "Editorial Portrait" },
  { filename: "05_vintage_car.jpg", q: "classic vintage car", preferPortrait: false, tag: "Retro Automotive" },
  { filename: "06_dark_academia.jpg", q: "coffee book", preferPortrait: true, tag: "Dark Academia / Cafe" },
  { filename: "07_minimal_arch.jpg", q: "modern concrete architecture", preferPortrait: true, tag: "Minimal Architecture" },
  { filename: "08_paper_parchment.jpg", q: "1918 paper letter", preferPortrait: true, tag: "Mixed Media Paper" }
];

const manifest = [];

for (const slot of IMAGE_SLOTS) {
  const dest = path.join(STARTER_DIR, slot.filename);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 8000) {
    console.log(`Cached: ${slot.filename}`);
    manifest.push({
      id: slot.filename.replace(/\.[^.]+$/, ""),
      name: slot.tag,
      type: "image",
      license: "CC0 / PDM",
      source: "Openverse CC0/PDM",
      file: slot.filename
    });
    continue;
  }

  let picked = null;
  for (let attempt = 0; attempt < 3 && !picked; attempt++) {
    try {
      await sleep(attempt === 0 ? 1100 : 2800);
      const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(slot.q)}&license=cc0,pdm&page_size=10`;
      const d = await fetchJson(url);
      const results = (d.results || []).filter((x) => x.thumbnail && (x.width || 0) >= 480 && (x.height || 0) >= 480);
      if (results.length === 0) continue;
      results.sort((a, b) => {
        const aPort = a.height >= a.width ? 1 : 0;
        const bPort = b.height >= b.width ? 1 : 0;
        const pref = slot.preferPortrait ? bPort - aPort : aPort - bPort;
        return pref !== 0 ? pref : (b.width * b.height - a.width * a.height);
      });
      for (const cand of results) {
        try {
          const bytes = await downloadFile(cand.thumbnail || cand.url, dest);
          picked = cand;
          console.log(`Saved ${slot.filename} (${cand.license}, ${cand.width}x${cand.height}, ${Math.round(bytes / 1024)}KB): ${cand.title}`);
          manifest.push({
            id: slot.filename.replace(/\.[^.]+$/, ""),
            name: `${slot.tag} — ${String(cand.title || slot.q).slice(0, 40)}`,
            type: "image",
            license: String(cand.license || "cc0").toUpperCase(),
            creator: cand.creator || "Public Domain",
            source: "Openverse",
            sourceUrl: cand.foreign_landing_url || cand.url,
            width: cand.width,
            height: cand.height,
            file: slot.filename
          });
          break;
        } catch (dlErr) {
          console.log(`  skip cand (${dlErr.message})`);
        }
      }
    } catch (e) {
      console.log(`Retry ${slot.filename} (${e.message})`);
    }
  }
}

// Fetch 2 verified small Public Domain MP4 video clips from Internet Archive
const VIDEO_CANDIDATES = [
  {
    filename: "09_urban_clouds_loop.mp4",
    name: "Urban / Outdoor Timelapse Clip (PD)",
    url: "https://archive.org/download/dragonflies-and-swallows2025/Dragonflies%20and%20swallows.mp4",
    sourceUrl: "https://archive.org/details/dragonflies-and-swallows2025",
    license: "Public Domain"
  },
  {
    filename: "10_reel_clip_loop.mp4",
    name: "Cinematic Outdoor B-Roll Clip (PD)",
    url: "https://archive.org/download/automatic-videos-january-through-february-11th-2024-by-tinyel/MDG_5947.mp4",
    sourceUrl: "https://archive.org/details/automatic-videos-january-through-february-11th-2024-by-tinyel",
    license: "Public Domain"
  }
];

for (const v of VIDEO_CANDIDATES) {
  const dest = path.join(STARTER_DIR, v.filename);
  if (!fs.existsSync(dest) || fs.statSync(dest).size < 20000) {
    try {
      const bytes = await downloadFile(v.url, dest);
      console.log(`Saved ${v.filename} (${v.license}, ${Math.round(bytes / 1024)}KB)`);
    } catch (e) {
      console.log(`Video skip ${v.filename}: ${e.message}`);
      continue;
    }
  }
  manifest.push({
    id: v.filename.replace(/\.[^.]+$/, ""),
    name: v.name,
    type: "video",
    license: v.license,
    creator: "Internet Archive PD",
    source: "Internet Archive",
    sourceUrl: v.sourceUrl,
    file: v.filename
  });
}

fs.writeFileSync(path.join(STARTER_DIR, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`\nStarter pack ready: ${manifest.length} open-source media items in assets/media/starter/`);
