export async function mount(container, bridge) {
  container.innerHTML = `
    <div class="workflow-scroll">
      <div class="assist-card" style="margin-bottom:12px;">
        <div class="studio-modal-head">
          <div>
            <h2>MCP AI Co-Director &amp; Native EffectCraft Orchestrator</h2>
            <p class="insp-desc">Translates plain English editing instructions into deterministic, schema-validated Studio tools &amp; native <code>effectcraft-cli mcp</code> calls through the serialized gateway queue.</p>
          </div>
          <div class="assist-btn-row">
            <label class="s-toggle-row" style="gap:6px;"><input id="dirDryRunChk" type="checkbox" checked /><span>Dry-Run Plan Preview</span></label>
            <button id="dirUndoBtn" class="btn secondary" type="button">Undo Last Director Action</button>
          </div>
        </div>
      </div>

      <div class="camroto-workspace" style="padding:0;">
        <section class="camroto-col">
          <div class="assist-card">
            <h2>1. Co-Director Instruction &amp; Chat</h2>
            <textarea id="dirPromptInput" class="caps-textarea" style="min-height:92px;" placeholder="Example: Convert to 9:16 Reels, apply MagnatesMedia Documentary style, generate Hinglish Whisper captions, sync 128 BPM beat markers, and run comp health check..."></textarea>
            <div class="assist-btn-row" style="margin-top:8px;">
              <button id="dirPlanBtn" class="btn primary" type="button">Generate Edit Plan</button>
              <button id="dirExecBtn" class="btn primary-outline" type="button">Execute Plan</button>
              <button id="dirMcpProbeBtn" class="btn secondary" type="button">Inspect Native MCP Tools</button>
            </div>
          </div>

          <div class="assist-card">
            <h2>2. Proposed Tool Plan (Review Before Executing)</h2>
            <div id="dirPlanList" class="health-list" style="margin-top:8px;">
              <div class="insp-desc">Click <strong>Generate Edit Plan</strong> to preview deterministic tool calls before mutating your timeline.</div>
            </div>
          </div>

          <div class="assist-card">
            <h2>3. Provider-Agnostic AI Model Settings</h2>
            <p class="insp-desc">Stored strictly locally in <code>config/director.local.json</code> (gitignored; keys never logged).</p>
            <div class="caps-settings-grid" style="margin-top:8px;">
              <label>Provider Mode
                <select id="dirProvSel">
                  <option value="offline_heuristic">Zero-Key Offline Planner (Built-In)</option>
                  <option value="ollama">Local Ollama (127.0.0.1:11434)</option>
                  <option value="llamacpp">Local llama.cpp Server</option>
                  <option value="openai_compat">OpenAI-Compatible API</option>
                </select>
              </label>
              <label>Endpoint URL <input id="dirEndpointInp" type="text" value="http://127.0.0.1:11434/v1/chat/completions" /></label>
              <label>Model ID <input id="dirModelInp" type="text" value="qwen2.5:7b" /></label>
              <label>API Key (Optional) <input id="dirKeyInp" type="password" placeholder="Leave blank for local models" /></label>
            </div>
            <div class="assist-btn-row" style="margin-top:8px;">
              <button id="dirSaveCfgBtn" class="btn secondary" type="button">Save Provider Settings</button>
            </div>
          </div>
        </section>

        <section class="camroto-col">
          <div class="assist-card" style="flex:1;display:flex;flex-direction:column;">
            <h2>Execution Audit Log (<span id="dirToolCountLbl">0</span> Registered Tools)</h2>
            <div id="dirAuditList" class="health-list" style="flex:1;max-height:460px;margin-top:8px;"></div>
            <div id="dirStatusLbl" class="status-bar" style="margin-top:10px;">Co-Director ready.</div>
          </div>
        </section>
      </div>
    </div>
  `;

  let pendingSteps = [];

  function setDirStatus(msg, err = false) {
    const el = document.getElementById("dirStatusLbl");
    if (el) { el.textContent = msg; el.style.color = err ? "#f87171" : "#93a0b8"; }
  }

  function renderPlan() {
    const list = document.getElementById("dirPlanList");
    if (!list) return;
    if (pendingSteps.length === 0) {
      list.innerHTML = `<div class="insp-desc">No pending plan steps yet.</div>`;
      return;
    }
    list.innerHTML = pendingSteps.map((s, i) => `
      <div class="health-row">
        <div>
          <div class="health-row-title" style="color:#38bdf8;">${i + 1}. ${s.tool}</div>
          <div class="health-row-desc">${s.note || ""} · args=${JSON.stringify(s.args || {})}</div>
        </div>
      </div>
    `).join("");
  }

  function renderAudit(logs) {
    const el = document.getElementById("dirAuditList");
    if (!el) return;
    if (!logs || logs.length === 0) {
      el.innerHTML = `<div class="insp-desc">Zero Director executions yet.</div>`;
      return;
    }
    el.innerHTML = logs.map((l) => `
      <div class="health-row">
        <div>
          <div class="health-row-title" style="color:${l.ok ? "#86efac" : "#f87171"}">${l.tool} (${l.ok ? "OK" : "ERROR"})</div>
          <div class="health-row-desc">${l.message || ""}</div>
        </div>
      </div>
    `).join("");
  }

  async function executePendingPlan() {
    if (pendingSteps.length === 0) return setDirStatus("Generate an edit plan first.", true);
    const res = await bridge.postJson("/api/modules/mcp-director/execute", { steps: pendingSteps });
    if (!res.ok) return setDirStatus(res.error || "Execution failed.", true);
    for (const r of res.results || []) {
      if (r.clientAction === "setBrandKit" && r.brandKit) {
        const st = bridge.getState();
        st.brandKit = r.brandKit;
        localStorage.setItem("ec_brand_kit", JSON.stringify(r.brandKit));
      }
    }
    renderAudit(res.auditLog || []);
    setDirStatus(`Executed ${res.executed} step(s) (${res.mutatedSteps || 0} EffectCraft undoable step(s)).`);
    bridge.pollStatus(true);
  }

  document.getElementById("dirPlanBtn")?.addEventListener("click", () => bridge.runWithActionLock("dirPlan", async () => {
    const prompt = document.getElementById("dirPromptInput")?.value || "";
    const d = await bridge.postJson("/api/modules/mcp-director/plan", { prompt });
    if (!d.ok) return setDirStatus(d.error || "Planning failed.", true);
    pendingSteps = d.steps || [];
    renderPlan();
    const dryRun = Boolean(document.getElementById("dirDryRunChk")?.checked);
    setDirStatus(`Planned ${pendingSteps.length} validated step(s) via ${d.source}.`);
    if (!dryRun) {
      await executePendingPlan();
    }
  }));

  document.getElementById("dirExecBtn")?.addEventListener("click", () => bridge.runWithActionLock("dirExec", executePendingPlan));

  document.getElementById("dirUndoBtn")?.addEventListener("click", () => bridge.runWithActionLock("dirUndo", async () => {
    const d = await bridge.postJson("/api/modules/mcp-director/undo-last", {});
    setDirStatus(d.ok ? d.message : (d.error || "Undo failed."), !d.ok);
    if (d.auditLog) renderAudit(d.auditLog);
    bridge.pollStatus(true);
  }));

  document.getElementById("dirSaveCfgBtn")?.addEventListener("click", () => bridge.runWithActionLock("dirCfg", async () => {
    const payload = {
      provider: document.getElementById("dirProvSel")?.value,
      endpointUrl: document.getElementById("dirEndpointInp")?.value,
      model: document.getElementById("dirModelInp")?.value,
      apiKey: document.getElementById("dirKeyInp")?.value || undefined
    };
    const d = await bridge.postJson("/api/modules/mcp-director/settings", payload);
    setDirStatus(d.ok ? `Saved settings (${d.config?.provider} / ${d.config?.model}).` : (d.error || "Save failed."), !d.ok);
  }));

  document.getElementById("dirMcpProbeBtn")?.addEventListener("click", () => bridge.runWithActionLock("dirMcp", async () => {
    const d = await bridge.postJson("/api/modules/mcp-director/mcp-demo-list", {});
    if (!d.ok) return setDirStatus(d.error || "MCP probe failed.", true);
    const count = (d.result?.tools || []).length;
    setDirStatus(`Native effectcraft-cli mcp server responded cleanly (${count} built-in host MCP tools discovered).`);
  }));

  const initRes = await bridge.getJson("/api/modules/mcp-director/tools");
  if (initRes.ok) {
    const lbl = document.getElementById("dirToolCountLbl");
    if (lbl) lbl.textContent = String((initRes.tools || []).length);
    if (initRes.config) {
      document.getElementById("dirProvSel").value = initRes.config.provider || "offline_heuristic";
      document.getElementById("dirEndpointInp").value = initRes.config.endpointUrl || "";
      document.getElementById("dirModelInp").value = initRes.config.model || "";
    }
    renderAudit(initRes.auditLog || []);
  }
}
