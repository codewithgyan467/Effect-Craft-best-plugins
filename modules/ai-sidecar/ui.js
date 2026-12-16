export async function mount(container, bridge) {
  container.innerHTML = `
    <div class="workflow-scroll">
      <div class="media-license-note aigen-banner">
        <strong>Local AI Sidecar (Ephemeral Child Workers):</strong> Runs 100% locally via short-lived worker subprocesses. Every job writes artifacts to <code>temp/jobs/</code>, imports cleanly into EffectCraft, and exits so GPU/VRAM is immediately released.
      </div>

      <div class="assist-card aigen-banner">
        <div class="studio-modal-head">
          <div>
            <h2>1-Click Model Manager (8 Open-Source Weights)</h2>
            <p class="insp-desc" id="aiAccelLbl">Hardware Accelerator: Detecting...</p>
          </div>
          <label class="s-toggle-row gap-6">
            <input id="aiDryRunChk" type="checkbox" checked />
            <span>Allow Dry-Run / Synthetic Fallback if model missing</span>
          </label>
        </div>
        <div id="aiModelsGrid" class="cap-grid aigen-stack-gap"></div>
      </div>

      <div class="recipes-grid">
        <div class="recipe-card">
          <h3>1. Auto Speech-to-Captions &amp; Silence Cutter</h3>
          <p class="insp-desc">whisper.cpp EN/HI/Hinglish word-level transcription with dead-air removal and synced Hormozi captions.</p>
          <div class="caps-settings-grid">
            <label>Language
              <select id="aiWhLang">
                <option value="auto">Auto Detect</option>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="hinglish">Hinglish</option>
              </select>
            </label>
            <label>Caption Style
              <select id="aiWhStyle">
                <option>Hormozi Highlight</option>
                <option>Highlighter Pill</option>
                <option>Neon Outline</option>
                <option>Minimal Clean</option>
              </select>
            </label>
            <label>Words / Cue <input id="aiWhWords" type="number" min="1" max="6" value="2" /></label>
            <label class="s-toggle-row"><input id="aiWhCutChk" type="checkbox" checked /><span>Cut Dead Silences</span></label>
          </div>
          <button class="btn primary ai-run-btn" data-pipe="whisper" type="button">Run Whisper Captions Job</button>
        </div>

        <div class="recipe-card">
          <h3>2. 3D Depth Map Compositor</h3>
          <p class="insp-desc">Video Depth Anything ONNX grayscale pass powering 1-click Rack Focus, Text-Behind, or Depth Fog.</p>
          <label class="subbar-fld">Timeline Build Mode
            <select id="aiDepthMode">
              <option value="rack_focus">Post-Production Rack Focus (Lens Bokeh)</option>
              <option value="text_behind">Instant Text-Behind-Anything</option>
              <option value="depth_fog">Volumetric Depth Fog &amp; 2.5D</option>
            </select>
          </label>
          <button class="btn primary ai-run-btn" data-pipe="depth" type="button">Run Depth Map Job</button>
        </div>

        <div class="recipe-card">
          <h3>3. Hair-Level Video Matting</h3>
          <p class="insp-desc">Temporal alpha matte pass automatically paired with Matte De-Fringe and Chroma Spill Light-Wrap.</p>
          <label class="s-toggle-row"><input id="aiMatDefringe" type="checkbox" checked /><span>Pair ecfx.matte-defringe</span></label>
          <label class="s-toggle-row"><input id="aiMatWrap" type="checkbox" checked /><span>Pair ecfx.spill-lightwrap</span></label>
          <button class="btn primary ai-run-btn" data-pipe="matting" type="button">Run AI Video Matting</button>
        </div>

        <div class="recipe-card">
          <h3>4. Stem Separation &amp; Drum Beat Sync</h3>
          <p class="insp-desc">Demucs + ClearerVoice stem splitter exporting isolated Drums straight to EffectCraft comp beat markers.</p>
          <label class="subbar-fld">Target Tempo Fallback (BPM) <input id="aiStemBpm" type="number" min="60" max="200" value="128" /></label>
          <button class="btn primary ai-run-btn" data-pipe="stems" type="button">Extract Stems &amp; Drum Beats</button>
        </div>

        <div class="recipe-card">
          <h3>5. Optical-Flow Slow Motion (RIFE)</h3>
          <p class="insp-desc">ONNX frame interpolation for smooth 2x / 4x velocity slow-motion curves imported straight to your comp.</p>
          <label class="subbar-fld">Multiplier
            <select id="aiRifeFactor">
              <option value="2">2x Smooth Slow-Mo</option>
              <option value="4">4x Ultra Slow-Mo</option>
            </select>
          </label>
          <button class="btn primary ai-run-btn" data-pipe="rife" type="button">Run RIFE Slow-Mo</button>
        </div>

        <div class="recipe-card">
          <h3>6. Temporal Video Relighting (Light-A-Video)</h3>
          <p class="insp-desc">Relights subjects coherently across every frame from any studio light angle with zero flicker.</p>
          <div class="caps-settings-grid">
            <label>Light Angle
              <select id="aiRelightDir">
                <option value="Left Key">Left Key</option>
                <option value="Right Rim">Right Rim</option>
                <option value="Top Overhead">Top Overhead</option>
                <option value="Radial Studio">Radial Studio</option>
              </select>
            </label>
            <label>Light Tint <input id="aiRelightCol" type="color" value="#F59E0B" /></label>
            <label>Mix % <input id="aiRelightMix" type="number" min="15" max="100" value="75" /></label>
          </div>
          <button class="btn primary ai-run-btn" data-pipe="light_relight" type="button">Run Light-A-Video Relight</button>
        </div>

        <div class="recipe-card">
          <h3>7. Clean-Plate Object Eraser (ProPainter)</h3>
          <p class="insp-desc">Erases boom mics, wires, rigs, or unwanted objects by propagating surrounding textures through time.</p>
          <div class="caps-settings-grid">
            <label>Object to Erase <input id="aiCleanTarget" type="text" value="Boom Mic / Wire" /></label>
            <label>Edge Feather px <input id="aiCleanFeather" type="number" min="0" max="40" value="8" /></label>
          </div>
          <button class="btn primary ai-run-btn" data-pipe="clean_plate" type="button">Run ProPainter Clean Plate</button>
        </div>

        <div class="recipe-card">
          <h3>8. Diffusion 4K Upscaler (SeedVR2)</h3>
          <p class="insp-desc">One-step diffusion restoration upscaling noisy 720p/1080p footage to crisp 2K or 4K detail.</p>
          <div class="caps-settings-grid">
            <label>Target Scale
              <select id="aiUpscaleFactor">
                <option value="2">2x (Full HD / 2K Rescue)</option>
                <option value="4">4x (True 4K UHD Upscale)</option>
              </select>
            </label>
            <label>Detail Boost % <input id="aiUpscaleSharp" type="number" min="0" max="100" value="45" /></label>
          </div>
          <button class="btn primary ai-run-btn" data-pipe="upscale_4k" type="button">Run SeedVR2 4K Upscaler</button>
        </div>
      </div>

      <div class="assist-card aigen-stack-gap">
        <div class="studio-modal-head">
          <h2>Worker Queue &amp; Output Log (Max 1 GPU Job)</h2>
          <button id="aiRefreshJobsBtn" class="btn secondary" type="button">Refresh Queue</button>
        </div>
        <div id="aiJobsList" class="health-list aigen-stack-gap"></div>
      </div>
    </div>
  `;

  async function refreshModels() {
    const res = await bridge.getJson("/api/modules/ai-sidecar/models");
    if (!res.ok) return;
    const lbl = document.getElementById("aiAccelLbl");
    if (lbl) lbl.textContent = `Accelerator: ${res.accelerator} | Helper Host Bridge: ${res.helperHost ? "Available (v0.26+)" : "Child Process Sub-Worker"}`;
    const grid = document.getElementById("aiModelsGrid");
    if (!grid) return;
    grid.innerHTML = "";
    for (const m of res.models || []) {
      const card = document.createElement("div");
      card.className = "health-row aigen-list-card";
      const titleClass = m.installed ? "aigen-title-ok" : "aigen-title-warn";
      card.innerHTML = `
        <div>
          <div class="health-row-title ${titleClass}">${m.name} (${m.sizeMb} MB · ${m.license})</div>
          <div class="health-row-desc">${m.installed ? "Installed" : "Not Downloaded"} · ${m.desc}</div>
        </div>
      `;
      const btnBox = document.createElement("div");
      btnBox.className = "aigen-btn-gap";

      const dlBtn = document.createElement("button");
      dlBtn.className = "btn secondary";
      dlBtn.textContent = m.installed ? "Re-Download" : "Download";
      dlBtn.onclick = () => bridge.runWithActionLock("aiDl", async () => {
        bridge.setStatus(`Downloading ${m.filename} to assets/ai-models/${m.id}/...`);
        const d = await bridge.postJson("/api/modules/ai-sidecar/models/download", { modelId: m.id });
        bridge.setStatus(d.ok ? `Downloaded ${m.filename}.` : (d.error || "Download failed."), !d.ok);
        refreshModels();
      });

      const vfBtn = document.createElement("button");
      vfBtn.className = "btn secondary";
      vfBtn.textContent = "Verify";
      vfBtn.onclick = () => bridge.runWithActionLock("aiVerify", async () => {
        const d = await bridge.postJson("/api/modules/ai-sidecar/models/verify", { modelId: m.id });
        bridge.setStatus(d.message || "Verified.", !d.ok);
      });

      btnBox.appendChild(dlBtn);
      btnBox.appendChild(vfBtn);
      card.appendChild(btnBox);
      grid.appendChild(card);
    }
  }

  function renderJobs(jobs) {
    const list = document.getElementById("aiJobsList");
    if (!list) return;
    list.innerHTML = "";
    if (!jobs || jobs.length === 0) {
      list.innerHTML = `<div class="insp-desc">No AI worker jobs run yet. Pick any pipeline above to spawn an ephemeral child worker.</div>`;
      return;
    }
    for (const j of jobs) {
      const row = document.createElement("div");
      row.className = "health-row";
      const meta = `PID ${j.pid || "-"} | ${j.progress}% | VRAM Released: ${j.vramReleased ? "YES" : "NO"}`;
      const statusCls = j.status === "completed" ? "aigen-title-ok" : j.status === "failed" ? "aigen-title-bad" : "aigen-title-run";
      row.innerHTML = `
        <div>
          <div class="health-row-title ${statusCls}">${j.pipeline.toUpperCase()} · ${j.status} (${meta})</div>
          <div class="health-row-desc">${j.message || ""}</div>
        </div>
      `;
      const acts = document.createElement("div");
      acts.className = "aigen-btn-gap";

      if (j.status === "running" || j.status === "queued") {
        const cBtn = document.createElement("button");
        cBtn.className = "btn secondary";
        cBtn.textContent = "Cancel";
        cBtn.onclick = async () => {
          await bridge.postJson("/api/modules/ai-sidecar/jobs/cancel", { jobId: j.id });
          refreshJobs();
        };
        acts.appendChild(cBtn);
      }

      if (j.status === "completed") {
        const impBtn = document.createElement("button");
        impBtn.className = "btn primary";
        impBtn.textContent = "Import to Comp";
        impBtn.onclick = () => bridge.runWithActionLock("aiImport", async () => {
          const d = await bridge.postJson("/api/modules/ai-sidecar/jobs/import", { jobId: j.id });
          bridge.setStatus(d.ok ? d.message : (d.error || "Import failed"), !d.ok);
          bridge.pollStatus(true);
        });
        acts.appendChild(impBtn);
      }
      row.appendChild(acts);
      list.appendChild(row);
    }
  }

  async function refreshJobs() {
    const res = await bridge.getJson("/api/modules/ai-sidecar/jobs");
    if (res.ok) renderJobs(res.jobs || []);
  }

  container.querySelectorAll(".ai-run-btn").forEach((btn) => {
    btn.onclick = () => bridge.runWithActionLock("aiRun", async () => {
      const pipe = btn.dataset.pipe;
      const dryRun = Boolean(document.getElementById("aiDryRunChk")?.checked);
      let params = {};
      if (pipe === "whisper") {
        params = {
          language: document.getElementById("aiWhLang")?.value || "auto",
          captionStyle: document.getElementById("aiWhStyle")?.value || "Hormozi Highlight",
          wordsPerCue: Number(document.getElementById("aiWhWords")?.value || 2),
          cutSilences: Boolean(document.getElementById("aiWhCutChk")?.checked)
        };
      } else if (pipe === "depth") {
        params = { depthAction: document.getElementById("aiDepthMode")?.value || "rack_focus" };
      } else if (pipe === "matting") {
        params = {
          defringe: Boolean(document.getElementById("aiMatDefringe")?.checked),
          lightWrap: Boolean(document.getElementById("aiMatWrap")?.checked)
        };
      } else if (pipe === "stems") {
        params = { targetBpm: Number(document.getElementById("aiStemBpm")?.value || 128) };
      } else if (pipe === "rife") {
        params = { factor: Number(document.getElementById("aiRifeFactor")?.value || 2) };
      } else if (pipe === "light_relight") {
        params = {
          lightDir: document.getElementById("aiRelightDir")?.value || "Left Key",
          tintColor: document.getElementById("aiRelightCol")?.value || "#F59E0B",
          intensityPct: Number(document.getElementById("aiRelightMix")?.value || 75)
        };
      } else if (pipe === "clean_plate") {
        params = {
          targetObject: document.getElementById("aiCleanTarget")?.value || "Boom Mic / Wire",
          featherPx: Number(document.getElementById("aiCleanFeather")?.value || 8)
        };
      } else if (pipe === "upscale_4k") {
        params = {
          scaleFactor: Number(document.getElementById("aiUpscaleFactor")?.value || 2),
          sharpenPct: Number(document.getElementById("aiUpscaleSharp")?.value || 45)
        };
      }
      const d = await bridge.postJson("/api/modules/ai-sidecar/jobs/start", { pipeline: pipe, params, dryRun });
      bridge.setStatus(d.ok ? `Started ${pipe} worker (${d.job?.id}).` : (d.error || "Failed to start worker."), !d.ok);
      refreshJobs();
    });
  });

  const refBtn = document.getElementById("aiRefreshJobsBtn");
  if (refBtn) refBtn.onclick = refreshJobs;

  try {
    const es = new EventSource("/api/modules/ai-sidecar/jobs/stream");
    es.onmessage = () => refreshJobs();
  } catch {}

  await Promise.all([refreshModels(), refreshJobs()]);
}
