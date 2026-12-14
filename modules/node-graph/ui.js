export async function mount(container, bridge) {
  container.innerHTML = `
    <div class="workflow-scroll">
      <div class="assist-card" style="margin-bottom:12px;">
        <div class="studio-modal-head">
          <div>
            <h2>Visual FX Node Graph &amp; Macro Slider Publisher</h2>
            <p class="insp-desc">Wire ABI-1 &amp; ABI-2 WASM shaders into a cycle-checked DAG, publish Macro Sliders, exchange <code>.ecpack</code> bundles, or compile massive multi-layer <code>.ecproj</code> timelines instantaneously.</p>
          </div>
          <div class="assist-btn-row">
            <button id="ngValidateBtn" class="btn secondary" type="button">Check DAG &amp; Cycles</button>
            <button id="ngApplyChainBtn" class="btn primary" type="button">Apply Chain to Layer (1 Undo)</button>
          </div>
        </div>
      </div>

      <div class="camroto-workspace" style="padding:0;">
        <section class="camroto-col" style="flex:1.4;">
          <div class="assist-card">
            <div class="host-meta-row" style="margin-bottom:8px;">
              <label class="subbar-fld" style="flex:1;">Add WASM Shader Node
                <select id="ngShaderPick"></select>
              </label>
              <button id="ngAddShaderBtn" class="btn secondary" type="button">+ Shader Node</button>
              <button id="ngResetGraphBtn" class="btn secondary" type="button">Reset Default Chain</button>
            </div>
            <div id="ngCanvasWrap" style="position:relative;height:360px;background:#070a11;border:1px solid var(--border);border-radius:8px;overflow:hidden;">
              <svg id="ngWireSvg" width="100%" height="100%" style="position:absolute;inset:0;pointer-events:none;"></svg>
              <div id="ngNodesLayer" style="position:absolute;inset:0;"></div>
            </div>
            <div class="assist-btn-row" style="margin-top:8px;">
              <label class="subbar-fld">Wire From <select id="ngFromSel"></select></label>
              <label class="subbar-fld">To <select id="ngToSel"></select></label>
              <button id="ngConnectBtn" class="btn secondary" type="button">Connect Edge</button>
              <label class="subbar-fld">Final Blend
                <select id="ngBlendSel">
                  <option>Normal</option><option>Screen</option><option>Add</option><option>Multiply</option><option>Overlay</option>
                </select>
              </label>
            </div>
          </div>
        </section>

        <section class="camroto-col">
          <div class="assist-card">
            <h2>Published Macro Sliders (Live Overrides)</h2>
            <div id="ngMacrosList" class="health-list" style="margin-top:6px;"></div>
          </div>

          <div class="assist-card">
            <h2>Open <code>.ecpack</code> Bundle &amp; Append-Only <code>.ecproj</code></h2>
            <div class="caps-settings-grid">
              <label>Pack Name <input id="ngPackNameInp" type="text" value="Kinetic Neon Grade" /></label>
              <label>Synthetic Captions Count <input id="ngCompileCount" type="number" min="10" max="500" value="220" /></label>
            </div>
            <div class="assist-btn-row" style="margin-top:10px;">
              <button id="ngExportEcpackBtn" class="btn primary-outline" type="button">Export .ecpack to assets/generated/</button>
              <label class="btn secondary" style="cursor:pointer;">Import .ecpack File<input id="ngImportEcpackFile" type="file" accept=".ecpack" class="hidden" /></label>
              <button id="ngCompileEcprojBtn" class="btn primary" type="button">Compile Heavy .ecproj</button>
            </div>
            <div id="ngDropZone" style="margin-top:10px;border:1px dashed var(--border);border-radius:8px;padding:10px;text-align:center;font-size:11.5px;color:var(--muted);">
              Drag &amp; drop any <code>.ecpack</code> bundle here to validate manifest, graph, and Brand Kit
            </div>
          </div>

          <div id="ngStatusLbl" class="status-bar">Node Graph ready.</div>
        </section>
      </div>
    </div>
  `;

  function setNgStatus(msg, err = false) {
    const el = document.getElementById("ngStatusLbl");
    if (el) { el.textContent = msg; el.style.color = err ? "#f87171" : "#93a0b8"; }
  }

  let shaders = [];
  let graph = {
    nodes: [
      { id: "in_clip", kind: "source", label: "Comp Footage Input", x: 24, y: 40 },
      { id: "fx_1", kind: "shader", pluginId: "ecfx.deep-glow", label: "Deep HDR Optical Glow", x: 220, y: 40, paramValues: { 0: 55, 1: 42, 2: 140 }, audioReactive: false },
      { id: "fx_2", kind: "shader", pluginId: "ecfx.film-halation", label: "35mm Film Halation", x: 220, y: 165, paramValues: { 0: 65, 1: 28 }, audioReactive: false },
      { id: "blend_out", kind: "blend", label: "Composite Blend", mode: "Normal", x: 460, y: 100 }
    ],
    edges: [
      { from: "in_clip", to: "fx_1" },
      { from: "fx_1", to: "fx_2" },
      { from: "fx_2", to: "blend_out" }
    ],
    macros: [
      { label: "Glow Intensity", nodeId: "fx_1", paramIdx: 2, min: 0, max: 300, value: 140 },
      { label: "Glow Radius", nodeId: "fx_1", paramIdx: 1, min: 2, max: 140, value: 42 },
      { label: "Halation Glow", nodeId: "fx_2", paramIdx: 0, min: 0, max: 100, value: 65 }
    ]
  };

  function hasPath(src, dst) {
    const seen = new Set([src]);
    const q = [src];
    while (q.length > 0) {
      const cur = q.shift();
      if (cur === dst) return true;
      for (const e of graph.edges) {
        if (e.from === cur && !seen.has(e.to)) {
          seen.add(e.to);
          q.push(e.to);
        }
      }
    }
    return false;
  }

  function renderGraphCanvas() {
    const svg = document.getElementById("ngWireSvg");
    const layer = document.getElementById("ngNodesLayer");
    const fromSel = document.getElementById("ngFromSel");
    const toSel = document.getElementById("ngToSel");
    const macrosEl = document.getElementById("ngMacrosList");
    if (!svg || !layer) return;

    layer.innerHTML = "";
    svg.innerHTML = "";

    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    for (const e of graph.edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) continue;
      const x1 = a.x + 150, y1 = a.y + 26;
      const x2 = b.x, y2 = b.y + 26;
      const pathEl = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const cx = (x1 + x2) * 0.5;
      pathEl.setAttribute("d", `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`);
      pathEl.setAttribute("stroke", "#38bdf8");
      pathEl.setAttribute("stroke-width", "2.5");
      pathEl.setAttribute("fill", "none");
      svg.appendChild(pathEl);
    }

    for (const n of graph.nodes) {
      const box = document.createElement("div");
      box.style.cssText = `position:absolute;left:${n.x}px;top:${n.y}px;width:154px;background:#131722;border:1px solid ${n.kind === "shader" ? "#3b82f6" : "#272b36"};border-radius:7px;padding:6px 8px;cursor:grab;user-select:none;font-size:11px;box-shadow:0 6px 16px rgba(0,0,0,0.45);`;
      box.innerHTML = `
        <div style="font-weight:700;color:#eceef2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${n.label}</div>
        <div style="font-size:10px;color:#8b93a6;">${n.kind === "shader" ? n.pluginId : n.kind}</div>
      `;
      if (n.kind === "shader") {
        const audioLbl = document.createElement("label");
        audioLbl.style.cssText = "display:flex;align-items:center;gap:4px;font-size:10px;color:#93c5fd;margin-top:4px;";
        audioLbl.innerHTML = `<input type="checkbox" ${n.audioReactive ? "checked" : ""} /> <span>Audio Link</span>`;
        audioLbl.querySelector("input").onchange = (ev) => { n.audioReactive = ev.target.checked; };
        box.appendChild(audioLbl);
      }

      box.onmousedown = (ev) => {
        if (ev.target.tagName === "INPUT") return;
        const sx = ev.clientX - n.x;
        const sy = ev.clientY - n.y;
        const onMove = (me) => {
          n.x = Math.max(4, Math.min(540, me.clientX - sx));
          n.y = Math.max(4, Math.min(290, me.clientY - sy));
          renderGraphCanvas();
        };
        const onUp = () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      };
      layer.appendChild(box);
    }

    if (fromSel && toSel) {
      const opts = graph.nodes.map((n) => `<option value="${n.id}">${n.label}</option>`).join("");
      fromSel.innerHTML = opts;
      toSel.innerHTML = opts;
    }

    if (macrosEl) {
      macrosEl.innerHTML = "";
      for (const m of graph.macros) {
        const row = document.createElement("div");
        row.className = "health-row";
        row.innerHTML = `<div><div class="health-row-title" style="color:#eceef2">${m.label}</div><div class="health-row-desc">${m.nodeId} · param #${m.paramIdx}</div></div><div style="display:flex;align-items:center;gap:8px;"><input type="range" min="${m.min}" max="${m.max}" value="${m.value}" style="width:120px;" /><strong>${m.value}</strong></div>`;
        const rng = row.querySelector("input");
        const valEl = row.querySelector("strong");
        rng.oninput = () => {
          m.value = Number(rng.value);
          valEl.textContent = String(m.value);
        };
        macrosEl.appendChild(row);
      }
    }
  }

  async function loadShaders() {
    const d = await bridge.getJson("/api/modules/node-graph/shaders");
    shaders = d.ok ? (d.shaders || []) : [];
    const pick = document.getElementById("ngShaderPick");
    if (pick) {
      pick.innerHTML = shaders.map((s) =>
        `<option value="${s.id}" ${s.disabled ? "disabled" : ""}>[ABI-${s.api}] ${s.name}${s.disabled ? " (Requires v0.26+)" : ""}</option>`
      ).join("");
    }
  }

  document.getElementById("ngAddShaderBtn")?.addEventListener("click", () => {
    const pid = document.getElementById("ngShaderPick")?.value;
    const s = shaders.find((x) => x.id === pid);
    if (!s) return;
    const nid = `fx_${Date.now().toString(36).slice(-4)}`;
    graph.nodes.push({ id: nid, kind: "shader", pluginId: s.id, label: s.name, x: 220, y: 240, paramValues: {}, audioReactive: false });
    renderGraphCanvas();
  });

  document.getElementById("ngConnectBtn")?.addEventListener("click", () => {
    const from = document.getElementById("ngFromSel")?.value;
    const to = document.getElementById("ngToSel")?.value;
    if (!from || !to) return;
    if (from === to || hasPath(to, from)) {
      return setNgStatus(`Cycle blocked: connecting ${from} -> ${to} creates a loop!`, true);
    }
    if (!graph.edges.some((e) => e.from === from && e.to === to)) {
      graph.edges.push({ from, to });
    }
    renderGraphCanvas();
    setNgStatus(`Connected ${from} -> ${to}.`);
  });

  document.getElementById("ngResetGraphBtn")?.addEventListener("click", () => {
    graph.edges = [
      { from: "in_clip", to: "fx_1" },
      { from: "fx_1", to: "fx_2" },
      { from: "fx_2", to: "blend_out" }
    ];
    renderGraphCanvas();
  });

  document.getElementById("ngValidateBtn")?.addEventListener("click", () => bridge.runWithActionLock("ngVal", async () => {
    const d = await bridge.postJson("/api/modules/node-graph/validate", graph);
    setNgStatus(d.ok ? `DAG Valid: ${(d.topoOrder || []).join(" -> ")}` : (d.error || "Cycle detected."), !d.ok);
  }));

  document.getElementById("ngApplyChainBtn")?.addEventListener("click", () => bridge.runWithActionLock("ngApply", async () => {
    const blend = graph.nodes.find((n) => n.kind === "blend");
    if (blend) blend.mode = document.getElementById("ngBlendSel")?.value || "Normal";
    const d = await bridge.postJson("/api/modules/node-graph/apply", { graph });
    setNgStatus(d.ok ? d.message : (d.error || "Apply chain failed."), !d.ok);
    bridge.pollStatus(true);
  }));

  document.getElementById("ngExportEcpackBtn")?.addEventListener("click", () => bridge.runWithActionLock("ngExport", async () => {
    const packName = document.getElementById("ngPackNameInp")?.value || "Studio Custom Pack";
    const d = await bridge.postJson("/api/modules/node-graph/ecpack/export", {
      name: packName,
      graph,
      brandKit: bridge.getState().brandKit,
      includeEcprojFragment: true
    });
    setNgStatus(d.ok ? `Exported ${d.fileName} (${d.bytes} B) -> ${d.outputPath}` : (d.error || "Export failed."), !d.ok);
  }));

  async function handleEcpackFile(file) {
    if (!file) return;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const d = await bridge.postJson("/api/modules/node-graph/ecpack/import", { base64: btoa(bin) });
    if (!d.ok) return setNgStatus(d.error || "Invalid .ecpack file.", true);
    if (d.graph && Array.isArray(d.graph.nodes)) {
      graph = d.graph;
      renderGraphCanvas();
    }
    setNgStatus(`Imported .ecpack "${d.manifest?.name}" (${d.dag?.nodeCount} nodes, ${d.sfxNames?.length || 0} SFX).`);
  }

  document.getElementById("ngImportEcpackFile")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (f) bridge.runWithActionLock("ngImp", () => handleEcpackFile(f));
  });

  const dz = document.getElementById("ngDropZone");
  if (dz) {
    dz.ondragover = (ev) => { ev.preventDefault(); dz.style.borderColor = "#38bdf8"; };
    dz.ondragleave = () => { dz.style.borderColor = "var(--border)"; };
    dz.ondrop = (ev) => {
      ev.preventDefault();
      dz.style.borderColor = "var(--border)";
      const f = ev.dataTransfer?.files?.[0];
      if (f) bridge.runWithActionLock("ngDrop", () => handleEcpackFile(f));
    };
  }

  document.getElementById("ngCompileEcprojBtn")?.addEventListener("click", () => bridge.runWithActionLock("ngEcproj", async () => {
    const cnt = Number(document.getElementById("ngCompileCount")?.value || 220);
    const d = await bridge.postJson("/api/modules/node-graph/compile-ecproj", {
      name: document.getElementById("ngPackNameInp")?.value || "Compiled 220-Layer Timeline",
      syntheticCaptionCount: cnt,
      brandKit: bridge.getState().brandKit
    });
    setNgStatus(d.ok ? `Compiled ${d.layerCount} layers -> ${d.outputPath}` : (d.error || "Compile failed."), !d.ok);
  }));

  await loadShaders();
  renderGraphCanvas();
}
