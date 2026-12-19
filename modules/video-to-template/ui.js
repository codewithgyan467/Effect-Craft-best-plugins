const TRN_OPTIONS = [
  { id: "", label: "None (Hard Cut)" },
  { id: "trn_whip_zoom", label: "Whip Zoom" },
  { id: "trn_whip_left", label: "Whip Pan Left" },
  { id: "trn_graph_zoom_curve", label: "Graph Zoom Curve" },
  { id: "trn_grid_tile_flip", label: "Grid Tile Flip" },
  { id: "trn_glitch_tear", label: "Glitch Tear" },
  { id: "trn_burn_leak", label: "Film Burn Leak" },
  { id: "trn_burning_paper_cut", label: "Burning Paper" },
  { id: "trn_shatter_glass_cut", label: "Glass Shatter" },
  { id: "trn_fade_in", label: "Soft Fade" }
];

const SFX_OPTIONS = [
  "sfx_whoosh_fast.wav",
  "sfx_whoosh_deep.wav",
  "sfx_impact_boom.wav",
  "sfx_glitch_zap.wav",
  "sfx_ui_pop.wav",
  "sfx_ui_click.wav",
  "sfx_shutter_snap.wav",
  "sfx_vfx_anime_slash.wav",
  "sfx_chime_success.wav"
];

const GRADE_OPTIONS = [
  "cine_kodak_2383",
  "cine_teal_orange",
  "cine_cinestill_800t_night",
  "cine_portra_400_editorial",
  "cine_noir",
  "cine_dreamy_pastel",
  "cine_cyberpunk_rain",
  "cine_imax_65mm_nolan",
  "cine_color_wheels_master"
];

const LAYOUT_OPTIONS = ["single", "split_2way", "split_3way", "grid_2x2", "grid_3x3", "pip_reaction"];

function esc(s) {
  return String(s || "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

export async function mount(container, bridge) {
  let currentBlueprint = null;
  let activeJobId = "";
  let activeSse = null;

  container.innerHTML = `
    <div class="workflow-scroll">
      <div class="kid-room-banner">
        <strong>What this room does:</strong> Paste a cool video link (YouTube, Reels, Pinterest, TikTok) or local clip to copy its <strong>timing, cuts, colors, and layout</strong> into empty placeholder slots for YOUR own footage!
      </div>
      <div class="media-license-note aigen-banner">
        <strong>Copyright-Safe Guarantee:</strong> Original footage &amp; audio are stripped automatically — only timing, beat markers, color palette, CC0 SFX, and empty placeholder slots are compiled.
      </div>

      <div class="l2t-top-grid">
        <div class="assist-card">
          <div class="studio-modal-head">
            <div>
              <h2>Step 1 — Paste Reference Link or Local Video</h2>
              <p class="insp-desc">Choose Fast Offline Heuristic (any PC / zero GPU) or Local AI Blueprint (Ollama VLM).</p>
            </div>
            <button id="l2tRefreshCapsBtn" class="btn secondary" type="button">Refresh Engines</button>
          </div>
          <div id="l2tCapsPills" class="cap-grid aigen-stack-gap"></div>
          <div class="caps-settings-grid aigen-stack-gap">
            <label>Public Video URL (http/https)
              <input id="l2tUrlInp" type="url" placeholder="https://www.youtube.com/watch?v=... or Reel / TikTok / Pin" />
            </label>
            <label>Or Local Video Path
              <input id="l2tLocalPathInp" type="text" placeholder="Optional e.g. D:\\Refs\\sample.mp4" />
            </label>
            <label>Analysis Mode
              <select id="l2tModeSel">
                <option value="heuristic">Fast Offline Heuristic (No GPU Needed)</option>
                <option value="vlm">Full Local AI Blueprint (Ollama VLM)</option>
              </select>
            </label>
            <label>Local VLM Model
              <select id="l2tVlmModelSel">
                <option value="qwen3_vl_8b">Qwen3-VL (8B / 2B) — Best OCR</option>
                <option value="gemma4_e4b">Gemma 4 E4B — Multimodal Style</option>
                <option value="smolvlm2_2b">SmolVLM2 (2.2B / 500M) — Lightweight</option>
              </select>
            </label>
          </div>
          <div id="l2tVlmHint" class="insp-desc aigen-stack-gap"></div>
          <details class="guide-box aigen-stack-gap">
            <summary class="guide-summary">Advanced Analysis Options</summary>
            <div class="caps-settings-grid l2t-adv-pad">
              <label>Cut Detector
                <select id="l2tDetectorSel">
                  <option value="auto">Auto (TransNetV2 -&gt; PySceneDetect -&gt; FFmpeg)</option>
                  <option value="transnetv2">TransNetV2 (Neural)</option>
                  <option value="pyscenedetect">PySceneDetect (Adaptive)</option>
                  <option value="ffmpeg_scdet">FFmpeg scdet (Zero Python)</option>
                </select>
              </label>
              <label>Max Length
                <select id="l2tMaxLenSel">
                  <option value="30">30 seconds</option>
                  <option value="60" selected>60 seconds</option>
                  <option value="90">90 seconds</option>
                </select>
              </label>
              <label class="s-toggle-row pt-16"><input id="l2tAutoSfxChk" type="checkbox" checked /><span>Include Auto-SFX</span></label>
              <label class="s-toggle-row pt-16"><input id="l2tAutoPurgeChk" type="checkbox" checked /><span>Auto-Delete Ref Clip</span></label>
              <label class="s-toggle-row pt-16"><input id="l2tDryRunChk" type="checkbox" /><span>Dry-Run Blueprint Test</span></label>
            </div>
          </details>
          <div class="assist-btn-row aigen-stack-gap">
            <button id="l2tAnalyzeBtn" class="btn primary" type="button">Analyze Link -&gt; Blueprint</button>
            <button id="l2tCancelBtn" class="btn secondary hidden" type="button">Cancel Job</button>
          </div>
          <div id="l2tProgressText" class="status-bar aigen-stack-gap">Ready to analyze a reference edit.</div>
        </div>

        <div class="assist-card">
          <div class="studio-modal-head">
            <h2>Step 2 — Brand Kit &amp; Output Actions</h2>
            <span id="l2tMetaBadge" class="pill">No Blueprint Yet</span>
          </div>
          <div id="l2tPaletteRow" class="l2t-palette-row"></div>
          <div class="caps-settings-grid aigen-stack-gap">
            <label>Template Name <input id="l2tTitleInp" type="text" value="Link Reference Template" /></label>
            <label>Matched Cinema Grade
              <select id="l2tGradeSel">
                ${GRADE_OPTIONS.map((g) => `<option value="${g}">${g}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="assist-btn-row aigen-stack-gap">
            <button id="l2tLoadBrandBtn" class="btn secondary" type="button">Load into Brand Kit</button>
            <button id="l2tFillMoodBtn" class="btn secondary" type="button">Fill Slots from My Moodboard Folder</button>
          </div>
          <h3 class="aigen-stack-gap">Step 3 — One-Click Outputs</h3>
          <div class="assist-btn-row aigen-stack-gap">
            <button id="l2tBuildActiveBtn" class="btn primary" type="button">Build Directly in EffectCraft</button>
            <button id="l2tExportEcprojBtn" class="btn primary-outline" type="button">Export .ecproj Template</button>
            <button id="l2tExportEcpackBtn" class="btn secondary" type="button">Save as .ecpack Pack</button>
          </div>
          <div id="l2tOutMsg" class="status-bar aigen-stack-gap">Analyze a clip or enable Dry-Run Test Mode to inspect placeholder shots below.</div>
        </div>
      </div>

      <div class="assist-card aigen-stack-gap">
        <div class="studio-modal-head">
          <h2>Detected Shot Timeline Strip (Editable Placeholder Slots)</h2>
          <span id="l2tShotCountBadge" class="role-pill">0 shots</span>
        </div>
        <div id="l2tShotsGrid" class="l2t-shots-grid">
          <div class="insp-desc">Run Step 1 to populate editable placeholder slots, text overlays, transitions, and CC0 SFX.</div>
        </div>
      </div>
    </div>
  `;

  function drawSwatch(parent, label, hex) {
    const wrap = document.createElement("div");
    wrap.className = "l2t-swatch-chip";
    const cvs = document.createElement("canvas");
    cvs.width = 22;
    cvs.height = 22;
    const g = cvs.getContext("2d");
    g.fillStyle = hex;
    g.fillRect(0, 0, 22, 22);
    const txt = document.createElement("span");
    txt.textContent = `${label}: ${hex}`;
    wrap.appendChild(cvs);
    wrap.appendChild(txt);
    parent.appendChild(wrap);
  }

  function renderCaps(caps) {
    const pills = document.getElementById("l2tCapsPills");
    const vlmHint = document.getElementById("l2tVlmHint");
    if (!pills) return;
    pills.innerHTML = "";
    const det = caps?.detectors || {};
    const vlm = caps?.vlm || {};
    const items = [
      ["yt-dlp", Boolean(det["yt-dlp"]?.installed)],
      ["TransNetV2", Boolean(det.transnetv2?.installed)],
      ["PySceneDetect", Boolean(det.pyscenedetect?.installed)],
      ["FFmpeg scdet", Boolean(det.ffmpeg_scdet?.installed)],
      ["Ollama VLM", Boolean(vlm.reachable && vlm.pulledCount > 0)]
    ];
    for (const [label, ok] of items) {
      const b = document.createElement("span");
      b.className = ok ? "cap-badge ok" : "cap-badge";
      b.textContent = `${label}: ${ok ? "READY" : "OFF"}`;
      pills.appendChild(b);
    }
    if (vlmHint) {
      const missing = (vlm.models || []).filter((m) => !m.pulled);
      vlmHint.textContent = vlm.reachable
        ? (missing.length ? `Missing local VLM(s): ${missing.map((m) => m.pullCmd).join("  |  ")}` : "All curated local VLMs are pulled and ready.")
        : "Ollama not detected on 127.0.0.1:11434 — Fast Offline Heuristic Mode works without GPU or Ollama.";
    }
  }

  function renderBlueprint() {
    const metaBadge = document.getElementById("l2tMetaBadge");
    const shotBadge = document.getElementById("l2tShotCountBadge");
    const palRow = document.getElementById("l2tPaletteRow");
    const grid = document.getElementById("l2tShotsGrid");
    const ttlInp = document.getElementById("l2tTitleInp");
    const grdSel = document.getElementById("l2tGradeSel");
    if (!currentBlueprint || !grid) return;

    const { meta, brandKit, colorProfile, shots } = currentBlueprint;
    if (metaBadge) metaBadge.textContent = `${meta.aspectRatio} · ${meta.fps}fps · ${meta.durationSec}s · ${meta.bpm} BPM`;
    if (shotBadge) shotBadge.textContent = `${shots.length} placeholder slot(s)`;
    if (ttlInp) ttlInp.value = meta.title;
    if (grdSel) grdSel.value = colorProfile.matchedGradePresetId;

    if (palRow) {
      palRow.innerHTML = "";
      drawSwatch(palRow, "Primary", brandKit.primaryColor);
      drawSwatch(palRow, "Accent", brandKit.accentColor);
      drawSwatch(palRow, "BG", brandKit.bgColor);
      drawSwatch(palRow, "Text", brandKit.textColor);
    }

    grid.innerHTML = "";
    shots.forEach((sh, idx) => {
      const card = document.createElement("div");
      card.className = "assist-card l2t-shot-card";
      const ovText = sh.textOverlays?.[0]?.text || "";
      card.innerHTML = `
        <div class="roto-top-bar">
          <strong>${esc(sh.slotName)}</strong>
          <span class="role-pill">${sh.startSec.toFixed(1)}s–${sh.endSec.toFixed(1)}s (${sh.durationSec.toFixed(1)}s)</span>
        </div>
        <div class="caps-settings-grid l2t-card-fields">
          <label>Layout
            <select data-idx="${idx}" data-field="layout">
              ${LAYOUT_OPTIONS.map((l) => `<option value="${l}"${l === sh.layout ? " selected" : ""}>${l}</option>`).join("")}
            </select>
          </label>
          <label>Transition In
            <select data-idx="${idx}" data-field="transitionInPresetId">
              ${TRN_OPTIONS.map((t) => `<option value="${t.id}"${t.id === sh.transitionInPresetId ? " selected" : ""}>${t.label}</option>`).join("")}
            </select>
          </label>
          <label>CC0 SFX
            <select data-idx="${idx}" data-field="sfxInFile">
              ${SFX_OPTIONS.map((f) => `<option value="${f}"${f === sh.sfxInFile ? " selected" : ""}>${f.replace("sfx_", "").replace(".wav", "")}</option>`).join("")}
            </select>
          </label>
          <label>Overlay Text
            <input data-idx="${idx}" data-field="overlayText" type="text" value="${esc(ovText)}" placeholder="Optional headline..." />
          </label>
        </div>
      `;
      card.querySelectorAll("select, input").forEach((ctrl) => {
        ctrl.onchange = () => {
          const sIdx = Number(ctrl.dataset.idx);
          const fld = ctrl.dataset.field;
          const target = currentBlueprint.shots[sIdx];
          if (!target) return;
          if (fld === "overlayText") {
            const val = ctrl.value.trim();
            if (val) {
              target.textOverlays = [{ text: val, xPct: 50, yPct: 24, widthPct: 80, role: "headline", styleHint: "bold_condensed", colorHex: currentBlueprint.brandKit.accentColor }];
            } else {
              target.textOverlays = [];
            }
          } else {
            target[fld] = ctrl.value;
          }
        };
      });
      grid.appendChild(card);
    });
  }

  async function refreshCaps() {
    try {
      const caps = await bridge.getJson("/api/video-to-template/capabilities");
      if (caps.ok) renderCaps(caps);
    } catch {}
  }

  function closeSse() {
    if (activeSse) {
      try { activeSse.close(); } catch {}
      activeSse = null;
    }
  }

  document.getElementById("l2tRefreshCapsBtn").onclick = () => refreshCaps();
  document.getElementById("l2tTitleInp").oninput = (e) => { if (currentBlueprint) currentBlueprint.meta.title = e.target.value; };
  document.getElementById("l2tGradeSel").onchange = (e) => { if (currentBlueprint) currentBlueprint.colorProfile.matchedGradePresetId = e.target.value; };

  document.getElementById("l2tAnalyzeBtn").onclick = () => bridge.runWithActionLock("l2tAnalyze", async () => {
    const progressEl = document.getElementById("l2tProgressText");
    const cancelBtn = document.getElementById("l2tCancelBtn");
    const body = {
      url: document.getElementById("l2tUrlInp").value.trim(),
      localPath: document.getElementById("l2tLocalPathInp").value.trim(),
      mode: document.getElementById("l2tModeSel").value,
      vlmModel: document.getElementById("l2tVlmModelSel").value,
      detector: document.getElementById("l2tDetectorSel").value,
      maxDurationSec: Number(document.getElementById("l2tMaxLenSel").value || 60),
      autoPurgeRef: document.getElementById("l2tAutoPurgeChk").checked,
      dryRun: document.getElementById("l2tDryRunChk").checked
    };
    const r = await bridge.postJson("/api/video-to-template/analyze", body);
    if (!r.ok) {
      progressEl.textContent = r.error || "Analysis failed.";
      return;
    }
    activeJobId = r.job.id;
    cancelBtn.classList.remove("hidden");
    progressEl.textContent = r.job.message || "Analyzing...";
    closeSse();
    activeSse = new EventSource(`/api/video-to-template/jobs/${encodeURIComponent(activeJobId)}/events`);
    activeSse.addEventListener("progress", (ev) => {
      const j = JSON.parse(ev.data);
      progressEl.textContent = `[${j.percent}%] ${j.message}`;
    });
    activeSse.addEventListener("done", (ev) => {
      const j = JSON.parse(ev.data);
      cancelBtn.classList.add("hidden");
      closeSse();
      currentBlueprint = j.blueprint;
      progressEl.textContent = j.message || "Blueprint ready!";
      renderBlueprint();
    });
    activeSse.addEventListener("error", (ev) => {
      cancelBtn.classList.add("hidden");
      closeSse();
      try {
        const j = JSON.parse(ev.data);
        progressEl.textContent = j.message || "Analysis failed.";
      } catch {
        progressEl.textContent = "Analysis stream closed.";
      }
    });
  });

  document.getElementById("l2tCancelBtn").onclick = () => {
    if (!activeJobId) return;
    bridge.postJson(`/api/video-to-template/jobs/${encodeURIComponent(activeJobId)}/cancel`, {});
    closeSse();
    document.getElementById("l2tCancelBtn").classList.add("hidden");
  };

  document.getElementById("l2tLoadBrandBtn").onclick = () => {
    if (!currentBlueprint) return;
    const pCol = document.getElementById("brandPrimaryCol");
    const aCol = document.getElementById("brandAccentCol");
    const chk = document.getElementById("brandApplyChk");
    if (pCol) { pCol.value = currentBlueprint.brandKit.primaryColor; pCol.dispatchEvent(new Event("input")); }
    if (aCol) { aCol.value = currentBlueprint.brandKit.accentColor; aCol.dispatchEvent(new Event("input")); }
    if (chk && !chk.checked) { chk.checked = true; chk.dispatchEvent(new Event("change")); }
    document.getElementById("l2tOutMsg").textContent = "Loaded extracted palette into Project Brand Kit!";
  };

  document.getElementById("l2tFillMoodBtn").onclick = () => bridge.switchView("media");

  document.getElementById("l2tExportEcprojBtn").onclick = () => bridge.runWithActionLock("l2tCompile", async () => {
    const outMsg = document.getElementById("l2tOutMsg");
    if (!currentBlueprint) { outMsg.textContent = "Analyze a link or run Dry-Run first."; return; }
    const r = await bridge.postJson("/api/video-to-template/compile", { blueprint: currentBlueprint, saveToMogrt: false });
    outMsg.textContent = r.ok ? `Exported ${r.ecprojPath} (${r.slotCount} slots, 0 original footage retained)` : (r.error || "Compile failed.");
  });

  document.getElementById("l2tExportEcpackBtn").onclick = () => bridge.runWithActionLock("l2tEcpack", async () => {
    const outMsg = document.getElementById("l2tOutMsg");
    if (!currentBlueprint) { outMsg.textContent = "Analyze a link or run Dry-Run first."; return; }
    const r = await bridge.postJson("/api/video-to-template/compile", { blueprint: currentBlueprint, saveToMogrt: true });
    outMsg.textContent = r.ok ? `Saved .ecpack (${r.ecpackPath}) & registered in My Saved!` : (r.error || "Save failed.");
  });

  document.getElementById("l2tBuildActiveBtn").onclick = () => bridge.runWithActionLock("l2tApply", async () => {
    const outMsg = document.getElementById("l2tOutMsg");
    if (!currentBlueprint) { outMsg.textContent = "Analyze a link or run Dry-Run first."; return; }
    const r = await bridge.postJson("/api/video-to-template/apply", {
      blueprint: currentBlueprint,
      includeSfx: document.getElementById("l2tAutoSfxChk").checked
    });
    outMsg.textContent = r.ok ? r.message : (r.error || "Build failed.");
  });

  await refreshCaps();
}
