export async function mount(container, bridge) {
  container.innerHTML = `
    <div class="workflow-scroll">
      <div class="media-license-note aigen-banner">
        <strong>Prompt-to-Effect Local AI Studio (Zero Cloud / Opt-In):</strong>
        Build real zero-import ABI-1 <code>.wasm</code> shaders verified on synthetic RGBA pixels (Mode A), generate pitch-black VFX overlays for Screen/Add blending (Mode B), or synthesize 32-bit transparent RGBA cutouts &amp; stickers (Mode C). Child workers exit immediately so RAM/VRAM returns cleanly to EffectCraft.
      </div>

      <div class="tabs aigen-tabs">
        <button class="tab active aigen-subtab" data-sub="modeA" type="button">Mode A: Prompt-to-WASM Shader</button>
        <button class="tab aigen-subtab" data-sub="modeB" type="button">Mode B: Local Video VFX Overlay</button>
        <button class="tab aigen-subtab" data-sub="modeC" type="button">Mode C: Transparent PNG Cutout</button>
        <button class="tab aigen-subtab" data-sub="models" type="button">Open-Source Models &amp; LLM Config</button>
      </div>

      <!-- MODE A -->
      <div id="aigenPaneModeA" class="aigen-pane">
        <div class="aigen-grid-2">
          <div class="assist-card">
            <h2>1. Describe Effect or Shader Behavior</h2>
            <p class="insp-desc">Synthesizes AssemblyScript ABI-1 source via local Ollama/llama.cpp or built-in offline procedural DSP synthesizer, compiles via <code>asc</code> with 0 imports, and runs a 32x32 verification frame.</p>
            <textarea id="aigenPromptA" class="caps-textarea aigen-textarea" placeholder="Example: Retro VHS chromatic scanline glitch with warm neon halation glow and subtle vignette..."></textarea>
            <div class="caps-settings-grid aigen-stack-gap">
              <label>Plugin ID Slug (Optional) <input id="aigenPluginIdInp" type="text" placeholder="auto ecfx.ai-..." /></label>
              <label>Category
                <select id="aigenCatSel">
                  <option value="Stylize">Stylize</option>
                  <option value="Cinematography">Cinematography</option>
                  <option value="Color">Color</option>
                  <option value="Distort">Distort</option>
                  <option value="VFX">VFX</option>
                </select>
              </label>
            </div>
            <div class="assist-btn-row aigen-stack-gap">
              <button id="aigenCompileBtn" class="btn primary" type="button">Generate, Compile &amp; Verify .wasm</button>
              <button id="aigenApplyWasmBtn" class="btn primary-outline" type="button" disabled>Apply to Selected Layer</button>
              <button id="aigenSaveWasmBtn" class="btn secondary" type="button" disabled>Save to My Custom Plugins</button>
            </div>
          </div>

          <div class="assist-card">
            <h2>2. Verification Telemetry &amp; 32x32 Frame Proof</h2>
            <div id="aigenVerifySummary" class="status-bar">Ready. Enter any effect prompt and click Generate, Compile &amp; Verify.</div>
            <div class="aigen-swatch-row">
              <div class="aigen-swatch-box">
                <span class="scope-label">Synthetic Input</span>
                <img id="aigenVerifyBeforeImg" class="aigen-swatch-img hidden" alt="Synthetic Before" />
              </div>
              <div class="aigen-swatch-box">
                <span class="scope-label">Verified .wasm Output</span>
                <img id="aigenVerifyAfterImg" class="aigen-swatch-img hidden" alt="Verified After" />
              </div>
            </div>
            <label class="subbar-fld aigen-stack-gap">Generated / Editable AssemblyScript Source
              <textarea id="aigenCodeEditor" class="caps-textarea aigen-code" spellcheck="false" placeholder="// Generated ec_render source will appear here..."></textarea>
            </label>
            <div class="assist-btn-row aigen-stack-gap">
              <button id="aigenRecompileCodeBtn" class="btn secondary" type="button">Re-Verify Edited Code</button>
            </div>
          </div>
        </div>

        <div class="assist-card aigen-stack-gap">
          <h2>My Saved Custom .wasm Plugins (dist/Plug-ins/ecfx.ai-*.wasm)</h2>
          <div id="aigenSavedPluginsList" class="health-list aigen-stack-gap"></div>
        </div>
      </div>

      <!-- MODE B -->
      <div id="aigenPaneModeB" class="aigen-pane hidden">
        <div class="aigen-grid-2">
          <div class="assist-card">
            <h2>Mode B: Pitch-Black VFX Overlay Generator</h2>
            <p class="insp-desc">Runs open-weights video engines (Wan 2.2 TI2V-5B / LTX-2.5 / Kandinsky 6.0 Lite) or offline procedural VFX frames in an ephemeral subprocess for clean <code>Screen</code> / <code>Add</code> compositing.</p>
            <textarea id="aigenPromptB" class="caps-textarea aigen-textarea" placeholder="Example: Golden plasma explosion shockwave ring with flying ember sparks..."></textarea>
            <div class="caps-settings-grid aigen-stack-gap">
              <label>Video Engine
                <select id="aigenModelB">
                  <option value="wan22_ti2v_5b">Wan 2.2 TI2V-5B (Apache-2.0)</option>
                  <option value="ltx_25_vfx">LTX-2.5 Fast VFX</option>
                  <option value="kandinsky_60_lite">Kandinsky 6.0 Lite</option>
                </select>
              </label>
              <label>VFX Archetype
                <select id="aigenPresetB">
                  <option value="explosion">Explosion / Fire Burst</option>
                  <option value="shockwave">Shockwave Ring</option>
                  <option value="lightning">Electric Lightning Arc</option>
                  <option value="smoke">Volumetric Smoke Plume</option>
                </select>
              </label>
              <label>Import Blend Mode
                <select id="aigenBlendB">
                  <option value="SCREEN">Screen (Clean Over Footage)</option>
                  <option value="ADD">Add / Linear Dodge (Intense)</option>
                </select>
              </label>
              <label class="s-toggle-row"><input id="aigenEnhanceB" type="checkbox" checked /><span>VFX Prompt Enhancer (#000 BG)</span></label>
            </div>
            <div class="assist-btn-row aigen-stack-gap">
              <button id="aigenRunBBtn" class="btn primary" type="button">Generate Black-BG VFX Clip</button>
              <button id="aigenImportBBtn" class="btn primary-outline" type="button" disabled>Import to Comp (Screen/Add)</button>
            </div>
          </div>

          <div class="assist-card">
            <h2>Pure Black (#000000) Alpha-Ready Preview</h2>
            <div class="aigen-black-stage">
              <img id="aigenPreviewB" class="aigen-preview-img hidden" alt="VFX Overlay Preview" />
              <span id="aigenEmptyB" class="insp-desc">Generate a VFX clip to preview on pitch-black compositing backdrop.</span>
            </div>
          </div>
        </div>
      </div>

      <!-- MODE C -->
      <div id="aigenPaneModeC" class="aigen-pane hidden">
        <div class="aigen-grid-2">
          <div class="assist-card">
            <h2>Mode C: Transparent RGBA Cutouts &amp; Stickers</h2>
            <p class="insp-desc">Synthesizes 32-bit RGBA transparent PNG props, stickers, and torn collage elements via FLUX.2 [klein] 4B / Z-Image-Turbo / LayerDiffuse without green-screen keying.</p>
            <textarea id="aigenPromptC" class="caps-textarea aigen-textarea" placeholder="Example: Chrome holographic trophy badge with subtle electric cyan rim light..."></textarea>
            <div class="caps-settings-grid aigen-stack-gap">
              <label>Cutout Model
                <select id="aigenModelC">
                  <option value="flux2_klein_4b">FLUX.2 [klein] 4B + Alpha</option>
                  <option value="z_image_turbo">Z-Image-Turbo 6B (GGUF)</option>
                  <option value="layer_diffuse_alpha">LayerDiffuse RGBA Head</option>
                </select>
              </label>
              <label>Cutout Style
                <select id="aigenStyleC">
                  <option value="sticker">Die-Cut Sticker / Badge</option>
                  <option value="editorial_torn">Torn Editorial Paper Cutout</option>
                  <option value="prop">2.5D Studio Object Prop</option>
                </select>
              </label>
            </div>
            <div class="assist-btn-row aigen-stack-gap">
              <button id="aigenRunCBtn" class="btn primary" type="button">Generate Transparent RGBA PNG</button>
              <button id="aigenImportCBtn" class="btn primary-outline" type="button" disabled>Import Alpha PNG to Comp</button>
            </div>
          </div>

          <div class="assist-card">
            <h2>32-Bit RGBA Transparency Checkerboard Preview</h2>
            <div class="aigen-checker-stage">
              <img id="aigenPreviewC" class="aigen-preview-img hidden" alt="Transparent RGBA Cutout" />
              <span id="aigenEmptyC" class="insp-desc">Generate a PNG cutout to inspect true alpha transparency edges.</span>
            </div>
          </div>
        </div>
      </div>

      <!-- MODELS & LLM SETTINGS -->
      <div id="aigenPaneModels" class="aigen-pane hidden">
        <div class="assist-card">
          <h2>Local Coding LLM Settings (Mode A Optional Upgrade)</h2>
          <p class="insp-desc">Leave set to <strong>Zero-Key Offline Synthesizer</strong> for instant compilation without external LLM daemons, or point to local Ollama / llama.cpp.</p>
          <div class="caps-settings-grid aigen-stack-gap">
            <label>Provider
              <select id="aigenLlmProv">
                <option value="offline_heuristic">Zero-Key Offline Synthesizer (Built-In)</option>
                <option value="ollama">Local Ollama (127.0.0.1:11434)</option>
                <option value="llamacpp">Local llama.cpp Server</option>
                <option value="openai_compat">OpenAI-Compatible Local Server</option>
              </select>
            </label>
            <label>Endpoint URL <input id="aigenLlmUrl" type="text" value="http://127.0.0.1:11434/v1/chat/completions" /></label>
            <label>Model ID <input id="aigenLlmModel" type="text" value="qwen2.5-coder:7b" /></label>
            <label class="s-toggle-row"><input id="aigenDryRunChk" type="checkbox" checked /><span>Enable Ephemeral Dry-Run / Procedural Fallback</span></label>
          </div>
          <div class="assist-btn-row aigen-stack-gap">
            <button id="aigenSaveCfgBtn" class="btn secondary" type="button">Save LLM Config</button>
          </div>
        </div>

        <div class="assist-card aigen-stack-gap">
          <h2>Open-Source Local Model Weights (assets/ai-models/, On-Demand)</h2>
          <div id="aigenModelsList" class="cap-grid aigen-stack-gap"></div>
        </div>
      </div>

      <div class="assist-card aigen-stack-gap">
        <div class="studio-modal-head">
          <h2>Ephemeral Worker Queue &amp; Memory Release Log</h2>
          <button id="aigenRefreshBtn" class="btn secondary" type="button">Refresh Status</button>
        </div>
        <div id="aigenJobsList" class="health-list aigen-stack-gap"></div>
      </div>
    </div>
  `;

  let lastCompiled = null;
  let lastJobB = null;
  let lastJobC = null;

  function switchSubtab(name) {
    container.querySelectorAll(".aigen-subtab").forEach((b) => {
      b.classList.toggle("active", b.dataset.sub === name);
    });
    const map = {
      modeA: "aigenPaneModeA",
      modeB: "aigenPaneModeB",
      modeC: "aigenPaneModeC",
      models: "aigenPaneModels"
    };
    Object.entries(map).forEach(([k, id]) => {
      const elPane = document.getElementById(id);
      if (elPane) elPane.classList.toggle("hidden", k !== name);
    });
  }

  container.querySelectorAll(".aigen-subtab").forEach((btn) => {
    btn.addEventListener("click", () => switchSubtab(btn.dataset.sub));
  });

  function renderSavedPlugins(plugins) {
    const host = document.getElementById("aigenSavedPluginsList");
    if (!host) return;
    host.innerHTML = "";
    if (!plugins || plugins.length === 0) {
      host.innerHTML = `<div class="insp-desc">No custom AI .wasm plugins saved yet.</div>`;
      return;
    }
    for (const p of plugins) {
      const row = document.createElement("div");
      row.className = "health-row";
      row.innerHTML = `
        <div>
          <div class="health-row-title aigen-title-ok">${p.name} (${p.pluginId})</div>
          <div class="health-row-desc">${p.category} · ${p.wasmBytes} bytes · ${p.wasmPath}</div>
        </div>
      `;
      const btn = document.createElement("button");
      btn.className = "btn primary-outline";
      btn.type = "button";
      btn.textContent = "Apply to Comp";
      btn.onclick = () => bridge.runWithActionLock("aigenApplySaved", async () => {
        const res = await bridge.postJson("/api/modules/ai-generator/shader/apply", {
          pluginId: p.pluginId,
          wasmPath: p.wasmPath,
          manifest: { id: p.pluginId, name: p.name, category: p.category, params: p.params }
        });
        bridge.setStatus(res.ok ? res.message : (res.error || "Apply failed"), !res.ok);
        bridge.pollStatus(true);
      });
      row.appendChild(btn);
      host.appendChild(row);
    }
  }

  function renderModels(models) {
    const grid = document.getElementById("aigenModelsList");
    if (!grid) return;
    grid.innerHTML = "";
    for (const m of models || []) {
      const row = document.createElement("div");
      row.className = "health-row aigen-list-card";
      const cls = m.installed ? "aigen-title-ok" : "aigen-title-warn";
      row.innerHTML = `
        <div>
          <div class="health-row-title ${cls}">${m.name} (${m.sizeMb} MB · ${m.license})</div>
          <div class="health-row-desc">${m.installed ? "Installed" : "Not Downloaded"} · ${m.runtime} · ${m.desc}</div>
        </div>
      `;
      const box = document.createElement("div");
      box.className = "aigen-btn-gap";
      const dlBtn = document.createElement("button");
      dlBtn.className = "btn secondary";
      dlBtn.type = "button";
      dlBtn.textContent = m.installed ? "Re-Download" : "Download";
      dlBtn.onclick = () => bridge.runWithActionLock("aigenDl", async () => {
        bridge.setStatus(`Downloading ${m.filename} to assets/ai-models/...`);
        const d = await bridge.postJson("/api/modules/ai-generator/models/download", { modelId: m.id });
        bridge.setStatus(d.ok ? `Downloaded ${m.filename}.` : (d.error || "Download failed."), !d.ok);
        refreshAll();
      });
      const vfBtn = document.createElement("button");
      vfBtn.className = "btn secondary";
      vfBtn.type = "button";
      vfBtn.textContent = "Verify";
      vfBtn.onclick = () => bridge.runWithActionLock("aigenVf", async () => {
        const d = await bridge.postJson("/api/modules/ai-generator/models/verify", { modelId: m.id });
        bridge.setStatus(d.message || "Verified.", !d.ok);
      });
      box.appendChild(dlBtn);
      box.appendChild(vfBtn);
      row.appendChild(box);
      grid.appendChild(row);
    }
  }

  function renderJobs(jobs) {
    const list = document.getElementById("aigenJobsList");
    if (!list) return;
    list.innerHTML = "";
    if (!jobs || jobs.length === 0) {
      list.innerHTML = `<div class="insp-desc">No ephemeral Mode B/C worker jobs yet.</div>`;
      return;
    }
    for (const j of jobs) {
      if (j.mode === "video_vfx" && j.status === "completed") lastJobB = j;
      if (j.mode === "image_cutout" && j.status === "completed") lastJobC = j;

      const row = document.createElement("div");
      row.className = "health-row";
      const cls = j.status === "completed" ? "aigen-title-ok" : j.status === "failed" ? "aigen-title-bad" : "aigen-title-run";
      row.innerHTML = `
        <div>
          <div class="health-row-title ${cls}">${j.mode.toUpperCase()} · ${j.status} (PID ${j.pid || "-"} | ${j.progress}% | RAM Freed: ${j.vramReleased ? "YES" : "NO"})</div>
          <div class="health-row-desc">${j.message || ""}</div>
        </div>
      `;
      const box = document.createElement("div");
      box.className = "aigen-btn-gap";
      if (j.status === "running" || j.status === "queued") {
        const cancelBtn = document.createElement("button");
        cancelBtn.className = "btn secondary";
        cancelBtn.type = "button";
        cancelBtn.textContent = "Cancel";
        cancelBtn.onclick = async () => {
          await bridge.postJson("/api/modules/ai-generator/jobs/cancel", { jobId: j.id });
          refreshAll();
        };
        box.appendChild(cancelBtn);
      } else if (j.status === "completed") {
        const impBtn = document.createElement("button");
        impBtn.className = "btn primary";
        impBtn.type = "button";
        impBtn.textContent = "Import to Comp";
        impBtn.onclick = () => bridge.runWithActionLock("aigenImportJob", async () => {
          const blendMode = document.getElementById("aigenBlendB")?.value || "SCREEN";
          const res = await bridge.postJson("/api/modules/ai-generator/jobs/import", { jobId: j.id, blendMode });
          bridge.setStatus(res.ok ? res.message : (res.error || "Import failed."), !res.ok);
          bridge.pollStatus(true);
        });
        box.appendChild(impBtn);
      }
      row.appendChild(box);
      list.appendChild(row);
    }

    if (lastJobB) {
      const imgB = document.getElementById("aigenPreviewB");
      const empB = document.getElementById("aigenEmptyB");
      const impB = document.getElementById("aigenImportBBtn");
      if (imgB) { imgB.src = `/api/modules/ai-generator/jobs/preview?id=${encodeURIComponent(lastJobB.id)}&t=${Date.now()}`; imgB.classList.remove("hidden"); }
      if (empB) empB.classList.add("hidden");
      if (impB) impB.disabled = false;
    }
    if (lastJobC) {
      const imgC = document.getElementById("aigenPreviewC");
      const empC = document.getElementById("aigenEmptyC");
      const impC = document.getElementById("aigenImportCBtn");
      if (imgC) { imgC.src = `/api/modules/ai-generator/jobs/preview?id=${encodeURIComponent(lastJobC.id)}&t=${Date.now()}`; imgC.classList.remove("hidden"); }
      if (empC) empC.classList.add("hidden");
      if (impC) impC.disabled = false;
    }
  }

  async function refreshAll() {
    const res = await bridge.getJson("/api/modules/ai-generator/status");
    if (!res.ok) return;
    if (res.config) {
      const p = document.getElementById("aigenLlmProv");
      const u = document.getElementById("aigenLlmUrl");
      const m = document.getElementById("aigenLlmModel");
      if (p) p.value = res.config.provider;
      if (u) u.value = res.config.endpointUrl;
      if (m) m.value = res.config.model;
    }
    renderSavedPlugins(res.customPlugins || []);
    renderModels(res.models || []);
    renderJobs(res.jobs || []);
  }

  async function runCompile(useCustomCode = false) {
    const prompt = document.getElementById("aigenPromptA")?.value?.trim() || "Neon VHS chromatic glow";
    const pluginId = document.getElementById("aigenPluginIdInp")?.value?.trim() || "";
    const category = document.getElementById("aigenCatSel")?.value || "Stylize";
    const customEffectTs = useCustomCode ? document.getElementById("aigenCodeEditor")?.value || "" : "";
    const summaryEl = document.getElementById("aigenVerifySummary");
    if (summaryEl) summaryEl.textContent = "Compiling AssemblyScript & running headless 32x32 frame verify...";

    const res = await bridge.postJson("/api/modules/ai-generator/shader/compile", {
      prompt,
      pluginId,
      category,
      customEffectTs
    });
    if (!res.ok) {
      if (summaryEl) summaryEl.textContent = res.error || "Compile/Verification failed.";
      bridge.setStatus(res.error || "Compile failed.", true);
      return;
    }
    lastCompiled = res;
    if (summaryEl) {
      summaryEl.textContent = `VERIFIED PASS: ${res.pluginId} (${res.wasmBytes} bytes, 0 imports, ${res.renderCheck.dimensions} rc=0, ${res.renderCheck.changedComponents} components changed, ${res.engine})`;
    }
    const ed = document.getElementById("aigenCodeEditor");
    if (ed) ed.value = res.effectTs || "";
    const bImg = document.getElementById("aigenVerifyBeforeImg");
    const aImg = document.getElementById("aigenVerifyAfterImg");
    if (bImg) { bImg.src = res.beforeDataUrl; bImg.classList.remove("hidden"); }
    if (aImg) { aImg.src = res.afterDataUrl; aImg.classList.remove("hidden"); }
    document.getElementById("aigenApplyWasmBtn").disabled = false;
    document.getElementById("aigenSaveWasmBtn").disabled = false;
    bridge.setStatus(`Compiled & verified ${res.pluginId} (${res.wasmBytes} bytes, 0 imports).`);
  }

  document.getElementById("aigenCompileBtn").onclick = () => bridge.runWithActionLock("aigenCompile", () => runCompile(false));
  document.getElementById("aigenRecompileCodeBtn").onclick = () => bridge.runWithActionLock("aigenRecompile", () => runCompile(true));

  document.getElementById("aigenSaveWasmBtn").onclick = () => bridge.runWithActionLock("aigenSaveWasm", async () => {
    if (!lastCompiled) return;
    const res = await bridge.postJson("/api/modules/ai-generator/shader/save", {
      pluginId: lastCompiled.pluginId,
      wasmPath: lastCompiled.wasmPath,
      manifest: lastCompiled.manifest,
      effectTs: document.getElementById("aigenCodeEditor")?.value || lastCompiled.effectTs
    });
    bridge.setStatus(res.ok ? `Saved ${res.plugin?.pluginId} to My Custom Plugins & dist/Plug-ins/.` : (res.error || "Save failed"), !res.ok);
    if (res.ok) renderSavedPlugins(res.plugins || []);
  });

  document.getElementById("aigenApplyWasmBtn").onclick = () => bridge.runWithActionLock("aigenApplyWasm", async () => {
    if (!lastCompiled) return;
    const res = await bridge.postJson("/api/modules/ai-generator/shader/apply", {
      pluginId: lastCompiled.pluginId,
      wasmPath: lastCompiled.wasmPath,
      manifest: lastCompiled.manifest
    });
    bridge.setStatus(res.ok ? res.message : (res.error || "Apply failed"), !res.ok);
    bridge.pollStatus(true);
  });

  document.getElementById("aigenRunBBtn").onclick = () => bridge.runWithActionLock("aigenRunB", async () => {
    const prompt = document.getElementById("aigenPromptB")?.value?.trim() || "Golden fireball explosion shockwave ring";
    const modelId = document.getElementById("aigenModelB")?.value || "wan22_ti2v_5b";
    const vfxPreset = document.getElementById("aigenPresetB")?.value || "explosion";
    const blendMode = document.getElementById("aigenBlendB")?.value || "SCREEN";
    const enhanceVfx = Boolean(document.getElementById("aigenEnhanceB")?.checked);
    const dryRun = Boolean(document.getElementById("aigenDryRunChk")?.checked);
    const res = await bridge.postJson("/api/modules/ai-generator/jobs/start", {
      mode: "video_vfx",
      modelId,
      dryRun,
      params: { prompt, vfxPreset, blendMode, enhanceVfx }
    });
    bridge.setStatus(res.ok ? `Started Mode B VFX worker (${res.job?.id}).` : (res.error || "Failed."), !res.ok);
    refreshAll();
  });

  document.getElementById("aigenImportBBtn").onclick = () => bridge.runWithActionLock("aigenImpB", async () => {
    if (!lastJobB) return;
    const blendMode = document.getElementById("aigenBlendB")?.value || "SCREEN";
    const res = await bridge.postJson("/api/modules/ai-generator/jobs/import", { jobId: lastJobB.id, blendMode });
    bridge.setStatus(res.ok ? res.message : (res.error || "Import failed"), !res.ok);
    bridge.pollStatus(true);
  });

  document.getElementById("aigenRunCBtn").onclick = () => bridge.runWithActionLock("aigenRunC", async () => {
    const prompt = document.getElementById("aigenPromptC")?.value?.trim() || "Chrome glowing trophy badge sticker";
    const modelId = document.getElementById("aigenModelC")?.value || "flux2_klein_4b";
    const cutoutStyle = document.getElementById("aigenStyleC")?.value || "sticker";
    const dryRun = Boolean(document.getElementById("aigenDryRunChk")?.checked);
    const res = await bridge.postJson("/api/modules/ai-generator/jobs/start", {
      mode: "image_cutout",
      modelId,
      dryRun,
      params: { prompt, cutoutStyle }
    });
    bridge.setStatus(res.ok ? `Started Mode C Cutout worker (${res.job?.id}).` : (res.error || "Failed."), !res.ok);
    refreshAll();
  });

  document.getElementById("aigenImportCBtn").onclick = () => bridge.runWithActionLock("aigenImpC", async () => {
    if (!lastJobC) return;
    const res = await bridge.postJson("/api/modules/ai-generator/jobs/import", { jobId: lastJobC.id });
    bridge.setStatus(res.ok ? res.message : (res.error || "Import failed"), !res.ok);
    bridge.pollStatus(true);
  });

  document.getElementById("aigenSaveCfgBtn").onclick = () => bridge.runWithActionLock("aigenSaveCfg", async () => {
    const res = await bridge.postJson("/api/modules/ai-generator/config", {
      provider: document.getElementById("aigenLlmProv")?.value || "offline_heuristic",
      endpointUrl: document.getElementById("aigenLlmUrl")?.value || "",
      model: document.getElementById("aigenLlmModel")?.value || ""
    });
    bridge.setStatus(res.ok ? "Saved Prompt-to-Effect LLM configuration." : (res.error || "Save failed."), !res.ok);
  });

  document.getElementById("aigenRefreshBtn").onclick = refreshAll;

  try {
    const es = new EventSource("/api/modules/ai-generator/jobs/stream");
    es.onmessage = () => refreshAll();
  } catch {}

  await refreshAll();
}
