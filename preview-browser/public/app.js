const CATEGORIES = ["All", "Templates", "Creator Styles", "Typography", "Motion & Rig", "Cinematography", "Trending & VFX", "Transitions"];
const FAV_STORAGE_KEY = "ec_studio_favorites_v1";
const RECENT_STORAGE_KEY = "ec_studio_recent_v1";
const MOODBOARD_FOLDERS_KEY = "ec_studio_moodboard_folders_v1";
const MAX_RECENT_ITEMS = 12;
const PRO_SHOWCASE_HOOKS = {
  tpl_depth_photo_pop: { modId: "ai-sidecar", label: "Open in Local AI Sidecar (Depth Map)" },
  tpl_physics_word_drop: { modId: "studio-3d-physics", label: "Edit in Matter.js Physics Sandbox" },
  tpl_3d_device_hero: { modId: "studio-3d-physics", label: "Open in Three.js 3D Stage (.glb)" },
  tpl_avatar_commentary: { modId: "studio-3d-physics", label: "Open Modular 2D Character Rigger" }
};

const state = {
  view: "presets",
  items: [],
  category: "All",
  listFilter: "",
  favorites: [],
  recentIds: [],
  recentCollapsed: false,
  scopeSource: "after",
  query: "",
  selected: null,
  connected: false,
  reason: "",
  compMeta: null,
  split: 55,
  pinnedMedia: null,
  overridesById: {},
  touchedById: {},
  mediaSource: "starter",
  localMedia: [],
  userFolders: [],
  remoteMedia: [],
  sfxItems: [],
  sfxOnline: [],
  sfxCat: "All",
  sfxQuery: "",
  sfxMap: { exact: {}, categories: {}, skipPrefixes: ["snd_", "util_"], skipIds: ["trn_whoosh_audio_whip"] },
  recipesData: { sandboxes: [], recipes: [] },
  brandKit: { font: "Inter", primaryColor: "#F8FAFC", accentColor: "#38BDF8", enabled: false },
  autoSfx: { enabled: true, gainDb: -6 },
  beatState: { file: null, fileName: "", uploadedPath: "", duration: 0, envelope: [], beats: [], strongBeats: [], bpm: 0 },
  mogrtPacks: [],
  rotoSeedX: 50,
  rotoSeedY: 50,
  easyMode: true,
  tier: "simple",
  shadersList: [],
  lutsList: [],
  spotlightIdx: 0,
  spotlightMatches: [],
  bezier: { x1: 0.22, y1: 1.0, x2: 0.36, y2: 1.0, label: "Apple Smooth" },
  bezierMode: "value",
  bezierTarget: "both",
  bezierClipboard: null,
  silenceState: { file: null, fileName: "", duration: 0, envelope: [], silences: [], trimmedSec: 0 },
  lyricStudio: { cues: [], words: [], tapUnit: "word", wordCursor: 0, tapCursor: 0, tapHistory: [], audioUrl: "", songName: "", duration: 0, envelope: [], activeCueIdx: -1, manualEdited: false },
  gsFilledMedia: [],
  guideGroup: "all",
  guideQuery: "",
  busyAction: false,
  modulesPayload: null,
  loadedModules: {}
};

const el = {
  viewGuideBtn: document.getElementById("viewGuideBtn"),
  viewPresetsBtn: document.getElementById("viewPresetsBtn"),
  viewInfographicsBtn: document.getElementById("viewInfographicsBtn"),
  viewGridStudioBtn: document.getElementById("viewGridStudioBtn"),
  viewRecipesBtn: document.getElementById("viewRecipesBtn"),
  viewRhythmBtn: document.getElementById("viewRhythmBtn"),
  viewCamRotoBtn: document.getElementById("viewCamRotoBtn"),
  viewSfxBtn: document.getElementById("viewSfxBtn"),
  viewCapsBtn: document.getElementById("viewCapsBtn"),
  viewExportBtn: document.getElementById("viewExportBtn"),
  viewMogrtBtn: document.getElementById("viewMogrtBtn"),
  viewMediaBtn: document.getElementById("viewMediaBtn"),
  tierSimpleBtn: document.getElementById("tierSimpleBtn"),
  tierCreatorBtn: document.getElementById("tierCreatorBtn"),
  tierCinemaBtn: document.getElementById("tierCinemaBtn"),
  spotlightBtn: document.getElementById("spotlightBtn"),
  brandKitToggleBtn: document.getElementById("brandKitToggleBtn"),
  autoSfxBtn: document.getElementById("autoSfxBtn"),
  toolsToggleBtn: document.getElementById("toolsToggleBtn"),
  kidsGuideView: document.getElementById("kidsGuideView"),
  presetsView: document.getElementById("presetsView"),
  infographicsView: document.getElementById("infographicsView"),
  gridStudioView: document.getElementById("gridStudioView"),
  recipesView: document.getElementById("recipesView"),
  rhythmView: document.getElementById("rhythmView"),
  camRotoView: document.getElementById("camRotoView"),
  sfxView: document.getElementById("sfxView"),
  capsView: document.getElementById("capsView"),
  exportView: document.getElementById("exportView"),
  mogrtView: document.getElementById("mogrtView"),
  mediaView: document.getElementById("mediaView"),
  orbitBtn: document.getElementById("orbitBtn"),
  orbitModal: document.getElementById("orbitModal"),
  orbitBackdrop: document.getElementById("orbitBackdrop"),
  orbitRingSlots: document.getElementById("orbitRingSlots"),
  saveMogrtBtn: document.getElementById("saveMogrtBtn"),
  sfxGrid: document.getElementById("sfxGrid"),
  sfxGainRange: document.getElementById("sfxGainRange"),
  sfxGainLbl: document.getElementById("sfxGainLbl"),
  sfxOffsetRange: document.getElementById("sfxOffsetRange"),
  sfxOffsetLbl: document.getElementById("sfxOffsetLbl"),
  sfxSearchInput: document.getElementById("sfxSearchInput"),
  sfxFolderInput: document.getElementById("sfxFolderInput"),
  addSfxFolderBtn: document.getElementById("addSfxFolderBtn"),
  sfxOnlineSearchBtn: document.getElementById("sfxOnlineSearchBtn"),
  capScriptInput: document.getElementById("capScriptInput"),
  capLoadSampleBtn: document.getElementById("capLoadSampleBtn"),
  capLoadSrtSampleBtn: document.getElementById("capLoadSrtSampleBtn"),
  capSrtFile: document.getElementById("capSrtFile"),
  capStyleSel: document.getElementById("capStyleSel"),
  capWordsNum: document.getElementById("capWordsNum"),
  capSecNum: document.getElementById("capSecNum"),
  capScaleNum: document.getElementById("capScaleNum"),
  capPosYNum: document.getElementById("capPosYNum"),
  capTextCol: document.getElementById("capTextCol"),
  capAccCol: document.getElementById("capAccCol"),
  capUpperChk: document.getElementById("capUpperChk"),
  buildCaptionsBtn: document.getElementById("buildCaptionsBtn"),
  capsStatusLbl: document.getElementById("capsStatusLbl"),
  capCueCount: document.getElementById("capCueCount"),
  capCueList: document.getElementById("capCueList"),
  mogrtGrid: document.getElementById("mogrtGrid"),
  connBadge: document.getElementById("connBadge"),
  compInfoText: document.getElementById("compInfoText"),
  pinnedMediaPill: document.getElementById("pinnedMediaPill"),
  pinnedMediaName: document.getElementById("pinnedMediaName"),
  clearPinnedBtn: document.getElementById("clearPinnedBtn"),
  dropSampleBtn: document.getElementById("dropSampleBtn"),
  loadPluginsBtn: document.getElementById("loadPluginsBtn"),
  undoBtn: document.getElementById("undoBtn"),
  catTabs: document.getElementById("catTabs"),
  searchInput: document.getElementById("searchInput"),
  recentStrip: document.getElementById("recentStrip"),
  cardGrid: document.getElementById("cardGrid"),
  inspCat: document.getElementById("inspCat"),
  inspRole: document.getElementById("inspRole"),
  inspTitle: document.getElementById("inspTitle"),
  inspDesc: document.getElementById("inspDesc"),
  previewBefore: document.getElementById("previewBefore"),
  previewAfter: document.getElementById("previewAfter"),
  afterWrap: document.getElementById("afterWrap"),
  splitLine: document.getElementById("splitLine"),
  splitRange: document.getElementById("splitRange"),
  splitBox: document.getElementById("splitBox"),
  guideSummary: document.getElementById("guideSummary"),
  guideLayers: document.getElementById("guideLayers"),
  guideHow: document.getElementById("guideHow"),
  guideTip: document.getElementById("guideTip"),
  customCount: document.getElementById("customCount"),
  resetCustomBtn: document.getElementById("resetCustomBtn"),
  customDynamicFields: document.getElementById("customDynamicFields"),
  livePreviewBtn: document.getElementById("livePreviewBtn"),
  applyBtn: document.getElementById("applyBtn"),
  statusBar: document.getElementById("statusBar"),
  mediaGrid: document.getElementById("mediaGrid"),
  mediaSearchInput: document.getElementById("mediaSearchInput"),
  mediaSearchBtn: document.getElementById("mediaSearchBtn"),
  folderBar: document.getElementById("folderBar"),
  folderPathInput: document.getElementById("folderPathInput"),
  addFolderBtn: document.getElementById("addFolderBtn")
};

function setStatus(msg, isError = false) {
  el.statusBar.textContent = msg;
  el.statusBar.style.color = isError ? "#f87171" : "#93a0b8";
}

function setSplit(pct) {
  state.split = Math.max(0, Math.min(100, pct));
  el.splitRange.value = String(Math.round(state.split));
  el.afterWrap.style.clipPath = `inset(0 0 0 ${state.split}%)`;
  el.splitLine.style.left = `${state.split}%`;
}

function roleLabel(it) {
  if (it.role) return it.role;
  if (it.category === "Templates") return "Scene Template";
  if (it.category === "Creator Styles") return "Creator Signature";
  if (it.category === "Typography") return "Text Preset";
  if (it.category === "Transitions") return "Transition";
  if (it.category === "Motion & Rig") return "Motion / Rig";
  return "Clip Effect";
}

function roleTagShort(it) {
  if (it.category === "Templates") return "Template";
  if (it.category === "Creator Styles") return "Creator FX";
  if (it.category === "Typography") return "Text FX";
  if (it.category === "Transitions") return "Transition";
  if (it.category === "Motion & Rig") return "Motion";
  return "Clip FX";
}

function getItemVars(item) {
  if (!item) return {};
  if (!state.overridesById[item.id]) state.overridesById[item.id] = {};
  return state.overridesById[item.id];
}

function markTouched(itemId, key) {
  if (!itemId || !key) return;
  if (!state.touchedById[itemId]) state.touchedById[itemId] = {};
  state.touchedById[itemId][key] = true;
}

function resolveBrandKitOverrides(item, ov) {
  if (!item || !state.brandKit.enabled) return ov;
  const eligible = (item.category === "Templates" || item.category === "Typography" || String(item.id).startsWith("cap_"));
  if (!eligible) return ov;
  const out = { ...ov };
  if (state.brandKit.font) {
    out.brandFont = state.brandKit.font;
    out.fontFamily = state.brandKit.font;
  }

  const touched = state.touchedById[item.id] || {};
  const schema = Array.isArray(item.schema) ? item.schema : [];
  const hasTextKey = schema.some((f) => f.key === "textColor" || f.key === "inkColor");
  const primaryTargets = new Set(["primaryCol", "primaryColor", "textColor", "inkColor", "leftColor", "btnColor", "barColor", "winColor"]);
  const accentTargets = new Set(["accentColor", "accentCol", "accentColor2", "highlightColor", "subColor", "glowColor", "sweepColor", "extrudeColor", "dotColor", "ringColor", "orbitColor", "borderColor", "rightColor", "pinColor", "beamColor"]);

  for (const f of schema) {
    if (f.type !== "color" || touched[f.key] || ov[f.key] !== undefined) continue;
    if (primaryTargets.has(f.key)) {
      out[f.key] = state.brandKit.primaryColor;
    } else if (!hasTextKey && (f.key === "bgColor" || f.key === "cardColor")) {
      out[f.key] = state.brandKit.primaryColor;
    } else if (accentTargets.has(f.key)) {
      out[f.key] = state.brandKit.accentColor;
    }
  }
  return out;
}

function resolveMatchedSfxForItem(item) {
  if (!item) return "";
  const id = String(item.id || "");
  const m = state.sfxMap || {};
  if ((m.skipIds || []).includes(id)) return "";
  if ((m.skipPrefixes || []).some((p) => id.startsWith(p))) return "";
  if (m.exact && m.exact[id]) return m.exact[id];
  if (m.categories && m.categories[item.category]) return m.categories[item.category];
  return "";
}

function customVarsPayload() {
  const item = state.selected;
  let ov = item ? { ...getItemVars(item) } : {};
  ov = resolveBrandKitOverrides(item, ov);
  if (state.pinnedMedia && !ov.mediaPath) {
    ov.mediaPath = state.pinnedMedia.localPath;
  }
  return ov;
}

function renderCustomForm(item) {
  const fields = (item && Array.isArray(item.schema)) ? item.schema : [];
  el.customCount.textContent = String(fields.length);
  el.customDynamicFields.innerHTML = "";
  if (!item || fields.length === 0) {
    el.customDynamicFields.innerHTML = `<div style="font-size:11px;color:#93a0b8;">This preset uses automatic layer math. Pin media on the Media Board or click Apply directly.</div>`;
    return;
  }

  const ov = getItemVars(item);
  const brandOv = resolveBrandKitOverrides(item, ov);
  const groups = new Map();
  let autoSimpleBudget = 0;
  const g0Name = fields[0] ? (fields[0].group || "Settings") : "";

  for (const f of fields) {
    const g = f.group || "Settings";
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(f);
  }

  let hiddenProCount = 0;
  for (const [gName, gFields] of groups.entries()) {
    const visibleFields = [];
    for (const f of gFields) {
      const flaggedSimple = (typeof f.simple === "boolean")
        ? f.simple
        : ((gName === "Text & Copy" || gName === "Media Slots") || (gName === g0Name && autoSimpleBudget++ < 5));
      if (state.easyMode && !flaggedSimple) {
        hiddenProCount++;
        continue;
      }
      visibleFields.push(f);
    }
    if (visibleFields.length === 0) continue;

    const details = document.createElement("details");
    details.className = "schema-group";
    details.open = true;

    const sum = document.createElement("summary");
    sum.textContent = `${gName} (${visibleFields.length})`;
    details.appendChild(sum);

    const rows = document.createElement("div");
    rows.className = "schema-rows";

    for (const f of visibleFields) {
      const curVal = ov[f.key] !== undefined ? ov[f.key] : (brandOv[f.key] !== undefined ? brandOv[f.key] : f.def);
      const dispLabel = state.easyMode ? (f.simpleLabel || f.label) : f.label;
      const hintText = f.hint || "";

      if (f.type === "toggle") {
        const lbl = document.createElement("label");
        lbl.className = "s-toggle-row";
        if (hintText) lbl.title = hintText;
        const span = document.createElement("span");
        span.textContent = dispLabel;
        const chk = document.createElement("input");
        chk.type = "checkbox";
        chk.checked = Boolean(curVal);
        chk.onchange = () => {
          ov[f.key] = chk.checked;
          markTouched(item.id, f.key);
        };
        lbl.appendChild(span);
        lbl.appendChild(chk);
        rows.appendChild(lbl);
        continue;
      }

      const wrap = document.createElement("div");
      wrap.className = "s-field";
      if (hintText) wrap.title = hintText;

      if (f.type === "range") {
        const lrow = document.createElement("div");
        lrow.className = "s-label-row";
        const ln = document.createElement("span");
        ln.textContent = dispLabel;
        const badge = document.createElement("span");
        badge.className = "s-val-badge";
        badge.textContent = String(curVal);
        lrow.appendChild(ln);
        lrow.appendChild(badge);
        wrap.appendChild(lrow);

        const rw = document.createElement("div");
        rw.className = "s-range-wrap";
        const rng = document.createElement("input");
        rng.type = "range";
        rng.min = String(f.min ?? 0);
        rng.max = String(f.max ?? 100);
        rng.step = String(f.step ?? 1);
        rng.value = String(curVal ?? f.def ?? 0);
        rng.oninput = () => {
          const nv = Number(rng.value);
          ov[f.key] = nv;
          markTouched(item.id, f.key);
          badge.textContent = String(nv);
        };
        rw.appendChild(rng);
        wrap.appendChild(rw);
      } else if (f.type === "color") {
        const lrow = document.createElement("div");
        lrow.className = "s-label-row";
        const lspan = document.createElement("span");
        lspan.textContent = dispLabel;
        lrow.appendChild(lspan);
        wrap.appendChild(lrow);

        const cw = document.createElement("div");
        cw.className = "s-color-wrap";
        const picker = document.createElement("input");
        picker.type = "color";
        const hexStr = /^#[0-9a-fA-F]{6}$/.test(String(curVal || "")) ? String(curVal).toUpperCase() : "#38BDF8";
        picker.value = hexStr;
        const hexInp = document.createElement("input");
        hexInp.type = "text";
        hexInp.className = "s-color-hex";
        hexInp.value = hexStr;
        picker.oninput = () => {
          const up = picker.value.toUpperCase();
          hexInp.value = up;
          ov[f.key] = up;
          markTouched(item.id, f.key);
        };
        hexInp.oninput = () => {
          const v = hexInp.value.trim();
          ov[f.key] = v;
          markTouched(item.id, f.key);
          if (/^#[0-9a-fA-F]{6}$/.test(v)) picker.value = v.toUpperCase();
        };
        cw.appendChild(picker);
        cw.appendChild(hexInp);
        wrap.appendChild(cw);
      } else if (f.type === "select") {
        const lrow = document.createElement("div");
        lrow.className = "s-label-row";
        const lspan = document.createElement("span");
        lspan.textContent = dispLabel;
        lrow.appendChild(lspan);
        wrap.appendChild(lrow);

        const sel = document.createElement("select");
        for (const optVal of f.options || []) {
          const opt = document.createElement("option");
          opt.value = optVal;
          opt.textContent = optVal;
          if (String(optVal) === String(curVal)) opt.selected = true;
          sel.appendChild(opt);
        }
        sel.onchange = () => {
          ov[f.key] = sel.value;
          markTouched(item.id, f.key);
        };
        wrap.appendChild(sel);
      } else if (f.type === "media") {
        const lrow = document.createElement("div");
        lrow.className = "s-label-row";
        const lspan = document.createElement("span");
        lspan.textContent = dispLabel;
        lrow.appendChild(lspan);
        wrap.appendChild(lrow);

        const mr = document.createElement("div");
        mr.className = "s-media-row";
        const minp = document.createElement("input");
        minp.type = "text";
        minp.placeholder = "Starter asset or paste/pin local file";
        minp.value = String(ov[f.key] || "");
        minp.oninput = () => {
          const cleaned = minp.value.trim().replace(/^["']+|["']+$/g, "");
          if (cleaned !== minp.value) minp.value = cleaned;
          ov[f.key] = cleaned;
          markTouched(item.id, f.key);
        };

        const pinSlotBtn = document.createElement("button");
        pinSlotBtn.type = "button";
        pinSlotBtn.className = "s-mini-btn";
        pinSlotBtn.textContent = "Use Pinned";
        pinSlotBtn.title = "Fill this slot with your currently pinned Media Board asset";
        pinSlotBtn.onclick = () => {
          if (!state.pinnedMedia) {
            switchView("media");
            setStatus("Pin an image or video on the Media Board, then click Use Pinned.");
            return;
          }
          minp.value = state.pinnedMedia.localPath;
          ov[f.key] = state.pinnedMedia.localPath;
          markTouched(item.id, f.key);
          setStatus(`Assigned "${state.pinnedMedia.title}" -> ${f.label}.`);
        };
        mr.appendChild(minp);
        mr.appendChild(pinSlotBtn);
        wrap.appendChild(mr);
      } else {
        const lrow = document.createElement("div");
        lrow.className = "s-label-row";
        const lspan = document.createElement("span");
        lspan.textContent = dispLabel;
        lrow.appendChild(lspan);
        wrap.appendChild(lrow);

        const tinp = document.createElement("input");
        tinp.type = "text";
        tinp.value = String(curVal ?? "");
        tinp.oninput = () => {
          ov[f.key] = tinp.value;
          markTouched(item.id, f.key);
        };
        wrap.appendChild(tinp);
      }

      if (state.easyMode && hintText) {
        const hEl = document.createElement("small");
        hEl.className = "s-hint";
        hEl.textContent = hintText;
        wrap.appendChild(hEl);
      }
      rows.appendChild(wrap);
    }

    details.appendChild(rows);
    el.customDynamicFields.appendChild(details);
  }

  if (state.easyMode && hiddenProCount > 0) {
    const moreBtn = document.createElement("button");
    moreBtn.type = "button";
    moreBtn.className = "btn secondary";
    moreBtn.style.width = "100%";
    moreBtn.style.marginTop = "4px";
    moreBtn.textContent = `Show All Controls (+${hiddenProCount} advanced)`;
    moreBtn.onclick = () => {
      setExperienceTier("creator");
    };
    el.customDynamicFields.appendChild(moreBtn);
  }

  const hasMediaSlots = fields.some((f) => f.type === "media");
  if (hasMediaSlots) {
    const fillMbBtn = document.createElement("button");
    fillMbBtn.type = "button";
    fillMbBtn.id = "inspFillMoodboardBtn";
    fillMbBtn.className = "btn primary-outline insp-fill-moodboard-btn";
    fillMbBtn.textContent = "Fill All Template Slots from Moodboard";
    fillMbBtn.title = "Auto-assign images from your Local Moodboard / Starter media into every media slot above";
    fillMbBtn.onclick = () => fillAllTemplateSlotsFromMoodboard(item);
    el.customDynamicFields.appendChild(fillMbBtn);
  }

  const hook = PRO_SHOWCASE_HOOKS[item.id];
  if (hook && state.modulesPayload && Array.isArray(state.modulesPayload.modules)) {
    const activeMod = state.modulesPayload.modules.find((m) => m.id === hook.modId && m.active && m.viewId);
    if (activeMod) {
      const hookBtn = document.createElement("button");
      hookBtn.type = "button";
      hookBtn.className = "btn secondary pro-module-hook-btn";
      hookBtn.textContent = hook.label;
      hookBtn.onclick = () => switchView(activeMod.viewId);
      el.customDynamicFields.appendChild(hookBtn);
    }
  }
}

function updatePinnedUi() {
  if (state.pinnedMedia) {
    el.pinnedMediaName.textContent = state.pinnedMedia.title;
    el.pinnedMediaPill.classList.remove("hidden");
  } else {
    el.pinnedMediaPill.classList.add("hidden");
  }
}

function syncInspectorModeVisibility() {
  const scopesBox = document.getElementById("scopesBox");
  if (scopesBox) {
    const showScopes = state.tier === "cinema";
    scopesBox.classList.toggle("hidden", !showScopes);
    if (showScopes) scopesBox.open = true;
  }
}

function setExperienceTier(nextTier) {
  const valid = ["simple", "creator", "cinema"].includes(nextTier) ? nextTier : "simple";
  state.tier = valid;
  state.easyMode = valid === "simple";
  try { localStorage.setItem("ec_studio_tier_v1", valid); } catch {}
  if (el.tierSimpleBtn) el.tierSimpleBtn.classList.toggle("active", valid === "simple");
  if (el.tierCreatorBtn) el.tierCreatorBtn.classList.toggle("active", valid === "creator");
  if (el.tierCinemaBtn) el.tierCinemaBtn.classList.toggle("active", valid === "cinema");
  syncInspectorModeVisibility();
  if (state.selected) selectItem(state.selected);
  if (valid === "simple") {
    setStatus("Simple Tier (Beginner / Kid): showing easy controls and kid-friendly guides.");
  } else if (valid === "creator") {
    setStatus("Creator & Brand Pro Tier: unlocked full customizers, Bezier Curve Editor & SVG Logo Importer.");
  } else {
    setStatus("Cinema & VFX Studio Tier: unlocked full technical breakdowns, Film Lab controls & Live Video Scopes.");
  }
}

function selectItem(item, livePng = null) {
  state.selected = item;
  el.inspCat.textContent = item.category;
  el.inspRole.textContent = roleLabel(item);
  el.inspTitle.textContent = item.name;
  el.inspDesc.textContent = state.easyMode && typeof window.cleanTechJargonForKid === "function"
    ? window.cleanTechJargonForKid(item.desc)
    : item.desc;

  const g = item.guide || {};
  const boxTitle = document.getElementById("guideBoxTitle");
  const k1 = document.getElementById("guideKey1");
  const k2 = document.getElementById("guideKey2");
  const k3 = document.getElementById("guideKey3");
  const k4 = document.getElementById("guideKey4");

  if (state.easyMode && typeof window.explainPresetLikeKid === "function") {
    const kid = window.explainPresetLikeKid(item);
    if (boxTitle) boxTitle.textContent = "Simple Guide (In Kid Words)";
    if (k1) k1.textContent = "What It Is";
    if (k2) k2.textContent = "Used For";
    if (k3) k3.textContent = "Do This (1-2-3)";
    if (k4) k4.textContent = "Easy Trick";
    el.guideSummary.textContent = kid.summary;
    el.guideLayers.textContent = kid.usedFor;
    el.guideHow.textContent = kid.howTo;
    el.guideTip.textContent = kid.tip;
  } else {
    if (boxTitle) boxTitle.textContent = "Detailed Breakdown & Creator Guide";
    if (k1) k1.textContent = "What It Does";
    if (k2) k2.textContent = "Builds / Layers";
    if (k3) k3.textContent = "How To Customize";
    if (k4) k4.textContent = "Creator Pro Tip";
    el.guideSummary.textContent = g.summary || item.desc || "—";
    el.guideLayers.textContent = g.layersInfo || "Applies cleanly to selected composition or layer.";
    el.guideHow.textContent = g.howToUse || "Adjust customizer parameters below, then click Sneak Peek or Put On My Video.";
    el.guideTip.textContent = g.proTip || "Stack multiple presets in sequence inside EffectCraft.";
  }

  if (livePng) {
    el.previewBefore.src = `data:image/png;base64,${livePng.beforePng}`;
    el.previewAfter.src = `data:image/png;base64,${livePng.afterPng}`;
  } else {
    el.previewBefore.src = item.beforeFrame || "/previews/_baseline.png";
    el.previewAfter.src = item.frames[2] || item.frames[0];
  }
  syncInspectorModeVisibility();
  scheduleRenderScopes();

  renderCustomForm(item);

  document.querySelectorAll(".card").forEach((c) => {
    c.classList.toggle("selected", c.dataset.id === item.id);
  });
  document.querySelectorAll(".recent-chip").forEach((c) => {
    c.classList.toggle("selected", c.dataset.id === item.id);
  });
}

function isFavorite(id) {
  return state.favorites.includes(id);
}

function saveFavorites() {
  try { localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(state.favorites)); } catch {}
}

function saveRecentIds() {
  try { localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(state.recentIds)); } catch {}
}

function toggleFavorite(id) {
  if (!id) return;
  if (isFavorite(id)) {
    state.favorites = state.favorites.filter((x) => x !== id);
  } else {
    state.favorites = [id, ...state.favorites.filter((x) => x !== id)];
  }
  saveFavorites();
  renderTabs();
  renderGrid();
}

function recordRecentPreset(id) {
  if (!id) return;
  state.recentIds = [id, ...state.recentIds.filter((x) => x !== id)].slice(0, MAX_RECENT_ITEMS);
  saveRecentIds();
  renderRecentStrip();
  renderTabs();
  if (state.listFilter === "recent") renderGrid();
}

function renderRecentStrip() {
  const host = el.recentStrip;
  if (!host) return;
  const byId = new Map(state.items.map((x) => [x.id, x]));
  const resolved = state.recentIds.map((id) => byId.get(id)).filter(Boolean);
  if (resolved.length === 0) {
    host.classList.add("hidden");
    host.innerHTML = "";
    return;
  }
  host.classList.remove("hidden");
  host.classList.toggle("collapsed", state.recentCollapsed);
  host.innerHTML = "";

  const head = document.createElement("div");
  head.className = "recent-strip-head";
  const title = document.createElement("span");
  title.className = "recent-strip-title";
  title.textContent = `Recently Used (${resolved.length})`;

  const actions = document.createElement("div");
  actions.className = "recent-strip-actions";

  const collapseBtn = document.createElement("button");
  collapseBtn.type = "button";
  collapseBtn.className = "recent-strip-btn";
  collapseBtn.textContent = state.recentCollapsed ? "Show" : "Hide";
  collapseBtn.onclick = () => {
    state.recentCollapsed = !state.recentCollapsed;
    renderRecentStrip();
  };

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "recent-strip-btn";
  clearBtn.textContent = "Clear";
  clearBtn.onclick = () => {
    state.recentIds = [];
    saveRecentIds();
    if (state.listFilter === "recent") state.listFilter = "";
    renderRecentStrip();
    renderTabs();
    renderGrid();
  };

  actions.appendChild(collapseBtn);
  actions.appendChild(clearBtn);
  head.appendChild(title);
  head.appendChild(actions);
  host.appendChild(head);

  const listRow = document.createElement("div");
  listRow.className = "recent-strip-list";
  for (const it of resolved) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.dataset.id = it.id;
    chip.className = `recent-chip ${state.selected && state.selected.id === it.id ? "selected" : ""}`;
    chip.title = `${it.name} (${it.category})`;
    const thumb = document.createElement("img");
    thumb.src = it.frames?.[2] || it.frames?.[0] || "/previews/_baseline.png";
    thumb.alt = it.name;
    const lbl = document.createElement("span");
    lbl.textContent = it.name;
    chip.appendChild(thumb);
    chip.appendChild(lbl);
    chip.onclick = () => selectItem(it);
    listRow.appendChild(chip);
  }
  host.appendChild(listRow);
}

function renderCategoryExplainBanner() {
  const banner = document.getElementById("catExplainBanner");
  if (!banner) return;
  const notes = window.KIDS_CATEGORY_NOTES || {};
  const activeKey = state.listFilter === "favorites"
    ? "Favorites"
    : state.listFilter === "recent"
      ? "Recent"
      : state.category;
  const text = notes[activeKey] || notes.All || "";
  if (!text) {
    banner.classList.add("hidden");
    return;
  }
  banner.classList.remove("hidden");
  banner.innerHTML = "";
  const strong = document.createElement("strong");
  strong.textContent = `${activeKey}: `;
  banner.appendChild(strong);
  banner.appendChild(document.createTextNode(text));
}

function renderTabs() {
  renderCategoryExplainBanner();
  el.catTabs.innerHTML = "";
  for (const cat of CATEGORIES) {
    const cnt = cat === "All"
      ? state.items.length
      : state.items.filter((it) => it.category === cat).length;
    const b = document.createElement("button");
    b.type = "button";
    b.className = `tab ${state.category === cat ? "active" : ""}`;
    b.textContent = state.items.length > 0 ? `${cat} (${cnt})` : cat;
    b.onclick = () => {
      state.category = cat;
      renderTabs();
      renderGrid();
    };
    el.catTabs.appendChild(b);
  }

  const div = document.createElement("span");
  div.className = "tabs-divider";
  el.catTabs.appendChild(div);

  const favCnt = state.favorites.filter((id) => state.items.some((it) => it.id === id)).length;
  const favBtn = document.createElement("button");
  favBtn.type = "button";
  favBtn.id = "favFilterChip";
  favBtn.className = `tab filter-chip fav-chip ${state.listFilter === "favorites" ? "active" : ""}`;
  favBtn.textContent = `\u2605 Favorites (${favCnt})`;
  favBtn.onclick = () => {
    state.listFilter = state.listFilter === "favorites" ? "" : "favorites";
    renderTabs();
    renderGrid();
  };
  el.catTabs.appendChild(favBtn);

  const recCnt = state.recentIds.filter((id) => state.items.some((it) => it.id === id)).length;
  const recBtn = document.createElement("button");
  recBtn.type = "button";
  recBtn.id = "recentFilterChip";
  recBtn.className = `tab filter-chip recent-chip-tab ${state.listFilter === "recent" ? "active" : ""}`;
  recBtn.textContent = `Recent (${recCnt})`;
  recBtn.onclick = () => {
    state.listFilter = state.listFilter === "recent" ? "" : "recent";
    renderTabs();
    renderGrid();
  };
  el.catTabs.appendChild(recBtn);
}

function filtered() {
  const q = state.query.trim().toLowerCase();
  const favSet = state.listFilter === "favorites" ? new Set(state.favorites) : null;
  const recOrder = state.listFilter === "recent" ? new Map(state.recentIds.map((id, i) => [id, i])) : null;
  const out = state.items.filter((it) => {
    if (favSet && !favSet.has(it.id)) return false;
    if (recOrder && !recOrder.has(it.id)) return false;
    if (state.category !== "All" && it.category !== state.category) return false;
    if (q) {
      const hay = `${it.name} ${it.desc} ${it.role || ""} ${it.guide?.summary || ""} ${it.guide?.layersInfo || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (recOrder) {
    out.sort((a, b) => recOrder.get(a.id) - recOrder.get(b.id));
  }
  return out;
}

let activeHoverTimers = [];

function clearHoverTimers() {
  for (const fn of activeHoverTimers) fn();
  activeHoverTimers = [];
}

function renderGrid() {
  clearHoverTimers();
  const list = filtered();
  el.cardGrid.innerHTML = "";
  if (list.length === 0) {
    const empty = document.createElement("div");
    empty.className = "grid-empty-state";
    const msg = document.createElement("p");
    if (state.listFilter === "favorites") {
      msg.textContent = "No favorites starred in this filter yet. Click the \u2606 star on any preset card to save it here.";
    } else if (state.listFilter === "recent") {
      msg.textContent = "No recently used presets in this filter yet. Preview or apply a preset to track it automatically.";
    } else {
      msg.textContent = "No presets match your current category or search.";
    }
    empty.appendChild(msg);
    if (state.listFilter) {
      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "btn secondary";
      resetBtn.textContent = "Show All Matching Presets";
      resetBtn.onclick = () => {
        state.listFilter = "";
        renderTabs();
        renderGrid();
      };
      empty.appendChild(resetBtn);
    }
    el.cardGrid.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const it of list) {
    const card = document.createElement("div");
    card.className = `card ${state.selected && state.selected.id === it.id ? "selected" : ""}`;
    card.dataset.id = it.id;

    const wrap = document.createElement("div");
    wrap.className = "thumb-wrap";
    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.src = it.frames[2] || it.frames[0];
    img.alt = it.name;

    const badge = document.createElement("span");
    badge.className = "thumb-badge";
    badge.textContent = it.category;

    const isFav = isFavorite(it.id);
    const starBtn = document.createElement("button");
    starBtn.type = "button";
    starBtn.className = `fav-star-btn ${isFav ? "active" : ""}`;
    starBtn.setAttribute("aria-label", isFav ? "Remove from Favorites" : "Save to Favorites");
    starBtn.title = isFav ? "Remove from Favorites" : "Save to Favorites";
    starBtn.textContent = isFav ? "\u2605" : "\u2606";
    starBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      toggleFavorite(it.id);
    });

    const rtag = document.createElement("span");
    rtag.className = "role-tag";
    rtag.textContent = roleTagShort(it);

    wrap.appendChild(img);
    wrap.appendChild(badge);
    wrap.appendChild(starBtn);
    wrap.appendChild(rtag);

    const meta = document.createElement("div");
    meta.className = "card-meta";
    const title = document.createElement("div");
    title.className = "card-title";
    title.textContent = it.name;
    const sub = document.createElement("div");
    sub.className = "card-sub";
    sub.textContent = it.desc;
    meta.appendChild(title);
    meta.appendChild(sub);

    card.appendChild(wrap);
    card.appendChild(meta);

    let timer = null;
    let frameIdx = 0;
    card.addEventListener("mouseenter", () => {
      if (!it.frames || it.frames.length < 2) return;
      if (timer) clearInterval(timer);
      frameIdx = 0;
      img.src = it.frames[0];
      timer = setInterval(() => {
        frameIdx = (frameIdx + 1) % it.frames.length;
        img.src = it.frames[frameIdx];
      }, 240);
    });
    const stopTimer = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    activeHoverTimers.push(stopTimer);
    card.addEventListener("mouseleave", () => {
      stopTimer();
      img.src = it.frames[2] || it.frames[0];
    });

    card.addEventListener("click", () => selectItem(it));
    card.addEventListener("dblclick", () => {
      selectItem(it);
      applySelected();
    });

    frag.appendChild(card);
  }
  el.cardGrid.appendChild(frag);
}

let pollInFlight = false;
async function pollStatus(force = false) {
  if (document.hidden && !force) return;
  if (pollInFlight || (state.busyAction && !force)) return;
  pollInFlight = true;
  try {
    const r = await fetch("/api/status");
    const d = await r.json();
    state.connected = Boolean(d.connected);
    state.reason = d.reason || "";
    state.compMeta = d.compMeta || null;
    if (d.connected) {
      el.connBadge.className = "badge connected";
      el.connBadge.textContent = `Connected :${d.port}`;
      el.connBadge.title = "";
      const draftPill = document.getElementById("draftActivePill");
      const draftBtn = document.getElementById("toolDraftBtn");
      if (d.compMeta) {
        const cm = d.compMeta;
        el.compInfoText.textContent = `Comp: "${cm.name}" (${cm.width}×${cm.height}) · ${cm.layers} layer(s) (${cm.selected} selected)`;
        if (draftPill) draftPill.classList.toggle("hidden", !cm.draftActive);
        if (draftBtn) draftBtn.textContent = cm.draftActive ? "Draft Mode: ON" : "Draft Mode: OFF";
      } else {
        el.compInfoText.textContent = "Connected to EffectCraft (open a composition to edit)";
        if (draftPill) draftPill.classList.add("hidden");
      }
    } else {
      el.connBadge.className = "badge disconnected";
      el.connBadge.textContent = "Offline (start via launch-visual-browser.bat)";
      el.connBadge.title = state.reason;
      el.compInfoText.textContent = state.reason || "EffectCraft bridge offline";
      const draftPill = document.getElementById("draftActivePill");
      if (draftPill) draftPill.classList.add("hidden");
    }
  } catch {
    state.connected = false;
    state.reason = "Visual browser backend unreachable.";
    el.connBadge.className = "badge disconnected";
    el.connBadge.textContent = "Server unreachable";
  } finally {
    pollInFlight = false;
  }
}

async function runWithActionLock(taskName, fn) {
  if (state.busyAction) {
    setStatus("EffectCraft is still finishing the previous step — please wait a second...", true);
    return;
  }
  state.busyAction = true;
  if (el.applyBtn) el.applyBtn.disabled = true;
  if (el.livePreviewBtn) el.livePreviewBtn.disabled = true;
  try {
    await fn();
  } finally {
    state.busyAction = false;
    if (el.applyBtn) el.applyBtn.disabled = false;
    if (el.livePreviewBtn) el.livePreviewBtn.disabled = false;
  }
}

async function previewLiveSelected() {
  if (!state.selected) return;
  if (!state.connected) {
    return setStatus(state.reason || "Start EffectCraft via launch-visual-browser.bat (--control 9877) for live clip preview.", true);
  }
  await runWithActionLock("preview", async () => {
    setStatus(`Testing "${state.selected.name}" safely on your frame...`);
    try {
      const r = await fetch("/api/preview-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: state.selected.id, vars: customVarsPayload() })
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || "Live preview failed");
      recordRecentPreset(state.selected.id);
      selectItem(state.selected, d);
      setStatus("Showing Before / After on your video — timeline untouched.");
    } catch (err) {
      setStatus(err.message, true);
    }
  });
}

async function applySelectedToAfterEffects() {
  if (!state.selected) return;
  await runWithActionLock("apply-ae", async () => {
    setStatus(`Sending "${state.selected.name}" to Adobe After Effects...`);
    try {
      const r = await fetch("/api/ae/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: state.selected.id,
          vars: customVarsPayload()
        })
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || "After Effects send failed");
      recordRecentPreset(state.selected.id);
      setStatus(d.message || `Sent "${state.selected.name}" to After Effects.`);
    } catch (err) {
      setStatus(err.message, true);
    }
  });
}

async function applySelected() {
  if (!state.selected) return;
  if (!state.connected) {
    return setStatus(state.reason || "Start EffectCraft via launch-visual-browser.bat (--control 9877) to apply in 1 click.", true);
  }
  await runWithActionLock("apply", async () => {
    setStatus(`Applying ${state.selected.name}...`);
    try {
      const matchedWav = state.autoSfx.enabled ? resolveMatchedSfxForItem(state.selected) : "";
      const r = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: state.selected.id,
          vars: customVarsPayload(),
          autoSfx: state.autoSfx.enabled && matchedWav ? {
            enabled: true,
            gainDb: state.autoSfx.gainDb,
            file: matchedWav
          } : null
        })
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || "Apply failed");
      recordRecentPreset(state.selected.id);
      setStatus(d.message || `Applied ${state.selected.name}.`);
      pollStatus(true);
    } catch (err) {
      setStatus(err.message, true);
    }
  });
}

// === Modular Host Capabilities & Dynamic Pro Module Loader ===
async function refreshCatalogFromServer() {
  const catData = await fetch("/api/catalog").then((r) => r.json());
  state.items = catData.items || [];
  renderTabs();
  renderRecentStrip();
  renderGrid();
  if (state.selected) {
    const updated = state.items.find((x) => x.id === state.selected.id);
    if (updated) selectItem(updated);
  }
}

function getModuleBridge() {
  return {
    runWithActionLock,
    setStatus,
    pollStatus,
    switchView,
    refreshCatalog: refreshCatalogFromServer,
    getState: () => state,
    async postJson(url, body = {}) {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      return r.json();
    },
    async getJson(url) {
      return fetch(url).then((r) => r.json());
    }
  };
}

function renderModulesNav() {
  const navHost = document.getElementById("moduleNavHost");
  const modBtn = document.getElementById("modulesBtn");
  const mods = state.modulesPayload?.modules || [];
  const activeMods = mods.filter((m) => m.active);
  if (modBtn) {
    const portTag = state.modulesPayload?.controlPort || 9877;
    modBtn.textContent = portTag === 9878
      ? `Extra Tools (${activeMods.length}) :9878`
      : `Extra Tools (${activeMods.length})`;
  }
  if (!navHost) return;
  navHost.innerHTML = "";
  const navMods = activeMods.filter((m) => m.tabLabel && m.viewId);
  navHost.classList.toggle("hidden", navMods.length === 0);
  for (const m of navMods) {
    const btn = document.createElement("button");
    btn.className = "switch-btn module-switch-btn";
    btn.dataset.modView = m.viewId;
    btn.textContent = m.tabLabel;
    btn.classList.toggle("active", state.view === m.viewId);
    btn.onclick = () => switchView(m.viewId);
    navHost.appendChild(btn);
  }
}

function renderModulesModal() {
  const payload = state.modulesPayload;
  if (!payload) return;
  const caps = payload.capabilities || {};
  const verBadge = document.getElementById("modHostVerBadge");
  const portBadge = document.getElementById("modHostPortBadge");
  const portSel = document.getElementById("modPortSel");
  const capsRow = document.getElementById("modCapsRow");
  const listEl = document.getElementById("modulesList");

  if (verBadge) {
    const simTag = caps.simulated ? " (Simulated)" : caps.connected ? " (Live)" : " (Offline Baseline)";
    verBadge.textContent = `Host: v${caps.hostVersion || "0.0.0"}${simTag}`;
  }
  if (portBadge) portBadge.textContent = `Port: ${payload.controlPort || 9877}`;
  if (portSel && (String(payload.controlPort) === "9877" || String(payload.controlPort) === "9878")) {
    portSel.value = String(payload.controlPort);
  }

  if (capsRow) {
    const flags = [
      ["ABI-2 Multi-Frame", caps.supportsAbi2],
      ["ReplaceSource", caps.supportsReplaceSource],
      ["Folder Install", caps.supportsFolderInstall],
      ["Helper Host", caps.supportsHelperHost],
      ["MCP CLI", caps.supportsMcp]
    ];
    capsRow.innerHTML = flags.map(([lbl, ok]) =>
      `<span class="cap-chip ${ok ? "ok" : "warn"}">${lbl}: ${ok ? "YES" : "NO"}</span>`
    ).join("");
  }

  if (listEl) {
    listEl.innerHTML = "";
    for (const m of payload.modules || []) {
      const card = document.createElement("div");
      card.className = `mod-card${m.hostCompatible ? "" : " locked"}`;
      const reqTags = (m.requiresDetails || []).map((r) => `<span class="mod-badge">${r.label}</span>`).join("");
      const statusBadge = m.active
        ? `<span class="mod-badge active">ACTIVE</span>`
        : m.hostCompatible
          ? `<span class="mod-badge">OFF</span>`
          : `<span class="mod-badge locked">LOCKED (&ge; ${m.minHostVersion})</span>`;

      const info = document.createElement("div");
      info.className = "mod-info";
      info.innerHTML = `
        <div class="mod-title-row">
          <strong>${m.name}</strong>
          ${statusBadge}
          <span class="mod-badge">Min Host ${m.minHostVersion}</span>
          ${reqTags}
        </div>
        <div class="insp-desc">${m.description}</div>
        ${m.lockedReason ? `<div class="mod-lock-note">${m.lockedReason}</div>` : ""}
      `;

      const btn = document.createElement("button");
      btn.className = m.active ? "btn secondary" : "btn primary";
      btn.textContent = !m.hostCompatible ? "Locked" : m.active ? "Disable" : "Enable";
      btn.disabled = !m.hostCompatible;
      btn.onclick = () => runWithActionLock("toggleModule", async () => {
        const res = await fetch("/api/modules/toggle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: m.id, enabled: !m.active })
        }).then((r) => r.json());
        if (!res.ok) {
          setStatus(res.error || "Module toggle failed.", true);
          return;
        }
        state.modulesPayload = res;
        if (!res.modules.find((x) => x.id === m.id)?.active && state.view === m.viewId) {
          switchView("presets");
        }
        renderModulesNav();
        renderModulesModal();
        await refreshCatalogFromServer();
        setStatus(`${m.name} ${!m.active ? "enabled" : "disabled"}.`);
      });

      card.appendChild(info);
      card.appendChild(btn);
      listEl.appendChild(card);
    }
  }
}

async function fetchModulesState(refreshHost = false) {
  try {
    const d = await fetch(refreshHost ? "/api/modules?refresh=1" : "/api/modules").then((r) => r.json());
    if (d && d.ok) {
      state.modulesPayload = d;
      renderModulesNav();
      if (!document.getElementById("modulesModal")?.classList.contains("hidden")) {
        renderModulesModal();
      }
    }
  } catch {}
}

function wireModulesModal() {
  const btn = document.getElementById("modulesBtn");
  const modal = document.getElementById("modulesModal");
  const closeBtn = document.getElementById("modulesCloseBtn");
  const backdrop = document.getElementById("modulesBackdrop");
  const reprobeBtn = document.getElementById("modReprobeBtn");
  const portBtn = document.getElementById("modPortApplyBtn");

  if (btn && modal) {
    btn.onclick = async () => {
      await fetchModulesState(false);
      renderModulesModal();
      modal.classList.remove("hidden");
    };
  }
  const closeModal = () => modal?.classList.add("hidden");
  if (closeBtn) closeBtn.onclick = closeModal;
  if (backdrop) backdrop.onclick = closeModal;
  if (reprobeBtn) {
    reprobeBtn.onclick = () => runWithActionLock("reprobe", async () => {
      await fetchModulesState(true);
      await refreshCatalogFromServer();
      pollStatus(true);
      setStatus("Re-probed EffectCraft host capabilities.");
    });
  }
  if (portBtn) {
    portBtn.onclick = () => runWithActionLock("switchPort", async () => {
      const port = Number(document.getElementById("modPortSel")?.value || 9877);
      const res = await fetch("/api/modules/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ controlPort: port })
      }).then((r) => r.json());
      if (!res.ok) return setStatus(res.error || "Failed to update control port.", true);
      state.modulesPayload = res;
      renderModulesNav();
      renderModulesModal();
      pollStatus(true);
      setStatus(`Control bridge target switched to 127.0.0.1:${port}.`);
    });
  }
}

async function openLazyModuleView(mod) {
  const host = document.getElementById("moduleViewsHost");
  if (!host || !mod || !mod.viewId) return;
  let section = document.getElementById(mod.viewId);
  if (!section) {
    section = document.createElement("section");
    section.id = mod.viewId;
    section.className = "view-pane";
    host.appendChild(section);
  }
  section.classList.remove("hidden");
  if (!state.loadedModules[mod.id]) {
    section.innerHTML = `<div class="workflow-scroll"><p class="insp-desc">Loading ${mod.name}...</p></div>`;
    try {
      const modNs = await import(mod.uiEntry);
      state.loadedModules[mod.id] = { mounted: false, ns: modNs };
      if (typeof modNs.mount === "function") {
        await modNs.mount(section, getModuleBridge(), mod);
      }
      state.loadedModules[mod.id].mounted = true;
    } catch (err) {
      section.innerHTML = `<div class="workflow-scroll"><div class="assist-card"><h3>Failed to load ${mod.name}</h3><p class="insp-desc">${err.message}</p></div></div>`;
      return;
    }
  } else if (typeof state.loadedModules[mod.id]?.ns?.onShow === "function") {
    state.loadedModules[mod.id].ns.onShow(section, getModuleBridge(), mod);
  }
}

function renderKidsGuide() {
  const grid = document.getElementById("kidsGuideGrid");
  if (!grid) return;
  const items = Array.isArray(window.KIDS_GUIDE_DATA) ? window.KIDS_GUIDE_DATA : [];
  const q = state.guideQuery.trim().toLowerCase();
  const list = items.filter((it) => {
    if (state.guideGroup !== "all" && it.group !== state.guideGroup) return false;
    if (q) {
      const hay = `${it.title} ${it.badge} ${it.likeIm4} ${it.usedFor} ${(it.steps || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  grid.innerHTML = "";
  if (list.length === 0) {
    grid.innerHTML = `<div class="insp-desc">No guide cards match "${q}". Try words like glow, camera, photo, LUT, sound, captions, or export.</div>`;
    return;
  }

  for (const cardData of list) {
    const card = document.createElement("div");
    card.className = "kid-card";

    const head = document.createElement("div");
    head.className = "kid-card-head";
    const badge = document.createElement("span");
    badge.className = "kid-badge";
    badge.textContent = cardData.badge || cardData.group;
    head.appendChild(badge);
    card.appendChild(head);

    const h3 = document.createElement("h3");
    h3.textContent = cardData.title;
    card.appendChild(h3);

    const b1 = document.createElement("div");
    b1.className = "kid-block";
    b1.innerHTML = `<span class="kid-block-lbl">What Is This? (In Kid Words)</span>`;
    b1.appendChild(document.createTextNode(cardData.likeIm4));
    card.appendChild(b1);

    const b2 = document.createElement("div");
    b2.className = "kid-block";
    b2.innerHTML = `<span class="kid-block-lbl">What Is It Used For?</span>`;
    b2.appendChild(document.createTextNode(cardData.usedFor));
    card.appendChild(b2);

    if (Array.isArray(cardData.steps) && cardData.steps.length > 0) {
      const b3 = document.createElement("div");
      b3.className = "kid-block";
      b3.innerHTML = `<span class="kid-block-lbl">How To Use It (Step By Step)</span>`;
      const ul = document.createElement("div");
      ul.className = "kid-steps-list";
      for (const st of cardData.steps) {
        const line = document.createElement("div");
        line.textContent = st;
        ul.appendChild(line);
      }
      b3.appendChild(ul);
      card.appendChild(b3);
    }

    if (cardData.action) {
      const foot = document.createElement("div");
      foot.className = "kid-card-foot";
      const goBtn = document.createElement("button");
      goBtn.type = "button";
      goBtn.className = "btn primary-outline";
      goBtn.textContent = `${cardData.action.label} ->`;
      goBtn.onclick = () => {
        if (cardData.action.view) switchView(cardData.action.view);
        if (cardData.action.clickId) {
          const targetEl = document.getElementById(cardData.action.clickId);
          if (targetEl) targetEl.click();
        }
      };
      foot.appendChild(goBtn);
      card.appendChild(foot);
    }

    grid.appendChild(card);
  }
}

function wireKidsGuide() {
  const searchEl = document.getElementById("kidsGuideSearch");
  document.querySelectorAll(".kg-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".kg-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.guideGroup = btn.dataset.group || "all";
      renderKidsGuide();
    });
  });
  if (searchEl) {
    searchEl.oninput = () => {
      state.guideQuery = searchEl.value || "";
      renderKidsGuide();
    };
  }
}

// === Multi-Workspace View Switcher ===
function switchView(view) {
  state.view = view;
  const views = {
    guide: [el.kidsGuideView, el.viewGuideBtn],
    presets: [el.presetsView, el.viewPresetsBtn],
    infographics: [el.infographicsView, el.viewInfographicsBtn],
    gridstudio: [el.gridStudioView, el.viewGridStudioBtn],
    recipes: [el.recipesView, el.viewRecipesBtn],
    rhythm: [el.rhythmView, el.viewRhythmBtn],
    camroto: [el.camRotoView, el.viewCamRotoBtn],
    sfx: [el.sfxView, el.viewSfxBtn],
    caps: [el.capsView, el.viewCapsBtn],
    export: [el.exportView, el.viewExportBtn],
    mogrt: [el.mogrtView, el.viewMogrtBtn],
    media: [el.mediaView, el.viewMediaBtn]
  };
  for (const [k, pair] of Object.entries(views)) {
    pair[0]?.classList.toggle("hidden", k !== view);
    pair[1]?.classList.toggle("active", k === view);
  }
  const mods = state.modulesPayload?.modules || [];
  document.querySelectorAll(".module-switch-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.modView === view);
  });
  for (const m of mods) {
    if (!m.viewId) continue;
    const sec = document.getElementById(m.viewId);
    if (sec && m.viewId !== view) sec.classList.add("hidden");
  }
  const activeMod = mods.find((m) => m.active && m.viewId === view);
  if (activeMod) {
    openLazyModuleView(activeMod);
    return;
  }
  if (view === "guide") renderKidsGuide();
  if (view === "infographics") renderInfographicsPreview();
  if (view === "gridstudio") renderGridStudioPreview();
  if (view === "recipes") renderRecipesView();
  if (view === "rhythm") {
    renderFeelCards();
    drawBeatWaveform();
  }
  if (view === "export") {
    refreshExportPreflight();
    refreshExportStatus();
  }
  if (view === "media" && state.localMedia.length === 0) loadLocalMedia();
  if (view === "sfx" && state.sfxItems.length === 0) loadSfxLibrary();
  if (view === "caps") renderCaptionCuePreview();
  if (view === "mogrt") loadMogrtPacks();
  if (view === "camroto" && state.connected) refreshRotoState();
}

// === SoundKit SFX Library ===
async function loadSfxLibrary() {
  const d = await fetch("/api/sfx/list").then((r) => r.json());
  state.sfxItems = d.items || [];
  renderSfxGrid();
}

async function searchOnlineSfx() {
  const q = el.sfxSearchInput.value.trim() || "camera shutter";
  state.sfxCat = "Online CC0";
  document.querySelectorAll(".sfx-tab").forEach((b) => b.classList.toggle("active", b.dataset.cat === "Online CC0"));
  el.sfxGrid.innerHTML = `<div style="color:#93a0b8;padding:18px;">Searching copyright-free CC0 sounds for "${q}"...</div>`;
  try {
    const d = await fetch(`/api/sfx/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
    state.sfxOnline = d.results || [];
  } catch {
    state.sfxOnline = [];
  }
  renderSfxGrid();
}

function renderSfxGrid() {
  const q = state.sfxQuery.trim().toLowerCase();
  const baseList = state.sfxCat === "Online CC0" ? state.sfxOnline : state.sfxItems;
  const list = baseList.filter((s) => {
    if (state.sfxCat === "Online CC0") return true;
    if (state.sfxCat !== "All" && s.category !== state.sfxCat) return false;
    if (q && !`${s.name} ${s.desc || ""} ${s.category}`.toLowerCase().includes(q)) return false;
    return true;
  });
  el.sfxGrid.innerHTML = "";
  if (list.length === 0) {
    el.sfxGrid.innerHTML = `<div style="color:#93a0b8;padding:18px;">${
      state.sfxCat === "Online CC0"
        ? "Type any sound like 'camera shutter', 'tabla', 'bell', 'crowd', or 'siren' and click Search Online CC0!"
        : "No matching SFX found. Try clearing search, switching tabs, or loading your own audio folder below."
    }</div>`;
    return;
  }
  for (const s of list) {
    const card = document.createElement("div");
    card.className = "sfx-card";
    const durTag = s.durationSec ? `${s.durationSec.toFixed(2)}s` : "Audio";
    card.innerHTML = `
      <div class="sfx-head">
        <div class="sfx-title">${s.name}</div>
        <span class="role-pill">${s.category} · ${durTag}</span>
      </div>
      <div class="sfx-meta">${s.desc || s.license || ""}</div>
    `;
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "none";
    audio.src = s.audioUrl;
    card.appendChild(audio);

    const acts = document.createElement("div");
    acts.className = "sfx-actions";
    const insBtn = document.createElement("button");
    insBtn.className = "btn primary";
    insBtn.textContent = s.downloadUrl ? "Download & Insert" : "Insert at Playhead";
    insBtn.onclick = async () => {
      if (!state.connected) return alert("Start EffectCraft via launch-visual-browser.bat first.");
      await runWithActionLock("sfx", async () => {
        setStatus(`Inserting ${s.name}...`);
        const gainDb = Number(el.sfxGainRange.value || -3);
        const offsetSec = Number(el.sfxOffsetRange.value || 0);
        const body = s.localPath
          ? { localPath: s.localPath, name: s.name, gainDb, offsetSec }
          : { downloadUrl: s.downloadUrl, name: s.name, gainDb, offsetSec };
        const r = await fetch("/api/sfx/insert", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        const d = await r.json();
        if (!d.ok) return setStatus(d.error || "Insert failed", true);
        setStatus(d.message || `Inserted ${s.name}.`);
        if (s.downloadUrl) loadSfxLibrary();
        pollStatus(true);
      });
    };
    acts.appendChild(insBtn);
    card.appendChild(acts);
    el.sfxGrid.appendChild(card);
  }
}

// === CaptionKit Lyrics & Subtitle Client Parser (.SRT / .LRC / Line / Words) ===
const LYRICS_STORAGE_KEY = "ec_lyrics_studio_v1";

function parseLrcTsClient(ts) {
  const m = String(ts || "").trim().match(/^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?$/);
  if (!m) return null;
  const frac = m[3] ? Number(m[3].padEnd(3, "0").slice(0, 3)) / 1000 : 0;
  return Number(m[1]) * 60 + Number(m[2]) + frac;
}

function previewParseCues(raw, wordsPerCue, secPerCue, splitMode = "auto") {
  const clean = String(raw || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  const blocks = clean.split(/\n{2,}/);
  const srtCues = [];
  const tsToSec = (ts) => {
    const m = String(ts || "").trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0").slice(0, 3)) / 1000 : null;
  };
  for (const blk of blocks) {
    const lines = blk.split("\n").map((s) => s.trim()).filter(Boolean);
    const arrow = lines.findIndex((l) => l.includes("-->"));
    if (arrow >= 0) {
      const [a, b] = lines[arrow].split("-->");
      const st = tsToSec(a), en = tsToSec(b);
      const txt = lines.slice(arrow + 1).join(" ").trim();
      if (st !== null && en !== null && txt) srtCues.push({ start: st, end: Math.max(st + 0.14, en), text: txt });
    }
  }
  if (srtCues.length > 0) {
    return srtCues.map((c) => ({ start: Number(c.start.toFixed(2)), end: Number(c.end.toFixed(2)), text: c.text }));
  }

  const lrcRows = [];
  for (const rawLine of clean.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const matches = [...line.matchAll(/\[(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)\]/g)];
    if (matches.length === 0) continue;
    const textPart = line.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim();
    if (!textPart) continue;
    for (const tm of matches) {
      const sec = parseLrcTsClient(tm[1]);
      if (sec !== null) lrcRows.push({ start: sec, text: textPart });
    }
  }
  if (lrcRows.length > 0) {
    lrcRows.sort((a, b) => a.start - b.start);
    const defDur = Math.max(0.4, Number(secPerCue) || 2.2);
    return lrcRows.map((row, idx) => {
      const en = idx + 1 < lrcRows.length ? Math.max(row.start + 0.25, lrcRows[idx + 1].start) : row.start + defDur;
      return { start: Number(row.start.toFixed(2)), end: Number(en.toFixed(2)), text: row.text };
    });
  }

  const lines = clean.split(/[\n|]+/).map((s) => s.trim()).filter(Boolean);
  const useLines = splitMode === "line" || (splitMode === "auto" && lines.length > 1);
  const dur = Math.max(0.2, Number(secPerCue) || (useLines ? 2.2 : 0.45));
  const cues = [];
  if (useLines) {
    let t = 0;
    for (const ln of lines) {
      cues.push({ start: Number(t.toFixed(2)), end: Number((t + dur).toFixed(2)), text: ln });
      t += dur;
    }
    return cues;
  }
  const words = clean.split(/[\s|]+/).filter(Boolean);
  let t = 0;
  for (let i = 0; i < words.length; i += Math.max(1, wordsPerCue)) {
    cues.push({ start: Number(t.toFixed(2)), end: Number((t + dur).toFixed(2)), text: words.slice(i, i + Math.max(1, wordsPerCue)).join(" ") });
    t += dur;
  }
  return cues;
}

function fmtLyricClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mm = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function fmtSrtClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const ms = Math.floor((s - Math.floor(s)) * 1000);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function rebuildWordTokensFromCues() {
  const words = [];
  const cues = state.lyricStudio.cues || [];
  cues.forEach((cue, lineIdx) => {
    const tokens = String(cue.text || "").split(/\s+/).filter(Boolean);
    const dur = Math.max(0.2, (cue.end || 2) - (cue.start || 0));
    const step = tokens.length ? dur / tokens.length : dur;
    tokens.forEach((wText, wIdx) => {
      words.push({
        lineIdx,
        wIdx,
        text: wText,
        start: Number(((cue.start || 0) + wIdx * step).toFixed(2)),
        end: Number(((cue.start || 0) + (wIdx + 1) * step).toFixed(2))
      });
    });
  });
  state.lyricStudio.words = words;
  state.lyricStudio.wordCursor = 0;
}

function syncLineCuesFromWords() {
  const words = state.lyricStudio.words || [];
  const cues = state.lyricStudio.cues || [];
  if (!words.length || !cues.length) return;
  cues.forEach((cue, lineIdx) => {
    const grp = words.filter((w) => w.lineIdx === lineIdx);
    if (!grp.length) return;
    cue.start = grp[0].start;
    cue.end = Math.max(cue.start + 0.14, grp[grp.length - 1].end);
  });
}

function getExportCuesForBuild() {
  const mode = document.getElementById("capOutModeSel")?.value || "words";
  const words = state.lyricStudio.words || [];
  const cues = state.lyricStudio.cues || [];
  if (state.lyricStudio.tapUnit === "word" && words.length > 0) {
    if (mode === "words") return words.map((w) => ({ start: w.start, end: w.end, text: w.text }));
    if (mode === "pair") {
      const grouped = [];
      for (let li = 0; li < cues.length; li++) {
        const grp = words.filter((w) => w.lineIdx === li);
        for (let i = 0; i < grp.length; i += 2) {
          const slice = grp.slice(i, i + 2);
          grouped.push({ start: slice[0].start, end: Math.max(slice[0].start + 0.14, slice[slice.length - 1].end), text: slice.map((x) => x.text).join(" ") });
        }
      }
      return grouped;
    }
    syncLineCuesFromWords();
  }
  return cues;
}

function saveLyricsDraft() {
  try {
    localStorage.setItem(LYRICS_STORAGE_KEY, JSON.stringify({
      text: el.capScriptInput?.value || "",
      cues: state.lyricStudio.cues,
      words: state.lyricStudio.words,
      tapUnit: state.lyricStudio.tapUnit,
      manualEdited: state.lyricStudio.manualEdited
    }));
  } catch {}
}

function downloadTextFile(filename, content) {
  if (typeof Blob !== "function" || typeof URL?.createObjectURL !== "function") return;
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click?.();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

function drawLyricsWaveform() {
  const cvs = document.getElementById("capWaveCanvas");
  if (!cvs) return;
  const g = cvs.getContext("2d");
  const w = cvs.width, h = cvs.height;
  g.fillStyle = "#060911";
  g.fillRect(0, 0, w, h);

  const audio = document.getElementById("capAudioEl");
  const cues = state.lyricStudio.cues || [];
  const cueMax = cues.reduce((mx, c) => Math.max(mx, c.end || 0), 10);
  const dur = Math.max(state.lyricStudio.duration || 0, audio?.duration || 0, cueMax, 1);

  // Shaded lyric regions on timeline
  cues.forEach((c, idx) => {
    const x0 = Math.max(0, (c.start / dur) * w);
    const x1 = Math.min(w, (c.end / dur) * w);
    g.fillStyle = idx === state.lyricStudio.activeCueIdx
      ? "rgba(250, 204, 21, 0.34)"
      : (idx % 2 === 0 ? "rgba(56, 189, 248, 0.16)" : "rgba(52, 211, 153, 0.16)");
    g.fillRect(x0, 0, Math.max(2, x1 - x0), h);
    g.fillStyle = idx === state.lyricStudio.activeCueIdx ? "#facc15" : "#38bdf8";
    g.fillRect(x0, 0, 1.5, h);
  });

  const env = state.lyricStudio.envelope || [];
  if (env.length > 0) {
    const mid = h / 2;
    g.fillStyle = "rgba(226, 232, 240, 0.78)";
    for (let i = 0; i < env.length; i++) {
      const x = (i / env.length) * w;
      const amp = Math.min(1, env[i] * 2.1) * (h * 0.42);
      g.fillRect(x, mid - amp, Math.max(1, w / env.length), Math.max(1, amp * 2));
    }
  } else {
    g.fillStyle = "#64748b";
    g.font = "11px sans-serif";
    g.fillText("Load your song (MP3/WAV) to see waveform & click anywhere to seek.", 14, h / 2 + 4);
  }

  const curT = audio?.currentTime || 0;
  const px = Math.max(0, Math.min(w, (curT / dur) * w));
  g.fillStyle = "#f43f5e";
  g.fillRect(px - 1, 0, 2.5, h);
}

function renderCaptionCueList() {
  const cues = state.lyricStudio.cues;
  el.capCueCount.textContent = String(cues.length);
  el.capCueList.innerHTML = "";
  const up = Boolean(el.capUpperChk?.checked);
  const audio = document.getElementById("capAudioEl");

  cues.forEach((cue, idx) => {
    const card = document.createElement("div");
    card.className = "cap-cue-card";
    if (idx === state.lyricStudio.activeCueIdx) card.classList.add("active-cue");
    if (idx === state.lyricStudio.tapCursor && document.getElementById("capTapModeChk")?.checked) card.classList.add("next-tap");

    const top = document.createElement("div");
    top.className = "cap-cue-top";

    const num = document.createElement("span");
    num.className = "cap-cue-idx";
    num.textContent = `#${idx + 1}`;
    top.appendChild(num);

    const playCueBtn = document.createElement("button");
    playCueBtn.type = "button";
    playCueBtn.className = "cap-mini-btn";
    playCueBtn.textContent = "Play";
    playCueBtn.title = "Jump song to this lyric's start";
    playCueBtn.onclick = () => {
      if (audio && state.lyricStudio.audioUrl) {
        audio.currentTime = Math.max(0, cue.start);
        audio.play?.().catch(() => {});
        const pBtn = document.getElementById("capPlayBtn");
        if (pBtn) pBtn.textContent = "Pause";
      }
      state.lyricStudio.tapCursor = idx;
      renderCaptionCueList();
    };
    top.appendChild(playCueBtn);

    const stInp = document.createElement("input");
    stInp.type = "number"; stInp.step = "0.05"; stInp.min = "0"; stInp.className = "cap-t-inp";
    stInp.value = cue.start.toFixed(2); stInp.title = "Start time (seconds)";
    stInp.onchange = () => {
      cue.start = Math.max(0, Number(stInp.value) || 0);
      if (cue.end < cue.start + 0.14) cue.end = Number((cue.start + 0.14).toFixed(2));
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft(); drawLyricsWaveform(); renderCaptionCueList();
    };
    top.appendChild(stInp);

    const setInBtn = document.createElement("button");
    setInBtn.type = "button"; setInBtn.className = "cap-mini-btn"; setInBtn.textContent = "In";
    setInBtn.title = "Set Start = current song time";
    setInBtn.onclick = () => {
      const now = Number((audio?.currentTime || 0).toFixed(2));
      cue.start = now;
      if (cue.end < cue.start + 0.14) cue.end = Number((cue.start + 1.5).toFixed(2));
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft(); drawLyricsWaveform(); renderCaptionCueList();
    };
    top.appendChild(setInBtn);

    const enInp = document.createElement("input");
    enInp.type = "number"; enInp.step = "0.05"; enInp.min = "0.14"; enInp.className = "cap-t-inp";
    enInp.value = cue.end.toFixed(2); enInp.title = "End time (seconds)";
    enInp.onchange = () => {
      cue.end = Math.max(cue.start + 0.14, Number(enInp.value) || (cue.start + 0.5));
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft(); drawLyricsWaveform(); renderCaptionCueList();
    };
    top.appendChild(enInp);

    const setOutBtn = document.createElement("button");
    setOutBtn.type = "button"; setOutBtn.className = "cap-mini-btn"; setOutBtn.textContent = "Out";
    setOutBtn.title = "Set End = current song time";
    setOutBtn.onclick = () => {
      const now = Number((audio?.currentTime || 0).toFixed(2));
      cue.end = Math.max(cue.start + 0.14, now);
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft(); drawLyricsWaveform(); renderCaptionCueList();
    };
    top.appendChild(setOutBtn);

    const nudBack = document.createElement("button");
    nudBack.type = "button"; nudBack.className = "cap-mini-btn"; nudBack.textContent = "-.1";
    nudBack.onclick = () => {
      cue.start = Math.max(0, Number((cue.start - 0.1).toFixed(2)));
      cue.end = Math.max(cue.start + 0.14, Number((cue.end - 0.1).toFixed(2)));
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft(); drawLyricsWaveform(); renderCaptionCueList();
    };
    top.appendChild(nudBack);

    const nudFwd = document.createElement("button");
    nudFwd.type = "button"; nudFwd.className = "cap-mini-btn"; nudFwd.textContent = "+.1";
    nudFwd.onclick = () => {
      cue.start = Number((cue.start + 0.1).toFixed(2));
      cue.end = Number((cue.end + 0.1).toFixed(2));
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft(); drawLyricsWaveform(); renderCaptionCueList();
    };
    top.appendChild(nudFwd);

    const addAfter = document.createElement("button");
    addAfter.type = "button"; addAfter.className = "cap-mini-btn"; addAfter.textContent = "+";
    addAfter.title = "Insert a new lyric line after this one";
    addAfter.onclick = () => {
      cues.splice(idx + 1, 0, { start: cue.end, end: Number((cue.end + 1.8).toFixed(2)), text: "New lyric line" });
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft(); drawLyricsWaveform(); renderCaptionCueList();
    };
    top.appendChild(addAfter);

    const delBtn = document.createElement("button");
    delBtn.type = "button"; delBtn.className = "cap-mini-btn danger"; delBtn.textContent = "x";
    delBtn.title = "Delete this cue";
    delBtn.onclick = () => {
      cues.splice(idx, 1);
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft(); drawLyricsWaveform(); renderCaptionCueList();
    };
    top.appendChild(delBtn);

    const txtInp = document.createElement("input");
    txtInp.type = "text";
    txtInp.className = "cap-txt-inp";
    txtInp.value = up ? cue.text.toUpperCase() : cue.text;
    txtInp.onchange = () => {
      cue.text = txtInp.value;
      state.lyricStudio.manualEdited = true;
      saveLyricsDraft();
    };

    card.appendChild(top);
    card.appendChild(txtInp);
    el.capCueList.appendChild(card);
  });
  drawLyricsWaveform();
  updateKaraokeStage();
}

function renderCaptionCuePreview(forceResplit = false) {
  if (forceResplit || !state.lyricStudio.manualEdited || state.lyricStudio.cues.length === 0) {
    const splitMode = document.getElementById("capSplitSel")?.value || "line";
    state.lyricStudio.cues = previewParseCues(
      el.capScriptInput.value,
      Math.max(1, Number(el.capWordsNum.value) || 2),
      Math.max(0.18, Number(el.capSecNum.value) || 2.2),
      splitMode
    );
    state.lyricStudio.tapCursor = 0;
    state.lyricStudio.tapHistory = [];
    rebuildWordTokensFromCues();
    if (forceResplit) state.lyricStudio.manualEdited = false;
  } else if (!state.lyricStudio.words || state.lyricStudio.words.length === 0) {
    rebuildWordTokensFromCues();
  }
  saveLyricsDraft();
  renderCaptionCueList();
  updateKaraokeStage();
  drawLyricPhonePreview();
}

function updateKaraokeStage() {
  const cues = state.lyricStudio.cues || [];
  const words = state.lyricStudio.words || [];
  const isWord = state.lyricStudio.tapUnit === "word";
  const step1Cnt = document.getElementById("capStep1LineCount");
  if (step1Cnt) step1Cnt.textContent = `${cues.length} lines · ${words.length} words`;
  const progLbl = document.getElementById("capTapProgressLbl");
  const currEl = document.getElementById("capStageCurrent");
  const nextEl = document.getElementById("capStageNext");
  const kicker = document.getElementById("capStageKicker");
  const heroBtn = document.getElementById("capTapStartBtn");
  const syncEl = document.getElementById("capSyncNoticeLbl");

  if (heroBtn) heroBtn.textContent = isWord ? "TAP NEXT WORD (SPACE)" : "TAP NEXT LINE (SPACE)";
  if (kicker) kicker.textContent = isWord
    ? "Listen for the singer — press SPACE on the glowing yellow word:"
    : "Listen for the singer — press SPACE when this line starts:";

  if (cues.length === 0 || (isWord && words.length === 0)) {
    if (progLbl) progLbl.textContent = "No lyrics yet";
    if (currEl) currEl.textContent = "Go back to Step 1 and paste your lyrics";
    if (nextEl) nextEl.textContent = "";
    return;
  }

  if (isWord) {
    const wIdx = Math.min(words.length - 1, Math.max(0, state.lyricStudio.wordCursor));
    const curW = words[wIdx];
    const lineIdx = curW.lineIdx;
    const lineWords = words.filter((w) => w.lineIdx === lineIdx);
    if (progLbl) progLbl.textContent = `Word ${wIdx + 1} of ${words.length} (Line ${lineIdx + 1}/${cues.length})`;
    if (currEl) {
      currEl.innerHTML = "";
      lineWords.forEach((w) => {
        const span = document.createElement("span");
        const isDone = w.lineIdx < curW.lineIdx || (w.lineIdx === curW.lineIdx && w.wIdx < curW.wIdx);
        const isCurr = w.lineIdx === curW.lineIdx && w.wIdx === curW.wIdx;
        span.className = isCurr ? "kw kw-curr" : (isDone ? "kw kw-done" : "kw kw-todo");
        span.textContent = w.text;
        currEl.appendChild(span);
      });
    }
    if (nextEl) nextEl.textContent = cues[lineIdx + 1] ? `Next line: ${cues[lineIdx + 1].text}` : "Last line — then click Next: Style & Add!";
    if (syncEl && state.lyricStudio.manualEdited) {
      syncEl.textContent = `Synced ${words.length} words (${fmtLyricClock(words[0].start)} to ${fmtLyricClock(words[words.length - 1].end)})`;
    }
    return;
  }

  const idx = Math.min(Math.max(0, cues.length - 1), Math.max(0, state.lyricStudio.tapCursor));
  if (progLbl) progLbl.textContent = `Next: Line ${idx + 1} of ${cues.length}`;
  if (currEl) currEl.textContent = cues[idx]?.text || "—";
  if (nextEl) nextEl.textContent = cues[idx + 1] ? `Next: ${cues[idx + 1].text}` : "Last line — then click Next: Style & Add!";
  if (syncEl && state.lyricStudio.manualEdited) {
    syncEl.textContent = `Synced range: ${fmtLyricClock(cues[0].start)} to ${fmtLyricClock(cues[cues.length - 1].end)}`;
  }
}

function drawLyricPhonePreview() {
  const cvs = document.getElementById("capPreviewCanvas");
  if (!cvs) return;
  const g = cvs.getContext("2d");
  const w = cvs.width, h = cvs.height;
  g.fillStyle = "#0b1220";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#162033";
  g.fillRect(0, Math.round(h * 0.56), w, h);

  const cues = state.lyricStudio.cues || [];
  const sampleTxt = cues[Math.max(0, state.lyricStudio.activeCueIdx)]?.text || cues[0]?.text || "Your Lyric Line Here";
  const up = Boolean(el.capUpperChk?.checked);
  const txt = up ? sampleTxt.toUpperCase() : sampleTxt;
  const styleName = el.capStyleSel?.value || "Karaoke Lyrics";
  const fontSel = document.getElementById("capFontSel")?.value || "Nirmala UI";
  const fontCust = document.getElementById("capFontCustom")?.value?.trim() || "";
  const fontFam = fontSel === "__custom__" ? (fontCust || "sans-serif") : (fontSel || "Inter");
  const scalePct = Math.max(40, Math.min(220, Number(el.capScaleNum?.value) || 100));
  const posX = (Math.max(10, Math.min(90, Number(document.getElementById("capPosXNum")?.value) || 50)) / 100) * w;
  const posY = (Math.max(10, Math.min(92, Number(el.capPosYNum?.value) || 76)) / 100) * h;
  const txtCol = el.capTextCol?.value || "#FFFFFF";
  const accCol = el.capAccCol?.value || "#FACC15";
  const strCol = document.getElementById("capStrokeCol")?.value || "#09090B";
  const bgCol = document.getElementById("capBgCol")?.value || "#09090B";
  const bgOp = Math.max(0, Math.min(100, Number(document.getElementById("capBgOpNum")?.value) || 0));
  const strW = Math.max(0, Number(document.getElementById("capStrokeWNum")?.value ?? 4));
  const pxSize = Math.max(12, Math.round(w * 0.072 * (scalePct / 100)));

  g.font = `700 ${pxSize}px "${fontFam}", "Nirmala UI", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const maxW = w * 0.84;
  if (styleName === "Highlighter Pill" || bgOp > 0) {
    const bw = Math.min(w * 0.92, Math.max(w * 0.36, Math.min(maxW, txt.length * pxSize * 0.56) + 28));
    const bh = pxSize * 1.9;
    g.globalAlpha = styleName === "Highlighter Pill" ? Math.max(0.75, bgOp / 100) : bgOp / 100;
    g.fillStyle = bgCol;
    g.fillRect(posX - bw * 0.5, posY - bh * 0.5, bw, bh);
    g.globalAlpha = 1;
    if (styleName === "Highlighter Pill") {
      g.strokeStyle = accCol;
      g.lineWidth = 2;
      g.strokeRect(posX - bw * 0.5, posY - bh * 0.5, bw, bh);
    }
  }
  const fillCol = (styleName === "Karaoke Lyrics" || styleName === "Hormozi Highlight" || styleName === "Highlighter Pill") ? accCol : txtCol;
  if (strW > 0 && styleName !== "Minimal Clean") {
    g.strokeStyle = styleName === "Neon Outline" ? accCol : strCol;
    g.lineWidth = Math.max(1, strW * 0.7);
    g.strokeText(txt, posX, posY, maxW);
  }
  g.fillStyle = fillCol;
  g.fillText(txt, posX, posY, maxW);
}

// === MOGRTKit Personal Template Packs ===
async function importEcpackFromFile(file) {
  if (!file) return;
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const r = await fetch("/api/modules/node-graph/ecpack/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base64: btoa(bin) })
  });
  const d = await r.json();
  if (!d.ok) {
    setStatus(d.error || "Enable Node Graph module in Modules to import .ecpack bundles.", true);
    return;
  }
  setStatus(`Imported .ecpack "${d.manifest?.name}" (${d.dag?.nodeCount} nodes).`);
  loadMogrtPacks();
}

function wireMogrtEcpackDrop() {
  const dz = document.getElementById("mogrtEcpackDropZone");
  const inp = document.getElementById("mogrtEcpackFile");
  if (inp) {
    inp.onchange = (e) => {
      const f = e.target.files?.[0];
      if (f) runWithActionLock("impEcpack", () => importEcpackFromFile(f));
    };
  }
  if (dz) {
    dz.ondragover = (ev) => { ev.preventDefault(); dz.style.borderColor = "#38bdf8"; };
    dz.ondragleave = () => { dz.style.borderColor = ""; };
    dz.ondrop = (ev) => {
      ev.preventDefault();
      dz.style.borderColor = "";
      const f = ev.dataTransfer?.files?.[0];
      if (f) runWithActionLock("dropEcpack", () => importEcpackFromFile(f));
    };
  }
}

async function loadMogrtPacks() {
  wireMogrtEcpackDrop();
  const d = await fetch("/api/mogrtkit/list").then((r) => r.json());
  state.mogrtPacks = d.items || [];
  renderMogrtGrid();
}

function renderMogrtGrid() {
  el.mogrtGrid.innerHTML = "";
  if (state.mogrtPacks.length === 0) {
    el.mogrtGrid.innerHTML = `<div style="color:#93a0b8;padding:18px;">No saved packs yet. Configure any preset and click Save Pack in the Inspector, or drop an .ecpack file above.</div>`;
    return;
  }
  for (const pk of state.mogrtPacks) {
    const card = document.createElement("div");
    card.className = "sfx-card";
    const summaryKeys = Object.entries(pk.vars || {}).slice(0, 4).map(([k, v]) => `${k}: ${String(v).slice(0, 20)}`).join(" · ");
    card.innerHTML = `
      <div class="sfx-head">
        <div class="sfx-title">${pk.name}</div>
        <span class="role-pill">${pk.presetName || pk.presetId}</span>
      </div>
      <div class="sfx-meta">${summaryKeys || "Default parameters saved"}</div>
    `;
    const acts = document.createElement("div");
    acts.className = "sfx-actions";
    const appBtn = document.createElement("button");
    appBtn.className = "btn primary";
    appBtn.textContent = pk.presetId === "ecpack_bundle" ? "Apply Node Chain" : "Apply Pack";
    appBtn.onclick = () => runWithActionLock("applyPack", async () => {
      if (!state.connected) return alert("Connect EffectCraft first via launch-visual-browser.bat.");
      if (pk.presetId === "ecpack_bundle" && pk.vars?.graph) {
        const d = await fetch("/api/modules/node-graph/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ graph: pk.vars.graph })
        }).then((x) => x.json());
        setStatus(d.ok ? d.message : (d.error || "Apply failed"), !d.ok);
        return;
      }
      const r = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pk.presetId, vars: pk.vars || {} })
      });
      const d = await r.json();
      setStatus(d.ok ? (d.message || `Applied pack "${pk.name}".`) : (d.error || "Apply failed"), !d.ok);
    });
    const editBtn = document.createElement("button");
    editBtn.className = "btn secondary";
    editBtn.textContent = "Edit Controls";
    editBtn.onclick = () => {
      const base = state.items.find((x) => x.id === pk.presetId);
      if (!base) return;
      state.overridesById[base.id] = { ...(pk.vars || {}) };
      switchView("presets");
      selectItem(base);
    };
    const delBtn = document.createElement("button");
    delBtn.className = "btn secondary";
    delBtn.textContent = "Delete";
    delBtn.onclick = async () => {
      await fetch("/api/mogrtkit/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pk.id })
      });
      loadMogrtPacks();
    };
    acts.appendChild(appBtn);
    acts.appendChild(editBtn);
    acts.appendChild(delBtn);
    card.appendChild(acts);
    el.mogrtGrid.appendChild(card);
  }
}

async function saveCurrentToMogrtKit() {
  if (!state.selected) return;
  const name = prompt("Name your reusable MOGRTKit pack:", `${state.selected.name} (Custom)`);
  if (!name || !name.trim()) return;
  const r = await fetch("/api/mogrtkit/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: name.trim(),
      presetId: state.selected.id,
      presetName: state.selected.name,
      category: state.selected.category,
      vars: customVarsPayload()
    })
  });
  const d = await r.json();
  if (!d.ok) return setStatus(d.error || "Save failed", true);
  state.mogrtPacks = d.items || [];
  setStatus(`Saved "${name.trim()}" to MOGRTKit Packs!`);
}

// === OrbitKit Radial Action Ring ===
function quickApplyPreset(id) {
  const item = state.items.find((x) => x.id === id);
  if (item) {
    selectItem(item);
    applySelected();
  }
}

function toggleOrbitRing(force) {
  const show = force !== undefined ? force : el.orbitModal.classList.contains("hidden");
  el.orbitModal.classList.toggle("hidden", !show);
  if (show && el.orbitRingSlots.childElementCount === 0) {
    const actions = [
      { label: "Apply Selected", fn: () => applySelected() },
      { label: "Whoosh SFX", fn: () => quickApplyPreset("snd_whoosh_cut") },
      { label: "Impact Boom", fn: () => quickApplyPreset("snd_impact_boom") },
      { label: "Adj Layer", fn: () => quickApplyPreset("mot_utility_layers") },
      { label: "3D Extrude", fn: () => quickApplyPreset("mot_orbitkit_extrude_fx") },
      { label: "Auto Captions", fn: () => switchView("caps") },
      { label: "Save Pack", fn: () => saveCurrentToMogrtKit() },
      { label: "Undo", fn: () => el.undoBtn.click() }
    ];
    actions.forEach((act, idx) => {
      const ang = (-Math.PI / 2) + (idx / actions.length) * Math.PI * 2;
      const x = 210 + Math.cos(ang) * 148;
      const y = 210 + Math.sin(ang) * 148;
      const b = document.createElement("button");
      b.className = "orbit-slot-btn";
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      b.textContent = act.label;
      b.onclick = () => {
        toggleOrbitRing(false);
        act.fn();
      };
      el.orbitRingSlots.appendChild(b);
    });
  }
}

async function loadLocalMedia() {
  const d = await fetch("/api/media/local").then((r) => r.json());
  state.localMedia = d.items || [];
  state.userFolders = d.userFolders || [];
  saveMoodboardFolders(state.userFolders);
  renderMoodboardBookmarks();
  renderMediaGrid();
}

function saveMoodboardFolders(folders) {
  try { localStorage.setItem(MOODBOARD_FOLDERS_KEY, JSON.stringify(Array.isArray(folders) ? folders : [])); } catch {}
}

async function syncSavedMoodboardFoldersOnBoot() {
  try {
    const raw = localStorage.getItem(MOODBOARD_FOLDERS_KEY);
    const saved = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(saved) || saved.length === 0) return;
    const known = new Set((state.userFolders || []).map((f) => String(f).toLowerCase()));
    let added = false;
    for (const fp of saved) {
      if (typeof fp !== "string" || known.has(fp.toLowerCase())) continue;
      const r = await fetch("/api/media/local-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderPath: fp })
      }).then((x) => x.json()).catch(() => null);
      if (r && r.ok) {
        state.localMedia = r.items || state.localMedia;
        state.userFolders = r.userFolders || state.userFolders;
        added = true;
      }
    }
    if (added) renderMoodboardBookmarks();
  } catch {}
}

function renderMoodboardBookmarks() {
  const row = document.getElementById("moodboardBookmarksRow");
  if (!row) return;
  const folders = state.userFolders || [];
  row.classList.toggle("hidden", folders.length === 0);
  row.innerHTML = "";
  for (const fp of folders) {
    const chip = document.createElement("span");
    chip.className = "moodboard-bookmark-chip";
    const pickBtn = document.createElement("button");
    pickBtn.type = "button";
    pickBtn.textContent = fp;
    pickBtn.title = `Focus folder: ${fp}`;
    pickBtn.onclick = () => {
      if (el.folderPathInput) el.folderPathInput.value = fp;
      setStatus(`Selected moodboard folder: ${fp}`);
    };
    const rmBtn = document.createElement("button");
    rmBtn.type = "button";
    rmBtn.textContent = "x";
    rmBtn.setAttribute("aria-label", `Remove ${fp}`);
    rmBtn.title = "Remove bookmark";
    rmBtn.onclick = async () => {
      const r = await fetch("/api/media/folder/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderPath: fp })
      }).then((x) => x.json());
      if (r.ok) {
        state.localMedia = r.items || [];
        state.userFolders = r.userFolders || [];
        saveMoodboardFolders(state.userFolders);
        renderMoodboardBookmarks();
        renderMediaGrid();
      }
    };
    chip.appendChild(pickBtn);
    chip.appendChild(rmBtn);
    row.appendChild(chip);
  }
}

function fillAllTemplateSlotsFromMoodboard(targetItem = null) {
  const item = targetItem || state.selected;
  if (!item) {
    switchView("presets");
    return setStatus("Select a multi-slot template first, then click Fill All Template Slots.", true);
  }
  const mediaFields = (item.schema || []).filter((f) => f.type === "media");
  if (mediaFields.length === 0) {
    return setStatus(`"${item.name}" has no swappable media slots.`, true);
  }
  const poolLocal = (state.localMedia || []).filter((m) => m.group === "local" && (m.type === "image" || m.type === "video"));
  const poolFallback = (state.localMedia || []).filter((m) => (m.group === "starter" || m.group === "saved") && m.type === "image");
  const pool = poolLocal.length > 0 ? poolLocal : poolFallback;
  if (pool.length === 0) {
    switchView("media");
    return setStatus("Load a Local Moodboard folder first or use Starter assets.", true);
  }
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  state.overridesById[item.id] = state.overridesById[item.id] || {};
  let filled = 0;
  mediaFields.forEach((f, idx) => {
    const chosen = shuffled[idx % shuffled.length];
    if (chosen && chosen.localPath) {
      state.overridesById[item.id][f.key] = chosen.localPath;
      markTouched(item.id, f.key);
      filled++;
    }
  });
  state.pinnedMedia = { title: shuffled[0].title, localPath: shuffled[0].localPath };
  updatePinnedUi();
  if (state.view !== "presets") switchView("presets");
  renderCustomForm(item);
  setStatus(`Filled ${filled} media slot(s) on "${item.name}" from ${poolLocal.length > 0 ? "Local Moodboard" : "Starter Pack"}.`);
}

async function searchRemoteMedia() {
  const q = el.mediaSearchInput.value.trim() || "neon tokyo";
  const kind = state.mediaSource === "videos" ? "video" : "image";
  el.mediaGrid.innerHTML = `<div class="media-empty-note">Searching verified CC0 / Public Domain ${kind}s for "${q}"...</div>`;
  const d = await fetch(`/api/media/search?q=${encodeURIComponent(q)}&kind=${kind}`).then((r) => r.json());
  state.remoteMedia = d.results || [];
  renderMediaGrid();
}

async function handleMediaAction(item, actionOrImport) {
  const isSwap = actionOrImport === "swap";
  const importToComp = actionOrImport === true;
  setStatus(
    isSwap
      ? `Swapping selected card to "${item.title}" in EffectCraft...`
      : importToComp
      ? `Importing "${item.title}" into EffectCraft...`
      : `Pinning "${item.title}" for Templates...`
  );
  try {
    const body = item.localPath
      ? { localPath: item.localPath, title: item.title, type: item.type, importToComp, swapSelected: isSwap }
      : { downloadUrl: item.downloadUrl, title: item.title, type: item.type, importToComp, swapSelected: isSwap };
    const r = await fetch("/api/media/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error || "Media action failed.");
    if (!importToComp && !isSwap) {
      state.pinnedMedia = { title: item.title, localPath: d.localPath };
      updatePinnedUi();
      setStatus(`Pinned "${item.title}"! Switch back to Templates & click Apply/Preview.`);
    } else {
      setStatus(d.message || (isSwap ? `Swapped selected card to "${item.title}".` : `Dropped "${item.title}" into your active EffectCraft comp.`));
      pollStatus();
    }
    if (!item.localPath) loadLocalMedia();
  } catch (err) {
    setStatus(err.message, true);
    alert(err.message);
  }
}

function renderMediaGrid() {
  el.folderBar.classList.toggle("hidden", state.mediaSource !== "folder");
  renderMoodboardBookmarks();
  let list = [];
  if (state.mediaSource === "starter") {
    list = state.localMedia.filter((m) => m.group === "starter" || m.group === "saved");
  } else if (state.mediaSource === "textures") {
    list = state.localMedia.filter((m) => m.group === "textures");
  } else if (state.mediaSource === "folder") {
    list = state.localMedia.filter((m) => m.group === "local");
  } else {
    list = state.remoteMedia;
  }

  el.mediaGrid.innerHTML = "";
  if (list.length === 0) {
    el.mediaGrid.innerHTML = `<div class="media-empty-note">${
      state.mediaSource === "folder"
        ? "No local folder loaded yet. Paste a folder path above (JPG, PNG, WebP, MP4, WebM) and click Load Folder."
        : "No results matched. Try another aesthetic keyword like 'vintage', 'sunset', 'tokyo', or 'coffee'."
    }</div>`;
    return;
  }

  for (const item of list) {
    const tile = document.createElement("div");
    tile.className = "media-tile";

    const box = document.createElement("div");
    box.className = "media-thumb-box";
    const src = item.previewUrl || item.thumbUrl;
    if (item.type === "video" && (src.endsWith(".mp4") || src.endsWith(".webm") || src.includes("api/media/file"))) {
      const vid = document.createElement("video");
      vid.src = src;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = "metadata";
      tile.addEventListener("mouseenter", () => { vid.play().catch(() => {}); });
      tile.addEventListener("mouseleave", () => { vid.pause(); });
      box.appendChild(vid);
    } else {
      const img = document.createElement("img");
      img.src = src;
      img.loading = "lazy";
    img.decoding = "async";
      img.alt = item.title;
      box.appendChild(img);
    }

    const lic = document.createElement("span");
    lic.className = "lic-badge";
    lic.textContent = item.license || "CC0";
    const tp = document.createElement("span");
    tp.className = "type-badge";
    tp.textContent = item.type === "video" ? "VIDEO" : "PHOTO";
    box.appendChild(lic);
    box.appendChild(tp);

    const meta = document.createElement("div");
    meta.className = "media-meta";
    const name = document.createElement("div");
    name.className = "media-name";
    name.textContent = item.title;

    const btns = document.createElement("div");
    btns.className = "media-btns";
    const pinBtn = document.createElement("button");
    pinBtn.className = "btn primary-outline";
    pinBtn.textContent = "Pin for Template";
    pinBtn.onclick = () => handleMediaAction(item, false);

    const dropBtn = document.createElement("button");
    dropBtn.className = "btn primary";
    dropBtn.textContent = "Drop in Comp";
    dropBtn.onclick = () => handleMediaAction(item, true);

    const swapBtn = document.createElement("button");
    swapBtn.className = "btn primary-outline swap-card-btn";
    swapBtn.textContent = "Swap Selected Card";
    swapBtn.title = "Select any template card (e.g. Wheel Card 2) in EffectCraft, then click to swap its image/video cleanly";
    swapBtn.onclick = () => handleMediaAction(item, "swap");

    btns.appendChild(pinBtn);
    btns.appendChild(dropBtn);
    btns.appendChild(swapBtn);
    meta.appendChild(name);
    meta.appendChild(btns);

    tile.appendChild(box);
    tile.appendChild(meta);
    el.mediaGrid.appendChild(tile);
  }
}

// === Event Wiring ===
if (el.viewGuideBtn) el.viewGuideBtn.onclick = () => switchView("guide");
el.viewPresetsBtn.onclick = () => switchView("presets");
if (el.viewInfographicsBtn) el.viewInfographicsBtn.onclick = () => switchView("infographics");
if (el.viewGridStudioBtn) el.viewGridStudioBtn.onclick = () => switchView("gridstudio");
if (el.viewRecipesBtn) el.viewRecipesBtn.onclick = () => switchView("recipes");
if (el.viewRhythmBtn) el.viewRhythmBtn.onclick = () => switchView("rhythm");
if (el.viewExportBtn) el.viewExportBtn.onclick = () => switchView("export");
el.viewSfxBtn.onclick = () => switchView("sfx");
el.viewCapsBtn.onclick = () => switchView("caps");
el.viewMogrtBtn.onclick = () => switchView("mogrt");
el.viewMediaBtn.onclick = () => switchView("media");
el.orbitBtn.onclick = () => toggleOrbitRing();
el.orbitBackdrop.onclick = () => toggleOrbitRing(false);
el.saveMogrtBtn.onclick = saveCurrentToMogrtKit;

window.addEventListener("keydown", (e) => {
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
  if ((e.ctrlKey || e.metaKey) && (e.code === "Space" || e.key === " ")) {
    e.preventDefault();
    toggleSpotlight();
    return;
  }
  if (e.key === "Escape") {
    toggleOrbitRing(false);
    toggleSpotlight(false);
  } else if ((e.key === "o" || e.key === "O") && tag !== "input" && tag !== "textarea" && tag !== "select") {
    const sm = document.getElementById("spotlightModal");
    if (!sm || sm.classList.contains("hidden")) {
      e.preventDefault();
      toggleOrbitRing();
    }
  }
});

if (el.tierSimpleBtn) el.tierSimpleBtn.onclick = () => setExperienceTier("simple");
if (el.tierCreatorBtn) el.tierCreatorBtn.onclick = () => setExperienceTier("creator");
if (el.tierCinemaBtn) el.tierCinemaBtn.onclick = () => setExperienceTier("cinema");
if (el.spotlightBtn) el.spotlightBtn.onclick = () => toggleSpotlight(true);

document.querySelectorAll(".sfx-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".sfx-tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.sfxCat = btn.dataset.cat;
    if (state.sfxCat === "Online CC0" && state.sfxOnline.length === 0) {
      searchOnlineSfx();
      return;
    }
    renderSfxGrid();
  });
});
if (el.sfxOnlineSearchBtn) {
  el.sfxOnlineSearchBtn.onclick = searchOnlineSfx;
}
el.sfxGainRange.oninput = () => { el.sfxGainLbl.textContent = `${el.sfxGainRange.value} dB`; };
el.sfxOffsetRange.oninput = () => { el.sfxOffsetLbl.textContent = `${Number(el.sfxOffsetRange.value).toFixed(2)}s`; };
el.sfxSearchInput.oninput = () => { state.sfxQuery = el.sfxSearchInput.value; if (state.sfxCat !== "Online CC0") renderSfxGrid(); };
el.sfxSearchInput.onkeydown = (e) => { if (e.key === "Enter" && state.sfxCat === "Online CC0") searchOnlineSfx(); };
el.addSfxFolderBtn.onclick = async () => {
  const folderPath = el.sfxFolderInput.value.trim();
  if (!folderPath) return;
  const r = await fetch("/api/sfx/folder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folderPath })
  });
  const d = await r.json();
  if (!d.ok) return alert(d.error || "Invalid folder");
  state.sfxItems = d.items || [];
  renderSfxGrid();
};

el.capScriptInput.value = "Most editors waste hours keyframing captions.\nWith EffectCraft Lyrics Studio\nevery line lands right on the tune.";
try {
  const savedLy = JSON.parse(localStorage.getItem(LYRICS_STORAGE_KEY) || "null");
  if (savedLy && savedLy.text) {
    el.capScriptInput.value = savedLy.text;
    if (Array.isArray(savedLy.cues) && savedLy.cues.length > 0) {
      state.lyricStudio.cues = savedLy.cues;
      state.lyricStudio.manualEdited = Boolean(savedLy.manualEdited);
      if (Array.isArray(savedLy.words) && savedLy.words.length > 0) state.lyricStudio.words = savedLy.words;
      if (savedLy.tapUnit === "line" || savedLy.tapUnit === "word") state.lyricStudio.tapUnit = savedLy.tapUnit;
    }
  }
} catch {}
const loadLyricsBtn = document.getElementById("capLoadLyricsBtn");
if (loadLyricsBtn) {
  loadLyricsBtn.onclick = () => {
    el.capScriptInput.value = "Beneath the midnight neon glow\nWe chase the echo of the beat\nEvery frame falls right in time\nHold the rhythm till it fades";
    const sp = document.getElementById("capSplitSel");
    if (sp) sp.value = "line";
    renderCaptionCuePreview(true);
  };
}
el.capLoadSampleBtn.onclick = () => {
  el.capScriptInput.value = "Stop editing manually for hours.|Build pro motion graphics|in one single click today.";
  renderCaptionCuePreview(true);
};
el.capLoadSrtSampleBtn.onclick = () => {
  el.capScriptInput.value = "1\n00:00:00,000 --> 00:00:01,500\nFirst lyric line\n\n2\n00:00:01,500 --> 00:00:03,200\nSecond lyric line\n\n3\n00:00:03,200 --> 00:00:05,000\nThird lyric line";
  renderCaptionCuePreview(true);
};
el.capSrtFile.onchange = async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  el.capScriptInput.value = await f.text();
  renderCaptionCuePreview(true);
};
[el.capScriptInput, el.capWordsNum, el.capSecNum, document.getElementById("capSplitSel")].filter(Boolean).forEach((x) => {
  x.addEventListener("input", () => {
    const isTextOrSplit = x === el.capScriptInput || x.id === "capSplitSel";
    if (isTextOrSplit) renderCaptionCuePreview(true);
    else if (!state.lyricStudio.manualEdited) renderCaptionCuePreview(false);
  });
});
el.capUpperChk.addEventListener("input", () => renderCaptionCueList());

function wireLyricsTimingStudio() {
  const audio = document.getElementById("capAudioEl");
  const songInp = document.getElementById("capSongFile");
  const songLbl = document.getElementById("capSongNameLbl");
  const playBtn = document.getElementById("capPlayBtn");
  const backBtn = document.getElementById("capBackBtn");
  const fwdBtn = document.getElementById("capFwdBtn");
  const spdSel = document.getElementById("capSpeedSel");
  const clockLbl = document.getElementById("capClockLbl");
  const waveCvs = document.getElementById("capWaveCanvas");
  const liveLy = document.getElementById("capLiveLyric");
  const tapChk = document.getElementById("capTapModeChk");
  const tapStartBtn = document.getElementById("capTapStartBtn");
  const tapEndBtn = document.getElementById("capTapEndBtn");
  const tapUndoBtn = document.getElementById("capTapUndoBtn");
  const tapResetBtn = document.getElementById("capTapResetBtn");
  const fontSel = document.getElementById("capFontSel");
  const fontCustWrap = document.getElementById("capFontCustomWrap");
  if (!playBtn || playBtn.dataset.wired) return;
  playBtn.dataset.wired = "1";

  if (fontSel && fontCustWrap) {
    fontSel.onchange = () => fontCustWrap.classList.toggle("hidden", fontSel.value !== "__custom__");
  }

  const doTapStart = () => {
    const cues = state.lyricStudio.cues;
    const words = state.lyricStudio.words;
    const isWord = state.lyricStudio.tapUnit === "word";
    if (!cues.length || (isWord && !words.length)) return;
    if (!state.lyricStudio.audioUrl) {
      el.capsStatusLbl.textContent = "Pick your song (MP3/WAV) in Step 1 first so taps match the tune!";
      return;
    }
    if (audio && audio.paused) {
      audio.play?.().catch(() => {});
      playBtn.textContent = "Pause";
    }
    const now = Number((audio?.currentTime || 0).toFixed(2));
    state.lyricStudio.tapHistory.push(JSON.stringify({
      cues,
      words,
      cursor: state.lyricStudio.tapCursor,
      wordCursor: state.lyricStudio.wordCursor
    }));

    if (isWord) {
      const idx = Math.min(words.length - 1, Math.max(0, state.lyricStudio.wordCursor));
      words[idx].start = now;
      if (words[idx].end < now + 0.18) words[idx].end = Number((now + 0.48).toFixed(2));
      if (idx > 0 && words[idx - 1].start < now) {
        words[idx - 1].end = Number(Math.max(words[idx - 1].start + 0.10, now - 0.01).toFixed(2));
      }
      syncLineCuesFromWords();
      state.lyricStudio.manualEdited = true;
      state.lyricStudio.wordCursor = Math.min(words.length - 1, idx + 1);
      state.lyricStudio.tapCursor = words[state.lyricStudio.wordCursor].lineIdx;
      el.capsStatusLbl.textContent = `Tapped "${words[idx].text}" at ${fmtLyricClock(now)}`;
      saveLyricsDraft();
      renderCaptionCueList();
      return;
    }

    const idx = Math.min(cues.length - 1, Math.max(0, state.lyricStudio.tapCursor));
    cues[idx].start = now;
    if (cues[idx].end < now + 0.25) cues[idx].end = Number((now + 2.0).toFixed(2));
    if (idx > 0 && cues[idx - 1].start < now) {
      cues[idx - 1].end = Number(Math.max(cues[idx - 1].start + 0.14, now - 0.02).toFixed(2));
    }
    state.lyricStudio.manualEdited = true;
    state.lyricStudio.tapCursor = Math.min(cues.length - 1, idx + 1);
    el.capsStatusLbl.textContent = `Synced #${idx + 1} at ${fmtLyricClock(now)} -> Next: #${state.lyricStudio.tapCursor + 1}`;
    saveLyricsDraft();
    renderCaptionCueList();
  };

  const unitWordBtn = document.getElementById("capTapUnitWordBtn");
  const unitLineBtn = document.getElementById("capTapUnitLineBtn");
  const setTapUnit = (u) => {
    state.lyricStudio.tapUnit = u === "line" ? "line" : "word";
    unitWordBtn?.classList.toggle("active", state.lyricStudio.tapUnit === "word");
    unitLineBtn?.classList.toggle("active", state.lyricStudio.tapUnit === "line");
    if (state.lyricStudio.tapUnit === "word" && state.lyricStudio.words.length === 0) rebuildWordTokensFromCues();
    saveLyricsDraft();
    updateKaraokeStage();
  };
  unitWordBtn?.addEventListener("click", () => setTapUnit("word"));
  unitLineBtn?.addEventListener("click", () => setTapUnit("line"));
  unitWordBtn?.classList.toggle("active", state.lyricStudio.tapUnit === "word");
  unitLineBtn?.classList.toggle("active", state.lyricStudio.tapUnit === "line");

  const autoAlignBtn = document.getElementById("capAutoAlignBtn");
  const autoAlignLyricsToSong = async () => {
    const cues = state.lyricStudio.cues;
    if (!cues.length) { el.capsStatusLbl.textContent = "Paste your lyrics first (one line per row)."; return; }
    if (!state.lyricStudio.audioUrl || !state.lyricStudio.songFile) {
      el.capsStatusLbl.textContent = "Click 'Pick Song (MP3/WAV)' first so I can scan the vocals!";
      return;
    }
    el.capsStatusLbl.textContent = "Scanning vocal energy in song (300Hz–3200Hz)...";
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const decoded = await ctx.decodeAudioData(await state.lyricStudio.songFile.arrayBuffer());
      const offCtx = new OfflineAudioContext(1, decoded.length, decoded.sampleRate);
      const src = offCtx.createBufferSource();
      src.buffer = decoded;
      const bp = offCtx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1150;
      bp.Q.value = 0.7;
      src.connect(bp);
      bp.connect(offCtx.destination);
      src.start(0);
      const vocalBuf = await offCtx.startRendering();
      ctx.close?.().catch(() => {});

      const pcm = vocalBuf.getChannelData(0);
      const win = Math.max(256, Math.floor(vocalBuf.sampleRate * 0.04)); // 40ms frames
      const nBins = Math.floor(pcm.length / win);
      const rms = [];
      let peak = 0.0001;
      for (let b = 0; b < nBins; b++) {
        let s = 0;
        const off = b * win;
        for (let i = 0; i < win; i++) { const v = pcm[off + i] || 0; s += v * v; }
        const val = Math.sqrt(s / win);
        rms.push(val);
        if (val > peak) peak = val;
      }
      const thresh = peak * 0.22;
      const activeMask = rms.map((v) => v >= thresh);
      // Merge tiny gaps (< 0.28s) inside a sung phrase
      const minGapBins = Math.round(0.28 / 0.04);
      let gap = 0, inGap = false, gapStart = 0;
      for (let i = 0; i < activeMask.length; i++) {
        if (!activeMask[i]) {
          if (!inGap) { inGap = true; gapStart = i; gap = 1; }
          else gap++;
        } else if (inGap) {
          if (gap < minGapBins && gapStart > 0) {
            for (let k = gapStart; k < i; k++) activeMask[k] = true;
          }
          inGap = false;
        }
      }
      const phrases = [];
      let pStart = -1;
      for (let i = 0; i < activeMask.length; i++) {
        if (activeMask[i] && pStart < 0) pStart = i;
        else if (!activeMask[i] && pStart >= 0) {
          if ((i - pStart) * 0.04 >= 0.45) phrases.push({ start: pStart * 0.04, end: i * 0.04 });
          pStart = -1;
        }
      }
      if (pStart >= 0 && (activeMask.length - pStart) * 0.04 >= 0.45) {
        phrases.push({ start: pStart * 0.04, end: decoded.duration });
      }

      const vocalStart = phrases.length > 0 ? phrases[0].start : 0;
      const vocalEnd = phrases.length > 0 ? phrases[phrases.length - 1].end : decoded.duration;
      const totalSpan = Math.max(cues.length * 0.8, vocalEnd - vocalStart);

      state.lyricStudio.tapHistory.push(JSON.stringify({ cues, cursor: state.lyricStudio.tapCursor }));
      if (phrases.length === cues.length) {
        cues.forEach((c, i) => {
          c.start = Number(phrases[i].start.toFixed(2));
          c.end = Number(Math.max(c.start + 0.35, phrases[i].end).toFixed(2));
        });
      } else {
        // Weight line durations by syllable/character length across the detected vocal window
        const weights = cues.map((c) => Math.max(4, c.text.replace(/\s+/g, "").length));
        const wSum = weights.reduce((a, b) => a + b, 0);
        let cur = vocalStart;
        cues.forEach((c, i) => {
          const d = (weights[i] / wSum) * totalSpan;
          c.start = Number(cur.toFixed(2));
          c.end = Number((cur + Math.max(0.45, d)).toFixed(2));
          cur += d;
        });
      }
      state.lyricStudio.manualEdited = true;
      state.lyricStudio.tapCursor = 0;
      saveLyricsDraft();
      renderCaptionCueList();
      el.capsStatusLbl.textContent = `Auto-aligned ${cues.length} line(s) across vocals (${fmtLyricClock(vocalStart)} -> ${fmtLyricClock(vocalEnd)}). Play to check & nudge with Tap/In/Out!`;
    } catch (err) {
      el.capsStatusLbl.textContent = `Auto-align error: ${err.message}. Use Tap Mode (SPACE) instead.`;
    }
  };
  if (autoAlignBtn) autoAlignBtn.onclick = autoAlignLyricsToSong;

  const doTapEnd = () => {
    const cues = state.lyricStudio.cues;
    if (!cues.length) return;
    const idx = Math.max(0, Math.min(cues.length - 1, state.lyricStudio.tapCursor - 1));
    const now = Number((audio?.currentTime || 0).toFixed(2));
    state.lyricStudio.tapHistory.push(JSON.stringify({ cues, cursor: state.lyricStudio.tapCursor }));
    cues[idx].end = Math.max(cues[idx].start + 0.14, now);
    state.lyricStudio.manualEdited = true;
    el.capsStatusLbl.textContent = `Set End of #${idx + 1} at ${fmtLyricClock(now)}`;
    saveLyricsDraft();
    renderCaptionCueList();
  };

  if (songInp && audio) {
    songInp.onchange = async () => {
      const f = songInp.files?.[0];
      if (!f) return;
      if (state.lyricStudio.audioUrl) try { URL.revokeObjectURL(state.lyricStudio.audioUrl); } catch {}
      const url = URL.createObjectURL(f);
      state.lyricStudio.audioUrl = url;
      state.lyricStudio.songFile = f;
      state.lyricStudio.songName = f.name;
      audio.src = url;
      if (songLbl) songLbl.textContent = f.name;
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const buf = await ctx.decodeAudioData(await f.arrayBuffer());
        state.lyricStudio.duration = buf.duration;
        const data = buf.getChannelData(0);
        const bars = 260;
        const step = Math.max(1, Math.floor(data.length / bars));
        const env = [];
        for (let b = 0; b < bars; b++) {
          let sum = 0;
          const off = b * step;
          for (let i = 0; i < step; i += 4) { const v = data[off + i] || 0; sum += v * v; }
          env.push(Math.sqrt(sum / Math.max(1, step / 4)));
        }
        state.lyricStudio.envelope = env;
        ctx.close?.().catch(() => {});
        drawLyricsWaveform();
      } catch {
        drawLyricsWaveform();
      }
    };
  }

  playBtn.onclick = () => {
    if (!audio || !state.lyricStudio.audioUrl) { el.capsStatusLbl.textContent = "Pick a song (MP3/WAV) first."; return; }
    if (audio.paused) {
      audio.play?.().catch(() => {});
      playBtn.textContent = "Pause";
    } else {
      audio.pause?.();
      playBtn.textContent = "Play";
    }
  };
  if (backBtn && audio) backBtn.onclick = () => { audio.currentTime = Math.max(0, (audio.currentTime || 0) - 2); drawLyricsWaveform(); };
  if (fwdBtn && audio) fwdBtn.onclick = () => { audio.currentTime = Math.min(state.lyricStudio.duration || audio.duration || 999, (audio.currentTime || 0) + 2); drawLyricsWaveform(); };
  if (spdSel && audio) spdSel.onchange = () => { audio.playbackRate = Number(spdSel.value) || 1; };
  if (waveCvs && audio) {
    waveCvs.addEventListener("click", (ev) => {
      const rect = waveCvs.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
      const dur = state.lyricStudio.duration || audio.duration || 10;
      audio.currentTime = frac * dur;
      drawLyricsWaveform();
    });
  }

  if (tapStartBtn) tapStartBtn.onclick = doTapStart;
  if (tapEndBtn) tapEndBtn.onclick = doTapEnd;
  if (tapUndoBtn) {
    tapUndoBtn.onclick = () => {
      const snap = state.lyricStudio.tapHistory.pop();
      if (!snap) return;
      const parsed = JSON.parse(snap);
      state.lyricStudio.cues = parsed.cues;
      if (Array.isArray(parsed.words)) state.lyricStudio.words = parsed.words;
      state.lyricStudio.tapCursor = parsed.cursor;
      if (typeof parsed.wordCursor === "number") state.lyricStudio.wordCursor = parsed.wordCursor;
      saveLyricsDraft();
      renderCaptionCueList();
    };
  }
  if (tapResetBtn) {
    tapResetBtn.onclick = () => {
      state.lyricStudio.tapCursor = 0;
      state.lyricStudio.wordCursor = 0;
      state.lyricStudio.tapHistory = [];
      renderCaptionCuePreview(true);
    };
  }
  if (tapChk) tapChk.onchange = () => renderCaptionCueList();

  window.addEventListener("keydown", (ev) => {
    if (state.view !== "caps" || !tapChk?.checked) return;
    const tag = (ev.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (ev.code === "Space" || ev.key === " ") { ev.preventDefault(); doTapStart(); }
    else if (ev.key === "e" || ev.key === "E") { ev.preventDefault(); doTapEnd(); }
    else if (ev.key === "ArrowLeft" && audio) { ev.preventDefault(); audio.currentTime = Math.max(0, (audio.currentTime || 0) - 2); }
  });

  const shiftAll = (delta) => {
    for (const c of state.lyricStudio.cues) {
      c.start = Math.max(0, Number((c.start + delta).toFixed(2)));
      c.end = Math.max(c.start + 0.14, Number((c.end + delta).toFixed(2)));
    }
    state.lyricStudio.manualEdited = true;
    saveLyricsDraft();
    renderCaptionCueList();
  };
  document.getElementById("capShiftBackBigBtn")?.addEventListener("click", () => shiftAll(-0.25));
  document.getElementById("capShiftBackBtn")?.addEventListener("click", () => shiftAll(-0.05));
  document.getElementById("capShiftFwdBtn")?.addEventListener("click", () => shiftAll(0.05));
  document.getElementById("capShiftFwdBigBtn")?.addEventListener("click", () => shiftAll(0.25));
  document.getElementById("capFitSongBtn")?.addEventListener("click", () => {
    const cues = state.lyricStudio.cues;
    const dur = Math.max(2, state.lyricStudio.duration || audio?.duration || cues.length * 2.2);
    if (!cues.length) return;
    const step = dur / cues.length;
    cues.forEach((c, i) => { c.start = Number((i * step).toFixed(2)); c.end = Number(((i + 1) * step).toFixed(2)); });
    state.lyricStudio.manualEdited = true;
    saveLyricsDraft(); renderCaptionCueList();
  });
  document.getElementById("capCloseGapsBtn")?.addEventListener("click", () => {
    const cues = state.lyricStudio.cues;
    for (let i = 0; i < cues.length - 1; i++) {
      if (cues[i + 1].start > cues[i].start + 0.14) cues[i].end = cues[i + 1].start;
    }
    state.lyricStudio.manualEdited = true;
    saveLyricsDraft(); renderCaptionCueList();
  });
  document.getElementById("capSnapBeatsBtn")?.addEventListener("click", () => {
    const beats = state.beatState?.beats || [];
    if (!beats.length) { el.capsStatusLbl.textContent = "Detect beats in 'Beats & Speed' first."; return; }
    for (const c of state.lyricStudio.cues) {
      let best = c.start, bestD = 999;
      for (const bt of beats) { const d = Math.abs(bt - c.start); if (d < bestD) { bestD = d; best = bt; } }
      const dur = Math.max(0.18, c.end - c.start);
      c.start = Number(best.toFixed(2));
      c.end = Number((best + dur).toFixed(2));
    }
    state.lyricStudio.manualEdited = true;
    saveLyricsDraft(); renderCaptionCueList();
    el.capsStatusLbl.textContent = "Snapped lyric starts to closest detected song beats!";
  });
  document.getElementById("capResyncTextBtn")?.addEventListener("click", () => renderCaptionCuePreview(true));
  document.getElementById("capExportLrcBtn")?.addEventListener("click", () => {
    const lrc = state.lyricStudio.cues.map((c) => {
      const mm = String(Math.floor(c.start / 60)).padStart(2, "0");
      const ss = (c.start % 60).toFixed(2).padStart(5, "0");
      return `[${mm}:${ss}] ${c.text}`;
    }).join("\n");
    downloadTextFile("lyrics_synced.lrc", lrc);
  });
  document.getElementById("capExportSrtBtn")?.addEventListener("click", () => {
    const srt = state.lyricStudio.cues.map((c, i) => `${i + 1}\n${fmtSrtClock(c.start)} --> ${fmtSrtClock(c.end)}\n${c.text}`).join("\n\n");
    downloadTextFile("lyrics_synced.srt", srt);
  });

  const tick = () => {
    const isPlaying = audio && !audio.paused && !audio.ended;
    if (!document.hidden && state.view === "caps" && audio && isPlaying) {
      const t = audio.currentTime || 0;
      const d = state.lyricStudio.duration || audio.duration || 0;
      if (clockLbl) clockLbl.textContent = `${fmtLyricClock(t)} / ${fmtLyricClock(d)}`;
      const cues = state.lyricStudio.cues;
      const activeIdx = cues.findIndex((c) => t >= c.start && t <= c.end);
      if (activeIdx !== state.lyricStudio.activeCueIdx) {
        state.lyricStudio.activeCueIdx = activeIdx;
        if (liveLy) liveLy.textContent = activeIdx >= 0 ? `Playing now: ${cues[activeIdx].text}` : "Playing now: —";
        renderCaptionCueList();
        drawLyricPhonePreview();
      } else {
        drawLyricsWaveform();
      }
      lyricRafId = requestAnimationFrame(tick);
    } else {
      lyricRafId = 0;
    }
  };
  let lyricRafId = 0;
  const startLyricLoop = () => { if (!lyricRafId) lyricRafId = requestAnimationFrame(tick); };
  if (audio) {
    audio.addEventListener("play", startLyricLoop);
    audio.addEventListener("pause", () => { if (lyricRafId) { cancelAnimationFrame(lyricRafId); lyricRafId = 0; } drawLyricsWaveform(); });
    audio.addEventListener("ended", () => { if (lyricRafId) { cancelAnimationFrame(lyricRafId); lyricRafId = 0; } playBtn.textContent = "Play Song"; drawLyricsWaveform(); });
    audio.addEventListener("seeked", () => {
      const t = audio.currentTime || 0;
      const d = state.lyricStudio.duration || audio.duration || 0;
      if (clockLbl) clockLbl.textContent = `${fmtLyricClock(t)} / ${fmtLyricClock(d)}`;
      drawLyricsWaveform();
    });
  }

  // 3-Step Karaoke Wizard Navigation
  const showCapStep = (n) => {
    const step = Math.max(1, Math.min(3, Number(n) || 1));
    for (let i = 1; i <= 3; i++) {
      document.getElementById(`capStep${i}`)?.classList.toggle("hidden", i !== step);
      document.getElementById(`capStepBtn${i}`)?.classList.toggle("active", i === step);
    }
    if (step === 2) {
      updateKaraokeStage();
      drawLyricsWaveform();
    } else if (step === 3) {
      drawLyricPhonePreview();
    }
  };
  document.getElementById("capStepBtn1")?.addEventListener("click", () => showCapStep(1));
  document.getElementById("capStepBtn2")?.addEventListener("click", () => { renderCaptionCuePreview(false); showCapStep(2); });
  document.getElementById("capStepBtn3")?.addEventListener("click", () => { renderCaptionCuePreview(false); showCapStep(3); });
  document.getElementById("capGoStep2Btn")?.addEventListener("click", () => { renderCaptionCuePreview(false); showCapStep(2); });
  document.getElementById("capGoStep3Btn")?.addEventListener("click", () => { showCapStep(3); });
  document.getElementById("capBackStep1Btn")?.addEventListener("click", () => showCapStep(1));
  document.getElementById("capBackStep2Btn")?.addEventListener("click", () => showCapStep(2));

  // Style card tiles synced with select
  document.querySelectorAll(".cap-style-tile").forEach((tile) => {
    tile.addEventListener("click", () => {
      document.querySelectorAll(".cap-style-tile").forEach((t) => t.classList.remove("active"));
      tile.classList.add("active");
      if (el.capStyleSel) el.capStyleSel.value = tile.dataset.style;
      drawLyricPhonePreview();
    });
  });

  // Live preview refresh on look controls
  [
    el.capStyleSel, el.capFontSel, el.capTextCol, el.capAccCol, el.capScaleNum, el.capPosYNum, el.capUpperChk,
    document.getElementById("capFontSel"), document.getElementById("capFontCustom"),
    document.getElementById("capPosXNum"), document.getElementById("capStrokeWNum"),
    document.getElementById("capStrokeCol"), document.getElementById("capBgOpNum"), document.getElementById("capBgCol")
  ].filter(Boolean).forEach((node) => {
    node.addEventListener("input", () => drawLyricPhonePreview());
    node.addEventListener("change", () => drawLyricPhonePreview());
  });

  updateKaraokeStage();
  drawLyricsWaveform();
  drawLyricPhonePreview();
}

async function sendCaptionsToTarget(target) {
  if (target !== "ae" && !state.connected) {
    return alert("Connect EffectCraft first via launch-visual-browser.bat.");
  }
  await runWithActionLock(target === "ae" ? "captions-ae" : "captions", async () => {
    el.capsStatusLbl.textContent = target === "ae" ? "Sending synced lyrics to Adobe After Effects..." : "Spawning synced lyrics...";
    const bk = state.brandKit;
    const fontSelVal = document.getElementById("capFontSel")?.value || "";
    const fontCustomVal = document.getElementById("capFontCustom")?.value?.trim() || "";
    const fontFamily = fontSelVal === "__custom__" ? fontCustomVal : (fontSelVal || (bk.enabled && bk.font ? bk.font : ""));
    const r = await fetch("/api/captions/build", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target,
        text: el.capScriptInput.value,
        cues: getExportCuesForBuild(),
        splitMode: document.getElementById("capSplitSel")?.value || "line",
        wordsPerCue: Number(el.capWordsNum.value) || 2,
        secPerCue: Number(el.capSecNum.value) || 2.2,
        offsetSec: Number(document.getElementById("capOffsetNum")?.value) || 0,
        stylePreset: el.capStyleSel.value,
        animStyle: document.getElementById("capAnimSel")?.value || "Smooth Fade",
        fadeMs: Number(document.getElementById("capFadeMsNum")?.value) || 180,
        fontScale: Number(el.capScaleNum.value) || 100,
        posX: Number(document.getElementById("capPosXNum")?.value) || 50,
        posY: Number(el.capPosYNum.value) || 76,
        strokeWidth: Number(document.getElementById("capStrokeWNum")?.value ?? 4),
        strokeColor: document.getElementById("capStrokeCol")?.value || "#09090B",
        bgOpacity: Number(document.getElementById("capBgOpNum")?.value) || 0,
        bgColor: document.getElementById("capBgCol")?.value || "#09090B",
        dropShadow: document.getElementById("capShadowChk")?.checked !== false,
        insertAt: document.getElementById("capInsertAtSel")?.value || "start",
        textColor: el.capTextCol.value,
        accentColor: el.capAccCol.value,
        fontFamily,
        uppercase: el.capUpperChk.checked
      })
    });
    const d = await r.json();
    if (d.ok && !d.lyricsStudio) {
      el.capsStatusLbl.textContent = "Server is running an old version! Close & relaunch launch-visual-browser.bat so synced timestamps apply.";
      return;
    }
    el.capsStatusLbl.textContent = d.ok ? (d.message || `Created ${d.count} synced lyric layers!`) : (d.error || "Failed.");
    if (d.ok) setStatus(d.message || `Created ${d.count} synced lyric layers.`);
  });
}

el.buildCaptionsBtn.onclick = () => sendCaptionsToTarget("effectcraft");
const buildCaptionsAeBtnEl = document.getElementById("buildCaptionsAeBtn");
if (buildCaptionsAeBtnEl) buildCaptionsAeBtnEl.onclick = () => sendCaptionsToTarget("ae");
el.clearPinnedBtn.onclick = () => {
  state.pinnedMedia = null;
  updatePinnedUi();
};

document.querySelectorAll(".media-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".media-tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.mediaSource = btn.dataset.source;
    if (state.mediaSource === "images" || state.mediaSource === "videos") {
      searchRemoteMedia();
    } else {
      loadLocalMedia();
    }
  });
});

el.mediaSearchBtn.onclick = () => {
  if (state.mediaSource === "starter" || state.mediaSource === "textures" || state.mediaSource === "folder") {
    state.mediaSource = "images";
    document.querySelectorAll(".media-tab").forEach((b) => b.classList.toggle("active", b.dataset.source === "images"));
  }
  searchRemoteMedia();
};
el.mediaSearchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") el.mediaSearchBtn.click();
});

el.addFolderBtn.onclick = async () => {
  const folderPath = el.folderPathInput.value.trim();
  if (!folderPath) return;
  const r = await fetch("/api/media/local-folder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folderPath })
  });
  const d = await r.json();
  if (!d.ok) return alert(d.error || "Invalid folder");
  state.localMedia = d.items || [];
  state.userFolders = d.userFolders || [];
  saveMoodboardFolders(state.userFolders);
  renderMoodboardBookmarks();
  renderMediaGrid();
  setStatus(`Loaded ${state.localMedia.filter((m) => m.group === "local").length} file(s) from Local Moodboard.`);
};

const rescanMbBtn = document.getElementById("rescanMoodboardBtn");
if (rescanMbBtn) rescanMbBtn.onclick = () => loadLocalMedia();
const fillMbSlotsBtn = document.getElementById("fillMoodboardSlotsBtn");
if (fillMbSlotsBtn) fillMbSlotsBtn.onclick = () => fillAllTemplateSlotsFromMoodboard();

el.dropSampleBtn.onclick = async () => {
  const list = state.localMedia.length ? state.localMedia : (await fetch("/api/media/local").then((r) => r.json())).items || [];
  const sample = state.pinnedMedia || list.find((m) => m.id === "01_neon_tokyo") || list[0];
  if (!sample) return setStatus("No starter sample media found.", true);
  await handleMediaAction(sample, true);
};

el.searchInput.addEventListener("input", () => {
  state.query = el.searchInput.value;
  renderGrid();
});

el.splitRange.addEventListener("input", () => setSplit(Number(el.splitRange.value)));

let draggingSplit = false;
el.splitBox.addEventListener("mousedown", (e) => { draggingSplit = true; updateMouseSplit(e); });
window.addEventListener("mousemove", (e) => { if (draggingSplit) updateMouseSplit(e); });
window.addEventListener("mouseup", () => { draggingSplit = false; });
window.addEventListener("blur", () => { draggingSplit = false; });
function updateMouseSplit(e) {
  const rect = el.splitBox.getBoundingClientRect();
  const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
  setSplit(pct);
}

el.resetCustomBtn.onclick = () => {
  if (!state.selected) return;
  delete state.overridesById[state.selected.id];
  delete state.touchedById[state.selected.id];
  renderCustomForm(state.selected);
  setStatus(`Reset "${state.selected.name}" back to defaults.`);
};

el.livePreviewBtn.onclick = previewLiveSelected;
el.applyBtn.onclick = applySelected;
const applyAeBtnEl = document.getElementById("applyAeBtn");
if (applyAeBtnEl) applyAeBtnEl.onclick = applySelectedToAfterEffects;

el.undoBtn.onclick = async () => {
  try {
    const r = await fetch("/api/undo", { method: "POST" });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error || "Undo failed");
    setStatus("Undid last action in EffectCraft.");
    pollStatus();
  } catch (err) {
    setStatus(err.message, true);
  }
};

el.loadPluginsBtn.onclick = async () => {
  try {
    const r = await fetch("/api/load-plugins", { method: "POST" });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error || d.message || "Load failed");
    setStatus(d.message || `Loaded ${d.loadedCount ?? 0} WASM plug-in(s) into EffectCraft.`);
  } catch (err) {
    setStatus(err.message, true);
  }
};

// === 3D Camera Multi-View, Tracker & Roto Assistant Wiring ===
const crStatus = (msg, err = false) => {
  const b = document.getElementById("camRotoStatus");
  if (!b) return;
  b.textContent = msg;
  b.style.color = err ? "#f87171" : "#93a0b8";
};

async function refreshRotoState() {
  if (!state.connected) return crStatus("Start EffectCraft via launch-visual-browser.bat (--control 9877) first.", true);
  crStatus("Grabbing active composition frame & checking AI Roto models...");
  const d = await fetch("/api/roto/state").then((r) => r.json());
  const img = document.getElementById("rotoFrameImg");
  if (d.framePng) img.src = `data:image/png;base64,${d.framePng}`;
  const sam = (d.models || []).find((m) => m.id === "mobilesam");
  const lbl = document.getElementById("rotoModelLbl");
  const samBtn = document.getElementById("rotoInstallSamBtn");
  if (sam && sam.installed) {
    lbl.textContent = "Cutout Engine: MobileSAM Ready";
    samBtn.classList.add("hidden");
  } else {
    lbl.textContent = "Cutout Engine: Classic Graph-Cut (MobileSAM optional)";
    samBtn.classList.remove("hidden");
  }
  crStatus(d.framePng ? "Frame captured — click anywhere on the photo to set Target Crosshair." : "Open a composition with a layer to capture frame.");
}

async function callCamView(mode) {
  if (!state.connected) return crStatus("Connect EffectCraft first.", true);
  await runWithActionLock("camView", async () => {
    const r = await fetch("/api/camera/view", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
    const d = await r.json();
    crStatus(d.ok ? d.message : (d.error || "View switch failed."), !d.ok);
  });
}

async function nudgeCam(op, val) {
  if (!state.connected) return crStatus("Connect EffectCraft first.", true);
  await runWithActionLock("camNudge", async () => {
    const r = await fetch("/api/camera/nudge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, val }) });
    const d = await r.json();
    crStatus(d.ok ? d.message : (d.error || "Camera nudge failed."), !d.ok);
  });
}

async function runTrackAction(action, extra = {}) {
  if (!state.connected) return crStatus("Connect EffectCraft first.", true);
  await runWithActionLock("track", async () => {
    const r = await fetch("/api/track/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const d = await r.json();
    crStatus(d.ok ? d.message : (d.error || "Tracking action failed."), !d.ok);
  });
}

async function runRotoAction(action) {
  if (!state.connected) return crStatus("Connect EffectCraft first.", true);
  await runWithActionLock("roto", async () => {
    crStatus(`Running step: ${action}...`);
    const payload = {
      action,
      seedX: state.rotoSeedX,
      seedY: state.rotoSeedY,
      maskShape: document.getElementById("rmShapeSel")?.value || "Soft Oval Portrait",
      wPct: Number(document.getElementById("rmWidthNum")?.value || 64),
      hPct: Number(document.getElementById("rmHeightNum")?.value || 64),
      featherPx: Number(document.getElementById("rmFeatherNum")?.value || 28),
      expandPx: Number(document.getElementById("rmExpandNum")?.value || 0),
      invertMask: Boolean(document.getElementById("rmInvertChk")?.checked)
    };
    const r = await fetch("/api/roto/assist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const d = await r.json();
    if (d.framePng) document.getElementById("rotoFrameImg").src = `data:image/png;base64,${d.framePng}`;
    crStatus(d.ok ? d.message : (d.error || "Action failed."), !d.ok);
  });
}

el.viewCamRotoBtn.onclick = () => switchView("camroto");
document.getElementById("mv1Btn").onclick = () => callCamView("layout1");
document.getElementById("mv2Btn").onclick = () => callCamView("layout2");
document.getElementById("mv4Btn").onclick = () => callCamView("layout4");
document.getElementById("mvLookSelBtn").onclick = () => callCamView("lookSelected");
document.getElementById("mvAlphaBtn").onclick = () => callCamView("alpha");
document.getElementById("mvRgbBtn").onclick = () => callCamView("rgb");

document.getElementById("buildCamRigBtn").onclick = () => runWithActionLock("camRig", async () => {
  if (!state.connected) return crStatus("Connect EffectCraft first.", true);
  const apVal = Number(document.getElementById("crApNum").value || 0);
  const vars = {
    moveStyle: document.getElementById("crMoveSel").value,
    lensMm: document.getElementById("crLensSel").value,
    orbitYaw: Number(document.getElementById("crYawNum").value || 24),
    orbitPitch: Number(document.getElementById("crPitchNum").value || -8),
    dollyZ: Number(document.getElementById("crDollyNum").value || 220),
    moveDur: Number(document.getElementById("crDurNum").value || 1.8),
    aperturePx: apVal,
    enableDof: apVal > 0,
    makeLayers3D: document.getElementById("crAuto3DChk").checked,
    viewLayout: "Keep Current"
  };
  const r = await fetch("/api/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "cam_smooth_orbit_rig", vars }) });
  const d = await r.json();
  crStatus(d.ok ? d.message : (d.error || "Failed to build camera rig."), !d.ok);
  pollStatus(true);
});

document.getElementById("camYawLeftBtn").onclick = () => nudgeCam("yaw", -8);
document.getElementById("camYawRightBtn").onclick = () => nudgeCam("yaw", 8);
document.getElementById("camTiltUpBtn").onclick = () => nudgeCam("pitch", 6);
document.getElementById("camTiltDownBtn").onclick = () => nudgeCam("pitch", -6);
document.getElementById("camDollyInBtn").onclick = () => nudgeCam("dolly", 80);
document.getElementById("camDollyOutBtn").onclick = () => nudgeCam("dolly", -80);

document.getElementById("trCamRunBtn").onclick = () => runTrackAction("cameraTrack", { solveMethod: document.getElementById("trSolveSel").value });
document.getElementById("trCamNullBtn").onclick = () => runTrackAction("createFromSolve", { kind: "null" });
document.getElementById("trCamTextBtn").onclick = () => runTrackAction("createFromSolve", { kind: "text" });
document.getElementById("trStabBtn").onclick = () => runTrackAction("stabilize");

document.getElementById("rotoGrabBtn").onclick = refreshRotoState;
document.getElementById("rotoInstallSamBtn").onclick = async () => {
  if (!state.connected) return crStatus("Connect EffectCraft first.", true);
  crStatus("Starting official MobileSAM (Apache-2.0, ~41MB) download via EffectCraft...");
  const r = await fetch("/api/roto/download-sam", { method: "POST" });
  const d = await r.json();
  crStatus(d.ok ? d.message : (d.error || "Download failed."), !d.ok);
};

document.getElementById("rotoCanvasWrap").addEventListener("click", (e) => {
  const wrap = document.getElementById("rotoCanvasWrap");
  const img = document.getElementById("rotoFrameImg");
  const rect = (img && img.naturalWidth > 0) ? img.getBoundingClientRect() : wrap.getBoundingClientRect();
  const px = Math.max(5, Math.min(95, Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)));
  const py = Math.max(5, Math.min(95, Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)));
  state.rotoSeedX = px;
  state.rotoSeedY = py;
  const wrapRect = wrap.getBoundingClientRect();
  const relLeft = ((e.clientX - wrapRect.left) / Math.max(1, wrapRect.width)) * 100;
  const relTop = ((e.clientY - wrapRect.top) / Math.max(1, wrapRect.height)) * 100;
  document.getElementById("rotoReticle").style.left = `${relLeft}%`;
  document.getElementById("rotoReticle").style.top = `${relTop}%`;
  document.getElementById("rotoCoordBadge").textContent = `Target: X ${px}% · Y ${py}%`;
  crStatus(`Aimed Crosshair at X ${px}%, Y ${py}% — click Isolate Subject or Add Mask Shape!`);
});

document.getElementById("rotoAiBtn").onclick = () => runRotoAction("aiIsolate");
document.getElementById("rotoPropBtn").onclick = () => runRotoAction("propagate");
document.getElementById("rotoFreezeBtn").onclick = () => runRotoAction("freeze");
document.getElementById("rmAddBtn").onclick = () => runRotoAction("smartMask");
document.getElementById("rmTrackBtn").onclick = () => runRotoAction("trackMask");
document.getElementById("rmInvertBtn").onclick = () => runRotoAction("invertMask");
document.getElementById("rmClearBtn").onclick = () => runRotoAction("clearMasks");

// === Guided Studio Workflows: Brand Kit, Auto-SFX, Recipes, Timing, Tools & Export ===
function loadBrandAndAudioPrefs() {
  try {
    const rawBk = localStorage.getItem("ecStudio.brandKit");
    if (rawBk) Object.assign(state.brandKit, JSON.parse(rawBk));
  } catch {}
  try {
    const rawSfx = localStorage.getItem("ecStudio.autoSfx");
    if (rawSfx) Object.assign(state.autoSfx, JSON.parse(rawSfx));
  } catch {}
  try {
    const rawFav = localStorage.getItem(FAV_STORAGE_KEY);
    if (rawFav) {
      const arr = JSON.parse(rawFav);
      if (Array.isArray(arr)) state.favorites = arr.filter((x) => typeof x === "string");
    }
  } catch {}
  try {
    const rawRec = localStorage.getItem(RECENT_STORAGE_KEY);
    if (rawRec) {
      const arr = JSON.parse(rawRec);
      if (Array.isArray(arr)) state.recentIds = arr.filter((x) => typeof x === "string").slice(0, MAX_RECENT_ITEMS);
    }
  } catch {}
  syncBrandKitUi();
  syncAutoSfxUi();
  try {
    const savedTier = localStorage.getItem("ec_studio_tier_v1");
    if (savedTier) setExperienceTier(savedTier);
    else setExperienceTier("simple");
  } catch {
    setExperienceTier("simple");
  }
}

function saveBrandKitPrefs() {
  try { localStorage.setItem("ecStudio.brandKit", JSON.stringify(state.brandKit)); } catch {}
}

function saveAutoSfxPrefs() {
  try { localStorage.setItem("ecStudio.autoSfx", JSON.stringify(state.autoSfx)); } catch {}
}

function syncBrandKitUi() {
  const fontSel = document.getElementById("brandFontSel");
  const fontCus = document.getElementById("brandFontCustom");
  const pCol = document.getElementById("brandPrimaryCol");
  const pHex = document.getElementById("brandPrimaryHex");
  const aCol = document.getElementById("brandAccentCol");
  const aHex = document.getElementById("brandAccentHex");
  const chk = document.getElementById("brandApplyChk");
  if (!fontSel) return;

  const opts = Array.from(fontSel.options).map((o) => o.value);
  if (opts.includes(state.brandKit.font)) {
    fontSel.value = state.brandKit.font;
    fontCus.classList.add("hidden");
  } else {
    fontSel.value = "__custom__";
    fontCus.classList.remove("hidden");
    fontCus.value = state.brandKit.font || "";
  }
  pCol.value = state.brandKit.primaryColor || "#F8FAFC";
  pHex.textContent = pCol.value.toUpperCase();
  aCol.value = state.brandKit.accentColor || "#38BDF8";
  aHex.textContent = aCol.value.toUpperCase();
  chk.checked = Boolean(state.brandKit.enabled);
  if (el.brandKitToggleBtn) {
    el.brandKitToggleBtn.style.borderColor = state.brandKit.enabled ? "#38bdf8" : "";
  }
}

function syncAutoSfxUi() {
  if (el.autoSfxBtn) {
    el.autoSfxBtn.textContent = state.autoSfx.enabled ? "Auto Sound: ON" : "Auto Sound: OFF";
    el.autoSfxBtn.className = state.autoSfx.enabled ? "btn primary-outline" : "btn secondary";
  }
  const rng = document.getElementById("autoSfxGainRange");
  const lbl = document.getElementById("autoSfxGainLbl");
  if (rng && lbl) {
    rng.value = String(state.autoSfx.gainDb ?? -6);
    lbl.textContent = `${rng.value} dB`;
  }
}

function wireBrandKitAndToolbar() {
  const bkBar = document.getElementById("brandKitBar");
  const stBar = document.getElementById("studioToolsBar");
  if (el.brandKitToggleBtn && bkBar) {
    el.brandKitToggleBtn.onclick = () => bkBar.classList.toggle("hidden");
  }
  if (el.toolsToggleBtn && stBar) {
    el.toolsToggleBtn.onclick = () => stBar.classList.toggle("hidden");
  }
  if (el.autoSfxBtn) {
    el.autoSfxBtn.onclick = () => {
      state.autoSfx.enabled = !state.autoSfx.enabled;
      saveAutoSfxPrefs();
      syncAutoSfxUi();
      setStatus(`Auto-Drop Matched SFX turned ${state.autoSfx.enabled ? "ON" : "OFF"}.`);
    };
  }
  const sfxRng = document.getElementById("autoSfxGainRange");
  if (sfxRng) {
    sfxRng.oninput = () => {
      state.autoSfx.gainDb = Number(sfxRng.value) || -6;
      saveAutoSfxPrefs();
      syncAutoSfxUi();
    };
  }

  const fontSel = document.getElementById("brandFontSel");
  const fontCus = document.getElementById("brandFontCustom");
  const pCol = document.getElementById("brandPrimaryCol");
  const aCol = document.getElementById("brandAccentCol");
  const chk = document.getElementById("brandApplyChk");
  const rst = document.getElementById("brandResetBtn");

  if (fontSel) {
    fontSel.onchange = () => {
      if (fontSel.value === "__custom__") {
        fontCus.classList.remove("hidden");
        fontCus.focus();
      } else {
        fontCus.classList.add("hidden");
        state.brandKit.font = fontSel.value;
        saveBrandKitPrefs();
      }
    };
  }
  if (fontCus) {
    fontCus.oninput = () => {
      state.brandKit.font = fontCus.value.trim() || "Inter";
      saveBrandKitPrefs();
    };
  }
  if (pCol) {
    pCol.oninput = () => {
      state.brandKit.primaryColor = pCol.value.toUpperCase();
      document.getElementById("brandPrimaryHex").textContent = state.brandKit.primaryColor;
      saveBrandKitPrefs();
      if (state.selected && state.brandKit.enabled) renderCustomForm(state.selected);
    };
  }
  if (aCol) {
    aCol.oninput = () => {
      state.brandKit.accentColor = aCol.value.toUpperCase();
      document.getElementById("brandAccentHex").textContent = state.brandKit.accentColor;
      saveBrandKitPrefs();
      if (state.selected && state.brandKit.enabled) renderCustomForm(state.selected);
    };
  }
  if (chk) {
    chk.onchange = () => {
      state.brandKit.enabled = chk.checked;
      saveBrandKitPrefs();
      syncBrandKitUi();
      if (state.selected) renderCustomForm(state.selected);
      setStatus(`Brand Kit auto-styling ${state.brandKit.enabled ? "enabled" : "disabled"}.`);
    };
  }
  if (rst) {
    rst.onclick = () => {
      state.brandKit = { font: "Inter", primaryColor: "#F8FAFC", accentColor: "#38BDF8", enabled: false };
      saveBrandKitPrefs();
      syncBrandKitUi();
      if (state.selected) renderCustomForm(state.selected);
      setStatus("Reset Project Brand Kit.");
    };
  }
}

// === Edit Recipes & Starter Sandboxes ===
function renderRecipesView() {
  const sbGrid = document.getElementById("sandboxGrid");
  const rcGrid = document.getElementById("recipesGrid");
  if (!sbGrid || !rcGrid) return;

  const itemById = new Map(state.items.map((x) => [x.id, x]));
  const sfxByFile = new Map(state.sfxItems.map((s) => [s.file, s]));

  sbGrid.innerHTML = "";
  for (const sb of state.recipesData.sandboxes || []) {
    const card = document.createElement("div");
    card.className = "sandbox-card";
    card.innerHTML = `
      <div class="recipe-top">
        <h3>${sb.name}</h3>
        <span class="role-pill">${sb.aspect} · ${sb.durationSec}s</span>
      </div>
      <p class="insp-desc">${sb.description}</p>
      <div class="sfx-meta">Footage: ${(sb.assets || []).join(", ")}<br>SFX: ${(sb.sfx || []).join(", ")}</div>
    `;
    const btn = document.createElement("button");
    btn.className = "btn primary";
    btn.textContent = "Launch 10s Sandbox in EffectCraft";
    btn.onclick = () => {
      if (!state.connected) return setStatus("Connect EffectCraft via launch-visual-browser.bat first.", true);
      runWithActionLock("sandbox", async () => {
        setStatus(`Building ${sb.name} Sandbox...`);
        const r = await fetch("/api/sandbox/launch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: sb.id })
        });
        const d = await r.json();
        setStatus(d.ok ? d.message : (d.error || "Sandbox launch failed."), !d.ok);
        if (d.ok) pollStatus(true);
      });
    };
    card.appendChild(btn);
    sbGrid.appendChild(card);
  }

  rcGrid.innerHTML = "";
  for (const rc of state.recipesData.recipes || []) {
    const card = document.createElement("div");
    card.className = "recipe-card";
    const bk = rc.brandKit || {};
    const top = document.createElement("div");
    top.className = "recipe-top";
    top.innerHTML = `
      <div>
        <h3>${rc.name}</h3>
        <span class="pill" style="margin-top:4px;">${rc.vibe}</span>
      </div>
      <div class="recipe-swatches" title="Suggested Recipe Palette">
        <span class="swatch-dot" style="background:${bk.primaryColor || "#FFFFFF"}"></span>
        <span class="swatch-dot" style="background:${bk.accentColor || "#38BDF8"}"></span>
        <span>${bk.font || "Inter"}</span>
      </div>
    `;
    card.appendChild(top);

    const desc = document.createElement("p");
    desc.className = "insp-desc";
    desc.textContent = rc.description;
    card.appendChild(desc);

    const bkBtn = document.createElement("button");
    bkBtn.className = "btn primary-outline";
    bkBtn.textContent = "Load Recipe Brand Kit";
    bkBtn.onclick = () => {
      state.brandKit = {
        font: bk.font || "Inter",
        primaryColor: (bk.primaryColor || "#F8FAFC").toUpperCase(),
        accentColor: (bk.accentColor || "#38BDF8").toUpperCase(),
        enabled: true
      };
      saveBrandKitPrefs();
      syncBrandKitUi();
      const bkBar = document.getElementById("brandKitBar");
      if (bkBar) bkBar.classList.remove("hidden");
      setStatus(`Loaded '${rc.name}' Brand Kit (${state.brandKit.font}, ${state.brandKit.primaryColor} / ${state.brandKit.accentColor}).`);
    };
    card.appendChild(bkBtn);

    for (const step of rc.steps || []) {
      const box = document.createElement("div");
      box.className = "recipe-step-box";
      const lbl = document.createElement("div");
      lbl.className = "recipe-step-lbl";
      lbl.textContent = step.title;
      box.appendChild(lbl);

      const chips = document.createElement("div");
      chips.className = "recipe-chips";
      for (const pid of step.presets || []) {
        const it = itemById.get(pid);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "recipe-chip";
        b.textContent = it ? it.name : pid;
        b.title = it ? `Inspect & apply "${it.name}"` : pid;
        b.onclick = () => {
          if (!it) return;
          state.category = "All";
          state.query = "";
          el.searchInput.value = "";
          renderTabs();
          renderGrid();
          switchView("presets");
          selectItem(it);
        };
        chips.appendChild(b);
      }
      for (const sf of step.sfxFiles || []) {
        const sObj = sfxByFile.get(sf);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "recipe-chip sfx";
        b.textContent = sObj ? `SFX: ${sObj.name}` : sf;
        b.title = "Click to open in SoundKit or drop into comp";
        b.onclick = () => {
          if (!state.connected) {
            switchView("sfx");
            return;
          }
          runWithActionLock("recipeSfx", async () => {
            const pathArg = sObj?.localPath || `E:/after effects plugins/assets/sfx/${sf}`;
            const r = await fetch("/api/sfx/insert", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ localPath: pathArg, name: sObj?.name || sf, gainDb: state.autoSfx.gainDb ?? -6, offsetSec: 0 })
            });
            const d = await r.json();
            setStatus(d.ok ? (d.message || `Inserted ${sf}`) : (d.error || "SFX failed"), !d.ok);
          });
        };
        chips.appendChild(b);
      }
      box.appendChild(chips);
      card.appendChild(box);
    }
    rcGrid.appendChild(card);
  }
}

// === Timing & Rhythm: Web Audio Beat Detector, Visual Motion Feel, Retime ===
const rhythmStatus = (msg, err = false) => {
  const b = document.getElementById("rhythmStatus");
  if (b) {
    b.textContent = msg;
    b.style.color = err ? "#f87171" : "#93a0b8";
  }
  setStatus(msg, err);
};

async function decodeAndDetectBeats(file) {
  const lbl = document.getElementById("beatFileLbl");
  if (lbl) lbl.textContent = `Decoding ${file.name}...`;
  const buf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const decoded = await ctx.decodeAudioData(buf.slice(0));
  const ch0 = decoded.getChannelData(0);
  const sr = decoded.sampleRate || 44100;
  const hop = Math.max(256, Math.round(sr * 0.02)); // 20ms frames -> 50 Hz envelope
  const frameCount = Math.floor(ch0.length / hop);
  const env = new Float32Array(frameCount);
  let lp = 0;

  for (let fi = 0; fi < frameCount; fi++) {
    const start = fi * hop;
    let sumSq = 0;
    for (let k = 0; k < hop; k++) {
      lp = lp * 0.84 + ch0[start + k] * 0.16;
      sumSq += lp * lp;
    }
    env[fi] = Math.sqrt(sumSq / hop);
  }

  state.beatState.file = file;
  state.beatState.fileName = file.name;
  state.beatState.uploadedPath = "";
  state.beatState.duration = decoded.duration;
  state.beatState.envelope = env;

  recomputeBeatsFromEnvelope();
  try { await ctx.close(); } catch {}
}

function recomputeBeatsFromEnvelope() {
  const env = state.beatState.envelope;
  const dur = state.beatState.duration;
  if (!env || env.length < 10) return;

  const sens = document.getElementById("beatSensSel")?.value || "balanced";
  const dropOnly = Boolean(document.getElementById("beatDropChk")?.checked);
  const fpsEnv = env.length / Math.max(0.1, dur);
  const winHalf = Math.round(fpsEnv * 0.35);
  const multBase = sens === "high" ? 1.28 : (sens === "low" ? 1.88 : 1.52);
  const mult = dropOnly ? multBase * 1.32 : multBase;
  const minGapFrames = Math.round(fpsEnv * (dropOnly ? 0.42 : 0.24));

  const flux = new Float32Array(env.length);
  for (let i = 1; i < env.length; i++) flux[i] = Math.max(0, env[i] - env[i - 1] * 0.85);

  const beats = [];
  let lastBeat = -999;
  for (let i = 2; i < flux.length - 2; i++) {
    if (i - lastBeat < minGapFrames) continue;
    let sum = 0, cnt = 0;
    const s0 = Math.max(0, i - winHalf), s1 = Math.min(flux.length - 1, i + winHalf);
    for (let j = s0; j <= s1; j++) { sum += flux[j]; cnt++; }
    const avg = sum / Math.max(1, cnt);
    if (flux[i] > avg * mult && flux[i] > 0.008 && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1]) {
      beats.push(Number((i / fpsEnv).toFixed(3)));
      lastBeat = i;
    }
  }

  // Estimate BPM from inter-beat intervals
  let bpm = 0;
  if (beats.length >= 4) {
    const bpms = [];
    for (let i = 1; i < beats.length; i++) {
      let b = 60 / Math.max(0.1, beats[i] - beats[i - 1]);
      while (b < 72) b *= 2;
      while (b > 176) b /= 2;
      bpms.push(b);
    }
    bpms.sort((a, b) => a - b);
    bpm = Math.round(bpms[Math.floor(bpms.length / 2)]);
  }

  state.beatState.beats = beats;
  state.beatState.bpm = bpm;
  document.getElementById("beatBpmBadge").textContent = bpm ? `BPM: ~${bpm}` : "BPM: —";
  document.getElementById("beatCountBadge").textContent = `${beats.length} beat(s) detected`;
  document.getElementById("beatFileLbl").textContent = `${state.beatState.fileName} (${dur.toFixed(1)}s)`;
  drawBeatWaveform();
}

function drawBeatWaveform() {
  const cvs = document.getElementById("beatWaveCanvas");
  if (!cvs) return;
  const g = cvs.getContext("2d");
  const w = cvs.width, h = cvs.height;
  g.fillStyle = "#07090f";
  g.fillRect(0, 0, w, h);

  const env = state.beatState.envelope;
  if (!env || env.length === 0) {
    g.fillStyle = "#64748b";
    g.font = "12px Inter, sans-serif";
    g.fillText("Load an MP3 / WAV / M4A track above to inspect waveform and detected beat markers.", 18, h * 0.52);
    return;
  }

  let peakMax = 1e-4;
  for (let i = 0; i < env.length; i++) if (env[i] > peakMax) peakMax = env[i];

  g.fillStyle = "#1e3a5f";
  const mid = h * 0.5;
  for (let x = 0; x < w; x++) {
    const idx = Math.floor((x / w) * env.length);
    const amp = Math.min(1, env[idx] / peakMax) * (h * 0.42);
    g.fillRect(x, mid - amp, 1, Math.max(2, amp * 2));
  }

  g.strokeStyle = "#22c55e";
  g.lineWidth = 1.5;
  const dur = Math.max(0.1, state.beatState.duration);
  for (const bt of state.beatState.beats) {
    const x = Math.round((bt / dur) * w);
    g.beginPath();
    g.moveTo(x, 4);
    g.lineTo(x, h - 4);
    g.stroke();
  }
}

function renderFeelCards() {
  const grid = document.getElementById("feelGrid");
  if (!grid || grid.childElementCount > 0) return;
  const feels = [
    { id: "apple_smooth", name: "Apple Smooth", desc: "Gentle start, silky long settle (85% / 33%)", anim: "feelApple 1.25s cubic-bezier(0.22, 1, 0.36, 1) infinite" },
    { id: "snappy_whip", name: "Snappy Whip", desc: "Explosive launch, crisp brake (92% / 15%)", anim: "feelWhip 1.1s cubic-bezier(0.08, 0.92, 0.18, 1) infinite" },
    { id: "heavy_slam", name: "Heavy Slam", desc: "Fast acceleration into impact (15% / 90%)", anim: "feelSlam 1.15s cubic-bezier(0.85, 0.04, 0.96, 0.85) infinite" },
    { id: "rubber_bounce", name: "Rubber Bounce", desc: "Elastic overshoot expression on selected keys", anim: "feelBounce 1.25s linear infinite" },
    { id: "smooth_glide", name: "Smooth Glide", desc: "Symmetrical cinema ease (65% / 65%)", anim: "feelGlide 1.3s ease-in-out infinite" }
  ];
  for (const f of feels) {
    const c = document.createElement("div");
    c.className = "feel-card";
    c.style.setProperty("--feel-anim", f.anim);
    c.innerHTML = `
      <div class="feel-title">${f.name}</div>
      <div class="feel-desc">${f.desc}</div>
      <div class="feel-track"><div class="feel-dot"></div></div>
    `;
    c.onclick = () => {
      if (!state.connected) return rhythmStatus("Connect EffectCraft first via launch-visual-browser.bat.", true);
      runWithActionLock("feel", async () => {
        const r = await fetch("/api/rhythm/apply-feel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ feel: f.id })
        });
        const d = await r.json();
        rhythmStatus(d.ok ? d.message : (d.error || "Failed."), !d.ok);
      });
    };
    grid.appendChild(c);
  }
}

function wireRhythmTab() {
  const fileInp = document.getElementById("beatAudioFile");
  const sensSel = document.getElementById("beatSensSel");
  const dropChk = document.getElementById("beatDropChk");
  const reBtn = document.getElementById("beatReanalyzeBtn");
  const pushBtn = document.getElementById("beatPushBtn");
  const alignBtn = document.getElementById("snapAlignBtn");
  const pulseBtn = document.getElementById("snapPulseBtn");
  const retBtn = document.getElementById("retimeApplyBtn");

  if (fileInp) {
    fileInp.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (f) await decodeAndDetectBeats(f);
    };
  }
  if (sensSel) sensSel.onchange = recomputeBeatsFromEnvelope;
  if (dropChk) dropChk.onchange = recomputeBeatsFromEnvelope;
  if (reBtn) reBtn.onclick = recomputeBeatsFromEnvelope;

  if (pushBtn) {
    pushBtn.onclick = () => {
      if (!state.connected) return rhythmStatus("Connect EffectCraft first.", true);
      if (!state.beatState.beats.length) return rhythmStatus("Detect beats from a track first.", true);
      runWithActionLock("pushBeats", async () => {
        let audioPath = state.beatState.uploadedPath || "";
        const wantImport = Boolean(document.getElementById("beatImportChk")?.checked);
        if (wantImport && !audioPath && state.beatState.file) {
          rhythmStatus("Uploading audio track to EffectCraft SoundKit cache...");
          const b64 = await new Promise((resolve, reject) => {
            const rd = new FileReader();
            rd.onload = () => resolve(rd.result);
            rd.onerror = () => reject(new Error("Audio read failed."));
            rd.readAsDataURL(state.beatState.file);
          });
          const upRes = await fetch("/api/rhythm/upload-track", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fileName: state.beatState.fileName, base64: b64 })
          }).then((x) => x.json());
          if (!upRes.ok) return rhythmStatus(upRes.error || "Track upload failed", true);
          audioPath = upRes.localPath;
          state.beatState.uploadedPath = audioPath;
        }
        const r = await fetch("/api/rhythm/apply-markers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ beats: state.beatState.beats, clearExisting: true, audioPath: wantImport ? audioPath : "" })
        });
        const d = await r.json();
        rhythmStatus(d.ok ? d.message : (d.error || "Marker push failed."), !d.ok);
        if (d.ok) pollStatus(true);
      });
    };
  }

  const runSnap = (mode) => {
    if (!state.connected) return rhythmStatus("Connect EffectCraft first.", true);
    runWithActionLock("snap", async () => {
      const r = await fetch("/api/rhythm/snap-beats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode })
      });
      const d = await r.json();
      rhythmStatus(d.ok ? d.message : (d.error || "Snap failed."), !d.ok);
    });
  };
  if (alignBtn) alignBtn.onclick = () => runSnap("align");
  if (pulseBtn) pulseBtn.onclick = () => runSnap("pulse");

  const runRetime = (sec) => {
    if (!state.connected) return rhythmStatus("Connect EffectCraft first.", true);
    runWithActionLock("retime", async () => {
      const r = await fetch("/api/rhythm/retime", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationSec: sec })
      });
      const d = await r.json();
      rhythmStatus(d.ok ? d.message : (d.error || "Retime failed."), !d.ok);
    });
  };
  document.querySelectorAll(".retime-quick").forEach((b) => {
    b.onclick = () => {
      const dur = Number(b.dataset.dur || 3.0);
      const inp = document.getElementById("retimeCustomNum");
      if (inp) inp.value = String(dur);
      runRetime(dur);
    };
  });
  if (retBtn) retBtn.onclick = () => runRetime(Number(document.getElementById("retimeCustomNum")?.value || 3.0));
  wireBezierEditor();
}

// === Phase 3: Spotlight Launcher (Ctrl+Space), Interactive Bezier Editor & SVG Importer ===
const CUSTOM_BEZIERS_KEY = "ec_custom_beziers_v1";
const BEZIER_PRESETS = [
  { id: "apple", name: "Apple Smooth", x1: 0.22, y1: 1.0, x2: 0.36, y2: 1.0 },
  { id: "whip", name: "Snappy Whip", x1: 0.08, y1: 0.92, x2: 0.18, y2: 1.0 },
  { id: "slam", name: "Heavy Slam", x1: 0.85, y1: 0.04, x2: 0.96, y2: 0.85 },
  { id: "linear", name: "Linear Flow", x1: 0.25, y1: 0.25, x2: 0.75, y2: 0.75 },
  { id: "expo", name: "Expo Out", x1: 0.16, y1: 1.0, x2: 0.30, y2: 1.0 },
  { id: "expo_io", name: "Expo In-Out", x1: 0.87, y1: 0.0, x2: 0.13, y2: 1.0 },
  { id: "quart", name: "Quart In-Out", x1: 0.76, y1: 0.0, x2: 0.24, y2: 1.0 },
  { id: "quint_out", name: "Quint Out", x1: 0.22, y1: 1.0, x2: 0.36, y2: 1.0 },
  { id: "cubic_in", name: "Cubic Accel", x1: 0.32, y1: 0.0, x2: 0.67, y2: 0.0 },
  { id: "cubic_out", name: "Cubic Decel", x1: 0.33, y1: 1.0, x2: 0.68, y2: 1.0 },
  { id: "sine_io", name: "Sine Soft", x1: 0.37, y1: 0.0, x2: 0.63, y2: 1.0 },
  { id: "circ_out", name: "Circular Snap", x1: 0.0, y1: 0.55, x2: 0.45, y2: 1.0 },
  { id: "circ_io", name: "Circular Whip", x1: 0.85, y1: 0.0, x2: 0.15, y2: 1.0 },
  { id: "back", name: "Back Overshoot", x1: 0.34, y1: 1.45, x2: 0.64, y2: 1.0 },
  { id: "back_in", name: "Anticipation", x1: 0.36, y1: 0.0, x2: 0.66, y2: -0.45 },
  { id: "elastic", name: "Elastic Pop", x1: 0.20, y1: 1.56, x2: 0.48, y2: 0.92 },
  { id: "bounce_set", name: "Punch Settle", x1: 0.12, y1: 1.28, x2: 0.38, y2: 1.0 },
  { id: "film_ease", name: "Cinema Dolly", x1: 0.42, y1: 0.0, x2: 0.58, y2: 1.0 },
  { id: "hyper", name: "Hyper Zoom", x1: 0.92, y1: 0.02, x2: 0.08, y2: 0.98 },
  { id: "float", name: "Gentle Float", x1: 0.45, y1: 0.05, x2: 0.55, y2: 0.95 }
];

function evalBezierT(t, p0, p1, p2, p3) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function solveBezierYForX(xTarget, x1, y1, x2, y2) {
  let lo = 0, hi = 1, t = xTarget;
  for (let i = 0; i < 14; i++) {
    t = 0.5 * (lo + hi);
    const x = evalBezierT(t, 0, x1, x2, 1);
    if (x < xTarget) lo = t;
    else hi = t;
  }
  return evalBezierT(t, 0, y1, y2, 1);
}

function drawBezierCanvas() {
  const cvs = document.getElementById("bezierCanvas");
  if (!cvs) return;
  const g = cvs.getContext("2d");
  const w = cvs.width, h = cvs.height;
  const pad = 28;
  const gw = w - pad * 2;
  const gh = h - pad * 2;
  const toX = (x) => pad + x * gw;
  const toY = (y) => h - pad - y * gh;

  g.fillStyle = "#07090f";
  g.fillRect(0, 0, w, h);

  // Unit grid
  g.strokeStyle = "#162033";
  g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    g.beginPath(); g.moveTo(toX(t), pad); g.lineTo(toX(t), h - pad); g.stroke();
    g.beginPath(); g.moveTo(pad, toY(t)); g.lineTo(w - pad, toY(t)); g.stroke();
  }

  // Diagonal linear reference
  g.strokeStyle = "#293548";
  g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(toX(0), toY(0)); g.lineTo(toX(1), toY(1)); g.stroke();
  g.setLineDash([]);

  const { x1, y1, x2, y2 } = state.bezier;
  const p0 = [toX(0), toY(0)];
  const c1 = [toX(x1), toY(y1)];
  const c2 = [toX(x2), toY(y2)];
  const p3 = [toX(1), toY(1)];

  if (state.bezierMode === "speed") {
    g.strokeStyle = "#f59e0b";
    g.fillStyle = "rgba(245, 158, 11, 0.18)";
    g.lineWidth = 2.5;
    g.beginPath();
    const samples = 40;
    let maxSpd = 0.001;
    const spds = [];
    for (let i = 0; i <= samples; i++) {
      const x = i / samples;
      const yA = solveBezierYForX(Math.max(0, x - 0.01), x1, y1, x2, y2);
      const yB = solveBezierYForX(Math.min(1, x + 0.01), x1, y1, x2, y2);
      const s = Math.max(0, Math.abs(yB - yA) / 0.02);
      spds.push(s);
      if (s > maxSpd) maxSpd = s;
    }
    g.moveTo(toX(0), toY(0));
    for (let i = 0; i <= samples; i++) {
      g.lineTo(toX(i / samples), toY(Math.min(1.05, spds[i] / Math.max(1.5, maxSpd))));
    }
    g.stroke();
    g.lineTo(toX(1), toY(0));
    g.closePath();
    g.fill();
    g.fillStyle = "#fde68a";
    g.font = "10px sans-serif";
    g.fillText(`Speed Peak: ${maxSpd.toFixed(1)}x`, pad, 16);
    return;
  }

  // Handle arms
  g.strokeStyle = "#64748b";
  g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(c1[0], c1[1]); g.stroke();
  g.beginPath(); g.moveTo(p3[0], p3[1]); g.lineTo(c2[0], c2[1]); g.stroke();

  // Bezier curve
  g.strokeStyle = "#38bdf8";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(p0[0], p0[1]);
  g.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p3[0], p3[1]);
  g.stroke();

  // Endpoints & handles
  for (const pt of [p0, p3]) {
    g.fillStyle = "#94a3b8";
    g.beginPath(); g.arc(pt[0], pt[1], 4, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = "#34d399";
  g.beginPath(); g.arc(c1[0], c1[1], 6.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#f472b6";
  g.beginPath(); g.arc(c2[0], c2[1], 6.5, 0, Math.PI * 2); g.fill();
}

function syncBezierInputs() {
  const { x1, y1, x2, y2 } = state.bezier;
  const ix1 = document.getElementById("bzX1");
  const iy1 = document.getElementById("bzY1");
  const ix2 = document.getElementById("bzX2");
  const iy2 = document.getElementById("bzY2");
  const tag = document.getElementById("bezierCssTag");
  if (ix1) ix1.value = x1.toFixed(2);
  if (iy1) iy1.value = y1.toFixed(2);
  if (ix2) ix2.value = x2.toFixed(2);
  if (iy2) iy2.value = y2.toFixed(2);
  if (tag) tag.textContent = `cubic-bezier(${x1.toFixed(2)}, ${y1.toFixed(2)}, ${x2.toFixed(2)}, ${y2.toFixed(2)})`;
  drawBezierCanvas();
}

function loadCustomBeziers() {
  try {
    const raw = localStorage.getItem(CUSTOM_BEZIERS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function renderSavedBeziers() {
  const row = document.getElementById("bezierSavedRow");
  if (!row) return;
  const saved = loadCustomBeziers();
  row.innerHTML = "";
  for (const s of saved) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "recipe-chip";
    b.textContent = `${s.name} (x)`;
    b.title = `Click to load (${s.x1}, ${s.y1}, ${s.x2}, ${s.y2}) or right-click to delete`;
    b.onclick = () => {
      state.bezier = { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, label: s.name };
      syncBezierInputs();
    };
    b.oncontextmenu = (ev) => {
      ev.preventDefault();
      const kept = loadCustomBeziers().filter((x) => x.name !== s.name);
      try { localStorage.setItem(CUSTOM_BEZIERS_KEY, JSON.stringify(kept)); } catch {}
      renderSavedBeziers();
    };
    row.appendChild(b);
  }
}

function wireBezierEditor() {
  const row = document.getElementById("bezierPresetRow");
  const cvs = document.getElementById("bezierCanvas");
  const applyBtn = document.getElementById("bezierApplyBtn");
  const saveBtn = document.getElementById("bezierSaveBtn");
  const dot = document.getElementById("bezierLiveDot");
  if (!cvs || cvs.dataset.wired) return;
  cvs.dataset.wired = "1";

  if (row) {
    row.innerHTML = "";
    for (const p of BEZIER_PRESETS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "recipe-chip bezier-chip";
      b.textContent = p.name;
      b.onclick = () => {
        row.querySelectorAll(".bezier-chip").forEach((c) => c.classList.remove("active"));
        b.classList.add("active");
        state.bezier = { x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, label: p.name };
        syncBezierInputs();
      };
      row.appendChild(b);
    }
  }

  let dragging = null;
  const pad = 28;
  const updateFromPtr = (ev) => {
    const rect = cvs.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * cvs.width;
    const py = ((ev.clientY - rect.top) / rect.height) * cvs.height;
    const gw = cvs.width - pad * 2;
    const gh = cvs.height - pad * 2;
    const nx = Math.max(0.05, Math.min(0.95, (px - pad) / gw));
    const ny = Math.max(-0.5, Math.min(1.6, (cvs.height - pad - py) / gh));
    if (dragging === "p1") {
      state.bezier.x1 = Number(nx.toFixed(2));
      state.bezier.y1 = Number(ny.toFixed(2));
      state.bezier.label = "Custom Curve";
    } else if (dragging === "p2") {
      state.bezier.x2 = Number(nx.toFixed(2));
      state.bezier.y2 = Number(ny.toFixed(2));
      state.bezier.label = "Custom Curve";
    }
    syncBezierInputs();
  };

  cvs.addEventListener("pointerdown", (ev) => {
    const rect = cvs.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * cvs.width;
    const py = ((ev.clientY - rect.top) / rect.height) * cvs.height;
    const gw = cvs.width - pad * 2;
    const gh = cvs.height - pad * 2;
    const d1 = Math.hypot(px - (pad + state.bezier.x1 * gw), py - (cvs.height - pad - state.bezier.y1 * gh));
    const d2 = Math.hypot(px - (pad + state.bezier.x2 * gw), py - (cvs.height - pad - state.bezier.y2 * gh));
    dragging = d1 <= d2 ? "p1" : "p2";
    cvs.setPointerCapture(ev.pointerId);
    updateFromPtr(ev);
  });
  cvs.addEventListener("pointermove", (ev) => { if (dragging) updateFromPtr(ev); });
  cvs.addEventListener("pointerup", () => { dragging = null; });

  for (const [id, key, minV, maxV] of [
    ["bzX1", "x1", 0.05, 0.99],
    ["bzY1", "y1", -0.5, 1.6],
    ["bzX2", "x2", 0.01, 0.95],
    ["bzY2", "y2", -0.5, 1.6]
  ]) {
    const inp = document.getElementById(id);
    if (inp) {
      inp.oninput = () => {
        const v = Math.max(minV, Math.min(maxV, Number(inp.value) || 0));
        state.bezier[key] = Number(v.toFixed(2));
        state.bezier.label = "Custom Curve";
        drawBezierCanvas();
        const tag = document.getElementById("bezierCssTag");
        if (tag) tag.textContent = `cubic-bezier(${state.bezier.x1.toFixed(2)}, ${state.bezier.y1.toFixed(2)}, ${state.bezier.x2.toFixed(2)}, ${state.bezier.y2.toFixed(2)})`;
      };
    }
  }

  if (saveBtn) {
    saveBtn.onclick = () => {
      const nameInp = document.getElementById("bezierSaveName");
      const name = (nameInp && nameInp.value.trim()) ? nameInp.value.trim() : `Curve ${loadCustomBeziers().length + 1}`;
      const list = loadCustomBeziers().filter((x) => x.name !== name);
      list.unshift({ name, x1: state.bezier.x1, y1: state.bezier.y1, x2: state.bezier.x2, y2: state.bezier.y2 });
      try { localStorage.setItem(CUSTOM_BEZIERS_KEY, JSON.stringify(list.slice(0, 12))); } catch {}
      if (nameInp) nameInp.value = "";
      renderSavedBeziers();
      rhythmStatus(`Saved custom curve '${name}'.`);
    };
  }

  if (applyBtn) {
    applyBtn.onclick = () => {
      if (!state.connected) return rhythmStatus("Connect EffectCraft first via launch-visual-browser.bat.", true);
      runWithActionLock("applyBezier", async () => {
        const r = await fetch("/api/rhythm/apply-bezier", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...state.bezier, target: state.bezierTarget, mode: state.bezierMode })
        });
        const d = await r.json();
        rhythmStatus(d.ok ? d.message : (d.error || "Apply Bezier failed."), !d.ok);
      });
    };
  }

  const modeValBtn = document.getElementById("bzModeValueBtn");
  const modeSpdBtn = document.getElementById("bzModeSpeedBtn");
  const targetSel = document.getElementById("bzTargetSel");
  const copyBtn = document.getElementById("bzCopyBtn");
  const pasteBtn = document.getElementById("bzPasteBtn");
  const greenTransBtn = document.getElementById("bzGreenTransBtn");
  if (modeValBtn && modeSpdBtn) {
    modeValBtn.onclick = () => { state.bezierMode = "value"; modeValBtn.classList.add("active"); modeSpdBtn.classList.remove("active"); drawBezierCanvas(); };
    modeSpdBtn.onclick = () => { state.bezierMode = "speed"; modeSpdBtn.classList.add("active"); modeValBtn.classList.remove("active"); drawBezierCanvas(); };
  }
  if (targetSel) targetSel.onchange = () => { state.bezierTarget = targetSel.value; };
  if (copyBtn) {
    copyBtn.onclick = () => {
      state.bezierClipboard = { ...state.bezier };
      rhythmStatus(`Copied curve ${state.bezier.x1.toFixed(2)}, ${state.bezier.y1.toFixed(2)}, ${state.bezier.x2.toFixed(2)}, ${state.bezier.y2.toFixed(2)}.`);
    };
  }
  if (pasteBtn) {
    pasteBtn.onclick = () => {
      if (!state.bezierClipboard) return rhythmStatus("Copy a curve first.", true);
      state.bezier = { ...state.bezierClipboard };
      syncBezierInputs();
      rhythmStatus(`Pasted curve '${state.bezier.label}'.`);
    };
  }
  if (greenTransBtn) {
    greenTransBtn.onclick = () => {
      if (!state.connected) return rhythmStatus("Connect EffectCraft first via launch-visual-browser.bat.", true);
      runWithActionLock("bzGreenTrans", async () => {
        const r = await fetch("/api/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: "trn_graph_greenscreen_wipe", vars: { outputMode: "Green Screen #00FF00" } })
        });
        const d = await r.json();
        rhythmStatus(d.ok ? (d.message || "Built Greenscreen Graph Transition!") : (d.error || "Failed."), !d.ok);
      });
    };
  }

  if (dot) {
    const startTs = performance.now();
    const rhythmEl = document.getElementById("rhythmView");
    let bzRafId = 0;
    const tick = (now) => {
      if (document.hidden || !rhythmEl || rhythmEl.classList.contains("hidden")) {
        bzRafId = 0;
        return;
      }
      const cycle = ((now - startTs) % 1400) / 1400;
      const t = cycle < 0.78 ? (cycle / 0.78) : 1;
      const prog = solveBezierYForX(t, state.bezier.x1, state.bezier.y1, state.bezier.x2, state.bezier.y2);
      const pct = Math.max(2, Math.min(92, 4 + prog * 88));
      dot.style.left = `${pct}%`;
      bzRafId = requestAnimationFrame(tick);
    };
    const ensureBzLoop = () => {
      if (!bzRafId && !document.hidden && rhythmEl && !rhythmEl.classList.contains("hidden")) {
        bzRafId = requestAnimationFrame(tick);
      }
    };
    document.getElementById("viewRhythmBtn")?.addEventListener("click", () => setTimeout(ensureBzLoop, 40));
    document.addEventListener("visibilitychange", ensureBzLoop);
    ensureBzLoop();
  }

  renderSavedBeziers();
  syncBezierInputs();
}

function wireSvgLogoImporter() {
  const toggleBtn = document.getElementById("svgImportToggleBtn");
  const bar = document.getElementById("svgImportBar");
  const closeBtn = document.getElementById("svgCloseBtn");
  const fileInp = document.getElementById("svgFileInput");
  const dropZone = document.getElementById("svgDropZone");
  const codeInp = document.getElementById("svgCodeInput");
  const sampleBtn = document.getElementById("svgSampleBtn");
  const previewBox = document.getElementById("svgPreviewBox");
  const buildBtn = document.getElementById("svgBuildBtn");

  if (toggleBtn && bar) toggleBtn.onclick = () => bar.classList.toggle("hidden");
  if (closeBtn && bar) closeBtn.onclick = () => bar.classList.add("hidden");

  const renderSvgPreview = () => {
    if (!previewBox || !codeInp) return;
    const raw = codeInp.value.trim();
    if (!raw || !/<svg[\s>]/i.test(raw)) {
      previewBox.textContent = "Paste or drop a .svg logo to preview";
      return;
    }
    const img = document.createElement("img");
    img.className = "svg-preview-img";
    img.alt = "SVG preview";
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}`;
    previewBox.innerHTML = "";
    previewBox.appendChild(img);
  };

  if (codeInp) codeInp.oninput = renderSvgPreview;
  if (fileInp) {
    fileInp.onchange = async (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      codeInp.value = await f.text();
      const nameInp = document.getElementById("svgLogoName");
      if (nameInp) nameInp.value = f.name.replace(/\.svg$/i, "");
      renderSvgPreview();
    };
  }
  if (dropZone) {
    dropZone.ondragover = (e) => { e.preventDefault(); dropZone.classList.add("dragover"); };
    dropZone.ondragleave = () => dropZone.classList.remove("dragover");
    dropZone.ondrop = async (e) => {
      e.preventDefault();
      dropZone.classList.remove("dragover");
      const f = e.dataTransfer?.files?.[0];
      if (!f) return;
      codeInp.value = await f.text();
      const nameInp = document.getElementById("svgLogoName");
      if (nameInp) nameInp.value = f.name.replace(/\.svg$/i, "");
      renderSvgPreview();
    };
  }
  if (sampleBtn && codeInp) {
    sampleBtn.onclick = () => {
      codeInp.value = '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="52" fill="#0F172A" stroke="#38BDF8" stroke-width="5"/><polygon points="60,24 71,48 97,51 77,69 83,95 60,82 37,95 43,69 23,51 49,48" fill="#FACC15"/></svg>';
      const nameInp = document.getElementById("svgLogoName");
      if (nameInp) nameInp.value = "Star Crest";
      renderSvgPreview();
    };
  }
  if (buildBtn) {
    buildBtn.onclick = () => {
      if (!state.connected) return setStatus("Connect EffectCraft first via launch-visual-browser.bat.", true);
      const svgText = codeInp ? codeInp.value.trim() : "";
      if (!svgText) return setStatus("Paste or drop an SVG logo first.", true);
      runWithActionLock("importSvg", async () => {
        const useTint = Boolean(document.getElementById("svgOverrideColChk")?.checked);
        const body = {
          svgText,
          name: document.getElementById("svgLogoName")?.value || "Brand Logo",
          targetSizePx: Number(document.getElementById("svgTargetSize")?.value || 520),
          overrideColor: useTint ? (document.getElementById("svgOverrideCol")?.value || "") : ""
        };
        const r = await fetch("/api/tools/import-svg", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        const d = await r.json();
        setStatus(d.ok ? d.message : (d.error || "SVG import failed."), !d.ok);
        if (d.ok) pollStatus(true);
      });
    };
  }
}

function buildSpotlightEntries(q) {
  const query = String(q || "").trim().toLowerCase();
  const entries = [];

  for (const it of state.items) {
    entries.push({
      kind: "preset",
      tag: it.category,
      title: it.name,
      sub: `${it.id} · ${it.role || it.category}`,
      hay: `${it.name} ${it.id} ${it.category} ${it.role || ""} ${it.desc || ""}`.toLowerCase(),
      preset: it
    });
  }
  for (const sh of state.shadersList) {
    entries.push({
      kind: "shader",
      tag: `WASM ABI-${sh.abi || 1}`,
      title: sh.name,
      sub: `${sh.id} · ${sh.category}`,
      hay: `${sh.name} ${sh.id} ${sh.category} shader wasm`.toLowerCase(),
      shaderId: sh.id
    });
  }
  for (const l of state.lutsList) {
    entries.push({
      kind: "lut",
      tag: "Cinema LUT",
      title: l.name,
      sub: `${l.file} · 3D Tetrahedral Film Look`,
      hay: `${l.name} ${l.file} lut color film cinema`.toLowerCase(),
      lut: l
    });
  }
  for (const s of state.sfxItems) {
    entries.push({
      kind: "sfx",
      tag: `SFX ${s.category}`,
      title: s.name,
      sub: `${s.durationSec ? s.durationSec.toFixed(2) + "s · " : ""}${s.desc || s.id}`,
      hay: `${s.name} ${s.id} ${s.category} ${s.desc || ""} sfx sound audio`.toLowerCase(),
      sfx: s
    });
  }

  const quickActions = [
    { id: "act_draft", title: "Toggle Draft / Fast Playback Mode", sub: "Mute heavy optical blurs & lower preview res", run: () => document.getElementById("toolDraftBtn")?.click() },
    { id: "act_tidy", title: "Tidy Timeline & Trim Dead Tails", sub: "Color-code and sort active composition layers", run: () => document.getElementById("toolTidyBtn")?.click() },
    { id: "act_health", title: "Run Pre-Flight Health Check", sub: "Scan clipped audio, forgotten draft mode, or borders", run: () => document.getElementById("toolHealthBtn")?.click() },
    { id: "act_svg", title: "Open SVG Brand Logo Importer (Overlord Lite)", sub: "Convert .svg vector logo into native Shape Layers", run: () => { document.getElementById("brandKitBar")?.classList.remove("hidden"); document.getElementById("svgImportBar")?.classList.remove("hidden"); } },
    { id: "act_tier_simple", title: "Switch Tier -> Simple (Beginner / Kid)", sub: "Plain English, max 5 sliders, calm interface", run: () => setExperienceTier("simple") },
    { id: "act_tier_creator", title: "Switch Tier -> Creator & Brand Pro", sub: "Unlock full sliders, Brand Kit & Bezier Curve Editor", run: () => setExperienceTier("creator") },
    { id: "act_tier_cinema", title: "Switch Tier -> Cinema & VFX Studio", sub: "Unlock technical Lab controls & Live Video Scopes", run: () => setExperienceTier("cinema") },
    { id: "act_aspect_916", title: "Convert Comp Aspect -> 9:16 Vertical", sub: "Reframe active composition to 1080x1920", run: () => document.querySelector('.aspect-btn[data-aspect="9:16"]')?.click() },
    { id: "act_bezier", title: "Open Interactive Cubic-Bezier Graph Editor", sub: "Jump to Timing & Rhythm Flow Studio", run: () => { switchView("rhythm"); } },
    { id: "act_orbit", title: "Open Shortcut Wheel (Orbit Ring)", sub: "Pop up radial shortcut menu (Hotkey O)", run: () => toggleOrbitRing(true) }
  ];
  for (const a of quickActions) {
    entries.push({
      kind: "action",
      tag: "Action",
      title: a.title,
      sub: a.sub,
      hay: `${a.title} ${a.sub} command action`.toLowerCase(),
      run: a.run
    });
  }

  if (!query) return entries.slice(0, 28);
  const terms = query.split(/\s+/).filter(Boolean);
  return entries
    .filter((e) => terms.every((t) => e.hay.includes(t)))
    .sort((a, b) => {
      const as = a.title.toLowerCase().startsWith(query) ? 0 : 1;
      const bs = b.title.toLowerCase().startsWith(query) ? 0 : 1;
      return as - bs;
    })
    .slice(0, 45);
}

function renderSpotlightList() {
  const listEl = document.getElementById("spotlightList");
  const cntEl = document.getElementById("spotlightCountLbl");
  const inp = document.getElementById("spotlightInput");
  if (!listEl) return;
  const matches = buildSpotlightEntries(inp ? inp.value : "");
  state.spotlightMatches = matches;
  state.spotlightIdx = Math.max(0, Math.min(state.spotlightIdx, Math.max(0, matches.length - 1)));
  if (cntEl) cntEl.textContent = `${matches.length} matching command(s) — Enter to apply, Shift+Enter to customize`;
  listEl.innerHTML = "";
  if (matches.length === 0) {
    const empty = document.createElement("div");
    empty.className = "spotlight-meta";
    empty.textContent = "No matching presets, shaders, LUTs, SFX, or actions.";
    listEl.appendChild(empty);
    return;
  }
  matches.forEach((m, idx) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `spotlight-item ${idx === state.spotlightIdx ? "active" : ""}`;
    b.innerHTML = `<div class="spotlight-item-main"><span class="spotlight-item-title"></span><span class="spotlight-item-sub"></span></div><span class="spot-tag"></span>`;
    b.querySelector(".spotlight-item-title").textContent = m.title;
    b.querySelector(".spotlight-item-sub").textContent = m.sub;
    b.querySelector(".spot-tag").textContent = m.tag;
    b.onmouseenter = () => { state.spotlightIdx = idx; };
    b.onclick = (ev) => executeSpotlightEntry(m, ev.shiftKey);
    listEl.appendChild(b);
  });
}

function executeSpotlightEntry(entry, inspectOnly) {
  if (!entry) return;
  toggleSpotlight(false);
  if (entry.kind === "preset" && entry.preset) {
    switchView("presets");
    selectItem(entry.preset);
    if (!inspectOnly) applySelected();
    return;
  }
  if (entry.kind === "shader") {
    if (!state.connected) return setStatus("Connect EffectCraft first via launch-visual-browser.bat.", true);
    runWithActionLock("applyShader", async () => {
      const r = await fetch("/api/tools/apply-shader", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shaderId: entry.shaderId })
      });
      const d = await r.json();
      setStatus(d.ok ? d.message : (d.error || "Shader apply failed."), !d.ok);
    });
    return;
  }
  if (entry.kind === "lut") {
    const lutPreset = state.items.find((x) => x.id === "cine_aces_linear_master" || x.id === "cine_kodak_2383");
    if (lutPreset) {
      switchView("presets");
      selectItem(lutPreset);
      if (!inspectOnly) applySelected();
    }
    return;
  }
  if (entry.kind === "sfx" && entry.sfx) {
    if (!state.connected) return setStatus("Connect EffectCraft first via launch-visual-browser.bat.", true);
    runWithActionLock("spotSfx", async () => {
      const r = await fetch("/api/sfx/insert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ localPath: entry.sfx.localPath, name: entry.sfx.name, gainDb: state.autoSfx.gainDb ?? -6, offsetSec: 0 })
      });
      const d = await r.json();
      setStatus(d.ok ? d.message : (d.error || "SFX insert failed."), !d.ok);
      if (d.ok) pollStatus(true);
    });
    return;
  }
  if (entry.kind === "action" && typeof entry.run === "function") {
    entry.run();
  }
}

function toggleSpotlight(force) {
  const modal = document.getElementById("spotlightModal");
  const inp = document.getElementById("spotlightInput");
  if (!modal) return;
  const show = force !== undefined ? force : modal.classList.contains("hidden");
  modal.classList.toggle("hidden", !show);
  if (show) {
    state.spotlightIdx = 0;
    if (inp) { inp.value = ""; inp.focus(); }
    renderSpotlightList();
  }
}

function wireSpotlightLauncher() {
  const bd = document.getElementById("spotlightBackdrop");
  const cls = document.getElementById("spotlightCloseBtn");
  const inp = document.getElementById("spotlightInput");
  if (bd) bd.onclick = () => toggleSpotlight(false);
  if (cls) cls.onclick = () => toggleSpotlight(false);
  if (inp) {
    inp.oninput = () => {
      state.spotlightIdx = 0;
      renderSpotlightList();
    };
    inp.onkeydown = (e) => {
      const matches = state.spotlightMatches || [];
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (matches.length) {
          state.spotlightIdx = (state.spotlightIdx + 1) % matches.length;
          renderSpotlightList();
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (matches.length) {
          state.spotlightIdx = (state.spotlightIdx - 1 + matches.length) % matches.length;
          renderSpotlightList();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        executeSpotlightEntry(matches[state.spotlightIdx], e.shiftKey);
      } else if (e.key === "Escape") {
        e.preventDefault();
        toggleSpotlight(false);
      }
    };
  }
}

// === Phase 3: Studio Tools Bar, Health Check, Draft Mode, Aspect, Safe Zones ===
async function runHealthScan() {
  const panel = document.getElementById("healthPanel");
  const listEl = document.getElementById("healthIssueList");
  const sumEl = document.getElementById("healthSummaryLbl");
  if (panel) panel.classList.remove("hidden");
  if (sumEl) sumEl.textContent = "Scanning composition...";
  const d = await fetch("/api/tools/health-check").then((r) => r.json());
  if (!d.ok) {
    if (sumEl) sumEl.textContent = d.error || "Health check failed.";
    return d;
  }
  const issues = d.issues || [];
  if (sumEl) {
    sumEl.textContent = issues.length === 0
      ? `Comp "${d.comp?.name || ""}" passed all checks cleanly.`
      : `Found ${issues.length} item(s) in "${d.comp?.name || ""}"`;
  }
  if (listEl) {
    listEl.innerHTML = "";
    for (const iss of issues) {
      const row = document.createElement("div");
      row.className = "health-row";
      row.innerHTML = `<div><div class="health-row-title">${iss.title}</div><div class="health-row-desc">${iss.detail}</div></div>`;
      const fb = document.createElement("button");
      fb.className = "btn secondary";
      fb.textContent = "Fix";
      fb.onclick = () => runWithActionLock("fixOne", async () => {
        const fr = await fetch("/api/tools/health-fix", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ issueIds: [iss.id] })
        }).then((x) => x.json());
        setStatus(fr.message || "Fixed.", !fr.ok);
        await runHealthScan();
        pollStatus(true);
      });
      row.appendChild(fb);
      listEl.appendChild(row);
    }
  }
  return d;
}

function wireStudioTools() {
  const draftBtn = document.getElementById("toolDraftBtn");
  const draftQuickOff = document.getElementById("draftOffQuickBtn");
  const tidyBtn = document.getElementById("toolTidyBtn");
  const safeBtn = document.getElementById("toolSafeZoneBtn");
  const healthBtn = document.getElementById("toolHealthBtn");
  const fixAllBtn = document.getElementById("healthFixAllBtn");
  const closeHealth = document.getElementById("healthCloseBtn");

  const toggleDraft = (forceVal) => {
    if (!state.connected) return setStatus("Connect EffectCraft first.", true);
    runWithActionLock("draftMode", async () => {
      const r = await fetch("/api/tools/draft-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(forceVal === undefined ? {} : { enabled: forceVal })
      });
      const d = await r.json();
      setStatus(d.ok ? d.message : (d.error || "Draft mode toggle failed."), !d.ok);
      pollStatus(true);
    });
  };
  if (draftBtn) draftBtn.onclick = () => toggleDraft();
  if (draftQuickOff) draftQuickOff.onclick = () => toggleDraft(false);

  if (tidyBtn) {
    tidyBtn.onclick = () => {
      if (!state.connected) return setStatus("Connect EffectCraft first.", true);
      runWithActionLock("tidy", async () => {
        const trimDeadTails = Boolean(document.getElementById("toolTidyTrimChk")?.checked);
        const r = await fetch("/api/tools/tidy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trimDeadTails })
        });
        const d = await r.json();
        setStatus(d.ok ? d.message : (d.error || "Tidy failed."), !d.ok);
        pollStatus(true);
      });
    };
  }

  if (safeBtn) {
    safeBtn.onclick = () => {
      if (!state.connected) return setStatus("Connect EffectCraft first.", true);
      runWithActionLock("safeZone", async () => {
        const platform = document.getElementById("toolSafeZoneSel")?.value || "Off";
        const r = await fetch("/api/tools/safe-zones", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platform })
        });
        const d = await r.json();
        setStatus(d.ok ? d.message : (d.error || "Safe zone toggle failed."), !d.ok);
        pollStatus(true);
      });
    };
  }

  document.querySelectorAll(".aspect-btn").forEach((b) => {
    b.onclick = () => {
      if (!state.connected) return setStatus("Connect EffectCraft first.", true);
      runWithActionLock("aspect", async () => {
        const r = await fetch("/api/tools/aspect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ aspect: b.dataset.aspect })
        });
        const d = await r.json();
        setStatus(d.ok ? d.message : (d.error || "Aspect convert failed."), !d.ok);
        pollStatus(true);
      });
    };
  });

  if (healthBtn) healthBtn.onclick = () => runWithActionLock("healthScan", runHealthScan);
  if (fixAllBtn) {
    fixAllBtn.onclick = () => runWithActionLock("fixAll", async () => {
      const fr = await fetch("/api/tools/health-fix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }).then((x) => x.json());
      setStatus(fr.message || "Fixed issues.", !fr.ok);
      await runHealthScan();
      pollStatus(true);
    });
  }
  if (closeHealth) closeHealth.onclick = () => document.getElementById("healthPanel")?.classList.add("hidden");
}

// === Phase 4: Plain-English Export Tab ===
async function refreshExportPreflight() {
  const msg = document.getElementById("exportPreflightMsg");
  if (!state.connected) {
    if (msg) msg.textContent = "Connect EffectCraft via launch-visual-browser.bat to run pre-flight export checks.";
    return;
  }
  try {
    const d = await fetch("/api/tools/health-check").then((r) => r.json());
    if (!d.ok) { if (msg) msg.textContent = d.error || "Open a comp to inspect."; return; }
    const issues = d.issues || [];
    if (issues.length === 0) {
      msg.textContent = `Ready to export "${d.comp?.name}" (${d.comp?.width}x${d.comp?.height}). Zero blocking issues found.`;
    } else {
      msg.textContent = `Found ${issues.length} check(s): ${issues.map((x) => x.title).join(" | ")}. Click Clean Up & Prepare before rendering.`;
    }
  } catch (e) {
    if (msg) msg.textContent = e.message;
  }
}

async function refreshExportStatus() {
  const titleEl = document.getElementById("exportProgressTitle");
  const msgEl = document.getElementById("exportProgressMsg");
  if (!state.connected) return;
  try {
    const d = await fetch("/api/export/status").then((r) => r.json());
    const items = d.items || [];
    if (items.length === 0) {
      if (titleEl) titleEl.textContent = "Ready to Export";
      if (msgEl) msgEl.textContent = `Output folder: ${d.exportsDir || "exports/"}`;
      return;
    }
    const last = items[items.length - 1];
    if (titleEl) titleEl.textContent = `${last.compName || "Export"}: ${last.statusLabel || last.status}`;
    if (msgEl) msgEl.textContent = `Output: ${last.outputPath || d.exportsDir}`;
    if (d.rendering) {
      setTimeout(() => { if (state.view === "export") refreshExportStatus(); }, 2500);
    }
  } catch {}
}

function wireExportTab() {
  const triggerExport = (goal) => {
    if (!state.connected) return setStatus("Connect EffectCraft first.", true);
    runWithActionLock("export", async () => {
      const titleEl = document.getElementById("exportProgressTitle");
      const msgEl = document.getElementById("exportProgressMsg");
      if (titleEl) titleEl.textContent = "Starting export...";
      const r = await fetch("/api/export/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, prepareClean: true })
      });
      const d = await r.json();
      if (!d.ok) {
        if (titleEl) titleEl.textContent = "Export Error";
        if (msgEl) msgEl.textContent = d.error || "Failed";
        return setStatus(d.error || "Export failed", true);
      }
      if (titleEl) titleEl.textContent = d.mode === "lottie" ? "Lottie JSON Exported" : "Rendering in Queue";
      if (msgEl) msgEl.textContent = d.message || d.outputPath || "";
      setStatus(d.message || "Export started.");
      pollStatus(true);
      if (d.mode === "renderQueue") setTimeout(refreshExportStatus, 1200);
    });
  };

  document.querySelectorAll(".export-go-btn").forEach((b) => {
    b.onclick = () => triggerExport(b.dataset.goal);
  });
  const ytBtn = document.getElementById("exportYtBtn");
  if (ytBtn) ytBtn.onclick = () => triggerExport(document.getElementById("ytResSel")?.value || "youtube_1080");
  const webBtn = document.getElementById("exportWebBtn");
  if (webBtn) webBtn.onclick = () => triggerExport(document.getElementById("webFmtSel")?.value || "web_gif");
  const recheckBtn = document.getElementById("exportRecheckBtn");
  if (recheckBtn) recheckBtn.onclick = () => runWithActionLock("preflight", refreshExportPreflight);
  const prepBtn = document.getElementById("exportPrepBtn");
  if (prepBtn) {
    prepBtn.onclick = () => runWithActionLock("prepExport", async () => {
      const fr = await fetch("/api/tools/health-fix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }).then((x) => x.json());
      setStatus(fr.message || "Cleaned up comp.", !fr.ok);
      await refreshExportPreflight();
      pollStatus(true);
    });
  }
  const pollBtn = document.getElementById("exportPollBtn");
  if (pollBtn) pollBtn.onclick = refreshExportStatus;
  const openBtn = document.getElementById("exportOpenFolderBtn");
  if (openBtn) {
    openBtn.onclick = async () => {
      await fetch("/api/export/open-folder", { method: "POST" });
    };
  }
}

function wireVideoScopes() {
  const box = document.getElementById("scopesBox");
  const afterBtn = document.getElementById("scopeSrcAfterBtn");
  const beforeBtn = document.getElementById("scopeSrcBeforeBtn");
  if (!box) return;
  box.addEventListener("toggle", () => {
    if (box.open) scheduleRenderScopes();
  });
  if (afterBtn) {
    afterBtn.onclick = () => {
      state.scopeSource = "after";
      afterBtn.classList.add("active");
      if (beforeBtn) beforeBtn.classList.remove("active");
      scheduleRenderScopes();
    };
  }
  if (beforeBtn) {
    beforeBtn.onclick = () => {
      state.scopeSource = "before";
      beforeBtn.classList.add("active");
      if (afterBtn) afterBtn.classList.remove("active");
      scheduleRenderScopes();
    };
  }
  if (el.previewAfter) el.previewAfter.addEventListener("load", scheduleRenderScopes);
  if (el.previewBefore) el.previewBefore.addEventListener("load", scheduleRenderScopes);
}

let _scopeOffscreen = null;
function scheduleRenderScopes() {
  const box = document.getElementById("scopesBox");
  if (!box || !box.open) return;
  requestAnimationFrame(renderLiveVideoScopes);
}

function renderLiveVideoScopes() {
  const img = state.scopeSource === "before" ? el.previewBefore : el.previewAfter;
  const waveCv = document.getElementById("scopeWaveformCanvas");
  const parCv = document.getElementById("scopeParadeCanvas");
  const vecCv = document.getElementById("scopeVectorCanvas");
  const clipBadge = document.getElementById("scopeClippingBadge");
  if (!img || !waveCv || !parCv || !vecCv || !img.complete || img.naturalWidth === 0) return;

  const sw = 160;
  const sh = 120;
  if (!_scopeOffscreen) {
    _scopeOffscreen = document.createElement("canvas");
    _scopeOffscreen.width = sw;
    _scopeOffscreen.height = sh;
  }
  const sctx = _scopeOffscreen.getContext("2d", { willReadFrequently: true });
  let px;
  try {
    sctx.drawImage(img, 0, 0, sw, sh);
    px = sctx.getImageData(0, 0, sw, sh).data;
  } catch {
    return;
  }

  let minY = 255;
  let maxY = 0;
  let clippedHi = 0;
  let clippedLo = 0;
  const totalPx = sw * sh;

  // 1. Luma Waveform (0-100 IRE)
  const wCtx = waveCv.getContext("2d");
  const wW = waveCv.width;
  const wH = waveCv.height;
  wCtx.fillStyle = "#05070b";
  wCtx.fillRect(0, 0, wW, wH);
  wCtx.strokeStyle = "rgba(148,163,184,0.18)";
  wCtx.lineWidth = 1;
  for (const pct of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    const gy = Math.round(pct * wH) + 0.5;
    wCtx.beginPath();
    wCtx.moveTo(0, gy);
    wCtx.lineTo(wW, gy);
    wCtx.stroke();
  }
  const wImg = wCtx.getImageData(0, 0, wW, wH);
  const wBuf = wImg.data;

  // 2. RGB Parade
  const pCtx = parCv.getContext("2d");
  const pW = parCv.width;
  const pH = parCv.height;
  pCtx.fillStyle = "#05070b";
  pCtx.fillRect(0, 0, pW, pH);
  pCtx.strokeStyle = "rgba(148,163,184,0.18)";
  for (const frac of [0.333, 0.666]) {
    const gx = Math.round(frac * pW) + 0.5;
    pCtx.beginPath();
    pCtx.moveTo(gx, 0);
    pCtx.lineTo(gx, pH);
    pCtx.stroke();
  }
  const pImg = pCtx.getImageData(0, 0, pW, pH);
  const pBuf = pImg.data;
  const colW = Math.floor(pW / 3);

  // 3. Vectorscope
  const vCtx = vecCv.getContext("2d");
  const vW = vecCv.width;
  const vH = vecCv.height;
  const vCx = vW * 0.5;
  const vCy = vH * 0.5;
  const vRad = Math.min(vCx, vCy) - 8;
  vCtx.fillStyle = "#05070b";
  vCtx.fillRect(0, 0, vW, vH);
  vCtx.strokeStyle = "rgba(148,163,184,0.20)";
  vCtx.beginPath();
  vCtx.arc(vCx, vCy, vRad, 0, Math.PI * 2);
  vCtx.stroke();
  vCtx.beginPath();
  vCtx.arc(vCx, vCy, vRad * 0.5, 0, Math.PI * 2);
  vCtx.stroke();
  // Classic Rec.709 skin-tone I-line indicator (~123 deg in Cb/Cr space)
  vCtx.strokeStyle = "rgba(251, 191, 36, 0.55)";
  vCtx.beginPath();
  vCtx.moveTo(vCx, vCy);
  vCtx.lineTo(vCx + Math.cos(-1.01) * vRad, vCy + Math.sin(-1.01) * vRad);
  vCtx.stroke();
  const vImg = vCtx.getImageData(0, 0, vW, vH);
  const vBuf = vImg.data;

  for (let y = 0; y < sh; y += 2) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const lum = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
      if (lum < minY) minY = lum;
      if (lum > maxY) maxY = lum;
      if (r >= 252 || g >= 252 || b >= 252) clippedHi++;
      if (r <= 3 && g <= 3 && b <= 3) clippedLo++;

      const wx = Math.min(wW - 1, Math.floor((x / sw) * wW));
      const wy = Math.min(wH - 1, Math.max(0, wH - 1 - Math.floor((lum / 255) * (wH - 1))));
      const wi = (wy * wW + wx) * 4;
      wBuf[wi] = Math.min(255, wBuf[wi] + 28);
      wBuf[wi + 1] = Math.min(255, wBuf[wi + 1] + 56);
      wBuf[wi + 2] = Math.min(255, wBuf[wi + 2] + 62);
      wBuf[wi + 3] = 255;

      const pxBase = Math.min(colW - 1, Math.floor((x / sw) * colW));
      const ry = Math.min(pH - 1, Math.max(0, pH - 1 - Math.floor((r / 255) * (pH - 1))));
      const gy = Math.min(pH - 1, Math.max(0, pH - 1 - Math.floor((g / 255) * (pH - 1))));
      const by = Math.min(pH - 1, Math.max(0, pH - 1 - Math.floor((b / 255) * (pH - 1))));
      const ri = (ry * pW + pxBase) * 4;
      pBuf[ri] = Math.min(255, pBuf[ri] + 64); pBuf[ri + 1] = Math.min(255, pBuf[ri + 1] + 12); pBuf[ri + 2] = Math.min(255, pBuf[ri + 2] + 12); pBuf[ri + 3] = 255;
      const gi = (gy * pW + colW + pxBase) * 4;
      pBuf[gi] = Math.min(255, pBuf[gi] + 12); pBuf[gi + 1] = Math.min(255, pBuf[gi + 1] + 64); pBuf[gi + 2] = Math.min(255, pBuf[gi + 2] + 16); pBuf[gi + 3] = 255;
      const bi = (by * pW + colW * 2 + pxBase) * 4;
      pBuf[bi] = Math.min(255, pBuf[bi] + 16); pBuf[bi + 1] = Math.min(255, pBuf[bi + 1] + 32); pBuf[bi + 2] = Math.min(255, pBuf[bi + 2] + 68); pBuf[bi + 3] = 255;

      // Rec.709 Cb, Cr onto vectorscope polar plane
      const rn = r / 255;
      const gn = g / 255;
      const bn = b / 255;
      const cb = -0.1146 * rn - 0.3854 * gn + 0.5 * bn;
      const cr = 0.5 * rn - 0.4542 * gn - 0.0458 * bn;
      const vx = Math.min(vW - 1, Math.max(0, Math.round(vCx + cb * 1.9 * vRad)));
      const vy = Math.min(vH - 1, Math.max(0, Math.round(vCy - cr * 1.9 * vRad)));
      const vi = (vy * vW + vx) * 4;
      vBuf[vi] = Math.min(255, vBuf[vi] + Math.round(r * 0.22 + 12));
      vBuf[vi + 1] = Math.min(255, vBuf[vi + 1] + Math.round(g * 0.22 + 24));
      vBuf[vi + 2] = Math.min(255, vBuf[vi + 2] + Math.round(b * 0.22 + 28));
      vBuf[vi + 3] = 255;
    }
  }

  wCtx.putImageData(wImg, 0, 0);
  pCtx.putImageData(pImg, 0, 0);
  vCtx.putImageData(vImg, 0, 0);

  if (clipBadge) {
    const loIre = Math.round((minY / 255) * 100);
    const hiIre = Math.round((maxY / 255) * 100);
    const hiPct = Math.round((clippedHi / (totalPx * 0.5)) * 100);
    clipBadge.textContent = hiPct > 4 ? `IRE: ${loIre}–${hiIre}% (${hiPct}% clip)` : `IRE: ${loIre}–${hiIre}%`;
    clipBadge.classList.toggle("warn", hiPct > 4);
  }
}

async function init() {
  window.EffectCraftStudio = getModuleBridge();
  loadBrandAndAudioPrefs();
  wireBrandKitAndToolbar();
  wireModulesModal();
  wireRhythmTab();
  wireStudioTools();
  wireExportTab();
  wireVideoScopes();
  wireKidsGuide();
  wireSpotlightLauncher();
  wireSvgLogoImporter();
  wireCompTextAndCleanup();
  wireInfographicsStudio();
  wireGridStudio();
  wireSilenceRemover();
  wireQuickBgRemover();
  wireLyricsTimingStudio();
  syncInspectorModeVisibility();
  renderTabs();
  const [catData, localData, sfxMapData, recipesData, sfxLib, modData, shadersData, lutsData, aeStatusData] = await Promise.all([
    fetch("/api/catalog").then((r) => r.json()),
    fetch("/api/media/local").then((r) => r.json()),
    fetch("/sfx-map.json").then((r) => r.json()).catch(() => ({})),
    fetch("/recipes.json").then((r) => r.json()).catch(() => ({ sandboxes: [], recipes: [] })),
    fetch("/api/sfx/list").then((r) => r.json()).catch(() => ({ items: [] })),
    fetch("/api/modules").then((r) => r.json()).catch(() => null),
    fetch("/api/shaders/list").then((r) => r.json()).catch(() => ({ shaders: [] })),
    fetch("/api/luts/list").then((r) => r.json()).catch(() => ({ items: [] })),
    fetch("/api/ae/status").then((r) => r.json()).catch(() => ({ installed: false }))
  ]);
  const aeBtn = document.getElementById("applyAeBtn");
  const aeCapBtn = document.getElementById("buildCaptionsAeBtn");
  if (aeStatusData && aeStatusData.installed) {
    if (aeBtn) {
      aeBtn.classList.remove("hidden");
      aeBtn.textContent = `Send to AE ${aeStatusData.version || ""}`.trim();
    }
    if (aeCapBtn) {
      aeCapBtn.classList.remove("hidden");
      aeCapBtn.textContent = `Add Lyrics to AE ${aeStatusData.version || ""}`.trim();
    }
  }
  state.items = catData.items || [];
  state.shadersList = shadersData.shaders || [];
  state.lutsList = lutsData.items || [];
  state.localMedia = localData.items || [];
  state.userFolders = localData.userFolders || [];
  await syncSavedMoodboardFoldersOnBoot();
  renderMoodboardBookmarks();
  state.sfxItems = sfxLib.items || [];
  if (sfxMapData && sfxMapData.exact) state.sfxMap = sfxMapData;
  if (recipesData && (recipesData.recipes || recipesData.sandboxes)) state.recipesData = recipesData;
  if (modData && modData.ok) {
    state.modulesPayload = modData;
    renderModulesNav();
  }
  renderTabs();
  renderRecentStrip();
  renderGrid();
  if (state.items.length > 0) selectItem(state.items[0]);
  const schedulePoll = async () => {
    await pollStatus();
    setTimeout(schedulePoll, state.connected ? 6000 : 8000);
  };
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) pollStatus();
  });
  schedulePoll();
}

// === Phase 3: Comp Text Inspector, Cleanup, Infographics Studio (768 combos), Grid Studio, Silence & BG Remover ===
const INFO_THEMES_UI = {
  "Editorial Dark": { bg: "#0B0F1A", card: "#111827", text: "#F8FAFC", muted: "#94A3B8", primary: "#38BDF8", accent: "#FACC15", series: ["#38BDF8", "#FACC15", "#34D399", "#F472B6", "#A78BFA", "#FB923C"] },
  "Warm Paper": { bg: "#F4F1EA", card: "#FFFFFF", text: "#141413", muted: "#57534E", primary: "#141413", accent: "#D97706", series: ["#1D4ED8", "#D97706", "#047857", "#BE123C", "#6D28D9", "#0F766E"] },
  "Apple Keynote": { bg: "#050507", card: "#16161B", text: "#F5F5F7", muted: "#A1A1A6", primary: "#FFFFFF", accent: "#2997FF", series: ["#2997FF", "#30D158", "#BF5AF2", "#FF9F0A", "#FF453A", "#64D2FF"] },
  "Neon Cyber": { bg: "#070614", card: "#12102B", text: "#F8FAFC", muted: "#94A3B8", primary: "#22D3EE", accent: "#F472B6", series: ["#22D3EE", "#F472B6", "#A855F7", "#4ADE80", "#FACC15", "#FB7185"] },
  "Swiss Red": { bg: "#F5F5F4", card: "#FFFFFF", text: "#09090B", muted: "#52525B", primary: "#DC2626", accent: "#09090B", series: ["#DC2626", "#09090B", "#52525B", "#EF4444", "#A1A1AA", "#27272A"] },
  "Forest Finance": { bg: "#06130E", card: "#0D211A", text: "#ECFDF5", muted: "#6EE7B7", primary: "#10B981", accent: "#FBBF24", series: ["#10B981", "#FBBF24", "#34D399", "#059669", "#F59E0B", "#6EE7B7"] },
  "Liquid Glass": { bg: "#0B1324", card: "#1E293B", text: "#F8FAFC", muted: "#CBD5E1", primary: "#7DD3FC", accent: "#E0F2FE", series: ["#38BDF8", "#818CF8", "#2DD4BF", "#F472B6", "#FDE047", "#93C5FD"] },
  "Sunset Brand": { bg: "#1A0B14", card: "#2B1422", text: "#FFF7ED", muted: "#FDBA74", primary: "#FB7185", accent: "#FBBF24", series: ["#FB7185", "#FBBF24", "#F97316", "#EC4899", "#FDE047", "#C084FC"] }
};

const INFO_DEFAULTS = {
  tpl_info_pie_donut: { title: "TRAFFIC BREAKDOWN", data: "YouTube:44|Reels:32|TikTok:16|Other:8" },
  tpl_info_line_area_graph: { title: "REVENUE GROWTH", data: "Jan:12|Feb:24|Mar:21|Apr:48|May:72|Jun:95" },
  tpl_info_stacked_bars: { title: "QUARTERLY PERFORMANCE", data: "Q1:38|Q2:54|Q3:68|Q4:92" },
  tpl_info_radial_gauge: { title: "PERFORMANCE SCORE", data: "Score:84" },
  tpl_info_world_map_pins: { title: "GLOBAL NETWORK", data: "NYC|LONDON|DUBAI|TOKYO" },
  tpl_info_funnel_chart: { title: "CONVERSION FUNNEL", data: "Views:1000|Clicks:420|Trials:180|Paid:64" },
  tpl_info_pyramid_hierarchy: { title: "GROWTH PYRAMID", data: "Mastery|Systems|Habits|Foundations" },
  tpl_info_pictogram_array: { title: "SURVEY RESULT", data: "Active:7" },
  tpl_info_process_flowchart: { title: "4-STEP WORKFLOW", data: "Ideate|Script|Edit|Publish" },
  tpl_info_swot_matrix: { title: "STRATEGIC SWOT", data: "Speed & UX|High Cost|Global Reach|New Rivals" },
  tpl_info_comparison_scale: { title: "HEAD-TO-HEAD", data: "Speed:86|Battery:74|Camera:92|Price:64" },
  tpl_info_mega_counter_grid: { title: "ANNUAL SNAPSHOT", data: "Users:12400|MRR:84000|Growth:142|NPS:91" }
};

function escSvg(s) {
  return String(s || "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

function parseUiPairs(raw) {
  const parts = String(raw || "").split(/[|;\n]+/).map((s) => s.trim()).filter(Boolean);
  const out = parts.map((tok, i) => {
    const idx = tok.indexOf(":") > 0 ? tok.indexOf(":") : tok.indexOf(",");
    if (idx > 0) {
      const val = Number(tok.slice(idx + 1).replace(/[^0-9.\-]/g, ""));
      return { label: tok.slice(0, idx).trim() || `Item ${i + 1}`, value: Number.isFinite(val) ? Math.max(1, Math.abs(val)) : 20 };
    }
    return { label: tok, value: Math.max(10, 60 - i * 8) };
  });
  return out.length ? out : [{ label: "A", value: 45 }, { label: "B", value: 30 }, { label: "C", value: 25 }];
}

function renderInfographicsPreview() {
  const stage = document.getElementById("infoPreviewStage");
  if (!stage) return;
  const eng = document.getElementById("infoEngineSel")?.value || "tpl_info_pie_donut";
  const theme = document.getElementById("infoThemeSel")?.value || "Editorial Dark";
  const anim = document.getElementById("infoAnimSel")?.value || "Smooth Ease";
  const title = document.getElementById("infoTitleInput")?.value || "INFOGRAPHIC";
  const raw = document.getElementById("infoDataInput")?.value || "";
  const pal = INFO_THEMES_UI[theme] || INFO_THEMES_UI["Editorial Dark"];
  const items = parseUiPairs(raw);
  const badge = document.getElementById("infoComboBadge");
  if (badge) badge.textContent = `${theme} · ${anim}`;

  let inner = "";
  if (eng === "tpl_info_pie_donut") {
    const sum = items.reduce((a, b) => a + b.value, 0) || 1;
    let a0 = -Math.PI / 2;
    const cx = 185, cy = 180, r = 74;
    items.slice(0, 6).forEach((it, i) => {
      const sw = (it.value / sum) * Math.PI * 2;
      const x1 = cx + Math.cos(a0) * r, y1 = cy + Math.sin(a0) * r;
      const x2 = cx + Math.cos(a0 + sw) * r, y2 = cy + Math.sin(a0 + sw) * r;
      const large = sw > Math.PI ? 1 : 0;
      const col = pal.series[i % pal.series.length];
      inner += `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${col}" stroke-width="26"/>`;
      inner += `<rect x="308" y="${120 + i * 28}" width="12" height="12" rx="3" fill="${col}"/><text x="328" y="${130 + i * 28}" fill="${pal.text}" font-size="13">${escSvg(it.label)} ${Math.round((it.value / sum) * 100)}%</text>`;
      a0 += sw;
    });
    inner += `<text x="${cx}" y="${cy + 7}" text-anchor="middle" fill="${pal.text}" font-size="22" font-weight="700">100%</text>`;
  } else if (eng === "tpl_info_line_area_graph") {
    const maxV = Math.max(...items.map((x) => x.value), 1);
    const pts = items.map((it, i) => [60 + (i / Math.max(1, items.length - 1)) * 400, 240 - (it.value / maxV) * 130]);
    const poly = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    inner += `<polygon points="${pts[0][0]},240 ${poly} ${pts[pts.length - 1][0]},240" fill="${pal.primary}" fill-opacity="0.22"/>`;
    inner += `<polyline points="${poly}" fill="none" stroke="${pal.primary}" stroke-width="4" stroke-linejoin="round"/>`;
    pts.forEach((p, i) => {
      inner += `<circle cx="${p[0]}" cy="${p[1]}" r="5.5" fill="${pal.accent}"/>`;
      inner += `<text x="${p[0]}" y="262" text-anchor="middle" fill="${pal.muted}" font-size="11">${escSvg(items[i].label)}</text>`;
    });
  } else if (eng === "tpl_info_stacked_bars") {
    const maxV = Math.max(...items.map((x) => x.value), 1);
    const bw = 340 / Math.max(1, items.length);
    items.slice(0, 7).forEach((it, i) => {
      const h = (it.value / maxV) * 140;
      const x = 90 + i * bw;
      const col = it.value >= maxV * 0.99 ? pal.accent : pal.series[i % pal.series.length];
      inner += `<rect x="${x}" y="${240 - h}" width="${bw * 0.65}" height="${h}" rx="6" fill="${col}"/>`;
      inner += `<text x="${x + bw * 0.32}" y="262" text-anchor="middle" fill="${pal.muted}" font-size="11">${escSvg(it.label)}</text>`;
    });
  } else if (eng === "tpl_info_radial_gauge") {
    const pct = Math.max(0, Math.min(100, items[0].value));
    inner += `<path d="M 165 225 A 95 95 0 1 1 355 225" fill="none" stroke="${pal.muted}" stroke-opacity="0.35" stroke-width="24" stroke-linecap="round"/>`;
    inner += `<path d="M 165 225 A 95 95 0 1 1 355 225" fill="none" stroke="${pal.accent}" stroke-width="24" stroke-linecap="round" stroke-dasharray="${(pct * 4.1).toFixed(0)} 500"/>`;
    inner += `<text x="260" y="200" text-anchor="middle" fill="${pal.text}" font-size="44" font-weight="800">${Math.round(pct)}%</text>`;
  } else {
    items.slice(0, 4).forEach((it, i) => {
      const col = pal.series[i % pal.series.length];
      const gx = 54 + (i % 2) * 212;
      const gy = 104 + Math.floor(i / 2) * 86;
      inner += `<rect x="${gx}" y="${gy}" width="198" height="72" rx="10" fill="${pal.bg}" stroke="${col}" stroke-width="2.5"/>`;
      inner += `<text x="${gx + 16}" y="${gy + 30}" fill="${col}" font-size="12" font-weight="700">${escSvg(it.label.toUpperCase())}</text>`;
      inner += `<text x="${gx + 16}" y="${gy + 54}" fill="${pal.text}" font-size="20" font-weight="800">${escSvg(it.value)}</text>`;
    });
  }

  stage.innerHTML = `<svg viewBox="0 0 520 310" xmlns="http://www.w3.org/2000/svg">
    <rect width="520" height="310" rx="14" fill="${pal.bg}"/>
    <rect x="20" y="18" width="480" height="274" rx="14" fill="${pal.card}" stroke="${pal.primary}" stroke-opacity="0.45" stroke-width="1.5"/>
    <text x="260" y="54" text-anchor="middle" fill="${pal.text}" font-size="19" font-weight="800">${escSvg(title)}</text>
    <text x="260" y="75" text-anchor="middle" fill="${pal.muted}" font-size="11">${escSvg(theme)} · ${escSvg(anim)}</text>
    ${inner}
  </svg>`;
}

function wireInfographicsStudio() {
  const eng = document.getElementById("infoEngineSel");
  const thm = document.getElementById("infoThemeSel");
  const anm = document.getElementById("infoAnimSel");
  const ttl = document.getElementById("infoTitleInput");
  const sub = document.getElementById("infoSubInput");
  const dat = document.getElementById("infoDataInput");
  const spd = document.getElementById("infoSpeedNum");
  const rnd = document.getElementById("infoRandomizeBtn");
  const bld = document.getElementById("infoBuildBtn");
  const lbl = document.getElementById("infoStatusLbl");
  if (!eng || eng.dataset.wired) return;
  eng.dataset.wired = "1";

  eng.onchange = () => {
    const def = INFO_DEFAULTS[eng.value];
    if (def) {
      if (ttl) ttl.value = def.title;
      if (dat) dat.value = def.data;
    }
    renderInfographicsPreview();
  };
  [thm, anm, ttl, sub, dat].forEach((node) => { if (node) node.oninput = renderInfographicsPreview; });
  if (rnd) {
    rnd.onclick = () => {
      eng.selectedIndex = Math.floor(Math.random() * eng.options.length);
      thm.selectedIndex = Math.floor(Math.random() * thm.options.length);
      anm.selectedIndex = Math.floor(Math.random() * anm.options.length);
      const def = INFO_DEFAULTS[eng.value];
      if (def) { ttl.value = def.title; dat.value = def.data; }
      renderInfographicsPreview();
    };
  }
  if (bld) {
    bld.onclick = () => {
      if (!state.connected) { if (lbl) lbl.textContent = "Connect EffectCraft first via launch-visual-browser.bat."; return; }
      runWithActionLock("buildInfographic", async () => {
        const vars = {
          headline: ttl?.value || "INFOGRAPHIC",
          subtitle: sub?.value || "2026 Verified Data",
          dataInput: dat?.value || "",
          theme: thm?.value || "Editorial Dark",
          animStyle: anm?.value || "Smooth Ease",
          animSpeed: Number(spd?.value || 1.0)
        };
        if (state.brandKit.enabled) {
          vars.fontFamily = state.brandKit.font;
          vars.primaryColor = state.brandKit.primaryColor;
          vars.accentColor = state.brandKit.accentColor;
        }
        const r = await fetch("/api/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: eng.value, vars })
        });
        const d = await r.json();
        if (lbl) lbl.textContent = d.ok ? (d.message || "Built Infographic in EffectCraft!") : (d.error || "Build failed.");
      });
    };
  }
  renderInfographicsPreview();
}

function renderGridStudioPreview() {
  const board = document.getElementById("gsPreviewBoard");
  if (!board) return;
  const layout = document.getElementById("gsLayoutSel")?.value || "tpl_grid_builder_wall";
  const cols = Math.max(2, Math.min(6, Number(document.getElementById("gsColsNum")?.value || 3)));
  const rows = Math.max(2, Math.min(6, Number(document.getElementById("gsRowsNum")?.value || 2)));
  const badge = document.getElementById("gsCellCountBadge");
  board.className = "gs-preview-board";
  let count = cols * rows;
  if (layout === "tpl_split_screen_2way") { count = 2; board.classList.add("gs-cols-2"); }
  else if (layout === "tpl_split_screen_3way") { count = 3; board.classList.add("gs-cols-3"); }
  else if (layout === "tpl_split_screen_4way") { count = 4; board.classList.add("gs-cols-2"); }
  else if (layout === "tpl_split_screen_diagonal") { count = 2; board.classList.add("gs-diag"); }
  else { board.classList.add(`gs-cols-${cols}`); }
  if (badge) badge.textContent = `${count} cell${count === 1 ? "" : "s"}`;
  board.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const cell = document.createElement("div");
    cell.className = "gs-cell";
    const assigned = state.gsFilledMedia[i]?.name || state.pinnedMedia?.name || `Media Slot ${i + 1}`;
    cell.innerHTML = `<span>Cell ${i + 1}</span><small>${escSvg(assigned)}</small>`;
    board.appendChild(cell);
  }
}

function wireGridStudio() {
  const sel = document.getElementById("gsLayoutSel");
  const cols = document.getElementById("gsColsNum");
  const rows = document.getElementById("gsRowsNum");
  const fillBtn = document.getElementById("gsFillMoodBtn");
  const buildBtn = document.getElementById("gsBuildBtn");
  const lbl = document.getElementById("gsStatusLbl");
  if (!sel || sel.dataset.wired) return;
  sel.dataset.wired = "1";
  [sel, cols, rows].forEach((n) => { if (n) n.oninput = renderGridStudioPreview; });
  if (fillBtn) {
    fillBtn.onclick = () => {
      const pool = state.localMedia.filter((m) => /\.(jpe?g|png|webp|mp4|webm)$/i.test(m.name || m.path || ""));
      if (pool.length === 0) { if (lbl) lbl.textContent = "Load a folder in Photos & Video first (or using Starter assets)."; return; }
      state.gsFilledMedia = pool.slice(0, 36);
      renderGridStudioPreview();
      if (lbl) lbl.textContent = `Assigned ${Math.min(pool.length, 36)} media clip(s) to Grid Studio slots.`;
    };
  }
  if (buildBtn) {
    buildBtn.onclick = () => {
      if (!state.connected) { if (lbl) lbl.textContent = "Connect EffectCraft first via launch-visual-browser.bat."; return; }
      runWithActionLock("buildGridStudio", async () => {
        const vars = {
          cols: Number(cols?.value || 3),
          rows: Number(rows?.value || 2),
          gapPx: Number(document.getElementById("gsGapNum")?.value || 14),
          accentColor: document.getElementById("gsBorderCol")?.value || "#38BDF8"
        };
        if (state.gsFilledMedia[0]?.path) vars.mediaPath = state.gsFilledMedia[0].path;
        if (state.gsFilledMedia[1]?.path) vars.mediaPath2 = state.gsFilledMedia[1].path;
        if (state.gsFilledMedia[2]?.path) vars.mediaPath3 = state.gsFilledMedia[2].path;
        const r = await fetch("/api/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: sel.value, vars })
        });
        const d = await r.json();
        let msg = d.ok ? (d.message || "Built Grid / Split Screen!") : (d.error || "Failed.");
        if (d.ok && document.getElementById("gsAddCamChk")?.checked) {
          const r2 = await fetch("/api/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "mot_grid_motion_camera", vars: {} }) });
          const d2 = await r2.json();
          if (d2.ok) msg += " + Grid Motion Camera!";
        }
        if (lbl) lbl.textContent = msg;
      });
    };
  }
  renderGridStudioPreview();
}

function wireCompTextAndCleanup() {
  const openBtn = document.getElementById("toolTextInspBtn");
  const panel = document.getElementById("textInspectorPanel");
  const refreshBtn = document.getElementById("textInspRefreshBtn");
  const applyBtn = document.getElementById("textInspApplyBtn");
  const closeBtn = document.getElementById("textInspCloseBtn");
  const cleanBtn = document.getElementById("toolCleanupBtn");
  const listEl = document.getElementById("textInspList");
  const sumEl = document.getElementById("textInspSummaryLbl");

  const loadTextLayers = async () => {
    if (!state.connected) { if (sumEl) sumEl.textContent = "Connect EffectCraft first."; return; }
    if (sumEl) sumEl.textContent = "Scanning text layers...";
    const r = await fetch("/api/tools/list-text-layers");
    const d = await r.json();
    if (!d.ok) { if (sumEl) sumEl.textContent = d.error || "Scan failed."; return; }
    const rows = d.layers || [];
    if (sumEl) sumEl.textContent = `${rows.length} text layer(s) in '${d.comp?.name || "Comp"}'`;
    if (listEl) {
      listEl.innerHTML = "";
      if (rows.length === 0) { listEl.innerHTML = `<div class="insp-desc">No text layers in the active comp.</div>`; return; }
      for (const row of rows) {
        const div = document.createElement("div");
        div.className = "text-insp-row";
        div.innerHTML = `<div class="text-insp-meta" title="${escSvg(row.name)}">#${row.index} ${escSvg(row.name)}</div>`;
        const inp = document.createElement("input");
        inp.type = "text";
        inp.value = row.text || "";
        inp.dataset.layerId = String(row.id);
        inp.dataset.layerName = row.name || "";
        div.appendChild(inp);
        listEl.appendChild(div);
      }
    }
  };

  if (openBtn && panel) {
    openBtn.onclick = () => {
      panel.classList.toggle("hidden");
      if (!panel.classList.contains("hidden")) loadTextLayers();
    };
  }
  if (closeBtn && panel) closeBtn.onclick = () => panel.classList.add("hidden");
  if (refreshBtn) refreshBtn.onclick = loadTextLayers;
  if (applyBtn && listEl) {
    applyBtn.onclick = () => {
      runWithActionLock("updateTextLayers", async () => {
        const inputs = Array.from(listEl.querySelectorAll("input[data-layer-id]"));
        const updates = inputs.map((inp) => ({ id: Number(inp.dataset.layerId), name: inp.dataset.layerName, text: inp.value }));
        const r = await fetch("/api/tools/update-text-layers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ updates }) });
        const d = await r.json();
        setStatus(d.ok ? d.message : (d.error || "Update failed."), !d.ok);
        if (sumEl) sumEl.textContent = d.ok ? d.message : (d.error || "Update failed.");
      });
    };
  }
  if (cleanBtn) {
    cleanBtn.onclick = () => {
      if (!state.connected) return setStatus("Connect EffectCraft first.", true);
      runWithActionLock("cleanupProject", async () => {
        const r = await fetch("/api/tools/cleanup-project", { method: "POST" });
        const d = await r.json();
        setStatus(d.ok ? d.message : (d.error || "Cleanup failed."), !d.ok);
      });
    };
  }
}

function drawSilenceWaveform() {
  const cvs = document.getElementById("silWaveCanvas");
  if (!cvs) return;
  const g = cvs.getContext("2d");
  const w = cvs.width, h = cvs.height;
  g.fillStyle = "#060911";
  g.fillRect(0, 0, w, h);
  const { envelope, duration, silences } = state.silenceState;
  if (!envelope.length || !duration) {
    g.fillStyle = "#64748b";
    g.font = "12px sans-serif";
    g.fillText("Load a voice/video track to scan silent pauses (RMS dB).", 16, h / 2 + 4);
    return;
  }
  for (const seg of silences) {
    const x0 = (seg.start / duration) * w;
    const x1 = (seg.end / duration) * w;
    g.fillStyle = "rgba(239, 68, 68, 0.32)";
    g.fillRect(x0, 0, Math.max(2, x1 - x0), h);
  }
  g.fillStyle = "#38bdf8";
  const mid = h / 2;
  for (let i = 0; i < envelope.length; i++) {
    const x = (i / envelope.length) * w;
    const amp = Math.min(1, envelope[i] * 2.2) * (h * 0.44);
    g.fillRect(x, mid - amp, Math.max(1, w / envelope.length), Math.max(1, amp * 2));
  }
}

async function analyzeSilenceAudio(file) {
  const lbl = document.getElementById("silFileLbl");
  const cntEl = document.getElementById("silCountBadge");
  const savEl = document.getElementById("silSavedBadge");
  if (!file) return;
  const threshDb = Number(document.getElementById("silThreshNum")?.value || -34);
  const minMs = Number(document.getElementById("silMinMsNum")?.value || 420);
  const padMs = Number(document.getElementById("silPadMsNum")?.value || 80);
  const threshAmp = Math.pow(10, threshDb / 20);
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const data = buf.getChannelData(0);
    const win = Math.max(256, Math.floor(buf.sampleRate * 0.02));
    const bins = Math.floor(data.length / win);
    const env = [];
    const silences = [];
    let silStart = -1;
    for (let b = 0; b < bins; b++) {
      let sumSq = 0;
      const off = b * win;
      for (let i = 0; i < win; i++) { const v = data[off + i]; sumSq += v * v; }
      const rms = Math.sqrt(sumSq / win);
      env.push(rms);
      const t = (off / buf.sampleRate);
      if (rms < threshAmp) {
        if (silStart < 0) silStart = t;
      } else if (silStart >= 0) {
        if ((t - silStart) * 1000 >= minMs) {
          const s = silStart + padMs / 1000;
          const e = t - padMs / 1000;
          if (e > s + 0.06) silences.push({ start: Number(s.toFixed(2)), end: Number(e.toFixed(2)) });
        }
        silStart = -1;
      }
    }
    if (silStart >= 0 && (buf.duration - silStart) * 1000 >= minMs) {
      const s = silStart + padMs / 1000;
      if (buf.duration > s + 0.06) silences.push({ start: Number(s.toFixed(2)), end: Number(buf.duration.toFixed(2)) });
    }
    const trimmed = silences.reduce((a, b) => a + (b.end - b.start), 0);
    state.silenceState = { file, fileName: file.name, duration: buf.duration, envelope: env, silences, trimmedSec: trimmed };
    if (lbl) lbl.textContent = `${file.name} (${buf.duration.toFixed(1)}s)`;
    if (cntEl) cntEl.textContent = `${silences.length} pause(s) detected`;
    if (savEl) savEl.textContent = `${trimmed.toFixed(2)}s trimmed`;
    drawSilenceWaveform();
  } catch (err) {
    rhythmStatus(`Silence scan error: ${err.message}`, true);
  } finally {
    ctx.close().catch(() => {});
  }
}

function wireSilenceRemover() {
  const inp = document.getElementById("silAudioFile");
  const rescan = document.getElementById("silAnalyzeBtn");
  const cutBtn = document.getElementById("silCutBtn");
  if (!inp || inp.dataset.wired) return;
  inp.dataset.wired = "1";
  inp.onchange = () => { if (inp.files && inp.files[0]) analyzeSilenceAudio(inp.files[0]); };
  if (rescan) rescan.onclick = () => { if (state.silenceState.file) analyzeSilenceAudio(state.silenceState.file); };
  if (cutBtn) {
    cutBtn.onclick = () => {
      if (!state.connected) return rhythmStatus("Connect EffectCraft first via launch-visual-browser.bat.", true);
      if (!state.silenceState.silences.length) return rhythmStatus("Scan a file with pauses first.", true);
      runWithActionLock("cutSilences", async () => {
        const ripple = document.getElementById("silRippleChk")?.checked !== false;
        const r = await fetch("/api/rhythm/cut-silences", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ segments: state.silenceState.silences, ripple })
        });
        const d = await r.json();
        rhythmStatus(d.ok ? d.message : (d.error || "Silence cut failed."), !d.ok);
      });
    };
  }
  drawSilenceWaveform();
}

function wireQuickBgRemover() {
  const statusEl = document.getElementById("camRotoStatus");
  const runPreset = (id) => {
    if (!state.connected) { if (statusEl) statusEl.textContent = "Connect EffectCraft first via launch-visual-browser.bat."; return; }
    runWithActionLock(`bgrem_${id}`, async () => {
      const r = await fetch("/api/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, vars: {} }) });
      const d = await r.json();
      if (statusEl) statusEl.textContent = d.ok ? (d.message || `Applied ${id}.`) : (d.error || "Failed.");
    });
  };
  const aiBtn = document.getElementById("bgRemAiBtn");
  const keyBtn = document.getElementById("bgRemKeyBtn");
  const grnBtn = document.getElementById("bgRemGreenBtn");
  const jmpBtn = document.getElementById("bgRemJumpSilenceBtn");
  if (aiBtn) aiBtn.onclick = () => runPreset("roto_bg_remover_studio");
  if (keyBtn) keyBtn.onclick = () => runPreset("roto_spill_lightwrap");
  if (grnBtn) grnBtn.onclick = () => runPreset("roto_isolate_to_greenscreen");
  if (jmpBtn) jmpBtn.onclick = () => {
    switchView("rhythm");
    document.getElementById("silenceCard")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
}

init();
