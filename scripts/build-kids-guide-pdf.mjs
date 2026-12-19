import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT_PDF = path.join(ROOT, "EffectCraft_Studio_Kids_Step_By_Step_Guide.pdf");
const TMP_HTML = path.join(ROOT, "temp", "kids-guide-print.html");

const CHROME_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
];

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Could not find Chrome or Edge executable to render PDF.");
}

const CSS = `
  @page {
    size: A4 portrait;
    margin: 0;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    font-family: "Segoe UI", "Inter", system-ui, -apple-system, sans-serif;
    background: #ffffff;
    color: #161b26;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 15mm 15mm 14mm;
    position: relative;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
    background: #faf8f3;
    display: flex;
    flex-direction: column;
    gap: 11px;
  }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .cover {
    background: linear-gradient(155deg, #0d1629 0%, #14223d 55%, #1c3154 100%);
    color: #f8fafc;
    justify-content: space-between;
    padding: 20mm 18mm 18mm;
  }
  .cover-top-tag {
    display: inline-block;
    background: #f59e0b;
    color: #111827;
    font-weight: 800;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding: 6px 14px;
    border-radius: 999px;
  }
  .cover h1 {
    font-size: 40px;
    line-height: 1.08;
    font-weight: 900;
    letter-spacing: -0.02em;
    margin-top: 14px;
    color: #ffffff;
  }
  .cover-accent { color: #38bdf8; }
  .cover-sub {
    font-size: 16px;
    line-height: 1.5;
    color: #cbd5e1;
    margin-top: 12px;
    max-width: 155mm;
  }
  .cover-art {
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid rgba(148, 163, 184, 0.25);
    border-radius: 18px;
    padding: 16px;
  }
  .cover-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }
  .cstat {
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(148, 163, 184, 0.28);
    border-radius: 12px;
    padding: 12px 14px;
    text-align: center;
  }
  .cstat strong {
    display: block;
    font-size: 26px;
    font-weight: 900;
    color: #facc15;
    line-height: 1.1;
  }
  .cstat span {
    display: block;
    font-size: 11px;
    color: #cbd5e1;
    margin-top: 3px;
    font-weight: 600;
  }
  .cover-foot {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: #94a3b8;
    border-top: 1px solid rgba(148, 163, 184, 0.24);
    padding-top: 10px;
  }

  .hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 2.5px solid #162033;
    padding-bottom: 7px;
  }
  .hdr-left { display: flex; flex-direction: column; gap: 2px; }
  .ch-tag {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #0284c7;
  }
  .hdr h2 {
    font-size: 22px;
    font-weight: 900;
    letter-spacing: -0.015em;
    color: #0f172a;
    line-height: 1.15;
  }
  .pg-pill {
    background: #0f172a;
    color: #facc15;
    font-weight: 800;
    font-size: 11px;
    padding: 5px 11px;
    border-radius: 999px;
    white-space: nowrap;
  }

  .lead {
    background: #e0f2fe;
    border-left: 5px solid #0284c7;
    border-radius: 0 10px 10px 0;
    padding: 9px 13px;
    font-size: 12.8px;
    line-height: 1.45;
    color: #0c4a6e;
  }
  .lead strong { color: #082f49; }

  .card {
    background: #ffffff;
    border: 1.8px solid #d5dce6;
    border-radius: 12px;
    padding: 11px 13px;
  }
  .card-sky { border-color: #38bdf8; background: #f0f9ff; }
  .card-amber { border-color: #f59e0b; background: #fffbeb; }
  .card-mint { border-color: #10b981; background: #ecfdf5; }
  .card-rose { border-color: #f43f5e; background: #fff1f2; }
  .card-dark { background: #0f172a; border-color: #0f172a; color: #f8fafc; }

  .card h3 {
    font-size: 13.5px;
    font-weight: 800;
    color: #0f172a;
    margin-bottom: 4px;
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .card-dark h3 { color: #facc15; }
  .card p, .card li {
    font-size: 11.4px;
    line-height: 1.42;
    color: #334155;
  }
  .card-dark p { color: #cbd5e1; }
  .card ul, .card ol { padding-left: 16px; margin-top: 4px; }
  .card li { margin-bottom: 3px; }

  .num-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 999px;
    background: #0284c7;
    color: #ffffff;
    font-size: 11px;
    font-weight: 900;
    flex-shrink: 0;
  }
  .nb-amber { background: #d97706; }
  .nb-mint { background: #059669; }
  .nb-rose { background: #e11d48; }
  .nb-navy { background: #0f172a; }

  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
  .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .flex-col { display: flex; flex-direction: column; gap: 8px; }

  .svg-box {
    background: #ffffff;
    border: 1.8px solid #d5dce6;
    border-radius: 12px;
    padding: 8px;
    text-align: center;
  }
  .svg-box svg { width: 100%; height: auto; display: block; }
  .svg-cap {
    font-size: 10px;
    font-weight: 700;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-top: 4px;
  }

  .room-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }
  .room {
    background: #ffffff;
    border: 1.6px solid #cbd5e1;
    border-left: 5px solid #0284c7;
    border-radius: 9px;
    padding: 8px 10px;
  }
  .r-amber { border-left-color: #d97706; }
  .r-mint { border-left-color: #059669; }
  .r-rose { border-left-color: #e11d48; }
  .r-violet { border-left-color: #7c3aed; }
  .r-navy { border-left-color: #0f172a; }
  .room strong { display: block; font-size: 12px; color: #0f172a; margin-bottom: 2px; }
  .room span { display: block; font-size: 10.6px; color: #475569; line-height: 1.35; }
  .room em { display: block; font-style: normal; font-size: 10px; color: #0284c7; font-weight: 700; margin-top: 3px; }

  .tip-strip {
    background: #fef3c7;
    border: 1.6px solid #f59e0b;
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 11px;
    color: #78350f;
    line-height: 1.38;
  }
  .tip-strip strong { color: #451a03; }

  .tbl {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.8px;
    background: #ffffff;
    border-radius: 10px;
    overflow: hidden;
    border: 1.5px solid #cbd5e1;
  }
  .tbl th {
    background: #0f172a;
    color: #f8fafc;
    text-align: left;
    padding: 6px 9px;
    font-size: 10.5px;
    font-weight: 800;
  }
  .tbl td {
    padding: 6px 9px;
    border-top: 1px solid #e2e8f0;
    color: #334155;
    line-height: 1.34;
    vertical-align: top;
  }
  .tbl tr:nth-child(even) td { background: #f8fafc; }
  .tbl strong { color: #0f172a; }

  .keycap {
    display: inline-block;
    background: #0f172a;
    color: #facc15;
    font-family: Consolas, monospace;
    font-size: 10.5px;
    font-weight: 800;
    padding: 2px 7px;
    border-radius: 5px;
    white-space: nowrap;
  }
  .code-pill {
    display: inline-block;
    background: #e2e8f0;
    color: #0f172a;
    font-family: Consolas, monospace;
    font-size: 10px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 4px;
  }
  .ftr {
    margin-top: auto;
    display: flex;
    justify-content: space-between;
    font-size: 9.5px;
    color: #64748b;
    border-top: 1px solid #cbd5e1;
    padding-top: 6px;
  }
  .mod-card {
    background: #ffffff;
    border: 1.6px solid #cbd5e1;
    border-top: 4px solid #0284c7;
    border-radius: 10px;
    padding: 8px 10px;
  }
  .mod-card h4 { font-size: 11.4px; font-weight: 800; color: #0f172a; margin-bottom: 2px; }
  .mod-card p { font-size: 10.1px; color: #475569; line-height: 1.34; }
  .mod-off {
    display: inline-block;
    background: #e2e8f0;
    color: #334155;
    font-size: 9px;
    font-weight: 800;
    padding: 1px 6px;
    border-radius: 99px;
    margin-bottom: 3px;
  }
  .mc-a { border-top-color: #d97706; }
  .mc-m { border-top-color: #059669; }
  .mc-r { border-top-color: #e11d48; }
  .mc-v { border-top-color: #7c3aed; }
  .dict-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 7px;
  }
  .dict-item {
    background: #ffffff;
    border: 1.4px solid #cbd5e1;
    border-radius: 8px;
    padding: 7px 9px;
  }
  .dict-item strong { font-size: 11px; color: #0284c7; display: block; margin-bottom: 2px; }
  .dict-item span { font-size: 10.2px; color: #334155; line-height: 1.33; }
  .shortcut-bar {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }
  .sc-tile {
    background: #0f172a;
    color: #f8fafc;
    border-radius: 9px;
    padding: 9px 8px;
    text-align: center;
  }
  .sc-tile .k {
    display: inline-block;
    background: #facc15;
    color: #0f172a;
    font-family: Consolas, monospace;
    font-weight: 900;
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 5px;
    margin-bottom: 4px;
  }
  .sc-tile span { display: block; font-size: 9.8px; color: #cbd5e1; }
  .mt-4 { margin-top: 4px; }
`;

function ftr(pg) {
  return `<div class="ftr"><span>EffectCraft Studio Suite — Kids &amp; Beginners Illustrated Manual</span><span>Page ${pg} of 12</span></div>`;
}

function hdr(ch, title, pg) {
  return `<div class="hdr"><div class="hdr-left"><span class="ch-tag">${ch}</span><h2>${title}</h2></div><span class="pg-pill">Page ${pg} / 12</span></div>`;
}

const PAGES = `
<!-- PAGE 1: COVER -->
<section class="page cover">
  <div>
    <span class="cover-top-tag">Super Easy Visual Manual · Illustrated Edition</span>
    <h1>EffectCraft Studio<br><span class="cover-accent">Kids &amp; Beginners</span><br>Step-by-Step Guide</h1>
    <p class="cover-sub">Zero scary words. Zero math. Just big colorful pictures, simple diagrams, and 1-2-3 steps so even a 4-year-old or first-time creator can make movie-level videos in minutes.</p>
  </div>

  <div class="cover-art">
    <svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="680" height="230" rx="14" fill="#0b1220"/>
      <!-- Paper / Video Clip -->
      <rect x="34" y="62" width="150" height="106" rx="12" fill="#1e293b" stroke="#94a3b8" stroke-width="3"/>
      <rect x="48" y="76" width="122" height="62" rx="6" fill="#334155"/>
      <circle cx="80" cy="98" r="10" fill="#facc15"/>
      <polygon points="54,132 96,102 126,120 150,94 166,132" fill="#38bdf8"/>
      <text x="109" y="156" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="700">1. YOUR CLIP</text>

      <!-- Arrow 1 -->
      <path d="M 198 115 L 242 115" stroke="#facc15" stroke-width="6" stroke-linecap="round"/>
      <polygon points="240,103 258,115 240,127" fill="#facc15"/>

      <!-- Magic Toy Box -->
      <rect x="266" y="48" width="150" height="134" rx="16" fill="#0284c7" stroke="#7dd3fc" stroke-width="4"/>
      <rect x="284" y="68" width="52" height="36" rx="7" fill="#facc15"/>
      <rect x="346" y="68" width="52" height="36" rx="7" fill="#34d399"/>
      <rect x="284" y="114" width="52" height="36" rx="7" fill="#f472b6"/>
      <rect x="346" y="114" width="52" height="36" rx="7" fill="#a78bfa"/>
      <text x="341" y="170" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="800">2. STUDIO BOX</text>

      <!-- Arrow 2 -->
      <path d="M 430 115 L 474 115" stroke="#34d399" stroke-width="6" stroke-linecap="round"/>
      <polygon points="472,103 490,115 472,127" fill="#34d399"/>

      <!-- Awesome Final Movie -->
      <rect x="498" y="54" width="148" height="122" rx="14" fill="#172554" stroke="#34d399" stroke-width="4"/>
      <polygon points="556,88 556,142 602,115" fill="#facc15"/>
      <circle cx="522" cy="76" r="5" fill="#f472b6"/>
      <circle cx="622" cy="74" r="7" fill="#38bdf8"/>
      <circle cx="614" cy="148" r="5" fill="#34d399"/>
      <text x="572" y="164" text-anchor="middle" fill="#a7f3d0" font-size="12" font-weight="800">3. WOW VIDEO!</text>

      <!-- Bottom caption -->
      <text x="340" y="210" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="600">EffectCraft = Blank Paper   |   This Plugin = Stickers, Movie Camera, Glow Paint &amp; Free Sounds</text>
    </svg>
  </div>

  <div>
    <div class="cover-stats">
      <div class="cstat"><strong>339 / 343</strong><span>Ready Looks &amp; Templates</span></div>
      <div class="cstat"><strong>75</strong><span>Fast Native WASM Effects</span></div>
      <div class="cstat"><strong>768</strong><span>Instant Chart Combos</span></div>
      <div class="cstat"><strong>77</strong><span>Free No-Copyright Sounds</span></div>
      <div class="cstat"><strong>11</strong><span>Starter Kit Edit Recipes</span></div>
      <div class="cstat"><strong>8</strong><span>Opt-In Extra Power Tools</span></div>
    </div>
    <div class="cover-foot mt-4">
      <span>100% Free &amp; Open-Source Edition · Works Offline on Windows</span>
      <span>EffectCraft Stable (v0.10.0) &amp; Canary (v0.26.0+)</span>
    </div>
  </div>
</section>

<!-- PAGE 2: 3-STEP MAGIC START -->
<section class="page">
  ${hdr("Chapter 1 · Start Here", "Use the Whole Plugin in 3 Tiny Steps", 2)}
  <div class="lead">
    <strong>Pretend EffectCraft is a blank drawing paper.</strong> This Studio Browser is your giant toy box filled with stickers, glow paint, movie cameras, bouncing words, and sound toys!
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 185" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="14" width="194" height="148" rx="14" fill="#f0f9ff" stroke="#0284c7" stroke-width="3"/>
      <circle cx="103" cy="42" r="18" fill="#0284c7"/>
      <text x="103" y="48" text-anchor="middle" fill="#fff" font-size="18" font-weight="900">1</text>
      <text x="103" y="78" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="800">Pick a Video Clip</text>
      <rect x="34" y="90" width="138" height="36" rx="7" fill="#0f172a"/>
      <text x="103" y="113" text-anchor="middle" fill="#38bdf8" font-size="11" font-weight="700">Add Test Video</text>
      <text x="103" y="144" text-anchor="middle" fill="#475569" font-size="10">Or click your clip in timeline</text>

      <path d="M 206 88 L 233 88" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>
      <polygon points="231,80 243,88 231,96" fill="#0f172a"/>

      <rect x="247" y="14" width="188" height="148" rx="14" fill="#fffbeb" stroke="#d97706" stroke-width="3"/>
      <circle cx="341" cy="42" r="18" fill="#d97706"/>
      <text x="341" y="48" text-anchor="middle" fill="#fff" font-size="18" font-weight="900">2</text>
      <text x="341" y="78" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="800">Click Any Box</text>
      <rect x="271" y="90" width="64" height="38" rx="6" fill="#fde68a" stroke="#b45309" stroke-width="1.5"/>
      <rect x="346" y="90" width="64" height="38" rx="6" fill="#a7f3d0" stroke="#047857" stroke-width="1.5"/>
      <text x="303" y="113" text-anchor="middle" fill="#78350f" font-size="9.5" font-weight="800">GLOW</text>
      <text x="378" y="113" text-anchor="middle" fill="#065f46" font-size="9.5" font-weight="800">TITLE</text>
      <text x="341" y="144" text-anchor="middle" fill="#475569" font-size="10">Hover mouse to watch preview</text>

      <path d="M 441 88 L 468 88" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>
      <polygon points="466,80 478,88 466,96" fill="#0f172a"/>

      <rect x="482" y="14" width="192" height="148" rx="14" fill="#ecfdf5" stroke="#059669" stroke-width="3"/>
      <circle cx="578" cy="42" r="18" fill="#059669"/>
      <text x="578" y="48" text-anchor="middle" fill="#fff" font-size="18" font-weight="900">3</text>
      <text x="578" y="78" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="800">Apply It!</text>
      <rect x="506" y="90" width="144" height="36" rx="7" fill="#0284c7"/>
      <text x="578" y="113" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="800">Put On My Video</text>
      <text x="578" y="144" text-anchor="middle" fill="#475569" font-size="10">Mistake? Click Undo (Oops!)</text>
    </svg>
    <div class="svg-cap">Figure 1 — The Only 3 Steps You Need To Remember Forever</div>
  </div>

  <div class="grid-2">
    <div class="card card-sky">
      <h3><span class="num-badge">A</span> How To Turn Everything ON (First Time)</h3>
      <ol>
        <li>Double-click <span class="code-pill">launch-visual-browser.bat</span> inside your plugin folder (or run <span class="code-pill">npm start -- --stable</span>).</li>
        <li>Your web browser opens the colorful Studio Hub automatically!</li>
        <li>Look at the top-right badge: green means connected to EffectCraft.</li>
        <li>Click <strong>Load 71 Effects</strong> once (our Auto-Loader usually flips this switch for you automatically in 2 seconds!).</li>
      </ol>
    </div>
    <div class="card card-amber">
      <h3><span class="num-badge nb-amber">B</span> Safe Practice Before Changing Anything</h3>
      <ul>
        <li><strong>Sneak Peek (Safe):</strong> Tests an effect on ONE picture frame without messing up your timeline!</li>
        <li><strong>Before / After Slider:</strong> Drag the middle line left and right like a car windshield wiper.</li>
        <li><strong>Undo (Oops!):</strong> Made something silly? Click <strong>Undo (Oops!)</strong> at the top right — it puts everything right back!</li>
        <li><strong>Add Test Video:</strong> Don't have footage yet? One click drops a free practice photo into EffectCraft!</li>
      </ul>
    </div>
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="10" width="664" height="100" rx="12" fill="#0f172a"/>
      <text x="26" y="34" fill="#facc15" font-size="12" font-weight="800">WHOA! DON'T FORGET THE "POWER SWITCH"</text>
      <!-- Switch OFF -->
      <rect x="26" y="48" width="128" height="44" rx="22" fill="#334155"/>
      <circle cx="50" cy="70" r="16" fill="#94a3b8"/>
      <text x="102" y="74" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="700">OFF</text>
      <path d="M 166 70 L 210 70" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
      <polygon points="208,62 222,70 208,78" fill="#38bdf8"/>
      <!-- Switch ON -->
      <rect x="232" y="48" width="142" height="44" rx="22" fill="#059669"/>
      <circle cx="350" cy="70" r="16" fill="#ffffff"/>
      <text x="292" y="74" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">LOAD 71 FX</text>
      <!-- Result -->
      <text x="388" y="64" fill="#f8fafc" font-size="11.2" font-weight="700">Turns on native .wasm filters:</text>
      <text x="388" y="81" fill="#7dd3fc" font-size="9.4">Deep Glow · Fire · Lightning · Glass · ACES · IMAX · Portals</text>
    </svg>
    <div class="svg-cap">Figure 2 — Flip "Load 71 Effects" Once So Every Glow, Fire Blast &amp; Film Color Works</div>
  </div>

  <div class="tip-strip">
    <strong>Caveman Tip:</strong> If you ever feel lost, click the bright <strong>? Start Here</strong> button at the top-left of the browser and type any word (like <em>glow</em>, <em>photo</em>, <em>sound</em>, or <em>chart</em>) to jump right to the answer!
  </div>
  ${ftr(2)}
</section>

<!-- PAGE 3: SCREEN MAP & 3-TIER SWITCHER -->
<section class="page">
  ${hdr("Chapter 2 · Controls Map", "Know the Top Bar &amp; Pick Your Comfort Level", 3)}
  <div class="lead">
    <strong>Never get scared by 100 buttons!</strong> Start in <strong>Simple</strong> mode — it hides all complicated pro dials until you ask for them.
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 198" xmlns="http://www.w3.org/2000/svg">
      <!-- Fake browser window -->
      <rect x="8" y="8" width="664" height="182" rx="12" fill="#0b1220" stroke="#334155" stroke-width="2.5"/>
      <!-- Row 1 Tabs -->
      <rect x="20" y="20" width="640" height="36" rx="8" fill="#162033"/>
      <rect x="26" y="26" width="76" height="24" rx="5" fill="#f59e0b"/>
      <text x="64" y="42" text-anchor="middle" fill="#0f172a" font-size="9" font-weight="900">? Start Here</text>
      <rect x="108" y="26" width="84" height="24" rx="5" fill="#0284c7"/>
      <text x="150" y="42" text-anchor="middle" fill="#fff" font-size="8.5" font-weight="800">Looks &amp; Tpl</text>
      <rect x="198" y="26" width="70" height="24" rx="5" fill="#1e293b"/>
      <text x="233" y="42" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">Infographics</text>
      <rect x="274" y="26" width="66" height="24" rx="5" fill="#1e293b"/>
      <text x="307" y="42" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">Grid Studio</text>
      <rect x="346" y="26" width="62" height="24" rx="5" fill="#1e293b"/>
      <text x="377" y="42" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">Starter Kits</text>
      <rect x="414" y="26" width="68" height="24" rx="5" fill="#1e293b"/>
      <text x="448" y="42" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">Beats/Speed</text>
      <rect x="488" y="26" width="62" height="24" rx="5" fill="#1e293b"/>
      <text x="519" y="42" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">Cam/Cutout</text>
      <rect x="556" y="26" width="98" height="24" rx="5" fill="#1e293b"/>
      <text x="605" y="42" text-anchor="middle" fill="#cbd5e1" font-size="8" font-weight="700">SFX · Cap · Save · Media</text>

      <!-- Row 2 Utility Bar -->
      <rect x="20" y="66" width="640" height="36" rx="8" fill="#1e293b"/>
      <rect x="28" y="72" width="84" height="24" rx="5" fill="#059669"/>
      <text x="70" y="88" text-anchor="middle" fill="#fff" font-size="8.5" font-weight="800">Extra Tools (0)</text>
      <rect x="119" y="72" width="84" height="24" rx="5" fill="#334155"/>
      <text x="161" y="88" text-anchor="middle" fill="#f8fafc" font-size="8.5" font-weight="700">Colors &amp; Font</text>
      <rect x="210" y="72" width="82" height="24" rx="5" fill="#334155"/>
      <text x="251" y="88" text-anchor="middle" fill="#a7f3d0" font-size="8.5" font-weight="700">Auto Sound: ON</text>
      <rect x="299" y="72" width="70" height="24" rx="5" fill="#334155"/>
      <text x="334" y="88" text-anchor="middle" fill="#fde68a" font-size="8.5" font-weight="700">Speed &amp; Fix</text>
      <rect x="377" y="72" width="128" height="24" rx="5" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
      <text x="441" y="88" text-anchor="middle" fill="#7dd3fc" font-size="8" font-weight="800">Simple | Creator | Cinema</text>
      <rect x="512" y="72" width="72" height="24" rx="5" fill="#334155"/>
      <text x="548" y="88" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700">Ctrl+Space</text>
      <rect x="591" y="72" width="62" height="24" rx="5" fill="#0284c7"/>
      <text x="622" y="88" text-anchor="middle" fill="#fff" font-size="8.5" font-weight="800">Undo</text>

      <!-- Callout lines & plain labels -->
      <line x1="70" y1="102" x2="70" y2="124" stroke="#34d399" stroke-width="2"/>
      <text x="70" y="138" text-anchor="middle" fill="#a7f3d0" font-size="9.5" font-weight="700">8 Optional Pro</text>
      <text x="70" y="150" text-anchor="middle" fill="#94a3b8" font-size="8.5">Add-ons (OFF)</text>

      <line x1="205" y1="102" x2="205" y2="124" stroke="#38bdf8" stroke-width="2"/>
      <text x="205" y="138" text-anchor="middle" fill="#7dd3fc" font-size="9.5" font-weight="700">Your Brand Colors</text>
      <text x="205" y="150" text-anchor="middle" fill="#94a3b8" font-size="8.5">+ Auto Whooshes</text>

      <line x1="334" y1="102" x2="334" y2="124" stroke="#facc15" stroke-width="2"/>
      <text x="334" y="138" text-anchor="middle" fill="#fde68a" font-size="9.5" font-weight="700">Stop Lag &amp; Repair</text>
      <text x="334" y="150" text-anchor="middle" fill="#94a3b8" font-size="8.5">Draft / Text / Clean</text>

      <line x1="441" y1="102" x2="441" y2="124" stroke="#38bdf8" stroke-width="2"/>
      <text x="441" y="138" text-anchor="middle" fill="#7dd3fc" font-size="9.5" font-weight="700">3-Tier Difficulty</text>
      <text x="441" y="150" text-anchor="middle" fill="#94a3b8" font-size="8.5">Pick Your Level</text>

      <line x1="585" y1="102" x2="585" y2="124" stroke="#f472b6" stroke-width="2"/>
      <text x="585" y="138" text-anchor="middle" fill="#fbcfe8" font-size="9.5" font-weight="700">Search &amp; Oops!</text>
      <text x="585" y="150" text-anchor="middle" fill="#94a3b8" font-size="8.5">Fast Jump / Undo</text>

      <text x="340" y="177" text-anchor="middle" fill="#64748b" font-size="9.5">Every single button shows a plain English tip when you rest your mouse on it!</text>
    </svg>
    <div class="svg-cap">Figure 3 — Where Every Important Button Lives in the Top Bar</div>
  </div>

  <div class="grid-3">
    <div class="card card-mint">
      <h3><span class="num-badge nb-mint">1</span> Simple (Kids Default)</h3>
      <p><strong>Best for day one!</strong> Shows only <strong>3 to 5 easy sliders</strong> with plain-English tooltips. Hides scary color scopes and pro math knobs.</p>
    </div>
    <div class="card card-sky">
      <h3><span class="num-badge">2</span> Creator Pro</h3>
      <p>Unlocks <strong>every template slider</strong>, the <strong>Pro Graph Curve Editor</strong> (20+ curves), and the <strong>SVG Logo Importer</strong> (turn vector icons into shapes).</p>
    </div>
    <div class="card card-amber">
      <h3><span class="num-badge nb-amber">3</span> Cinema Studio</h3>
      <p>Unlocks <strong>Live Video Scopes</strong> (brightness waveform, RGB parade, skin-tone vectorscope) and Hollywood film/VFX parameters (ACES, IMAX 65mm).</p>
    </div>
  </div>

  <div class="grid-2">
    <div class="card">
      <h3>Colors &amp; Font (Project Brand Kit)</h3>
      <p>Pick your channel font + 2 main colors <strong>once</strong>, then tick <strong>Apply Brand Kit to Presets</strong>. Every new title, chart, or template automatically wears your brand colors!</p>
    </div>
    <div class="card">
      <h3>Favorites Star &amp; Recent Strip</h3>
      <p>Click the <strong>Star</strong> on any effect card you love. It stays saved inside the <strong>Favorites</strong> filter chip forever — plus a horizontal <strong>Recent</strong> strip tracks what you just used!</p>
    </div>
  </div>

  <div class="tip-strip">
    <strong>Fastest Trick in the App:</strong> Press <span class="keycap">Ctrl + Space</span> anywhere to open <strong>Spotlight Search</strong>. Type <em>glow</em>, <em>pie</em>, <em>shutter</em>, or <em>fire</em>, then hit <span class="keycap">Enter</span> to apply immediately! Press <span class="keycap">O</span> to pop up the round <strong>Shortcut Wheel</strong>!
  </div>
  ${ftr(3)}
</section>

<!-- PAGE 4: ALL 12 ROOMS -->
<section class="page">
  ${hdr("Chapter 3 · The 12 Rooms", "Tour Every Tab in the Studio Browser", 4)}
  <div class="lead">
    Think of the top tabs like <strong>12 labeled rooms in a movie studio</strong>. Each room does one clear job — so you never have to dig through hidden menus!
  </div>

  <div class="room-grid">
    <div class="room r-amber">
      <strong>1. ? Start Here (Interactive Teacher)</strong>
      <span>Your searchable helper inside the app! Confused by any word or button? Type it here for 1-2-3 steps.</span>
      <em>Use when: You forget what something does.</em>
    </div>
    <div class="room">
      <strong>2. Looks &amp; Templates (Main Toy Shelf)</strong>
      <span>All 339 Core (343 Canary) ready templates, YouTuber looks, glowing words, shakes, movie colors, VFX &amp; cuts.</span>
      <em>Use when: Everyday editing &amp; 1-click looks.</em>
    </div>
    <div class="room r-mint">
      <strong>3. Infographics (768 Chart Combos)</strong>
      <span>Mix 12 chart types x 8 themes x 8 animations! Preview live vector graphics and build in 1 click.</span>
      <em>Use when: Explaining money, stats, maps or steps.</em>
    </div>
    <div class="room r-violet">
      <strong>4. Grid Studio (Walls &amp; Split Screens)</strong>
      <span>Build 2x2 to 6x6 photo/video walls or 2/3/4/diagonal split screens visually — auto-filled from your folders!</span>
      <em>Use when: Collages, multi-cam &amp; fast montages.</em>
    </div>
    <div class="room r-amber">
      <strong>5. Starter Kits (11 Recipes + Sandboxes)</strong>
      <span>1-click 10s practice projects + themed "Happy Meal" kits (Documentary, Viral Reel, Marvel VFX, Nike/Apple, Data Explainer).</span>
      <em>Use when: You don't know where to start!</em>
    </div>
    <div class="room r-rose">
      <strong>6. Beats &amp; Speed (Rhythm &amp; Curves)</strong>
      <span>Finds drum beats in songs, snaps clips to beats, gives 20+ smooth speed curves &amp; cuts dead silent pauses!</span>
      <em>Use when: Beat-sync edits &amp; talking-head cuts.</em>
    </div>
    <div class="room">
      <strong>7. Camera &amp; Cutout (3D &amp; Magic Scissors)</strong>
      <span>Smooth orbit cameras, 2-screen/4-screen 3D maps, motion tracking, AI person cutouts &amp; #00FF00 green screen!</span>
      <em>Use when: 3D parallax &amp; cutting people out.</em>
    </div>
    <div class="room r-mint">
      <strong>8. Sound Effects (77 Free Sounds)</strong>
      <span>Camera shutters, whooshes, bass booms, paper rips, fizz pops, portals, meme &amp; Desi sounds — zero copyright!</span>
      <em>Use when: Making silent edits feel punchy.</em>
    </div>
    <div class="room r-violet">
      <strong>9. Auto Captions (Words On Screen)</strong>
      <span>Paste what you said (or drop an .SRT file) to build popping Hormozi-style colorful subtitles automatically.</span>
      <em>Use when: Reels, Shorts &amp; TikTok videos.</em>
    </div>
    <div class="room r-navy">
      <strong>10. Save Video (1-Click Export)</strong>
      <span>Auto-hides draft mode &amp; red guides, then saves clean MP4 for Reels/TikTok, YouTube 1080p/4K, ProRes Alpha or GIF.</span>
      <em>Use when: Your edit is finished!</em>
    </div>
    <div class="room r-amber">
      <strong>11. My Saved (Personal Backpack)</strong>
      <span>Holds every custom tweaked template you saved plus shared <strong>.ecpack</strong> drag-and-drop bundles.</span>
      <em>Use when: Reusing your favorite channel intro.</em>
    </div>
    <div class="room r-mint">
      <strong>12. Photos &amp; Video (Media Board)</strong>
      <span>Free CC0 photos, videos, wrinkled paper, masking tape, 35mm film borders &amp; your own PC/Pinterest folders!</span>
      <em>Use when: Swapping your own clips into slots.</em>
    </div>
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 96" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="8" width="668" height="80" rx="10" fill="#f1f5f9"/>
      <text x="340" y="27" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">HOW MANY EFFECTS ARE INSIDE "LOOKS &amp; TEMPLATES"? (339 CORE / 343 CANARY)</text>
      <!-- Mini Horizontal Bar Chart -->
      <rect x="18" y="42" width="174" height="16" rx="4" fill="#0284c7"/>
      <text x="105" y="54" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">Templates: 116</text>
      <rect x="196" y="42" width="96" height="16" rx="4" fill="#7c3aed"/>
      <text x="244" y="54" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">Motion: 64</text>
      <rect x="296" y="42" width="84" height="16" rx="4" fill="#e11d48"/>
      <text x="338" y="54" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">VFX: 47/50</text>
      <rect x="384" y="42" width="76" height="16" rx="4" fill="#d97706"/>
      <text x="422" y="54" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">Cinema: 37/38</text>
      <rect x="464" y="42" width="66" height="16" rx="4" fill="#059669"/>
      <text x="497" y="54" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">Cuts: 34</text>
      <rect x="534" y="42" width="58" height="16" rx="4" fill="#0891b2"/>
      <text x="563" y="54" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">Type: 25</text>
      <rect x="596" y="42" width="66" height="16" rx="4" fill="#334155"/>
      <text x="629" y="54" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">Creators: 16</text>
      <text x="340" y="76" text-anchor="middle" fill="#475569" font-size="9.5">Every single preset runs locally on your PC — no paid subscriptions and zero internet required to edit!</text>
    </svg>
    <div class="svg-cap">Figure 4 — Complete Breakdown of All 7 Preset Categories</div>
  </div>
  ${ftr(4)}
</section>

<!-- PAGE 5: SWAPPING YOUR OWN PHOTOS & VIDEOS -->
<section class="page">
  ${hdr("Chapter 4 · Your Own Photos", "Swap Template Pictures Like a Picture Frame", 5)}
  <div class="lead">
    <strong>Templates start with sample pictures</strong> (like a store photo frame). Replacing them with your own photos or videos takes just 3 clicks — no digging inside timeline layers!
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 180" xmlns="http://www.w3.org/2000/svg">
      <!-- Step 1 -->
      <rect x="14" y="18" width="144" height="132" rx="12" fill="#f0f9ff" stroke="#0284c7" stroke-width="2.5"/>
      <rect x="34" y="34" width="104" height="62" rx="7" fill="#bae6fd" stroke="#0369a1" stroke-width="2"/>
      <circle cx="58" cy="54" r="7" fill="#f59e0b"/>
      <polygon points="40,90 74,64 102,82 120,60 132,90" fill="#0284c7"/>
      <text x="86" y="116" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">1. Open Media</text>
      <text x="86" y="132" text-anchor="middle" fill="#475569" font-size="9.5">Photos &amp; Video tab</text>

      <path d="M 164 84 L 184 84" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
      <polygon points="182,77 193,84 182,91" fill="#0f172a"/>

      <!-- Step 2 -->
      <rect x="197" y="18" width="146" height="132" rx="12" fill="#fffbeb" stroke="#d97706" stroke-width="2.5"/>
      <rect x="215" y="36" width="110" height="24" rx="5" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>
      <text x="270" y="52" text-anchor="middle" fill="#78350f" font-size="8.5" font-weight="800">C:\\MyPics\\Reel</text>
      <rect x="225" y="68" width="90" height="26" rx="6" fill="#d97706"/>
      <text x="270" y="85" text-anchor="middle" fill="#fff" font-size="10" font-weight="800">Load Folder</text>
      <text x="270" y="116" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">2. Pick Folder</text>
      <text x="270" y="132" text-anchor="middle" fill="#475569" font-size="9.5">Or use Starter CC0 Pack</text>

      <path d="M 349 84 L 369 84" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
      <polygon points="367,77 378,84 367,91" fill="#0f172a"/>

      <!-- Step 3 -->
      <rect x="382" y="18" width="136" height="132" rx="12" fill="#ecfdf5" stroke="#059669" stroke-width="2.5"/>
      <rect x="404" y="38" width="92" height="24" rx="6" fill="#059669"/>
      <text x="450" y="54" text-anchor="middle" fill="#fff" font-size="9.5" font-weight="800">Pin For Slots</text>
      <text x="450" y="75" text-anchor="middle" fill="#065f46" font-size="9" font-weight="800">— OR —</text>
      <rect x="396" y="81" width="108" height="20" rx="5" fill="#d1fae5" stroke="#059669" stroke-width="1.2"/>
      <text x="450" y="94" text-anchor="middle" fill="#065f46" font-size="8" font-weight="800">Fill All from Moodboard</text>
      <text x="450" y="119" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">3. Pin / Fill</text>
      <text x="450" y="134" text-anchor="middle" fill="#475569" font-size="9.5">Slots auto-fill fast!</text>

      <path d="M 524 84 L 544 84" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
      <polygon points="542,77 553,84 542,91" fill="#0f172a"/>

      <!-- Step 4 -->
      <rect x="557" y="18" width="109" height="132" rx="12" fill="#f5f3ff" stroke="#7c3aed" stroke-width="2.5"/>
      <rect x="572" y="36" width="78" height="58" rx="8" fill="#4c1d95"/>
      <rect x="580" y="44" width="62" height="42" rx="5" fill="#38bdf8"/>
      <text x="611" y="69" text-anchor="middle" fill="#0f172a" font-size="9" font-weight="900">YOUR PIC!</text>
      <text x="611" y="116" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">4. Apply!</text>
      <text x="611" y="132" text-anchor="middle" fill="#475569" font-size="9.5">Brand new card</text>

      <text x="340" y="170" text-anchor="middle" fill="#64748b" font-size="10">Works on 3D Ferris Wheels, Carousels, Polaroid Stacks, Bento Grids, Case Files, Tier Lists &amp; Split Screens!</text>
    </svg>
    <div class="svg-cap">Figure 5 — Put Your Own Pictures Inside Any Multi-Photo Template</div>
  </div>

  <div class="grid-2">
    <div class="card">
      <h3>Method A: Before Clicking "Put On My Video"</h3>
      <ol>
        <li>Open <strong>Photos &amp; Video</strong> tab -> click <strong>My Local / Pinterest Folder</strong>.</li>
        <li>Paste a Windows folder path (no need to worry about quotes — our plugin cleans <span class="code-pill">"C:\\path\\pic.jpg"</span> automatically!).</li>
        <li>Click <strong>Pin</strong> next to your favorite photo, OR click <strong>Fill All Template Slots from Moodboard</strong> to fill Slots A, B, C at once!</li>
        <li>Click <strong>Put On My Video</strong>. Done!</li>
      </ol>
    </div>
    <div class="card">
      <h3>Method B: After It's Already on Your Timeline</h3>
      <ol>
        <li>Click the card layer in EffectCraft (for example: <em>Wheel Card 3</em>).</li>
        <li>Either run <strong>Swap Selected Card Media</strong> inside <em>Motion &amp; Rig</em> (keeps all 3D motion &amp; rotation intact!),</li>
        <li>OR in EffectCraft's Project Panel right-click the footage item -> <strong>Replace Footage</strong> (shortcut: <span class="keycap">Ctrl + H</span>).</li>
      </ol>
    </div>
  </div>

  <div class="card card-sky">
    <h3>Bonus: Free Paper, Tape &amp; Film Textures Already Bundled Inside!</h3>
    <p>Open <strong>Photos &amp; Video -> Editorial Textures (CC0)</strong> to drop 8 realistic physical textures with zero downloads: <strong>wrinkled kraft paper</strong>, <strong>aged newsprint</strong>, <strong>torn paper edge mask</strong>, <strong>masking tape strip</strong>, <strong>35mm film gate frame</strong>, <strong>analog dust &amp; scratches</strong>, <strong>dot blueprint grid</strong>, and <strong>frosted glass grain</strong>!</p>
  </div>

  <div class="tip-strip">
    <strong>Why Pinterest Links Work Differently:</strong> Regular Pinterest uploads belong to their artists, so our online search only fetches verified <strong>free CC0 photos &amp; videos</strong>. For images already saved on your PC, simply paste that folder into <strong>My Local / Pinterest Folder</strong> — it remembers your bookmarks automatically!
  </div>
  ${ftr(5)}
</section>

<!-- PAGE 6: INFOGRAPHICS (768 COMBOS) & GRID STUDIO -->
<section class="page">
  ${hdr("Chapter 5 · Charts &amp; Layouts", "Infographics Studio (768 Combos) &amp; Grid Studio", 6)}
  <div class="lead">
    <strong>No spreadsheet pain!</strong> Just type simple text like <span class="code-pill">YouTube:44|Reels:32|TikTok:16</span>, pick colors &amp; bounce style, and watch a sleek animated chart build itself!
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 155" xmlns="http://www.w3.org/2000/svg">
      <!-- Box 1: 12 Charts -->
      <rect x="12" y="14" width="160" height="122" rx="12" fill="#f0f9ff" stroke="#0284c7" stroke-width="2.5"/>
      <text x="92" y="38" text-anchor="middle" fill="#0284c7" font-size="22" font-weight="900">12</text>
      <text x="92" y="56" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">Chart Types</text>
      <!-- Mini icons inside -->
      <circle cx="48" cy="88" r="14" fill="none" stroke="#0284c7" stroke-width="6"/>
      <path d="M 48 74 A 14 14 0 0 1 62 88" fill="none" stroke="#f59e0b" stroke-width="6"/>
      <rect x="78" y="88" width="9" height="16" rx="2" fill="#10b981"/>
      <rect x="91" y="76" width="9" height="28" rx="2" fill="#0284c7"/>
      <rect x="104" y="82" width="9" height="22" rx="2" fill="#f59e0b"/>
      <polyline points="122,98 133,82 142,88 156,72" fill="none" stroke="#e11d48" stroke-width="3" stroke-linecap="round"/>
      <text x="92" y="122" text-anchor="middle" fill="#475569" font-size="8.5">Pie, Line, Bars, Gauge, Map, SWOT</text>

      <text x="190" y="82" text-anchor="middle" fill="#0f172a" font-size="24" font-weight="900">x</text>

      <!-- Box 2: 8 Themes -->
      <rect x="208" y="14" width="132" height="122" rx="12" fill="#fffbeb" stroke="#d97706" stroke-width="2.5"/>
      <text x="274" y="38" text-anchor="middle" fill="#d97706" font-size="22" font-weight="900">8</text>
      <text x="274" y="56" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">Color Themes</text>
      <circle cx="234" cy="84" r="9" fill="#0b0f1a"/>
      <circle cx="260" cy="84" r="9" fill="#f4f1ea" stroke="#94a3b8" stroke-width="1"/>
      <circle cx="286" cy="84" r="9" fill="#2997ff"/>
      <circle cx="312" cy="84" r="9" fill="#dc2626"/>
      <circle cx="247" cy="105" r="9" fill="#10b981"/>
      <circle cx="274" cy="105" r="9" fill="#f472b6"/>
      <circle cx="301" cy="105" r="9" fill="#facc15"/>
      <text x="274" y="126" text-anchor="middle" fill="#475569" font-size="8.5">Paper, Keynote, Cyber, Red</text>

      <text x="358" y="82" text-anchor="middle" fill="#0f172a" font-size="24" font-weight="900">x</text>

      <!-- Box 3: 8 Motions -->
      <rect x="376" y="14" width="126" height="122" rx="12" fill="#ecfdf5" stroke="#059669" stroke-width="2.5"/>
      <text x="439" y="38" text-anchor="middle" fill="#059669" font-size="22" font-weight="900">8</text>
      <text x="439" y="56" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">Animations</text>
      <path d="M 396 102 Q 418 68, 439 86 T 482 70" fill="none" stroke="#059669" stroke-width="4" stroke-linecap="round"/>
      <circle cx="482" cy="70" r="5" fill="#f59e0b"/>
      <text x="439" y="122" text-anchor="middle" fill="#475569" font-size="8.5">Ease, Whip, Bounce, Trim</text>

      <text x="520" y="82" text-anchor="middle" fill="#0f172a" font-size="24" font-weight="900">=</text>

      <!-- Box 4: 768 Combos -->
      <rect x="538" y="14" width="130" height="122" rx="12" fill="#0f172a" stroke="#facc15" stroke-width="3"/>
      <text x="603" y="64" text-anchor="middle" fill="#facc15" font-size="34" font-weight="900">768</text>
      <text x="603" y="86" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="800">Instant Charts!</text>
      <text x="603" y="106" text-anchor="middle" fill="#7dd3fc" font-size="9">Hit "Randomize Combo"</text>
      <text x="603" y="120" text-anchor="middle" fill="#7dd3fc" font-size="9">for instant ideas</text>
    </svg>
    <div class="svg-cap">Figure 6 — The Infographic Combo Machine (All Built Cleanly Off-line!)</div>
  </div>

  <div class="card">
    <h3>All 12 Built-In Chart Engines</h3>
    <div class="grid-3 mt-4">
      <p><strong>1.</strong> Pie &amp; Donut Chart<br><strong>2.</strong> Line &amp; Area Growth Graph<br><strong>3.</strong> Stacked / Grouped Bars<br><strong>4.</strong> Radial Dial Gauge Meter</p>
      <p><strong>5.</strong> World Map Routes &amp; Pins<br><strong>6.</strong> Conversion Funnel<br><strong>7.</strong> Pyramid Hierarchy<br><strong>8.</strong> Pictogram Icon Ratio Grid</p>
      <p><strong>9.</strong> 4-Step Process Flowchart<br><strong>10.</strong> SWOT 2x2 Matrix<br><strong>11.</strong> A vs B Comparison Scale<br><strong>12.</strong> Mega 4-KPI Counter Grid</p>
    </div>
  </div>

  <h3 class="mt-4">Grid Studio: Build Multi-Clip Walls &amp; Split Screens</h3>
  <div class="svg-box">
    <svg viewBox="0 0 680 120" xmlns="http://www.w3.org/2000/svg">
      <!-- 2x2 -->
      <rect x="20" y="14" width="110" height="74" rx="8" fill="#0f172a"/>
      <rect x="28" y="22" width="44" height="26" rx="4" fill="#38bdf8"/>
      <rect x="78" y="22" width="44" height="26" rx="4" fill="#facc15"/>
      <rect x="28" y="54" width="44" height="26" rx="4" fill="#34d399"/>
      <rect x="78" y="54" width="44" height="26" rx="4" fill="#f472b6"/>
      <text x="75" y="106" text-anchor="middle" fill="#0f172a" font-size="10.5" font-weight="800">2x2 Quadrant</text>

      <!-- 3x2 Grid Wall -->
      <rect x="160" y="14" width="150" height="74" rx="8" fill="#0f172a"/>
      <rect x="168" y="22" width="42" height="26" rx="4" fill="#38bdf8"/>
      <rect x="214" y="22" width="42" height="26" rx="4" fill="#7dd3fc"/>
      <rect x="260" y="22" width="42" height="26" rx="4" fill="#0284c7"/>
      <rect x="168" y="54" width="42" height="26" rx="4" fill="#a78bfa"/>
      <rect x="214" y="54" width="42" height="26" rx="4" fill="#c4b5fd"/>
      <rect x="260" y="54" width="42" height="26" rx="4" fill="#7c3aed"/>
      <text x="235" y="106" text-anchor="middle" fill="#0f172a" font-size="10.5" font-weight="800">Grid Wall (up to 6x6)</text>

      <!-- 3-Way Triptych -->
      <rect x="340" y="14" width="144" height="74" rx="8" fill="#0f172a"/>
      <rect x="348" y="22" width="40" height="58" rx="4" fill="#f59e0b"/>
      <rect x="392" y="22" width="40" height="58" rx="4" fill="#fbbf24"/>
      <rect x="436" y="22" width="40" height="58" rx="4" fill="#fde68a"/>
      <text x="412" y="106" text-anchor="middle" fill="#0f172a" font-size="10.5" font-weight="800">3-Way Triptych</text>

      <!-- Diagonal Slash -->
      <rect x="514" y="14" width="146" height="74" rx="8" fill="#0f172a"/>
      <polygon points="522,22 598,22 572,80 522,80" fill="#e11d48"/>
      <polygon points="606,22 652,22 652,80 580,80" fill="#38bdf8"/>
      <line x1="602" y1="20" x2="576" y2="82" stroke="#facc15" stroke-width="3.5"/>
      <text x="587" y="106" text-anchor="middle" fill="#0f172a" font-size="10.5" font-weight="800">Diagonal Action Slash</text>
    </svg>
    <div class="svg-cap">Figure 7 — Visual Layouts Inside Grid Studio (Tick "Add Grid Motion Camera" for Moving 3D Pans!)</div>
  </div>

  <div class="grid-2">
    <div class="card card-sky">
      <h3>Make Any Chart in 10 Seconds</h3>
      <ol>
        <li>Open <strong>Infographics</strong> tab.</li>
        <li>Pick a Chart Type, Theme &amp; Animation (or click <strong>Randomize Combo</strong>!).</li>
        <li>Edit the data box with <span class="code-pill">Label:Number</span> separated by <span class="code-pill">|</span> bars.</li>
        <li>Click <strong>Build Infographic in EffectCraft</strong>!</li>
      </ol>
    </div>
    <div class="card card-mint">
      <h3>Make a Grid or Split Screen</h3>
      <ol>
        <li>Open <strong>Grid Studio</strong> tab.</li>
        <li>Choose Grid Wall or 2/3/4/Diagonal Split Screen.</li>
        <li>Click <strong>Auto-Fill from Moodboard / Starter</strong>.</li>
        <li>Click <strong>Build Grid / Split Screen</strong>!</li>
      </ol>
    </div>
  </div>
  ${ftr(6)}
</section>

<!-- PAGE 7: BEATS, SPEED CURVES & SILENCE REMOVER -->
<section class="page">
  ${hdr("Chapter 6 · Beats &amp; Speed", "Hit the Beat, Shape Smooth Curves &amp; Cut Pauses", 7)}
  <div class="lead">
    <strong>Great edits feel like music!</strong> The <strong>Beats &amp; Speed</strong> room marks every drum hit, makes movements bouncy (like Apple commercials!), and snips boring quiet pauses automatically.
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="664" height="104" rx="10" fill="#0b1220"/>
      <!-- Waveform bars -->
      <g fill="#38bdf8">
        <rect x="28" y="54" width="6" height="16" rx="2"/><rect x="42" y="48" width="6" height="28" rx="2"/>
        <rect x="56" y="26" width="8" height="72" rx="2" fill="#facc15"/>
        <rect x="72" y="50" width="6" height="24" rx="2"/><rect x="86" y="56" width="6" height="12" rx="2"/>
        <rect x="100" y="52" width="6" height="20" rx="2"/><rect x="114" y="46" width="6" height="32" rx="2"/>
        <rect x="128" y="24" width="8" height="76" rx="2" fill="#facc15"/>
        <rect x="144" y="50" width="6" height="24" rx="2"/><rect x="158" y="55" width="6" height="14" rx="2"/>
        <rect x="172" y="52" width="6" height="20" rx="2"/><rect x="186" y="45" width="6" height="34" rx="2"/>
        <rect x="200" y="28" width="8" height="68" rx="2" fill="#facc15"/>
        <rect x="216" y="50" width="6" height="24" rx="2"/>
      </g>
      <!-- Beat Pin Triangles -->
      <polygon points="60,12 52,24 68,24" fill="#f43f5e"/>
      <polygon points="132,12 124,24 140,24" fill="#f43f5e"/>
      <polygon points="204,12 196,24 212,24" fill="#f43f5e"/>
      <!-- Right side text -->
      <text x="256" y="40" fill="#facc15" font-size="13" font-weight="800">1. Audio Beat Detector -> Timeline Pins</text>
      <text x="256" y="60" fill="#e2e8f0" font-size="11">Drop any MP3 or WAV song -> detects BPM &amp; kick hits offline.</text>
      <text x="256" y="79" fill="#7dd3fc" font-size="11">Click "Push Beat Markers to Comp" -> red pins appear at every beat!</text>
      <text x="256" y="97" fill="#a7f3d0" font-size="10.5" font-weight="700">Then click "Snap Cuts Sequentially to Beats" or "Add Scale Pulse Hit"!</text>
    </svg>
    <div class="svg-cap">Figure 8 — Automatic Drum-Beat Pins Snap Clips Right Onto the Music</div>
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 135" xmlns="http://www.w3.org/2000/svg">
      <!-- 4 Curves -->
      <g transform="translate(16,12)">
        <rect width="150" height="96" rx="9" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
        <line x1="22" y1="78" x2="128" y2="18" stroke="#64748b" stroke-width="3.5" stroke-linecap="round"/>
        <text x="75" y="91" text-anchor="middle" fill="#334155" font-size="10" font-weight="800">Linear (Robotic)</text>
      </g>
      <g transform="translate(182,12)">
        <rect width="150" height="96" rx="9" fill="#f0f9ff" stroke="#0284c7" stroke-width="2"/>
        <path d="M 22 78 C 46 18, 66 18, 128 18" fill="none" stroke="#0284c7" stroke-width="4" stroke-linecap="round"/>
        <circle cx="46" cy="24" r="4.5" fill="#10b981"/><circle cx="66" cy="18" r="4.5" fill="#ec4899"/>
        <text x="75" y="91" text-anchor="middle" fill="#0c4a6e" font-size="10" font-weight="800">Apple Smooth</text>
      </g>
      <g transform="translate(348,12)">
        <rect width="150" height="96" rx="9" fill="#fffbeb" stroke="#d97706" stroke-width="2"/>
        <path d="M 22 78 C 28 18, 42 18, 128 18" fill="none" stroke="#d97706" stroke-width="4" stroke-linecap="round"/>
        <text x="75" y="91" text-anchor="middle" fill="#78350f" font-size="10" font-weight="800">Snappy Whip</text>
      </g>
      <g transform="translate(514,12)">
        <rect width="150" height="96" rx="9" fill="#ecfdf5" stroke="#059669" stroke-width="2"/>
        <path d="M 22 78 C 52 2, 82 22, 128 18" fill="none" stroke="#059669" stroke-width="4" stroke-linecap="round"/>
        <text x="75" y="91" text-anchor="middle" fill="#065f46" font-size="10" font-weight="800">Elastic Bounce</text>
      </g>
      <text x="340" y="126" text-anchor="middle" fill="#475569" font-size="10">20+ built-in curves inside Pro Graph Editor · Toggle Value / Speed Graph · Copy/Paste · 1-click Greenscreen Graph Transition (#00FF00)!</text>
    </svg>
    <div class="svg-cap">Figure 9 — Visual Motion-Feel Curves (No Scary Math Needed!)</div>
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="664" height="104" rx="10" fill="#0b1220"/>
      <text x="24" y="28" fill="#f8fafc" font-size="11.5" font-weight="800">BEFORE — Talking video with boring quiet pauses (marked RED):</text>
      <rect x="24" y="38" width="120" height="22" rx="4" fill="#38bdf8"/>
      <text x="84" y="53" text-anchor="middle" fill="#0f172a" font-size="9.5" font-weight="900">TALK</text>
      <rect x="148" y="38" width="90" height="22" rx="4" fill="#ef4444" fill-opacity="0.7"/>
      <text x="193" y="53" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">SILENCE</text>
      <rect x="242" y="38" width="136" height="22" rx="4" fill="#38bdf8"/>
      <text x="310" y="53" text-anchor="middle" fill="#0f172a" font-size="9.5" font-weight="900">TALK MORE</text>
      <rect x="382" y="38" width="102" height="22" rx="4" fill="#ef4444" fill-opacity="0.7"/>
      <text x="433" y="53" text-anchor="middle" fill="#fff" font-size="9" font-weight="800">SILENCE</text>
      <rect x="488" y="38" width="144" height="22" rx="4" fill="#38bdf8"/>
      <text x="560" y="53" text-anchor="middle" fill="#0f172a" font-size="9.5" font-weight="900">ENDING</text>

      <text x="24" y="79" fill="#34d399" font-size="11.5" font-weight="800">AFTER — Click "Cut &amp; Close Gaps" (snappy, fast, zero dead air!):</text>
      <rect x="24" y="86" width="120" height="18" rx="4" fill="#34d399"/>
      <rect x="148" y="86" width="136" height="18" rx="4" fill="#34d399"/>
      <rect x="288" y="86" width="144" height="18" rx="4" fill="#34d399"/>
      <text x="546" y="99" text-anchor="middle" fill="#fde68a" font-size="10" font-weight="800">100% Offline (No AI Needed!)</text>
    </svg>
    <div class="svg-cap">Figure 10 — Offline Silence Remover (Inside Beats &amp; Speed -> Box #4)</div>
  </div>

  <div class="tip-strip">
    <strong>Easy Retime Trick:</strong> Too fast or too slow? Use <strong>Box #3 (Non-Destructive Retime)</strong> inside Beats &amp; Speed and click <strong>Fast (1.5s)</strong>, <strong>Normal (3.0s)</strong>, or <strong>Slow (5.0s)</strong>!
  </div>
  ${ftr(7)}
</section>

<!-- PAGE 8: SMOOTH 3D CAMERA & MAGIC SCISSORS -->
<section class="page">
  ${hdr("Chapter 7 · 3D &amp; Cutouts", "Smooth 3D Camera &amp; Magic Scissors", 8)}
  <div class="lead">
    <strong>Two superpowers in one room!</strong> Move a movie camera smoothly like a drone — AND poke any person to cut them right out of the background with NO green cloth needed!
  </div>

  <div class="grid-2">
    <div class="svg-box">
      <svg viewBox="0 0 320 185" xmlns="http://www.w3.org/2000/svg">
        <rect x="8" y="8" width="148" height="132" rx="8" fill="#0f172a" stroke="#38bdf8" stroke-width="2.5"/>
        <text x="82" y="25" text-anchor="middle" fill="#7dd3fc" font-size="9" font-weight="800">SCREEN 1: MAIN CAM</text>
        <rect x="40" y="46" width="84" height="60" rx="6" fill="#1e293b" stroke="#facc15" stroke-width="2"/>
        <text x="82" y="80" text-anchor="middle" fill="#fff" font-size="10" font-weight="800">YOUR SCENE</text>

        <rect x="164" y="8" width="148" height="132" rx="8" fill="#0f172a" stroke="#34d399" stroke-width="2.5"/>
        <text x="238" y="25" text-anchor="middle" fill="#a7f3d0" font-size="9" font-weight="800">SCREEN 2: TOP MAP</text>
        <rect x="206" y="44" width="64" height="10" rx="3" fill="#facc15"/>
        <path d="M 238 118 L 210 58" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="3 3"/>
        <path d="M 238 118 L 266 58" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="3 3"/>
        <rect x="226" y="110" width="24" height="16" rx="4" fill="#34d399"/>
        <text x="238" y="135" text-anchor="middle" fill="#a7f3d0" font-size="8" font-weight="700">Camera</text>

        <text x="160" y="160" text-anchor="middle" fill="#0f172a" font-size="10.5" font-weight="800">Click "2 Screens (Cam + Top)"</text>
        <text x="160" y="174" text-anchor="middle" fill="#475569" font-size="9">Never get lost moving around 3D cards!</text>
      </svg>
      <div class="svg-cap">Figure 11 — Watch From Above Like a Treasure Map</div>
    </div>

    <div class="svg-box">
      <svg viewBox="0 0 320 185" xmlns="http://www.w3.org/2000/svg">
        <rect x="8" y="8" width="304" height="132" rx="8" fill="#0f172a"/>
        <!-- Step 1 Grab -->
        <rect x="20" y="26" width="80" height="84" rx="7" fill="#334155"/>
        <circle cx="60" cy="54" r="14" fill="#cbd5e1"/>
        <rect x="44" y="70" width="32" height="32" rx="8" fill="#cbd5e1"/>
        <circle cx="60" cy="64" r="9" fill="none" stroke="#f43f5e" stroke-width="3"/>
        <circle cx="60" cy="64" r="3" fill="#f43f5e"/>
        <text x="60" y="125" text-anchor="middle" fill="#fde68a" font-size="8.5" font-weight="800">1. Tap Person</text>

        <path d="M 106 68 L 122 68" stroke="#facc15" stroke-width="3"/>
        <polygon points="120,62 128,68 120,74" fill="#facc15"/>

        <!-- Step 2 Cutout Alpha -->
        <rect x="132" y="26" width="80" height="84" rx="7" fill="#1e293b" stroke="#38bdf8" stroke-dasharray="4 3"/>
        <circle cx="172" cy="54" r="14" fill="#38bdf8"/>
        <rect x="156" y="70" width="32" height="32" rx="8" fill="#38bdf8"/>
        <text x="172" y="125" text-anchor="middle" fill="#7dd3fc" font-size="8.5" font-weight="800">2. AI Cutout</text>

        <path d="M 218 68 L 234 68" stroke="#34d399" stroke-width="3"/>
        <polygon points="232,62 240,68 232,74" fill="#34d399"/>

        <!-- Step 3 Green Screen Option -->
        <rect x="244" y="26" width="56" height="84" rx="7" fill="#00ff00"/>
        <circle cx="272" cy="54" r="11" fill="#0f172a"/>
        <rect x="259" y="67" width="26" height="28" rx="6" fill="#0f172a"/>
        <text x="272" y="125" text-anchor="middle" fill="#86efac" font-size="8" font-weight="800">Or #00FF00</text>

        <text x="160" y="160" text-anchor="middle" fill="#0f172a" font-size="10.5" font-weight="800">Magic Scissors + Quick Background Remover</text>
        <text x="160" y="174" text-anchor="middle" fill="#475569" font-size="9">Put words behind yourself or save sticker cutouts!</text>
      </svg>
      <div class="svg-cap">Figure 12 — Tap Once, Cut Cleanly, Zero Green Cloth Needed</div>
    </div>
  </div>

  <div class="grid-2">
    <div class="card card-sky">
      <h3>Smooth Camera Moves (Left Side)</h3>
      <ol>
        <li>Click <strong>2 Screens (Cam + Top)</strong> so you see depth clearly.</li>
        <li>Pick a style: <em>Smooth Turn + Zoom In</em>, <em>Gentle Side Turn</em>, <em>Slow Zoom Closer</em>, or <em>Smooth Lift Up</em>.</li>
        <li>Click <strong>Create Smooth Camera</strong>!</li>
        <li>Use the simple nudge buttons: <strong>Turn Left / Right</strong>, <strong>Look Up / Down</strong>, <strong>Move Closer / Back</strong>.</li>
        <li>Shaky real video? Click <strong>1. Scan Video Motion</strong> -> <strong>2b. Stick 3D Text</strong> or <strong>Stabilize Shaky Clip</strong>!</li>
      </ol>
    </div>
    <div class="card card-mint">
      <h3>Magic Scissors / Cutout (Right Side)</h3>
      <ol>
        <li>Click <strong>Download AI Cutout Model (One-Time)</strong> if asked (free Apache-2.0, ~41 MB).</li>
        <li>Click <strong>1. Grab Frame</strong>.</li>
        <li>Click right on the person/object in the picture (red dot lands there!).</li>
        <li>Click <strong>3. Cut Out Subject</strong> -> <strong>4. Track Across Frames</strong> -> <strong>5. Freeze Cutout</strong>!</li>
        <li>Or use the <strong>Quick Background Remover</strong> box below for <strong>Green/Blue Screen Key</strong> or <strong>Put Subject on #00FF00 Green</strong>!</li>
      </ol>
    </div>
  </div>

  <div class="tip-strip">
    <strong>Cool Trick — Match-Cut Aligner:</strong> Put two videos back-to-back and apply <strong>Match-Cut Onion-Skin Aligner</strong> (under <em>Motion &amp; Rig</em>) to see a see-through ghost of clip 1 while lining up clip 2!
  </div>
  ${ftr(8)}
</section>

<!-- PAGE 9: SOUND EFFECTS, AUTO CAPTIONS & HOLLYWOOD LOOKS -->
<section class="page">
  ${hdr("Chapter 8 · Sound, Text &amp; Color", "77 Free Sounds, Auto Captions &amp; Movie Paint", 9)}
  <div class="lead">
    <strong>Sound makes 50% of a video feel awesome!</strong> Every sound inside this plugin is 100% copyright-free (CC0) — no YouTube strikes ever!
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 100" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="664" height="84" rx="10" fill="#0f172a"/>
      <rect x="26" y="24" width="150" height="50" rx="9" fill="#0284c7"/>
      <text x="101" y="47" text-anchor="middle" fill="#fff" font-size="11" font-weight="800">Drop Any Effect</text>
      <text x="101" y="62" text-anchor="middle" fill="#bae6fd" font-size="9">Whip Cut · Explosion · Card</text>

      <path d="M 186 49 L 222 49" stroke="#facc15" stroke-width="4"/>
      <polygon points="220,42 232,49 220,56" fill="#facc15"/>

      <rect x="238" y="24" width="160" height="50" rx="9" fill="#059669"/>
      <text x="318" y="47" text-anchor="middle" fill="#fff" font-size="11" font-weight="800">Auto Sound: ON</text>
      <text x="318" y="62" text-anchor="middle" fill="#a7f3d0" font-size="9">Automatic Matchmaker</text>

      <path d="M 408 49 L 444 49" stroke="#34d399" stroke-width="4"/>
      <polygon points="442,42 454,49 442,56" fill="#34d399"/>

      <rect x="460" y="24" width="194" height="50" rx="9" fill="#d97706"/>
      <text x="557" y="47" text-anchor="middle" fill="#0f172a" font-size="11" font-weight="900">Matching SFX Drops!</text>
      <text x="557" y="62" text-anchor="middle" fill="#451a03" font-size="9">Whoosh · Boom · Click · Fizz</text>
    </svg>
    <div class="svg-cap">Figure 13 — Auto Sound Matches Every Effect With Its Own Sound Automatically</div>
  </div>

  <div class="grid-2">
    <div class="card">
      <h3>77 Free Offline Sound Packs</h3>
      <ul>
        <li><strong>Camera &amp; Tech:</strong> Shutters, Digicam flash, Win XP error, iOS ping, typing, money counter, toggle switch.</li>
        <li><strong>Doc &amp; Paper:</strong> Highlighter swipe, paper rip, pin thwack, teletype news, clock tick, Magnates drone.</li>
        <li><strong>VFX &amp; Brand:</strong> Saber ignite, spark portal, hex shield, burning paper, glass shatter, rain, fizz pour, snack crunch!</li>
        <li><strong>Meme &amp; Hindi/Desi:</strong> Tabla accent, dholak hit, dramatic sting, cartoon bonk, boing spring, correct ding.</li>
      </ul>
      <p class="mt-4">Want more? Search <strong>Free Online CC0</strong> or load your own MP3/WAV folder!</p>
    </div>

    <div class="card card-sky">
      <h3>Auto Captions (Hormozi Style in 3 Clicks)</h3>
      <ol>
        <li>Open <strong>Auto Captions</strong> tab.</li>
        <li>Paste what you spoke in your video — OR click <strong>Load .SRT File</strong> (or test with <strong>Sample Script</strong>!).</li>
        <li>Pick style (<em>Hormozi Highlight</em>, <em>Highlighter Pill</em>, <em>Neon Outline</em>, <em>Minimal Clean</em>), <strong>2 words per cue</strong>, and accent color.</li>
        <li>Click <strong>Build Timed Captions at Playhead</strong>!</li>
      </ol>
      <p class="mt-4"><strong>Bonus:</strong> Have 50 captions to fix a typo? Use <strong>Speed &amp; Fix -> Comp Text Editor</strong> to edit every word in one list!</p>
    </div>
  </div>

  <div class="card card-dark">
    <h3>Hollywood Color Paint &amp; Blockbuster Magic Inside This Suite</h3>
    <p><strong>Movie Color Labs:</strong> ACES 2.0 Linear Lab · 65mm IMAX Film Emulsion · 8 Free .cube 3D LUTs · 3-Way Color Wheels · 35mm Halation Glow · Cinema Lens Bokeh · 16mm Dust &amp; Gate Weave · Macro Bottle Condensation.</p>
    <p class="mt-4"><strong>Blockbuster VFX:</strong> Sparkling Sling Portal · Hex Energy Shield · Ash &amp; Ember Disintegration · Muzzle Flash w/ Light Spill · Jet Heat Haze · Volumetric Fireball · Lightning Bolts · Voronoi Glass Shatter · Rain/Snow/Sparks · Smoke Mist · Liquid Glass Refraction.</p>
  </div>

  <div class="tip-strip">
    <strong>Audio Volume Trick:</strong> Too loud? Open <strong>Colors &amp; Font -> Auto-SFX Vol</strong> and keep it around <strong>-6 dB</strong> so sound effects pop gently underneath your voice!
  </div>
  ${ftr(9)}
</section>

<!-- PAGE 10: THE 8 EXTRA POWER TOOLS + LINK-TO-TEMPLATE -->
<section class="page">
  ${hdr("Chapter 9 · Extra Power Tools", "8 Optional Super-Studios (All Start OFF)", 10)}
  <div class="lead">
    <strong>Why are these turned OFF by default?</strong> So EffectCraft stays super fast on normal laptops! Click <strong>Extra Tools</strong> in the top bar anytime you want to flip one ON.
  </div>

  <div class="grid-2">
    <div class="mod-card">
      <span class="mod-off">MODULE 1 · CANARY v0.26+</span>
      <h4>Time-Magic Effects (ABI-2)</h4>
      <p>Multi-frame effects reading past &amp; next frames: Optical Motion Blur, Temporal Denoise, True Datamosh, and Echo Trails.</p>
    </div>
    <div class="mod-card mc-a">
      <span class="mod-off">MODULE 2 · ON-DEMAND AI</span>
      <h4>Local AI Video Helpers (8 Models)</h4>
      <p>Offline Whisper EN/HI/Hinglish captions, Depth Map 3D pop, Video Matting, Drum Stem Splitter, RIFE Slow-Mo, Relighting, Clean-Plate Eraser &amp; 4K Upscale.</p>
    </div>
    <div class="mod-card mc-m">
      <span class="mod-off">MODULE 3 · 3D &amp; PHYSICS</span>
      <h4>3D Stage, Gravity &amp; Cartoon Rigger</h4>
      <p>Spinning .glb 3D objects, bouncing 2D gravity physics baker (Matter.js), and 2D character / lip-sync rigging.</p>
    </div>
    <div class="mod-card mc-v">
      <span class="mod-off">MODULE 4 · NODE MIXER</span>
      <h4>Visual FX Node Graph &amp; Compiler</h4>
      <p>Connect visual effects like puzzle pipes, pack reusable <strong>.ecpack</strong> zips, and compile huge 200+ layer scenes fast.</p>
    </div>
    <div class="mod-card mc-r">
      <span class="mod-off">MODULE 5 · AI HELPER</span>
      <h4>MCP AI Co-Director</h4>
      <p>Describe your goal in plain English ("make a 9:16 reel with beats and health check") to get a safe step-by-step action plan.</p>
    </div>
    <div class="mod-card">
      <span class="mod-off">MODULE 6 · PROMPT STUDIO</span>
      <h4>Prompt-to-Effect (7 Local Models)</h4>
      <p>Type words to invent custom .wasm filters, black-bg VFX explosions, or transparent 32-bit sticker PNGs offline!</p>
    </div>
    <div class="mod-card mc-a">
      <span class="mod-off">MODULE 7 · DOWNLOADER</span>
      <h4>Local Media Downloader</h4>
      <p>Saves public clips/audio/pins safely into <strong>assets/downloads/</strong> using local <em>yt-dlp</em> / <em>gallery-dl</em> (no shell hacks!).</p>
    </div>
    <div class="mod-card mc-m">
      <span class="mod-off">MODULE 8 · NEW!</span>
      <h4>Link-to-Template Studio</h4>
      <p>Paste a cool video link to copy its timing, colors &amp; layout into empty placeholder slots for YOUR own clips!</p>
    </div>
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 128" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="664" height="112" rx="12" fill="#f0f9ff" stroke="#0284c7" stroke-width="2.5"/>
      <text x="340" y="29" text-anchor="middle" fill="#0c4a6e" font-size="12" font-weight="900">SPOTLIGHT: HOW "LINK -> TEMPLATE" WORKS (100% COPYRIGHT-SAFE!)</text>
      <rect x="24" y="42" width="124" height="58" rx="9" fill="#0f172a"/>
      <text x="86" y="66" text-anchor="middle" fill="#facc15" font-size="10.5" font-weight="800">1. Paste Link</text>
      <text x="86" y="83" text-anchor="middle" fill="#cbd5e1" font-size="8.5">YT / IG / Pin / Local</text>

      <path d="M 154 71 L 178 71" stroke="#0284c7" stroke-width="3.5"/>
      <polygon points="176,65 186,71 176,77" fill="#0284c7"/>

      <rect x="190" y="42" width="144" height="58" rx="9" fill="#fff1f2" stroke="#e11d48" stroke-width="2"/>
      <text x="262" y="64" text-anchor="middle" fill="#be123c" font-size="10" font-weight="900">2. Strip Original!</text>
      <text x="262" y="80" text-anchor="middle" fill="#881337" font-size="8.5">Deletes ref video &amp; audio</text>
      <text x="262" y="92" text-anchor="middle" fill="#881337" font-size="8.5">(keeps cuts, colors, BPM)</text>

      <path d="M 340 71 L 364 71" stroke="#0284c7" stroke-width="3.5"/>
      <polygon points="362,65 372,71 362,77" fill="#0284c7"/>

      <rect x="376" y="42" width="134" height="58" rx="9" fill="#ecfdf5" stroke="#059669" stroke-width="2"/>
      <text x="443" y="64" text-anchor="middle" fill="#065f46" font-size="10" font-weight="900">3. Empty Slots</text>
      <text x="443" y="80" text-anchor="middle" fill="#047857" font-size="8.5">Slot 01, Slot 02 + Text</text>
      <text x="443" y="92" text-anchor="middle" fill="#047857" font-size="8.5">+ CC0 SFX + Grade</text>

      <path d="M 516 71 L 540 71" stroke="#0284c7" stroke-width="3.5"/>
      <polygon points="538,65 548,71 538,77" fill="#0284c7"/>

      <rect x="552" y="42" width="104" height="58" rx="9" fill="#0284c7"/>
      <text x="604" y="65" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="900">4. Build!</text>
      <text x="604" y="81" text-anchor="middle" fill="#bae6fd" font-size="8.5">.ecproj / .ecpack</text>
      <text x="604" y="92" text-anchor="middle" fill="#bae6fd" font-size="8.5">or Active Comp</text>
    </svg>
    <div class="svg-cap">Figure 14 — Learn Timing From Viral Edits Without Ever Keeping Their Footage</div>
  </div>

  <div class="tip-strip">
    <strong>Zero Memory Waste:</strong> Optional AI workers shut down right after finishing your task so 100% of your graphics card memory goes right back to EffectCraft!
  </div>
  ${ftr(10)}
</section>

<!-- PAGE 11: SPEED & FIX + SAVE VIDEO (EXPORT) -->
<section class="page">
  ${hdr("Chapter 10 · Fix Lag &amp; Export", "Speed &amp; Fix Rescue Kit + Save Your Final Video", 11)}
  <div class="lead">
    <strong>Video stuttering or something looks broken?</strong> Don't panic! Click <strong>Speed &amp; Fix</strong> in the top bar for instant 1-click rescue tools.
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 185" xmlns="http://www.w3.org/2000/svg">
      <!-- 4 problem -> solution rows -->
      <g transform="translate(12,12)">
        <rect width="258" height="34" rx="8" fill="#fff1f2" stroke="#f43f5e" stroke-width="1.8"/>
        <text x="12" y="21" fill="#9f1239" font-size="10.2" font-weight="800">Problem: Video lagging / choppy playback</text>
        <path d="M 268 17 L 300 17" stroke="#059669" stroke-width="3.5"/>
        <polygon points="298,11 309,17 298,23" fill="#059669"/>
        <rect x="314" width="342" height="34" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
        <text x="326" y="21" fill="#065f46" font-size="9.8" font-weight="800">Fix: Turn ON Draft Mode (pauses heavy blurs while editing!)</text>
      </g>
      <g transform="translate(12,55)">
        <rect width="258" height="34" rx="8" fill="#fff1f2" stroke="#f43f5e" stroke-width="1.8"/>
        <text x="12" y="21" fill="#9f1239" font-size="10.2" font-weight="800">Problem: TikTok buttons cover my words</text>
        <path d="M 268 17 L 300 17" stroke="#059669" stroke-width="3.5"/>
        <polygon points="298,11 309,17 298,23" fill="#059669"/>
        <rect x="314" width="342" height="34" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
        <text x="326" y="21" fill="#065f46" font-size="9.8" font-weight="800">Fix: Set Safe Zone Guide (Reels / TikTok / YouTube / 1:1)</text>
      </g>
      <g transform="translate(12,98)">
        <rect width="258" height="34" rx="8" fill="#fff1f2" stroke="#f43f5e" stroke-width="1.8"/>
        <text x="12" y="21" fill="#9f1239" font-size="10.2" font-weight="800">Problem: Shake shows black edges / loud</text>
        <path d="M 268 17 L 300 17" stroke="#059669" stroke-width="3.5"/>
        <polygon points="298,11 309,17 298,23" fill="#059669"/>
        <rect x="314" width="342" height="34" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
        <text x="326" y="21" fill="#065f46" font-size="9.8" font-weight="800">Fix: Click "Fix My Comp (Health Check)" -&gt; 1-Click Fix All</text>
      </g>
      <g transform="translate(12,141)">
        <rect width="258" height="34" rx="8" fill="#fff1f2" stroke="#f43f5e" stroke-width="1.8"/>
        <text x="12" y="21" fill="#9f1239" font-size="10.2" font-weight="800">Problem: Horizontal needs 9:16 Reel</text>
        <path d="M 268 17 L 300 17" stroke="#059669" stroke-width="3.5"/>
        <polygon points="298,11 309,17 298,23" fill="#059669"/>
        <rect x="314" width="342" height="34" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
        <text x="326" y="21" fill="#065f46" font-size="9.8" font-weight="800">Fix: Click Flip Aspect -&gt; 9:16 (or 16:9 / 1:1 / 4:5)!</text>
      </g>
    </svg>
    <div class="svg-cap">Figure 15 — Instant 1-Click Problem Solver Inside "Speed &amp; Fix"</div>
  </div>

  <div class="grid-3">
    <div class="card">
      <h3>Tidy Timeline</h3>
      <p>Color-codes and sorts messy layers neatly and trims leftover empty tails automatically.</p>
    </div>
    <div class="card">
      <h3>Comp Text Editor</h3>
      <p>Opens every text layer in your project inside one neat list — fix typos across 20 layers fast!</p>
    </div>
    <div class="card">
      <h3>Cleanup Unused Media</h3>
      <p>Sweeps away forgotten leftover files and empty folders to keep your project light and clean.</p>
    </div>
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 124" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="664" height="108" rx="12" fill="#0f172a"/>
      <text x="340" y="29" text-anchor="middle" fill="#facc15" font-size="12" font-weight="900">SAVE VIDEO TAB — TURN YOUR PROJECT INTO A FINAL MOVIE IN 3 CLICKS</text>

      <rect x="26" y="42" width="184" height="56" rx="9" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
      <text x="118" y="65" text-anchor="middle" fill="#7dd3fc" font-size="11" font-weight="800">1. Clean Up &amp; Prepare</text>
      <text x="118" y="82" text-anchor="middle" fill="#cbd5e1" font-size="9">Turns OFF Draft + hides guides</text>

      <path d="M 218 70 L 244 70" stroke="#facc15" stroke-width="4"/>
      <polygon points="241,63 252,70 241,77" fill="#facc15"/>

      <rect x="256" y="42" width="184" height="56" rx="9" fill="#0284c7"/>
      <text x="348" y="65" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">2. Pick One Big Card</text>
      <text x="348" y="82" text-anchor="middle" fill="#e0f2fe" font-size="9">Reels · YouTube · Alpha · GIF</text>

      <path d="M 448 70 L 474 70" stroke="#34d399" stroke-width="4"/>
      <polygon points="471,63 482,70 471,77" fill="#34d399"/>

      <rect x="486" y="42" width="168" height="56" rx="9" fill="#059669"/>
      <text x="570" y="65" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">3. Open Folder!</text>
      <text x="570" y="82" text-anchor="middle" fill="#d1fae5" font-size="9">Ready inside /exports/</text>
    </svg>
    <div class="svg-cap">Figure 16 — No Confusing Codec Numbers When Exporting</div>
  </div>

  <div class="card card-amber">
    <h3>Safe Update Backup Rule</h3>
    <p>Whenever you reinstall or upgrade this plugin, run <span class="code-pill">install-to-effectcraft.ps1 -Target stable -Backup</span>. It saves a zip backup of your old plugin inside <span class="code-pill">backups/</span> first — zero risk!</p>
  </div>
  ${ftr(11)}
</section>

<!-- PAGE 12: CAVEMAN DICTIONARY & CHEAT SHEET -->
<section class="page">
  ${hdr("Chapter 11 · Cut-Out Cheat Sheet", "Scary Editing Words Translated + Shortcuts", 12)}
  <div class="lead">
    <strong>Print or pin this last page next to your screen!</strong> Every fancy editor word explained like you're 4 years old — plus the only 4 keyboard shortcuts you ever need!
  </div>

  <div class="svg-box">
    <svg viewBox="0 0 680 120" xmlns="http://www.w3.org/2000/svg">
      <!-- Pancake stack analogy for layers -->
      <rect x="14" y="10" width="230" height="100" rx="10" fill="#fffbeb" stroke="#d97706" stroke-width="2"/>
      <text x="129" y="28" text-anchor="middle" fill="#78350f" font-size="10.5" font-weight="900">LAYERS = STACK OF PANCAKES</text>
      <ellipse cx="129" cy="86" rx="82" ry="12" fill="#0f172a"/>
      <text x="129" y="90" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">Bottom: Background Video</text>
      <ellipse cx="129" cy="66" rx="74" ry="11" fill="#0284c7"/>
      <text x="129" y="70" text-anchor="middle" fill="#fff" font-size="8.5" font-weight="700">Middle: Cutout Person</text>
      <ellipse cx="129" cy="46" rx="64" ry="10" fill="#f59e0b"/>
      <text x="129" y="50" text-anchor="middle" fill="#0f172a" font-size="8.5" font-weight="900">Top: Bold Title Text</text>

      <!-- Keyframes analogy -->
      <rect x="262" y="10" width="404" height="100" rx="10" fill="#f0f9ff" stroke="#0284c7" stroke-width="2"/>
      <text x="464" y="28" text-anchor="middle" fill="#0c4a6e" font-size="10.5" font-weight="900">KEYFRAMES = ANIMATION DOTS ("START SMALL -> END BIG!")</text>
      <line x1="306" y1="68" x2="622" y2="68" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
      <!-- Playhead needle -->
      <line x1="464" y1="38" x2="464" y2="96" stroke="#e11d48" stroke-width="3"/>
      <polygon points="456,36 472,36 464,46" fill="#e11d48"/>
      <text x="464" y="105" text-anchor="middle" fill="#be123c" font-size="8.5" font-weight="800">Playhead / CTI (Time Needle)</text>
      <!-- Diamond keyframe 1 -->
      <polygon points="326,56 338,68 326,80 314,68" fill="#facc15" stroke="#b45309" stroke-width="2"/>
      <text x="326" y="96" text-anchor="middle" fill="#0f172a" font-size="8.5" font-weight="700">1s: Tiny</text>
      <!-- Diamond keyframe 2 -->
      <polygon points="602,56 614,68 602,80 590,68" fill="#34d399" stroke="#047857" stroke-width="2"/>
      <text x="602" y="96" text-anchor="middle" fill="#0f172a" font-size="8.5" font-weight="700">2s: Huge!</text>
    </svg>
    <div class="svg-cap">Figure 17 — Two Big Ideas That Explain 90% of Video Editing Forever</div>
  </div>

  <div class="dict-grid">
    <div class="dict-item"><strong>Comp (Composition)</strong><span>Your TV screen or movie box where clips live.</span></div>
    <div class="dict-item"><strong>Layer</strong><span>One pancake sheet. Top layers cover lower ones!</span></div>
    <div class="dict-item"><strong>Playhead / CTI</strong><span>The blue/red time needle showing "right now."</span></div>
    <div class="dict-item"><strong>Keyframe</strong><span>An animation dot: "At 1s be small, at 2s be big."</span></div>
    <div class="dict-item"><strong>Bezier Curve</strong><span>Speed ramp between two dots (snappy pop -> soft stop).</span></div>
    <div class="dict-item"><strong>Alpha / Matte</strong><span>See-through invisible background (like a sticker!).</span></div>
    <div class="dict-item"><strong>3D LUT (.cube)</strong><span>Instant Hollywood movie color-paint bucket.</span></div>
    <div class="dict-item"><strong>ACES Linear</strong><span>Cinema math so bright glows never turn flat white.</span></div>
    <div class="dict-item"><strong>EdgeExtend / Unmult</strong><span>Hides ugly dark halos or pure black backgrounds.</span></div>
    <div class="dict-item"><strong>Draft Mode</strong><span>Fast temporary low-res mode so laptops stop lagging!</span></div>
    <div class="dict-item"><strong>.wasm Effect</strong><span>Super-fast built-in filter running offline (no internet).</span></div>
    <div class="dict-item"><strong>.ecproj / .ecpack</strong><span>Editable EffectCraft project / shareable template zip!</span></div>
  </div>

  <h3 class="mt-4">The Only 4 Keyboard Shortcuts You Need</h3>
  <div class="shortcut-bar">
    <div class="sc-tile"><span class="k">Ctrl + Space</span><span>Spotlight Search across ALL presets, charts &amp; sounds</span></div>
    <div class="sc-tile"><span class="k">O</span><span>Pop up the round Shortcut Wheel right on screen</span></div>
    <div class="sc-tile"><span class="k">Ctrl + Z</span><span>Oops! Undo the last thing you tried</span></div>
    <div class="sc-tile"><span class="k">Ctrl + H</span><span>Replace footage inside Project Panel</span></div>
  </div>

  <div class="card card-mint">
    <h3>Your First 5-Minute Mission (Try This Today!)</h3>
    <ol>
      <li>Launch <span class="code-pill">launch-visual-browser.bat</span> and click <strong>Add Test Video</strong>.</li>
      <li>Open <strong>Starter Kits</strong> -> click any <strong>10s Sandbox</strong> button to watch a full edit build itself!</li>
      <li>Try <strong>Infographics</strong> -> hit <strong>Randomize Combo</strong> -> click <strong>Build Infographic in EffectCraft</strong>!</li>
      <li>Open <strong>Save Video</strong> -> click <strong>Clean Up &amp; Prepare</strong> -> export your very first MP4!</li>
    </ol>
  </div>
  ${ftr(12)}
</section>
`;

const HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>EffectCraft Studio — Kids &amp; Beginners Step-by-Step Illustrated Guide</title>
  <style>${CSS}</style>
</head>
<body>${PAGES}</body>
</html>`;

fs.mkdirSync(path.dirname(TMP_HTML), { recursive: true });
fs.writeFileSync(TMP_HTML, HTML, "utf8");

const browser = findBrowser();
const fileUrl = `file:///${TMP_HTML.replace(/\\/g, "/")}`;
const r = spawnSync(
  browser,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--no-pdf-header-footer",
    `--print-to-pdf=${OUT_PDF}`,
    fileUrl
  ],
  { encoding: "utf8", timeout: 60000, shell: false }
);

if (r.status !== 0 || !fs.existsSync(OUT_PDF)) {
  console.error("PDF render failed:", r.status, r.stderr);
  process.exit(1);
}

const bytes = fs.statSync(OUT_PDF).size;
console.log(`Generated ${OUT_PDF} (${Math.round(bytes / 1024)} KB) via ${path.basename(browser)}`);
