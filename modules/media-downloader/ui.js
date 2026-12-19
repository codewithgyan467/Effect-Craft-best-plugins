export async function mount(container, bridge) {
  container.innerHTML = `
    <div class="workflow-scroll">
      <div class="media-license-note aigen-banner">
        <strong>Media Downloader (Local &amp; Safe):</strong> Use only for media you own, public domain / CC0 assets, or content you have permission to edit. Downloads run strictly via ephemeral local <code>yt-dlp</code> / <code>gallery-dl</code> subprocesses (<code>shell: false</code>) into <code>assets/downloads/</code>.
      </div>

      <div class="assist-card aigen-banner">
        <div class="studio-modal-head">
          <div>
            <h2>Binary Setup (Detected from PATH &amp; assets/bin/)</h2>
            <p class="insp-desc">No third-party binaries are bundled in Git. Install official releases locally or bring your own on PATH.</p>
          </div>
          <button id="dlRefreshBtn" class="btn secondary" type="button">Refresh Status</button>
        </div>
        <div id="dlBinGrid" class="cap-grid aigen-stack-gap"></div>
      </div>

      <div class="aigen-grid-2">
        <div class="assist-card">
          <h2>Download YouTube / Instagram / Pinterest</h2>
          <div class="caps-settings-grid aigen-stack-gap">
            <label>Public URL (http/https)
              <input id="dlUrlInp" type="url" placeholder="https://www.youtube.com/watch?v=... or Reel / Pin URL" />
            </label>
            <label>Engine
              <select id="dlEngineSel">
                <option value="auto">Auto (yt-dlp video / gallery-dl images)</option>
                <option value="yt-dlp">yt-dlp (Video / Audio / Shorts / Reels)</option>
                <option value="gallery-dl">gallery-dl (Pinterest Images / IG Carousels)</option>
              </select>
            </label>
            <label>Format / Quality
              <select id="dlFormatSel">
                <option value="best_mp4">Best MP4 (H.264 Ready)</option>
                <option value="1080p">1080p MP4</option>
                <option value="720p">720p MP4</option>
                <option value="audio_mp3">Audio Only (MP3)</option>
                <option value="audio_wav">Audio Only (WAV)</option>
                <option value="image_gallery">Images / Carousel (gallery-dl)</option>
              </select>
            </label>
            <label>Start Clip (MM:SS) <input id="dlStartInp" type="text" placeholder="Optional e.g. 00:05" /></label>
            <label>End Clip (MM:SS) <input id="dlEndInp" type="text" placeholder="Optional e.g. 00:12" /></label>
            <label>Browser Cookies (Optional)
              <select id="dlCookieSel">
                <option value="none">None (Default — Public Only)</option>
                <option value="chrome">Chrome (Local Session)</option>
                <option value="edge">Edge (Local Session)</option>
                <option value="firefox">Firefox (Local Session)</option>
                <option value="brave">Brave (Local Session)</option>
              </select>
            </label>
          </div>
          <div class="assist-btn-row aigen-stack-gap">
            <label class="s-toggle-row gap-6"><input id="dlDryRunChk" type="checkbox" /><span>Dry-Run Test Mode</span></label>
            <button id="dlStartBtn" class="btn primary" type="button">Download to assets/downloads/</button>
          </div>
        </div>

        <div class="assist-card">
          <h2>Active Queue &amp; Download History</h2>
          <div id="dlJobsList" class="health-list aigen-stack-gap"></div>
          <h3 class="aigen-stack-gap">Saved Downloads</h3>
          <div id="dlHistoryList" class="health-list aigen-stack-gap"></div>
        </div>
      </div>
    </div>
  `;

  function renderBins(binaries) {
    const grid = document.getElementById("dlBinGrid");
    if (!grid) return;
    grid.innerHTML = "";
    for (const toolId of ["yt-dlp", "gallery-dl", "ffmpeg"]) {
      const info = binaries[toolId] || { installed: false, source: "missing" };
      const card = document.createElement("div");
      card.className = "health-row aigen-list-card";
      const cls = info.installed ? "aigen-title-ok" : "aigen-title-warn";
      card.innerHTML = `
        <div>
          <div class="health-row-title ${cls}">${toolId} (${info.installed ? "Installed" : "Not Installed"})</div>
          <div class="health-row-desc">${info.installed ? info.source : "Install to assets/bin/ or system PATH"}</div>
        </div>
      `;
      if (toolId !== "ffmpeg" && !info.installed) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn secondary";
        b.textContent = `Install ${toolId}`;
        b.onclick = () => bridge.runWithActionLock("dlInstall", async () => {
          bridge.setStatus(`Downloading official ${toolId} release to assets/bin/...`);
          const r = await bridge.postJson("/api/modules/media-downloader/install-binary", { toolId });
          bridge.setStatus(r.ok ? `Installed ${toolId} cleanly.` : (r.error || "Install failed."), !r.ok);
          refreshStatus();
        });
        card.appendChild(b);
      }
      grid.appendChild(card);
    }
  }

  function renderJobs(jobs) {
    const list = document.getElementById("dlJobsList");
    if (!list) return;
    list.innerHTML = "";
    if (!jobs || jobs.length === 0) {
      list.innerHTML = `<div class="insp-desc">No active downloads yet.</div>`;
      return;
    }
    for (const j of jobs) {
      const row = document.createElement("div");
      row.className = "health-row";
      const cls = j.status === "completed" ? "aigen-title-ok" : (j.status === "failed" ? "aigen-title-bad" : "aigen-title-run");
      row.innerHTML = `
        <div>
          <div class="health-row-title ${cls}">${j.platform.toUpperCase()} · ${j.engine} · ${j.status} (${j.progress}%)</div>
          <div class="health-row-desc">${j.message || j.url}</div>
        </div>
      `;
      if (j.status === "running" || j.status === "queued") {
        const cBtn = document.createElement("button");
        cBtn.type = "button";
        cBtn.className = "btn secondary";
        cBtn.textContent = "Cancel";
        cBtn.onclick = async () => {
          await bridge.postJson("/api/modules/media-downloader/cancel", { jobId: j.id });
          refreshStatus();
        };
        row.appendChild(cBtn);
      }
      list.appendChild(row);
    }
  }

  function renderHistory(hist) {
    const list = document.getElementById("dlHistoryList");
    if (!list) return;
    list.innerHTML = "";
    if (!hist || hist.length === 0) {
      list.innerHTML = `<div class="insp-desc">Downloaded clips and images will appear here with 1-click EffectCraft actions.</div>`;
      return;
    }
    for (const item of hist) {
      const row = document.createElement("div");
      row.className = "health-row";
      row.innerHTML = `
        <div>
          <div class="health-row-title">${item.title}</div>
          <div class="health-row-desc">${item.platform} · ${item.engine} · ${item.format}</div>
        </div>
      `;
      const acts = document.createElement("div");
      acts.className = "aigen-btn-gap";
      const dropBtn = document.createElement("button");
      dropBtn.type = "button";
      dropBtn.className = "btn primary";
      dropBtn.textContent = "Drop in Comp";
      dropBtn.onclick = () => bridge.runWithActionLock("dlImport", async () => {
        const d = await bridge.postJson("/api/modules/media-downloader/import", { filePath: item.filePath });
        bridge.setStatus(d.ok ? d.message : (d.error || "Import failed"), !d.ok);
        bridge.pollStatus(true);
      });
      const pinBtn = document.createElement("button");
      pinBtn.type = "button";
      pinBtn.className = "btn secondary";
      pinBtn.textContent = "Pin for Template";
      pinBtn.onclick = () => {
        const st = bridge.getState();
        st.pinnedMedia = { title: item.title, localPath: item.filePath };
        bridge.setStatus(`Pinned "${item.title}" for template slots.`);
      };
      acts.appendChild(dropBtn);
      acts.appendChild(pinBtn);
      row.appendChild(acts);
      list.appendChild(row);
    }
  }

  async function refreshStatus() {
    const d = await bridge.getJson("/api/modules/media-downloader/status");
    if (!d.ok) return;
    renderBins(d.binaries || {});
    renderJobs(d.jobs || []);
    renderHistory(d.history || []);
  }

  document.getElementById("dlRefreshBtn")?.addEventListener("click", refreshStatus);
  document.getElementById("dlStartBtn")?.addEventListener("click", () => bridge.runWithActionLock("dlStart", async () => {
    const payload = {
      url: document.getElementById("dlUrlInp")?.value || "",
      engine: document.getElementById("dlEngineSel")?.value || "auto",
      format: document.getElementById("dlFormatSel")?.value || "best_mp4",
      startTime: document.getElementById("dlStartInp")?.value || "",
      endTime: document.getElementById("dlEndInp")?.value || "",
      cookieSource: document.getElementById("dlCookieSel")?.value || "none",
      dryRun: Boolean(document.getElementById("dlDryRunChk")?.checked)
    };
    const d = await bridge.postJson("/api/modules/media-downloader/start", payload);
    bridge.setStatus(d.ok ? `Started ${d.job?.engine} download (${d.job?.id}).` : (d.error || "Download failed."), !d.ok);
    setTimeout(refreshStatus, 450);
  }));

  await refreshStatus();
}
