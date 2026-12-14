// EffectCraft Studio Hub 1.0.0 — All-in-One Dockable ScriptUI Panel & Visual Preset Browser
// Covers Typography, Motion & Rigging, Cinematography, Trending/CapCut VFX, and Transitions
// with CapCut-style visual preview thumbnails and 1-click Try / Keep / Revert workflow.

(function (thisObj) {
  // ==STUDIO_CORE_START==
  var APP_KEY = "EffectCraftStudioHub";
  var DEFAULT_PLUGINS_HINT = "E:/after effects plugins/dist/Plug-ins";
  var DEFAULT_MEDIA_HINT = "E:/after effects plugins/assets/media/starter";
  var DEFAULT_TEXTURE_HINT = "E:/after effects plugins/assets/textures/editorial";
  var DEFAULT_LUTS_HINT = "E:/after effects plugins/assets/luts";
  var DEFAULT_SFX_HINT = "E:/after effects plugins/assets/sfx";

  var C = {
    bg: [0.095, 0.10, 0.115, 1],
    card: [0.145, 0.155, 0.18, 1],
    cardHover: [0.18, 0.195, 0.23, 1],
    cardSel: [0.16, 0.24, 0.34, 1],
    well: [0.065, 0.07, 0.08, 1],
    border: [0.24, 0.26, 0.30, 1],
    accent: [0.22, 0.72, 0.98, 1],
    mint: [0.26, 0.86, 0.62, 1],
    amber: [0.98, 0.68, 0.24, 1],
    pink: [0.96, 0.32, 0.56, 1],
    text: [0.90, 0.92, 0.95, 1],
    muted: [0.56, 0.60, 0.67, 1]
  };

  var CATEGORIES = [
    "All",
    "Templates",
    "Creator Styles",
    "Typography",
    "Motion & Rig",
    "Cinematography",
    "Trending & VFX",
    "Transitions"
  ];

  // ---------------------------------------------------------------------------
  // Parameter & Schema Helpers (100% ES3 / ExtendScript compatible)
  // ---------------------------------------------------------------------------
  var _PANEL_VARS = null;

  function _readStudioVarRaw(key) {
    try {
      if (_PANEL_VARS && _PANEL_VARS[key] !== undefined && _PANEL_VARS[key] !== "") {
        return _PANEL_VARS[key];
      }
    } catch (ignore) {}
    try {
      if (typeof __STUDIO_VARS === "object" && __STUDIO_VARS && __STUDIO_VARS[key] !== undefined && __STUDIO_VARS[key] !== "") {
        return __STUDIO_VARS[key];
      }
    } catch (ignore) {}
    return undefined;
  }

  function vStr(key, defVal) {
    var raw = _readStudioVarRaw(key);
    return raw !== undefined ? String(raw) : defVal;
  }

  function studioVar(key, fallback) { return vStr(key, fallback); }

  function vNum(key, defVal, minV, maxV) {
    var raw = vStr(key, "");
    if (raw === "") return defVal;
    var n = Number(raw);
    if (isNaN(n)) return defVal;
    if (minV !== undefined && n < minV) n = minV;
    if (maxV !== undefined && n > maxV) n = maxV;
    return n;
  }

  function vBool(key, defVal) {
    var v = _readStudioVarRaw(key);
    if (v !== undefined) {
      if (typeof v === "boolean") return v;
      var s = String(v).toLowerCase();
      if (s === "false" || s === "0" || s === "no") return false;
      return Boolean(v);
    }
    return !!defVal;
  }

  function vColHex(key, defHex) {
    var h = vStr(key, defHex);
    return /^#[0-9a-fA-F]{6}$/.test(h) ? h.toUpperCase() : String(defHex || "#FFFFFF").toUpperCase();
  }

  function hexToRgb01(hex) {
    var m = String(hex || "#FFFFFF").replace("#", "");
    if (m.length !== 6) return [1, 1, 1];
    return [
      parseInt(m.substr(0, 2), 16) / 255.0,
      parseInt(m.substr(2, 2), 16) / 255.0,
      parseInt(m.substr(4, 2), 16) / 255.0
    ];
  }

  function vColRgb(key, defHex) {
    return hexToRgb01(vColHex(key, defHex));
  }

  function vColRgba(key, defHex) {
    var c = vColRgb(key, defHex);
    return [c[0], c[1], c[2], 1.0];
  }

  function vSelIndex(key, options, defIdx) {
    var s = vStr(key, "");
    if (s === "") return defIdx || 0;
    for (var i = 0; i < options.length; i++) {
      if (String(options[i]) === s || String(i) === s) return i;
    }
    var n = Number(s);
    return !isNaN(n) ? Math.max(0, Math.min(options.length - 1, Math.round(n))) : (defIdx || 0);
  }

  function fText(key, label, defVal) { return { key: key, label: label, type: "text", def: defVal, group: "Text & Copy" }; }
  function fColor(key, label, defHex) { return { key: key, label: label, type: "color", def: defHex, group: "Colors" }; }
  function fNum(key, label, defVal, minV, maxV, stepV, grp) {
    return { key: key, label: label, type: "range", def: defVal, min: minV, max: maxV, step: stepV || 1, group: grp || "Layout & Motion" };
  }
  function fBool(key, label, defVal, grp) { return { key: key, label: label, type: "toggle", def: !!defVal, group: grp || "Effects & Polish" }; }
  function fSel(key, label, defVal, options, grp) {
    return { key: key, label: label, type: "select", def: defVal, options: options, group: grp || "Effects & Polish" };
  }
  function fMedia(key, label) { return { key: key, label: label, type: "media", def: "", group: "Media Slots" }; }
  function fHint(field, isSimple, hintText, sLabel) {
    field.simple = !!isSimple;
    if (hintText) field.hint = hintText;
    field.simpleLabel = sLabel || field.label;
    return field;
  }

  // ---------------------------------------------------------------------------
  // Host & Optimization Helpers (cached imports, easing, styles)
  // ---------------------------------------------------------------------------
  function unitSize(comp) { return Math.min(comp.width, comp.height); }
  function speedDur(baseSec) { return Math.max(0.05, baseSec / vNum("animSpeed", 1.0, 0.25, 3.0)); }
  function fontScaleFactor() { return vNum("fontScale", 100, 40, 220) / 100.0; }
  function cardScaleFactor() { return vNum("cardScale", 100, 40, 200) / 100.0; }

  function activeComp() {
    var c = app.project ? app.project.activeItem : null;
    if (!(c instanceof CompItem)) {
      throw new Error("Open or select a composition first.");
    }
    return c;
  }

  function easeAll(prop, inInfl, outInfl) {
    try {
      var n = prop.numKeys;
      if (!n || n < 2) return;
      var iInf = inInfl || 84;
      var oInf = outInfl || 84;
      for (var k = 1; k <= n; k++) {
        var inK = (k === 1) ? 18 : (k === n ? iInf : 65);
        var outK = (k === 1) ? oInf : (k === n ? 18 : 65);
        prop.setTemporalEaseAtKey(k, [new KeyframeEase(0, inK)], [new KeyframeEase(0, outK)]);
      }
    } catch (ignore) {}
  }

  function safeSetValue(comp, prop, val) {
    if (!prop) return;
    try {
      if (prop.numKeys && prop.numKeys > 0) {
        var t = (comp && comp.time !== undefined) ? comp.time : 0;
        prop.setValueAtTime(t, val);
      } else {
        prop.setValue(val);
      }
    } catch (e) {
      try { prop.setValue(val); } catch (ignore) {}
    }
  }

  function fitCover(comp, layer, padPx) {
    var lw = Math.max(1, layer.width || comp.width);
    var lh = Math.max(1, layer.height || comp.height);
    var p = padPx || 0;
    var sc = Math.max((comp.width + p) / lw, (comp.height + p) / lh) * 100;
    safeSetValue(comp, layer.transform.position, [comp.width * 0.5, comp.height * 0.5]);
    safeSetValue(comp, layer.transform.scale, [sc, sc]);
    return sc;
  }

  function fitBox(layer, boxW, boxH) {
    var lw = Math.max(1, layer.width || boxW);
    var lh = Math.max(1, layer.height || boxH);
    var sc = Math.max(boxW / lw, boxH / lh) * 100;
    var hostComp = null;
    try { hostComp = layer.containingComp || app.project.activeItem; } catch (ignore) {}
    safeSetValue(hostComp, layer.transform.scale, [sc, sc]);
    var mw = Math.max(8, Math.min(lw - 2, (boxW * 100) / sc));
    var mh = Math.max(8, Math.min(lh - 2, (boxH * 100) / sc));
    try {
      app.run("layer.addMask", {
        layer: layer.id,
        shape: "rounded",
        rect: [lw * 0.5 - mw * 0.5, lh * 0.5 - mh * 0.5, mw, mh]
      });
    } catch (ignore) {}
    return sc;
  }

  function findProjectItemById(id) {
    for (var i = 1; i <= app.project.numItems; i++) {
      if (app.project.item(i).id === id) return app.project.item(i);
    }
    return null;
  }

  function findProjectFootageByPath(filePath) {
    var want = String(filePath || "").replace(/\\/g, "/").toLowerCase();
    if (!want || !app.project) return null;
    for (var i = 1; i <= app.project.numItems; i++) {
      var it = app.project.item(i);
      try {
        if (it && it.file) {
          var p = String(it.file.fsName || it.file).replace(/\\/g, "/").toLowerCase();
          if (p === want) return it;
        }
      } catch (ignore) {}
    }
    return null;
  }

  function addNullRig(comp, x, y, name) {
    var rig = comp.layers.addNull();
    rig.name = name || "Studio Rig";
    rig.transform.anchorPoint.setValue([0, 0]);
    rig.transform.position.setValue([x, y]);
    return rig;
  }

  function resolveStarterPath(fileName) {
    var override = studioVar("mediaPath", "");
    if (override && !fileName) return override.replace(/\\/g, "/");
    var base = studioVar("mediaDir", DEFAULT_MEDIA_HINT).replace(/\\/g, "/");
    try {
      if (app.settings && app.settings.haveSetting(APP_KEY, "mediaDir")) {
        var s = app.settings.getSetting(APP_KEY, "mediaDir");
        if (s) base = s.replace(/\\/g, "/");
      }
    } catch (ignore) {}
    return base.replace(/\/+$/, "") + "/" + fileName;
  }

  function normalizeMediaPath(filePath) {
    return String(filePath || "").replace(/^\s*["']+|["']+\s*$/g, "").replace(/\\/g, "/");
  }

  function resolveMediaSlot(slotKey, fallbackStarter) {
    var slotPath = vStr(slotKey, "");
    if (slotPath) return normalizeMediaPath(slotPath);
    var globalPath = vStr("mediaPath", "");
    if (globalPath && slotKey === "mediaPath") return normalizeMediaPath(globalPath);
    return resolveStarterPath(fallbackStarter);
  }

  function resolveSfxPath(fileName) {
    var base = studioVar("sfxDir", DEFAULT_SFX_HINT).replace(/\\/g, "/");
    return base.replace(/\/+$/, "") + "/" + fileName;
  }

  function resolveEditorialTexture(texFile) {
    var base = studioVar("textureDir", "");
    if (!base) base = DEFAULT_TEXTURE_HINT;
    var p = normalizeMediaPath(base).replace(/\/+$/, "") + "/" + texFile;
    if (typeof File === "function") {
      try {
        if (!new File(p).exists) {
          var mediaBase = studioVar("mediaDir", DEFAULT_MEDIA_HINT).replace(/\\/g, "/").replace(/\/starter\/?$/, "");
          var alt = mediaBase.replace(/\/+$/, "") + "/textures/editorial/" + texFile;
          if (new File(alt).exists) p = alt;
        }
      } catch (ignore) {}
    }
    return p;
  }

  function addEditorialTextureOverlay(c, texFile, name, blendMode, opacityPct, parentLayer, fitW, fitH) {
    var texPath = resolveEditorialTexture(texFile);
    var layer = importMediaToComp(c, texPath, false);
    if (!layer) return null;
    if (name) layer.name = name;
    if (parentLayer) {
      layer.parent = parentLayer;
      try { layer.transform.position.setValue([0, 0]); } catch (ignore) {}
      if (fitW && fitH) fitBox(layer, fitW, fitH);
    } else {
      fitCover(c, layer, 0);
    }
    if (blendMode) {
      try { app.run("layer.setBlendMode", { layers: [layer.id], mode: blendMode }); } catch (ignore) {}
    }
    if (opacityPct !== undefined) {
      try { layer.transform.opacity.setValue(opacityPct); } catch (ignore) {}
    }
    return layer;
  }

  function setTextTracking(layer, trackingVal) {
    if (!layer) return;
    try {
      var tp = layer.property("ADBE Text Properties");
      if (!tp) return;
      var doc = tp.property("ADBE Text Document");
      var td = doc.value;
      td.tracking = trackingVal;
      doc.setValue(td);
    } catch (ignore) {}
  }

  function applyEditorialPolish(c, layer, opts) {
    opts = opts || {};
    if (!layer) return;
    var maxW = Math.round(c.width * (c.width < c.height ? 0.92 : 0.88));
    if (opts.cardW && opts.cardW > maxW) {
      var fitPct = Math.max(55, Math.min(100, Math.round((maxW / opts.cardW) * 100)));
      safeSetValue(c, layer.transform.scale, layer.threeDLayer ? [fitPct, fitPct, 100] : [fitPct, fitPct]);
    }
    if (opts.padY && c.height > c.width) {
      try {
        var curP = layer.transform.position.value;
        var safeY = Math.max(Math.round(c.height * 0.14), Math.min(Math.round(c.height * 0.86), curP[1]));
        if (curP.length >= 3) safeSetValue(c, layer.transform.position, [curP[0], safeY, curP[2]]);
        else safeSetValue(c, layer.transform.position, [curP[0], safeY]);
      } catch (ignore) {}
    }
  }

  function importSfxToComp(comp, wavPathOrName, startAtSec, gainDb) {
    var p = normalizeMediaPath(wavPathOrName);
    if (p.indexOf("/") < 0 && p.indexOf(":") < 0) p = resolveSfxPath(p);
    var l = importMediaToComp(comp, p, false);
    if (!l) throw new Error("Missing SFX audio asset: " + p);
    if (startAtSec !== undefined) {
      try { l.startTime = Math.max(0, Number(startAtSec)); } catch (ignore) {}
    }
    if (gainDb !== undefined) {
      try {
        var ag = l.property("ADBE Audio Group");
        if (ag) ag.property("ADBE Audio Levels").setValue([gainDb, gainDb]);
      } catch (ignore) {}
    }
    return l;
  }

  function importMediaToComp(comp, filePath, placeBottom) {
    var norm = normalizeMediaPath(filePath);
    if (!norm) return null;
    try {
      var existing = findProjectFootageByPath(norm);
      var item = existing;
      if (!item) {
        var res = app.run("file.import", { paths: [norm], addToComp: false });
        var id = res && res.items && res.items.length > 0 ? res.items[0] : null;
        item = id ? findProjectItemById(id) : null;
      }
      if (!item) return null;
      var layer = comp.layers.add(item);
      if (placeBottom) layer.moveToEnd();
      return layer;
    } catch (e) {
      return null;
    }
  }

  function applyOpticsBlurDark(comp, layer, defBlur, defDarkPct) {
    var blurAmt = vNum("bgBlur", defBlur || 0, 0, 120);
    if (blurAmt > 0.5) {
      try {
        var bl = layer.effect.addProperty("ec.blur.gaussian");
        bl.property(1).setValue(blurAmt);
      } catch (ignore) {}
    }
    var darkPct = vNum("bgDark", defDarkPct || 0, 0, 95);
    if (darkPct > 1) {
      var scrim = comp.layers.addSolid([0.02, 0.03, 0.06], "Backdrop Dim Scrim", comp.width, comp.height, 1, comp.duration);
      scrim.moveBefore(layer);
      scrim.transform.opacity.setValue(darkPct);
    }
  }

  function ensurePlateMedia(comp, defaultStarterFile, opts) {
    opts = opts || {};
    var customMedia = studioVar("mediaPath", "");
    var chosen = null;
    if (customMedia) {
      var impCustom = importMediaToComp(comp, customMedia, true);
      if (impCustom) {
        if (!opts.noCover) fitCover(comp, impCustom, opts.pad || 0);
        chosen = impCustom;
      }
    }
    if (!chosen && !opts.forceStarter) {
      var ig = opts.ignoreLayer || null;
      if (comp.selectedLayers && comp.selectedLayers.length > 0 && comp.selectedLayers[0] !== ig && !comp.selectedLayers[0].adjustmentLayer) {
        chosen = comp.selectedLayers[0];
      } else if (comp.numLayers > 0) {
        for (var li = comp.numLayers; li >= 1; li--) {
          var cand = comp.layer(li);
          if (cand && cand !== ig && !cand.adjustmentLayer) { chosen = cand; break; }
        }
      }
    }
    if (!chosen && defaultStarterFile) {
      var p = resolveStarterPath(defaultStarterFile);
      var imp = importMediaToComp(comp, p, true);
      if (imp) {
        if (!opts.noCover) fitCover(comp, imp, opts.pad || 0);
        chosen = imp;
      }
    }
    if (!chosen) {
      var col = opts.fallbackColor || [0.06, 0.08, 0.13];
      chosen = comp.layers.addSolid(col, opts.fallbackName || "Studio Backdrop", comp.width, comp.height, 1, comp.duration);
      chosen.moveToEnd();
    }
    if (opts.applyBackdropOptics) {
      applyOpticsBlurDark(comp, chosen, opts.defBlur || 0, opts.defDark || 0);
    }
    return chosen;
  }

  function maybeDropShadow(layer, defOn) {
    if (!vBool("enableShadow", defOn === undefined ? true : defOn)) return;
    try { app.run("layer.style.add", { style: "dropShadow", layers: [layer.id] }); } catch (ignore) {}
  }

  function maybeOuterGlow(layer, defOn) {
    if (!vBool("enableGlow", !!defOn)) return;
    try { app.run("layer.style.add", { style: "outerGlow", layers: [layer.id] }); } catch (ignore) {}
  }

  function addTrimAnimation(comp, pathRes, t0, dur, reverse) {
    if (!pathRes || !pathRes.layer) return null;
    var l = findLayerByIdOrName(comp, pathRes.layer);
    if (!l) return null;
    var trimRes = app.run("layer.addShapeItem", { layer: pathRes.layer, group: pathRes.group, kind: "trim" });
    var contents = l.property("ADBE Root Vectors Group");
    var grp = contents ? contents.property(1) : null;
    var sub = grp ? grp.property(2) : null;
    var tr = null;
    if (sub) {
      for (var i = 1; i <= sub.numProperties; i++) {
        if (String(sub.property(i).name).indexOf("Trim") >= 0) {
          tr = sub.property(i);
          break;
        }
      }
    }
    if (tr) {
      var prop = reverse ? tr.property(1) : tr.property(2);
      prop.setValueAtTime(t0, reverse ? 100 : 0);
      prop.setValueAtTime(t0 + speedDur(dur || 0.65), reverse ? 0 : 100);
      easeAll(prop, 85, 78);
    }
    return { layer: l, trim: trimRes };
  }

  function selectedOrFirstLayer(comp) {
    if (comp.selectedLayers && comp.selectedLayers.length > 0) {
      return comp.selectedLayers;
    }
    if (comp.numLayers > 0) {
      return [comp.layer(comp.numLayers)];
    }
    var customMedia = studioVar("mediaPath", "");
    if (customMedia) {
      var ml = importMediaToComp(comp, customMedia, false);
      if (ml) {
        fitCover(comp, ml, 0);
        return [ml];
      }
    }
    throw new Error("Comp has no layers yet. Drop a photo/video first (or click 'Drop Sample Clip').");
  }

  function setSliderControl(layer, name, val) {
    var fx = layer.effect.addProperty("ec.control.slider");
    fx.name = name;
    fx.property(1).setValue(val);
    return fx;
  }

  var _pluginsCacheOk = false;

  function getLoadedPluginMap() {
    var map = {};
    try {
      var res = app.run("effect.plugins.list", {});
      var list = res && res.plugins ? res.plugins : [];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id) map[list[i].id] = true;
      }
    } catch (e) {}
    return map;
  }

  function hasPluginLoaded(id) {
    return !!getLoadedPluginMap()[id];
  }

  function hasCorePlugins(map) {
    return Boolean(
      map["ecfx.pencil-sketch"] && map["ecfx.mirror-kaleido"] && map["ecfx.fisheye-lens"] &&
      map["ecfx.film-halation"] && map["ecfx.pro-enhance"] && map["ecfx.pro-morph-blur"] &&
      map["ecfx.light-sweep"] && map["ecfx.extrude-3d"] && map["ecfx.saber-energy"] &&
      map["ecfx.sapphire-glint"] && map["ecfx.cosmo-beauty"] &&
      map["ecfx.deep-glow"] && map["ecfx.pixel-sorter"] && map["ecfx.slit-scan"]
    );
  }

  function tryAutoLoadPlugins() {
    if (_pluginsCacheOk) return true;
    var map = getLoadedPluginMap();
    if (hasCorePlugins(map)) { _pluginsCacheOk = true; return true; }
    var candidates = [];
    try {
      if (app.settings.haveSetting(APP_KEY, "pluginsDir")) {
        var s = app.settings.getSetting(APP_KEY, "pluginsDir");
        if (s) candidates.push(s);
      }
    } catch (e) {}
    candidates.push(DEFAULT_PLUGINS_HINT);
    for (var i = 0; i < candidates.length; i++) {
      try {
        app.run("effect.plugins.load", { folder: candidates[i] });
        if (hasCorePlugins(getLoadedPluginMap())) { _pluginsCacheOk = true; return true; }
      } catch (ignore) {}
    }
    return false;
  }

  function ensureWasmPlugin(id) {
    if (_pluginsCacheOk) return;
    if (hasPluginLoaded(id)) return;
    tryAutoLoadPlugins();
    if (!hasPluginLoaded(id)) {
      throw new Error("Load .wasm Plug-ins folder first (click 'Load .wasm' at top).");
    }
  }

  function addKeyedBurst(prop, t, peakVal, restVal, framesLead, framesTrail, fps) {
    var spd = vNum("animSpeed", 1.0, 0.25, 3.0);
    var dtIn = (framesLead / spd) / fps;
    var dtOut = (framesTrail / spd) / fps;
    prop.setValueAtTime(Math.max(0, t - dtIn), restVal);
    prop.setValueAtTime(t, peakVal);
    prop.setValueAtTime(t + dtOut, restVal);
  }

  function safeSetTextExpression(layer, expr) {
    var tg = layer.property("ADBE Text Properties");
    if (!tg) throw new Error("Select a Text layer.");
    var doc = tg.property("ADBE Text Document");
    if (!doc || !doc.canSetExpression) {
      throw new Error("Selected layer's Source Text does not support expressions.");
    }
    doc.expression = expr;
  }

  function safeAddEffect(layer, id, propsByIndex) {
    if (id.indexOf("ecfx.") === 0) ensureWasmPlugin(id);
    var fx = layer.effect.addProperty(id);
    if (propsByIndex) {
      for (var k in propsByIndex) {
        if (propsByIndex.hasOwnProperty(k)) {
          fx.property(Number(k)).setValue(propsByIndex[k]);
        }
      }
    }
    return fx;
  }

  function ensureTargetTextLayer(comp, defaultText) {
    var txtStr = vStr("headline", "");
    var fCol = vStr("textColor", "");
    var fSz = vNum("fontScale", 100, 40, 220);
    var posY = vNum("posY", -1, 5, 95);
    var l = null;
    if (comp.selectedLayers && comp.selectedLayers.length > 0 && comp.selectedLayers[0].property("ADBE Text Properties")) {
      l = comp.selectedLayers[0];
    } else {
      var u = unitSize(comp);
      var baseFs = Math.max(12, Math.round(u * 0.088 * (fSz / 100.0)));
      var py = posY > 0 ? Math.round(comp.height * (posY / 100.0)) : Math.round(comp.height * 0.52);
      l = addTextLayer(comp, {
        text: txtStr || defaultText || "STUDIO TITLE",
        name: "Studio Title",
        position: [comp.width * 0.5, py],
        size: baseFs,
        fill: fCol ? vColHex("textColor", "#FFFFFF") : "#FFFFFF",
        stroke: vColHex("strokeColor", "#09090B"),
        applyStroke: vNum("strokeWidth", 0, 0, 30) > 0,
        strokeWidth: vNum("strokeWidth", 0, 0, 30),
        strokeOverFill: false,
        justify: "center"
      });
      if (l) {
        maybeDropShadow(l, true);
        maybeOuterGlow(l, false);
        app.run("layer.select", { layers: [l.id] });
      }
      return l;
    }
    if (txtStr) {
      try {
        var d = l.property("ADBE Text Properties").property("ADBE Text Document");
        d.setValue(txtStr);
      } catch (ignore) {}
    }
    var bfText = vStr("brandFont", "");
    if (bfText) {
      try {
        var tdP = l.property("ADBE Text Properties").property("ADBE Text Document");
        var tdV = tdP.value;
        tdV.font = bfText;
        tdP.setValue(tdV);
      } catch (ignore) {}
    }
    if (posY > 0) l.transform.position.setValue([l.transform.position.value[0], Math.round(comp.height * (posY / 100.0))]);
    if (fSz !== 100) l.transform.scale.setValue([fSz, fSz]);
    maybeDropShadow(l, false);
    maybeOuterGlow(l, false);
    return l;
  }

  function findLayerByIdOrName(c, id, name) {
    if (id) {
      for (var i = 1; i <= c.numLayers; i++) {
        if (c.layer(i).id === id) return c.layer(i);
      }
    }
    return name ? c.layer(name) : null;
  }

  function addShapeLayer(c, opts) {
    var res = app.run("layer.newShape", opts);
    return findLayerByIdOrName(c, res && res.layer, opts.name);
  }

  function addTextLayer(c, opts) {
    var bf = vStr("brandFont", vStr("fontFamily", ""));
    if (bf && opts && !opts.font) opts.font = bf;
    var res = app.run("layer.newText", opts);
    return findLayerByIdOrName(c, res && res.layer, opts.name);
  }

  function offsetVec2Prop(prop, dx, dy) {
    if (prop.numKeys > 0) {
      for (var k = 1; k <= prop.numKeys; k++) {
        var v = prop.keyValue(k);
        prop.setValueAtKey(k, [v[0] + dx, v[1] + dy]);
      }
    } else {
      var cur = prop.value;
      prop.setValue([cur[0] + dx, cur[1] + dy]);
    }
  }

  // ---------------------------------------------------------------------------
  // Curated 1-Click Presets & Recipes across all design categories
  // ---------------------------------------------------------------------------
  function makeTextSchema(defHead, defTextCol, defStrokeW, extraFields) {
    var out = [
      fText("headline", "Title Text", defHead || "STUDIO TITLE"),
      fColor("textColor", "Fill Color", defTextCol || "#FFFFFF"),
      fColor("strokeColor", "Stroke Color", "#09090B"),
      fNum("strokeWidth", "Stroke Width", defStrokeW || 0, 0, 24, 1, "Typography"),
      fNum("fontScale", "Text Size %", 100, 45, 220, 5, "Layout & Motion"),
      fNum("posY", "Vertical Y %", 52, 8, 92, 1, "Layout & Motion"),
      fBool("enableShadow", "Drop Shadow", true),
      fBool("enableGlow", "Outer Neon Glow", false)
    ];
    if (extraFields) {
      for (var i = 0; i < extraFields.length; i++) out.push(extraFields[i]);
    }
    return out;
  }

  var ITEMS = [
    // === TYPOGRAPHY (25 Fully Customizable Presets) ===
    {
      id: "type_bounce_words",
      name: "Kinetic Bounce Words",
      category: "Typography",
      kind: "type",
      colors: [C.accent, C.mint],
      desc: "Word-by-word bouncy pop animation with customizable text, colors, stroke, shadow & neon glow.",
      guide: {
        summary: "High-energy word-by-word bounce entrance modeled on viral Reels & YouTube Shorts hooks.",
        layersInfo: "Uses selected Text layer (or creates 'Studio Title') + bounceInWords animator + optional Drop Shadow & Outer Glow.",
        howToUse: "Customize headline, text color, outline, size & vertical safe-zone %, then click Preview or Apply.",
        proTip: "Set Stroke Width to 6-10 and enable Drop Shadow so white captions stay readable over bright footage."
      },
      schema: makeTextSchema("KINETIC MOTION", "#FFFFFF", 4),
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "KINETIC MOTION");
        app.run("layer.applyTextPreset", { layer: l.id, preset: "bounceInWords" });
        return "Applied Kinetic Bounce Words.";
      }
    },
    {
      id: "type_fade_up",
      name: "Fade Up Clean",
      category: "Typography",
      kind: "type",
      colors: [C.text, C.accent],
      desc: "Minimal editorial per-character upward slide & fade reveal.",
      guide: {
        summary: "Clean Apple/editorial typography reveal ideal for minimalist openers, essays, and lower captions.",
        layersInfo: "Targets selected or newly spawned Text layer with fadeUpCharacters text animator & custom styling.",
        howToUse: "Set custom text copy, font size %, and vertical Y placement; applies cleanly at your current playhead time.",
        proTip: "Pair with 50% vertical position over a slightly darkened B-roll plate for instant doc opener clarity."
      },
      schema: makeTextSchema("CLEAN TITLE", "#F8FAFC", 0),
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "CLEAN TITLE");
        app.run("layer.applyTextPreset", { layer: l.id, preset: "fadeUpCharacters" });
        return "Applied Fade Up Characters.";
      }
    },
    {
      id: "type_tracking_in",
      name: "Cinema Tracking In",
      category: "Typography",
      kind: "type",
      colors: [C.amber, C.text],
      desc: "Wide luxury / trailer letter-spacing settle with optional glow and shadow.",
      guide: {
        summary: "Luxury film trailer / documentary chapter tracking reveal that pulls wide spacing smoothly to center.",
        layersInfo: "Text layer + trackingIn letter-spacing animator + optional shadow/glow layer styles.",
        howToUse: "Use uppercase short titles (2-4 words) for best theatrical tracking spread.",
        proTip: "Enable Outer Neon Glow with subtle warm cream/amber text for an authentic 35mm cinema title card."
      },
      schema: makeTextSchema("CINEMA TITLE", "#FFFBEB", 0),
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "CINEMA TITLE");
        app.run("layer.applyTextPreset", { layer: l.id, preset: "trackingIn" });
        return "Applied Tracking In.";
      }
    },
    {
      id: "type_typewriter",
      name: "Typewriter Cursor",
      category: "Typography",
      kind: "type",
      colors: [C.mint, C.text],
      desc: "Live blinking terminal typewriter expression with adjustable typing speed (chars/sec) and cursor glyph.",
      guide: {
        summary: "Retro computer / case-file investigative typing reveal with a real blinking cursor.",
        layersInfo: "Text layer + 'Chars Per Sec' Expression Slider + live Source Text typewriter expression.",
        howToUse: "Adjust Chars Per Sec (4 = suspenseful doc pace, 16 = fast tech) and Cursor Symbol ('|' or '_').",
        proTip: "After applying, you can re-time typing speed anytime inside EffectCraft's Effect Controls slider."
      },
      schema: makeTextSchema("TYPING EFFECT...", "#E2E8F0", 0, [
        fNum("cps", "Typing Speed (cps)", 10, 2, 40, 1, "Layout & Motion"),
        fText("cursorChar", "Cursor Symbol", "|")
      ]),
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "TYPING EFFECT...");
        var cpsVal = vNum("cps", 10, 2, 40);
        var curSym = vStr("cursorChar", "|");
        setSliderControl(l, "Chars Per Sec", cpsVal);
        var expr =
          'var txt = (typeof value === "string") ? value : (value && typeof value.text === "string" ? value.text : String(value));\n' +
          'var cps = effect("Chars Per Sec")("Slider");\n' +
          'var t = Math.max(0, time - inPoint);\n' +
          'var n = Math.min(txt.length, Math.floor(t * cps));\n' +
          'var cur = ' + JSON.stringify(curSym) + ';\n' +
          'var blink = (n < txt.length || Math.floor(time * 2) % 2 === 0) ? cur : "";\n' +
          'txt.substr(0, n) + blink;';
        safeSetTextExpression(l, expr);
        return "Added Typewriter Cursor on " + l.name + ".";
      }
    },
    {
      id: "type_counter",
      name: "Animated Number Counter",
      category: "Typography",
      kind: "type",
      colors: [C.mint, C.amber],
      desc: "Smooth eased metric counter with custom start/end numbers, prefix ($, +) and suffix (%, K, M).",
      guide: {
        summary: "Infographic stat counter (revenue, followers, percentages, years) with comma formatting and smooth easing.",
        layersInfo: "Text layer + 'Counter Value' Slider Control keyframed with Bezier ease + formatting expression.",
        howToUse: "Set Start Number, End Number, Prefix (e.g. '$') and Suffix (e.g. 'K+'), plus Count Duration.",
        proTip: "Adjust the second keyframe on the timeline or use Prefix/Suffix to turn numbers into '$1,000,000' or '98%'."
      },
      schema: [
        fNum("startVal", "Start Number", 0, -1000000, 1000000, 1, "Text & Copy"),
        fNum("endVal", "End Number", 1000, -1000000, 1000000, 10, "Text & Copy"),
        fText("prefix", "Prefix (e.g. $, +)", "$"),
        fText("suffix", "Suffix (e.g. %, K)", ""),
        fNum("animSpeed", "Count Speed x", 1.0, 0.25, 3.0, 0.1, "Layout & Motion"),
        fColor("textColor", "Number Color", "#34D399"),
        fNum("fontScale", "Text Size %", 115, 45, 220, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 52, 8, 92, 1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "0");
        var sVal = vNum("startVal", 0);
        var eVal = vNum("endVal", 1000);
        var pfx = vStr("prefix", "$");
        var sfx = vStr("suffix", "");
        var sl = setSliderControl(l, "Counter Value", sVal);
        var p = sl.property(1);
        p.setValueAtTime(c.time, sVal);
        p.setValueAtTime(c.time + speedDur(1.5), eVal);
        easeAll(p, 86, 72);
        var expr =
          'var v = Math.round(effect("Counter Value")("Slider"));\n' +
          'var s = String(v).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");\n' +
          JSON.stringify(pfx) + ' + s + ' + JSON.stringify(sfx) + ';';
        safeSetTextExpression(l, expr);
        return "Created Animated Counter (" + pfx + eVal + sfx + ").";
      }
    },
    {
      id: "type_auto_pill",
      name: "Auto-Resizing Text Pill Box",
      category: "Typography",
      kind: "box",
      colors: [C.accent, C.pink],
      desc: "Creates an auto-sizing rounded background pill behind any text layer that grows as you edit the text.",
      guide: {
        summary: "Responsive UI caption backing pill driven by sourceRectAtTime() so resizing text auto-fits the background.",
        layersInfo: "Text layer ('Box Padding' slider) + parented Rounded Shape layer linked via live bounding-box expressions.",
        howToUse: "Customize label text, pill background fill, text color, padding px, and box opacity.",
        proTip: "Edit the Source Text directly in EffectCraft later — the rounded pill automatically expands to fit!"
      },
      schema: makeTextSchema("AUTO PILL LABEL", "#FFFFFF", 0, [
        fColor("cardColor", "Pill Fill Color", "#111827"),
        fNum("padding", "Padding px", 20, 4, 80, 2, "Layout & Motion"),
        fNum("pillOpacity", "Pill Opacity %", 92, 10, 100, 2, "Colors")
      ]),
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "AUTO PILL LABEL");
        var padVal = vNum("padding", 20, 4, 80);
        setSliderControl(l, "Box Padding", padVal);
        var shp = addShapeLayer(c, {
          kind: "rounded",
          name: l.name + " Pill BG",
          size: [300, 90],
          fill: vColHex("cardColor", "#111827")
        });
        shp.moveAfter(l);
        shp.parent = l;
        shp.transform.opacity.setValue(vNum("pillOpacity", 92, 10, 100));
        maybeDropShadow(shp, true);
        var rect = shp.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group").property(1);
        var sz = rect.property("ADBE Vector Rect Size");
        var pos = rect.property("ADBE Vector Rect Position");
        sz.expression =
          'var t = thisComp.layer("' + l.name + '");\n' +
          'var r = t.sourceRectAtTime(time, false);\n' +
          'var p = t.effect("Box Padding")("Slider");\n' +
          '[r.width + p * 2, r.height + p * 1.1];';
        pos.expression =
          'var t = thisComp.layer("' + l.name + '");\n' +
          'var r = t.sourceRectAtTime(time, false);\n' +
          '[r.left + r.width / 2, r.top + r.height / 2];';
        shp.transform.position.setValue([0, 0]);
        return "Linked Auto Text Box Pill behind " + l.name + ".";
      }
    },
    {
      id: "type_lower_third",
      name: "Modern Broadcast Lower Third",
      category: "Typography",
      kind: "box",
      colors: [C.accent, C.mint],
      desc: "1-click animated accent bar + Headline + Subtitle lower-third rig with full color, speed & Y position control.",
      guide: {
        summary: "Sleek interview/documentary speaker name & role lower-third with vertical accent bar reveal.",
        layersInfo: "Accent vertical bar (eased scale Y) + Headline (fadeUpCharacters) + Subtitle opacity fade.",
        howToUse: "Enter person/brand Name in Headline, Role in Subtitle, pick Accent Bar color, and adjust Vertical Y %.",
        proTip: "Set Vertical Y % around 78% for YouTube interviews or 68% for Instagram Reels to clear bottom UI captions."
      },
      schema: [
        fText("headline", "Speaker / Title", "CREATOR NAME"),
        fText("subtitle", "Role / Handle", "Motion Designer · Studio"),
        fColor("accentColor", "Accent Bar Color", "#38BDF8"),
        fColor("textColor", "Headline Color", "#FFFFFF"),
        fColor("subColor", "Subtitle Color", "#CBD5E1"),
        fNum("fontScale", "Text Size %", 100, 50, 200, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 78, 15, 90, 1, "Layout & Motion"),
        fNum("animSpeed", "Reveal Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var fSc = fontScaleFactor();
        var hSize = Math.max(12, Math.round(u * 0.055 * fSc));
        var sSize = Math.max(9, Math.round(u * 0.032 * fSc));
        var barH = Math.round(hSize * 1.9);
        var barW = Math.max(4, Math.round(u * 0.012));
        var bx = Math.round(c.width * 0.12);
        var by = Math.round(c.height * (vNum("posY", 78, 15, 90) / 100.0));

        var bar = addShapeLayer(c, {
          kind: "rounded",
          name: "LT Accent Bar",
          size: [barW, barH],
          fill: vColHex("accentColor", "#38BDF8"),
          position: [bx - barW * 2.4, by - Math.round(sSize * 0.15)]
        });
        if (bar) {
          bar.transform.scale.setValueAtTime(t0, [100, 0]);
          bar.transform.scale.setValueAtTime(t0 + speedDur(0.35), [100, 100]);
          easeAll(bar.transform.scale, 86, 76);
          maybeDropShadow(bar, true);
        }

        var title = addTextLayer(c, {
          text: vStr("headline", "CREATOR NAME"),
          name: "LT Headline",
          position: [bx, by - Math.round(sSize * 0.4)],
          size: hSize,
          fill: vColHex("textColor", "#FFFFFF"),
          justify: "left"
        });
        if (title) {
          app.run("layer.applyTextPreset", { layer: title.id, preset: "fadeUpCharacters" });
          maybeDropShadow(title, true);
        }

        var sub = addTextLayer(c, {
          text: vStr("subtitle", "Motion Designer · Studio"),
          name: "LT Subtitle",
          position: [bx, by + Math.round(sSize * 1.15)],
          size: sSize,
          fill: vColHex("subColor", "#CBD5E1"),
          justify: "left"
        });
        if (sub) {
          sub.transform.opacity.setValueAtTime(t0 + speedDur(0.15), 0);
          sub.transform.opacity.setValueAtTime(t0 + speedDur(0.55), 100);
          maybeDropShadow(sub, true);
        }
        return "Created Modern Lower Third rig.";
      }
    },
    {
      id: "type_scramble",
      name: "Cyber Text Scramble",
      category: "Typography",
      kind: "glitch",
      colors: [C.mint, C.pink],
      desc: "Matrix/cyberpunk random character decoding text reveal with neon glow option.",
      guide: {
        summary: "Digital HUD decryption scramble where random glyphs snap cleanly into your final word.",
        layersInfo: "Text layer + scramble character offset animator + optional Outer Glow & Drop Shadow.",
        howToUse: "Enter uppercase tech/alert copy and toggle Outer Neon Glow for sci-fi screens.",
        proTip: "Works amazingly paired with Cyber Glitch + Pixel Sort background grading."
      },
      schema: makeTextSchema("SYSTEM ONLINE", "#34D399", 0),
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "SYSTEM ONLINE");
        app.run("layer.applyTextPreset", { layer: l.id, preset: "scramble" });
        return "Applied Cyber Text Scramble.";
      }
    },
    {
      id: "type_kinetic_slam",
      name: "Kinetic Bass Slam Stomp",
      category: "Typography",
      kind: "type",
      colors: [C.pink, C.amber],
      desc: "Heavy bass-drop 380% -> 100% scale stomp punch with Bezier slam & directional hit.",
      guide: {
        summary: "Viral hype/sports/rap edit headline punch that slams straight down from huge scale onto beat.",
        layersInfo: "Text layer with thick outline stroke + Bezier 380%->100% scale keyframe stomp + impact shadow.",
        howToUse: "Move timeline playhead to a bass hit, enter 1-2 short punch words, and set Impact Scale %.",
        proTip: "Set Impact Scale % to 350+ and enable Motion Blur in EffectCraft for crisp frame smear on arrival."
      },
      schema: makeTextSchema("WAIT FOR IT", "#FACC15", 8, [
        fNum("slamScale", "Impact Start %", 340, 150, 600, 10, "Layout & Motion"),
        fNum("animSpeed", "Slam Speed x", 1.2, 0.4, 3.0, 0.1, "Layout & Motion")
      ]),
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var l = ensureTargetTextLayer(c, "WAIT FOR IT");
        var st = vNum("slamScale", 340, 150, 600);
        var fSc = vNum("fontScale", 100, 40, 220);
        l.transform.scale.setValueAtTime(t0, [st, st]);
        l.transform.scale.setValueAtTime(t0 + speedDur(0.18), [fSc * 0.94, fSc * 0.94]);
        l.transform.scale.setValueAtTime(t0 + speedDur(0.28), [fSc, fSc]);
        easeAll(l.transform.scale, 88, 72);
        l.transform.opacity.setValueAtTime(t0, 0);
        l.transform.opacity.setValueAtTime(t0 + speedDur(0.08), 100);
        return "Applied Kinetic Bass Slam Stomp.";
      }
    },
    {
      id: "type_mask_reveal_up",
      name: "Apple Slide-Up Reveal",
      category: "Typography",
      kind: "type",
      colors: [C.text, C.accent],
      desc: "Ultra-clean slide-up keynote reveal with smooth Bezier deceleration & subtle fade.",
      guide: {
        summary: "Minimalist Apple / Notion keynote slide-up entrance with razor-smooth Graph Editor settling.",
        layersInfo: "Clean sans typography + keyframed vertical slide + smooth Bezier ease + alpha fade-in.",
        howToUse: "Set vertical position %, slide distance px, and Slide Speed x.",
        proTip: "Stack 2 copies with Subtitle 0.12s staggered after Headline for crisp minimalist motion posters."
      },
      schema: makeTextSchema("SIMPLY FASTER", "#FFFFFF", 0, [
        fNum("slidePx", "Slide Distance px", 70, 10, 300, 5, "Layout & Motion"),
        fNum("animSpeed", "Slide Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ]),
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var l = ensureTargetTextLayer(c, "SIMPLY FASTER");
        var cur = l.transform.position.value;
        var dist = vNum("slidePx", 70, 10, 300);
        l.transform.position.setValueAtTime(t0, [cur[0], cur[1] + dist]);
        l.transform.position.setValueAtTime(t0 + speedDur(0.45), [cur[0], cur[1]]);
        easeAll(l.transform.position, 90, 65);
        l.transform.opacity.setValueAtTime(t0, 0);
        l.transform.opacity.setValueAtTime(t0 + speedDur(0.32), 100);
        return "Applied Apple Slide-Up Reveal.";
      }
    },
    {
      id: "type_neon_flicker",
      name: "Neon Tube Flicker Glow",
      category: "Typography",
      kind: "glitch",
      colors: [C.accent, C.pink],
      desc: "Glowing neon storefront tube typography with realistic startup power flicker & bloom.",
      guide: {
        summary: "Tokyo / retro diner neon sign effect with real high-frequency voltage flicker at layer start.",
        layersInfo: "Text layer + stylized Dual-Color Glow + voltage flicker expression + drop shadow.",
        howToUse: "Pick Tube Text Color, Neon Glow Color, Glow Radius, and Flicker Intensity.",
        proTip: "Apply over dark urban night photography or Neon Tokyo from the Media Board!"
      },
      schema: makeTextSchema("OPEN LATE", "#E0F2FE", 2, [
        fColor("glowColor", "Neon Tube Color", "#38BDF8"),
        fNum("glowRadius", "Tube Halo Radius", 34, 4, 120, 2, "Effects & Polish"),
        fNum("flickerSec", "Startup Flicker sec", 0.75, 0, 2.5, 0.05, "Layout & Motion")
      ]),
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "OPEN LATE");
        try {
          var gl = l.effect.addProperty("ec.stylize.glow");
          gl.property(2).setValue(45);
          gl.property(3).setValue(vNum("glowRadius", 34, 4, 120));
          gl.property(4).setValue(1.8);
          gl.property(13).setValue(vColRgba("glowColor", "#38BDF8"));
          gl.property(14).setValue(vColRgba("textColor", "#E0F2FE"));
        } catch (ignore) {}
        maybeOuterGlow(l, true);
        var flk = vNum("flickerSec", 0.75, 0, 2.5);
        if (flk > 0.01) {
          l.transform.opacity.expression =
            'var dt = time - inPoint;\n' +
            'if (dt < ' + flk + ') { (Math.sin(dt * 68) + Math.sin(dt * 113) > -0.4) ? 100 : 18; } else { 100; }';
        }
        return "Applied Neon Tube Flicker Glow.";
      }
    },
    {
      id: "type_karaoke_wipe",
      name: "Karaoke Pill Sweep Caption",
      category: "Typography",
      kind: "type",
      colors: [C.amber, C.mint],
      desc: "Dynamic CapCut-style animated backing bar wiping left-to-right behind your bold caption.",
      guide: {
        summary: "Trending Shorts/Reels highlight caption where a glowing marker bar wipes smoothly behind key words.",
        layersInfo: "Text layer + animated Highlight Backing Pill (horizontal ease wipe) parented cleanly.",
        howToUse: "Edit Caption Copy, Text Color, Highlight Pill Color, Wipe Speed x, and Vertical Y %.",
        proTip: "Great for emphasizing punchlines in fast-talking educational Reels."
      },
      schema: makeTextSchema("READ THIS", "#09090B", 0, [
        fColor("accentColor", "Highlight Fill Color", "#FACC15"),
        fNum("animSpeed", "Wipe Speed x", 1.0, 0.25, 3.0, 0.1, "Layout & Motion")
      ]),
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var l = ensureTargetTextLayer(c, "READ THIS");
        var lp = l.transform.position.value;
        var fs = Math.max(14, Math.round(unitSize(c) * 0.088 * fontScaleFactor()));
        var w = Math.max(160, Math.round(vStr("headline", "READ THIS").length * fs * 0.72));
        var h = Math.round(fs * 1.45);
        var pill = addShapeLayer(c, {
          kind: "rounded",
          name: l.name + " Sweep Pill",
          size: [w, h],
          fill: vColHex("accentColor", "#FACC15"),
          position: [lp[0] - w * 0.5, lp[1] - Math.round(fs * 0.30)]
        });
        if (pill) {
          pill.moveAfter(l);
          pill.transform.anchorPoint.setValue([-w * 0.5, 0]);
          pill.transform.position.setValue([lp[0] - w * 0.5, lp[1] - Math.round(fs * 0.30)]);
          pill.transform.scale.setValueAtTime(t0, [0, 100]);
          pill.transform.scale.setValueAtTime(t0 + speedDur(0.42), [100, 100]);
          easeAll(pill.transform.scale, 88, 74);
          maybeDropShadow(pill, true);
        }
        return "Created Karaoke Pill Sweep Caption.";
      }
    },
    {
      id: "type_chrome_bevel",
      name: "3D Chrome Bevel Title",
      category: "Typography",
      kind: "box",
      colors: [[0.88, 0.92, 0.98, 1], C.accent],
      desc: "Metallic Y2K / album-cover heavy typography with Bevel & Emboss specular rim and deep shadow.",
      guide: {
        summary: "Retro 2000s chrome / gold 3D embossed poster title without waiting for heavy 3D raytracing.",
        layersInfo: "Heavy outlined Text layer + Bevel & Emboss style + Drop Shadow + subtle Halation specular glow.",
        howToUse: "Choose Metallic Base Color, Outline Color, Glow toggle, and Size %.",
        proTip: "Try Gold (#FBBF24) or Chrome Silver (#E2E8F0) over dark vintage photography."
      },
      schema: makeTextSchema("CHROME 2000", "#E2E8F0", 3),
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "CHROME 2000");
        try { app.run("layer.style.add", { style: "bevelEmboss", layers: [l.id] }); } catch (ignore) {}
        maybeDropShadow(l, true);
        maybeOuterGlow(l, true);
        return "Applied 3D Chrome Bevel Title.";
      }
    },
    {
      id: "type_blur_focus_in",
      name: "Cinema Rack-Focus Reveal",
      category: "Typography",
      kind: "curve",
      colors: [C.accent, C.text],
      desc: "Smooth camera rack-focus typography reveal combining blurIn preset + optical Gaussian focus pull.",
      guide: {
        summary: "Film-camera rack-focus pull that brings misty out-of-focus letters sharply onto focal plane.",
        layersInfo: "Text layer + blurIn preset + keyframed Gaussian Blur rack focus with Bezier ease.",
        howToUse: "Customize Text, Start Blur amount, Focus Speed x, and Text Color.",
        proTip: "Looks ultra clean over shallow depth-of-field B-roll!"
      },
      schema: makeTextSchema("IN FOCUS", "#FFFFFF", 0, [
        fNum("blurAmt", "Out-of-Focus Blur", 42, 5, 120, 2, "Effects & Polish"),
        fNum("animSpeed", "Focus Pull Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ]),
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var l = ensureTargetTextLayer(c, "IN FOCUS");
        app.run("layer.applyTextPreset", { layer: l.id, preset: "blurIn" });
        try {
          var bl = l.effect.addProperty("ec.blur.gaussian");
          bl.property(1).setValueAtTime(t0, vNum("blurAmt", 42, 5, 120));
          bl.property(1).setValueAtTime(t0 + speedDur(0.55), 0);
          easeAll(bl.property(1), 85, 70);
        } catch (ignore) {}
        return "Applied Cinema Rack-Focus Reveal.";
      }
    },
    {
      id: "type_outline_hollow",
      name: "Hollow Editorial Stroke Title",
      category: "Typography",
      kind: "type",
      role: "Text Generator",
      colors: [C.accent, C.text],
      desc: "Modern transparent-fill editorial title with crisp outline border, tracking expand & drop shadow.",
      guide: {
        summary: "Minimalist magazine & fashion lookbook title using crisp vector-like outline lettering that lets background imagery shine inside.",
        layersInfo: "Spawns zero-opacity-fill Text layer (Stroke-only look) + tracking reveal + subtle scale ease.",
        howToUse: "Edit Title Text, Stroke Color, Stroke Thickness px, Vertical Y %, Text Size % & Drop Shadow.",
        proTip: "Layer behind a foreground masked subject in Premiere/EffectCraft for depth-heavy VOGUE title cards!"
      },
      schema: [
        fText("headline", "Headline Text", "AESTHETIC"),
        fColor("strokeColor", "Outline Color", "#FFFFFF"),
        fColor("textColor", "Inner Fill Color", "#09090B"),
        fNum("strokeWidth", "Outline Thickness px", 3, 1, 16, 1, "Typography"),
        fNum("fontScale", "Text Size %", 115, 50, 220, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 50, 10, 90, 1, "Layout & Motion"),
        fNum("animSpeed", "Reveal Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var py = Math.round(c.height * (vNum("posY", 50, 10, 90) / 100.0));
        var fs = Math.max(14, Math.round(u * 0.11 * fontScaleFactor()));
        var l = addTextLayer(c, {
          text: vStr("headline", "AESTHETIC"),
          name: "Hollow Stroke Title",
          position: [c.width * 0.5, py],
          size: fs,
          fill: vColHex("textColor", "#09090B"),
          stroke: vColHex("strokeColor", "#FFFFFF"),
          applyStroke: true,
          strokeWidth: vNum("strokeWidth", 3, 1, 16),
          strokeOverFill: true,
          justify: "center"
        });
        if (l) {
          l.transform.scale.setValueAtTime(t0, [82, 82]);
          l.transform.scale.setValueAtTime(t0 + speedDur(0.42), [100, 100]);
          easeAll(l.transform.scale, 88, 76);
          maybeDropShadow(l, true);
          app.run("layer.select", { layers: [l.id] });
        }
        return "Created Hollow Editorial Stroke Title.";
      }
    },
    {
      id: "type_word_pop_srt",
      name: "Auto-Caption Bounce Highlight (Nupro)",
      category: "Typography",
      kind: "type",
      role: "Caption Generator",
      colors: [C.amber, C.text],
      desc: "Stacked 3-line viral caption stack with highlighted center badge pill, spring pop entrance & crisp outline stroke.",
      guide: {
        summary: "Recreates high-retention auto-caption hooks without paid caption plugins: two punch words framing an animated highlight badge.",
        layersInfo: "Highlight Pill shape + 3 sequentially spring-popped Text layers ('Top Word', 'Hero Word', 'Bottom Word') with Shadow/Glow.",
        howToUse: "Customize all 3 words, Highlight & Base Text colors, Outline thickness, Caption Scale %, Vertical Y %, and Pop Speed.",
        proTip: "Drop directly above speaking footage on beat markers and shorten Pop Speed to 1.6x for crisp TikTok/Reels pacing."
      },
      schema: [
        fText("line1", "Top Word / Hook", "WATCH"),
        fText("line2", "Highlight Word", "EVERY"),
        fText("line3", "Bottom Word", "FRAME"),
        fColor("textColor", "Base Text Color", "#FFFFFF"),
        fColor("accentColor", "Highlight Pill & Word", "#FACC15"),
        fColor("strokeColor", "Outline Color", "#09090B"),
        fNum("strokeWidth", "Stroke Thickness", 6, 0, 20, 1, "Typography"),
        fNum("fontScale", "Caption Scale %", 105, 50, 200, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 54, 15, 88, 1, "Layout & Motion"),
        fNum("animSpeed", "Word Pop Speed x", 1.2, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true),
        fBool("enableGlow", "Outer Neon Glow", false)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var py = Math.round(c.height * (vNum("posY", 54, 15, 88) / 100.0));
        var fs = Math.max(12, Math.round(u * 0.088 * fontScaleFactor()));
        var gap = Math.round(fs * 1.18);
        var txtCol = vColHex("textColor", "#FFFFFF");
        var accCol = vColHex("accentColor", "#FACC15");
        var strCol = vColHex("strokeColor", "#09090B");
        var strW = vNum("strokeWidth", 6, 0, 20);
        var w2Txt = vStr("line2", "EVERY");

        var pillW = Math.round(Math.max(u * 0.38, w2Txt.length * fs * 0.72 + fs * 0.75));
        var pillH = Math.round(fs * 1.24);
        var pill = addShapeLayer(c, {
          kind: "rounded",
          name: "Caption Highlight Pill",
          size: [pillW, pillH],
          fill: "#0B1120",
          stroke: accCol,
          strokeWidth: Math.max(2, Math.round(u * 0.008)),
          position: [cx, py]
        });
        if (pill) {
          var tPill = t0 + speedDur(0.12);
          pill.transform.scale.setValueAtTime(t0, [0, 0]);
          pill.transform.scale.setValueAtTime(tPill + speedDur(0.16), [110, 110]);
          pill.transform.scale.setValueAtTime(tPill + speedDur(0.30), [100, 100]);
          easeAll(pill.transform.scale, 86, 78);
          maybeDropShadow(pill, true);
          maybeOuterGlow(pill, false);
        }

        var defs = [
          { txt: vStr("line1", "WATCH"), y: py - gap, sz: Math.round(fs * 0.92), col: txtCol, delay: 0, nm: "Caption Word 1" },
          { txt: w2Txt, y: py + Math.round(fs * 0.34), sz: Math.round(fs * 1.06), col: accCol, delay: 0.12, nm: "Caption Hero Word" },
          { txt: vStr("line3", "FRAME"), y: py + gap + Math.round(fs * 0.30), sz: Math.round(fs * 0.92), col: txtCol, delay: 0.24, nm: "Caption Word 3" }
        ];
        defs[0].y = py - gap + Math.round(fs * 0.30);

        for (var i = 0; i < defs.length; i++) {
          var d = defs[i];
          var l = addTextLayer(c, {
            text: d.txt,
            name: d.nm,
            position: [cx, d.y],
            size: Math.max(10, d.sz),
            fill: d.col,
            stroke: strCol,
            applyStroke: strW > 0,
            strokeWidth: strW,
            strokeOverFill: false,
            justify: "center"
          });
          if (l) {
            var dt = t0 + speedDur(d.delay);
            l.transform.scale.setValueAtTime(t0, [64, 64]);
            l.transform.scale.setValueAtTime(dt + speedDur(0.16), [110, 110]);
            l.transform.scale.setValueAtTime(dt + speedDur(0.30), [100, 100]);
            easeAll(l.transform.scale, 88, 76);
            maybeDropShadow(l, true);
            maybeOuterGlow(l, false);
          }
        }
        return "Created Stacked Auto-Caption Bounce Highlight.";
      }
    },
    {
      id: "type_gradient_glow_cap",
      name: "Glow & Neon Outlined Captions",
      category: "Typography",
      kind: "neon",
      role: "Neon Caption",
      colors: [C.accent, C.pink],
      desc: "Luminous cyber caption with crisp neon border stroke, kolder-style highlight bloom, smooth upward reveal & optional flicker pulse.",
      guide: {
        summary: "Adds sleek neon rimmed captions reminiscent of modern AI/tech edits and gaming reels.",
        layersInfo: "Styled Text layer + Outer Glow + ecfx.kolder-glow soft bloom + optional subtle Opacity pulse expression.",
        howToUse: "Set Caption Text, Core Fill Color, Neon Stroke/Glow Color, Flicker Speed Hz & Vertical Safe Y %.",
        proTip: "Set Glow Pulse Speed to 0 for clean static typography, or 4-6 Hz for electric cyberpunk shimmer."
      },
      schema: [
        fText("headline", "Caption Text", "PRO CREATOR"),
        fColor("textColor", "Core Text Color", "#F8FAFC"),
        fColor("accentColor", "Neon Glow & Stroke", "#38BDF8"),
        fNum("strokeWidth", "Stroke Width px", 3, 0, 18, 1, "Typography"),
        fNum("glowFlicker", "Glow Pulse Speed Hz", 4.0, 0, 12.0, 0.5, "Effects & Polish"),
        fNum("fontScale", "Caption Scale %", 108, 45, 220, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 68, 10, 92, 1, "Layout & Motion"),
        fNum("animSpeed", "Entrance Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true),
        fBool("enableGlow", "Outer Neon Glow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var py = Math.round(c.height * (vNum("posY", 68, 10, 92) / 100.0));
        var fs = Math.max(12, Math.round(u * 0.092 * fontScaleFactor()));
        var strW = vNum("strokeWidth", 3, 0, 18);
        var accHex = vColHex("accentColor", "#38BDF8");
        var accRgba = vColRgba("accentColor", "#38BDF8");
        var flHz = vNum("glowFlicker", 4.0, 0, 12.0);
        var l = addTextLayer(c, {
          text: vStr("headline", "PRO CREATOR"),
          name: "Neon Outlined Caption",
          position: [c.width * 0.5, py],
          size: fs,
          fill: vColHex("textColor", "#F8FAFC"),
          stroke: accHex,
          applyStroke: strW > 0,
          strokeWidth: strW,
          strokeOverFill: false,
          justify: "center"
        });
        if (l) {
          l.transform.position.setValueAtTime(t0, [c.width * 0.5, py + Math.round(u * 0.045)]);
          l.transform.position.setValueAtTime(t0 + speedDur(0.32), [c.width * 0.5, py]);
          easeAll(l.transform.position, 86, 78);
          l.transform.scale.setValueAtTime(t0, [86, 86]);
          l.transform.scale.setValueAtTime(t0 + speedDur(0.32), [100, 100]);
          easeAll(l.transform.scale, 86, 78);
          safeAddEffect(l, "ecfx.kolder-glow", { 1: 42, 2: 65, 3: accRgba, 5: 45 });
          maybeDropShadow(l, true);
          maybeOuterGlow(l, true);
          if (flHz > 0.05 && l.transform.opacity.canSetExpression) {
            l.transform.opacity.expression = "92 + Math.sin(time * " + flHz.toFixed(2) + " * Math.PI * 2) * 8;";
          }
          app.run("layer.select", { layers: [l.id] });
        }
        return "Created Glow & Neon Outlined Caption.";
      }
    },
    {
      id: "type_kinetype_lightsweep",
      name: "KineType Metallic Light-Sweep Title",
      category: "Typography",
      kind: "neon",
      role: "KineType",
      colors: [C.amber, C.text],
      desc: "Keyframed specular metallic light band glinting across bold typography using native ecfx.light-sweep.wasm shader.",
      guide: {
        summary: "Recreates KineType's signature sleek metallic shimmer passing diagonally over titles, hooks, and channel names.",
        layersInfo: "Target or spawned bold Text layer + animated ecfx.light-sweep Sweep Center (-35% -> 135%) + Drop Shadow.",
        howToUse: "Set Title Text, Fill & Sweep Sheen colors, Beam Angle/Width, Sweep Intensity %, and Sweep Tempo x.",
        proTip: "Key-frame Sweep Tint gold (#FDE68A) on black-bg promos for luxury watch/automotive title polish!"
      },
      schema: [
        fText("headline", "Headline Text", "KINETYPE"),
        fColor("textColor", "Base Text Color", "#F8FAFC"),
        fColor("sweepColor", "Sweep Sheen Color", "#FDE68A"),
        fNum("beamAngle", "Beam Angle deg", 28, -80, 80, 2, "Effects & Polish"),
        fNum("beamWidth", "Beam Width %", 24, 6, 75, 2, "Effects & Polish"),
        fNum("sweepBoost", "Sweep Brightness %", 155, 20, 250, 5, "Effects & Polish"),
        fNum("edgeRim", "Edge Shimmer %", 52, 0, 100, 4, "Effects & Polish"),
        fNum("fontScale", "Text Size %", 112, 45, 220, 5, "Layout & Motion"),
        fNum("animSpeed", "Sweep Tempo x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var l = ensureTargetTextLayer(c, "KINETYPE");
        var swCol = vColRgba("sweepColor", "#FDE68A");
        var sw = safeAddEffect(l, "ecfx.light-sweep", {
          2: vNum("beamAngle", 28, -80, 80),
          3: vNum("beamWidth", 24, 6, 75),
          4: vNum("sweepBoost", 155, 20, 250),
          5: swCol,
          6: vNum("edgeRim", 52, 0, 100)
        });
        sw.property(1).setValueAtTime(t0, -30);
        sw.property(1).setValueAtTime(t0 + speedDur(0.75), 130);
        easeAll(sw.property(1), 82, 82);
        return "Applied KineType Metallic Light-Sweep Title.";
      }
    },
    {
      id: "type_kinetype_3d_extrude",
      name: "KineType 3D Extruded Block Title",
      category: "Typography",
      kind: "box",
      role: "KineType",
      colors: [C.accent, C.pink],
      desc: "Instant beveled 3D block text extrusion with customizable depth, projection angle & metallic/neon side finish.",
      guide: {
        summary: "Adds volumetric 3D extruded bevel walls directly onto editable vector text without building manual duplicate stacks.",
        layersInfo: "Text layer + ecfx.extrude-3d.wasm shader + eased pop entrance + Drop Shadow.",
        howToUse: "Pick Extrude Finish, dial Depth Length px, Extrude Angle deg, Side Extrude Color, Depth Shading % & Size %.",
        proTip: "Stack with KineType Light-Sweep right on top for animated chrome Cinema 4D-style thumbnail typography!"
      },
      schema: [
        fText("headline", "3D Headline", "DIMENSION"),
        fSel("extrudeFinish", "Extrude Finish", "Studio Metallic", ["Solid Color Block", "Studio Metallic", "Cyber Chrome", "Neon Rim Extrude"], "Effects & Polish"),
        fColor("textColor", "Front Face Color", "#FFFFFF"),
        fColor("extrudeColor", "3D Side Wall Color", "#2563EB"),
        fNum("depthPx", "Depth Length px", 20, 2, 64, 1, "Effects & Polish"),
        fNum("angleDeg", "Projection Angle deg", 135, 0, 360, 5, "Effects & Polish"),
        fNum("shadeFalloff", "Depth Shading %", 50, 0, 100, 5, "Effects & Polish"),
        fNum("fontScale", "Text Size %", 115, 45, 220, 5, "Layout & Motion"),
        fNum("animSpeed", "Pop Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var finishIdx = vSelIndex("extrudeFinish", ["Solid Color Block", "Studio Metallic", "Cyber Chrome", "Neon Rim Extrude"], 1);
        var l = ensureTargetTextLayer(c, "DIMENSION");
        safeAddEffect(l, "ecfx.extrude-3d", {
          1: finishIdx,
          2: vNum("depthPx", 20, 2, 64),
          3: vNum("angleDeg", 135, 0, 360),
          4: vColRgba("extrudeColor", "#2563EB"),
          5: vNum("shadeFalloff", 50, 0, 100),
          6: 100
        });
        var sc0 = l.transform.scale.value;
        l.transform.scale.setValueAtTime(t0, [sc0[0] * 0.65, sc0[1] * 0.65]);
        l.transform.scale.setValueAtTime(t0 + speedDur(0.28), [sc0[0] * 1.08, sc0[1] * 1.08]);
        l.transform.scale.setValueAtTime(t0 + speedDur(0.42), [sc0[0], sc0[1]]);
        easeAll(l.transform.scale, 86, 78);
        return "Applied KineType 3D Extruded Block Title.";
      }
    },
    {
      id: "type_kinetype_tumble_cascade",
      name: "KineType 3D Hinge Flip Reveal",
      category: "Typography",
      kind: "type",
      role: "KineType",
      colors: [C.mint, C.accent],
      desc: "True 3D X-rotation hinge flip swinging multi-line titles into frame with spring overshoot settling.",
      guide: {
        summary: "Swings headline phrases smoothly from horizontal edge-on 3D perspective to front-facing editorial clarity.",
        layersInfo: "Enables threeDLayer = true + keys X Rotation hinge swing + Opacity fade + Scale overshoot + Accent highlight.",
        howToUse: "Customize Text, Flip Angle deg, Stagger offset, Scale %, Y position % & Flip Tempo x.",
        proTip: "Use pipe '|' to auto-split multiple lines (e.g. 'BOLD|MODERN|MOTION') and stagger each flip cleanly!"
      },
      schema: [
        fText("headline", "Words (use | to stack)", "BOLD|KINETIC"),
        fColor("textColor", "Primary Color", "#FFFFFF"),
        fColor("accentColor", "Accent Line Color", "#38BDF8"),
        fNum("flipAngle", "Start 3D Flip deg", -88, -170, 170, 4, "Layout & Motion"),
        fNum("staggerSec", "Line Stagger sec", 0.14, 0, 0.6, 0.02, "Layout & Motion"),
        fNum("fontScale", "Text Size %", 105, 45, 220, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 50, 12, 88, 1, "Layout & Motion"),
        fNum("animSpeed", "Flip Tempo x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var parts = vStr("headline", "BOLD|KINETIC").split("|");
        var fs = Math.max(12, Math.round(u * 0.095 * fontScaleFactor()));
        var gap = Math.round(fs * 1.18);
        var baseY = Math.round(c.height * (vNum("posY", 50, 12, 88) / 100.0)) - Math.round((parts.length - 1) * gap * 0.5);
        var flipDeg = vNum("flipAngle", -88, -170, 170);
        var stag = vNum("staggerSec", 0.14, 0, 0.6);
        var tCol = vColHex("textColor", "#FFFFFF");
        var aCol = vColHex("accentColor", "#38BDF8");

        for (var i = 0; i < parts.length; i++) {
          var l = addTextLayer(c, {
            text: String(parts[i]).replace(/^\s+|\s+$/g, "") || "TEXT",
            name: "KineType Flip " + (i + 1),
            position: [c.width * 0.5, baseY + i * gap],
            size: fs,
            fill: (i % 2 === 1 && parts.length > 1) ? aCol : tCol,
            justify: "center"
          });
          if (!l) continue;
          l.threeDLayer = true;
          var dt = t0 + speedDur(i * stag);
          l.transform.opacity.setValueAtTime(t0, 0);
          l.transform.opacity.setValueAtTime(dt, 0);
          l.transform.opacity.setValueAtTime(dt + speedDur(0.18), 100);
          try {
            l.transform.xRotation.setValueAtTime(t0, flipDeg);
            l.transform.xRotation.setValueAtTime(dt, flipDeg);
            l.transform.xRotation.setValueAtTime(dt + speedDur(0.28), flipDeg * -0.14);
            l.transform.xRotation.setValueAtTime(dt + speedDur(0.45), 0);
            easeAll(l.transform.xRotation, 86, 76);
          } catch (ignore) {}
          maybeDropShadow(l, true);
        }
        return "Created KineType 3D Hinge Flip Reveal.";
      }
    },
    {
      id: "type_highlightr_wipe",
      name: "Highlightr Marker Bar Wipe Reveal",
      category: "Typography",
      kind: "box",
      role: "Highlightr",
      colors: [C.amber, [0.06, 0.08, 0.12, 1]],
      desc: "Motionsfly Highlightr script look: left-anchored rounded highlighter strip wipes cleanly behind bold text with adjustable padding.",
      guide: {
        summary: "Creates viral editorial & documentary highlighted text banners with crisp left-to-right marker ink wipe.",
        layersInfo: "Rounded Highlight Bar (left-anchored X wipe animation) + centered crisp Text layer on top + optional Drop Shadow.",
        howToUse: "Edit Headline Text, Highlighter Bar color, Ink Color, Horizontal/Vertical Padding px, Scale % & Wipe Speed x.",
        proTip: "Great over news articles, documents, or dark B-roll to draw eye focus directly to key facts!"
      },
      schema: [
        fText("headline", "Highlighted Phrase", "KEY TAKEAWAY"),
        fColor("accentColor", "Highlighter Bar Color", "#FACC15"),
        fColor("textColor", "Headline Ink Color", "#09090B"),
        fNum("padX", "Horizontal Pad px", 42, 8, 120, 4, "Layout & Motion"),
        fNum("padY", "Bar Height px", 18, 4, 60, 2, "Layout & Motion"),
        fNum("fontScale", "Text Size %", 102, 45, 220, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 52, 10, 90, 1, "Layout & Motion"),
        fNum("animSpeed", "Wipe Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var txt = vStr("headline", "KEY TAKEAWAY");
        var fs = Math.max(12, Math.round(u * 0.072 * fontScaleFactor()));
        var py = Math.round(c.height * (vNum("posY", 52, 10, 90) / 100.0));
        var px = vNum("padX", 42, 8, 120);
        var pdy = vNum("padY", 18, 4, 60);
        var barW = Math.round(Math.max(u * 0.34, txt.length * fs * 0.62 + px));
        var barH = Math.round(fs + pdy * 2);

        var bar = addShapeLayer(c, {
          kind: "rounded",
          name: "Highlightr Marker Bar",
          size: [barW, barH],
          fill: vColHex("accentColor", "#FACC15"),
          position: [c.width * 0.5 - barW * 0.5, py]
        });
        if (bar) {
          bar.transform.anchorPoint.setValue([-barW * 0.5, 0]);
          bar.transform.scale.setValueAtTime(t0, [0, 100]);
          bar.transform.scale.setValueAtTime(t0 + speedDur(0.42), [100, 100]);
          easeAll(bar.transform.scale, 88, 76);
          maybeDropShadow(bar, true);
        }

        var l = addTextLayer(c, {
          text: txt,
          name: "Highlightr Text",
          position: [c.width * 0.5, py + Math.round(fs * 0.35)],
          size: fs,
          fill: vColHex("textColor", "#09090B"),
          justify: "center"
        });
        if (l) {
          l.transform.opacity.setValueAtTime(t0, 0);
          l.transform.opacity.setValueAtTime(t0 + speedDur(0.10), 0);
          l.transform.opacity.setValueAtTime(t0 + speedDur(0.28), 100);
          app.run("layer.select", { layers: [l.id] });
        }
        return "Created Highlightr Marker Bar Wipe Reveal.";
      }
    },
    {
      id: "type_textifly_glitch_decode",
      name: "Textifly Cipher Scramble Reveal",
      category: "Typography",
      kind: "glitch",
      role: "Textifly",
      colors: [C.mint, C.pink],
      desc: "Matrix/cyber scramble character decoder resolving random ASCII symbols cleanly into your final message.",
      guide: {
        summary: "Generates live-expression random glyph decoding from left to right without keyframing individual characters.",
        layersInfo: "Text layer + 'Decode Speed cps' Slider + Source Text cipher decoder expression + optional Neon Glow & RGB split.",
        howToUse: "Type Target Copy, Text Color, Accent Cipher Color, Decode Speed cps, Vertical Y %, and Toggle Neon Glow.",
        proTip: "Pair with SoundKit Mechanical Keyboard Tick or Cyber Glitch Zap right at layer inPoint!"
      },
      schema: [
        fText("headline", "Decoded Copy", "SYSTEM READY"),
        fColor("textColor", "Decoded Text Color", "#F8FAFC"),
        fColor("accentColor", "Outline Accent", "#22D3EE"),
        fNum("cps", "Decode Speed cps", 18, 4, 48, 2, "Layout & Motion"),
        fNum("fontScale", "Text Size %", 105, 45, 220, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 52, 10, 90, 1, "Layout & Motion"),
        fBool("enableGlow", "Cyber Edge Glow", true)
      ],
      apply: function () {
        var c = activeComp();
        var l = ensureTargetTextLayer(c, "SYSTEM READY");
        var cpsVal = vNum("cps", 18, 4, 48);
        setSliderControl(l, "Decode CPS", cpsVal);
        safeSetTextExpression(l,
          'var target = (typeof value === "string") ? value : String(value);\n' +
          'var cps = effect("Decode CPS")("Slider");\n' +
          'var glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%";\n' +
          'var revealed = Math.min(target.length, Math.floor(Math.max(0, time - inPoint) * cps));\n' +
          'var out = target.slice(0, revealed);\n' +
          'for (var i = revealed; i < target.length; i++) {\n' +
          '  if (target.charAt(i) === " ") { out += " "; continue; }\n' +
          '  var idx = Math.floor(Math.abs(Math.sin((time * 24 + i * 7.3) * 12.9898) * 43758.545)) % glyphs.length;\n' +
          '  out += glyphs.charAt(idx);\n' +
          '}\n' +
          'out;'
        );
        try {
          var ac = vColRgba("accentColor", "#22D3EE");
          safeAddEffect(l, "ecfx.kolder-glow", { 1: 35, 2: 50, 3: ac, 5: 40 });
        } catch (ignore) {}
        maybeOuterGlow(l, true);
        return "Applied Textifly Cipher Scramble Reveal.";
      }
    },
    {
      id: "cap_srt_timeline",
      name: "CaptionKit Timed Sequence Generator",
      category: "Typography",
      kind: "type",
      role: "CaptionKit",
      colors: [C.amber, C.mint],
      desc: "Turns any pipe-separated voiceover phrase list into timed, trimmed & animated native caption layers starting at CTI.",
      guide: {
        summary: "Fast CaptionKit workflow: enter words or short phrases separated by '|' and spawn a timed sequence across your timeline.",
        layersInfo: "Generates N sequentially trimmed Text layers (inPoint -> outPoint) with Hormozi Pop / Neon / Highlight Pill styling.",
        howToUse: "Write phrases split by '|', pick Caption Style, Chunk Duration sec, Text/Accent colors, Size % & Vertical Y %.",
        proTip: "For multi-sentence voiceovers, open Visual Browser -> 'CaptionKit (SRT)' tab to paste full scripts or .srt files!"
      },
      schema: [
        fText("scriptLines", "Phrases (split with |)", "CREATE|FASTER|EDITS|NOW"),
        fSel("stylePreset", "Caption Style", "Hormozi Highlight", ["Hormozi Highlight", "Minimal Clean", "Neon Outline", "Highlighter Pill"], "Effects & Polish"),
        fNum("secPerChunk", "Seconds Per Caption", 0.35, 0.15, 2.0, 0.05, "Layout & Motion"),
        fColor("textColor", "Base Text Color", "#FFFFFF"),
        fColor("accentColor", "Highlight Accent", "#FACC15"),
        fColor("strokeColor", "Outline Color", "#09090B"),
        fNum("fontScale", "Caption Scale %", 108, 50, 220, 5, "Layout & Motion"),
        fNum("posY", "Vertical Safe Y %", 54, 15, 88, 1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var chunks = vStr("scriptLines", "CREATE|FASTER|EDITS|NOW").split("|");
        var dur = vNum("secPerChunk", 0.35, 0.15, 2.0);
        var stIdx = vSelIndex("stylePreset", ["Hormozi Highlight", "Minimal Clean", "Neon Outline", "Highlighter Pill"], 0);
        var fs = Math.max(12, Math.round(u * 0.095 * fontScaleFactor()));
        var py = Math.round(c.height * (vNum("posY", 54, 15, 88) / 100.0));
        var txtCol = vColHex("textColor", "#FFFFFF");
        var accCol = vColHex("accentColor", "#FACC15");
        var strCol = vColHex("strokeColor", "#09090B");

        var made = 0;
        for (var i = 0; i < chunks.length; i++) {
          var word = String(chunks[i]).replace(/^\s+|\s+$/g, "");
          if (!word) continue;
          var sT = t0 + i * dur;
          var eT = Math.min(c.duration, sT + dur);
          if (stIdx === 3) {
            var pw = Math.round(Math.max(u * 0.30, word.length * fs * 0.66 + fs * 0.6));
            var pl = addShapeLayer(c, { kind: "rounded", name: "Cap Pill " + (i + 1), size: [pw, Math.round(fs * 1.25)], fill: "#0F172A", stroke: accCol, strokeWidth: 3, position: [c.width * 0.5, py - Math.round(fs * 0.3)] });
            if (pl) {
              pl.inPoint = sT; pl.outPoint = eT;
              pl.transform.scale.setValueAtTime(sT, [72, 72]);
              pl.transform.scale.setValueAtTime(sT + Math.min(0.12, dur * 0.35), [104, 104]);
              pl.transform.scale.setValueAtTime(sT + Math.min(0.20, dur * 0.55), [100, 100]);
            }
          }
          var colUse = (stIdx === 0 && i % 2 === 1) || stIdx === 3 ? accCol : txtCol;
          var tl = addTextLayer(c, {
            text: word,
            name: "Caption " + (i + 1) + ": " + word,
            position: [c.width * 0.5, py],
            size: fs,
            fill: colUse,
            stroke: stIdx === 2 ? accCol : strCol,
            applyStroke: stIdx !== 1,
            strokeWidth: stIdx === 1 ? 0 : Math.max(4, Math.round(fs * 0.08)),
            strokeOverFill: false,
            justify: "center"
          });
          if (tl) {
            tl.inPoint = sT;
            tl.outPoint = eT;
            tl.transform.scale.setValueAtTime(sT, [74, 74]);
            tl.transform.scale.setValueAtTime(sT + Math.min(0.10, dur * 0.3), [110, 110]);
            tl.transform.scale.setValueAtTime(sT + Math.min(0.20, dur * 0.55), [100, 100]);
            easeAll(tl.transform.scale, 86, 76);
            maybeDropShadow(tl, true);
            made++;
          }
        }
        return "Generated " + made + " timed CaptionKit layer(s) starting at CTI.";
      }
    },
    {
      id: "cap_karaoke_highlight",
      name: "CaptionKit Karaoke Word Focus",
      category: "Typography",
      kind: "type",
      role: "CaptionKit",
      colors: [C.mint, C.text],
      desc: "Side-by-side 3-word caption phrase placing a bright animated highlight pill behind the active center word.",
      guide: {
        summary: "Spotlights active spoken keywords inside multi-word subtitle phrases without hiding surrounding context.",
        layersInfo: "Three spaced Text words ('Left Word', 'Active Hero Word', 'Right Word') + animated Accent pill behind center word.",
        howToUse: "Fill Left / Center Focus / Right words, Base Ink & Accent Pill colors, Font Size %, Vertical Y %, and Speed x.",
        proTip: "Great for motivational shorts and spoken-word hooks highlighting strong action verbs!"
      },
      schema: [
        fText("wordLeft", "Left Context Word", "MAKE"),
        fText("wordActive", "Active Focus Word", "EVERY"),
        fText("wordRight", "Right Context Word", "CUT"),
        fColor("textColor", "Side Words Color", "#CBD5E1"),
        fColor("accentColor", "Active Pill Accent", "#10B981"),
        fNum("fontScale", "Caption Scale %", 100, 45, 200, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 60, 15, 88, 1, "Layout & Motion"),
        fNum("animSpeed", "Pop Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var py = Math.round(c.height * (vNum("posY", 60, 15, 88) / 100.0));
        var fs = Math.max(10, Math.round(u * 0.068 * fontScaleFactor()));
        var wL = vStr("wordLeft", "MAKE");
        var wM = vStr("wordActive", "EVERY");
        var wR = vStr("wordRight", "CUT");
        var sideCol = vColHex("textColor", "#CBD5E1");
        var accCol = vColHex("accentColor", "#10B981");

        var estM = Math.max(u * 0.24, wM.length * fs * 0.65 + fs * 0.55);
        var estL = Math.max(u * 0.16, wL.length * fs * 0.55);
        var estR = Math.max(u * 0.16, wR.length * fs * 0.55);
        var xM = cx;
        var xL = cx - estM * 0.5 - estL * 0.5 - Math.round(fs * 0.32);
        var xR = cx + estM * 0.5 + estR * 0.5 + Math.round(fs * 0.32);

        var pill = addShapeLayer(c, { kind: "rounded", name: "Karaoke Focus Pill", size: [Math.round(estM), Math.round(fs * 1.32)], fill: accCol, position: [xM, py - Math.round(fs * 0.30)] });
        if (pill) {
          pill.transform.scale.setValueAtTime(t0, [65, 65]);
          pill.transform.scale.setValueAtTime(t0 + speedDur(0.18), [110, 110]);
          pill.transform.scale.setValueAtTime(t0 + speedDur(0.32), [100, 100]);
          easeAll(pill.transform.scale, 86, 76);
          maybeDropShadow(pill, true);
        }

        var tL = addTextLayer(c, { text: wL, name: "Karaoke Word Left", position: [xL, py], size: fs, fill: sideCol, stroke: "#09090B", applyStroke: true, strokeWidth: 3, justify: "center" });
        var tM = addTextLayer(c, { text: wM, name: "Karaoke Word Active", position: [xM, py], size: Math.round(fs * 1.06), fill: "#09090B", justify: "center" });
        var tR = addTextLayer(c, { text: wR, name: "Karaoke Word Right", position: [xR, py], size: fs, fill: sideCol, stroke: "#09090B", applyStroke: true, strokeWidth: 3, justify: "center" });
        if (tL) maybeDropShadow(tL, true);
        if (tR) maybeDropShadow(tR, true);
        if (tM) {
          tM.transform.scale.setValueAtTime(t0, [75, 75]);
          tM.transform.scale.setValueAtTime(t0 + speedDur(0.18), [110, 110]);
          tM.transform.scale.setValueAtTime(t0 + speedDur(0.32), [100, 100]);
          easeAll(tM.transform.scale, 86, 76);
        }
        return "Created CaptionKit Karaoke Word Focus.";
      }
    },
    {
      id: "cap_podcast_dual_sub",
      name: "CaptionKit Dual-Language / Hinglish Bar",
      category: "Typography",
      kind: "box",
      role: "CaptionKit",
      colors: [C.accent, [0.06, 0.09, 0.16, 1]],
      desc: "Clean frosted lower-third subtitle ribbon with Primary translation line + Roman/Hinglish secondary line + language tag.",
      guide: {
        summary: "Dedicated bilingual subtitle bar modeled on CaptionKit's dual-language & Hinglish creator captions.",
        layersInfo: "Zero-anchor Rig + Dark Glass Capsule + Accent 'CC' Tag Pill + Bold Primary Line + Tinted Secondary Line.",
        howToUse: "Enter Primary Line, Secondary Subtitle / Hinglish Line, Badge Copy, Accent/Card/Ink colors, Scale % & Safe Y %.",
        proTip: "Set Vertical Y % to 78% for YouTube shorts or 85% for wide 16:9 podcast interviews!"
      },
      schema: [
        fText("headline", "Primary Spoken Line", "THIS CHANGES EVERYTHING"),
        fText("subline", "Secondary / Hinglish Line", "Yeh poori edit workflow badal dega"),
        fText("badgeText", "Language Badge", "CC"),
        fColor("accentColor", "Accent Color", "#38BDF8"),
        fColor("textColor", "Primary Text Color", "#F8FAFC"),
        fColor("cardColor", "Ribbon Fill Color", "#0B1120"),
        fNum("fontScale", "Subtitle Scale %", 100, 55, 180, 5, "Layout & Motion"),
        fNum("posY", "Vertical Y %", 78, 18, 90, 1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = fontScaleFactor();
        var py = Math.round(c.height * (vNum("posY", 78, 18, 90) / 100.0));
        var acc = vColHex("accentColor", "#38BDF8");
        var ink = vColHex("textColor", "#F8FAFC");
        var bgCol = vColHex("cardColor", "#0B1120");

        var rig = addNullRig(c, c.width * 0.5, py, "Dual Subtitle Rig");
        var boxW = Math.min(Math.round(c.width * 0.90), Math.round(u * 0.84 * scF));
        var boxH = Math.round(u * 0.21 * scF);
        var card = addShapeLayer(c, { kind: "rounded", name: "Dual Subtitle Card", size: [boxW, boxH], fill: bgCol, stroke: acc, strokeWidth: 2 });
        card.parent = rig; card.transform.position.setValue([0, 0]);
        card.transform.opacity.setValue(92);
        maybeDropShadow(card, true);

        var tagW = Math.round(boxH * 0.55);
        var tagH = Math.round(boxH * 0.34);
        var tagX = -Math.round(boxW * 0.5) + Math.round(tagW * 0.72);
        var tag = addShapeLayer(c, { kind: "rounded", name: "CC Tag Pill", size: [tagW, tagH], fill: acc });
        tag.parent = rig; tag.transform.position.setValue([tagX, -Math.round(boxH * 0.16)]);
        var tagTxt = addTextLayer(c, { text: vStr("badgeText", "CC"), name: "CC Tag Label", size: Math.max(8, Math.round(tagH * 0.55)), fill: "#09090B", justify: "center" });
        tagTxt.parent = rig; tagTxt.transform.position.setValue([tagX, -Math.round(boxH * 0.16) + Math.round(tagH * 0.18)]);

        var l1 = addTextLayer(c, { text: vStr("headline", "THIS CHANGES EVERYTHING"), name: "Primary Subtitle Line", size: Math.max(10, Math.round(u * 0.044 * scF)), fill: ink, justify: "left" });
        l1.parent = rig; l1.transform.position.setValue([tagX + Math.round(tagW * 0.75), -Math.round(boxH * 0.04)]);

        var l2 = addTextLayer(c, { text: vStr("subline", "Yeh poori edit workflow badal dega"), name: "Secondary Subtitle Line", size: Math.max(9, Math.round(u * 0.034 * scF)), fill: acc, justify: "left" });
        l2.parent = rig; l2.transform.position.setValue([-Math.round(boxW * 0.42), Math.round(boxH * 0.31)]);

        rig.transform.position.setValueAtTime(t0, [c.width * 0.5, py + Math.round(u * 0.05)]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.32), [c.width * 0.5, py]);
        easeAll(rig.transform.position, 86, 76);

        return "Created CaptionKit Dual-Language Subtitle Bar.";
      }
    },

    // === MOTION & RIGGING (33 Fully Customizable Presets) ===
    {
      id: "mot_pop_overshoot",
      name: "Pop Scale Overshoot",
      category: "Motion & Rig",
      kind: "curve",
      colors: [C.mint, C.accent],
      desc: "0->100% scale pop with customizable inertial bounce amplitude, frequency & decay.",
      guide: {
        summary: "Natural spring physics pop for stickers, UI cards, text boxes, and icons.",
        layersInfo: "Keyframed Scale (0->100%) + configurable inertial bounce expression on selected layer.",
        howToUse: "Select any layer (or drop a sample clip) and tweak Bounce Amp, Freq, Decay & Speed.",
        proTip: "Lower Decay (e.g. 3.5) for playful cartoon bounce; raise Decay (e.g. 8) for subtle crisp UI pop."
      },
      schema: [
        fNum("amp", "Bounce Amplitude", 0.07, 0.01, 0.25, 0.01, "Layout & Motion"),
        fNum("freq", "Spring Frequency", 2.6, 0.5, 6.0, 0.2, "Layout & Motion"),
        fNum("decay", "Spring Decay", 5.5, 1.5, 12.0, 0.5, "Layout & Motion"),
        fNum("animSpeed", "Pop Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var t0 = c.time;
        var amp = vNum("amp", 0.07, 0.01, 0.25);
        var freq = vNum("freq", 2.6, 0.5, 6.0);
        var decay = vNum("decay", 5.5, 1.5, 12.0);
        var bounceExpr =
          'var amp = ' + amp + ', freq = ' + freq + ', decay = ' + decay + ';\n' +
          'var n = 0; if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }\n' +
          'if (n === 0) { value; } else {\n' +
          '  var t = time - key(n).time;\n' +
          '  if (t < 2.2) {\n' +
          '    var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);\n' +
          '    value + v * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t);\n' +
          '  } else { value; }\n' +
          '}';
        for (var i = 0; i < ls.length; i++) {
          var sc = ls[i].transform.scale;
          var cur = sc.value;
          sc.setValueAtTime(t0, [0, 0]);
          sc.setValueAtTime(t0 + speedDur(0.28), [cur[0] || 100, cur[1] || 100]);
          sc.expression = bounceExpr;
        }
        return "Applied Pop Scale Overshoot to " + ls.length + " layer(s).";
      }
    },
    {
      id: "mot_elastic_expr",
      name: "Elastic Spring Expr",
      category: "Motion & Rig",
      kind: "curve",
      colors: [C.accent, C.amber],
      desc: "Attaches customizable inertial spring bounce to existing Position & Scale keyframes.",
      guide: {
        summary: "Adds automatic spring overshoot to ANY keyframes you already placed without changing your key values.",
        layersInfo: "Expression attached cleanly to Position and Scale (plus optional Rotation).",
        howToUse: "Keyframe Position/Scale first, then tune Spring Amplitude, Frequency & Decay.",
        proTip: "Great on cards, sliding photos, and logo stings — every slide lands with organic momentum."
      },
      schema: [
        fNum("amp", "Spring Amp", 0.07, 0.01, 0.25, 0.01, "Layout & Motion"),
        fNum("freq", "Frequency", 2.8, 0.5, 6.0, 0.2, "Layout & Motion"),
        fNum("decay", "Decay", 4.6, 1.5, 12.0, 0.5, "Layout & Motion"),
        fBool("includeRot", "Also Apply to Rotation", false)
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var amp = vNum("amp", 0.07, 0.01, 0.25);
        var freq = vNum("freq", 2.8, 0.5, 6.0);
        var decay = vNum("decay", 4.6, 1.5, 12.0);
        var incRot = vBool("includeRot", false);
        var expr =
          'var amp = ' + amp + ', freq = ' + freq + ', decay = ' + decay + ';\n' +
          'var n = 0; if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }\n' +
          'if (n === 0) { value; } else {\n' +
          '  var t = time - key(n).time;\n' +
          '  if (t < 2.5) {\n' +
          '    var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);\n' +
          '    value + v * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t);\n' +
          '  } else { value; }\n' +
          '}';
        for (var i = 0; i < ls.length; i++) {
          ls[i].transform.position.expression = expr;
          ls[i].transform.scale.expression = expr;
          if (incRot) ls[i].transform.rotation.expression = expr;
        }
        return "Attached Elastic Spring to layer(s).";
      }
    },
    {
      id: "mot_wiggle",
      name: "Controlled Wiggle + Sliders",
      category: "Motion & Rig",
      kind: "curve",
      colors: [C.pink, C.amber],
      desc: "Slider-driven Position & optional Rotation wiggle with customizable speed & strength.",
      guide: {
        summary: "Adds EffectCraft Slider Controls ('Wiggle Freq' & 'Wiggle Amp') so you can keyframe shake in/out over time.",
        layersInfo: "Slider Controls ('Wiggle Freq', 'Wiggle Amp') + live wiggle() expressions.",
        howToUse: "Dial Frequency (0.8 = gentle float, 12 = camera shake) and Amplitude px.",
        proTip: "Keyframe 'Wiggle Amp' from 40 to 0 over 10 frames right on beat drops for an instant impact shake!"
      },
      schema: [
        fNum("freq", "Wiggle Frequency", 2.5, 0.1, 25.0, 0.2, "Layout & Motion"),
        fNum("amp", "Wiggle Amplitude px", 18, 1, 150, 1, "Layout & Motion"),
        fNum("rotAmp", "Rotation Wiggle deg", 1.5, 0, 25, 0.5, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var wf = vNum("freq", 2.5, 0.1, 25.0);
        var wa = vNum("amp", 18, 1, 150);
        var ra = vNum("rotAmp", 1.5, 0, 25);
        for (var i = 0; i < ls.length; i++) {
          setSliderControl(ls[i], "Wiggle Freq", wf);
          setSliderControl(ls[i], "Wiggle Amp", wa);
          ls[i].transform.position.expression =
            'wiggle(effect("Wiggle Freq")("Slider"), effect("Wiggle Amp")("Slider"));';
          if (ra > 0.05) {
            ls[i].transform.rotation.expression = 'wiggle(effect("Wiggle Freq")("Slider") * 0.7, ' + ra + ');';
          }
        }
        return "Added Controlled Wiggle sliders.";
      }
    },
    {
      id: "mot_loop_pingpong",
      name: "Loop Engine (PingPong / Cycle)",
      category: "Motion & Rig",
      kind: "curve",
      colors: [C.mint, C.text],
      desc: "Loops any keyframed property endlessly using pingpong, cycle, offset, or continue mode.",
      guide: {
        summary: "Turns 2 keyframes into an infinite loop across the entire timeline without copying keyframes.",
        layersInfo: "Applies loopOut(mode) to selected animated properties or all keyframed Transform channels.",
        howToUse: "Pick Loop Mode ('pingpong' bounces back and forth, 'cycle' snaps and repeats, 'offset' keeps drifting).",
        proTip: "Great for endless spinning badges, subtle bobbing icons, and infinite background scrolls."
      },
      schema: [
        fSel("loopMode", "Loop Mode", "pingpong", ["pingpong", "cycle", "offset", "continue"], "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var mode = vStr("loopMode", "pingpong");
        var props = c.selectedProperties;
        var count = 0;
        if (props && props.length > 0) {
          for (var i = 0; i < props.length; i++) {
            if (props[i].canSetExpression && props[i].numKeys >= 2) {
              props[i].expression = 'loopOut(' + JSON.stringify(mode) + ');';
              count++;
            }
          }
        }
        if (count === 0) {
          var ls = selectedOrFirstLayer(c);
          for (var j = 0; j < ls.length; j++) {
            var tr = ls[j].transform;
            var cand = [tr.position, tr.scale, tr.rotation, tr.opacity];
            for (var k = 0; k < cand.length; k++) {
              if (cand[k].numKeys >= 2 && cand[k].canSetExpression) {
                cand[k].expression = 'loopOut(' + JSON.stringify(mode) + ');';
                count++;
              }
            }
          }
        }
        if (count === 0) throw new Error("Add at least 2 keyframes on a property first.");
        return "Applied loopOut('" + mode + "') to " + count + " property(s).";
      }
    },
    {
      id: "mot_snappy_ease",
      name: "Graph Editor Custom Ease",
      category: "Motion & Rig",
      kind: "curve",
      colors: [C.accent, C.text],
      desc: "Applies custom incoming/outgoing Bezier curve influence % across selected keys or all layer Transform keys.",
      guide: {
        summary: "Replaces stiff linear keyframes with smooth pro After Effects Speed Graph curves in 1 click.",
        layersInfo: "Sets KeyframeEase temporal influence across selected keyframes or layer Transform properties.",
        howToUse: "Set Ease In % & Ease Out % (e.g. 88% in / 85% out for snappy viral whip-settle).",
        proTip: "85-92% influence gives crisp TikTok/Reels acceleration bursts without needing the curve graph open."
      },
      schema: [
        fNum("easeIn", "Ease In Influence %", 85, 10, 100, 5, "Layout & Motion"),
        fNum("easeOut", "Ease Out Influence %", 80, 10, 100, 5, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ei = vNum("easeIn", 85, 10, 100);
        var eo = vNum("easeOut", 80, 10, 100);
        var ls = selectedOrFirstLayer(c);
        var count = 0;
        var eIn = new KeyframeEase(0, ei);
        var eOut = new KeyframeEase(0, eo);
        for (var i = 0; i < ls.length; i++) {
          var tr = ls[i].transform;
          var cand = [tr.anchorPoint, tr.position, tr.scale, tr.rotation, tr.opacity];
          for (var pIdx = 0; pIdx < cand.length; pIdx++) {
            var pr = cand[pIdx];
            if (!pr || pr.numKeys < 1) continue;
            for (var k = 1; k <= pr.numKeys; k++) {
              try {
                var dims = pr.keyInTemporalEase(k).length;
                var ins = [], outs = [];
                for (var d = 0; d < dims; d++) { ins.push(eIn); outs.push(eOut); }
                pr.setTemporalEaseAtKey(k, ins, outs);
                count++;
              } catch (ignore) {}
            }
          }
        }
        if (count === 0) {
          app.run("keys.easyEase", { which: "both" });
          return "Applied Easy Ease to selected keyframes.";
        }
        return "Applied " + ei + "%/" + eo + "% Ease to " + count + " keyframe(s).";
      }
    },
    {
      id: "mot_center_anchor",
      name: "Center / Snap Anchor Point",
      category: "Motion & Rig",
      kind: "rig",
      colors: [C.mint, C.text],
      desc: "Moves Anchor Point cleanly to layer visual Center, Bottom, Top, or Edge (keyframe & rotation safe).",
      guide: {
        summary: "Moves pivot points cleanly so Scale and Rotation animations pivot from exact center, feet (bottom), or edge.",
        layersInfo: "Compensates Position & AnchorPoint mathematically across all existing keyframes.",
        howToUse: "Choose Anchor Alignment (Center, Bottom Center, Top Center, Left/Right) and click Apply.",
        proTip: "Set Bottom Center for standing character pops, or Top Center for hanging sign/tag swings!"
      },
      schema: [
        fSel("anchorTarget", "Anchor Alignment", "Center (50%, 50%)", ["Center (50%, 50%)", "Bottom Center (Feet)", "Top Center (Head)", "Left Middle", "Right Middle"], "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var idx = vSelIndex("anchorTarget", ["Center (50%, 50%)", "Bottom Center (Feet)", "Top Center (Head)", "Left Middle", "Right Middle"], 0);
        var fxList = [0.5, 0.5, 0.5, 0.0, 1.0];
        var fyList = [0.5, 1.0, 0.0, 0.5, 0.5];
        var axF = fxList[idx];
        var ayF = fyList[idx];
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var r = l.sourceRectAtTime(c.time, false);
          if (!r || r.width <= 0 || r.height <= 0) continue;
          var oldA = l.transform.anchorPoint.value;
          var newAx = r.left + r.width * axF;
          var newAy = r.top + r.height * ayF;
          var dAx = newAx - oldA[0];
          var dAy = newAy - oldA[1];
          var sc = l.transform.scale.value;
          var sx = sc[0] / 100.0, sy = sc[1] / 100.0;
          var rad = (l.transform.rotation.value || 0) * Math.PI / 180.0;
          var dx = dAx * sx;
          var dy = dAy * sy;
          var rx = dx * Math.cos(rad) - dy * Math.sin(rad);
          var ry = dx * Math.sin(rad) + dy * Math.cos(rad);
          offsetVec2Prop(l.transform.anchorPoint, dAx, dAy);
          offsetVec2Prop(l.transform.position, rx, ry);
        }
        return "Snapped Anchor Point on " + ls.length + " layer(s).";
      }
    },
    {
      id: "mot_centroid_null",
      name: "Parent Group to Master Null",
      category: "Motion & Rig",
      kind: "rig",
      colors: [C.accent, C.mint],
      desc: "Creates a named Null controller at the centroid of selected layers and parents them to it.",
      guide: {
        summary: "Lets you animate, scale, or wiggle multiple layers together cleanly as one unified rig.",
        layersInfo: "Adds a zero-offset Null Object + parents every selected layer to that controller.",
        howToUse: "Select 1 or more layers, optionally customize Null Name, and click Apply.",
        proTip: "Great for grouping badges + icons before adding Handheld Camera Drift or 3D Tilt!"
      },
      schema: [fText("tag", "Controller Null Name", "Master Rig Null")],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var sx = 0, sy = 0;
        for (var i = 0; i < ls.length; i++) {
          var p = ls[i].transform.position.value;
          sx += p[0];
          sy += p[1];
        }
        var nl = c.layers.addNull();
        nl.name = vStr("tag", "Master Rig Null");
        nl.transform.position.setValue([sx / ls.length, sy / ls.length]);
        for (var j = 0; j < ls.length; j++) {
          if (ls[j] !== nl) ls[j].parent = nl;
        }
        return "Parented " + ls.length + " layer(s) to " + nl.name + ".";
      }
    },
    {
      id: "mot_stagger",
      name: "Custom Stagger Cascade",
      category: "Motion & Rig",
      kind: "rig",
      colors: [C.amber, C.mint],
      desc: "Offsets selected layers sequentially by any chosen frame step (forward or reverse order).",
      guide: {
        summary: "Creates crisp domino choreography across multiple UI cards, bullets, photos, or captions.",
        layersInfo: "Adjusts startTime sequentially across selected layers in timeline selection order.",
        howToUse: "Select multiple layers, set Frame Gap (e.g. 3 or 6 frames), and click Apply.",
        proTip: "Select layers bottom-to-top to cascade upwards, or check Reverse Cascade!"
      },
      schema: [
        fNum("stepFrames", "Step (Frames)", 4, 1, 60, 1, "Layout & Motion"),
        fBool("reverseOrder", "Reverse Cascade Order", false, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var step = vNum("stepFrames", 4, 1, 60) / c.frameRate;
        var rev = vBool("reverseOrder", false);
        var base = ls[0].startTime;
        for (var i = 0; i < ls.length; i++) {
          var idx = rev ? (ls.length - 1 - i) : i;
          ls[i].startTime = base + idx * step;
        }
        return "Staggered " + ls.length + " layer(s) by " + vNum("stepFrames", 4, 1, 60) + "f.";
      }
    },
    {
      id: "mot_audio_react",
      name: "Audio Beat Keyframes & Pulse",
      category: "Motion & Rig",
      kind: "rig",
      colors: [C.pink, C.accent],
      desc: "Extracts comp audio to Amplitude keyframes or generates a synced BPM Beat Rhythm controller + Scale pulse.",
      guide: {
        summary: "Converts music peaks into keyframes—or if your comp has no audio yet, generates a clean BPM Rhythm Pulse controller.",
        layersInfo: "Runs keys.audioToKeyframes when audio exists, plus optional BPM Beat Rhythm Null & Scale bump on target layer.",
        howToUse: "Dial Fallback Beat BPM, Beat Scale Bump %, and toggle Pulse Selected Layer.",
        proTip: "Match Fallback BPM to your reel track (120-140 BPM) to keyframe crisp beat punches without touching an audio track."
      },
      schema: [
        fNum("bpm", "Fallback Beat BPM", 124, 60, 180, 2, "Layout & Motion"),
        fNum("pulseAmt", "Beat Scale Bump %", 12, 0, 45, 1, "Layout & Motion"),
        fBool("pulseTarget", "Pulse Selected Layer Scale", true, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var bpm = vNum("bpm", 124, 60, 180);
        var bump = vNum("pulseAmt", 12, 0, 45);
        var doPulse = vBool("pulseTarget", true);
        var msg = "";
        try {
          app.run("keys.audioToKeyframes", { comp: c.id });
          msg = "Generated Audio Amplitude keyframes.";
        } catch (noAudio) {
          var rig = addNullRig(c, c.width * 0.5, c.height * 0.5, "BPM Beat Null (" + bpm + " BPM)");
          var sl = setSliderControl(rig, "Beat Pulse (" + bpm + " BPM)", 0);
          var beatPeriod = 60.0 / bpm;
          var t0 = c.time;
          for (var b = 0; b < 4; b++) {
            var bt = t0 + b * beatPeriod;
            sl.property(1).setValueAtTime(bt, 100);
            sl.property(1).setValueAtTime(bt + beatPeriod * 0.45, 0);
          }
          msg = "Created " + bpm + " BPM Beat Controller Null.";
        }
        if (doPulse && bump > 0) {
          try {
            var ls = selectedOrFirstLayer(c);
            var hz = bpm / 60.0;
            for (var i = 0; i < ls.length; i++) {
              var s = ls[i].transform.scale.value || [100, 100];
              ls[i].transform.scale.expression = "var k = Math.pow(Math.abs(Math.sin(time * Math.PI * " + hz.toFixed(2) + ")), 6); [" + s[0].toFixed(1) + " + k * " + bump.toFixed(1) + ", " + s[1].toFixed(1) + " + k * " + bump.toFixed(1) + "];";
            }
          } catch (ignore) {}
        }
        return msg;
      }
    },
    {
      id: "mot_progress_ring",
      name: "Circular HUD Progress Ring",
      category: "Motion & Rig",
      kind: "burst",
      colors: [C.mint, C.accent],
      desc: "Animated vector circular percentage ring via Trim Paths with custom size, color, stroke, arc % & glow.",
      guide: {
        summary: "Modern Apple Watch / sci-fi loading or stat indicator ring built on native Shape Trim Paths.",
        layersInfo: "Background track ring + animated foreground Trim-Path arc + centered percentage readout + Drop Shadow/Glow.",
        howToUse: "Customize Fill %, Ring Color, Track Color, Ring Size %, Stroke px, and Label Text.",
        proTip: "Leave Center Text blank or type '87%' / 'SYNC' — great overlaid over tech & productivity Reels!"
      },
      schema: [
        fText("headline", "Center Metric Text", "92%"),
        fColor("ringColor", "Active Ring Color", "#34D399"),
        fColor("trackColor", "Track Ring Color", "#1E293B"),
        fColor("textColor", "Label Color", "#FFFFFF"),
        fNum("fillPct", "Target Fill %", 92, 5, 100, 1, "Layout & Motion"),
        fNum("ringRadiusPct", "Ring Radius %", 28, 10, 48, 1, "Layout & Motion"),
        fNum("strokePx", "Ring Thickness px", 12, 2, 48, 1, "Layout & Motion"),
        fNum("animSpeed", "Sweep Speed x", 1.0, 0.25, 3.0, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Neon Ring Glow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * (vNum("posY", 50, 10, 90) / 100.0);
        var rad = Math.round(u * (vNum("ringRadiusPct", 28, 10, 48) / 100.0));
        var sw = vNum("strokePx", 12, 2, 48);
        var targetEnd = vNum("fillPct", 92, 5, 100);

        var pts = [];
        for (var a = 0; a < 24; a++) {
          var ang = (-Math.PI * 0.5) + (a / 24) * Math.PI * 2;
          pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
        }
        var bgRes = app.run("shape.newPath", {
          space: "comp",
          vertices: pts,
          closed: true,
          fill: false,
          stroke: vColHex("trackColor", "#1E293B"),
          strokeWidth: sw,
          name: "HUD Ring Track"
        });
        var fgRes = app.run("shape.newPath", {
          space: "comp",
          vertices: pts,
          closed: true,
          fill: false,
          stroke: vColHex("ringColor", "#34D399"),
          strokeWidth: sw,
          name: "HUD Progress Ring"
        });
        if (fgRes && fgRes.layer) {
          var l = findLayerByIdOrName(c, fgRes.layer);
          if (l) {
            var trimRes = app.run("layer.addShapeItem", { layer: fgRes.layer, group: fgRes.group, kind: "trim" });
            var grp = l.property("ADBE Root Vectors Group").property(1);
            var sub = grp ? grp.property(2) : null;
            if (sub) {
              for (var p = 1; p <= sub.numProperties; p++) {
                if (String(sub.property(p).name).indexOf("Trim") >= 0) {
                  var endProp = sub.property(p).property(2);
                  endProp.setValueAtTime(t0, 0);
                  endProp.setValueAtTime(t0 + speedDur(0.9), targetEnd);
                  easeAll(endProp, 88, 72);
                }
              }
            }
            maybeOuterGlow(l, true);
          }
        }
        var lbl = addTextLayer(c, {
          text: vStr("headline", targetEnd + "%"),
          name: "HUD Ring Metric",
          position: [cx, cy + Math.round(rad * 0.14)],
          size: Math.max(12, Math.round(rad * 0.42)),
          fill: vColHex("textColor", "#FFFFFF"),
          justify: "center"
        });
        if (lbl) maybeDropShadow(lbl, true);
        return "Created Circular HUD Progress Ring (" + targetEnd + "%).";
      }
    },
    {
      id: "mot_hand_circle",
      name: "Hand-Drawn Marker Highlight Circle",
      category: "Motion & Rig",
      kind: "box",
      colors: [C.pink, C.amber],
      desc: "Vox-style organic marker circle drawn around center subject with Trim Paths + pencil Roughen Edges.",
      guide: {
        summary: "Documentary highlighter pen circle drawn live onto screen to spotlight facts, faces, or charts.",
        layersInfo: "Hand-drawn Bezier oval shape + Trim Paths live stroke draw + Roughen Edges ink texture.",
        howToUse: "Set Pen Color, Stroke Width px, Circle Width/Height %, and Draw Speed x.",
        proTip: "Move the generated 'Marker Highlight Circle' layer over any face, price, or detail on your comp!"
      },
      schema: [
        fColor("accentColor", "Marker Pen Color", "#EF4444"),
        fNum("boxW", "Circle Width %", 54, 15, 92, 1, "Layout & Motion"),
        fNum("boxH", "Circle Height %", 24, 10, 80, 1, "Layout & Motion"),
        fNum("strokePx", "Pen Thickness px", 10, 3, 32, 1, "Layout & Motion"),
        fNum("animSpeed", "Draw Speed x", 1.2, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Highlighter Glow", false)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var rx = Math.round(c.width * (vNum("boxW", 54, 15, 92) / 200.0));
        var ry = Math.round(c.height * (vNum("boxH", 24, 10, 80) / 200.0));
        var pts = [];
        for (var a = 0; a <= 18; a++) {
          var ang = (a / 18) * Math.PI * 2.15;
          var jitter = (a % 2 === 0 ? 1.03 : 0.96);
          pts.push([cx + Math.cos(ang) * rx * jitter, cy + Math.sin(ang) * ry * jitter]);
        }
        var res = app.run("shape.newPath", {
          space: "comp",
          vertices: pts,
          closed: false,
          fill: false,
          stroke: vColHex("accentColor", "#EF4444"),
          strokeWidth: vNum("strokePx", 10, 3, 32),
          name: "Marker Highlight Circle"
        });
        addTrimAnimation(c, res, t0, 0.55, false);
        if (res && res.layer) {
          var l = findLayerByIdOrName(c, res.layer);
          if (l) {
            try { l.effect.addProperty("ec.stylize.roughenedges"); } catch (ignore) {}
            maybeDropShadow(l, true);
            maybeOuterGlow(l, false);
          }
        }
        return "Created Hand-Drawn Marker Highlight Circle.";
      }
    },
    {
      id: "mot_handheld_cam",
      name: "Handheld Camera Drift Rig",
      category: "Motion & Rig",
      kind: "curve",
      colors: [C.amber, C.accent],
      desc: "Adds organic cinema camera breathing + subtle scale overscan (no black edges!) to selected layers.",
      guide: {
        summary: "Adds natural documentary/handheld lens motion to static tripod shots or UI graphics.",
        layersInfo: "Scales clip slightly for safe overscan + adds smooth low-freq Position & Rotation wiggle sliders.",
        howToUse: "Dial Drift Speed, Drift Strength px, Rotation Sway deg, and Overscan Scale %.",
        proTip: "Use Overscan 106% when applying to full-frame video so edges never peek out!"
      },
      schema: [
        fNum("freq", "Breath Speed Hz", 0.75, 0.1, 4.0, 0.05, "Layout & Motion"),
        fNum("amp", "Drift Strength px", 14, 1, 80, 1, "Layout & Motion"),
        fNum("rotAmp", "Tilt Sway deg", 1.2, 0, 8, 0.1, "Layout & Motion"),
        fNum("overscan", "Safe Overscan %", 106, 100, 130, 1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var f = vNum("freq", 0.75, 0.1, 4.0);
        var a = vNum("amp", 14, 1, 80);
        var r = vNum("rotAmp", 1.2, 0, 8);
        var os = vNum("overscan", 106, 100, 130) / 100.0;
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var sc = l.transform.scale.value;
          if (os > 1.0) offsetVec2Prop(l.transform.scale, (sc[0] || 100) * (os - 1), (sc[1] || 100) * (os - 1));
          setSliderControl(l, "Cam Drift Speed", f);
          setSliderControl(l, "Cam Drift px", a);
          l.transform.position.expression = 'wiggle(effect("Cam Drift Speed")("Slider"), effect("Cam Drift px")("Slider"));';
          if (r > 0.01) l.transform.rotation.expression = 'wiggle(effect("Cam Drift Speed")("Slider") * 0.65, ' + r + ');';
        }
        return "Applied Handheld Camera Drift Rig.";
      }
    },
    {
      id: "mot_beat_pump",
      name: "Tempo BPM Beat Pump Loop",
      category: "Motion & Rig",
      kind: "zoom",
      colors: [C.pink, C.mint],
      desc: "Infinite music-synced BPM scale thump expression with adjustable BPM & pump strength %.",
      guide: {
        summary: "Automatic rhythmic pulse synced cleanly to any song BPM — great for music edits, lyrics & speaker overlays.",
        layersInfo: "Adds BPM + Pump Strength Expression Sliders + rhythmic exponential decay scale pulse.",
        howToUse: "Enter your track BPM (e.g. 120 or 140), Pump Boost %, and click Apply.",
        proTip: "Set BPM to match your music and dial Pump Boost to 6-12% for crisp modern edit energy!"
      },
      schema: [
        fNum("bpm", "Track BPM", 124, 50, 220, 1, "Layout & Motion"),
        fNum("pump", "Scale Pump Boost %", 10, 1, 45, 1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var bpm = vNum("bpm", 124, 50, 220);
        var pump = vNum("pump", 10, 1, 45);
        var expr =
          'var bpm = effect("Beat BPM")("Slider");\n' +
          'var boost = effect("Pump Boost %")("Slider");\n' +
          'var period = 60 / Math.max(1, bpm);\n' +
          'var ph = (time % period) / period;\n' +
          'var k = Math.pow(1 - ph, 4) * boost;\n' +
          '[value[0] + k, value[1] + k];';
        for (var i = 0; i < ls.length; i++) {
          setSliderControl(ls[i], "Beat BPM", bpm);
          setSliderControl(ls[i], "Pump Boost %", pump);
          ls[i].transform.scale.expression = expr;
        }
        return "Added " + bpm + " BPM Beat Pump expression.";
      }
    },
    {
      id: "mot_3d_card_tilt",
      name: "2.5D Perspective Card Tilt",
      category: "Motion & Rig",
      kind: "clones",
      colors: [C.accent, C.mint],
      desc: "Converts selected layers into 3D perspective planes with animated swivel angle, Z lift & Drop Shadow.",
      guide: {
        summary: "Adds instant Motion-Array / UI-showcase 3D perspective angle and gentle depth float.",
        layersInfo: "Enables threeDLayer = true, eases Y Rotation swivel, adds subtle float & Drop Shadow.",
        howToUse: "Select a card/photo/text layer, customize X Tilt, Y Swivel Start/End, and Speed.",
        proTip: "Pair with a blurred dark background photo behind it for instant SaaS promo / UI reel aesthetics."
      },
      schema: [
        fNum("tiltX", "X Tilt deg", 8, -45, 45, 1, "Layout & Motion"),
        fNum("yawStart", "Start Y Angle deg", -28, -90, 90, 2, "Layout & Motion"),
        fNum("yawEnd", "End Y Angle deg", 10, -90, 90, 2, "Layout & Motion"),
        fNum("animSpeed", "Swivel Speed x", 1.0, 0.25, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "3D Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var tx = vNum("tiltX", 8, -45, 45);
        var y1 = vNum("yawStart", -28, -90, 90);
        var y2 = vNum("yawEnd", 10, -90, 90);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          l.threeDLayer = true;
          try { l.transform.xRotation.setValue(tx); } catch (ignore) {}
          try {
            l.transform.yRotation.setValueAtTime(t0, y1);
            l.transform.yRotation.setValueAtTime(t0 + speedDur(0.75), y2);
            easeAll(l.transform.yRotation, 86, 72);
          } catch (ignore) {}
          maybeDropShadow(l, true);
        }
        return "Applied 2.5D Perspective Card Tilt.";
      }
    },
    {
      id: "mot_spin_orbit_loop",
      name: "Endless Spin & Orbit Loop",
      category: "Motion & Rig",
      kind: "curve",
      role: "Motion Expression",
      colors: [C.accent, C.amber],
      desc: "Continuous endless turntable spin or circular orbit path via pure time expressions.",
      guide: {
        summary: "Drives smooth endless rotation or orbital floating paths without placing dozens of manual loop keyframes.",
        layersInfo: "Writes time-driven Rotation &/or circular Position orbit expressions onto target layer(s).",
        howToUse: "Dial Spin Speed deg/s (negative reverses), toggle Circular Orbit Path, and adjust Orbit Radius px.",
        proTip: "Great for vinyl discs, 3D stars, planet infographics, and spinning logo badges!"
      },
      schema: [
        fNum("spinDegSec", "Spin Speed deg/sec", 90, -360, 360, 15, "Layout & Motion"),
        fBool("orbitPath", "Also Orbit Around Center", false, "Layout & Motion"),
        fNum("orbitRadius", "Orbit Radius px", 65, 10, 260, 5, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var deg = vNum("spinDegSec", 90, -360, 360);
        var doOrb = vBool("orbitPath", false);
        var rad = vNum("orbitRadius", 65, 10, 260);
        var hz = (deg / 360.0);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var r0 = l.transform.rotation.value || 0;
          l.transform.rotation.expression = r0.toFixed(1) + " + time * " + deg.toFixed(1) + ";";
          if (doOrb) {
            var p0 = l.transform.position.value;
            l.transform.position.expression = "var a = time * " + (hz * Math.PI * 2).toFixed(3) + "; [" + p0[0].toFixed(1) + " + Math.cos(a) * " + rad + ", " + p0[1].toFixed(1) + " + Math.sin(a) * " + rad + "];";
          }
        }
        return "Applied Endless Spin" + (doOrb ? " & Orbit Loop." : " Loop.");
      }
    },
    {
      id: "mot_squash_stretch",
      name: "Cartoon Squash & Stretch Pop",
      category: "Motion & Rig",
      kind: "curve",
      role: "Motion Preset",
      colors: [C.pink, C.mint],
      desc: "Rubberized volume-conserving X/Y Squash & Stretch bounce into 100% rest with Easy Ease.",
      guide: {
        summary: "Adds classic Pixar-style elastic physical mass to popups, icons, stickers, and headline cards.",
        layersInfo: "4 Easy-Eased non-uniform X/Y Scale keyframes conserving area during overshoot & settle.",
        howToUse: "Dial Squash Intensity % (wider/flatter squeeze), Animation Speed x, and Drop Shadow.",
        proTip: "Run Snap Anchor Point (Bottom Center) first for logos jumping up off a floor line!"
      },
      schema: [
        fNum("squashAmt", "Squash Intensity %", 28, 8, 60, 2, "Layout & Motion"),
        fNum("animSpeed", "Bounce Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var sq = vNum("squashAmt", 28, 8, 60);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var sc = ls[i].transform.scale;
          sc.setValueAtTime(t0, [100 + sq, Math.max(30, 100 - sq)]);
          sc.setValueAtTime(t0 + speedDur(0.14), [Math.max(40, 100 - sq * 0.65), 100 + sq * 0.65]);
          sc.setValueAtTime(t0 + speedDur(0.30), [100 + sq * 0.25, 100 - sq * 0.25]);
          sc.setValueAtTime(t0 + speedDur(0.46), [100, 100]);
          easeAll(sc, 86, 78);
          maybeDropShadow(ls[i], true);
        }
        return "Applied Cartoon Squash & Stretch Pop.";
      }
    },
    {
      id: "mot_camera_shake_impact",
      name: "Earthquake Impact Shake Burst (CTI)",
      category: "Motion & Rig",
      kind: "curve",
      role: "Keyframe Shake",
      colors: [C.pink, C.amber],
      desc: "Explosive damped camera rumble keyframes triggered at CTI with configurable magnitude, decay & overscan.",
      guide: {
        summary: "Adds heavy bass-drop seismic shake right at CTI that cleanly settles back to 0 without trembling all clip long.",
        layersInfo: "Bakes decaying Position + Rotation rumble keyframes from CTI + applies safe scale overscan.",
        howToUse: "Place CTI on a bass hit or slam, set Shake Strength px, Spin Jolt deg, Decay Speed x & Safe Overscan %.",
        proTip: "Stack with Negative Beat Flash or Whip Zoom Cut at CTI for maximum music-video punch!"
      },
      schema: [
        fNum("ampPx", "Impact Strength px", 32, 6, 90, 2, "Layout & Motion"),
        fNum("rotDeg", "Tilt Jolt deg", 4.5, 0, 16, 0.5, "Layout & Motion"),
        fNum("overscan", "Safe Overscan %", 108, 100, 130, 1, "Layout & Motion"),
        fNum("animSpeed", "Decay Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var amp = vNum("ampPx", 32, 6, 90);
        var rotA = vNum("rotDeg", 4.5, 0, 16);
        var os = vNum("overscan", 108, 100, 130) / 100.0;
        var spd = vNum("animSpeed", 1.0, 0.4, 2.5);
        var ls = selectedOrFirstLayer(c);
        var offsets = [[1, -0.7], [-0.85, 0.65], [0.65, 0.45], [-0.45, -0.35], [0.22, -0.18], [-0.1, 0.08], [0, 0]];
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var sc = l.transform.scale.value;
          if (os > 1.0) offsetVec2Prop(l.transform.scale, (sc[0] || 100) * (os - 1), (sc[1] || 100) * (os - 1));
          var p0 = l.transform.position.value;
          var r0 = l.transform.rotation.value || 0;
          l.transform.position.setValueAtTime(t0, [p0[0], p0[1]]);
          l.transform.rotation.setValueAtTime(t0, r0);
          for (var k = 0; k < offsets.length; k++) {
            var kt = t0 + ((k + 1) * 2 / (fps * spd));
            var fade = (1.0 - k / (offsets.length - 1));
            l.transform.position.setValueAtTime(kt, [p0[0] + offsets[k][0] * amp, p0[1] + offsets[k][1] * amp]);
            l.transform.rotation.setValueAtTime(kt, r0 + ((k % 2 === 0 ? 1 : -1) * rotA * fade));
          }
          easeAll(l.transform.position, 65, 65);
        }
        return "Keyframed Earthquake Impact Shake Burst at CTI.";
      }
    },
    {
      id: "mot_graph_curve_pack",
      name: "Pro Graph Curve Library (Ease/Overshoot)",
      category: "Motion & Rig",
      kind: "curve",
      role: "Curve Library",
      colors: [C.accent, C.mint],
      desc: "Nupro-style speed-graph presets (Quart, Quint, Back Overshoot, Expo Punch, Elastic Settle) applied to keys or auto-animated.",
      guide: {
        summary: "Applies dialed After Effects / Premiere Pro motion graph curves across selected keyframes—or auto-animates a snappy entrance if unkeyed.",
        layersInfo: "Shapes Temporal Ease across Transform channels (or keys a clean Scale + Position slide with your chosen curve).",
        howToUse: "Choose Graph Curve Style, dial Curve Aggression %, and set Curve Speed x.",
        proTip: "Select any unkeyed graphic or title and click once for instant Back Overshoot pro motion!"
      },
      schema: [
        fSel("curvePreset", "Graph Curve Style", "Back Overshoot", ["Quart Smooth In/Out", "Quint Snap Exit", "Back Overshoot", "Expo Punch In", "Elastic Bounce Settle"], "Layout & Motion"),
        fNum("curveStrength", "Curve Aggression %", 88, 25, 100, 3, "Layout & Motion"),
        fNum("animSpeed", "Curve Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var mode = vSelIndex("curvePreset", ["Quart Smooth In/Out", "Quint Snap Exit", "Back Overshoot", "Expo Punch In", "Elastic Bounce Settle"], 2);
        var inf = vNum("curveStrength", 88, 25, 100);
        var ls = selectedOrFirstLayer(c);
        var keyedCount = 0;

        var inInf = mode === 1 ? Math.round(inf * 0.45) : inf;
        var outInf = mode === 3 ? Math.round(inf * 0.45) : inf;

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var tr = l.transform;
          var props = [tr.anchorPoint, tr.position, tr.scale, tr.rotation, tr.opacity];
          var hadKeys = 0;
          for (var pi = 0; pi < props.length; pi++) {
            var pr = props[pi];
            if (!pr || pr.numKeys < 2) continue;
            hadKeys++;
            for (var k = 1; k <= pr.numKeys; k++) {
              try {
                var dims = pr.keyInTemporalEase(k).length;
                var ins = [], outs = [];
                for (var d = 0; d < dims; d++) {
                  ins.push(new KeyframeEase(0, k === 1 ? Math.round(outInf * 0.35) : inInf));
                  outs.push(new KeyframeEase(0, k === pr.numKeys ? Math.round(inInf * 0.35) : outInf));
                }
                pr.setTemporalEaseAtKey(k, ins, outs);
                keyedCount++;
              } catch (ignore) {}
            }
          }
          if (hadKeys === 0) {
            var sc0 = tr.scale.value;
            var p0 = tr.position.value;
            var dy = Math.round(unitSize(c) * 0.08);
            tr.position.setValueAtTime(t0, [p0[0], p0[1] + dy]);
            tr.position.setValueAtTime(t0 + speedDur(0.45), [p0[0], p0[1]]);
            easeAll(tr.position, inInf, outInf);

            tr.scale.setValueAtTime(t0, [sc0[0] * 0.65, sc0[1] * 0.65]);
            if (mode === 2) {
              tr.scale.setValueAtTime(t0 + speedDur(0.28), [sc0[0] * 1.14, sc0[1] * 1.14]);
              tr.scale.setValueAtTime(t0 + speedDur(0.48), [sc0[0], sc0[1]]);
            } else if (mode === 4) {
              tr.scale.setValueAtTime(t0 + speedDur(0.24), [sc0[0] * 1.16, sc0[1] * 1.16]);
              tr.scale.setValueAtTime(t0 + speedDur(0.38), [sc0[0] * 0.94, sc0[1] * 0.94]);
              tr.scale.setValueAtTime(t0 + speedDur(0.54), [sc0[0], sc0[1]]);
            } else {
              tr.scale.setValueAtTime(t0 + speedDur(0.44), [sc0[0], sc0[1]]);
            }
            easeAll(tr.scale, inInf, outInf);
          }
        }
        return keyedCount > 0
          ? "Applied " + vStr("curvePreset", "Back Overshoot") + " curve to " + keyedCount + " keyframe(s)."
          : "Animated " + ls.length + " layer(s) with " + vStr("curvePreset", "Back Overshoot") + " curve.";
      }
    },
    {
      id: "mot_morph_bounce_jelly",
      name: "Jelly Morph & Elastic Impact Rig",
      category: "Motion & Rig",
      kind: "curve",
      role: "Morph Motion",
      colors: [C.pink, C.accent],
      desc: "Rubber-hose jelly squash-stretch impact combined with optical Morph Blur warp right across the CTI beat.",
      guide: {
        summary: "Adds tactile rubbery bounce and liquid optical deformation on cards, UI graphics, logos, or clips at CTI.",
        layersInfo: "Keys multi-stage non-uniform Scale squash/stretch + Rotation wobble + ecfx.pro-morph-blur Jelly Squash burst + Drop Shadow.",
        howToUse: "Place CTI on your hit frame, set Jelly Squash %, Morph Blur Warp %, Wobble Tilt deg, and Bounce Speed x.",
        proTip: "Drop Morph Blur Warp to 0 for crisp vector cartoon squash, or push above 60% for trippy jelly reels transitions."
      },
      schema: [
        fNum("squashAmt", "Jelly Squash Strength %", 28, 8, 60, 2, "Layout & Motion"),
        fNum("morphWarp", "Morph Blur Warp %", 48, 0, 100, 4, "Effects & Polish"),
        fNum("rotWobble", "Wobble Tilt deg", 6, 0, 22, 1, "Layout & Motion"),
        fNum("animSpeed", "Bounce Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var sq = vNum("squashAmt", 28, 8, 60);
        var mw = vNum("morphWarp", 48, 0, 100);
        var rw = vNum("rotWobble", 6, 0, 22);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var sc0 = l.transform.scale.value;
          var r0 = l.transform.rotation.value || 0;
          l.transform.scale.setValueAtTime(t0, [sc0[0], sc0[1]]);
          l.transform.scale.setValueAtTime(t0 + speedDur(0.10), [sc0[0] * (1 + sq / 100.0), sc0[1] * (1 - sq / 100.0)]);
          l.transform.scale.setValueAtTime(t0 + speedDur(0.22), [sc0[0] * (1 - sq * 0.65 / 100.0), sc0[1] * (1 + sq * 0.65 / 100.0)]);
          l.transform.scale.setValueAtTime(t0 + speedDur(0.36), [sc0[0] * (1 + sq * 0.25 / 100.0), sc0[1] * (1 - sq * 0.25 / 100.0)]);
          l.transform.scale.setValueAtTime(t0 + speedDur(0.50), [sc0[0], sc0[1]]);
          easeAll(l.transform.scale, 86, 78);

          if (rw > 0.2) {
            l.transform.rotation.setValueAtTime(t0, r0);
            l.transform.rotation.setValueAtTime(t0 + speedDur(0.12), r0 - rw);
            l.transform.rotation.setValueAtTime(t0 + speedDur(0.28), r0 + rw * 0.55);
            l.transform.rotation.setValueAtTime(t0 + speedDur(0.46), r0);
            easeAll(l.transform.rotation, 80, 74);
          }
          if (mw > 0) {
            var mb = safeAddEffect(l, "ecfx.pro-morph-blur", { 1: 1, 3: 18, 4: 8, 5: 30, 6: mw });
            addKeyedBurst(mb.property(2), t0 + speedDur(0.08), 85, 0, 3, 7, fps);
          }
          maybeDropShadow(l, true);
        }
        return "Applied Jelly Morph & Elastic Impact Rig.";
      }
    },
    {
      id: "mot_utility_layers",
      name: "Instant Adjustment / Gradient / Utility Layer",
      category: "Motion & Rig",
      kind: "rig",
      role: "Utility Spawner",
      colors: [C.accent, C.amber],
      desc: "1-click utility layer generator: master Adjustment Layer, dual-color Gradient Ramp, Vignette Solid, or 2.35:1 Cinema Matte.",
      guide: {
        summary: "Spawns everyday timeline utility layers sized accurately to any comp resolution (9:16 Reels or 16:9 YouTube).",
        layersInfo: "Creates an Adjustment Layer, Gradient Ramp backdrop, dark contrast Vignette solid, or dual Cinema Letterbox bars.",
        howToUse: "Pick Utility Layer Type, set Primary/Secondary colors, Opacity %, Blur px, and whether to place at Top or Bottom.",
        proTip: "Put an Adjustment Layer at the top of your stack before applying any Cinema LUT so it grades all clips below at once!"
      },
      schema: [
        fSel("layerMode", "Utility Layer Type", "Adjustment Layer (FX Master)", ["Adjustment Layer (FX Master)", "Gradient Backdrop Ramp", "Vignette Darkener Solid", "2.35:1 Cinema Matte"], "Effects & Polish"),
        fColor("accentColor", "Top / Primary Color", "#1E3A8A"),
        fColor("bgColor", "Bottom / Secondary Color", "#09090B"),
        fNum("opacityPct", "Layer Opacity %", 100, 10, 100, 5, "Effects & Polish"),
        fNum("bgBlur", "Soft Backdrop Blur px", 0, 0, 80, 2, "Effects & Polish"),
        fBool("placeTop", "Place At Top of Stack", true, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var mode = vSelIndex("layerMode", ["Adjustment Layer (FX Master)", "Gradient Backdrop Ramp", "Vignette Darkener Solid", "2.35:1 Cinema Matte"], 0);
        var topPlace = vBool("placeTop", true);
        var op = vNum("opacityPct", 100, 10, 100);
        var blAmt = vNum("bgBlur", 0, 0, 80);

        if (mode === 3) {
          var barH = Math.max(16, Math.round(c.height * 0.115));
          var barCol = vColHex("bgColor", "#09090B");
          var tBar = addShapeLayer(c, { kind: "rect", name: "Cinema Matte Top", size: [c.width, barH], fill: barCol, position: [c.width * 0.5, barH * 0.5] });
          var bBar = addShapeLayer(c, { kind: "rect", name: "Cinema Matte Bottom", size: [c.width, barH], fill: barCol, position: [c.width * 0.5, c.height - barH * 0.5] });
          tBar.transform.opacity.setValue(op);
          bBar.transform.opacity.setValue(op);
          if (!topPlace) { tBar.moveToEnd(); bBar.moveToEnd(); }
          return "Created 2.35:1 Cinema Matte Utility Bars.";
        }

        var l;
        if (mode === 0) {
          l = c.layers.addSolid([1, 1, 1], "Adjustment Layer (Master)", c.width, c.height, 1, c.duration);
          l.adjustmentLayer = true;
        } else if (mode === 1) {
          l = c.layers.addSolid(vColRgb("bgColor", "#09090B"), "Gradient Backdrop", c.width, c.height, 1, c.duration);
          try {
            var grad = l.effect.addProperty("ec.generate.gradientramp");
            grad.property(1).setValue([c.width * 0.15, 0]);
            grad.property(2).setValue(vColRgba("accentColor", "#1E3A8A"));
            grad.property(3).setValue([c.width * 0.85, c.height]);
            grad.property(4).setValue(vColRgba("bgColor", "#09090B"));
          } catch (ignore) {}
        } else {
          l = c.layers.addSolid(vColRgb("bgColor", "#09090B"), "Vignette Darkener", c.width, c.height, 1, c.duration);
          try {
            var vg = l.effect.addProperty("ec.color.vignette");
            vg.property(1).setValue(55);
          } catch (ignore) {}
          l.transform.opacity.setValue(Math.min(82, op));
        }

        if (l) {
          if (mode !== 2) l.transform.opacity.setValue(op);
          if (blAmt > 0.5) {
            try { l.effect.addProperty("ec.blur.gaussian").property(1).setValue(blAmt); } catch (ignore) {}
          }
          if (topPlace) l.moveToBeginning();
          else l.moveToEnd();
        }
        return "Spawned " + vStr("layerMode", "Utility Layer") + ".";
      }
    },
    {
      id: "mot_track_rig_setup",
      name: "Planar Tracker & Callout Null Rig",
      category: "Motion & Rig",
      kind: "rig",
      role: "Tracker Rig",
      colors: [C.mint, C.accent],
      desc: "Generates a zero-anchor Motion Tracker Null with locked sci-fi reticle rings, leader connector line & tracked callout tag.",
      guide: {
        summary: "Builds an instant point-tracker callout rig attached to a centered Null—ready to parent clips or pin onto moving objects.",
        layersInfo: "Track Target Null (0-anchor) + Glowing Reticle Ring + Center Lock Dot + Diagonal Leader Line + Callout Badge Pill & Label.",
        howToUse: "Customize Callout Tag text, Reticle color, Motion Distance px & HUD Scale %, and toggle Parent Selected Layer.",
        proTip: "Keyframe or adjust 'Track Target Null' position over your moving car, product, or person and the entire callout follows cleanly!"
      },
      schema: [
        fText("headline", "Tracked Callout Tag", "LOCKED TARGET"),
        fColor("accentColor", "Tracker Reticle Color", "#22D3EE"),
        fColor("textColor", "Label Ink Color", "#F8FAFC"),
        fNum("driftPx", "Simulated Track Motion px", 22, 0, 80, 2, "Layout & Motion"),
        fNum("boxScale", "HUD Marker Scale %", 100, 50, 180, 5, "Layout & Motion"),
        fBool("parentSelected", "Parent Selected Layer to Null", true, "Layout & Motion"),
        fBool("enableGlow", "Reticle Outer Glow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var accHex = vColHex("accentColor", "#22D3EE");
        var txtHex = vColHex("textColor", "#F8FAFC");
        var drift = vNum("driftPx", 22, 0, 80);
        var hudSc = vNum("boxScale", 100, 50, 180);

        var origSel = (c.selectedLayers && c.selectedLayers.length > 0) ? c.selectedLayers[0] : null;
        var rig = addNullRig(c, cx, cy, "Track Target Null");

        var ringSz = Math.max(24, Math.round(u * 0.14));
        var ring = addShapeLayer(c, { kind: "ellipse", name: "Track Reticle Ring", size: [ringSz, ringSz], fill: false, stroke: accHex, strokeWidth: Math.max(2, Math.round(u * 0.008)) });
        ring.parent = rig;
        ring.transform.position.setValue([0, 0]);
        ring.transform.scale.setValue([hudSc, hudSc]);
        maybeOuterGlow(ring, true);

        var dot = addShapeLayer(c, { kind: "ellipse", name: "Track Center Dot", size: [Math.round(ringSz * 0.28), Math.round(ringSz * 0.28)], fill: accHex });
        dot.parent = rig;
        dot.transform.position.setValue([0, 0]);
        dot.transform.scale.setValue([hudSc, hudSc]);

        var dx = Math.round(u * 0.16);
        var dy = -Math.round(u * 0.14);
        var leadRes = app.run("shape.newPath", {
          space: "comp",
          vertices: [[cx, cy], [cx + dx, cy + dy], [cx + dx + Math.round(u * 0.08), cy + dy]],
          closed: false,
          fill: false,
          stroke: accHex,
          strokeWidth: Math.max(2, Math.round(u * 0.006)),
          name: "Track Leader Line"
        });
        addTrimAnimation(c, leadRes, t0, 0.45, false);
        var leadLayer = leadRes && leadRes.layer ? findLayerByIdOrName(c, leadRes.layer) : null;
        if (leadLayer) {
          leadLayer.parent = rig;
          leadLayer.transform.position.setValue([0, 0]);
        }

        var tagStr = vStr("headline", "LOCKED TARGET");
        var fs = Math.max(10, Math.round(u * 0.042));
        var pillW = Math.max(Math.round(u * 0.28), Math.round(tagStr.length * fs * 0.64 + u * 0.06));
        var pillH = Math.round(u * 0.085);
        var pillX = dx + Math.round(u * 0.08) + Math.round(pillW * 0.5);
        if (cx + pillX + pillW * 0.5 > c.width * 0.94) {
          pillX = Math.round(c.width * 0.94 - cx - pillW * 0.5);
        }

        var pill = addShapeLayer(c, { kind: "rounded", name: "Track Tag Pill", size: [pillW, pillH], fill: "#0F172A", stroke: accHex, strokeWidth: 2 });
        pill.parent = rig;
        pill.transform.position.setValue([pillX, dy]);
        pill.transform.scale.setValue([hudSc, hudSc]);
        maybeDropShadow(pill, true);

        var lbl = addTextLayer(c, { text: tagStr, name: "Track Callout Label", size: fs, fill: txtHex, justify: "center" });
        lbl.parent = rig;
        lbl.transform.position.setValue([pillX, dy + Math.round(fs * 0.34)]);
        lbl.transform.scale.setValue([hudSc, hudSc]);

        if (drift > 0) {
          rig.transform.position.setValueAtTime(t0, [cx - drift * 0.5, cy + drift * 0.35]);
          rig.transform.position.setValueAtTime(t0 + speedDur(0.45), [cx, cy]);
          rig.transform.position.setValueAtTime(t0 + speedDur(0.95), [cx + drift * 0.5, cy - drift * 0.25]);
          easeAll(rig.transform.position, 82, 82);
        }
        if (vBool("parentSelected", true) && origSel && origSel.id !== rig.id) {
          try { origSel.parent = rig; } catch (ignore) {}
        }
        return "Created Planar Tracker & Callout Null Rig.";
      }
    },
    {
      id: "mot_speed_ramp_curve",
      name: "Pro Speed-Ramp Burst (Time Remap + Whip)",
      category: "Motion & Rig",
      kind: "curve",
      role: "Speed Ramp",
      colors: [C.pink, C.amber],
      desc: "Automates velocity speed-ramping with Time Remap curve keyframes + synchronized Morph Blur & zoom surge at CTI.",
      guide: {
        summary: "Adds dramatic fast->slow-mo->fast Premiere/AE velocity ramps in 1 click plus optical speed-blur enhancement.",
        layersInfo: "Enables & eases Time Remapping keyframes (when Footage/Comp) + keys Zoom Punch Scale + ecfx.pro-morph-blur velocity streak.",
        howToUse: "Place CTI on your action apex, pick Speed Ramp Profile, Motion Velocity Blur %, Zoom Punch %, and Tempo.",
        proTip: "Works on both live video footage (real Time Remap speed curves!) and still images (optical zoom velocity pulse)."
      },
      schema: [
        fSel("rampStyle", "Speed Ramp Profile", "Fast -> Slow-Mo -> Fast", ["Fast -> Slow-Mo -> Fast", "Slow-Mo -> Whip Fast", "Heartbeat Double Ramp"], "Layout & Motion"),
        fNum("blurBoost", "Motion Velocity Blur %", 55, 0, 100, 5, "Effects & Polish"),
        fNum("zoomPunch", "Ramp Zoom Punch %", 112, 100, 145, 2, "Layout & Motion"),
        fNum("animSpeed", "Ramp Tempo x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var mode = vSelIndex("rampStyle", ["Fast -> Slow-Mo -> Fast", "Slow-Mo -> Whip Fast", "Heartbeat Double Ramp"], 0);
        var bBoost = vNum("blurBoost", 55, 0, 100);
        var zp = vNum("zoomPunch", 112, 100, 145) / 100.0;
        var ls = selectedOrFirstLayer(c);
        var remapped = 0;

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          try {
            l.timeRemapEnabled = true;
            var trProp = l.property("ADBE Time Remapping");
            if (trProp) {
              var span = speedDur(0.75);
              var vStart = Math.max(0, t0 - span * 0.5);
              if (mode === 0) {
                trProp.setValueAtTime(vStart, vStart);
                trProp.setValueAtTime(t0, t0 + 0.15);
                trProp.setValueAtTime(t0 + span * 0.45, t0 + 0.24);
                trProp.setValueAtTime(t0 + span * 0.85, t0 + span * 0.95);
              } else if (mode === 1) {
                trProp.setValueAtTime(vStart, vStart);
                trProp.setValueAtTime(t0, vStart + 0.12);
                trProp.setValueAtTime(t0 + span * 0.55, t0 + span * 0.85);
              } else {
                trProp.setValueAtTime(vStart, vStart);
                trProp.setValueAtTime(t0 - span * 0.12, t0 + 0.08);
                trProp.setValueAtTime(t0 + span * 0.18, t0 + 0.10);
                trProp.setValueAtTime(t0 + span * 0.48, t0 + span * 0.52);
              }
              easeAll(trProp, 88, 86);
              remapped++;
            }
          } catch (notFootage) {}

          if (zp > 1.005) {
            var sc0 = l.transform.scale.value;
            l.transform.scale.setValueAtTime(Math.max(0, t0 - speedDur(0.18)), [sc0[0], sc0[1]]);
            l.transform.scale.setValueAtTime(t0, [sc0[0] * zp, sc0[1] * zp]);
            if (mode === 2) {
              l.transform.scale.setValueAtTime(t0 + speedDur(0.14), [sc0[0] * (1 + (zp - 1) * 0.35), sc0[1] * (1 + (zp - 1) * 0.35)]);
              l.transform.scale.setValueAtTime(t0 + speedDur(0.28), [sc0[0] * zp, sc0[1] * zp]);
            }
            l.transform.scale.setValueAtTime(t0 + speedDur(0.50), [sc0[0], sc0[1]]);
            easeAll(l.transform.scale, 86, 80);
          }

          if (bBoost > 0) {
            var mb = safeAddEffect(l, "ecfx.pro-morph-blur", { 1: 0, 3: 0, 4: 10, 5: 25, 6: bBoost });
            addKeyedBurst(mb.property(2), t0, 72, 0, 4, 8, fps);
          }
        }
        return remapped > 0
          ? "Applied Time-Remap Speed Ramp + Velocity Blur (" + vStr("rampStyle", "Ramp") + ")."
          : "Applied Optical Velocity Speed-Ramp Burst.";
      }
    },
    {
      id: "mot_parallax_wiggle_axis",
      name: "Directional Motion Wiggle & Zoom Pulse",
      category: "Motion & Rig",
      kind: "curve",
      role: "Wiggle Engine",
      colors: [C.accent, C.mint],
      desc: "Clean single-axis camera glide, vertical float, diagonal orbit, or scale zoom pump expression with automatic edge overscan.",
      guide: {
        summary: "Adds controlled single-axis handheld float or beat-synced Zoom Pulse without erratic 2D camera shaking.",
        layersInfo: "Applies safe edge Scale overscan + trigonometric sine expression along Horizontal, Vertical, Diagonal, or Scale Zoom axes.",
        howToUse: "Choose Motion Axis Mode, dial Frequency Hz, Distance px, Scale Pulse %, and Safe Overscan %.",
        proTip: "Horizontal Glide at 0.8 Hz + 108% Overscan turns static product mockups into organic camera pan B-roll."
      },
      schema: [
        fSel("axisMode", "Motion Axis Mode", "Horizontal Glide", ["Horizontal Glide", "Vertical Float", "Diagonal Orbit", "Zoom Pulse"], "Layout & Motion"),
        fNum("freqHz", "Motion Frequency Hz", 1.8, 0.3, 8.0, 0.2, "Layout & Motion"),
        fNum("ampPx", "Motion Distance px", 28, 4, 100, 2, "Layout & Motion"),
        fNum("zoomPulse", "Scale Pulse %", 6, 0, 30, 1, "Layout & Motion"),
        fNum("overscan", "Safe Overscan %", 108, 100, 130, 1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var mode = vSelIndex("axisMode", ["Horizontal Glide", "Vertical Float", "Diagonal Orbit", "Zoom Pulse"], 0);
        var hz = vNum("freqHz", 1.8, 0.3, 8.0);
        var amp = vNum("ampPx", 28, 4, 100);
        var zp = vNum("zoomPulse", 6, 0, 30);
        var os = vNum("overscan", 108, 100, 130) / 100.0;
        var ls = selectedOrFirstLayer(c);

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          if (os > 1.0 && l.transform.scale) {
            var sc = l.transform.scale.value;
            offsetVec2Prop(l.transform.scale, (sc[0] || 100) * (os - 1), (sc[1] || 100) * (os - 1));
          }
          var wPhase = "Math.sin(time * " + (hz * Math.PI * 2).toFixed(3) + ")";
          var cPhase = "Math.cos(time * " + (hz * Math.PI * 2).toFixed(3) + ")";
          if (mode === 0) {
            l.transform.position.expression = "[value[0] + " + wPhase + " * " + amp + ", value[1]];";
          } else if (mode === 1) {
            l.transform.position.expression = "[value[0], value[1] + " + wPhase + " * " + amp + "];";
          } else if (mode === 2) {
            l.transform.position.expression = "[value[0] + " + wPhase + " * " + amp + ", value[1] + " + cPhase + " * " + Math.round(amp * 0.65) + "];";
          } else {
            l.transform.position.expression = "[value[0] + " + wPhase + " * " + Math.round(amp * 0.25) + ", value[1]];";
          }
          if (zp > 0.1 || mode === 3) {
            var pulse = mode === 3 ? Math.max(8, zp) : zp;
            l.transform.scale.expression = "var p = Math.sin(time * " + (hz * Math.PI * 2).toFixed(3) + ") * " + pulse + "; [value[0] + p, value[1] + p];";
          }
        }
        return "Applied " + vStr("axisMode", "Directional Wiggle") + " expression.";
      }
    },
    {
      id: "mot_align_distribute_rig",
      name: "MotionKit Auto Align, Grid & Stagger",
      category: "Motion & Rig",
      kind: "rig",
      role: "MotionKit",
      colors: [C.mint, C.text],
      desc: "Aligns layers to comp center, distributes multi-selected layers cleanly in rows/columns/cascades, and staggers animation timing.",
      guide: {
        summary: "MotionKit layer-organization utility aligning & spacing multiple layers symmetrically while animating a clean entrance pop.",
        layersInfo: "Centers single layers or distributes N selected layers evenly along Horizontal / Vertical / Cascade grid + staggers inPoints.",
        howToUse: "Select 1+ layers (or leave empty to act on bottom layer), pick Align / Distribute Mode, Spacing %, Stagger Frames & Tempo.",
        proTip: "Select 4 photo cards on one spot, pick 'Distribute Horizontal' with 4-frame stagger to auto-build a clean showcase shelf!"
      },
      schema: [
        fSel("alignMode", "Align / Layout Mode", "Distribute Horizontal", ["Center Comp", "Distribute Horizontal", "Distribute Vertical", "Cascade Stagger"], "Layout & Motion"),
        fNum("gapPct", "Spread Width %", 68, 20, 92, 2, "Layout & Motion"),
        fNum("staggerFrames", "Stagger Delay (frames)", 3, 0, 24, 1, "Layout & Motion"),
        fNum("animSpeed", "Entrance Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var mode = vSelIndex("alignMode", ["Center Comp", "Distribute Horizontal", "Distribute Vertical", "Cascade Stagger"], 1);
        var spanF = vNum("gapPct", 68, 20, 92) / 100.0;
        var stagF = vNum("staggerFrames", 3, 0, 24);
        var ls = selectedOrFirstLayer(c);
        var n = ls.length;

        for (var i = 0; i < n; i++) {
          var l = ls[i];
          var frac = n > 1 ? (i / (n - 1)) - 0.5 : 0;
          var tx = c.width * 0.5;
          var ty = c.height * 0.5;
          if (mode === 1 && n > 1) tx = c.width * (0.5 + frac * spanF);
          else if (mode === 2 && n > 1) ty = c.height * (0.5 + frac * spanF);
          else if (mode === 3 && n > 1) { tx = c.width * (0.5 + frac * spanF * 0.6); ty = c.height * (0.5 + frac * spanF * 0.6); }

          var curP = l.transform.position.value;
          offsetVec2Prop(l.transform.position, tx - curP[0], ty - curP[1]);
          var dt = t0 + (i * stagF) / fps;
          var sc0 = l.transform.scale.value;
          l.transform.scale.setValueAtTime(dt, [sc0[0] * 0.80, sc0[1] * 0.80]);
          l.transform.scale.setValueAtTime(dt + speedDur(0.32), [sc0[0], sc0[1]]);
          easeAll(l.transform.scale, 86, 76);
        }
        return "Applied MotionKit Align & Stagger across " + n + " layer(s).";
      }
    },
    {
      id: "mot_proximity_scale_rig",
      name: "MotionKit Proximity Breathe Wave",
      category: "Motion & Rig",
      kind: "curve",
      role: "MotionKit",
      colors: [C.accent, C.mint],
      desc: "Proximity-inspired rhythmic lens focus swell smoothly breathing scale and opacity relative to comp distance.",
      guide: {
        summary: "Adds smooth organic showcase scale breathing across active cards, logos, or HUD graphics via expression math.",
        layersInfo: "Applies normalized radial wave expressions on Scale & Opacity based on layer distance and Pulse Frequency Hz.",
        howToUse: "Dial Minimum Scale %, Maximum Scale %, and Pulse Frequency Hz.",
        proTip: "Apply to multi-card galleries before orbiting them so foreground cards gently swell toward camera center!"
      },
      schema: [
        fNum("minScale", "Idle Scale Offset %", -6, -30, 10, 1, "Layout & Motion"),
        fNum("maxScale", "Peak Swell Offset %", 12, 2, 45, 1, "Layout & Motion"),
        fNum("pulseHz", "Wave Frequency Hz", 1.2, 0.2, 5.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var mn = vNum("minScale", -6, -30, 10);
        var mx = vNum("maxScale", 12, 2, 45);
        var hz = vNum("pulseHz", 1.2, 0.2, 5.0);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          l.transform.scale.expression = "var w = (Math.sin(time * " + (hz * Math.PI * 2).toFixed(3) + " + " + (i * 0.7).toFixed(2) + ") + 1) * 0.5; var d = " + mn + " + (" + (mx - mn) + ") * w; [value[0] + d, value[1] + d];";
          maybeDropShadow(l, true);
        }
        return "Applied MotionKit Proximity Breathe Wave.";
      }
    },
    {
      id: "mot_curvekit_bakery",
      name: "CurveKit Ease Bakery & Overshoot",
      category: "Motion & Rig",
      kind: "curve",
      role: "CurveKit",
      colors: [C.pink, C.amber],
      desc: "CurveKit graph editor preset applicator baking crisp Expo/Back/Elastic temporal curves or auto-animating slide overshoot.",
      guide: {
        summary: "One-click CurveKit easing bakery: dials asymmetrical incoming/outgoing Bezier tension & optional bounce overshoot.",
        layersInfo: "Applies KeyframeEase across all existing keyframed properties—or keys a crisp horizontal slide + overshoot if unkeyed.",
        howToUse: "Pick CurveKit Profile, Ease In/Out %, Overshoot Bounce %, and Speed x.",
        proTip: "Expo Whip (In 92% / Out 35%) creates rapid launch starts that glide smoothly to rest!"
      },
      schema: [
        fSel("curveName", "CurveKit Profile", "CurveKit Expo Whip", ["CurveKit Expo Whip", "CurveKit Back Bounce", "CurveKit Heavy Brake", "CurveKit Symmetric Flow"], "Layout & Motion"),
        fNum("easeIn", "Incoming Ease %", 90, 15, 100, 3, "Layout & Motion"),
        fNum("easeOut", "Outgoing Ease %", 45, 15, 100, 3, "Layout & Motion"),
        fNum("overshootPct", "Overshoot Pop %", 14, 0, 35, 2, "Layout & Motion"),
        fNum("animSpeed", "Motion Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var mode = vSelIndex("curveName", ["CurveKit Expo Whip", "CurveKit Back Bounce", "CurveKit Heavy Brake", "CurveKit Symmetric Flow"], 0);
        var ei = vNum("easeIn", 90, 15, 100);
        var eo = vNum("easeOut", 45, 15, 100);
        var ov = vNum("overshootPct", 14, 0, 35) / 100.0;
        var ls = selectedOrFirstLayer(c);
        var count = 0;

        if (mode === 3) { ei = 84; eo = 84; }
        else if (mode === 2) { ei = 96; eo = 24; }

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var tr = l.transform;
          var props = [tr.anchorPoint, tr.position, tr.scale, tr.rotation, tr.opacity];
          var hit = 0;
          for (var pIdx = 0; pIdx < props.length; pIdx++) {
            var pr = props[pIdx];
            if (!pr || pr.numKeys < 2) continue;
            hit++;
            for (var k = 1; k <= pr.numKeys; k++) {
              try {
                var dims = pr.keyInTemporalEase(k).length;
                var ins = [], outs = [];
                for (var d = 0; d < dims; d++) {
                  ins.push(new KeyframeEase(0, k === 1 ? 20 : ei));
                  outs.push(new KeyframeEase(0, k === pr.numKeys ? 20 : eo));
                }
                pr.setTemporalEaseAtKey(k, ins, outs);
                count++;
              } catch (ignore) {}
            }
          }
          if (hit === 0) {
            var p0 = tr.position.value;
            var sc0 = tr.scale.value;
            var dx = Math.round(unitSize(c) * 0.14);
            tr.position.setValueAtTime(t0, [p0[0] - dx, p0[1]]);
            if (mode === 1 && ov > 0.01) {
              tr.position.setValueAtTime(t0 + speedDur(0.28), [p0[0] + dx * ov * 1.4, p0[1]]);
              tr.position.setValueAtTime(t0 + speedDur(0.46), [p0[0], p0[1]]);
            } else {
              tr.position.setValueAtTime(t0 + speedDur(0.42), [p0[0], p0[1]]);
            }
            easeAll(tr.position, ei, eo);
            tr.scale.setValueAtTime(t0, [sc0[0] * 0.78, sc0[1] * 0.78]);
            tr.scale.setValueAtTime(t0 + speedDur(0.26), [sc0[0] * (1 + ov), sc0[1] * (1 + ov)]);
            tr.scale.setValueAtTime(t0 + speedDur(0.44), [sc0[0], sc0[1]]);
            easeAll(tr.scale, ei, eo);
          }
        }
        return count > 0
          ? "Baked " + vStr("curveName", "CurveKit") + " onto " + count + " keyframe(s)."
          : "Baked " + vStr("curveName", "CurveKit") + " overshoot curve onto layer.";
      }
    },
    {
      id: "mot_orbitkit_extrude_fx",
      name: "OrbitKit 3D Extrude + Metallic Sweep Tool",
      category: "Motion & Rig",
      kind: "box",
      role: "OrbitKit",
      colors: [C.accent, C.pink],
      desc: "One-click OrbitKit launcher adding 3D depth extrusion, animated metallic light sweep sheen & subtle 2.5D UI tilt.",
      guide: {
        summary: "Quickly converts flat logos, cards, shapes, or headlines into sculpted 3D extruded badges with animated sheen.",
        layersInfo: "Applies ecfx.extrude-3d.wasm + keyframed ecfx.light-sweep.wasm + optional 3D card angle + Drop Shadow.",
        howToUse: "Choose Extrude Finish, Depth Length px, Extrude Angle deg, Side/Sweep colors, Sweep Brightness % & 2.5D Tilt toggle.",
        proTip: "Awesome 1-click polish on SaaS cards, PNG logos, masked icons, and TitleKit banners!"
      },
      schema: [
        fSel("extrudeFinish", "Extrude Style", "Studio Metallic", ["Solid Color Block", "Studio Metallic", "Cyber Chrome", "Neon Rim Extrude"], "Effects & Polish"),
        fNum("depthPx", "3D Depth px", 18, 2, 60, 1, "Effects & Polish"),
        fNum("angleDeg", "Extrude Angle deg", 135, 0, 360, 5, "Effects & Polish"),
        fColor("extrudeColor", "3D Side Color", "#3B82F6"),
        fColor("sweepColor", "Sheen Sweep Color", "#FEF08A"),
        fNum("sweepIntensity", "Sheen Boost %", 140, 0, 250, 5, "Effects & Polish"),
        fBool("addTilt", "2.5D Swivel Angle", true, "Layout & Motion"),
        fBool("enableShadow", "3D Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var finishIdx = vSelIndex("extrudeFinish", ["Solid Color Block", "Studio Metallic", "Cyber Chrome", "Neon Rim Extrude"], 1);
        var ls = selectedOrFirstLayer(c);
        var swAmt = vNum("sweepIntensity", 140, 0, 250);
        var tilt = vBool("addTilt", true);

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          safeAddEffect(l, "ecfx.extrude-3d", {
            1: finishIdx,
            2: vNum("depthPx", 18, 2, 60),
            3: vNum("angleDeg", 135, 0, 360),
            4: vColRgba("extrudeColor", "#3B82F6"),
            5: 48,
            6: 100
          });
          if (swAmt > 0) {
            var sw = safeAddEffect(l, "ecfx.light-sweep", { 2: 28, 3: 24, 4: swAmt, 5: vColRgba("sweepColor", "#FEF08A"), 6: 50 });
            sw.property(1).setValueAtTime(t0, -25);
            sw.property(1).setValueAtTime(t0 + speedDur(0.75), 125);
            easeAll(sw.property(1), 82, 82);
          }
          if (tilt) {
            l.threeDLayer = true;
            try {
              l.transform.xRotation.setValue(6);
              l.transform.yRotation.setValueAtTime(t0, -18);
              l.transform.yRotation.setValueAtTime(t0 + speedDur(0.65), -8);
              easeAll(l.transform.yRotation, 84, 76);
            } catch (ignore) {}
          }
          maybeDropShadow(l, true);
        }
        return "Applied OrbitKit 3D Extrude + Metallic Sweep.";
      }
    },
    {
      id: "mot_keyframe_stagger_layers",
      name: "MotionKit Timeline Staircase Stagger",
      category: "Motion & Rig",
      kind: "curve",
      role: "MotionKit",
      colors: [C.mint, C.amber],
      desc: "Staggers layer inPoints smoothly by exact frame steps while injecting clean eased Opacity + Scale entrance keyframes.",
      guide: {
        summary: "Sequences multiple layers smoothly one after another with tactile spring scale & fade-in polish.",
        layersInfo: "Offsets layer inPoints / start keyframes by N frames across selected stack + keys Opacity & Scale bounce.",
        howToUse: "Dial Step Frames between layers, Fade Duration sec, Start Scale %, and Pop Speed x.",
        proTip: "Select icons, bullet text lines, or product cutouts top-to-bottom and run once to sequence a whole list cleanly!"
      },
      schema: [
        fNum("stepFrames", "Step Delay (frames)", 4, 1, 24, 1, "Layout & Motion"),
        fNum("fadeDur", "Entrance Duration sec", 0.28, 0.08, 1.2, 0.04, "Layout & Motion"),
        fNum("startScale", "Start Scale %", 78, 30, 120, 2, "Layout & Motion"),
        fNum("animSpeed", "Pop Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var stp = vNum("stepFrames", 4, 1, 24) / fps;
        var dur = speedDur(vNum("fadeDur", 0.28, 0.08, 1.2));
        var stSc = vNum("startScale", 78, 30, 120) / 100.0;
        var ls = selectedOrFirstLayer(c);

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var dt = t0 + i * stp;
          var sc0 = l.transform.scale.value;
          l.transform.opacity.setValueAtTime(dt, 0);
          l.transform.opacity.setValueAtTime(dt + dur * 0.7, 100);
          l.transform.scale.setValueAtTime(dt, [sc0[0] * stSc, sc0[1] * stSc]);
          l.transform.scale.setValueAtTime(dt + dur, [sc0[0], sc0[1]]);
          easeAll(l.transform.scale, 86, 76);
        }
        return "Staggered " + ls.length + " layer(s) by " + vNum("stepFrames", 4, 1, 24) + " frames.";
      }
    },
    {
      id: "snd_whoosh_cut",
      name: "SoundKit Whoosh / Whip Transition SFX",
      category: "Motion & Rig",
      kind: "burst",
      role: "SoundKit SFX",
      colors: [C.accent, C.mint],
      desc: "Inserts a procedurally synthesized CC0 Whoosh / Airy Whip .wav SFX synced cleanly onto your playhead (CTI) with gain control.",
      guide: {
        summary: "Adds broadcast-clean airy transition swooshes directly onto EffectCraft's audio track without hunting through folders.",
        layersInfo: "Imports assets/sfx/sfx_whoosh_fast.wav (or sfx_whoosh_deep.wav), sets startTime across CTI + Audio Levels dB.",
        howToUse: "Place CTI on a cut/slide, pick Whoosh Style, Gain dB, Pre-Cut Lead sec & optional subtle Flash sync toggle.",
        proTip: "Audition & drop all 12 SoundKit WAVs + your own custom SFX folder inside Visual Browser -> 'SoundKit (SFX)' tab!"
      },
      schema: [
        fSel("sfxType", "Whoosh Style", "Crisp Whip Whoosh (0.36s)", ["Crisp Whip Whoosh (0.36s)", "Deep Cinema Whoosh (0.72s)"], "Effects & Polish"),
        fNum("gainDb", "SFX Gain dB", -3, -24, 6, 1, "Effects & Polish"),
        fNum("leadSec", "Pre-Cut Lead sec", 0.16, 0, 0.5, 0.02, "Layout & Motion"),
        fBool("syncVisualFlash", "Also Subtle Exposure Pulse", false, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var mode = vSelIndex("sfxType", ["Crisp Whip Whoosh (0.36s)", "Deep Cinema Whoosh (0.72s)"], 0);
        var wav = mode === 0 ? "sfx_whoosh_fast.wav" : "sfx_whoosh_deep.wav";
        var sfx = importSfxToComp(c, wav, Math.max(0, t0 - vNum("leadSec", 0.16, 0, 0.5)), vNum("gainDb", -3, -24, 6));
        sfx.name = "SoundKit: " + (mode === 0 ? "Whip Whoosh" : "Deep Whoosh");
        if (vBool("syncVisualFlash", false)) {
          try {
            var ls = selectedOrFirstLayer(c);
            for (var i = 0; i < ls.length; i++) {
              if (!ls[i].hasAudio || ls[i].id !== sfx.id) {
                var ex = ls[i].effect.addProperty("ec.color.exposure");
                addKeyedBurst(ex.property(1), t0, 0.9, 0, 3, 6, c.frameRate);
              }
            }
          } catch (ignore) {}
        }
        return "Inserted SoundKit Whoosh WAV synced at CTI.";
      }
    },
    {
      id: "snd_impact_boom",
      name: "SoundKit Title Slam & Sub Drop SFX",
      category: "Motion & Rig",
      kind: "burst",
      role: "SoundKit SFX",
      colors: [C.pink, C.amber],
      desc: "Drops a deep Sub Title Slam boom or 808 Pitch Drop sweep WAV track squarely at CTI with configurable Gain dB.",
      guide: {
        summary: "Locks heavy cinematic impact punch right on logo drops, bass hits, or kinetic headline slams.",
        layersInfo: "Imports sfx_impact_boom.wav or sfx_bass_drop.wav at exact CTI startTime + sets Audio Levels dB.",
        howToUse: "Move CTI to hit frame, select Sub Impact or 808 Bass Drop, dial Gain dB & optional scale thump.",
        proTip: "Stack with 'Earthquake Impact Shake Burst (CTI)' or 'KineType 3D Extruded Block Title'!"
      },
      schema: [
        fSel("sfxType", "Impact Style", "Title Slam Sub Hit (0.85s)", ["Title Slam Sub Hit (0.85s)", "808 Bass Drop Sweep (1.05s)"], "Effects & Polish"),
        fNum("gainDb", "SFX Gain dB", -2, -24, 6, 1, "Effects & Polish"),
        fBool("syncBeatPulse", "Also Subtle Beat Scale Thump", false, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var mode = vSelIndex("sfxType", ["Title Slam Sub Hit (0.85s)", "808 Bass Drop Sweep (1.05s)"], 0);
        var wav = mode === 0 ? "sfx_impact_boom.wav" : "sfx_bass_drop.wav";
        var sfx = importSfxToComp(c, wav, t0, vNum("gainDb", -2, -24, 6));
        sfx.name = "SoundKit: " + (mode === 0 ? "Sub Impact" : "808 Bass Drop");
        if (vBool("syncBeatPulse", false)) {
          try {
            var ls = selectedOrFirstLayer(c);
            for (var i = 0; i < ls.length; i++) {
              if (ls[i].id === sfx.id) continue;
              var sc = ls[i].transform.scale;
              var v0 = sc.value;
              sc.setValueAtTime(t0, [v0[0] * 1.08, v0[1] * 1.08]);
              sc.setValueAtTime(t0 + speedDur(0.24), [v0[0], v0[1]]);
              easeAll(sc, 86, 76);
            }
          } catch (ignore) {}
        }
        return "Inserted SoundKit " + (mode === 0 ? "Title Slam Hit" : "808 Bass Drop") + " at CTI.";
      }
    },
    {
      id: "snd_ui_interaction",
      name: "SoundKit UI Click, Pop & Chime SFX",
      category: "Motion & Rig",
      kind: "box",
      role: "SoundKit SFX",
      colors: [C.mint, C.accent],
      desc: "Inserts clean tactile SaaS UI Click, Bubble Word Pop, or Notification Glass Chime WAV audio at playhead.",
      guide: {
        summary: "Adds crispy interactive UI audio cues tuned for SaaS cards, CTA button clicks, toggles, and CaptionKit word pops.",
        layersInfo: "Imports sfx_ui_click.wav / sfx_ui_pop.wav / sfx_chime_success.wav onto timeline at CTI.",
        howToUse: "Move CTI to UI click/toggle/caption moment, choose UI SFX Preset, and dial Gain dB.",
        proTip: "Pair UI Click directly on 'UI CTA Button Click & Ripple Pop' at 0.35s for crisp Apple-ad polish!"
      },
      schema: [
        fSel("sfxType", "UI Sound Preset", "Software UI Click", ["Software UI Click", "Bubble Word Pop", "Glass Success Chime"], "Effects & Polish"),
        fNum("gainDb", "SFX Gain dB", -4, -24, 6, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var mode = vSelIndex("sfxType", ["Software UI Click", "Bubble Word Pop", "Glass Success Chime"], 0);
        var files = ["sfx_ui_click.wav", "sfx_ui_pop.wav", "sfx_chime_success.wav"];
        var sfx = importSfxToComp(c, files[mode], c.time, vNum("gainDb", -4, -24, 6));
        sfx.name = "SoundKit: " + vStr("sfxType", "UI SFX");
        return "Inserted SoundKit " + vStr("sfxType", "UI SFX") + " WAV at CTI.";
      }
    },
    {
      id: "snd_tech_sfx_pack",
      name: "SoundKit Shutter, Keyboard & Glitch SFX",
      category: "Motion & Rig",
      kind: "glitch",
      role: "SoundKit SFX",
      colors: [C.amber, C.pink],
      desc: "Inserts DSLR Shutter Snap, Mechanical Keyboard Tick, Cyber Glitch Zap, or Paper Rip WAV audio at CTI.",
      guide: {
        summary: "Supplies tactile documentary & tech foley SFX ready for Freeze Frames, Typewriter cursors, Glitches, and Match Cuts.",
        layersInfo: "Imports sfx_shutter_snap / sfx_keystroke_tick / sfx_glitch_zap / sfx_paper_rip .wav aligned at CTI.",
        howToUse: "Pick Foley Sound, adjust Gain dB, and trigger directly at CTI.",
        proTip: "Stack Crisp Paper Rip right on Match-Cut Paper transitions or Vox Highlighter sweeps!"
      },
      schema: [
        fSel("sfxType", "Foley / Tech SFX", "DSLR Shutter Snap", ["DSLR Shutter Snap", "Keyboard Tick", "Cyber Glitch Zap", "Crisp Paper Rip"], "Effects & Polish"),
        fNum("gainDb", "SFX Gain dB", -3, -24, 6, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var mode = vSelIndex("sfxType", ["DSLR Shutter Snap", "Keyboard Tick", "Cyber Glitch Zap", "Crisp Paper Rip"], 0);
        var files = ["sfx_shutter_snap.wav", "sfx_keystroke_tick.wav", "sfx_glitch_zap.wav", "sfx_paper_rip.wav"];
        var sfx = importSfxToComp(c, files[mode], c.time, vNum("gainDb", -3, -24, 6));
        sfx.name = "SoundKit: " + vStr("sfxType", "Foley SFX");
        return "Inserted SoundKit " + vStr("sfxType", "Foley SFX") + " WAV at CTI.";
      }
    },
    {
      id: "snd_riser_swoosh_pair",
      name: "SoundKit 1.2s Riser -> Impact Sync Pair",
      category: "Motion & Rig",
      kind: "burst",
      role: "SoundKit SFX",
      colors: [C.pink, C.accent],
      desc: "Pre-aligned dual audio combo: builds a 1.2s Tension Riser culminating right at CTI + triggers heavy Sub Impact at CTI.",
      guide: {
        summary: "Mathematically aligns rising suspense buildup ending cleanly at CTI where the impact boom drops.",
        layersInfo: "Places sfx_riser_tension.wav (ending at CTI) + sfx_impact_boom.wav (starting at CTI).",
        howToUse: "Place CTI squarely on your transition cut or logo reveal frame and adjust Riser/Impact dB levels.",
        proTip: "Gives instant blockbuster trailer timing on any reveal card with zero manual audio trimming!"
      },
      schema: [
        fNum("riserGainDb", "Riser Gain dB", -4, -24, 6, 1, "Effects & Polish"),
        fNum("impactGainDb", "Impact Gain dB", -2, -24, 6, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var riserStart = Math.max(0, t0 - 1.15);
        var rSfx = importSfxToComp(c, "sfx_riser_tension.wav", riserStart, vNum("riserGainDb", -4, -24, 6));
        rSfx.name = "SoundKit: Tension Riser";
        var iSfx = importSfxToComp(c, "sfx_impact_boom.wav", t0, vNum("impactGainDb", -2, -24, 6));
        iSfx.name = "SoundKit: Impact Hit";
        return "Placed synced SoundKit 1.2s Riser + Impact Hit at CTI.";
      }
    },
    {
      id: "cam_smooth_orbit_rig",
      name: "Easy Smooth 3D Camera & Screen Views",
      category: "Motion & Rig",
      kind: "rig",
      role: "Easy 3D Camera",
      colors: [C.accent, C.mint],
      desc: "Adds buttery smooth camera motion in 1 click (Turn, Push In, or Lift) with zero jerky keyframes + optional 2-Screen / 4-Screen side views.",
      guide: {
        summary: "Instead of messy camera keyframes, this attaches your camera to an invisible center handle so turns and zooms glide smoothly every time.",
        layersInfo: "Turns normal layers into 3D (safely capped) + adds an invisible Orbit Handle + Smooth Camera with curved motion.",
        howToUse: "1) Pick a Move (Smooth Orbit + Push, Pure Orbit Turn, Silky Dolly Push, or Cinema Crane Rise). 2) Choose Screen Layout (2-View shows Camera + Top Map). 3) Tweak Turn, Tilt, or Zoom and click Apply.",
        proTip: "Leave Background Blur at 0 (OFF) for fast, lag-free playback! Only raise Blur if you want blurry backgrounds on close-ups."
      },
      schema: [
        fSel("moveStyle", "Camera Move Style", "Smooth Orbit + Push", ["Smooth Orbit + Push", "Pure Orbit Turn", "Silky Dolly Push", "Cinema Crane Rise"], "Layout & Motion"),
        fSel("lensMm", "Zoom Lens (24mm=Wide, 85mm=Close)", "35mm", ["24mm", "35mm", "50mm", "85mm"], "Effects & Polish"),
        fSel("viewLayout", "Screen Views (1, 2 or 4 Angles)", "Keep Current", ["Keep Current", "2-View (Cam + Top)", "4-View Quad"], "Layout & Motion"),
        fNum("orbitYaw", "Turn Left / Right (deg)", 24, -180, 180, 2, "Layout & Motion"),
        fNum("orbitPitch", "Tilt Up / Down (deg)", -8, -45, 45, 2, "Layout & Motion"),
        fNum("dollyZ", "Move Closer / Back (px)", 220, -400, 600, 20, "Layout & Motion"),
        fNum("moveDur", "How Long (Seconds)", 1.8, 0.4, 6.0, 0.2, "Layout & Motion"),
        fBool("enableDof", "Background Blur (Heavy GPU - Off = Fast)", false, "Effects & Polish"),
        fNum("aperturePx", "Blur Strength (0 = Fast / No Lag)", 0, 0, 120, 4, "Effects & Polish"),
        fBool("makeLayers3D", "Make Video/Text Layers 3D Auto", true, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var moveIdx = vSelIndex("moveStyle", ["Smooth Orbit + Push", "Pure Orbit Turn", "Silky Dolly Push", "Cinema Crane Rise"], 0);
        var lens = vStr("lensMm", "35mm");
        var vMode = vSelIndex("viewLayout", ["Keep Current", "2-View (Cam + Top)", "4-View Quad"], 0);
        var yaw = vNum("orbitYaw", 24, -180, 180);
        var pitch = vNum("orbitPitch", -8, -45, 45);
        var dolly = vNum("dollyZ", 220, -400, 600);
        var dur = Math.max(0.25, vNum("moveDur", 1.8, 0.4, 6.0));
        var useDof = vBool("enableDof", false);
        var apPx = vNum("aperturePx", 0, 0, 120);

        if (vBool("makeLayers3D", true)) {
          var max3d = Math.min(c.numLayers, 28);
          for (var i = 1; i <= max3d; i++) {
            var ly = c.layer(i);
            try {
              if (ly && !(ly instanceof CameraLayer) && !ly.adjustmentLayer && !ly.hasAudio) ly.threeDLayer = true;
            } catch (ignore) {}
          }
        }

        var camDist = Math.round(c.width * 1.15);
        var rig = addNullRig(c, cx, cy, "Smooth 3D Camera Orbit Null");
        rig.threeDLayer = true;
        rig.transform.position.setValue([cx, cy, 0]);

        var camRes = app.run("layer.newCamera", {
          name: "Smooth Cinema Camera (" + lens + ")",
          preset: lens,
          type: "twoNode",
          position: [cx, cy, -camDist],
          poi: [cx, cy, 0]
        });
        var cam = findLayerByIdOrName(c, camRes && camRes.layer, "Smooth Cinema Camera (" + lens + ")");
        if (cam) {
          cam.parent = rig;
          try {
            cam.transform.anchorPoint.setValue([0, 0, 0]);
            cam.transform.position.setValue([0, 0, -camDist]);
          } catch (ignore) {}
          if (useDof && apPx > 0) {
            try {
              var opts = cam.property("ADBE Camera Options Group");
              opts.property("ADBE Camera Depth of Field").setValue(1);
              opts.property("ADBE Camera Aperture").setValue(apPx);
              opts.property("ADBE Camera Focus Distance").setValue(camDist);
              app.run("camera.linkFocusToPoi", { comp: c.id, camera: cam.id });
            } catch (ignore) {}
          }
          if (moveIdx === 0 || moveIdx === 2) {
            try {
              cam.transform.position.setValueAtTime(t0, [0, 0, -camDist]);
              cam.transform.position.setValueAtTime(t0 + dur, [0, 0, Math.min(-180, -camDist + dolly)]);
              easeAll(cam.transform.position, 82, 82);
            } catch (ignore) {}
          }
        }

        if (moveIdx === 0 || moveIdx === 1) {
          try {
            rig.transform.yRotation.setValueAtTime(t0, -yaw * 0.5);
            rig.transform.yRotation.setValueAtTime(t0 + dur, yaw * 0.5);
            easeAll(rig.transform.yRotation, 82, 82);
            rig.transform.xRotation.setValueAtTime(t0, pitch);
            rig.transform.xRotation.setValueAtTime(t0 + dur, 0);
            easeAll(rig.transform.xRotation, 80, 80);
          } catch (ignore) {}
        } else if (moveIdx === 3) {
          try {
            rig.transform.position.setValueAtTime(t0, [cx, cy + Math.round(unitSize(c) * 0.14), 0]);
            rig.transform.position.setValueAtTime(t0 + dur, [cx, cy - Math.round(unitSize(c) * 0.08), 0]);
            easeAll(rig.transform.position, 84, 84);
          } catch (ignore) {}
        }

        if (vMode > 0) {
          try { app.run("view.layout", { views: vMode === 1 ? 2 : 4 }); } catch (ignore) {}
        }
        return "Created Easy Smooth 3D Camera (" + lens + (vMode > 0 ? ", " + (vMode === 1 ? "2-View" : "4-View") : "") + ").";
      }
    },
    {
      id: "cam_3d_track_solve",
      name: "1-Click 3D Camera Tracker & Solve Rig",
      category: "Motion & Rig",
      kind: "rig",
      role: "3D Camera Tracker",
      colors: [C.mint, C.pink],
      desc: "Starts EffectCraft's 3D Camera Tracker on selected video footage OR adds a pre-aligned 3D Ground Plane + Track Target Anchor.",
      guide: {
        summary: "Automates EffectCraft 3D Camera Solve setup + creates a 3D Floor Plane / Target Anchor ready for floating 3D callouts.",
        layersInfo: "Invokes track.camera on Footage (auto/typical/tripod solve) + places a centered 3D Track Ground Null & HUD Crosshair.",
        howToUse: "Select video footage layer, pick Solve Method & Shot Type, and click Apply (in Visual Browser view live track progress).",
        proTip: "Open Visual Browser -> 'Camera & Cutout' to switch 2-View/4-View and spawn 3D Nulls/Text on solved track points."
      },
      schema: [
        fSel("solveMethod", "Camera Solve Method", "auto", ["auto", "typical", "flat", "tripod"], "Layout & Motion"),
        fSel("shotType", "Lens Field of View", "fixed", ["fixed", "variable"], "Effects & Polish"),
        fBool("spawnTarget", "Add 3D Track Target Null + Reticle", true, "Layout & Motion"),
        fColor("accentColor", "Anchor Reticle Color", "#22D3EE")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var l = ls[0];
        var mStr = vStr("solveMethod", "auto");
        var sStr = vStr("shotType", "fixed");
        var trackMsg = "Added 3D Track Target Rig";

        if (l) {
          try {
            app.run("track.camera", { layer: l.id, solveMethod: mStr, shotType: sStr, wait: false });
            trackMsg = "Started 3D Camera Tracker (" + mStr + ")";
          } catch (ignore) {
            trackMsg = "Prepared 3D Track Reference Rig";
          }
        }
        if (vBool("spawnTarget", true)) {
          var u = unitSize(c);
          var acc = vColHex("accentColor", "#22D3EE");
          var anc = addNullRig(c, c.width * 0.5, c.height * 0.5, "3D Track Anchor Null");
          anc.threeDLayer = true;
          anc.transform.position.setValue([c.width * 0.5, c.height * 0.5, 0]);
          var ring = addShapeLayer(c, { kind: "ellipse", name: "3D Track Target Reticle", size: [Math.round(u * 0.14), Math.round(u * 0.14)], fill: false, stroke: acc, strokeWidth: 2.5 });
          ring.threeDLayer = true;
          ring.parent = anc;
          ring.transform.position.setValue([0, 0, 0]);
          maybeOuterGlow(ring, true);
        }
        return trackMsg + ".";
      }
    },
    {
      id: "cam_planar_track_mocha",
      name: "Mocha 4-Corner Planar Surface Pin",
      category: "Motion & Rig",
      kind: "box",
      role: "Mocha Planar Pin",
      colors: [C.amber, C.accent],
      desc: "Mocha Pro style 4-corner perspective planar pinning (Billboard, Phone Screen, Wall Angle) using native ec.distort.cornerpin + perspective tracker.",
      guide: {
        summary: "Pins any UI card, video clip, or billboard smoothly into angled 3D perspective using Corner Pin + optional planar tracker.",
        layersInfo: "Applies ec.distort.cornerpin perspective offsets + Drop Shadow + optional perspective planar tracker initialization.",
        howToUse: "Select screen/poster layer, pick Surface Preset, tune Perspective Skew %, toggle Auto Init Tracker & Drop Shadow.",
        proTip: "Apply onto 'UI CTA Button' or screen recordings before dragging corners over any laptop screen on footage!"
      },
      schema: [
        fSel("surfaceMode", "Planar Perspective Angle", "Angled Screen Left", ["Angled Screen Left", "Billboard Right Tilt", "Floor Ground Laydown", "Clean Reset Corners"], "Layout & Motion"),
        fNum("skewAmt", "Perspective Skew %", 14, 0, 35, 1, "Layout & Motion"),
        fBool("initTracker", "Attach Perspective Planar Tracker", false, "Layout & Motion"),
        fBool("enableShadow", "3D Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var mode = vSelIndex("surfaceMode", ["Angled Screen Left", "Billboard Right Tilt", "Floor Ground Laydown", "Clean Reset Corners"], 0);
        var sk = vNum("skewAmt", 14, 0, 35) / 100.0;
        var ls = selectedOrFirstLayer(c);

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var w = Math.max(100, l.width || c.width);
          var h = Math.max(100, l.height || c.height);
          var pin = l.effect.addProperty("ec.distort.cornerpin");
          try {
            if (mode === 0) {
              pin.property(1).setValue([w * (sk * 0.5), h * (sk * 0.7)]);
              pin.property(2).setValue([w * (1 - sk * 0.35), h * (sk * 0.15)]);
              pin.property(3).setValue([w * (sk * 0.5), h * (1 - sk * 0.7)]);
              pin.property(4).setValue([w * (1 - sk * 0.35), h * (1 - sk * 0.15)]);
            } else if (mode === 1) {
              pin.property(1).setValue([w * (sk * 0.35), h * (sk * 0.15)]);
              pin.property(2).setValue([w * (1 - sk * 0.5), h * (sk * 0.7)]);
              pin.property(3).setValue([w * (sk * 0.35), h * (1 - sk * 0.15)]);
              pin.property(4).setValue([w * (1 - sk * 0.5), h * (1 - sk * 0.7)]);
            } else if (mode === 2) {
              pin.property(1).setValue([w * sk, h * (sk * 1.4)]);
              pin.property(2).setValue([w * (1 - sk), h * (sk * 1.4)]);
              pin.property(3).setValue([0, h]);
              pin.property(4).setValue([w, h]);
            } else {
              pin.property(1).setValue([0, 0]);
              pin.property(2).setValue([w, 0]);
              pin.property(3).setValue([0, h]);
              pin.property(4).setValue([w, h]);
            }
          } catch (ignore) {}
          if (vBool("initTracker", false)) {
            try { app.run("track.new", { layer: l.id, kind: "perspective", target: l.id }); } catch (ignore) {}
          }
          maybeDropShadow(l, true);
        }
        return "Applied Mocha 4-Corner Planar Surface Pin.";
      }
    },
    {
      id: "mot_lockdown_mesh_warp",
      name: "Lockdown Mesh Surface Warp Rig",
      category: "Motion & Rig",
      kind: "glitch",
      role: "Lockdown Mesh",
      colors: [C.pink, C.mint],
      desc: "Adds Lockdown-style malleable mesh distortion + organic cloth wave undulation & toggleable tracking grid overlay.",
      guide: {
        summary: "Prepares any graphic, texture, or tattoo overlay to bend and ripple naturally across uneven surfaces.",
        layersInfo: "Applies ec.distort.liquify (Mesh View configurable) + subtle organic ecfx.liquid-wave-warp cloth ripple.",
        howToUse: "Dial Surface Ripple px, Wave Speed Hz, Liquify Mesh Size, Blend % & toggle Mesh Grid Visualization.",
        proTip: "Pair with soft Blending Mode or Overlay so graphics conform seamlessly onto moving fabric or skin!"
      },
      schema: [
        fNum("warpAmp", "Surface Flex px", 14, 0, 50, 2, "Layout & Motion"),
        fNum("waveFreq", "Surface Wave Cycles", 3.2, 0.5, 10, 0.2, "Layout & Motion"),
        fNum("meshSize", "Liquify Mesh Size", 64, 16, 160, 8, "Effects & Polish"),
        fBool("showMesh", "Show Warp Reference Grid", false, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var amp = vNum("warpAmp", 14, 0, 50);
        var fq = vNum("waveFreq", 3.2, 0.5, 10);
        var mSz = vNum("meshSize", 64, 16, 160);
        var showG = vBool("showMesh", false);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          try {
            var lq = l.effect.addProperty("ec.distort.liquify");
            lq.property(9).setValue(showG ? 1 : 0);
            lq.property(10).setValue(mSz);
          } catch (ignore) {}
          if (amp > 0) safeAddEffect(l, "ecfx.liquid-wave-warp", { 1: 0, 2: amp, 3: fq, 4: 1.4, 5: 0, 6: 100 });
        }
        return "Applied Lockdown Mesh Surface Warp Rig.";
      }
    },
    {
      id: "mot_bcc_beat_reactor",
      name: "Continuum BCC Swish Pan & Beat Light-Wrap",
      category: "Motion & Rig",
      kind: "burst",
      role: "Continuum BCC",
      colors: [C.accent, C.amber],
      desc: "Boris FX Continuum style directional swish motion blur + warm edge light-wrap glow & beat zoom thump at CTI.",
      guide: {
        summary: "Adds broadcast directional swish energy with warm ambient light-wrap pulsing cleanly on beats or splice points.",
        layersInfo: "Keyframes ec.blur.directional Length + ecfx.kolder-glow Light Wrap + gentle Scale pump at CTI.",
        howToUse: "Place CTI on a beat/cut, set Blur Angle deg, Swish Length px, Light-Wrap Tint, Beat Thump % & Tempo x.",
        proTip: "Use right on cut frames to mask lighting shifts between two completely different scenes!"
      },
      schema: [
        fNum("blurAngle", "Swish Angle deg", 90, 0, 360, 5, "Effects & Polish"),
        fNum("swishLen", "Swish Blur Length px", 75, 10, 200, 5, "Effects & Polish"),
        fColor("wrapColor", "Light-Wrap Color", "#38BDF8"),
        fNum("beatScale", "Beat Pump Scale %", 110, 100, 135, 1, "Layout & Motion"),
        fNum("animSpeed", "React Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var ang = vNum("blurAngle", 90, 0, 360);
        var sl = vNum("swishLen", 75, 10, 200);
        var bs = vNum("beatScale", 110, 100, 135) / 100.0;
        var ls = selectedOrFirstLayer(c);

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          try {
            var db = l.effect.addProperty("ec.blur.directional");
            db.property(1).setValue(ang);
            addKeyedBurst(db.property(2), t0, sl, 0, 4, 8, fps);
          } catch (ignore) {}
          safeAddEffect(l, "ecfx.kolder-glow", { 1: 42, 2: 52, 3: vColRgba("wrapColor", "#38BDF8"), 5: ang % 360 });
          if (bs > 1.005) {
            var s0 = l.transform.scale.value;
            l.transform.scale.setValueAtTime(Math.max(0, t0 - speedDur(0.12)), [s0[0], s0[1]]);
            l.transform.scale.setValueAtTime(t0, [s0[0] * bs, s0[1] * bs]);
            l.transform.scale.setValueAtTime(t0 + speedDur(0.28), [s0[0], s0[1]]);
            easeAll(l.transform.scale, 86, 78);
          }
        }
        return "Applied Continuum BCC Swish Pan & Beat Light-Wrap.";
      }
    },
    {
      id: "roto_guided_cutout",
      name: "Friendly Guided Roto Subject Assistant",
      category: "Motion & Rig",
      kind: "roto",
      role: "Roto Helper",
      colors: [C.mint, C.text],
      desc: "User-friendly subject isolator: maps Subject X/Y % accurately into layer coordinates, applies AI Object Matte when active, or soft focus edge cutout.",
      guide: {
        summary: "Removes manual Roto coordinate guesswork by aiming isolation at any visual X/Y% subject point with automatic clean edge refinement.",
        layersInfo: "Checks EffectCraft Roto Model (MobileSAM/Classical), computes exact layer-space seed point, refines matte/feather + adds optional rim pop.",
        howToUse: "Dial Subject Focus X % and Y % toward your person/product, set Cutout Size %, Smoothness & Rim Glow—or click directly on frame inside Visual Browser!",
        proTip: "Open Visual Browser -> 'Camera & Cutout' to click right on your video frame to auto-aim AI Roto or install MobileSAM in 1 click."
      },
      schema: [
        fNum("seedX", "Subject Point X %", 50, 5, 95, 2, "Layout & Motion"),
        fNum("seedY", "Subject Point Y %", 50, 5, 95, 2, "Layout & Motion"),
        fNum("cutRadius", "Focus Window %", 64, 20, 95, 2, "Layout & Motion"),
        fNum("chokeAmt", "Matte Choke px", 0, -10, 15, 1, "Effects & Polish"),
        fNum("featherEdge", "Edge Feather px", 4, 0, 30, 1, "Effects & Polish"),
        fBool("tryMobileSam", "Prefer AI MobileSAM Model", true, "Effects & Polish"),
        fBool("enableShadow", "Subject Shadow", true),
        fBool("enableGlow", "Subject Edge Glow", false)
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var sxPct = vNum("seedX", 50, 5, 95) / 100.0;
        var syPct = vNum("seedY", 50, 5, 95) / 100.0;
        var radPct = vNum("cutRadius", 64, 20, 95) / 100.0;
        var choke = vNum("chokeAmt", 0, -10, 15);
        var feath = vNum("featherEdge", 4, 0, 30);

        if (vBool("tryMobileSam", true)) {
          try {
            var rm = app.run("roto.models", {});
            var mlist = rm && rm.models ? rm.models : [];
            for (var mi = 0; mi < mlist.length; mi++) {
              if (mlist[mi].id === "mobilesam" && mlist[mi].installed && !mlist[mi].selected) {
                app.run("roto.model.select", { id: "mobilesam", wait: false });
              }
            }
          } catch (ignore) {}
        }

        var aiHits = 0;
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var scCur = l.transform.scale.value;
          var sxS = Math.max(0.05, (scCur[0] || 100) / 100.0);
          var syS = Math.max(0.05, (scCur[1] || 100) / 100.0);
          var posCur = l.transform.position.value;
          var ancCur = l.transform.anchorPoint.value;
          var lx = ancCur[0] + (c.width * sxPct - posCur[0]) / sxS;
          var ly = ancCur[1] + (c.height * syPct - posCur[1]) / syS;

          var gotAi = false;
          try {
            var mr = app.run("objectMatte.apply", { layer: l.id, point: [lx, ly], track: true });
            if (mr && mr.updated) {
              gotAi = true;
              aiHits++;
            } else {
              var nfx = l.effect.numProperties;
              if (nfx > 0 && String(l.effect.property(nfx).matchName).indexOf("objectmatte") >= 0) l.effect.property(nfx).remove();
            }
          } catch (ignore) {}

          if (gotAi) {
            try { l.effect.addProperty("ec.matte.simplechoker").property(1).setValue(choke); } catch (ignore) {}
            try { l.effect.addProperty("ec.matte.refinesoft").property(1).setValue(feath); } catch (ignore) {}
          } else {
            var mw = Math.max(24, (c.width * radPct) / sxS);
            var mh = Math.max(24, (c.height * radPct) / syS);
            try {
              app.run("layer.addMask", { layer: l.id, shape: "ellipse", rect: [lx - mw * 0.5, ly - mh * 0.5, mw, mh] });
              var mg = l.property("ADBE Mask Parade");
              if (mg && mg.numProperties > 0) {
                var fpx = Math.max(12, Math.round(feath * (6 / Math.max(0.2, sxS))));
                mg.property(1).property("ADBE Mask Feather").setValue([fpx, fpx]);
              }
            } catch (ignore) {}
          }
          maybeDropShadow(l, true);
          maybeOuterGlow(l, false);
        }
        return aiHits > 0
          ? "Isolated Subject with AI Object Matte + Edge Refine."
          : "Isolated Subject Window (Enable MobileSAM in Visual Browser for full AI Roto).";
      }
    },
    {
      id: "roto_smart_mask_studio",
      name: "Smart User-Friendly Mask & Feather Tool",
      category: "Motion & Rig",
      kind: "roto",
      role: "Mask Helper",
      colors: [C.accent, C.pink],
      desc: "Friendly 1-click masking: adds Oval Portrait, Rounded Frame, Split Screen, or Cinema Strip mask with exact Feather, Expansion, Invert & Drop Shadow.",
      guide: {
        summary: "Skips manual Pen Tool curves by spawning common clean shapes accurately scaled around any comp focal coordinate.",
        layersInfo: "Adds calibrated layer.addMask geometry + sets Mask Feather, Mask Expansion, Inversion + optional Mask Track starter.",
        howToUse: "Choose Mask Shape, Center X/Y %, Width/Height %, Feather px, Expansion px & Invert Mask toggle.",
        proTip: "Great for split-screen reactions, facecam circles, and smooth feathered PiP overlays!"
      },
      schema: [
        fSel("maskShape", "Mask Shape", "Soft Oval Portrait", ["Soft Oval Portrait", "Rounded UI Card", "Vertical Split Half", "Widescreen Strip"], "Layout & Motion"),
        fNum("cxPct", "Center X %", 50, 10, 90, 2, "Layout & Motion"),
        fNum("cyPct", "Center Y %", 50, 10, 90, 2, "Layout & Motion"),
        fNum("wPct", "Width %", 68, 15, 100, 2, "Layout & Motion"),
        fNum("hPct", "Height %", 68, 15, 100, 2, "Layout & Motion"),
        fNum("featherPx", "Soft Feather px", 32, 0, 160, 4, "Effects & Polish"),
        fNum("expandPx", "Mask Expansion px", 0, -60, 60, 4, "Effects & Polish"),
        fBool("invertMask", "Invert Cutout", false, "Effects & Polish"),
        fBool("enableShadow", "Outer Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var mode = vSelIndex("maskShape", ["Soft Oval Portrait", "Rounded UI Card", "Vertical Split Half", "Widescreen Strip"], 0);
        var cxP = vNum("cxPct", 50, 10, 90) / 100.0;
        var cyP = vNum("cyPct", 50, 10, 90) / 100.0;
        var wP = vNum("wPct", 68, 15, 100) / 100.0;
        var hP = vNum("hPct", 68, 15, 100) / 100.0;
        var fth = vNum("featherPx", 32, 0, 160);
        var exp = vNum("expandPx", 0, -60, 60);
        var inv = vBool("invertMask", false);

        if (mode === 2) { wP = 0.50; hP = 1.0; cxP = 0.25; cyP = 0.5; }
        else if (mode === 3) { wP = 1.0; hP = 0.48; cxP = 0.5; cyP = 0.5; }
        var shapeKind = mode === 0 ? "ellipse" : (mode === 1 ? "rounded" : "rect");

        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var scCur = l.transform.scale.value;
          var sxS = Math.max(0.05, (scCur[0] || 100) / 100.0);
          var syS = Math.max(0.05, (scCur[1] || 100) / 100.0);
          var posCur = l.transform.position.value;
          var ancCur = l.transform.anchorPoint.value;
          var lx = ancCur[0] + (c.width * cxP - posCur[0]) / sxS;
          var ly = ancCur[1] + (c.height * cyP - posCur[1]) / syS;
          var mw = (c.width * wP) / sxS;
          var mh = (c.height * hP) / syS;

          try {
            var mk = app.run("layer.addMask", { layer: l.id, shape: shapeKind, rect: [lx - mw * 0.5, ly - mh * 0.5, mw, mh] });
            var mg = l.property("ADBE Mask Parade");
            if (mg && mg.numProperties > 0) {
              var mLast = mg.property(mg.numProperties);
              var fScaled = Math.round(fth / Math.max(0.2, sxS));
              var eScaled = Math.round(exp / Math.max(0.2, sxS));
              mLast.property("ADBE Mask Feather").setValue([fScaled, fScaled]);
              try { mLast.property("ADBE Mask Expansion").setValue(eScaled); } catch (ignore) {}
              if (inv) { try { mLast.inverted = true; } catch (ignore) {} }
            }
          } catch (ignore) {}
          maybeDropShadow(l, true);
        }
        return "Applied Smart " + vStr("maskShape", "Mask") + " (Feather " + fth + "px).";
      }
    },
    {
      id: "mot_swap_card_media",
      name: "Swap Selected Card Photo / Video",
      category: "Motion & Rig",
      kind: "clones",
      role: "Media Swapper",
      colors: [C.pink, C.cyan],
      desc: "Replaces the selected carousel card, helix frame, or photo clone with your own image/video while preserving 3D position, rotation, parent rig & rounded crop.",
      guide: {
        summary: "Swaps any single template card (such as Wheel Card 1..8) to your own footage without breaking the 3D Wheel Rig or sibling cards.",
        layersInfo: "Imports or matches your footage, auto-fits to the exact card box & rounded mask, copies 3D parent/rotation/keyframe state, and replaces the old card.",
        howToUse: "1) Select ONE card layer (e.g. Wheel Card 2) in the timeline. 2) Click Customize..., pick your file in 'Replacement Image / Video File' (or type its Project name like IMG_3266), then Apply — OR use 'Swap Selected' in Visual Browser -> Media Board.",
        proTip: "To swap EVERY card sharing one starter file at once (like all odd/even Ferris Wheel cards), right-click 04_street_portrait.jpg or 05_vintage_car.jpg in the Project panel -> Replace Footage -> File... (Ctrl+H)."
      },
      schema: [
        fMedia("mediaPath", "Replacement Image / Video File"),
        fText("projectItemName", "Or Project Item Name (optional)", ""),
        fBool("keepAspectCrop", "Auto-Fit & Rounded Card Crop", true),
        fBool("removeOldCard", "Remove Replaced Card Layer", true)
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        if (!ls || ls.length === 0) return "Select the card layer you want to replace first.";
        var oldL = ls[0];

        var pathStr = vStr("mediaPath", "");
        var itemQuery = vStr("projectItemName", "").toLowerCase();
        var cropFit = vBool("keepAspectCrop", true);
        var removeOld = vBool("removeOldCard", true);
        var targetItem = null;

        if (pathStr) {
          var norm = normalizeMediaPath(pathStr);
          targetItem = findProjectFootageByPath(norm);
          if (!targetItem) {
            try {
              var impRes = app.run("file.import", { paths: [norm], addToComp: false });
              var impId = impRes && impRes.items && impRes.items.length > 0 ? impRes.items[0] : null;
              targetItem = impId ? findProjectItemById(impId) : null;
            } catch (eImp) {
              return "Could not import file: " + pathStr + " (" + eImp + ")";
            }
          }
        }

        if (!targetItem && itemQuery) {
          for (var pi = 1; pi <= app.project.numItems; pi++) {
            var it = app.project.item(pi);
            try {
              if (it && !(it instanceof CompItem) && !(it instanceof FolderItem) && it.file &&
                  String(it.name || "").toLowerCase().indexOf(itemQuery) >= 0) {
                targetItem = it;
                break;
              }
            } catch (ignore) {}
          }
        }

        if (!targetItem) {
          var curSrcName = "";
          try { curSrcName = oldL.source && oldL.source.name ? String(oldL.source.name).toLowerCase() : ""; } catch (ignore) {}
          var fbName = curSrcName.indexOf("05_vintage_car") >= 0 ? "04_street_portrait.jpg" : "05_vintage_car.jpg";
          var fbPath = resolveMediaSlot("__unusedSlot__", fbName);
          if (fbPath) {
            targetItem = findProjectFootageByPath(fbPath);
            if (!targetItem) {
              try {
                var fbRes = app.run("file.import", { paths: [fbPath], addToComp: false });
                var fbId = fbRes && fbRes.items && fbRes.items.length > 0 ? fbRes.items[0] : null;
                targetItem = fbId ? findProjectItemById(fbId) : null;
              } catch (ignore) {}
            }
          }
        }

        if (!targetItem) return "No replacement file found. Use Customize... -> Replacement Image / Video File, or type a Project footage name.";

        var scOld = [100, 100];
        try { scOld = oldL.transform.scale.value || [100, 100]; } catch (ignore) {}
        var sxPct = Math.abs((scOld && scOld.length > 0 ? scOld[0] : 100) || 100);
        var syPct = Math.abs((scOld && scOld.length > 1 ? scOld[1] : sxPct) || 100);
        var cardW = Math.max(24, (oldL.width || c.width * 0.36) * (sxPct / 100.0));
        var cardH = Math.max(24, (oldL.height || c.height * 0.28) * (syPct / 100.0));

        try {
          var mg = oldL.property("ADBE Mask Parade");
          if (mg && mg.numProperties > 0) {
            var sh = mg.property(1).property("ADBE Mask Shape").value;
            if (sh && sh.vertices && sh.vertices.length >= 3) {
              var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
              for (var vi = 0; vi < sh.vertices.length; vi++) {
                var vx = sh.vertices[vi][0], vy = sh.vertices[vi][1];
                if (vx < minX) minX = vx;
                if (vx > maxX) maxX = vx;
                if (vy < minY) minY = vy;
                if (vy > maxY) maxY = vy;
              }
              if (maxX - minX > 4 && maxY - minY > 4) {
                cardW = (maxX - minX) * (sxPct / 100.0);
                cardH = (maxY - minY) * (syPct / 100.0);
              }
            }
          }
        } catch (ignore) {}

        var oldParent = null;
        try { oldParent = oldL.parent; } catch (ignore) {}
        var old3D = false;
        try { old3D = !!oldL.threeDLayer; } catch (ignore) {}
        var oldName = String(oldL.name || "Card");
        var oldIn = oldL.inPoint;
        var oldOut = oldL.outPoint;

        var newL = c.layers.add(targetItem);
        if (!newL) return "Could not add replacement footage to comp.";
        try { newL.moveBefore(oldL); } catch (ignore) {}

        if (cropFit) {
          fitBox(newL, cardW, cardH);
        } else {
          var lw = Math.max(1, newL.width || cardW);
          var lh = Math.max(1, newL.height || cardH);
          var scFit = Math.min(cardW / lw, cardH / lh) * 100;
          newL.transform.scale.setValue([scFit, scFit]);
        }

        function copyPropState(srcP, dstP) {
          if (!srcP || !dstP) return;
          try {
            if (srcP.numKeys && srcP.numKeys > 0) {
              for (var k = 1; k <= srcP.numKeys; k++) {
                dstP.setValueAtTime(srcP.keyTime(k), srcP.keyValue(k));
              }
            } else {
              dstP.setValue(srcP.value);
            }
            if (srcP.expression) {
              try { dstP.expression = srcP.expression; } catch (ignore) {}
            }
          } catch (ignore) {}
        }

        if (old3D) {
          try { newL.threeDLayer = true; } catch (ignore) {}
        }
        if (oldParent && oldParent !== oldL) {
          try { newL.parent = oldParent; } catch (ignore) {}
        }

        copyPropState(oldL.transform.position, newL.transform.position);
        copyPropState(oldL.transform.opacity, newL.transform.opacity);
        copyPropState(oldL.transform.rotation, newL.transform.rotation);
        if (old3D) {
          copyPropState(oldL.transform.xRotation, newL.transform.xRotation);
          copyPropState(oldL.transform.yRotation, newL.transform.yRotation);
          copyPropState(oldL.transform.orientation, newL.transform.orientation);
        }

        try { newL.inPoint = oldIn; } catch (ignore) {}
        try { newL.outPoint = oldOut; } catch (ignore) {}
        maybeDropShadow(newL, true);

        if (removeOld) {
          for (var li = 1; li <= c.numLayers; li++) {
            var ch = c.layer(li);
            try {
              if (ch && ch !== oldL && ch !== newL && ch.parent === oldL) {
                ch.parent = newL;
              }
            } catch (ignore) {}
          }
          newL.name = oldName;
          oldL.remove();
        } else {
          newL.name = oldName + " (Swapped)";
        }

        try { app.run("layer.select", { layers: [newL.id] }); } catch (ignore) {}
        return "Swapped '" + oldName + "' -> '" + String(targetItem.name || "media") + "' (3D rig & card fit preserved).";
      }
    },
    {
      id: "mot_motion_tile_mirror",
      name: "Seamless Motion Tile Edge Mirror",
      category: "Motion & Rig",
      kind: "mirror",
      role: "Motion Tile",
      colors: [C.accent, C.mint],
      desc: "Modulo UV edge mirror and wrap tiler with phase shifting so heavy shakes and whip pans never show black borders.",
      guide: {
        summary: "Wraps or mirrors frame borders outward using ecfx.motion-tile.wasm so shakes and zoom-outs remain borderless.",
        layersInfo: "Applies compiled ecfx.motion-tile WASM shader directly on selected layer(s).",
        howToUse: "Pick Tile Mode (Mirror Edge recommended for camera shakes), adjust Tile Scale X/Y %, and animate Phase X/Y % for sliding loops.",
        proTip: "Place above whip-shake or directional blur transforms at Tile Scale 135-160% to eliminate black edge clipping."
      },
      schema: [
        fSel("tileMode", "Tile Mode", "Mirror Edge", ["Mirror Edge", "Repeat Wrap", "Clamp Extend"], "Layout & Motion"),
        fNum("scaleX", "Tile Scale X %", 135, 25, 400, 5, "Layout & Motion"),
        fNum("scaleY", "Tile Scale Y %", 135, 25, 400, 5, "Layout & Motion"),
        fNum("phaseX", "Phase X %", 0, -200, 200, 2, "Effects & Polish"),
        fNum("phaseY", "Phase Y %", 0, -200, 200, 2, "Effects & Polish"),
        fNum("feather", "Edge Feather", 6, 0, 50, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Mirror Edge", "Repeat Wrap", "Clamp Extend"];
        var p = {
          1: vSelIndex("tileMode", opts, 0),
          2: vNum("scaleX", 135, 25, 400),
          3: vNum("scaleY", 135, 25, 400),
          4: vNum("phaseX", 0, -200, 200),
          5: vNum("phaseY", 0, -200, 200),
          6: vNum("feather", 6, 0, 50)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.motion-tile", p);
        return "Applied Seamless Motion Tile Edge Mirror.";
      }
    },
    {
      id: "roto_spill_lightwrap",
      name: "Chroma Spill Suppressor + Edge Light-Wrap",
      category: "Motion & Rig",
      kind: "roto",
      role: "Chroma & Keying",
      colors: [C.mint, C.accent],
      desc: "Neutralizes green/blue chroma spill while preserving foreground luma and bleeds ambient wrap light onto cutout edges.",
      guide: {
        summary: "Cleans green/blue screen color bounce on foreground subjects and integrates cutouts with ambient edge light-wrap.",
        layersInfo: "Applies compiled ecfx.spill-lightwrap WASM shader directly on keyed or cutout layer(s).",
        howToUse: "Choose Key Color, dial Spill Suppress % and Luma Preserve %, then set Light-Wrap Width and Wrap Color to match your background.",
        proTip: "Sample a bright sky or neon color from your backdrop into Wrap Color for photorealistic composite integration."
      },
      schema: [
        fSel("keyColor", "Key Color", "Green Screen", ["Green Screen", "Blue Screen", "Cyan-Teal Screen"], "Effects & Polish"),
        fNum("suppress", "Spill Suppress %", 85, 0, 100, 2, "Effects & Polish"),
        fNum("wrapWidth", "Light-Wrap Width px", 16, 0, 80, 1, "Effects & Polish"),
        fNum("wrapIntensity", "Wrap Intensity %", 36, 0, 100, 2, "Effects & Polish"),
        fColor("wrapColor", "Wrap Color", "#E0F0FF"),
        fNum("lumaPreserve", "Luma Preserve %", 88, 0, 100, 2, "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Green Screen", "Blue Screen", "Cyan-Teal Screen"];
        var p = {
          1: vSelIndex("keyColor", opts, 0),
          2: vNum("suppress", 85, 0, 100),
          3: vNum("lumaPreserve", 88, 0, 100),
          4: vNum("wrapWidth", 16, 0, 80),
          5: vColRgba("wrapColor", "#E0F0FF"),
          6: vNum("wrapIntensity", 36, 0, 100),
          7: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.spill-lightwrap", p);
        return "Applied Chroma Spill Suppressor + Edge Light-Wrap.";
      }
    },
    {
      id: "roto_matte_defringe",
      name: "MobileSAM Matte Choker & De-Fringe",
      category: "Motion & Rig",
      kind: "roto",
      role: "Rotoscope & Masking",
      colors: [C.mint, C.text],
      desc: "Separable sub-pixel matte choker paired with interior core color bleeding to erase cutout fringe halos.",
      guide: {
        summary: "Tightens ragged alpha boundaries cleanly and inpaints pure subject colors over bright/dark cutout halos.",
        layersInfo: "Applies compiled ecfx.matte-defringe WASM shader onto rotoscoped or masked layer(s).",
        howToUse: "Use negative Choke px (-1.5 to -4) to tuck halos inward, raise Color Inpaint Radius to strip fringe tints, and feather gently.",
        proTip: "Stack right after Keylight/Rotoscope mattes and before Chroma Spill Suppressor + Edge Light-Wrap."
      },
      schema: [
        fNum("chokePx", "Choke px", -1.8, -12, 12, 0.2, "Effects & Polish"),
        fNum("softness", "Edge Softness", 18, 0, 100, 2, "Effects & Polish"),
        fNum("inpaintRad", "Color Inpaint Radius", 4.5, 0, 16, 0.5, "Effects & Polish"),
        fNum("edgeGamma", "Edge Gamma", 1.15, 0.25, 3.0, 0.05, "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("chokePx", -1.8, -12, 12),
          2: vNum("softness", 18, 0, 100),
          3: vNum("inpaintRad", 4.5, 0, 16),
          4: vNum("edgeGamma", 1.15, 0.25, 3.0),
          5: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.matte-defringe", p);
        return "Applied MobileSAM Matte Choker & De-Fringe.";
      }
    },
    {
      id: "mot_auto_z_parallax",
      name: "Auto-Compensated 3D Z-Parallax Stacker",
      category: "Motion & Rig",
      kind: "rig",
      role: "3D Depth Rig",
      colors: [C.accent, C.amber],
      desc: "Converts layers to 3D along Z depth and compensates each layer Scale by (camZ - layerZ) / camZ so frame-0 framing stays locked.",
      guide: {
        summary: "Turns flat layered artwork or plates into an instant zero-jump 3D parallax diorama with an animated dolly camera.",
        layersInfo: "Enables 3D on target layers, offsets Z spacing evenly, scales by exact pinhole depth compensation, and adds Dolly Camera.",
        howToUse: "Select the layers to stack in depth (or apply on comp layers), choose Z Step px and Base Depth, and toggle Smooth Dolly Camera.",
        proTip: "Put text foreground cards on top layers and scenic backgrounds on bottom layers for natural foreground-past-background parallax."
      },
      schema: [
        fNum("zStep", "Z Step px", 280, 40, 800, 10, "Layout & Motion"),
        fNum("baseDepth", "Base Depth Z px", -120, -600, 600, 10, "Layout & Motion"),
        fBool("spawnCam", "Spawn Smooth Dolly Camera", true, "Layout & Motion"),
        fNum("dollyZ", "Camera Dolly Push Z px", 240, -600, 600, 10, "Advanced Tuning"),
        fNum("dollyPanX", "Parallax Horizontal Sway px", 95, -400, 400, 10, "Advanced Tuning"),
        fNum("animSpeed", "Dolly Speed x", 1.0, 0.25, 3.0, 0.1, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var zStep = vNum("zStep", 280, 40, 800);
        var baseDepth = vNum("baseDepth", -120, -600, 600);
        var doCam = vBool("spawnCam", true);
        function isSkipRigLayer(l) {
          if (!l || l.nullLayer || l.adjustmentLayer) return true;
          try { if (l.property("ADBE Camera Options Group")) return true; } catch (ignore) {}
          try { if (l.matchName === "ADBE Camera Layer" || !l.transform || !l.transform.scale) return true; } catch (ignore) {}
          return false;
        }
        var targets = [];
        if (c.selectedLayers && c.selectedLayers.length > 0) {
          for (var s = 0; s < c.selectedLayers.length; s++) {
            var sl = c.selectedLayers[s];
            if (!isSkipRigLayer(sl)) targets.push(sl);
          }
        } else {
          for (var i = 1; i <= c.numLayers; i++) {
            var l = c.layer(i);
            if (!isSkipRigLayer(l)) targets.push(l);
          }
        }
        if (targets.length === 0) {
          targets.push(ensurePlateMedia(c, "03_mountains_sunset.jpg", { pad: 24 }));
        }

        var cam = c.activeCamera || null;
        if (doCam) {
          cam = c.layers.addCamera("Z-Parallax Dolly Cam", [c.width * 0.5, c.height * 0.5]);
        }
        var camZ = -1500;
        if (cam) {
          try {
            var cp = cam.transform.position.value;
            if (cp && cp.length >= 3 && Math.abs(Number(cp[2])) > 20) camZ = Number(cp[2]);
          } catch (ignore) {}
        }

        for (var k = 0; k < targets.length; k++) {
          var layer = targets[k];
          layer.threeDLayer = true;
          var layerZ = baseDepth + k * zStep;
          var pos = layer.transform.position.value || [c.width * 0.5, c.height * 0.5, 0];
          safeSetValue(c, layer.transform.position, [pos[0], pos[1], layerZ]);
          var sc = layer.transform.scale.value || [100, 100, 100];
          var compFactor = Math.max(0.15, Math.min(4.5, (camZ - layerZ) / camZ));
          var sx = sc[0] * compFactor;
          var sy = sc[1] * compFactor;
          var sz = (sc.length >= 3 ? sc[2] : 100) * compFactor;
          safeSetValue(c, layer.transform.scale, [sx, sy, sz]);
        }

        if (doCam && cam) {
          var startPos = [c.width * 0.5, c.height * 0.5, camZ];
          var endPos = [
            c.width * 0.5 + vNum("dollyPanX", 95, -400, 400),
            c.height * 0.5,
            camZ + vNum("dollyZ", 240, -600, 600)
          ];
          cam.transform.position.setValueAtTime(t0, startPos);
          cam.transform.position.setValueAtTime(t0 + speedDur(2.2), endPos);
          easeAll(cam.transform.position, 82, 82);
        }
        return "Stacked " + targets.length + " 3D layer(s) with exact Z-parallax scale compensation.";
      }
    },
    {
      id: "mot_ik_2bone",
      name: "2-Bone Inverse Kinematics Limb Rig",
      category: "Motion & Rig",
      kind: "rig",
      role: "Character & Rig",
      colors: [C.mint, C.pink],
      desc: "Connects two limb layers (Upper, Lower) to an IK Target Null via pure law-of-cosines trigonometric rotation expressions.",
      guide: {
        summary: "Builds an instant draggable 2-Bone IK character limb rig with knee/elbow flip toggle and stretch clamping.",
        layersInfo: "Links [Upper, Lower] layers + spawns IK Target Null with Flip Bend checkbox and Stretch Limit slider expressions.",
        howToUse: "Select 2 limb layers (Upper first, Lower second) then click Apply—or click on an empty comp to auto-spawn a demo arm.",
        proTip: "Move 'IK Target Null' around the comp; check 'Flip Bend' on the null to mirror elbow/knee bend orientation."
      },
      schema: [
        fBool("flipBend", "Flip Bend Direction", false, "Layout & Motion"),
        fNum("stretchLimit", "Stretch Limit %", 99.0, 60.0, 100.0, 0.5, "Layout & Motion"),
        fBool("animateTest", "Keyframe Target Reach Motion", false, "Layout & Motion"),
        fNum("limbLen1", "Upper Length (0 = Auto)", 0, 0, 1200, 10, "Advanced Tuning"),
        fNum("limbLen2", "Lower Length (0 = Auto)", 0, 0, 1200, 10, "Advanced Tuning"),
        fColor("rigColor", "Demo Limb Color", "#38BDF8")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var flip = vBool("flipBend", false);
        var stretch = vNum("stretchLimit", 99.0, 60.0, 100.0);
        var animDemo = vBool("animateTest", false);
        var upper = null;
        var lower = null;

        function isLimbCandidate(l) {
          if (!l || l.nullLayer || l.adjustmentLayer) return false;
          try { if (l.property("ADBE Camera Options Group")) return false; } catch (ignore) {}
          try { return !!(l.transform && l.transform.anchorPoint && l.transform.rotation && l.transform.position); } catch (e) { return false; }
        }
        if (c.selectedLayers && c.selectedLayers.length >= 2 && isLimbCandidate(c.selectedLayers[0]) && isLimbCandidate(c.selectedLayers[1])) {
          upper = c.selectedLayers[0];
          lower = c.selectedLayers[1];
        } else {
          var pool = [];
          for (var i = 1; i <= c.numLayers; i++) {
            var cand = c.layer(i);
            if (isLimbCandidate(cand)) pool.push(cand);
          }
          if (pool.length >= 2) {
            upper = pool[0];
            lower = pool[1];
          }
        }

        var autoBuilt = false;
        if (!upper || !lower) {
          autoBuilt = true;
          var seg1W = Math.round(u * 0.24);
          var seg2W = Math.round(u * 0.21);
          var segH = Math.max(18, Math.round(u * 0.036));
          var armRgb = vColRgb("rigColor", "#38BDF8");
          upper = c.layers.addSolid(armRgb, "Upper Limb", seg1W, segH, 1, c.duration);
          lower = c.layers.addSolid([0.96, 0.44, 0.56], "Lower Limb", seg2W, Math.max(14, Math.round(segH * 0.85)), 1, c.duration);
          upper.transform.anchorPoint.setValue([0, segH * 0.5]);
          upper.transform.position.setValue([c.width * 0.34, c.height * 0.54]);
          lower.transform.anchorPoint.setValue([0, Math.max(14, Math.round(segH * 0.85)) * 0.5]);
          lower.transform.position.setValue([c.width * 0.34 + seg1W, c.height * 0.54]);
        }

        var upPos = upper.transform.position.value || [c.width * 0.4, c.height * 0.5];
        var loPos = lower.transform.position.value || [upPos[0] + u * 0.22, upPos[1]];
        var dx0 = loPos[0] - upPos[0];
        var dy0 = loPos[1] - upPos[1];
        var dist0 = Math.sqrt(dx0 * dx0 + dy0 * dy0);
        if (dist0 < 15) {
          dx0 = Math.max(60, Math.round(u * 0.22));
          dy0 = 0;
          dist0 = dx0;
        }
        var L1 = vNum("limbLen1", 0, 0, 1200);
        if (L1 < 5) L1 = Math.max(32, Math.round(dist0));
        var L2 = vNum("limbLen2", 0, 0, 1200);
        if (L2 < 5) L2 = Math.max(32, Math.round(Math.max(lower.width || u * 0.2, lower.height || u * 0.2) * 0.86));

        var upAnch = (upper.transform && upper.transform.anchorPoint) ? (upper.transform.anchorPoint.value || [0, 0]) : [0, 0];
        var upRot0 = Number(upper.transform.rotation.value || 0);
        var rad0 = -upRot0 * Math.PI / 180.0;
        var locX = dx0 * Math.cos(rad0) - dy0 * Math.sin(rad0) + upAnch[0];
        var locY = dx0 * Math.sin(rad0) + dy0 * Math.cos(rad0) + upAnch[1];
        lower.parent = upper;
        safeSetValue(c, lower.transform.position, [locX, locY]);
        var boneRestDeg = Math.atan2(dy0, dx0) * 180.0 / Math.PI - upRot0;
        var loRestDeg = Number(lower.transform.rotation.value || 0) - boneRestDeg;

        var tgtName = "IK Target Null";
        var existingTgt = c.layer(tgtName);
        if (existingTgt) tgtName = "IK Target Null " + (c.numLayers + 1);
        var tipX = upPos[0] + (L1 + L2) * 0.68;
        var tipY = upPos[1] - Math.round(L2 * 0.32);
        var tgt = addNullRig(c, tipX, tipY, tgtName);
        var flipFx = tgt.effect.addProperty("ec.control.checkbox");
        flipFx.name = "Flip Bend";
        flipFx.property(1).setValue(flip ? 1 : 0);
        var strFx = tgt.effect.addProperty("ec.control.slider");
        strFx.name = "Stretch Limit";
        strFx.property(1).setValue(stretch);

        upper.transform.rotation.expression =
          'var rootPos = thisLayer.toWorld([' + Number(upAnch[0]).toFixed(1) + ', ' + Number(upAnch[1]).toFixed(1) + ']);\n' +
          'var tgtPos = thisComp.layer("' + tgtName + '").toWorld([0, 0]);\n' +
          'var L1 = ' + L1.toFixed(2) + ';\n' +
          'var L2 = ' + L2.toFixed(2) + ';\n' +
          'var dx = tgtPos[0] - rootPos[0];\n' +
          'var dy = tgtPos[1] - rootPos[1];\n' +
          'var maxR = (L1 + L2) * clamp(thisComp.layer("' + tgtName + '").effect("Stretch Limit")("Slider") / 100.0, 0.5, 1.0);\n' +
          'var minR = Math.abs(L1 - L2) + 1.0;\n' +
          'var d = clamp(Math.sqrt(dx * dx + dy * dy), minR, maxR);\n' +
          'var baseAng = Math.atan2(dy, dx);\n' +
          'var cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);\n' +
          'var a1 = Math.acos(cosA);\n' +
          'var flip = thisComp.layer("' + tgtName + '").effect("Flip Bend")("Checkbox") > 0 ? -1 : 1;\n' +
          '((baseAng + flip * a1) * 180 / Math.PI) - ' + boneRestDeg.toFixed(2) + ';';

        lower.transform.rotation.expression =
          'var rootPos = thisComp.layer("' + upper.name.replace(/"/g, '\\"') + '").toWorld([' + Number(upAnch[0]).toFixed(1) + ', ' + Number(upAnch[1]).toFixed(1) + ']);\n' +
          'var tgtPos = thisComp.layer("' + tgtName + '").toWorld([0, 0]);\n' +
          'var L1 = ' + L1.toFixed(2) + ';\n' +
          'var L2 = ' + L2.toFixed(2) + ';\n' +
          'var dx = tgtPos[0] - rootPos[0];\n' +
          'var dy = tgtPos[1] - rootPos[1];\n' +
          'var maxR = (L1 + L2) * clamp(thisComp.layer("' + tgtName + '").effect("Stretch Limit")("Slider") / 100.0, 0.5, 1.0);\n' +
          'var minR = Math.abs(L1 - L2) + 1.0;\n' +
          'var d = clamp(Math.sqrt(dx * dx + dy * dy), minR, maxR);\n' +
          'var cosB = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);\n' +
          'var b = Math.acos(cosB);\n' +
          'var flip = thisComp.layer("' + tgtName + '").effect("Flip Bend")("Checkbox") > 0 ? -1 : 1;\n' +
          '((-flip * (Math.PI - b)) * 180 / Math.PI) + ' + loRestDeg.toFixed(2) + ';';

        if (animDemo || autoBuilt) {
          tgt.transform.position.setValueAtTime(t0, [upPos[0] + (L1 + L2) * 0.55, upPos[1] + L2 * 0.35]);
          tgt.transform.position.setValueAtTime(t0 + speedDur(0.75), [tipX, tipY]);
          tgt.transform.position.setValueAtTime(t0 + speedDur(1.50), [upPos[0] + (L1 + L2) * 0.85, upPos[1] + L2 * 0.12]);
          easeAll(tgt.transform.position, 82, 82);
        }
        return "Wired 2-Bone IK Limb Rig (" + upper.name + " -> " + lower.name + ") to " + tgtName + ".";
      }
    },
    {
      id: "mot_theme_master",
      name: "Global Template Color Theme Controller",
      category: "Motion & Rig",
      kind: "swatch",
      role: "Theme Controller",
      colors: [C.accent, C.pink],
      desc: "Spawns a Theme Master Null with Primary, Accent, Background & Text Color Controls linked to scene Fill, Stroke & Text layers.",
      guide: {
        summary: "Unifies an entire multi-layer template under 4 live master color pickers on a top Theme Master Null.",
        layersInfo: "Creates/updates 'Theme Master Null' (ec.control.color x4) and wires compatible Shape/Text/Solid/FX colors via expressions.",
        howToUse: "Pick your 4 palette colors (or adjust live later in the Effect Controls of Theme Master Null), then click Apply.",
        proTip: "Select specific layers first to re-theme only a sub-group, or apply with nothing selected to link the whole composition."
      },
      schema: [
        fColor("primaryCol", "Primary Color", "#38BDF8"),
        fColor("accentCol", "Accent Color", "#F43F5E"),
        fColor("bgCol", "Background Color", "#0B1120"),
        fColor("textCol", "Text Color", "#F8FAFC"),
        fBool("linkShapes", "Link Shape Fill & Stroke", true, "Advanced Tuning"),
        fBool("linkText", "Link Text Layers (via Fill FX)", true, "Advanced Tuning"),
        fBool("linkEffects", "Link Compatible Tint / Glow FX", true, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var pri = vColRgba("primaryCol", "#38BDF8");
        var acc = vColRgba("accentCol", "#F43F5E");
        var bgC = vColRgba("bgCol", "#0B1120");
        var txt = vColRgba("textCol", "#F8FAFC");
        var doShapes = vBool("linkShapes", true);
        var doText = vBool("linkText", true);
        var doFx = vBool("linkEffects", true);

        var masterName = "Theme Master Null";
        var master = c.layer(masterName);
        var preSelected = [];
        try {
          if (c.selectedLayers && c.selectedLayers.length > 0) {
            for (var ps = 0; ps < c.selectedLayers.length; ps++) {
              if (c.selectedLayers[ps] !== master && !c.selectedLayers[ps].nullLayer) preSelected.push(c.selectedLayers[ps]);
            }
          }
        } catch (ignore) {}

        if (!master) {
          master = addNullRig(c, c.width * 0.5, c.height * 0.5, masterName);
          master.moveToBeginning();
        }
        function ensureColorCtrl(mLayer, ctrlName, rgbaVal) {
          var fx = null;
          for (var e = 1; e <= mLayer.effect.numProperties; e++) {
            if (mLayer.effect.property(e).name === ctrlName) { fx = mLayer.effect.property(e); break; }
          }
          if (!fx) {
            fx = mLayer.effect.addProperty("ec.control.color");
            fx.name = ctrlName;
          }
          fx.property(1).setValue(rgbaVal);
          return fx;
        }
        ensureColorCtrl(master, "Primary", pri);
        ensureColorCtrl(master, "Accent", acc);
        ensureColorCtrl(master, "Background", bgC);
        ensureColorCtrl(master, "Text", txt);

        function slotForName(nm) {
          var s = String(nm || "").toLowerCase();
          if (s.indexOf("bg") >= 0 || s.indexOf("back") >= 0 || s.indexOf("scrim") >= 0 || s.indexOf("card") >= 0 || s.indexOf("mat") >= 0) return "Background";
          if (s.indexOf("accent") >= 0 || s.indexOf("highlight") >= 0 || s.indexOf("badge") >= 0 || s.indexOf("pin") >= 0 || s.indexOf("marker") >= 0) return "Accent";
          if (s.indexOf("text") >= 0 || s.indexOf("title") >= 0 || s.indexOf("caption") >= 0 || s.indexOf("head") >= 0) return "Text";
          return "Primary";
        }
        function exprFor(slot) {
          return 'thisComp.layer("' + masterName + '").effect("' + slot + '")("Color")';
        }

        function isThemeTarget(l) {
          if (!l || l === master || l.nullLayer) return false;
          try { if (l.property("ADBE Camera Options Group")) return false; } catch (ignore) {}
          return true;
        }
        var targets = [];
        if (preSelected.length > 0) {
          for (var si = 0; si < preSelected.length; si++) {
            if (isThemeTarget(preSelected[si])) targets.push(preSelected[si]);
          }
        } else {
          for (var li = 1; li <= c.numLayers; li++) {
            var cand = c.layer(li);
            if (isThemeTarget(cand)) targets.push(cand);
          }
        }

        var linkedProps = 0;
        var touchedLayers = 0;
        for (var ti = 0; ti < targets.length; ti++) {
          var l = targets[ti];
          var hit = false;
          var defSlot = slotForName(l.name);

          if (doShapes) {
            try {
              var root = l.property("ADBE Root Vectors Group");
              if (root && root.numProperties > 0) {
                for (var g = 1; g <= root.numProperties; g++) {
                  var grp = root.property(g);
                  var vecs = grp ? (grp.property("ADBE Vectors Group") || grp.property(2)) : null;
                  if (!vecs) continue;
                  for (var v = 1; v <= vecs.numProperties; v++) {
                    var item = vecs.property(v);
                    var mn = String(item.matchName || "");
                    if (mn === "ADBE Vector Graphic - Fill") {
                      var fc = item.property("ADBE Vector Fill Color") || item.property("Color") || item.property(4);
                      if (fc) { fc.expression = exprFor(defSlot); linkedProps++; hit = true; }
                    } else if (mn === "ADBE Vector Graphic - Stroke") {
                      var stSlot = (defSlot === "Background") ? "Primary" : "Accent";
                      var sc = item.property("ADBE Vector Stroke Color") || item.property("Color") || item.property(3);
                      if (sc) { sc.expression = exprFor(stSlot); linkedProps++; hit = true; }
                    }
                  }
                }
              }
            } catch (ignore) {}
          }

          if (doText) {
            try {
              var td = l.property("ADBE Text Properties");
              if (td && td.property("ADBE Text Document")) {
                var txSlot = (String(l.name).toLowerCase().indexOf("sub") >= 0 || String(l.name).toLowerCase().indexOf("badge") >= 0) ? "Accent" : "Text";
                var fillFx = null;
                for (var f = 1; f <= l.effect.numProperties; f++) {
                  if (l.effect.property(f).name === "Theme Fill") { fillFx = l.effect.property(f); break; }
                }
                if (!fillFx) {
                  fillFx = l.effect.addProperty("ec.generate.fill");
                  fillFx.name = "Theme Fill";
                }
                fillFx.property(3).expression = exprFor(txSlot);
                linkedProps++; hit = true;
              }
            } catch (ignore) {}
          }

          if (doFx && l.effect && l.effect.numProperties > 0) {
            try {
              for (var eIdx = 1; eIdx <= l.effect.numProperties; eIdx++) {
                var ef = l.effect.property(eIdx);
                if (!ef || ef.name === "Theme Fill") continue;
                var mName = String(ef.matchName || "");
                if (mName === "ec.generate.fill") {
                  ef.property(3).expression = exprFor(defSlot);
                  linkedProps++; hit = true;
                } else if (mName === "ec.color.tint") {
                  ef.property(1).expression = exprFor("Background");
                  ef.property(2).expression = exprFor("Accent");
                  linkedProps += 2; hit = true;
                } else if (mName === "ec.generate.gradientramp") {
                  ef.property(2).expression = exprFor("Background");
                  ef.property(4).expression = exprFor("Primary");
                  linkedProps += 2; hit = true;
                }
              }
            } catch (ignore) {}
          }

          if (!hit && defSlot === "Background") {
            try {
              var bgFill = l.effect.addProperty("ec.generate.fill");
              bgFill.name = "Theme Fill";
              bgFill.property(3).expression = exprFor("Background");
              linkedProps++; hit = true;
            } catch (ignore) {}
          }
          if (hit) touchedLayers++;
        }
        return "Linked " + linkedProps + " color propert(ies) across " + touchedLayers + " layer(s) to " + masterName + ".";
      }
    },
    {
      id: "mot_physics_baker",
      name: "2D Gravity, Bounce & Pendulum Physics Baker",
      category: "Motion & Rig",
      kind: "bounce",
      role: "Physics Simulation",
      colors: [C.amber, C.pink],
      desc: "Bakes realistic damped gravity-drop floor bounces or damped pendulum swings as editable keyframes at CTI.",
      guide: {
        summary: "Generates physically accurate bouncy floor collisions or swinging pendulum rotations starting from CTI.",
        layersInfo: "Bakes frame-stepped Position (Gravity Bounce) or Rotation (Pendulum Swing) keyframes on selected layer(s).",
        howToUse: "Choose Physics Mode, dial Gravity / Bounciness % / Floor Y % (or Pendulum Amplitude), and bake at your CTI.",
        proTip: "Keyframes are real Position/Rotation keys—select them afterward to tweak height or trim tail decay manually."
      },
      schema: [
        fSel("physMode", "Physics Mode", "Gravity Drop & Floor Bounce", ["Gravity Drop & Floor Bounce", "Damped Pendulum Swing"], "Layout & Motion"),
        fNum("gravity", "Gravity / Stiffness", 2400, 300, 6500, 100, "Layout & Motion"),
        fNum("bouncePct", "Bounciness %", 64, 5, 92, 2, "Layout & Motion"),
        fNum("floorYPct", "Floor Y %", 78, 15, 95, 1, "Layout & Motion"),
        fNum("duration", "Bake Duration sec", 2.2, 0.5, 6.0, 0.1, "Advanced Tuning"),
        fNum("pendAmp", "Pendulum Swing deg", 52, 5, 130, 5, "Advanced Tuning"),
        fNum("airDrag", "Pendulum Damping %", 28, 2, 90, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = Math.max(12, Math.min(120, Number(c.frameRate || 30)));
        var opts = ["Gravity Drop & Floor Bounce", "Damped Pendulum Swing"];
        var mode = vSelIndex("physMode", opts, 0);
        var grav = vNum("gravity", 2400, 300, 6500);
        var restitution = vNum("bouncePct", 64, 5, 92) / 100.0;
        var floorY = c.height * (vNum("floorYPct", 78, 15, 95) / 100.0);
        var dur = vNum("duration", 2.2, 0.5, 6.0);
        var pendAmp = vNum("pendAmp", 52, 5, 130);
        var damp = vNum("airDrag", 28, 2, 90) / 15.0;
        var dt = 1.0 / fps;
        var frames = Math.max(8, Math.min(200, Math.round(dur * fps)));
        var ls = selectedOrFirstLayer(c);

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          if (mode === 0) {
            var pVal = l.transform.position.value || [c.width * 0.5, c.height * 0.25];
            var y = Number(pVal[1]);
            if (y >= floorY - Math.max(40, c.height * 0.15)) {
              y = Math.max(Math.round(c.height * 0.12), floorY - Math.round(c.height * 0.48));
            }
            var vy = 0.0;
            for (var f = 0; f <= frames; f++) {
              var tf = t0 + f * dt;
              if (l.threeDLayer && pVal.length >= 3) {
                l.transform.position.setValueAtTime(tf, [pVal[0], y, pVal[2]]);
              } else {
                l.transform.position.setValueAtTime(tf, [pVal[0], y]);
              }
              vy += grav * dt;
              y += vy * dt;
              if (y >= floorY) {
                y = floorY;
                vy = -Math.abs(vy) * restitution;
                if (Math.abs(vy) < 18.0) vy = 0.0;
              }
            }
          } else {
            var r0 = Number(l.transform.rotation.value || 0);
            var omega = Math.sqrt(grav / 240.0) * 1.45;
            for (var pf = 0; pf <= frames; pf++) {
              var sec = pf * dt;
              var ang = pendAmp * Math.exp(-damp * sec) * Math.cos(omega * sec);
              l.transform.rotation.setValueAtTime(t0 + sec, r0 + ang);
            }
          }
        }
        return "Baked " + frames + " frames of " + (mode === 0 ? "Gravity Bounce" : "Pendulum Swing") + " on " + ls.length + " layer(s).";
      }
    },
    {
      id: "mot_text_splitter",
      name: "Split Text Layer to Words / Lines",
      category: "Motion & Rig",
      kind: "type",
      role: "Typography Utility",
      colors: [C.accent, C.mint],
      desc: "Splits a multi-word or multi-line text layer into individually timed staggered text layers while preserving font, size, color & layout.",
      guide: {
        summary: "Breaks one combined headline text block into clean per-word or per-line layers ready for bespoke stagger animations.",
        layersInfo: "Reads source Text Document + sourceRectAtTime, creates individual Text layers timed cleanly by Stagger Frames.",
        howToUse: "Select a Text layer, pick Split Mode (Words or Lines) & Stagger Frames, and click Apply.",
        proTip: "Follow with 'Text Pop' or 'Inertial Bounce' on selected word layers for editorial Vox-style punch-ins."
      },
      schema: [
        fSel("splitMode", "Split Mode", "Words", ["Words", "Lines"], "Layout & Motion"),
        fNum("staggerFrames", "Stagger Frames", 4, 0, 30, 1, "Layout & Motion"),
        fBool("keepHidden", "Keep Original Layer Hidden", true, "Layout & Motion"),
        fBool("addPopAnim", "Add Quick Pop-In Keyframes", true, "Advanced Tuning"),
        fNum("wordGapPct", "Word Spacing Scale %", 100, 60, 180, 5, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var splitOpts = ["Words", "Lines"];
        var mode = vSelIndex("splitMode", splitOpts, 0);
        var stepF = vNum("staggerFrames", 4, 0, 30);
        var hideOrig = vBool("keepHidden", true);
        var popAnim = vBool("addPopAnim", true);
        var gapMul = vNum("wordGapPct", 100, 60, 180) / 100.0;
        var fps = Math.max(12, Math.min(120, Number(c.frameRate || 30)));

        var src = null;
        if (c.selectedLayers && c.selectedLayers.length > 0) {
          for (var si = 0; si < c.selectedLayers.length; si++) {
            try {
              if (c.selectedLayers[si].property("ADBE Text Properties").property("ADBE Text Document")) { src = c.selectedLayers[si]; break; }
            } catch (ignore) {}
          }
        }
        if (!src) {
          for (var li = 1; li <= c.numLayers; li++) {
            try {
              if (c.layer(li).property("ADBE Text Properties").property("ADBE Text Document")) { src = c.layer(li); break; }
            } catch (ignore) {}
          }
        }
        if (!src) {
          src = addTextLayer(c, { text: "SPLIT MOTION\nFRAME BY FRAME", name: "Source Headline", size: Math.max(22, Math.round(unitSize(c) * 0.085)), fill: "#FFFFFF", justify: "center", position: [c.width * 0.5, c.height * 0.5] });
        }

        var td = src.property("ADBE Text Properties").property("ADBE Text Document").value;
        var rawText = String(td && td.text !== undefined ? td.text : "SPLIT MOTION");
        var fontName = (td && td.font) ? String(td.font) : "Inter";
        var fontSize = Math.max(8, Number(td && td.fontSize ? td.fontSize : 48));
        var fillHex = "#FFFFFF";
        try {
          if (td && td.fillColor && td.fillColor.length >= 3) {
            fillHex = "#" +
              ("0" + Math.round(Math.max(0, Math.min(255, td.fillColor[0] * 255))).toString(16)).slice(-2) +
              ("0" + Math.round(Math.max(0, Math.min(255, td.fillColor[1] * 255))).toString(16)).slice(-2) +
              ("0" + Math.round(Math.max(0, Math.min(255, td.fillColor[2] * 255))).toString(16)).slice(-2);
          }
        } catch (ignore) {}

        var basePos = src.transform.position.value || [c.width * 0.5, c.height * 0.5];
        var baseScale = src.transform.scale.value || [100, 100];
        var sxMul = (baseScale[0] || 100) / 100.0;
        var syMul = (baseScale[1] || 100) / 100.0;
        var lineH = fontSize * 1.24 * syMul;
        var rawLines = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
        var baseIn = Math.max(Number(src.inPoint || c.time), c.time);
        var baseOut = Number(src.outPoint || c.duration);
        var rect = null;
        try { rect = src.sourceRectAtTime(c.time, false); } catch (ignore) {}

        var chunks = [];
        var totalLines = rawLines.length;
        var startY = basePos[1] - ((totalLines - 1) * lineH * 0.5);

        for (var lineIdx = 0; lineIdx < totalLines; lineIdx++) {
          var lineStr = rawLines[lineIdx].replace(/^\s+|\s+$/g, "");
          if (!lineStr) continue;
          var ly = startY + lineIdx * lineH;

          if (mode === 1) {
            chunks.push({ text: lineStr, x: basePos[0], y: ly });
          } else {
            var words = lineStr.split(/\s+/);
            var estWidths = [];
            var totalEst = 0;
            var spaceEst = fontSize * 0.34 * sxMul * gapMul;
            for (var wi = 0; wi < words.length; wi++) {
              var wEst = Math.max(fontSize * 0.4, words[wi].length * fontSize * 0.56 * sxMul * gapMul);
              estWidths.push(wEst);
              totalEst += wEst + (wi > 0 ? spaceEst : 0);
            }
            var spanScale = 1.0;
            if (rect && rect.width > 10 && totalLines === 1) {
              spanScale = (rect.width * sxMul) / Math.max(10, totalEst);
              totalEst *= spanScale;
            }
            var curX = basePos[0] - totalEst * 0.5;
            for (var wk = 0; wk < words.length; wk++) {
              var ww = estWidths[wk] * spanScale;
              chunks.push({ text: words[wk], x: curX + ww * 0.5, y: ly });
              curX += ww + spaceEst * spanScale;
            }
          }
        }

        var createdCount = 0;
        for (var ci = 0; ci < chunks.length; ci++) {
          var item = chunks[ci];
          var child = addTextLayer(c, {
            text: item.text,
            name: src.name + " [" + (ci + 1) + ": " + item.text.slice(0, 14) + "]",
            font: fontName,
            size: fontSize,
            fill: fillHex,
            justify: "center",
            position: [Math.round(item.x), Math.round(item.y)]
          });
          if (!child) continue;
          child.transform.scale.setValue([baseScale[0], baseScale[1]]);
          var tIn = Math.min(Math.max(0, c.duration - 0.15), baseIn + ci * (stepF / fps));
          try { child.inPoint = tIn; } catch (ignore) {}
          try { child.outPoint = Math.max(tIn + 0.15, baseOut); } catch (ignore) {}
          if (popAnim) {
            child.transform.scale.setValueAtTime(tIn, [baseScale[0] * 0.72, baseScale[1] * 0.72]);
            child.transform.scale.setValueAtTime(tIn + (6.0 / fps), [baseScale[0], baseScale[1]]);
            easeAll(child.transform.scale, 85, 76);
          }
          createdCount++;
        }

        if (hideOrig && createdCount > 0) {
          try { src.enabled = false; } catch (ignore) {}
        }
        return "Split '" + src.name + "' into " + createdCount + " " + (mode === 0 ? "word" : "line") + " layer(s).";
      }
    },

    // === CINEMATOGRAPHY (22 Fully Customizable Film Grades) ===
    {
      id: "cine_halation_35mm",
      name: "35mm Film Halation",
      category: "Cinematography",
      kind: "swatch",
      colors: [[0.98, 0.36, 0.14, 1], [0.16, 0.12, 0.14, 1]],
      desc: "True optical Kodak highlight halation scatter + film grain with full threshold, radius, warmth & grain controls.",
      guide: {
        summary: "Replicates real red-orange silver-halide backlight scatter found on 35mm Cinestill/Kodak motion film.",
        layersInfo: "Applies compiled ecfx.film-halation WASM shader directly on selected clip(s).",
        howToUse: "Dial Threshold (lower = blooms more areas), Warmth, Glow Intensity, and Film Grain.",
        proTip: "Looks breathtaking on night neon streets, headlights, lamps, and bright window highlights!"
      },
      schema: [
        fNum("threshold", "Highlight Threshold %", 68, 10, 98, 1, "Effects & Polish"),
        fNum("radius", "Halation Spread", 30, 2, 90, 1, "Effects & Polish"),
        fNum("warmth", "Red/Orange Warmth %", 82, 0, 100, 1, "Colors"),
        fNum("intensity", "Halo Boost %", 125, 0, 250, 5, "Effects & Polish"),
        fNum("grain", "35mm Grain %", 7, 0, 35, 1, "Effects & Polish"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("threshold", 68, 10, 98),
          2: vNum("radius", 30, 2, 90),
          3: vNum("warmth", 82, 0, 100),
          4: vNum("intensity", 125, 0, 250),
          5: vNum("grain", 7, 0, 35),
          6: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.film-halation", p);
        return "Applied 35mm Film Halation.";
      }
    },
    {
      id: "cine_teal_orange",
      name: "Blockbuster Teal & Orange",
      category: "Cinematography",
      kind: "swatch",
      colors: [[0.06, 0.45, 0.56, 1], [0.98, 0.58, 0.20, 1]],
      desc: "Hollywood cyan shadows & warm highlight split-tone with custom bleach bypass, contrast & vignette.",
      guide: {
        summary: "Classic theatrical blockbuster color split keeping skin highlights warm and shadows deep teal.",
        layersInfo: "Applies ecfx.cine-grade WASM shader with live Effect Controls sliders.",
        howToUse: "Customize Grade Mode, Bleach Bypass %, S-Curve Contrast %, Vignette % & Mix %.",
        proTip: "Raise Bleach Bypass slightly (20-35%) for gritty action/travel atmosphere."
      },
      schema: [
        fNum("bleach", "Bleach Bypass %", 20, 0, 100, 1, "Effects & Polish"),
        fNum("contrast", "S-Curve Contrast %", 24, -20, 80, 1, "Effects & Polish"),
        fColor("shadowTint", "Shadow Split Color", "#0F384C"),
        fColor("hiTint", "Highlight Split Color", "#FFD7A3"),
        fNum("vignette", "Vignette %", 30, 0, 100, 1, "Effects & Polish"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: 3,
          2: vNum("bleach", 20, 0, 100),
          3: vNum("contrast", 24, -20, 80),
          4: vColRgba("shadowTint", "#0F384C"),
          5: vColRgba("hiTint", "#FFD7A3"),
          6: vNum("vignette", 30, 0, 100),
          7: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.cine-grade", p);
        return "Applied Teal & Orange Cinema Grade.";
      }
    },
    {
      id: "cine_kodak_2383",
      name: "Kodak 2383 Print + Halo",
      category: "Cinematography",
      kind: "swatch",
      colors: [[0.95, 0.78, 0.48, 1], [0.10, 0.18, 0.28, 1]],
      desc: "Classic 2383 film print LUT curve stacked with gentle organic red highlight halation.",
      guide: {
        summary: "Industry-standard film emulation combining rich Kodak 2383 print blacks with smooth highlight bloom.",
        layersInfo: "Stacks ecfx.cine-grade + ecfx.film-halation WASM shaders.",
        howToUse: "Dial Contrast %, Print Vignette %, Halo Boost %, and Film Grain %.",
        proTip: "Works well on golden-hour landscape footage, portraits, and documentary interviews."
      },
      schema: [
        fNum("contrast", "Print Contrast %", 22, 0, 80, 1, "Effects & Polish"),
        fNum("vignette", "Vignette %", 26, 0, 100, 1, "Effects & Polish"),
        fNum("intensity", "Halation Boost %", 90, 0, 220, 5, "Effects & Polish"),
        fNum("grain", "35mm Grain %", 6, 0, 35, 1, "Effects & Polish"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var mixV = vNum("mix", 100, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 2, 2: 18, 3: vNum("contrast", 22, 0, 80), 6: vNum("vignette", 26, 0, 100), 7: mixV });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 74, 2: 24, 3: 85, 4: vNum("intensity", 90, 0, 220), 5: vNum("grain", 6, 0, 35), 6: mixV });
        }
        return "Applied Kodak 2383 + Halation stack.";
      }
    },
    {
      id: "cine_anamorphic",
      name: "Anamorphic Sci-Fi Lens Flare",
      category: "Cinematography",
      kind: "streak",
      colors: [C.accent, [0.06, 0.12, 0.24, 1]],
      desc: "Horizontal cyan/custom anamorphic streak flare across specular highlights + cool cinema grade.",
      guide: {
        summary: "JJ Abrams / Blade Runner anamorphic glass lens streak without bulky overlay PNGs.",
        layersInfo: "Applies ecfx.anamorphic-streak + cool ecfx.cine-grade WASM shaders.",
        howToUse: "Pick Flare Tint color, Streak Length, Flare Boost %, and Highlight Threshold %.",
        proTip: "Best on car headlights, neon signs, stage lights, or specular metal reflections!"
      },
      schema: [
        fColor("flareColor", "Lens Streak Color", "#38BDF8"),
        fNum("threshold", "Highlight Threshold %", 82, 20, 99, 1, "Effects & Polish"),
        fNum("length", "Streak Width", 130, 20, 250, 5, "Effects & Polish"),
        fNum("intensity", "Flare Boost %", 110, 0, 250, 5, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.anamorphic-streak", {
            1: vNum("threshold", 82, 20, 99),
            2: vNum("length", 130, 20, 250),
            3: vNum("intensity", 110, 0, 250),
            5: vColRgba("flareColor", "#38BDF8")
          });
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 6, 2: 24, 3: 22, 6: 30 });
        }
        return "Applied Anamorphic Sci-Fi look.";
      }
    },
    {
      id: "cine_noir",
      name: "Moody Noir Silver Retention",
      category: "Cinematography",
      kind: "swatch",
      colors: [[0.85, 0.88, 0.92, 1], [0.08, 0.09, 0.12, 1]],
      desc: "Deep high-contrast monochrome silver-halide look with dramatic vignette & silver highlight glow.",
      guide: {
        summary: "True-crime / neo-noir high-contrast monochrome retaining deep rich shadow texture.",
        layersInfo: "Applies desaturated ecfx.cine-grade + neutral white ecfx.film-halation + grain.",
        howToUse: "Customize Bleach %, Contrast %, Vignette %, and Silver Grain %.",
        proTip: "Great for dramatic intros, flashbacks, and Red String Detective cutaways!"
      },
      schema: [
        fNum("bleach", "Desat / Bleach %", 68, 0, 100, 1, "Effects & Polish"),
        fNum("contrast", "Contrast %", 45, 0, 95, 1, "Effects & Polish"),
        fNum("vignette", "Vignette %", 45, 0, 100, 1, "Effects & Polish"),
        fNum("grain", "Silver Grain %", 12, 0, 40, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 4, 2: vNum("bleach", 68, 0, 100), 3: vNum("contrast", 45, 0, 95), 6: vNum("vignette", 45, 0, 100) });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 76, 2: 18, 3: 0, 4: 80, 5: vNum("grain", 12, 0, 40) });
        }
        return "Applied Moody Noir Silver.";
      }
    },
    {
      id: "cine_dreamy_pastel",
      name: "Dreamy Indie Bloom",
      category: "Cinematography",
      kind: "swatch",
      colors: [[0.98, 0.78, 0.88, 1], [0.28, 0.22, 0.42, 1]],
      desc: "Pastel film mist look with wide dreamy pro-mist highlight bloom.",
      guide: {
        summary: "A24 / indie-cinema dreamy highlight mist glow softening harsh digital sharpness.",
        layersInfo: "Applies pastel split ecfx.cine-grade + wide-radius ecfx.film-halation.",
        howToUse: "Adjust Bloom Radius, Threshold %, Intensity %, and Contrast %.",
        proTip: "Set Threshold lower (~50%) for ethereal daylight glow!"
      },
      schema: [
        fNum("threshold", "Mist Threshold %", 55, 15, 95, 1, "Effects & Polish"),
        fNum("radius", "Mist Spread", 46, 5, 100, 1, "Effects & Polish"),
        fNum("intensity", "Bloom Boost %", 130, 0, 250, 5, "Effects & Polish"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var mx = vNum("mix", 100, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 5, 2: 8, 3: 10, 6: 18, 7: mx });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: vNum("threshold", 55, 15, 95), 2: vNum("radius", 46, 5, 100), 3: 30, 4: vNum("intensity", 130, 0, 250), 5: 4, 6: mx });
        }
        return "Applied Dreamy Indie Bloom.";
      }
    },
    {
      id: "cine_imax_gold",
      name: "Oppenheimer IMAX Gold & Slate",
      category: "Cinematography",
      kind: "swatch",
      colors: [[0.96, 0.62, 0.18, 1], [0.08, 0.14, 0.24, 1]],
      desc: "65mm IMAX theatrical grade blending crisp cool slate shadows with warm amber highlights.",
      guide: {
        summary: "Nolan-style large-format theatrical contrast: razor-sharp tungsten warmth over cool deep slate shadows.",
        layersInfo: "Applies custom-tinted ecfx.cine-grade + fine 65mm ecfx.film-halation grain.",
        howToUse: "Tune Shadow Slate color, Highlight Amber color, Contrast % & Bleach %.",
        proTip: "Subtle Vignette (~32%) naturally frames center subjects cleanly."
      },
      schema: [
        fColor("shadowTint", "IMAX Shadow Color", "#102033"),
        fColor("hiTint", "Tungsten Highlight", "#FFBC6E"),
        fNum("contrast", "Contrast %", 34, 0, 90, 1, "Effects & Polish"),
        fNum("bleach", "Bleach Retention %", 28, 0, 100, 1, "Effects & Polish"),
        fNum("vignette", "Vignette %", 32, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", {
            1: 1,
            2: vNum("bleach", 28, 0, 100),
            3: vNum("contrast", 34, 0, 90),
            4: vColRgba("shadowTint", "#102033"),
            5: vColRgba("hiTint", "#FFBC6E"),
            6: vNum("vignette", 32, 0, 100)
          });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 78, 2: 20, 3: 65, 4: 65, 5: 4 });
        }
        return "Applied IMAX Gold & Slate Grade.";
      }
    },
    {
      id: "cine_euphoria_bloom",
      name: "Euphoria Violet/Amber Glitter",
      category: "Cinematography",
      kind: "swatch",
      colors: [[0.56, 0.18, 0.88, 1], [0.98, 0.56, 0.24, 1]],
      desc: "Rich violet-indigo shadows, warm gold skin highlights & ethereal glitter halation haze.",
      guide: {
        summary: "Moody late-night Euphoria aesthetic with rich purple shadow rolloff and dreamy specular bloom.",
        layersInfo: "Custom Violet/Amber split ecfx.cine-grade + wide ecfx.film-halation glow.",
        howToUse: "Pick Shadow Violet & Highlight Gold tints, plus Bloom Intensity %.",
        proTip: "Drop over dark party, concert, or night-street footage for instant neon atmosphere."
      },
      schema: [
        fColor("shadowTint", "Violet Shadow Tint", "#2E1065"),
        fColor("hiTint", "Amber Skin/Highlight", "#FDB366"),
        fNum("intensity", "Bloom Intensity %", 145, 0, 260, 5, "Effects & Polish"),
        fNum("vignette", "Mood Vignette %", 36, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", {
            1: 1,
            2: 14,
            3: 24,
            4: vColRgba("shadowTint", "#2E1065"),
            5: vColRgba("hiTint", "#FDB366"),
            6: vNum("vignette", 36, 0, 100)
          });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 58, 2: 40, 3: 45, 4: vNum("intensity", 145, 0, 260), 5: 7 });
        }
        return "Applied Euphoria Violet/Amber Bloom.";
      }
    },
    {
      id: "cine_sunset_golden",
      name: "Warm Sunset Leak & Amber LUT",
      category: "Cinematography",
      kind: "swatch",
      colors: [[0.98, 0.62, 0.16, 1], [0.98, 0.84, 0.42, 1]],
      desc: "Rich golden hour sun-leak wash + warm summer film curves with angle & leak color controls.",
      guide: {
        summary: "Transforms flat daylight footage into golden-hour cinematic travel B-roll.",
        layersInfo: "Applies customizable ecfx.kolder-glow sun leak + warm Kodak ecfx.cine-grade.",
        howToUse: "Pick Sun Leak Color, Leak Angle deg, Sun Leak %, and Highlight Bloom %.",
        proTip: "Keyframing Leak Angle 0->45 makes the golden flare sweep organically across the lens!"
      },
      schema: [
        fColor("leakColor", "Sun Leak Color", "#FF8F28"),
        fNum("leakAmt", "Sun Leak %", 65, 0, 100, 1, "Effects & Polish"),
        fNum("bloom", "Highlight Bloom %", 70, 0, 100, 1, "Effects & Polish"),
        fNum("angle", "Leak Angle deg", 35, 0, 360, 5, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.kolder-glow", {
            1: vNum("leakAmt", 65, 0, 100),
            2: vNum("bloom", 70, 0, 100),
            3: vColRgba("leakColor", "#FF8F28"),
            5: vNum("angle", 35, 0, 360)
          });
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 2, 2: 12, 3: 18, 6: 20 });
        }
        return "Applied Warm Sunset Leak & Amber LUT.";
      }
    },
    {
      id: "cine_spiderverse_print",
      name: "Spider-Verse Halftone Print Grade",
      category: "Cinematography",
      kind: "dots",
      role: "Color & Print Grade",
      colors: [C.pink, C.accent],
      desc: "Comic-book halftone dot shading blended smoothly over cinema grading with subtle RGB CMYK misregistration.",
      guide: {
        summary: "Achieves the graphic comic-print texture seen in Spider-Verse edits without obliterating photographic detail.",
        layersInfo: "Applies ecfx.cine-grade contrast + fine-dot ecfx.halftone-duotone blended cleanly + ecfx.rgb-prism print edge.",
        howToUse: "Dial Print Dot Size, Print Blend %, Ink Colors, and RGB Edge Misregistration.",
        proTip: "Keep Original Photo Mix around 65-75% so skin tones stay crisp while shadows show comic halftone dots!"
      },
      schema: [
        fNum("dotSize", "Comic Dot Size px", 5.5, 2.0, 16, 0.5, "Effects & Polish"),
        fColor("shadowCol", "Ink Shadow Color", "#140D2E"),
        fColor("highCol", "Paper Highlight Color", "#FFF1E6"),
        fNum("origMix", "Original Photo Mix %", 68, 25, 90, 2, "Effects & Polish"),
        fNum("prismSplit", "CMYK Edge Split", 6, 0, 25, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 6, 2: 18, 3: 28, 6: 22 });
          safeAddEffect(ls[i], "ecfx.halftone-duotone", {
            1: vNum("dotSize", 5.5, 2.0, 16),
            2: 32,
            3: 24,
            4: vColRgba("shadowCol", "#140D2E"),
            5: vColRgba("highCol", "#FFF1E6"),
            6: vNum("origMix", 68, 25, 90)
          });
          var pr = vNum("prismSplit", 6, 0, 25);
          if (pr > 0) safeAddEffect(ls[i], "ecfx.rgb-prism", { 1: pr, 4: 35 });
        }
        return "Applied Spider-Verse Halftone Print Grade.";
      }
    },
    {
      id: "cine_cyberpunk_rain",
      name: "Blade Runner 2049 Neon Noir",
      category: "Cinematography",
      kind: "streak",
      role: "Cinema Grade",
      colors: [[0.06, 0.84, 0.96, 1], [1.0, 0.34, 0.14, 1]],
      desc: "Wet night-city neon look: Cyan shadows + Sodium-amber highlights, anamorphic streaks & soft bloom.",
      guide: {
        summary: "Moody neo-noir atmospheric grade built for night streets, headlights, reflections, and rain cinematography.",
        layersInfo: "Stacks ecfx.cine-grade Cyber Split + ecfx.anamorphic-streak + ecfx.film-halation.",
        howToUse: "Customize Shadow Teal/Cyan tint, Highlight Streak tint, Anamorphic Length, and Halation intensity.",
        proTip: "Looks unreal over night cityscape clips, car reflections, and neon window shots!"
      },
      schema: [
        fColor("shadowTint", "Noir Shadow Cyan", "#0891B2"),
        fColor("streakCol", "Anamorphic Streak Color", "#38BDF8"),
        fNum("streakLen", "Lens Streak Length", 58, 10, 120, 2, "Effects & Polish"),
        fNum("halation", "Neon Bloom Halation", 75, 0, 150, 5, "Effects & Polish"),
        fNum("vignette", "Noir Vignette", 42, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 6, 2: 26, 3: 32, 4: vColRgba("shadowTint", "#0891B2"), 6: vNum("vignette", 42, 0, 100) });
          safeAddEffect(ls[i], "ecfx.anamorphic-streak", { 1: 70, 2: vNum("streakLen", 58, 10, 120), 3: 110, 5: vColRgba("streakCol", "#38BDF8") });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 68, 2: 28, 3: 45, 4: vNum("halation", 75, 0, 150), 5: 12 });
        }
        return "Applied Blade Runner 2049 Neon Noir.";
      }
    },
    {
      id: "cine_bw_silver",
      name: "35mm Ilford Monochrome Silver",
      category: "Cinematography",
      kind: "cine",
      role: "Cinema Grade",
      colors: [[0.88, 0.90, 0.94, 1], [0.12, 0.12, 0.14, 1]],
      desc: "Rich Leica M-Monochrom silver halide B&W contrast curve with halation glow & organic grain.",
      guide: {
        summary: "Timeless true black-and-white celluloid emulsion look with creamy highlight halation and crisp micro-contrast.",
        layersInfo: "Applies ec.color.tint (100% B&W silver map) + ecfx.cine-grade Noir contrast + ecfx.film-halation grain.",
        howToUse: "Dial S-Curve Contrast, Film Grain %, Silver Highlight Bloom, and Vignette %.",
        proTip: "Pair with 12fps Stop-Motion or Handheld Camera Rig for classic French New Wave title sequences."
      },
      schema: [
        fNum("contrast", "Silver Contrast", 36, 0, 100, 2, "Effects & Polish"),
        fNum("grain", "35mm Silver Grain", 24, 0, 80, 2, "Effects & Polish"),
        fNum("bloom", "Highlight Halation", 65, 0, 140, 5, "Effects & Polish"),
        fNum("vignette", "Lens Vignette", 38, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          try {
            var tnt = ls[i].effect.addProperty("ec.color.tint");
            tnt.property(1).setValue([0.04, 0.04, 0.05, 1]);
            tnt.property(2).setValue([0.96, 0.95, 0.93, 1]);
            tnt.property(3).setValue(100);
          } catch (ignore) {}
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 4, 2: 20, 3: vNum("contrast", 36, 0, 100), 6: vNum("vignette", 38, 0, 100) });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 72, 2: 22, 3: 10, 4: vNum("bloom", 65, 0, 140), 5: vNum("grain", 24, 0, 80) });
        }
        return "Applied 35mm Ilford Monochrome Silver look.";
      }
    },
    {
      id: "cine_matrix_green",
      name: "The Matrix 1999 Emerald LUT",
      category: "Cinematography",
      kind: "swatch",
      role: "Cinema Grade",
      colors: [[0.06, 0.72, 0.34, 1], [0.02, 0.14, 0.08, 1]],
      desc: "Late-90s phosphor emerald shadow curve + chilly concrete highlights & subtle cathode glow.",
      guide: {
        summary: "Recreates Bill Pope's iconic green-tinted cyberspace grade with deep emerald shadows and bleach-bypass micro-contrast.",
        layersInfo: "Applies ecfx.cine-grade Neon Split tuned to emerald phosphor + ecfx.film-halation highlight scatter.",
        howToUse: "Customize Emerald Shadow tint, Highlight Green tint, Bleach Contrast %, Vignette % & Bloom.",
        proTip: "Pair with Matrix Hacker Terminal Filter or CRT Signal for authentic hacker/cyber sequences!"
      },
      schema: [
        fColor("shadowTint", "Matrix Shadow Tint", "#065F46"),
        fColor("highTint", "Matrix Highlight Tint", "#6EE7B7"),
        fNum("contrast", "Bleach Contrast", 34, 0, 100, 2, "Effects & Polish"),
        fNum("bloom", "CRT Highlight Bloom", 45, 0, 120, 5, "Effects & Polish"),
        fNum("vignette", "Dark Vignette %", 38, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", {
            1: 6,
            2: 28,
            3: vNum("contrast", 34, 0, 100),
            4: vColRgba("shadowTint", "#065F46"),
            5: vColRgba("highTint", "#6EE7B7"),
            6: vNum("vignette", 38, 0, 100)
          });
          var bl = vNum("bloom", 45, 0, 120);
          if (bl > 0) safeAddEffect(ls[i], "ecfx.film-halation", { 1: 66, 2: 24, 3: 15, 4: bl, 5: 12 });
        }
        return "Applied The Matrix 1999 Emerald LUT.";
      }
    },
    {
      id: "cine_wes_pastel",
      name: "Grand Budapest Pastel Grade",
      category: "Cinematography",
      kind: "swatch",
      role: "Cinema Grade",
      colors: [[0.98, 0.72, 0.78, 1], [0.48, 0.84, 0.88, 1]],
      desc: "Dreamy rose-peach highlights paired with pastel cyan-mint shadows + warm storybook halation.",
      guide: {
        summary: "Soft low-contrast storybook film palette balancing blush pinks, warm cream, and pastel aqua shadows.",
        layersInfo: "Applies ecfx.cine-grade Pastel Indie + custom Rose/Aqua split + ecfx.film-halation bloom.",
        howToUse: "Tune Blush Highlight color, Pastel Shadow tint, Contrast, and Storybook Bloom %.",
        proTip: "Works wonderfully on daylight portraits, coffee-shop shots, and symmetrical travel reels!"
      },
      schema: [
        fColor("highTint", "Rose Cream Highlight", "#FDA4AF"),
        fColor("shadowTint", "Pastel Aqua Shadow", "#38BDF8"),
        fNum("contrast", "Storybook Contrast", 14, 0, 60, 2, "Effects & Polish"),
        fNum("bloom", "Warm Halation %", 68, 0, 140, 5, "Effects & Polish"),
        fNum("vignette", "Soft Vignette %", 16, 0, 80, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", {
            1: 5,
            2: 8,
            3: vNum("contrast", 14, 0, 60),
            4: vColRgba("shadowTint", "#38BDF8"),
            5: vColRgba("highTint", "#FDA4AF"),
            6: vNum("vignette", 16, 0, 80)
          });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 72, 2: 24, 3: 65, 4: vNum("bloom", 68, 0, 140), 5: 8 });
        }
        return "Applied Grand Budapest Pastel Grade.";
      }
    },
    {
      id: "cine_dune_amber",
      name: "Dune Arrakis Desert Sand LUT",
      category: "Cinematography",
      kind: "swatch",
      role: "Cinema Grade",
      colors: [[0.92, 0.56, 0.18, 1], [0.24, 0.14, 0.08, 1]],
      desc: "Scorching epic ochre-amber desert monotone LUT + volumetric sun heat haze & atmospheric vignette.",
      guide: {
        summary: "Epic sci-fi desert palette inspired by Dune: desaturated smoky browns paired with blazing sand-amber highlights.",
        layersInfo: "Applies ecfx.cine-grade Ochre Split + ecfx.kolder-glow atmospheric desert sun flare + fine sand grain.",
        howToUse: "Dial Desert Shadow Umber, Sun Ochre Highlight, Sun Haze %, Contrast, and Vignette %.",
        proTip: "Stack with Volumetric God-Ray Light Beams for sweeping desert sunlight over mountain/architecture footage!"
      },
      schema: [
        fColor("shadowTint", "Desert Umber Shadow", "#451A03"),
        fColor("highTint", "Arrakis Sand Amber", "#F59E0B"),
        fNum("contrast", "Epic Contrast", 30, 0, 90, 2, "Effects & Polish"),
        fNum("haze", "Sun Heat Glow %", 55, 0, 120, 5, "Effects & Polish"),
        fNum("vignette", "Edge Vignette %", 40, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var hCol = vColRgba("highTint", "#F59E0B");
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", {
            1: 6,
            2: 34,
            3: vNum("contrast", 30, 0, 90),
            4: vColRgba("shadowTint", "#451A03"),
            5: hCol,
            6: vNum("vignette", 40, 0, 100)
          });
          var hz = vNum("haze", 55, 0, 120);
          if (hz > 0) safeAddEffect(ls[i], "ecfx.kolder-glow", { 1: hz, 2: hz * 0.9, 3: hCol, 5: 32 });
        }
        return "Applied Dune Arrakis Desert Sand LUT.";
      }
    },
    {
      id: "cine_hdr_enhance",
      name: "Pro HDR Detail & Clarity Enhance",
      category: "Cinematography",
      kind: "swatch",
      role: "Enhance Suite",
      colors: [C.accent, C.text],
      desc: "Nupro-style 1-click HDR local micro-contrast, unsharp clarity & shadow recovery via native ecfx.pro-enhance WASM shader.",
      guide: {
        summary: "Adds micro-contrast crispness, highlight protection, and shadow depth cleanly on landscape, architecture, and product B-roll.",
        layersInfo: "Applies native ecfx.pro-enhance.wasm in HDR Punch mode onto selected layer(s).",
        howToUse: "Select clip(s), dial Local Clarity, Lens Sharpen, Vibrance, Shadow Recovery, and Blend Mix %.",
        proTip: "Lower Mix % to 55-70% on human faces to preserve flattering soft skin while keeping clothing/eyes sharp."
      },
      schema: [
        fNum("clarity", "Local Clarity", 65, -40, 140, 5, "Effects & Polish"),
        fNum("sharpen", "Lens Sharpen", 45, 0, 140, 5, "Effects & Polish"),
        fNum("vibrance", "Smart Vibrance", 24, -60, 100, 4, "Effects & Polish"),
        fNum("shadowLift", "Shadow Recovery %", 22, 0, 80, 2, "Effects & Polish"),
        fNum("mix", "Blend Mix %", 100, 0, 100, 5, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.pro-enhance", {
            1: 1,
            2: vNum("clarity", 65, -40, 140),
            3: vNum("sharpen", 45, 0, 140),
            4: vNum("vibrance", 24, -60, 100),
            5: vNum("shadowLift", 22, 0, 80),
            6: vNum("mix", 100, 0, 100)
          });
        }
        return "Applied Pro HDR Detail & Clarity Enhance.";
      }
    },
    {
      id: "cine_lowlight_rescue",
      name: "Low-Light Shadow Rescue + Warm Fill",
      category: "Cinematography",
      kind: "swatch",
      role: "Enhance Suite",
      colors: [C.amber, [0.14, 0.18, 0.28, 1]],
      desc: "Recovers crushed dark shadows without washing out black levels, adds balanced crispness & gentle warm highlight fill.",
      guide: {
        summary: "Rescues underexposed smartphone, concert, or night-street footage with selective non-linear shadow lift.",
        layersInfo: "Applies ecfx.pro-enhance.wasm (Low Light Rescue mode) + optional soft ecfx.film-halation warm bloom.",
        howToUse: "Dial Shadow Lift %, Clarity, Gentle Sharpen, Vibrance, Highlight Warmth, and Mix %.",
        proTip: "Great first step in an effects chain before applying moody LUTs so shadows don't turn muddy!"
      },
      schema: [
        fNum("shadowLift", "Shadow Rescue Lift %", 48, 0, 100, 2, "Effects & Polish"),
        fNum("clarity", "Clean Clarity", 30, -30, 120, 4, "Effects & Polish"),
        fNum("sharpen", "Detail Sharpen", 22, 0, 100, 2, "Effects & Polish"),
        fNum("vibrance", "Shadow Color Lift", 18, -40, 90, 2, "Effects & Polish"),
        fNum("halation", "Warm Practical Fill", 28, 0, 100, 4, "Effects & Polish"),
        fNum("mix", "Blend Mix %", 100, 0, 100, 5, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var hal = vNum("halation", 28, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.pro-enhance", {
            1: 3,
            2: vNum("clarity", 30, -30, 120),
            3: vNum("sharpen", 22, 0, 100),
            4: vNum("vibrance", 18, -40, 90),
            5: vNum("shadowLift", 48, 0, 100),
            6: vNum("mix", 100, 0, 100)
          });
          if (hal > 0) safeAddEffect(ls[i], "ecfx.film-halation", { 1: 72, 2: 24, 3: 48, 4: hal, 5: 8 });
        }
        return "Applied Low-Light Shadow Rescue.";
      }
    },
    {
      id: "cine_vibrant_daylight",
      name: "Vibrant Creator Daylight Pop",
      category: "Cinematography",
      kind: "swatch",
      role: "Enhance Suite",
      colors: [C.mint, C.amber],
      desc: "Rich travel & vlog daylight pop boosting desaturated colors while keeping skin hues protected + crispy micro-clarity.",
      guide: {
        summary: "Gives flat log/daylight clips crisp YouTube travel-vlog punch using selective vibrance instead of crude clipping saturation.",
        layersInfo: "Applies ecfx.pro-enhance.wasm in Vibrant Pop mode with balanced micro-clarity and lens sharpness.",
        howToUse: "Dial Smart Vibrance %, Local Clarity, Sharpen, Shadow Fill %, and Mix %.",
        proTip: "Mix at 75-90% over sunny travel shots to get rich emerald greens and deep azure skies without clipping clouds."
      },
      schema: [
        fNum("vibrance", "Smart Vibrance", 52, -40, 100, 4, "Effects & Polish"),
        fNum("clarity", "Daylight Clarity", 38, -20, 120, 4, "Effects & Polish"),
        fNum("sharpen", "Crisp Sharpen", 32, 0, 120, 4, "Effects & Polish"),
        fNum("shadowLift", "Open Shadows %", 14, 0, 70, 2, "Effects & Polish"),
        fNum("mix", "Blend Mix %", 100, 0, 100, 5, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.pro-enhance", {
            1: 2,
            2: vNum("clarity", 38, -20, 120),
            3: vNum("sharpen", 32, 0, 120),
            4: vNum("vibrance", 52, -40, 100),
            5: vNum("shadowLift", 14, 0, 70),
            6: vNum("mix", 100, 0, 100)
          });
        }
        return "Applied Vibrant Creator Daylight Pop.";
      }
    },
    {
      id: "cine_natural_film",
      name: "Crisp Commercial Natural Sharpen",
      category: "Cinematography",
      kind: "swatch",
      role: "Enhance Suite",
      colors: [C.text, C.accent],
      desc: "Clean 4K commercial optical sharpen + gentle film micro-grain without artificial oversaturation.",
      guide: {
        summary: "Refines soft webcam, screen-recorded, or compressed stock footage into crisp commercial broadcast sharpness.",
        layersInfo: "Applies ecfx.pro-enhance.wasm (Crisp Sharpen mode) + optional fine ecfx.film-halation grain.",
        howToUse: "Adjust Optical Sharpen, Clarity, Natural Vibrance, Fine Grain, and Mix %.",
        proTip: "Essential before rendering 9:16 portrait reels so Instagram/YouTube compression retains fine eyelashes and texture."
      },
      schema: [
        fNum("sharpen", "Optical Sharpen", 68, 0, 150, 5, "Effects & Polish"),
        fNum("clarity", "Micro Contrast", 28, -20, 110, 4, "Effects & Polish"),
        fNum("vibrance", "Natural Color Lift", 10, -40, 80, 2, "Effects & Polish"),
        fNum("filmGrain", "Subtle 35mm Grain", 10, 0, 45, 2, "Effects & Polish"),
        fNum("mix", "Blend Mix %", 100, 0, 100, 5, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var gr = vNum("filmGrain", 10, 0, 45);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.pro-enhance", {
            1: 4,
            2: vNum("clarity", 28, -20, 110),
            3: vNum("sharpen", 68, 0, 150),
            4: vNum("vibrance", 10, -40, 80),
            5: 8,
            6: vNum("mix", 100, 0, 100)
          });
          if (gr > 0) safeAddEffect(ls[i], "ecfx.film-halation", { 1: 88, 2: 18, 3: 15, 4: 18, 5: gr });
        }
        return "Applied Crisp Commercial Natural Sharpen.";
      }
    },
    {
      id: "cine_match_light_warmth",
      name: "Studio Key-Light & Color Matcher",
      category: "Cinematography",
      kind: "swatch",
      role: "Match Light",
      colors: [[0.99, 0.72, 0.45, 1], [0.22, 0.72, 0.98, 1]],
      desc: "Matches foreground cutouts to surrounding scene ambient lighting using directional spill light-wrap + tone balance.",
      guide: {
        summary: "Fixes pasted-on green-screen or roto subjects by blending ambient directional key-light spill and shadow gamma.",
        layersInfo: "Combines ecfx.pro-enhance (Natural Balance) for gamma/shadow match + directional ecfx.kolder-glow ambient light wrap.",
        howToUse: "Eyedrop your Scene Key Light Color, aim Light Direction deg toward the bright window/lamp, and dial Spill %.",
        proTip: "Apply right on top of Turbo AI Matte or Easy Rotoscope cutouts so edges glow naturally with your background!"
      },
      schema: [
        fColor("keyLightCol", "Scene Key Light Color", "#FDBA74"),
        fNum("lightAngle", "Light Direction deg", 38, 0, 360, 5, "Effects & Polish"),
        fNum("leakAmt", "Light Wrap Spill %", 36, 0, 120, 4, "Effects & Polish"),
        fNum("clarity", "Micro Clarity", 34, -20, 120, 4, "Effects & Polish"),
        fNum("shadowLift", "Shadow Match Lift %", 22, 0, 80, 2, "Effects & Polish"),
        fNum("mix", "Blend Mix %", 100, 0, 100, 5, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var kCol = vColRgba("keyLightCol", "#FDBA74");
        var ang = vNum("lightAngle", 38, 0, 360);
        var leak = vNum("leakAmt", 36, 0, 120);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.pro-enhance", {
            1: 0,
            2: vNum("clarity", 34, -20, 120),
            3: 24,
            4: 14,
            5: vNum("shadowLift", 22, 0, 80),
            6: vNum("mix", 100, 0, 100)
          });
          if (leak > 0) safeAddEffect(ls[i], "ecfx.kolder-glow", { 1: leak, 2: leak * 0.75, 3: kCol, 5: ang });
        }
        return "Applied Studio Key-Light & Color Matcher.";
      }
    },
    {
      id: "cine_looks_mojo_studio",
      name: "Looks Mojo Film & Skin Studio",
      category: "Cinematography",
      kind: "swatch",
      role: "Magic Bullet Looks",
      colors: [C.amber, C.accent],
      desc: "Magic Bullet Looks & Mojo inspired teal-shadow split grade + protected golden skin warmth + subtle 35mm optical halation.",
      guide: {
        summary: "Combines skin-protective warmth (Cosmo/Mojo) with rich teal shadows and cinema highlight halation in 1 click.",
        layersInfo: "Stacks ecfx.cosmo-beauty skin tone protector + ecfx.cine-grade Mojo Teal/Amber split + ecfx.film-halation.",
        howToUse: "Dial Skin Warmth, Shadow Contrast, Mojo Teal/Gold Balance, Highlight Halation % & Mix %.",
        proTip: "Great all-around YouTube & interview studio grade keeping skin natural even under heavy Teal & Orange shadows!"
      },
      schema: [
        fNum("skinWarmth", "Skin Mojo Warmth", 32, -20, 80, 2, "Effects & Polish"),
        fNum("contrast", "Cinema Contrast", 24, 0, 80, 2, "Effects & Polish"),
        fNum("halation", "35mm Highlight Halation %", 48, 0, 120, 4, "Effects & Polish"),
        fColor("shadowTint", "Mojo Shadow Teal", "#0F4C5C"),
        fColor("highTint", "Mojo Skin Amber", "#F59E0B"),
        fNum("vignette", "Lens Vignette %", 26, 0, 85, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cosmo-beauty", { 1: 28, 2: vNum("skinWarmth", 32, -20, 80), 3: 78, 4: 22, 5: 75, 6: 90 });
          safeAddEffect(ls[i], "ecfx.cine-grade", {
            1: 3,
            2: 18,
            3: vNum("contrast", 24, 0, 80),
            4: vColRgba("shadowTint", "#0F4C5C"),
            5: vColRgba("highTint", "#F59E0B"),
            6: vNum("vignette", 26, 0, 85)
          });
          var hal = vNum("halation", 48, 0, 120);
          if (hal > 0) safeAddEffect(ls[i], "ecfx.film-halation", { 1: 72, 2: 26, 3: 55, 4: hal, 5: 10 });
        }
        return "Applied Looks Mojo Film & Skin Studio grade.";
      }
    },
    {
      id: "cine_looks_blockbuster",
      name: "Looks Blockbuster Optical Diffusion & Glint",
      category: "Cinematography",
      kind: "swatch",
      role: "Magic Bullet Looks",
      colors: [C.pink, C.accent],
      desc: "Multi-stage theatrical Look pipeline stacking Pro HDR Clarity, golden diffusion glow, subtle 4-point cinema glint & lens vignette.",
      guide: {
        summary: "Builds a complete theatrical Magic Bullet Looks optical post-chain without slow third-party suites.",
        layersInfo: "Stacks ecfx.pro-enhance HDR Punch + ecfx.kolder-glow Spot Mist Diffusion + ecfx.sapphire-glint 4-point cinema star + Vignette.",
        howToUse: "Dial Micro Clarity, Optical Diffusion Mist %, Specular Glint %, Edge Vignette % & Accent Glow Color.",
        proTip: "Put above a 2.35:1 Cinema Matte utility layer for instant big-screen blockbuster trailer finish!"
      },
      schema: [
        fNum("clarity", "Optical Clarity", 46, -20, 120, 4, "Effects & Polish"),
        fNum("mistGlow", "Lens Mist Diffusion %", 38, 0, 100, 4, "Effects & Polish"),
        fNum("glintBoost", "Highlight Star Glint %", 65, 0, 200, 5, "Effects & Polish"),
        fColor("flareCol", "Specular Diffusion Color", "#BAE6FD"),
        fNum("vignette", "Anamorphic Vignette %", 36, 0, 90, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var cl = vNum("clarity", 46, -20, 120);
        var mist = vNum("mistGlow", 38, 0, 100);
        var gb = vNum("glintBoost", 65, 0, 200);
        var fc = vColRgba("flareCol", "#BAE6FD");
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.pro-enhance", { 1: 1, 2: cl, 3: 32, 4: 24, 5: 16, 6: 90 });
          if (mist > 0) safeAddEffect(ls[i], "ecfx.kolder-glow", { 1: mist, 2: mist * 1.1, 3: fc, 5: 42 });
          if (gb > 0) safeAddEffect(ls[i], "ecfx.sapphire-glint", { 1: 0, 2: 82, 3: 18, 4: gb, 5: fc, 6: 22 });
          try { ls[i].effect.addProperty("ec.color.vignette").property(1).setValue(vNum("vignette", 36, 0, 90)); } catch (ignore) {}
        }
        return "Applied Looks Blockbuster Optical Diffusion & Glint.";
      }
    },
    {
      id: "cine_deep_glow",
      name: "Deep HDR Optical Glow",
      category: "Cinematography",
      kind: "swatch",
      role: "Optical HDR Glow",
      colors: [C.accent, C.amber],
      desc: "Multi-octave inverse-square optical HDR glow pyramid with filmic Reinhard highlight rolloff and chroma spread.",
      guide: {
        summary: "Generates multi-scale natural optical light bloom free of harsh boxy clipping using 4-octave inverse-square falloff.",
        layersInfo: "Applies compiled ecfx.deep-glow WASM shader directly on selected clip(s) or title layers.",
        howToUse: "Dial Highlight Threshold, Glow Radius, Exposure & Falloff Curve; increase Chroma Spread for prism fringe color.",
        proTip: "Switch Unmult Toggle to 'Glow Only' on an Adjustment/Duplicate layer set to Screen blend for decoupled glow compositing."
      },
      schema: [
        fNum("threshold", "Highlight Threshold %", 62, 0, 100, 1, "Effects & Polish"),
        fNum("radius", "Glow Radius", 44, 2, 200, 2, "Effects & Polish"),
        fNum("exposure", "Exposure %", 135, 0, 400, 5, "Effects & Polish"),
        fNum("chroma", "Chroma Spread %", 28, 0, 100, 1, "Advanced Tuning"),
        fNum("falloff", "Falloff Curve %", 60, 10, 100, 1, "Advanced Tuning"),
        fNum("aspect", "Aspect Ratio %", 100, 30, 200, 2, "Advanced Tuning"),
        fSel("unmult", "Unmult Toggle", "Composite Over Source", ["Composite Over Source", "Glow Only (Unmult Alpha)"], "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Composite Over Source", "Glow Only (Unmult Alpha)"];
        var p = {
          1: vNum("threshold", 62, 0, 100),
          2: vNum("radius", 44, 2, 200),
          3: vNum("exposure", 135, 0, 400),
          4: vNum("falloff", 60, 10, 100),
          5: vNum("chroma", 28, 0, 100),
          6: vNum("aspect", 100, 30, 200),
          7: vSelIndex("unmult", opts, 0),
          8: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.deep-glow", p);
        return "Applied Deep HDR Optical Glow.";
      }
    },
    {
      id: "cine_lens_bokeh",
      name: "Cinema Lens Bokeh & Tilt-Shift",
      category: "Cinematography",
      kind: "swatch",
      role: "Optical Lens Blur",
      colors: [C.mint, C.amber],
      desc: "Iris-shaped 6/8-blade polygonal bokeh disc blur with specular highlight boost and vertical tilt-shift focal plane.",
      guide: {
        summary: "Produces true camera-iris polygonal bokeh highlights with miniature tilt-shift vertical depth focus.",
        layersInfo: "Applies compiled ecfx.lens-bokeh WASM shader directly on selected footage or background layers.",
        howToUse: "Dial Blur Radius, choose Iris Blade Count, and place Tilt-Shift Focus Y % on your sharp subject band.",
        proTip: "Dial Highlight Boost to 140% on night city scenes or bokeh lights to pop hexagonal reflections."
      },
      schema: [
        fNum("radius", "Blur Radius px", 14, 0, 48, 0.5, "Effects & Polish"),
        fSel("blades", "Blade Count", "6-Blade Hexagon", ["Circular Smooth", "6-Blade Hexagon", "8-Blade Octagon"], "Effects & Polish"),
        fNum("focusY", "Tilt-Shift Focus Y %", 50, 0, 100, 1, "Effects & Polish"),
        fNum("boost", "Highlight Boost %", 110, 0, 250, 5, "Advanced Tuning"),
        fNum("threshold", "Highlight Threshold %", 72, 15, 98, 1, "Advanced Tuning"),
        fNum("rotation", "Blade Rotation deg", 15, -180, 180, 5, "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Circular Smooth", "6-Blade Hexagon", "8-Blade Octagon"];
        var p = {
          1: vNum("radius", 14, 0, 48),
          2: vSelIndex("blades", opts, 1),
          3: vNum("rotation", 15, -180, 180),
          4: vNum("boost", 110, 0, 250),
          5: vNum("threshold", 72, 15, 98),
          6: vNum("focusY", 50, 0, 100),
          7: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.lens-bokeh", p);
        return "Applied Cinema Lens Bokeh & Tilt-Shift.";
      }
    },
    {
      id: "cine_film_damage_16mm",
      name: "16mm Archival Dust & Gate Weave",
      category: "Cinematography",
      kind: "swatch",
      role: "Archival Film Print",
      colors: [[0.82, 0.64, 0.42, 1], [0.14, 0.12, 0.11, 1]],
      desc: "Deterministic frame-seeded vertical emulsion scratches, organic dust hairs, exposure flicker, gate weave & vignette.",
      guide: {
        summary: "Adds tactile 16mm projected film print imperfections with zero external stock overlays needed.",
        layersInfo: "Applies compiled ecfx.film-damage-16mm WASM shader directly on selected clip(s).",
        howToUse: "Set Scratch Density, Dust & Hair Amount, Gate Weave px, and Random Seed to match vintage documentary texture.",
        proTip: "Stack right after '35mm Film Halation' or 'Retro VHS/Kodak' for a tactile archival print reel aesthetic."
      },
      schema: [
        fNum("scratches", "Scratch Density %", 48, 0, 100, 2, "Effects & Polish"),
        fNum("dust", "Dust & Hair Amount %", 44, 0, 100, 2, "Effects & Polish"),
        fNum("weave", "Gate Weave px", 2.4, 0, 15, 0.2, "Effects & Polish"),
        fNum("flicker", "Exposure Flicker %", 22, 0, 100, 2, "Advanced Tuning"),
        fNum("vignette", "Gate Vignette %", 42, 0, 100, 2, "Advanced Tuning"),
        fNum("seed", "Random Seed", 19, 1, 999, 1, "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("scratches", 48, 0, 100),
          2: vNum("dust", 44, 0, 100),
          3: vNum("flicker", 22, 0, 100),
          4: vNum("weave", 2.4, 0, 15),
          5: vNum("vignette", 42, 0, 100),
          6: vNum("seed", 19, 1, 999),
          7: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.film-damage-16mm", p);
        return "Applied 16mm Archival Dust & Gate Weave.";
      }
    },
    {
      id: "cine_gradient_map",
      name: "Filmic Multi-Stop Gradient Map",
      category: "Cinematography",
      kind: "swatch",
      role: "Colorama Grade",
      colors: [C.pink, C.amber],
      desc: "Luminance-driven 4-stop Colorama palette mapper with curated presets, cyclic phase shift & natural skin-hue protection.",
      guide: {
        summary: "Maps image brightness across 4 custom color stops (Shadow -> Mid -> High -> Peak) while keeping human skin tones natural.",
        layersInfo: "Applies compiled ecfx.gradient-map WASM shader directly on selected clip(s).",
        howToUse: "Choose a Palette Preset or switch to 'Custom 4-Stop' and edit Shadow/Mid/High/Peak stops, Phase Cycle, and Skin Protect %.",
        proTip: "Keyframing Phase Cycle over 2 seconds produces iconic Colorama psychedelic music-video hue washes."
      },
      schema: [
        fSel("palette", "Palette Preset", "Cyber Neon Duotone", ["Custom 4-Stop", "Cyber Neon Duotone", "Vintage Chrome Split", "Thermal Infrared", "Obsidian Gold"], "Effects & Polish"),
        fNum("skinProtect", "Skin Protect %", 28, 0, 100, 2, "Effects & Polish"),
        fNum("mix", "Mix %", 85, 0, 100, 2, "Effects & Polish"),
        fColor("shadowCol", "Custom Shadow Color", "#0A0F29"),
        fColor("midCol", "Custom Midtone Color", "#942480"),
        fColor("highCol", "Custom Highlight Color", "#F5702E"),
        fColor("peakCol", "Custom Peak Color", "#FFF5D6"),
        fNum("phase", "Phase Cycle %", 0, -100, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Custom 4-Stop", "Cyber Neon Duotone", "Vintage Chrome Split", "Thermal Infrared", "Obsidian Gold"];
        var p = {
          1: vSelIndex("palette", opts, 1),
          2: vColRgba("shadowCol", "#0A0F29"),
          3: vColRgba("midCol", "#942480"),
          4: vColRgba("highCol", "#F5702E"),
          5: vColRgba("peakCol", "#FFF5D6"),
          6: vNum("phase", 0, -100, 100),
          7: vNum("skinProtect", 28, 0, 100),
          8: vNum("mix", 85, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.gradient-map", p);
        return "Applied Filmic Multi-Stop Gradient Map.";
      }
    },
    {
      id: "cine_lut_3d_film_print",
      name: "Pro 3D Film LUT Print (Tetrahedral Rec.709)",
      category: "Cinematography",
      kind: "cine",
      role: "3D Film LUT",
      colors: [[0.85, 0.56, 0.32, 1], [0.14, 0.28, 0.34, 1]],
      desc: "Smooth 17x17x17 tetrahedral 3D LUT print film emulation (Kodak 2383, CineStill 800T, Portra 400, Kodachrome 64, Eterna 250D) with skin protection.",
      guide: {
        summary: "Applies true tetrahedral 3D LUT film color science with zero shadow/sky banding and automatic natural skin-tone protection.",
        layersInfo: "Applies compiled ecfx.lut-3d-pro WASM engine cleanly onto selected footage layer(s).",
        howToUse: "Choose a Film Stock LUT preset, dial Intensity %, Contrast Pivot, Shadow Density & Skin Protect %.",
        proTip: "Check the Live Video Scopes drawer in the browser right after previewing to inspect shadow toe and skin I-line alignment."
      },
      schema: [
        fHint(fSel("stock", "Film Stock LUT", "Kodak 2383 Rec709", ["Kodak 2383 Rec709", "CineStill 800T Night", "Portra 400 Natural", "Kodachrome 64 Vintage", "Fuji Eterna 250D", "35mm Matte Fade", "Noir Silver Print"], "Effects & Polish"), true, "Select a calibrated Rec.709 motion picture film stock."),
        fHint(fNum("intensity", "LUT Strength %", 100, 0, 150, 2, "Effects & Polish"), true, "Controls how strongly the film stock curve shapes your clip."),
        fHint(fNum("pivot", "Contrast Pivot", 45, 20, 80, 1, "Effects & Polish"), true, "Sets the midtone exposure pivot point before curve compression."),
        fHint(fNum("skinProtect", "Skin Protect %", 55, 0, 100, 2, "Effects & Polish"), true, "Keeps human skin tones natural instead of oversaturating or shifting cyan/green."),
        fHint(fNum("mix", "Mix %", 100, 0, 100, 2, "Effects & Polish"), true, "Blends final graded frame with original clip."),
        fHint(fNum("shDensity", "Shadow Density", 35, 0, 100, 2, "Advanced Tuning"), false, "Deepens rich shadow pigment density without crushing blacks."),
        fHint(fNum("hlSoftness", "Highlight Softness", 40, 0, 100, 2, "Advanced Tuning"), false, "Gently rolls down peak highlight ceiling for film latitude.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Kodak 2383 Rec709", "CineStill 800T Night", "Portra 400 Natural", "Kodachrome 64 Vintage", "Fuji Eterna 250D", "35mm Matte Fade", "Noir Silver Print"];
        var p = {
          1: vSelIndex("stock", opts, 0),
          2: vNum("intensity", 100, 0, 150),
          3: vNum("pivot", 45, 20, 80),
          4: vNum("shDensity", 35, 0, 100),
          5: vNum("hlSoftness", 40, 0, 100),
          6: vNum("skinProtect", 55, 0, 100),
          7: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.lut-3d-pro", p);
        return "Applied Pro 3D Film LUT Print.";
      }
    },
    {
      id: "cine_color_wheels_master",
      name: "Pro 3-Way Color Wheels & Lab Printer Lights",
      category: "Cinematography",
      kind: "swatch",
      role: "ASC-CDL Grade",
      colors: [[0.24, 0.62, 0.78, 1], [0.95, 0.68, 0.36, 1]],
      desc: "Full Lift/Gamma/Gain color wheels, photographic EV exposure stops, Kelvin Temp/Tint, & photochemical lab R/G/B printer points.",
      guide: {
        summary: "Cinema-standard 3-way grading suite matching DaVinci Resolve / CDL lift-gamma-gain controls and photochemical lab printer lights.",
        layersInfo: "Applies compiled ecfx.color-wheels-pro WASM engine cleanly onto selected footage.",
        howToUse: "Set Exposure EV, Temp & Tint first, then tint Lift (shadows), Gamma (mids), and Gain (highlights) from neutral mid-gray #808080.",
        proTip: "Leave Lift/Gamma/Gain at neutral gray (#808080) and use Temp +/-25 for fast studio scene white-balance correction."
      },
      schema: [
        fHint(fNum("exposure", "Exposure EV", 0.15, -4, 4, 0.05, "Effects & Polish"), true, "Photographic f-stop brightness gain (EV stops)."),
        fHint(fNum("temp", "Color Temp", 12, -100, 100, 2, "Effects & Polish"), true, "Shifts scene warmer amber (+) or cooler tungsten blue (-)."),
        fHint(fNum("tint", "Green / Magenta Tint", 0, -100, 100, 2, "Effects & Polish"), true, "Balances green/magenta camera color cast."),
        fHint(fColor("liftCol", "Lift Wheel (Shadows)", "#76828A"), true, "Shifts shadow tint away from neutral mid-gray #808080."),
        fHint(fColor("gainCol", "Gain Wheel (Highlights)", "#8A8278"), true, "Shifts highlight tint away from neutral mid-gray #808080."),
        fHint(fColor("gammaCol", "Gamma Wheel (Midtones)", "#808080"), false, "Midtone power tint centered around neutral #808080."),
        fHint(fNum("printerR", "Printer Red Points", 0, -12, 12, 0.5, "Advanced Tuning"), false, "Photochemical lab red density offset points."),
        fHint(fNum("printerG", "Printer Green Points", 0, -12, 12, 0.5, "Advanced Tuning"), false, "Photochemical lab green density offset points."),
        fHint(fNum("printerB", "Printer Blue Points", 0, -12, 12, 0.5, "Advanced Tuning"), false, "Photochemical lab blue density offset points."),
        fHint(fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning"), false, "Overall blend strength.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("exposure", 0.15, -4, 4),
          2: vNum("temp", 12, -100, 100),
          3: vNum("tint", 0, -100, 100),
          4: vColRgba("liftCol", "#76828A"),
          5: vColRgba("gammaCol", "#808080"),
          6: vColRgba("gainCol", "#8A8278"),
          7: vNum("printerR", 0, -12, 12),
          8: vNum("printerG", 0, -12, 12),
          9: vNum("printerB", 0, -12, 12),
          10: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.color-wheels-pro", p);
        return "Applied Pro 3-Way Color Wheels & Lab Printer Lights.";
      }
    },
    {
      id: "cine_filmic_agx_density",
      name: "AgX Filmic Roll-Off & Subtractive Color Density",
      category: "Cinematography",
      kind: "cine",
      role: "AgX Density",
      colors: [[0.92, 0.65, 0.34, 1], [0.12, 0.14, 0.18, 1]],
      desc: "Organically compresses clipped highlights into smooth film shoulders while deepening pigment colors via photochemical subtractive density.",
      guide: {
        summary: "Fixes harsh digital video clipping & flat pastel skin using Blender-style AgX inset matrix compression + subtractive density.",
        layersInfo: "Applies compiled ecfx.filmic-density WASM shader cleanly onto selected footage.",
        howToUse: "Dial Filmic Roll-Off % for creamy highlights, Subtractive Density % for rich movie pigments, and Skin Tone Lock %.",
        proTip: "Raise Subtractive Density to 65-80% to get lush cinematic colors without digital RGB neon clipping."
      },
      schema: [
        fHint(fNum("rolloff", "Highlight Roll-Off %", 68, 0, 100, 2, "Effects & Polish"), true, "Smoothness of bright highlight shoulder compression."),
        fHint(fNum("density", "Subtractive Density %", 48, 0, 100, 2, "Effects & Polish"), true, "Deepens rich color saturation naturally like dye-based film."),
        fHint(fNum("midPop", "Midtone Contrast", 18, -50, 100, 2, "Effects & Polish"), true, "Sculpts midtone separation without crushing shadows."),
        fHint(fNum("skinLock", "Skin Tone Lock %", 60, 0, 100, 2, "Effects & Polish"), true, "Prevents over-dense reddish buildup on faces."),
        fHint(fNum("mix", "Mix %", 100, 0, 100, 2, "Effects & Polish"), true, "Final blend percentage."),
        fHint(fNum("blackPt", "Black Point", 2, -20, 25, 0.5, "Advanced Tuning"), false, "Sets toe black floor before roll-off."),
        fHint(fNum("whiteShoulder", "White Shoulder", 98, 60, 115, 1, "Advanced Tuning"), false, "Ceiling level for compressed highlights.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("rolloff", 68, 0, 100),
          2: vNum("density", 48, 0, 100),
          3: vNum("blackPt", 2, -20, 25),
          4: vNum("whiteShoulder", 98, 60, 115),
          5: vNum("midPop", 18, -50, 100),
          6: vNum("skinLock", 60, 0, 100),
          7: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.filmic-density", p);
        return "Applied AgX Filmic Roll-Off & Subtractive Density.";
      }
    },
    {
      id: "cine_hsl_6vector_grade",
      name: "6-Vector Cinema HSL Qualifier & Skin Lock",
      category: "Cinematography",
      kind: "swatch",
      role: "HSL Qualifier",
      colors: [[0.18, 0.72, 0.78, 1], [0.92, 0.58, 0.42, 1]],
      desc: "Target and sculpt individual Hue/Saturation/Luma vectors (Red/Skin, Yellow, Green, Cyan, Blue, Magenta) with smooth cosine falloff.",
      guide: {
        summary: "Re-colors skies, foliage, teal shadows, or neon highlights cleanly without masks or noisy chromatic edges.",
        layersInfo: "Applies compiled ecfx.hsl-curves WASM shader directly on selected footage.",
        howToUse: "Pick your Target Vector (e.g. Cyan/Teal or Blue/Sky), adjust Hue Shift, Saturation % & Luma %, and keep Skin Lock ON.",
        proTip: "Leave 'Protect Skin Hues' active when pushing Cyan/Blue or Green vectors so faces never turn sickly or gray."
      },
      schema: [
        fHint(fSel("vector", "Target Color Range", "Cyan / Teal (185 deg)", ["Red / Skin (12 deg)", "Yellow / Gold (52 deg)", "Green / Foliage (125 deg)", "Cyan / Teal (185 deg)", "Blue / Sky (228 deg)", "Magenta (305 deg)"], "Effects & Polish"), true, "Which perceptual hue range to isolate and adjust."),
        fHint(fNum("hueShift", "Hue Shift deg", -8, -90, 90, 1, "Effects & Polish"), true, "Rotates selected color band toward neighbor hues."),
        fHint(fNum("satAdj", "Saturation Adjust %", 24, -100, 100, 2, "Effects & Polish"), true, "Boosts or mutes saturation exclusively within chosen hue range."),
        fHint(fNum("lumaAdj", "Brightness Adjust %", -6, -50, 50, 1, "Effects & Polish"), true, "Darkens skies/teals deeply or brightens foliage highlights."),
        fHint(fSel("skinLock", "Protect Skin Tones", "Protect Skin Hues", ["Protect Skin Hues", "Affect All Hues"], "Effects & Polish"), true, "Safely shields skin tones from unintentional color shifts."),
        fHint(fNum("falloff", "Range Softness", 52, 10, 100, 2, "Advanced Tuning"), false, "Width & smoothness of cosine hue selection falloff."),
        fHint(fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning"), false, "Blends adjusted color vector back onto original clip.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var vecs = ["Red / Skin (12 deg)", "Yellow / Gold (52 deg)", "Green / Foliage (125 deg)", "Cyan / Teal (185 deg)", "Blue / Sky (228 deg)", "Magenta (305 deg)"];
        var locks = ["Protect Skin Hues", "Affect All Hues"];
        var p = {
          1: vSelIndex("vector", vecs, 3),
          2: vNum("hueShift", -8, -90, 90),
          3: vNum("satAdj", 24, -100, 100),
          4: vNum("lumaAdj", -6, -50, 50),
          5: vNum("falloff", 52, 10, 100),
          6: vSelIndex("skinLock", locks, 0),
          7: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.hsl-curves", p);
        return "Applied 6-Vector Cinema HSL Qualifier.";
      }
    },
    {
      id: "cine_dirty_lens_optical",
      name: "Anamorphic Dirty Lens Dust & Rain Flare",
      category: "Cinematography",
      kind: "cine",
      role: "Optical Imperfection",
      colors: [C.amber, [0.10, 0.14, 0.22, 1]],
      desc: "Physically highlight-modulated optical lens dust, rain droplets, and vintage prism scratches that flare ONLY under bright scene lights.",
      guide: {
        summary: "Adds natural optical camera lens imperfections triggered exclusively by bright highlights in your shot.",
        layersInfo: "Applies compiled ecfx.dirty-lens WASM optical flare shader cleanly over selected footage.",
        howToUse: "Choose Dust, Rain Drops, or Vintage Scratches, tune Highlight Threshold & Flare Sensitivity %.",
        proTip: "Raise Highlight Threshold to 65-75% so lens imperfections stay invisible in shadows and burst softly on headlights or streetlights."
      },
      schema: [
        fHint(fSel("preset", "Lens Grit Type", "Dust", ["Dust", "Rain Drops", "Vintage Scratches"], "Effects & Polish"), true, "Switch between bokeh dust specs, lens droplets, or fine hairline scratches."),
        fHint(fNum("threshold", "Highlight Threshold %", 56, 0, 100, 2, "Effects & Polish"), true, "Brightness level required in your shot to light up lens specks."),
        fHint(fNum("sensitivity", "Flare Sensitivity %", 110, 0, 200, 5, "Effects & Polish"), true, "Brightness of the dust/droplet bloom when illuminated."),
        fHint(fNum("warmth", "Warmth Tint %", 52, 0, 100, 2, "Effects & Polish"), true, "Shifts lens flare tint from cool neutral toward warm amber."),
        fHint(fNum("mix", "Mix %", 100, 0, 100, 2, "Effects & Polish"), true, "Final blend percentage."),
        fHint(fNum("patScale", "Pattern Scale %", 100, 20, 200, 5, "Advanced Tuning"), false, "Resizes individual dust particles or rain droplets on lens.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Dust", "Rain Drops", "Vintage Scratches"];
        var p = {
          1: vSelIndex("preset", opts, 0),
          2: vNum("threshold", 56, 0, 100),
          3: vNum("sensitivity", 110, 0, 200),
          4: vNum("patScale", 100, 20, 200),
          5: vNum("warmth", 52, 0, 100),
          6: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.dirty-lens", p);
        return "Applied Anamorphic Dirty Lens Optical Flare.";
      }
    },
    {
      id: "cine_cinestill_800t_night",
      name: "CineStill 800T Tungsten Night Pipeline",
      category: "Cinematography",
      kind: "cine",
      role: "Full Film Stack",
      colors: [[0.14, 0.56, 0.85, 1], [0.96, 0.36, 0.16, 1]],
      desc: "Complete tungsten night film stack: CineStill 800T tetrahedral LUT + authentic red-orange halation + highlight-reactive lens dust.",
      guide: {
        summary: "Turns digital night/street footage into iconic CineStill 800T 35mm cinema film with signature red highlight halation.",
        layersInfo: "Stacks ecfx.lut-3d-pro (CineStill 800T) + ecfx.film-halation + ecfx.dirty-lens cleanly on selected clip(s).",
        howToUse: "Dial LUT Strength %, Halation Warmth/Glow & Optical Lens Dust % in Simple mode.",
        proTip: "Looks extraordinary on Neon Tokyo, city night B-roll, headlights, and neon diner signs."
      },
      schema: [
        fHint(fNum("intensity", "800T LUT Strength %", 100, 0, 150, 2, "Effects & Polish"), true, "Overall CineStill 800T tungsten grade intensity."),
        fHint(fNum("halGlow", "Red Halation Glow %", 115, 0, 200, 5, "Effects & Polish"), true, "Signature 800T remjet-removed red-orange bloom around bright lights."),
        fHint(fNum("halRad", "Halation Radius px", 26, 2, 120, 2, "Effects & Polish"), true, "Spread radius of red highlight glow."),
        fHint(fNum("lensDust", "Night Lens Dust %", 85, 0, 180, 5, "Effects & Polish"), true, "Subtle optical lens dust flaring over streetlights."),
        fHint(fNum("skinProtect", "Skin Protect %", 50, 0, 100, 2, "Effects & Polish"), true, "Preserves warm natural skin tones under cool tungsten light."),
        fHint(fNum("grain", "35mm Grain", 8, 0, 40, 1, "Advanced Tuning"), false, "Fine tungsten night film emulsion grain.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var lutAmt = vNum("intensity", 100, 0, 150);
        var halGlow = vNum("halGlow", 115, 0, 200);
        var halRad = vNum("halRad", 26, 2, 120);
        var dust = vNum("lensDust", 85, 0, 180);
        var skin = vNum("skinProtect", 50, 0, 100);
        var gr = vNum("grain", 8, 0, 40);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.lut-3d-pro", { 1: 1, 2: lutAmt, 3: 44, 4: 40, 5: 45, 6: skin, 7: 100 });
          if (halGlow > 1) safeAddEffect(ls[i], "ecfx.film-halation", { 1: 66, 2: halRad, 3: 88, 4: halGlow, 5: gr, 6: 100 });
          if (dust > 1) safeAddEffect(ls[i], "ecfx.dirty-lens", { 1: 0, 2: 60, 3: dust, 4: 100, 5: 42, 6: 90 });
        }
        return "Applied CineStill 800T Tungsten Night Pipeline.";
      }
    },
    {
      id: "cine_portra_400_editorial",
      name: "Kodak Portra 400 Editorial Warmth",
      category: "Cinematography",
      kind: "cine",
      role: "Editorial Film Stack",
      colors: [[0.92, 0.78, 0.62, 1], [0.24, 0.22, 0.20, 1]],
      desc: "Authentic sunlit Portra 400 portrait pipeline: creamy Portra LUT + AgX filmic shoulder + warm halation sheen & subtle organic grain.",
      guide: {
        summary: "Soft, natural editorial warmth designed for portraits, daylight travel vlogs, and magazine interviews without harsh digital contrast.",
        layersInfo: "Stacks ecfx.lut-3d-pro (Portra 400) + ecfx.filmic-density + light ecfx.film-halation grain.",
        howToUse: "Adjust Portra Warmth %, AgX Filmic Roll-Off %, Subtractive Density %, and Soft Grain.",
        proTip: "Great foundation look for any Vox/editorial documentary or aesthetic travel video."
      },
      schema: [
        fHint(fNum("intensity", "Portra Strength %", 95, 0, 150, 2, "Effects & Polish"), true, "Controls overall Kodak Portra 400 look blend."),
        fHint(fNum("rolloff", "Highlight Softness %", 65, 0, 100, 2, "Effects & Polish"), true, "Creamy AgX highlight roll-off protecting bright skies."),
        fHint(fNum("density", "Color Richness %", 42, 0, 100, 2, "Effects & Polish"), true, "Subtractive film dye richness without digital neon clipping."),
        fHint(fNum("skinProtect", "Natural Skin Lock %", 70, 0, 100, 2, "Effects & Polish"), true, "Locks healthy portrait skin tones accurately."),
        fHint(fNum("grain", "Fine Film Grain", 6, 0, 35, 1, "Effects & Polish"), true, "Gentle analog emulsion grain."),
        fHint(fNum("halGlow", "Subtle Highlight Bloom", 45, 0, 150, 5, "Advanced Tuning"), false, "Soft warm highlight bloom.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var lutAmt = vNum("intensity", 95, 0, 150);
        var roll = vNum("rolloff", 65, 0, 100);
        var dens = vNum("density", 42, 0, 100);
        var skin = vNum("skinProtect", 70, 0, 100);
        var gr = vNum("grain", 6, 0, 35);
        var hal = vNum("halGlow", 45, 0, 150);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.lut-3d-pro", { 1: 2, 2: lutAmt, 3: 46, 4: 28, 5: 50, 6: skin, 7: 100 });
          safeAddEffect(ls[i], "ecfx.filmic-density", { 1: roll, 2: dens, 3: 2, 4: 98, 5: 14, 6: skin, 7: 100 });
          if (hal > 1 || gr > 0.5) safeAddEffect(ls[i], "ecfx.film-halation", { 1: 76, 2: 18, 3: 55, 4: hal, 5: gr, 6: 85 });
        }
        return "Applied Kodak Portra 400 Editorial Warmth.";
      }
    },

    // === TRENDING & VFX (30 Fully Customizable Effects) ===
    {
      id: "vfx_vhs_crt",
      name: "VHS 90s Camcorder Signal",
      category: "Trending & VFX",
      kind: "vhs",
      colors: [C.pink, C.accent],
      desc: "Animated CRT scanlines, tracking tear, chroma bleed & barrel warp with live controls.",
      guide: {
        summary: "Authentic analog VHS deck playback signal with time-animated tracking tear and CRT curvature.",
        layersInfo: "Applies ecfx.vhs-crt WASM plug-in cleanly onto selected clip(s).",
        howToUse: "Adjust Scanlines %, Chroma Bleed, Wobble, Tracking Tear %, Snow Noise %, and Barrel Warp.",
        proTip: "Combine with the 90s MiniDV Camcorder REC template for full nostalgic camcorder reels!"
      },
      schema: [
        fNum("scanlines", "CRT Scanlines %", 45, 0, 100, 1, "Effects & Polish"),
        fNum("chroma", "Chroma Bleed", 8, 0, 35, 1, "Effects & Polish"),
        fNum("wobble", "Tape Wobble", 4, 0, 25, 1, "Effects & Polish"),
        fNum("tracking", "Tracking Tear %", 30, 0, 100, 1, "Effects & Polish"),
        fNum("noise", "Analog Snow %", 14, 0, 60, 1, "Effects & Polish"),
        fNum("warp", "CRT Curvature %", 16, 0, 60, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("scanlines", 45, 0, 100),
          2: vNum("chroma", 8, 0, 35),
          3: vNum("wobble", 4, 0, 25),
          4: vNum("tracking", 30, 0, 100),
          5: vNum("noise", 14, 0, 60),
          6: vNum("warp", 16, 0, 60)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.vhs-crt", p);
        return "Applied VHS & CRT Signal.";
      }
    },
    {
      id: "vfx_beat_prism",
      name: "Beat Prism Hit (CTI)",
      category: "Trending & VFX",
      kind: "prism",
      colors: [C.pink, C.mint],
      desc: "Keyframed RGB chromatic burst + beat shake centered at the current playhead time.",
      guide: {
        summary: "Hard bass-hit RGB split & micro-shake pulse automatically keyframed around your playhead.",
        layersInfo: "Applies ecfx.rgb-prism + keyframed Aberration & Shake burst at CTI.",
        howToUse: "Place CTI on a beat drop, tune Prism Aberration px, Edge Glow %, Shake & Speed x.",
        proTip: "Keyframes peak sharply at CTI and settle smoothly back to zero after Trail Frames."
      },
      schema: [
        fNum("aberration", "RGB Split px", 42, 4, 120, 2, "Effects & Polish"),
        fNum("shake", "Impact Shake", 22, 0, 80, 1, "Layout & Motion"),
        fNum("edgeGlow", "Edge Prism Glow %", 30, 0, 100, 1, "Effects & Polish"),
        fNum("animSpeed", "Burst Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var ab = vNum("aberration", 42, 4, 120);
        var sh = vNum("shake", 22, 0, 80);
        var eg = vNum("edgeGlow", 30, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.rgb-prism", { 4: eg });
          addKeyedBurst(fx.property(1), c.time, ab, 0, 2, 10, c.frameRate);
          addKeyedBurst(fx.property(5), c.time, sh, 0, 2, 8, c.frameRate);
        }
        return "Keyframed Beat Prism Hit at CTI.";
      }
    },
    {
      id: "vfx_cyber_glitch",
      name: "Cyber Glitch + Pixel Sort",
      category: "Trending & VFX",
      kind: "glitch",
      colors: [C.mint, C.pink],
      desc: "Time-animated horizontal block displacement, bright pixel-sort streaks & RGB tearing.",
      guide: {
        summary: "Digital cyber glitch & bright streak pixel-sorting for tech reels, EDM edits, and AI reveals.",
        layersInfo: "Applies ecfx.glitch-blocks WASM shader with animated seed & RGB split.",
        howToUse: "Dial Glitch Amount %, Block Size, Pixel Sort Smear %, RGB Split & Animation Speed.",
        proTip: "Lower Glitch Amount to ~18% for subtle sleek tech interference, or push 70%+ for transitions."
      },
      schema: [
        fNum("amount", "Glitch Amount %", 42, 0, 100, 1, "Effects & Polish"),
        fNum("blockSize", "Block Size px", 24, 4, 96, 2, "Effects & Polish"),
        fNum("smear", "Pixel Sort Smear %", 35, 0, 100, 1, "Effects & Polish"),
        fNum("split", "RGB Tear px", 16, 0, 60, 1, "Effects & Polish"),
        fNum("speed", "Glitch Speed", 14, 0, 40, 1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("amount", 42, 0, 100),
          2: vNum("blockSize", 24, 4, 96),
          3: vNum("smear", 35, 0, 100),
          4: vNum("split", 16, 0, 60),
          5: vNum("speed", 14, 0, 40)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.glitch-blocks", p);
        return "Applied Cyber Glitch & Pixel Sort.";
      }
    },
    {
      id: "vfx_halftone_pop",
      name: "Halftone Pop-Art Comic",
      category: "Trending & VFX",
      kind: "dots",
      colors: [C.amber, [0.12, 0.08, 0.30, 1]],
      desc: "Rotated anti-aliased comic halftone dot screen with customizable ink shadow & highlight colors.",
      guide: {
        summary: "Spider-Verse / Warhol comic book dot print look with crisp 2-color ink mapping.",
        layersInfo: "Applies ecfx.halftone-duotone WASM shader.",
        howToUse: "Pick Shadow Ink color, Highlight Paper color, Dot Size px, Dot Angle deg & Original Mix %.",
        proTip: "Set Original Mix to 35% to keep original photo colors visible through the comic halftone texture!"
      },
      schema: [
        fColor("shadowInk", "Shadow Ink Color", "#140D38"),
        fColor("hiInk", "Highlight Paper Color", "#FFE03D"),
        fNum("dotSize", "Dot Size px", 9, 3, 36, 1, "Effects & Polish"),
        fNum("angle", "Screen Angle deg", 45, 0, 90, 5, "Layout & Motion"),
        fNum("origMix", "Blend Original %", 15, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("dotSize", 9, 3, 36),
          2: vNum("angle", 45, 0, 90),
          4: vColRgba("shadowInk", "#140D38"),
          5: vColRgba("hiInk", "#FFE03D"),
          6: vNum("origMix", 15, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.halftone-duotone", p);
        return "Applied Halftone Pop & Duotone.";
      }
    },
    {
      id: "vfx_drop_glow_style",
      name: "Pro Shadow + Outer Glow Style",
      category: "Trending & VFX",
      kind: "swatch",
      colors: [C.accent, [0.06, 0.07, 0.10, 1]],
      desc: "Adds customizable Drop Shadow effect + Outer Glow Layer Style cleanly onto any layer.",
      guide: {
        summary: "Instantly lifts cutouts, logos, cards, and typography off dark or busy backgrounds.",
        layersInfo: "Adds ec.perspective.dropshadow (Distance/Softness/Opacity) + optional outerGlow Layer Style.",
        howToUse: "Pick Shadow Color, Distance px, Softness px, Opacity % & toggle Outer Glow.",
        proTip: "Higher Softness (40-80px) gives modern ambient UI elevation instead of harsh 90s shadows."
      },
      schema: [
        fColor("shadowColor", "Shadow Color", "#000000"),
        fNum("opacity", "Shadow Opacity %", 68, 0, 100, 2, "Effects & Polish"),
        fNum("distance", "Shadow Distance px", 16, 0, 120, 2, "Layout & Motion"),
        fNum("softness", "Shadow Softness px", 38, 0, 150, 2, "Effects & Polish"),
        fBool("enableGlow", "Add Outer Glow", true)
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var ids = [];
        for (var i = 0; i < ls.length; i++) {
          ids.push(ls[i].id);
          try {
            var ds = ls[i].effect.addProperty("ec.perspective.dropshadow");
            ds.property(1).setValue(vColRgba("shadowColor", "#000000"));
            ds.property(2).setValue(vNum("opacity", 68, 0, 100) * 2.55);
            ds.property(4).setValue(vNum("distance", 16, 0, 120));
            ds.property(5).setValue(vNum("softness", 38, 0, 150));
          } catch (ignore) {}
        }
        if (vBool("enableGlow", true)) app.run("layer.style.add", { style: "outerGlow", layers: ids });
        return "Added Pro Shadow + Glow styles.";
      }
    },
    {
      id: "vfx_fisheye_skate",
      name: "90s Skate / Opium Fisheye",
      category: "Trending & VFX",
      kind: "zoom",
      colors: [C.pink, C.amber],
      desc: "8mm ultra-wide barrel lens distortion with radial chromatic edge split & lens vignette.",
      guide: {
        summary: "Iconic 90s VX1000 skate-cam & modern Opium/music-video extreme fisheye optical warp.",
        layersInfo: "Applies compiled ecfx.fisheye-lens WASM optical warp shader.",
        howToUse: "Dial Distortion (+ = fisheye bulge, - = pincushion), Zoom Trim %, Edge Chroma & Vignette.",
        proTip: "Set Distortion to 80 and Zoom Trim to 112% for aggressive music-video action shots!"
      },
      schema: [
        fNum("distortion", "Fisheye Distortion", 70, -80, 140, 2, "Effects & Polish"),
        fNum("zoom", "Zoom Trim %", 108, 60, 200, 2, "Layout & Motion"),
        fNum("chroma", "Edge Chroma Split", 14, 0, 50, 1, "Effects & Polish"),
        fNum("vignette", "Lens Vignette %", 38, 0, 100, 1, "Effects & Polish"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("distortion", 70, -80, 140),
          2: vNum("zoom", 108, 60, 200),
          3: vNum("chroma", 14, 0, 50),
          4: vNum("vignette", 38, 0, 100),
          5: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.fisheye-lens", p);
        return "Applied 90s Skate / Opium Fisheye.";
      }
    },
    {
      id: "vfx_thermal_ir",
      name: "Thermal Predator IR Map",
      category: "Trending & VFX",
      kind: "negative",
      colors: [[0.98, 0.34, 0.08, 1], [0.42, 0.08, 0.85, 1]],
      desc: "Infrared thermal heatmap color palette with 4 selectable palettes, phase shift & sensor noise.",
      guide: {
        summary: "Viral Travis Scott / Sci-Fi / Dark-Trap infrared heatmap grade reacting dynamically to brightness.",
        layersInfo: "Applies ecfx.thermal-vision WASM heatmap shader.",
        howToUse: "Switch between Predator IR, Cyber Violet, Toxic Acid & Arctic Plasma palettes; shift Phase for acid glow.",
        proTip: "Keyframe Phase Shift across a chorus for psychedelic heat-cycle color shifts!"
      },
      schema: [
        fSel("palette", "Thermal Palette", "Predator IR", ["Predator IR", "Cyber Violet", "Toxic Acid", "Arctic Plasma"], "Colors"),
        fNum("contrast", "Heat Contrast %", 130, 40, 250, 5, "Effects & Polish"),
        fNum("shift", "Phase Shift", 0, -100, 100, 2, "Colors"),
        fNum("noise", "Sensor Noise %", 16, 0, 100, 1, "Effects & Polish"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var palIdx = vSelIndex("palette", ["Predator IR", "Cyber Violet", "Toxic Acid", "Arctic Plasma"], 0);
        var p = {
          1: palIdx,
          2: vNum("contrast", 130, 40, 250),
          3: vNum("shift", 0, -100, 100),
          4: vNum("noise", 16, 0, 100),
          5: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.thermal-vision", p);
        return "Applied Thermal Predator IR Map.";
      }
    },
    {
      id: "vfx_neon_edge",
      name: "Neon Cyber Edge Glow",
      category: "Trending & VFX",
      kind: "glitch",
      colors: [C.accent, C.pink],
      desc: "Extracts glowing neon edge outlines with dual-gradient bloom over darkened original footage.",
      guide: {
        summary: "AMV / Saber-style glowing neon contour outlines overlaid smoothly on your footage.",
        layersInfo: "Applies ecfx.glow-edge-neon Sobel edge + exponential bloom WASM plug-in.",
        howToUse: "Choose Neon Palette, Sensitivity, Glow Spread, Glow Boost % & Keep Original %.",
        proTip: "Set Keep Original to 0% for pure Tron wireframe outlines, or 35% to blend over dark clips!"
      },
      schema: [
        fSel("palette", "Neon Gradient", "Cyan / Pink", ["Cyan / Pink", "Electric Gold / Lime", "Tokyo Amber / Blue", "Pure White Laser"], "Colors"),
        fNum("threshold", "Edge Threshold", 18, 0, 80, 1, "Effects & Polish"),
        fNum("radius", "Glow Spread", 11, 1, 50, 1, "Effects & Polish"),
        fNum("intensity", "Glow Boost %", 145, 0, 300, 5, "Effects & Polish"),
        fNum("bgKeep", "Keep Original %", 24, 0, 100, 1, "Effects & Polish"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var palIdx = vSelIndex("palette", ["Cyan / Pink", "Electric Gold / Lime", "Tokyo Amber / Blue", "Pure White Laser"], 0);
        var p = {
          1: palIdx,
          2: vNum("threshold", 18, 0, 80),
          3: vNum("radius", 11, 1, 50),
          4: vNum("intensity", 145, 0, 300),
          5: vNum("bgKeep", 24, 0, 100),
          6: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.glow-edge-neon", p);
        return "Applied Neon Cyber Edge Glow.";
      }
    },
    {
      id: "vfx_pixel_mosaic",
      name: "Pixel Mosaic Censor / Bit",
      category: "Trending & VFX",
      kind: "glitch",
      colors: [C.mint, C.amber],
      desc: "Crisp arcade/censor pixel mosaic blocks with adjustable cell aspect, grid lines & bit quantization.",
      guide: {
        summary: "Retro video-game censorship / transition mosaic effect with clean cell grid outlines.",
        layersInfo: "Applies ecfx.pixel-mosaic-blur WASM shader.",
        howToUse: "Dial Block Size px, Color Steps (lower = more 8-bit!), Cell Grid Darken %, and Mix %.",
        proTip: "Great for censoring license plates/faces OR keyframing Block Size 64->1 as an 8-bit reveal!"
      },
      schema: [
        fNum("blockSize", "Pixel Block Size", 18, 2, 96, 1, "Effects & Polish"),
        fNum("levels", "8-Bit Color Steps", 16, 2, 64, 1, "Colors"),
        fNum("gridBorder", "Cell Grid Darken %", 20, 0, 100, 2, "Effects & Polish"),
        fNum("aspect", "Cell Aspect Ratio", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("blockSize", 18, 2, 96),
          2: vNum("aspect", 1.0, 0.4, 2.5),
          3: vNum("gridBorder", 20, 0, 100),
          4: vNum("levels", 16, 2, 64),
          5: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.pixel-mosaic-blur", p);
        return "Applied Pixel Mosaic Censor.";
      }
    },
    {
      id: "vfx_lcd_dither",
      name: "Retro 90s LCD Bayer Dither",
      category: "Trending & VFX",
      kind: "xp",
      colors: [[0.14, 0.48, 0.94, 1], [0.85, 0.88, 0.92, 1]],
      desc: "Authentic 4x4 ordered Bayer dithering, 16-bit palette quantization & LCD subpixel grid.",
      guide: {
        summary: "Turns crisp modern photos into nostalgic 1995 GameBoy / Windows 95 / early digital displays.",
        layersInfo: "Applies ecfx.crt-xp-bevel WASM ordered dithering shader.",
        howToUse: "Tune Bayer Dither %, Color Levels (3-8 for crunchy retro!), Pixel Grid % & Pixel Size.",
        proTip: "Stack with Windows XP Error Window or MiniDV Camcorder for authentic Y2K PC aesthetic!"
      },
      schema: [
        fNum("dither", "Bayer Dither %", 60, 0, 100, 2, "Effects & Polish"),
        fNum("levels", "Color Palette Steps", 6, 2, 24, 1, "Colors"),
        fNum("grid", "LCD Pixel Grid %", 35, 0, 100, 2, "Effects & Polish"),
        fNum("pixelScale", "Pixel Size px", 2, 1, 10, 1, "Effects & Polish"),
        fNum("mix", "Mix %", 100, 0, 100, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("dither", 60, 0, 100),
          2: vNum("levels", 6, 2, 24),
          3: vNum("grid", 35, 0, 100),
          4: vNum("pixelScale", 2, 1, 10),
          5: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.crt-xp-bevel", p);
        return "Applied Retro 90s LCD Bayer Dither.";
      }
    },
    {
      id: "vfx_anime_impact",
      name: "Anime Impact Frame Burst (CTI)",
      category: "Trending & VFX",
      kind: "negative",
      colors: [C.text, C.pink],
      desc: "High-contrast sketch/invert impact frame flash keyframed right at CTI (JJK/Chainsaw Man style).",
      guide: {
        summary: "Iconic Sakuga anime impact flash: ultra-contrasty inverted black & white sketch hit for 3-6 frames.",
        layersInfo: "Applies ecfx.negative-xray + Find Edges / Contrast punch burst right at current playhead.",
        howToUse: "Place CTI on a punch/drop frame, pick Mode (Invert / X-Ray), Contrast & Burst Speed.",
        proTip: "Works best as a short 3-5 frame punch right before a Whip Zoom transition!"
      },
      schema: [
        fSel("mode", "Impact Style", "Cyber Invert", ["Pure Negative", "Cyber Invert", "Solarize Edge", "Thermal X-Ray"], "Effects & Polish"),
        fNum("contrast", "Contrast Punch %", 55, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Burst Speed x", 1.2, 0.4, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var m = vSelIndex("mode", ["Pure Negative", "Cyber Invert", "Solarize Edge", "Thermal X-Ray"], 1);
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.negative-xray", { 1: m, 3: vNum("contrast", 55, 0, 100) });
          addKeyedBurst(fx.property(2), c.time, 100, 0, 1, 5, c.frameRate);
        }
        return "Keyframed Anime Impact Frame Burst at CTI.";
      }
    },
    {
      id: "vfx_kaleido_mirror",
      name: "Kaleidoscope & Mirror Symmetry",
      category: "Trending & VFX",
      kind: "prism",
      role: "Native WASM VFX",
      colors: [C.pink, C.accent],
      desc: "True WASM symmetrical kaleidoscope mandala & dual/quad axis mirror reflections with spin drift.",
      guide: {
        summary: "Real-time mandala & quad-mirror visual effect widely used in music videos, trippy EDM visuals, and abstract reels.",
        layersInfo: "Applies ecfx.mirror-kaleido WASM shader onto selected footage/design layer.",
        howToUse: "Choose Mirror Mode (Radial Kaleidoscope / Quad / Split), Kaleido Segments (2-16), Tile Zoom %, Auto Spin & Mix %.",
        proTip: "Key-frame Spin Angle across beats or set Auto Spin Speed to 25 over glowing neon footage!"
      },
      schema: [
        fSel("mode", "Symmetry Mode", "Radial Kaleidoscope", ["Mirrored Quad (2x2)", "Horizontal Split Mirror", "Vertical Split Mirror", "Radial Kaleidoscope"], "Effects & Polish"),
        fNum("segments", "Kaleido Segments", 6, 2, 16, 1, "Effects & Polish"),
        fNum("angle", "Base Spin Angle deg", 0, -180, 180, 5, "Layout & Motion"),
        fNum("zoom", "Tile Zoom %", 100, 40, 220, 5, "Layout & Motion"),
        fNum("drift", "Auto Spin Speed", 15, -100, 100, 5, "Layout & Motion"),
        fNum("mixPct", "Effect Mix %", 100, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var m = vSelIndex("mode", ["Mirrored Quad (2x2)", "Horizontal Split Mirror", "Vertical Split Mirror", "Radial Kaleidoscope"], 3);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.mirror-kaleido", {
            1: m,
            2: vNum("segments", 6, 2, 16),
            3: vNum("angle", 0, -180, 180),
            4: vNum("zoom", 100, 40, 220),
            5: vNum("drift", 15, -100, 100),
            6: vNum("mixPct", 100, 10, 100)
          });
        }
        return "Applied Kaleidoscope & Mirror Symmetry.";
      }
    },
    {
      id: "vfx_radial_zoom_blur",
      name: "Radial Speed & Spin Motion Blur",
      category: "Trending & VFX",
      kind: "zoom",
      role: "Native WASM VFX",
      colors: [C.accent, C.mint],
      desc: "True multi-tap WASM optical Zoom Burst or Spin Vortex radial motion blur centered anywhere.",
      guide: {
        summary: "Adds dramatic high-speed action lens streaking radiating from any customizable X/Y focal point.",
        layersInfo: "Applies ecfx.radial-blur WASM optical blur shader cleanly onto target clip.",
        howToUse: "Choose Zoom Burst vs Spin Vortex, dial Blur Strength %, Center X/Y %, Quality Samples & Mix %.",
        proTip: "Aim Center X/Y % right over a person's face or car headlights so the subject stays razor sharp while edges streak!"
      },
      schema: [
        fSel("mode", "Radial Blur Mode", "Zoom Burst", ["Zoom Burst", "Spin Vortex"], "Effects & Polish"),
        fNum("amount", "Blur Strength %", 42, 5, 100, 2, "Effects & Polish"),
        fNum("cx", "Focus Center X %", 50, 0, 100, 2, "Layout & Motion"),
        fNum("cy", "Focus Center Y %", 50, 0, 100, 2, "Layout & Motion"),
        fNum("samples", "Render Samples", 14, 4, 24, 2, "Effects & Polish"),
        fNum("mixPct", "Effect Mix %", 100, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var m = vSelIndex("mode", ["Zoom Burst", "Spin Vortex"], 0);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.radial-blur", {
            1: m,
            2: vNum("amount", 42, 5, 100),
            3: vNum("cx", 50, 0, 100),
            4: vNum("cy", 50, 0, 100),
            5: vNum("samples", 14, 4, 24),
            6: vNum("mixPct", 100, 10, 100)
          });
        }
        return "Applied Radial Speed & Spin Blur.";
      }
    },
    {
      id: "vfx_hologram_projection",
      name: "Sci-Fi Hologram Projection HUD",
      category: "Trending & VFX",
      kind: "neon",
      role: "Native WASM VFX",
      colors: [C.accent, [0.10, 0.90, 0.98, 1]],
      desc: "Luminous Iron-Man / Cyberpunk hologram projection shader with beam scanlines, signal tear & rim boost.",
      guide: {
        summary: "Transforms portraits, logos, UI mockups, or 3D renders into glowing sci-fi holographic projections.",
        layersInfo: "Applies ecfx.hologram-hud WASM shader + optional Outer Glow.",
        howToUse: "Pick Hologram Beam Color, Scanlines %, Beam Flicker %, Signal Tear %, Edge Boost % & Mix %.",
        proTip: "Apply Easy Rotoscope Cutout to your subject first, then overlay this Hologram shader & Screen blend!"
      },
      schema: [
        fColor("tintCol", "Hologram Beam Color", "#29DBFF"),
        fNum("scanlines", "Holo Scanlines %", 66, 0, 100, 2, "Effects & Polish"),
        fNum("flicker", "Beam Flicker %", 26, 0, 100, 2, "Effects & Polish"),
        fNum("glitch", "Beam Signal Tear %", 20, 0, 100, 2, "Effects & Polish"),
        fNum("rimBoost", "Edge Rim Boost %", 48, 0, 100, 2, "Effects & Polish"),
        fNum("mixPct", "Hologram Mix %", 100, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.hologram-hud", {
            1: vColRgba("tintCol", "#29DBFF"),
            2: vNum("scanlines", 66, 0, 100),
            3: vNum("flicker", 26, 0, 100),
            4: vNum("glitch", 20, 0, 100),
            5: vNum("rimBoost", 48, 0, 100),
            6: vNum("mixPct", 100, 10, 100)
          });
        }
        return "Applied Sci-Fi Hologram Projection.";
      }
    },
    {
      id: "vfx_liquid_ripple",
      name: "Liquid Wave & Dream Ripple",
      category: "Trending & VFX",
      kind: "fisheye",
      role: "Native WASM VFX",
      colors: [C.mint, C.pink],
      desc: "Animated WASM concentric water ripples, dreamy heat mirage, sine warp & acid liquid chromatic dispersion.",
      guide: {
        summary: "Adds organic time-animated fluid refraction and chromatic wave distortion across footage or typography.",
        layersInfo: "Applies ecfx.liquid-wave-warp WASM distortion shader onto selected layer(s).",
        howToUse: "Choose Wave Pattern, dial Wave Strength %, Frequency, Flow Speed & Refract Chroma %.",
        proTip: "Set Mode to Dreamy Heat Wave with low Wave Strength (12-18%) for trippy desert / music-video atmosphere!"
      },
      schema: [
        fSel("mode", "Wave Pattern", "Water Ripple", ["Water Ripple", "Dreamy Heat Wave", "Flag Sine Warp", "Acid Psychedelic"], "Effects & Polish"),
        fNum("amp", "Wave Strength %", 34, 2, 100, 2, "Effects & Polish"),
        fNum("freq", "Wave Density", 8, 1, 32, 1, "Effects & Polish"),
        fNum("speed", "Flow Speed", 45, 0, 150, 5, "Layout & Motion"),
        fNum("chroma", "Refract Chroma %", 22, 0, 100, 2, "Effects & Polish"),
        fNum("mixPct", "Effect Mix %", 100, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var m = vSelIndex("mode", ["Water Ripple", "Dreamy Heat Wave", "Flag Sine Warp", "Acid Psychedelic"], 0);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.liquid-wave-warp", {
            1: m,
            2: vNum("amp", 34, 2, 100),
            3: vNum("freq", 8, 1, 32),
            4: vNum("speed", 45, 0, 150),
            5: vNum("chroma", 22, 0, 100),
            6: vNum("mixPct", 100, 10, 100)
          });
        }
        return "Applied Liquid Wave & Dream Ripple.";
      }
    },
    {
      id: "vfx_double_exposure",
      name: "Dream Double Exposure Blend",
      category: "Trending & VFX",
      kind: "clones",
      role: "Composite VFX",
      colors: [C.amber, C.pink],
      desc: "True Detective intro style double-exposure superimposing a 2nd atmospheric layer via Screen/Lighten blend + halation.",
      guide: {
        summary: "Composites a scenic silhouette/landscape overlay seamlessly through highlights and shadows of your main subject.",
        layersInfo: "Target Base Layer + Screen/Lighten/Overlay Top Exposure Slot + S-Curve Cinema Contrast + Dreamy Halation.",
        howToUse: "Pin your 2nd exposure texture/landscape into Overlay Media Slot, pick Blend Mode, Overlay Opacity % & Blur.",
        proTip: "Works best when combining a dark silhouette portrait underneath brighter clouds, forests, or city lights!"
      },
      schema: [
        fSel("blendMode", "Blend Mode", "Screen", ["Screen", "Lighten", "Overlay", "Add"], "Effects & Polish"),
        fNum("overlayOp", "2nd Exposure Opacity %", 68, 15, 100, 2, "Effects & Polish"),
        fNum("overlayBlur", "Soft Dream Blur px", 6, 0, 40, 1, "Effects & Polish"),
        fNum("contrast", "Silhouetted Contrast", 30, 0, 80, 2, "Effects & Polish"),
        fMedia("mediaPath2", "2nd Exposure Scene")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var base = ls[0];
        safeAddEffect(base, "ecfx.cine-grade", { 1: 4, 2: 24, 3: vNum("contrast", 30, 0, 80), 6: 34 });
        var ovLayer = importMediaToComp(c, resolveMediaSlot("mediaPath2", "03_mountain_golden.jpg"), false);
        if (ovLayer) {
          ovLayer.moveBefore(base);
          fitCover(c, ovLayer, 16);
          ovLayer.transform.opacity.setValue(vNum("overlayOp", 68, 15, 100));
          var bm = vStr("blendMode", "Screen");
          try { app.run("layer.setBlendMode", { layers: [ovLayer.id], mode: bm }); } catch (ignore) {}
          var bl = vNum("overlayBlur", 6, 0, 40);
          if (bl > 0.5) {
            try { ovLayer.effect.addProperty("ec.blur.gaussian").property(1).setValue(bl); } catch (ignore) {}
          }
          safeAddEffect(ovLayer, "ecfx.film-halation", { 1: 62, 2: 24, 3: 45, 4: 80, 5: 10 });
        }
        return "Applied Dream Double Exposure Composite.";
      }
    },
    {
      id: "vfx_night_vision",
      name: "Tactical Phosphor Night-Vision",
      category: "Trending & VFX",
      kind: "thermal",
      role: "Native WASM VFX",
      colors: [[0.14, 0.96, 0.36, 1], [0.04, 0.22, 0.08, 1]],
      desc: "Green phosphor military NVG night-vision look with CRT scanlines, sensor grain, glow & dark vignette.",
      guide: {
        summary: "Converts any shot into authentic PVS-14 military night-vision goggles with phosphor bloom and vignette.",
        layersInfo: "Applies Phosphor Tint + ecfx.crt-xp-bevel scan/dither + ecfx.film-halation green highlight bloom.",
        howToUse: "Pick NVG Phosphor Tint, adjust Phosphor Glow %, Scan Grain %, and Edge Vignette %.",
        proTip: "Stack with Handheld Camera Drift Rig or 90s MiniDV Camcorder REC for authentic found-footage bodycam scenes!"
      },
      schema: [
        fColor("nvgColor", "NVG Phosphor Color", "#22F55C"),
        fNum("glow", "Phosphor Bloom %", 85, 0, 150, 5, "Effects & Polish"),
        fNum("scanNoise", "Phosphor Grid %", 48, 0, 100, 2, "Effects & Polish"),
        fNum("vignette", "Goggle Vignette %", 54, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var pCol = vColRgba("nvgColor", "#22F55C");
        for (var i = 0; i < ls.length; i++) {
          try {
            var tnt = ls[i].effect.addProperty("ec.color.tint");
            tnt.property(1).setValue([0.02, 0.08, 0.03, 1]);
            tnt.property(2).setValue(pCol);
            tnt.property(3).setValue(100);
          } catch (ignore) {}
          safeAddEffect(ls[i], "ecfx.crt-xp-bevel", { 1: vNum("scanNoise", 48, 0, 100), 2: 20, 3: 45, 4: 1.5, 5: 55 });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 58, 2: 26, 3: 10, 4: vNum("glow", 85, 0, 150), 5: 18 });
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 1, 2: 18, 3: 32, 6: vNum("vignette", 54, 0, 100) });
        }
        return "Applied Tactical Phosphor Night-Vision.";
      }
    },
    {
      id: "vfx_pencil_sketch",
      name: "Hand-Drawn Ink & Manga Sketch",
      category: "Trending & VFX",
      kind: "vox",
      role: "Native WASM VFX",
      colors: [C.text, [0.16, 0.24, 0.38, 1]],
      desc: "True WASM Sobel contour ink drawing filter with Graphite, Charcoal, Manga Linework, or Blueprint modes.",
      guide: {
        summary: "Converts any photo or video clip into crisp hand-drawn pen contours, crosshatching, or architectural blueprint lines.",
        layersInfo: "Applies ecfx.pencil-sketch WASM contour & paper-hatch shader onto target layer(s).",
        howToUse: "Choose Sketch Style (Graphite Paper / Charcoal Dark / Manga Linework / Blueprint Cyan), Ink %, Crosshatch % & Wash %.",
        proTip: "Set Posterize Time to 12fps and Watercolor Wash % to 35% for animated A-ha 'Take On Me' video vibes!"
      },
      schema: [
        fSel("mode", "Sketch Style", "Graphite Paper", ["Graphite Paper", "Charcoal Dark", "Manga Linework", "Blueprint Cyan"], "Effects & Polish"),
        fNum("inkStr", "Edge Ink Strength %", 78, 10, 100, 2, "Effects & Polish"),
        fNum("threshold", "Line Sensitivity", 18, 2, 65, 1, "Effects & Polish"),
        fNum("wash", "Watercolor Wash %", 28, 0, 100, 2, "Effects & Polish"),
        fNum("hatch", "Paper Crosshatch %", 32, 0, 100, 2, "Effects & Polish"),
        fNum("mixPct", "Effect Mix %", 100, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var m = vSelIndex("mode", ["Graphite Paper", "Charcoal Dark", "Manga Linework", "Blueprint Cyan"], 0);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.pencil-sketch", {
            1: m,
            2: vNum("inkStr", 78, 10, 100),
            3: vNum("threshold", 18, 2, 65),
            4: vNum("wash", 28, 0, 100),
            5: vNum("hatch", 32, 0, 100),
            6: vNum("mixPct", 100, 10, 100)
          });
        }
        return "Applied Hand-Drawn Ink & Manga Sketch.";
      }
    },
    {
      id: "vfx_matrix_terminal",
      name: "Matrix Hacker Code Terminal",
      category: "Trending & VFX",
      kind: "mosaic",
      role: "Native WASM VFX",
      colors: [C.mint, [0.05, 0.14, 0.08, 1]],
      desc: "True WASM cascading phosphor terminal rasterizer turning footage into live scrolling Matrix code blocks.",
      guide: {
        summary: "Digital terminal rasterizer rebuilding footage out of luminance-driven scrolling micro-glyphs in Matrix Green or Cyan.",
        layersInfo: "Applies ecfx.ascii-matrix WASM shader cleanly onto target footage/comp layer.",
        howToUse: "Choose Terminal Palette, Glyph Size px, Code Rain Speed, Glyph Contrast %, Original Image % & Mix %.",
        proTip: "Raise Original Image % to 25-35% to keep faces ultra recognizable inside falling emerald Matrix code!"
      },
      schema: [
        fSel("palette", "Terminal Palette", "Matrix Emerald", ["Matrix Emerald", "Cyber Cyan", "Amber Phosphor", "Monochrome Crisp"], "Effects & Polish"),
        fNum("cellSize", "Glyph Size px", 10, 4, 28, 1, "Effects & Polish"),
        fNum("rainSpeed", "Code Rain Speed", 42, 0, 120, 2, "Layout & Motion"),
        fNum("contrast", "Glyph Contrast %", 35, 0, 100, 2, "Effects & Polish"),
        fNum("origMix", "Original Image %", 14, 0, 80, 2, "Effects & Polish"),
        fNum("mixPct", "Effect Mix %", 100, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = vSelIndex("palette", ["Matrix Emerald", "Cyber Cyan", "Amber Phosphor", "Monochrome Crisp"], 0);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.ascii-matrix", {
            1: p,
            2: vNum("cellSize", 10, 4, 28),
            3: vNum("rainSpeed", 42, 0, 120),
            4: vNum("contrast", 35, 0, 100),
            5: vNum("origMix", 14, 0, 80),
            6: vNum("mixPct", 100, 10, 100)
          });
        }
        return "Applied Matrix Hacker Code Terminal.";
      }
    },
    {
      id: "vfx_god_rays",
      name: "Volumetric God-Ray Light Shafts",
      category: "Trending & VFX",
      kind: "cine",
      role: "Native WASM VFX",
      colors: [C.amber, [1.0, 0.96, 0.82, 1]],
      desc: "True WASM volumetric crepuscular sunbeams streaming radially outward from bright windows, lamps, or skylines.",
      guide: {
        summary: "Adds dramatic heavenly sunbeams and stage backlight rays radiating from bright highlights toward any focal center.",
        layersInfo: "Applies ecfx.sunburst-rays WASM volumetric ray-marcher onto selected clip(s).",
        howToUse: "Aim Sun Origin X/Y %, pick Beam Warmth color, dial Highlight Threshold, Beam Length % & Brightness %.",
        proTip: "Key-frame Sun Origin X from 25 -> 75 over 3 seconds for realistic moving sunlight streaming past trees!"
      },
      schema: [
        fColor("rayColor", "Light Beam Color", "#FFD78E"),
        fNum("threshold", "Highlight Threshold %", 50, 5, 95, 2, "Effects & Polish"),
        fNum("rayLen", "Beam Length %", 60, 10, 100, 2, "Effects & Polish"),
        fNum("intensity", "Beam Brightness %", 115, 10, 240, 5, "Effects & Polish"),
        fNum("ox", "Light Origin X %", 50, 0, 100, 2, "Layout & Motion"),
        fNum("oy", "Light Origin Y %", 30, 0, 100, 2, "Layout & Motion"),
        fNum("mixPct", "Effect Mix %", 100, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.sunburst-rays", {
            1: vNum("threshold", 50, 5, 95),
            2: vNum("rayLen", 60, 10, 100),
            3: vNum("intensity", 115, 10, 240),
            4: vColRgba("rayColor", "#FFD78E"),
            5: vNum("ox", 50, 0, 100),
            6: vNum("oy", 30, 0, 100),
            7: vNum("mixPct", 100, 10, 100)
          });
        }
        return "Applied Volumetric God-Ray Light Shafts.";
      }
    },
    {
      id: "vfx_oil_painting",
      name: "Van Gogh Impasto Oil Paint",
      category: "Trending & VFX",
      kind: "swatch",
      role: "Native WASM VFX",
      colors: [C.amber, C.accent],
      desc: "True WASM edge-preserving Kuwahara oil painting filter turning pixels into creamy canvas brush strokes.",
      guide: {
        summary: "Stylizes live video or photography into vivid gallery oil brushwork while keeping silhouette edges razor clean.",
        layersInfo: "Applies ecfx.oil-impasto WASM filter + optional warm canvas relief boost.",
        howToUse: "Adjust Brush Size (1-4), Paint Saturation %, Brush Contrast %, and Mix %.",
        proTip: "Follow with Posterize Time (12fps) to create Loving Vincent animated oil-painting motion!"
      },
      schema: [
        fNum("radius", "Brush Stroke Size", 2, 1, 4, 1, "Effects & Polish"),
        fNum("satBoost", "Paint Saturation %", 32, -40, 100, 2, "Effects & Polish"),
        fNum("contrast", "Brush Contrast %", 20, 0, 80, 2, "Effects & Polish"),
        fNum("mixPct", "Effect Mix %", 100, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.oil-impasto", {
            1: vNum("radius", 2, 1, 4),
            2: vNum("satBoost", 32, -40, 100),
            3: vNum("contrast", 20, 0, 80),
            4: vNum("mixPct", 100, 10, 100)
          });
        }
        return "Applied Van Gogh Impasto Oil Paint.";
      }
    },
    {
      id: "vfx_crt_phosphor_bloom",
      name: "Arcade Trinitron CRT Bloom",
      category: "Trending & VFX",
      kind: "vhs",
      role: "Multi-WASM VFX",
      colors: [C.accent, C.pink],
      desc: "Crisp arcade arcade-monitor macro glow combining Bayer LCD grid, RGB phosphor bleed & bloom.",
      guide: {
        summary: "Delivers sharp 90s Trinitron CRT arcade cabinet glow—cleaner and punchier than degraded VHS tape warp.",
        layersInfo: "Stacks ecfx.crt-xp-bevel aperture grille + ecfx.rgb-prism edge shimmer + ecfx.film-halation CRT glow.",
        howToUse: "Dial Aperture Grid %, RGB Prism px, Phosphor Bloom %, and Vignette %.",
        proTip: "Amazing on pixel art, retro gaming highlights, music visualizers, and synthwave title screens!"
      },
      schema: [
        fNum("gridAmt", "Aperture Grille %", 48, 0, 100, 2, "Effects & Polish"),
        fNum("prismPx", "Phosphor RGB Bleed", 6, 0, 30, 1, "Effects & Polish"),
        fNum("bloom", "CRT Tube Bloom %", 90, 0, 160, 5, "Effects & Polish"),
        fNum("vignette", "Monitor Vignette %", 38, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.crt-xp-bevel", { 1: 28, 2: 20, 3: vNum("gridAmt", 48, 0, 100), 4: 2.0, 5: 72 });
          var pr = vNum("prismPx", 6, 0, 30);
          if (pr > 0) safeAddEffect(ls[i], "ecfx.rgb-prism", { 1: pr, 4: 60 });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 58, 2: 26, 3: 32, 4: vNum("bloom", 90, 0, 160), 5: 10 });
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 6, 2: 18, 3: 24, 6: vNum("vignette", 38, 0, 100) });
        }
        return "Applied Arcade Trinitron CRT Bloom.";
      }
    },
    {
      id: "vfx_spotlight_vignette",
      name: "Stage Spotlight & Halo Pool",
      category: "Trending & VFX",
      kind: "glow",
      role: "Lighting VFX",
      colors: [C.amber, [0.06, 0.08, 0.14, 1]],
      desc: "Moody dramatic stage spotlight carving dark edges while bathing the center subject in warm volumetric rays.",
      guide: {
        summary: "Turns ordinary rooms or street clips into theatrical spotlight moments by darkening edges and projecting focal rays.",
        layersInfo: "Applies ecfx.cine-grade deep vignette + aimed ecfx.sunburst-rays spotlight beams.",
        howToUse: "Move Spotlight Origin X/Y % onto your subject, pick Beam Color, Brightness % & Edge Vignette %.",
        proTip: "Combine with Magnates Chapter titles when introducing speakers, founders, or interview subjects!"
      },
      schema: [
        fColor("beamCol", "Spotlight Color", "#FFE1A8"),
        fNum("ox", "Spotlight Center X %", 50, 0, 100, 2, "Layout & Motion"),
        fNum("oy", "Spotlight Center Y %", 36, 0, 100, 2, "Layout & Motion"),
        fNum("intensity", "Spotlight Power %", 125, 20, 250, 5, "Effects & Polish"),
        fNum("vignette", "Border Darkness %", 68, 10, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 4, 2: 22, 3: 24, 6: vNum("vignette", 68, 10, 100) });
          safeAddEffect(ls[i], "ecfx.sunburst-rays", {
            1: 35,
            2: 65,
            3: vNum("intensity", 125, 20, 250),
            4: vColRgba("beamCol", "#FFE1A8"),
            5: vNum("ox", 50, 0, 100),
            6: vNum("oy", 36, 0, 100),
            7: 95
          });
        }
        return "Applied Stage Spotlight & Halo Pool.";
      }
    },
    {
      id: "vfx_saber_energy",
      name: "Saber Energy Aura & Plasma Beam",
      category: "Trending & VFX",
      kind: "neon",
      role: "Saber",
      colors: [C.accent, C.text],
      desc: "Video Copilot Saber inspired white-hot glowing contour core surrounded by animated electric plasma aura & crackling flicker.",
      guide: {
        summary: "Ignites text, logos, masks, or bright video contours with blazing neon saber energy cores and soft radiating glow.",
        layersInfo: "Applies ecfx.saber-energy.wasm contour plasma shader cleanly on selected footage, alpha shapes, or text layers.",
        howToUse: "Choose Energy Preset (Electric Saber, Plasma Fire, Neon Tracery, Arc Lightning), Core Width px, Glow Spread %, Color & Flicker %.",
        proTip: "Works explosively over Hollow Editorial Text, masked silhouettes, and cyber reel reveals!"
      },
      schema: [
        fSel("style", "Energy Preset", "Electric Saber", ["Electric Saber", "Plasma Fire", "Neon Tracery", "Arc Lightning"], "Effects & Polish"),
        fColor("beamColor", "Saber Energy Color", "#38BDF8"),
        fNum("coreSize", "White-Hot Core px", 6, 1, 22, 1, "Effects & Polish"),
        fNum("glowSpread", "Plasma Glow Spread %", 110, 10, 180, 5, "Effects & Polish"),
        fNum("threshold", "Contour Threshold %", 28, 4, 90, 2, "Effects & Polish"),
        fNum("flicker", "Arc Flicker %", 40, 0, 100, 5, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var sIdx = vSelIndex("style", ["Electric Saber", "Plasma Fire", "Neon Tracery", "Arc Lightning"], 0);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.saber-energy", {
            1: sIdx,
            2: vNum("coreSize", 6, 1, 22),
            3: vNum("glowSpread", 110, 10, 180),
            4: vNum("threshold", 28, 4, 90),
            5: vColRgba("beamColor", "#38BDF8"),
            6: vNum("flicker", 40, 0, 100)
          });
        }
        return "Applied Saber Energy Aura & Plasma Beam.";
      }
    },
    {
      id: "vfx_tracery_paths",
      name: "Tracery Neon Circuit Contour Tracer",
      category: "Trending & VFX",
      kind: "neon",
      role: "Tracery",
      colors: [C.mint, C.pink],
      desc: "Tracery-inspired glowing circuit contour extractor running animated Vegas segment lines + Neon Tracery glow around image edges.",
      guide: {
        summary: "Traces high-contrast outlines and typography into luminous futuristic Tron/HUD contour tracer paths.",
        layersInfo: "Applies ecfx.saber-energy.wasm (Neon Tracery mode) + animated ec.generate.vegas rotating highlight segments.",
        howToUse: "Dial Contour Threshold %, Circuit Color, Segment Count & Width, and Tracery Glow %.",
        proTip: "Apply onto dark portraits or car shots for sleek cyber wireframe outline reveals!"
      },
      schema: [
        fColor("beamColor", "Circuit Neon Color", "#22D3EE"),
        fNum("threshold", "Edge Detection Threshold %", 34, 6, 88, 2, "Effects & Polish"),
        fNum("glowSpread", "Circuit Glow %", 95, 10, 170, 5, "Effects & Polish"),
        fNum("segments", "Chase Segments", 6, 1, 24, 1, "Effects & Polish"),
        fNum("lineWidth", "Tracer Width px", 3, 1, 12, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var col = vColRgba("beamColor", "#22D3EE");
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          safeAddEffect(l, "ecfx.saber-energy", {
            1: 2,
            2: vNum("lineWidth", 3, 1, 12),
            3: vNum("glowSpread", 95, 10, 170),
            4: vNum("threshold", 34, 6, 88),
            5: col,
            6: 24
          });
          try {
            var vg = l.effect.addProperty("ec.generate.vegas");
            vg.property(1).setValue(1);
            vg.property(14).setValue(vNum("segments", 6, 1, 24));
            vg.property(17).expression = "time * 95;";
            vg.property(21).setValue(col);
            vg.property(22).setValue(vNum("lineWidth", 3, 1, 12));
          } catch (ignore) {}
        }
        return "Applied Tracery Neon Circuit Contour Tracer.";
      }
    },
    {
      id: "vfx_sapphire_glint",
      name: "Sapphire S_Glint Star Diffraction Spike",
      category: "Trending & VFX",
      kind: "burst",
      role: "Sapphire",
      colors: [C.accent, C.amber],
      desc: "Boris FX Sapphire S_Glint style optical 4/6/8-point diamond & star diffraction spikes erupting across specular highlights.",
      guide: {
        summary: "Adds shimmering anamorphic/camera-lens diffraction star streaks onto bright lamps, chrome edges, eyes, jewelry, or neon signs.",
        layersInfo: "Applies ecfx.sapphire-glint.wasm star diffraction shader cleanly onto target layers.",
        howToUse: "Choose Star Geometry (4-Point, 6-Point Iris, 8-Point Cinema, Diamond Cross), Threshold %, Spike Reach px, Brightness % & Tilt Angle.",
        proTip: "Key-frame Tilt Angle slowly (+15deg over 2s) on concert or city night footage for shimmering film-filter sparkle!"
      },
      schema: [
        fSel("raysMode", "Glint Star Geometry", "6-Point Iris", ["4-Point Star", "6-Point Iris", "8-Point Cinema", "Diamond Cross"], "Effects & Polish"),
        fNum("threshold", "Highlight Threshold %", 72, 35, 96, 2, "Effects & Polish"),
        fNum("rayLength", "Spike Reach px", 28, 4, 60, 2, "Effects & Polish"),
        fNum("intensity", "Glint Brightness %", 155, 20, 250, 5, "Effects & Polish"),
        fColor("tintColor", "Iridescent Tint", "#BAE6FD"),
        fNum("rotation", "Star Angle deg", 18, -180, 180, 3, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var mIdx = vSelIndex("raysMode", ["4-Point Star", "6-Point Iris", "8-Point Cinema", "Diamond Cross"], 1);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.sapphire-glint", {
            1: mIdx,
            2: vNum("threshold", 72, 35, 96),
            3: vNum("rayLength", 28, 4, 60),
            4: vNum("intensity", 155, 20, 250),
            5: vColRgba("tintColor", "#BAE6FD"),
            6: vNum("rotation", 18, -180, 180)
          });
        }
        return "Applied Sapphire Star Diffraction Spike Glints.";
      }
    },
    {
      id: "vfx_sapphire_rays",
      name: "Sapphire S_Rays + Organic S_Shake Combo",
      category: "Trending & VFX",
      kind: "burst",
      role: "Sapphire",
      colors: [C.amber, C.pink],
      desc: "Combines Sapphire volumetric edge rays + diamond specular glints + organic low-frequency camera drift shake.",
      guide: {
        summary: "Adds dramatic concert/music-video glow shafts, star flares, and subtle handheld S_Shake camera motion in 1 click.",
        layersInfo: "Stacks ecfx.sunburst-rays + ecfx.sapphire-glint + smooth handheld Position wiggle expression with safe overscan.",
        howToUse: "Dial Ray Glow Boost %, Origin X/Y %, Ray Color, Handheld Shake px & Overscan Scale %.",
        proTip: "Great for climax drops, cars/concerts, and energetic neon city night montage shots!"
      },
      schema: [
        fColor("beamCol", "Ray & Glint Color", "#FDE047"),
        fNum("rayBoost", "Volumetric Ray Boost %", 135, 20, 250, 5, "Effects & Polish"),
        fNum("glintAmt", "Star Glint %", 110, 0, 220, 5, "Effects & Polish"),
        fNum("ox", "Ray Center X %", 50, 0, 100, 2, "Layout & Motion"),
        fNum("oy", "Ray Center Y %", 34, 0, 100, 2, "Layout & Motion"),
        fNum("shakePx", "S_Shake Drift px", 12, 0, 45, 1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var col = vColRgba("beamCol", "#FDE047");
        var rb = vNum("rayBoost", 135, 20, 250);
        var ga = vNum("glintAmt", 110, 0, 220);
        var sh = vNum("shakePx", 12, 0, 45);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          safeAddEffect(l, "ecfx.sunburst-rays", { 1: 42, 2: 65, 3: rb, 4: col, 5: vNum("ox", 50, 0, 100), 6: vNum("oy", 34, 0, 100), 7: 90 });
          if (ga > 0) safeAddEffect(l, "ecfx.sapphire-glint", { 1: 0, 2: 76, 3: 24, 4: ga, 5: col, 6: 15 });
          if (sh > 0) {
            offsetVec2Prop(l.transform.scale, 6, 6);
            l.transform.position.expression = "wiggle(1.8, " + sh + ");";
          }
        }
        return "Applied Sapphire S_Rays + S_Shake Combo.";
      }
    },
    {
      id: "vfx_bcc_damaged_tv",
      name: "Continuum BCC Damaged Broadcast TV",
      category: "Trending & VFX",
      kind: "glitch",
      role: "Continuum BCC",
      colors: [C.pink, C.accent],
      desc: "Boris FX Continuum Damaged TV look: analog scan drift, chroma RGB slice tearing, block glitch + directional blur interference.",
      guide: {
        summary: "Synthesizes heavy disrupted broadcast television interference pairing analog CRT curvature with digital packet glitches.",
        layersInfo: "Stacks ecfx.vhs-crt scan warp + ecfx.glitch-blocks slice tear + ec.blur.directional horizontal interference blur.",
        howToUse: "Dial VHS Wobble %, Glitch Block Tear %, Scanline Density, Horizontal Smear px & Interference Mix %.",
        proTip: "Key-frame Interference Blur px up to 40px for 4 frames right across hard scene transitions!"
      },
      schema: [
        fNum("wobble", "Broadcast Tape Wobble", 42, 0, 100, 2, "Effects & Polish"),
        fNum("glitchAmt", "Digital Slice Tear %", 38, 0, 100, 2, "Effects & Polish"),
        fNum("scanlines", "CRT Scanlines %", 55, 0, 100, 5, "Effects & Polish"),
        fNum("smearPx", "Horizontal Smear px", 12, 0, 60, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var wb = vNum("wobble", 42, 0, 100);
        var gl = vNum("glitchAmt", 38, 0, 100);
        var sc = vNum("scanlines", 55, 0, 100);
        var sm = vNum("smearPx", 12, 0, 60);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.vhs-crt", { 1: wb, 2: gl * 0.8, 3: 32, 4: sc, 5: 18, 6: 22 });
          if (gl > 0) safeAddEffect(ls[i], "ecfx.glitch-blocks", { 1: gl, 2: 24, 3: 18, 4: 12, 5: 0 });
          if (sm > 0) {
            try {
              var db = ls[i].effect.addProperty("ec.blur.directional");
              db.property(1).setValue(90);
              db.property(2).setValue(sm);
            } catch (ignore) {}
          }
        }
        return "Applied Continuum BCC Damaged Broadcast TV.";
      }
    },
    {
      id: "vfx_cosmo_skin_beauty",
      name: "Cosmo II Skin Smooth & Beauty Retouch",
      category: "Trending & VFX",
      kind: "cine",
      role: "Cosmo II",
      colors: [[0.98, 0.76, 0.62, 1], C.pink],
      desc: "Magic Bullet Cosmo style skin-hue weighted bilateral retouch smoothing complexion evenly while preserving crisp eyes, eyelashes & hair.",
      guide: {
        summary: "Flattering beauty retouch for talking-head videos, portraits, and vlogs using skin-tone detection rather than blanket blur.",
        layersInfo: "Applies ecfx.cosmo-beauty.wasm bilateral beauty shader onto target clip(s).",
        howToUse: "Dial Skin Smoothness %, Golden Warmth, Micro Detail Preserve % (eyes/hair sharpness), Soft Highlight Glow %, Skin Focus % & Mix %.",
        proTip: "Keep Micro Detail Preserve around 60-75% so faces stay natural & filmic without looking artificial!"
      },
      schema: [
        fNum("smoothness", "Skin Smoothness %", 58, 0, 100, 2, "Effects & Polish"),
        fNum("warmth", "Skin Warmth Tone", 26, -50, 80, 2, "Effects & Polish"),
        fNum("detailKeep", "Eye/Hair Detail Keep %", 70, 0, 100, 2, "Effects & Polish"),
        fNum("glowSoft", "Soft Highlight Glow %", 24, 0, 100, 2, "Effects & Polish"),
        fNum("skinSens", "Skin Hue Sensitivity %", 68, 0, 100, 2, "Effects & Polish"),
        fNum("mix", "Blend Mix %", 100, 0, 100, 5, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cosmo-beauty", {
            1: vNum("smoothness", 58, 0, 100),
            2: vNum("warmth", 26, -50, 80),
            3: vNum("detailKeep", 70, 0, 100),
            4: vNum("glowSoft", 24, 0, 100),
            5: vNum("skinSens", 68, 0, 100),
            6: vNum("mix", 100, 0, 100)
          });
        }
        return "Applied Cosmo II Skin Smooth & Beauty Retouch.";
      }
    },
    {
      id: "vfx_sapphire_flare_lens",
      name: "Sapphire Anamorphic Optical Lens Flare",
      category: "Trending & VFX",
      kind: "burst",
      role: "Sapphire Flare",
      colors: [C.accent, C.amber],
      desc: "Stacks optical Lens Flare + horizontal anamorphic streaks + 4-point star diffraction spikes for high-budget cinema camera glare.",
      guide: {
        summary: "Combines multi-element optical lens flare halos with widescreen horizontal sci-fi streaks.",
        layersInfo: "Stacks ec.generate.lensflare + ecfx.anamorphic-streak + ecfx.sapphire-glint onto clip(s).",
        howToUse: "Position Flare X/Y %, dial Lens Brightness %, Horizontal Streak Length %, Glint Strength & Tint Color.",
        proTip: "Slowly animate Streak Intensity / Flare Center X as the camera pans past bright lamps or sunlight!"
      },
      schema: [
        fNum("fxPct", "Flare Center X %", 72, 5, 95, 2, "Layout & Motion"),
        fNum("fyPct", "Flare Center Y %", 28, 5, 95, 2, "Layout & Motion"),
        fNum("lensBright", "Optical Flare Brightness %", 85, 0, 160, 5, "Effects & Polish"),
        fNum("streakLen", "Anamorphic Streak Len %", 145, 20, 250, 5, "Effects & Polish"),
        fNum("glintAmt", "Star Glint Boost %", 120, 0, 240, 5, "Effects & Polish"),
        fColor("flareCol", "Anamorphic Tint", "#38BDF8")
      ],
      apply: function () {
        var c = activeComp();
        var fxX = c.width * (vNum("fxPct", 72, 5, 95) / 100.0);
        var fxY = c.height * (vNum("fyPct", 28, 5, 95) / 100.0);
        var lb = vNum("lensBright", 85, 0, 160);
        var sl = vNum("streakLen", 145, 20, 250);
        var ga = vNum("glintAmt", 120, 0, 240);
        var col = vColRgba("flareCol", "#38BDF8");
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          if (lb > 0) {
            try {
              var lf = l.effect.addProperty("ec.generate.lensflare");
              lf.property(1).setValue([fxX, fxY]);
              lf.property(2).setValue(lb);
              lf.property(4).setValue(35);
            } catch (ignore) {}
          }
          safeAddEffect(l, "ecfx.anamorphic-streak", { 1: 72, 2: sl, 3: 115, 5: col });
          if (ga > 0) safeAddEffect(l, "ecfx.sapphire-glint", { 1: 0, 2: 78, 3: 24, 4: ga, 5: col, 6: 0 });
        }
        return "Applied Sapphire Anamorphic Optical Lens Flare.";
      }
    },
    {
      id: "vfx_long_shadow",
      name: "2D Directional / Radial Long Shadow",
      category: "Trending & VFX",
      kind: "extrude",
      role: "Stylized Shadow",
      colors: [C.pink, C.bg],
      desc: "Alpha-channel raymarched directional or radial vanishing-point long shadow with two-stop gradient tinting and smooth decay.",
      guide: {
        summary: "Extrudes bold graphic flat/gradient shadows behind text, logos, and cutouts in either parallel or perspective radial modes.",
        layersInfo: "Applies compiled ecfx.long-shadow WASM shader directly on selected transparent/text/shape layer(s).",
        howToUse: "Pick Directional Angle or Radial Vanishing Point, dial Length px & Softness, and choose Start/End shadow colors.",
        proTip: "Great on kinetic headline text layers and social sticker cutouts for modern motion-graphic depth."
      },
      schema: [
        fSel("shadowMode", "Shadow Mode", "Directional Angle", ["Directional Angle", "Radial Vanishing Point"], "Effects & Polish"),
        fNum("angleDeg", "Angle / Origin deg", 135, -180, 360, 5, "Effects & Polish"),
        fNum("lengthPx", "Shadow Length px", 58, 0, 220, 2, "Effects & Polish"),
        fNum("softness", "Softness %", 24, 0, 100, 2, "Advanced Tuning"),
        fColor("startCol", "Shadow Start Color", "#0D1224"),
        fColor("endCol", "Shadow End Color", "#5C26B8"),
        fNum("decay", "Opacity Decay %", 72, 0, 100, 2, "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Directional Angle", "Radial Vanishing Point"];
        var p = {
          1: vSelIndex("shadowMode", opts, 0),
          2: vNum("angleDeg", 135, -180, 360),
          3: vNum("lengthPx", 58, 0, 220),
          4: vNum("softness", 24, 0, 100),
          5: vColRgba("startCol", "#0D1224"),
          6: vColRgba("endCol", "#5C26B8"),
          7: vNum("decay", 72, 0, 100),
          8: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.long-shadow", p);
        return "Applied 2D Directional / Radial Long Shadow.";
      }
    },
    {
      id: "vfx_rim_light_3d",
      name: "3D Alpha Rim Relighting",
      category: "Trending & VFX",
      kind: "burst",
      role: "3D Relighting",
      colors: [C.accent, C.mint],
      desc: "Computes Sobel surface normals from alpha/luma heightfields for Blinn-Phong directional point relighting and rim highlights.",
      guide: {
        summary: "Adds glossy 3D metallic edge bevel lighting and customizable colored rim highlights around any text, icon, or cutout.",
        layersInfo: "Applies compiled ecfx.rim-light-3d WASM shader directly on selected layer(s).",
        howToUse: "Move Light X/Y % and Light Depth Z, tune Bevel Depth and Specular Shininess, and pick a glowing Rim Color.",
        proTip: "Keyframing Light X % from 10% -> 90% sweeps realistic studio 3D rim light glints across typography."
      },
      schema: [
        fNum("lightX", "Light X %", 22, 0, 100, 2, "Layout & Motion"),
        fNum("lightY", "Light Y %", 24, 0, 100, 2, "Layout & Motion"),
        fNum("bevel", "Bevel Depth", 54, 4, 100, 2, "Layout & Motion"),
        fColor("rimColor", "Rim Light Color", "#38C7FF"),
        fNum("lightZ", "Light Depth Z", 65, 10, 200, 5, "Advanced Tuning"),
        fNum("shininess", "Specular Shininess", 68, 4, 128, 2, "Advanced Tuning"),
        fNum("ambient", "Ambient Fill %", 82, 0, 150, 2, "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vNum("lightX", 22, 0, 100),
          2: vNum("lightY", 24, 0, 100),
          3: vNum("lightZ", 65, 10, 200),
          4: vNum("bevel", 54, 4, 100),
          5: vNum("shininess", 68, 4, 128),
          6: vColRgba("rimColor", "#38C7FF"),
          7: vNum("ambient", 82, 0, 150),
          8: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.rim-light-3d", p);
        return "Applied 3D Alpha Rim Relighting.";
      }
    },
    {
      id: "vfx_glass_refraction",
      name: "Apple Liquid Glass Refraction",
      category: "Trending & VFX",
      kind: "glass",
      role: "Liquid Glass",
      colors: [C.accent, C.text],
      desc: "Procedural frosted, fluted rib, bubble, or faceted acrylic normal field with RGB dispersion and glossy edge specular highlights.",
      guide: {
        summary: "Recreates refractive fluted glass, liquid acrylic morphing, bubbles, and crystal facets with real spectral dispersion.",
        layersInfo: "Applies compiled ecfx.glass-refraction WASM shader onto background plates or UI frosted overlays.",
        howToUse: "Choose Glass Pattern (Fluted Vertical Rib / Frosted Morph / Bubble / Crystal), then tune Refraction Strength & Frosted Blur.",
        proTip: "Put over dark motion backgrounds under crisp white typography for a viral modern UI glass look."
      },
      schema: [
        fSel("pattern", "Glass Pattern", "Fluted Vertical Rib", ["Frosted Morph", "Fluted Vertical Rib", "Bubble Lenticular", "Crystal Facet"], "Effects & Polish"),
        fNum("strength", "Refraction Strength", 44, 0, 150, 2, "Effects & Polish"),
        fNum("frosted", "Frosted Blur", 16, 0, 60, 1, "Effects & Polish"),
        fNum("dispersion", "Chroma Dispersion %", 36, 0, 100, 2, "Advanced Tuning"),
        fNum("specular", "Edge Specular %", 48, 0, 100, 2, "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Frosted Morph", "Fluted Vertical Rib", "Bubble Lenticular", "Crystal Facet"];
        var p = {
          1: vSelIndex("pattern", opts, 1),
          2: vNum("strength", 44, 0, 150),
          3: vNum("frosted", 16, 0, 60),
          4: vNum("dispersion", 36, 0, 100),
          5: vNum("specular", 48, 0, 100),
          6: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.glass-refraction", p);
        return "Applied Apple Liquid Glass Refraction.";
      }
    },
    {
      id: "vfx_pixel_sorter",
      name: "Directional AE Pixel Sorter",
      category: "Trending & VFX",
      kind: "glitch",
      role: "Pixel Sorting",
      colors: [C.pink, C.accent],
      desc: "Rotational scanline threshold span pixel sorter by luminance, hue, saturation, or red channel with organic span jitter.",
      guide: {
        summary: "Generates iconic digital glitch melt streaks along any angle using native WASM scanline pixel sorting.",
        layersInfo: "Applies compiled ecfx.pixel-sorter WASM shader directly on selected layer(s).",
        howToUse: "Dial Threshold Low/High to pick which tones melt, spin Sort Angle deg, and adjust Max Span px.",
        proTip: "Animating Threshold Low downward makes pixel drips grow smoothly across frames without glitching skin shadows."
      },
      schema: [
        fSel("sortKey", "Sort Key", "Luminance", ["Luminance", "Hue", "Saturation", "Red Channel"], "Effects & Polish"),
        fNum("threshLow", "Threshold Low %", 22, 0, 100, 1, "Effects & Polish"),
        fNum("threshHigh", "Threshold High %", 84, 0, 100, 1, "Effects & Polish"),
        fNum("angleDeg", "Sort Angle deg", 90, -180, 360, 5, "Effects & Polish"),
        fNum("maxSpan", "Max Span px", 160, 8, 1000, 8, "Advanced Tuning"),
        fSel("reverse", "Direction Order", "Forward (Low -> High)", ["Forward (Low -> High)", "Reverse (High -> Low)"], "Advanced Tuning"),
        fNum("jitter", "Random Jitter %", 18, 0, 100, 1, "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var keys = ["Luminance", "Hue", "Saturation", "Red Channel"];
        var rev = ["Forward (Low -> High)", "Reverse (High -> Low)"];
        var p = {
          1: vSelIndex("sortKey", keys, 0),
          2: vNum("threshLow", 22, 0, 100),
          3: vNum("threshHigh", 84, 0, 100),
          4: vNum("angleDeg", 90, -180, 360),
          5: vNum("maxSpan", 160, 8, 1000),
          6: vSelIndex("reverse", rev, 0),
          7: vNum("jitter", 18, 0, 100),
          8: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.pixel-sorter", p);
        return "Applied Directional AE Pixel Sorter.";
      }
    },
    {
      id: "vfx_risograph_print",
      name: "Risograph Screenprint Offset",
      category: "Trending & VFX",
      kind: "paper",
      role: "Editorial Print",
      colors: [[0.96, 0.22, 0.42, 1], [0.05, 0.46, 0.90, 1]],
      desc: "3-plate spot-ink separation with stochastic stipple screening, subtractive soy-ink overprinting & plate misregistration.",
      guide: {
        summary: "Transforms video or collage plates into tactile indie zine risograph screenprints with overprint ink plates.",
        layersInfo: "Applies compiled ecfx.risograph-print WASM shader directly on selected layer(s).",
        howToUse: "Dial Plate Offset px for misregistration misalignment, Stipple Grain %, Paper Tooth %, and customize 3 Soy Ink colors.",
        proTip: "Switch Mix to 80% on mixed-media documentary frames for rich paper-stock ink saturation without losing subtle shadows."
      },
      schema: [
        fNum("offsetPx", "Plate Offset px", 4.5, 0, 24, 0.5, "Effects & Polish"),
        fNum("stipple", "Stipple Grain %", 48, 0, 100, 2, "Effects & Polish"),
        fNum("paper", "Paper Tooth %", 36, 0, 100, 2, "Effects & Polish"),
        fColor("ink1", "Ink Plate 1 (Mid)", "#F5386B"),
        fColor("ink2", "Ink Plate 2 (Shadow)", "#0D75E6"),
        fColor("ink3", "Ink Plate 3 (Highlight)", "#FAC71F"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var p = {
          1: vColRgba("ink1", "#F5386B"),
          2: vColRgba("ink2", "#0D75E6"),
          3: vColRgba("ink3", "#FAC71F"),
          4: vNum("offsetPx", 4.5, 0, 24),
          5: vNum("stipple", 48, 0, 100),
          6: vNum("paper", 36, 0, 100),
          7: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.risograph-print", p);
        return "Applied Risograph Screenprint Offset.";
      }
    },
    {
      id: "vfx_slit_scan",
      name: "Slit-Scan Pixel Stretch",
      category: "Trending & VFX",
      kind: "glitch",
      role: "Optical Warp",
      colors: [C.accent, C.pink],
      desc: "Pixel-stretch curtain smears and undulating optical slit-scan warps in horizontal, vertical, diagonal, or radial tunnel profiles.",
      guide: {
        summary: "Creates viral editorial smear curtains and undulating optical silk-ribbon warps in 1 click.",
        layersInfo: "Applies compiled ecfx.slit-scan WASM shader directly on selected layer(s).",
        howToUse: "Choose Scan Mode, set Split Position % where stretching starts, dial Stretch Amount and Wave Curve.",
        proTip: "Animating Split Position % smoothly across a shot produces seamless modern motion-poster smear reveals."
      },
      schema: [
        fSel("scanMode", "Scan Mode", "Horizontal Curtain", ["Horizontal Curtain", "Vertical Waterfall", "Diagonal Prism", "Radial Tunnel"], "Effects & Polish"),
        fNum("splitPos", "Split Position %", 48, 0, 100, 1, "Effects & Polish"),
        fNum("stretch", "Stretch Amount %", 78, 0, 150, 2, "Effects & Polish"),
        fNum("wave", "Wave Curve %", 28, 0, 100, 2, "Advanced Tuning"),
        fSel("mirror", "Edge Wrap", "Mirror Fold", ["Clamp Hold", "Mirror Fold"], "Advanced Tuning"),
        fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var modes = ["Horizontal Curtain", "Vertical Waterfall", "Diagonal Prism", "Radial Tunnel"];
        var mirs = ["Clamp Hold", "Mirror Fold"];
        var p = {
          1: vSelIndex("scanMode", modes, 0),
          2: vNum("splitPos", 48, 0, 100),
          3: vNum("stretch", 78, 0, 150),
          4: vNum("wave", 28, 0, 100),
          5: vSelIndex("mirror", mirs, 1),
          6: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.slit-scan", p);
        return "Applied Slit-Scan Pixel Stretch.";
      }
    },
    {
      id: "vfx_burning_paper_edge",
      name: "Burning Paper Charred Edge Burn",
      category: "Trending & VFX",
      kind: "streak",
      role: "Procedural Burn VFX",
      colors: [[0.98, 0.44, 0.08, 1], [0.16, 0.12, 0.10, 1]],
      desc: "Animates organic fBm fire creeping across photos, title cards, or archival footage with hot orange embers, charred ash & heat shimmer.",
      guide: {
        summary: "Burns holes or creeping charred edges into any layer procedurally using compiled WebAssembly noise.",
        layersInfo: "Applies compiled ecfx.burning-paper WASM shader onto selected clip(s) or keyframes Burn Progress %.",
        howToUse: "Dial Burn Progress %, choose Burn Direction (Left -> Right / Center Out / Edge Inward), Ember Width & Glow.",
        proTip: "Keyframing Burn Progress from 0% to 45% turns any historical newspaper card into an authentic burning archive piece."
      },
      schema: [
        fHint(fNum("progress", "Burn Progress %", 34, 0, 100, 1, "Effects & Polish"), true, "Controls how far the fire front burns through the layer."),
        fHint(fSel("direction", "Burn Direction", "Edge Inward", ["Left -> Right", "Center Out", "Bottom -> Top", "Edge Inward"], "Effects & Polish"), true, "Direction the fire front eats away the layer."),
        fHint(fNum("emberGlow", "Ember Glow %", 175, 0, 300, 5, "Effects & Polish"), true, "Brightness of the glowing orange-white fire edge."),
        fHint(fNum("charWidth", "Char Rim Width", 20, 0, 60, 1, "Effects & Polish"), true, "Width of blackened charred ash trailing ahead of embers."),
        fHint(fNum("noiseScale", "Flame Roughness", 10, 1, 40, 1, "Effects & Polish"), true, "Organic irregularity scale of the burning front."),
        fHint(fNum("emberWidth", "Ember Width px", 14, 2, 60, 1, "Advanced Tuning"), false, "Pixel thickness of glowing ignition edge."),
        fHint(fNum("shimmer", "Heat Shimmer", 28, 0, 100, 2, "Advanced Tuning"), false, "Convection heat distortion warping pixels near flame."),
        fHint(fNum("seed", "Random Seed", 42, 1, 999, 1, "Advanced Tuning"), false, "Changes procedural noise burn shape.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var dirs = ["Left -> Right", "Center Out", "Bottom -> Top", "Edge Inward"];
        var p = {
          1: vNum("progress", 34, 0, 100),
          2: vSelIndex("direction", dirs, 3),
          3: vNum("noiseScale", 10, 1, 40),
          4: vNum("emberWidth", 14, 2, 60),
          5: vNum("emberGlow", 175, 0, 300),
          6: vNum("charWidth", 20, 0, 60),
          7: vNum("shimmer", 28, 0, 100),
          8: vNum("seed", 42, 1, 999)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.burning-paper", p);
        return "Applied Burning Paper Charred Edge Burn.";
      }
    },
    {
      id: "vfx_fire_explosion_blast",
      name: "Volumetric Fireball Explosion Overlay",
      category: "Trending & VFX",
      kind: "burst",
      role: "Explosion VFX",
      colors: [[1.0, 0.54, 0.12, 1], [0.92, 0.16, 0.08, 1]],
      desc: "Animated procedural turbulent fireball blast exploding from CTI with flying ember sparks, flash burst & optional shockwave ring.",
      guide: {
        summary: "Adds a zero-stock-footage procedural 4K-ready fireball explosion right at your playhead cut point.",
        layersInfo: "Keyframes compiled ecfx.fire-explosion Blast Progress 0->100% from CTI (+ optional ecfx.shockwave-blast ring).",
        howToUse: "Move CTI where explosion erupts, tune Blast Scale %, Spark Density, Origin X/Y %, and Explosion Speed x.",
        proTip: "Set Composite Mode to 'Fireball Only (Alpha)' when stacking over an isolated foreground character layer."
      },
      schema: [
        fHint(fNum("blastScale", "Blast Scale %", 95, 10, 200, 5, "Layout & Motion"), true, "Resizes the exploding fireball cloud radius."),
        fHint(fNum("sparks", "Spark Density %", 70, 0, 100, 2, "Effects & Polish"), true, "Amount of high-velocity flying fire sparks."),
        fHint(fNum("flash", "Impact Flash %", 85, 0, 200, 5, "Effects & Polish"), true, "Bright blast flash illuminating early frames."),
        fHint(fNum("animSpeed", "Explosion Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"), true, "Playback speed of expanding blast wave."),
        fHint(fBool("addShockwave", "Add Shockwave Ring", true), true, "Adds an expanding pressure shockwave ring right around ignition."),
        fHint(fNum("originX", "Origin X %", 50, 0, 100, 1, "Advanced Tuning"), false, "Horizontal epicenter coordinate %."),
        fHint(fNum("originY", "Origin Y %", 56, 0, 100, 1, "Advanced Tuning"), false, "Vertical epicenter coordinate %."),
        fHint(fNum("turbulence", "Fire Turbulence", 90, 10, 200, 5, "Advanced Tuning"), false, "Fbm curl distortion detail inside flames."),
        fHint(fSel("compMode", "Composite Mode", "Screen Over Footage", ["Screen Over Footage", "Fireball Only (Alpha)"], "Advanced Tuning"), false, "Blend directly over clip or render isolated fireball alpha.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var modes = ["Screen Over Footage", "Fireball Only (Alpha)"];
        var dur = speedDur(1.05);
        var useRing = vBool("addShockwave", true);
        var ox = vNum("originX", 50, 0, 100);
        var oy = vNum("originY", 56, 0, 100);
        var p = {
          2: ox,
          3: oy,
          4: vNum("blastScale", 95, 10, 200),
          5: vNum("turbulence", 90, 10, 200),
          6: vNum("sparks", 70, 0, 100),
          7: vNum("flash", 85, 0, 200),
          8: vSelIndex("compMode", modes, 0)
        };
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.fire-explosion", p);
          fx.property(1).setValueAtTime(t0, 0);
          fx.property(1).setValueAtTime(t0 + dur * 0.35, 38);
          fx.property(1).setValueAtTime(t0 + dur, 100);
          if (useRing) {
            var sw = safeAddEffect(ls[i], "ecfx.shockwave-blast", { 2: ox, 3: oy, 4: 18, 5: 65, 6: 45, 7: 55, 8: 100 });
            sw.property(1).setValueAtTime(t0, 0);
            sw.property(1).setValueAtTime(t0 + dur * 0.65, 100);
          }
        }
        return "Applied Volumetric Fireball Explosion Overlay from CTI.";
      }
    },
    {
      id: "vfx_lightning_arc_strike",
      name: "Branching Electric Lightning Strike",
      category: "Trending & VFX",
      kind: "neon",
      role: "Lightning VFX",
      colors: [C.accent, [0.95, 0.98, 1.0, 1]],
      desc: "Animated fractal midpoint-displacement lightning bolts with forked branches or electric contour edge aura crackling at high FPS.",
      guide: {
        summary: "Draws living high-voltage electric bolts arcing between two points or surging around object/text outlines.",
        layersInfo: "Applies compiled ecfx.lightning-arc WASM generator onto selected layer(s).",
        howToUse: "Choose Point-to-Point or Edge Aura mode, set Bolt Jitter, Core Width px, Glow Color & Flicker Speed.",
        proTip: "Use 'Edge Aura' on masked characters or glowing text logos paired with Electric Lightning Snap SFX."
      },
      schema: [
        fHint(fSel("arcMode", "Arc Mode", "Point-to-Point", ["Point-to-Point", "Edge Aura"], "Effects & Polish"), true, "Arc bolts across screen points or energize bright/cutout contours."),
        fHint(fNum("jitter", "Bolt Jaggedness %", 55, 0, 100, 2, "Effects & Polish"), true, "Fractal midpoint displacement amplitude."),
        fHint(fNum("branches", "Fork Branches (0-6)", 3, 0, 6, 1, "Effects & Polish"), true, "Number of secondary forked lightning branches."),
        fHint(fNum("coreWidth", "Bolt Core Width px", 4, 1, 16, 0.5, "Effects & Polish"), true, "Thickness of white-hot electric core."),
        fHint(fColor("accentColor", "Electric Corona Color", "#47B8FF"), true, "Outer plasma halo tint around white core."),
        fHint(fNum("startX", "Start X %", 18, 0, 100, 1, "Advanced Tuning"), false, "Bolt origin horizontal coordinate %."),
        fHint(fNum("startY", "Start Y %", 24, 0, 100, 1, "Advanced Tuning"), false, "Bolt origin vertical coordinate %."),
        fHint(fNum("endX", "End X %", 82, 0, 100, 1, "Advanced Tuning"), false, "Bolt target horizontal coordinate %."),
        fHint(fNum("endY", "End Y %", 76, 0, 100, 1, "Advanced Tuning"), false, "Bolt target vertical coordinate %."),
        fHint(fNum("flicker", "Flicker Speed Hz", 18, 0, 60, 1, "Advanced Tuning"), false, "How rapidly fractal shapes re-seed per second.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var modes = ["Point-to-Point", "Edge Aura"];
        var p = {
          1: vSelIndex("arcMode", modes, 0),
          2: vNum("startX", 18, 0, 100),
          3: vNum("startY", 24, 0, 100),
          4: vNum("endX", 82, 0, 100),
          5: vNum("endY", 76, 0, 100),
          6: vNum("jitter", 55, 0, 100),
          7: vNum("branches", 3, 0, 6),
          8: vNum("coreWidth", 4, 1, 16),
          9: vColRgba("accentColor", "#47B8FF"),
          10: vNum("flicker", 18, 0, 60)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.lightning-arc", p);
        return "Applied Branching Electric Lightning Strike.";
      }
    },
    {
      id: "vfx_smoke_mist_atmosphere",
      name: "Volumetric Smoke & Cinematic Ground Fog",
      category: "Trending & VFX",
      kind: "cine",
      role: "Atmospheric VFX",
      colors: [[0.76, 0.84, 0.92, 1], [0.10, 0.14, 0.20, 1]],
      desc: "Curl-noise billowing smoke plumes, pooling floor mist, or drifting atmospheric haze with scene highlight light-wrap.",
      guide: {
        summary: "Adds volumetric drifting mist, low floor fog, or smoke plumes blended seamlessly with scene highlights.",
        layersInfo: "Applies compiled ecfx.smoke-mist WASM shader directly on selected clip or overlay solid.",
        howToUse: "Choose Plume, Ground Fog, or Ambient Haze, adjust Density %, Wind Speed, Tint & Highlight Wrap %.",
        proTip: "Set Smoke Mode to 'Ground Fog' with a warm sunset tint over landscapes for instant theatrical depth."
      },
      schema: [
        fHint(fSel("smokeMode", "Smoke Mode", "Ground Fog", ["Plume", "Ground Fog", "Ambient Haze"], "Effects & Polish"), true, "Switch between rising smoke plume, lower floor fog, or full atmospheric mist."),
        fHint(fNum("density", "Smoke Density %", 72, 0, 150, 2, "Effects & Polish"), true, "Thickness of volumetric smoke wisps."),
        fHint(fNum("driftSpeed", "Wind Drift Speed", 28, 0, 100, 2, "Effects & Polish"), true, "Animation speed of curl-noise billowing drift."),
        fHint(fColor("smokeTint", "Smoke Tint", "#D1DEEF"), true, "Ambient scatter color of fog or smoke."),
        fHint(fNum("mix", "Mix %", 100, 0, 100, 2, "Effects & Polish"), true, "Overall mist blend strength."),
        fHint(fNum("smokeScale", "Plume Scale %", 70, 10, 200, 5, "Advanced Tuning"), false, "Noise scale size of cloud billows."),
        fHint(fNum("windAngle", "Wind Direction deg", 15, -180, 180, 5, "Advanced Tuning"), false, "Directional drift angle."),
        fHint(fNum("hlWrap", "Highlight Wrap %", 40, 0, 100, 2, "Advanced Tuning"), false, "Allows bright scene lights to shine through mist wisps.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var modes = ["Plume", "Ground Fog", "Ambient Haze"];
        var p = {
          1: vSelIndex("smokeMode", modes, 1),
          2: vNum("density", 72, 0, 150),
          3: vNum("smokeScale", 70, 10, 200),
          4: vNum("driftSpeed", 28, 0, 100),
          5: vNum("windAngle", 15, -180, 180),
          6: vColRgba("smokeTint", "#D1DEEF"),
          7: vNum("hlWrap", 40, 0, 100),
          8: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.smoke-mist", p);
        return "Applied Volumetric Smoke & Ground Fog.";
      }
    },
    {
      id: "vfx_particles_weather_pro",
      name: "Cinematic Rain, Fire Sparks & Dust Motes",
      category: "Trending & VFX",
      kind: "cine",
      role: "Weather & Particles",
      colors: [C.accent, C.amber],
      desc: "3-plane parallax procedural particles (Rain streaks, rising Fire Sparks, soft Snowfall, or glowing bokeh Dust Motes) zero-stock required.",
      guide: {
        summary: "Generates multi-depth parallax weather & cinematic particles with foreground bokeh lens blur.",
        layersInfo: "Applies compiled ecfx.particles-pro WASM particle engine onto selected layer(s).",
        howToUse: "Choose Rain, Fire Sparks, Snow, or Dust Motes, adjust Density %, Speed, Streak Length & Foreground Bokeh %.",
        proTip: "Dust Motes at Density 45% + Depth Bokeh 65% gives moody indoor documentary rooms effortless floating dust depth."
      },
      schema: [
        fHint(fSel("preset", "Particle Preset", "Rain", ["Rain", "Fire Sparks", "Snow", "Dust Motes"], "Effects & Polish"), true, "Choose weather/particle physics profile."),
        fHint(fNum("density", "Particle Density %", 68, 0, 100, 2, "Effects & Polish"), true, "Amount of spawned particles across depth layers."),
        fHint(fNum("speed", "Velocity Speed %", 75, 0, 200, 5, "Effects & Polish"), true, "Particle fall, rise, or floating drift speed."),
        fHint(fNum("bokeh", "Foreground Bokeh %", 35, 0, 100, 2, "Effects & Polish"), true, "Soft lens defocus applied to closest foreground particles."),
        fHint(fColor("tintCol", "Particle Tint", "#D9EBFF"), true, "Particle glow hue (sparks automatically keep fiery orange-gold bias)."),
        fHint(fNum("windAngle", "Wind Angle deg", 12, -80, 80, 2, "Advanced Tuning"), false, "Diagonal wind lean angle."),
        fHint(fNum("streak", "Motion Streak %", 48, 0, 100, 2, "Advanced Tuning"), false, "Directional motion-blur streak tail length."),
        fHint(fNum("mix", "Mix %", 100, 0, 100, 2, "Advanced Tuning"), false, "Overall composite intensity.")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var opts = ["Rain", "Fire Sparks", "Snow", "Dust Motes"];
        var p = {
          1: vSelIndex("preset", opts, 0),
          2: vNum("density", 68, 0, 100),
          3: vNum("windAngle", 12, -80, 80),
          4: vNum("speed", 75, 0, 200),
          5: vNum("streak", 48, 0, 100),
          6: vNum("bokeh", 35, 0, 100),
          7: vColRgba("tintCol", "#D9EBFF"),
          8: vNum("mix", 100, 0, 100)
        };
        for (var i = 0; i < ls.length; i++) safeAddEffect(ls[i], "ecfx.particles-pro", p);
        return "Applied Cinematic Particles Pro (" + opts[vSelIndex("preset", opts, 0)] + ").";
      }
    },
    {
      id: "vfx_shockwave_beat_drop",
      name: "Shockwave Beat-Drop Distortion Ring (CTI)",
      category: "Trending & VFX",
      kind: "zoom",
      role: "Beat Impact VFX",
      colors: [C.accent, C.mint],
      desc: "Keyframes an expanding physical refraction shockwave ring with RGB chromatic aberration split right on your beat drop CTI.",
      guide: {
        summary: "Adds an energetic expanding glass pressure wave warping your clip outward at CTI on every bass hit.",
        layersInfo: "Applies compiled ecfx.shockwave-blast WASM effect and keyframes Wave Progress 0->100% starting at CTI.",
        howToUse: "Place CTI on a bass/kick drop, adjust Refraction Strength, Ring Width %, Chroma Split % & Speed x.",
        proTip: "Auto-SFX automatically stacks Pressurized Shockwave Bass Ring directly at your playhead drop!"
      },
      schema: [
        fHint(fNum("refraction", "Refraction Strength", 80, 0, 150, 2, "Effects & Polish"), true, "Intensity of radial pressure lens displacement."),
        fHint(fNum("ringWidth", "Ring Width %", 16, 2, 50, 1, "Effects & Polish"), true, "Thickness of the traveling shockwave ripple."),
        fHint(fNum("chromaSplit", "RGB Split %", 48, 0, 100, 2, "Effects & Polish"), true, "Chromatic prism separation across shockwave edge."),
        fHint(fNum("edgeGlow", "Edge Sheen %", 45, 0, 150, 2, "Effects & Polish"), true, "Optical pressure sheen gleaming around wave crest."),
        fHint(fNum("animSpeed", "Wave Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"), true, "Controls how fast the ring expands edge-to-edge."),
        fHint(fNum("originX", "Origin X %", 50, 0, 100, 1, "Advanced Tuning"), false, "Ring center X %."),
        fHint(fNum("originY", "Origin Y %", 50, 0, 100, 1, "Advanced Tuning"), false, "Ring center Y %.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var dur = speedDur(0.75);
        var p = {
          2: vNum("originX", 50, 0, 100),
          3: vNum("originY", 50, 0, 100),
          4: vNum("ringWidth", 16, 2, 50),
          5: vNum("refraction", 80, 0, 150),
          6: vNum("chromaSplit", 48, 0, 100),
          7: vNum("edgeGlow", 45, 0, 150),
          8: 100
        };
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.shockwave-blast", p);
          fx.property(1).setValueAtTime(t0, 0);
          fx.property(1).setValueAtTime(t0 + dur * 0.45, 42);
          fx.property(1).setValueAtTime(t0 + dur, 100);
        }
        return "Applied Shockwave Beat-Drop Distortion Ring at CTI.";
      }
    },

    // === TRANSITIONS (23 Fully Customizable Timeline Transitions) ===
    {
      id: "trn_whip_zoom",
      name: "Whip Zoom Cut (CTI)",
      category: "Transitions",
      kind: "zoom",
      colors: [C.accent, C.amber],
      desc: "CapCut-style radial zoom speed-blur + flash + RGB burst centered on CTI with full slider controls.",
      guide: {
        summary: "Signature CapCut / Sam Kolder speed-zoom cut centered right on your playhead cut point.",
        layersInfo: "Keyframes ecfx.whip-flash progress, radial blur, exposure flash, and RGB burst across CTI.",
        howToUse: "Move CTI to the cut frame, choose Zoom In or Zoom Out, Blur Strength, Flash & RGB Split.",
        proTip: "Put this on an Adjustment Layer spanning two clips across a cut for seamless transitions!"
      },
      schema: [
        fSel("direction", "Zoom Direction", "Zoom In", ["Zoom In", "Zoom Out"], "Layout & Motion"),
        fNum("blur", "Motion Blur", 95, 0, 200, 5, "Effects & Polish"),
        fNum("flash", "Impact Flash", 65, 0, 200, 5, "Effects & Polish"),
        fNum("rgb", "RGB Burst", 20, 0, 60, 2, "Effects & Polish"),
        fNum("animSpeed", "Cut Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var dir = vSelIndex("direction", ["Zoom In", "Zoom Out"], 0);
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.whip-flash", {
            2: dir,
            3: vNum("blur", 95, 0, 200),
            4: vNum("flash", 65, 0, 200),
            5: vNum("rgb", 20, 0, 60)
          });
          addKeyedBurst(fx.property(1), c.time, 95, 0, 6, 8, c.frameRate);
        }
        return "Keyframed Whip Zoom Cut at CTI.";
      }
    },
    {
      id: "trn_whip_left",
      name: "Directional Whip Pan (CTI)",
      category: "Transitions",
      kind: "zoom",
      colors: [C.mint, C.accent],
      desc: "High-speed horizontal/vertical camera whip pan smear + RGB split across CTI.",
      guide: {
        summary: "Edgar Wright / travel-vlog swish-pan motion blur transition without manual keyframe graphs.",
        layersInfo: "Keyframes directional ecfx.whip-flash motion smear cleanly across CTI.",
        howToUse: "Pick Whip Direction (Left, Right, Up, Down), Motion Blur strength & Flash Boost.",
        proTip: "Swipe in the same direction a person/car leaves frame for seamless match cuts!"
      },
      schema: [
        fSel("direction", "Whip Direction", "Whip Left", ["Whip Left", "Whip Right", "Whip Up", "Whip Down"], "Layout & Motion"),
        fNum("blur", "Whip Blur", 110, 0, 200, 5, "Effects & Polish"),
        fNum("flash", "Flash Boost", 45, 0, 200, 5, "Effects & Polish"),
        fNum("rgb", "RGB Split", 18, 0, 60, 2, "Effects & Polish"),
        fNum("animSpeed", "Cut Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var dir = vSelIndex("direction", ["Whip Left", "Whip Right", "Whip Up", "Whip Down"], 0) + 2;
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.whip-flash", {
            2: dir,
            3: vNum("blur", 110, 0, 200),
            4: vNum("flash", 45, 0, 200),
            5: vNum("rgb", 18, 0, 60)
          });
          addKeyedBurst(fx.property(1), c.time, 95, 0, 5, 7, c.frameRate);
        }
        return "Keyframed Directional Whip Pan at CTI.";
      }
    },
    {
      id: "trn_fade_in",
      name: "Smooth Dissolve Fade In",
      category: "Transitions",
      kind: "curve",
      colors: [C.text, C.muted],
      desc: "Smooth eased opacity fade-in over customizable duration starting at current time.",
      guide: {
        summary: "Clean filmic fade-in with customizable Bezier fade duration.",
        layersInfo: "Keyframes layer Opacity 0 -> 100% with smooth Bezier ease.",
        howToUse: "Set Fade Speed x (lower = longer cinematic fade) and apply to any selected layer.",
        proTip: "Works smoothly on overlays, text plates, B-roll cutaways, and audio visuals."
      },
      schema: [
        fNum("fadeSec", "Fade Duration sec", 0.5, 0.1, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var d = vNum("fadeSec", 0.5, 0.1, 3.0);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          ls[i].transform.opacity.setValueAtTime(t0, 0);
          ls[i].transform.opacity.setValueAtTime(t0 + d, 100);
          easeAll(ls[i].transform.opacity, 82, 74);
        }
        return "Applied " + d + "s Smooth Fade In.";
      }
    },
    {
      id: "trn_wipe_left",
      name: "Soft Linear Wipe Reveal",
      category: "Transitions",
      kind: "zoom",
      colors: [C.accent, C.text],
      desc: "Customizable directional Linear Wipe transition reveal with Wipe Angle, Feather & Speed control.",
      guide: {
        summary: "Clean directional soft-feather reveal transition along any angle.",
        layersInfo: "Applies EffectCraft's ADBE Linear Wipe effect animated 100% -> 0% from CTI with Easy-Ease curves.",
        howToUse: "Dial Wipe Angle deg (-90 Left-to-Right, 90 Right-to-Left, 180 Bottom-Up), Edge Feather px & Speed x.",
        proTip: "Use Wipe Angle = -45deg with Feather = 45px for slick editorial diagonal transitions."
      },
      schema: [
        fNum("wipeAngle", "Wipe Angle deg", -90, -180, 180, 15, "Layout & Motion"),
        fNum("feather", "Edge Feather px", 28, 0, 120, 2, "Effects & Polish"),
        fNum("animSpeed", "Wipe Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var ang = vNum("wipeAngle", -90, -180, 180);
        var fth = vNum("feather", 28, 0, 120);
        for (var i = 0; i < ls.length; i++) {
          var lw = ls[i].effect.addProperty("ADBE Linear Wipe");
          lw.property(2).setValue(ang);
          lw.property(3).setValue(fth);
          lw.property(1).setValueAtTime(t0, 100);
          lw.property(1).setValueAtTime(t0 + speedDur(0.55), 0);
          easeAll(lw.property(1), 85, 76);
        }
        return "Applied Linear Wipe (" + ang + "deg, feather " + fth + "px).";
      }
    },
    {
      id: "trn_lens_pop",
      name: "Circular Iris Lens Pop In",
      category: "Transitions",
      kind: "zoom",
      colors: [C.pink, C.accent],
      desc: "Smooth circular iris lens reveal popping open from center with adjustable speed, reverse toggle & flash.",
      guide: {
        summary: "Playful circular iris-open transition classic in creator vlogs & Kurzgesagt cuts.",
        layersInfo: "Applies CC Radial ScaleWipe animated 100% -> 0% (+ optional Entry Flash & Reverse mode).",
        howToUse: "Set Reveal Speed x, toggle Invert Iris or Lens Entry Flash.",
        proTip: "Combine with a subtle woosh sound effect right at keyframe 1."
      },
      schema: [
        fNum("animSpeed", "Reveal Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("reverseIris", "Invert Iris Direction", false, "Effects & Polish"),
        fBool("addFlash", "Lens Entry Flash", true, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var rev = vBool("reverseIris", false);
        var flash = vBool("addFlash", true);
        for (var i = 0; i < ls.length; i++) {
          var rw = ls[i].effect.addProperty("ec.transition.ccradialscalewipe");
          try { rw.property(2).setValue([c.width * 0.5, c.height * 0.5]); } catch (ignore) {}
          try { rw.property(3).setValue(rev); } catch (ignore) {}
          rw.property(1).setValueAtTime(t0, 96);
          rw.property(1).setValueAtTime(t0 + speedDur(0.50), 0);
          easeAll(rw.property(1), 86, 76);
          if (flash) {
            try {
              var ex = ls[i].effect.addProperty("ec.color.exposure");
              addKeyedBurst(ex.property(1), t0 + speedDur(0.18), 1.3, 0, 2, 6, c.frameRate);
            } catch (ignore) {}
          }
        }
        return "Applied Circular Iris Lens Pop In.";
      }
    },
    {
      id: "trn_clock_reveal",
      name: "Clock Radial Sweep Reveal",
      category: "Transitions",
      kind: "dots",
      colors: [C.mint, C.amber],
      desc: "360-degree radial clock wipe reveal with configurable Start Angle, Edge Softness & Sweep Speed.",
      guide: {
        summary: "Clean radial sweep reveal great for infographics, dials, and vintage montage cuts.",
        layersInfo: "Applies ADBE Radial Wipe animated 100% -> 0% with custom Start Angle, Softness & Ease.",
        howToUse: "Adjust Start Angle deg, Edge Feather px, Sweep Direction & Speed x.",
        proTip: "Pair with HUD Progress Ring or 35mm Countdown Leader."
      },
      schema: [
        fNum("startAngle", "Start Angle deg", 0, -180, 180, 15, "Layout & Motion"),
        fNum("feather", "Edge Feather px", 16, 0, 80, 2, "Effects & Polish"),
        fNum("animSpeed", "Sweep Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var ang = vNum("startAngle", 0, -180, 180);
        var fth = vNum("feather", 16, 0, 80);
        for (var i = 0; i < ls.length; i++) {
          var rw = ls[i].effect.addProperty("ADBE Radial Wipe");
          rw.property(2).setValue(ang);
          try { rw.property(3).setValue([c.width * 0.5, c.height * 0.5]); } catch (ignore) {}
          try { rw.property(5).setValue(fth); } catch (ignore) {}
          rw.property(1).setValueAtTime(t0, 100);
          rw.property(1).setValueAtTime(t0 + speedDur(0.65), 0);
          easeAll(rw.property(1), 85, 76);
        }
        return "Applied Clock Radial Sweep Reveal.";
      }
    },
    {
      id: "trn_whip_spin",
      name: "360° Whip Spin Blur Cut (CTI)",
      category: "Transitions",
      kind: "zoom",
      colors: [C.pink, C.amber],
      desc: "Dramatic spin rotation whip paired with radial zoom blur burst across CTI.",
      guide: {
        summary: "High-energy DJ/travel reel 360-degree spin cut synced cleanly to CTI.",
        layersInfo: "Keyframes Rotation sweep + ecfx.whip-flash radial blur peak at CTI.",
        howToUse: "Set Spin Angle deg (e.g. 180 or 360), Blur Strength, and Cut Speed x.",
        proTip: "Enable Comp Motion Blur in EffectCraft for extra silkiness on the spin!"
      },
      schema: [
        fNum("spinDeg", "Spin Rotation deg", 180, -720, 720, 45, "Layout & Motion"),
        fNum("blur", "Radial Blur", 120, 0, 200, 5, "Effects & Polish"),
        fNum("animSpeed", "Cut Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var deg = vNum("spinDeg", 180, -720, 720);
        for (var i = 0; i < ls.length; i++) {
          var r0 = ls[i].transform.rotation.value || 0;
          ls[i].transform.rotation.setValueAtTime(Math.max(0, t0 - speedDur(0.22)), r0);
          ls[i].transform.rotation.setValueAtTime(t0 + speedDur(0.24), r0 + deg);
          easeAll(ls[i].transform.rotation, 88, 88);
          var fx = safeAddEffect(ls[i], "ecfx.whip-flash", { 2: 0, 3: vNum("blur", 120, 0, 200), 4: 40, 5: 18 });
          addKeyedBurst(fx.property(1), t0, 88, 0, 6, 8, c.frameRate);
        }
        return "Keyframed 360° Whip Spin Blur Cut.";
      }
    },
    {
      id: "trn_burn_leak",
      name: "Film Burn Light-Leak Cut (CTI)",
      category: "Transitions",
      kind: "swatch",
      colors: [[0.98, 0.48, 0.12, 1], [1.0, 0.92, 0.56, 1]],
      desc: "Analog 16mm film burn orange/gold light-leak flare surging smoothly over a cut at CTI.",
      guide: {
        summary: "Organic warm film-burn flash transition widely used in music videos, travel & vintage vlogs.",
        layersInfo: "Keyframes ecfx.kolder-glow leak + bloom peaking at CTI.",
        howToUse: "Pick Flare Color, Peak Brightness %, Angle deg, and Speed x.",
        proTip: "Put on a top Adjustment Layer overlapping 2 clips at CTI for a pro analog reel splice!"
      },
      schema: [
        fColor("leakColor", "Burn Flare Color", "#FF7A18"),
        fNum("peakLeak", "Burn Intensity %", 100, 20, 100, 5, "Effects & Polish"),
        fNum("angle", "Sweep Angle deg", 25, 0, 360, 5, "Layout & Motion"),
        fNum("animSpeed", "Burn Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var pk = vNum("peakLeak", 100, 20, 100);
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.kolder-glow", {
            3: vColRgba("leakColor", "#FF7A18"),
            5: vNum("angle", 25, 0, 360)
          });
          addKeyedBurst(fx.property(1), c.time, pk, 0, 5, 10, c.frameRate);
          addKeyedBurst(fx.property(2), c.time, pk, 0, 5, 10, c.frameRate);
        }
        return "Keyframed Film Burn Light-Leak Cut at CTI.";
      }
    },
    {
      id: "trn_glitch_tear",
      name: "Glitch Tear Cut (CTI)",
      category: "Transitions",
      kind: "glitch",
      colors: [C.mint, C.pink],
      desc: "Sharp digital glitch tear + pixel sort + RGB split spike right across CTI.",
      guide: {
        summary: "Snappy cyberpunk/EDM digital cut burst surging into glitch blocks right on the cut.",
        layersInfo: "Keyframes ecfx.glitch-blocks Amount + ecfx.rgb-prism Aberration around CTI.",
        howToUse: "Dial Peak Glitch %, RGB Split px, Block Size & Speed x.",
        proTip: "Layer over a fast drum fill or synth hit!"
      },
      schema: [
        fNum("amount", "Peak Glitch %", 85, 10, 100, 5, "Effects & Polish"),
        fNum("blockSize", "Block Size px", 28, 4, 96, 2, "Effects & Polish"),
        fNum("rgb", "RGB Split px", 32, 0, 60, 2, "Effects & Polish"),
        fNum("animSpeed", "Cut Speed x", 1.2, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var gl = safeAddEffect(ls[i], "ecfx.glitch-blocks", { 2: vNum("blockSize", 28, 4, 96), 3: 60, 4: 26, 5: 22 });
          addKeyedBurst(gl.property(1), c.time, vNum("amount", 85, 10, 100), 0, 4, 7, c.frameRate);
          var pr = safeAddEffect(ls[i], "ecfx.rgb-prism");
          addKeyedBurst(pr.property(1), c.time, vNum("rgb", 32, 0, 60), 0, 3, 6, c.frameRate);
        }
        return "Keyframed Glitch Tear Cut at CTI.";
      }
    },
    {
      id: "trn_pixel_dissolve",
      name: "8-Bit Pixel Block Dissolve (CTI)",
      category: "Transitions",
      kind: "glitch",
      colors: [C.amber, C.accent],
      desc: "Keyframed pixel mosaic block swell turning footage briefly into giant arcade blocks across CTI.",
      guide: {
        summary: "Smooth retro game-boy / cyber censor mosaic dissolve between shots.",
        layersInfo: "Applies ecfx.pixel-mosaic-blur WASM shader keyframed across CTI.",
        howToUse: "Set Peak Block Size (16-96px) & Transition Speed x.",
        proTip: "Works on any Adjustment Layer across two cuts!"
      },
      schema: [
        fNum("blockSize", "Peak Block Size", 54, 8, 96, 2, "Effects & Polish"),
        fNum("animSpeed", "Cut Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var px = safeAddEffect(ls[i], "ecfx.pixel-mosaic-blur", { 3: 30, 4: 12 });
          addKeyedBurst(px.property(1), c.time, vNum("blockSize", 54, 8, 96), 1, 6, 8, c.frameRate);
        }
        return "Keyframed 8-Bit Pixel Block Dissolve.";
      }
    },
    {
      id: "trn_slide_push",
      name: "Easy-Ease Slide Push In",
      category: "Transitions",
      kind: "zoom",
      colors: [C.accent, C.mint],
      desc: "Silky Graph-Editor slide entrance from any edge (Left, Right, Bottom, Top) into final resting spot.",
      guide: {
        summary: "Clean editorial slide-in transition for photos, B-roll cards, and graphic overlays.",
        layersInfo: "Keyframes Position from off-frame direction into current center with 88% Bezier ease.",
        howToUse: "Pick Entry Edge (Left, Right, Bottom, Top) & Slide Speed x.",
        proTip: "Much smoother than linear slide keyframes thanks to 88% incoming ease!"
      },
      schema: [
        fSel("edge", "Slide From", "Left", ["Left", "Right", "Bottom", "Top"], "Layout & Motion"),
        fNum("animSpeed", "Slide Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var edge = vStr("edge", "Left");
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var cur = ls[i].transform.position.value;
          var start = [cur[0], cur[1]];
          if (edge === "Left") start[0] -= c.width;
          else if (edge === "Right") start[0] += c.width;
          else if (edge === "Bottom") start[1] += c.height;
          else if (edge === "Top") start[1] -= c.height;
          ls[i].transform.position.setValueAtTime(t0, start);
          ls[i].transform.position.setValueAtTime(t0 + speedDur(0.45), [cur[0], cur[1]]);
          easeAll(ls[i].transform.position, 88, 72);
        }
        return "Applied Easy-Ease Slide Push (" + edge + ").";
      }
    },
    {
      id: "trn_radial_vortex_cut",
      name: "Vortex Spin Blur Whip Cut (CTI)",
      category: "Transitions",
      kind: "zoom",
      role: "Transition Burst",
      colors: [C.pink, C.accent],
      desc: "Keyframed WASM optical Spin Vortex radial blur + rotation twist peaking right on the cut at CTI.",
      guide: {
        summary: "Hypnotic directional vortex swirl cut synced cleanly to CTI for EDM, travel, and gaming montages.",
        layersInfo: "Keyframes ecfx.radial-blur (Spin Vortex) + smooth layer Rotation twist peaking at CTI.",
        howToUse: "Park CTI at your cut, set Peak Blur %, Twist Angle deg, and Cut Speed x.",
        proTip: "Put on a top Adjustment Layer overlapping both shots at CTI with a rising whoosh SFX!"
      },
      schema: [
        fNum("blurAmt", "Peak Vortex Blur %", 90, 20, 100, 5, "Effects & Polish"),
        fNum("twistDeg", "Spin Twist deg", 45, -360, 360, 15, "Layout & Motion"),
        fNum("animSpeed", "Cut Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var deg = vNum("twistDeg", 45, -360, 360);
        for (var i = 0; i < ls.length; i++) {
          var rb = safeAddEffect(ls[i], "ecfx.radial-blur", { 1: 1, 3: 50, 4: 50, 5: 14, 6: 100 });
          addKeyedBurst(rb.property(2), t0, vNum("blurAmt", 90, 20, 100), 0, 5, 8, c.frameRate);
          var r0 = ls[i].transform.rotation.value || 0;
          addKeyedBurst(ls[i].transform.rotation, t0, r0 + deg, r0, 5, 8, c.frameRate);
        }
        return "Keyframed Vortex Spin Blur Whip Cut at CTI.";
      }
    },
    {
      id: "trn_kaleido_flip_cut",
      name: "Kaleidoscope Spin Cut (CTI)",
      category: "Transitions",
      kind: "prism",
      role: "Transition Burst",
      colors: [C.pink, C.amber],
      desc: "Keyframed symmetrical kaleidoscope fracture & spin burst flashing across a beat transition at CTI.",
      guide: {
        summary: "Clean psychedelic mirror shatter transition that morphs momentarily into symmetrical mandala blades at CTI.",
        layersInfo: "Keyframes ecfx.mirror-kaleido Mix % (0->100->0) & Spin Angle across CTI.",
        howToUse: "Dial Segments (4-12), Peak Spin Sweep deg, and Cut Speed x.",
        proTip: "Set Segments = 6 and Sweep = 120deg across an Adjustment Layer for crisp hyperpop & festival edits!"
      },
      schema: [
        fNum("segments", "Kaleido Segments", 6, 3, 12, 1, "Effects & Polish"),
        fNum("spinSweep", "Peak Spin Sweep deg", 120, -360, 360, 15, "Layout & Motion"),
        fNum("animSpeed", "Cut Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var kl = safeAddEffect(ls[i], "ecfx.mirror-kaleido", { 1: 3, 2: vNum("segments", 6, 3, 12), 4: 108, 5: 0 });
          addKeyedBurst(kl.property(6), t0, 100, 0, 4, 7, c.frameRate);
          addKeyedBurst(kl.property(3), t0, vNum("spinSweep", 120, -360, 360), 0, 4, 7, c.frameRate);
        }
        return "Keyframed Kaleidoscope Spin Cut at CTI.";
      }
    },
    {
      id: "trn_ripple_dissolve",
      name: "Liquid Ripple Dream Dissolve (CTI)",
      category: "Transitions",
      kind: "fisheye",
      role: "Transition Burst",
      colors: [C.mint, C.accent],
      desc: "Flashback / dream-sequence liquid wave dissolve peaking cleanly over the cut point at CTI.",
      guide: {
        summary: "Organic wavy water/dream dissolve surging across CTI to signal memories, dreams, or calm transitions.",
        layersInfo: "Keyframes ecfx.liquid-wave-warp Amplitude (0->peak->0) across CTI.",
        howToUse: "Choose Water Ripple or Dreamy Heat Wave, dial Peak Wave %, Refract Chroma %, and Speed x.",
        proTip: "Pair with a subtle reversed cymbal swell or harp glissando centered at CTI!"
      },
      schema: [
        fSel("mode", "Wave Type", "Water Ripple", ["Water Ripple", "Dreamy Heat Wave", "Flag Sine Warp", "Acid Psychedelic"], "Effects & Polish"),
        fNum("peakAmp", "Peak Wave %", 85, 20, 100, 5, "Effects & Polish"),
        fNum("chroma", "Chroma Fringe %", 35, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Dissolve Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var m = vSelIndex("mode", ["Water Ripple", "Dreamy Heat Wave", "Flag Sine Warp", "Acid Psychedelic"], 0);
        for (var i = 0; i < ls.length; i++) {
          var lw = safeAddEffect(ls[i], "ecfx.liquid-wave-warp", { 1: m, 3: 7, 4: 60, 5: vNum("chroma", 35, 0, 100), 6: 100 });
          addKeyedBurst(lw.property(2), c.time, vNum("peakAmp", 85, 20, 100), 0, 6, 10, c.frameRate);
        }
        return "Keyframed Liquid Ripple Dissolve at CTI.";
      }
    },
    {
      id: "trn_godray_flash_cut",
      name: "Heavenly God-Ray Flash Cut (CTI)",
      category: "Transitions",
      kind: "cine",
      role: "Transition Burst",
      colors: [C.amber, C.text],
      desc: "Luminous volumetric light shafts erupting radially out of CTI and melting into the incoming shot.",
      guide: {
        summary: "Angelic/cinematic sun-streak flash cut surging across bright frames right over CTI.",
        layersInfo: "Keyframes ecfx.sunburst-rays Brightness (0->peak->0) & Ray Length centered at CTI.",
        howToUse: "Place CTI on a scene change, pick Beam Glow color, Peak Brightness %, Origin X/Y % & Speed x.",
        proTip: "Place on a top Adjustment Layer overlapping two daylight scenes for smooth golden transition fades!"
      },
      schema: [
        fColor("rayColor", "Light Beam Color", "#FFF3CC"),
        fNum("peakBright", "Peak Glow %", 220, 60, 250, 10, "Effects & Polish"),
        fNum("ox", "Origin X %", 50, 0, 100, 5, "Layout & Motion"),
        fNum("oy", "Origin Y %", 45, 0, 100, 5, "Layout & Motion"),
        fNum("animSpeed", "Flash Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var sr = safeAddEffect(ls[i], "ecfx.sunburst-rays", {
            1: 28,
            2: 80,
            4: vColRgba("rayColor", "#FFF3CC"),
            5: vNum("ox", 50, 0, 100),
            6: vNum("oy", 45, 0, 100),
            7: 100
          });
          addKeyedBurst(sr.property(3), c.time, vNum("peakBright", 220, 60, 250), 0, 5, 10, c.frameRate);
        }
        return "Keyframed Heavenly God-Ray Flash Cut at CTI.";
      }
    },
    {
      id: "trn_sketch_morph_cut",
      name: "Manga Sketch Morph Cut (CTI)",
      category: "Transitions",
      kind: "vox",
      role: "Transition Burst",
      colors: [C.text, C.pink],
      desc: "Snap-flashes footage briefly into stark Manga Ink / Blueprint contours across CTI for creative cut impact.",
      guide: {
        summary: "Music-video and anime transition turning the cut moment into clean B&W manga linework for a beat.",
        layersInfo: "Keyframes ecfx.pencil-sketch Mix % (0->100->0) across CTI.",
        howToUse: "Choose Sketch Style (Manga Linework / Charcoal / Blueprint), Peak Mix % & Cut Speed x.",
        proTip: "Awesome over fast dance/sports beat switches right before dropping in frozen clones!"
      },
      schema: [
        fSel("mode", "Sketch Mode", "Manga Linework", ["Graphite Paper", "Charcoal Dark", "Manga Linework", "Blueprint Cyan"], "Effects & Polish"),
        fNum("peakMix", "Peak Ink Mix %", 100, 30, 100, 5, "Effects & Polish"),
        fNum("animSpeed", "Morph Speed x", 1.2, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var m = vSelIndex("mode", ["Graphite Paper", "Charcoal Dark", "Manga Linework", "Blueprint Cyan"], 2);
        for (var i = 0; i < ls.length; i++) {
          var sk = safeAddEffect(ls[i], "ecfx.pencil-sketch", { 1: m, 2: 85, 3: 18, 4: 8, 5: 36 });
          addKeyedBurst(sk.property(6), c.time, vNum("peakMix", 100, 30, 100), 0, 3, 6, c.frameRate);
        }
        return "Keyframed Manga Sketch Morph Cut at CTI.";
      }
    },
    {
      id: "trn_blur_dissolve",
      name: "Cinema Lens Defocus Dissolve (CTI)",
      category: "Transitions",
      kind: "zoom",
      role: "Transition Burst",
      colors: [C.accent, C.mint],
      desc: "Silky dream camera defocus swell + gentle exposure lift across cuts without harsh hard cuts.",
      guide: {
        summary: "Timeless documentary camera defocus transition gently blurring out-of-focus right across the splice point.",
        layersInfo: "Keyframes ec.blur.gaussian Blurriness (0->peak->0) + optional soft exposure bloom at CTI.",
        howToUse: "Dial Peak Defocus px, Soft Highlight Lift EV, and Dissolve Speed x.",
        proTip: "Put across interview B-roll splices or aesthetic travel montage cuts for organic cinema pacing."
      },
      schema: [
        fNum("peakBlur", "Peak Lens Blur px", 65, 15, 160, 5, "Effects & Polish"),
        fNum("bloomEV", "Soft Exposure Lift", 0.65, 0, 2.5, 0.05, "Effects & Polish"),
        fNum("animSpeed", "Defocus Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var pb = vNum("peakBlur", 65, 15, 160);
        var ev = vNum("bloomEV", 0.65, 0, 2.5);
        for (var i = 0; i < ls.length; i++) {
          var bl = ls[i].effect.addProperty("ec.blur.gaussian");
          addKeyedBurst(bl.property(1), c.time, pb, 0, 7, 11, c.frameRate);
          if (ev > 0.02) {
            try {
              var ex = ls[i].effect.addProperty("ec.color.exposure");
              addKeyedBurst(ex.property(1), c.time, ev, 0, 7, 11, c.frameRate);
            } catch (ignore) {}
          }
        }
        return "Keyframed Cinema Lens Defocus Dissolve at CTI.";
      }
    },
    {
      id: "trn_morph_twist_zoom",
      name: "Pro Morph Twist Zoom Cut (CTI)",
      category: "Transitions",
      kind: "zoom",
      role: "Pro Morph Cut",
      colors: [C.accent, C.pink],
      desc: "Keyframed spiral optical lens twist, multi-tap radial motion blur & chromatic dispersion burst right across CTI.",
      guide: {
        summary: "Nupro-style liquid spiral whip transition warping your outgoing and incoming frames cleanly at the cut point.",
        layersInfo: "Applies native ecfx.pro-morph-blur.wasm (Spiral Twist mode) with Progress 0->peak->0 across CTI.",
        howToUse: "Place CTI on a cut or beat drop, customize Peak Morph %, Twist Strength, Blur Taps, Chroma Split & Cut Speed.",
        proTip: "Put negative Twist Strength on the second clip for an alternating left/right portal whip cut!"
      },
      schema: [
        fNum("peakProg", "Peak Morph %", 90, 20, 100, 5, "Effects & Polish"),
        fNum("twistAmt", "Spiral Twist", 45, -100, 100, 5, "Effects & Polish"),
        fNum("blurTaps", "Optical Blur Taps", 12, 2, 16, 1, "Effects & Polish"),
        fNum("chromaAmt", "RGB Dispersion", 42, 0, 100, 4, "Effects & Polish"),
        fNum("animSpeed", "Cut Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var mb = safeAddEffect(ls[i], "ecfx.pro-morph-blur", {
            1: 2,
            3: vNum("twistAmt", 45, -100, 100),
            4: vNum("blurTaps", 12, 2, 16),
            5: vNum("chromaAmt", 42, 0, 100),
            6: 100
          });
          addKeyedBurst(mb.property(2), c.time, vNum("peakProg", 90, 20, 100), 0, 5, 9, c.frameRate);
        }
        return "Keyframed Pro Morph Twist Zoom Cut at CTI.";
      }
    },
    {
      id: "trn_morph_jelly_whip",
      name: "Elastic Jelly Morph Whip Cut (CTI)",
      category: "Transitions",
      kind: "zoom",
      role: "Pro Morph Cut",
      colors: [C.pink, C.mint],
      desc: "Rubberized hyperbolic jelly lens warp synced with crisp squash/stretch scale impact right on the edit cut.",
      guide: {
        summary: "Adds tactile rubbery bend and snappy X/Y squash whip across SaaS UI or viral vlog transitions.",
        layersInfo: "Combines ecfx.pro-morph-blur.wasm (Jelly Squash mode) + synchronized non-uniform Scale squash keys at CTI.",
        howToUse: "Dial Peak Jelly %, Chroma Split %, Elastic Scale Warp %, and Whip Speed x.",
        proTip: "Looks amazing between two screen recordings or product showcase cards!"
      },
      schema: [
        fNum("peakProg", "Peak Jelly Morph %", 88, 20, 100, 5, "Effects & Polish"),
        fNum("twistAmt", "Bend Bias", -24, -100, 100, 4, "Effects & Polish"),
        fNum("chromaAmt", "Chroma Fringe", 36, 0, 100, 4, "Effects & Polish"),
        fNum("scaleWarp", "Scale Squash %", 14, 0, 35, 2, "Layout & Motion"),
        fNum("animSpeed", "Whip Speed x", 1.15, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var sw = vNum("scaleWarp", 14, 0, 35);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          var mb = safeAddEffect(l, "ecfx.pro-morph-blur", {
            1: 1,
            3: vNum("twistAmt", -24, -100, 100),
            4: 10,
            5: vNum("chromaAmt", 36, 0, 100),
            6: 100
          });
          addKeyedBurst(mb.property(2), t0, vNum("peakProg", 88, 20, 100), 0, 4, 8, fps);
          if (sw > 0) {
            var sc0 = l.transform.scale.value;
            l.transform.scale.setValueAtTime(Math.max(0, t0 - speedDur(0.16)), [sc0[0], sc0[1]]);
            l.transform.scale.setValueAtTime(t0, [sc0[0] * (1 + sw / 100.0), sc0[1] * (1 - sw / 100.0)]);
            l.transform.scale.setValueAtTime(t0 + speedDur(0.24), [sc0[0], sc0[1]]);
            easeAll(l.transform.scale, 85, 78);
          }
        }
        return "Keyframed Elastic Jelly Morph Whip Cut at CTI.";
      }
    },
    {
      id: "trn_morph_heartbeat",
      name: "Optical Zoom-Through Heartbeat (CTI)",
      category: "Transitions",
      kind: "burst",
      role: "Pro Morph Cut",
      colors: [C.amber, C.pink],
      desc: "Clean Zoom-Through or Heartbeat Pump lens surge with radial blur, subtle chroma fringe & optional light flash.",
      guide: {
        summary: "Signature music-video & sports reel optical zoom cut pushing cleanly forward through the frame center.",
        layersInfo: "Keyframes ecfx.pro-morph-blur.wasm (Zoom Through or Heartbeat Pump) + optional Exposure punch.",
        howToUse: "Choose Morph Engine, set Peak Morph %, Chroma Fringe %, Flash Lift EV & Transition Speed x.",
        proTip: "Set Flash Lift EV to 1.2 over heavy bass hits to fuse two totally different locations cleanly."
      },
      schema: [
        fSel("morphMode", "Morph Engine", "Zoom Through", ["Zoom Through", "Heartbeat Pump"], "Effects & Polish"),
        fNum("peakProg", "Peak Surge %", 92, 20, 100, 5, "Effects & Polish"),
        fNum("chromaAmt", "RGB Fringe", 40, 0, 100, 4, "Effects & Polish"),
        fNum("flashEV", "Flash Exposure EV", 0.8, 0, 3.0, 0.1, "Effects & Polish"),
        fNum("animSpeed", "Transition Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var mIdx = vSelIndex("morphMode", ["Zoom Through", "Heartbeat Pump"], 0) === 0 ? 0 : 3;
        var ev = vNum("flashEV", 0.8, 0, 3.0);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var mb = safeAddEffect(ls[i], "ecfx.pro-morph-blur", {
            1: mIdx,
            3: 0,
            4: 12,
            5: vNum("chromaAmt", 40, 0, 100),
            6: 100
          });
          addKeyedBurst(mb.property(2), t0, vNum("peakProg", 92, 20, 100), 0, 5, 10, fps);
          if (ev > 0.05) {
            try {
              var ex = ls[i].effect.addProperty("ec.color.exposure");
              addKeyedBurst(ex.property(1), t0, ev, 0, 2, 7, fps);
            } catch (ignore) {}
          }
        }
        return "Keyframed Optical Zoom-Through Heartbeat Cut at CTI.";
      }
    },
    {
      id: "trn_flare_sweep_cut",
      name: "Optical Flare Light-Sweep Cut (CTI)",
      category: "Transitions",
      kind: "burst",
      role: "Optical Flare Cut",
      colors: [C.accent, C.amber],
      desc: "Anamorphic lens streak flares bright across the edit splice paired with crisp exposure wash.",
      guide: {
        summary: "Adds horizontal sci-fi / cinema trailer anamorphic flare sweeping cleanly across cuts.",
        layersInfo: "Keyframes ecfx.anamorphic-streak.wasm Streak Intensity across CTI + optional Exposure wash.",
        howToUse: "Pick Flare Tint Color, Streak Length %, Peak Streak Boost %, Flash Exposure EV, and Cut Speed x.",
        proTip: "Cyan (#38BDF8) works for clean tech/SaaS cuts; Amber (#F59E0B) melts into warm travel cuts."
      },
      schema: [
        fColor("flareColor", "Flare Tint Color", "#38BDF8"),
        fNum("streakLen", "Streak Length %", 165, 30, 250, 5, "Effects & Polish"),
        fNum("peakBoost", "Peak Flare Boost %", 190, 40, 250, 10, "Effects & Polish"),
        fNum("flashEV", "Exposure Lift EV", 1.1, 0, 3.0, 0.1, "Effects & Polish"),
        fNum("animSpeed", "Sweep Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var flCol = vColRgba("flareColor", "#38BDF8");
        var slen = vNum("streakLen", 165, 30, 250);
        var pb = vNum("peakBoost", 190, 40, 250);
        var ev = vNum("flashEV", 1.1, 0, 3.0);
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          var fl = safeAddEffect(ls[i], "ecfx.anamorphic-streak", { 1: 48, 2: slen, 5: flCol });
          addKeyedBurst(fl.property(3), t0, pb, 0, 5, 9, fps);
          if (ev > 0.05) {
            try {
              var ex = ls[i].effect.addProperty("ec.color.exposure");
              addKeyedBurst(ex.property(1), t0, ev, 0, 3, 7, fps);
            } catch (ignore) {}
          }
        }
        return "Keyframed Optical Flare Light-Sweep Cut at CTI.";
      }
    },
    {
      id: "trn_whoosh_audio_whip",
      name: "Audio-Synced Whip Zoom + Whoosh SFX (CTI)",
      category: "Transitions",
      kind: "zoom",
      role: "Audio + Visual Cut",
      colors: [C.pink, C.accent],
      desc: "Combined audio-visual cut: keyframes Whip Flash zoom burst at CTI AND drops a synced SoundKit Whoosh WAV across the splice.",
      guide: {
        summary: "Delivers synchronized sight + sound transition energy in one click—eliminating separate SFX placement after cuts.",
        layersInfo: "Keyframes ecfx.whip-flash + flash exposure on layer AND places synced sfx_whoosh_fast.wav across CTI.",
        howToUse: "Place CTI on splice frame, pick Whip Direction, Whip Peak %, Flash EV, SFX Gain dB & Speed x.",
        proTip: "Keep CTI slightly inside your timeline (>= 0.2s) so the pre-cut whoosh buildup plays cleanly into the splice!"
      },
      schema: [
        fSel("direction", "Whip Direction", "Zoom Center", ["Zoom Center", "Whip Horizontal", "Diagonal Spin"], "Layout & Motion"),
        fNum("whipPeak", "Whip Strength %", 92, 25, 100, 5, "Effects & Polish"),
        fNum("flashEV", "Optical Flash EV", 1.1, 0, 3.0, 0.1, "Effects & Polish"),
        fNum("sfxGainDb", "Whoosh Gain dB", -3, -24, 6, 1, "Effects & Polish"),
        fNum("animSpeed", "Whip Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var dirIdx = vSelIndex("direction", ["Zoom Center", "Whip Horizontal", "Diagonal Spin"], 0);
        var ls = selectedOrFirstLayer(c);
        var wp = vNum("whipPeak", 92, 25, 100);
        var ev = vNum("flashEV", 1.1, 0, 3.0);

        for (var i = 0; i < ls.length; i++) {
          var wf = safeAddEffect(ls[i], "ecfx.whip-flash", { 2: dirIdx, 3: 112, 4: 75 });
          addKeyedBurst(wf.property(1), t0, wp, 0, 4, 8, fps);
          if (ev > 0.05) {
            try {
              var ex = ls[i].effect.addProperty("ec.color.exposure");
              addKeyedBurst(ex.property(1), t0, ev, 0, 2, 6, fps);
            } catch (ignore) {}
          }
        }
        var sfx = importSfxToComp(c, "sfx_whoosh_fast.wav", Math.max(0, t0 - 0.16), vNum("sfxGainDb", -3, -24, 6));
        sfx.name = "SoundKit: Whip Transition SFX";
        return "Applied Audio-Synced Whip Zoom + Whoosh SFX at CTI.";
      }
    },
    {
      id: "trn_light_sweep_wipe",
      name: "Metallic Light-Sweep Prism Cut (CTI)",
      category: "Transitions",
      kind: "burst",
      role: "KineType Cut",
      colors: [C.amber, C.accent],
      desc: "Sweeps a wide luminous ecfx.light-sweep glare across the entire frame at CTI paired with RGB prism dispersion.",
      guide: {
        summary: "Creates a sleek commercial glass sheen swipe across full video cuts using zero matte keyframes.",
        layersInfo: "Keyframes ecfx.light-sweep.wasm Center (-40% -> 140%) across CTI + ecfx.rgb-prism impact.",
        howToUse: "Pick Sheen Color, Beam Angle/Width, Brightness Boost %, Prism Split px, and Sweep Speed x.",
        proTip: "Awesome over UI screen recordings, product hero cuts, and luxury documentary transitions!"
      },
      schema: [
        fColor("sweepColor", "Glare Sheen Color", "#E0F2FE"),
        fNum("beamAngle", "Sweep Angle deg", 32, -80, 80, 2, "Effects & Polish"),
        fNum("beamWidth", "Beam Width %", 38, 8, 80, 2, "Effects & Polish"),
        fNum("sweepBoost", "Glare Intensity %", 185, 30, 250, 5, "Effects & Polish"),
        fNum("prismPeak", "Prism Split px", 16, 0, 60, 2, "Effects & Polish"),
        fNum("animSpeed", "Sweep Speed x", 1.1, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var col = vColRgba("sweepColor", "#E0F2FE");
        var prPeak = vNum("prismPeak", 16, 0, 60);
        for (var i = 0; i < ls.length; i++) {
          var sw = safeAddEffect(ls[i], "ecfx.light-sweep", {
            2: vNum("beamAngle", 32, -80, 80),
            3: vNum("beamWidth", 38, 8, 80),
            4: vNum("sweepBoost", 185, 30, 250),
            5: col,
            6: 30
          });
          sw.property(1).setValueAtTime(Math.max(0, t0 - speedDur(0.24)), -40);
          sw.property(1).setValueAtTime(t0 + speedDur(0.28), 140);
          easeAll(sw.property(1), 82, 82);
          if (prPeak > 0) {
            var pr = safeAddEffect(ls[i], "ecfx.rgb-prism");
            addKeyedBurst(pr.property(1), t0, prPeak, 0, 3, 7, c.frameRate);
          }
        }
        return "Keyframed Metallic Light-Sweep Prism Cut at CTI.";
      }
    },
    {
      id: "trn_arc_motion_blur_cut",
      name: "Curved Arc Motion Blur Whip Cut (CTI)",
      category: "Transitions",
      kind: "zoom",
      role: "Arc Whip Cut",
      colors: [C.accent, C.pink],
      desc: "Keyframes ecfx.arc-motion-blur along a swept Bezier arc across CTI for dynamic curved whip-pan cut transitions.",
      guide: {
        summary: "Adds organic curved lens-whip directional trails peaking right across your edit point (CTI).",
        layersInfo: "Applies compiled ecfx.arc-motion-blur WASM shader and keyframes Blur Amount peak at CTI with Mirror Tile edge folding.",
        howToUse: "Place CTI on the cut, dial Blur Peak, Whip Angle deg, Arc Curvature %, and Transition Speed x.",
        proTip: "Set Arc Curvature between +50 and +90 for swooping curved camera whip-pans unlike straight linear motion blur."
      },
      schema: [
        fNum("blurPeak", "Arc Blur Peak", 72, 10, 150, 2, "Layout & Motion"),
        fNum("angleDeg", "Whip Angle deg", 18, -180, 360, 5, "Layout & Motion"),
        fNum("curvature", "Arc Curvature %", 58, -100, 100, 2, "Layout & Motion"),
        fNum("taper", "Trail Taper %", 48, 0, 100, 2, "Effects & Polish"),
        fSel("edgeMode", "Edge Wrap Mode", "Mirror Tile", ["Clamp Edge", "Mirror Tile", "Repeat Wrap"], "Effects & Polish"),
        fNum("samples", "Quality Samples", 24, 6, 48, 2, "Effects & Polish"),
        fNum("animSpeed", "Whip Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var opts = ["Clamp Edge", "Mirror Tile", "Repeat Wrap"];
        var peak = vNum("blurPeak", 72, 10, 150);
        var props = {
          2: vNum("angleDeg", 18, -180, 360),
          3: vNum("curvature", 58, -100, 100),
          4: vNum("taper", 48, 0, 100),
          5: vNum("samples", 24, 6, 48),
          6: vSelIndex("edgeMode", opts, 1),
          7: 100
        };
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.arc-motion-blur", props);
          addKeyedBurst(fx.property(1), t0, peak, 0, 4, 8, c.frameRate);
        }
        return "Keyframed Curved Arc Motion Blur Whip Cut at CTI.";
      }
    },
    {
      id: "trn_burning_paper_cut",
      name: "Burning Paper Ember Cut (CTI)",
      category: "Transitions",
      kind: "streak",
      role: "Fire Burn Cut",
      colors: [[0.98, 0.44, 0.08, 1], [0.16, 0.12, 0.10, 1]],
      desc: "Keyframes ecfx.burning-paper cleanly 0->100% across your CTI cut with glowing orange ember line, charred ash rim & convection shimmer.",
      guide: {
        summary: "Organic documentary / editorial paper burn wipe transitioning cleanly across your edit point (CTI) so the lower track reveals underneath.",
        layersInfo: "Applies compiled ecfx.burning-paper WASM transition keyframes across CTI.",
        howToUse: "Place CTI over the clip cut on top track, pick Burn Direction, Ember Glow %, and Transition Speed x.",
        proTip: "Put your next scene right beneath the top clip so glowing ash reveals the incoming shot natively!"
      },
      schema: [
        fHint(fSel("direction", "Burn Direction", "Center Out", ["Left -> Right", "Center Out", "Bottom -> Top", "Edge Inward"], "Layout & Motion"), true, "Direction the fire wipe spreads across screen."),
        fHint(fNum("emberGlow", "Ember Glow %", 180, 0, 300, 5, "Effects & Polish"), true, "Intensity of burning incandescent ember line."),
        fHint(fNum("charWidth", "Char Ash Width", 18, 0, 60, 1, "Effects & Polish"), true, "Blackened paper char ahead of ember front."),
        fHint(fNum("noiseScale", "Noise Scale", 9, 1, 40, 1, "Effects & Polish"), true, "Flame pattern scale complexity."),
        fHint(fNum("animSpeed", "Burn Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"), true, "Controls burn transition duration across CTI."),
        fHint(fNum("emberWidth", "Ember Width px", 14, 2, 60, 1, "Advanced Tuning"), false, "Pixel width of glowing fire line."),
        fHint(fNum("shimmer", "Heat Shimmer", 28, 0, 100, 2, "Advanced Tuning"), false, "Upward heat distortion waves.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var dirs = ["Left -> Right", "Center Out", "Bottom -> Top", "Edge Inward"];
        var dur = speedDur(0.95);
        var p = {
          2: vSelIndex("direction", dirs, 1),
          3: vNum("noiseScale", 9, 1, 40),
          4: vNum("emberWidth", 14, 2, 60),
          5: vNum("emberGlow", 180, 0, 300),
          6: vNum("charWidth", 18, 0, 60),
          7: vNum("shimmer", 28, 0, 100),
          8: 42
        };
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.burning-paper", p);
          fx.property(1).setValueAtTime(Math.max(0, t0 - dur * 0.5), 0);
          fx.property(1).setValueAtTime(t0, 42);
          fx.property(1).setValueAtTime(t0 + dur * 0.5, 100);
        }
        return "Keyframed Burning Paper Ember Cut at CTI.";
      }
    },
    {
      id: "trn_shatter_glass_cut",
      name: "Voronoi Glass Shatter Cut (CTI)",
      category: "Transitions",
      kind: "mosaic",
      role: "Glass Shatter Cut",
      colors: [C.accent, [0.85, 0.94, 1.0, 1]],
      desc: "Shatters the outgoing layer into spinning Voronoi glass shards with gravity drop & bright rim glints across CTI.",
      guide: {
        summary: "High-impact transition that cracks & blasts the outgoing footage away as falling glass shards to reveal the shot below.",
        layersInfo: "Applies compiled ecfx.shatter-glass WASM effect keyframed across CTI.",
        howToUse: "Place CTI at outgoing clip cut, tune Shard Count, Explosion Force, Gravity & Edge Glint %.",
        proTip: "Pairs automatically with Crystal Glass Shatter SFX synced cleanly at CTI."
      },
      schema: [
        fHint(fNum("shards", "Shard Grid Density", 14, 4, 32, 1, "Effects & Polish"), true, "Controls glass fragment size (higher = smaller shards)."),
        fHint(fNum("force", "Blast Force %", 115, 0, 250, 5, "Layout & Motion"), true, "Outward velocity pushing fractured glass apart."),
        fHint(fNum("gravity", "Gravity Drop %", 70, 0, 200, 5, "Layout & Motion"), true, "Downward gravity acceleration on flying shards."),
        fHint(fNum("glint", "Glass Edge Glint %", 90, 0, 150, 5, "Effects & Polish"), true, "Bright specular highlight along fractured edges."),
        fHint(fNum("animSpeed", "Shatter Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"), true, "Duration of shatter transition across CTI."),
        fHint(fNum("impactX", "Impact Origin X %", 50, 0, 100, 1, "Advanced Tuning"), false, "Horizontal fracture center %."),
        fHint(fNum("impactY", "Impact Origin Y %", 50, 0, 100, 1, "Advanced Tuning"), false, "Vertical fracture center %.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var dur = speedDur(0.85);
        var p = {
          2: vNum("impactX", 50, 0, 100),
          3: vNum("impactY", 50, 0, 100),
          4: vNum("shards", 14, 4, 32),
          5: vNum("force", 115, 0, 250),
          6: vNum("gravity", 70, 0, 200),
          7: vNum("glint", 90, 0, 150),
          8: 77
        };
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.shatter-glass", p);
          fx.property(1).setValueAtTime(Math.max(0, t0 - dur * 0.45), 0);
          fx.property(1).setValueAtTime(t0, 36);
          fx.property(1).setValueAtTime(t0 + dur * 0.55, 100);
        }
        return "Keyframed Voronoi Glass Shatter Cut at CTI.";
      }
    },
    {
      id: "trn_explosion_shockwave_cut",
      name: "Fireball Explosion & Shockwave Cut (CTI)",
      category: "Transitions",
      kind: "burst",
      role: "Blast Cut",
      colors: [[1.0, 0.45, 0.08, 1], [0.95, 0.85, 0.25, 1]],
      desc: "High-energy action cut stacking volumetric fireball flash, expanding shockwave distortion ring, & camera impact shake across CTI.",
      guide: {
        summary: "Action-trailer whip cut using a procedural fireball flash & pressure ring to mask any hard edit cut cleanly.",
        layersInfo: "Stacks ecfx.fire-explosion + ecfx.shockwave-blast + keyframed impact scale punch across CTI.",
        howToUse: "Move CTI to your cut frame, tune Blast Scale %, Shockwave Refraction, Flash Boost % & Speed x.",
        proTip: "Put this on an Adjustment Layer over two abutting clips for instant trailer-level impact."
      },
      schema: [
        fHint(fNum("blastScale", "Blast Scale %", 110, 20, 200, 5, "Layout & Motion"), true, "Scale of fireball burst covering the cut frame."),
        fHint(fNum("refraction", "Shockwave Warp %", 78, 0, 150, 2, "Effects & Polish"), true, "Radial shockwave lens distortion around cut."),
        fHint(fNum("flash", "Blast Flash %", 120, 0, 200, 5, "Effects & Polish"), true, "White-orange transition flash bridging the edit."),
        fHint(fNum("sparks", "Spark Density %", 75, 0, 100, 2, "Effects & Polish"), true, "Density of streaking transition embers."),
        fHint(fNum("animSpeed", "Cut Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"), true, "Duration of blast transition across CTI."),
        fHint(fNum("shakePx", "Impact Camera Punch %", 10, 0, 25, 1, "Advanced Tuning"), false, "Subtle impact scale thump at explosion peak.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var dur = speedDur(0.70);
        var punch = vNum("shakePx", 10, 0, 25);
        for (var i = 0; i < ls.length; i++) {
          var fe = safeAddEffect(ls[i], "ecfx.fire-explosion", { 2: 50, 3: 52, 4: vNum("blastScale", 110, 20, 200), 5: 100, 6: vNum("sparks", 75, 0, 100), 7: vNum("flash", 120, 0, 200), 8: 0 });
          fe.property(1).setValueAtTime(Math.max(0, t0 - dur * 0.4), 0);
          fe.property(1).setValueAtTime(t0, 42);
          fe.property(1).setValueAtTime(t0 + dur * 0.6, 100);
          var sw = safeAddEffect(ls[i], "ecfx.shockwave-blast", { 2: 50, 3: 52, 4: 20, 5: vNum("refraction", 78, 0, 150), 6: 55, 7: 60, 8: 100 });
          sw.property(1).setValueAtTime(Math.max(0, t0 - dur * 0.3), 0);
          sw.property(1).setValueAtTime(t0, 38);
          sw.property(1).setValueAtTime(t0 + dur * 0.7, 100);
          if (punch > 0.5) {
            try {
              var curS = ls[i].transform.scale.value;
              ls[i].transform.scale.setValueAtTime(Math.max(0, t0 - dur * 0.25), curS);
              ls[i].transform.scale.setValueAtTime(t0, [curS[0] + punch, curS[1] + punch]);
              ls[i].transform.scale.setValueAtTime(t0 + dur * 0.45, curS);
              easeAll(ls[i].transform.scale, 84, 72);
            } catch (ignore) {}
          }
        }
        return "Keyframed Fireball Explosion & Shockwave Cut at CTI.";
      }
    },

    // === TEMPLATES (62 Fully Customizable Comps & Overlays) ===
    {
      id: "tpl_win_xp",
      name: "Windows XP Error Window",
      category: "Templates",
      kind: "xp",
      role: "Template (Retro UI)",
      colors: [[0.04, 0.33, 0.89, 1], [0.92, 0.91, 0.85, 1]],
      desc: "Authentic 3D-beveled Windows XP alert popup with gradient titlebar, error icon badge, CRT dither & bouncy pop-in.",
      guide: {
        summary: "Nostalgic Y2K desktop OS dialog box built with layered beveled vectors, red warning icon, gradient titlebar, and CRT texture.",
        layersInfo: "Background plate + CRT/Dither plug-in + Parent Rig Null + Beveled Dialog Body, Titlebar Gradient, [X]/[Min] buttons, Badge, Texts & OK Button.",
        howToUse: "Edit Titlebar App, Headline, Subtitle, Button Label, window colors, CRT Dither %, or swap Background Plate.",
        proTip: "Key-frame XP Window Rig rotation -1.5deg to 0deg during pop-in or stack 3 duplicates offset by 18px for classic XP crash cascade."
      },
      schema: [
        fText("tag", "Titlebar App", "System Alert.exe"),
        fText("headline", "Dialog Headline", "YOUR EDIT IS READY"),
        fText("subtitle", "Dialog Subtitle", "Click OK to render at 60fps"),
        fText("btnText", "Button Label", "OK"),
        fColor("cardColor", "Window Body Color", "#ECE9D8"),
        fColor("accentColor", "Titlebar Accent", "#0A58CA"),
        fColor("textColor", "Headline Color", "#111827"),
        fNum("cardScale", "Window Scale %", 100, 45, 190, 5, "Layout & Motion"),
        fNum("fontScale", "Text Size %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 50, 15, 85, 1, "Layout & Motion"),
        fNum("animSpeed", "Popup Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("ditherAmt", "CRT Dither %", 42, 0, 100, 2, "Effects & Polish"),
        fNum("bgBlur", "Backdrop Blur px", 0, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 0, 0, 85, 2, "Effects & Polish"),
        fBool("enableShadow", "3D Bevel & Shadow", true),
        fMedia("mediaPath", "Background Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.76 * scF);
        var h = Math.round(u * 0.44 * scF);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 50, 10, 90) / 100.0));
        var barH = Math.max(16, Math.round(h * 0.21));
        var fs = Math.max(9, Math.round(w * 0.056 * fontScaleFactor()));
        var msgText = vStr("headline", "YOUR EDIT IS READY");
        var subText = vStr("subtitle", "Click OK to render at 60fps");
        var btnText = vStr("btnText", "OK");
        var bodyHex = vColHex("cardColor", "#ECE9D8");
        var barHex = vColHex("accentColor", "#0A58CA");
        var headHex = vColHex("textColor", "#111827");
        var dither = vNum("ditherAmt", 42, 0, 100);
        var useFx = vBool("enableShadow", true);

        var bg = ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 0, defDark: 0 });
        safeAddEffect(bg, "ecfx.crt-xp-bevel", { 1: dither, 2: 24, 3: Math.round(dither * 0.45), 4: 45 });

        var rig = addNullRig(c, cx, cy, "XP Window Rig");

        var body = addShapeLayer(c, {
          kind: "rounded",
          name: "XP Dialog Body",
          size: [w, h],
          fill: bodyHex,
          stroke: "#003C74",
          strokeWidth: Math.max(2, Math.round(w * 0.011))
        });
        body.parent = rig;
        body.transform.position.setValue([0, 0]);
        if (useFx) {
          app.run("layer.style.add", { style: "dropShadow", layers: [body.id] });
          app.run("layer.style.add", { style: "bevelEmboss", layers: [body.id] });
        }

        var tbar = addShapeLayer(c, {
          kind: "rect",
          name: "XP Titlebar",
          size: [w - 4, barH],
          fill: barHex
        });
        tbar.parent = rig;
        tbar.transform.position.setValue([0, -h * 0.5 + barH * 0.5 + 2]);
        try {
          var grad = tbar.effect.addProperty("ec.generate.gradientramp");
          grad.property(1).setValue([0, 0]);
          grad.property(2).setValue(vColRgba("accentColor", "#0A58CA"));
          grad.property(3).setValue([w, barH]);
          grad.property(4).setValue([0.16, 0.56, 0.98, 1]);
        } catch (ignore) {}

        var btnSize = Math.round(barH * 0.68);
        var closeBtn = addShapeLayer(c, {
          kind: "rounded",
          name: "XP Close [X]",
          size: [btnSize, btnSize],
          fill: "#DC2626",
          stroke: "#FFFFFF",
          strokeWidth: 1.5
        });
        closeBtn.parent = rig;
        closeBtn.transform.position.setValue([w * 0.5 - btnSize * 0.9, -h * 0.5 + barH * 0.5 + 2]);

        var minBtn = addShapeLayer(c, {
          kind: "rounded",
          name: "XP Min/Max",
          size: [btnSize, btnSize],
          fill: barHex,
          stroke: "#FFFFFF",
          strokeWidth: 1.2
        });
        minBtn.parent = rig;
        minBtn.transform.position.setValue([w * 0.5 - btnSize * 2.15, -h * 0.5 + barH * 0.5 + 2]);

        var titleTxt = addTextLayer(c, {
          text: vStr("tag", "System Alert.exe"),
          name: "XP Title",
          size: Math.max(8, Math.round(barH * 0.48)),
          fill: "#FFFFFF",
          justify: "left"
        });
        titleTxt.parent = rig;
        titleTxt.transform.position.setValue([-w * 0.45, -h * 0.5 + barH * 0.66]);

        var iconR = Math.round(h * 0.24);
        var errCircle = addShapeLayer(c, {
          kind: "ellipse",
          name: "XP Error Badge",
          size: [iconR, iconR],
          fill: "#DC2626",
          stroke: "#FFFFFF",
          strokeWidth: 2
        });
        errCircle.parent = rig;
        errCircle.transform.position.setValue([-w * 0.33, -h * 0.04]);
        maybeDropShadow(errCircle, useFx);

        var errMark = addTextLayer(c, {
          text: "!",
          name: "XP Badge Symbol",
          size: Math.round(iconR * 0.72),
          fill: "#FFFFFF",
          justify: "center"
        });
        errMark.parent = rig;
        errMark.transform.position.setValue([-w * 0.33, -h * 0.04 + Math.round(iconR * 0.25)]);

        var msgTxt = addTextLayer(c, {
          text: msgText,
          name: "XP Headline",
          size: fs,
          fill: headHex,
          justify: "left"
        });
        msgTxt.parent = rig;
        msgTxt.transform.position.setValue([-w * 0.20, -h * 0.06]);

        var subTxt = addTextLayer(c, {
          text: subText,
          name: "XP Subtitle",
          size: Math.max(7, Math.round(fs * 0.66)),
          fill: "#4B5563",
          justify: "left"
        });
        subTxt.parent = rig;
        subTxt.transform.position.setValue([-w * 0.20, h * 0.08]);

        var okBtn = addShapeLayer(c, {
          kind: "rounded",
          name: "XP OK Button",
          size: [Math.round(w * 0.28), Math.max(16, Math.round(h * 0.19))],
          fill: "#F3F2EA",
          stroke: "#003C74",
          strokeWidth: 1.5
        });
        okBtn.parent = rig;
        okBtn.transform.position.setValue([0, h * 0.30]);
        if (useFx) app.run("layer.style.add", { style: "bevelEmboss", layers: [okBtn.id] });

        var okTxt = addTextLayer(c, {
          text: btnText,
          name: "XP OK Label",
          size: Math.max(7, Math.round(fs * 0.72)),
          fill: headHex,
          justify: "center"
        });
        okTxt.parent = rig;
        okTxt.transform.position.setValue([0, h * 0.30 + Math.round(fs * 0.24)]);

        rig.transform.scale.setValueAtTime(t0, [18, 18]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.20), [106, 106]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.34), [100, 100]);
        easeAll(rig.transform.scale, 86, 80);

        return "Created Windows XP Dialog Template.";
      }
    },
    {
      id: "tpl_vox_highlighter",
      name: "Vox / Johnny Harris Highlight",
      category: "Templates",
      kind: "vox",
      role: "Template (Editorial)",
      colors: [[0.98, 0.82, 0.16, 1], [0.96, 0.94, 0.90, 1]],
      desc: "Archival documentary backdrop + torn editorial paper card, eased highlighter sweep & 12fps tactile paper rhythm.",
      guide: {
        summary: "Signature Vox / Johnny Harris journalism visual: a torn newsprint card over dimmed archival imagery with an animated marker highlight.",
        layersInfo: "Archival photo + Dim Scrim + Screen Grid Overlay + Rig Null + Torn Paper Card (12fps) + Animated Highlighter Bar + Kicker & Headline.",
        howToUse: "Customize Kicker, Highlighted Headline, Paper & Highlighter colors, Tilt angle, Grid opacity %, or drop in your evidence photo.",
        proTip: "Swap Highlighter Color to Mint #34D399 for finance topics or Crimson #F87171 for investigative red-flag reveals."
      },
      schema: [
        fText("tag", "Archive Kicker", "FIG. 01 · ARCHIVE EVIDENCE"),
        fText("headline", "Highlighted Headline", "THE HIDDEN TRUTH"),
        fColor("cardColor", "Paper Card Color", "#F4EFE6"),
        fColor("accentColor", "Highlighter Sweep", "#FACC15"),
        fColor("textColor", "Headline Ink Color", "#0F172A"),
        fNum("cardScale", "Card Scale %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("fontScale", "Text Size %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 50, 15, 85, 1, "Layout & Motion"),
        fNum("rotation", "Card Tilt deg", -1.5, -20, 20, 0.5, "Layout & Motion"),
        fNum("animSpeed", "Animation Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("gridOpacity", "Editorial Grid %", 24, 0, 80, 2, "Effects & Polish"),
        fNum("bgBlur", "Backdrop Blur px", 4, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 42, 0, 85, 2, "Effects & Polish"),
        fBool("enableShadow", "Paper Drop Shadow", true),
        fMedia("mediaPath", "Archival Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.82 * scF);
        var h = Math.round(u * 0.38 * scF);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 50, 10, 90) / 100.0));
        var fs = Math.max(12, Math.round(w * 0.068 * fontScaleFactor()));
        var gridOp = vNum("gridOpacity", 24, 0, 80);

        var bg = ensurePlateMedia(c, "02_leica_camera.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 4, defDark: 46 });
        safeAddEffect(bg, "ecfx.cine-grade", { 1: 4, 2: 26, 3: 24, 6: 46 });
        if (gridOp > 1) {
          var dotGrid = addEditorialTextureOverlay(c, "tex_editorial_grid_dot.png", "Editorial Swiss Dot Grid", "Screen", Math.min(85, gridOp * 1.4), null);
          if (!dotGrid) {
            var gridLayer = c.layers.addSolid([0, 0, 0], "Editorial Grid Overlay", c.width, c.height, 1, c.duration);
            var gr = gridLayer.effect.addProperty("ec.generate.grid");
            try { gr.property(9).setValue([0.45, 0.55, 0.70, 1]); } catch (ignore) {}
            try { app.run("layer.setBlendMode", { layers: [gridLayer.id], mode: "Screen" }); } catch (ignore) {}
            gridLayer.transform.opacity.setValue(gridOp);
          }
        }

        var rig = addNullRig(c, cx, cy, "Vox Card Rig");

        var card = addShapeLayer(c, {
          kind: "rounded",
          name: "Vox Paper Card",
          size: [w, h],
          fill: vColHex("cardColor", "#F4F1EA"),
          stroke: "#D6CFC2",
          strokeWidth: 2
        });
        card.parent = rig;
        card.transform.position.setValue([0, 0]);
        maybeDropShadow(card, true);
        card.effect.addProperty("ec.stylize.roughenedges");
        safeAddEffect(card, "ecfx.paper-collage", { 1: 44, 2: 16, 3: 38, 4: 18, 5: 12 });
        var pt = card.effect.addProperty("ec.time.posterizetime");
        pt.property(1).setValue(12);
        addEditorialTextureOverlay(c, "tex_archival_newsprint.jpg", "Vox Newsprint Tooth", "Multiply", 34, card, w - 4, h - 4);

        var hlW = Math.round(w * 0.82);
        var hl = addShapeLayer(c, {
          kind: "rect",
          name: "Vox Highlighter",
          size: [hlW, Math.round(fs * 1.38)],
          fill: vColHex("accentColor", "#EAB308")
        });
        hl.parent = rig;
        hl.transform.anchorPoint.setValue([-hlW * 0.5, 0]);
        hl.transform.position.setValue([-hlW * 0.5, Math.round(h * 0.06)]);
        hl.transform.scale.setValueAtTime(t0 + speedDur(0.08), [0, 100]);
        hl.transform.scale.setValueAtTime(t0 + speedDur(0.48), [100, 100]);
        easeAll(hl.transform.scale, 88, 72);

        var kicker = addTextLayer(c, {
          text: vStr("tag", "FIG. 01 · ARCHIVE EVIDENCE"),
          name: "Vox Kicker",
          size: Math.max(8, Math.round(fs * 0.42)),
          fill: "#57534E",
          justify: "center"
        });
        kicker.parent = rig;
        kicker.transform.position.setValue([0, -Math.round(h * 0.23)]);
        setTextTracking(kicker, 140);

        var head = addTextLayer(c, {
          text: vStr("headline", "THE HIDDEN TRUTH"),
          name: "Vox Headline",
          size: fs,
          fill: vColHex("textColor", "#141413"),
          justify: "center"
        });
        head.parent = rig;
        head.transform.position.setValue([0, Math.round(h * 0.14)]);
        setTextTracking(head, -20);
        head.transform.opacity.setValueAtTime(t0, 0);
        head.transform.opacity.setValueAtTime(t0 + speedDur(0.25), 100);

        rig.transform.rotation.setValue(vNum("rotation", -1.5, -20, 20));
        rig.transform.scale.setValueAtTime(t0, [86, 86]);
        var endSc = c.width < c.height && w > c.width * 0.90 ? Math.max(68, Math.round((c.width * 0.88 / w) * 100)) : 100;
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.32), [endSc, endSc]);
        easeAll(rig.transform.scale, 84, 75);
        rig.transform.position.expression = "wiggle(1.5, " + Math.max(2, Math.round(u * 0.008)) + ");";

        return "Created Vox / Johnny Harris Highlighter Template.";
      }
    },
    {
      id: "tpl_magnates_chapter",
      name: "MagnatesMedia 3D Chapter",
      category: "Templates",
      kind: "vox",
      role: "Template (3D Documentary)",
      colors: [C.amber, [0.06, 0.08, 0.12, 1]],
      desc: "Dark 3D camera push documentary opener with glowing gold divider bar, tracked reveal & 35mm halation.",
      guide: {
        summary: "Moody 3D documentary title card pushed forward by a virtual 35mm cinema camera, glowing accent rule, and soft film halation.",
        layersInfo: "3D Background Photo + Dark Scrim + Animated 3D Camera + 3D Chapter Title (Halation) + Glowing Gold Rule + Subtitle.",
        howToUse: "Customize Chapter Heading, Subtitle, Gold Bar color, 3D Push Intensity, Halation glow, and Dark Scrim %.",
        proTip: "Drop in dark landscape architecture or moody portrait media to let the 3D parallax shine behind the serif/clean title."
      },
      schema: [
        fText("headline", "Chapter Heading", "CHAPTER 01"),
        fText("subtitle", "Chapter Subtitle", "HOW AN EMPIRE WAS BUILT"),
        fColor("accentColor", "Gold Bar & Sub Color", "#F59E0B"),
        fColor("textColor", "Title Color", "#F8FAFC"),
        fNum("fontScale", "Text Size %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("camPush", "3D Push Depth %", 30, 0, 60, 2, "Layout & Motion"),
        fNum("animSpeed", "Animation Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("halation", "35mm Halation", 115, 0, 180, 5, "Effects & Polish"),
        fNum("bgBlur", "Backdrop Blur px", 6, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Dark Scrim %", 78, 10, 95, 2, "Effects & Polish"),
        fBool("enableGlow", "Gold Bar Outer Glow", true),
        fMedia("mediaPath", "3D Backdrop Media")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var fs = Math.max(12, Math.round(u * 0.085 * fontScaleFactor()));
        var accentHex = vColHex("accentColor", "#F59E0B");
        var headHex = vColHex("textColor", "#F8FAFC");
        var pushFrac = vNum("camPush", 30, 0, 60) / 100.0;
        var hal = vNum("halation", 115, 0, 180);

        var bg = ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 60, applyBackdropOptics: true, defBlur: 6, defDark: 78 });
        bg.threeDLayer = true;
        safeSetValue(c, bg.transform.position, [cx, cy, Math.round(u * 0.25)]);
        var baseSc = bg.transform.scale.value;
        safeSetValue(c, bg.transform.scale, [baseSc[0] * 1.48, baseSc[1] * 1.48]);
        safeAddEffect(bg, "ecfx.cine-grade", { 1: 3, 2: 35, 3: 30, 6: 55 });

        var camRes = app.run("layer.newCamera", {
          name: "Magnates 3D Camera",
          preset: "35mm",
          position: [cx, cy, -Math.round(c.width * 1.15)],
          poi: [cx, cy, 0]
        });
        var cam = findLayerByIdOrName(c, camRes && camRes.layer, "Magnates 3D Camera");
        if (cam) {
          cam.transform.position.setValueAtTime(t0, [cx, cy, -Math.round(c.width * 1.18)]);
          cam.transform.position.setValueAtTime(t0 + speedDur(2.5), [cx, cy, -Math.round(c.width * Math.max(0.55, 1.18 - pushFrac))]);
          easeAll(cam.transform.position, 60, 60);
        }

        var title = addTextLayer(c, {
          text: vStr("headline", "CHAPTER 01"),
          name: "Magnates Chapter Title",
          position: [cx, cy - Math.round(fs * 0.25)],
          size: fs,
          fill: headHex,
          justify: "center"
        });
        title.threeDLayer = true;
        app.run("layer.applyTextPreset", { layer: title.id, preset: "trackingIn" });
        if (hal > 0) safeAddEffect(title, "ecfx.film-halation", { 1: 68, 2: 26, 3: 88, 4: hal, 5: 7 });

        var bar = addShapeLayer(c, {
          kind: "rect",
          name: "Magnates Gold Rule",
          size: [Math.round(u * 0.46), Math.max(3, Math.round(u * 0.008))],
          fill: accentHex,
          position: [cx, cy + Math.round(fs * 0.35)]
        });
        bar.threeDLayer = true;
        bar.transform.scale.setValueAtTime(t0, [0, 100]);
        bar.transform.scale.setValueAtTime(t0 + speedDur(0.5), [100, 100]);
        easeAll(bar.transform.scale, 86, 75);
        maybeOuterGlow(bar, true);

        var sub = addTextLayer(c, {
          text: vStr("subtitle", "HOW AN EMPIRE WAS BUILT"),
          name: "Magnates Subtitle",
          position: [cx, cy + Math.round(fs * 0.92)],
          size: Math.max(8, Math.round(fs * 0.40)),
          fill: accentHex,
          justify: "center"
        });
        sub.threeDLayer = true;
        sub.transform.opacity.setValueAtTime(t0 + speedDur(0.2), 0);
        sub.transform.opacity.setValueAtTime(t0 + speedDur(0.65), 100);
        return "Created MagnatesMedia 3D Chapter Template.";
      }
    },
    {
      id: "tpl_iman_ali_card",
      name: "Iman / Ali Glass Card",
      category: "Templates",
      kind: "glass",
      role: "Template (Glass UI)",
      colors: [C.accent, [0.08, 0.12, 0.20, 1]],
      desc: "Sleek frosted glassmorphic callout with glowing specular rim, live indicator dot & Bezier spring float.",
      guide: {
        summary: "Modern creator callout UI card combining dark glass translucency, crisp top specular highlight, and live status badge.",
        layersInfo: "Backdrop Plate (blurred/dimmed) + Floating Rig + Glass Card + Specular Rim + Live Indicator Dot + Masked Headline & Subtext.",
        howToUse: "Customize Headline, Subtext, Glass Fill/Opacity, Rim Glow color, Vertical Y position, and Spring speed.",
        proTip: "Set Glass Opacity % to 75 and Backdrop Blur px to 14 to let bokeh movement shimmer behind the frosted panel."
      },
      schema: [
        fText("headline", "Card Headline", "KEY INSIGHT"),
        fText("subtitle", "Card Subtext", "High-retention floating callout"),
        fColor("cardColor", "Glass Fill Color", "#0B1120"),
        fColor("accentColor", "Rim & Border Color", "#38BDF8"),
        fColor("dotColor", "Live Pulse Dot", "#34D399"),
        fColor("textColor", "Text Color", "#F8FAFC"),
        fNum("cardOpacity", "Glass Opacity %", 86, 30, 100, 2, "Colors"),
        fNum("cardScale", "Card Scale %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 50, 15, 85, 1, "Layout & Motion"),
        fNum("animSpeed", "Spring Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 8, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 28, 0, 85, 2, "Effects & Polish"),
        fBool("enableGlow", "Outer Rim Glow", true),
        fBool("enableShadow", "Drop Shadow", true),
        fMedia("mediaPath", "Background Scene")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.78 * scF);
        var h = Math.round(u * 0.34 * scF);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 50, 10, 90) / 100.0));
        var fs = Math.max(10, Math.round(w * 0.072));
        var rimHex = vColHex("accentColor", "#38BDF8");

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 8, defDark: 28 });

        var rig = addNullRig(c, cx, cy, "Glass Card Rig");

        var card = addShapeLayer(c, {
          kind: "rounded",
          name: "Glass Card BG",
          size: [w, h],
          fill: vColHex("cardColor", "#0F141F"),
          stroke: rimHex,
          strokeWidth: Math.max(1, Math.round(u * 0.003))
        });
        card.parent = rig;
        card.transform.position.setValue([0, 0]);
        card.transform.opacity.setValue(vNum("cardOpacity", 86, 30, 100));
        maybeDropShadow(card, true);
        maybeOuterGlow(card, true);
        addEditorialTextureOverlay(c, "tex_glass_frosted_noise.png", "Glass Frosted Acrylic Grain", "Screen", 20, card, w - 4, h - 4);

        var topSheen = addShapeLayer(c, {
          kind: "rect",
          name: "Glass Top Specular Rim",
          size: [Math.round(w * 0.78), Math.max(1, Math.round(u * 0.003))],
          fill: "#E0F2FE"
        });
        topSheen.parent = rig;
        topSheen.transform.position.setValue([0, -h * 0.5 + 3]);
        topSheen.transform.opacity.setValue(48);

        var dot = addShapeLayer(c, {
          kind: "ellipse",
          name: "Glass Live Dot",
          size: [Math.round(fs * 0.50), Math.round(fs * 0.50)],
          fill: vColHex("dotColor", "#10B981")
        });
        dot.parent = rig;
        dot.transform.position.setValue([-w * 0.39, -h * 0.14]);
        maybeOuterGlow(dot, true);

        var title = addTextLayer(c, {
          text: vStr("headline", "KEY INSIGHT"),
          name: "Glass Headline",
          size: fs,
          fill: vColHex("textColor", "#F4F1EA"),
          justify: "left"
        });
        title.parent = rig;
        setTextTracking(title, -18);
        title.transform.position.setValueAtTime(t0, [-w * 0.30, -h * 0.04 + 14]);
        title.transform.position.setValueAtTime(t0 + speedDur(0.28), [-w * 0.30, -h * 0.04]);
        easeAll(title.transform.position, 86, 80);
        title.transform.opacity.setValueAtTime(t0, 0);
        title.transform.opacity.setValueAtTime(t0 + speedDur(0.25), 100);

        var sub = addTextLayer(c, {
          text: vStr("subtitle", "High-retention floating callout"),
          name: "Glass Subtext",
          size: Math.max(8, Math.round(fs * 0.58)),
          fill: "#94A3B8",
          justify: "left"
        });
        sub.parent = rig;
        sub.transform.position.setValue([-w * 0.30, h * 0.22]);

        rig.transform.position.expression = "wiggle(0.8, " + Math.max(3, Math.round(u * 0.014)) + ");";
        rig.transform.scale.setValueAtTime(t0, [74, 74]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.26), [104, 104]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.40), [100, 100]);
        easeAll(rig.transform.scale, 88, 78);
        return "Created Iman / Ali Abdaal Glass Card.";
      }
    },
    {
      id: "tpl_kurzgesagt_burst",
      name: "Kurzgesagt Vector Burst",
      category: "Templates",
      kind: "burst",
      role: "Template (Vector Motion)",
      colors: [C.accent, C.pink],
      desc: "Crisp Kurzgesagt-style concentric flat vector rings + trim-path orbital stroke & bouncy pop title.",
      guide: {
        summary: "Vibrant flat-vector science explainer centerpiece with staggered concentric discs, sweeping Trim-Paths orbit, and snappy overshoot text.",
        layersInfo: "Space Solid Backdrop + 3 Staggered Concentric Shape Discs + Trim-Path Orbit Stroke + Overshoot Hero Title.",
        howToUse: "Recolor Space Backdrop, Outer/Middle/Core ring colors, Orbit Stroke color, and adjust Burst Scale & Speed.",
        proTip: "Replace Headline with single punchy numbers ('100 BILLION') or section titles during explainer voiceovers."
      },
      schema: [
        fText("headline", "Center Title", "HOW IT WORKS"),
        fColor("bgColor", "Space Backdrop", "#120A38"),
        fColor("outerColor", "Outer Ring Color", "#1E3A8A"),
        fColor("ringColor", "Middle Ring Color", "#38BDF8"),
        fColor("accentColor", "Inner Core Color", "#F472B6"),
        fColor("orbitColor", "Orbit Stroke Color", "#FDE047"),
        fColor("textColor", "Title Color", "#FFFBEB"),
        fNum("cardScale", "Burst Scale %", 100, 45, 180, 5, "Layout & Motion"),
        fNum("fontScale", "Title Size %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("animSpeed", "Burst Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Title Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var baseR = Math.round(u * 0.68 * cardScaleFactor());
        var fs = Math.max(12, Math.round(u * 0.088 * fontScaleFactor()));

        c.layers.addSolid(vColRgb("bgColor", "#120A38"), "Kurzgesagt Space BG", c.width, c.height, 1, c.duration);

        var ringColors = [
          vColHex("outerColor", "#1E3A8A"),
          vColHex("ringColor", "#38BDF8"),
          vColHex("accentColor", "#F472B6")
        ];
        for (var r = 0; r < ringColors.length; r++) {
          var d = Math.round(baseR * (1.0 - r * 0.24));
          var ring = addShapeLayer(c, {
            kind: "ellipse",
            name: "Kurz Ring " + (r + 1),
            size: [d, d],
            fill: ringColors[r],
            position: [cx, cy]
          });
          var delay = speedDur(r * 0.06);
          ring.transform.scale.setValueAtTime(t0 + delay, [0, 0]);
          ring.transform.scale.setValueAtTime(t0 + delay + speedDur(0.24), [108, 108]);
          ring.transform.scale.setValueAtTime(t0 + delay + speedDur(0.38), [100, 100]);
          easeAll(ring.transform.scale, 84, 78);
        }

        var orbitR = Math.round(baseR * 0.56);
        var orbitPts = [];
        for (var a = 0; a < 16; a++) {
          var ang = (a / 16) * Math.PI * 2;
          orbitPts.push([cx + Math.cos(ang) * orbitR, cy + Math.sin(ang) * orbitR]);
        }
        var orbRes = app.run("shape.newPath", {
          space: "comp",
          vertices: orbitPts,
          closed: true,
          fill: false,
          stroke: vColHex("orbitColor", "#FDE047"),
          strokeWidth: Math.max(2, Math.round(u * 0.008)),
          name: "Kurz Orbit Sweep"
        });
        addTrimAnimation(c, orbRes, t0 + speedDur(0.06), 0.65, false);

        var txt = addTextLayer(c, {
          text: vStr("headline", "HOW IT WORKS"),
          name: "Kurz Title",
          position: [cx, cy + Math.round(fs * 0.34)],
          size: fs,
          fill: vColHex("textColor", "#FFFBEB"),
          justify: "center"
        });
        maybeDropShadow(txt, true);
        txt.transform.scale.setValueAtTime(t0 + speedDur(0.10), [0, 0]);
        txt.transform.scale.setValueAtTime(t0 + speedDur(0.28), [110, 110]);
        txt.transform.scale.setValueAtTime(t0 + speedDur(0.40), [100, 100]);
        easeAll(txt.transform.scale, 86, 78);
        return "Created Kurzgesagt Vector Burst Template.";
      }
    },
    {
      id: "tpl_lemmino_doc",
      name: "Lemmino Minimal Doc",
      category: "Templates",
      kind: "streak",
      role: "Template (Minimal Doc)",
      colors: [[0.78, 0.84, 0.90, 1], [0.05, 0.06, 0.09, 1]],
      desc: "Minimalist space documentary grid + tracked reveal + hairline divider & case-file date tag.",
      guide: {
        summary: "Atmosphere-first documentary title card inspired by Lemmino's hypnotic pacing, monochrome grid, and slow letter tracking.",
        layersInfo: "Dark Slate Grid & Vignette Backdrop + Tracked-In Title + Expanding Hairline Divider + Case-File Subtitle.",
        howToUse: "Customize Title, Case Subtitle, Slate & Line colors, Grid Density, Vertical position, and Reveal speed.",
        proTip: "Pair with low ambient drone sound design and fade in over 2 seconds before fading to black."
      },
      schema: [
        fText("headline", "Documentary Title", "THE MYSTERY"),
        fText("subtitle", "Case Subtitle", "CASE FILE · 1998"),
        fColor("bgColor", "Slate Backdrop", "#0A0D14"),
        fColor("textColor", "Title Color", "#E2E8F0"),
        fColor("accentColor", "Rule Line Color", "#94A3B8"),
        fNum("fontScale", "Title Size %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 50, 15, 85, 1, "Layout & Motion"),
        fNum("gridLines", "Grid Density", 18, 4, 48, 2, "Effects & Polish"),
        fNum("animSpeed", "Reveal Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 50, 10, 90) / 100.0));
        var fs = Math.max(11, Math.round(u * 0.072 * fontScaleFactor()));

        var bg = c.layers.addSolid(vColRgb("bgColor", "#0A0D14"), "Lemmino Slate", c.width, c.height, 1, c.duration);
        var gr = bg.effect.addProperty("ec.generate.grid");
        try {
          gr.property(9).setValue([0.22, 0.28, 0.38, 0.65]);
          gr.property(10).setValue(vNum("gridLines", 18, 4, 48));
        } catch (ignore) {}
        bg.effect.addProperty("ec.stylize.ccvignette");

        var title = addTextLayer(c, {
          text: vStr("headline", "THE MYSTERY"),
          name: "Lemmino Title",
          position: [cx, cy - Math.round(fs * 0.18)],
          size: fs,
          fill: vColHex("textColor", "#E2E8F0"),
          justify: "center"
        });
        app.run("layer.applyTextPreset", { layer: title.id, preset: "trackingIn" });

        var rule = addShapeLayer(c, {
          kind: "rect",
          name: "Lemmino Hairline",
          size: [Math.round(u * 0.40), 2],
          fill: vColHex("accentColor", "#94A3B8"),
          position: [cx, cy + Math.round(fs * 0.38)]
        });
        rule.transform.scale.setValueAtTime(t0, [0, 100]);
        rule.transform.scale.setValueAtTime(t0 + speedDur(0.52), [100, 100]);
        easeAll(rule.transform.scale, 86, 76);

        var tag = addTextLayer(c, {
          text: vStr("subtitle", "CASE FILE · 1998"),
          name: "Lemmino Subtitle",
          position: [cx, cy + Math.round(fs * 0.92)],
          size: Math.max(8, Math.round(fs * 0.38)),
          fill: "#64748B",
          justify: "center"
        });
        tag.transform.opacity.setValueAtTime(t0 + speedDur(0.18), 0);
        tag.transform.opacity.setValueAtTime(t0 + speedDur(0.60), 100);
        return "Created Lemmino Minimal Documentary Template.";
      }
    },
    {
      id: "tpl_devin_hook",
      name: "Devin Jatho Reel Hook",
      category: "Templates",
      kind: "type",
      role: "Template (Reels Hook)",
      colors: [C.amber, C.pink],
      desc: "High-retention Instagram Reel hook with kicker pill, thick-outlined overshoot headline, shadow & RGB split.",
      guide: {
        summary: "Built to stop the scroll in the first 0.5 seconds: high-contrast kicker pill above an oversized, chromatically split hook headline.",
        layersInfo: "Hook Video/Photo + Dim Scrim + Bouncy Kicker Pill + Kicker Text + Overshoot Outlined Headline with RGB Prism Edge.",
        howToUse: "Customize Kicker Pill, Headline, Pill/Text/Outline colors, Hook Size %, RGB Split, and Backdrop Blur/Dim.",
        proTip: "Place at time 0.0s with an immediate Swoosh SFX and cut to talking head at 1.2s for peak retention."
      },
      schema: [
        fText("tag", "Kicker Pill", "STOP SCROLLING"),
        fText("headline", "Big Hook Text", "WATCH THIS"),
        fColor("accentColor", "Pill Color", "#FACC15"),
        fColor("textColor", "Headline Color", "#FFFFFF"),
        fColor("strokeColor", "Outline Color", "#09090B"),
        fNum("fontScale", "Hook Size %", 100, 50, 190, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 50, 15, 85, 1, "Layout & Motion"),
        fNum("prismAmt", "RGB Edge Split", 7, 0, 40, 1, "Effects & Polish"),
        fNum("animSpeed", "Pop Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 0, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 18, 0, 85, 2, "Effects & Polish"),
        fBool("enableShadow", "Drop Shadow", true),
        fMedia("mediaPath", "Hook Video / Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 50, 10, 90) / 100.0));
        var fs = Math.max(14, Math.round(u * 0.105 * fontScaleFactor()));
        var prismAmt = vNum("prismAmt", 7, 0, 40);

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 0, defDark: 18 });

        var pill = addShapeLayer(c, {
          kind: "rounded",
          name: "Hook Kicker Pill",
          size: [Math.round(u * 0.50), Math.max(16, Math.round(fs * 0.64))],
          fill: vColHex("accentColor", "#FACC15"),
          position: [cx, cy - Math.round(fs * 0.85)]
        });
        maybeDropShadow(pill, true);
        pill.transform.scale.setValueAtTime(t0, [0, 0]);
        pill.transform.scale.setValueAtTime(t0 + speedDur(0.16), [106, 106]);
        pill.transform.scale.setValueAtTime(t0 + speedDur(0.26), [100, 100]);
        easeAll(pill.transform.scale, 84, 78);

        addTextLayer(c, {
          text: vStr("tag", "STOP SCROLLING"),
          name: "Hook Kicker",
          position: [cx, cy - Math.round(fs * 0.72)],
          size: Math.max(8, Math.round(fs * 0.38)),
          fill: "#09090B",
          justify: "center"
        });

        var txt = addTextLayer(c, {
          text: vStr("headline", "WATCH THIS"),
          name: "Viral Hook Text",
          position: [cx, cy + Math.round(fs * 0.42)],
          size: fs,
          fill: vColHex("textColor", "#FFFFFF"),
          stroke: vColHex("strokeColor", "#09090B"),
          applyStroke: true,
          strokeWidth: Math.max(2, Math.round(fs * 0.08)),
          strokeOverFill: false,
          justify: "center"
        });
        maybeDropShadow(txt, true);
        txt.transform.scale.setValueAtTime(t0 + speedDur(0.05), [25, 25]);
        txt.transform.scale.setValueAtTime(t0 + speedDur(0.22), [116, 116]);
        txt.transform.scale.setValueAtTime(t0 + speedDur(0.34), [100, 100]);
        easeAll(txt.transform.scale, 88, 78);
        if (prismAmt > 0) safeAddEffect(txt, "ecfx.rgb-prism", { 1: prismAmt, 4: 45 });
        return "Created Devin Jatho Reel Hook Template.";
      }
    },
    {
      id: "tpl_mixed_media",
      name: "Mixed Media Pinterest Collage",
      category: "Templates",
      kind: "vox",
      role: "Template (Collage)",
      colors: [[0.95, 0.92, 0.85, 1], C.pink],
      desc: "Torn-paper cutout framing your photo/clip over archival parchment with masking tape, 12fps jitter & print texture.",
      guide: {
        summary: "Physical scrapbook frame aesthetic from Pinterest aesthetic edits and fashion lookbooks, complete with 12fps stop-motion wiggle.",
        layersInfo: "Parchment Texture BG + Torn Mat Card + Featured Cutout Photo Slot (fitted & paper-textured) + Masking Tape Strips + Note.",
        howToUse: "Pin your photo into Featured Cutout Photo, customize Paper/Tape colors, Tilt angle, Grain, and Note caption.",
        proTip: "You can pin a second texture into Paper Texture BG from the Media Board (Openverse / Wikimedia / Local Folder)!"
      },
      schema: [
        fText("headline", "Scrapbook Note", "SCRAPBOOK · VOL 04"),
        fColor("cardColor", "Torn Mat Paper", "#F4EFE6"),
        fColor("accentColor", "Masking Tape Color", "#FDE047"),
        fColor("textColor", "Note Color", "#1F2937"),
        fNum("cardScale", "Frame Scale %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("rotation", "Tilt Angle deg", -2.5, -20, 20, 0.5, "Layout & Motion"),
        fNum("paperGrain", "Paper Grain", 36, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Pop Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Mat Drop Shadow", true),
        fMedia("mediaPath", "Featured Cutout Photo"),
        fMedia("mediaPath2", "Paper Texture BG")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var frameW = Math.round(u * 0.68 * scF);
        var frameH = Math.round(u * 0.78 * scF);
        var rotDeg = vNum("rotation", -2.5, -20, 20);
        var grain = vNum("paperGrain", 36, 0, 100);
        var tapeHex = vColHex("accentColor", "#FDE047");

        var bg = importMediaToComp(c, resolveMediaSlot("mediaPath2", resolveEditorialTexture("tex_kraft_paper_wrinkled.jpg")), true);
        if (bg) {
          fitCover(c, bg, 20);
          safeAddEffect(bg, "ecfx.paper-collage", { 1: Math.min(100, grain + 8), 2: 18, 3: 35, 4: 24, 5: 12 });
        } else {
          bg = c.layers.addSolid([0.14, 0.12, 0.11], "Collage Paper BG", c.width, c.height, 1, c.duration);
        }
        addEditorialTextureOverlay(c, "tex_dust_scratches_overlay.png", "Collage Film Dust Overlay", "Screen", 28, null);

        var mat = addShapeLayer(c, {
          kind: "rect",
          name: "Collage Torn Mat",
          size: [frameW + 26, frameH + 68],
          fill: vColHex("cardColor", "#F4F1EA"),
          stroke: "#D8D2C5",
          strokeWidth: 2,
          position: [cx, cy]
        });
        mat.transform.rotation.setValue(rotDeg);
        mat.effect.addProperty("ec.stylize.roughenedges");
        maybeDropShadow(mat, true);
        addEditorialTextureOverlay(c, "tex_archival_newsprint.jpg", "Mat Archival Tooth", "Multiply", 32, mat, frameW + 24, frameH + 66);

        var subject = ensurePlateMedia(c, "02_leica_camera.jpg", { forceStarter: !studioVar("mediaPath", "") && c.numLayers <= 2, noCover: true, ignoreLayer: mat });
        if (subject && subject !== mat) {
          subject.moveBefore(mat);
          subject.parent = mat;
          subject.transform.position.setValue([0, -22]);
          fitBox(subject, frameW - 14, frameH - 18);
          safeAddEffect(subject, "ecfx.paper-collage", { 1: grain, 2: 16, 3: 28, 4: 14, 5: 12 });
        }

        var tapeL = addEditorialTextureOverlay(c, "tex_masking_tape_strip.png", "Masking Tape TL", null, 90, mat, Math.round(frameW * 0.36), Math.max(18, Math.round(u * 0.068)));
        if (!tapeL) {
          tapeL = addShapeLayer(c, { kind: "rect", name: "Masking Tape TL", size: [Math.round(frameW * 0.34), Math.max(12, Math.round(u * 0.055))], fill: tapeHex });
          tapeL.parent = mat;
          tapeL.transform.opacity.setValue(84);
        }
        tapeL.transform.position.setValue([-frameW * 0.38, -frameH * 0.49 - 14]);
        tapeL.transform.rotation.setValue(-28);

        var tapeR = addEditorialTextureOverlay(c, "tex_masking_tape_strip.png", "Masking Tape BR", null, 88, mat, Math.round(frameW * 0.32), Math.max(16, Math.round(u * 0.064)));
        if (!tapeR) {
          tapeR = addShapeLayer(c, { kind: "rect", name: "Masking Tape BR", size: [Math.round(frameW * 0.30), Math.max(12, Math.round(u * 0.052))], fill: tapeHex });
          tapeR.parent = mat;
          tapeR.transform.opacity.setValue(82);
        }
        tapeR.transform.position.setValue([frameW * 0.40, frameH * 0.38]);
        tapeR.transform.rotation.setValue(-24);

        var note = addTextLayer(c, {
          text: vStr("headline", "SCRAPBOOK · VOL 04"),
          name: "Collage Caption",
          size: Math.max(9, Math.round(u * 0.038)),
          fill: vColHex("textColor", "#141413"),
          justify: "center"
        });
        note.parent = mat;
        note.transform.position.setValue([0, frameH * 0.5 - 6]);
        setTextTracking(note, 85);

        mat.transform.scale.setValueAtTime(t0, [82, 82]);
        var maxFit = c.width < c.height && (frameW + 26) > c.width * 0.88 ? Math.max(66, Math.round((c.width * 0.86 / (frameW + 26)) * 100)) : 100;
        mat.transform.scale.setValueAtTime(t0 + speedDur(0.32), [maxFit, maxFit]);
        easeAll(mat.transform.scale, 85, 76);
        mat.transform.rotation.expression = "posterizeTime(12); " + rotDeg.toFixed(1) + " + wiggle(2, 1.4);";

        return "Created Mixed Media Pinterest Collage.";
      }
    },

    // === VIRAL REELS & PINTEREST AESTHETIC TEMPLATES ===
    {
      id: "tpl_red_string",
      name: "Red String Detective Board",
      category: "Templates",
      kind: "box",
      role: "Template (Investigation)",
      colors: [[0.92, 0.22, 0.24, 1], [0.16, 0.14, 0.13, 1]],
      desc: "True-crime / conspiracy board with pinned evidence photos, animated red Trim-Path strings & dark cork grid.",
      guide: {
        summary: "Classic crime-documentary visual board with tilted evidence polaroids, pushpins, and an animated connecting red string.",
        layersInfo: "Dark Corkboard Grid + 2 Tilted Evidence Cards + 2 Photo Slots + Pushpins + Trim-Path Animated Red Evidence String.",
        howToUse: "Pin Suspect A & Clue #02 photos into Evidence Slot 1 & 2, edit labels, and customize Pin/String & Paper Card colors.",
        proTip: "Swap Pin & String Color to Amber #F59E0B or Cyber Cyan #38BDF8 for corporate scandal or tech investigation videos."
      },
      schema: [
        fText("headline", "Evidence Card 1", "SUSPECT A"),
        fText("subtitle", "Evidence Card 2", "CLUE #02"),
        fColor("cardColor", "Card Paper Color", "#F8FAFC"),
        fColor("accentColor", "Pin & String Color", "#EF4444"),
        fNum("cardScale", "Evidence Scale %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("animSpeed", "String Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Card Drop Shadows", true),
        fMedia("mediaPath", "Evidence Photo 1"),
        fMedia("mediaPath2", "Evidence Photo 2")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var pinHex = vColHex("accentColor", "#EF4444");
        var paperHex = vColHex("cardColor", "#F8FAFC");

        var board = c.layers.addSolid([0.09, 0.08, 0.08], "Detective Corkboard", c.width, c.height, 1, c.duration);
        var gr = board.effect.addProperty("ec.generate.grid");
        try { gr.property(9).setValue([0.24, 0.20, 0.18, 0.35]); } catch (ignore) {}
        board.effect.addProperty("ec.stylize.ccvignette");

        var cw = Math.round(u * 0.38 * scF);
        var ch = Math.round(u * 0.42 * scF);
        var p1 = [cx - Math.round(u * 0.20), cy - Math.round(u * 0.16)];
        var p2 = [cx + Math.round(u * 0.20), cy + Math.round(u * 0.14)];

        var pins = [
          { pos: p1, rot: -5, path: resolveMediaSlot("mediaPath", "04_street_portrait.jpg"), label: vStr("headline", "SUSPECT A") },
          { pos: p2, rot: 4, path: resolveMediaSlot("mediaPath2", "02_leica_camera.jpg"), label: vStr("subtitle", "CLUE #02") }
        ];

        for (var i = 0; i < pins.length; i++) {
          var cfg = pins[i];
          var card = addShapeLayer(c, {
            kind: "rect",
            name: "Evidence Frame " + (i + 1),
            size: [cw + 18, ch + 38],
            fill: paperHex,
            position: cfg.pos
          });
          card.transform.rotation.setValue(cfg.rot);
          maybeDropShadow(card, true);

          var ph = importMediaToComp(c, cfg.path, false);
          if (ph) {
            ph.parent = card;
            ph.transform.position.setValue([0, -10]);
            fitBox(ph, cw, ch);
          }

          var lbl = addTextLayer(c, {
            text: cfg.label,
            name: "Evidence Label " + (i + 1),
            size: Math.max(8, Math.round(u * 0.036)),
            fill: "#111827",
            justify: "center"
          });
          lbl.parent = card;
          lbl.transform.position.setValue([0, ch * 0.5 + 10]);

          var pin = addShapeLayer(c, {
            kind: "ellipse",
            name: "Red Pushpin " + (i + 1),
            size: [Math.round(u * 0.045), Math.round(u * 0.045)],
            fill: pinHex
          });
          pin.parent = card;
          pin.transform.position.setValue([0, -ch * 0.5 - 8]);
          maybeDropShadow(pin, true);
        }

        var strRes = app.run("shape.newPath", {
          space: "comp",
          vertices: [p1, [cx, cy + Math.round(u * 0.05)], p2],
          closed: false,
          fill: false,
          stroke: pinHex,
          strokeWidth: Math.max(3, Math.round(u * 0.011)),
          name: "Red Evidence String"
        });
        addTrimAnimation(c, strRes, t0 + speedDur(0.08), 0.70, false);
        if (strRes && strRes.layer) maybeDropShadow({ id: strRes.layer }, true);

        return "Created Red String Detective Board.";
      }
    },
    {
      id: "tpl_polaroid_stack",
      name: "Polaroid Photo Stack Drop",
      category: "Templates",
      kind: "clones",
      role: "Template (Photo Stack)",
      colors: [[0.96, 0.96, 0.94, 1], C.amber],
      desc: "3 tilted physical Polaroid prints wrapping your photos with Easy-Ease drop-in & handwritten caption.",
      guide: {
        summary: "Three layered physical instant-print Polaroids cascade into frame above a blurred cinematic memory backdrop.",
        layersInfo: "Blurred Cinematic Backdrop + 3 Staggered Tilted Polaroid Frames + 3 Swappable Photo Slots + Handwritten Hero Caption.",
        howToUse: "Pin up to 3 distinct photos from the Media Board into Top/Mid/Back Polaroid slots, customize Paper color, Blur & Drop Speed.",
        proTip: "Match Backdrop Dim % around 25-35% so the crisp white Polaroid borders lift off dark or golden scenery."
      },
      schema: [
        fText("headline", "Handwritten Caption", "MEMORIES · ROLL 01"),
        fColor("cardColor", "Polaroid Paper Color", "#FAF8F2"),
        fColor("textColor", "Caption Ink Color", "#1E293B"),
        fNum("cardScale", "Polaroid Scale %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("animSpeed", "Drop Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 18, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 22, 0, 85, 2, "Effects & Polish"),
        fBool("enableShadow", "Print Drop Shadows", true),
        fMedia("mediaPath", "Top Polaroid Photo"),
        fMedia("mediaPath2", "Middle Polaroid Photo"),
        fMedia("mediaPath3", "Bottom Polaroid Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var paperHex = vColHex("cardColor", "#FAF8F2");

        var bg = ensurePlateMedia(c, "03_mountain_golden.jpg", { pad: 20, forceStarter: true, applyBackdropOptics: true, defBlur: 18, defDark: 24 });
        safeAddEffect(bg, "ecfx.cine-grade", { 1: 2, 2: 20, 3: 18, 6: 42 });
        addEditorialTextureOverlay(c, "tex_dust_scratches_overlay.png", "Polaroid Film Grain", "Screen", 26, null);

        var imgs = [
          resolveMediaSlot("mediaPath", "07_tokyo_dusk.jpg"),
          resolveMediaSlot("mediaPath2", "06_dark_academia.jpg"),
          resolveMediaSlot("mediaPath3", "02_leica_camera.jpg")
        ];
        var rots = [-8, 7, -2];
        var dx = [-u * 0.08 * scF, u * 0.09 * scF, 0];
        var dy = [-u * 0.03 * scF, u * 0.04 * scF, 0];
        var fw = Math.round(u * 0.54 * scF);
        var fh = Math.round(u * 0.56 * scF);
        var polPaper = vColHex("cardColor", "#F5F2EB");

        for (var i = 0; i < 3; i++) {
          var delay = speedDur(i * 0.14);
          var pol = addShapeLayer(c, {
            kind: "rect",
            name: "Polaroid Card " + (i + 1),
            size: [fw + 22, fh + Math.round(u * 0.13)],
            fill: polPaper,
            stroke: "#DCD6CA",
            strokeWidth: 1
          });
          pol.transform.position.setValueAtTime(t0 + delay, [cx + dx[i], cy + dy[i] - u * 0.25]);
          pol.transform.position.setValueAtTime(t0 + delay + speedDur(0.36), [cx + dx[i], cy + dy[i]]);
          easeAll(pol.transform.position, 86, 78);
          pol.transform.rotation.setValue(rots[i]);
          pol.transform.scale.setValueAtTime(t0 + delay, [118, 118]);
          pol.transform.scale.setValueAtTime(t0 + delay + speedDur(0.36), [100, 100]);
          easeAll(pol.transform.scale, 86, 78);
          maybeDropShadow(pol, true);

          var ph = importMediaToComp(c, imgs[2 - i], false);
          if (ph) {
            ph.parent = pol;
            ph.transform.position.setValue([0, -Math.round(u * 0.042)]);
            fitBox(ph, fw, fh);
          }

          if (i === 2) {
            var polTape = addEditorialTextureOverlay(c, "tex_masking_tape_strip.png", "Polaroid Corner Tape", null, 86, pol, Math.round(fw * 0.34), Math.max(14, Math.round(u * 0.055)));
            if (polTape) {
              polTape.transform.position.setValue([Math.round(fw * 0.26), -Math.round(fh * 0.50)]);
              polTape.transform.rotation.setValue(18);
            }
            var cap = addTextLayer(c, {
              text: vStr("headline", "MEMORIES · ROLL 01"),
              name: "Polaroid Handwritten",
              size: Math.max(9, Math.round(u * 0.040)),
              fill: vColHex("textColor", "#141413"),
              justify: "center"
            });
            cap.parent = pol;
            cap.transform.position.setValue([0, fh * 0.5 + Math.round(u * 0.015)]);
            setTextTracking(cap, 65);
          }
        }
        return "Created 3-Card Polaroid Photo Stack.";
      }
    },
    {
      id: "tpl_spotify_card",
      name: "Spotify Music Player Widget",
      category: "Templates",
      kind: "glass",
      role: "Template (Music HUD)",
      colors: [C.mint, [0.08, 0.10, 0.13, 1]],
      desc: "Viral aesthetic Now-Playing widget with rounded album art, glowing track title & animated progress bar.",
      guide: {
        summary: "Floating transparent music player card designed for Reels, music edits, and aesthetic car/night drives.",
        layersInfo: "Background Video/Photo + Parent Widget Rig + Dark Glass Card + Album Art Slot + Track/Artist Copy + Animated Progress Bar.",
        howToUse: "Edit Song Title and Artist & Year, pin Album Cover Art into Slot 2, adjust Vertical Position % & Card Scale %.",
        proTip: "Set Background Plate to a nighttime neon video while pinning contrasting album cover art for depth separation."
      },
      schema: [
        fText("headline", "Song Title", "Midnight City Lights"),
        fText("subtitle", "Artist & Year", "Lo-Fi Archives · 2026"),
        fColor("cardColor", "Widget Dark Fill", "#111827"),
        fColor("accentColor", "Accent & Progress Bar", "#10B981"),
        fColor("textColor", "Song Title Color", "#FFFFFF"),
        fNum("cardOpacity", "Card Opacity %", 90, 40, 100, 2, "Colors"),
        fNum("cardScale", "Widget Scale %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 72, 15, 86, 1, "Layout & Motion"),
        fNum("animSpeed", "Entry Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 0, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 18, 0, 85, 2, "Effects & Polish"),
        fBool("enableShadow", "Widget Drop Shadow", true),
        fMedia("mediaPath", "Background Plate"),
        fMedia("mediaPath2", "Album Cover Art")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.80 * scF);
        var h = Math.round(u * 0.32 * scF);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 72, 12, 90) / 100.0));
        var accentHex = vColHex("accentColor", "#10B981");

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 0, defDark: 18 });

        var rig = addNullRig(c, cx, cy, "Spotify Player Rig");

        var card = addShapeLayer(c, {
          kind: "rounded",
          name: "Spotify Glass Card",
          size: [w, h],
          fill: vColHex("cardColor", "#111827"),
          stroke: accentHex,
          strokeWidth: 1.5
        });
        card.parent = rig;
        card.transform.position.setValue([0, 0]);
        card.transform.opacity.setValue(vNum("cardOpacity", 90, 40, 100));
        maybeDropShadow(card, true);

        var artSize = Math.round(h * 0.64);
        var art = importMediaToComp(c, resolveMediaSlot("mediaPath2", "07_tokyo_dusk.jpg"), false);
        if (art) {
          art.parent = rig;
          art.transform.position.setValue([-w * 0.5 + artSize * 0.72, -h * 0.06]);
          fitBox(art, artSize, artSize);
        }

        var fs = Math.max(9, Math.round(h * 0.135));
        var title = addTextLayer(c, {
          text: vStr("headline", "Midnight City Lights"),
          name: "Song Title",
          size: fs,
          fill: vColHex("textColor", "#FFFFFF"),
          justify: "left"
        });
        title.parent = rig;
        title.transform.position.setValue([-w * 0.5 + artSize * 1.38, -h * 0.13]);

        var artist = addTextLayer(c, {
          text: vStr("subtitle", "Lo-Fi Archives · 2026"),
          name: "Artist Name",
          size: Math.max(8, Math.round(fs * 0.74)),
          fill: "#94A3B8",
          justify: "left"
        });
        artist.parent = rig;
        artist.transform.position.setValue([-w * 0.5 + artSize * 1.38, h * 0.06]);

        var barW = Math.round(w * 0.84);
        var trackBg = addShapeLayer(c, {
          kind: "rounded",
          name: "Progress Track",
          size: [barW, Math.max(4, Math.round(h * 0.035))],
          fill: "#334155"
        });
        trackBg.parent = rig;
        trackBg.transform.position.setValue([0, h * 0.33]);

        var trackFill = addShapeLayer(c, {
          kind: "rounded",
          name: "Progress Fill",
          size: [barW, Math.max(4, Math.round(h * 0.035))],
          fill: accentHex
        });
        trackFill.parent = rig;
        trackFill.transform.anchorPoint.setValue([-barW * 0.5, 0]);
        trackFill.transform.position.setValue([-barW * 0.5, h * 0.33]);
        trackFill.transform.scale.setValueAtTime(t0, [8, 100]);
        trackFill.transform.scale.setValueAtTime(t0 + Math.min(3.0, c.duration * 0.8), [88, 100]);

        rig.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.12)]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.35), [cx, cy]);
        easeAll(rig.transform.position, 88, 78);
        rig.transform.opacity.setValueAtTime(t0, 0);
        rig.transform.opacity.setValueAtTime(t0 + speedDur(0.25), 100);

        return "Created Spotify Player Widget.";
      }
    },
    {
      id: "tpl_imessage_thread",
      name: "Viral iMessage Chat Bubbles",
      category: "Templates",
      kind: "box",
      role: "Template (Storytelling UI)",
      colors: [[0.06, 0.52, 0.98, 1], [0.22, 0.25, 0.30, 1]],
      desc: "3 staggered iOS chat bubbles popping up with spring Bezier bounce over your clip for instant storytelling.",
      guide: {
        summary: "Instant text-message conversation thread with staggered spring pop-in animations over any talking-head or b-roll background.",
        layersInfo: "Backdrop Clip (+ optional Blur/Dim) + 3 Rounded Chat Bubbles (Received Dark / Sent Blue) with parented white typography.",
        howToUse: "Edit Message 1, Message 2 (Reply), and Message 3, customize Sent/Received bubble colors, Scale %, and Pop Speed.",
        proTip: "Change Sent Bubble color to Emerald #10B981 for SMS/WhatsApp style or Violet #8B5CF6 for Instagram DM threads."
      },
      schema: [
        fText("tag", "Message 1 (Received)", "wait did you see that?"),
        fText("headline", "Message 2 (Sent Reply)", "NO WAY YOU DID THIS"),
        fText("subtitle", "Message 3 (Received)", "watch till the end..."),
        fColor("accentColor", "Sent Bubble Color", "#0EA5E9"),
        fColor("cardColor", "Received Bubble Color", "#1E293B"),
        fColor("textColor", "Message Text Color", "#FFFFFF"),
        fNum("cardScale", "Bubble Scale %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("animSpeed", "Pop Cadence Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 6, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 28, 0, 85, 2, "Effects & Polish"),
        fBool("enableShadow", "Bubble Drop Shadows", true),
        fMedia("mediaPath", "Background Clip")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var sentHex = vColHex("accentColor", "#0EA5E9");
        var recvHex = vColHex("cardColor", "#1E293B");
        var txtHex = vColHex("textColor", "#FFFFFF");

        ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 6, defDark: 28 });

        var bubbles = [
          { text: vStr("tag", "wait did you see that?"), sent: false, y: -u * 0.16 * scF, fill: recvHex },
          { text: vStr("headline", "NO WAY YOU DID THIS"), sent: true, y: 0, fill: sentHex },
          { text: vStr("subtitle", "watch till the end..."), sent: false, y: u * 0.16 * scF, fill: recvHex }
        ];
        var bw = Math.round(u * 0.62 * scF);
        var bh = Math.max(24, Math.round(u * 0.11 * scF));
        var fs = Math.max(9, Math.round(u * 0.040 * scF));

        for (var i = 0; i < bubbles.length; i++) {
          var b = bubbles[i];
          var bx = cx + (b.sent ? u * 0.08 * scF : -u * 0.08 * scF);
          var by = cy + b.y;
          var delay = speedDur(i * 0.22);

          var pill = addShapeLayer(c, {
            kind: "rounded",
            name: "Chat Bubble " + (i + 1),
            size: [bw, bh],
            fill: b.fill,
            position: [bx, by]
          });
          maybeDropShadow(pill, true);

          var txt = addTextLayer(c, {
            text: b.text,
            name: "Chat Copy " + (i + 1),
            size: fs,
            fill: txtHex,
            justify: "center"
          });
          txt.parent = pill;
          txt.transform.position.setValue([0, Math.round(fs * 0.30)]);

          pill.transform.scale.setValueAtTime(t0 + delay, [20, 20]);
          pill.transform.scale.setValueAtTime(t0 + delay + speedDur(0.18), [108, 108]);
          pill.transform.scale.setValueAtTime(t0 + delay + speedDur(0.30), [100, 100]);
          easeAll(pill.transform.scale, 88, 76);
        }
        return "Created Viral iMessage Chat Thread.";
      }
    },
    {
      id: "tpl_vogue_magazine",
      name: "Editorial Magazine Cover",
      category: "Templates",
      kind: "vox",
      role: "Template (Fashion Print)",
      colors: [[0.96, 0.95, 0.90, 1], [0.85, 0.20, 0.25, 1]],
      desc: "High-fashion VOGUE-inspired cover masthead, issue stamp, crisp frame & 35mm editorial film grade.",
      guide: {
        summary: "Luxury print cover aesthetic with top/bottom contrast scrims, thin editorial border, grand masthead title, and issue footer.",
        layersInfo: "Graded + Halation Cover Photo + Header/Footer Contrast Scrims + Outer Margin Frame + Masthead + Issue Tag.",
        howToUse: "Pin your portrait into Cover Photo, edit Masthead & Issue Tag, adjust Header Text Size % and Halation glow.",
        proTip: "Put your masked subject copy ABOVE the Masthead layer to create the iconic Magazine cover text-behind-head depth effect!"
      },
      schema: [
        fText("headline", "Masthead Title", "ARCHIVE"),
        fText("subtitle", "Issue Footer Stamp", "ISSUE NO. 09 · WINTER EDITION"),
        fColor("textColor", "Masthead & Frame Color", "#FAF8F2"),
        fColor("accentColor", "Issue Accent Color", "#FACC15"),
        fNum("fontScale", "Masthead Size %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("halation", "35mm Cover Halation", 80, 0, 160, 5, "Effects & Polish"),
        fNum("bgDark", "Header/Footer Scrim %", 48, 0, 90, 2, "Effects & Polish"),
        fBool("enableShadow", "Masthead Drop Shadow", true),
        fMedia("mediaPath", "Cover Portrait Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var textHex = vColHex("textColor", "#FAF8F2");
        var scrimOp = vNum("bgDark", 48, 0, 90);
        var hal = vNum("halation", 80, 0, 160);

        var bg = ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 24 });
        safeAddEffect(bg, "ecfx.cine-grade", { 1: 4, 2: 24, 3: 24, 6: 36 });
        if (hal > 0) safeAddEffect(bg, "ecfx.film-halation", { 1: 72, 2: 20, 3: 35, 4: hal, 5: 8 });
        addEditorialTextureOverlay(c, "tex_dust_scratches_overlay.png", "Magazine 35mm Grain", "Screen", 28, null);
        addEditorialTextureOverlay(c, "tex_35mm_film_gate_frame.png", "Magazine Film Gate Border", null, 45, null);

        var textHexEd = vColHex("textColor", "#F4F1EA");
        var topScrim = addShapeLayer(c, {
          kind: "rect",
          name: "Magazine Header Scrim",
          size: [c.width, Math.round(c.height * 0.28)],
          fill: "#111110",
          position: [cx, Math.round(c.height * 0.14)]
        });
        topScrim.transform.opacity.setValue(scrimOp);

        var botScrim = addShapeLayer(c, {
          kind: "rect",
          name: "Magazine Footer Scrim",
          size: [c.width, Math.round(c.height * 0.16)],
          fill: "#111110",
          position: [cx, Math.round(c.height * 0.90)]
        });
        botScrim.transform.opacity.setValue(scrimOp);

        var border = addShapeLayer(c, {
          kind: "rect",
          name: "Magazine Cover Margin",
          size: [Math.round(c.width * 0.88), Math.round(c.height * 0.88)],
          fill: false,
          stroke: textHexEd,
          strokeWidth: Math.max(1, Math.round(u * 0.004)),
          position: [cx, cy]
        });
        border.transform.opacity.setValue(78);

        var mastFs = Math.max(18, Math.round(u * 0.155 * fontScaleFactor()));
        var mast = addTextLayer(c, {
          text: vStr("headline", "ARCHIVE"),
          name: "Magazine Masthead",
          position: [cx, Math.round(c.height * 0.21)],
          size: mastFs,
          fill: textHexEd,
          justify: "center"
        });
        setTextTracking(mast, -30);
        maybeDropShadow(mast, true);
        mast.transform.opacity.setValueAtTime(t0, 0);
        mast.transform.opacity.setValueAtTime(t0 + speedDur(0.35), 100);

        var issue = addTextLayer(c, {
          text: vStr("subtitle", "ISSUE NO. 09 · WINTER EDITION"),
          name: "Magazine Issue Tag",
          position: [cx, Math.round(c.height * 0.84)],
          size: Math.max(9, Math.round(u * 0.034)),
          fill: vColHex("accentColor", "#D97706"),
          justify: "center"
        });
        setTextTracking(issue, 160);
        maybeDropShadow(issue, true);

        return "Created Editorial Magazine Cover.";
      }
    },
    {
      id: "tpl_minidv_camcorder",
      name: "90s MiniDV Camcorder REC",
      category: "Templates",
      kind: "vhs",
      role: "Template (Camcorder HUD)",
      colors: [[0.92, 0.22, 0.22, 1], [0.22, 0.92, 0.52, 1]],
      desc: "Authentic VHS / MiniDV viewfinder frame, blinking REC dot, live ticking Timecode & analog chroma bleed.",
      guide: {
        summary: "Nostalgic camcorder tape overlay featuring real running SMPTE timecode, blinking REC light, and hardware CRT tape noise.",
        layersInfo: "VHS/CRT Graded Video + Safe Viewfinder Box + Blinking REC Dot + REC Status Label + Screen-Blended Live Timecode HUD.",
        howToUse: "Customize REC Label, Blink Speed, REC/Timecode colors, VHS Distortion %, or swap in your footage/loop.",
        proTip: "Set VHS Distortion % to 65+ for degraded found-footage horror or skate clips; lower to 25% for warm home-video vibes."
      },
      schema: [
        fText("tag", "REC Status Text", "REC · SP"),
        fColor("accentColor", "REC Dot Color", "#EF4444"),
        fColor("textColor", "Timecode Color", "#FAC23D"),
        fNum("vhsAmount", "VHS Distortion %", 42, 0, 100, 2, "Effects & Polish"),
        fNum("blinkHz", "REC Blink Rate Hz", 2.0, 0.5, 5.0, 0.5, "Layout & Motion"),
        fBool("enableShadow", "Label Drop Shadow", true),
        fMedia("mediaPath", "Camcorder Video / Photo")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var vhsAmt = vNum("vhsAmount", 42, 0, 100);
        var blinkHz = vNum("blinkHz", 2.0, 0.5, 5.0);

        var bg = ensurePlateMedia(c, "09_urban_clouds_loop.mp4", { pad: 20 });
        safeAddEffect(bg, "ecfx.vhs-crt", { 1: vhsAmt, 2: Math.round(vhsAmt * 0.85), 3: Math.min(100, Math.round(vhsAmt * 1.25)), 4: vhsAmt, 5: Math.round(vhsAmt * 0.9) });

        var frame = addShapeLayer(c, {
          kind: "rect",
          name: "Viewfinder Safe Frame",
          size: [Math.round(c.width * 0.86), Math.round(c.height * 0.84)],
          fill: false,
          stroke: "#E2E8F0",
          strokeWidth: Math.max(2, Math.round(u * 0.005)),
          position: [cx, cy]
        });
        frame.transform.opacity.setValue(55);

        var dotSize = Math.max(10, Math.round(u * 0.040));
        var recDot = addShapeLayer(c, {
          kind: "ellipse",
          name: "REC Blink Dot",
          size: [dotSize, dotSize],
          fill: vColHex("accentColor", "#EF4444"),
          position: [Math.round(c.width * 0.14), Math.round(c.height * 0.14)]
        });
        recDot.transform.opacity.expression = "(Math.floor(time * " + blinkHz.toFixed(1) + ") % 2 === 0) ? 100 : 12;";

        var recTxt = addTextLayer(c, {
          text: vStr("tag", "REC · SP"),
          name: "REC Status",
          position: [Math.round(c.width * 0.28), Math.round(c.height * 0.155)],
          size: Math.max(10, Math.round(u * 0.048)),
          fill: "#F8FAFC",
          justify: "left"
        });
        maybeDropShadow(recTxt, true);

        var tcPlate = c.layers.addSolid([0, 0, 0], "Timecode HUD", c.width, c.height, 1, c.duration);
        var tc = tcPlate.effect.addProperty("ec.text.timecode");
        try {
          tc.property(6).setValue([c.width * 0.5, c.height * 0.86]);
          tc.property(7).setValue(Math.max(14, Math.round(u * 0.060)));
          tc.property(8).setValue(vColRgba("textColor", "#FAC23D"));
          tc.property(9).setValue(false);
          tc.property(12).setValue(false);
        } catch (ignore) {}
        try { app.run("layer.setBlendMode", { layers: [tcPlate.id], mode: "Screen" }); } catch (ignore) {}

        return "Created 90s MiniDV Camcorder REC Overlay.";
      }
    },
    {
      id: "tpl_parallax_25d",
      name: "2.5D Parallax 3D Room",
      category: "Templates",
      kind: "clones",
      role: "Template (3D Parallax)",
      colors: [C.accent, C.mint],
      desc: "True 3D multi-plane depth stack (background Z+deep, title Z0, foreground photo Z-near) with 35mm camera dolly.",
      guide: {
        summary: "Three separate Z-depth planes filmed by an orbiting 35mm 3D camera, turning flat photos into dimensional motion.",
        layersInfo: "3D Background Plane + 3D Midground Title + 3D Foreground Cutout Photo + Orbiting 35mm Camera.",
        howToUse: "Pin distinct images into Background Plate & Foreground Cutout, customize Headline, Camera Dolly Strength & Blur.",
        proTip: "Swap Foreground Cutout with a transparent cutout PNG or masked subject so parallax shifts naturally across your title!"
      },
      schema: [
        fText("headline", "3D Midground Title", "DEEP DEPTH"),
        fColor("textColor", "Title Color", "#FFFFFF"),
        fNum("fontScale", "Title Size %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("camPush", "Camera Dolly Strength %", 32, 0, 65, 2, "Layout & Motion"),
        fNum("animSpeed", "Camera Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("bgBlur", "Background Depth Blur px", 0, 0, 40, 2, "Effects & Polish"),
        fBool("enableShadow", "Drop Shadows", true),
        fMedia("mediaPath", "Background Plate"),
        fMedia("mediaPath2", "Foreground Card Media")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var pushFrac = vNum("camPush", 32, 0, 65) / 100.0;

        var bg = ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 80, applyBackdropOptics: true, defBlur: 0, defDark: 0 });
        bg.threeDLayer = true;
        safeSetValue(c, bg.transform.position, [cx, cy, Math.round(u * 0.25)]);
        var sc = bg.transform.scale.value;
        safeSetValue(c, bg.transform.scale, [sc[0] * 1.58, sc[1] * 1.58]);
        safeAddEffect(bg, "ecfx.cine-grade", { 1: 3, 2: 26, 3: 24, 6: 35 });

        var title = addTextLayer(c, {
          text: vStr("headline", "DEEP DEPTH"),
          name: "2.5D Mid Title",
          position: [cx, cy - Math.round(u * 0.24)],
          size: Math.max(14, Math.round(u * 0.11 * fontScaleFactor())),
          fill: vColHex("textColor", "#FFFFFF"),
          justify: "center"
        });
        title.threeDLayer = true;
        title.transform.position.setValue([cx, cy - Math.round(u * 0.24), 0]);
        maybeDropShadow(title, true);

        var fg = importMediaToComp(c, resolveMediaSlot("mediaPath2", "02_leica_camera.jpg"), false);
        if (fg) {
          fg.threeDLayer = true;
          fg.transform.position.setValue([cx + u * 0.10, cy + u * 0.20, -Math.round(u * 0.14)]);
          fitBox(fg, Math.round(u * 0.38), Math.round(u * 0.44));
          maybeDropShadow(fg, true);
        }

        var camRes = app.run("layer.newCamera", {
          name: "Parallax Camera",
          preset: "35mm",
          position: [cx - Math.round(u * 0.04), cy, -Math.round(c.width * 1.15)],
          poi: [cx, cy, 0]
        });
        var cam = findLayerByIdOrName(c, camRes && camRes.layer, "Parallax Camera");
        if (cam) {
          cam.transform.position.setValueAtTime(t0, [cx - Math.round(u * 0.05), cy + Math.round(u * 0.02), -Math.round(c.width * 1.18)]);
          cam.transform.position.setValueAtTime(t0 + speedDur(2.2), [cx + Math.round(u * 0.04), cy - Math.round(u * 0.02), -Math.round(c.width * Math.max(0.55, 1.18 - pushFrac))]);
          easeAll(cam.transform.position, 65, 65);
        }
        return "Created 2.5D Parallax 3D Depth Room.";
      }
    },
    {
      id: "tpl_paper_rip_wipe",
      name: "Torn Paper Rip Frame",
      category: "Templates",
      kind: "vox",
      role: "Template (Mixed Media)",
      colors: [[0.96, 0.94, 0.88, 1], C.pink],
      desc: "Jagged torn paper strip sliding diagonally across footage with 12fps posterize & bold archival label.",
      guide: {
        summary: "Dynamic transition/reveal banner built from a textured torn-paper cutout wiping diagonally across paper-graded footage.",
        layersInfo: "Paper-Graded Footage + Jagged Torn Paper Strip (12fps Posterized) + Parented Banner Headline.",
        howToUse: "Edit Headline, Paper Strip & Text colors, Tilt angle, Grain, and Wipe Speed.",
        proTip: "Key-frame opacity off after 1.5s or reverse the slide to turn this strip into a tactile scene wipe."
      },
      schema: [
        fText("headline", "Banner Headline", "PLOT TWIST"),
        fColor("cardColor", "Paper Strip Color", "#FAF6ED"),
        fColor("textColor", "Headline Color", "#0F172A"),
        fNum("rotation", "Strip Angle deg", -7, -25, 25, 1, "Layout & Motion"),
        fNum("fontScale", "Text Size %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("animSpeed", "Slide Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("paperGrain", "Paper Texture", 35, 0, 100, 2, "Effects & Polish"),
        fBool("enableShadow", "Strip Drop Shadow", true),
        fMedia("mediaPath", "Background Footage")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var grain = vNum("paperGrain", 35, 0, 100);

        var bg = ensurePlateMedia(c, "05_vintage_car.jpg", { pad: 20 });
        safeAddEffect(bg, "ecfx.paper-collage", { 1: grain, 2: 20, 3: 32, 4: 22, 5: 12 });

        var rip = addShapeLayer(c, {
          kind: "rect",
          name: "Torn Paper Strip",
          size: [Math.round(c.width * 1.45), Math.round(u * 0.28)],
          fill: vColHex("cardColor", "#FAF6ED"),
          position: [cx, cy]
        });
        rip.transform.rotation.setValue(vNum("rotation", -7, -25, 25));
        rip.effect.addProperty("ec.stylize.roughenedges");
        maybeDropShadow(rip, true);
        var pt = rip.effect.addProperty("ec.time.posterizetime");
        pt.property(1).setValue(12);

        rip.transform.position.setValueAtTime(t0, [-c.width * 0.5, cy + u * 0.08]);
        rip.transform.position.setValueAtTime(t0 + speedDur(0.38), [cx, cy]);
        easeAll(rip.transform.position, 88, 76);

        var txt = addTextLayer(c, {
          text: vStr("headline", "PLOT TWIST"),
          name: "Paper Rip Title",
          size: Math.max(12, Math.round(u * 0.082 * fontScaleFactor())),
          fill: vColHex("textColor", "#0F172A"),
          justify: "center"
        });
        txt.parent = rip;
        txt.transform.position.setValue([0, Math.round(u * 0.028)]);
        return "Created Torn Paper Rip Reveal.";
      }
    },
    {
      id: "tpl_hormozi_captions",
      name: "Hormozi Kinetic Captions",
      category: "Templates",
      kind: "type",
      role: "Template (Captions)",
      colors: [C.amber, C.mint],
      desc: "High-impact Reels caption stack with neon active-word highlight pill, heavy stroke & snappy Bezier bounce.",
      guide: {
        summary: "Short-form retention caption lockup with bold outlined lead text above a glowing active-word highlight box.",
        layersInfo: "Background Video + Centered Rig + Active Highlight Pill + Lead Stroked Caption + Pop Active Word.",
        howToUse: "Edit Lead Line & Active Pill Word, pick Pill/Fill/Word colors, adjust Caption Scale % and Vertical Y %.",
        proTip: "Place at Vertical Y = 64% so the caption pill sits cleanly above Reels/TikTok bottom description chrome."
      },
      schema: [
        fText("tag", "Lead Caption Line", "MAKE IT"),
        fText("headline", "Active Highlight Word", "UNREAL"),
        fColor("accentColor", "Highlight Pill Color", "#22C55E"),
        fColor("textColor", "Lead Word Fill", "#FFFFFF"),
        fColor("cardColor", "Active Word Ink", "#09090B"),
        fNum("fontScale", "Caption Size %", 100, 50, 185, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 62, 18, 86, 1, "Layout & Motion"),
        fNum("animSpeed", "Bounce Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Caption Drop Shadow", true),
        fMedia("mediaPath", "Speaker Clip / Portrait")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 62, 15, 88) / 100.0));
        var fs = Math.max(14, Math.round(u * 0.095 * fontScaleFactor()));

        ensurePlateMedia(c, "04_street_portrait.jpg", { pad: 20 });

        var rig = addNullRig(c, cx, cy, "Hormozi Captions Rig");

        var box = addShapeLayer(c, {
          kind: "rounded",
          name: "Active Word Pill",
          size: [Math.round(u * 0.58 * fontScaleFactor()), Math.round(fs * 1.45)],
          fill: vColHex("accentColor", "#22C55E")
        });
        box.parent = rig;
        box.transform.position.setValue([0, Math.round(fs * 0.52)]);
        maybeDropShadow(box, true);

        var topWord = addTextLayer(c, {
          text: vStr("tag", "MAKE IT"),
          name: "Caption Line 1",
          size: Math.round(fs * 0.78),
          fill: vColHex("textColor", "#FFFFFF"),
          stroke: "#09090B",
          applyStroke: true,
          strokeWidth: Math.max(2, Math.round(fs * 0.08)),
          strokeOverFill: false,
          justify: "center"
        });
        topWord.parent = rig;
        topWord.transform.position.setValue([0, -Math.round(fs * 0.42)]);

        var popWord = addTextLayer(c, {
          text: vStr("headline", "UNREAL"),
          name: "Caption Highlight Word",
          size: fs,
          fill: vColHex("cardColor", "#09090B"),
          justify: "center"
        });
        popWord.parent = rig;
        popWord.transform.position.setValue([0, Math.round(fs * 0.85)]);

        rig.transform.scale.setValueAtTime(t0, [30, 30]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.16), [114, 114]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.28), [100, 100]);
        easeAll(rig.transform.scale, 88, 76);

        return "Created Hormozi Kinetic Captions.";
      }
    },
    {
      id: "tpl_ios_notification",
      name: "iOS Glass Push Notification",
      category: "Templates",
      kind: "glass",
      role: "Template (Mobile UI)",
      colors: [C.accent, [0.10, 0.13, 0.18, 1]],
      desc: "Frosted iOS lockscreen notification banner sliding from top safe margin with glowing app badge.",
      guide: {
        summary: "Clean smartphone push alert sliding smoothly into the top safe zone for hook storytelling or productivity reels.",
        layersInfo: "Background Video + Top Slide Rig + Frosted Notification Pill + App Icon Badge + Alert Title & Message.",
        howToUse: "Edit App Header & Body Message, customize Banner/Icon colors, Banner Scale %, Opacity % & Top Y position.",
        proTip: "Key-frame a soft pop sound at CTI + 0.18s as the banner lands at Vertical Position %."
      },
      schema: [
        fText("tag", "App & Time", "REMINDER · NOW"),
        fText("headline", "Notification Message", "Your next reel goes viral."),
        fColor("cardColor", "Banner Glass Color", "#0F172A"),
        fColor("accentColor", "App Icon & Border", "#38BDF8"),
        fColor("textColor", "Message Color", "#F8FAFC"),
        fNum("cardOpacity", "Glass Opacity %", 90, 40, 100, 2, "Colors"),
        fNum("cardScale", "Banner Scale %", 100, 55, 170, 5, "Layout & Motion"),
        fNum("posY", "Target Vertical Y %", 16, 10, 82, 1, "Layout & Motion"),
        fNum("animSpeed", "Slide Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Banner Drop Shadow", true),
        fMedia("mediaPath", "Background Clip")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var targetY = Math.round(c.height * (vNum("posY", 16, 8, 86) / 100.0));
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.84 * scF);
        var h = Math.round(u * 0.20 * scF);
        var iconHex = vColHex("accentColor", "#38BDF8");

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 20 });

        var rig = addNullRig(c, cx, targetY, "iOS Alert Rig");

        var pill = addShapeLayer(c, {
          kind: "rounded",
          name: "iOS Alert Glass",
          size: [w, h],
          fill: vColHex("cardColor", "#0F172A"),
          stroke: iconHex,
          strokeWidth: 1.5
        });
        pill.parent = rig;
        pill.transform.position.setValue([0, 0]);
        pill.transform.opacity.setValue(vNum("cardOpacity", 90, 40, 100));
        maybeDropShadow(pill, true);

        var ico = addShapeLayer(c, {
          kind: "rounded",
          name: "App Icon",
          size: [Math.round(h * 0.58), Math.round(h * 0.58)],
          fill: iconHex
        });
        ico.parent = rig;
        ico.transform.position.setValue([-w * 0.5 + h * 0.48, 0]);

        var title = addTextLayer(c, {
          text: vStr("tag", "REMINDER · NOW"),
          name: "Alert Header",
          size: Math.max(8, Math.round(h * 0.18)),
          fill: "#94A3B8",
          justify: "left"
        });
        title.parent = rig;
        title.transform.position.setValue([-w * 0.5 + h * 0.92, -h * 0.12]);

        var msg = addTextLayer(c, {
          text: vStr("headline", "Your next reel goes viral."),
          name: "Alert Body",
          size: Math.max(9, Math.round(h * 0.22)),
          fill: vColHex("textColor", "#F8FAFC"),
          justify: "left"
        });
        msg.parent = rig;
        msg.transform.position.setValue([-w * 0.5 + h * 0.92, h * 0.20]);

        rig.transform.position.setValueAtTime(t0, [cx, -h]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.36), [cx, targetY]);
        easeAll(rig.transform.position, 88, 76);

        return "Created iOS Lockscreen Glass Notification.";
      }
    },
    {
      id: "tpl_split_grid_3",
      name: "Pinterest Tri-Split Grid",
      category: "Templates",
      kind: "box",
      role: "Template (Multi-Panel)",
      colors: [C.pink, C.amber],
      desc: "3 rounded aesthetic panels gliding in staggered Easy-Ease choreography with clean editorial border gaps.",
      guide: {
        summary: "Three-frame moodboard montage where one tall hero panel and two stacked detail panels glide cleanly into frame.",
        layersInfo: "Matte Canvas BG + 3 Rounded-Mask Media Panels animated smoothly from left, top, and bottom.",
        howToUse: "Pin 3 photos/clips from the Media Board into Left/Top-Right/Bottom-Right slots, pick Matte BG color, Gap size & Speed.",
        proTip: "Mix 1 looping video in Panel 1 with 2 still aesthetic photos on the right for effortless high-end Reels montages."
      },
      schema: [
        fColor("bgColor", "Matte Border Color", "#0D1016"),
        fNum("gapSize", "Border Gap px", 14, 4, 42, 2, "Layout & Motion"),
        fNum("animSpeed", "Glide Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Panel Drop Shadows", true),
        fMedia("mediaPath", "Panel 1 (Left Hero)"),
        fMedia("mediaPath2", "Panel 2 (Top Right)"),
        fMedia("mediaPath3", "Panel 3 (Bottom Right)")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var pad = Math.max(6, Math.round(vNum("gapSize", 14, 4, 42) * (u / 500)));
        var boxW = Math.round((c.width - pad * 3) * 0.5);
        var leftH = Math.round(c.height - pad * 2);
        var rightH = Math.round((c.height - pad * 3) * 0.5);

        c.layers.addSolid(vColRgb("bgColor", "#0D1016"), "Grid Matte BG", c.width, c.height, 1, c.duration);

        var slots = [
          { path: resolveMediaSlot("mediaPath", "01_neon_tokyo.jpg"), x: pad + boxW * 0.5, y: c.height * 0.5, w: boxW, h: leftH, dx: -c.width * 0.4, dy: 0 },
          { path: resolveMediaSlot("mediaPath2", "02_leica_camera.jpg"), x: pad * 2 + boxW * 1.5, y: pad + rightH * 0.5, w: boxW, h: rightH, dx: 0, dy: -c.height * 0.4 },
          { path: resolveMediaSlot("mediaPath3", "06_dark_academia.jpg"), x: pad * 2 + boxW * 1.5, y: pad * 2 + rightH * 1.5, w: boxW, h: rightH, dx: 0, dy: c.height * 0.4 }
        ];

        for (var i = 0; i < slots.length; i++) {
          var s = slots[i];
          var ph = importMediaToComp(c, s.path, false);
          if (ph) {
            fitBox(ph, s.w, s.h);
            var d = speedDur(i * 0.12);
            ph.transform.position.setValueAtTime(t0 + d, [s.x + s.dx, s.y + s.dy]);
            ph.transform.position.setValueAtTime(t0 + d + speedDur(0.42), [s.x, s.y]);
            easeAll(ph.transform.position, 88, 76);
            maybeDropShadow(ph, true);
          }
        }
        return "Created Pinterest Tri-Split Aesthetic Grid.";
      }
    },
    {
      id: "tpl_kodak_35mm",
      name: "Kodak Portra 35mm Film Strip",
      category: "Templates",
      kind: "swatch",
      role: "Template (Analog Film)",
      colors: [[0.96, 0.58, 0.18, 1], [0.12, 0.10, 0.08, 1]],
      desc: "Analog 35mm perforated sprocket frame + warm halation, Kolder light leak & Kodak edge code stamp.",
      guide: {
        summary: "Wraps your footage inside a genuine perforated 35mm celluloid film rail with halation glow and edge light leaks.",
        layersInfo: "Halation + Portra-Graded Plate + Dual Matte Film Rails + Sprocket Perforations + Film Edge Stock Code.",
        howToUse: "Customize Film Stock Code text, Stamp/Leak accents, Halation, Light Leak intensity & Sprocket Count.",
        proTip: "Key-frame Film Rail & Sprocket Y positions looping upward for authentic projector roll jitter!"
      },
      schema: [
        fText("headline", "Film Edge Code", "KODAK PORTRA 400 · 36A"),
        fColor("accentColor", "Stamp & Leak Color", "#F59E0B"),
        fColor("cardColor", "Sprocket Hole Tint", "#E2E8F0"),
        fNum("halation", "35mm Halation", 110, 0, 180, 5, "Effects & Polish"),
        fNum("leakAmt", "Edge Light Leak", 58, 0, 100, 2, "Effects & Polish"),
        fNum("sprocketCount", "Sprocket Count", 7, 4, 10, 1, "Layout & Motion"),
        fMedia("mediaPath", "35mm Frame Media")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var hal = vNum("halation", 110, 0, 180);
        var leak = vNum("leakAmt", 58, 0, 100);
        var count = Math.round(vNum("sprocketCount", 7, 4, 10));
        var holeHex = vColHex("cardColor", "#E2E8F0");
        var stampHex = vColHex("accentColor", "#F59E0B");

        var bg = ensurePlateMedia(c, "03_mountain_golden.jpg", { pad: 20 });
        safeAddEffect(bg, "ecfx.cine-grade", { 1: 2, 2: 20, 3: 24, 6: 26 });
        if (hal > 0) safeAddEffect(bg, "ecfx.film-halation", { 1: 72, 2: 26, 3: 88, 4: hal, 5: 8 });
        if (leak > 0) safeAddEffect(bg, "ecfx.kolder-glow", { 1: leak, 2: 72, 3: vColRgba("accentColor", "#F59E0B") });

        var railW = Math.max(22, Math.round(c.width * 0.08));
        addShapeLayer(c, { kind: "rect", name: "Film Rail L", size: [railW, c.height], fill: "#09090B", position: [railW * 0.5, cy] });
        addShapeLayer(c, { kind: "rect", name: "Film Rail R", size: [railW, c.height], fill: "#09090B", position: [c.width - railW * 0.5, cy] });

        for (var i = 0; i < count; i++) {
          var py = Math.round(((i + 0.5) / count) * c.height);
          var spW = Math.round(railW * 0.46);
          var spH = Math.round(c.height / count * 0.42);
          addShapeLayer(c, { kind: "rounded", name: "Perf L" + i, size: [spW, spH], fill: holeHex, position: [railW * 0.5, py] }).transform.opacity.setValue(72);
          addShapeLayer(c, { kind: "rounded", name: "Perf R" + i, size: [spW, spH], fill: holeHex, position: [c.width - railW * 0.5, py] }).transform.opacity.setValue(72);
        }

        addTextLayer(c, {
          text: vStr("headline", "KODAK PORTRA 400 · 36A"),
          name: "Film Stock Stamp",
          position: [cx, Math.round(c.height * 0.94)],
          size: Math.max(8, Math.round(u * 0.032)),
          fill: stampHex,
          justify: "center"
        });
        return "Created Kodak Portra 35mm Film Frame.";
      }
    },
    {
      id: "tpl_liquid_glass_hud",
      name: "Apple Liquid Glass Metric HUD",
      category: "Templates",
      kind: "glass",
      role: "Template (VisionOS HUD)",
      colors: [C.accent, C.mint],
      desc: "Frosted refractive glass widget with Trim-Path glowing progress ring, metric readout & specular bevel.",
      guide: {
        summary: "VisionOS-inspired translucent glass widget featuring a sweeping circular progress ring and bold KPI readout.",
        layersInfo: "Backdrop Scene + Beveled Glass Panel + Trim-Path Animated Progress Ring + Metric Readout Text.",
        howToUse: "Edit Metric Readout, customize Glass/Border/Ring colors, Panel Opacity %, Ring Sweep Speed & Scale %.",
        proTip: "Set Backdrop Blur px to 16 when placing over busy street b-roll so the progress ring pops cleanly."
      },
      schema: [
        fText("headline", "Metric Readout", "98% FOCUS"),
        fColor("cardColor", "Glass Panel Color", "#0F172A"),
        fColor("borderColor", "Glass Edge Tint", "#7DD3FC"),
        fColor("accentColor", "Progress Ring Color", "#34D399"),
        fColor("textColor", "Metric Ink Color", "#F8FAFC"),
        fNum("cardOpacity", "Glass Opacity %", 84, 35, 100, 2, "Colors"),
        fNum("cardScale", "HUD Scale %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("animSpeed", "Ring Sweep Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 10, 0, 60, 2, "Effects & Polish"),
        fBool("enableShadow", "3D Bevel & Shadow", true),
        fMedia("mediaPath", "Background Scene")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.68 * scF);
        var h = Math.round(u * 0.42 * scF);
        var useBevel = vBool("enableShadow", true);

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 10, defDark: 0 });

        var card = addShapeLayer(c, {
          kind: "rounded",
          name: "Liquid Glass Panel",
          size: [w, h],
          fill: vColHex("cardColor", "#0F1624"),
          stroke: vColHex("borderColor", "#93C5FD"),
          strokeWidth: 1,
          position: [cx, cy]
        });
        card.transform.opacity.setValue(vNum("cardOpacity", 84, 35, 100));
        if (useBevel) {
          app.run("layer.style.add", { style: "dropShadow", layers: [card.id] });
          app.run("layer.style.add", { style: "bevelEmboss", layers: [card.id] });
        }
        addEditorialTextureOverlay(c, "tex_glass_frosted_noise.png", "Liquid Glass Frosted Grain", "Screen", 22, card, w - 4, h - 4);
        applyEditorialPolish(c, card, { cardW: w });

        var ringR = Math.round(h * 0.30);
        var pts = [];
        for (var a = 0; a < 20; a++) {
          var ang = (-Math.PI * 0.5) + (a / 20) * Math.PI * 2;
          pts.push([cx + Math.cos(ang) * ringR, cy - h * 0.12 + Math.sin(ang) * ringR]);
        }
        var ringRes = app.run("shape.newPath", {
          space: "comp",
          vertices: pts,
          closed: true,
          fill: false,
          stroke: vColHex("accentColor", "#34D399"),
          strokeWidth: Math.max(4, Math.round(u * 0.015 * scF)),
          name: "Glass Progress Ring"
        });
        addTrimAnimation(c, ringRes, t0 + speedDur(0.06), 0.85, false);

        addTextLayer(c, {
          text: vStr("headline", "98% FOCUS"),
          name: "HUD Metric",
          position: [cx, cy + Math.round(h * 0.30)],
          size: Math.max(10, Math.round(u * 0.056 * scF)),
          fill: vColHex("textColor", "#F8FAFC"),
          justify: "center"
        });
        return "Created Apple Liquid Glass Metric HUD.";
      }
    },
    {
      id: "tpl_breaking_news",
      name: "Documentary Newsprint Cut",
      category: "Templates",
      kind: "vox",
      role: "Template (News Clipping)",
      colors: [[0.94, 0.90, 0.82, 1], [0.86, 0.16, 0.18, 1]],
      desc: "Vintage aged newspaper clipping card with animated crimson marker underline & dramatic editorial typography.",
      guide: {
        summary: "Investigative newspaper cutout card rising smoothly from bottom with roughened archival paper edges and underlined headline.",
        layersInfo: "Bleach-Graded Backdrop + Rising Newsprint Sheet + Crimson Stamp Badge + Headline + Sweeping Marker Underline.",
        howToUse: "Edit Stamp Badge & News Headline, customize Paper/Crimson/Ink colors, Card Scale %, Paper Texture & Speed.",
        proTip: "Swap Badge & Underline to Amber #F59E0B and use 'DECLASSIFIED' as Stamp Badge for cold-war / finance explainers."
      },
      schema: [
        fText("tag", "Badge Stamp", "EXCLUSIVE REPORT"),
        fText("headline", "News Headline", "THE REAL STORY"),
        fColor("cardColor", "Newsprint Paper", "#EFE8D8"),
        fColor("accentColor", "Stamp & Underline", "#DC2626"),
        fColor("textColor", "Headline Ink Color", "#0F172A"),
        fNum("cardScale", "Card Scale %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("paperGrain", "Paper Grain Texture", 52, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Rise Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Card Drop Shadow", true),
        fMedia("mediaPath", "Archival Backdrop")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.82 * scF);
        var h = Math.round(u * 0.44 * scF);
        var stampHex = vColHex("accentColor", "#B91C1C");
        var grain = vNum("paperGrain", 52, 0, 100);

        var bg = ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 20 });
        safeAddEffect(bg, "ecfx.cine-grade", { 1: 4, 2: 35, 3: 30, 6: 48 });
        addEditorialTextureOverlay(c, "tex_editorial_grid_dot.png", "Newsprint Dot Backdrop", "Screen", 16, null);

        var rig = addNullRig(c, cx, cy, "Newsprint Rig");

        var paper = addShapeLayer(c, {
          kind: "rect",
          name: "Newsprint Sheet",
          size: [w, h],
          fill: vColHex("cardColor", "#EFEAD8"),
          stroke: "#C8BFAA",
          strokeWidth: 2
        });
        paper.parent = rig;
        paper.transform.position.setValue([0, 0]);
        paper.effect.addProperty("ec.stylize.roughenedges");
        safeAddEffect(paper, "ecfx.paper-collage", { 1: grain, 2: 14, 3: 48, 4: 18, 5: 10 });
        maybeDropShadow(paper, true);
        addEditorialTextureOverlay(c, "tex_archival_newsprint.jpg", "Aged Newsprint Paper Tooth", "Multiply", 42, paper, w - 4, h - 4);

        var badge = addShapeLayer(c, {
          kind: "rect",
          name: "Breaking Tag Box",
          size: [Math.round(w * 0.38), Math.max(16, Math.round(h * 0.16))],
          fill: stampHex
        });
        badge.parent = rig;
        badge.transform.position.setValue([-w * 0.23, -h * 0.28]);

        var bTxt = addTextLayer(c, {
          text: vStr("tag", "EXCLUSIVE REPORT"),
          name: "News Badge",
          size: Math.max(8, Math.round(u * 0.026 * scF)),
          fill: "#F4F1EA",
          justify: "center"
        });
        bTxt.parent = rig;
        bTxt.transform.position.setValue([-w * 0.23, -h * 0.25]);
        setTextTracking(bTxt, 110);

        var head = addTextLayer(c, {
          text: vStr("headline", "THE REAL STORY"),
          name: "News Headline",
          size: Math.max(12, Math.round(u * 0.068 * scF)),
          fill: vColHex("textColor", "#141413"),
          justify: "left"
        });
        head.parent = rig;
        head.transform.position.setValue([-w * 0.42, h * 0.06]);
        setTextTracking(head, -18);

        var underW = Math.round(w * 0.78);
        var under = addShapeLayer(c, {
          kind: "rect",
          name: "Crimson Underline",
          size: [underW, Math.max(4, Math.round(u * 0.012))],
          fill: stampHex
        });
        under.parent = rig;
        under.transform.anchorPoint.setValue([-underW * 0.5, 0]);
        under.transform.position.setValue([-w * 0.42, h * 0.24]);
        under.transform.scale.setValueAtTime(t0 + speedDur(0.14), [0, 100]);
        under.transform.scale.setValueAtTime(t0 + speedDur(0.54), [100, 100]);
        easeAll(under.transform.scale, 86, 76);

        rig.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.18)]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.36), [cx, cy]);
        easeAll(rig.transform.position, 88, 76);

        return "Created Documentary Newsprint Clipping.";
      }
    },
    {
      id: "tpl_velocity_edit",
      name: "Beat-Drop Velocity Stack (CTI)",
      category: "Templates",
      kind: "zoom",
      role: "Template (FX Stack)",
      colors: [C.pink, C.accent],
      desc: "Drops a full Beat-Sync Adjustment stack: Whip Zoom blur, RGB Prism hit, exposure punch & Cinema grade.",
      guide: {
        summary: "Full Adjustment-Layer beat-drop stack combining radial zoom blur, RGB dispersion, highlight flash punch, and cinema grading.",
        layersInfo: "Footage Layer + Top Adjustment Layer ('Velocity Beat FX') carrying Whip Flash, RGB Prism, Exposure Pop & Cine Grade.",
        howToUse: "Move CTI to your music drop frame, customize Whip Peak %, Prism Burst, Flash EV, LUT Grade & Hit Speed.",
        proTip: "Duplicate the Adjustment Layer and drag it onto every snare transient in a phonk/car montage for instant pro continuity."
      },
      schema: [
        fNum("whipPeak", "Whip Zoom Peak %", 95, 25, 100, 5, "Layout & Motion"),
        fNum("prismPeak", "RGB Prism Hit", 34, 0, 90, 2, "Effects & Polish"),
        fNum("flashEV", "Flash Punch EV", 1.5, 0, 3.5, 0.1, "Effects & Polish"),
        fSel("gradeLook", "Cinema Grade", "Teal & Orange", ["Teal & Orange", "Bleach Noir", "Kodak 2383", "Neon Split"], "Effects & Polish"),
        fNum("animSpeed", "Impact Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Action Footage / Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var fps = c.frameRate;
        var whipPeak = vNum("whipPeak", 95, 25, 100);
        var prismPeak = vNum("prismPeak", 34, 0, 90);
        var flashEV = vNum("flashEV", 1.5, 0, 3.5);
        var gIdx = [3, 4, 2, 6][vSelIndex("gradeLook", ["Teal & Orange", "Bleach Noir", "Kodak 2383", "Neon Split"], 0)];

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20 });

        var adj = c.layers.addSolid([1, 1, 1], "Velocity Beat FX", c.width, c.height, 1, c.duration);
        adj.adjustmentLayer = true;
        adj.moveToBeginning();

        var wf = safeAddEffect(adj, "ecfx.whip-flash", { 2: 1, 3: 118, 4: 80 });
        addKeyedBurst(wf.property(1), t0, whipPeak, 0, 4, 8, fps);
        easeAll(wf.property(1), 85, 75);

        if (prismPeak > 0) {
          var pr = safeAddEffect(adj, "ecfx.rgb-prism");
          addKeyedBurst(pr.property(1), t0, prismPeak, 0, 2, 7, fps);
        }

        if (flashEV > 0.05) {
          try {
            var expo = adj.effect.addProperty("ec.color.exposure");
            addKeyedBurst(expo.property(1), t0, flashEV, 0, 1, 6, fps);
          } catch (ignore) {}
        }

        safeAddEffect(adj, "ecfx.cine-grade", { 1: gIdx, 2: 28, 3: 26, 6: 34 });
        return "Created Beat-Drop Velocity FX Stack at CTI.";
      }
    },
    {
      id: "tpl_youtube_sub_pill",
      name: "YouTube Subscribe + Bell Pill",
      category: "Templates",
      kind: "box",
      role: "Template (Creator CTA)",
      colors: [[0.94, 0.24, 0.24, 1], [0.06, 0.09, 0.14, 1]],
      desc: "Bouncy YouTube channel CTA bar with channel dot, animated Subscribe button, bell accent & Bezier spring pop.",
      guide: {
        summary: "Clean conversion CTA overlay inspired by top tech YouTubers: dark frosted pill housing an animated red Subscribe button.",
        layersInfo: "Background Video + Pop Rig + Dark Pill Container + Avatar Ring + Channel Handle + Overshoot Subscribe Action Button.",
        howToUse: "Customize Button Label, Channel / CTA Subtext, Vertical Y % & Card Scale %.",
        proTip: "Place at Vertical Y = 82% in 16:9 widescreen tutorials with a subtle click SFX as the CTA button pops."
      },
      schema: [
        fText("headline", "Button Label", "SUBSCRIBE"),
        fText("subtitle", "Channel Subtext", "@StudioCreator · 500K"),
        fColor("cardColor", "Bar Background", "#0F172A"),
        fColor("accentColor", "Subscribe Button", "#EF4444"),
        fColor("textColor", "Label Ink Color", "#FFFFFF"),
        fNum("cardScale", "Pill Scale %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 80, 15, 88, 1, "Layout & Motion"),
        fNum("animSpeed", "Bounce Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Pill Drop Shadow", true),
        fMedia("mediaPath", "Background Video")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 80, 12, 90) / 100.0));
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.82 * scF);
        var h = Math.round(u * 0.17 * scF);
        var redHex = vColHex("accentColor", "#EF4444");

        ensurePlateMedia(c, "02_leica_camera.jpg", { pad: 20 });

        var rig = addNullRig(c, cx, cy, "Subscribe CTA Rig");

        var bg = addShapeLayer(c, {
          kind: "rounded",
          name: "CTA Pill Frame",
          size: [w, h],
          fill: vColHex("cardColor", "#0F172A"),
          stroke: "#334155",
          strokeWidth: 1.5
        });
        bg.parent = rig;
        bg.transform.position.setValue([0, 0]);
        maybeDropShadow(bg, true);

        var dot = addShapeLayer(c, {
          kind: "ellipse",
          name: "Channel Avatar Dot",
          size: [Math.round(h * 0.56), Math.round(h * 0.56)],
          fill: redHex
        });
        dot.parent = rig;
        dot.transform.position.setValue([-w * 0.41, 0]);

        var sub = addTextLayer(c, {
          text: vStr("subtitle", "@StudioCreator · 500K"),
          name: "Channel Subtext",
          size: Math.max(8, Math.round(h * 0.25)),
          fill: "#E2E8F0",
          justify: "left"
        });
        sub.parent = rig;
        sub.transform.position.setValue([-w * 0.32, Math.round(h * 0.08)]);

        var btnW = Math.round(w * 0.30);
        var btn = addShapeLayer(c, {
          kind: "rounded",
          name: "Subscribe Button",
          size: [btnW, Math.round(h * 0.62)],
          fill: redHex
        });
        btn.parent = rig;
        btn.transform.position.setValue([w * 0.32, 0]);
        btn.transform.scale.setValueAtTime(t0 + speedDur(0.24), [100, 100]);
        btn.transform.scale.setValueAtTime(t0 + speedDur(0.38), [114, 114]);
        btn.transform.scale.setValueAtTime(t0 + speedDur(0.54), [100, 100]);
        easeAll(btn.transform.scale, 86, 76);

        var bTxt = addTextLayer(c, {
          text: vStr("headline", "SUBSCRIBE"),
          name: "Subscribe Text",
          size: Math.max(8, Math.round(h * 0.26)),
          fill: vColHex("textColor", "#FFFFFF"),
          justify: "center"
        });
        bTxt.parent = rig;
        bTxt.transform.position.setValue([w * 0.32, Math.round(h * 0.09)]);

        rig.transform.position.setValueAtTime(t0, [cx, cy + h]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.32), [cx, cy]);
        easeAll(rig.transform.position, 88, 76);
        rig.transform.opacity.setValueAtTime(t0, 0);
        rig.transform.opacity.setValueAtTime(t0 + speedDur(0.20), 100);

        return "Created YouTube Subscribe + Bell CTA Pill.";
      }
    },
    {
      id: "tpl_podcast_split",
      name: "Viral 2-Host Podcast Split",
      category: "Templates",
      kind: "type",
      role: "Template (Podcast Split)",
      colors: [C.amber, [0.07, 0.09, 0.13, 1]],
      desc: "Top/bottom vertical split podcast layout with dual camera slots, animated topic banner & host labels.",
      guide: {
        summary: "Built for viral clips channels: crops two landscape interview cameras cleanly into upper & lower 9:16 panes with center topic pill.",
        layersInfo: "Base BG + Top/Bottom Rounded Camera Panes + Center Divider & Hook Banner + Host Badges.",
        howToUse: "Pin Host A into Slot 1 and Guest B into Slot 2, edit Center Hook Topic & host badges, pick Accent Banner Color.",
        proTip: "Follow with Hormozi Kinetic Captions stacked at Vertical Y = 78% for complete automated podcast shorts."
      },
      schema: [
        fText("headline", "Center Topic Hook", "THE BIG SECRET"),
        fText("tag", "Top Camera Label", "HOST A"),
        fText("subtitle", "Bottom Camera Label", "GUEST B"),
        fColor("accentColor", "Center Banner Color", "#FACC15"),
        fColor("textColor", "Banner Ink Color", "#09090B"),
        fNum("fontScale", "Banner Text Size %", 100, 55, 165, 5, "Layout & Motion"),
        fNum("animSpeed", "Intro Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Banner Drop Shadow", true),
        fMedia("mediaPath", "Top Camera (Host A)"),
        fMedia("mediaPath2", "Bottom Camera (Guest B)")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var paneH = Math.round(c.height * 0.47);
        var bannerHex = vColHex("accentColor", "#FACC15");

        c.layers.addSolid([0.04, 0.05, 0.07], "Podcast Split Matte", c.width, c.height, 1, c.duration);

        var camA = importMediaToComp(c, resolveMediaSlot("mediaPath", "04_street_portrait.jpg"), false);
        if (camA) {
          fitBox(camA, c.width - 12, paneH);
          camA.transform.position.setValue([cx, Math.round(c.height * 0.25)]);
        }

        var camB = importMediaToComp(c, resolveMediaSlot("mediaPath2", "02_leica_camera.jpg"), false);
        if (camB) {
          fitBox(camB, c.width - 12, paneH);
          camB.transform.position.setValue([cx, Math.round(c.height * 0.75)]);
        }

        addShapeLayer(c, { kind: "rect", name: "Podcast Center Bar", size: [c.width, Math.max(4, Math.round(u * 0.012))], fill: "#09090B", position: [cx, cy] });

        var rig = addNullRig(c, cx, cy, "Topic Banner Rig");
        var fs = Math.max(10, Math.round(u * 0.060 * fontScaleFactor()));
        var pill = addShapeLayer(c, { kind: "rounded", name: "Topic Banner Pill", size: [Math.round(u * 0.68), Math.round(fs * 1.55)], fill: bannerHex });
        pill.parent = rig;
        pill.transform.position.setValue([0, 0]);
        maybeDropShadow(pill, true);

        var tTxt = addTextLayer(c, { text: vStr("headline", "THE BIG SECRET"), name: "Podcast Topic", size: fs, fill: vColHex("textColor", "#09090B"), justify: "center" });
        tTxt.parent = rig;
        tTxt.transform.position.setValue([0, Math.round(fs * 0.32)]);

        rig.transform.scale.setValueAtTime(t0, [20, 20]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.24), [110, 110]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.36), [100, 100]);
        easeAll(rig.transform.scale, 88, 76);

        addTextLayer(c, { text: vStr("tag", "HOST A"), name: "Top Cam Badge", position: [Math.round(c.width * 0.16), Math.round(c.height * 0.08)], size: Math.max(9, Math.round(u * 0.032)), fill: "#F8FAFC", justify: "left" });
        addTextLayer(c, { text: vStr("subtitle", "GUEST B"), name: "Bottom Cam Badge", position: [Math.round(c.width * 0.16), Math.round(c.height * 0.92)], size: Math.max(9, Math.round(u * 0.032)), fill: "#F8FAFC", justify: "left" });

        return "Created 2-Host Podcast Split Screen.";
      }
    },
    {
      id: "tpl_before_after_wipe",
      name: "Before / After Color Wipe",
      category: "Templates",
      kind: "swatch",
      role: "Template (Showcase Wipe)",
      colors: [C.accent, C.amber],
      desc: "Animated vertical comparison divider wiping across your footage to showcase Before vs Color-Graded After.",
      guide: {
        summary: "Portfolio breakdown template pitting raw footage against a Teal/Golden graded + Halation copy behind an animated divider bar.",
        layersInfo: "Raw Original Clip + Graded Top Clip (Linear Wipe Animated) + Glowing Divider Bar + BEFORE / AFTER Labels.",
        howToUse: "Customize Left/Right Labels, Divider Bar color, Wipe Finish Position %, Grade Punch & Wipe Speed.",
        proTip: "Key-frame any custom LUT or VFX effect onto the top 'AFTER Split Clip' layer to demo your own color grades."
      },
      schema: [
        fText("tag", "Left Label", "BEFORE"),
        fText("headline", "Right Label", "AFTER"),
        fColor("accentColor", "Divider Bar Color", "#38BDF8"),
        fNum("wipePos", "Split End Position %", 50, 15, 85, 2, "Layout & Motion"),
        fNum("gradePunch", "After Grade Contrast", 34, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Wipe Glide Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Divider Neon Glow", true),
        fMedia("mediaPath", "Footage / Photo to Grade")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var splitPct = vNum("wipePos", 50, 15, 85);
        var gradeC = vNum("gradePunch", 34, 0, 100);
        var divHex = vColHex("accentColor", "#38BDF8");

        var raw = ensurePlateMedia(c, "03_mountain_golden.jpg", { pad: 20 });
        raw.name = "BEFORE Raw Plate";

        var graded = raw.duplicate();
        graded.name = "AFTER Graded Plate";
        graded.moveBefore(raw);
        safeAddEffect(graded, "ecfx.cine-grade", { 1: 3, 2: 24, 3: gradeC, 6: 22 });
        safeAddEffect(graded, "ecfx.film-halation", { 1: 68, 2: 28, 3: 75, 4: 85, 5: 8 });

        var lw = graded.effect.addProperty("ec.transition.linearwipe");
        lw.property(2).setValue(90);
        lw.property(3).setValue(2);
        lw.property(1).setValueAtTime(t0, 88);
        lw.property(1).setValueAtTime(t0 + speedDur(0.75), 100 - splitPct);
        easeAll(lw.property(1), 84, 78);

        var bar = addShapeLayer(c, {
          kind: "rect",
          name: "Split Divider Bar",
          size: [Math.max(4, Math.round(u * 0.012)), c.height],
          fill: divHex
        });
        bar.transform.position.setValueAtTime(t0, [c.width * 0.88, c.height * 0.5]);
        bar.transform.position.setValueAtTime(t0 + speedDur(0.75), [c.width * (splitPct / 100.0), c.height * 0.5]);
        easeAll(bar.transform.position, 84, 78);
        maybeOuterGlow(bar, true);

        addTextLayer(c, { text: vStr("tag", "BEFORE"), name: "Before Label", position: [Math.round(c.width * 0.16), Math.round(c.height * 0.12)], size: Math.max(10, Math.round(u * 0.044)), fill: "#E2E8F0", justify: "left" });
        addTextLayer(c, { text: vStr("headline", "AFTER"), name: "After Label", position: [Math.round(c.width * 0.84), Math.round(c.height * 0.12)], size: Math.max(10, Math.round(u * 0.044)), fill: divHex, justify: "right" });

        return "Created Before / After Wipe Showcase.";
      }
    },
    {
      id: "tpl_receipt_print",
      name: "Thermal Receipt Printout Card",
      category: "Templates",
      kind: "vox",
      role: "Template (Print Aesthetic)",
      colors: [[0.98, 0.97, 0.94, 1], [0.10, 0.12, 0.15, 1]],
      desc: "Viral Pinterest thermal receipt card printing out of the bottom frame with jagged paper edge & ink copy.",
      guide: {
        summary: "Trending editorial & e-commerce aesthetic card mimicking a freshly printed store receipt sliding smoothly into view.",
        layersInfo: "Graded Backdrop + Parent Rig + Jagged Thermal Paper Slip + Header Stamp, Item Line, Dashed Divider & Total.",
        howToUse: "Edit Store Header, Line Item, Total Price, customize Paper/Ink tint, Tilt angle, Grain & Print Speed.",
        proTip: "Add a short thermal-printer feed SFX right at CTI while the card slides up with Easy Ease."
      },
      schema: [
        fText("tag", "Receipt Store Stamp", "STUDIO RECEIPT #0042"),
        fText("headline", "Line Item / Message", "VIRAL EDIT PACK"),
        fText("subtitle", "Bottom Total", "TOTAL: $0.00 · FREE"),
        fColor("cardColor", "Thermal Paper", "#FAF8F0"),
        fColor("textColor", "Thermal Ink", "#111827"),
        fNum("rotation", "Slip Tilt deg", 2.0, -20, 20, 0.5, "Layout & Motion"),
        fNum("paperGrain", "Paper Texture", 36, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Print Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Slip Drop Shadow", true),
        fMedia("mediaPath", "Desk / Scene Backdrop")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var w = Math.round(u * 0.62);
        var h = Math.round(u * 0.66);
        var inkHex = vColHex("textColor", "#111827");

        var bg = ensurePlateMedia(c, "08_paper_parchment.jpg", { pad: 20 });
        safeAddEffect(bg, "ecfx.cine-grade", { 1: 4, 2: 26, 3: 24, 6: 46 });

        var rig = addNullRig(c, cx, cy, "Receipt Slip Rig");
        rig.transform.rotation.setValue(vNum("rotation", 2.0, -20, 20));

        var paper = addShapeLayer(c, { kind: "rect", name: "Thermal Receipt Paper", size: [w, h], fill: vColHex("cardColor", "#FAF8F0") });
        paper.parent = rig;
        paper.transform.position.setValue([0, 0]);
        paper.effect.addProperty("ec.stylize.roughenedges");
        safeAddEffect(paper, "ecfx.paper-collage", { 1: vNum("paperGrain", 36, 0, 100), 2: 18, 3: 20, 4: 12, 5: 12 });
        maybeDropShadow(paper, true);

        var fs = Math.max(9, Math.round(u * 0.044));
        var hdr = addTextLayer(c, { text: vStr("tag", "STUDIO RECEIPT #0042"), name: "Receipt Header", size: Math.max(8, Math.round(fs * 0.62)), fill: "#475569", justify: "center" });
        hdr.parent = rig;
        hdr.transform.position.setValue([0, -h * 0.34]);

        var itemTxt = addTextLayer(c, { text: vStr("headline", "VIRAL EDIT PACK"), name: "Receipt Item", size: fs, fill: inkHex, justify: "center" });
        itemTxt.parent = rig;
        itemTxt.transform.position.setValue([0, -h * 0.04]);

        var rule = addShapeLayer(c, { kind: "rect", name: "Receipt Dashed Line", size: [Math.round(w * 0.78), 2], fill: "#94A3B8" });
        rule.parent = rig;
        rule.transform.position.setValue([0, h * 0.16]);

        var tot = addTextLayer(c, { text: vStr("subtitle", "TOTAL: $0.00 · FREE"), name: "Receipt Total", size: Math.max(9, Math.round(fs * 0.72)), fill: inkHex, justify: "center" });
        tot.parent = rig;
        tot.transform.position.setValue([0, h * 0.30]);

        rig.transform.position.setValueAtTime(t0, [cx, c.height + h * 0.5]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.45), [cx, cy]);
        easeAll(rig.transform.position, 88, 76);

        return "Created Thermal Receipt Printout Card.";
      }
    },
    {
      id: "tpl_x_post_card",
      name: "Viral X / Tweet Pop Card",
      category: "Templates",
      kind: "glass",
      role: "Template (Social Post)",
      colors: [C.accent, [0.06, 0.09, 0.16, 1]],
      desc: "Clean social quote card popup with avatar badge, verified checkmark dot, quote text & spring scale pop.",
      guide: {
        summary: "High-retention creator tweet quote card popping neatly over blurred background footage for hooks and commentary.",
        layersInfo: "Dimmed Backdrop + Pop Rig + Dark Post Card + Circular Avatar Slot + Verified Dot + Display Name, Handle & Quote Text.",
        howToUse: "Pin your avatar image into Slot 2, write Display Name, Handle & Post Copy, tune Colors, Opacity & Scale.",
        proTip: "Switch Card Fill to crisp white #FFFFFF and Copy Color to #0F172A for light-mode documentary quotes!"
      },
      schema: [
        fText("headline", "Display Name", "Alex Rivera"),
        fText("tag", "Social Handle", "@alexcreates · 2h"),
        fText("subtitle", "Post / Quote Text", "One-click pro motion templates changed everything."),
        fColor("cardColor", "Post Card Fill", "#0F172A"),
        fColor("accentColor", "Verified Badge Blue", "#38BDF8"),
        fColor("textColor", "Post Text Color", "#F8FAFC"),
        fNum("cardOpacity", "Card Opacity %", 92, 45, 100, 2, "Colors"),
        fNum("cardScale", "Card Scale %", 100, 50, 175, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 50, 15, 85, 1, "Layout & Motion"),
        fNum("animSpeed", "Pop Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Card Drop Shadow", true),
        fMedia("mediaPath", "Background Clip / Photo"),
        fMedia("mediaPath2", "Author Avatar Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 50, 12, 88) / 100.0));
        var scF = cardScaleFactor();
        var w = Math.round(u * 0.84 * scF);
        var h = Math.round(u * 0.38 * scF);
        var blueHex = vColHex("accentColor", "#38BDF8");

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 8, defDark: 34 });

        var rig = addNullRig(c, cx, cy, "X Post Card Rig");

        var card = addShapeLayer(c, {
          kind: "rounded",
          name: "X Post Card",
          size: [w, h],
          fill: vColHex("cardColor", "#0F172A"),
          stroke: "#334155",
          strokeWidth: 1.5
        });
        card.parent = rig;
        card.transform.position.setValue([0, 0]);
        card.transform.opacity.setValue(vNum("cardOpacity", 92, 45, 100));
        maybeDropShadow(card, true);

        var avSz = Math.round(h * 0.28);
        var av = importMediaToComp(c, resolveMediaSlot("mediaPath2", "04_street_portrait.jpg"), false);
        if (av) {
          av.parent = rig;
          av.transform.position.setValue([-w * 0.39, -h * 0.22]);
          fitBox(av, avSz, avSz);
        }

        var fs = Math.max(9, Math.round(h * 0.125));
        var nameT = addTextLayer(c, { text: vStr("headline", "Alex Rivera"), name: "X Display Name", size: fs, fill: vColHex("textColor", "#F8FAFC"), justify: "left" });
        nameT.parent = rig;
        nameT.transform.position.setValue([-w * 0.28, -h * 0.24]);

        var vBadge = addShapeLayer(c, { kind: "ellipse", name: "Verified Badge", size: [Math.round(fs * 0.72), Math.round(fs * 0.72)], fill: blueHex });
        vBadge.parent = rig;
        vBadge.transform.position.setValue([w * 0.36, -h * 0.24]);

        var hdl = addTextLayer(c, { text: vStr("tag", "@alexcreates · 2h"), name: "X Handle", size: Math.max(8, Math.round(fs * 0.72)), fill: "#64748B", justify: "left" });
        hdl.parent = rig;
        hdl.transform.position.setValue([-w * 0.28, -h * 0.08]);

        var bodyT = addTextLayer(c, { text: vStr("subtitle", "One-click pro motion templates changed everything."), name: "X Post Body", size: Math.max(9, Math.round(fs * 0.92)), fill: vColHex("textColor", "#F8FAFC"), justify: "left" });
        bodyT.parent = rig;
        bodyT.transform.position.setValue([-w * 0.42, h * 0.22]);

        rig.transform.scale.setValueAtTime(t0, [68, 68]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.24), [104, 104]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.36), [100, 100]);
        easeAll(rig.transform.scale, 88, 76);

        return "Created Viral X / Tweet Social Card.";
      }
    },
    {
      id: "tpl_film_leader",
      name: "SMPTE 35mm Countdown Leader",
      category: "Templates",
      kind: "cine",
      role: "Template (Intro Leader)",
      colors: [C.amber, [0.10, 0.13, 0.10, 1]],
      desc: "Vintage projector academy countdown leader with concentric rings, full crosshairs, halation glow & ticking number.",
      guide: {
        summary: "Classic 35mm academy intro slate featuring sweeping clock countdown digits, hairlines, and warm analog projector flicker.",
        layersInfo: "Halation Olive Matte + Outer/Inner Crosshair Rings + Horizontal & Vertical Axes + 12fps Counting Digit & Slate.",
        howToUse: "Customize Reel Slate label, Leader Tint, Crosshair & Digit colors, Countdown FPS & Halation intensity.",
        proTip: "Drop 1.0s before your main video clip and finish with Film Burn Light Leak transition into Scene 1!"
      },
      schema: [
        fText("headline", "Reel Slate Text", "REEL 01 · SOUND + PICTURE"),
        fColor("bgColor", "Leader Matte Color", "#141814"),
        fColor("accentColor", "Crosshair Ring Color", "#F59E0B"),
        fColor("textColor", "Countdown Digit Color", "#F8FAFC"),
        fNum("fpsVal", "Gate Flicker FPS", 12, 6, 24, 1, "Layout & Motion"),
        fNum("halation", "Projector Halation", 75, 0, 160, 5, "Effects & Polish"),
        fNum("animSpeed", "Countdown Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var ringHex = vColHex("accentColor", "#F59E0B");
        var fpsV = vNum("fpsVal", 12, 6, 24);
        var spd = vNum("animSpeed", 1.0, 0.4, 2.5);
        var hal = vNum("halation", 75, 0, 160);

        var bg = c.layers.addSolid(vColRgb("bgColor", "#141814"), "Academy Leader Matte", c.width, c.height, 1, c.duration);
        bg.effect.addProperty("ec.stylize.ccvignette");
        safeAddEffect(bg, "ecfx.paper-collage", { 1: 38, 2: 20, 3: 10, 4: 32, 5: fpsV });

        addShapeLayer(c, { kind: "ellipse", name: "Leader Outer Ring", size: [Math.round(u * 0.72), Math.round(u * 0.72)], fill: false, stroke: ringHex, strokeWidth: 3, position: [cx, cy] });
        addShapeLayer(c, { kind: "ellipse", name: "Leader Inner Ring", size: [Math.round(u * 0.52), Math.round(u * 0.52)], fill: false, stroke: "#94A3B8", strokeWidth: 2, position: [cx, cy] });
        addShapeLayer(c, { kind: "rect", name: "Crosshair H", size: [c.width, 2], fill: "#64748B", position: [cx, cy] });
        addShapeLayer(c, { kind: "rect", name: "Crosshair V", size: [2, c.height], fill: "#64748B", position: [cx, cy] });

        var digit = addTextLayer(c, { text: "3", name: "Countdown Digit", position: [cx, cy + Math.round(u * 0.08)], size: Math.max(24, Math.round(u * 0.24)), fill: vColHex("textColor", "#F8FAFC"), justify: "center" });
        safeSetTextExpression(digit, "var n = Math.max(1, 5 - Math.floor(time * " + spd.toFixed(2) + ")); String(n);");
        if (hal > 0) safeAddEffect(digit, "ecfx.film-halation", { 1: 62, 2: 26, 3: 78, 4: hal, 5: 10 });

        addTextLayer(c, { text: vStr("headline", "REEL 01 · SOUND + PICTURE"), name: "Leader Slate", position: [cx, Math.round(c.height * 0.86)], size: Math.max(8, Math.round(u * 0.036)), fill: ringHex, justify: "center" });

        return "Created SMPTE 35mm Countdown Leader.";
      }
    },
    {
      id: "tpl_mograph_bar_chart",
      name: "MoGraph Explainer Bar Chart",
      category: "Templates",
      kind: "box",
      role: "Template (Motion Graphics)",
      colors: [C.mint, C.accent],
      desc: "Animated 4-bar data explainer with staggered upward Easy-Ease rise, baseline axis, top labels & glow highlight.",
      guide: {
        summary: "Clean Ali Abdaal / MagnatesMedia infographic chart animating 4 data columns upward from a glowing baseline.",
        layersInfo: "Dark Grid Canvas + Axis Rule + 4 Staggered Animated Bars + Value Tags + Title & Period Labels.",
        howToUse: "Edit Chart Headline, Period Labels, Peak & Standard Bar colors, Peak Height %, Bar Width %, and Animation Speed.",
        proTip: "Key-frame or duplicate columns onto 12fps Stop-Motion Paper for that handcrafted Vox chart aesthetic!"
      },
      schema: [
        fText("headline", "Chart Title", "REVENUE GROWTH"),
        fText("subtitle", "Bottom Labels", "Q1    ·    Q2    ·    Q3    ·    Q4"),
        fColor("bgColor", "Chart Background", "#090E1A"),
        fColor("cardColor", "Standard Bar Color", "#38BDF8"),
        fColor("accentColor", "Peak Bar Accent", "#34D399"),
        fColor("textColor", "Title Ink Color", "#F8FAFC"),
        fNum("barPeak", "Peak Bar Height %", 86, 40, 100, 2, "Layout & Motion"),
        fNum("cardScale", "Bar Width Scale %", 100, 55, 160, 5, "Layout & Motion"),
        fNum("animSpeed", "Rise Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Peak Bar Outer Glow", true),
        fBool("enableShadow", "Bar Drop Shadows", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var baseY = Math.round(c.height * 0.72);
        var maxH = Math.round(u * 0.46 * (vNum("barPeak", 86, 40, 100) / 100.0));
        var barW = Math.round(u * 0.11 * cardScaleFactor());
        var gap = Math.round(u * 0.065 * cardScaleFactor());
        var stdHex = vColHex("cardColor", "#38BDF8");
        var peakHex = vColHex("accentColor", "#34D399");
        var txtHex = vColHex("textColor", "#F8FAFC");

        var bg = c.layers.addSolid(vColRgb("bgColor", "#090E1A"), "Chart Grid Matte", c.width, c.height, 1, c.duration);
        var gr = bg.effect.addProperty("ec.generate.grid");
        try { gr.property(9).setValue([0.20, 0.26, 0.36, 0.35]); } catch (ignore) {}
        bg.effect.addProperty("ec.stylize.ccvignette");

        var axisW = Math.round(barW * 4 + gap * 4.5);
        addShapeLayer(c, { kind: "rect", name: "Chart Baseline Axis", size: [axisW, 3], fill: "#64748B", position: [cx, baseY] });

        var vals = [0.34, 0.52, 0.71, 1.0];
        var valStrs = ["+24%", "+48%", "+72%", "2.4X"];
        for (var i = 0; i < 4; i++) {
          var bh = Math.max(24, Math.round(maxH * vals[i]));
          var bx = cx + (i - 1.5) * (barW + gap);
          var isPeak = i === 3;
          var col = isPeak ? peakHex : stdHex;
          var bar = addShapeLayer(c, { kind: "rounded", name: "Chart Bar " + (i + 1), size: [barW, bh], fill: col });
          bar.transform.anchorPoint.setValue([0, bh * 0.5]);
          bar.transform.position.setValue([bx, baseY]);
          var dl = speedDur(i * 0.08);
          bar.transform.scale.setValueAtTime(t0 + dl, [100, 0]);
          bar.transform.scale.setValueAtTime(t0 + dl + speedDur(0.38), [100, 108]);
          bar.transform.scale.setValueAtTime(t0 + dl + speedDur(0.52), [100, 100]);
          easeAll(bar.transform.scale, 86, 76);
          maybeDropShadow(bar, true);
          if (isPeak) maybeOuterGlow(bar, true);

          var vTxt = addTextLayer(c, {
            text: valStrs[i],
            name: "Bar Value " + (i + 1),
            position: [bx, baseY - bh - Math.round(u * 0.028)],
            size: Math.max(9, Math.round(u * 0.036)),
            fill: isPeak ? peakHex : "#CBD5E1",
            justify: "center"
          });
          vTxt.transform.opacity.setValueAtTime(t0 + dl + speedDur(0.20), 0);
          vTxt.transform.opacity.setValueAtTime(t0 + dl + speedDur(0.45), 100);
        }

        addTextLayer(c, { text: vStr("headline", "REVENUE GROWTH"), name: "Chart Title", position: [cx, Math.round(c.height * 0.16)], size: Math.max(12, Math.round(u * 0.072)), fill: txtHex, justify: "center" });
        addTextLayer(c, { text: vStr("subtitle", "Q1    ·    Q2    ·    Q3    ·    Q4"), name: "Chart Axis Labels", position: [cx, baseY + Math.round(u * 0.065)], size: Math.max(8, Math.round(u * 0.034)), fill: "#94A3B8", justify: "center" });

        return "Created MoGraph Explainer Bar Chart.";
      }
    },
    {
      id: "tpl_mograph_timeline",
      name: "MoGraph Milestone Timeline",
      category: "Templates",
      kind: "rig",
      role: "Template (Motion Graphics)",
      colors: [C.amber, C.accent],
      desc: "Animated horizontal/diagonal roadmap spine drawing across 3 pulsing milestone nodes & glowing glass step pills.",
      guide: {
        summary: "Documentary & history timeline graphic that sweeps a vector connector line across 3 custom dated milestone cards.",
        layersInfo: "Blurred/Dimmed Backdrop + Trim-Path Timeline Spine + 3 Staggered Milestone Nodes + 3 Glass Pill Cards.",
        howToUse: "Customize Milestones 1–3, Spine/Node Accent color, Card Fill, Scale %, Backdrop Dim %, Glow & Speed.",
        proTip: "Great for company histories, biography timelines, or multi-step tutorial breakdowns!"
      },
      schema: [
        fText("tag", "Milestone 1", "2022 · LAUNCH"),
        fText("headline", "Milestone 2 (Center)", "2024 · SCALE"),
        fText("subtitle", "Milestone 3", "2026 · GLOBAL"),
        fColor("accentColor", "Spine & Active Node", "#F59E0B"),
        fColor("cardColor", "Milestone Card Fill", "#111827"),
        fColor("textColor", "Milestone Ink Color", "#F8FAFC"),
        fNum("cardScale", "Node Scale %", 100, 50, 165, 5, "Layout & Motion"),
        fNum("animSpeed", "Draw Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fNum("bgDark", "Backdrop Dim %", 48, 0, 88, 2, "Effects & Polish"),
        fBool("enableGlow", "Spine Outer Glow", true),
        fMedia("mediaPath", "Background Footage / Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var lineHex = vColHex("accentColor", "#F59E0B");
        var cardHex = vColHex("cardColor", "#111827");
        var txtHex = vColHex("textColor", "#F8FAFC");

        ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 6, defDark: 48 });

        var pts = [
          [cx - Math.round(u * 0.28), cy - Math.round(u * 0.22)],
          [cx, cy],
          [cx + Math.round(u * 0.28), cy + Math.round(u * 0.22)]
        ];
        var spine = app.run("shape.newPath", {
          space: "comp",
          vertices: pts,
          closed: false,
          fill: false,
          stroke: lineHex,
          strokeWidth: Math.max(3, Math.round(u * 0.010)),
          name: "Timeline Trim Spine"
        });
        addTrimAnimation(c, spine, t0, 0.72, false);
        if (spine && spine.layer) maybeOuterGlow({ id: spine.layer }, true);

        var labels = [vStr("tag", "2022 · LAUNCH"), vStr("headline", "2024 · SCALE"), vStr("subtitle", "2026 · GLOBAL")];
        var pw = Math.round(u * 0.40 * scF);
        var ph = Math.round(u * 0.12 * scF);
        var nodeD = Math.max(16, Math.round(u * 0.055 * scF));

        for (var i = 0; i < 3; i++) {
          var delay = speedDur(i * 0.18);
          var node = addShapeLayer(c, { kind: "ellipse", name: "Milestone Node " + (i + 1), size: [nodeD, nodeD], fill: lineHex, position: pts[i] });
          node.transform.scale.setValueAtTime(t0 + delay, [0, 0]);
          node.transform.scale.setValueAtTime(t0 + delay + speedDur(0.22), [115, 115]);
          node.transform.scale.setValueAtTime(t0 + delay + speedDur(0.34), [100, 100]);
          easeAll(node.transform.scale, 86, 76);
          maybeOuterGlow(node, true);

          var pxOff = (i === 0) ? Math.round(u * 0.24) : (i === 2 ? -Math.round(u * 0.24) : 0);
          var pyOff = (i === 1) ? -Math.round(u * 0.13) : 0;
          var pill = addShapeLayer(c, { kind: "rounded", name: "Milestone Card " + (i + 1), size: [pw, ph], fill: cardHex, stroke: lineHex, strokeWidth: 1.5, position: [pts[i][0] + pxOff, pts[i][1] + pyOff] });
          maybeDropShadow(pill, true);
          pill.transform.scale.setValueAtTime(t0 + delay + speedDur(0.06), [40, 40]);
          pill.transform.scale.setValueAtTime(t0 + delay + speedDur(0.32), [100, 100]);
          easeAll(pill.transform.scale, 88, 76);

          var lt = addTextLayer(c, { text: labels[i], name: "Milestone Copy " + (i + 1), size: Math.max(9, Math.round(ph * 0.36)), fill: txtHex, justify: "center" });
          lt.parent = pill;
          lt.transform.position.setValue([0, Math.round(ph * 0.11)]);
        }
        return "Created MoGraph Milestone Timeline.";
      }
    },
    {
      id: "tpl_mograph_callout_pointer",
      name: "MoGraph HUD Callout Pointer",
      category: "Templates",
      kind: "glass",
      role: "Template (Motion Graphics)",
      colors: [C.accent, [0.06, 0.10, 0.16, 1]],
      desc: "Target reticle locking onto X/Y coordinates + Trim-Path bent elbow leader line + frosted tech callout badge.",
      guide: {
        summary: "Sleek product-review & tech-breakdown pointer locking onto any part of your clip with a crisp elbow leader line.",
        layersInfo: "Subject Plate + Target Reticle Ring + Animated Trim-Path Elbow Line + Callout Badge Card + Kicker & Headline.",
        howToUse: "Set Target X/Y % to aim at your object, edit Tag & Headline, customize Pointer Glow/Card colors & Speed.",
        proTip: "Parent the Callout Badge Rig to a Track Null on moving subjects so the entire pointer tracks motion!"
      },
      schema: [
        fText("tag", "Kicker Label", "OPTICAL TARGET"),
        fText("headline", "Callout Readout", "F/1.4 PRIME LENS"),
        fColor("accentColor", "Pointer & Reticle", "#38BDF8"),
        fColor("cardColor", "Callout Card Fill", "#0B1120"),
        fColor("textColor", "Callout Text Color", "#F8FAFC"),
        fNum("targetX", "Target X Position %", 38, 12, 88, 2, "Layout & Motion"),
        fNum("targetY", "Target Y Position %", 58, 15, 85, 2, "Layout & Motion"),
        fNum("animSpeed", "Draw Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Pointer Neon Glow", true),
        fBool("enableShadow", "Card Drop Shadow", true),
        fMedia("mediaPath", "Subject Footage / Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var tx = Math.round(c.width * (vNum("targetX", 38, 12, 88) / 100.0));
        var ty = Math.round(c.height * (vNum("targetY", 58, 15, 85) / 100.0));
        var elbowX = tx + Math.round(u * 0.14);
        var elbowY = Math.max(Math.round(c.height * 0.22), ty - Math.round(u * 0.20));
        var boxX = Math.min(Math.round(c.width * 0.72), elbowX + Math.round(u * 0.12));
        var ptrHex = vColHex("accentColor", "#38BDF8");

        ensurePlateMedia(c, "02_leica_camera.jpg", { pad: 20 });

        var ring = addShapeLayer(c, { kind: "ellipse", name: "Target Reticle Ring", size: [Math.round(u * 0.10), Math.round(u * 0.10)], fill: false, stroke: ptrHex, strokeWidth: 3, position: [tx, ty] });
        ring.transform.scale.setValueAtTime(t0, [0, 0]);
        ring.transform.scale.setValueAtTime(t0 + speedDur(0.24), [118, 118]);
        ring.transform.scale.setValueAtTime(t0 + speedDur(0.36), [100, 100]);
        easeAll(ring.transform.scale, 86, 76);
        maybeOuterGlow(ring, true);

        addShapeLayer(c, { kind: "ellipse", name: "Target Center Dot", size: [Math.max(8, Math.round(u * 0.025)), Math.max(8, Math.round(u * 0.025))], fill: ptrHex, position: [tx, ty] });

        var lineRes = app.run("shape.newPath", {
          space: "comp",
          vertices: [[tx, ty], [elbowX, elbowY], [boxX, elbowY]],
          closed: false,
          fill: false,
          stroke: ptrHex,
          strokeWidth: Math.max(2, Math.round(u * 0.007)),
          name: "Pointer Elbow Line"
        });
        addTrimAnimation(c, lineRes, t0 + speedDur(0.08), 0.48, false);
        if (lineRes && lineRes.layer) maybeOuterGlow({ id: lineRes.layer }, true);

        var bw = Math.round(u * 0.48);
        var bh = Math.round(u * 0.18);
        var card = addShapeLayer(c, { kind: "rounded", name: "Callout HUD Card", size: [bw, bh], fill: vColHex("cardColor", "#0B1120"), stroke: ptrHex, strokeWidth: 1.5, position: [boxX, elbowY - Math.round(bh * 0.12)] });
        card.transform.opacity.setValue(90);
        maybeDropShadow(card, true);
        card.transform.scale.setValueAtTime(t0 + speedDur(0.24), [20, 20]);
        card.transform.scale.setValueAtTime(t0 + speedDur(0.46), [100, 100]);
        easeAll(card.transform.scale, 88, 76);

        var kt = addTextLayer(c, { text: vStr("tag", "OPTICAL TARGET"), name: "Callout Kicker", size: Math.max(7, Math.round(bh * 0.22)), fill: ptrHex, justify: "left" });
        kt.parent = card;
        kt.transform.position.setValue([-bw * 0.42, -bh * 0.14]);

        var ht = addTextLayer(c, { text: vStr("headline", "F/1.4 PRIME LENS"), name: "Callout Headline", size: Math.max(9, Math.round(bh * 0.30)), fill: vColHex("textColor", "#F8FAFC"), justify: "left" });
        ht.parent = card;
        ht.transform.position.setValue([-bw * 0.42, bh * 0.22]);

        return "Created MoGraph HUD Callout Pointer.";
      }
    },
    {
      id: "tpl_mograph_kinetic_ticker",
      name: "MoGraph Kinetic Ticker Stage",
      category: "Templates",
      kind: "type",
      role: "Template (Motion Graphics)",
      colors: [C.amber, [0.06, 0.06, 0.08, 1]],
      desc: "High-energy dual scrolling streetwear ticker ribbons framing a slanted pop hero badge.",
      guide: {
        summary: "Trending hype-beast / sports promo graphic featuring top and bottom continuous marquee ticker strips & hero center badge.",
        layersInfo: "Halftone/Dark Graded Backdrop + Top & Bottom Scrolling Marquee Ribbons + Angled Pop Hero Card.",
        howToUse: "Customize Ticker Strip Copy, Center Headline, Ribbon/Card colors, Badge Tilt deg & Ticker Speed.",
        proTip: "Put your favorite product or sneaker shot in Background Clip and dial Backdrop Dim % to keep focus on the center card!"
      },
      schema: [
        fText("headline", "Center Hero Text", "NEW DROP"),
        fText("tag", "Scrolling Ticker Text", "STUDIO EXCLUSIVE · 2026 · LIMITED EDITION · "),
        fColor("accentColor", "Ticker Ribbon Color", "#FACC15"),
        fColor("cardColor", "Center Card Fill", "#09090B"),
        fColor("textColor", "Hero Ink Color", "#FFFFFF"),
        fNum("rotation", "Hero Tilt deg", -4.5, -20, 20, 0.5, "Layout & Motion"),
        fNum("bgDark", "Backdrop Dim %", 40, 0, 85, 2, "Effects & Polish"),
        fNum("animSpeed", "Ticker Speed x", 1.0, 0.3, 3.0, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Hero Drop Shadow", true),
        fMedia("mediaPath", "Backdrop Footage / Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var ribHex = vColHex("accentColor", "#FACC15");
        var tickTxt = vStr("tag", "STUDIO EXCLUSIVE · 2026 · LIMITED EDITION · ");
        var fullTick = tickTxt + tickTxt + tickTxt;
        var spdPx = Math.round(140 * vNum("animSpeed", 1.0, 0.3, 3.0));

        ensurePlateMedia(c, "05_vintage_car.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 4, defDark: 40 });

        var ribH = Math.max(24, Math.round(u * 0.085));
        var topY = Math.round(c.height * 0.18);
        var botY = Math.round(c.height * 0.82);

        addShapeLayer(c, { kind: "rect", name: "Top Ticker Ribbon", size: [Math.round(c.width * 1.4), ribH], fill: ribHex, position: [cx, topY] });
        var tt1 = addTextLayer(c, { text: fullTick, name: "Top Marquee Copy", position: [cx, topY + Math.round(ribH * 0.25)], size: Math.max(9, Math.round(ribH * 0.52)), fill: "#09090B", justify: "center" });
        tt1.transform.position.expression = "[" + cx + " - ((time * " + spdPx + ") % " + Math.round(u * 0.9) + "), " + (topY + Math.round(ribH * 0.25)) + "];";

        addShapeLayer(c, { kind: "rect", name: "Bot Ticker Ribbon", size: [Math.round(c.width * 1.4), ribH], fill: ribHex, position: [cx, botY] });
        var tt2 = addTextLayer(c, { text: fullTick, name: "Bot Marquee Copy", position: [cx, botY + Math.round(ribH * 0.25)], size: Math.max(9, Math.round(ribH * 0.52)), fill: "#09090B", justify: "center" });
        tt2.transform.position.expression = "[" + cx + " + ((time * " + spdPx + ") % " + Math.round(u * 0.9) + "), " + (botY + Math.round(ribH * 0.25)) + "];";

        var rig = addNullRig(c, cx, cy, "Ticker Hero Rig");
        rig.transform.rotation.setValue(vNum("rotation", -4.5, -20, 20));
        var box = addShapeLayer(c, { kind: "rounded", name: "Hero Badge Card", size: [Math.round(u * 0.72), Math.round(u * 0.26)], fill: vColHex("cardColor", "#09090B"), stroke: ribHex, strokeWidth: 3 });
        box.parent = rig;
        box.transform.position.setValue([0, 0]);
        maybeDropShadow(box, true);

        var hTxt = addTextLayer(c, { text: vStr("headline", "NEW DROP"), name: "Hero Ticker Title", size: Math.max(14, Math.round(u * 0.105)), fill: vColHex("textColor", "#FFFFFF"), justify: "center" });
        hTxt.parent = rig;
        hTxt.transform.position.setValue([0, Math.round(u * 0.036)]);

        rig.transform.scale.setValueAtTime(t0, [25, 25]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.22), [112, 112]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.36), [100, 100]);
        easeAll(rig.transform.scale, 88, 76);

        return "Created MoGraph Kinetic Ticker Stage.";
      }
    },
    {
      id: "tpl_mograph_radar_hud",
      name: "MoGraph Cyber Radar Scanner HUD",
      category: "Templates",
      kind: "neon",
      role: "Template (Motion Graphics)",
      colors: [C.mint, C.accent],
      desc: "Tactical multi-ring concentric HUD radar with rotating sweep needle, crosshair ticks & live status readout.",
      guide: {
        summary: "Futuristic Jarvis / military HUD scanner graphic featuring rotating sweep radar and glowing concentric rings.",
        layersInfo: "Dark Tech Plate + 3 Concentric Rings + Axes + Rotating Sweep Hand Expression + Glowing Metric Readouts.",
        howToUse: "Edit Top Status & Bottom Lock Label, pick Radar/Ring Neon colors, Sweep Speed deg/s, Scale % & Glow.",
        proTip: "Toggle Layer Blend Mode or layer over night drone aerials to highlight vehicles or buildings!"
      },
      schema: [
        fText("headline", "Top Readout", "SCANNING · 98%"),
        fText("subtitle", "Bottom Target Status", "SECTOR 07 LOCKED"),
        fColor("accentColor", "Radar Beam & Needle", "#34D399"),
        fColor("ringColor", "Outer Ring Accent", "#38BDF8"),
        fNum("scanSpeed", "Sweep Speed deg/s", 140, 20, 360, 10, "Layout & Motion"),
        fNum("cardScale", "HUD Scale %", 100, 50, 165, 5, "Layout & Motion"),
        fBool("enableGlow", "Radar Neon Glow", true),
        fMedia("mediaPath", "Background Plate")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var rMax = Math.round(u * 0.68 * scF);
        var mainHex = vColHex("accentColor", "#34D399");
        var ringHex = vColHex("ringColor", "#38BDF8");
        var degS = vNum("scanSpeed", 140, 20, 360);

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 4, defDark: 58 });

        var rads = [1.0, 0.68, 0.36];
        for (var i = 0; i < 3; i++) {
          var ring = addShapeLayer(c, { kind: "ellipse", name: "Radar Ring " + (i + 1), size: [Math.round(rMax * rads[i]), Math.round(rMax * rads[i])], fill: false, stroke: i === 0 ? ringHex : mainHex, strokeWidth: i === 1 ? 3 : 2, position: [cx, cy] });
          ring.transform.opacity.setValue(78 - i * 12);
          maybeOuterGlow(ring, true);
        }

        addShapeLayer(c, { kind: "rect", name: "Radar Axis H", size: [rMax, 1.5], fill: mainHex, position: [cx, cy] }).transform.opacity.setValue(45);
        addShapeLayer(c, { kind: "rect", name: "Radar Axis V", size: [1.5, rMax], fill: mainHex, position: [cx, cy] }).transform.opacity.setValue(45);

        var needleLen = Math.round(rMax * 0.48);
        var needle = addShapeLayer(c, { kind: "rect", name: "Radar Sweep Needle", size: [needleLen, 4], fill: mainHex });
        needle.transform.anchorPoint.setValue([-needleLen * 0.5, 0]);
        needle.transform.position.setValue([cx, cy]);
        needle.transform.rotation.expression = "time * " + degS.toFixed(1) + ";";
        maybeOuterGlow(needle, true);

        addTextLayer(c, { text: vStr("headline", "SCANNING · 98%"), name: "HUD Top Readout", position: [cx, Math.round(c.height * 0.14)], size: Math.max(10, Math.round(u * 0.048)), fill: mainHex, justify: "center" });
        addTextLayer(c, { text: vStr("subtitle", "SECTOR 07 LOCKED"), name: "HUD Lock Label", position: [cx, Math.round(c.height * 0.86)], size: Math.max(9, Math.round(u * 0.042)), fill: ringHex, justify: "center" });

        return "Created MoGraph Cyber Radar Scanner HUD.";
      }
    },
    {
      id: "tpl_mograph_quote_stage",
      name: "MoGraph Editorial Quote Stage",
      category: "Templates",
      kind: "type",
      role: "Template (Motion Graphics)",
      colors: [C.pink, [0.06, 0.07, 0.11, 1]],
      desc: "Minimal spotlight quote card with oversized stylized quote glyph, tracked-in quote copy & animated divider.",
      guide: {
        summary: "Authoritative documentary and podcast highlight quote stage with clean breathing typography over dimmed cinema footage.",
        layersInfo: "Blurred/Dimmed Stage + Oversized Quote Mark + Animated Accent Rule + Tracked Quote Headline + Attribution.",
        howToUse: "Write your Quote Headline & Author Attribution, pick Accent/Text colors, Vertical Position %, Text Size % & Dim %.",
        proTip: "Pair with a slow 35mm Film Halation portrait background for dramatic founder/biography essays!"
      },
      schema: [
        fText("headline", "Quote Copy", "THE FUTURE IS CUSTOM."),
        fText("subtitle", "Speaker Attribution", "— CREATOR MANIFESTO · 2026"),
        fColor("accentColor", "Quote Mark & Divider", "#F472B6"),
        fColor("textColor", "Quote Text Color", "#F8FAFC"),
        fNum("fontScale", "Quote Size %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("posY", "Vertical Position %", 50, 18, 82, 1, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 12, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 64, 15, 92, 2, "Effects & Polish"),
        fNum("animSpeed", "Reveal Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Quote Drop Shadow", true),
        fMedia("mediaPath", "Stage Portrait / Scene")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = Math.round(c.height * (vNum("posY", 50, 18, 82) / 100.0));
        var fs = Math.max(12, Math.round(u * 0.072 * fontScaleFactor()));
        var accHex = vColHex("accentColor", "#F472B6");

        ensurePlateMedia(c, "04_street_portrait.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 12, defDark: 64 });

        var qm = addTextLayer(c, { text: "“", name: "Oversized Quote Mark", position: [cx, cy - Math.round(fs * 1.1)], size: Math.round(fs * 2.4), fill: accHex, justify: "center" });
        qm.transform.scale.setValueAtTime(t0, [30, 30]);
        qm.transform.scale.setValueAtTime(t0 + speedDur(0.28), [100, 100]);
        easeAll(qm.transform.scale, 88, 76);

        var qt = addTextLayer(c, { text: vStr("headline", "THE FUTURE IS CUSTOM."), name: "Quote Copy", position: [cx, cy], size: fs, fill: vColHex("textColor", "#F8FAFC"), justify: "center" });
        maybeDropShadow(qt, true);
        qt.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.04)]);
        qt.transform.position.setValueAtTime(t0 + speedDur(0.42), [cx, cy]);
        easeAll(qt.transform.position, 88, 76);
        qt.transform.opacity.setValueAtTime(t0, 0);
        qt.transform.opacity.setValueAtTime(t0 + speedDur(0.32), 100);

        var bar = addShapeLayer(c, { kind: "rect", name: "Quote Divider Rule", size: [Math.round(u * 0.34), 3], fill: accHex, position: [cx, cy + Math.round(fs * 0.65)] });
        bar.transform.scale.setValueAtTime(t0 + speedDur(0.15), [0, 100]);
        bar.transform.scale.setValueAtTime(t0 + speedDur(0.55), [100, 100]);
        easeAll(bar.transform.scale, 86, 76);

        var sub = addTextLayer(c, { text: vStr("subtitle", "— CREATOR MANIFESTO · 2026"), name: "Quote Author", position: [cx, cy + Math.round(fs * 1.25)], size: Math.max(8, Math.round(fs * 0.42)), fill: "#CBD5E1", justify: "center" });
        sub.transform.opacity.setValueAtTime(t0 + speedDur(0.25), 0);
        sub.transform.opacity.setValueAtTime(t0 + speedDur(0.65), 100);

        return "Created MoGraph Editorial Quote Stage.";
      }
    },
    {
      id: "tpl_clone_fan_cascade",
      name: "Clone Fan Deck Cascade",
      category: "Templates",
      kind: "clones",
      role: "Template (Clone Effects)",
      colors: [C.accent, C.pink],
      desc: "Fans out 3–7 arched card clones symmetrically from center with staggered Easy-Ease spring & optional tinting.",
      guide: {
        summary: "Playing-card fan cascade spreading symmetrical clones outward from behind your hero frame.",
        layersInfo: "Blurred Backdrop + 3 to 7 Arched Hero Clones (rotated & offset outward from center) + Hero Card Drop Shadow.",
        howToUse: "Pin Hero Card in Slot 1 & Backdrop in Slot 2, dial Clone Count (3-7), Fan Spread %, Arc Lift %, and Fan Speed.",
        proTip: "Set Tint Strength % to 25-40% so outer clones take on a dreamy color wash while the center card stays crisp!"
      },
      schema: [
        fNum("cloneCount", "Clone Cards Count", 5, 3, 7, 2, "Clones & Motion"),
        fNum("spreadPct", "Fan Spread %", 14, 5, 32, 1, "Clones & Motion"),
        fNum("arcLift", "Arc Curve Lift %", 6, 0, 20, 1, "Clones & Motion"),
        fColor("accentColor", "Outer Clone Tint", "#38BDF8"),
        fNum("tintAmt", "Outer Tint %", 24, 0, 75, 2, "Colors"),
        fNum("bgDark", "Backdrop Dim %", 42, 0, 85, 2, "Effects & Polish"),
        fNum("animSpeed", "Fan Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Card Drop Shadows", true),
        fMedia("mediaPath", "Hero Card Photo / Video"),
        fMedia("mediaPath2", "Backdrop Scene")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var cnt = Math.round(vNum("cloneCount", 5, 3, 7));
        var spread = u * (vNum("spreadPct", 14, 5, 32) / 100.0);
        var arc = u * (vNum("arcLift", 6, 0, 20) / 100.0);
        var tintPct = vNum("tintAmt", 24, 0, 75);
        var tintCol = vColRgba("accentColor", "#38BDF8");

        var bg = importMediaToComp(c, resolveMediaSlot("mediaPath2", "07_tokyo_dusk.jpg"), true);
        if (bg) {
          fitCover(c, bg, 20);
          applyOpticsBlurDark(c, bg, 12, 42);
        } else {
          c.layers.addSolid([0.05, 0.07, 0.11], "Fan Matte BG", c.width, c.height, 1, c.duration);
        }

        var cw = Math.round(u * 0.40);
        var ch = Math.round(u * 0.54);
        var half = (cnt - 1) * 0.5;
        var heroPath = resolveMediaSlot("mediaPath", "04_street_portrait.jpg");

        // Create outer clones from edge inward so center lands on top
        var order = [];
        for (var d = Math.floor(half); d >= 0; d--) {
          if (d === 0) order.push(0);
          else { order.push(-d); order.push(d); }
        }
        for (var idx = 0; idx < order.length; idx++) {
          var off = order[idx];
          var ph = importMediaToComp(c, heroPath, false);
          if (!ph) continue;
          ph.name = off === 0 ? "Fan Clone Center" : "Fan Clone " + off;
          fitBox(ph, cw, ch);
          var tx = cx + off * spread;
          var ty = cy + Math.abs(off) * arc * 0.5;
          var dl = speedDur(Math.abs(off) * 0.08);
          ph.transform.position.setValueAtTime(t0 + dl, [cx, cy]);
          ph.transform.position.setValueAtTime(t0 + dl + speedDur(0.38), [tx, ty]);
          easeAll(ph.transform.position, 88, 76);
          ph.transform.rotation.setValueAtTime(t0 + dl, 0);
          ph.transform.rotation.setValueAtTime(t0 + dl + speedDur(0.38), off * 8);
          easeAll(ph.transform.rotation, 88, 76);
          maybeDropShadow(ph, true);
          if (off !== 0 && tintPct > 1) {
            try {
              var tnt = ph.effect.addProperty("ec.color.tint");
              tnt.property(2).setValue(tintCol);
              tnt.property(3).setValue(tintPct);
            } catch (ignore) {}
          }
        }
        return "Created " + cnt + "-Card Clone Fan Cascade.";
      }
    },
    {
      id: "tpl_clone_rgb_ghosts",
      name: "RGB Channel Additive Clone Split",
      category: "Templates",
      kind: "clones",
      role: "Template (Clone Effects)",
      colors: [[1.0, 0.20, 0.35, 1], [0.16, 0.85, 1.0, 1]],
      desc: "Separates subject into 3 Screen-blended R/G/B tinted floating ghost clones + crisp center cutout hero.",
      guide: {
        summary: "Classic hip-hop / EDM music-video effect splitting a figure into three shimmering color-channel clones.",
        layersInfo: "Dark Backdrop + 3 Additive Screen Color Clones oscillating outward + Optional Crisp Center Hero.",
        howToUse: "Customize Split Spread %, 3 Channel Colors (R/G/B), Drift Speed, and toggle Keep Center Hero!",
        proTip: "Turn ON Auto Object Matte if dropping a raw video person with background so only your dancer clones separate!"
      },
      schema: [
        fNum("splitDist", "Channel Spread %", 11, 2, 30, 1, "Clones & Motion"),
        fNum("wiggleHz", "Ghost Drift Hz", 1.8, 0.3, 5.0, 0.1, "Clones & Motion"),
        fColor("colR", "Channel A Tint", "#FF2255"),
        fColor("colG", "Channel B Tint", "#22FF88"),
        fColor("colB", "Channel C Tint", "#2288FF"),
        fBool("addHeroOnTop", "Keep Crisp Hero on Top", true, "Clones & Motion"),
        fBool("autoMatte", "Attempt AI Subject Matte", false, "Cutout & Matte"),
        fNum("animSpeed", "Split Pop Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Subject Photo / Video")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var spread = u * (vNum("splitDist", 11, 2, 30) / 100.0);
        var hz = vNum("wiggleHz", 1.8, 0.3, 5.0);
        var chCols = [vColRgba("colR", "#FF2255"), vColRgba("colG", "#22FF88"), vColRgba("colB", "#2288FF")];

        c.layers.addSolid([0.03, 0.04, 0.06], "RGB Stage Matte", c.width, c.height, 1, c.duration);
        var heroPath = resolveMediaSlot("mediaPath", "04_street_portrait.jpg");
        var bw = Math.round(u * 0.58);
        var bh = Math.round(u * 0.72);

        var dirs = [-1, 0, 1];
        for (var i = 0; i < 3; i++) {
          var g = importMediaToComp(c, heroPath, false);
          if (!g) continue;
          g.name = "RGB Ghost " + (i + 1);
          fitBox(g, bw, bh);
          if (vBool("autoMatte", false)) {
            try { app.run("objectMatte.apply", { layer: g.id, point: [cx, cy], track: true }); } catch (ignore) {}
          }
          try { app.run("layer.setBlendMode", { layers: [g.id], mode: "Screen" }); } catch (ignore) {}
          g.transform.opacity.setValue(78);
          try {
            var tnt = g.effect.addProperty("ec.color.tint");
            tnt.property(1).setValue([0, 0, 0, 1]);
            tnt.property(2).setValue(chCols[i]);
            tnt.property(3).setValue(100);
          } catch (ignore) {}
          g.transform.position.setValueAtTime(t0, [cx, cy]);
          g.transform.position.setValueAtTime(t0 + speedDur(0.32), [cx + dirs[i] * spread, cy + (i === 1 ? -spread * 0.45 : spread * 0.25)]);
          easeAll(g.transform.position, 88, 76);
          g.transform.position.expression = "wiggle(" + (hz + i * 0.25).toFixed(2) + ", " + Math.max(4, Math.round(u * 0.018)) + ");";
        }

        if (vBool("addHeroOnTop", true)) {
          var hero = importMediaToComp(c, heroPath, false);
          if (hero) {
            hero.name = "RGB Center Hero";
            fitBox(hero, Math.round(bw * 0.94), Math.round(bh * 0.94));
            if (vBool("autoMatte", false)) {
              try { app.run("objectMatte.apply", { layer: hero.id, point: [cx, cy], track: true }); } catch (ignore) {}
            }
            hero.transform.position.setValue([cx, cy]);
            hero.transform.opacity.setValue(88);
            maybeDropShadow(hero, true);
          }
        }
        return "Created RGB Channel Additive Clone Split.";
      }
    },
    {
      id: "tpl_clone_tunnel_echo",
      name: "3D Infinite Clone Tunnel",
      category: "Templates",
      kind: "clones",
      role: "Template (Clone Effects)",
      colors: [C.accent, C.amber],
      desc: "Real 3D Z-depth corridor stacking 4–7 receding glowing frames pushed forward by a smooth 35mm camera fly-through.",
      guide: {
        summary: "True 3D museum corridor placing progressive echoes back along Z-space while your camera glides through them.",
        layersInfo: "Dark Stage + 4 to 7 3D Clone Frames separated along Z-axis + 35mm Camera Fly-Through Dolly.",
        howToUse: "Dial Tunnel Frames (4-7), Z Depth Spacing px, Camera Push %, Glow Strength, and Pin Frame Media.",
        proTip: "Great for travel flashbacks, fashion portfolio reveals, and album rollout teasers!"
      },
      schema: [
        fNum("cloneCount", "Tunnel Frames Count", 5, 3, 7, 1, "Clones & Motion"),
        fNum("zSpacing", "Z-Depth Spacing px", 110, 40, 260, 10, "Clones & Motion"),
        fNum("camPush", "3D Fly-Through %", 34, 10, 70, 2, "Layout & Motion"),
        fNum("halation", "Corridor Halo Glow", 65, 0, 140, 5, "Effects & Polish"),
        fNum("animSpeed", "Dolly Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "3D Drop Shadows", true),
        fMedia("mediaPath", "Tunnel Clone Media")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var cnt = Math.round(vNum("cloneCount", 5, 3, 7));
        var zStep = vNum("zSpacing", 110, 40, 260);
        var pushF = vNum("camPush", 34, 10, 70) / 100.0;
        var hal = vNum("halation", 65, 0, 140);

        c.layers.addSolid([0.04, 0.05, 0.08], "3D Corridor Matte", c.width, c.height, 1, c.duration);
        var fPath = resolveMediaSlot("mediaPath", "01_neon_tokyo.jpg");
        var fw = Math.round(u * 0.56);
        var fh = Math.round(u * 0.68);

        // Place farthest first so front plane sits nearest camera
        for (var i = cnt - 1; i >= 0; i--) {
          var ph = importMediaToComp(c, fPath, false);
          if (!ph) continue;
          ph.name = "Tunnel Frame " + (i + 1);
          fitBox(ph, fw, fh);
          ph.threeDLayer = true;
          var zPos = Math.round(i * zStep * (u / 400.0));
          ph.transform.position.setValue([cx + (i % 2 === 0 ? -1 : 1) * i * Math.round(u * 0.015), cy, zPos]);
          ph.transform.rotation.setValue((i % 2 === 0 ? -1 : 1) * i * 2.0);
          ph.transform.opacity.setValue(Math.max(24, 100 - i * 12));
          maybeDropShadow(ph, true);
          if (i === 0 && hal > 0) safeAddEffect(ph, "ecfx.film-halation", { 1: 68, 2: 24, 3: 55, 4: hal, 5: 8 });
        }

        var camRes = app.run("layer.newCamera", {
          name: "Tunnel 3D Camera",
          preset: "35mm",
          position: [cx, cy, -Math.round(c.width * 1.15)],
          poi: [cx, cy, zStep]
        });
        var cam = findLayerByIdOrName(c, camRes && camRes.layer, "Tunnel 3D Camera");
        if (cam) {
          cam.transform.position.setValueAtTime(t0, [cx, cy, -Math.round(c.width * 1.18)]);
          cam.transform.position.setValueAtTime(t0 + speedDur(2.2), [cx, cy, -Math.round(c.width * Math.max(0.45, 1.18 - pushF))]);
          easeAll(cam.transform.position, 68, 68);
        }
        return "Created 3D " + cnt + "-Frame Clone Tunnel.";
      }
    },
    {
      id: "tpl_clone_freeze_trail",
      name: "Freeze-Step Echo Clone Trail",
      category: "Templates",
      kind: "freeze",
      role: "Template (Clone Effects)",
      colors: [C.pink, C.amber],
      desc: "Diagonal action Freeze-Step echo trail stacking 2–6 cascading tinted duplicates + kinetic headline lockup.",
      guide: {
        summary: "Viral dance, basketball, and skate edit motif slicing frozen action frames across diagonal trajectory lines.",
        layersInfo: "Dark Stage + 2 to 6 Diagonal Staggered Clones (opacity ramp + accent tint + 12fps) + Front Action Card + Title.",
        howToUse: "Dial Step Clones (2-6), X/Y Step Offset %, Echo Color, Headline & Pop Speed.",
        proTip: "Key-frame CTI onto a mid-air jump and swap Photo Slot with your action clip!"
      },
      schema: [
        fText("headline", "Action Stamp Title", "RUN IT BACK"),
        fNum("cloneCount", "Step Clones Count", 4, 2, 6, 1, "Clones & Motion"),
        fNum("stepX", "Horizontal Step %", 9, 2, 22, 1, "Clones & Motion"),
        fNum("stepY", "Vertical Step %", 4, -15, 15, 1, "Clones & Motion"),
        fColor("accentColor", "Trailing Echo Color", "#EC4899"),
        fColor("textColor", "Title Fill Color", "#F8FAFC"),
        fNum("animSpeed", "Echo Pop Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Clone Drop Shadows", true),
        fMedia("mediaPath", "Action Photo / Clip")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.48;
        var cnt = Math.round(vNum("cloneCount", 4, 2, 6));
        var dx = u * (vNum("stepX", 9, 2, 22) / 100.0);
        var dy = u * (vNum("stepY", 4, -15, 15) / 100.0);
        var echoCol = vColRgba("accentColor", "#EC4899");

        c.layers.addSolid([0.05, 0.04, 0.08], "Action Echo Matte", c.width, c.height, 1, c.duration);
        var fPath = resolveMediaSlot("mediaPath", "04_street_portrait.jpg");
        var fw = Math.round(u * 0.48);
        var fh = Math.round(u * 0.62);

        for (var i = cnt - 1; i >= 0; i--) {
          var ph = importMediaToComp(c, fPath, false);
          if (!ph) continue;
          ph.name = "Freeze Step " + (i + 1);
          fitBox(ph, fw, fh);
          var dl = speedDur(i * 0.09);
          var startX = cx - dx * (cnt * 0.5);
          var startY = cy - dy * (cnt * 0.5);
          ph.transform.position.setValueAtTime(t0 + dl, [startX, startY]);
          ph.transform.position.setValueAtTime(t0 + dl + speedDur(0.32), [startX + i * dx, startY + i * dy]);
          easeAll(ph.transform.position, 88, 76);
          ph.transform.opacity.setValue(Math.max(28, 100 - i * 16));
          maybeDropShadow(ph, true);
          if (i > 0) {
            try {
              var tnt = ph.effect.addProperty("ec.color.tint");
              tnt.property(2).setValue(echoCol);
              tnt.property(3).setValue(Math.min(85, 25 + i * 16));
            } catch (ignore) {}
          }
        }

        addTextLayer(c, { text: vStr("headline", "RUN IT BACK"), name: "Freeze Action Title", position: [cx, Math.round(c.height * 0.85)], size: Math.max(12, Math.round(u * 0.078)), fill: vColHex("textColor", "#F8FAFC"), justify: "center" });

        return "Created " + cnt + "-Step Freeze-Echo Clone Trail.";
      }
    },
    {
      id: "tpl_clone_kaleido_wall",
      name: "Warhol 3x3 Pop-Art Clone Wall",
      category: "Templates",
      kind: "mosaic",
      role: "Template (Clone Effects)",
      colors: [C.pink, C.amber],
      desc: "Staggered 3x3 grid of 9 multi-colored halftone/pop-art clones popping cleanly into beat formation.",
      guide: {
        summary: "Generates an iconic 9-panel Andy Warhol / music-reel pop grid where each clone flashes a distinct accent palette.",
        layersInfo: "Dark Matte + 9 Masked Grid Clones tinted across 3 accent colors with staggered pop-in curves.",
        howToUse: "Customize Accent Palette A/B/C, Halftone Pop Mix %, Grid Gap px, Animation Speed, and Photo/Video Slot.",
        proTip: "Works amazingly on short 2-second beat drops with contrasting portrait or shoe closeups!"
      },
      schema: [
        fColor("colA", "Pop Palette A", "#F43F5E"),
        fColor("colB", "Pop Palette B", "#38BDF8"),
        fColor("colC", "Pop Palette C", "#FACC15"),
        fNum("gapPx", "Grid Border Gap px", 10, 2, 30, 2, "Layout & Motion"),
        fNum("tintStrength", "Color Tint Pop %", 64, 0, 100, 2, "Colors"),
        fNum("animSpeed", "Grid Pop Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Tile Drop Shadows", true),
        fMedia("mediaPath", "Portrait / Hero Media")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var gap = Math.max(4, Math.round(vNum("gapPx", 10, 2, 30) * (u / 450.0)));
        var tileW = Math.round((c.width - gap * 4) / 3.0);
        var tileH = Math.round((c.height - gap * 4) / 3.0);
        var pal = [vColRgba("colA", "#F43F5E"), vColRgba("colB", "#38BDF8"), vColRgba("colC", "#FACC15")];
        var tAmt = vNum("tintStrength", 64, 0, 100);
        var mPath = resolveMediaSlot("mediaPath", "04_street_portrait.jpg");

        c.layers.addSolid([0.04, 0.04, 0.06], "Warhol Matte BG", c.width, c.height, 1, c.duration);

        for (var row = 0; row < 3; row++) {
          for (var col = 0; col < 3; col++) {
            var idx = row * 3 + col;
            var tile = importMediaToComp(c, mPath, false);
            if (!tile) continue;
            tile.name = "Pop Clone " + (idx + 1);
            fitBox(tile, tileW, tileH);
            var px = gap + tileW * 0.5 + col * (tileW + gap);
            var py = gap + tileH * 0.5 + row * (tileH + gap);
            tile.transform.position.setValue([px, py]);
            var dl = speedDur(idx * 0.045);
            var targetSc = tile.transform.scale.value;
            tile.transform.scale.setValueAtTime(t0 + dl, [0, 0]);
            tile.transform.scale.setValueAtTime(t0 + dl + speedDur(0.24), [targetSc[0] * 1.06, targetSc[1] * 1.06]);
            tile.transform.scale.setValueAtTime(t0 + dl + speedDur(0.36), [targetSc[0], targetSc[1]]);
            easeAll(tile.transform.scale, 86, 76);
            maybeDropShadow(tile, true);
            if (idx !== 4 && tAmt > 1) {
              try {
                var tnt = tile.effect.addProperty("ec.color.tint");
                tnt.property(2).setValue(pal[idx % 3]);
                tnt.property(3).setValue(tAmt);
              } catch (ignore) {}
            }
          }
        }
        return "Created Warhol 3x3 Pop-Art Clone Wall.";
      }
    },
    {
      id: "tpl_clone_orbital_ring",
      name: "Orbiting Carousel Clone Showcase",
      category: "Templates",
      kind: "clones",
      role: "Template (Clone Effects)",
      colors: [[0.66, 0.34, 0.96, 1], C.accent],
      desc: "Central hero title surrounded by 3–6 orbiting framed clones circling smoothly on trigonometric time expressions.",
      guide: {
        summary: "High-retention product showcase & portfolio carousel sending miniature cloned cards orbiting around a glowing center badge.",
        layersInfo: "Dimmed Scene + Glowing Orbital Guide Ring + Center Hero Badge + 3 to 6 Continuous Orbiting Clone Cards.",
        howToUse: "Edit Center Title, Dial Clone Count (3-6), Orbit Radius %, Orbit Speed rad/s, Ring Accent color & Slot Media.",
        proTip: "Key-frame Orbit Speed up temporarily during a transition to whip the entire carousel cleanly off screen!"
      },
      schema: [
        fText("headline", "Center Hero Title", "COLLECTION"),
        fNum("cloneCount", "Orbiting Clones Count", 4, 3, 6, 1, "Clones & Motion"),
        fNum("orbitRadius", "Orbit Radius %", 31, 16, 44, 1, "Clones & Motion"),
        fNum("orbitSpeed", "Orbit Speed rad/s", 1.2, -4.0, 4.0, 0.2, "Clones & Motion"),
        fColor("accentColor", "Ring & Highlight Color", "#A855F7"),
        fColor("textColor", "Title Ink Color", "#F8FAFC"),
        fNum("bgBlur", "Backdrop Blur px", 14, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 48, 0, 88, 2, "Effects & Polish"),
        fBool("enableGlow", "Orbit Ring Glow", true),
        fMedia("mediaPath", "Cloning Card Photo / Clip"),
        fMedia("mediaPath2", "Backdrop Scene")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var cnt = Math.round(vNum("cloneCount", 4, 3, 6));
        var orbR = Math.round(u * (vNum("orbitRadius", 31, 16, 44) / 100.0));
        var spd = vNum("orbitSpeed", 1.2, -4.0, 4.0);
        var ringHex = vColHex("accentColor", "#A855F7");

        var bg = importMediaToComp(c, resolveMediaSlot("mediaPath2", "07_tokyo_dusk.jpg"), true);
        if (bg) {
          fitCover(c, bg, 20);
          applyOpticsBlurDark(c, bg, 14, 48);
        } else {
          c.layers.addSolid([0.05, 0.04, 0.10], "Orbital Matte", c.width, c.height, 1, c.duration);
        }

        var guideRing = addShapeLayer(c, { kind: "ellipse", name: "Orbital Track Ring", size: [orbR * 2, Math.round(orbR * 1.44)], fill: false, stroke: ringHex, strokeWidth: 2, position: [cx, cy] });
        guideRing.transform.opacity.setValue(55);
        maybeOuterGlow(guideRing, true);

        var cardW = Math.round(u * 0.24);
        var cardH = Math.round(u * 0.30);
        var cPath = resolveMediaSlot("mediaPath", "02_leica_camera.jpg");
        for (var i = 0; i < cnt; i++) {
          var ph = importMediaToComp(c, cPath, false);
          if (!ph) continue;
          ph.name = "Orbit Clone " + (i + 1);
          fitBox(ph, cardW, cardH);
          var phase = ((i / cnt) * Math.PI * 2).toFixed(4);
          ph.transform.position.expression = "var a = time * (" + spd.toFixed(2) + ") + " + phase + "; [" + cx + " + Math.cos(a) * " + orbR + ", " + cy + " + Math.sin(a) * " + Math.round(orbR * 0.72) + "];";
          maybeDropShadow(ph, true);
        }

        var badge = addShapeLayer(c, { kind: "rounded", name: "Carousel Center Pill", size: [Math.round(u * 0.44), Math.round(u * 0.14)], fill: "#0F172A", stroke: ringHex, strokeWidth: 2, position: [cx, cy] });
        maybeDropShadow(badge, true);
        maybeOuterGlow(badge, true);

        addTextLayer(c, { text: vStr("headline", "COLLECTION"), name: "Carousel Center Title", position: [cx, cy + Math.round(u * 0.022)], size: Math.max(10, Math.round(u * 0.052)), fill: vColHex("textColor", "#F8FAFC"), justify: "center" });

        return "Created " + cnt + "-Clone Orbiting Carousel Showcase.";
      }
    },
    {
      id: "tpl_saas_pricing",
      name: "SaaS 2-Tier Pricing Comparison Card",
      category: "Templates",
      kind: "box",
      role: "Template (SaaS UI)",
      colors: [[0.39, 0.40, 0.95, 1], [0.06, 0.09, 0.16, 1]],
      desc: "Side-by-side Starter vs Pro Studio pricing tiers with glowing 'MOST POPULAR' pill, bullet lines & spring UI pop.",
      guide: {
        summary: "Modern SaaS commercial pricing comparison built cleanly for vertical Reels, YouTube ads, and product launch promos.",
        layersInfo: "Dark blurred plate + Starter Tier card + Accented Pro Studio card with badge pill & animated 0-anchor Null rig entrance.",
        howToUse: "Customize both tier titles, prices, badge copy, Accent/Card/Ink colors, UI Scale % & backdrop photo.",
        proTip: "Animate CTI 0.3s in before placing an animated CTA Click Button right over the Pro card!"
      },
      schema: [
        fText("leftTitle", "Left Tier Title", "STARTER"),
        fText("leftPrice", "Left Price", "$19/mo"),
        fText("rightTitle", "Right Pro Title", "PRO STUDIO"),
        fText("rightPrice", "Right Pro Price", "$49/mo"),
        fText("badgeText", "Pro Badge Text", "POPULAR"),
        fColor("accentColor", "Pro Highlight Color", "#6366F1"),
        fColor("cardColor", "Card Fill Color", "#0F172A"),
        fColor("textColor", "Typography Color", "#F8FAFC"),
        fNum("cardScale", "UI Scale %", 100, 60, 160, 5, "Layout & Motion"),
        fNum("animSpeed", "Pop Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Card Shadows", true),
        fBool("enableGlow", "Pro Card Glow", true),
        fMedia("mediaPath", "Backdrop Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var acc = vColHex("accentColor", "#6366F1");
        var cardBg = vColHex("cardColor", "#0F172A");
        var ink = vColHex("textColor", "#F8FAFC");
        var scF = cardScaleFactor();

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 68 });

        var cw = Math.round(u * 0.41 * scF);
        var ch = Math.round(u * 0.56 * scF);
        var gap = Math.round(u * 0.04 * scF);
        var lx = -Math.round(cw * 0.5 + gap * 0.5);
        var rx = Math.round(cw * 0.5 + gap * 0.5);

        var leftRig = addNullRig(c, cx + lx, cy, "Starter Card Rig");
        var cL = addShapeLayer(c, { kind: "rounded", name: "Starter Tier Card", size: [cw, Math.round(ch * 0.90)], fill: cardBg, stroke: "#334155", strokeWidth: 2 });
        cL.parent = leftRig;
        cL.transform.position.setValue([0, 0]);
        maybeDropShadow(cL, true);

        var fsT = Math.max(9, Math.round(cw * 0.11));
        var fsP = Math.max(12, Math.round(cw * 0.21));
        var tL1 = addTextLayer(c, { text: vStr("leftTitle", "STARTER"), name: "Starter Name", size: fsT, fill: "#94A3B8", justify: "center" });
        tL1.parent = leftRig; tL1.transform.position.setValue([0, -Math.round(ch * 0.24)]);
        var tL2 = addTextLayer(c, { text: vStr("leftPrice", "$19/mo"), name: "Starter Price", size: fsP, fill: ink, justify: "center" });
        tL2.parent = leftRig; tL2.transform.position.setValue([0, -Math.round(ch * 0.03)]);
        var barL1 = addShapeLayer(c, { kind: "rounded", name: "Starter Line 1", size: [Math.round(cw * 0.72), Math.max(4, Math.round(u * 0.015))], fill: "#334155" });
        barL1.parent = leftRig; barL1.transform.position.setValue([0, Math.round(ch * 0.14)]);
        var barL2 = addShapeLayer(c, { kind: "rounded", name: "Starter Line 2", size: [Math.round(cw * 0.56), Math.max(4, Math.round(u * 0.015))], fill: "#1E293B" });
        barL2.parent = leftRig; barL2.transform.position.setValue([0, Math.round(ch * 0.24)]);

        leftRig.transform.position.setValueAtTime(t0, [cx + lx, cy + Math.round(u * 0.10)]);
        leftRig.transform.position.setValueAtTime(t0 + speedDur(0.45), [cx + lx, cy]);
        easeAll(leftRig.transform.position, 86, 78);

        var rightRig = addNullRig(c, cx + rx, cy, "Pro Card Rig");
        var cR = addShapeLayer(c, { kind: "rounded", name: "Pro Tier Card", size: [cw, ch], fill: cardBg, stroke: acc, strokeWidth: Math.max(2, Math.round(u * 0.010)) });
        cR.parent = rightRig;
        cR.transform.position.setValue([0, 0]);
        maybeDropShadow(cR, true);
        maybeOuterGlow(cR, true);

        var pillW = Math.round(cw * 0.72);
        var pillH = Math.max(12, Math.round(cw * 0.17));
        var pill = addShapeLayer(c, { kind: "rounded", name: "Pro Badge Pill", size: [pillW, pillH], fill: acc });
        pill.parent = rightRig; pill.transform.position.setValue([0, -Math.round(ch * 0.44)]);
        var pTxt = addTextLayer(c, { text: vStr("badgeText", "POPULAR"), name: "Pro Badge Label", size: Math.max(8, Math.round(pillH * 0.55)), fill: "#FFFFFF", justify: "center" });
        pTxt.parent = rightRig; pTxt.transform.position.setValue([0, -Math.round(ch * 0.44) + Math.round(pillH * 0.18)]);

        var tR1 = addTextLayer(c, { text: vStr("rightTitle", "PRO STUDIO"), name: "Pro Name", size: fsT, fill: acc, justify: "center" });
        tR1.parent = rightRig; tR1.transform.position.setValue([0, -Math.round(ch * 0.22)]);
        var tR2 = addTextLayer(c, { text: vStr("rightPrice", "$49/mo"), name: "Pro Price", size: Math.round(fsP * 1.12), fill: ink, justify: "center" });
        tR2.parent = rightRig; tR2.transform.position.setValue([0, -Math.round(ch * 0.01)]);
        var barR1 = addShapeLayer(c, { kind: "rounded", name: "Pro Line 1", size: [Math.round(cw * 0.76), Math.max(4, Math.round(u * 0.016))], fill: acc });
        barR1.parent = rightRig; barR1.transform.position.setValue([0, Math.round(ch * 0.16)]);
        var barR2 = addShapeLayer(c, { kind: "rounded", name: "Pro Line 2", size: [Math.round(cw * 0.62), Math.max(4, Math.round(u * 0.016))], fill: "#38BDF8" });
        barR2.parent = rightRig; barR2.transform.position.setValue([0, Math.round(ch * 0.26)]);

        var dtR = t0 + speedDur(0.10);
        rightRig.transform.position.setValueAtTime(t0, [cx + rx, cy + Math.round(u * 0.12)]);
        rightRig.transform.position.setValueAtTime(dtR + speedDur(0.45), [cx + rx, cy - Math.round(u * 0.018)]);
        easeAll(rightRig.transform.position, 88, 78);
        rightRig.transform.scale.setValueAtTime(t0, [85, 85]);
        rightRig.transform.scale.setValueAtTime(dtR + speedDur(0.32), [106, 106]);
        rightRig.transform.scale.setValueAtTime(dtR + speedDur(0.50), [100, 100]);
        easeAll(rightRig.transform.scale, 86, 76);

        return "Created SaaS 2-Tier Pricing Comparison Card.";
      }
    },
    {
      id: "tpl_saas_button_click",
      name: "UI CTA Button Click & Ripple Pop",
      category: "Templates",
      kind: "box",
      role: "Template (SaaS UI)",
      colors: [C.accent, C.mint],
      desc: "Interactive SaaS Call-To-Action button pressed live by an animated vector cursor arrow, triggering squash bounce & glowing ripple ring.",
      guide: {
        summary: "Adds tactile interactive UI clicks ideal for SaaS explainers, app demos, tutorials, and sponsor callouts.",
        layersInfo: "Backdrop plate + Center CTA Pill Button + Supporting Subline + Glowing Click Ripple Ring + Vector Cursor Arrow.",
        howToUse: "Set Button Copy, Subline text, Button Fill/Accent Ripple/Text colors, UI Scale %, and Click Tempo.",
        proTip: "Sync clicks onto crisp mouse-click SFX right around 0.35s after layer start!"
      },
      schema: [
        fText("headline", "Button Copy", "START FREE TRIAL"),
        fText("subline", "Helper Subline", "No credit card required"),
        fColor("btnColor", "Button Fill Color", "#3B82F6"),
        fColor("accentColor", "Ripple Glow Accent", "#22D3EE"),
        fColor("textColor", "Button Text Color", "#FFFFFF"),
        fNum("cardScale", "Button Scale %", 105, 55, 175, 5, "Layout & Motion"),
        fNum("animSpeed", "Click Tempo x", 1.1, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true),
        fBool("enableGlow", "Click Halo Glow", true),
        fMedia("mediaPath", "Backdrop Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.50;
        var btnCol = vColHex("btnColor", "#3B82F6");
        var accCol = vColHex("accentColor", "#22D3EE");
        var txtCol = vColHex("textColor", "#FFFFFF");
        var scF = cardScaleFactor();

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 22, defDark: 65 });

        var rig = addNullRig(c, cx, cy, "CTA Button Rig");
        var bw = Math.round(u * 0.68 * scF);
        var bh = Math.round(u * 0.17 * scF);

        var ripple = addShapeLayer(c, { kind: "rounded", name: "Click Ripple Halo", size: [bw, bh], fill: false, stroke: accCol, strokeWidth: Math.max(2, Math.round(u * 0.010)) });
        ripple.parent = rig; ripple.transform.position.setValue([0, 0]);
        var tClick = t0 + speedDur(0.35);
        ripple.transform.scale.setValueAtTime(t0, [90, 90]);
        ripple.transform.scale.setValueAtTime(tClick, [100, 100]);
        ripple.transform.scale.setValueAtTime(tClick + speedDur(0.45), [132, 175]);
        easeAll(ripple.transform.scale, 85, 75);
        ripple.transform.opacity.setValueAtTime(t0, 0);
        ripple.transform.opacity.setValueAtTime(tClick, 92);
        ripple.transform.opacity.setValueAtTime(tClick + speedDur(0.45), 0);
        maybeOuterGlow(ripple, true);

        var btn = addShapeLayer(c, { kind: "rounded", name: "UI CTA Pill", size: [bw, bh], fill: btnCol, stroke: accCol, strokeWidth: 2 });
        btn.parent = rig; btn.transform.position.setValue([0, 0]);
        maybeDropShadow(btn, true);

        var lbl = addTextLayer(c, { text: vStr("headline", "START FREE TRIAL"), name: "CTA Label", size: Math.max(10, Math.round(bh * 0.38)), fill: txtCol, justify: "center" });
        lbl.parent = rig; lbl.transform.position.setValue([0, Math.round(bh * 0.13)]);

        rig.transform.scale.setValueAtTime(t0, [85, 85]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.22), [100, 100]);
        rig.transform.scale.setValueAtTime(tClick, [91, 91]);
        rig.transform.scale.setValueAtTime(tClick + speedDur(0.14), [106, 106]);
        rig.transform.scale.setValueAtTime(tClick + speedDur(0.28), [100, 100]);
        easeAll(rig.transform.scale, 86, 78);

        var subTxt = vStr("subline", "No credit card required");
        if (subTxt) {
          addTextLayer(c, { text: subTxt, name: "CTA Helper Subline", position: [cx, cy + Math.round(bh * 0.88)], size: Math.max(9, Math.round(u * 0.036 * scF)), fill: "#CBD5E1", justify: "center" });
        }

        var cSz = Math.max(12, Math.round(u * 0.075 * scF));
        var curRes = app.run("shape.newPath", {
          space: "comp",
          vertices: [[cx, cy], [cx, cy + cSz], [cx + Math.round(cSz * 0.34), cy + Math.round(cSz * 0.72)], [cx + Math.round(cSz * 0.72), cy + Math.round(cSz * 0.56)]],
          closed: true,
          fill: "#FFFFFF",
          stroke: "#09090B",
          strokeWidth: 2,
          name: "UI Pointer Cursor"
        });
        var curL = curRes && curRes.layer ? findLayerByIdOrName(c, curRes.layer) : null;
        if (curL) {
          var endX = cx + Math.round(bw * 0.24);
          var endY = cy + Math.round(bh * 0.16);
          curL.transform.position.setValueAtTime(t0, [cx + Math.round(bw * 0.52), cy + Math.round(bh * 1.4)]);
          curL.transform.position.setValueAtTime(tClick, [endX, endY]);
          easeAll(curL.transform.position, 88, 76);
          curL.transform.scale.setValueAtTime(tClick - speedDur(0.06), [100, 100]);
          curL.transform.scale.setValueAtTime(tClick, [82, 82]);
          curL.transform.scale.setValueAtTime(tClick + speedDur(0.12), [100, 100]);
          maybeDropShadow(curL, true);
        }
        return "Created UI CTA Button Click & Ripple Pop.";
      }
    },
    {
      id: "tpl_saas_toggle_switch",
      name: "Interactive UI Toggle Switch Slide",
      category: "Templates",
      kind: "box",
      role: "Template (SaaS UI)",
      colors: [C.mint, [0.06, 0.09, 0.15, 1]],
      desc: "Clean frosted setting panel with sliding circular switch knob flipping from OFF to glowing green ENABLED badge.",
      guide: {
        summary: "Sleek software UI explainer card illustrating turning on a feature, AI option, or privacy toggle.",
        layersInfo: "Dark blurred plate + Setting Card container + Track Pill + Sliding Switch Knob + Dynamic Status Pill Badge.",
        howToUse: "Edit Setting Name, Active Pill Text, Track Off & Active Green colors, Card color, UI Scale %, and Flip Speed.",
        proTip: "Stack with Pro Commercial Screen Polish to turn plain tutorials into high-agency app commercials."
      },
      schema: [
        fText("headline", "Setting Label", "AUTO ENHANCE 4K"),
        fText("stateOnText", "Active Pill Copy", "ENABLED"),
        fColor("trackOffColor", "Off Track Color", "#334155"),
        fColor("accentColor", "Active Track Color", "#10B981"),
        fColor("cardColor", "Panel Fill Color", "#0B1220"),
        fColor("textColor", "Text Color", "#F8FAFC"),
        fNum("cardScale", "Card Scale %", 105, 55, 170, 5, "Layout & Motion"),
        fNum("animSpeed", "Toggle Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true),
        fMedia("mediaPath", "Backdrop Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var acc = vColHex("accentColor", "#10B981");
        var offCol = vColHex("trackOffColor", "#334155");
        var cardBg = vColHex("cardColor", "#0B1220");
        var ink = vColHex("textColor", "#F8FAFC");

        ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 22, defDark: 66 });

        var rig = addNullRig(c, cx, cy, "Toggle Switch Rig");
        var cardW = Math.round(u * 0.80 * scF);
        var cardH = Math.round(u * 0.24 * scF);
        var card = addShapeLayer(c, { kind: "rounded", name: "Setting Card Shell", size: [cardW, cardH], fill: cardBg, stroke: "#1E293B", strokeWidth: 2 });
        card.parent = rig; card.transform.position.setValue([0, 0]);
        maybeDropShadow(card, true);

        var tW = Math.round(u * 0.18 * scF);
        var tH = Math.round(u * 0.095 * scF);
        var trackX = Math.round(cardW * 0.32);

        var trOff = addShapeLayer(c, { kind: "rounded", name: "Switch Track Off", size: [tW, tH], fill: offCol });
        trOff.parent = rig; trOff.transform.position.setValue([trackX, 0]);

        var trOn = addShapeLayer(c, { kind: "rounded", name: "Switch Track Active", size: [tW, tH], fill: acc });
        trOn.parent = rig; trOn.transform.position.setValue([trackX, 0]);
        var tFlip = t0 + speedDur(0.24);
        var tDone = tFlip + speedDur(0.24);
        trOn.transform.opacity.setValueAtTime(t0, 0);
        trOn.transform.opacity.setValueAtTime(tFlip, 0);
        trOn.transform.opacity.setValueAtTime(tDone, 100);
        maybeOuterGlow(trOn, true);

        var kSz = Math.round(tH * 0.76);
        var kTravel = Math.round((tW - tH) * 0.5);
        var knob = addShapeLayer(c, { kind: "ellipse", name: "Switch Knob", size: [kSz, kSz], fill: "#FFFFFF" });
        knob.parent = rig;
        knob.transform.position.setValueAtTime(t0, [trackX - kTravel, 0]);
        knob.transform.position.setValueAtTime(tFlip, [trackX - kTravel, 0]);
        knob.transform.position.setValueAtTime(tDone, [trackX + kTravel, 0]);
        easeAll(knob.transform.position, 88, 76);
        maybeDropShadow(knob, true);

        var lbl = addTextLayer(c, { text: vStr("headline", "AUTO ENHANCE 4K"), name: "Setting Name", size: Math.max(10, Math.round(u * 0.046 * scF)), fill: ink, justify: "left" });
        lbl.parent = rig; lbl.transform.position.setValue([-Math.round(cardW * 0.42), -Math.round(cardH * 0.02)]);

        var stBadge = addTextLayer(c, { text: vStr("stateOnText", "ENABLED"), name: "Active Status Copy", size: Math.max(8, Math.round(u * 0.032 * scF)), fill: acc, justify: "left" });
        stBadge.parent = rig; stBadge.transform.position.setValue([-Math.round(cardW * 0.42), Math.round(cardH * 0.25)]);
        stBadge.transform.opacity.setValueAtTime(t0, 0);
        stBadge.transform.opacity.setValueAtTime(tFlip, 0);
        stBadge.transform.opacity.setValueAtTime(tDone, 100);

        rig.transform.scale.setValueAtTime(t0, [86, 86]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.24), [100, 100]);
        easeAll(rig.transform.scale, 86, 78);

        return "Created Interactive UI Toggle Switch Slide.";
      }
    },
    {
      id: "tpl_saas_dashboard",
      name: "SaaS Analytics Metric Widget",
      category: "Templates",
      kind: "box",
      role: "Template (SaaS UI)",
      colors: [C.mint, C.accent],
      desc: "Dark frosted KPI dashboard card featuring bold revenue metric, growth badge pill & 5 staggered growing chart bars.",
      guide: {
        summary: "Builds an animated data-visualization dashboard card used in creator economy case studies & SaaS promos.",
        layersInfo: "Dimmed Backdrop + Dashboard Panel + Metric Header/Big Figure/Growth Pill + 5 Bottom-Anchored Rising Chart Bars.",
        howToUse: "Customize KPI Label, Big Metric Value, Growth Pill copy, Accent/Bar/Panel colors, Card Scale %, and Growth Speed.",
        proTip: "Great paired behind voiceovers discussing analytics breakthroughs, subscriber spikes, or MRR milestones!"
      },
      schema: [
        fText("headline", "KPI Header", "MONTHLY REVENUE"),
        fText("metricText", "Big Figure", "$142.8K"),
        fText("growthText", "Growth Pill", "+38.4%"),
        fColor("accentColor", "Growth Accent Color", "#10B981"),
        fColor("barColor", "Chart Bar Color", "#38BDF8"),
        fColor("cardColor", "Panel Fill Color", "#090D16"),
        fColor("textColor", "Text Ink Color", "#F8FAFC"),
        fNum("cardScale", "Widget Scale %", 100, 60, 160, 5, "Layout & Motion"),
        fNum("animSpeed", "Chart Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true),
        fMedia("mediaPath", "Backdrop Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var acc = vColHex("accentColor", "#10B981");
        var bCol = vColHex("barColor", "#38BDF8");
        var cBg = vColHex("cardColor", "#090D16");
        var ink = vColHex("textColor", "#F8FAFC");

        ensurePlateMedia(c, "05_vintage_car.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 72 });

        var rig = addNullRig(c, cx, cy, "SaaS Dashboard Rig");
        var w = Math.round(u * 0.78 * scF);
        var h = Math.round(u * 0.56 * scF);

        var shell = addShapeLayer(c, { kind: "rounded", name: "KPI Panel Shell", size: [w, h], fill: cBg, stroke: "#1E293B", strokeWidth: 2 });
        shell.parent = rig; shell.transform.position.setValue([0, 0]);
        maybeDropShadow(shell, true);

        var tHead = addTextLayer(c, { text: vStr("headline", "MONTHLY REVENUE"), name: "KPI Label", size: Math.max(9, Math.round(u * 0.036 * scF)), fill: "#94A3B8", justify: "left" });
        tHead.parent = rig; tHead.transform.position.setValue([-Math.round(w * 0.40), -Math.round(h * 0.30)]);

        var tVal = addTextLayer(c, { text: vStr("metricText", "$142.8K"), name: "KPI Big Figure", size: Math.max(14, Math.round(u * 0.088 * scF)), fill: ink, justify: "left" });
        tVal.parent = rig; tVal.transform.position.setValue([-Math.round(w * 0.40), -Math.round(h * 0.06)]);

        var pW = Math.round(w * 0.25);
        var pH = Math.round(h * 0.14);
        var pill = addShapeLayer(c, { kind: "rounded", name: "Growth Badge Pill", size: [pW, pH], fill: "#064E3B", stroke: acc, strokeWidth: 1.5 });
        pill.parent = rig; pill.transform.position.setValue([Math.round(w * 0.27), -Math.round(h * 0.22)]);

        var gTxt = addTextLayer(c, { text: vStr("growthText", "+38.4%"), name: "Growth Pill Text", size: Math.max(8, Math.round(pH * 0.54)), fill: acc, justify: "center" });
        gTxt.parent = rig; gTxt.transform.position.setValue([Math.round(w * 0.27), -Math.round(h * 0.22) + Math.round(pH * 0.18)]);

        var heights = [0.22, 0.34, 0.29, 0.48, 0.64];
        var barW = Math.round(w * 0.11);
        var baseY = Math.round(h * 0.38);
        var startX = -Math.round(w * 0.34);
        var stepX = Math.round(w * 0.17);

        for (var i = 0; i < heights.length; i++) {
          var maxBarH = Math.round(h * 0.48 * heights[i] / 0.64);
          var barCol = (i === heights.length - 1) ? acc : bCol;
          var bar = addShapeLayer(c, { kind: "rounded", name: "Spark Bar " + (i + 1), size: [barW, maxBarH], fill: barCol });
          bar.parent = rig;
          bar.transform.anchorPoint.setValue([0, maxBarH * 0.5]);
          bar.transform.position.setValue([startX + i * stepX, baseY]);
          var bt0 = t0 + speedDur(0.08 + i * 0.07);
          bar.transform.scale.setValueAtTime(t0, [100, 0]);
          bar.transform.scale.setValueAtTime(bt0, [100, 0]);
          bar.transform.scale.setValueAtTime(bt0 + speedDur(0.32), [100, 100]);
          easeAll(bar.transform.scale, 86, 76);
        }

        rig.transform.scale.setValueAtTime(t0, [86, 86]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.28), [100, 100]);
        easeAll(rig.transform.scale, 86, 78);

        return "Created SaaS Analytics Metric Widget.";
      }
    },
    {
      id: "tpl_text_match_cut",
      name: "Match-Cut Paper Highlight Stack (Nupro)",
      category: "Templates",
      kind: "paper",
      role: "Template (Match Cut)",
      colors: [C.amber, [0.95, 0.92, 0.85, 1]],
      desc: "Documentary paper highlight montage locking 3 alternating tilted print cards & bold marker highlight bars on rhythm.",
      guide: {
        summary: "Builds rapid-fire Vox / Iman / Ali Abdaal paper cutout frames centering key headline words in a tight rhythm.",
        layersInfo: "Tactile ecfx.paper-collage background texture + Highlighted Marker Banner + 3 Tilted Match-Cut Keyword Cards + Header.",
        howToUse: "Pick Print Palette (Newsprint Light, Obsidian Dark, Angled 3D), enter Headline & 3 Keywords, Accent/Paper/Ink colors.",
        proTip: "Trim the alternating Word Card in/out points to match spoken words on your timeline for hyper-engaging shorts!"
      },
      schema: [
        fSel("styleMode", "Print Palette", "Newsprint Light", ["Newsprint Light", "Obsidian Dark", "Angled 3D Montage"], "Effects & Polish"),
        fText("headline", "Top Headline", "EVERY SECOND COUNTS"),
        fText("word1", "Keyword Card 1", "FOCUS"),
        fText("word2", "Keyword Card 2", "CLARITY"),
        fText("word3", "Keyword Card 3", "MOMENTUM"),
        fColor("accentColor", "Highlighter Bar Color", "#FACC15"),
        fColor("paperColor", "Newsprint Base Color", "#F4EFE6"),
        fColor("inkColor", "Print Ink Color", "#111827"),
        fNum("animSpeed", "Cut Tempo x", 1.1, 0.4, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Optional Underlying B-Roll")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var mode = vSelIndex("styleMode", ["Newsprint Light", "Obsidian Dark", "Angled 3D Montage"], 0);
        var isDark = (mode === 1);
        var accHex = vColHex("accentColor", "#FACC15");
        var papHex = isDark ? "#111827" : vColHex("paperColor", "#F4EFE6");
        var inkHex = isDark ? "#F8FAFC" : vColHex("inkColor", "#111827");

        var bg = c.layers.addSolid(hexToRgb01(papHex), "Print Match Background", c.width, c.height, 1, c.duration);
        safeAddEffect(bg, "ecfx.paper-collage", { 1: isDark ? 3 : 2, 2: 52, 3: 18, 4: isDark ? 65 : 22, 6: 85 });

        var customBg = vStr("mediaPath", "");
        if (customBg) {
          var ml = importMediaToComp(c, customBg, true);
          if (ml) {
            fitCover(c, ml, 10);
            try { ml.effect.addProperty("ec.blur.gaussian").property(1).setValue(18); } catch (ignore) {}
            bg.transform.opacity.setValue(84);
          }
        }

        addTextLayer(c, { text: vStr("headline", "EVERY SECOND COUNTS"), name: "Match-Cut Header", position: [cx, cy - Math.round(u * 0.28)], size: Math.max(10, Math.round(u * 0.052)), fill: inkHex, justify: "center" });

        var words = [
          { w: vStr("word1", "FOCUS"), y: -Math.round(u * 0.11), rot: -3.5, delay: 0 },
          { w: vStr("word2", "CLARITY"), y: Math.round(u * 0.06), rot: 2.8, delay: 0.16 },
          { w: vStr("word3", "MOMENTUM"), y: Math.round(u * 0.23), rot: -2.2, delay: 0.32 }
        ];
        var cw = Math.round(u * 0.68);
        var ch = Math.round(u * 0.13);

        for (var i = 0; i < words.length; i++) {
          var wd = words[i];
          var rig = addNullRig(c, cx, cy + wd.y, "Match Card Rig " + (i + 1));
          if (mode === 2) rig.threeDLayer = true;
          var fillCard = (i === 1) ? accHex : (isDark ? "#1E293B" : "#FFFFFF");
          var textFill = (i === 1) ? "#09090B" : inkHex;
          var card = addShapeLayer(c, { kind: "rect", name: "Print Strip " + (i + 1), size: [cw, ch], fill: fillCard, stroke: inkHex, strokeWidth: 2 });
          card.parent = rig; card.transform.position.setValue([0, 0]);
          if (mode === 2) card.threeDLayer = true;
          maybeDropShadow(card, true);

          var tL = addTextLayer(c, { text: wd.w, name: "Match Word " + (i + 1), size: Math.max(11, Math.round(u * 0.062)), fill: textFill, justify: "center" });
          tL.parent = rig; tL.transform.position.setValue([0, Math.round(u * 0.022)]);
          if (mode === 2) tL.threeDLayer = true;

          rig.transform.rotation.setValue(wd.rot);
          if (mode === 2) {
            try { rig.transform.yRotation.setValue((i % 2 === 0 ? -14 : 14)); } catch (ignore) {}
          }
          var dt = t0 + speedDur(wd.delay);
          rig.transform.scale.setValueAtTime(t0, [70, 70]);
          rig.transform.scale.setValueAtTime(dt, [70, 70]);
          rig.transform.scale.setValueAtTime(dt + speedDur(0.18), [106, 106]);
          rig.transform.scale.setValueAtTime(dt + speedDur(0.28), [100, 100]);
          easeAll(rig.transform.scale, 86, 76);
        }
        return "Created Match-Cut Paper Highlight Stack.";
      }
    },
    {
      id: "tpl_saas_login_prompt",
      name: "Frosted AI / Search Prompt Modal",
      category: "Templates",
      kind: "box",
      role: "Template (SaaS UI)",
      colors: [[0.55, 0.36, 0.96, 1], C.accent],
      desc: "Sleek dark AI prompt bar with live typing text expression, glowing action pill & floating glassmorphism elevation.",
      guide: {
        summary: "Modern AI-style typing search bar / prompt modal for tech videos, ChatGPT/SaaS demos, and creative hooks.",
        layersInfo: "Blurred dim plate + Glass Card + Inner Prompt Field + Action Chip Pill + Typewriter Slider Text Layer.",
        howToUse: "Type your Prompt Question, Chip CTA label, Accent/Card/Ink colors, Typing CPS speed & Card Scale %.",
        proTip: "Key-frame camera push in behind it during the final 0.5s as the typed sentence completes!"
      },
      schema: [
        fText("promptText", "Typed Prompt Text", "Create 3D carousel promo..."),
        fText("chipText", "Action Chip Copy", "GENERATE"),
        fColor("accentColor", "Chip & Border Accent", "#8B5CF6"),
        fColor("cardColor", "Glass Modal Fill", "#0F172A"),
        fColor("textColor", "Typed Ink Color", "#F8FAFC"),
        fNum("cps", "Typing Speed (cps)", 18, 4, 45, 2, "Layout & Motion"),
        fNum("cardScale", "Modal Scale %", 100, 60, 160, 5, "Layout & Motion"),
        fNum("animSpeed", "Pop Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Accent Neon Glow", true),
        fMedia("mediaPath", "Backdrop Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var acc = vColHex("accentColor", "#8B5CF6");
        var cBg = vColHex("cardColor", "#0F172A");
        var ink = vColHex("textColor", "#F8FAFC");
        var cpsV = vNum("cps", 18, 4, 45);

        ensurePlateMedia(c, "04_street_portrait.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 70 });

        var rig = addNullRig(c, cx, cy, "AI Prompt Modal Rig");
        var mw = Math.round(u * 0.84 * scF);
        var mh = Math.round(u * 0.24 * scF);

        var shell = addShapeLayer(c, { kind: "rounded", name: "Prompt Modal Shell", size: [mw, mh], fill: cBg, stroke: acc, strokeWidth: 2 });
        shell.parent = rig; shell.transform.position.setValue([0, 0]);
        maybeDropShadow(shell, true);
        maybeOuterGlow(shell, true);

        var cW = Math.round(mw * 0.28);
        var cH = Math.round(mh * 0.46);
        var chip = addShapeLayer(c, { kind: "rounded", name: "Prompt Action Chip", size: [cW, cH], fill: acc });
        chip.parent = rig; chip.transform.position.setValue([Math.round(mw * 0.31), Math.round(mh * 0.12)]);

        var chipLbl = addTextLayer(c, { text: vStr("chipText", "GENERATE"), name: "Chip Action Text", size: Math.max(8, Math.round(cH * 0.36)), fill: "#FFFFFF", justify: "center" });
        chipLbl.parent = rig; chipLbl.transform.position.setValue([Math.round(mw * 0.31), Math.round(mh * 0.12) + Math.round(cH * 0.14)]);

        var pTxt = addTextLayer(c, { text: vStr("promptText", "Create 3D carousel promo..."), name: "Typed Prompt Copy", size: Math.max(9, Math.round(u * 0.042 * scF)), fill: ink, justify: "left" });
        pTxt.parent = rig; pTxt.transform.position.setValue([-Math.round(mw * 0.42), -Math.round(mh * 0.12)]);
        setSliderControl(pTxt, "Chars Per Sec", cpsV);
        safeSetTextExpression(pTxt,
          'var txt = (typeof value === "string") ? value : String(value);\n' +
          'var cps = effect("Chars Per Sec")("Slider");\n' +
          'var t = Math.max(0, time - inPoint);\n' +
          'var n = Math.min(txt.length, Math.floor(t * cps));\n' +
          'var blink = (Math.floor(time * 2) % 2 === 0) ? "|" : "";\n' +
          'txt.slice(0, n) + blink;'
        );

        rig.transform.scale.setValueAtTime(t0, [86, 86]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.32), [100, 100]);
        easeAll(rig.transform.scale, 88, 76);

        return "Created Frosted AI / Search Prompt Modal.";
      }
    },
    {
      id: "tpl_carousel_3d_ring",
      name: "3D Orbiting Carousel Showcase (Ring)",
      category: "Templates",
      kind: "clones",
      role: "Template (3D Carousel)",
      colors: [C.accent, [0.49, 0.34, 0.96, 1]],
      desc: "True 3D camera + YZ-tilted multi-photo ring carousel revolving smoothly in Z-depth around a center hero badge.",
      guide: {
        summary: "Nupro-style 3D Carousel toolkit arranged in a true 3D circle inside EffectCraft Z-space with camera perspective.",
        layersInfo: "Dark Stage + Center 3D Carousel Rig Null + 4 to 8 3D Framed Media Cards rotating on Y-axis + 35mm Camera + Hero Header.",
        howToUse: "Dial Carousel Cards (4-8), Ring Radius %, Rotation Degrees, Spin Speed x, Accent color & assign up to 3 media slots.",
        proTip: "Drop 3 distinct product photos or screenshots into Media Slots 1-3 so every card displays fresh variety!"
      },
      schema: [
        fText("headline", "Carousel Headline", "3D SHOWCASE"),
        fNum("cloneCount", "Carousel Cards", 6, 4, 8, 1, "Clones & Motion"),
        fNum("ringRadius", "Ring Radius %", 34, 18, 52, 2, "Clones & Motion"),
        fNum("spinDeg", "Carousel Rotation deg", 140, -360, 360, 10, "Clones & Motion"),
        fColor("accentColor", "Border & Accent Color", "#38BDF8"),
        fColor("textColor", "Headline Color", "#F8FAFC"),
        fNum("animSpeed", "Rotation Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "3D Drop Shadows", true),
        fMedia("mediaPath", "Card Media Slot A"),
        fMedia("mediaPath2", "Card Media Slot B"),
        fMedia("mediaPath3", "Card Media Slot C")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var cnt = Math.round(vNum("cloneCount", 6, 4, 8));
        var rad = Math.round(u * (vNum("ringRadius", 34, 18, 52) / 100.0));
        var spinDeg = vNum("spinDeg", 140, -360, 360);
        var acc = vColHex("accentColor", "#38BDF8");

        c.layers.addSolid([0.04, 0.05, 0.09], "3D Ring Stage Matte", c.width, c.height, 1, c.duration);

        var centerZ = Math.round(rad * 0.45);
        var rig = addNullRig(c, cx, cy, "3D Ring Carousel Rig");
        rig.threeDLayer = true;
        rig.transform.position.setValue([cx, cy, centerZ]);

        var slots = [
          resolveMediaSlot("mediaPath", "01_neon_tokyo.jpg"),
          resolveMediaSlot("mediaPath2", "02_leica_camera.jpg"),
          resolveMediaSlot("mediaPath3", "03_mountain_golden.jpg")
        ];
        var cw = Math.round(u * 0.30);
        var ch = Math.round(u * 0.38);

        for (var i = 0; i < cnt; i++) {
          var ang = (i / cnt) * Math.PI * 2;
          var ph = importMediaToComp(c, slots[i % slots.length], false);
          if (!ph) continue;
          ph.name = "3D Ring Card " + (i + 1);
          fitBox(ph, cw, ch);
          ph.threeDLayer = true;
          ph.parent = rig;
          ph.transform.position.setValue([Math.cos(ang) * rad, 0, Math.sin(ang) * rad]);
          try { ph.transform.yRotation.setValue((-ang * 180 / Math.PI) + 90); } catch (ignore) {}
          maybeDropShadow(ph, true);
        }

        try {
          rig.transform.xRotation.setValue(10);
          rig.transform.yRotation.setValueAtTime(t0, 0);
          rig.transform.yRotation.setValueAtTime(t0 + speedDur(2.2), spinDeg);
          easeAll(rig.transform.yRotation, 72, 72);
        } catch (ignore) {}

        app.run("layer.newCamera", {
          name: "Carousel 3D Camera",
          preset: "35mm",
          position: [cx, cy, -Math.round(c.width * 1.15)],
          poi: [cx, cy, centerZ]
        });

        addTextLayer(c, { text: vStr("headline", "3D SHOWCASE"), name: "Carousel Header", position: [cx, Math.round(c.height * 0.12)], size: Math.max(10, Math.round(u * 0.056)), fill: vColHex("textColor", "#F8FAFC"), stroke: acc, applyStroke: false, justify: "center" });

        return "Created 3D " + cnt + "-Card Orbiting Ring Carousel.";
      }
    },
    {
      id: "tpl_carousel_vertical_wheel",
      name: "3D Vertical Coverflow Ferris Wheel",
      category: "Templates",
      kind: "clones",
      role: "Template (3D Carousel)",
      colors: [C.pink, C.accent],
      desc: "Vertical 3D ferris-wheel stack revolving cards smoothly toward the viewer in X-axis 3D rotation space.",
      guide: {
        summary: "Creates a vertical Apple-Coverflow / social-feed rolling card wheel in true 3D depth with angled camera.",
        layersInfo: "Dark Stage + 3D Vertical Wheel Rig + 4 to 8 3D Cards + 35mm Camera + Editorial Header & Subline.",
        howToUse: "Customize Headline, Subline, Wheel Cards (4-8), Radius %, Spin deg, Speed, Accent & Media Slots A/B.",
        proTip: "Set Spin deg higher for rapid slot-machine reveal energy!"
      },
      schema: [
        fText("headline", "Headline", "FEATURED REELS"),
        fText("subline", "Subline", "Swipe Through Collection"),
        fNum("cloneCount", "Wheel Cards", 6, 4, 8, 1, "Clones & Motion"),
        fNum("wheelRadius", "Wheel Radius %", 30, 16, 48, 2, "Clones & Motion"),
        fNum("rotDeg", "Wheel Rotation deg", 95, -270, 270, 5, "Clones & Motion"),
        fColor("accentColor", "Accent Color", "#EC4899"),
        fColor("textColor", "Text Color", "#FFFFFF"),
        fNum("animSpeed", "Wheel Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Card Media Slot A"),
        fMedia("mediaPath2", "Card Media Slot B")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var cnt = Math.round(vNum("cloneCount", 6, 4, 8));
        var rad = Math.round(u * (vNum("wheelRadius", 30, 16, 48) / 100.0));
        var rotDeg = vNum("rotDeg", 95, -270, 270);
        var acc = vColHex("accentColor", "#EC4899");

        c.layers.addSolid([0.05, 0.04, 0.08], "Wheel Stage Matte", c.width, c.height, 1, c.duration);
        var centerZ = Math.round(rad * 0.55);
        var rig = addNullRig(c, cx, cy, "3D Wheel Carousel Rig");
        rig.threeDLayer = true;
        rig.transform.position.setValue([cx, cy, centerZ]);

        var slots = [
          resolveMediaSlot("mediaPath", "04_street_portrait.jpg"),
          resolveMediaSlot("mediaPath2", "05_vintage_car.jpg")
        ];
        var cw = Math.round(u * 0.36);
        var ch = Math.round(u * 0.28);

        for (var i = 0; i < cnt; i++) {
          var ang = (i / cnt) * Math.PI * 2;
          var ph = importMediaToComp(c, slots[i % slots.length], false);
          if (!ph) continue;
          ph.name = "Wheel Card " + (i + 1);
          fitBox(ph, cw, ch);
          ph.threeDLayer = true;
          ph.parent = rig;
          ph.transform.position.setValue([0, Math.sin(ang) * rad, Math.cos(ang) * rad]);
          try { ph.transform.xRotation.setValue(-ang * 180 / Math.PI); } catch (ignore) {}
          maybeDropShadow(ph, true);
        }

        try {
          rig.transform.yRotation.setValue(-16);
          rig.transform.xRotation.setValueAtTime(t0, 0);
          rig.transform.xRotation.setValueAtTime(t0 + speedDur(2.2), rotDeg);
          easeAll(rig.transform.xRotation, 72, 72);
        } catch (ignore) {}

        app.run("layer.newCamera", {
          name: "Wheel 3D Camera",
          preset: "35mm",
          position: [cx, cy, -Math.round(c.width * 1.12)],
          poi: [cx, cy, centerZ]
        });

        addTextLayer(c, { text: vStr("headline", "FEATURED REELS"), name: "Wheel Title", position: [cx, Math.round(c.height * 0.11)], size: Math.max(10, Math.round(u * 0.056)), fill: vColHex("textColor", "#FFFFFF"), stroke: acc, applyStroke: false, justify: "center" });
        addTextLayer(c, { text: vStr("subline", "Swipe Through Collection"), name: "Wheel Subline", position: [cx, Math.round(c.height * 0.165)], size: Math.max(8, Math.round(u * 0.032)), fill: acc, justify: "center" });

        return "Created 3D Vertical Coverflow Ferris Wheel.";
      }
    },
    {
      id: "tpl_carousel_helix_spiral",
      name: "3D Spiral Helix Media Stack",
      category: "Templates",
      kind: "clones",
      role: "Template (3D Carousel)",
      colors: [C.amber, C.pink],
      desc: "Ascending 3D DNA-style helical tower of 5–8 framed photos twisting cleanly in Z-depth with gliding 35mm camera.",
      guide: {
        summary: "Builds an architectural 3D helix staircase of glowing photo frames spiraling vertically through space.",
        layersInfo: "Dark Stage + 3D Helix Tower Rig + 5 to 8 Framed 3D Clones along vertical helix + Rotating Y-Rig + 35mm Camera + Header.",
        howToUse: "Customize Headline, Spiral Cards (5-8), Helix Radius %, Tower Height %, Twist deg, Speed, Accent & Media Slots A-C.",
        proTip: "Stunning opener for creator year-in-review edits, photography portfolios, and luxury brand lookbooks!"
      },
      schema: [
        fText("headline", "Tower Title", "CREATOR ARCHIVE"),
        fNum("cloneCount", "Spiral Cards", 7, 5, 8, 1, "Clones & Motion"),
        fNum("helixRadius", "Helix Radius %", 28, 14, 45, 2, "Clones & Motion"),
        fNum("helixHeight", "Tower Height %", 42, 20, 75, 2, "Clones & Motion"),
        fNum("spinDeg", "Helix Twist deg", 120, -360, 360, 10, "Clones & Motion"),
        fColor("accentColor", "Accent Color", "#F59E0B"),
        fColor("textColor", "Title Color", "#F8FAFC"),
        fNum("animSpeed", "Rotation Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Card Media Slot A"),
        fMedia("mediaPath2", "Card Media Slot B"),
        fMedia("mediaPath3", "Card Media Slot C")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var cnt = Math.round(vNum("cloneCount", 7, 5, 8));
        var rad = Math.round(u * (vNum("helixRadius", 28, 14, 45) / 100.0));
        var hSpan = Math.round(c.height * (vNum("helixHeight", 42, 20, 75) / 100.0));
        var spinDeg = vNum("spinDeg", 120, -360, 360);
        var acc = vColHex("accentColor", "#F59E0B");

        c.layers.addSolid([0.04, 0.04, 0.06], "Helix Tower Stage", c.width, c.height, 1, c.duration);
        var centerZ = Math.round(rad * 0.50);
        var rig = addNullRig(c, cx, cy, "3D Helix Rig");
        rig.threeDLayer = true;
        rig.transform.position.setValue([cx, cy, centerZ]);

        var slots = [
          resolveMediaSlot("mediaPath", "03_mountain_golden.jpg"),
          resolveMediaSlot("mediaPath2", "06_dark_academia.jpg"),
          resolveMediaSlot("mediaPath3", "07_tokyo_dusk.jpg")
        ];
        var cw = Math.round(u * 0.28);
        var ch = Math.round(u * 0.35);

        for (var i = 0; i < cnt; i++) {
          var t = cnt > 1 ? (i / (cnt - 1)) - 0.5 : 0;
          var ang = (i / Math.max(1, cnt - 1)) * Math.PI * 1.8;
          var ph = importMediaToComp(c, slots[i % slots.length], false);
          if (!ph) continue;
          ph.name = "Helix Card " + (i + 1);
          fitBox(ph, cw, ch);
          ph.threeDLayer = true;
          ph.parent = rig;
          ph.transform.position.setValue([Math.cos(ang) * rad, t * hSpan, Math.sin(ang) * rad]);
          try { ph.transform.yRotation.setValue((-ang * 180 / Math.PI) + 90); } catch (ignore) {}
          maybeDropShadow(ph, true);
        }

        try {
          rig.transform.yRotation.setValueAtTime(t0, 0);
          rig.transform.yRotation.setValueAtTime(t0 + speedDur(2.2), spinDeg);
          easeAll(rig.transform.yRotation, 72, 72);
        } catch (ignore) {}

        app.run("layer.newCamera", {
          name: "Helix 3D Camera",
          preset: "35mm",
          position: [cx, cy, -Math.round(c.width * 1.15)],
          poi: [cx, cy, centerZ]
        });

        addTextLayer(c, { text: vStr("headline", "CREATOR ARCHIVE"), name: "Helix Title", position: [cx, Math.round(c.height * 0.11)], size: Math.max(10, Math.round(u * 0.052)), fill: vColHex("textColor", "#F8FAFC"), stroke: acc, applyStroke: false, justify: "center" });

        return "Created 3D " + cnt + "-Card Spiral Helix Stack.";
      }
    },
    {
      id: "tpl_titlekit_editorial_split",
      name: "TitleKit Editorial Split Line Opener",
      category: "Templates",
      kind: "box",
      role: "Template (TitleKit)",
      colors: [C.accent, C.text],
      desc: "Minimal TitleKit opener: blurred plate + expanding hairline divider unveiling top Eyebrow pill & bottom Headline.",
      guide: {
        summary: "Studio editorial divider title card sliding copy smoothly from a glowing razor line.",
        layersInfo: "Dim blurred backdrop + Expanding Accent Divider Line + Eyebrow Tag + Bold Headline + Subtle Subline.",
        howToUse: "Customize Eyebrow, Headline, Subline, Accent/Text colors, Backdrop Blur/Dim %, Text Scale %, Speed x & Media.",
        proTip: "Works equally cleanly on 9:16 Reels and 16:9 YouTube documentary chapter openers!"
      },
      schema: [
        fText("eyebrow", "Top Eyebrow", "CHAPTER ONE"),
        fText("headline", "Main Headline", "VISUAL CLARITY"),
        fText("subline", "Supporting Subline", "Motion & Story Architecture"),
        fColor("accentColor", "Divider Accent Color", "#38BDF8"),
        fColor("textColor", "Headline Color", "#F8FAFC"),
        fNum("bgBlur", "Backdrop Blur px", 22, 0, 80, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 68, 0, 92, 2, "Effects & Polish"),
        fNum("fontScale", "Title Scale %", 100, 50, 180, 5, "Layout & Motion"),
        fNum("animSpeed", "Reveal Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true),
        fMedia("mediaPath", "Backdrop Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var acc = vColHex("accentColor", "#38BDF8");
        var ink = vColHex("textColor", "#F8FAFC");
        var scF = fontScaleFactor();

        ensurePlateMedia(c, "03_mountain_golden.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 22, defDark: 68 });

        var lineW = Math.round(u * 0.72);
        var div = addShapeLayer(c, { kind: "rect", name: "Editorial Split Divider", size: [lineW, Math.max(2, Math.round(u * 0.008))], fill: acc, position: [cx, cy] });
        if (div) {
          div.transform.scale.setValueAtTime(t0, [0, 100]);
          div.transform.scale.setValueAtTime(t0 + speedDur(0.35), [100, 100]);
          easeAll(div.transform.scale, 88, 76);
          maybeOuterGlow(div, true);
        }

        var tEy = addTextLayer(c, { text: vStr("eyebrow", "CHAPTER ONE"), name: "Split Eyebrow", position: [cx, cy - Math.round(u * 0.045)], size: Math.max(9, Math.round(u * 0.036 * scF)), fill: acc, justify: "center" });
        if (tEy) {
          tEy.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.02)]);
          tEy.transform.position.setValueAtTime(t0 + speedDur(0.38), [cx, cy - Math.round(u * 0.045)]);
          easeAll(tEy.transform.position, 86, 76);
          tEy.transform.opacity.setValueAtTime(t0, 0);
          tEy.transform.opacity.setValueAtTime(t0 + speedDur(0.28), 100);
        }

        var tHd = addTextLayer(c, { text: vStr("headline", "VISUAL CLARITY"), name: "Split Headline", position: [cx, cy + Math.round(u * 0.095)], size: Math.max(12, Math.round(u * 0.082 * scF)), fill: ink, justify: "center" });
        if (tHd) {
          tHd.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.01)]);
          tHd.transform.position.setValueAtTime(t0 + speedDur(0.42), [cx, cy + Math.round(u * 0.095)]);
          easeAll(tHd.transform.position, 86, 76);
          tHd.transform.opacity.setValueAtTime(t0, 0);
          tHd.transform.opacity.setValueAtTime(t0 + speedDur(0.30), 100);
          maybeDropShadow(tHd, true);
        }

        var subS = vStr("subline", "Motion & Story Architecture");
        if (subS) {
          var tSb = addTextLayer(c, { text: subS, name: "Split Subline", position: [cx, cy + Math.round(u * 0.16)], size: Math.max(9, Math.round(u * 0.032 * scF)), fill: "#CBD5E1", justify: "center" });
          if (tSb) {
            tSb.transform.opacity.setValueAtTime(t0 + speedDur(0.16), 0);
            tSb.transform.opacity.setValueAtTime(t0 + speedDur(0.45), 95);
          }
        }
        return "Created TitleKit Editorial Split Line Opener.";
      }
    },
    {
      id: "tpl_titlekit_lower_third_pro",
      name: "TitleKit Broadcast Lower-Third Banner",
      category: "Templates",
      kind: "box",
      role: "Template (TitleKit)",
      colors: [C.mint, [0.06, 0.08, 0.14, 1]],
      desc: "Clean broadcast interview/speaker lower-third: animated accent side-bar + glass badge housing Speaker Name & Role.",
      guide: {
        summary: "Crisp non-distracting TitleKit lower-third name card built for podcasts, tutorials, and documentary talking heads.",
        layersInfo: "Lower-left 0-anchor Rig + Glass Pill Housing + Glowing Accent Strip + Speaker Name + Role Title.",
        howToUse: "Enter Speaker Name & Role, Accent/Card/Text colors, Scale %, Speed x & Optional Footage Backdrop.",
        proTip: "Leave Background Plate as-is over your existing speaker clip, or pin custom footage directly in Visual Browser!"
      },
      schema: [
        fText("headline", "Speaker / Brand Name", "ALEX MERCER"),
        fText("subline", "Role / Social Handle", "CREATIVE DIRECTOR • @STUDIO"),
        fColor("accentColor", "Side Bar Accent", "#10B981"),
        fColor("cardColor", "Glass Plate Color", "#0F172A"),
        fColor("textColor", "Name Ink Color", "#F8FAFC"),
        fNum("cardScale", "Banner Scale %", 100, 60, 160, 5, "Layout & Motion"),
        fNum("animSpeed", "Slide Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true),
        fBool("enableGlow", "Accent Strip Glow", true),
        fMedia("mediaPath", "Optional Backdrop Scene")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var acc = vColHex("accentColor", "#10B981");
        var cBg = vColHex("cardColor", "#0F172A");
        var ink = vColHex("textColor", "#F8FAFC");

        ensurePlateMedia(c, "04_street_portrait.jpg", { pad: 15, applyBackdropOptics: true, defBlur: 6, defDark: 22 });

        var cardW = Math.min(Math.round(c.width * 0.84), Math.round(u * 0.78 * scF));
        var cardH = Math.round(u * 0.19 * scF);
        var px = Math.round(c.width * 0.08 + cardW * 0.5);
        var py = Math.round(c.height * 0.80);

        var rig = addNullRig(c, px, py, "TitleKit Lower3rd Rig");
        var shell = addShapeLayer(c, { kind: "rounded", name: "L3 Glass Shell", size: [cardW, cardH], fill: cBg, stroke: "#1E293B", strokeWidth: 2 });
        shell.parent = rig; shell.transform.position.setValue([0, 0]);
        shell.transform.opacity.setValue(94);
        maybeDropShadow(shell, true);

        var barW = Math.max(4, Math.round(u * 0.018 * scF));
        var bar = addShapeLayer(c, { kind: "rounded", name: "L3 Accent Tab", size: [barW, Math.round(cardH * 0.72)], fill: acc });
        bar.parent = rig; bar.transform.position.setValue([-Math.round(cardW * 0.45), 0]);
        maybeOuterGlow(bar, true);

        var nm = addTextLayer(c, { text: vStr("headline", "ALEX MERCER"), name: "L3 Speaker Name", size: Math.max(10, Math.round(u * 0.048 * scF)), fill: ink, justify: "left" });
        nm.parent = rig; nm.transform.position.setValue([-Math.round(cardW * 0.39), -Math.round(cardH * 0.04)]);

        var rl = addTextLayer(c, { text: vStr("subline", "CREATIVE DIRECTOR • @STUDIO"), name: "L3 Speaker Role", size: Math.max(8, Math.round(u * 0.028 * scF)), fill: acc, justify: "left" });
        rl.parent = rig; rl.transform.position.setValue([-Math.round(cardW * 0.39), Math.round(cardH * 0.28)]);

        rig.transform.position.setValueAtTime(t0, [px - Math.round(u * 0.28), py]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.42), [px, py]);
        easeAll(rig.transform.position, 88, 76);
        rig.transform.opacity.setValueAtTime(t0, 0);
        rig.transform.opacity.setValueAtTime(t0 + speedDur(0.18), 100);

        return "Created TitleKit Broadcast Lower-Third Banner.";
      }
    },
    {
      id: "tpl_titlekit_chrome_retro",
      name: "TitleKit 3D Extruded Chrome Statement",
      category: "Templates",
      kind: "neon",
      role: "Template (TitleKit)",
      colors: [C.pink, C.amber],
      desc: "Bold 3D extruded bevel typography + animated metallic light sweep sheen over a retro cinema horizon stage.",
      guide: {
        summary: "Combines our 3D Extrude and Light Sweep WASM shaders to produce glossy YouTube/synthwave hero title slates.",
        layersInfo: "Dark stage plate + 3D Extruded Hero Headline (ecfx.extrude-3d + animated ecfx.light-sweep) + Glowing Subline.",
        howToUse: "Edit Headline & Subline, pick Extrude Color & Sweep Sheen Color, Depth px, Scale %, Speed x & Optional Backdrop.",
        proTip: "Try Magenta Extrude (#EC4899) + Gold Sweep (#FDE047) for classic synthwave 80s arcade title energy!"
      },
      schema: [
        fText("headline", "3D Hero Title", "ULTRA PRO"),
        fText("subline", "Bottom Tagline", "CHROME EDITION"),
        fColor("extrudeColor", "3D Block Color", "#4F46E5"),
        fColor("sweepColor", "Sheen Color", "#FDE047"),
        fNum("depthPx", "3D Depth px", 20, 4, 56, 2, "Effects & Polish"),
        fNum("fontScale", "Title Scale %", 105, 55, 190, 5, "Layout & Motion"),
        fNum("animSpeed", "Sweep & Pop x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Outer Halo Glow", true),
        fMedia("mediaPath", "Optional Backdrop Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.48;

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 26, defDark: 76 });

        var tMain = addTextLayer(c, {
          text: vStr("headline", "ULTRA PRO"),
          name: "Chrome Hero Title",
          position: [cx, cy],
          size: Math.max(14, Math.round(u * 0.115 * fontScaleFactor())),
          fill: "#FFFFFF",
          justify: "center"
        });
        if (tMain) {
          safeAddEffect(tMain, "ecfx.extrude-3d", { 1: 2, 2: vNum("depthPx", 20, 4, 56), 3: 135, 4: vColRgba("extrudeColor", "#4F46E5"), 5: 55, 6: 100 });
          var sw = safeAddEffect(tMain, "ecfx.light-sweep", { 2: 26, 3: 24, 4: 175, 5: vColRgba("sweepColor", "#FDE047"), 6: 58 });
          sw.property(1).setValueAtTime(t0, -30);
          sw.property(1).setValueAtTime(t0 + speedDur(0.85), 130);
          easeAll(sw.property(1), 82, 82);
          tMain.transform.scale.setValueAtTime(t0, [70, 70]);
          tMain.transform.scale.setValueAtTime(t0 + speedDur(0.32), [108, 108]);
          tMain.transform.scale.setValueAtTime(t0 + speedDur(0.48), [100, 100]);
          easeAll(tMain.transform.scale, 86, 76);
          maybeOuterGlow(tMain, true);
        }

        var subStr = vStr("subline", "CHROME EDITION");
        if (subStr) {
          var tSub = addTextLayer(c, {
            text: subStr,
            name: "Chrome Subline",
            position: [cx, cy + Math.round(u * 0.12)],
            size: Math.max(9, Math.round(u * 0.036 * fontScaleFactor())),
            fill: vColHex("sweepColor", "#FDE047"),
            justify: "center"
          });
          if (tSub) {
            tSub.transform.opacity.setValueAtTime(t0 + speedDur(0.18), 0);
            tSub.transform.opacity.setValueAtTime(t0 + speedDur(0.45), 100);
          }
        }
        return "Created TitleKit 3D Extruded Chrome Statement.";
      }
    },
    {
      id: "tpl_titlekit_minimal_keynote",
      name: "TitleKit Minimal Keynote Statement",
      category: "Templates",
      kind: "type",
      role: "Template (TitleKit)",
      colors: [C.text, C.accent],
      desc: "Clean keynote-grade minimal dark canvas with oversized crisp typography, subtle vignette focus & slow prestige zoom.",
      guide: {
        summary: "Apple-keynote aesthetic minimal opener keeping viewer attention 100% locked onto your statement hook.",
        layersInfo: "Gradient dark vignette backdrop + Gentle Accent Rule Pill + High-Contrast Statement Headline + Smooth Prestige Drift.",
        howToUse: "Customize Statement Text, Tagline, Accent/Text/Stage colors, Title Scale %, and Drift Tempo x.",
        proTip: "Great as the clean hook slide right after a flashy reel intro to anchor complex concepts!"
      },
      schema: [
        fText("headline", "Statement Copy", "SIMPLICITY WINS."),
        fText("subline", "Bottom Note", "LESS NOISE • MORE SIGNAL"),
        fColor("accentColor", "Accent Rule Color", "#38BDF8"),
        fColor("textColor", "Headline Color", "#F8FAFC"),
        fColor("cardColor", "Stage Background", "#06080F"),
        fNum("fontScale", "Title Scale %", 100, 50, 190, 5, "Layout & Motion"),
        fNum("animSpeed", "Drift Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var acc = vColHex("accentColor", "#38BDF8");
        var ink = vColHex("textColor", "#F8FAFC");
        var bg = c.layers.addSolid(vColRgb("cardColor", "#06080F"), "Keynote Matte Stage", c.width, c.height, 1, c.duration);
        try { bg.effect.addProperty("ec.color.vignette").property(1).setValue(42); } catch (ignore) {}

        var rig = addNullRig(c, cx, cy, "Keynote Title Rig");
        var tH = addTextLayer(c, { text: vStr("headline", "SIMPLICITY WINS."), name: "Keynote Statement", size: Math.max(12, Math.round(u * 0.088 * fontScaleFactor())), fill: ink, justify: "center" });
        tH.parent = rig; tH.transform.position.setValue([0, -Math.round(u * 0.015)]);
        maybeDropShadow(tH, true);

        var line = addShapeLayer(c, { kind: "rounded", name: "Keynote Accent Rule", size: [Math.round(u * 0.24), Math.max(3, Math.round(u * 0.008))], fill: acc });
        line.parent = rig; line.transform.position.setValue([0, Math.round(u * 0.055)]);

        var sub = vStr("subline", "LESS NOISE • MORE SIGNAL");
        if (sub) {
          var tS = addTextLayer(c, { text: sub, name: "Keynote Subline", size: Math.max(8, Math.round(u * 0.028 * fontScaleFactor())), fill: "#94A3B8", justify: "center" });
          tS.parent = rig; tS.transform.position.setValue([0, Math.round(u * 0.11)]);
        }

        rig.transform.opacity.setValueAtTime(t0, 0);
        rig.transform.opacity.setValueAtTime(t0 + speedDur(0.32), 100);
        rig.transform.scale.setValueAtTime(t0, [92, 92]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(1.8), [104, 104]);
        easeAll(rig.transform.scale, 65, 65);

        return "Created TitleKit Minimal Keynote Statement.";
      }
    },
    {
      id: "tpl_motionkit_map_route",
      name: "MotionKit Animated Travel Map Route & Pin",
      category: "Templates",
      kind: "box",
      role: "Template (MotionKit)",
      colors: [C.mint, C.pink],
      desc: "Documentary travel flight/road route map: dark blueprint base, curved glowing Trim-Path route, Origin/Dest pills & bouncing pin.",
      guide: {
        summary: "Automates Johnny Harris / Vox travel path animations in 1 click without manually drawing Bezier map arcs.",
        layersInfo: "Dark Atlas Backdrop + Curved Flight Path (Trim Paths reveal) + Origin Badge + Bouncing Destination Pin + Route Header.",
        howToUse: "Customize Origin Code, Destination Code, Route Header, Path Accent, Map Pin Color, Backdrop Color & Route Speed x.",
        proTip: "Replace backdrop with any screenshot of Google Earth / OpenStreetMap behind the route for custom geography explainers!"
      },
      schema: [
        fText("originLabel", "Origin Code / City", "NYC"),
        fText("destLabel", "Destination Code", "TOKYO"),
        fText("routeTitle", "Route Header", "13H DIRECT FLIGHT"),
        fColor("accentColor", "Route Line Accent", "#22D3EE"),
        fColor("pinColor", "Destination Pin Color", "#F43F5E"),
        fColor("bgColor", "Atlas Stage Color", "#0B1324"),
        fColor("textColor", "Label Ink Color", "#F8FAFC"),
        fNum("animSpeed", "Flight Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Route Neon Glow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.54;
        var acc = vColHex("accentColor", "#22D3EE");
        var pin = vColHex("pinColor", "#F43F5E");
        var ink = vColHex("textColor", "#F8FAFC");

        c.layers.addSolid(vColRgb("bgColor", "#0B1324"), "Map Atlas Backdrop", c.width, c.height, 1, c.duration);

        var x1 = cx - Math.round(u * 0.28);
        var y1 = cy + Math.round(u * 0.12);
        var x2 = cx + Math.round(u * 0.28);
        var y2 = cy - Math.round(u * 0.10);
        var xm = cx;
        var ym = cy - Math.round(u * 0.16);

        var pathRes = app.run("shape.newPath", {
          space: "comp",
          vertices: [[x1, y1], [xm, ym], [x2, y2]],
          closed: false,
          fill: false,
          stroke: acc,
          strokeWidth: Math.max(3, Math.round(u * 0.010)),
          name: "Travel Route Arc"
        });
        addTrimAnimation(c, pathRes, t0, 0.72, false);
        var pLayer = pathRes && pathRes.layer ? findLayerByIdOrName(c, pathRes.layer) : null;
        if (pLayer) maybeOuterGlow(pLayer, true);

        var dot1 = addShapeLayer(c, { kind: "ellipse", name: "Origin Marker", size: [Math.round(u * 0.045), Math.round(u * 0.045)], fill: acc, position: [x1, y1] });
        if (dot1) maybeOuterGlow(dot1, true);

        var pinRing = addShapeLayer(c, { kind: "ellipse", name: "Dest Pin Halo", size: [Math.round(u * 0.095), Math.round(u * 0.095)], fill: false, stroke: pin, strokeWidth: 2.5, position: [x2, y2] });
        var tDest = t0 + speedDur(0.55);
        if (pinRing) {
          pinRing.transform.scale.setValueAtTime(t0, [0, 0]);
          pinRing.transform.scale.setValueAtTime(tDest, [40, 40]);
          pinRing.transform.scale.setValueAtTime(tDest + speedDur(0.30), [120, 120]);
          pinRing.transform.scale.setValueAtTime(tDest + speedDur(0.45), [100, 100]);
          easeAll(pinRing.transform.scale, 86, 76);
        }
        var dot2 = addShapeLayer(c, { kind: "ellipse", name: "Dest Pin Core", size: [Math.round(u * 0.052), Math.round(u * 0.052)], fill: pin, position: [x2, y2] });
        if (dot2) {
          dot2.transform.scale.setValueAtTime(t0, [0, 0]);
          dot2.transform.scale.setValueAtTime(tDest, [0, 0]);
          dot2.transform.scale.setValueAtTime(tDest + speedDur(0.22), [115, 115]);
          dot2.transform.scale.setValueAtTime(tDest + speedDur(0.36), [100, 100]);
          easeAll(dot2.transform.scale, 86, 76);
        }

        addTextLayer(c, { text: vStr("originLabel", "NYC"), name: "Origin City Label", position: [x1, y1 + Math.round(u * 0.07)], size: Math.max(9, Math.round(u * 0.038)), fill: ink, justify: "center" });
        addTextLayer(c, { text: vStr("destLabel", "TOKYO"), name: "Dest City Label", position: [x2, y2 - Math.round(u * 0.065)], size: Math.max(9, Math.round(u * 0.042)), fill: pin, justify: "center" });
        addTextLayer(c, { text: vStr("routeTitle", "13H DIRECT FLIGHT"), name: "Map Route Header", position: [cx, Math.round(c.height * 0.16)], size: Math.max(10, Math.round(u * 0.052)), fill: ink, justify: "center" });

        return "Created MotionKit Animated Travel Map Route & Pin.";
      }
    },
    {
      id: "tpl_motionkit_text_behind",
      name: "MotionKit Text-Behind-Subject Depth",
      category: "Templates",
      kind: "roto",
      role: "Template (MotionKit)",
      colors: [C.amber, C.accent],
      desc: "Instant 3-layer spatial sandwich placing bold glowing display typography cleanly BETWEEN your blurred plate and sharpened hero cutout.",
      guide: {
        summary: "Builds viral magazine & documentary depth titles sitting directly behind mountains, cars, cameras, or subjects.",
        layersInfo: "Layer 1 (Bottom): Bokeh Blurred BG • Layer 2 (Middle): Giant Display Title • Layer 3 (Top): Feathered Subject Focus Cutout.",
        howToUse: "Edit Display Title, Color, Background Blur/Dim %, Subject Focus Center X/Y %, Title Scale %, Speed x & Media Slot.",
        proTip: "Adjust Subject Center X/Y % toward any focal subject so titles wrap cleanly behind it!"
      },
      schema: [
        fText("headline", "Display Title", "ELEVATE"),
        fColor("textColor", "Title Ink Color", "#FFFFFF"),
        fColor("accentColor", "Title Sheen Tint", "#FDE047"),
        fNum("bgBlur", "Background Bokeh Blur px", 20, 0, 80, 2, "Effects & Polish"),
        fNum("bgDark", "Background Dim %", 25, 0, 85, 5, "Effects & Polish"),
        fNum("seedX", "Subject Focus X %", 50, 10, 90, 2, "Layout & Motion"),
        fNum("seedY", "Subject Focus Y %", 56, 10, 90, 2, "Layout & Motion"),
        fNum("fontScale", "Title Scale %", 118, 60, 220, 5, "Layout & Motion"),
        fNum("animSpeed", "Rise Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Hero Photo / Footage")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.42;

        var bg = ensurePlateMedia(c, "03_mountain_golden.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 20, defDark: 25 });
        var fg = bg.duplicate();
        fg.name = "Foreground Subject Cutout";
        bg.name = "Blurred Depth Plate";

        var txt = addTextLayer(c, {
          text: vStr("headline", "ELEVATE"),
          name: "Behind-Subject Title",
          position: [cx, cy],
          size: Math.max(16, Math.round(u * 0.145 * fontScaleFactor())),
          fill: vColHex("textColor", "#FFFFFF"),
          justify: "center"
        });
        if (txt) {
          txt.moveAfter(fg);
          safeAddEffect(txt, "ecfx.light-sweep", { 1: 52, 2: 26, 3: 32, 4: 115, 5: vColRgba("accentColor", "#FDE047"), 6: 40 });
          txt.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.14)]);
          txt.transform.position.setValueAtTime(t0 + speedDur(0.55), [cx, cy]);
          easeAll(txt.transform.position, 88, 76);
          maybeDropShadow(txt, true);
        }

        fg.moveToBeginning();
        var scCur = fg.transform.scale.value;
        var sxS = Math.max(0.05, (scCur[0] || 100) / 100.0);
        var syS = Math.max(0.05, (scCur[1] || 100) / 100.0);
        var posCur = fg.transform.position.value;
        var ancCur = fg.transform.anchorPoint.value;
        var lx = ancCur[0] + (c.width * (vNum("seedX", 50, 10, 90) / 100.0) - posCur[0]) / sxS;
        var ly = ancCur[1] + (c.height * (vNum("seedY", 56, 10, 90) / 100.0) - posCur[1]) / syS;

        var gotAi = false;
        try {
          var mr = app.run("objectMatte.apply", { layer: fg.id, point: [lx, ly], track: true });
          if (mr && mr.updated) gotAi = true;
          else {
            var nfx = fg.effect.numProperties;
            if (nfx > 0 && String(fg.effect.property(nfx).matchName).indexOf("objectmatte") >= 0) fg.effect.property(nfx).remove();
          }
        } catch (ignore) {}
        if (!gotAi) {
          var mw = Math.max(24, (c.width * 0.68) / sxS);
          var mh = Math.max(24, (c.height * 0.56) / syS);
          try {
            app.run("layer.addMask", { layer: fg.id, shape: "ellipse", rect: [lx - mw * 0.5, ly - mh * 0.42, mw, mh] });
            var mg = fg.property("ADBE Mask Parade");
            if (mg && mg.numProperties > 0) {
              var fpx = Math.max(18, Math.round(Math.max(mw, mh) * 0.16));
              mg.property(1).property("ADBE Mask Feather").setValue([fpx, fpx]);
            }
          } catch (ignore) {}
        }
        return "Created MotionKit Text-Behind-Subject Depth Sandwich.";
      }
    },
    {
      id: "tpl_motionkit_grid_arrange",
      name: "MotionKit 3-Card Auto Media Grid",
      category: "Templates",
      kind: "clones",
      role: "Template (MotionKit)",
      colors: [C.accent, C.mint],
      desc: "Automatically frames & aligns 3 separate images/clips into an animated showcase triptych or staggered bento layout.",
      guide: {
        summary: "Builds multi-clip social portfolio, gear showcase, and comparison galleries cleanly spaced with animated rise.",
        layersInfo: "Dark backdrop + 3 Framed Rounded Media Slots (from Slots A/B/C) arranged symmetrically + Accent Header.",
        howToUse: "Choose Layout Style, customize Header, Accent & Ink colors, Gap %, Speed x & assign up to 3 media files.",
        proTip: "Pin 3 photos from the Aesthetic Media Board or load your own folder to generate instant portfolio carousels!"
      },
      schema: [
        fText("headline", "Showcase Header", "CURATED SET"),
        fSel("layoutStyle", "Grid Arrangement", "Horizontal Triptych", ["Horizontal Triptych", "Staggered Trio"], "Layout & Motion"),
        fColor("accentColor", "Accent Color", "#38BDF8"),
        fColor("textColor", "Title Ink Color", "#F8FAFC"),
        fNum("gapPct", "Card Gap %", 4, 1, 12, 1, "Layout & Motion"),
        fNum("animSpeed", "Rise Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Card Shadows", true),
        fMedia("mediaPath", "Grid Slot A"),
        fMedia("mediaPath2", "Grid Slot B"),
        fMedia("mediaPath3", "Grid Slot C")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.54;
        var mode = vSelIndex("layoutStyle", ["Horizontal Triptych", "Staggered Trio"], 0);
        var gap = Math.round(u * (vNum("gapPct", 4, 1, 12) / 100.0));
        var cw = Math.round(u * 0.27);
        var ch = Math.round(u * 0.44);

        c.layers.addSolid([0.05, 0.06, 0.10], "Grid Stage Matte", c.width, c.height, 1, c.duration);
        var paths = [
          resolveMediaSlot("mediaPath", "01_neon_tokyo.jpg"),
          resolveMediaSlot("mediaPath2", "02_leica_camera.jpg"),
          resolveMediaSlot("mediaPath3", "03_mountain_golden.jpg")
        ];
        for (var i = 0; i < 3; i++) {
          var ph = importMediaToComp(c, paths[i], false);
          if (!ph) continue;
          ph.name = "Grid Card " + (i + 1);
          fitBox(ph, cw, ch);
          var tx = cx + (i - 1) * (cw + gap);
          var ty = cy + (mode === 1 ? (i === 1 ? -Math.round(u * 0.05) : Math.round(u * 0.03)) : 0);
          var dt = t0 + speedDur(i * 0.09);
          ph.transform.position.setValueAtTime(t0, [tx, ty + Math.round(u * 0.16)]);
          ph.transform.position.setValueAtTime(dt + speedDur(0.42), [tx, ty]);
          easeAll(ph.transform.position, 88, 76);
          ph.transform.opacity.setValueAtTime(t0, 0);
          ph.transform.opacity.setValueAtTime(dt + speedDur(0.24), 100);
          maybeDropShadow(ph, true);
        }

        addTextLayer(c, { text: vStr("headline", "CURATED SET"), name: "Grid Title", position: [cx, Math.round(c.height * 0.14)], size: Math.max(10, Math.round(u * 0.056)), fill: vColHex("textColor", "#F8FAFC"), justify: "center" });
        addShapeLayer(c, { kind: "rounded", name: "Grid Accent Underline", size: [Math.round(u * 0.20), Math.max(3, Math.round(u * 0.008))], fill: vColHex("accentColor", "#38BDF8"), position: [cx, Math.round(c.height * 0.18)] });

        return "Created MotionKit 3-Card Auto Media Grid.";
      }
    },
    {
      id: "tpl_mogrt_news_ticker",
      name: "MOGRTKit Modular Breaking News Ticker",
      category: "Templates",
      kind: "box",
      role: "Template (MOGRTKit)",
      colors: [C.pink, [0.06, 0.08, 0.13, 1]],
      desc: "Essential-Graphics modular broadcast chyron: pulsing 'LIVE' pill, headline bar & scrolling bottom ticker marquee.",
      guide: {
        summary: "Turns any video or podcast clip into a crisp CNN/finance-desk breaking news chyron overlay.",
        layersInfo: "Plate Backdrop + Lower Chyron Bar + Crimson LIVE Badge (with pulsing indicator dot) + Headline + Live Ticker Scroll.",
        howToUse: "Customize LIVE Badge text, Breaking Headline, Ticker Marquee line, Badge/Bar/Text colors, Scroll Speed & Media.",
        proTip: "Save your customized copy & brand colors inside Visual Browser -> 'Save MOGRTKit Preset' for 1-click reuse!"
      },
      schema: [
        fText("badgeText", "Status Pill Copy", "LIVE"),
        fText("headline", "Breaking Headline", "STUDIO SUITE 2.0 RELEASED"),
        fText("subline", "Scrolling Ticker Copy", "OPEN SOURCE WASM • CAPTIONKIT • SOUNDKIT • MOTIONKIT"),
        fColor("accentColor", "Status Pill Color", "#EF4444"),
        fColor("cardColor", "Bar Surface Color", "#0F172A"),
        fColor("textColor", "Headline Color", "#F8FAFC"),
        fNum("scrollSpeed", "Ticker Speed px/s", 55, 0, 180, 5, "Layout & Motion"),
        fMedia("mediaPath", "Backdrop Footage")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var acc = vColHex("accentColor", "#EF4444");
        var cBg = vColHex("cardColor", "#0F172A");
        var ink = vColHex("textColor", "#F8FAFC");
        var spd = vNum("scrollSpeed", 55, 0, 180);

        ensurePlateMedia(c, "05_vintage_car.jpg", { pad: 15, applyBackdropOptics: true, defBlur: 4, defDark: 25 });

        var barH = Math.round(u * 0.14);
        var barY = Math.round(c.height * 0.82);
        var bar = addShapeLayer(c, { kind: "rect", name: "News Headline Bar", size: [c.width, barH], fill: cBg, position: [cx, barY] });
        maybeDropShadow(bar, true);

        var tickH = Math.round(u * 0.065);
        var tickY = barY + Math.round(barH * 0.5 + tickH * 0.5);
        addShapeLayer(c, { kind: "rect", name: "News Ticker Strip", size: [c.width, tickH], fill: "#1E293B", position: [cx, tickY] });

        var bW = Math.round(u * 0.18);
        var bX = Math.round(c.width * 0.05 + bW * 0.5);
        addShapeLayer(c, { kind: "rounded", name: "LIVE Pill", size: [bW, Math.round(barH * 0.62)], fill: acc, position: [bX, barY] });
        addTextLayer(c, { text: vStr("badgeText", "LIVE"), name: "LIVE Text", position: [bX, barY + Math.round(barH * 0.10)], size: Math.max(8, Math.round(u * 0.036)), fill: "#FFFFFF", justify: "center" });

        addTextLayer(c, { text: vStr("headline", "STUDIO SUITE 2.0 RELEASED"), name: "Breaking Headline", position: [bX + bW * 0.65, barY + Math.round(barH * 0.12)], size: Math.max(9, Math.round(u * 0.044)), fill: ink, justify: "left" });

        var tkTxt = addTextLayer(c, { text: vStr("subline", "OPEN SOURCE WASM • CAPTIONKIT • SOUNDKIT • MOTIONKIT"), name: "Ticker Marquee", position: [c.width * 0.15, tickY + Math.round(tickH * 0.22)], size: Math.max(8, Math.round(tickH * 0.50)), fill: "#E2E8F0", justify: "left" });
        if (tkTxt && spd > 0 && tkTxt.transform.position.canSetExpression) {
          tkTxt.transform.position.expression = "[value[0] - time * " + spd + ", value[1]];";
        }
        return "Created MOGRTKit Modular Breaking News Ticker.";
      }
    },
    {
      id: "tpl_mogrt_cta_endcard",
      name: "MOGRTKit Creator Endscreen Card",
      category: "Templates",
      kind: "box",
      role: "Template (MOGRTKit)",
      colors: [C.accent, C.mint],
      desc: "Clean 2-slot outro endcard pairing twin media thumbnail previews above a glowing creator Subscribe CTA pill.",
      guide: {
        summary: "Instant modular YouTube & Reels endscreen holding viewers onto your next two recommended videos.",
        layersInfo: "Dark Blurred Backdrop + Dual Framed Next-Video Preview Slots + Header + Glowing Subscribe / Follow Pill.",
        howToUse: "Customize CTA Header, Channel Tag, Accent/Text colors, Pop Speed x & pin both Next Video Slots A & B.",
        proTip: "Drop in two high-contrast video thumbnails via Media Slots A/B to lock viewers into bingeing your playlist!"
      },
      schema: [
        fText("headline", "Outro Header", "WATCH NEXT"),
        fText("subline", "Channel CTA Pill", "@YOURHANDLE • SUBSCRIBE"),
        fColor("accentColor", "Frame & CTA Color", "#38BDF8"),
        fColor("textColor", "Headline Color", "#F8FAFC"),
        fNum("animSpeed", "Pop Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Card Shadows", true),
        fMedia("mediaPath", "Next Clip Slot A"),
        fMedia("mediaPath2", "Next Clip Slot B")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.48;
        var acc = vColHex("accentColor", "#38BDF8");

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 74 });

        addTextLayer(c, { text: vStr("headline", "WATCH NEXT"), name: "Endcard Header", position: [cx, cy - Math.round(u * 0.24)], size: Math.max(11, Math.round(u * 0.062)), fill: vColHex("textColor", "#F8FAFC"), justify: "center" });

        var cw = Math.round(u * 0.40);
        var ch = Math.round(u * 0.28);
        var gap = Math.round(u * 0.04);
        var slots = [resolveMediaSlot("mediaPath", "01_neon_tokyo.jpg"), resolveMediaSlot("mediaPath2", "03_mountain_golden.jpg")];
        for (var i = 0; i < 2; i++) {
          var ph = importMediaToComp(c, slots[i], false);
          if (!ph) continue;
          ph.name = "Outro Thumbnail " + (i + 1);
          fitBox(ph, cw, ch);
          var baseSc = ph.transform.scale.value;
          var tx = cx + (i === 0 ? -1 : 1) * Math.round(cw * 0.5 + gap * 0.5);
          ph.transform.position.setValue([tx, cy]);
          var dt = t0 + speedDur(i * 0.10);
          ph.transform.scale.setValueAtTime(t0, [0, 0]);
          ph.transform.scale.setValueAtTime(dt, [baseSc[0] * 0.72, baseSc[1] * 0.72]);
          ph.transform.scale.setValueAtTime(dt + speedDur(0.32), [baseSc[0], baseSc[1]]);
          easeAll(ph.transform.scale, 86, 76);
          maybeDropShadow(ph, true);
        }

        var pillY = cy + Math.round(u * 0.24);
        var pill = addShapeLayer(c, { kind: "rounded", name: "Outro CTA Pill", size: [Math.round(u * 0.68), Math.round(u * 0.12)], fill: "#0F172A", stroke: acc, strokeWidth: 2, position: [cx, pillY] });
        maybeOuterGlow(pill, true);
        addTextLayer(c, { text: vStr("subline", "@YOURHANDLE • SUBSCRIBE"), name: "Outro Handle", position: [cx, pillY + Math.round(u * 0.014)], size: Math.max(9, Math.round(u * 0.036)), fill: acc, justify: "center" });

        return "Created MOGRTKit Creator Endscreen Card.";
      }
    },
    {
      id: "tpl_mogrt_chapter_pack",
      name: "MOGRTKit Chapter Bumper Divider",
      category: "Templates",
      kind: "box",
      role: "Template (MOGRTKit)",
      colors: [C.amber, C.text],
      desc: "Oversized transparent chapter index numeral + crisp section headline & animated timeline progress bar.",
      guide: {
        summary: "Breaks long tutorials, video essays, and courses into clean chapter beats for higher viewer retention.",
        layersInfo: "Blurred dim plate + Oversized Translucent Index Number + Bold Topic Title + Animated Progress Rule Bar.",
        howToUse: "Enter Chapter Number ('01'), Section Title, Tagline, Accent/Text colors, Blur/Dim %, Speed x & Optional Footage.",
        proTip: "Duplicate across chapters 01, 02, 03 and pair each with SoundKit Whoosh SFX!"
      },
      schema: [
        fText("chapterNum", "Chapter Number", "01"),
        fText("headline", "Section Topic", "THE HOOK"),
        fText("subline", "Context Label", "MODULE ARCHITECTURE"),
        fColor("accentColor", "Number & Bar Accent", "#F59E0B"),
        fColor("textColor", "Topic Ink Color", "#FFFFFF"),
        fNum("bgBlur", "Backdrop Blur px", 20, 0, 80, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 74, 0, 95, 2, "Effects & Polish"),
        fNum("animSpeed", "Bumper Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Backdrop Plate")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var acc = vColHex("accentColor", "#F59E0B");
        var ink = vColHex("textColor", "#FFFFFF");

        ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 20, defDark: 74 });

        var bigNum = addTextLayer(c, { text: vStr("chapterNum", "01"), name: "Chapter Big Index", position: [cx, cy - Math.round(u * 0.04)], size: Math.max(24, Math.round(u * 0.32)), fill: acc, justify: "center" });
        if (bigNum) {
          bigNum.transform.opacity.setValue(24);
          bigNum.transform.scale.setValueAtTime(t0, [85, 85]);
          bigNum.transform.scale.setValueAtTime(t0 + speedDur(0.55), [102, 102]);
          easeAll(bigNum.transform.scale, 82, 76);
        }

        var tSub = addTextLayer(c, { text: vStr("subline", "MODULE ARCHITECTURE"), name: "Chapter Tagline", position: [cx, cy - Math.round(u * 0.08)], size: Math.max(8, Math.round(u * 0.032)), fill: acc, justify: "center" });
        var tHd = addTextLayer(c, { text: vStr("headline", "THE HOOK"), name: "Chapter Headline", position: [cx, cy + Math.round(u * 0.04)], size: Math.max(12, Math.round(u * 0.088)), fill: ink, justify: "center" });
        if (tHd) {
          maybeDropShadow(tHd, true);
          tHd.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.10)]);
          tHd.transform.position.setValueAtTime(t0 + speedDur(0.38), [cx, cy + Math.round(u * 0.04)]);
          easeAll(tHd.transform.position, 88, 76);
        }

        var bar = addShapeLayer(c, { kind: "rounded", name: "Chapter Progress Bar", size: [Math.round(u * 0.52), Math.max(4, Math.round(u * 0.012))], fill: acc, position: [cx, cy + Math.round(u * 0.14)] });
        if (bar) {
          bar.transform.scale.setValueAtTime(t0, [0, 100]);
          bar.transform.scale.setValueAtTime(t0 + speedDur(0.45), [100, 100]);
          easeAll(bar.transform.scale, 88, 76);
          maybeOuterGlow(bar, true);
        }
        return "Created MOGRTKit Chapter Bumper Divider.";
      }
    },
    {
      id: "tpl_saber_neon_outline_logo",
      name: "Saber Ignited Neon Energy Headline",
      category: "Templates",
      kind: "neon",
      role: "Template (Saber)",
      colors: [C.accent, C.pink],
      desc: "Dark atmospheric stage igniting bold centered display typography with Video Copilot Saber white-hot plasma contours & star glints.",
      guide: {
        summary: "Showcase template wrapping a blazing Saber contour energy beam cleanly around crisp hollow/neon typography.",
        layersInfo: "Dim blurred backdrop + Bold Centered Headline powered by ecfx.saber-energy.wasm + ecfx.sapphire-glint highlights + Subline.",
        howToUse: "Customize Headline, Tagline, Energy Preset, Saber Beam Color, Core Size px, Glow Spread %, Scale % & Backdrop Media.",
        proTip: "Switch Energy Preset to 'Plasma Fire' with orange tint (#FB923C) for explosive gaming intro hooks!"
      },
      schema: [
        fText("headline", "Saber Hero Text", "IGNITION"),
        fText("subline", "Tagline Below", "HIGH-VOLTAGE ENERGY"),
        fSel("style", "Energy Preset", "Electric Saber", ["Electric Saber", "Plasma Fire", "Neon Tracery", "Arc Lightning"], "Effects & Polish"),
        fColor("beamColor", "Saber Energy Color", "#38BDF8"),
        fNum("coreSize", "White-Hot Core px", 6, 1, 20, 1, "Effects & Polish"),
        fNum("glowSpread", "Glow Spread %", 125, 20, 180, 5, "Effects & Polish"),
        fNum("fontScale", "Title Scale %", 108, 55, 190, 5, "Layout & Motion"),
        fNum("animSpeed", "Ignite Speed x", 1.1, 0.3, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Dark Backdrop Media")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.49;
        var sIdx = vSelIndex("style", ["Electric Saber", "Plasma Fire", "Neon Tracery", "Arc Lightning"], 0);
        var bCol = vColRgba("beamColor", "#38BDF8");

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 80 });

        var tMain = addTextLayer(c, {
          text: vStr("headline", "IGNITION"),
          name: "Saber Ignited Headline",
          position: [cx, cy],
          size: Math.max(14, Math.round(u * 0.115 * fontScaleFactor())),
          fill: "#09090B",
          stroke: "#FFFFFF",
          applyStroke: true,
          strokeWidth: 3,
          strokeOverFill: true,
          justify: "center"
        });
        if (tMain) {
          var sb = safeAddEffect(tMain, "ecfx.saber-energy", {
            1: sIdx,
            2: vNum("coreSize", 6, 1, 20),
            3: vNum("glowSpread", 125, 20, 180),
            4: 22,
            5: bCol,
            6: 48
          });
          sb.property(3).setValueAtTime(t0, 0);
          sb.property(3).setValueAtTime(t0 + speedDur(0.45), vNum("glowSpread", 125, 20, 180));
          easeAll(sb.property(3), 86, 76);
          tMain.transform.scale.setValueAtTime(t0, [84, 84]);
          tMain.transform.scale.setValueAtTime(t0 + speedDur(0.38), [100, 100]);
          easeAll(tMain.transform.scale, 86, 76);
        }

        var subStr = vStr("subline", "HIGH-VOLTAGE ENERGY");
        if (subStr) {
          addTextLayer(c, { text: subStr, name: "Saber Subline", position: [cx, cy + Math.round(u * 0.13)], size: Math.max(8, Math.round(u * 0.032)), fill: vColHex("beamColor", "#38BDF8"), justify: "center" });
        }
        return "Created Saber Ignited Neon Energy Headline.";
      }
    },
    {
      id: "tpl_camera_3d_multiview_stage",
      name: "Smooth 3D Multi-Plane Camera Stage",
      category: "Templates",
      kind: "clones",
      role: "Template (3D Camera)",
      colors: [C.mint, C.accent],
      desc: "True Z-depth 3D parallax showcase placing Backdrop, Midground Photo Card & Foreground Title across 3 planes with Zero-Anchor Orbit Camera.",
      guide: {
        summary: "Instant multi-layer 3D depth playground engineered for buttery smooth parallax camera orbits, dolly pushes & DOF focus.",
        layersInfo: "3 True 3D Z-Planes (Backdrop @ Z+280, Framed Card @ Z=0, Floating Headline @ Z-160) + 0-Anchor Orbit Null + 35mm DOF Camera.",
        howToUse: "Customize Foreground Headline, Eyebrow, Camera Yaw/Dolly/Speed, Shallow DOF toggle, Multi-View Layout & Photo Slot.",
        proTip: "Enable '2-View (Cam + Top)' in the Multi-View dropdown to see all 3 Z planes clearly inside EffectCraft!"
      },
      schema: [
        fText("eyebrow", "Top Kicker", "SPATIAL PARALLAX"),
        fText("headline", "Foreground 3D Title", "DEPTH STAGE"),
        fColor("accentColor", "Frame & Accent Color", "#38BDF8"),
        fColor("textColor", "Title Color", "#FFFFFF"),
        fSel("viewLayout", "EffectCraft Multi-View", "Keep Current", ["Keep Current", "2-View (Cam + Top)", "4-View Quad"], "Layout & Motion"),
        fNum("orbitYaw", "Smooth Orbit Yaw deg", 22, -90, 90, 2, "Layout & Motion"),
        fNum("dollyZ", "Dolly Push Z px", 240, -250, 500, 20, "Layout & Motion"),
        fBool("enableDof", "Shallow Cinema DOF", true, "Effects & Polish"),
        fNum("animSpeed", "Glide Speed x", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Midground Framed Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var acc = vColHex("accentColor", "#38BDF8");
        var ink = vColHex("textColor", "#FFFFFF");
        var vMode = vSelIndex("viewLayout", ["Keep Current", "2-View (Cam + Top)", "4-View Quad"], 0);

        c.layers.addSolid([0.04, 0.05, 0.09], "Stage Background Fill", c.width, c.height, 1, c.duration);
        var bg = c.layers.addSolid([0.05, 0.07, 0.12], "Z+280 Far Stage", c.width, c.height, 1, c.duration);
        bg.threeDLayer = true;
        bg.transform.position.setValue([cx, cy, 280]);
        bg.transform.scale.setValue([215, 215]);

        var card = importMediaToComp(c, resolveMediaSlot("mediaPath", "02_leica_camera.jpg"), false);
        if (card) {
          card.name = "Z=0 Midground Hero Card";
          fitBox(card, Math.round(u * 0.56), Math.round(u * 0.72));
          card.threeDLayer = true;
          card.transform.position.setValue([cx, cy, 0]);
          maybeDropShadow(card, true);
        }

        var tFront = addTextLayer(c, { text: vStr("headline", "DEPTH STAGE"), name: "Z-160 Foreground Title", position: [cx, cy + Math.round(u * 0.24)], size: Math.max(12, Math.round(u * 0.088)), fill: ink, justify: "center" });
        if (tFront) {
          tFront.threeDLayer = true;
          tFront.transform.position.setValue([cx, cy + Math.round(u * 0.24), -140]);
          maybeDropShadow(tFront, true);
        }
        var tEye = addTextLayer(c, { text: vStr("eyebrow", "SPATIAL PARALLAX"), name: "Z-80 Kicker", position: [cx, cy - Math.round(u * 0.34)], size: Math.max(9, Math.round(u * 0.036)), fill: acc, justify: "center" });
        if (tEye) {
          tEye.threeDLayer = true;
          tEye.transform.position.setValue([cx, cy - Math.round(u * 0.34), -80]);
        }

        var camDist = Math.round(c.width * 1.15);
        var rig = addNullRig(c, cx, cy, "3D Stage Orbit Null");
        rig.threeDLayer = true;
        rig.transform.position.setValue([cx, cy, 0]);

        var camRes = app.run("layer.newCamera", { name: "3D Stage Cinema Cam", preset: "35mm", type: "twoNode", position: [cx, cy, -camDist], poi: [cx, cy, 0] });
        var cam = findLayerByIdOrName(c, camRes && camRes.layer, "3D Stage Cinema Cam");
        var dur = speedDur(1.9);
        if (cam) {
          cam.parent = rig;
          try {
            cam.transform.anchorPoint.setValue([0, 0, 0]);
            cam.transform.position.setValueAtTime(t0, [0, 0, -camDist]);
            cam.transform.position.setValueAtTime(t0 + dur, [0, 0, Math.min(-180, -camDist + vNum("dollyZ", 240, -250, 500))]);
            easeAll(cam.transform.position, 82, 82);
            if (vBool("enableDof", true)) {
              var opt = cam.property("ADBE Camera Options Group");
              opt.property("ADBE Camera Depth of Field").setValue(1);
              opt.property("ADBE Camera Aperture").setValue(36);
              opt.property("ADBE Camera Focus Distance").setValue(camDist);
              app.run("camera.linkFocusToPoi", { comp: c.id, camera: cam.id });
            }
          } catch (ignore) {}
        }

        var yaw = vNum("orbitYaw", 22, -90, 90);
        try {
          rig.transform.yRotation.setValueAtTime(t0, -yaw * 0.5);
          rig.transform.yRotation.setValueAtTime(t0 + dur, yaw * 0.5);
          easeAll(rig.transform.yRotation, 82, 82);
        } catch (ignore) {}

        if (vMode > 0) {
          try { app.run("view.layout", { views: vMode === 1 ? 2 : 4 }); } catch (ignore) {}
        }
        return "Created Smooth 3D Multi-Plane Camera Stage.";
      }
    },
    {
      id: "tpl_instagram_reel_overlay",
      name: "Viral Reel / Shorts Social Post HUD",
      category: "Templates",
      kind: "social",
      role: "Template (Social UI)",
      colors: [C.pink, C.accent],
      desc: "Full Instagram Reels / Shorts overlay with top handle & Follow pill, animated bottom progress bar & heart/comment engagement metrics.",
      guide: {
        summary: "Turns any raw vertical video or photo into an authentic viral Reels / TikTok post HUD with Follow badge and animated scrubber progress bar.",
        layersInfo: "Fitted Background Clip + Top Dark Gradient Bar + Creator Handle & Follow Pill + Side Likes/Comments Stack + Animated Bottom Progress Scrubber.",
        howToUse: "Enter your @Handle, Caption hook, Likes & Comments counts, Accent color & drop your video/photo into Main Video / Clip.",
        proTip: "Great for mocking up viral hook ads, portfolio reels, or before/after social proof breakdowns!"
      },
      schema: [
        fText("handle", "Creator Handle", "@creator.studio"),
        fText("headline", "Bottom Reel Caption", "Wait till the end for this transition!"),
        fText("likesTxt", "Likes Count", "148K"),
        fText("commentsTxt", "Comments Count", "2.4K"),
        fColor("accentColor", "Follow & Progress Color", "#EC4899"),
        fColor("textColor", "UI Text Color", "#FFFFFF"),
        fNum("bgBlur", "Optional Bg Blur px", 0, 0, 40, 2, "Effects & Polish"),
        fNum("bgDark", "Subtle Edge Dim %", 18, 0, 75, 2, "Effects & Polish"),
        fNum("animSpeed", "Progress Speed", 1.0, 0.3, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "HUD Drop Shadows", true),
        fMedia("mediaPath", "Main Reel Clip / Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var acc = vColHex("accentColor", "#EC4899");
        var ink = vColHex("textColor", "#FFFFFF");

        ensurePlateMedia(c, "04_street_portrait.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 0, defDark: 18 });

        var headerY = Math.round(c.height * 0.085);
        var avatar = addShapeLayer(c, { kind: "ellipse", name: "Profile Ring", size: [Math.round(u * 0.095), Math.round(u * 0.095)], fill: "#111827", stroke: acc, strokeWidth: 3, position: [Math.round(c.width * 0.13), headerY] });
        if (avatar) maybeDropShadow(avatar, true);

        addTextLayer(c, { text: vStr("handle", "@creator.studio"), name: "Creator Handle", position: [Math.round(c.width * 0.21), headerY + Math.round(u * 0.012)], size: Math.max(10, Math.round(u * 0.042)), fill: ink, justify: "left" });

        var followBtn = addShapeLayer(c, { kind: "rounded", name: "Follow Pill", size: [Math.round(u * 0.20), Math.round(u * 0.068)], fill: acc, stroke: "#FFFFFF", strokeWidth: 1.5, position: [Math.round(c.width * 0.80), headerY] });
        if (followBtn) {
          followBtn.transform.scale.setValueAtTime(t0, [75, 75]);
          followBtn.transform.scale.setValueAtTime(t0 + speedDur(0.24), [108, 108]);
          followBtn.transform.scale.setValueAtTime(t0 + speedDur(0.38), [100, 100]);
          easeAll(followBtn.transform.scale, 86, 76);
        }
        addTextLayer(c, { text: "FOLLOW", name: "Follow Label", position: [Math.round(c.width * 0.80), headerY + Math.round(u * 0.010)], size: Math.max(8, Math.round(u * 0.028)), fill: "#FFFFFF", justify: "center" });

        var sideX = Math.round(c.width * 0.87);
        var likeY = Math.round(c.height * 0.68);
        var hPill = addShapeLayer(c, { kind: "ellipse", name: "Like Badge", size: [Math.round(u * 0.092), Math.round(u * 0.092)], fill: "#0F172A", stroke: acc, strokeWidth: 2, position: [sideX, likeY] });
        if (hPill) hPill.transform.opacity.setValue(85);
        addTextLayer(c, { text: "LIKES " + vStr("likesTxt", "148K"), name: "Likes Label", position: [sideX, likeY + Math.round(u * 0.072)], size: Math.max(7, Math.round(u * 0.024)), fill: ink, justify: "center" });

        var comY = Math.round(c.height * 0.78);
        var cPill = addShapeLayer(c, { kind: "ellipse", name: "Comment Badge", size: [Math.round(u * 0.092), Math.round(u * 0.092)], fill: "#0F172A", stroke: "#38BDF8", strokeWidth: 2, position: [sideX, comY] });
        if (cPill) cPill.transform.opacity.setValue(85);
        addTextLayer(c, { text: "CMTS " + vStr("commentsTxt", "2.4K"), name: "Comments Label", position: [sideX, comY + Math.round(u * 0.072)], size: Math.max(7, Math.round(u * 0.024)), fill: ink, justify: "center" });

        addTextLayer(c, { text: vStr("headline", "Wait till the end for this transition!"), name: "Reel Bottom Caption", position: [Math.round(c.width * 0.08), Math.round(c.height * 0.86)], size: Math.max(10, Math.round(u * 0.038)), fill: ink, stroke: "#09090B", applyStroke: true, strokeWidth: 3, strokeOverFill: false, justify: "left" });

        var barY = Math.round(c.height * 0.935);
        var trackW = Math.round(c.width * 0.88);
        var track = addShapeLayer(c, { kind: "rect", name: "Scrubber Track", size: [trackW, 6], fill: "#334155", position: [cx, barY] });
        if (track) track.transform.opacity.setValue(65);
        var prog = addShapeLayer(c, { kind: "rect", name: "Scrubber Fill", size: [trackW, 6], fill: acc, position: [cx - trackW * 0.5, barY] });
        if (prog) {
          prog.transform.anchorPoint.setValue([-trackW * 0.5, 0]);
          prog.transform.position.setValue([cx - trackW * 0.5, barY]);
          prog.transform.scale.setValueAtTime(t0, [2, 100]);
          prog.transform.scale.setValueAtTime(Math.min(c.duration, t0 + speedDur(3.0)), [100, 100]);
        }
        return "Created Viral Reel / Shorts Social Post HUD.";
      }
    },
    {
      id: "tpl_google_search_bar",
      name: "Search Engine Bar Type Reveal",
      category: "Templates",
      kind: "ui",
      role: "Template (Hook / Search)",
      colors: [C.accent, [0.97, 0.98, 1.0, 1]],
      desc: "Clean glowing search bar floating over dimmed video with animated query text, lens ring icon & bounce pop.",
      guide: {
        summary: "Popular creator storytelling hook showing someone typing a mystery question or trending topic into a glowing search bar.",
        layersInfo: "Dimmed Blurred Video/Photo + Glossy Rounded Search Pill + Lens Icon + Typewriter Search Query + Bottom Sub-Badge.",
        howToUse: "Type your Search Query & Top Tagline, pick Light or Dark pill theme, Accent Glow, Speed & optional Background Media.",
        proTip: "Pair with Mechanical Keyboard Tick SFX from SoundKit while the search bar slides open!"
      },
      schema: [
        fText("headline", "Search Query Text", "how top creators edit 10x faster"),
        fText("tag", "Top Context Label", "MOST SEARCHED TODAY"),
        fSel("theme", "Search Bar Theme", "Clean White Pill", ["Clean White Pill", "Dark Glass Pill"], "Colors"),
        fColor("accentColor", "Ring & Glow Accent", "#38BDF8"),
        fNum("cardScale", "Bar Size %", 100, 60, 160, 5, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 22, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 58, 0, 88, 2, "Effects & Polish"),
        fNum("animSpeed", "Typing Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "3D Pill Shadow", true),
        fBool("enableGlow", "Outer Neon Glow", true),
        fMedia("mediaPath", "Background Photo / Clip")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var scF = cardScaleFactor();
        var isDark = vSelIndex("theme", ["Clean White Pill", "Dark Glass Pill"], 0) === 1;
        var acc = vColHex("accentColor", "#38BDF8");

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 22, defDark: 58 });

        var rig = addNullRig(c, cx, cy, "Search Bar Rig");
        var bw = Math.round(u * 0.84 * scF);
        var bh = Math.round(u * 0.145 * scF);
        var pill = addShapeLayer(c, {
          kind: "rounded",
          name: "Search Pill Box",
          size: [bw, bh],
          fill: isDark ? "#0F172A" : "#FFFFFF",
          stroke: acc,
          strokeWidth: 2.5
        });
        pill.parent = rig;
        pill.transform.position.setValue([0, 0]);
        maybeDropShadow(pill, true);
        maybeOuterGlow(pill, true);

        var lens = addShapeLayer(c, { kind: "ellipse", name: "Magnifier Lens", size: [Math.round(bh * 0.42), Math.round(bh * 0.42)], fill: false, stroke: acc, strokeWidth: 3.5 });
        if (lens) {
          lens.parent = rig;
          lens.transform.position.setValue([-bw * 0.41, 0]);
        }

        var query = vStr("headline", "how top creators edit 10x faster");
        var qTxt = addTextLayer(c, { text: query, name: "Search Query", size: Math.max(9, Math.round(bh * 0.30)), fill: isDark ? "#F8FAFC" : "#0F172A", justify: "left" });
        qTxt.parent = rig;
        qTxt.transform.position.setValue([-bw * 0.33, Math.round(bh * 0.08)]);
        safeSetTextExpression(qTxt, "var s = value; var n = Math.floor(Math.max(0, time - " + t0.toFixed(2) + ") * " + (18 * vNum("animSpeed", 1.0, 0.4, 2.5)).toFixed(1) + "); var cur = (Math.floor(time * 2.5) % 2 === 0) ? '|' : ''; s.substr(0, Math.min(s.length, n)) + (n <= s.length ? cur : '');");

        var eye = addTextLayer(c, { text: vStr("tag", "MOST SEARCHED TODAY"), name: "Search Tagline", size: Math.max(8, Math.round(bh * 0.24)), fill: acc, justify: "center" });
        eye.parent = rig;
        eye.transform.position.setValue([0, -Math.round(bh * 0.85)]);

        rig.transform.scale.setValueAtTime(t0, [68, 68]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.26), [104, 104]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.40), [100, 100]);
        easeAll(rig.transform.scale, 86, 78);
        return "Created Search Engine Bar Type Reveal.";
      }
    },
    {
      id: "tpl_iphone_timer_lockscreen",
      name: "Mobile Lockscreen Time & Alert",
      category: "Templates",
      kind: "ui",
      role: "Template (Mobile UI)",
      colors: [C.cyan, C.accent],
      desc: "Clean iPhone lockscreen clock header (10:42 · Monday) with a frosted alert notification sliding down over aesthetic wallpaper.",
      guide: {
        summary: "Instant smartphone wallpaper lockscreen intro seen in day-in-the-life vlogs, SaaS announcements, and productivity reels.",
        layersInfo: "Blurred Aesthetic Wallpaper + Big Lockscreen Clock + Date Kicker + Frosted Alert Card sliding smoothly into center.",
        howToUse: "Customize Time text, Date line, Alert Title & Message, Card Color, and Background Media.",
        proTip: "Drop in Glass Push Notification Ping SFX from SoundKit right as the banner slides in!"
      },
      schema: [
        fText("clockTxt", "Lockscreen Clock", "10:42"),
        fText("dateTxt", "Date Line", "MONDAY, DECEMBER 14"),
        fText("headline", "Alert App / Sender", "REMINDER"),
        fText("subtitle", "Alert Message", "Upload tonight's viral edit at 7 PM"),
        fColor("cardColor", "Alert Card Tint", "#0F172A"),
        fColor("accentColor", "Time / Accent Tint", "#38BDF8"),
        fNum("bgBlur", "Wallpaper Blur px", 10, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Wallpaper Dim %", 42, 0, 85, 2, "Effects & Polish"),
        fNum("animSpeed", "Slide Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Glass Shadows", true),
        fMedia("mediaPath", "Lockscreen Wallpaper Media")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var acc = vColHex("accentColor", "#38BDF8");

        ensurePlateMedia(c, "03_mountain_golden.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 10, defDark: 42 });

        var dt = addTextLayer(c, { text: vStr("dateTxt", "MONDAY, DECEMBER 14"), name: "Lock Date", position: [cx, Math.round(c.height * 0.16)], size: Math.max(9, Math.round(u * 0.032)), fill: "#E2E8F0", justify: "center" });
        if (dt) maybeDropShadow(dt, true);

        var clk = addTextLayer(c, { text: vStr("clockTxt", "10:42"), name: "Lock Clock", position: [cx, Math.round(c.height * 0.27)], size: Math.max(24, Math.round(u * 0.175)), fill: "#FFFFFF", justify: "center" });
        if (clk) maybeDropShadow(clk, true);

        var cardY = Math.round(c.height * 0.54);
        var rig = addNullRig(c, cx, cardY, "Lock Alert Rig");
        var bw = Math.round(u * 0.80);
        var bh = Math.round(u * 0.21);
        var card = addShapeLayer(c, { kind: "rounded", name: "Frosted Lock Alert", size: [bw, bh], fill: vColHex("cardColor", "#0F172A"), stroke: acc, strokeWidth: 1.5 });
        card.parent = rig;
        card.transform.position.setValue([0, 0]);
        card.transform.opacity.setValue(88);
        maybeDropShadow(card, true);

        var ico = addShapeLayer(c, { kind: "rounded", name: "Alert Icon", size: [Math.round(bh * 0.44), Math.round(bh * 0.44)], fill: acc });
        if (ico) { ico.parent = rig; ico.transform.position.setValue([-bw * 0.39, 0]); }

        var t1 = addTextLayer(c, { text: vStr("headline", "REMINDER"), name: "Alert Sender", size: Math.max(9, Math.round(bh * 0.19)), fill: acc, justify: "left" });
        t1.parent = rig; t1.transform.position.setValue([-bw * 0.28, -Math.round(bh * 0.12)]);

        var t2 = addTextLayer(c, { text: vStr("subtitle", "Upload tonight's viral edit at 7 PM"), name: "Alert Body", size: Math.max(8, Math.round(bh * 0.165)), fill: "#F8FAFC", justify: "left" });
        t2.parent = rig; t2.transform.position.setValue([-bw * 0.28, Math.round(bh * 0.18)]);

        rig.transform.position.setValueAtTime(t0, [cx, cardY - Math.round(u * 0.14)]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.38), [cx, cardY]);
        easeAll(rig.transform.position, 88, 76);
        rig.transform.opacity.setValueAtTime(t0, 0);
        rig.transform.opacity.setValueAtTime(t0 + speedDur(0.24), 100);
        return "Created Mobile Lockscreen Time & Alert.";
      }
    },
    {
      id: "tpl_stock_crypto_crash_chart",
      name: "Stock / Crypto Surge & Dip Chart",
      category: "Templates",
      kind: "vox",
      role: "Template (Finance Chart)",
      colors: [C.mint, C.red],
      desc: "Neon animated trading line graph with glowing trim-path trace, grid card, ticker price & percentage pill.",
      guide: {
        summary: "Documentary & finance creator favorite showing explosive market surges or brutal crashes drawing left-to-right across a glowing card.",
        layersInfo: "Dark Backdrop Plate + Glass Chart Card + Subtle Baseline Grid + Glowing Animated Trim-Path Chart Curve + Ticker & Growth Badge.",
        howToUse: "Choose Direction (Bullish Surge Up or Market Crash Down), Ticker Title, Price Stat, Growth Badge & Neon Colors.",
        proTip: "Stack with Metric Counter Ticks SFX and Cinema 808 Drop on the chart peak!"
      },
      schema: [
        fSel("trendMode", "Chart Direction", "Bullish Surge Up", ["Bullish Surge Up", "Market Crash Down"], "Layout & Motion"),
        fText("headline", "Ticker / Metric Title", "CREATOR GROWTH · Q4"),
        fText("priceTxt", "Big Value Readout", "$48,920"),
        fText("pctTxt", "Percentage Badge", "+248.5%"),
        fColor("bullColor", "Surge Green Color", "#10B981"),
        fColor("bearColor", "Crash Red Color", "#EF4444"),
        fColor("cardColor", "Chart Card Color", "#0B1120"),
        fNum("cardScale", "Card Scale %", 100, 60, 150, 5, "Layout & Motion"),
        fNum("animSpeed", "Draw Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableGlow", "Neon Line Glow", true),
        fMedia("mediaPath", "Optional Backdrop Scene")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var scF = cardScaleFactor();
        var isCrash = vSelIndex("trendMode", ["Bullish Surge Up", "Market Crash Down"], 0) === 1;
        var lineCol = isCrash ? vColHex("bearColor", "#EF4444") : vColHex("bullColor", "#10B981");

        ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 18, defDark: 72 });

        var cw = Math.round(u * 0.80 * scF);
        var ch = Math.round(u * 0.58 * scF);
        var card = addShapeLayer(c, { kind: "rounded", name: "Chart Stage Card", size: [cw, ch], fill: vColHex("cardColor", "#0B1120"), stroke: lineCol, strokeWidth: 1.5, position: [cx, cy] });
        if (card) { card.transform.opacity.setValue(90); maybeDropShadow(card, true); }

        var leftX = cx - cw * 0.40;
        var rightX = cx + cw * 0.40;
        var baseY = cy + ch * 0.25;
        var topY = cy - ch * 0.14;
        var midY = cy + ch * 0.05;
        var verts = isCrash
          ? [[leftX, topY], [cx - cw * 0.18, topY - ch * 0.06], [cx, midY], [cx + cw * 0.18, topY + ch * 0.08], [rightX, baseY + ch * 0.06]]
          : [[leftX, baseY], [cx - cw * 0.18, midY + ch * 0.08], [cx, midY - ch * 0.04], [cx + cw * 0.18, midY + ch * 0.05], [rightX, topY]];

        var lineRes = app.run("shape.newPath", {
          space: "comp",
          vertices: verts,
          closed: false,
          fill: false,
          stroke: lineCol,
          strokeWidth: Math.max(4, Math.round(u * 0.012)),
          name: "Chart Animated Line"
        });
        addTrimAnimation(c, lineRes, t0 + speedDur(0.1), 0.95, false);
        if (lineRes && lineRes.layer) maybeOuterGlow({ id: lineRes.layer }, true);

        addTextLayer(c, { text: vStr("headline", "CREATOR GROWTH · Q4"), name: "Ticker Label", position: [cx - cw * 0.40, cy - ch * 0.36], size: Math.max(8, Math.round(ch * 0.075)), fill: "#94A3B8", justify: "left" });
        addTextLayer(c, { text: vStr("priceTxt", "$48,920"), name: "Big Price Readout", position: [cx - cw * 0.40, cy - ch * 0.22], size: Math.max(14, Math.round(ch * 0.15)), fill: "#FFFFFF", justify: "left" });

        var badge = addShapeLayer(c, { kind: "rounded", name: "Pct Growth Pill", size: [Math.round(cw * 0.28), Math.round(ch * 0.13)], fill: lineCol, position: [cx + cw * 0.26, cy - ch * 0.30] });
        if (badge) {
          badge.transform.scale.setValueAtTime(t0 + speedDur(0.28), [0, 0]);
          badge.transform.scale.setValueAtTime(t0 + speedDur(0.46), [108, 108]);
          badge.transform.scale.setValueAtTime(t0 + speedDur(0.58), [100, 100]);
          easeAll(badge.transform.scale, 86, 76);
        }
        addTextLayer(c, { text: vStr("pctTxt", "+248.5%"), name: "Growth Badge Text", position: [cx + cw * 0.26, cy - ch * 0.27], size: Math.max(9, Math.round(ch * 0.068)), fill: "#09090B", justify: "center" });

        return "Created Stock / Crypto Chart Reveal.";
      }
    },
    {
      id: "tpl_vs_matchup_split",
      name: "Hype 'VS' Dual Matchup Card",
      category: "Templates",
      kind: "clones",
      role: "Template (Comparison)",
      colors: [C.red, C.accent],
      desc: "Two bold comparison panels (Side A vs Side B) with glowing borders and a center 'VS' badge slamming in on impact.",
      guide: {
        summary: "Classic viral 'Before vs After', 'Pro vs Cheap', or character face-off layout splitting the frame between two photos/clips.",
        layersInfo: "Dark Arena Backdrop + Left/Top Red-Framed Slot A + Right/Bottom Blue-Framed Slot B + Center Animated 'VS' Emblem + Labels.",
        howToUse: "Pin two photos/videos into Side A Media & Side B Media, customize names & badge text ('VS'), then hit Apply!",
        proTip: "Drop Anime Slash + Boom SFX right when the VS circle pops into the center!"
      },
      schema: [
        fText("leftTitle", "Side A Label", "OLD WAY"),
        fText("rightTitle", "Side B Label", "PRO WAY"),
        fText("vsTxt", "Center Badge", "VS"),
        fColor("leftColor", "Side A Glow Color", "#EF4444"),
        fColor("rightColor", "Side B Glow Color", "#38BDF8"),
        fNum("animSpeed", "Slam Speed x", 1.1, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "3D Drop Shadows", true),
        fMedia("mediaPath", "Side A Media (Left/Top)"),
        fMedia("mediaPath2", "Side B Media (Right/Bottom)")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var colA = vColHex("leftColor", "#EF4444");
        var colB = vColHex("rightColor", "#38BDF8");
        var isVert = c.height > c.width;

        c.layers.addSolid([0.04, 0.05, 0.08], "VS Arena Matte", c.width, c.height, 1, c.duration);
        var bw = isVert ? Math.round(c.width * 0.78) : Math.round(c.width * 0.42);
        var bh = isVert ? Math.round(c.height * 0.36) : Math.round(c.height * 0.72);
        var p1 = isVert ? [cx, Math.round(c.height * 0.27)] : [Math.round(c.width * 0.27), cy];
        var p2 = isVert ? [cx, Math.round(c.height * 0.73)] : [Math.round(c.width * 0.73), cy];

        var imA = importMediaToComp(c, resolveMediaSlot("mediaPath", "04_street_portrait.jpg"), false);
        if (imA) {
          imA.name = "VS Side A Media";
          fitBox(imA, bw, bh);
          imA.transform.position.setValueAtTime(t0, [p1[0] - (isVert ? 0 : 120), p1[1] - (isVert ? 120 : 0)]);
          imA.transform.position.setValueAtTime(t0 + speedDur(0.32), p1);
          easeAll(imA.transform.position, 86, 76);
          maybeDropShadow(imA, true);
        }
        var frA = addShapeLayer(c, { kind: "rounded", name: "Side A Rim", size: [bw + 8, bh + 8], fill: false, stroke: colA, strokeWidth: 4, position: p1 });
        if (frA) frA.transform.opacity.setValue(90);

        var imB = importMediaToComp(c, resolveMediaSlot("mediaPath2", "01_neon_tokyo.jpg"), false);
        if (imB) {
          imB.name = "VS Side B Media";
          fitBox(imB, bw, bh);
          imB.transform.position.setValueAtTime(t0, [p2[0] + (isVert ? 0 : 120), p2[1] + (isVert ? 120 : 0)]);
          imB.transform.position.setValueAtTime(t0 + speedDur(0.32), p2);
          easeAll(imB.transform.position, 86, 76);
          maybeDropShadow(imB, true);
        }
        var frB = addShapeLayer(c, { kind: "rounded", name: "Side B Rim", size: [bw + 8, bh + 8], fill: false, stroke: colB, strokeWidth: 4, position: p2 });
        if (frB) frB.transform.opacity.setValue(90);

        addTextLayer(c, { text: vStr("leftTitle", "OLD WAY"), name: "Side A Label", position: [p1[0], p1[1] - Math.round(bh * 0.36)], size: Math.max(10, Math.round(u * 0.045)), fill: "#FFFFFF", stroke: colA, applyStroke: true, strokeWidth: 4, strokeOverFill: false, justify: "center" });
        addTextLayer(c, { text: vStr("rightTitle", "PRO WAY"), name: "Side B Label", position: [p2[0], p2[1] + Math.round(bh * 0.42)], size: Math.max(10, Math.round(u * 0.045)), fill: "#FFFFFF", stroke: colB, applyStroke: true, strokeWidth: 4, strokeOverFill: false, justify: "center" });

        var badgeD = Math.round(u * 0.17);
        var vsRig = addNullRig(c, cx, cy, "VS Badge Rig");
        var vsC = addShapeLayer(c, { kind: "ellipse", name: "VS Circle Emblem", size: [badgeD, badgeD], fill: "#09090B", stroke: "#FACC15", strokeWidth: 5 });
        vsC.parent = vsRig;
        maybeDropShadow(vsC, true);
        var vsT = addTextLayer(c, { text: vStr("vsTxt", "VS"), name: "VS Text", size: Math.max(14, Math.round(badgeD * 0.42)), fill: "#FACC15", justify: "center" });
        vsT.parent = vsRig; vsT.transform.position.setValue([0, Math.round(badgeD * 0.14)]);

        vsRig.transform.scale.setValueAtTime(t0 + speedDur(0.18), [220, 220]);
        vsRig.transform.scale.setValueAtTime(t0 + speedDur(0.36), [94, 94]);
        vsRig.transform.scale.setValueAtTime(t0 + speedDur(0.48), [100, 100]);
        easeAll(vsRig.transform.scale, 88, 76);
        return "Created Hype VS Dual Matchup Card.";
      }
    },
    {
      id: "tpl_top3_countdown_list",
      name: "Top 3 Ranked List / Tier Reveal",
      category: "Templates",
      kind: "mograph",
      role: "Template (Listicle / Ranking)",
      colors: [C.amber, C.accent],
      desc: "Animated Top-3 leaderboard stack (#3 Bronze, #2 Silver, #1 Gold) sliding in sequentially over dimmed backdrop.",
      guide: {
        summary: "High-retention Top 3 / Ranked countdown graphic for reviews, tier-lists, and creator recommendations.",
        layersInfo: "Dimmed Backdrop Plate + Header Title + 3 Staggered Tier Cards (#3, #2, #1 Gold Accent) sliding smoothly into position.",
        howToUse: "Enter your List Title and items #3, #2, #1, Gold Accent color & optional Backdrop Photo.",
        proTip: "Pair with Bubble Caption Pop SFX at 0.2s stagger intervals as each rank slides in!"
      },
      schema: [
        fText("headline", "List Header", "TOP 3 EDITING SECRETS"),
        fText("item3", "Rank #3 Text", "#3 · Clean J-Cut Pacing"),
        fText("item2", "Rank #2 Text", "#2 · Audio Riser Sync"),
        fText("item1", "Rank #1 Text (Gold)", "#1 · Smooth Camera Rig"),
        fColor("accentColor", "Gold #1 Color", "#F59E0B"),
        fColor("cardColor", "Row Card Fill", "#0F172A"),
        fNum("bgBlur", "Backdrop Blur px", 20, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 70, 0, 90, 2, "Effects & Polish"),
        fNum("animSpeed", "Stagger Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Row Shadows", true),
        fMedia("mediaPath", "Background Photo / Clip")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var gold = vColHex("accentColor", "#F59E0B");
        var cardBg = vColHex("cardColor", "#0F172A");

        ensurePlateMedia(c, "02_leica_camera.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 20, defDark: 70 });
        addTextLayer(c, { text: vStr("headline", "TOP 3 EDITING SECRETS"), name: "Top 3 Heading", position: [cx, Math.round(c.height * 0.23)], size: Math.max(12, Math.round(u * 0.068)), fill: "#FFFFFF", justify: "center" });

        var rows = [
          { txt: vStr("item3", "#3 · Clean J-Cut Pacing"), col: "#D97706", y: Math.round(c.height * 0.41), delay: 0.0 },
          { txt: vStr("item2", "#2 · Audio Riser Sync"), col: "#94A3B8", y: Math.round(c.height * 0.55), delay: 0.18 },
          { txt: vStr("item1", "#1 · Smooth Camera Rig"), col: gold, y: Math.round(c.height * 0.69), delay: 0.36 }
        ];
        var rw = Math.round(u * 0.78);
        var rh = Math.round(u * 0.13);
        for (var i = 0; i < rows.length; i++) {
          var row = rows[i];
          var rig = addNullRig(c, cx, row.y, "Rank Row Rig " + (3 - i));
          var box = addShapeLayer(c, { kind: "rounded", name: "Rank Box " + (3 - i), size: [rw, rh], fill: cardBg, stroke: row.col, strokeWidth: i === 2 ? 3 : 1.5 });
          box.parent = rig;
          box.transform.position.setValue([0, 0]);
          box.transform.opacity.setValue(92);
          maybeDropShadow(box, true);
          var txt = addTextLayer(c, { text: row.txt, name: "Rank Text " + (3 - i), size: Math.max(10, Math.round(rh * 0.32)), fill: i === 2 ? gold : "#F8FAFC", justify: "center" });
          txt.parent = rig;
          txt.transform.position.setValue([0, Math.round(rh * 0.10)]);

          var d = speedDur(row.delay);
          rig.transform.position.setValueAtTime(t0 + d, [cx - Math.round(u * 0.18), row.y]);
          rig.transform.position.setValueAtTime(t0 + d + speedDur(0.32), [cx, row.y]);
          easeAll(rig.transform.position, 88, 76);
          rig.transform.opacity.setValueAtTime(t0 + d, 0);
          rig.transform.opacity.setValueAtTime(t0 + d + speedDur(0.20), 100);
        }
        return "Created Top 3 Ranked List Reveal.";
      }
    },
    {
      id: "tpl_quiz_poll_card",
      name: "Interactive A / B Quiz Answer Pop",
      category: "Templates",
      kind: "ui",
      role: "Template (Engagement / Quiz)",
      colors: [C.mint, C.accent],
      desc: "Clean Trivia / Poll question card with two options where the winning option pops emerald green at reveal time.",
      guide: {
        summary: "Boost watch time on Shorts/Reels with an instant question poll where the right choice highlights green after a suspense beat.",
        layersInfo: "Blurred BG + Header Question Pill + Option A & Option B Cards + Animated Winning Answer Highlight Surge.",
        howToUse: "Enter Question, Choice A, Choice B, select Correct Option (A or B), Accent Color & optional Background Media.",
        proTip: "Put 'Suspense Clock Ticks' right before the highlight pop, and 'Correct Cha-Ching Bell' right on the green reveal!"
      },
      schema: [
        fText("headline", "Quiz Question", "WHICH CAMERA LENS GIVES BLUR?"),
        fText("optA", "Option A", "A · 24mm Wide Angle"),
        fText("optB", "Option B", "B · 85mm Portrait Telephoto"),
        fSel("correct", "Correct Choice", "Option B", ["Option A", "Option B"], "Layout & Motion"),
        fColor("winColor", "Winner Highlight Color", "#10B981"),
        fColor("cardColor", "Question Card Color", "#0F172A"),
        fNum("bgBlur", "Backdrop Blur px", 20, 0, 60, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 66, 0, 90, 2, "Effects & Polish"),
        fNum("animSpeed", "Reveal Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Background Media")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var winHex = vColHex("winColor", "#10B981");
        var bgHex = vColHex("cardColor", "#0F172A");
        var winIdx = vSelIndex("correct", ["Option A", "Option B"], 1);

        ensurePlateMedia(c, "05_vintage_car.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 20, defDark: 66 });

        var qw = Math.round(u * 0.80);
        var qh = Math.round(u * 0.18);
        var qBox = addShapeLayer(c, { kind: "rounded", name: "Quiz Question Card", size: [qw, qh], fill: bgHex, stroke: "#38BDF8", strokeWidth: 2, position: [cx, Math.round(c.height * 0.34)] });
        if (qBox) maybeDropShadow(qBox, true);
        addTextLayer(c, { text: vStr("headline", "WHICH CAMERA LENS GIVES BLUR?"), name: "Quiz Question", position: [cx, Math.round(c.height * 0.345)], size: Math.max(9, Math.round(qh * 0.205)), fill: "#FFFFFF", justify: "center" });

        var opts = [
          { txt: vStr("optA", "A · 24mm Wide Angle"), y: Math.round(c.height * 0.53), isWin: winIdx === 0 },
          { txt: vStr("optB", "B · 85mm Portrait Telephoto"), y: Math.round(c.height * 0.65), isWin: winIdx === 1 }
        ];
        var ow = Math.round(u * 0.74);
        var oh = Math.round(u * 0.125);
        for (var i = 0; i < opts.length; i++) {
          var op = opts[i];
          var box = addShapeLayer(c, { kind: "rounded", name: "Quiz Choice " + (i === 0 ? "A" : "B"), size: [ow, oh], fill: op.isWin ? "#064E3B" : "#1E293B", stroke: op.isWin ? winHex : "#475569", strokeWidth: op.isWin ? 3 : 1.5, position: [cx, op.y] });
          if (box && op.isWin) {
            box.transform.scale.setValueAtTime(t0 + speedDur(0.75), [100, 100]);
            box.transform.scale.setValueAtTime(t0 + speedDur(0.92), [108, 108]);
            box.transform.scale.setValueAtTime(t0 + speedDur(1.06), [102, 102]);
            easeAll(box.transform.scale, 86, 76);
            maybeOuterGlow(box, true);
          }
          addTextLayer(c, { text: (op.isWin ? "[OK] " : "") + op.txt, name: "Choice Text " + (i === 0 ? "A" : "B"), position: [cx, op.y + Math.round(oh * 0.11)], size: Math.max(9, Math.round(oh * 0.30)), fill: op.isWin ? winHex : "#E2E8F0", justify: "center" });
        }
        return "Created Interactive A / B Quiz Answer Pop.";
      }
    },
    {
      id: "tpl_passport_boarding_pass",
      name: "Travel Vlog Boarding Pass Card",
      category: "Templates",
      kind: "paper",
      role: "Template (Travel / Sam Kolder)",
      colors: [[0.96, 0.94, 0.89, 1], C.accent],
      desc: "Crisp perforated airline boarding pass ticket (NYC -> TYO, Gate, Seat) sliding over your travel footage.",
      guide: {
        summary: "Classic travel documentary & Sam Kolder airport transition ticket card introducing your next destination cleanly.",
        layersInfo: "Travel Footage Plate + Cream Perforated Boarding Pass + Accent Header Strip + Airport Codes (Origin -> Dest) + Seat/Flight Metadata.",
        howToUse: "Enter From Airport Code, To Code, Flight Note, Airline Ribbon Color & your travel video/photo.",
        proTip: "Stack with 'Travel Map Pin + Jet Pass-By' SFX as the boarding pass glides onto frame!"
      },
      schema: [
        fText("fromCode", "From Airport", "NYC"),
        fText("toCode", "Destination Airport", "TYO"),
        fText("headline", "Passenger / Vlog Title", "BOARDING PASS · FLIGHT 07"),
        fText("subtitle", "Gate / Seat Info", "GATE B14 · SEAT 12A · FIRST CLASS"),
        fColor("accentColor", "Ticket Stripe Color", "#0EA5E9"),
        fColor("paperColor", "Ticket Paper Color", "#F8F5EE"),
        fNum("bgBlur", "Backdrop Blur px", 6, 0, 40, 2, "Effects & Polish"),
        fNum("animSpeed", "Slide Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Ticket Drop Shadow", true),
        fMedia("mediaPath", "Travel Background Video / Photo")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.55;
        var stripeHex = vColHex("accentColor", "#0EA5E9");

        ensurePlateMedia(c, "09_urban_clouds_loop.mp4", { pad: 20, applyBackdropOptics: true, defBlur: 6, defDark: 25 });

        var rig = addNullRig(c, cx, cy, "Boarding Pass Rig");
        var tw = Math.round(u * 0.82);
        var th = Math.round(u * 0.44);
        var ticket = addShapeLayer(c, { kind: "rounded", name: "Airline Ticket Card", size: [tw, th], fill: vColHex("paperColor", "#F8F5EE"), stroke: "#CBD5E1", strokeWidth: 2 });
        ticket.parent = rig;
        maybeDropShadow(ticket, true);

        var barH = Math.round(th * 0.22);
        var bar = addShapeLayer(c, { kind: "rect", name: "Airline Header Strip", size: [tw - 6, barH], fill: stripeHex });
        bar.parent = rig;
        bar.transform.position.setValue([0, -th * 0.5 + barH * 0.5]);

        var hdr = addTextLayer(c, { text: vStr("headline", "BOARDING PASS · FLIGHT 07"), name: "Pass Header", size: Math.max(8, Math.round(barH * 0.40)), fill: "#FFFFFF", justify: "center" });
        hdr.parent = rig; hdr.transform.position.setValue([0, -th * 0.5 + barH * 0.65]);

        var orig = addTextLayer(c, { text: vStr("fromCode", "NYC"), name: "Origin Code", size: Math.max(16, Math.round(th * 0.28)), fill: "#0F172A", justify: "left" });
        orig.parent = rig; orig.transform.position.setValue([-tw * 0.38, Math.round(th * 0.08)]);

        var plane = addTextLayer(c, { text: "->", name: "Plane Symbol", size: Math.max(14, Math.round(th * 0.22)), fill: stripeHex, justify: "center" });
        plane.parent = rig; plane.transform.position.setValue([0, Math.round(th * 0.06)]);

        var dest = addTextLayer(c, { text: vStr("toCode", "TYO"), name: "Dest Code", size: Math.max(16, Math.round(th * 0.28)), fill: "#0F172A", justify: "right" });
        dest.parent = rig; dest.transform.position.setValue([tw * 0.38, Math.round(th * 0.08)]);

        var meta = addTextLayer(c, { text: vStr("subtitle", "GATE B14 · SEAT 12A · FIRST CLASS"), name: "Gate Meta", size: Math.max(7, Math.round(th * 0.085)), fill: "#475569", justify: "center" });
        meta.parent = rig; meta.transform.position.setValue([0, Math.round(th * 0.35)]);

        rig.transform.rotation.setValueAtTime(t0, -6);
        rig.transform.rotation.setValueAtTime(t0 + speedDur(0.45), -1.5);
        rig.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.26)]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.45), [cx, cy]);
        easeAll(rig.transform.position, 88, 76);
        easeAll(rig.transform.rotation, 84, 76);
        return "Created Travel Vlog Boarding Pass Card.";
      }
    },
    {
      id: "tpl_comic_manga_panel",
      name: "3-Panel Comic / Manga Action Cut",
      category: "Templates",
      kind: "stylize",
      role: "Template (Comic / Spider-Verse)",
      colors: [C.pink, [0.98, 0.80, 0.08, 1]],
      desc: "Bold 3-frame inked manga / comic strip montage turning photos/clips into illustrated ink panels + action word pop!",
      guide: {
        summary: "Splits up to 3 different photos or moments into crisp black-bordered comic book panels with an animated action stamp.",
        layersInfo: "Halftone/Dark Ink Page Backdrop + 3 Bold Ink-Bordered Comic Frames (Sketch Shader optional) + Explosive Action Word Pop.",
        howToUse: "Assign up to 3 photos/videos in Panel Slots A/B/C, enter your Comic Sound Word ('BAM!'), toggle Ink Sketch look & Apply!",
        proTip: "Combine with 'Anime Impact Katana Slash' SFX or 'Funny Cartoon Bonk' right when the action word pops!"
      },
      schema: [
        fText("headline", "Action Word Badge", "BAM!!"),
        fColor("accentColor", "Action Badge Color", "#FACC15"),
        fBool("applyInk", "Comic Ink / Sketch Look", true),
        fNum("animSpeed", "Panel Pop Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Panel 1 Media (Top)"),
        fMedia("mediaPath2", "Panel 2 Media (Bottom Left)"),
        fMedia("mediaPath3", "Panel 3 Media (Bottom Right)")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var acc = vColHex("accentColor", "#FACC15");
        var useInk = vBool("applyInk", true);

        c.layers.addSolid([0.96, 0.95, 0.91], "Manga Paper Page", c.width, c.height, 1, c.duration);
        var panels = [
          { slot: "mediaPath", fb: "01_neon_tokyo.jpg", w: Math.round(u * 0.78), h: Math.round(u * 0.44), pos: [cx, Math.round(c.height * 0.30)], d: 0.0 },
          { slot: "mediaPath2", fb: "02_leica_camera.jpg", w: Math.round(u * 0.37), h: Math.round(u * 0.40), pos: [cx - Math.round(u * 0.205), Math.round(c.height * 0.68)], d: 0.16 },
          { slot: "mediaPath3", fb: "04_street_portrait.jpg", w: Math.round(u * 0.37), h: Math.round(u * 0.40), pos: [cx + Math.round(u * 0.205), Math.round(c.height * 0.68)], d: 0.32 }
        ];

        for (var i = 0; i < panels.length; i++) {
          var pn = panels[i];
          var ph = importMediaToComp(c, resolveMediaSlot(pn.slot, pn.fb), false);
          if (ph) {
            ph.name = "Comic Panel " + (i + 1);
            fitBox(ph, pn.w, pn.h);
            ph.transform.position.setValue(pn.pos);
            if (useInk) safeAddEffect(ph, "ecfx.pencil-sketch", { 1: 68, 2: 24, 3: 18, 4: 82 });
            var d = speedDur(pn.d);
            ph.transform.opacity.setValueAtTime(t0 + d, 0);
            ph.transform.opacity.setValueAtTime(t0 + d + speedDur(0.18), 100);
          }
          addShapeLayer(c, { kind: "rect", name: "Ink Panel Border " + (i + 1), size: [pn.w + 8, pn.h + 8], fill: false, stroke: "#09090B", strokeWidth: 7, position: pn.pos });
        }

        var burst = addShapeLayer(c, { kind: "rounded", name: "Action Word Burst", size: [Math.round(u * 0.40), Math.round(u * 0.14)], fill: acc, stroke: "#09090B", strokeWidth: 5, position: [cx, Math.round(c.height * 0.49)] });
        if (burst) {
          burst.transform.rotation.setValue(-8);
          burst.transform.scale.setValueAtTime(t0 + speedDur(0.42), [0, 0]);
          burst.transform.scale.setValueAtTime(t0 + speedDur(0.58), [115, 115]);
          burst.transform.scale.setValueAtTime(t0 + speedDur(0.68), [100, 100]);
          easeAll(burst.transform.scale, 88, 76);
        }
        var wt = addTextLayer(c, { text: vStr("headline", "BAM!!"), name: "Action Word Text", position: [cx, Math.round(c.height * 0.50)], size: Math.max(14, Math.round(u * 0.068)), fill: "#09090B", justify: "center" });
        if (wt) wt.transform.rotation.setValue(-8);
        return "Created 3-Panel Comic / Manga Action Cut.";
      }
    },
    {
      id: "tpl_music_lyrics_vinyl",
      name: "Spinning Vinyl Disc & Lyrics Card",
      category: "Templates",
      kind: "social",
      role: "Template (Music / Aesthetic)",
      colors: [C.pink, [0.06, 0.07, 0.11, 1]],
      desc: "Continuously spinning round vinyl disc framing your album photo, track header, and centered aesthetic lyrics.",
      guide: {
        summary: "Moody late-night music reel stage featuring a rotating vinyl record album center + smooth subtitle lyrics below.",
        layersInfo: "Blurred Album Wallpaper + Continuous-Spinning Vinyl Record + Center Album Cover Cutout + Track Name & Centered Lyric Lines.",
        howToUse: "Drop your Album Art photo, type Song Title, Artist & Lyric Quote, pick Spin RPM & Background Blur.",
        proTip: "Add 'Lo-Fi Vinyl Needle Drop + Crackle' SFX at the start of the timeline!"
      },
      schema: [
        fText("headline", "Song Title", "MIDNIGHT ECHOES"),
        fText("subtitle", "Artist Name", "STUDIO LO-FI · VOL 2"),
        fText("lyricTxt", "Featured Lyric", "\"Some nights the city sounds like a song.\""),
        fColor("accentColor", "Vinyl Label Color", "#EC4899"),
        fNum("rpm", "Spin Speed deg/sec", 54, 10, 180, 5, "Layout & Motion"),
        fNum("bgBlur", "Backdrop Blur px", 28, 0, 65, 2, "Effects & Polish"),
        fNum("bgDark", "Backdrop Dim %", 74, 0, 92, 2, "Effects & Polish"),
        fBool("enableShadow", "Vinyl Drop Shadow", true),
        fMedia("mediaPath", "Album Art / Center Disc Photo")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var discY = Math.round(c.height * 0.40);
        var acc = vColHex("accentColor", "#EC4899");
        var rpmDeg = vNum("rpm", 54, 10, 180);

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 28, defDark: 74 });

        var discD = Math.round(u * 0.58);
        var vinyl = addShapeLayer(c, { kind: "ellipse", name: "Black Vinyl Disc", size: [discD, discD], fill: "#09090B", stroke: "#334155", strokeWidth: 3, position: [cx, discY] });
        if (vinyl) maybeDropShadow(vinyl, true);

        var groove = addShapeLayer(c, { kind: "ellipse", name: "Vinyl Groove Ring", size: [Math.round(discD * 0.78), Math.round(discD * 0.78)], fill: false, stroke: "#1E293B", strokeWidth: 2, position: [cx, discY] });
        if (groove) groove.transform.opacity.setValue(80);

        var art = importMediaToComp(c, resolveMediaSlot("mediaPath", "01_neon_tokyo.jpg"), false);
        if (art) {
          art.name = "Spinning Album Label";
          var artD = Math.round(discD * 0.48);
          var lw = Math.max(1, art.width || artD);
          var lh = Math.max(1, art.height || artD);
          var sc = Math.max(artD / lw, artD / lh) * 100;
          art.transform.position.setValue([cx, discY]);
          art.transform.scale.setValue([sc, sc]);
          var rad = (artD * 100) / sc;
          try {
            app.run("layer.addMask", { layer: art.id, shape: "ellipse", rect: [lw * 0.5 - rad * 0.5, lh * 0.5 - rad * 0.5, rad, rad] });
            art.transform.rotation.expression = "time * " + rpmDeg;
          } catch (ignore) {}
        }

        addShapeLayer(c, { kind: "ellipse", name: "Vinyl Spindle Hole", size: [18, 18], fill: acc, position: [cx, discY] });

        addTextLayer(c, { text: vStr("headline", "MIDNIGHT ECHOES"), name: "Vinyl Track Title", position: [cx, Math.round(c.height * 0.66)], size: Math.max(12, Math.round(u * 0.056)), fill: "#FFFFFF", justify: "center" });
        addTextLayer(c, { text: vStr("subtitle", "STUDIO LO-FI · VOL 2"), name: "Vinyl Artist", position: [cx, Math.round(c.height * 0.71)], size: Math.max(8, Math.round(u * 0.032)), fill: acc, justify: "center" });
        addTextLayer(c, { text: vStr("lyricTxt", "\"Some nights the city sounds like a song.\""), name: "Lyric Quote", position: [cx, Math.round(c.height * 0.80)], size: Math.max(10, Math.round(u * 0.038)), fill: "#E2E8F0", justify: "center" });
        return "Created Spinning Vinyl Disc & Lyrics Card.";
      }
    },
    {
      id: "tpl_reaction_pip_frame",
      name: "Reaction / Gaming Webcam PiP Box",
      category: "Templates",
      kind: "social",
      role: "Template (Reaction / Stream)",
      colors: [C.cyan, C.pink],
      desc: "Main background gameplay/video full-bleed with a cleanly cropped rounded webcam face-cam overlay + glowing LIVE/REACT pill.",
      guide: {
        summary: "Zero-effort commentary, streamer, and tutorial Picture-in-Picture layout placing your facecam cleanly in any corner.",
        layersInfo: "Full Main Gameplay/Tutorial Layer + Corner Rounded PiP Webcam Window + Glowing Accent Border + Animated Badge Tag.",
        howToUse: "Drop main clip into Slot A, webcam reaction clip/photo into Slot B, pick Corner Position, Box Size % & Badge Label.",
        proTip: "Great for reaction shorts, software tutorials, and gaming highlights!"
      },
      schema: [
        fSel("corner", "Webcam Corner", "Top Right", ["Top Right", "Top Left", "Bottom Right", "Bottom Left"], "Layout & Motion"),
        fText("tag", "Badge Tag Text", "REACTION"),
        fColor("accentColor", "Border & Badge Color", "#38BDF8"),
        fNum("cardScale", "PiP Box Size %", 100, 50, 160, 5, "Layout & Motion"),
        fBool("enableShadow", "PiP Shadow", true),
        fBool("enableGlow", "Webcam Rim Glow", true),
        fMedia("mediaPath", "Main Gameplay / Video"),
        fMedia("mediaPath2", "Webcam / Facecam Overlay")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var acc = vColHex("accentColor", "#38BDF8");
        var corner = vSelIndex("corner", ["Top Right", "Top Left", "Bottom Right", "Bottom Left"], 0);

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20 });

        var pw = Math.round(u * 0.36 * scF);
        var ph = Math.round(u * 0.36 * scF);
        var marginX = Math.round(c.width * 0.06 + pw * 0.5);
        var marginY = Math.round(c.height * 0.08 + ph * 0.5);
        var px = (corner === 1 || corner === 3) ? marginX : (c.width - marginX);
        var py = (corner === 0 || corner === 1) ? marginY : (c.height - marginY);

        var camMedia = importMediaToComp(c, resolveMediaSlot("mediaPath2", "04_street_portrait.jpg"), false);
        if (camMedia) {
          camMedia.name = "Reaction Webcam PiP";
          fitBox(camMedia, pw, ph);
          camMedia.transform.position.setValue([px, py]);
          var endSc = camMedia.transform.scale.value;
          camMedia.transform.scale.setValueAtTime(t0, [endSc[0] * 0.85, endSc[1] * 0.85]);
          camMedia.transform.scale.setValueAtTime(t0 + 0.24, endSc);
          easeAll(camMedia.transform.scale, 86, 76);
          maybeDropShadow(camMedia, true);
        }

        var rim = addShapeLayer(c, { kind: "rounded", name: "Webcam Neon Border", size: [pw + 6, ph + 6], fill: false, stroke: acc, strokeWidth: 4, position: [px, py] });
        if (rim) {
          rim.transform.scale.setValueAtTime(t0, [85, 85]);
          rim.transform.scale.setValueAtTime(t0 + 0.24, [100, 100]);
          easeAll(rim.transform.scale, 86, 76);
          maybeOuterGlow(rim, true);
        }

        var pillY = py + Math.round(ph * 0.5);
        addShapeLayer(c, { kind: "rounded", name: "Live Status Pill", size: [Math.round(pw * 0.62), Math.max(24, Math.round(ph * 0.18))], fill: acc, position: [px, pillY] });
        addTextLayer(c, { text: vStr("tag", "REACTION"), name: "Live Status Text", position: [px, pillY + Math.round(ph * 0.045)], size: Math.max(8, Math.round(ph * 0.09)), fill: "#09090B", justify: "center" });
        return "Created Reaction / Gaming Webcam PiP Box.";
      }
    },
    {
      id: "tpl_wanted_poster_western",
      name: "Retro 'WANTED' Reward Parchment",
      category: "Templates",
      kind: "paper",
      role: "Template (Meme / Retro Poster)",
      colors: [[0.92, 0.84, 0.68, 1], C.red],
      desc: "Vintage aged parchment WANTED reward poster framing your photo with bold ink border & slamming '$1,000,000 REWARD' stamp.",
      guide: {
        summary: "Hilarious meme & storytelling cutout turning any subject photo into a classic Wild-West WANTED reward flyer.",
        layersInfo: "Aged Parchment Texture + Ink Poster Frame + Subject Mugshot Slot + Bold WANTED Header + Slamming Red Reward Stamp.",
        howToUse: "Drop any subject photo/clip into Mugshot Media, customize Header, Name/Crime subtitle & Reward amount.",
        proTip: "Drop 'Funny Cartoon Wooden Bonk' or 'Crisp Paper Rip' SFX right as the poster stamps in!"
      },
      schema: [
        fText("headline", "Poster Top Title", "WANTED"),
        fText("subtitle", "Crime / Funny Subtitle", "DEAD OR ALIVE · TOO MUCH DRIP"),
        fText("rewardTxt", "Reward Stamp", "$1,000,000 REWARD"),
        fColor("accentColor", "Stamp Red Color", "#DC2626"),
        fColor("inkColor", "Poster Ink Color", "#291D12"),
        fNum("paperGrain", "Vintage Paper Grain", 44, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Stamp Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fMedia("mediaPath", "Subject Mugshot Media")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var inkHex = vColHex("inkColor", "#291D12");
        var stampHex = vColHex("accentColor", "#DC2626");

        var bg = importMediaToComp(c, resolveStarterPath("08_paper_parchment.jpg"), true);
        if (bg) {
          fitCover(c, bg, 20);
          safeAddEffect(bg, "ecfx.paper-collage", { 1: vNum("paperGrain", 44, 0, 100), 2: 22, 3: 32, 4: 18, 5: 12 });
        } else {
          c.layers.addSolid([0.88, 0.80, 0.64], "Parchment Fill", c.width, c.height, 1, c.duration);
        }

        var fw = Math.round(u * 0.78);
        var fh = Math.round(u * 0.94);
        addShapeLayer(c, { kind: "rect", name: "Wanted Outer Border", size: [fw, fh], fill: false, stroke: inkHex, strokeWidth: 7, position: [cx, cy] });

        addTextLayer(c, { text: vStr("headline", "WANTED"), name: "Wanted Slab Title", position: [cx, cy - Math.round(fh * 0.34)], size: Math.max(18, Math.round(u * 0.125)), fill: inkHex, justify: "center" });

        var mw = Math.round(fw * 0.78);
        var mh = Math.round(fh * 0.46);
        var mug = importMediaToComp(c, resolveMediaSlot("mediaPath", "04_street_portrait.jpg"), false);
        if (mug) {
          mug.name = "Wanted Mugshot";
          fitBox(mug, mw, mh);
          mug.transform.position.setValue([cx, cy - Math.round(fh * 0.04)]);
          safeAddEffect(mug, "ecfx.paper-collage", { 1: 35, 2: 18, 3: 22, 4: 12, 5: 12 });
        }
        addShapeLayer(c, { kind: "rect", name: "Mugshot Inner Ink Frame", size: [mw + 6, mh + 6], fill: false, stroke: inkHex, strokeWidth: 4, position: [cx, cy - Math.round(fh * 0.04)] });

        addTextLayer(c, { text: vStr("subtitle", "DEAD OR ALIVE · TOO MUCH DRIP"), name: "Wanted Crime Caption", position: [cx, cy + Math.round(fh * 0.25)], size: Math.max(9, Math.round(u * 0.036)), fill: inkHex, justify: "center" });

        var stampRig = addNullRig(c, cx, cy + Math.round(fh * 0.37), "Reward Stamp Rig");
        var stBox = addShapeLayer(c, { kind: "rect", name: "Reward Stamp Box", size: [Math.round(fw * 0.72), Math.round(fh * 0.11)], fill: false, stroke: stampHex, strokeWidth: 5 });
        stBox.parent = stampRig;
        stBox.transform.position.setValue([0, 0]);
        var stTxt = addTextLayer(c, { text: vStr("rewardTxt", "$1,000,000 REWARD"), name: "Reward Stamp Text", size: Math.max(10, Math.round(u * 0.048)), fill: stampHex, justify: "center" });
        stTxt.parent = stampRig; stTxt.transform.position.setValue([0, Math.round(u * 0.016)]);
        stampRig.transform.rotation.setValue(-4);
        stampRig.transform.scale.setValueAtTime(t0 + speedDur(0.20), [240, 240]);
        stampRig.transform.scale.setValueAtTime(t0 + speedDur(0.38), [96, 96]);
        stampRig.transform.scale.setValueAtTime(t0 + speedDur(0.50), [100, 100]);
        easeAll(stampRig.transform.scale, 88, 76);

        return "Created Retro WANTED Reward Parchment.";
      }
    },
    {
      id: "tpl_audio_visualizer",
      name: "Audio Waveform & Spectrum Visualizer",
      category: "Templates",
      kind: "bars",
      role: "Template (Music & Audio)",
      colors: [C.accent, C.pink],
      desc: "Customizable spectrum bars, circular radial ring, or ribbon equalizer driven by comp audio keyframes or synthetic BPM pulse.",
      guide: {
        summary: "Builds an animated sound-reactive spectrum bar, radial ring, or mirror equalizer visualizer matching Spotify/Vinyl music edits.",
        layersInfo: "Scans comp audio via keys.audioToKeyframes (with synthetic harmonic BPM fallback) + procedural equalizer bar shapes + Deep Glow.",
        howToUse: "Choose Visualizer Style, Bar Count, Reactivity Gain %, Fallback BPM, and gradient Primary/Peak colors.",
        proTip: "Import any MP3/WAV music track onto the timeline first—when audio is present, bars react automatically to your real track."
      },
      schema: [
        fSel("vizStyle", "Visualizer Style", "Vertical Spectrum Bars", ["Vertical Spectrum Bars", "Circular Radial Ring", "Mirror Center Ribbon"], "Layout & Motion"),
        fNum("barCount", "Bar Count", 24, 8, 48, 2, "Layout & Motion"),
        fNum("sensitivity", "Reactivity Gain %", 145, 30, 350, 10, "Layout & Motion"),
        fNum("bpmFallback", "Synthetic Fallback BPM", 126, 60, 180, 2, "Layout & Motion"),
        fText("headline", "Track Title Overlay", "AUDIO SPECTRUM"),
        fColor("accentColor", "Primary Bar Color", "#38BDF8"),
        fColor("accentColor2", "Peak Highlight Color", "#F43F5E"),
        fColor("bgColor", "Backdrop Tint", "#070B14"),
        fNum("animSpeed", "Wave Speed x", 1.0, 0.4, 2.5, 0.1, "Effects & Polish"),
        fBool("glowOn", "Optical Neon Glow", true, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var opts = ["Vertical Spectrum Bars", "Circular Radial Ring", "Mirror Center Ribbon"];
        var styleIdx = vSelIndex("vizStyle", opts, 0);
        var count = Math.max(8, Math.min(48, Math.round(vNum("barCount", 24, 8, 48))));
        var gain = vNum("sensitivity", 145, 30, 350);
        var bpm = vNum("bpmFallback", 126, 60, 180);
        var spd = vNum("animSpeed", 1.0, 0.4, 2.5);
        var c1 = hexToRgb01(vColHex("accentColor", "#38BDF8"));
        var c2 = hexToRgb01(vColHex("accentColor2", "#F43F5E"));
        var bgRgb = vColRgb("bgColor", "#070B14");

        var bg = c.layers.addSolid(bgRgb, "Visualizer Backdrop", c.width, c.height, 1, c.duration);
        bg.moveToEnd();

        var hasAudio = false;
        try {
          var existingAmp = c.layer("Audio Amplitude");
          var ak = app.run("keys.audioToKeyframes", { comp: c.id });
          if (ak && ak.peak > 0.002) {
            hasAudio = true;
          } else if (!existingAmp) {
            var emptyAmp = c.layer("Audio Amplitude");
            if (emptyAmp) try { emptyAmp.remove(); } catch (ignore) {}
          }
        } catch (ignore) {
          hasAudio = false;
        }

        var rig = addNullRig(c, cx, cy, "Audio Visualizer Rig");
        var gainFx = setSliderControl(rig, "Reactivity Gain", gain);
        var bpmFx = setSliderControl(rig, "BPM Pulse Rate", bpm);

        function mixHex(t) {
          var r = Math.round((c1[0] + (c2[0] - c1[0]) * t) * 255);
          var g = Math.round((c1[1] + (c2[1] - c1[1]) * t) * 255);
          var b = Math.round((c1[2] + (c2[2] - c1[2]) * t) * 255);
          return "#" + ("0" + r.toString(16)).slice(-2) + ("0" + g.toString(16)).slice(-2) + ("0" + b.toString(16)).slice(-2);
        }

        var spanW = c.width * 0.78;
        var stepW = spanW / Math.max(1, count);
        var barW = (styleIdx === 2) ? Math.max(4, Math.round(stepW * 0.56)) : Math.max(6, Math.round(stepW * 0.64));
        var baseBarH = (styleIdx === 1) ? Math.max(12, Math.round(u * 0.055)) : Math.max(16, Math.round(u * 0.075));
        var doGlow = vBool("glowOn", true);

        for (var i = 0; i < count; i++) {
          var tNorm = (count > 1) ? (i / (count - 1)) : 0.5;
          var colHex = mixHex(tNorm);
          var bx = cx;
          var by = cy;
          var rotDeg = 0;

          if (styleIdx === 0) {
            bx = (cx - spanW * 0.5) + stepW * (i + 0.5);
            by = c.height * 0.62;
          } else if (styleIdx === 1) {
            var radRing = u * 0.23;
            var ang = (i / count) * Math.PI * 2.0 - Math.PI * 0.5;
            bx = cx + Math.cos(ang) * radRing;
            by = cy + Math.sin(ang) * radRing;
            rotDeg = (ang * 180.0 / Math.PI) + 90;
          } else {
            bx = (cx - spanW * 0.5) + stepW * (i + 0.5);
            by = c.height * 0.56;
          }

          var bar = addShapeLayer(c, {
            kind: "rect",
            name: "Spec Bar " + (i + 1),
            size: [styleIdx === 1 ? Math.max(5, Math.round((u * 1.15) / count)) : barW, baseBarH],
            fill: colHex,
            position: [Math.round(bx), Math.round(by)]
          });
          if (!bar) continue;
          if (rotDeg !== 0) bar.transform.rotation.setValue(rotDeg);

          var bandPhase = (i * 0.43).toFixed(2);
          var bell = (1.0 - Math.abs(tNorm - 0.42) * 0.72).toFixed(2);
          var exprBody =
            'var g = thisComp.layer("Audio Visualizer Rig").effect("Reactivity Gain")("Slider") / 100.0;\n' +
            'var bpm = thisComp.layer("Audio Visualizer Rig").effect("BPM Pulse Rate")("Slider");\n' +
            'var t = time * ' + spd.toFixed(2) + ';\n' +
            (hasAudio
              ? 'var amp = thisComp.layer("Audio Amplitude").effect("Both Channels")("Slider") * 12.0;\n' +
                'var env = Math.max(25, (35 + amp * ' + bell + ') * (0.72 + 0.28 * Math.sin(t * 7.5 + ' + bandPhase + ')) * g);\n'
              : 'var beat = Math.pow(Math.abs(Math.sin(t * Math.PI * (bpm / 60.0))), 3);\n' +
                'var wave = 0.5 + 0.5 * Math.sin(t * 6.8 + ' + bandPhase + ') * Math.cos(t * 3.1 - ' + (i * 0.27).toFixed(2) + ');\n' +
                'var env = (55 + (145 * beat + 115 * wave) * ' + bell + ') * g;\n') +
            '[100, clamp(env, 25, 580)];';

          bar.transform.scale.expression = exprBody;
          if (doGlow && i % 3 === 0) {
            safeAddEffect(bar, "ecfx.deep-glow", { 1: 45, 2: 26, 3: 110, 4: 55, 5: 15, 6: 100, 7: 0, 8: 75 });
          }
        }

        var headTxt = vStr("headline", "AUDIO SPECTRUM");
        if (headTxt) {
          addTextLayer(c, {
            text: headTxt,
            name: "Visualizer Title",
            size: Math.max(14, Math.round(u * 0.062)),
            fill: "#F8FAFC",
            justify: "center",
            position: [cx, styleIdx === 1 ? Math.round(c.height * 0.14) : Math.round(c.height * 0.24)]
          });
        }
        return "Created " + opts[styleIdx] + " (" + count + " bars" + (hasAudio ? ", Audio Keyframes linked" : ", " + bpm + " BPM synth") + ").";
      }
    },

    // === 16 FLAGSHIP STORYTELLING, VIRAL, SAAS & PRO-SHOWCASE TEMPLATES ===
    {
      id: "tpl_wiki_callout",
      name: "Wikipedia / Article 3D Zoom & Highlight",
      category: "Templates",
      kind: "vox",
      role: "Editorial / Doc",
      colors: [[0.98, 0.80, 0.08, 1], [0.97, 0.98, 0.99, 1]],
      desc: "Archival 3D article card with URL header, smooth camera dolly tilt, and sweeping animated highlight bar over key text.",
      guide: {
        summary: "Builds a sleek documentary Wikipedia/article cutout in 3D space with camera push-in onto the key highlighted quote.",
        layersInfo: "Dark vignette plate + 3D Article Card + Header/URL bar + Highlighted Phrase + Animated Marker Sweep + 3D Dolly Camera.",
        howToUse: "Customize Article Title, Highlight Phrase, Body Snippet, Marker Color, and Camera Push Speed in Simple mode.",
        proTip: "Switch Card Bg Color to #F4EFE6 for warm investigative archival print vibes or leave crisp white #F8FAFC for modern essays."
      },
      schema: [
        fHint(fText("headline", "Article Title", "THE INTERNET ARCHIVE"), true, "Main encyclopedia or news article headline."),
        fHint(fText("highlightPhrase", "Highlight Phrase", "CHANGED EVERYTHING FOREVER"), true, "Key sentence highlighted by the sweeping marker."),
        fHint(fText("bodySnippet", "Body Snippet", "An unexpected shift in open protocols unlocked global creation at scale."), true, "Short supporting paragraph shown on the article card."),
        fHint(fColor("accentColor", "Marker Color", "#FACC15"), true, "Sweeping highlighter bar color behind the phrase."),
        fHint(fNum("animSpeed", "Camera Push Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), true, "Controls 3D camera push-in speed and highlight sweep pace."),
        fHint(fText("fontFamily", "Font Family", "Georgia"), false, "Font face used across article typography."),
        fHint(fColor("bgColor", "Card Surface Color", "#F8FAFC"), false, "Background color of the article page sheet."),
        fHint(fColor("textColor", "Body Ink Color", "#0F172A"), false, "Primary dark ink color on the article sheet."),
        fHint(fColor("primaryColor", "Header Accent Color", "#1E293B"), false, "Color of header divider rules and URL text."),
        fHint(fNum("cardScale", "Card Scale %", 100, 60, 175, 5, "Layout & Motion"), false, "Uniformly scales article sheet dimensions."),
        fHint(fNum("bgBlur", "Backdrop Blur px", 14, 0, 60, 2, "Effects & Polish"), false, "Blur depth on background footage."),
        fHint(fNum("bgDark", "Backdrop Dim %", 58, 0, 90, 2, "Effects & Polish"), false, "Dimming overlay so bright white article card pops."),
        fHint(fBool("enableShadow", "3D Drop Shadow", true), false, "Soft shadow behind the floating article sheet.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var cw = Math.round(u * 0.86 * scF);
        var ch = Math.round(u * 0.56 * scF);
        var accHex = vColHex("accentColor", "#EAB308");
        var paperHex = vColHex("bgColor", "#F6F4EF");
        var inkHex = vColHex("textColor", "#141413");
        var subInkHex = vColHex("primaryColor", "#292524");

        ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 14, defDark: 60 });
        addEditorialTextureOverlay(c, "tex_editorial_grid_dot.png", "Wiki Subtle Dot Grid", "Screen", 18, null);

        var rig = addNullRig(c, cx, cy, "Wiki Article 3D Rig");
        rig.threeDLayer = true;

        var sheet = addShapeLayer(c, { kind: "rounded", name: "Wiki Article Page", size: [cw, ch], fill: paperHex, stroke: "#D4D0C8", strokeWidth: 2 });
        sheet.parent = rig;
        sheet.threeDLayer = true;
        sheet.transform.position.setValue([0, 0, 0]);
        maybeDropShadow(sheet, true);
        addEditorialTextureOverlay(c, "tex_archival_newsprint.jpg", "Wiki Archival Paper Tooth", "Multiply", 26, sheet, cw - 4, ch - 4);

        var urlBar = addShapeLayer(c, { kind: "rounded", name: "Wiki URL Strip", size: [Math.round(cw * 0.90), Math.max(18, Math.round(ch * 0.11))], fill: "#EAE6DC" });
        urlBar.parent = rig;
        urlBar.threeDLayer = true;
        urlBar.transform.position.setValue([0, -Math.round(ch * 0.38), -2]);

        var urlTxt = addTextLayer(c, { text: "en.wikipedia.org/wiki/Archive", name: "Wiki URL Label", size: Math.max(8, Math.round(cw * 0.026)), fill: subInkHex, justify: "left" });
        urlTxt.parent = rig;
        urlTxt.threeDLayer = true;
        urlTxt.transform.position.setValue([-Math.round(cw * 0.41), -Math.round(ch * 0.37), -3]);

        var titleTxt = addTextLayer(c, { text: vStr("headline", "THE INTERNET ARCHIVE"), name: "Article Title", size: Math.max(14, Math.round(cw * 0.056)), fill: inkHex, justify: "left" });
        titleTxt.parent = rig;
        titleTxt.threeDLayer = true;
        titleTxt.transform.position.setValue([-Math.round(cw * 0.43), -Math.round(ch * 0.21), -4]);

        var bodyStr = vStr("bodySnippet", "An unexpected shift in open protocols unlocked global creation at scale.");
        var bodyTxt = addTextLayer(c, { text: bodyStr.slice(0, 64), name: "Article Snippet", size: Math.max(10, Math.round(cw * 0.032)), fill: "#475569", justify: "left" });
        bodyTxt.parent = rig;
        bodyTxt.threeDLayer = true;
        bodyTxt.transform.position.setValue([-Math.round(cw * 0.43), -Math.round(ch * 0.04), -4]);

        var hlW = Math.round(cw * 0.84);
        var hlH = Math.max(22, Math.round(cw * 0.088));
        var hlBar = addShapeLayer(c, { kind: "rect", name: "Wiki Highlighter Sweep", size: [hlW, hlH], fill: accHex });
        hlBar.parent = rig;
        hlBar.threeDLayer = true;
        hlBar.transform.anchorPoint.setValue([-hlW * 0.5, 0]);
        hlBar.transform.position.setValue([-Math.round(cw * 0.42), Math.round(ch * 0.16), -4]);
        hlBar.transform.scale.setValueAtTime(t0, [0, 100, 100]);
        hlBar.transform.scale.setValueAtTime(t0 + speedDur(0.45), [100, 100, 100]);
        easeAll(hlBar.transform.scale, 86, 75);

        var hlTxt = addTextLayer(c, { text: vStr("highlightPhrase", "CHANGED EVERYTHING FOREVER"), name: "Wiki Highlight Phrase", size: Math.max(12, Math.round(cw * 0.044)), fill: inkHex, justify: "left" });
        hlTxt.parent = rig;
        hlTxt.threeDLayer = true;
        hlTxt.transform.position.setValue([-Math.round(cw * 0.40), Math.round(ch * 0.19), -6]);

        rig.transform.yRotation.setValueAtTime(t0, -10);
        rig.transform.yRotation.setValueAtTime(t0 + speedDur(1.4), 3);
        easeAll(rig.transform.yRotation, 80, 80);

        var cam = c.layers.addCamera("Wiki 3D Camera", [cx, cy]);
        var baseZ = -Math.round(c.width * 0.92);
        safeSetValue(c, cam.transform.pointOfInterest, [cx, cy, 0]);
        cam.transform.position.setValueAtTime(t0, [cx - 60, cy + 30, baseZ]);
        cam.transform.position.setValueAtTime(t0 + speedDur(1.4), [cx + 20, cy + Math.round(ch * 0.08), Math.round(baseZ * 0.72)]);
        easeAll(cam.transform.position, 82, 82);
        return "Created Wikipedia / Article 3D Zoom & Highlight template.";
      }
    },
    {
      id: "tpl_redacted_doc",
      name: "Declassified Redacted File Reveal",
      category: "Templates",
      kind: "paper",
      role: "Mystery / Doc",
      colors: [[0.94, 0.90, 0.82, 1], [0.86, 0.15, 0.15, 1]],
      desc: "Weathered parchment classified file with staggered redaction bars wiping off sequentially (or locking blacked out) + 12fps jitter.",
      guide: {
        summary: "Classic crime & mystery declassified document reveal with 3 censored lines controlled by Unredact / Redact toggle.",
        layersInfo: "Dark backdrop + Parchment Sheet (ecfx.paper-collage + 12fps) + Classified Banner + 3 Text Lines + Staggered Black Censor Bars.",
        howToUse: "Customize Header, Lines 1-2, Reveal Mode, and Paper Warmth slider.",
        proTip: "Pair with Crisp Paper Rip SFX right as the document enters frame."
      },
      schema: [
        fHint(fText("headline", "Document Header", "TOP SECRET // DECLASSIFIED"), true, "Classified top header banner printed on the file."),
        fHint(fText("line1", "Line 1", "SUBJECT: OPERATION AURORA"), true, "First classified line underneath the redaction bar."),
        fHint(fText("line2", "Line 2", "LOCATION: SECTOR 09 · VERIFIED"), true, "Second classified detail line."),
        fHint(fSel("revealMode", "Reveal Mode", "Unredact (Slide Off)", ["Unredact (Slide Off)", "Stay Redacted"], "Layout & Motion"), true, "Choose whether censor bars slide open to reveal text or blackout."),
        fHint(fNum("paperWarmth", "Paper Warmth", 38, 0, 100, 4, "Effects & Polish"), true, "Adjusts archival paper warmth and ink texture grain."),
        fHint(fText("line3", "Line 3", "STATUS: CLEARANCE GRANTED"), false, "Third classified status line."),
        fHint(fText("fontFamily", "Font Family", "Courier New"), false, "Monospace typewriter font family."),
        fHint(fColor("bgColor", "Parchment Color", "#EFE6D2"), false, "Paper sheet background hex color."),
        fHint(fColor("textColor", "Ink Color", "#111827"), false, "Primary dark ink text color."),
        fHint(fColor("accentColor", "Stamp Accent Color", "#DC2626"), false, "Classified stamp border/fill color."),
        fHint(fColor("primaryColor", "Primary Ink Color", "#111827"), false, "Brand Kit fallback ink color."),
        fHint(fNum("animSpeed", "Wipe Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Playback speed of redaction bar wipe animation."),
        fHint(fBool("enableShadow", "Sheet Shadow", true), false, "Soft drop shadow beneath paper file.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var w = Math.round(u * 0.84);
        var h = Math.round(u * 0.62);
        var accHex = vColHex("accentColor", "#B91C1C");
        var paperHex = vColHex("bgColor", "#F4F1EA");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#141413"));
        var warmth = vNum("paperWarmth", 38, 0, 100);
        var unredact = vSelIndex("revealMode", ["Unredact (Slide Off)", "Stay Redacted"], 0) === 0;

        ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 12, defDark: 74 });
        addEditorialTextureOverlay(c, "tex_dust_scratches_overlay.png", "Redacted Archival Film Grain", "Screen", 22, null);

        var rig = addNullRig(c, cx, cy, "Redacted File Rig");
        var sheet = addShapeLayer(c, { kind: "rect", name: "Declassified Parchment", size: [w, h], fill: paperHex, stroke: "#B8AA92", strokeWidth: 2 });
        sheet.parent = rig;
        sheet.transform.position.setValue([0, 0]);
        maybeDropShadow(sheet, true);
        addEditorialTextureOverlay(c, "tex_archival_newsprint.jpg", "Classified File Paper Tooth", "Multiply", 36, sheet, w - 4, h - 4);
        if (hasPluginLoaded("ecfx.paper-collage")) {
          try { safeAddEffect(sheet, "ecfx.paper-collage", { 1: Math.round(35 + warmth * 0.5), 2: 20, 3: warmth, 4: 22, 5: 12 }); } catch (ignore) {}
        }
        try { var pt = sheet.effect.addProperty("ec.time.posterizetime"); pt.property(1).setValue(12); } catch (ignore) {}

        var stamp = addTextLayer(c, { text: vStr("headline", "TOP SECRET // DECLASSIFIED"), name: "Classified Header", size: Math.max(12, Math.round(w * 0.046)), fill: accHex, justify: "left" });
        stamp.parent = rig;
        stamp.transform.position.setValue([-Math.round(w * 0.42), -Math.round(h * 0.30)]);
        setTextTracking(stamp, 80);

        var lines = [
          vStr("line1", "SUBJECT: OPERATION AURORA"),
          vStr("line2", "LOCATION: SECTOR 09 · VERIFIED"),
          vStr("line3", "STATUS: CLEARANCE GRANTED")
        ];
        var barW = Math.round(w * 0.80);
        var barH = Math.max(20, Math.round(w * 0.068));

        for (var i = 0; i < lines.length; i++) {
          var ly = -Math.round(h * 0.08) + i * Math.round(h * 0.19);
          var tx = addTextLayer(c, { text: lines[i], name: "Classified Line " + (i + 1), size: Math.max(11, Math.round(w * 0.040)), fill: inkHex, justify: "left" });
          tx.parent = rig;
          tx.transform.position.setValue([-Math.round(w * 0.40), ly + Math.round(barH * 0.24)]);

          var bar = addShapeLayer(c, { kind: "rect", name: "Redaction Bar " + (i + 1), size: [barW, barH], fill: "#18181B" });
          bar.parent = rig;
          bar.transform.anchorPoint.setValue([barW * 0.5, 0]);
          bar.transform.position.setValue([Math.round(barW * 0.5 - w * 0.41), ly]);
          var ts = t0 + speedDur(0.22 + i * 0.28);
          if (unredact) {
            bar.transform.scale.setValueAtTime(ts, [100, 100]);
            bar.transform.scale.setValueAtTime(ts + speedDur(0.32), [0, 100]);
          } else {
            bar.transform.scale.setValueAtTime(ts, [0, 100]);
            bar.transform.scale.setValueAtTime(ts + speedDur(0.26), [100, 100]);
          }
          easeAll(bar.transform.scale, 86, 76);
        }

        rig.transform.rotation.setValue(-1.5);
        return "Created Declassified Redacted File Reveal (" + (unredact ? "Unredact" : "Redact") + ").";
      }
    },
    {
      id: "tpl_case_file_folder",
      name: "Top-Secret Dossier Folder Open",
      category: "Templates",
      kind: "paper",
      role: "Investigation",
      colors: [[0.84, 0.76, 0.62, 1], [0.94, 0.27, 0.27, 1]],
      desc: "Manila dossier tab folder sliding up with pinned evidence photo, typed subject bio rows, and slamming CONFIDENTIAL ink stamp.",
      guide: {
        summary: "Investigative dossier presentation pairing a pinned evidence mugshot with typed dossier facts and animated rubber stamp impact.",
        layersInfo: "Dark backdrop + Manila Folder Tab & Card + Pinned Photo Slot + Bio Rows + Slamming Bordered Stamp.",
        howToUse: "Drop Evidence Photo, enter Subject Name & Bio Details separated by '|', and customize Stamp Text & Color.",
        proTip: "Combine with 'Doc Pin Thwack' Auto-SFX so the red CONFIDENTIAL stamp hits cleanly on the beat."
      },
      schema: [
        fHint(fText("headline", "Subject Name", "AGENT V. MERCER"), true, "Name printed beside the pinned evidence photo."),
        fHint(fText("bioRows", "Bio Details (pipe-separated)", "ID: 8492-X|STATUS: ACTIVE|ORIGIN: UNKNOWN"), true, "Enter up to 3 details separated by | bars."),
        fHint(fText("stampText", "Stamp Text", "CONFIDENTIAL"), true, "Bold uppercase ink stamp slammed over the dossier."),
        fHint(fMedia("mediaPath", "Evidence Photo"), true, "Optional photo or video evidence clip clipped into the dossier frame."),
        fHint(fColor("accentColor", "Stamp Color", "#EF4444"), true, "Rubber stamp ink color."),
        fHint(fText("fontFamily", "Font Family", "Courier New"), false, "Typewriter font face for dossier metadata."),
        fHint(fColor("bgColor", "Manila Folder Color", "#D6C29F"), false, "Warm folder cardstock background color."),
        fHint(fColor("textColor", "Dossier Ink Color", "#1F2937"), false, "Dark charcoal ink text color."),
        fHint(fColor("primaryColor", "Primary Ink Color", "#1F2937"), false, "Brand Kit fallback text color."),
        fHint(fNum("cardScale", "Folder Scale %", 100, 60, 175, 5, "Layout & Motion"), false, "Scales entire dossier folder up or down."),
        fHint(fNum("animSpeed", "Slam Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Adjusts folder slide and rubber stamp impact speed."),
        fHint(fBool("enableShadow", "Folder Shadow", true), false, "Soft drop shadow underneath the dossier folder.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var w = Math.round(u * 0.84 * scF);
        var h = Math.round(u * 0.58 * scF);
        var manilaHex = vColHex("bgColor", "#D8C7A8");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#141413"));
        var accHex = vColHex("accentColor", "#B91C1C");

        ensurePlateMedia(c, "06_dark_academia.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 10, defDark: 64 });
        addEditorialTextureOverlay(c, "tex_editorial_grid_dot.png", "Dossier Blueprint Grid", "Screen", 14, null);

        var rig = addNullRig(c, cx, cy, "Dossier Folder Rig");
        var tabW = Math.round(w * 0.34);
        var tab = addShapeLayer(c, { kind: "rounded", name: "Dossier Tab", size: [tabW, Math.round(h * 0.16)], fill: manilaHex, stroke: "#8C7654", strokeWidth: 1 });
        tab.parent = rig;
        tab.transform.position.setValue([-Math.round(w * 0.31), -Math.round(h * 0.48)]);

        var folder = addShapeLayer(c, { kind: "rounded", name: "Dossier Card", size: [w, h], fill: manilaHex, stroke: "#8C7654", strokeWidth: 2 });
        folder.parent = rig;
        folder.transform.position.setValue([0, 0]);
        maybeDropShadow(folder, true);
        addEditorialTextureOverlay(c, "tex_kraft_paper_wrinkled.jpg", "Dossier Cardstock Fiber", "Multiply", 30, folder, w - 4, h - 4);

        var pw = Math.round(w * 0.32);
        var ph = Math.round(h * 0.62);
        var px = -Math.round(w * 0.27);
        var py = -Math.round(h * 0.04);
        var frameBg = addShapeLayer(c, { kind: "rect", name: "Evidence Photo Backing", size: [pw + 12, ph + 12], fill: "#F4F1EA", stroke: "#CBC3B4", strokeWidth: 1 });
        frameBg.parent = rig;
        frameBg.transform.position.setValue([px, py]);
        frameBg.transform.rotation.setValue(-3);
        maybeDropShadow(frameBg, true);

        var phLayer = importMediaToComp(c, resolveMediaSlot("mediaPath", "04_street_portrait.jpg"), false);
        if (phLayer) {
          phLayer.parent = frameBg;
          phLayer.transform.position.setValue([0, 0]);
          fitBox(phLayer, pw, ph);
        }
        var evTape = addEditorialTextureOverlay(c, "tex_masking_tape_strip.png", "Evidence Corner Tape", null, 88, frameBg, Math.round(pw * 0.56), Math.max(12, Math.round(ph * 0.16)));
        if (evTape) {
          evTape.transform.position.setValue([0, -Math.round(ph * 0.48)]);
          evTape.transform.rotation.setValue(4);
        }

        var nameTxt = addTextLayer(c, { text: vStr("headline", "AGENT V. MERCER"), name: "Dossier Subject Name", size: Math.max(12, Math.round(w * 0.048)), fill: inkHex, justify: "left" });
        nameTxt.parent = rig;
        nameTxt.transform.position.setValue([-Math.round(w * 0.02), -Math.round(h * 0.22)]);

        var bioList = vStr("bioRows", "ID: 8492-X|STATUS: ACTIVE|ORIGIN: UNKNOWN").split("|");
        for (var bi = 0; bi < Math.min(3, bioList.length); bi++) {
          var rowT = String(bioList[bi]).replace(/^\s+|\s+$/g, "");
          if (!rowT) continue;
          var bt = addTextLayer(c, { text: rowT, name: "Dossier Bio " + (bi + 1), size: Math.max(9, Math.round(w * 0.032)), fill: "#374151", justify: "left" });
          bt.parent = rig;
          bt.transform.position.setValue([-Math.round(w * 0.02), -Math.round(h * 0.06) + bi * Math.round(h * 0.13)]);
        }

        var stRig = addNullRig(c, Math.round(w * 0.18), Math.round(h * 0.24), "Dossier Stamp Rig");
        stRig.parent = rig;
        var stBox = addShapeLayer(c, { kind: "rounded", name: "Stamp Frame", size: [Math.round(w * 0.44), Math.round(h * 0.18)], fill: false, stroke: accHex, strokeWidth: 4 });
        stBox.parent = stRig;
        stBox.transform.position.setValue([0, 0]);
        var stTxt = addTextLayer(c, { text: vStr("stampText", "CONFIDENTIAL"), name: "Stamp Label", size: Math.max(10, Math.round(w * 0.044)), fill: accHex, justify: "center" });
        stTxt.parent = stRig;
        stTxt.transform.position.setValue([0, Math.round(h * 0.035)]);
        stRig.transform.rotation.setValue(-11);

        var tSlam = t0 + speedDur(0.42);
        stRig.transform.opacity.setValueAtTime(Math.max(0, tSlam - 0.02), 0);
        stRig.transform.opacity.setValueAtTime(tSlam + 0.06, 94);
        stRig.transform.scale.setValueAtTime(tSlam, [230, 230]);
        stRig.transform.scale.setValueAtTime(tSlam + speedDur(0.14), [96, 96]);
        stRig.transform.scale.setValueAtTime(tSlam + speedDur(0.24), [100, 100]);
        easeAll(stRig.transform.scale, 88, 70);

        rig.transform.position.setValueAtTime(t0, [cx, cy + Math.round(u * 0.14)]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.36), [cx, cy]);
        easeAll(rig.transform.position, 86, 76);
        return "Created Top-Secret Dossier Folder Open.";
      }
    },
    {
      id: "tpl_revenue_odometer",
      name: "Mechanical Money / Metric Odometer",
      category: "Templates",
      kind: "bars",
      role: "Finance / Doc",
      colors: [[0.13, 0.77, 0.37, 1], [0.04, 0.07, 0.13, 1]],
      desc: "Masked multi-digit slot-wheel odometer card rolling cleanly from zero to target number with growth delta badge & label.",
      guide: {
        summary: "Builds an animated mechanical financial/KPI odometer counter card with rolling number expression and emerald growth pill.",
        layersInfo: "Dark Plate + Odometer Housing Card + Live Rolling Number Display + Growth Delta Pill + Metric Label.",
        howToUse: "Set Prefix ($ / +), Target Value, Delta Pill (+42.8%), Metric Label & Accent Color.",
        proTip: "Great for MagnatesMedia business breakdowns — Auto-SFX drops crisp mechanical counter clicks automatically."
      },
      schema: [
        fHint(fText("prefix", "Prefix ($ / +)", "$"), true, "Currency symbol or sign placed before the number."),
        fHint(fText("targetValue", "Target Value", "128,450"), true, "Destination value (commas supported) where the wheel settles."),
        fHint(fText("deltaText", "Delta Pill (+42%)", "+42.8%"), true, "Growth or change badge shown next to the counter."),
        fHint(fText("metricLabel", "Metric Label", "ANNUAL RECURRING REVENUE"), true, "Descriptor label shown beneath the rolling odometer."),
        fHint(fColor("accentColor", "Accent Color", "#22C55E"), true, "Growth badge & border highlight accent."),
        fHint(fText("fontFamily", "Font Family", "Montserrat"), false, "Numeric display font family."),
        fHint(fColor("bgColor", "Card Fill Color", "#0B1120"), false, "Dark odometer housing fill color."),
        fHint(fColor("textColor", "Digit Color", "#F8FAFC"), false, "Color of rolling counter digits."),
        fHint(fColor("primaryColor", "Primary Text Color", "#F8FAFC"), false, "Brand Kit fallback text color."),
        fHint(fNum("cardScale", "Card Scale %", 100, 60, 175, 5, "Layout & Motion"), false, "Scales odometer card dimensions."),
        fHint(fNum("animSpeed", "Roll Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Controls odometer rolling speed."),
        fHint(fBool("enableShadow", "Card Shadow", true), false, "Soft floating drop shadow."),
        fHint(fBool("enableGlow", "Accent Glow", true), false, "Outer glow on growth pill & housing border.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var w = Math.round(u * 0.82 * scF);
        var h = Math.round(u * 0.42 * scF);
        var accHex = vColHex("accentColor", "#22C55E");
        var bgHex = vColHex("bgColor", "#0B1120");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#F8FAFC"));

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 20, defDark: 72 });

        var rig = addNullRig(c, cx, cy, "Revenue Odometer Rig");
        var card = addShapeLayer(c, { kind: "rounded", name: "Odometer Card Housing", size: [w, h], fill: bgHex, stroke: accHex, strokeWidth: 3 });
        card.parent = rig;
        card.transform.position.setValue([0, 0]);
        maybeDropShadow(card, true);

        var targetStr = vStr("targetValue", "128,450");
        var numClean = Number(targetStr.replace(/[^0-9.]/g, ""));
        if (isNaN(numClean) || numClean <= 0) numClean = 128450;
        var prefStr = vStr("prefix", "$");

        var numLayer = addTextLayer(c, { text: prefStr + targetStr, name: "Odometer Counter", size: Math.max(20, Math.round(w * 0.135)), fill: inkHex, justify: "center" });
        numLayer.parent = rig;
        numLayer.transform.position.setValue([-Math.round(w * 0.08), -Math.round(h * 0.02)]);
        var durSec = speedDur(1.35);
        var exprOdo =
          "var t = clamp((time - inPoint) / " + durSec.toFixed(3) + ", 0, 1);\n" +
          "var e = 1 - Math.pow(1 - t, 3);\n" +
          "var v = Math.round(" + numClean + " * e);\n" +
          "var s = String(v);\n" +
          "var out = ''; var cnt = 0;\n" +
          "for (var i = s.length - 1; i >= 0; i--) { out = s.charAt(i) + out; cnt++; if (cnt % 3 === 0 && i > 0) out = ',' + out; }\n" +
          JSON.stringify(prefStr) + " + out;";
        try { safeSetTextExpression(numLayer, exprOdo); } catch (ignore) {}

        var pillW = Math.round(w * 0.24);
        var pillH = Math.max(24, Math.round(h * 0.22));
        var pill = addShapeLayer(c, { kind: "rounded", name: "Delta Growth Pill", size: [pillW, pillH], fill: accHex });
        pill.parent = rig;
        pill.transform.position.setValue([Math.round(w * 0.30), -Math.round(h * 0.06)]);
        maybeOuterGlow(pill, true);
        var dTxt = addTextLayer(c, { text: vStr("deltaText", "+42.8%"), name: "Delta Label", size: Math.max(10, Math.round(w * 0.038)), fill: "#052E16", justify: "center" });
        dTxt.parent = rig;
        dTxt.transform.position.setValue([Math.round(w * 0.30), -Math.round(h * 0.035)]);

        var lbl = addTextLayer(c, { text: vStr("metricLabel", "ANNUAL RECURRING REVENUE"), name: "Odometer Metric Title", size: Math.max(9, Math.round(w * 0.034)), fill: "#94A3B8", justify: "center" });
        lbl.parent = rig;
        lbl.transform.position.setValue([0, Math.round(h * 0.27)]);

        rig.transform.scale.setValueAtTime(t0, [86, 86]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.28), [104, 104]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.44), [100, 100]);
        easeAll(rig.transform.scale, 86, 75);
        return "Created Mechanical Money / Metric Odometer.";
      }
    },
    {
      id: "tpl_reddit_story_card",
      name: "Reddit / Forum Story Post Card",
      category: "Templates",
      kind: "social",
      role: "Faceless / Social",
      colors: [[1.0, 0.27, 0.0, 1], [0.07, 0.08, 0.10, 1]],
      desc: "Clean Dark/Light social forum story post card with subreddit pill, animated upvote counter column, headline & comments badge.",
      guide: {
        summary: "Built for viral faceless storytelling & thread narration Reels with dark or light theme modes and spring pop entrance.",
        layersInfo: "Atmospheric backdrop + Rounded Forum Card + Upvote Column & Orange Arrow + Subreddit Badge + Story Title + Comments Pill.",
        howToUse: "Customize Subreddit Tag, Post Headline, Upvotes Text, Theme (Dark/Light) & Accent Color.",
        proTip: "Follow with CaptionKit SRT voiceover subtitles underneath while keeping this post card pinned in the upper half."
      },
      schema: [
        fHint(fText("subreddit", "Subreddit / Tag", "r/NoStupidQuestions"), true, "Forum community badge shown at top left."),
        fHint(fText("headline", "Post Headline", "What is an unspoken rule everyone agrees on?"), true, "Bold story thread question or title."),
        fHint(fText("upvotesText", "Upvotes Text", "24.8k"), true, "Displayed vote count on left reaction bar."),
        fHint(fSel("themeMode", "Theme", "Dark", ["Dark", "Light"], "Colors"), true, "Toggle between Dark Night Mode and Crisp Light Forum card."),
        fHint(fColor("accentColor", "Accent Color", "#FF4500"), true, "Upvote arrow & subreddit accent highlight."),
        fHint(fText("authorTag", "Author & Timestamp", "u/midnight_editor · 4h ago"), false, "Sub-metadata author line next to subreddit."),
        fHint(fText("commentsText", "Comments Badge", "1.9k Comments"), false, "Comment counter pill on footer."),
        fHint(fText("fontFamily", "Font Family", "Inter"), false, "Typography font face."),
        fHint(fColor("bgColor", "Custom Card Bg", "#11131A"), false, "Custom card fill (overrides Dark default)."),
        fHint(fColor("textColor", "Custom Ink Color", "#F8FAFC"), false, "Custom headline ink color."),
        fHint(fColor("primaryColor", "Primary Color", "#F8FAFC"), false, "Brand Kit fallback text color."),
        fHint(fNum("cardScale", "Card Scale %", 100, 60, 175, 5, "Layout & Motion"), false, "Scale factor for the post card."),
        fHint(fNum("animSpeed", "Pop Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Controls card spring entrance timing.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.48;
        var w = Math.round(u * 0.84 * scF);
        var h = Math.round(u * 0.44 * scF);
        var isLight = vSelIndex("themeMode", ["Dark", "Light"], 0) === 1;
        var accHex = vColHex("accentColor", "#EA580C");
        var cardHex = isLight ? "#F4F1EA" : vColHex("bgColor", "#12161F");
        var inkHex = isLight ? "#141413" : vColHex("textColor", vColHex("primaryColor", "#F1F5F9"));

        ensurePlateMedia(c, "09_urban_clouds_loop.mp4", { pad: 20, applyBackdropOptics: true, defBlur: 18, defDark: 58 });

        var rig = addNullRig(c, cx, cy, "Reddit Story Rig");
        var card = addShapeLayer(c, { kind: "rounded", name: "Forum Story Card", size: [w, h], fill: cardHex, stroke: isLight ? "#D4CFC2" : "#283040", strokeWidth: 2 });
        card.parent = rig;
        card.transform.position.setValue([0, 0]);
        maybeDropShadow(card, true);
        if (isLight) {
          addEditorialTextureOverlay(c, "tex_archival_newsprint.jpg", "Forum Light Paper Tooth", "Multiply", 24, card, w - 4, h - 4);
        }

        var voteBg = addShapeLayer(c, { kind: "rounded", name: "Upvote Strip", size: [Math.round(w * 0.13), Math.round(h * 0.78)], fill: isLight ? "#E6E2D8" : "#1A202E" });
        voteBg.parent = rig;
        voteBg.transform.position.setValue([-Math.round(w * 0.39), 0]);

        var upTxt = addTextLayer(c, { text: "▲\n" + vStr("upvotesText", "24.8k"), name: "Upvote Counter", size: Math.max(10, Math.round(w * 0.034)), fill: accHex, justify: "center" });
        upTxt.parent = rig;
        upTxt.transform.position.setValue([-Math.round(w * 0.39), -Math.round(h * 0.02)]);

        var metaStr = vStr("subreddit", "r/NoStupidQuestions") + " · " + vStr("authorTag", "u/midnight_editor · 4h");
        var metaTxt = addTextLayer(c, { text: metaStr, name: "Forum Meta", size: Math.max(9, Math.round(w * 0.028)), fill: isLight ? "#475569" : "#94A3B8", justify: "left" });
        metaTxt.parent = rig;
        metaTxt.transform.position.setValue([-Math.round(w * 0.28), -Math.round(h * 0.25)]);

        var headTxt = addTextLayer(c, { text: vStr("headline", "What is an unspoken rule everyone agrees on?"), name: "Forum Story Title", size: Math.max(13, Math.round(w * 0.044)), fill: inkHex, justify: "left" });
        headTxt.parent = rig;
        headTxt.transform.position.setValue([-Math.round(w * 0.28), 0]);

        var cPill = addShapeLayer(c, { kind: "rounded", name: "Comments Pill", size: [Math.round(w * 0.26), Math.max(20, Math.round(h * 0.16))], fill: isLight ? "#E2E8F0" : "#1F2937" });
        cPill.parent = rig;
        cPill.transform.position.setValue([-Math.round(w * 0.15), Math.round(h * 0.28)]);
        var cTxt = addTextLayer(c, { text: vStr("commentsText", "1.9k Comments"), name: "Comments Text", size: Math.max(8, Math.round(w * 0.026)), fill: isLight ? "#334155" : "#CBD5E1", justify: "center" });
        cTxt.parent = rig;
        cTxt.transform.position.setValue([-Math.round(w * 0.15), Math.round(h * 0.30)]);

        rig.transform.scale.setValueAtTime(t0, [82, 82]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.24), [104, 104]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.40), [100, 100]);
        easeAll(rig.transform.scale, 86, 74);
        return "Created Reddit / Forum Story Post Card (" + (isLight ? "Light" : "Dark") + ").";
      }
    },
    {
      id: "tpl_tier_list_board",
      name: "S–F Tier List Ranking Board",
      category: "Templates",
      kind: "box",
      role: "Gaming / Ranking",
      colors: [[0.97, 0.44, 0.44, 1], [0.98, 0.80, 0.08, 1]],
      desc: "5-row color-coded S/A/B/C/F tier ranking board where badges & media tiles fly in sequentially and snap into assigned rows.",
      guide: {
        summary: "Builds an authentic TierMaker-style ranking board for commentary, tech reviews, and gaming tier lists.",
        layersInfo: "Dark Board Header + 5 Tier Rows (S, A, B, C, F) + Staggered Overshoot Ranking Badges/Media Tokens.",
        howToUse: "Enter pipe-separated Item Labels (e.g. GLOW|SHAKE|ROTO|CUT) and matching Item Tiers (e.g. S|A|B|F).",
        proTip: "Swap Media Slot A to place a framed product or character icon onto your top ranked badge!"
      },
      schema: [
        fHint(fText("headline", "Board Title", "ALL-TIME EDITING TIER LIST"), true, "Header title spanning top of the tier board."),
        fHint(fText("itemLabels", "Item Labels (pipe-separated)", "GLOW|SHAKE|ROTO|CUT"), true, "Up to 5 ranked item names separated by |."),
        fHint(fText("itemTiers", "Item Tiers (S|A|B|C|F)", "S|A|B|F"), true, "Matching target tier letters separated by |."),
        fHint(fMedia("mediaPath", "Media Slot A"), true, "Optional thumbnail artwork embedded into Badge #1."),
        fHint(fNum("animSpeed", "Stagger Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), true, "Controls how fast badges fly into their tier rows."),
        fHint(fText("fontFamily", "Font Family", "Impact"), false, "Typography font face."),
        fHint(fColor("bgColor", "Board Surface Color", "#090B10"), false, "Row background fill color."),
        fHint(fColor("textColor", "Title Ink Color", "#FFFFFF"), false, "Header & badge text color."),
        fHint(fColor("primaryColor", "Primary Text Color", "#FFFFFF"), false, "Brand Kit fallback ink color."),
        fHint(fColor("accentColor", "Highlight Border", "#F43F5E"), false, "Accent outline color for S-tier hero card."),
        fHint(fNum("cardScale", "Board Scale %", 100, 60, 160, 5, "Layout & Motion"), false, "Uniformly scales tier board size."),
        fHint(fBool("enableShadow", "Row Shadows", true), false, "Subtle shadow depth between tier cards.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.54;
        var bw = Math.round(u * 0.86 * scF);
        var rowH = Math.round(u * 0.125 * scF);
        var bgHex = vColHex("bgColor", "#090B10");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#FFFFFF"));
        var tiers = [
          { key: "S", col: "#F87171" },
          { key: "A", col: "#FB923C" },
          { key: "B", col: "#FACC15" },
          { key: "C", col: "#4ADE80" },
          { key: "F", col: "#60A5FA" }
        ];

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 22, defDark: 78 });

        var rig = addNullRig(c, cx, cy, "Tier Board Rig");
        var headY = -Math.round(rowH * 3.15);
        addTextLayer(c, { text: vStr("headline", "ALL-TIME EDITING TIER LIST"), name: "Tier Board Header", size: Math.max(14, Math.round(bw * 0.056)), fill: inkHex, justify: "center", position: [cx, cy + headY] });

        var rowYMap = {};
        var rowColCount = { S: 0, A: 0, B: 0, C: 0, F: 0 };
        var boxW = Math.round(rowH * 1.12);
        for (var r = 0; r < tiers.length; r++) {
          var ry = -Math.round(rowH * 2.15) + r * (rowH + 6);
          rowYMap[tiers[r].key] = ry;

          var rowBg = addShapeLayer(c, { kind: "rect", name: "Tier Row " + tiers[r].key, size: [bw, rowH], fill: bgHex, stroke: "#1E293B", strokeWidth: 2 });
          rowBg.parent = rig;
          rowBg.transform.position.setValue([0, ry]);

          var tagBox = addShapeLayer(c, { kind: "rect", name: "Tier Key " + tiers[r].key, size: [boxW, rowH], fill: tiers[r].col });
          tagBox.parent = rig;
          tagBox.transform.position.setValue([-Math.round(bw * 0.5 - boxW * 0.5), ry]);

          var tagTxt = addTextLayer(c, { text: tiers[r].key, name: "Tier Letter " + tiers[r].key, size: Math.max(14, Math.round(rowH * 0.48)), fill: "#09090B", justify: "center" });
          tagTxt.parent = rig;
          tagTxt.transform.position.setValue([-Math.round(bw * 0.5 - boxW * 0.5), ry + Math.round(rowH * 0.14)]);
        }

        var labels = vStr("itemLabels", "GLOW|SHAKE|ROTO|CUT").split("|");
        var tierChoices = vStr("itemTiers", "S|A|B|F").toUpperCase().split("|");
        var tokenW = Math.round(rowH * 1.35);
        var tokenH = Math.round(rowH * 0.78);

        for (var i = 0; i < Math.min(5, labels.length); i++) {
          var lbl = String(labels[i]).replace(/^\s+|\s+$/g, "");
          if (!lbl) continue;
          var tk = String(tierChoices[i] || "A").replace(/[^SABCF]/g, "") || "A";
          if (rowYMap[tk] === undefined) tk = "A";
          var colIdx = rowColCount[tk] || 0;
          rowColCount[tk] = colIdx + 1;

          var destX = -Math.round(bw * 0.5 - boxW - 18 - tokenW * 0.5) + colIdx * (tokenW + 10);
          var destY = rowYMap[tk];
          var tokRig = addNullRig(c, destX, destY, "Tier Token Rig " + (i + 1));
          tokRig.parent = rig;

          var badge = addShapeLayer(c, { kind: "rounded", name: "Tier Badge " + lbl, size: [tokenW, tokenH], fill: "#1E293B", stroke: vColHex("accentColor", "#F43F5E"), strokeWidth: 2 });
          badge.parent = tokRig;
          badge.transform.position.setValue([0, 0]);
          maybeDropShadow(badge, true);

          if (i === 0 && vStr("mediaPath", "")) {
            var mThumb = importMediaToComp(c, resolveMediaSlot("mediaPath", "02_leica_camera.jpg"), false);
            if (mThumb) {
              mThumb.parent = badge;
              mThumb.transform.position.setValue([0, 0]);
              fitBox(mThumb, tokenW - 6, tokenH - 6);
            }
          }

          var bt = addTextLayer(c, { text: lbl, name: "Badge Label " + lbl, size: Math.max(9, Math.round(tokenH * 0.34)), fill: "#FFFFFF", justify: "center" });
          bt.parent = tokRig;
          bt.transform.position.setValue([0, Math.round(tokenH * 0.12)]);

          var tIn = t0 + speedDur(0.16 + i * 0.20);
          tokRig.transform.scale.setValueAtTime(tIn, [175, 175]);
          tokRig.transform.scale.setValueAtTime(tIn + speedDur(0.18), [94, 94]);
          tokRig.transform.scale.setValueAtTime(tIn + speedDur(0.28), [100, 100]);
          tokRig.transform.opacity.setValueAtTime(Math.max(0, tIn - 0.02), 0);
          tokRig.transform.opacity.setValueAtTime(tIn + 0.04, 100);
          easeAll(tokRig.transform.scale, 86, 74);
        }
        return "Created S–F Tier List Ranking Board.";
      }
    },
    {
      id: "tpl_creator_lanyard_id",
      name: "Swinging 3D Creator ID Badge",
      category: "Templates",
      kind: "box",
      role: "Creator Intro",
      colors: [[0.22, 0.74, 0.97, 1], [0.06, 0.09, 0.16, 1]],
      desc: "Top-anchored lanyard strap with frosted vertical creator pass swinging via damped pendulum physics, avatar slot, handle & role tag.",
      guide: {
        summary: "Dynamic podcast & creator intro card swinging down cleanly on a lanyard strap with realistic pendulum decay.",
        layersInfo: "Dark backdrop + Top Pivot Lanyard Strap + Vertical Creator ID Pass + Framed Avatar + Name, Handle & Role Badge.",
        howToUse: "Customize Creator Name, Handle, Role Tag, Avatar Media, and Accent Color.",
        proTip: "Leave Avatar Media empty to showcase your bundled starter portrait or use Media Board -> Pin Media."
      },
      schema: [
        fHint(fText("headline", "Creator Name", "ALEX MERCER"), true, "Large display name on the ID badge."),
        fHint(fText("handleText", "Handle (@name)", "@alexmercer"), true, "Social handle shown below the name."),
        fHint(fText("roleTag", "Role Tag", "CREATIVE DIRECTOR"), true, "Colored pill tag at the bottom of the pass."),
        fHint(fMedia("mediaPath", "Avatar Media"), true, "Creator headshot or portrait clip cropped into badge frame."),
        fHint(fColor("accentColor", "Accent Color", "#38BDF8"), true, "Lanyard trim & role pill accent color."),
        fHint(fText("fontFamily", "Font Family", "Inter"), false, "Font face used on pass typography."),
        fHint(fColor("bgColor", "Pass Fill Color", "#0F172A"), false, "Card surface background color."),
        fHint(fColor("textColor", "Name Color", "#F8FAFC"), false, "Ink color for creator display name."),
        fHint(fColor("primaryColor", "Primary Color", "#F8FAFC"), false, "Brand Kit fallback ink color."),
        fHint(fNum("cardScale", "Badge Scale %", 100, 60, 170, 5, "Layout & Motion"), false, "Scales ID pass width & height."),
        fHint(fNum("animSpeed", "Swing Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Pendulum frequency & entrance timing."),
        fHint(fBool("enableShadow", "Pass Shadow", true), false, "Soft drop shadow behind swinging badge.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var passW = Math.round(u * 0.46 * scF);
        var passH = Math.round(u * 0.68 * scF);
        var accHex = vColHex("accentColor", "#38BDF8");
        var bgHex = vColHex("bgColor", "#0F172A");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#F8FAFC"));

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 22, defDark: 66 });

        var anchorY = Math.round(c.height * 0.08);
        var rig = addNullRig(c, cx, anchorY, "Creator Lanyard Pivot");

        var strapH = Math.round(u * 0.22 * scF);
        var strap = addShapeLayer(c, { kind: "rect", name: "Lanyard Strap", size: [Math.max(16, Math.round(passW * 0.14)), strapH], fill: accHex });
        strap.parent = rig;
        strap.transform.position.setValue([0, Math.round(strapH * 0.42)]);

        var cardCy = strapH + Math.round(passH * 0.48);
        var card = addShapeLayer(c, { kind: "rounded", name: "Creator ID Card", size: [passW, passH], fill: bgHex, stroke: accHex, strokeWidth: 3 });
        card.parent = rig;
        card.transform.position.setValue([0, cardCy]);
        maybeDropShadow(card, true);

        var avSize = Math.round(passW * 0.52);
        var avLayer = importMediaToComp(c, resolveMediaSlot("mediaPath", "04_street_portrait.jpg"), false);
        if (avLayer) {
          avLayer.parent = rig;
          avLayer.transform.position.setValue([0, cardCy - Math.round(passH * 0.16)]);
          fitBox(avLayer, avSize, avSize);
        }

        var nm = addTextLayer(c, { text: vStr("headline", "ALEX MERCER"), name: "Badge Creator Name", size: Math.max(12, Math.round(passW * 0.098)), fill: inkHex, justify: "center" });
        nm.parent = rig;
        nm.transform.position.setValue([0, cardCy + Math.round(passH * 0.14)]);

        var hd = addTextLayer(c, { text: vStr("handleText", "@alexmercer"), name: "Badge Handle", size: Math.max(9, Math.round(passW * 0.068)), fill: accHex, justify: "center" });
        hd.parent = rig;
        hd.transform.position.setValue([0, cardCy + Math.round(passH * 0.24)]);

        var rolePill = addShapeLayer(c, { kind: "rounded", name: "Role Tag Pill", size: [Math.round(passW * 0.72), Math.max(20, Math.round(passH * 0.10))], fill: accHex });
        rolePill.parent = rig;
        rolePill.transform.position.setValue([0, cardCy + Math.round(passH * 0.37)]);
        var roleTxt = addTextLayer(c, { text: vStr("roleTag", "CREATIVE DIRECTOR"), name: "Badge Role Label", size: Math.max(8, Math.round(passW * 0.052)), fill: "#09090B", justify: "center" });
        roleTxt.parent = rig;
        roleTxt.transform.position.setValue([0, cardCy + Math.round(passH * 0.395)]);

        rig.transform.position.setValueAtTime(t0, [cx, -Math.round(u * 0.35)]);
        rig.transform.position.setValueAtTime(t0 + speedDur(0.42), [cx, anchorY]);
        easeAll(rig.transform.position, 86, 75);

        if (rig.transform.rotation && rig.transform.rotation.canSetExpression) {
          var spd = vNum("animSpeed", 1.0, 0.4, 2.5);
          rig.transform.rotation.expression = "var t = Math.max(0, time - inPoint); Math.sin(t * " + (5.4 * spd).toFixed(2) + ") * 24 * Math.exp(-t * 1.85);";
        }
        return "Created Swinging 3D Creator ID Badge.";
      }
    },
    {
      id: "tpl_launch_countdown",
      name: "Split-Flap / Neon Countdown Timer",
      category: "Templates",
      kind: "type",
      role: "Challenge / Drop",
      colors: [[0.22, 0.74, 0.97, 1], [0.04, 0.06, 0.10, 1]],
      desc: "Live expression-driven MM:SS countdown clock with split-flap housing or Neon outline mode and urgency final-5s pulse.",
      guide: {
        summary: "Accurate expression-driven countdown timer card tailored for challenge timers, product drops, and high-stakes intros.",
        layersInfo: "Dark plate + Countdown Housing/Neon Border + Split Divider + Live MM:SS Countdown Expression + Deep Glow.",
        howToUse: "Set Start Seconds, Timer Label, Style (Split-Flap or Neon), Accent Color, and Glow Strength.",
        proTip: "Set Start Seconds to 10 or 5 for short vertical hooks — the numbers pulse automatically during the final 5 seconds!"
      },
      schema: [
        fHint(fNum("startSeconds", "Start Seconds", 30, 5, 600, 5, "Layout & Motion"), true, "Initial countdown seconds shown when clip starts."),
        fHint(fText("headline", "Timer Label", "DROP STARTS IN"), true, "Short uppercase header above countdown numbers."),
        fHint(fSel("styleMode", "Style", "Split-Flap", ["Split-Flap", "Neon"], "Effects & Polish"), true, "Choose mechanical split-flap boxes or sleek neon frame."),
        fHint(fColor("accentColor", "Accent Color", "#38BDF8"), true, "Timer border and glow highlight tint."),
        fHint(fNum("glowStrength", "Glow Strength", 60, 0, 100, 5, "Effects & Polish"), true, "Optional optical glow around bright countdown digits."),
        fHint(fText("fontFamily", "Font Family", "Courier New"), false, "Timer monospace display font."),
        fHint(fColor("bgColor", "Housing Fill Color", "#090D16"), false, "Background color inside timer boxes."),
        fHint(fColor("textColor", "Digit Color", "#F8FAFC"), false, "Main clock digit fill color."),
        fHint(fColor("primaryColor", "Primary Text Color", "#F8FAFC"), false, "Brand Kit fallback text color."),
        fHint(fNum("cardScale", "Timer Scale %", 100, 60, 175, 5, "Layout & Motion"), false, "Scales countdown frame cleanly."),
        fHint(fBool("enableShadow", "Drop Shadow", true), false, "Soft floating shadow beneath timer boxes.")
      ],
      apply: function () {
        var c = activeComp();
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var w = Math.round(u * 0.72 * scF);
        var h = Math.round(u * 0.34 * scF);
        var isNeon = vSelIndex("styleMode", ["Split-Flap", "Neon"], 0) === 1;
        var accHex = vColHex("accentColor", "#38BDF8");
        var bgHex = vColHex("bgColor", "#090D16");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#F8FAFC"));
        var startSec = Math.round(vNum("startSeconds", 30, 5, 600));
        var glowAmt = vNum("glowStrength", 60, 0, 100);

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 76 });

        var rig = addNullRig(c, cx, cy, "Countdown Rig");
        var box = addShapeLayer(c, {
          kind: "rounded",
          name: isNeon ? "Neon Timer Frame" : "Split-Flap Housing",
          size: [w, h],
          fill: isNeon ? false : bgHex,
          stroke: accHex,
          strokeWidth: isNeon ? 5 : 3
        });
        box.parent = rig;
        box.transform.position.setValue([0, 0]);
        maybeDropShadow(box, true);

        if (!isNeon) {
          var split = addShapeLayer(c, { kind: "rect", name: "Split-Flap Seam", size: [w - 8, 3], fill: "#020617" });
          split.parent = rig;
          split.transform.position.setValue([0, 0]);
        }

        var lbl = addTextLayer(c, { text: vStr("headline", "DROP STARTS IN"), name: "Timer Header", size: Math.max(10, Math.round(w * 0.056)), fill: accHex, justify: "center" });
        lbl.parent = rig;
        lbl.transform.position.setValue([0, -Math.round(h * 0.64)]);

        var mm0 = Math.floor(startSec / 60);
        var ss0 = startSec % 60;
        var initTxt = (mm0 < 10 ? "0" + mm0 : String(mm0)) + ":" + (ss0 < 10 ? "0" + ss0 : String(ss0));
        var clock = addTextLayer(c, { text: initTxt, name: "Countdown Digits", size: Math.max(24, Math.round(h * 0.56)), fill: isNeon ? accHex : inkHex, justify: "center" });
        clock.parent = rig;
        clock.transform.position.setValue([0, Math.round(h * 0.16)]);

        var cExpr =
          "var rem = Math.max(0, Math.ceil(" + startSec + " - (time - inPoint)));\n" +
          "var mm = Math.floor(rem / 60);\n" +
          "var ss = rem % 60;\n" +
          "(mm < 10 ? '0' + mm : String(mm)) + ':' + (ss < 10 ? '0' + ss : String(ss));";
        try { safeSetTextExpression(clock, cExpr); } catch (ignore) {}

        if (rig.transform.scale && rig.transform.scale.canSetExpression) {
          rig.transform.scale.expression = "var rem = " + startSec + " - (time - inPoint); (rem <= 5 && rem > 0) ? [100 + Math.abs(Math.sin(time * Math.PI * 2)) * 8, 100 + Math.abs(Math.sin(time * Math.PI * 2)) * 8] : [100, 100];";
        }

        if (glowAmt > 5 && hasPluginLoaded("ecfx.deep-glow")) {
          try { safeAddEffect(clock, "ecfx.deep-glow", { 1: 45, 2: 32, 3: Math.round(glowAmt * 1.8), 4: 60, 5: 24, 6: 100, 7: 0, 8: glowAmt }); } catch (ignore) {}
        }
        return "Created " + (isNeon ? "Neon" : "Split-Flap") + " Countdown Timer (" + initTxt + ").";
      }
    },
    {
      id: "tpl_apple_bento_grid",
      name: "Apple Keynote 5-Tile Bento Grid",
      category: "Templates",
      kind: "glass",
      role: "SaaS / Keynote",
      colors: [[0.22, 0.74, 0.97, 1], [0.06, 0.09, 0.16, 1]],
      desc: "Asymmetric 5-tile keynote bento showcase (hero media tile, bold KPI tile, 2 feature tiles, bottom highlight banner) with frosted edges.",
      guide: {
        summary: "Signature Apple event feature summary bento layout animating smoothly tile-by-tile with crisp rounded glass cards.",
        layersInfo: "Dark Plate + 5 Staggered Frosted Bento Tiles (Hero Photo, Stat KPI, Feature 1, Feature 2, Bottom Banner).",
        howToUse: "Set Hero Stat, Feature 1 & 2 text, drop Hero Media Slot image/video, and tune Accent Color.",
        proTip: "Pair with 'Apple Smooth' motion feel or add a SaaS CTA button after all 5 tiles settle."
      },
      schema: [
        fHint(fText("heroStat", "Hero Stat", "10x FASTER"), true, "Large headline stat displayed in the top-right KPI tile."),
        fHint(fText("feat1", "Feature 1", "Zero Cloud Lag"), true, "Concise feature callout inside middle tile 1."),
        fHint(fText("feat2", "Feature 2", "4K 60fps Export"), true, "Concise feature callout inside middle tile 2."),
        fHint(fMedia("mediaPath", "Hero Media Slot"), true, "Visual product screenshot or footage clipped inside the tall Hero tile."),
        fHint(fColor("accentColor", "Accent Color", "#38BDF8"), true, "KPI gradient border & highlight color."),
        fHint(fText("bottomTitle", "Highlight Banner", "BUILT FOR CREATORS · EFFECTCRAFT STUDIO"), false, "Wide summary line at the bottom of the grid."),
        fHint(fText("fontFamily", "Font Family", "Inter"), false, "Clean geometric Keynote typography font."),
        fHint(fColor("bgColor", "Tile Surface Color", "#0F172A"), false, "Card surface fill color."),
        fHint(fColor("textColor", "Text Ink Color", "#F8FAFC"), false, "Headline ink color across tiles."),
        fHint(fColor("primaryColor", "Primary Color", "#F8FAFC"), false, "Brand Kit fallback ink color."),
        fHint(fNum("cardScale", "Grid Scale %", 100, 60, 160, 5, "Layout & Motion"), false, "Scales entire 5-tile grid cleanly."),
        fHint(fNum("animSpeed", "Stagger Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Controls sequential tile pop cadence.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var bw = Math.round(u * 0.86 * scF);
        var bh = Math.round(u * 0.72 * scF);
        var gap = Math.max(8, Math.round(u * 0.022));
        var accHex = vColHex("accentColor", "#38BDF8");
        var tileHex = vColHex("bgColor", "#111622");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#F4F1EA"));

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 24, defDark: 78 });
        addEditorialTextureOverlay(c, "tex_glass_frosted_noise.png", "Keynote Bento Acrylic Sheen", "Screen", 16, null);

        var rig = addNullRig(c, cx, cy, "Bento Grid Rig");
        var leftW = Math.round((bw - gap) * 0.46);
        var rightW = bw - gap - leftW;
        var topRowH = Math.round((bh - gap * 2) * 0.74);
        var botH = bh - gap * 2 - topRowH;
        var subH = Math.round((topRowH - gap) * 0.5);

        var specs = [
          { name: "Bento Hero Media Tile", x: -Math.round((bw - leftW) * 0.5), y: -Math.round((bh - topRowH) * 0.5), w: leftW, h: topRowH, text: "", col: tileHex, brd: accHex, hasMedia: true },
          { name: "Bento KPI Stat Tile", x: Math.round((bw - rightW) * 0.5), y: -Math.round(bh * 0.5 - subH * 0.5), w: rightW, h: subH, text: vStr("heroStat", "10x FASTER"), col: tileHex, brd: accHex, isAcc: true },
          { name: "Bento Feature 1 Tile", x: Math.round((bw - rightW) * 0.5 - rightW * 0.26), y: -Math.round(bh * 0.5 - subH - gap - subH * 0.5), w: Math.round((rightW - gap) * 0.5), h: subH, text: vStr("feat1", "Zero Cloud Lag"), col: tileHex, brd: "#334155" },
          { name: "Bento Feature 2 Tile", x: Math.round((bw - rightW) * 0.5 + rightW * 0.26), y: -Math.round(bh * 0.5 - subH - gap - subH * 0.5), w: Math.round((rightW - gap) * 0.5), h: subH, text: vStr("feat2", "4K 60fps Export"), col: tileHex, brd: "#334155" },
          { name: "Bento Bottom Banner", x: 0, y: Math.round(bh * 0.5 - botH * 0.5), w: bw, h: botH, text: vStr("bottomTitle", "BUILT FOR CREATORS · EFFECTCRAFT STUDIO"), col: tileHex, brd: "#334155" }
        ];

        for (var i = 0; i < specs.length; i++) {
          var sp = specs[i];
          var tileRig = addNullRig(c, sp.x, sp.y, sp.name + " Rig");
          tileRig.parent = rig;
          var card = addShapeLayer(c, { kind: "rounded", name: sp.name, size: [sp.w, sp.h], fill: sp.col, stroke: sp.brd, strokeWidth: sp.isAcc ? 3 : 2 });
          card.parent = tileRig;
          card.transform.position.setValue([0, 0]);
          maybeDropShadow(card, true);

          if (sp.hasMedia) {
            var hm = importMediaToComp(c, resolveMediaSlot("mediaPath", "02_leica_camera.jpg"), false);
            if (hm) {
              hm.parent = card;
              hm.transform.position.setValue([0, 0]);
              fitBox(hm, sp.w - 8, sp.h - 8);
            }
          }
          if (sp.text) {
            var fs = sp.isAcc ? Math.max(16, Math.round(sp.w * 0.14)) : Math.max(10, Math.round(Math.min(sp.w, sp.h) * 0.19));
            var txt = addTextLayer(c, { text: sp.text, name: sp.name + " Text", size: fs, fill: sp.isAcc ? accHex : inkHex, justify: "center" });
            txt.parent = tileRig;
            txt.transform.position.setValue([0, Math.round(fs * 0.3)]);
          }

          var ts = t0 + speedDur(0.06 + i * 0.08);
          tileRig.transform.scale.setValueAtTime(ts, [88, 88]);
          tileRig.transform.scale.setValueAtTime(ts + speedDur(0.32), [100, 100]);
          tileRig.transform.opacity.setValueAtTime(ts, 0);
          tileRig.transform.opacity.setValueAtTime(ts + speedDur(0.18), 100);
          easeAll(tileRig.transform.scale, 86, 78);
        }
        return "Created Apple Keynote 5-Tile Bento Grid.";
      }
    },
    {
      id: "tpl_us_vs_them_card",
      name: "\"Us vs. Them\" Checklist Comparison",
      category: "Templates",
      kind: "box",
      role: "Commercial / Ad",
      colors: [[0.13, 0.77, 0.37, 1], [0.93, 0.27, 0.27, 1]],
      desc: "Side-by-side high-converting ad table comparing your brand's green checkmarks against a muted competitor column with red X marks.",
      guide: {
        summary: "Proven direct-response commercial comparison checklist highlighting clear product wins sequentially.",
        layersInfo: "Dark backdrop + Left Highlighted Brand Column (Checkmarks) + Right Competitor Column (Red X) + Sequential Feature Rows.",
        howToUse: "Enter Our Brand Name, Competitor Label, Rows separated by '|', and Primary / Accent Colors.",
        proTip: "Keep row names short (2–3 words each) so green checks and red X badges line up cleanly in 9:16 Reels."
      },
      schema: [
        fHint(fText("ourBrand", "Our Brand Name", "EFFECTCRAFT"), true, "Header title for left winning column."),
        fHint(fText("theirBrand", "Competitor Label", "OTHERS"), true, "Header title for right muted column."),
        fHint(fText("rowsText", "Rows (pipe-separated)", "4K Native Speed|No Monthly Fee|1-Click Templates|Local Privacy"), true, "Up to 4 comparison feature rows separated by |."),
        fHint(fColor("primaryColor", "Primary Color", "#F8FAFC"), true, "Brand headline & row text ink color."),
        fHint(fColor("accentColor", "Accent Color", "#22C55E"), true, "Highlight column outline and checkmark color."),
        fHint(fText("fontFamily", "Font Family", "Inter"), false, "Comparison table typography font."),
        fHint(fColor("bgColor", "Column Card Color", "#0B101B"), false, "Card surface background color."),
        fHint(fColor("textColor", "Row Ink Color", "#F8FAFC"), false, "Feature label text color."),
        fHint(fNum("cardScale", "Table Scale %", 100, 60, 165, 5, "Layout & Motion"), false, "Uniform scale of both comparison columns."),
        fHint(fNum("animSpeed", "Reveal Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Controls staggered row animation speed.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var colW = Math.round(u * 0.41 * scF);
        var colH = Math.round(u * 0.62 * scF);
        var gap = Math.round(u * 0.04 * scF);
        var accHex = vColHex("accentColor", "#16A34A");
        var pHex = vColHex("primaryColor", vColHex("textColor", "#F4F1EA"));
        var cardHex = vColHex("bgColor", "#12161E");

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 78 });
        addEditorialTextureOverlay(c, "tex_editorial_grid_dot.png", "Comparison Table Blueprint Grid", "Screen", 14, null);

        var rig = addNullRig(c, cx, cy, "Us vs Them Rig");
        var lx = -Math.round(colW * 0.5 + gap * 0.5);
        var rx = Math.round(colW * 0.5 + gap * 0.5);

        var usCard = addShapeLayer(c, { kind: "rounded", name: "Us Highlight Column", size: [colW, colH], fill: cardHex, stroke: accHex, strokeWidth: 2 });
        usCard.parent = rig;
        usCard.transform.position.setValue([lx, 0]);
        maybeDropShadow(usCard, true);

        var themCard = addShapeLayer(c, { kind: "rounded", name: "Them Muted Column", size: [colW, Math.round(colH * 0.94)], fill: "#181C26", stroke: "#334155", strokeWidth: 1 });
        themCard.parent = rig;
        themCard.transform.position.setValue([rx, 0]);
        themCard.transform.opacity.setValue(85);

        addTextLayer(c, { text: vStr("ourBrand", "EFFECTCRAFT"), name: "Us Header", size: Math.max(11, Math.round(colW * 0.10)), fill: accHex, justify: "center", position: [cx + lx, cy - Math.round(colH * 0.34)] });
        addTextLayer(c, { text: vStr("theirBrand", "OTHERS"), name: "Them Header", size: Math.max(10, Math.round(colW * 0.092)), fill: "#94A3B8", justify: "center", position: [cx + rx, cy - Math.round(colH * 0.32)] });

        var rows = vStr("rowsText", "4K Native Speed|No Monthly Fee|1-Click Templates|Local Privacy").split("|");
        for (var i = 0; i < Math.min(4, rows.length); i++) {
          var rowTxt = String(rows[i]).replace(/^\s+|\s+$/g, "");
          if (!rowTxt) continue;
          var ry = -Math.round(colH * 0.12) + i * Math.round(colH * 0.18);
          var ts = t0 + speedDur(0.14 + i * 0.14);

          var lT = addTextLayer(c, { text: "+ " + rowTxt, name: "Us Row " + (i + 1), size: Math.max(9, Math.round(colW * 0.068)), fill: pHex, justify: "center" });
          lT.parent = rig;
          lT.transform.position.setValue([lx, ry]);
          lT.transform.opacity.setValueAtTime(ts, 0);
          lT.transform.opacity.setValueAtTime(ts + speedDur(0.16), 100);

          var rT = addTextLayer(c, { text: "x  " + rowTxt, name: "Them Row " + (i + 1), size: Math.max(9, Math.round(colW * 0.066)), fill: "#EF4444", justify: "center" });
          rT.parent = rig;
          rT.transform.position.setValue([rx, ry]);
          rT.transform.opacity.setValueAtTime(ts, 0);
          rT.transform.opacity.setValueAtTime(ts + speedDur(0.16), 75);
        }

        rig.transform.scale.setValueAtTime(t0, [88, 88]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.32), [100, 100]);
        easeAll(rig.transform.scale, 86, 76);
        return "Created 'Us vs. Them' Checklist Comparison Card.";
      }
    },
    {
      id: "tpl_review_stars_card",
      name: "5-Star Social Proof Testimonial",
      category: "Templates",
      kind: "glass",
      role: "Ads / Social Proof",
      colors: [[0.98, 0.80, 0.08, 1], [0.07, 0.09, 0.15, 1]],
      desc: "Frosted customer testimonial card with sequentially bouncing 5-star row, bold review quote, avatar slot & Verified Buyer badge.",
      guide: {
        summary: "Builds high-trust social proof ad cards with animated popping stars, reviewer avatar, quote body & verified badge pill.",
        layersInfo: "Dark Plate + Frosted Review Card + 5 Bouncing Star Icons + Quote Body + Avatar Slot + Verified Buyer Pill.",
        howToUse: "Edit Quote Text, Reviewer Name, Star Count (1-5), Verified Badge Text & Star Accent Color.",
        proTip: "Swap Reviewer Avatar slot via Media Board -> Pin Media to feature real creator portraits cleanly."
      },
      schema: [
        fHint(fText("headline", "Quote Text", "\"Cut my editing time in half on every single client reel.\""), true, "Main customer quote displayed across center of card."),
        fHint(fText("reviewerName", "Reviewer Name", "Maya Lin · Creative Producer"), true, "Reviewer attribution name shown beside avatar."),
        fHint(fNum("starCount", "Star Count (1-5)", 5, 1, 5, 1, "Layout & Motion"), true, "Number of gold rating stars shown at top of card."),
        fHint(fText("badgeText", "Verified Badge Text", "VERIFIED BUYER"), true, "Trust pill badge placed beside reviewer name."),
        fHint(fColor("accentColor", "Accent Color", "#FACC15"), true, "Color applied to the animated rating stars."),
        fHint(fMedia("mediaPath", "Reviewer Avatar"), false, "Circular headshot avatar slot."),
        fHint(fText("fontFamily", "Font Family", "Inter"), false, "Quote and attribution font face."),
        fHint(fColor("bgColor", "Card Fill Color", "#111827"), false, "Card surface fill color."),
        fHint(fColor("textColor", "Quote Ink Color", "#F8FAFC"), false, "Main review text ink color."),
        fHint(fColor("primaryColor", "Primary Color", "#F8FAFC"), false, "Brand Kit fallback ink color."),
        fHint(fNum("cardScale", "Card Scale %", 100, 60, 170, 5, "Layout & Motion"), false, "Scales overall testimonial card dimensions."),
        fHint(fNum("animSpeed", "Pop Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Speed of the staggered 5-star spring reveal.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var w = Math.round(u * 0.84 * scF);
        var h = Math.round(u * 0.48 * scF);
        var accHex = vColHex("accentColor", "#FACC15");
        var bgHex = vColHex("bgColor", "#111827");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#F8FAFC"));
        var stars = Math.max(1, Math.min(5, Math.round(vNum("starCount", 5, 1, 5))));

        ensurePlateMedia(c, "03_mountain_golden.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 72 });

        var rig = addNullRig(c, cx, cy, "Review Stars Rig");
        var card = addShapeLayer(c, { kind: "rounded", name: "Testimonial Card", size: [w, h], fill: bgHex, stroke: "#334155", strokeWidth: 2 });
        card.parent = rig;
        card.transform.position.setValue([0, 0]);
        maybeDropShadow(card, true);

        var stSize = Math.round(w * 0.056);
        var gap = Math.round(stSize * 1.45);
        var startX = -Math.round((stars - 1) * gap * 0.5);
        for (var si = 0; si < stars; si++) {
          var sx = startX + si * gap;
          var star = addShapeLayer(c, { kind: "star", name: "Review Star " + (si + 1), size: [stSize, stSize], fill: accHex });
          star.parent = rig;
          star.transform.position.setValue([sx, -Math.round(h * 0.28)]);
          var ts = t0 + speedDur(0.10 + si * 0.08);
          star.transform.scale.setValueAtTime(ts, [0, 0]);
          star.transform.scale.setValueAtTime(ts + speedDur(0.16), [132, 132]);
          star.transform.scale.setValueAtTime(ts + speedDur(0.26), [100, 100]);
          easeAll(star.transform.scale, 88, 72);
        }

        var qt = addTextLayer(c, { text: vStr("headline", "\"Cut my editing time in half on every single client reel.\""), name: "Testimonial Quote", size: Math.max(12, Math.round(w * 0.044)), fill: inkHex, justify: "center" });
        qt.parent = rig;
        qt.transform.position.setValue([0, -Math.round(h * 0.02)]);

        var avSz = Math.round(h * 0.22);
        var avL = importMediaToComp(c, resolveMediaSlot("mediaPath", "04_street_portrait.jpg"), false);
        if (avL) {
          avL.parent = rig;
          avL.transform.position.setValue([-Math.round(w * 0.34), Math.round(h * 0.27)]);
          fitBox(avL, avSz, avSz);
        }

        var rev = addTextLayer(c, { text: vStr("reviewerName", "Maya Lin · Creative Producer"), name: "Reviewer Name", size: Math.max(10, Math.round(w * 0.032)), fill: "#CBD5E1", justify: "left" });
        rev.parent = rig;
        rev.transform.position.setValue([-Math.round(w * 0.23), Math.round(h * 0.24)]);

        var vPill = addShapeLayer(c, { kind: "rounded", name: "Verified Pill", size: [Math.round(w * 0.28), Math.max(18, Math.round(h * 0.12))], fill: "#166534" });
        vPill.parent = rig;
        vPill.transform.position.setValue([-Math.round(w * 0.09), Math.round(h * 0.35)]);
        var vTxt = addTextLayer(c, { text: vStr("badgeText", "VERIFIED BUYER"), name: "Verified Label", size: Math.max(8, Math.round(w * 0.022)), fill: "#86EFAC", justify: "center" });
        vTxt.parent = rig;
        vTxt.transform.position.setValue([-Math.round(w * 0.09), Math.round(h * 0.37)]);

        rig.transform.scale.setValueAtTime(t0, [86, 86]);
        rig.transform.scale.setValueAtTime(t0 + speedDur(0.32), [100, 100]);
        easeAll(rig.transform.scale, 86, 76);
        return "Created " + stars + "-Star Social Proof Testimonial Card.";
      }
    },
    {
      id: "tpl_price_slash_promo",
      name: "Flash Sale Price-Slash Slam",
      category: "Templates",
      kind: "box",
      role: "E-Commerce / Promo",
      colors: [[0.96, 0.25, 0.37, 1], [0.98, 0.80, 0.08, 1]],
      desc: "High-converting e-commerce offer lockup: original price gets crossed out by an animated Trim-Path slash before discounted price slams in with glow.",
      guide: {
        summary: "Classic direct-response e-commerce price drop graphic featuring animated strike-through slash, scale slam & CTA pill.",
        layersInfo: "Dark Plate + Offer Pill + Old Price + Trim-Path Diagonal Slash + Discounted Sale Price Slam + Deep Glow + CTA Button.",
        howToUse: "Set Old Price, Sale Price, Offer Badge, CTA Label, and Accent Color.",
        proTip: "Auto-SFX automatically drops a punchy Impact Boom right when the discounted price hits scale 100%."
      },
      schema: [
        fHint(fText("oldPrice", "Old Price ($99)", "$99"), true, "Original retail price shown before diagonal slash."),
        fHint(fText("salePrice", "Sale Price ($29)", "$29"), true, "Discounted offer price slamming in at center."),
        fHint(fText("offerBadge", "Offer Badge (FLASH SALE)", "FLASH SALE"), true, "Top alert pill above prices."),
        fHint(fText("ctaLabel", "CTA Label", "GET INSTANT ACCESS"), true, "Bottom action pill button label."),
        fHint(fColor("accentColor", "Accent Color", "#F43F5E"), true, "Diagonal slash line, offer badge & CTA highlight color."),
        fHint(fText("fontFamily", "Font Family", "Impact"), false, "Bold display font face."),
        fHint(fColor("bgColor", "Backdrop Tint", "#09090B"), false, "Dark promo scrim tint."),
        fHint(fColor("textColor", "Sale Price Color", "#FFFFFF"), false, "Main sale price fill color."),
        fHint(fColor("primaryColor", "Primary Color", "#FFFFFF"), false, "Brand Kit fallback text color."),
        fHint(fNum("cardScale", "Lockup Scale %", 100, 60, 175, 5, "Layout & Motion"), false, "Scales promotional price lockup proportions."),
        fHint(fNum("animSpeed", "Slam Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Controls strike-through slash and price slam speed."),
        fHint(fBool("enableGlow", "Deep Optical Glow", true), false, "Applies ecfx.deep-glow to the discounted sale price.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var accHex = vColHex("accentColor", "#F43F5E");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#FFFFFF"));

        ensurePlateMedia(c, "05_vintage_car.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 78 });

        var rig = addNullRig(c, cx, cy, "Price Slash Rig");
        var badPill = addShapeLayer(c, { kind: "rounded", name: "Flash Sale Badge", size: [Math.round(u * 0.40 * scF), Math.max(24, Math.round(u * 0.08))], fill: accHex });
        badPill.parent = rig;
        badPill.transform.position.setValue([0, -Math.round(u * 0.25 * scF)]);
        addTextLayer(c, { text: vStr("offerBadge", "FLASH SALE"), name: "Offer Badge Label", size: Math.max(10, Math.round(u * 0.040)), fill: "#FFFFFF", justify: "center" }).parent = rig;
        c.layer("Offer Badge Label").transform.position.setValue([0, -Math.round(u * 0.232 * scF)]);

        var oldPos = [cx - Math.round(u * 0.18 * scF), cy - Math.round(u * 0.06 * scF)];
        var oldTxt = addTextLayer(c, { text: vStr("oldPrice", "$99"), name: "Old Price", size: Math.max(20, Math.round(u * 0.11 * scF)), fill: "#94A3B8", justify: "center" });
        oldTxt.parent = rig;
        oldTxt.transform.position.setValue([-Math.round(u * 0.18 * scF), -Math.round(u * 0.04 * scF)]);

        var slashSpan = Math.round(u * 0.14 * scF);
        var slashRes = app.run("shape.newPath", {
          space: "comp",
          vertices: [[oldPos[0] - slashSpan, oldPos[1] + Math.round(slashSpan * 0.45)], [oldPos[0] + slashSpan, oldPos[1] - Math.round(slashSpan * 0.45)]],
          closed: false,
          fill: false,
          stroke: accHex,
          strokeWidth: Math.max(6, Math.round(u * 0.018)),
          name: "Diagonal Price Slash"
        });
        addTrimAnimation(c, slashRes, t0 + speedDur(0.24), 0.28, false);

        var saleTxt = addTextLayer(c, { text: vStr("salePrice", "$29"), name: "Sale Price Slam", size: Math.max(28, Math.round(u * 0.19 * scF)), fill: inkHex, justify: "center" });
        saleTxt.parent = rig;
        saleTxt.transform.position.setValue([Math.round(u * 0.14 * scF), Math.round(u * 0.02 * scF)]);
        maybeDropShadow(saleTxt, true);
        if (vBool("enableGlow", true) && hasPluginLoaded("ecfx.deep-glow")) {
          try { safeAddEffect(saleTxt, "ecfx.deep-glow", { 1: 50, 2: 36, 3: 135, 4: 60, 5: 25, 6: 100, 7: 0, 8: 85 }); } catch (ignore) {}
        }

        var tSlam = t0 + speedDur(0.50);
        saleTxt.transform.opacity.setValueAtTime(Math.max(0, tSlam - 0.02), 0);
        saleTxt.transform.opacity.setValueAtTime(tSlam + 0.04, 100);
        saleTxt.transform.scale.setValueAtTime(tSlam, [240, 240]);
        saleTxt.transform.scale.setValueAtTime(tSlam + speedDur(0.14), [94, 94]);
        saleTxt.transform.scale.setValueAtTime(tSlam + speedDur(0.24), [100, 100]);
        easeAll(saleTxt.transform.scale, 88, 72);

        var ctaPill = addShapeLayer(c, { kind: "rounded", name: "Promo CTA Button", size: [Math.round(u * 0.56 * scF), Math.max(28, Math.round(u * 0.10 * scF))], fill: accHex });
        ctaPill.parent = rig;
        ctaPill.transform.position.setValue([0, Math.round(u * 0.24 * scF)]);
        var ctaTxt = addTextLayer(c, { text: vStr("ctaLabel", "GET INSTANT ACCESS"), name: "Promo CTA Text", size: Math.max(10, Math.round(u * 0.040)), fill: "#FFFFFF", justify: "center" });
        ctaTxt.parent = rig;
        ctaTxt.transform.position.setValue([0, Math.round(u * 0.258 * scF)]);
        return "Created Flash Sale Price-Slash Slam.";
      }
    },
    {
      id: "tpl_depth_photo_pop",
      name: "AI Depth 3D Photo Pop-Out",
      category: "Templates",
      kind: "parallax",
      role: "3D Depth Showcase",
      colors: [C.accent, [0.10, 0.14, 0.24, 1]],
      desc: "3-plane 3D depth parallax photo pop-out (blurred bokeh background, center 3D title, cutout foreground) — works standalone OR with AI Sidecar depth passes.",
      guide: {
        summary: "Creates instant multi-plane 3D parallax photo depth with camera dolly and blurred bokeh background even when no AI model weights are installed.",
        layersInfo: "3D Blurred Bokeh Background + 3D Center Headline + Foreground Subject Plate (+ optional AI Depth Pass matte) + 3D Dolly Camera.",
        howToUse: "Drop any Photo Media, type Headline Text, optionally attach an AI Depth / Matte PNG, and adjust Bg Bokeh & Camera Speed.",
        proTip: "Enable 'Local AI Sidecar' in Modules to generate exact Video Depth Anything maps for Pixel-Perfect Text-Behind-Subject."
      },
      schema: [
        fHint(fText("headline", "Headline Text", "BEYOND DEPTH"), true, "Oversized 3D headline sandwiched cleanly behind the foreground plane."),
        fHint(fMedia("mediaPath", "Photo Media"), true, "Hero photo used for both blurred backdrop and popped foreground."),
        fHint(fMedia("depthPath", "Depth / Matte (Optional)"), true, "Optional grayscale depth map generated by AI Sidecar."),
        fHint(fNum("bokehStrength", "Bg Bokeh Strength", 18, 0, 60, 2, "Effects & Polish"), true, "Soft lens blur applied behind subject and title."),
        fHint(fNum("animSpeed", "Camera Dolly Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), true, "Speed of the smooth 3D camera push-in."),
        fHint(fText("fontFamily", "Font Family", "Montserrat"), false, "Font face for sandwiched 3D headline."),
        fHint(fColor("primaryColor", "Headline Color", "#FFFFFF"), false, "Main headline fill color."),
        fHint(fColor("textColor", "Text Ink Color", "#FFFFFF"), false, "Alias for headline color."),
        fHint(fColor("accentColor", "Accent Color", "#38BDF8"), false, "Optional subtle text glow accent."),
        fHint(fColor("bgColor", "Backdrop Tint", "#090D16"), false, "Fallback solid backdrop tint."),
        fHint(fNum("zStep", "3D Plane Z Gap px", 260, 80, 500, 20, "Layout & Motion"), false, "Z-depth separation distance between background, text, and foreground.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var cx = c.width * 0.5;
        var cy = c.height * 0.5;
        var zGap = vNum("zStep", 260, 80, 500);
        var bokeh = vNum("bokehStrength", 18, 0, 60);
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#FFFFFF"));
        var photoPath = resolveMediaSlot("mediaPath", "04_street_portrait.jpg");

        var bg = importMediaToComp(c, photoPath, true);
        if (!bg) bg = c.layers.addSolid(vColRgb("bgColor", "#090D16"), "Depth Fallback Bg", c.width, c.height, 1, c.duration);
        bg.name = "3D Depth Background";
        bg.threeDLayer = true;
        fitCover(c, bg, 120);
        safeSetValue(c, bg.transform.position, [cx, cy, zGap]);
        if (bokeh > 0.5) {
          if (hasPluginLoaded("ecfx.lens-bokeh")) {
            try { safeAddEffect(bg, "ecfx.lens-bokeh", { 1: bokeh, 2: 6, 3: 15, 4: 45, 5: 68, 6: 50, 7: 100 }); } catch (ignore) {}
          } else {
            try { var gb = bg.effect.addProperty("ec.blur.gaussian"); gb.property(1).setValue(bokeh); } catch (ignore) {}
          }
        }

        var txt = addTextLayer(c, { text: vStr("headline", "BEYOND DEPTH"), name: "3D Depth Sandwiched Text", size: Math.max(24, Math.round(u * 0.145)), fill: inkHex, justify: "center" });
        txt.threeDLayer = true;
        safeSetValue(c, txt.transform.position, [cx, cy, 0]);
        maybeDropShadow(txt, true);

        var fg = importMediaToComp(c, photoPath, false);
        if (fg) {
          fg.name = "3D Depth Foreground Cutout";
          fg.threeDLayer = true;
          fitCover(c, fg, 20);
          safeSetValue(c, fg.transform.position, [cx, cy, -Math.round(zGap * 0.85)]);
          var dPath = vStr("depthPath", "");
          if (dPath) {
            var dpLayer = importMediaToComp(c, normalizeMediaPath(dPath), false);
            if (dpLayer) {
              dpLayer.name = "AI Depth Pass Matte";
              dpLayer.threeDLayer = true;
              fitCover(c, dpLayer, 20);
              safeSetValue(c, dpLayer.transform.position, [cx, cy, -Math.round(zGap * 0.85)]);
              try { fg.setTrackMatte(dpLayer, TrackMatteType.LUMA); } catch (ignore) {}
            }
          } else {
            try {
              var lw = fg.width || c.width;
              var lh = fg.height || c.height;
              app.run("layer.addMask", { layer: fg.id, shape: "ellipse", rect: [lw * 0.18, lh * 0.10, lw * 0.64, lh * 0.84], feather: 48 });
            } catch (ignore) {}
          }
        }

        var cam = c.layers.addCamera("Depth Pop 3D Camera", [cx, cy]);
        var baseZ = -Math.round(c.width * 0.92);
        safeSetValue(c, cam.transform.pointOfInterest, [cx, cy, 0]);
        cam.transform.position.setValueAtTime(t0, [cx - 40, cy, baseZ]);
        cam.transform.position.setValueAtTime(t0 + speedDur(1.8), [cx + 40, cy, Math.round(baseZ * 0.78)]);
        easeAll(cam.transform.position, 72, 72);
        return "Created AI Depth 3D Photo Pop-Out.";
      }
    },
    {
      id: "tpl_physics_word_drop",
      name: "Gravity Word & Logo Pile-Up",
      category: "Templates",
      kind: "box",
      role: "Physics Showcase",
      colors: [C.accent, C.mint],
      desc: "Drops 3–6 bold word pills from above top edge onto a configurable floor Y with damped gravity-bounce physics keyframes & natural tilt.",
      guide: {
        summary: "Standalone kinetic gravity word drop using multi-bounce analytical restitution keyframes (upgradable inside the Matter.js Physics Sandbox).",
        layersInfo: "Dark backdrop + Staggered Pill & Text Rigs + Damped Floor-Bounce Keyframes.",
        howToUse: "Enter 3-6 pipe-separated Words, tune Bounciness %, Floor Height %, Pill Color & Text Color.",
        proTip: "Want custom walls or explosion blasts? Enable '3D & Physics' in Modules and click 'Pull Selected Layers' in the Matter.js Physics Sandbox."
      },
      schema: [
        fHint(fText("wordsText", "Words (pipe-separated)", "CREATE|EDIT|SHIP|VIRAL"), true, "3 to 6 punchy words or tags separated by |."),
        fHint(fNum("bounciness", "Bounciness %", 52, 0, 90, 4, "Layout & Motion"), true, "Bounce restitution percentage upon hitting floor Y."),
        fHint(fNum("floorY", "Floor Height %", 78, 40, 95, 2, "Layout & Motion"), true, "Vertical screen percentage where dropped words land."),
        fHint(fColor("bgColor", "Pill Color", "#1E293B"), true, "Background pill capsule color behind words."),
        fHint(fColor("textColor", "Text Color", "#F8FAFC"), true, "Display text color inside each pill."),
        fHint(fColor("accentColor", "Border Accent", "#38BDF8"), false, "Outline stroke highlight on word pills."),
        fHint(fColor("primaryColor", "Primary Color", "#F8FAFC"), false, "Brand Kit fallback text color."),
        fHint(fText("fontFamily", "Font Family", "Impact"), false, "Bold display font face."),
        fHint(fNum("animSpeed", "Gravity Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Multiplier controlling fall and bounce speed."),
        fHint(fBool("enableShadow", "Pill Shadows", true), false, "Soft drop shadows under bouncing word pills.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var words = vStr("wordsText", "CREATE|EDIT|SHIP|VIRAL").split("|");
        var clean = [];
        for (var wi = 0; wi < words.length; wi++) {
          var s = String(words[wi]).replace(/^\s+|\s+$/g, "");
          if (s) clean.push(s);
        }
        if (clean.length === 0) clean = ["CREATE", "EDIT", "VIRAL"];
        clean = clean.slice(0, 6);

        var floorPx = Math.round(c.height * (vNum("floorY", 78, 40, 95) / 100.0));
        var rest = vNum("bounciness", 52, 0, 90) / 100.0;
        var pillHex = vColHex("bgColor", "#1E293B");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#F8FAFC"));
        var accHex = vColHex("accentColor", "#38BDF8");

        ensurePlateMedia(c, "01_neon_tokyo.jpg", { pad: 20, applyBackdropOptics: true, defBlur: 24, defDark: 78 });

        var pillH = Math.max(38, Math.round(u * 0.11));
        var pillW = Math.round(u * 0.34);
        var tilts = [-4.5, 3.8, -2.5, 5.2, -3.2, 2.4];

        for (var i = 0; i < clean.length; i++) {
          var laneX = Math.round(c.width * (0.28 + ((i % 3) * 0.22)));
          var stackRow = Math.floor(i / 3);
          var landY = floorPx - Math.round(pillH * 0.55) - stackRow * (pillH + 10);
          var startY = -pillH - stackRow * 90;

          var rig = addNullRig(c, laneX, startY, "Physics Word " + clean[i]);
          var pill = addShapeLayer(c, { kind: "rounded", name: "Physics Pill " + (i + 1), size: [pillW, pillH], fill: pillHex, stroke: accHex, strokeWidth: 2 });
          pill.parent = rig;
          pill.transform.position.setValue([0, 0]);
          maybeDropShadow(pill, true);

          var txt = addTextLayer(c, { text: clean[i], name: "Physics Word Txt " + (i + 1), size: Math.max(12, Math.round(pillH * 0.44)), fill: inkHex, justify: "center" });
          txt.parent = rig;
          txt.transform.position.setValue([0, Math.round(pillH * 0.16)]);

          var tDrop = t0 + speedDur(i * 0.12);
          var tHit1 = tDrop + speedDur(0.32);
          var apex1 = landY - Math.round((landY - startY) * rest * 0.36);
          var tApex1 = tHit1 + speedDur(0.14);
          var tHit2 = tApex1 + speedDur(0.14);
          var apex2 = landY - Math.round((landY - startY) * rest * rest * 0.16);
          var tApex2 = tHit2 + speedDur(0.09);
          var tSettle = tApex2 + speedDur(0.09);

          rig.transform.position.setValueAtTime(tDrop, [laneX, startY]);
          rig.transform.position.setValueAtTime(tHit1, [laneX, landY]);
          if (rest > 0.05) {
            rig.transform.position.setValueAtTime(tApex1, [laneX, apex1]);
            rig.transform.position.setValueAtTime(tHit2, [laneX, landY]);
            rig.transform.position.setValueAtTime(tApex2, [laneX, apex2]);
            rig.transform.position.setValueAtTime(tSettle, [laneX, landY]);
          }
          easeAll(rig.transform.position, 35, 35);

          rig.transform.rotation.setValueAtTime(tDrop, (i % 2 === 0 ? -12 : 12));
          rig.transform.rotation.setValueAtTime(tSettle, tilts[i % tilts.length]);
          easeAll(rig.transform.rotation, 80, 70);
        }
        return "Created Gravity Word & Logo Pile-Up (" + clean.length + " bodies).";
      }
    },
    {
      id: "tpl_3d_device_hero",
      name: "3D Phone / Laptop Screen Hero",
      category: "Templates",
      kind: "glass",
      role: "3D Device Showcase",
      colors: [C.accent, [0.06, 0.08, 0.13, 1]],
      desc: "Beveled 3D Phone or Laptop screen hero with smooth Y/X perspective rotation, animated Light Sweep glass reflection & side callout badges.",
      guide: {
        summary: "Frames any app screen recording or photo inside a rotating 3D Phone or Laptop mockup with specular reflection & feature badges.",
        layersInfo: "Dark Plate + 3D Device Bezel Rig + Screen Media + ecfx.light-sweep Glare + 2 Floating Callout Badges.",
        howToUse: "Choose Phone or Laptop, select Screen Media clip, edit Callout 1 & 2 text, and set Accent Color.",
        proTip: "For real .glb device meshes, enable '3D & Physics' in Modules and load any .glb inside the Three.js 3D Stage."
      },
      schema: [
        fHint(fSel("deviceStyle", "Device Style", "Phone", ["Phone", "Laptop"], "Layout & Motion"), true, "Switch between 9:16 vertical Phone and 16:9 Laptop frame."),
        fHint(fMedia("mediaPath", "Screen Media"), true, "App screen recording or UI image shown inside the device bezel."),
        fHint(fText("callout1", "Callout 1", "60FPS REALTIME"), true, "Floating left feature badge beside the 3D device."),
        fHint(fText("callout2", "Callout 2", "ZERO LATENCY"), true, "Floating right feature badge beside the 3D device."),
        fHint(fColor("accentColor", "Accent Color", "#38BDF8"), true, "Bezel glow, callout badge border & specular glint hue."),
        fHint(fText("fontFamily", "Font Family", "Inter"), false, "Typography font for callout labels."),
        fHint(fColor("bgColor", "Bezel Frame Color", "#0F172A"), false, "Device body bezel finish color."),
        fHint(fColor("textColor", "Callout Text Color", "#F8FAFC"), false, "Text ink inside floating badges."),
        fHint(fColor("primaryColor", "Primary Color", "#F8FAFC"), false, "Brand Kit fallback text color."),
        fHint(fNum("cardScale", "Device Scale %", 100, 60, 165, 5, "Layout & Motion"), false, "Scales 3D device mockup frame size."),
        fHint(fNum("animSpeed", "Orbit Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Speed of the 3D device orbit sweep.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var scF = cardScaleFactor();
        var cx = c.width * 0.5;
        var cy = c.height * 0.52;
        var isLaptop = vSelIndex("deviceStyle", ["Phone", "Laptop"], 0) === 1;
        var accHex = vColHex("accentColor", "#38BDF8");
        var bezelHex = vColHex("bgColor", "#0F172A");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#F8FAFC"));

        ensurePlateMedia(c, "07_tokyo_dusk.jpg", { pad: 24, applyBackdropOptics: true, defBlur: 24, defDark: 76 });

        var devW = isLaptop ? Math.round(u * 0.72 * scF) : Math.round(u * 0.40 * scF);
        var devH = isLaptop ? Math.round(u * 0.44 * scF) : Math.round(u * 0.74 * scF);
        var rig = addNullRig(c, cx, cy, "3D Device Hero Rig");
        rig.threeDLayer = true;

        var bezel = addShapeLayer(c, { kind: "rounded", name: (isLaptop ? "Laptop" : "Phone") + " 3D Bezel", size: [devW + 22, devH + 22], fill: bezelHex, stroke: accHex, strokeWidth: 3 });
        bezel.parent = rig;
        bezel.threeDLayer = true;
        bezel.transform.position.setValue([0, 0, 0]);
        maybeDropShadow(bezel, true);

        var scrMedia = importMediaToComp(c, resolveMediaSlot("mediaPath", "01_neon_tokyo.jpg"), false);
        if (scrMedia) {
          scrMedia.parent = rig;
          scrMedia.threeDLayer = true;
          scrMedia.transform.position.setValue([0, 0, -2]);
          fitBox(scrMedia, devW, devH);
          if (hasPluginLoaded("ecfx.light-sweep")) {
            try { safeAddEffect(scrMedia, "ecfx.light-sweep", { 1: 45, 2: 24, 3: 55, 4: vColRgba("accentColor", "#38BDF8") }); } catch (ignore) {}
          }
        }

        if (!isLaptop) {
          var island = addShapeLayer(c, { kind: "rounded", name: "Dynamic Island", size: [Math.round(devW * 0.34), Math.max(12, Math.round(devH * 0.04))], fill: "#020617" });
          island.parent = rig;
          island.threeDLayer = true;
          island.transform.position.setValue([0, -Math.round(devH * 0.44), -4]);
        } else {
          var deck = addShapeLayer(c, { kind: "rounded", name: "Laptop Base Deck", size: [Math.round(devW * 1.16), Math.max(14, Math.round(u * 0.032))], fill: "#334155" });
          deck.parent = rig;
          deck.threeDLayer = true;
          deck.transform.position.setValue([0, Math.round(devH * 0.5 + 18), 0]);
        }

        rig.transform.xRotation.setValue(6);
        rig.transform.yRotation.setValueAtTime(t0, -24);
        rig.transform.yRotation.setValueAtTime(t0 + speedDur(1.4), 14);
        easeAll(rig.transform.yRotation, 80, 80);

        var calls = [
          { txt: vStr("callout1", "60FPS REALTIME"), x: -Math.round(u * 0.28), y: -Math.round(u * 0.14), d: 0.16 },
          { txt: vStr("callout2", "ZERO LATENCY"), x: Math.round(u * 0.28), y: Math.round(u * 0.16), d: 0.32 }
        ];
        for (var ci = 0; ci < calls.length; ci++) {
          var co = calls[ci];
          var cRig = addNullRig(c, cx + co.x, cy + co.y, "Device Callout Rig " + (ci + 1));
          var cp = addShapeLayer(c, { kind: "rounded", name: "Callout Pill " + (ci + 1), size: [Math.round(u * 0.28), Math.max(24, Math.round(u * 0.08))], fill: "#0F172A", stroke: accHex, strokeWidth: 2 });
          cp.parent = cRig;
          cp.transform.position.setValue([0, 0]);
          maybeDropShadow(cp, true);
          var ct = addTextLayer(c, { text: co.txt, name: "Callout Text " + (ci + 1), size: Math.max(9, Math.round(u * 0.032)), fill: inkHex, justify: "center" });
          ct.parent = cRig;
          ct.transform.position.setValue([0, Math.round(u * 0.012)]);
          cRig.transform.scale.setValueAtTime(t0 + speedDur(co.d), [0, 0]);
          cRig.transform.scale.setValueAtTime(t0 + speedDur(co.d + 0.26), [100, 100]);
          easeAll(cRig.transform.scale, 88, 74);
        }
        return "Created 3D " + (isLaptop ? "Laptop" : "Phone") + " Screen Hero.";
      }
    },
    {
      id: "tpl_avatar_commentary",
      name: "2D Talking Avatar Commentary Stage",
      category: "Templates",
      kind: "box",
      role: "Character Showcase",
      colors: [C.mint, [0.06, 0.09, 0.16, 1]],
      desc: "Corner commentary avatar with optional matte cleanup, gentle idle breathing motion, audio-reactive equalizer bar, and popping topic speech bubble.",
      guide: {
        summary: "Builds a complete faceless commentary / reaction stage with full-bleed background footage, animated avatar frame & reaction bubble.",
        layersInfo: "Background Gameplay/Footage + Corner Avatar Frame (+ Breathing/Matte Cleanup) + Audio Speech Pulse Bar + Topic Speech Bubble.",
        howToUse: "Set Background Clip, Avatar Media, Reaction Text, Corner Position, and Accent Color.",
        proTip: "Enable '3D & Physics' in Modules to connect separated Head/Hair/Eyes/Mouth artwork via the Modular 2D Character Auto-Rigger."
      },
      schema: [
        fHint(fMedia("mediaPath", "Background Clip"), true, "Full-screen commentary gameplay or story backdrop."),
        fHint(fMedia("avatarMedia", "Avatar Media"), true, "PNG avatar, mascot, or talking headshot placed in the chosen corner."),
        fHint(fText("headline", "Reaction / Topic Text", "WAIT FOR THE TWIST"), true, "Speech bubble commentary line popping beside your avatar."),
        fHint(fSel("cornerPos", "Corner Position", "Bottom-Left", ["Bottom-Left", "Bottom-Right", "Top-Right"], "Layout & Motion"), true, "Corner screen quadrant for the avatar host."),
        fHint(fColor("accentColor", "Accent Color", "#22C55E"), true, "Speech bar & avatar rim accent color."),
        fHint(fBool("cleanupMatte", "Spill Suppress + De-Fringe", false), false, "Applies ecfx.spill-lightwrap and ecfx.matte-defringe onto avatar."),
        fHint(fText("fontFamily", "Font Family", "Poppins"), false, "Speech bubble font face."),
        fHint(fColor("bgColor", "Bubble Surface Color", "#0F172A"), false, "Speech bubble fill color."),
        fHint(fColor("textColor", "Bubble Ink Color", "#FFFFFF"), false, "Reaction bubble typography color."),
        fHint(fColor("primaryColor", "Primary Color", "#FFFFFF"), false, "Brand Kit fallback text color."),
        fHint(fNum("animSpeed", "Bubble Pop Speed x", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"), false, "Controls entry speed of the speech bubble.")
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var u = unitSize(c);
        var accHex = vColHex("accentColor", "#22C55E");
        var bubbleHex = vColHex("bgColor", "#0F172A");
        var inkHex = vColHex("textColor", vColHex("primaryColor", "#FFFFFF"));
        var corner = vSelIndex("cornerPos", ["Bottom-Left", "Bottom-Right", "Top-Right"], 0);

        ensurePlateMedia(c, "09_urban_clouds_loop.mp4", { pad: 20 });

        var avW = Math.round(u * 0.30);
        var avH = Math.round(u * 0.34);
        var padX = Math.round(c.width * 0.08 + avW * 0.5);
        var padY = Math.round(c.height * 0.10 + avH * 0.5);
        var ax = (corner === 0) ? padX : (c.width - padX);
        var ay = (corner === 2) ? padY : (c.height - padY);

        var avRig = addNullRig(c, ax, ay, "Talking Avatar Rig");
        var frame = addShapeLayer(c, { kind: "rounded", name: "Avatar Stage Frame", size: [avW + 10, avH + 10], fill: bubbleHex, stroke: accHex, strokeWidth: 3 });
        frame.parent = avRig;
        frame.transform.position.setValue([0, 0]);
        maybeDropShadow(frame, true);

        var avLayer = importMediaToComp(c, resolveMediaSlot("avatarMedia", "04_street_portrait.jpg"), false);
        if (avLayer) {
          avLayer.name = "Commentary Avatar";
          avLayer.parent = avRig;
          avLayer.transform.position.setValue([0, 0]);
          fitBox(avLayer, avW, avH);
          if (vBool("cleanupMatte", false)) {
            if (hasPluginLoaded("ecfx.spill-lightwrap")) { try { safeAddEffect(avLayer, "ecfx.spill-lightwrap"); } catch (ignore) {} }
            if (hasPluginLoaded("ecfx.matte-defringe")) { try { safeAddEffect(avLayer, "ecfx.matte-defringe"); } catch (ignore) {} }
          }
        }

        if (avRig.transform.position.canSetExpression) {
          avRig.transform.position.expression = "[value[0], value[1] + Math.sin(time * 2.8) * 5];";
        }
        if (avRig.transform.rotation.canSetExpression) {
          avRig.transform.rotation.expression = "Math.sin(time * 2.2) * 1.8;";
        }

        var eqBar = addShapeLayer(c, { kind: "rounded", name: "Avatar Speech Pulse Bar", size: [Math.round(avW * 0.85), Math.max(8, Math.round(u * 0.018))], fill: accHex });
        eqBar.parent = avRig;
        eqBar.transform.position.setValue([0, Math.round(avH * 0.5 + 16)]);
        if (eqBar.transform.scale && eqBar.transform.scale.canSetExpression) {
          eqBar.transform.scale.expression = "var amp=0; try{ amp=thisComp.layer('Audio Amplitude').effect('Both Channels')(1)*4; }catch(e){ amp=Math.abs(Math.sin(time*11))*65; } [clamp(25+amp, 20, 115), 100];";
        }

        var bubOffsetX = (corner === 0) ? Math.round(avW * 0.82) : -Math.round(avW * 0.82);
        var bubOffsetY = (corner === 2) ? Math.round(avH * 0.35) : -Math.round(avH * 0.42);
        var bRig = addNullRig(c, ax + bubOffsetX, ay + bubOffsetY, "Reaction Speech Bubble Rig");
        var bW = Math.round(u * 0.46);
        var bH = Math.max(36, Math.round(u * 0.13));
        var bub = addShapeLayer(c, { kind: "rounded", name: "Speech Bubble", size: [bW, bH], fill: bubbleHex, stroke: accHex, strokeWidth: 2 });
        bub.parent = bRig;
        bub.transform.position.setValue([0, 0]);
        maybeDropShadow(bub, true);
        var bTxt = addTextLayer(c, { text: vStr("headline", "WAIT FOR THE TWIST"), name: "Bubble Topic Text", size: Math.max(10, Math.round(bH * 0.34)), fill: inkHex, justify: "center" });
        bTxt.parent = bRig;
        bTxt.transform.position.setValue([0, Math.round(bH * 0.12)]);
        bRig.transform.scale.setValueAtTime(t0 + speedDur(0.14), [0, 0]);
        bRig.transform.scale.setValueAtTime(t0 + speedDur(0.38), [104, 104]);
        bRig.transform.scale.setValueAtTime(t0 + speedDur(0.50), [100, 100]);
        easeAll(bRig.transform.scale, 86, 74);

        return "Created 2D Talking Avatar Commentary Stage.";
      }
    },

    // === CREATOR STYLES (1-Click Effects Applied to Selected Layer) ===
    {
      id: "sty_easy_roto",
      name: "Easy Rotoscope Cutout",
      category: "Creator Styles",
      kind: "roto",
      role: "Creator Style",
      colors: [C.mint, C.accent],
      desc: "AI Object Matte / Roto Brush + Simple Choker + Refine Soft Matte edge cleanup in 1 click.",
      guide: {
        summary: "Isolates your main subject from the background for text-behind-subject edits, magazine cutouts, and floating clone trails.",
        layersInfo: "1 selected layer enhanced with Object Matte (or Roto Brush) + Simple Choker + Refine Soft Matte (+ optional Drop Shadow).",
        howToUse: "Select your foreground video/photo clip, keep Prefer AI Object Matte enabled, and tune Edge Choke & Feather if fringes appear.",
        proTip: "Duplicate the original clip underneath before running this preset so you can sandwich oversized kinetic titles between subject and background."
      },
      schema: [
        fBool("useAiMatte", "Prefer AI Object Matte", true, "Cutout & Matte"),
        fNum("chokeAmt", "Edge Choke px", 0, -10, 15, 0.5, "Cutout & Matte"),
        fNum("featherEdge", "Edge Feather px", 2, 0, 20, 0.5, "Cutout & Matte"),
        fBool("enableShadow", "Add Drop Shadow", false)
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var wantAi = vBool("useAiMatte", true);
        var choke = vNum("chokeAmt", 0, -10, 15);
        var feather = vNum("featherEdge", 2, 0, 20);
        var usedObjectMatte = 0;
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          if (wantAi) {
            try {
              app.run("objectMatte.apply", {
                layer: l.id,
                point: [c.width * 0.5, c.height * 0.5],
                track: true
              });
              usedObjectMatte++;
            } catch (fallbackToBrush) {
              l.effect.addProperty("ec.matte.rotobrush");
            }
          } else {
            l.effect.addProperty("ec.matte.rotobrush");
          }
          var ch = l.effect.addProperty("ec.matte.simplechoker");
          try { ch.property(1).setValue(choke); } catch (ignore) {}
          var rf = l.effect.addProperty("ec.matte.refinesoft");
          try { rf.property(1).setValue(feather); } catch (ignore) {}
          maybeDropShadow(l, false);
        }
        return usedObjectMatte > 0
          ? "Applied AI Object Matte + Edge Refine to " + ls.length + " layer(s)."
          : "Added Roto Brush + Simple Choker + Refine Soft Matte.";
      }
    },
    {
      id: "sty_floating_clones",
      name: "Floating Clones (Y2K Trail)",
      category: "Creator Styles",
      kind: "clones",
      role: "Creator Style",
      colors: [C.accent, C.pink],
      desc: "Spawns color-tinted trailing clones behind your subject with organic floating wiggle drift.",
      guide: {
        summary: "Music-video and dance-edit signature: offsets colorful ghost duplicates behind a keyed or masked subject.",
        layersInfo: "Original layer + 1 to 5 color-tinted duplicate layers placed underneath with staggered opacity and wiggle drift expressions.",
        howToUse: "Apply Easy Rotoscope Cutout first, then adjust Clone Count, Spread Offset %, Drift Speed, and up to 3 tint colors.",
        proTip: "Set Tint Strength % to 0 and Drift Speed to 0.5 for clean editorial multi-exposure echoes without neon colors."
      },
      schema: [
        fNum("cloneCount", "Clone Count", 3, 1, 5, 1, "Clones & Drift"),
        fNum("spreadPct", "Spread Offset %", 7, 1, 20, 1, "Clones & Drift"),
        fNum("wiggleFreq", "Drift Speed Hz", 1.2, 0.2, 4.0, 0.1, "Clones & Drift"),
        fColor("cloneCol1", "Clone Tint A", "#1FC7FF"),
        fColor("cloneCol2", "Clone Tint B", "#FA52AD"),
        fColor("cloneCol3", "Clone Tint C", "#FACC3D"),
        fNum("tintAmt", "Tint Strength %", 60, 0, 100, 5, "Colors"),
        fNum("animSpeed", "Animation Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var count = Math.round(vNum("cloneCount", 3, 1, 5));
        var spread = vNum("spreadPct", 7, 1, 20) / 100.0;
        var freqBase = vNum("wiggleFreq", 1.2, 0.2, 4.0) * vNum("animSpeed", 1.0, 0.4, 2.5);
        var tintAmt = vNum("tintAmt", 60, 0, 100);
        var tintCols = [
          vColRgba("cloneCol1", "#1FC7FF"),
          vColRgba("cloneCol2", "#FA52AD"),
          vColRgba("cloneCol3", "#FACC3D")
        ];
        var total = 0;
        for (var i = 0; i < ls.length; i++) {
          var orig = ls[i];
          for (var k = 0; k < count; k++) {
            var cl = orig.duplicate();
            cl.name = orig.name + " Clone " + (k + 1);
            cl.moveAfter(orig);
            cl.transform.opacity.setValue(Math.max(15, 70 - k * 12));
            var dx = (k - (count - 1) * 0.5) * Math.round(c.width * spread);
            var dy = (k % 2 === 0 ? -1 : 1) * Math.round(c.height * spread * 0.65);
            offsetVec2Prop(cl.transform.position, dx, dy);
            cl.transform.position.expression = "wiggle(" + (freqBase + k * 0.22).toFixed(2) + ", " + Math.round(c.height * 0.045) + ");";
            try {
              var tnt = cl.effect.addProperty("ec.color.tint");
              tnt.property(2).setValue(tintCols[k % tintCols.length]);
              tnt.property(3).setValue(tintAmt);
            } catch (ignore) {}
            total++;
          }
        }
        return "Created " + total + " Floating Clone(s).";
      }
    },
    {
      id: "sty_freeze_pop",
      name: "Freeze Frame Pop + Flash",
      category: "Creator Styles",
      kind: "freeze",
      role: "Creator Style",
      colors: [C.text, C.amber],
      desc: "Freezes layer at CTI, punches Pop Scale with eased settle, Drop Shadow & flash burst.",
      guide: {
        summary: "Viral sports, vlog, and podcast hero freeze: locks the frame at the playhead and punches it toward the camera with a crisp flash.",
        layersInfo: "Duplicated Freeze Frame layer trimmed to CTI with keyframes on Scale, Exposure flash burst, and Drop Shadow / Edge Glow.",
        howToUse: "Move CTI to the exact pose or impact frame, then tune Pop Scale %, Flash Exposure EV, and Pop Speed.",
        proTip: "Follow immediately with Easy Rotoscope Cutout on the FREEZE layer so background motion keeps playing behind the frozen subject."
      },
      schema: [
        fNum("popScale", "Pop Scale %", 116, 102, 160, 2, "Layout & Motion"),
        fNum("flashEV", "Flash Exposure EV", 1.8, 0, 4.0, 0.1, "Effects & Polish"),
        fNum("animSpeed", "Pop Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion"),
        fBool("enableShadow", "Drop Shadow", true),
        fBool("enableGlow", "Edge Glow", false)
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var t0 = c.time;
        var fps = c.frameRate;
        var popS = vNum("popScale", 116, 102, 160);
        var flashEV = vNum("flashEV", 1.8, 0, 4.0);
        var frozeVideo = false;
        for (var i = 0; i < ls.length; i++) {
          var frz = ls[i].duplicate();
          frz.name = ls[i].name + " FREEZE";
          frz.inPoint = t0;
          try {
            app.run("layer.freezeFrame", { layers: [frz.id] });
            frozeVideo = true;
          } catch (notFootage) {}
          maybeDropShadow(frz, true);
          maybeOuterGlow(frz, false);
          frz.transform.scale.setValueAtTime(t0, [100, 100]);
          frz.transform.scale.setValueAtTime(t0 + speedDur(0.14), [popS, popS]);
          frz.transform.scale.setValueAtTime(t0 + speedDur(0.42), [102, 102]);
          easeAll(frz.transform.scale, 88, 76);
          if (flashEV > 0.05) {
            try {
              var exp = frz.effect.addProperty("ec.color.exposure");
              addKeyedBurst(exp.property(1), t0, flashEV, 0, 1, 7, fps);
            } catch (ignore) {}
          }
        }
        return frozeVideo ? "Created Freeze Frame Pop + Flash." : "Created Freeze Cutout Pop + Flash.";
      }
    },
    {
      id: "sty_negative_flash",
      name: "Negative Beat Flash (GRAWX)",
      category: "Creator Styles",
      kind: "negative",
      role: "Creator Style",
      colors: [C.pink, C.accent],
      desc: "GRAWX / Arsacre style keyframed negative invert burst at CTI with contrast punch & tint.",
      guide: {
        summary: "Adds an unmistakable X-Ray / Invert impact frame synced to your beat drop or snare transient.",
        layersInfo: "Applies ecfx.negative-xray directly onto target clip(s) with 3 impact keyframes centered on CTI.",
        howToUse: "Place CTI on a bass hit, select Full Invert or X-Ray Neon, and dial Peak Invert %, Contrast, and Flash Tint.",
        proTip: "Stack with Impact Hit Scale in Motion & Rig for the exact Arsacre / anime AMV snare pop."
      },
      schema: [
        fSel("negMode", "Negative Mode", "Luminance Invert", ["Full Invert", "Color Invert", "Luminance Invert", "X-Ray Neon"], "Effects & Polish"),
        fNum("amount", "Peak Invert %", 100, 15, 100, 5, "Effects & Polish"),
        fNum("contrast", "Contrast Punch", 32, 0, 100, 2, "Effects & Polish"),
        fColor("accentColor", "Flash Tint", "#EC4899"),
        fNum("animSpeed", "Flash Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var modeIdx = vSelIndex("negMode", ["Full Invert", "Color Invert", "Luminance Invert", "X-Ray Neon"], 2);
        var amt = vNum("amount", 100, 15, 100);
        var contrast = vNum("contrast", 32, 0, 100);
        var tint = vColRgba("accentColor", "#EC4899");
        for (var i = 0; i < ls.length; i++) {
          var fx = safeAddEffect(ls[i], "ecfx.negative-xray", { 1: modeIdx, 3: contrast, 5: tint });
          addKeyedBurst(fx.property(2), c.time, amt, 0, 1, 7, c.frameRate);
        }
        return "Keyframed Negative Beat Flash at CTI.";
      }
    },
    {
      id: "sty_sam_kolder",
      name: "Sam Kolder Golden Travel",
      category: "Creator Styles",
      kind: "swatch",
      role: "Creator Style",
      colors: [C.amber, [0.04, 0.45, 0.56, 1]],
      desc: "Sun-kissed corner light leak, halation bloom & Teal-and-Orange cinematic travel LUT look.",
      guide: {
        summary: "Recreates Sam Kolder's iconic travel film aesthetic: warm amber corner flares sweeping across teal-graded shadows.",
        layersInfo: "Target layer(s) receive ecfx.kolder-glow (drifting light leak + bloom) stacked with ecfx.cine-grade Teal & Orange.",
        howToUse: "Customize Light Leak Color (amber, rose, or cyan), Leak Intensity, Golden Bloom, Leak Angle, and Grade Punch.",
        proTip: "Raise Leak Intensity to 85 and pair with Whip Zoom Transition at the end of a clip for seamless Kolder-style scene cuts."
      },
      schema: [
        fColor("leakColor", "Light Leak Color", "#F59E0B"),
        fNum("leakAmt", "Leak Intensity", 68, 0, 100, 2, "Effects & Polish"),
        fNum("bloomAmt", "Golden Bloom", 75, 0, 100, 2, "Effects & Polish"),
        fNum("angle", "Leak Angle deg", 45, 0, 360, 5, "Effects & Polish"),
        fNum("bleach", "Grade Punch", 16, 0, 100, 2, "Effects & Polish"),
        fNum("vignette", "Vignette", 24, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var leak = vNum("leakAmt", 68, 0, 100);
        var bloom = vNum("bloomAmt", 75, 0, 100);
        var leakCol = vColRgba("leakColor", "#F59E0B");
        var angle = vNum("angle", 45, 0, 360);
        var bleach = vNum("bleach", 16, 0, 100);
        var vig = vNum("vignette", 24, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.kolder-glow", { 1: leak, 2: bloom, 3: leakCol, 5: angle });
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 3, 2: bleach, 3: 22, 6: vig });
        }
        return "Applied Sam Kolder Golden Travel look.";
      }
    },
    {
      id: "sty_natt_velocity",
      name: "Natt / Maximize Velocity Hit",
      category: "Creator Styles",
      kind: "zoom",
      role: "Creator Style",
      colors: [C.accent, C.pink],
      desc: "High-impact car/fashion/reel velocity burst: Whip Zoom Blur + RGB Prism + punchy contrast at CTI.",
      guide: {
        summary: "Built for speed-ramped edits and Beat-Drop cuts where a radial whip zoom and chromatic burst land right on the beat.",
        layersInfo: "Applies ecfx.whip-flash + ecfx.rgb-prism (keyframed bursts at CTI) + ecfx.cine-grade punch on selected layer.",
        howToUse: "Park CTI at your cut or speed-ramp valley; adjust Whip Peak %, Zoom Blur Strength, Prism Dispersion, and Hit Speed.",
        proTip: "Set Graph Editor Speed Curve to a steep peak right before CTI and apply this effect on an Adjustment Layer above cuts."
      },
      schema: [
        fNum("whipPeak", "Whip Zoom Peak %", 95, 20, 100, 5, "Layout & Motion"),
        fNum("blurStr", "Zoom Blur Strength", 110, 20, 200, 5, "Effects & Polish"),
        fNum("prismPeak", "Prism Dispersion", 32, 0, 100, 2, "Effects & Polish"),
        fNum("contrast", "Grade Contrast", 28, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Hit Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var whipPeak = vNum("whipPeak", 95, 20, 100);
        var blurStr = vNum("blurStr", 110, 20, 200);
        var prismPeak = vNum("prismPeak", 32, 0, 100);
        var contrast = vNum("contrast", 28, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          var wf = safeAddEffect(ls[i], "ecfx.whip-flash", { 2: 1, 3: blurStr, 4: 75 });
          addKeyedBurst(wf.property(1), c.time, whipPeak, 0, 4, 8, c.frameRate);
          var pr = safeAddEffect(ls[i], "ecfx.rgb-prism");
          addKeyedBurst(pr.property(1), c.time, prismPeak, 0, 2, 7, c.frameRate);
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 3, 2: 32, 3: contrast, 6: 34 });
        }
        return "Keyframed Velocity Impact Hit at CTI.";
      }
    },
    {
      id: "sty_metro_media",
      name: "Metro Media Cyber Edit",
      category: "Creator Styles",
      kind: "prism",
      role: "Creator Style",
      colors: [C.accent, C.mint],
      desc: "Sleek dark-cyber grading with dual-tone shadow/highlight split and subtle optical prism edge.",
      guide: {
        summary: "Crisp futuristic tech-doc look seen across high-retention documentary and AI storytelling channels.",
        layersInfo: "Applies ecfx.cine-grade with custom Shadow/Highlight split colors plus ecfx.rgb-prism edge aberration.",
        howToUse: "Swap Shadow Neon Tint (cyan/blue) and Highlight Tint (magenta/emerald) to match your channel brand palette.",
        proTip: "Looks sharpest over city nightscapes, UI screencasts, and 3D camera panels."
      },
      schema: [
        fColor("shadowTint", "Shadow Neon Tint", "#0EA5E9"),
        fColor("highlightTint", "Highlight Tint", "#F43F5E"),
        fNum("prismAmt", "Prism Dispersion", 8, 0, 60, 1, "Effects & Polish"),
        fNum("edgeGlow", "Edge Prism Glow", 55, 0, 100, 5, "Effects & Polish"),
        fNum("contrast", "Grade Contrast", 28, 0, 100, 2, "Effects & Polish"),
        fNum("vignette", "Vignette", 30, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var sCol = vColRgba("shadowTint", "#0EA5E9");
        var hCol = vColRgba("highlightTint", "#F43F5E");
        var prism = vNum("prismAmt", 8, 0, 60);
        var glow = vNum("edgeGlow", 55, 0, 100);
        var contrast = vNum("contrast", 28, 0, 100);
        var vig = vNum("vignette", 30, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 6, 2: 24, 3: contrast, 4: sCol, 5: hCol, 6: vig });
          safeAddEffect(ls[i], "ecfx.rgb-prism", { 1: prism, 4: glow });
        }
        return "Applied Metro Media Cyber look.";
      }
    },
    {
      id: "sty_posterize_12fps",
      name: "12fps Stop-Motion Paper",
      category: "Creator Styles",
      kind: "vox",
      role: "Creator Style",
      colors: [C.amber, C.text],
      desc: "Vox / Ali Abdaal signature tactile rhythm: 12fps posterized motion + archival paper grain.",
      guide: {
        summary: "Gives smooth 60fps clips or graphics the handcrafted feel of physical magazine cutouts flipped on an overhead projector.",
        layersInfo: "Stacks ec.time.posterizetime + ecfx.paper-collage (paper grain, halftone posterize & subtle vignette) on target layers.",
        howToUse: "Dial Stop-Motion FPS (8-12fps is classic editorial), Paper Grain, and Warmth.",
        proTip: "Leave camera Zoom keyframes on a separate parent Null at full 60fps while children stay posterized at 12fps for Hollywood polish."
      },
      schema: [
        fNum("fpsVal", "Stop-Motion FPS", 12, 4, 24, 1, "Layout & Motion"),
        fNum("paperGrain", "Paper Grain", 38, 0, 100, 2, "Effects & Polish"),
        fNum("posterize", "Color Posterize", 14, 2, 32, 1, "Effects & Polish"),
        fNum("warmth", "Paper Warmth", 32, -50, 100, 2, "Effects & Polish"),
        fNum("vignette", "Vignette", 24, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var fpsV = vNum("fpsVal", 12, 4, 24);
        var grain = vNum("paperGrain", 38, 0, 100);
        var post = vNum("posterize", 14, 2, 32);
        var warm = vNum("warmth", 32, -50, 100);
        var vig = vNum("vignette", 24, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          var pt = ls[i].effect.addProperty("ec.time.posterizetime");
          pt.property(1).setValue(fpsV);
          safeAddEffect(ls[i], "ecfx.paper-collage", { 1: grain, 2: post, 3: warm, 4: vig, 5: fpsV });
        }
        return "Applied " + fpsV + "fps Stop-Motion Paper style.";
      }
    },
    {
      id: "sty_opium_fisheye",
      name: "90s Skate / Opium Fisheye",
      category: "Creator Styles",
      kind: "fisheye",
      role: "Creator Style",
      colors: [C.pink, C.text],
      desc: "Extreme ultra-wide barrel fisheye + gritty high-contrast bleach grade + optional beat invert hit.",
      guide: {
        summary: "Viral music video, streetwear, and VX1000 skate-tape look combining genuine optical barrel warp with bleach noir grading.",
        layersInfo: "Applies ecfx.fisheye-lens + ecfx.cine-grade (+ optional keyframed ecfx.negative-xray hit at CTI).",
        howToUse: "Push Fisheye Bend positive for bulbous barrel lens or negative for pincushion warp; toggle Beat Invert Hit for concert edits.",
        proTip: "Add Handheld Camera Shake from Motion & Rig afterward so the lens flare and edge aberration breathe realistically."
      },
      schema: [
        fNum("distortion", "Fisheye Bend", 58, -100, 100, 2, "Effects & Polish"),
        fNum("zoomPct", "Edge Crop Zoom %", 118, 50, 200, 2, "Effects & Polish"),
        fNum("chroma", "Lens Fringing", 36, 0, 100, 2, "Effects & Polish"),
        fNum("vignette", "Barrel Vignette", 44, 0, 100, 2, "Effects & Polish"),
        fSel("gradeMode", "Opium Look", "Bleach Noir", ["Bleach Noir", "Cyan Concrete", "Blood X-Ray", "Raw Tape"], "Effects & Polish"),
        fBool("invertFlash", "Key Beat Invert Hit", true, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var dist = vNum("distortion", 58, -100, 100);
        var zm = vNum("zoomPct", 118, 50, 200);
        var chr = vNum("chroma", 36, 0, 100);
        var vig = vNum("vignette", 44, 0, 100);
        var gm = vSelIndex("gradeMode", ["Bleach Noir", "Cyan Concrete", "Blood X-Ray", "Raw Tape"], 0);
        var presetIdx = [4, 6, 3, 2][gm];
        var doInv = vBool("invertFlash", true);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.fisheye-lens", { 1: dist, 2: zm, 3: chr, 4: vig, 5: 100 });
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: presetIdx, 2: 38, 3: 36, 6: vig });
          if (doInv) {
            var neg = safeAddEffect(ls[i], "ecfx.negative-xray", { 1: 0, 3: 30 });
            addKeyedBurst(neg.property(2), c.time, 85, 0, 1, 6, c.frameRate);
          }
        }
        return "Applied 90s Skate / Opium Fisheye style.";
      }
    },
    {
      id: "sty_wong_kar_wai",
      name: "Wong Kar-Wai 12fps Step-Print",
      category: "Creator Styles",
      kind: "cine",
      role: "Creator Style",
      colors: [C.mint, C.amber],
      desc: "Chunking Express dream-smear: 12fps step-printing + ghost echo trails + neon emerald & amber grade.",
      guide: {
        summary: "Emulates Christopher Doyle's iconic 90s Hong Kong cinema step-printing technique with romantic motion trails and halation.",
        layersInfo: "Combines ec.time.posterizetime + ec.time.echo ghosting + ecfx.cine-grade + ecfx.film-halation.",
        howToUse: "Dial Step-Print FPS (8-12), Trail Ghosts, and swap Emerald/Amber split colors to taste.",
        proTip: "Works best on walking shots or neon street footage where moving lights smear across stationary backgrounds."
      },
      schema: [
        fNum("fpsVal", "Step-Print FPS", 12, 6, 24, 1, "Layout & Motion"),
        fNum("echoNum", "Trail Ghosts", 4, 1, 8, 1, "Effects & Polish"),
        fNum("echoDecay", "Ghost Decay", 0.55, 0.2, 0.9, 0.05, "Effects & Polish"),
        fColor("shadowTint", "Neon Emerald Shadow", "#047857"),
        fColor("highlightTint", "Amber Highlight", "#F59E0B"),
        fNum("halation", "Neon Halation", 48, 0, 100, 2, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var fpsV = vNum("fpsVal", 12, 6, 24);
        var echoes = Math.round(vNum("echoNum", 4, 1, 8));
        var decay = vNum("echoDecay", 0.55, 0.2, 0.9);
        var sCol = vColRgba("shadowTint", "#047857");
        var hCol = vColRgba("highlightTint", "#F59E0B");
        var hal = vNum("halation", 48, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          var pt = ls[i].effect.addProperty("ec.time.posterizetime");
          pt.property(1).setValue(fpsV);
          try {
            var ec = ls[i].effect.addProperty("ec.time.echo");
            ec.property(1).setValue(-0.045);
            ec.property(2).setValue(echoes);
            ec.property(3).setValue(0.85);
            ec.property(4).setValue(decay);
          } catch (ignore) {}
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 1, 2: 18, 3: 24, 4: sCol, 5: hCol, 6: 35 });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 60, 2: 38, 3: 45, 4: hal, 5: 18, 6: 90 });
        }
        return "Applied Wong Kar-Wai 12fps Step-Print look.";
      }
    },
    {
      id: "sty_y2k_digicam",
      name: "2000s Y2K Digicam Flash",
      category: "Creator Styles",
      kind: "vhs",
      role: "Creator Style",
      colors: [C.accent, C.text],
      desc: "Early-2000s Cyber-shot aesthetic: CCD flash pop, cyan tint, dreamy halation & subtle sensor grid.",
      guide: {
        summary: "Nostalgic Y2K party and mirror-selfie camera aesthetic with direct-flash exposure punch and subtle CCD sensor crispness.",
        layersInfo: "Applies ecfx.cine-grade cool cyan tint + ecfx.film-halation + subtle ecfx.crt-xp-bevel CCD texture + CTI flash burst.",
        howToUse: "Place CTI on a photo pop or beat hit, tune Flash EV, Highlight Bloom, and CCD Dither Grid.",
        proTip: "Keep CCD Dither Grid around 15-25% for authentic early-digital charm without sacrificing skin detail."
      },
      schema: [
        fNum("flashEV", "Camera Flash Pop EV", 1.9, 0, 4.0, 0.1, "Effects & Polish"),
        fNum("halation", "Highlight Bloom", 55, 0, 100, 2, "Effects & Polish"),
        fNum("ccdGrid", "CCD Dither Grid", 22, 0, 80, 2, "Effects & Polish"),
        fColor("shadowTint", "Cyan-Blue Tint", "#06B6D4"),
        fNum("vignette", "Compact Vignette", 32, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Flash Speed", 1.0, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var flashEV = vNum("flashEV", 1.9, 0, 4.0);
        var hal = vNum("halation", 55, 0, 100);
        var ccd = vNum("ccdGrid", 22, 0, 80);
        var sCol = vColRgba("shadowTint", "#06B6D4");
        var vig = vNum("vignette", 32, 0, 100);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 6, 2: 20, 3: 24, 4: sCol, 6: vig });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 64, 2: 34, 3: 18, 4: hal, 5: 14, 6: 85 });
          safeAddEffect(ls[i], "ecfx.crt-xp-bevel", { 1: ccd * 0.5, 2: 18, 3: ccd, 4: 1, 5: 38 });
          if (flashEV > 0.05) {
            try {
              var exp = ls[i].effect.addProperty("ec.color.exposure");
              addKeyedBurst(exp.property(1), c.time, flashEV, 0, 1, 6, c.frameRate);
            } catch (ignore) {}
          }
        }
        return "Applied 2000s Y2K Digicam Flash look.";
      }
    },
    {
      id: "sty_cyber_hologram_hit",
      name: "Cyber Hologram & Vortex Drop",
      category: "Creator Styles",
      kind: "neon",
      role: "Creator Style",
      colors: [C.accent, C.pink],
      desc: "Tech-reel signature drop: Hologram scanline surge + Spin Vortex radial blur hit + RGB Prism dispersion.",
      guide: {
        summary: "Combines futuristic hologram projection and an optical spin-vortex beat hit right at your playhead.",
        layersInfo: "Applies ecfx.hologram-hud + keyed ecfx.radial-blur vortex burst + ecfx.rgb-prism at CTI.",
        howToUse: "Move CTI to beat hit, pick Hologram Color, Hologram Mix %, Vortex Burst % & Speed x.",
        proTip: "Great over AI/cyber/coding reels right when showing a UI reveal or dashboard drop!"
      },
      schema: [
        fColor("holoColor", "Hologram Tint", "#38BDF8"),
        fNum("holoMix", "Hologram Mix %", 55, 10, 100, 2, "Effects & Polish"),
        fNum("vortexPeak", "Vortex Blur Peak %", 68, 0, 100, 2, "Effects & Polish"),
        fNum("animSpeed", "Impact Speed x", 1.1, 0.4, 2.5, 0.1, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.hologram-hud", { 1: vColRgba("holoColor", "#38BDF8"), 2: 64, 3: 30, 4: 26, 5: 55, 6: vNum("holoMix", 55, 10, 100) });
          var vp = vNum("vortexPeak", 68, 0, 100);
          if (vp > 0) {
            var rb = safeAddEffect(ls[i], "ecfx.radial-blur", { 1: 1, 3: 50, 4: 50, 5: 12, 6: 100 });
            addKeyedBurst(rb.property(2), c.time, vp, 0, 3, 7, c.frameRate);
          }
          var pr = safeAddEffect(ls[i], "ecfx.rgb-prism");
          addKeyedBurst(pr.property(1), c.time, 22, 0, 2, 6, c.frameRate);
        }
        return "Applied Cyber Hologram & Vortex Drop.";
      }
    },
    {
      id: "sty_wes_anderson_sym",
      name: "Wes Anderson Pastel Symmetry",
      category: "Creator Styles",
      kind: "swatch",
      role: "Creator Style",
      colors: [[0.98, 0.80, 0.66, 1], [0.56, 0.84, 0.86, 1]],
      desc: "Storybook pastel Indie film grade + dreamy warmth halation + optional cinema letterbox bars & center symmetry.",
      guide: {
        summary: "Captures Wes Anderson's signature storybook symmetry, pastel contrast palette, and vintage 2.35:1 matte framing.",
        layersInfo: "Applies ecfx.cine-grade Pastel + ecfx.film-halation + optional Mirror Symmetry & Cinema Letterbox bars.",
        howToUse: "Dial Pastel Contrast, Halation Bloom %, toggle Center Mirror Symmetry & 2.35:1 Letterbox Bars.",
        proTip: "Place dead-center portraits or centered architectural shots into your timeline first for full Anderson effect!"
      },
      schema: [
        fNum("contrast", "Pastel S-Contrast", 16, 0, 60, 2, "Effects & Polish"),
        fNum("bloom", "Storybook Halation %", 75, 0, 140, 5, "Effects & Polish"),
        fBool("addMirror", "Horizontal Mirror Symmetry", false, "Effects & Polish"),
        fBool("addLetterbox", "Add 2.35:1 Cinema Bars", true, "Layout & Motion")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        for (var i = 0; i < ls.length; i++) {
          safeAddEffect(ls[i], "ecfx.cine-grade", { 1: 5, 2: 10, 3: vNum("contrast", 16, 0, 60), 6: 14 });
          safeAddEffect(ls[i], "ecfx.film-halation", { 1: 72, 2: 24, 3: 68, 4: vNum("bloom", 75, 0, 140), 5: 10 });
          if (vBool("addMirror", false)) {
            safeAddEffect(ls[i], "ecfx.mirror-kaleido", { 1: 1, 2: 2, 3: 0, 4: 100, 5: 0, 6: 100 });
          }
        }
        if (vBool("addLetterbox", true)) {
          var barH = Math.max(16, Math.round(c.height * 0.11));
          addShapeLayer(c, { kind: "rect", name: "Anderson Letterbox Top", size: [c.width, barH], fill: "#09090B", position: [c.width * 0.5, barH * 0.5] });
          addShapeLayer(c, { kind: "rect", name: "Anderson Letterbox Bot", size: [c.width, barH], fill: "#09090B", position: [c.width * 0.5, c.height - barH * 0.5] });
        }
        return "Applied Wes Anderson Pastel Symmetry look.";
      }
    },
    {
      id: "sty_spiderverse_sketch",
      name: "Spider-Verse Comic Ink & Halftone",
      category: "Creator Styles",
      kind: "dots",
      role: "Creator Style",
      colors: [C.pink, C.accent],
      desc: "Comic-book Spider-Verse hybrid: 12fps posterized motion + crisp contour ink sketch + halftone dots & RGB split.",
      guide: {
        summary: "Turns any video or portrait into a stylized animated Spider-Verse comic frame with contour ink and dot shading.",
        layersInfo: "Stacks 12fps PosterizeTime + ecfx.pencil-sketch contour wash + ecfx.halftone-duotone + ecfx.rgb-prism.",
        howToUse: "Dial Step-Frame FPS, Ink Wash Mix %, Halftone Dot Size & CMYK Edge Split.",
        proTip: "Great on basketball, skate, and superhero transition clips right on impact frames!"
      },
      schema: [
        fNum("fpsVal", "Comic Posterize FPS", 12, 6, 24, 1, "Layout & Motion"),
        fNum("sketchMix", "Contour Ink Mix %", 38, 10, 90, 2, "Effects & Polish"),
        fNum("dotSize", "Halftone Dot Size", 6.0, 2.0, 14.0, 0.5, "Effects & Polish"),
        fNum("prismSplit", "CMYK Edge Split px", 7, 0, 25, 1, "Effects & Polish")
      ],
      apply: function () {
        var c = activeComp();
        var ls = selectedOrFirstLayer(c);
        var fpsV = vNum("fpsVal", 12, 6, 24);
        for (var i = 0; i < ls.length; i++) {
          try { ls[i].effect.addProperty("ec.time.posterizetime").property(1).setValue(fpsV); } catch (ignore) {}
          safeAddEffect(ls[i], "ecfx.pencil-sketch", { 1: 2, 2: 82, 3: 20, 4: 60, 5: 35, 6: vNum("sketchMix", 38, 10, 90) });
          safeAddEffect(ls[i], "ecfx.halftone-duotone", { 1: vNum("dotSize", 6.0, 2.0, 14.0), 2: 34, 3: 24, 6: 65 });
          var pr = vNum("prismSplit", 7, 0, 25);
          if (pr > 0) safeAddEffect(ls[i], "ecfx.rgb-prism", { 1: pr, 4: 40 });
        }
        return "Applied Spider-Verse Comic Ink & Halftone style.";
      }
    },
    {
      id: "sty_turbo_matte_bg",
      name: "Turbo AI Matte + Blurred Depth BG",
      category: "Creator Styles",
      kind: "roto",
      role: "Turbo Cutout",
      colors: [C.mint, C.accent],
      desc: "Nupro-style Turbo AI Cutout isolating subject cleanly on top of a lush bokeh-blurred, dimmed or B&W backdrop copy.",
      guide: {
        summary: "One-click subject separation that leaves a crisp depth-of-field bokeh plate behind your speaker or hero object.",
        layersInfo: "Duplicates target layer into Background (Gaussian Bokeh Blur + B&W/Dim) & Foreground Subject (AI Object Matte + Edge Refine + Scale Pop).",
        howToUse: "Choose Background Style (Cinema Bokeh Blur, B&W Editorial Dim, Vibrant Halo Blur), dial Blur px, Dim %, Subject Pop %, Choke/Feather.",
        proTip: "Place oversized typography *between* the 'Depth Blurred BG' and 'Turbo Subject Cutout' layers for viral behind-the-subject titles!"
      },
      schema: [
        fSel("bgStyle", "Background Style", "Cinema Bokeh Blur", ["Cinema Bokeh Blur", "B&W Editorial Dim", "Vibrant Halo Blur"], "Effects & Polish"),
        fNum("bgBlur", "Background Blur px", 28, 0, 100, 2, "Effects & Polish"),
        fNum("bgDim", "Background Contrast Dim %", 24, 0, 80, 4, "Effects & Polish"),
        fNum("fgScale", "Subject Depth Pop %", 104, 95, 130, 1, "Layout & Motion"),
        fNum("seedX", "Subject Point X %", 50, 5, 95, 2, "Layout & Motion"),
        fNum("seedY", "Subject Point Y %", 50, 5, 95, 2, "Layout & Motion"),
        fNum("chokeAmt", "Matte Choke px", 0, -10, 15, 1, "Effects & Polish"),
        fNum("featherEdge", "Edge Feather px", 2, 0, 20, 1, "Effects & Polish"),
        fBool("enableShadow", "Subject Depth Shadow", true),
        fBool("enableGlow", "Subject Rim Glow", false)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var bStyle = vSelIndex("bgStyle", ["Cinema Bokeh Blur", "B&W Editorial Dim", "Vibrant Halo Blur"], 0);
        var blurPx = vNum("bgBlur", 28, 0, 100);
        var dimPct = vNum("bgDim", 24, 0, 80);
        var fgSc = vNum("fgScale", 104, 95, 130) / 100.0;
        var sxPct = vNum("seedX", 50, 5, 95) / 100.0;
        var syPct = vNum("seedY", 50, 5, 95) / 100.0;
        var choke = vNum("chokeAmt", 0, -10, 15);
        var feath = vNum("featherEdge", 2, 0, 20);
        var aiCount = 0;

        for (var i = 0; i < ls.length; i++) {
          var bg = ls[i];
          var fg = bg.duplicate();
          fg.name = bg.name + " TURBO CUTOUT";
          bg.name = bg.name + " DEPTH BG";

          if (blurPx > 0.5) {
            try { bg.effect.addProperty("ec.blur.gaussian").property(1).setValue(blurPx); } catch (ignore) {}
          }
          if (bStyle === 1) {
            safeAddEffect(bg, "ecfx.cine-grade", { 1: 4, 2: 0, 3: 18, 6: dimPct });
          } else if (bStyle === 2) {
            safeAddEffect(bg, "ecfx.film-halation", { 1: 68, 2: 24, 3: 60, 4: 55, 5: 8 });
          } else if (dimPct > 1) {
            safeAddEffect(bg, "ecfx.cine-grade", { 1: 1, 2: 0, 3: 12, 6: Math.min(80, dimPct * 1.4) });
          }

          var lw = Math.max(1, fg.width || c.width);
          var lh = Math.max(1, fg.height || c.height);
          var scCur = fg.transform.scale.value;
          var sxScale = Math.max(0.05, (scCur[0] || 100) / 100.0);
          var syScale = Math.max(0.05, (scCur[1] || 100) / 100.0);
          var posCur = fg.transform.position.value;
          var ancCur = fg.transform.anchorPoint.value;
          var layerPtX = ancCur[0] + (c.width * sxPct - posCur[0]) / sxScale;
          var layerPtY = ancCur[1] + (c.height * syPct - posCur[1]) / syScale;

          var gotAiMatte = false;
          try {
            var mr = app.run("objectMatte.apply", { layer: fg.id, point: [layerPtX, layerPtY], track: true });
            if (mr && mr.updated) {
              gotAiMatte = true;
              aiCount++;
            } else {
              var nfx = fg.effect.numProperties;
              if (nfx > 0 && String(fg.effect.property(nfx).matchName).indexOf("objectmatte") >= 0) {
                fg.effect.property(nfx).remove();
              }
            }
          } catch (ignore) {}

          if (gotAiMatte) {
            try { fg.effect.addProperty("ec.matte.simplechoker").property(1).setValue(choke); } catch (ignore) {}
            try { fg.effect.addProperty("ec.matte.refinesoft").property(1).setValue(feath); } catch (ignore) {}
          } else {
            var mw = Math.max(24, (c.width * 0.62) / sxScale);
            var mh = Math.max(24, (c.height * 0.62) / syScale);
            try {
              app.run("layer.addMask", {
                layer: fg.id,
                shape: "ellipse",
                rect: [layerPtX - mw * 0.5, layerPtY - mh * 0.5, mw, mh]
              });
              var mg = fg.property("ADBE Mask Parade");
              if (mg && mg.numProperties > 0) {
                var fpx = Math.max(20, Math.round(Math.max(mw, mh) * 0.22));
                mg.property(1).property("ADBE Mask Feather").setValue([fpx, fpx]);
              }
            } catch (ignore) {}
            safeAddEffect(fg, "ecfx.pro-enhance", { 1: 0, 2: 38, 3: 32, 4: 18, 5: 10, 6: 100 });
          }

          if (fgSc > 1.005) {
            var s0 = fg.transform.scale.value;
            fg.transform.scale.setValueAtTime(t0, [s0[0], s0[1]]);
            fg.transform.scale.setValueAtTime(t0 + speedDur(0.40), [s0[0] * fgSc, s0[1] * fgSc]);
            easeAll(fg.transform.scale, 86, 76);
          }
          maybeDropShadow(fg, true);
          maybeOuterGlow(fg, false);
        }
        return aiCount > 0
          ? "Created Turbo AI Subject Cutout + Blurred Depth BG."
          : "Created Subject Depth Focus Cutout + Blurred Depth BG.";
      }
    },
    {
      id: "sty_saas_promo_pack",
      name: "Pro Commercial & SaaS Screen Polish",
      category: "Creator Styles",
      kind: "cine",
      role: "Creator Style",
      colors: [C.accent, C.text],
      desc: "Crisp commercial screen-recording enhancer: native ecfx.pro-enhance text/UI sharpness, subtle glass sheen, 2.5D UI tilt & shadow.",
      guide: {
        summary: "Elevates flat screen recordings, app demos, and UI mockups with studio clarity, gentle edge tilt & soft glass drop shadow.",
        layersInfo: "Applies ecfx.pro-enhance.wasm (Crisp Sharpen) + subtle ecfx.kolder-glow screen sheen + optional 3D perspective angle + Drop Shadow.",
        howToUse: "Dial UI Clarity, Text/Edge Sharpen, Screen Sheen Glow %, toggle Subtle 2.5D Perspective & adjust Perspective Yaw deg.",
        proTip: "Apply onto screen-recorded tutorials sitting over a dark gradient backdrop for Apple-keynote presentation polish!"
      },
      schema: [
        fNum("clarity", "UI Crisp Clarity", 45, 0, 120, 5, "Effects & Polish"),
        fNum("sharpen", "Text/Edge Sharpen", 52, 0, 120, 5, "Effects & Polish"),
        fNum("sheenGlow", "Screen Sheen Glow %", 22, 0, 100, 4, "Effects & Polish"),
        fBool("addTilt", "Subtle 2.5D UI Perspective", true, "Layout & Motion"),
        fNum("tiltDeg", "Perspective Yaw deg", -12, -35, 35, 2, "Layout & Motion"),
        fBool("enableShadow", "Deep Floating Shadow", true)
      ],
      apply: function () {
        var c = activeComp();
        var t0 = c.time;
        var ls = selectedOrFirstLayer(c);
        var cl = vNum("clarity", 45, 0, 120);
        var sh = vNum("sharpen", 52, 0, 120);
        var sg = vNum("sheenGlow", 22, 0, 100);
        var tilt = vBool("addTilt", true);
        var yaw = vNum("tiltDeg", -12, -35, 35);

        for (var i = 0; i < ls.length; i++) {
          var l = ls[i];
          safeAddEffect(l, "ecfx.pro-enhance", { 1: 4, 2: cl, 3: sh, 4: 12, 5: 10, 6: 100 });
          if (sg > 0) safeAddEffect(l, "ecfx.kolder-glow", { 1: sg, 2: sg * 0.8, 3: [0.56, 0.82, 0.99, 1], 5: 32 });
          if (tilt) {
            l.threeDLayer = true;
            try { l.transform.xRotation.setValue(4); } catch (ignore) {}
            try {
              l.transform.yRotation.setValueAtTime(t0, yaw * 1.4);
              l.transform.yRotation.setValueAtTime(t0 + speedDur(0.70), yaw);
              easeAll(l.transform.yRotation, 86, 76);
            } catch (ignore) {}
          }
          maybeDropShadow(l, true);
        }
        return "Applied Pro Commercial & SaaS Screen Polish.";
      }
    }
  ];

  var ITEM_BY_ID = {};
  for (var _itemIdx = 0; _itemIdx < ITEMS.length; _itemIdx++) {
    ITEM_BY_ID[ITEMS[_itemIdx].id] = ITEMS[_itemIdx];
  }

  var SFX_EXACT_MAP = {
    tpl_magnates_chapter: "sfx_doc_magnates_drone.wav",
    tpl_lemmino_doc: "sfx_doc_magnates_drone.wav",
    tpl_vox_highlighter: "sfx_doc_marker_swipe.wav",
    tpl_text_match_cut: "sfx_doc_marker_swipe.wav",
    type_highlightr_wipe: "sfx_doc_marker_swipe.wav",
    tpl_red_string: "sfx_doc_pin_thwack.wav",
    tpl_breaking_news: "sfx_doc_news_teletype.wav",
    tpl_mogrt_news_ticker: "sfx_doc_news_teletype.wav",
    tpl_mixed_media: "sfx_paper_rip.wav",
    tpl_paper_rip_wipe: "sfx_paper_rip.wav",
    tpl_win_xp: "sfx_tech_winxp_error.wav",
    tpl_receipt_print: "sfx_tech_receipt_print.wav",
    tpl_imessage_thread: "sfx_tech_imessage_send.wav",
    tpl_x_post_card: "sfx_tech_imessage_send.wav",
    tpl_ios_notification: "sfx_tech_ios_ping.wav",
    tpl_iphone_timer_lockscreen: "sfx_tech_ios_ping.wav",
    tpl_youtube_sub_pill: "sfx_vfx_sub_bell.wav",
    tpl_mogrt_cta_endcard: "sfx_vfx_sub_bell.wav",
    tpl_saas_toggle_switch: "sfx_tech_toggle_switch.wav",
    tpl_saas_button_click: "sfx_ui_click.wav",
    tpl_saas_dashboard: "sfx_tech_money_counter.wav",
    tpl_liquid_glass_hud: "sfx_tech_money_counter.wav",
    tpl_mograph_bar_chart: "sfx_tech_money_counter.wav",
    type_counter: "sfx_tech_money_counter.wav",
    tpl_google_search_bar: "sfx_keystroke_tick.wav",
    tpl_saas_login_prompt: "sfx_keystroke_tick.wav",
    type_typewriter: "sfx_keystroke_tick.wav",
    tpl_minidv_camcorder: "sfx_cam_minidv_rec.wav",
    vfx_vhs_crt: "sfx_cam_minidv_rec.wav",
    sty_y2k_digicam: "sfx_cam_digicam_flash.wav",
    tpl_polaroid_stack: "sfx_film_wind_click.wav",
    tpl_kodak_35mm: "sfx_cam_projector_reel.wav",
    sty_posterize_12fps: "sfx_cam_projector_reel.wav",
    tpl_film_leader: "sfx_cam_smpte_beep.wav",
    tpl_spotify_card: "sfx_creator_vinyl_warp.wav",
    tpl_music_lyrics_vinyl: "sfx_creator_vinyl_warp.wav",
    tpl_saber_neon_outline_logo: "sfx_vfx_saber_ignite.wav",
    vfx_saber_energy: "sfx_vfx_saber_ignite.wav",
    tpl_motionkit_map_route: "sfx_vfx_map_flight.wav",
    tpl_passport_boarding_pass: "sfx_vfx_map_flight.wav",
    vfx_anime_impact: "sfx_vfx_anime_slash.wav",
    sty_natt_velocity: "sfx_vfx_anime_slash.wav",
    tpl_vs_matchup_split: "sfx_vfx_anime_slash.wav",
    trn_whip_zoom: "sfx_whoosh_fast.wav",
    trn_whip_left: "sfx_whoosh_fast.wav",
    trn_slide_push: "sfx_whoosh_fast.wav",
    trn_whip_spin: "sfx_vfx_vortex_spin.wav",
    trn_radial_vortex_cut: "sfx_vfx_vortex_spin.wav",
    tpl_carousel_3d_ring: "sfx_vfx_vortex_spin.wav",
    trn_burn_leak: "sfx_vfx_film_burn.wav",
    trn_flare_sweep_cut: "sfx_vfx_magic_shimmer.wav",
    trn_light_sweep_wipe: "sfx_vfx_magic_shimmer.wav",
    vfx_sapphire_glint: "sfx_vfx_magic_shimmer.wav",
    tpl_velocity_edit: "sfx_impact_boom.wav",
    type_kinetic_slam: "sfx_impact_boom.wav",
    tpl_quiz_poll_card: "sfx_meme_correct_ding.wav",
    sty_freeze_pop: "sfx_shutter_snap.wav",
    tpl_hormozi_captions: "sfx_ui_pop.wav",
    type_word_pop_srt: "sfx_ui_pop.wav",
    cap_karaoke_highlight: "sfx_ui_pop.wav",
    tpl_wiki_callout: "sfx_doc_marker_swipe.wav",
    tpl_redacted_doc: "sfx_paper_rip.wav",
    tpl_case_file_folder: "sfx_doc_pin_thwack.wav",
    tpl_revenue_odometer: "sfx_tech_money_counter.wav",
    tpl_reddit_story_card: "sfx_tech_imessage_send.wav",
    tpl_tier_list_board: "sfx_ui_pop.wav",
    tpl_creator_lanyard_id: "sfx_whoosh_fast.wav",
    tpl_launch_countdown: "sfx_doc_clock_ticking.wav",
    tpl_apple_bento_grid: "sfx_chime_success.wav",
    tpl_us_vs_them_card: "sfx_tech_toggle_switch.wav",
    tpl_review_stars_card: "sfx_chime_success.wav",
    tpl_price_slash_promo: "sfx_impact_boom.wav",
    tpl_depth_photo_pop: "sfx_whoosh_deep.wav",
    tpl_physics_word_drop: "sfx_meme_boing_spring.wav",
    tpl_3d_device_hero: "sfx_vfx_magic_shimmer.wav",
    tpl_avatar_commentary: "sfx_ui_pop.wav",
    trn_burning_paper_cut: "sfx_vfx_burning_paper.wav",
    vfx_burning_paper_edge: "sfx_vfx_burning_paper.wav",
    trn_shatter_glass_cut: "sfx_vfx_glass_shatter.wav",
    trn_explosion_shockwave_cut: "sfx_vfx_fire_explosion.wav",
    vfx_fire_explosion_blast: "sfx_vfx_fire_explosion.wav",
    vfx_lightning_arc_strike: "sfx_vfx_lightning_crack.wav",
    vfx_smoke_mist_atmosphere: "sfx_whoosh_deep.wav",
    vfx_particles_weather_pro: "sfx_vfx_rain_ambience.wav",
    vfx_shockwave_beat_drop: "sfx_vfx_shockwave_boom.wav"
  };

  var SFX_CAT_MAP = {
    "Transitions": "sfx_whoosh_fast.wav",
    "Typography": "sfx_ui_pop.wav",
    "Templates": "sfx_ui_click.wav",
    "Trending & VFX": "sfx_vfx_magic_shimmer.wav",
    "Creator Styles": "sfx_impact_boom.wav"
  };

  function resolveMatchedSfxFile(presetId, catName) {
    var pid = String(presetId || "");
    if (!pid || pid.indexOf("snd_") === 0 || pid.indexOf("util_") === 0 || pid === "trn_whoosh_audio_whip") return "";
    if (SFX_EXACT_MAP[pid]) return SFX_EXACT_MAP[pid];
    if (catName && SFX_CAT_MAP[catName]) return SFX_CAT_MAP[catName];
    return "";
  }

  function maybeDropAutoSfx(comp, item, gainDb, customFile) {
    if (!comp || !item) return "";
    var wav = customFile || resolveMatchedSfxFile(item.id, item.category);
    if (!wav) return "";
    try {
      var sl = importSfxToComp(comp, wav, Math.max(0, comp.time), gainDb !== undefined ? gainDb : -6);
      if (sl) {
        sl.name = "Auto-SFX: " + wav.replace(/^sfx_/, "").replace(/\.wav$/i, "");
        try { sl.label = 9; } catch (ignore) {}
      }
      return wav;
    } catch (e) {
      return "";
    }
  }

  // ---------------------------------------------------------------------------
  // Guided Studio Workflows (Timing, Guardrails, Health Check & Sandboxes)
  // ---------------------------------------------------------------------------
  var STUDIO_TOOLS = {
    getCompMarkerTimes: function (c) {
      var times = [];
      try {
        var r = app.run("markers.list", {});
        var list = (r && r.length !== undefined) ? r : (r && r.markers ? r.markers : []);
        for (var i = 0; i < list.length; i++) {
          if (list[i] && typeof list[i].time === "number") times.push(Number(list[i].time));
        }
      } catch (ignore) {}
      if (times.length === 0 && c) {
        try {
          var mp = c.markerProperty;
          if (mp && mp.numKeys > 0) {
            for (var k = 1; k <= mp.numKeys; k++) times.push(Number(mp.keyTime(k)));
          }
        } catch (ignore) {}
      }
      times.sort(function (a, b) { return a - b; });
      return times;
    },

    applyMarkers: function (beats, clearExisting, audioPath, audioGainDb) {
      var c = activeComp();
      var list = (beats && beats.length) ? beats : [];
      if (clearExisting) {
        try {
          var mpOld = c.markerProperty;
          if (mpOld && mpOld.numKeys > 0) {
            for (var rk = mpOld.numKeys; rk >= 1; rk--) mpOld.removeKey(rk);
          }
        } catch (ignore) {}
        try {
          var existing = app.run("markers.list", {});
          var cnt = (existing && existing.length) ? existing.length : 0;
          for (var di = cnt - 1; di >= 0; di--) {
            try { app.run("markers.delete", { index: di }); } catch (ignore) {}
          }
        } catch (ignore) {}
      }
      var added = 0;
      for (var i = 0; i < list.length; i++) {
        var t = Number(list[i]);
        if (isNaN(t) || t < 0 || t > c.duration + 0.05) continue;
        var labelTxt = "Beat " + (i + 1);
        var ok = false;
        try {
          if (c.markerProperty) {
            c.markerProperty.setValueAtTime(t, new MarkerValue(labelTxt));
            ok = true;
          }
        } catch (ignore) {}
        if (!ok) {
          try {
            app.run("comp.addMarker", { time: t, comment: labelTxt });
            ok = true;
          } catch (ignore) {}
        }
        if (ok) added++;
      }
      if (audioPath) {
        try {
          var al = importSfxToComp(c, audioPath, 0, audioGainDb !== undefined ? audioGainDb : -2);
          if (al) { try { al.label = 9; } catch (ignore) {} }
        } catch (ignore) {}
      }
      return "Added " + added + " Beat Marker(s) to '" + c.name + "'" + (audioPath ? " + audio track." : ".");
    },

    snapToBeats: function (mode) {
      var c = activeComp();
      var beats = STUDIO_TOOLS.getCompMarkerTimes(c);
      if (beats.length === 0) {
        throw new Error("No beat markers on active comp. Detect & Push beats first (Timing & Rhythm).");
      }
      var targets = [];
      if (c.selectedLayers && c.selectedLayers.length > 0) {
        for (var s = 0; s < c.selectedLayers.length; s++) targets.push(c.selectedLayers[s]);
      } else {
        for (var i = c.numLayers; i >= 1; i--) {
          var cand = c.layer(i);
          if (!cand || cand.nullLayer || cand.guideLayer) continue;
          try { if (cand.hasAudio && !cand.hasVideo) continue; } catch (ignore) {}
          targets.push(cand);
        }
      }
      if (targets.length === 0) throw new Error("Open or select layers to snap to beats.");

      if (mode === "pulse") {
        var fps = Math.max(12, Number(c.frameRate || 30));
        var stepDur = 4.0 / fps;
        var ws = Number(c.workAreaStart || 0);
        var we = ws + Number(c.workAreaDuration || c.duration);
        var hits = 0;
        for (var li = 0; li < targets.length; li++) {
          var lyr = targets[li];
          var scProp = lyr.transform && lyr.transform.scale ? lyr.transform.scale : null;
          if (!scProp) continue;
          var baseSc = scProp.value || [100, 100];
          for (var bi = 0; bi < beats.length; bi++) {
            var bt = beats[bi];
            if (bt < Math.max(ws, lyr.inPoint - 0.05) || bt > Math.min(we, lyr.outPoint)) continue;
            scProp.setValueAtTime(bt, [baseSc[0] * 1.09, baseSc[1] * 1.09]);
            scProp.setValueAtTime(Math.min(c.duration, bt + stepDur), [baseSc[0], baseSc[1]]);
            if (bt - 2.0 / fps >= 0) scProp.setValueAtTime(bt - 2.0 / fps, [baseSc[0], baseSc[1]]);
            hits++;
          }
          easeAll(scProp, 86, 22);
        }
        return "Placed " + hits + " Scale beat hit(s) across " + targets.length + " layer(s).";
      }

      // Sequential align cuts/inPoints to consecutive beat markers
      var snapped = 0;
      for (var k = 0; k < targets.length; k++) {
        var layer = targets[k];
        var beatT = beats[k % beats.length];
        var dur = Math.max(0.25, Number(layer.outPoint - layer.inPoint));
        var delta = beatT - Number(layer.inPoint);
        try { layer.startTime = Number(layer.startTime) + delta; } catch (ignore) {}
        try {
          if (k + 1 < beats.length && beats[k + 1] > beatT + 0.15) {
            layer.outPoint = Math.min(c.duration, beats[k + 1]);
          } else {
            layer.outPoint = Math.min(c.duration, beatT + dur);
          }
          layer.inPoint = beatT;
        } catch (ignore) {}
        snapped++;
      }
      return "Snapped " + snapped + " layer cut(s) sequentially to " + beats.length + " beat marker(s).";
    },

    applyFeel: function (feelId) {
      var c = activeComp();
      var curves = {
        apple_smooth: { name: "Apple Smooth", inInf: 85, outInf: 33 },
        snappy_whip: { name: "Snappy Whip", inInf: 92, outInf: 15 },
        heavy_slam: { name: "Heavy Slam", inInf: 15, outInf: 90 },
        smooth_glide: { name: "Smooth Glide", inInf: 65, outInf: 65 }
      };
      var props = [];
      try {
        if (c.selectedProperties && c.selectedProperties.length > 0) {
          for (var sp = 0; sp < c.selectedProperties.length; sp++) {
            var p = c.selectedProperties[sp];
            if (p && p.numKeys && p.numKeys >= 2) props.push(p);
          }
        }
      } catch (ignore) {}
      if (props.length === 0) {
        var ls = selectedOrFirstLayer(c);
        var names = ["position", "scale", "rotation", "opacity", "xRotation", "yRotation"];
        for (var i = 0; i < ls.length; i++) {
          var tr = ls[i].transform;
          if (!tr) continue;
          for (var ni = 0; ni < names.length; ni++) {
            try {
              var tp = tr[names[ni]];
              if (tp && tp.numKeys && tp.numKeys >= 2) props.push(tp);
            } catch (ignore) {}
          }
        }
      }
      if (props.length === 0) {
        throw new Error("No keyframed properties found. Select keyframed layer(s) or keyframes first.");
      }

      var touched = 0;
      if (feelId === "rubber_bounce") {
        var bounceExpr =
          "var n = 0;\n" +
          "if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }\n" +
          "if (n > 0) {\n" +
          "  var t = time - key(n).time;\n" +
          "  var vel = velocityAtTime(key(n).time - 0.001);\n" +
          "  value + vel * (Math.sin(t * 14.0) / Math.exp(t * 5.2) / 14.0);\n" +
          "} else value;";
        for (var bi = 0; bi < props.length; bi++) {
          try {
            props[bi].expression = bounceExpr;
            touched++;
          } catch (ignore) {}
        }
        return "Applied Rubber Bounce overshoot across " + touched + " animated propert(ies).";
      }

      var spec = curves[feelId] || curves.apple_smooth;
      for (var pi = 0; pi < props.length; pi++) {
        var pr = props[pi];
        try {
          var selK = [];
          try { if (pr.selectedKeys && pr.selectedKeys.length > 0) selK = pr.selectedKeys; } catch (ignore) {}
          if (selK.length > 0) {
            for (var sk = 0; sk < selK.length; sk++) {
              pr.setTemporalEaseAtKey(selK[sk], [new KeyframeEase(0, spec.inInf)], [new KeyframeEase(0, spec.outInf)]);
            }
          } else {
            easeAll(pr, spec.inInf, spec.outInf);
          }
          touched++;
        } catch (ignore) {}
      }
      return "Applied '" + spec.name + "' curve (" + spec.inInf + "% / " + spec.outInf + "%) to " + touched + " propert(ies).";
    },

    retimeTemplate: function (targetDurSec) {
      var c = activeComp();
      var newDur = Math.max(0.5, Math.min(60.0, Number(targetDurSec) || 3.0));
      var targets = [];
      if (c.selectedLayers && c.selectedLayers.length > 0) {
        for (var s = 0; s < c.selectedLayers.length; s++) targets.push(c.selectedLayers[s]);
      } else {
        for (var i = 1; i <= c.numLayers; i++) targets.push(c.layer(i));
      }
      if (targets.length === 0) throw new Error("Comp has no layers to retime.");

      var minIn = 999999;
      var maxOut = 0;
      for (var a = 0; a < targets.length; a++) {
        var lIn = Number(targets[a].inPoint || 0);
        var lOut = Number(targets[a].outPoint || c.duration);
        if (lIn < minIn) minIn = lIn;
        if (lOut > maxOut) maxOut = lOut;
      }
      var oldSpan = Math.max(0.3, maxOut - minIn);
      if (minIn + newDur > c.duration) {
        try { c.duration = Math.max(c.duration, minIn + newDur + 0.5); } catch (ignore) {}
      }

      function shiftOutroKeys(prop, lIn, oldOut, newOut) {
        if (!prop || !prop.numKeys || prop.numKeys < 2) return;
        var span = oldOut - lIn;
        var splitT = Math.max(lIn + span * 0.55, oldOut - 1.25);
        var moved = [];
        for (var k = 1; k <= prop.numKeys; k++) {
          var kt = Number(prop.keyTime(k));
          if (kt >= splitT && kt <= oldOut + 0.25) {
            var dtEnd = oldOut - kt;
            var nt = Math.max(lIn + 0.12, newOut - dtEnd);
            moved.push({ idx: k, t: nt, val: prop.keyValue(k) });
          }
        }
        if (moved.length === 0) return;
        for (var d = moved.length - 1; d >= 0; d--) {
          try { prop.removeKey(moved[d].idx); } catch (ignore) {}
        }
        for (var w = 0; w < moved.length; w++) {
          try { prop.setValueAtTime(moved[w].t, moved[w].val); } catch (ignore) {}
        }
        easeAll(prop, 82, 75);
      }

      var trProps = ["position", "scale", "rotation", "opacity", "xRotation", "yRotation"];
      var retimed = 0;
      for (var ti = 0; ti < targets.length; ti++) {
        var l = targets[ti];
        if (!l || l.locked) continue;
        var oldOut = Number(l.outPoint || c.duration);
        var lIn = Number(l.inPoint || 0);
        var lSpan = oldOut - lIn;
        if (lSpan < 0.15) continue;
        var newOut = lIn + Math.max(0.3, newDur * (lSpan / oldSpan));
        if (l.transform) {
          for (var p = 0; p < trProps.length; p++) {
            try { shiftOutroKeys(l.transform[trProps[p]], lIn, oldOut, newOut); } catch (ignore) {}
          }
        }
        try { l.outPoint = Math.min(c.duration, Math.max(lIn + 0.25, newOut)); } catch (ignore) {}
        retimed++;
      }
      return "Retimed " + retimed + " layer(s) cleanly to " + newDur.toFixed(1) + "s (intro keys preserved).";
    },

    getDraftActive: function (comp) {
      var c = comp || (app.project ? app.project.activeItem : null);
      if (!(c instanceof CompItem)) return false;
      try { return !!c.layer("[STUDIO_DRAFT_STATE]"); } catch (e) { return false; }
    },

    toggleDraftMode: function (forceVal) {
      var c = activeComp();
      var stateLayer = c.layer("[STUDIO_DRAFT_STATE]");
      var isCurrentlyOn = !!stateLayer;
      var turnOn = (forceVal === undefined) ? !isCurrentlyOn : !!forceVal;

      if (turnOn && isCurrentlyOn) return { draft: true, message: "Draft Mode is already ON." };
      if (!turnOn && !isCurrentlyOn) {
        try { app.run("view.res.full", { comp: c.id }); } catch (ignore) {}
        try { c.resolutionFactor = [1, 1]; } catch (ignore) {}
        return { draft: false, message: "Draft Mode is already OFF (Full Resolution active)." };
      }

      var HEAVY_MATCH = {
        "ecfx.deep-glow": 1, "ecfx.lens-bokeh": 1, "ecfx.film-halation": 1,
        "ecfx.oil-impasto": 1, "ecfx.sunburst-rays": 1, "ecfx.sapphire-glint": 1,
        "ecfx.glass-refraction": 1, "ecfx.radial-blur": 1, "ecfx.pro-morph-blur": 1,
        "ecfx.fire-explosion": 1, "ecfx.shatter-glass": 1, "ecfx.smoke-mist": 1,
        "ecfx.particles-pro": 1, "ecfx.lut-3d-pro": 1,
        "ec.blur.gaussian": 1, "ec.blur.cameralens": 1, "ADBE Gaussian Blur 2": 1
      };

      if (turnOn) {
        var disabledFx = [];
        var disabledDof = [];
        for (var i = 1; i <= c.numLayers; i++) {
          var l = c.layer(i);
          if (!l || l.name === "[STUDIO_DRAFT_STATE]") continue;
          try {
            var camOpt = l.property("ADBE Camera Options Group");
            if (camOpt) {
              var dof = camOpt.property("ADBE Camera Depth of Field");
              if (dof && Number(dof.value) > 0) {
                dof.setValue(0);
                disabledDof.push(l.id);
              }
            }
          } catch (ignore) {}
          try {
            if (l.effect && l.effect.numProperties > 0) {
              for (var k = 1; k <= l.effect.numProperties; k++) {
                var fx = l.effect.property(k);
                var mn = String(fx.matchName || "");
                var nm = String(fx.name || "");
                var isHeavy = !!HEAVY_MATCH[mn] || /blur|glow|bokeh|halation|impasto|rays|refraction/i.test(mn + " " + nm);
                if (isHeavy && fx.enabled) {
                  fx.enabled = false;
                  disabledFx.push({ layerId: l.id, idx: k, matchName: mn });
                }
              }
            }
          } catch (ignore) {}
        }
        var meta = addNullRig(c, -9999, -9999, "[STUDIO_DRAFT_STATE]");
        meta.enabled = false;
        meta.guideLayer = true;
        meta.comment = JSON.stringify({ fx: disabledFx, dof: disabledDof });
        meta.moveToEnd();
        meta.locked = true;
        try { app.run("view.res.half", { comp: c.id }); } catch (ignore) {}
        try { c.resolutionFactor = [2, 2]; } catch (ignore) {}
        return {
          draft: true,
          disabledCount: disabledFx.length + disabledDof.length,
          message: "Draft Mode ON (Half-Res, paused " + disabledFx.length + " heavy FX" + (disabledDof.length ? " & " + disabledDof.length + " DOF cam" : "") + ")."
        };
      }

      // Turn OFF: restore exact recorded effects & Full resolution
      var restoredFx = 0;
      var restoredDof = 0;
      try {
        stateLayer.locked = false;
        var saved = JSON.parse(String(stateLayer.comment || "{}"));
        var fList = saved.fx || [];
        for (var fi = 0; fi < fList.length; fi++) {
          var rec = fList[fi];
          var targetL = findLayerByIdOrName(c, rec.layerId);
          if (targetL && targetL.effect && targetL.effect.numProperties >= rec.idx) {
            try { targetL.effect.property(rec.idx).enabled = true; restoredFx++; } catch (ignore) {}
          }
        }
        var dList = saved.dof || [];
        for (var di = 0; di < dList.length; di++) {
          var camL = findLayerByIdOrName(c, dList[di]);
          if (camL) {
            try { camL.property("ADBE Camera Options Group").property("ADBE Camera Depth of Field").setValue(1); restoredDof++; } catch (ignore) {}
          }
        }
        stateLayer.remove();
      } catch (ignore) {
        try { stateLayer.locked = false; stateLayer.remove(); } catch (ignore2) {}
      }
      try { app.run("view.res.full", { comp: c.id }); } catch (ignore) {}
      try { c.resolutionFactor = [1, 1]; } catch (ignore) {}
      return {
        draft: false,
        restoredCount: restoredFx + restoredDof,
        message: "Draft Mode OFF — Full Resolution & " + restoredFx + " heavy FX restored."
      };
    },

    tidyTimeline: function (trimDeadTails) {
      var c = activeComp();
      var doTrim = (trimDeadTails !== false);
      var labeled = 0;
      var renamed = 0;
      var trimmed = 0;

      for (var i = 1; i <= c.numLayers; i++) {
        var l = c.layer(i);
        if (!l || l.name === "[STUDIO_DRAFT_STATE]") continue;
        var wasLocked = !!l.locked;
        if (wasLocked && l.name.indexOf("[SAFE_ZONE_GUIDE]") < 0) {
          try { l.locked = false; } catch (ignore) {}
        }

        var isGuide = (l.name.indexOf("[SAFE_ZONE_GUIDE]") >= 0 || l.guideLayer);
        var isCam = false;
        try { isCam = !!l.property("ADBE Camera Options Group"); } catch (ignore) {}
        var isText = false;
        try { isText = !!(l.property("ADBE Text Properties") && l.property("ADBE Text Properties").property("ADBE Text Document")); } catch (ignore) {}
        var isAudio = false;
        try { isAudio = !!(l.hasAudio && !l.hasVideo); } catch (ignore) {}
        var isAdj = !!(l.adjustmentLayer || (!isText && !isCam && !l.nullLayer && l.effect && l.effect.numProperties > 0));

        // Color Labels: Audio=Green(9), Text=Yellow(2), Cam/Null=Purple(10), Guides=Red(1), Adj/FX=Blue(8)
        var targetLabel = null;
        if (isGuide) targetLabel = 1;
        else if (isAudio) targetLabel = 9;
        else if (isText) targetLabel = 2;
        else if (isCam || l.nullLayer) targetLabel = 10;
        else if (isAdj) targetLabel = 8;

        if (targetLabel !== null) {
          try { l.label = targetLabel; labeled++; } catch (ignore) {}
        }

        // Rename generic default names only
        if (/^(Shape Layer|Null|Solid|Adjustment Layer|Text Layer|Camera)(\s+\d+)?$/i.test(l.name)) {
          try {
            if (isCam) { l.name = "Cam: Orbit Camera " + i; renamed++; }
            else if (l.nullLayer) {
              var hasFxN = (l.effect && l.effect.numProperties > 0) ? String(l.effect.property(1).name || "Rig") : "Rig";
              l.name = "Ctrl: " + hasFxN; renamed++;
            } else if (l.adjustmentLayer) { l.name = "FX: Adjustment Stack " + i; renamed++; }
            else if (isText) {
              var txtSnip = String(l.property("ADBE Text Properties").property("ADBE Text Document").value.text || "Title").replace(/\s+/g, " ").slice(0, 18);
              l.name = "Title: " + txtSnip; renamed++;
            } else if (String(l.name).indexOf("Shape") === 0) {
              l.name = "Shape Graphic " + i; renamed++;
            }
          } catch (ignore) {}
        }

        if (doTrim && !wasLocked) {
          try {
            if (Number(l.outPoint) > c.duration + 0.05 && Number(l.inPoint) < c.duration) {
              l.outPoint = c.duration;
              trimmed++;
            }
          } catch (ignore) {}
        }
        if (wasLocked && l.name.indexOf("[SAFE_ZONE_GUIDE]") < 0) {
          try { l.locked = true; } catch (ignore) {}
        }
      }
      return "Tidied timeline: " + labeled + " labeled, " + renamed + " renamed, " + trimmed + " tail(s) trimmed.";
    },

    toggleSafeZones: function (platform) {
      var c = activeComp();
      var removed = 0;
      for (var i = c.numLayers; i >= 1; i--) {
        var existing = c.layer(i);
        if (existing && String(existing.name).indexOf("[SAFE_ZONE_GUIDE]") === 0) {
          try { existing.locked = false; existing.remove(); removed++; } catch (ignore) {}
        }
      }
      var mode = String(platform || "");
      if (!mode || mode === "Off" || mode === "None") {
        return { active: false, message: removed > 0 ? "Removed Safe-Zone overlay." : "Safe-Zone overlay is OFF." };
      }

      var w = c.width;
      var h = c.height;
      var cx = w * 0.5;
      var cy = h * 0.5;
      var created = [];

      function addZoneBox(name, px, py, bw, bh, fillHex, strokeHex, opPct) {
        var sh = addShapeLayer(c, {
          kind: "rect",
          name: "[SAFE_ZONE_GUIDE] " + name,
          size: [Math.max(16, Math.round(bw)), Math.max(16, Math.round(bh))],
          fill: fillHex || false,
          stroke: strokeHex || false,
          strokeWidth: strokeHex ? 4 : 0,
          position: [Math.round(px), Math.round(py)]
        });
        if (sh) {
          try { if (opPct !== undefined) sh.transform.opacity.setValue(opPct); } catch (ignore) {}
          sh.guideLayer = true;
          try { sh.label = 1; } catch (ignore) {}
          sh.locked = true;
          created.push(sh);
        }
      }

      if (mode.indexOf("Reels") >= 0) {
        addZoneBox("Reels Top Status DeadZone", cx, h * 0.065, w, h * 0.13, "#EF4444", false, 24);
        addZoneBox("Reels Right Icons DeadZone", w * 0.92, cy, w * 0.16, h * 0.56, "#EF4444", false, 24);
        addZoneBox("Reels Caption Bottom DeadZone", cx, h * 0.865, w, h * 0.27, "#EF4444", false, 26);
        addZoneBox("Reels Center Green Safe Frame", w * 0.43, h * 0.43, w * 0.78, h * 0.56, false, "#22C55E", 92);
      } else if (mode.indexOf("TikTok") >= 0) {
        addZoneBox("TikTok Top Tabs DeadZone", cx, h * 0.06, w, h * 0.12, "#EF4444", false, 24);
        addZoneBox("TikTok Right Rail DeadZone", w * 0.91, cy * 1.05, w * 0.18, h * 0.58, "#EF4444", false, 24);
        addZoneBox("TikTok Bottom Desc DeadZone", cx, h * 0.855, w, h * 0.29, "#EF4444", false, 26);
        addZoneBox("TikTok Safe Content Frame", w * 0.42, h * 0.42, w * 0.74, h * 0.54, false, "#22C55E", 92);
      } else if (mode.indexOf("Square") >= 0) {
        addZoneBox("Square Title Safe Frame", cx, cy, w * 0.84, h * 0.84, false, "#22C55E", 90);
      } else {
        addZoneBox("YouTube Action Safe (90%)", cx, cy, w * 0.90, h * 0.90, false, "#22C55E", 88);
        addZoneBox("YouTube Title Safe (80%)", cx, cy, w * 0.80, h * 0.80, false, "#38BDF8", 88);
      }
      return { active: true, platform: mode, message: "Enabled Safe-Zone guide: " + mode + " (" + created.length + " guide layer(s), auto-muted on export)." };
    },

    convertAspect: function (presetKey) {
      var c = activeComp();
      var targets = {
        "16:9": [1920, 1080],
        "9:16": [1080, 1920],
        "1:1": [1080, 1080],
        "4:5": [1080, 1350]
      };
      var dim = targets[presetKey] || targets["9:16"];
      var oldW = Math.max(1, c.width);
      var oldH = Math.max(1, c.height);
      var newW = dim[0];
      var newH = dim[1];
      var dx = newW * 0.5 - oldW * 0.5;
      var dy = newH * 0.5 - oldH * 0.5;
      var scaleMul = Math.min(newW, newH) / Math.min(oldW, oldH);

      c.width = newW;
      c.height = newH;

      var centerNull = addNullRig(c, newW * 0.5, newH * 0.5, "Temp Center Null");
      var adjusted = 0;

      var rx = newW / oldW;
      var ry = newH / oldH;
      var oldCx = oldW * 0.5;
      var oldCy = oldH * 0.5;
      var newCx = newW * 0.5;
      var newCy = newH * 0.5;

      function remapPosProp(prop) {
        if (!prop) return;
        if (prop.numKeys > 0) {
          for (var pk = 1; pk <= prop.numKeys; pk++) {
            var pv = prop.keyValue(pk);
            if (pv && pv.length >= 2) {
              var nx = newCx + (pv[0] - oldCx) * rx;
              var ny = newCy + (pv[1] - oldCy) * ry;
              prop.setValueAtKey(pk, pv.length >= 3 ? [nx, ny, pv[2]] : [nx, ny]);
            }
          }
        } else {
          var cur = prop.value;
          if (cur && cur.length >= 2) {
            var cx2 = newCx + (cur[0] - oldCx) * rx;
            var cy2 = newCy + (cur[1] - oldCy) * ry;
            prop.setValue(cur.length >= 3 ? [cx2, cy2, cur[2]] : [cx2, cy2]);
          }
        }
      }

      for (var i = 1; i <= c.numLayers; i++) {
        var l = c.layer(i);
        if (!l || l === centerNull || l.name === "[STUDIO_DRAFT_STATE]") continue;
        var wasLocked = !!l.locked;
        if (wasLocked) try { l.locked = false; } catch (ignore) {}
        if (l.parent && l.parent !== centerNull) {
          if (wasLocked) try { l.locked = true; } catch (ignore) {}
          continue;
        }
        try {
          var isCam = false;
          try { isCam = !!l.property("ADBE Camera Options Group"); } catch (ignore) {}
          if (isCam) {
            remapPosProp(l.transform.position);
            adjusted++;
          } else {
            var lw = Number(l.width || 0);
            var lh = Number(l.height || 0);
            var isPlate = (lw >= oldW * 0.75 && lh >= oldH * 0.75 && !l.nullLayer && !l.property("ADBE Text Properties"));
            if (isPlate) {
              fitCover(c, l, 12);
              adjusted++;
            } else {
              remapPosProp(l.transform.position);
              if (Math.abs(scaleMul - 1.0) > 0.02 && l.transform && l.transform.scale) {
                var sc = l.transform.scale.value || [100, 100];
                var nSc = l.threeDLayer && sc.length >= 3
                  ? [sc[0] * scaleMul, sc[1] * scaleMul, sc[2] * scaleMul]
                  : [sc[0] * scaleMul, sc[1] * scaleMul];
                safeSetValue(c, l.transform.scale, nSc);
              }
              adjusted++;
            }
          }
        } catch (ignore) {}
        if (wasLocked) try { l.locked = true; } catch (ignore) {}
      }
      try { centerNull.remove(); } catch (ignore) {}

      // Refresh safe zone if currently shown
      for (var sg = 1; sg <= c.numLayers; sg++) {
        var gl = c.layer(sg);
        if (gl && String(gl.name).indexOf("[SAFE_ZONE_GUIDE]") === 0) {
          var nm = String(gl.name);
          var plat = nm.indexOf("TikTok") >= 0 ? "TikTok (9:16)" : (nm.indexOf("Square") >= 0 ? "Square Post (1:1)" : (nm.indexOf("YouTube") >= 0 ? "YouTube Title Safe (16:9)" : "Reels / Shorts (9:16)"));
          STUDIO_TOOLS.toggleSafeZones(plat);
          break;
        }
      }
      return "Converted comp to " + presetKey + " (" + newW + "x" + newH + "), reframed " + adjusted + " layer(s).";
    },

    healthCheck: function () {
      var c = activeComp();
      var issues = [];
      var heavyCount = 0;

      if (STUDIO_TOOLS.getDraftActive(c)) {
        issues.push({
          id: "draft_active",
          severity: "warn",
          title: "Draft Mode is still active",
          detail: "Heavy effects are paused and preview is half-res. Turn off before final export."
        });
      }

      var hasSafeZone = false;
      for (var i = 1; i <= c.numLayers; i++) {
        var l = c.layer(i);
        if (!l || l.name === "[STUDIO_DRAFT_STATE]") continue;
        if (String(l.name).indexOf("[SAFE_ZONE_GUIDE]") === 0) hasSafeZone = true;

        // 1. Black-Edge Guard
        var hasMotionDistort = false;
        var hasMotionTile = false;
        try {
          if (l.effect && l.effect.numProperties > 0) {
            var heavyOnLayer = 0;
            for (var e = 1; e <= l.effect.numProperties; e++) {
              var fx = l.effect.property(e);
              var mn = String(fx.matchName || "");
              if (mn === "ecfx.motion-tile" || mn === "ec.stylize.motiontile") hasMotionTile = true;
              if (mn === "ecfx.whip-flash" || mn === "ecfx.rgb-prism" || mn === "ecfx.radial-blur" || mn === "ec.blur.directional" || mn === "ecfx.arc-motion-blur") {
                hasMotionDistort = true;
              }
              if (fx.enabled && (mn === "ecfx.deep-glow" || mn === "ecfx.lens-bokeh" || mn === "ecfx.film-halation" || mn === "ecfx.glass-refraction" || mn === "ec.blur.gaussian")) {
                heavyOnLayer++;
                heavyCount++;
              }
            }
            if (heavyOnLayer >= 3) {
              issues.push({
                id: "perf_heavy_" + l.id,
                severity: "warn",
                title: "Stacked heavy blurs/glows on '" + l.name + "'",
                detail: heavyOnLayer + " expensive optical effects stacked; disable extras or enable Draft Mode.",
                layerId: l.id
              });
            }
          }
        } catch (ignore) {}

        var hasRotOrPosAnim = false;
        try {
          if (l.transform && !l.nullLayer && !l.guideLayer && !l.property("ADBE Camera Options Group")) {
            if ((l.transform.rotation && (l.transform.rotation.numKeys >= 2 || l.transform.rotation.expression)) ||
                (l.transform.position && (l.transform.position.numKeys >= 3 || (l.transform.position.expression && l.transform.position.expression.indexOf("wiggle") >= 0)))) {
              hasRotOrPosAnim = true;
            }
          }
        } catch (ignore) {}

        if ((hasMotionDistort || hasRotOrPosAnim) && !hasMotionTile && !l.property("ADBE Text Properties") && !l.nullLayer) {
          issues.push({
            id: "black_edge_" + l.id,
            severity: "warn",
            title: "Black-Edge risk on '" + l.name + "'",
            detail: "Has motion blur/shake/rotation without Motion Tile mirror padding.",
            layerId: l.id
          });
        }

        // 2. Audio Clipping Guard
        try {
          if (l.hasAudio) {
            var ag = l.property("ADBE Audio Group");
            var lv = ag ? ag.property("ADBE Audio Levels").value : null;
            if (lv && (Number(lv[0]) > 0.1 || Number(lv[1]) > 0.1)) {
              issues.push({
                id: "audio_clip_" + l.id,
                severity: "warn",
                title: "Audio clipping risk on '" + l.name + "'",
                detail: "Audio levels above 0 dB (" + Number(lv[0]).toFixed(1) + " dB). Normalize to -2 dB.",
                layerId: l.id
              });
            }
          }
        } catch (ignore) {}

        // 3. Performance Camera DOF
        try {
          var camOpt = l.property("ADBE Camera Options Group");
          if (camOpt) {
            var dof = camOpt.property("ADBE Camera Depth of Field");
            if (dof && Number(dof.value) > 0) {
              issues.push({
                id: "perf_dof_" + l.id,
                severity: "warn",
                title: "Slow 3D Camera Depth of Field ON ('" + l.name + "')",
                detail: "3D DOF slows scrubbing dramatically. Turn off during editing.",
                layerId: l.id
              });
            }
          }
        } catch (ignore) {}

        // 4. Off-Canvas Text Check
        try {
          if (l.enabled && l.property("ADBE Text Properties") && l.property("ADBE Text Properties").property("ADBE Text Document")) {
            var tp = l.transform.position.value;
            var outTooShort = (Number(l.outPoint) - Number(l.inPoint)) < 0.2;
            var offScreen = tp && (tp[0] < c.width * 0.03 || tp[0] > c.width * 0.97 || tp[1] < c.height * 0.03 || tp[1] > c.height * 0.97);
            if (offScreen || outTooShort) {
              issues.push({
                id: "off_text_" + l.id,
                severity: "warn",
                title: "Off-canvas or truncated text '" + l.name + "'",
                detail: offScreen ? "Position sits near or outside visible margins." : "Layer duration is shorter than 0.2s.",
                layerId: l.id
              });
            }
          }
        } catch (ignore) {}
      }

      if (hasSafeZone) {
        issues.push({
          id: "safe_zone_visible",
          severity: "info",
          title: "Safe-Zone guide overlay is visible",
          detail: "Guide layers auto-hide during render queue exports, or remove cleanly before export."
        });
      }

      return {
        ok: true,
        comp: { name: c.name, width: c.width, height: c.height, duration: c.duration, layers: c.numLayers },
        draftActive: STUDIO_TOOLS.getDraftActive(c),
        hasSafeZone: hasSafeZone,
        heavyCount: heavyCount,
        issues: issues
      };
    },

    fixHealth: function (issueIds) {
      var c = activeComp();
      var report = STUDIO_TOOLS.healthCheck();
      var wantAll = (!issueIds || issueIds.length === 0);
      var wantMap = {};
      if (!wantAll) {
        for (var k = 0; k < issueIds.length; k++) wantMap[issueIds[k]] = true;
      }

      var fixed = 0;
      for (var i = 0; i < report.issues.length; i++) {
        var iss = report.issues[i];
        if (!wantAll && !wantMap[iss.id]) continue;
        if (iss.id === "draft_active") {
          STUDIO_TOOLS.toggleDraftMode(false);
          fixed++;
        } else if (iss.id === "safe_zone_visible") {
          STUDIO_TOOLS.toggleSafeZones("Off");
          fixed++;
        } else if (iss.id.indexOf("black_edge_") === 0 && iss.layerId) {
          var bl = findLayerByIdOrName(c, iss.layerId);
          if (bl) {
            try {
              var mt = safeAddEffect(bl, "ecfx.motion-tile", { 1: 0, 2: 135, 3: 135, 4: 0, 5: 0, 6: 6 });
              if (mt && mt.moveTo) mt.moveTo(1);
              fixed++;
            } catch (ignore) {}
          }
        } else if (iss.id.indexOf("audio_clip_") === 0 && iss.layerId) {
          var al = findLayerByIdOrName(c, iss.layerId);
          if (al) {
            try {
              al.property("ADBE Audio Group").property("ADBE Audio Levels").setValue([-2, -2]);
              fixed++;
            } catch (ignore) {}
          }
        } else if (iss.id.indexOf("perf_dof_") === 0 && iss.layerId) {
          var cl = findLayerByIdOrName(c, iss.layerId);
          if (cl) {
            try { cl.property("ADBE Camera Options Group").property("ADBE Camera Depth of Field").setValue(0); fixed++; } catch (ignore) {}
          }
        } else if (iss.id.indexOf("perf_heavy_") === 0 && iss.layerId) {
          var hl = findLayerByIdOrName(c, iss.layerId);
          if (hl && hl.effect) {
            var seenHeavy = 0;
            for (var he = 1; he <= hl.effect.numProperties; he++) {
              var hfx = hl.effect.property(he);
              var hmn = String(hfx.matchName || "");
              if (hfx.enabled && (hmn === "ecfx.deep-glow" || hmn === "ecfx.lens-bokeh" || hmn === "ecfx.film-halation" || hmn === "ecfx.glass-refraction" || hmn === "ec.blur.gaussian")) {
                seenHeavy++;
                if (seenHeavy > 2) { hfx.enabled = false; fixed++; }
              }
            }
          }
        } else if (iss.id.indexOf("off_text_") === 0 && iss.layerId) {
          var tl = findLayerByIdOrName(c, iss.layerId);
          if (tl) {
            try {
              var p = tl.transform.position.value;
              safeSetValue(c, tl.transform.position, [
                Math.max(c.width * 0.14, Math.min(c.width * 0.86, p[0])),
                Math.max(c.height * 0.14, Math.min(c.height * 0.86, p[1]))
              ]);
              if (Number(tl.outPoint) - Number(tl.inPoint) < 0.25) tl.outPoint = Math.min(c.duration, Number(tl.inPoint) + 2.5);
              fixed++;
            } catch (ignore) {}
          }
        }
      }
      return { ok: true, fixed: fixed, message: "Fixed " + fixed + " composition health item(s)." };
    },

    buildSandbox: function (key) {
      var prevVars = _PANEL_VARS;
      try {
        tryAutoLoadPlugins();
        var comp = null;
        if (key === "doc_opener") {
          comp = app.project.items.addComp("Sandbox: Documentary Opener (16:9)", 1920, 1080, 1, 10, 30);
          try { comp.openInViewer(); } catch (ignore) {}
          comp.time = 0;
          var bg1 = importMediaToComp(comp, resolveStarterPath("06_dark_academia.jpg"), true);
          if (bg1) fitCover(comp, bg1, 20);
          _PANEL_VARS = {};
          if (ITEM_BY_ID.cine_kodak_2383) ITEM_BY_ID.cine_kodak_2383.apply();
          _PANEL_VARS = { headline: "CHAPTER 01", subtitle: "THE HIDDEN TIMELINE", accentColor: "#FACC15", bgDark: 62 };
          if (ITEM_BY_ID.tpl_magnates_chapter) ITEM_BY_ID.tpl_magnates_chapter.apply();
          comp.time = 3.2;
          _PANEL_VARS = {
            headline: "EVERY CLUE POINTED HERE",
            accentColor: "#FACC15",
            mediaPath: resolveStarterPath("08_paper_parchment.jpg"),
            enableShadow: true
          };
          if (ITEM_BY_ID.tpl_vox_highlighter) ITEM_BY_ID.tpl_vox_highlighter.apply();
          try { importSfxToComp(comp, "sfx_doc_magnates_drone.wav", 0, -5); } catch (ignore) {}
          try { importSfxToComp(comp, "sfx_doc_marker_swipe.wav", 3.2, -4); } catch (ignore) {}
          comp.time = 0;
          return "Built 10s 'Documentary Opener' Sandbox! Swap plates via Media Board or Project Panel -> Ctrl+H.";
        }

        if (key === "viral_reel") {
          comp = app.project.items.addComp("Sandbox: Viral Reel Hook (9:16)", 1080, 1920, 1, 10, 30);
          try { comp.openInViewer(); } catch (ignore) {}
          comp.time = 0;
          var clipA = importMediaToComp(comp, resolveStarterPath("04_street_portrait.jpg"), true);
          if (clipA) {
            fitCover(comp, clipA, 24);
            clipA.inPoint = 0;
            clipA.outPoint = 2.0;
          }
          var clipB = importMediaToComp(comp, resolveStarterPath("01_neon_tokyo.jpg"), true);
          if (clipB) {
            fitCover(comp, clipB, 24);
            clipB.inPoint = 1.85;
            clipB.outPoint = 10.0;
          }
          if (clipA) {
            try { app.run("layer.select", { layers: [clipA.id] }); } catch (ignore) {}
            comp.time = 1.78;
            _PANEL_VARS = { blurAmt: 48, rgbAmt: 24 };
            if (ITEM_BY_ID.trn_whip_zoom) ITEM_BY_ID.trn_whip_zoom.apply();
          }
          comp.time = 0.05;
          _PANEL_VARS = { headline: "STOP SCROLLING RIGHT NOW", accentColor: "#FACC15", posY: 22 };
          if (ITEM_BY_ID.tpl_devin_hook) ITEM_BY_ID.tpl_devin_hook.apply();
          comp.time = 2.2;
          _PANEL_VARS = { headline: "3 EDITS IN 3 SECONDS", accentColor: "#22C55E", posY: 74 };
          if (ITEM_BY_ID.tpl_hormozi_captions) ITEM_BY_ID.tpl_hormozi_captions.apply();
          try { importSfxToComp(comp, "sfx_whoosh_fast.wav", 1.65, -4); } catch (ignore) {}
          try { importSfxToComp(comp, "sfx_ui_pop.wav", 2.2, -3); } catch (ignore) {}
          comp.time = 0;
          return "Built 10s 'Viral Reel Hook' Sandbox! Swap clips via Media Board -> Swap Selected Card or Ctrl+H.";
        }

        // Default: velocity_car
        comp = app.project.items.addComp("Sandbox: Car Velocity Edit (9:16)", 1080, 1920, 1, 10, 30);
        try { comp.openInViewer(); } catch (ignore) {}
        comp.time = 0;
        var vid = importMediaToComp(comp, resolveStarterPath("09_urban_clouds_loop.mp4"), true);
        if (vid) {
          fitCover(comp, vid, 24);
          vid.inPoint = 0;
          vid.outPoint = 10.0;
        }
        var car = importMediaToComp(comp, resolveStarterPath("05_vintage_car.jpg"), false);
        if (car) {
          fitCover(comp, car, 24);
          car.inPoint = 0.95;
          car.outPoint = 10.0;
          try { app.run("layer.select", { layers: [car.id] }); } catch (ignore) {}
        }
        STUDIO_TOOLS.applyMarkers([0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0], false, null);
        comp.time = 1.0;
        _PANEL_VARS = {};
        if (ITEM_BY_ID.tpl_velocity_edit) ITEM_BY_ID.tpl_velocity_edit.apply();
        if (car) {
          try { app.run("layer.select", { layers: [car.id] }); } catch (ignore) {}
          if (ITEM_BY_ID.sty_natt_velocity) ITEM_BY_ID.sty_natt_velocity.apply();
          if (ITEM_BY_ID.vfx_anime_impact) ITEM_BY_ID.vfx_anime_impact.apply();
        }
        try { importSfxToComp(comp, "sfx_vfx_anime_slash.wav", 0.95, -4); } catch (ignore) {}
        try { importSfxToComp(comp, "sfx_bass_drop.wav", 2.0, -4); } catch (ignore) {}
        comp.time = 0;
        return "Built 10s 'Car Velocity Edit' Sandbox with Beat Markers! Swap car/video with Media Board or Ctrl+H.";
      } finally {
        _PANEL_VARS = prevVars;
      }
    }
  };
  // ==STUDIO_CORE_END==

  // ---------------------------------------------------------------------------
  // ScriptUI Drawing & Layout
  // ---------------------------------------------------------------------------
  var ui = thisObj instanceof Panel
    ? thisObj
    : new Window("palette", "EffectCraft Studio Hub", undefined, { resizeable: true });

  var PANEL_CATEGORIES = ["All", "Favorites"];
  for (var pci = 1; pci < CATEGORIES.length; pci++) {
    PANEL_CATEGORIES.push(CATEGORIES[pci]);
  }

  var _favMemFallback = {};

  function _favStoreFile() {
    try {
      var dir = new Folder(Folder.userData.fsName + "/EffectCraftStudio");
      if (!dir.exists) dir.create();
      return new File(dir.fsName + "/favorites.json");
    } catch (ignore) {
      return null;
    }
  }

  function loadPanelFavorites() {
    var out = {};
    var f = _favStoreFile();
    var raw = "";
    if (f && f.exists) {
      try {
        f.encoding = "UTF-8";
        if (f.open("r")) {
          raw = f.read();
          f.close();
        }
      } catch (ignore) {
        raw = "";
      }
    }
    if (!raw) {
      try {
        if (app && app.settings && app.settings.haveSetting("EffectCraftStudio", "favorites")) {
          raw = String(app.settings.getSetting("EffectCraftStudio", "favorites") || "");
        }
      } catch (ignore) {}
    }
    if (raw) {
      var matches = raw.match(/[a-zA-Z0-9_]+/g);
      if (matches) {
        for (var mi = 0; mi < matches.length; mi++) {
          out[matches[mi]] = true;
        }
      }
      return out;
    }
    for (var fk in _favMemFallback) {
      if (_favMemFallback.hasOwnProperty(fk) && _favMemFallback[fk]) out[fk] = true;
    }
    return out;
  }

  function savePanelFavorites(favMap) {
    var ids = [];
    _favMemFallback = {};
    for (var k in favMap) {
      if (favMap.hasOwnProperty(k) && favMap[k]) {
        ids.push('"' + String(k).replace(/[^a-zA-Z0-9_]/g, "") + '"');
        _favMemFallback[k] = true;
      }
    }
    var jsonText = "[" + ids.join(",") + "]";
    var f = _favStoreFile();
    if (f) {
      try {
        f.encoding = "UTF-8";
        if (f.open("w")) {
          f.write(jsonText);
          f.close();
        }
      } catch (ignore) {}
    }
    try {
      if (app && app.settings && typeof app.settings.saveSetting === "function") {
        app.settings.saveSetting("EffectCraftStudio", "favorites", jsonText);
      }
    } catch (ignore) {}
  }

  var state = {
    category: "All",
    query: "",
    selectedId: ITEMS[0].id,
    hoverId: null,
    scrollRow: 0,
    previewActive: false,
    previewLabel: "",
    favorites: loadPanelFavorites()
  };

  ui.orientation = "column";
  ui.alignChildren = ["fill", "top"];
  ui.margins = 10;
  ui.spacing = 6;
  ui.preferredSize = [360, 620];

  function sz(c) {
    return [
      c.size && c.size.width ? c.size.width : (c.size ? c.size[0] : c.preferredSize[0]),
      c.size && c.size.height ? c.size.height : (c.size ? c.size[1] : c.preferredSize[1])
    ];
  }

  function srgb(c) {
    var out = [];
    for (var i = 0; i < 3; i++) {
      out.push(c[i] <= 0.04045 ? c[i] / 12.92 : Math.pow((c[i] + 0.055) / 1.055, 2.4));
    }
    out.push(c.length > 3 ? c[3] : 1);
    return out;
  }

  function pen(g, c, w) { return g.newPen(g.PenType.SOLID_COLOR, srgb(c), w || 1); }
  function brush(g, c) { return g.newBrush(g.BrushType.SOLID_COLOR, srgb(c)); }

  function drawRoundBox(g, x, y, w, h, fillCol, strokeCol, r) {
    r = Math.min(r === undefined ? 6 : r, w / 2, h / 2);
    g.newPath();
    var cs = [[x + w - r, y + r], [x + w - r, y + h - r], [x + r, y + h - r], [x + r, y + r]];
    for (var n = 0; n < 4; n++) {
      for (var s = 0; s <= 5; s++) {
        var a = (-90 + n * 90 + s * 18) * Math.PI / 180;
        var px = cs[n][0] + Math.cos(a) * r;
        var py = cs[n][1] + Math.sin(a) * r;
        if (n === 0 && s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
    }
    g.closePath();
    if (fillCol) g.fillPath(brush(g, fillCol));
    if (strokeCol) g.strokePath(pen(g, strokeCol, 1.2));
  }

  function drawLine(g, x1, y1, x2, y2, col, w) {
    g.newPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.strokePath(pen(g, col, w || 1.2));
  }

  function drawText(g, s, x, y, col, fs) {
    g.drawString(String(s), pen(g, col || C.text), x, y, ScriptUI.newFont("dialog", "REGULAR", fs || 11));
  }

  function trunc(g, s, maxW, fs) {
    s = String(s);
    var f = ScriptUI.newFont("dialog", "REGULAR", fs || 11);
    while (s.length > 2 && g.measureString(s, f)[0] > maxW) {
      s = s.slice(0, -2) + "…";
    }
    return s;
  }

  // CapCut-style visual card thumbnail preview renderer inside ScriptUI!
  function drawThumbnail(g, item, x, y, w, h) {
    drawRoundBox(g, x, y, w, h, C.well, null, 4);
    var c1 = item.colors[0] || C.accent;
    var c2 = item.colors[1] || C.mint;
    var cx = x + w * 0.5;
    var cy = y + h * 0.5;

    if (item.kind === "swatch") {
      drawRoundBox(g, x + 4, y + 4, (w - 10) * 0.5, h - 8, c1, null, 3);
      drawRoundBox(g, x + 6 + (w - 10) * 0.5, y + 4, (w - 10) * 0.5, h - 8, c2, null, 3);
    } else if (item.kind === "type") {
      drawText(g, "Aa", x + 10, y + 6, c1, 16);
      drawLine(g, x + 10, y + h - 9, x + w - 12, y + h - 9, c2, 2);
    } else if (item.kind === "box") {
      drawRoundBox(g, x + 10, y + 8, w - 20, h - 16, [0.10, 0.14, 0.22, 1], c1, 5);
      drawLine(g, x + 18, cy, x + w - 18, cy, c2, 2.2);
    } else if (item.kind === "curve") {
      g.newPath();
      g.moveTo(x + 8, y + h - 8);
      for (var i = 1; i <= 14; i++) {
        var t = i / 14;
        var ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        var oversh = Math.sin(t * Math.PI * 2.5) * 0.14 * (1 - t);
        g.lineTo(x + 8 + t * (w - 16), y + h - 8 - (ease + oversh) * (h - 16));
      }
      g.strokePath(pen(g, c1, 2));
    } else if (item.kind === "vhs") {
      for (var sy = y + 5; sy < y + h - 4; sy += 5) {
        drawLine(g, x + 5, sy, x + w - 5, sy, [0.22, 0.25, 0.30, 1], 1);
      }
      drawLine(g, x + 8, cy - 2, x + w - 12, cy - 2, c1, 2.5);
      drawLine(g, x + 12, cy + 2, x + w - 8, cy + 2, c2, 2.5);
    } else if (item.kind === "prism") {
      drawRoundBox(g, cx - 14, cy - 10, 20, 20, null, c1, 4);
      drawRoundBox(g, cx - 6, cy - 10, 20, 20, null, c2, 4);
    } else if (item.kind === "glitch") {
      drawRoundBox(g, x + 8, y + 8, w * 0.45, 7, c1, null, 2);
      drawRoundBox(g, x + w * 0.35, cy - 3, w * 0.55, 7, c2, null, 2);
      drawRoundBox(g, x + 12, y + h - 15, w * 0.5, 6, C.text, null, 2);
    } else if (item.kind === "dots") {
      for (var dx = -1; dx <= 1; dx++) {
        for (var dy = -1; dy <= 1; dy++) {
          var r = 4.2 - Math.abs(dx) * 0.9;
          g.newPath();
          g.ellipsePath(cx + dx * 13 - r, cy + dy * 10 - r, r * 2, r * 2);
          g.fillPath(brush(g, (dx + dy) % 2 === 0 ? c1 : c2));
        }
      }
    } else if (item.kind === "streak") {
      drawLine(g, x + 6, cy, x + w - 6, cy, c1, 3);
      g.newPath();
      g.ellipsePath(cx - 5, cy - 5, 10, 10);
      g.fillPath(brush(g, C.text));
    } else if (item.kind === "zoom") {
      drawLine(g, x + 6, y + 6, cx - 6, cy - 4, c1, 1.5);
      drawLine(g, x + w - 6, y + 6, cx + 6, cy - 4, c1, 1.5);
      drawLine(g, x + 6, y + h - 6, cx - 6, cy + 4, c2, 1.5);
      drawLine(g, x + w - 6, y + h - 6, cx + 6, cy + 4, c2, 1.5);
      g.newPath();
      g.ellipsePath(cx - 4, cy - 4, 8, 8);
      g.strokePath(pen(g, C.text, 1.5));
    } else if (item.kind === "xp") {
      drawRoundBox(g, x + 8, y + 6, w - 16, h - 12, c2, c1, 2);
      drawRoundBox(g, x + 8, y + 6, w - 16, 9, c1, null, 1);
      drawRoundBox(g, x + w - 16, y + 7, 6, 6, [0.88, 0.25, 0.25, 1], null, 1);
    } else if (item.kind === "vox") {
      drawRoundBox(g, x + 8, y + 6, w - 16, h - 12, c2, null, 3);
      drawRoundBox(g, x + 14, cy - 4, w - 28, 9, c1, null, 2);
    } else if (item.kind === "glass") {
      drawRoundBox(g, x + 8, y + 6, w - 16, h - 12, c2, c1, 6);
      g.newPath();
      g.ellipsePath(x + 14, y + 12, 6, 6);
      g.fillPath(brush(g, C.mint));
      drawLine(g, x + 24, y + 15, x + w - 16, y + 15, C.text, 2);
    } else if (item.kind === "burst") {
      g.newPath(); g.ellipsePath(cx - 16, cy - 16, 32, 32); g.strokePath(pen(g, c1, 2));
      g.newPath(); g.ellipsePath(cx - 9, cy - 9, 18, 18); g.fillPath(brush(g, c2));
    } else if (item.kind === "roto") {
      drawRoundBox(g, cx - 10, cy - 12, 20, 24, null, c1, 8);
      drawLine(g, x + 8, cy, cx - 12, cy, c2, 1.5);
      drawLine(g, cx + 12, cy, x + w - 8, cy, c2, 1.5);
    } else if (item.kind === "clones") {
      drawRoundBox(g, cx - 18, cy - 9, 14, 18, null, c2, 4);
      drawRoundBox(g, cx - 7, cy - 11, 14, 20, null, c1, 4);
      drawRoundBox(g, cx + 4, cy - 9, 14, 18, C.card, C.text, 4);
    } else if (item.kind === "freeze") {
      drawRoundBox(g, cx - 14, cy - 11, 28, 22, c2, c1, 4);
      drawLine(g, cx - 4, cy - 5, cx - 4, cy + 5, C.bg, 2.5);
      drawLine(g, cx + 4, cy - 5, cx + 4, cy + 5, C.bg, 2.5);
    } else if (item.kind === "negative") {
      drawRoundBox(g, x + 6, y + 5, (w - 12) * 0.5, h - 10, C.text, null, 2);
      drawRoundBox(g, x + 6 + (w - 12) * 0.5, y + 5, (w - 12) * 0.5, h - 10, c1, null, 2);
    } else if (item.kind === "fisheye") {
      g.newPath(); g.ellipsePath(cx - 17, cy - 15, 34, 30); g.fillPath(brush(g, [0.06, 0.08, 0.14, 1]));
      g.newPath(); g.ellipsePath(cx - 17, cy - 15, 34, 30); g.strokePath(pen(g, c1, 2));
      g.newPath(); g.ellipsePath(cx - 8, cy - 8, 16, 16); g.strokePath(pen(g, c2, 1.5));
    } else if (item.kind === "thermal") {
      drawRoundBox(g, x + 6, y + 6, (w - 14) / 3, h - 12, [0.18, 0.22, 0.78, 1], null, 2);
      drawRoundBox(g, x + 8 + (w - 14) / 3, y + 6, (w - 14) / 3, h - 12, c1, null, 2);
      drawRoundBox(g, x + 10 + ((w - 14) * 2) / 3, y + 6, (w - 14) / 3, h - 12, c2, null, 2);
    } else if (item.kind === "neon") {
      drawRoundBox(g, x + 10, y + 6, w - 20, h - 12, C.bg, c1, 5);
      drawRoundBox(g, x + 14, y + 10, w - 28, h - 20, null, c2, 3);
    } else if (item.kind === "mosaic") {
      var mw = (w - 18) / 3; var mh = (h - 16) / 2;
      for (var mx = 0; mx < 3; mx++) {
        for (var my = 0; my < 2; my++) {
          drawRoundBox(g, x + 7 + mx * (mw + 2), y + 7 + my * (mh + 2), mw, mh, ((mx + my) % 2 === 0) ? c1 : c2, null, 2);
        }
      }
    } else if (item.kind === "cine") {
      drawRoundBox(g, x + 6, y + 6, w - 12, h - 12, c2, c1, 4);
      drawLine(g, x + 10, cy, x + w - 10, cy, c1, 2);
    } else {
      // rig
      drawRoundBox(g, cx - 18, cy - 8, 12, 16, null, c1, 2);
      drawRoundBox(g, cx + 6, cy - 8, 12, 16, null, c2, 2);
      drawLine(g, cx - 6, cy, cx + 6, cy, C.text, 1.5);
    }
  }

  ui.onDraw = function () {
    var s = sz(ui);
    drawRoundBox(this.graphics, 0, 0, s[0], s[1], C.bg, null, 0);
  };

  state.customOverrides = {};

  // Header row
  var head = ui.add("group");
  head.orientation = "row";
  head.alignChildren = ["fill", "center"];
  head.spacing = 4;
  var titleLbl = head.add("statictext", undefined, "Studio Hub (" + ITEMS.length + ")");
  titleLbl.preferredSize = [86, 22];
  var customBtn = head.add("button", undefined, "Customize...", { name: "customize" });
  customBtn.preferredSize = [78, 24];
  var toolsBtn = head.add("button", undefined, "Tools", { name: "studioTools" });
  toolsBtn.preferredSize = [52, 24];
  var loadWasmBtn = head.add("button", undefined, "Load .wasm", { name: "loadWasm" });
  loadWasmBtn.preferredSize = [72, 24];

  var optRow = ui.add("group");
  optRow.orientation = "row";
  optRow.alignChildren = ["left", "center"];
  optRow.spacing = 8;
  var autoSfxChk = optRow.add("checkbox", undefined, "Auto-Drop SFX (-6 dB)");
  autoSfxChk.value = true;
  var sfxGainEdit = optRow.add("edittext", undefined, "-6");
  sfxGainEdit.preferredSize = [34, 20];
  optRow.add("statictext", undefined, "dB");

  // Category & search bar
  var filterRow = ui.add("group");
  filterRow.orientation = "row";
  filterRow.alignChildren = ["fill", "center"];
  filterRow.spacing = 6;
  var catDrop = filterRow.add("dropdownlist", undefined, PANEL_CATEGORIES, { name: "category" });
  catDrop.selection = 0;
  catDrop.preferredSize = [135, 25];
  var searchBox = filterRow.add("edittext", undefined, "", { name: "search" });
  searchBox.preferredSize = [165, 25];
  searchBox.helpTip = "Type any word like camera, shake, text, glow, vox...";

  // Visual card gallery
  var gallery = ui.add("group", undefined, undefined, { name: "gallery" });
  gallery.preferredSize = [340, 320];
  gallery.alignment = ["fill", "fill"];
  gallery.helpTip = "Step 1: Click any card. Step 2: Customize (optional). Step 3: Click Apply!";

  // Scroll + info row
  var navRow = ui.add("group");
  navRow.orientation = "row";
  navRow.alignChildren = ["fill", "center"];
  navRow.spacing = 6;
  var upBtn = navRow.add("button", undefined, "Up", { name: "scrollUp" });
  upBtn.preferredSize = [56, 24];
  var downBtn = navRow.add("button", undefined, "Down", { name: "scrollDown" });
  downBtn.preferredSize = [56, 24];
  var favBtn = navRow.add("button", undefined, "\u2606 Fav", { name: "toggleFav" });
  favBtn.preferredSize = [68, 24];
  var countLbl = navRow.add("statictext", undefined, "");
  countLbl.preferredSize = [110, 22];

  // Selected card detailed guide summary
  var descLbl = ui.add("statictext", undefined, "", { multiline: true });
  descLbl.preferredSize = [340, 68];

  // Try / Keep / Revert / Apply bar (CapCut live preview workflow!)
  var actRow = ui.add("group");
  actRow.orientation = "row";
  actRow.alignChildren = ["fill", "center"];
  actRow.spacing = 6;
  var tryBtn = actRow.add("button", undefined, "Test (Preview)", { name: "tryPreview" });
  tryBtn.preferredSize = [110, 30];
  var keepBtn = actRow.add("button", undefined, "Apply Effect", { name: "applyKeep" });
  keepBtn.preferredSize = [120, 30];
  var revertBtn = actRow.add("button", undefined, "Undo", { name: "revertPreview" });
  revertBtn.preferredSize = [85, 30];

  var statusLbl = ui.add("statictext", undefined, "Step 1: Click your video/card · Step 2: Pick an effect · Step 3: Click Apply Effect!");
  statusLbl.preferredSize = [340, 22];

  function filteredItems() {
    var out = [];
    var q = state.query.toLowerCase();
    for (var i = 0; i < ITEMS.length; i++) {
      var it = ITEMS[i];
      if (state.category === "Favorites") {
        if (!state.favorites[it.id]) continue;
      } else if (state.category !== "All" && it.category !== state.category) {
        continue;
      }
      if (q && it.name.toLowerCase().indexOf(q) < 0 && it.desc.toLowerCase().indexOf(q) < 0) continue;
      out.push(it);
    }
    return out;
  }

  function findSelectedItem(list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === state.selectedId) return list[i];
    }
    return list.length > 0 ? list[0] : null;
  }

  function metrics(listLen) {
    var s = sz(gallery);
    var usableW = Math.max(120, s[0] - 18);
    var cols = Math.max(2, Math.floor(usableW / 145));
    var cw = usableW / cols;
    var rh = 82;
    var visible = Math.max(1, Math.floor(s[1] / rh));
    var rows = Math.ceil(listLen / cols);
    return { w: s[0], h: s[1], usableW: usableW, cols: cols, cw: cw, rh: rh, visible: visible, rows: rows };
  }

  function itemAt(x, y, list) {
    var m = metrics(list.length);
    if (x < 0 || x >= m.usableW || y < 0 || y >= m.visible * m.rh) return -1;
    var col = Math.min(m.cols - 1, Math.floor(x / m.cw));
    var row = state.scrollRow + Math.floor(y / m.rh);
    var idx = row * m.cols + col;
    return idx >= 0 && idx < list.length ? idx : -1;
  }

  function formatItemDetails(it) {
    if (!it) return "No presets match your filter.";
    var g = it.guide || {};
    var roleTag = it.role ? (" [" + it.role + "]") : "";
    var s = it.name + roleTag + " — " + (g.summary || it.desc || "");
    if (g.layersInfo) s += "\nBuilds: " + g.layersInfo;
    if (g.proTip) s += "\nTip: " + g.proTip;
    return s;
  }

  function updateLabels() {
    var list = filteredItems();
    var sel = findSelectedItem(list);
    if (sel) {
      state.selectedId = sel.id;
      descLbl.text = formatItemDetails(sel);
      var fCount = (sel.schema && sel.schema.length) ? sel.schema.length : 0;
      customBtn.text = fCount > 0 ? ("Customize (" + fCount + ")") : "Info & Guide";
      favBtn.text = state.favorites[sel.id] ? "\u2605 Fav" : "\u2606 Fav";
      favBtn.enabled = true;
    } else {
      descLbl.text = state.category === "Favorites"
        ? "No favorites saved yet. Select any preset and click \u2606 Fav to star it."
        : "No presets match your filter.";
      favBtn.text = "\u2606 Fav";
      favBtn.enabled = false;
    }
    countLbl.text = list.length + " presets";
    revertBtn.enabled = state.previewActive;
  }

  gallery.onDraw = function () {
    var g = this.graphics;
    var list = filteredItems();
    var m = metrics(list.length);
    state.scrollRow = Math.max(0, Math.min(state.scrollRow, Math.max(0, m.rows - m.visible)));
    drawRoundBox(g, 0, 0, m.w, m.h, C.well, C.border, 6);

    for (var r = 0; r < m.visible; r++) {
      for (var c = 0; c < m.cols; c++) {
        var idx = (state.scrollRow + r) * m.cols + c;
        if (idx >= list.length) break;
        var it = list[idx];
        var x = c * m.cw + 5;
        var y = r * m.rh + 5;
        var cw = m.cw - 10;
        var ch = m.rh - 8;
        var isSel = it.id === state.selectedId;
        var isHov = it.id === state.hoverId;
        var bg = isSel ? C.cardSel : (isHov ? C.cardHover : C.card);
        var brd = isSel ? C.accent : (isHov ? C.mint : C.border);

        drawRoundBox(g, x, y, cw, ch, bg, brd, 6);
        drawThumbnail(g, it, x + 5, y + 5, cw - 10, ch - 26);
        if (state.favorites && state.favorites[it.id]) {
          drawText(g, "\u2605", x + cw - 16, y + 4, [0.98, 0.75, 0.14, 1], 11);
        }
        drawText(g, trunc(g, it.name, cw - 10, 10), x + 6, y + ch - 18, isSel ? C.accent : C.text, 10);
      }
    }

    if (m.rows > m.visible) {
      var thumbH = Math.max(22, m.h * m.visible / m.rows);
      var thumbY = (m.h - thumbH) * state.scrollRow / (m.rows - m.visible);
      drawRoundBox(g, m.w - 10, 3, 6, m.h - 6, C.bg, null, 3);
      drawRoundBox(g, m.w - 10, thumbY + 2, 6, thumbH - 4, C.accent, null, 3);
    }
  };

  function runAction(isPreview) {
    var list = filteredItems();
    var item = findSelectedItem(list);
    if (!item) return;
    try {
      // If a preview was active, undo it cleanly before applying the new one
      if (state.previewActive) {
        app.run("edit.undo", {});
        state.previewActive = false;
      }
      var label = (isPreview ? "Preview · " : "Studio · ") + item.name;
      app.beginUndoGroup(label);
      _PANEL_VARS = (state.customOverrides && state.customOverrides[item.id]) ? state.customOverrides[item.id] : null;
      var msg;
      try {
        msg = item.apply();
        if (!isPreview && autoSfxChk && autoSfxChk.value) {
          var sfxDb = Number(sfxGainEdit.text);
          if (isNaN(sfxDb)) sfxDb = -6;
          var droppedSfx = maybeDropAutoSfx(activeComp(), item, sfxDb);
          if (droppedSfx && msg) msg += " (+ " + droppedSfx + ")";
        }
      } finally {
        _PANEL_VARS = null;
        app.endUndoGroup();
      }
      if (isPreview) {
        state.previewActive = true;
        state.previewLabel = item.name;
        statusLbl.text = "Previewing '" + item.name + "' — scrub timeline, then Keep or Revert.";
      } else {
        state.previewActive = false;
        statusLbl.text = msg || ("Applied " + item.name + ".");
      }
      updateLabels();
    } catch (err) {
      statusLbl.text = "Error: " + (err && err.message ? err.message : String(err));
    }
  }

  function redrawGallery() {
    if (gallery && typeof gallery.notify === "function") {
      try { gallery.notify("onDraw"); } catch (ignore) {}
    }
  }

  // Event wiring
  catDrop.onChange = function () {
    if (!catDrop.selection) return;
    state.category = catDrop.selection.text;
    state.scrollRow = 0;
    updateLabels();
    redrawGallery();
  };

  searchBox.onChanging = function () {
    state.query = searchBox.text || "";
    state.scrollRow = 0;
    updateLabels();
    redrawGallery();
  };

  upBtn.onClick = function () {
    state.scrollRow = Math.max(0, state.scrollRow - 1);
    redrawGallery();
  };

  downBtn.onClick = function () {
    var list = filteredItems();
    var m = metrics(list.length);
    state.scrollRow = Math.min(Math.max(0, m.rows - m.visible), state.scrollRow + 1);
    redrawGallery();
  };

  favBtn.onClick = function () {
    var list = filteredItems();
    var sel = findSelectedItem(list);
    if (!sel) return;
    if (state.favorites[sel.id]) {
      delete state.favorites[sel.id];
    } else {
      state.favorites[sel.id] = true;
    }
    savePanelFavorites(state.favorites);
    state.scrollRow = 0;
    updateLabels();
    redrawGallery();
  };

  var scrollDrag = false;
  function scrollToClientY(y) {
    var list = filteredItems();
    var m = metrics(list.length);
    if (m.rows <= m.visible) { state.scrollRow = 0; return; }
    var frac = Math.max(0, Math.min(1, y / Math.max(1, m.h)));
    state.scrollRow = Math.round(frac * (m.rows - m.visible));
    redrawGallery();
  }

  gallery.addEventListener("mousedown", function (e) {
    var list = filteredItems();
    var m = metrics(list.length);
    if (e.clientX >= m.usableW) {
      scrollDrag = true;
      scrollToClientY(e.clientY);
    }
  });
  ui.addEventListener("mouseup", function () { scrollDrag = false; });

  gallery.addEventListener("mousemove", function (e) {
    if (scrollDrag) {
      scrollToClientY(e.clientY);
      return;
    }
    var list = filteredItems();
    var idx = itemAt(e.clientX, e.clientY, list);
    var nextHover = idx >= 0 ? list[idx].id : null;
    if (nextHover !== state.hoverId) {
      state.hoverId = nextHover;
      if (idx >= 0) descLbl.text = formatItemDetails(list[idx]);
      redrawGallery();
    }
  });

  gallery.addEventListener("mouseout", function () {
    if (state.hoverId !== null) {
      state.hoverId = null;
      updateLabels();
      redrawGallery();
    }
  });

  gallery.addEventListener("click", function (e) {
    var list = filteredItems();
    var idx = itemAt(e.clientX, e.clientY, list);
    if (idx < 0) return;
    state.selectedId = list[idx].id;
    updateLabels();
    redrawGallery();
    if (e.detail === 2) {
      runAction(false);
    }
  });

  tryBtn.onClick = function () { runAction(true); };

  keepBtn.onClick = function () {
    if (state.previewActive) {
      state.previewActive = false;
      statusLbl.text = "Kept '" + state.previewLabel + "'.";
      updateLabels();
    } else {
      runAction(false);
    }
  };

  revertBtn.onClick = function () {
    if (!state.previewActive) return;
    try {
      app.run("edit.undo", {});
      state.previewActive = false;
      statusLbl.text = "Reverted preview.";
      updateLabels();
    } catch (e) {
      statusLbl.text = "Revert failed: " + e.message;
    }
  };

  loadWasmBtn.onClick = function () {
    var cur = DEFAULT_PLUGINS_HINT;
    try {
      if (app.settings.haveSetting(APP_KEY, "pluginsDir")) {
        cur = app.settings.getSetting(APP_KEY, "pluginsDir");
      }
    } catch (ignore) {}

    var dlg = new Window("dialog", "Load EffectCraft .wasm Plug-ins Folder");
    dlg.orientation = "column";
    dlg.alignChildren = ["fill", "top"];
    dlg.margins = 14;
    dlg.add("statictext", undefined, "Enter path to folder containing .wasm plugins:");
    var pathInp = dlg.add("edittext", undefined, cur);
    pathInp.preferredSize = [360, 26];
    var row = dlg.add("group");
    var okBtn = row.add("button", undefined, "Load Folder");
    var cancelBtn = row.add("button", undefined, "Cancel");
    okBtn.onClick = function () {
      try {
        var folderPath = (pathInp.text || "").replace(/^\s+|\s+$/g, "").replace(/\\/g, "/");
        var res = app.run("effect.plugins.load", { folder: folderPath });
        try { app.settings.saveSetting(APP_KEY, "pluginsDir", folderPath); } catch (ignore) {}
        var n = res && res.loaded ? res.loaded.length : 0;
        statusLbl.text = "Loaded " + n + " WASM plug-in(s) from folder.";
        dlg.close();
      } catch (e) {
        statusLbl.text = "Load error: " + e.message;
        dlg.close();
      }
    };
    cancelBtn.onClick = function () { dlg.close(); };
    dlg.show();
  };

  function openCustomizeDialog(item) {
    if (!item) return;
    var fields = item.schema || [];
    var saved = state.customOverrides[item.id] || {};
    var dlg = new Window("dialog", "Customize · " + item.name);
    dlg.orientation = "column";
    dlg.alignChildren = ["fill", "top"];
    dlg.margins = 12;
    dlg.spacing = 8;

    var g = item.guide || {};
    var guidePanel = dlg.add("panel", undefined, (item.role || item.category) + " · Detailed Guide");
    guidePanel.orientation = "column";
    guidePanel.alignChildren = ["fill", "top"];
    guidePanel.margins = 10;
    var guideText = (g.summary || item.desc || "") +
      (g.layersInfo ? ("\nBuilds: " + g.layersInfo) : "") +
      (g.howToUse ? ("\nHow To Use: " + g.howToUse) : "") +
      (g.proTip ? ("\nPro Tip: " + g.proTip) : "");
    var gLbl = guidePanel.add("statictext", undefined, guideText, { multiline: true });
    gLbl.preferredSize = [fields.length > 7 ? 560 : 420, 88];

    var ctrls = [];
    if (fields.length > 0) {
      var formHost = dlg.add("group");
      formHost.orientation = "row";
      formHost.alignChildren = ["fill", "top"];
      formHost.spacing = 14;
      var twoCol = fields.length > 7;
      var colA = formHost.add("group");
      colA.orientation = "column";
      colA.alignChildren = ["fill", "top"];
      colA.spacing = 5;
      var colB = twoCol ? formHost.add("group") : colA;
      if (twoCol) {
        colB.orientation = "column";
        colB.alignChildren = ["fill", "top"];
        colB.spacing = 5;
      }

      var half = twoCol ? Math.ceil(fields.length / 2) : fields.length;
      for (var fi = 0; fi < fields.length; fi++) {
        (function (f, parentCol) {
          var curVal = (saved[f.key] !== undefined) ? saved[f.key] : f.def;
          var row = parentCol.add("group");
          row.orientation = "row";
          row.alignChildren = ["left", "center"];
          row.spacing = 6;
          if (f.type === "toggle") {
            var chk = row.add("checkbox", undefined, f.label);
            chk.value = !!curVal;
            ctrls.push({ f: f, get: function () { return chk.value; }, set: function (v) { chk.value = !!v; } });
          } else if (f.type === "select") {
            var slbl = row.add("statictext", undefined, f.label + ":");
            slbl.preferredSize = [130, 20];
            var opts = f.options || [];
            var dd = row.add("dropdownlist", undefined, opts);
            dd.preferredSize = [150, 24];
            var selI = 0;
            for (var oi = 0; oi < opts.length; oi++) { if (String(opts[oi]) === String(curVal)) selI = oi; }
            if (opts.length > 0) dd.selection = selI;
            ctrls.push({
              f: f,
              get: function () { return dd.selection ? dd.selection.text : f.def; },
              set: function (v) {
                for (var oi2 = 0; oi2 < opts.length; oi2++) { if (String(opts[oi2]) === String(v)) { dd.selection = oi2; break; } }
              }
            });
          } else if (f.type === "range") {
            var rlbl = row.add("statictext", undefined, f.label + " (" + f.min + ".." + f.max + "):");
            rlbl.preferredSize = [165, 20];
            var red = row.add("edittext", undefined, String(curVal));
            red.preferredSize = [56, 22];
            var sld = row.add("slider", undefined, Number(curVal), Number(f.min), Number(f.max));
            sld.preferredSize = [82, 20];
            sld.onChanging = function () {
              var step = f.step || 1;
              var qv = Math.round(sld.value / step) * step;
              red.text = step < 1 ? String(Math.round(qv * 100) / 100) : String(Math.round(qv));
            };
            ctrls.push({
              f: f,
              get: function () { var n = Number(red.text); return isNaN(n) ? f.def : n; },
              set: function (v) { red.text = String(v); try { sld.value = Number(v); } catch (ignore) {} }
            });
          } else {
            var tlbl = row.add("statictext", undefined, f.label + ":");
            tlbl.preferredSize = [130, 20];
            var ted = row.add("edittext", undefined, String(curVal || ""));
            ted.preferredSize = [165, 22];
            ctrls.push({ f: f, get: function () { return ted.text; }, set: function (v) { ted.text = String(v || ""); } });
          }
        })(fields[fi], fi < half ? colA : colB);
      }
    }

    var nextAction = "";
    function saveFromCtrls() {
      var obj = {};
      for (var ci = 0; ci < ctrls.length; ci++) {
        obj[ctrls[ci].f.key] = ctrls[ci].get();
      }
      state.customOverrides[item.id] = obj;
    }

    var btns = dlg.add("group");
    btns.orientation = "row";
    btns.alignChildren = ["fill", "center"];
    btns.spacing = 6;
    var rstBtn = btns.add("button", undefined, "Reset Defaults");
    var tryDlgBtn = btns.add("button", undefined, "Save & Try");
    var appDlgBtn = btns.add("button", undefined, "Save & Apply");
    var saveOnlyBtn = btns.add("button", undefined, "Save");
    var cancelDlgBtn = btns.add("button", undefined, "Cancel");

    rstBtn.onClick = function () {
      for (var ci = 0; ci < ctrls.length; ci++) ctrls[ci].set(ctrls[ci].f.def);
      delete state.customOverrides[item.id];
    };
    tryDlgBtn.onClick = function () { saveFromCtrls(); nextAction = "try"; dlg.close(); };
    appDlgBtn.onClick = function () { saveFromCtrls(); nextAction = "apply"; dlg.close(); };
    saveOnlyBtn.onClick = function () { saveFromCtrls(); statusLbl.text = "Saved custom settings for '" + item.name + "'."; dlg.close(); };
    cancelDlgBtn.onClick = function () { dlg.close(); };

    dlg.show();
    if (nextAction === "try") runAction(true);
    else if (nextAction === "apply") runAction(false);
  }

  customBtn.onClick = function () {
    var list = filteredItems();
    openCustomizeDialog(findSelectedItem(list));
  };

  toolsBtn.onClick = function () {
    var dlg = new Window("dialog", "EffectCraft Studio Workflows");
    dlg.orientation = "column";
    dlg.alignChildren = ["fill", "top"];
    dlg.margins = 12;
    dlg.spacing = 8;

    function runTool(label, fn) {
      try {
        app.beginUndoGroup("Studio: " + label);
        var out;
        try { out = fn(); } finally { app.endUndoGroup(); }
        statusLbl.text = (out && out.message) ? out.message : String(out || ("Ran " + label));
        dlg.close();
      } catch (e) {
        alert("Studio Tools error: " + (e && e.message ? e.message : String(e)));
      }
    }

    var p1 = dlg.add("panel", undefined, "Performance & Guardrails");
    p1.orientation = "row";
    p1.spacing = 6;
    var bDraft = p1.add("button", undefined, "Toggle Draft Mode");
    var bTidy = p1.add("button", undefined, "Tidy Timeline");
    var bHealth = p1.add("button", undefined, "Fix My Comp (All)");
    bDraft.onClick = function () { runTool("Toggle Draft Mode", function () { return STUDIO_TOOLS.toggleDraftMode(); }); };
    bTidy.onClick = function () { runTool("Tidy Timeline", function () { return STUDIO_TOOLS.tidyTimeline(true); }); };
    bHealth.onClick = function () { runTool("Fix Comp Health", function () { return STUDIO_TOOLS.fixHealth([]); }); };

    var p2 = dlg.add("panel", undefined, "Safe Zones & Aspect Ratio");
    p2.orientation = "row";
    p2.spacing = 5;
    var szList = ["Reels / Shorts (9:16)", "TikTok (9:16)", "YouTube Title Safe (16:9)", "Square Post (1:1)", "Off"];
    var szDrop = p2.add("dropdownlist", undefined, szList);
    szDrop.selection = 0;
    var bSz = p2.add("button", undefined, "Safe Zone");
    bSz.onClick = function () { runTool("Safe Zones", function () { return STUDIO_TOOLS.toggleSafeZones(szDrop.selection ? szDrop.selection.text : "Off"); }); };
    var aspList = ["9:16", "16:9", "1:1", "4:5"];
    var aspDrop = p2.add("dropdownlist", undefined, aspList);
    aspDrop.selection = 0;
    var bAsp = p2.add("button", undefined, "Convert Aspect");
    bAsp.onClick = function () { runTool("Convert Aspect", function () { return STUDIO_TOOLS.convertAspect(aspDrop.selection ? aspDrop.selection.text : "9:16"); }); };

    var p3 = dlg.add("panel", undefined, "Timing, Motion Feel & Retime");
    p3.orientation = "row";
    p3.spacing = 5;
    var feelList = ["apple_smooth", "snappy_whip", "heavy_slam", "rubber_bounce", "smooth_glide"];
    var feelDrop = p3.add("dropdownlist", undefined, feelList);
    feelDrop.selection = 0;
    var bFeel = p3.add("button", undefined, "Apply Feel");
    var bSnap = p3.add("button", undefined, "Snap Cuts to Beats");
    var bRet = p3.add("button", undefined, "Retime 3.0s");
    bFeel.onClick = function () { runTool("Motion Feel", function () { return STUDIO_TOOLS.applyFeel(feelDrop.selection ? feelDrop.selection.text : "apple_smooth"); }); };
    bSnap.onClick = function () { runTool("Snap Cuts to Beats", function () { return STUDIO_TOOLS.snapToBeats("align"); }); };
    bRet.onClick = function () { runTool("Retime Template", function () { return STUDIO_TOOLS.retimeTemplate(3.0); }); };

    var p4 = dlg.add("panel", undefined, "Start Interactive 10s Sandbox");
    p4.orientation = "row";
    p4.spacing = 6;
    var sb1 = p4.add("button", undefined, "Documentary (16:9)");
    var sb2 = p4.add("button", undefined, "Viral Reel (9:16)");
    var sb3 = p4.add("button", undefined, "Car Velocity (9:16)");
    sb1.onClick = function () { runTool("Sandbox Doc", function () { return STUDIO_TOOLS.buildSandbox("doc_opener"); }); };
    sb2.onClick = function () { runTool("Sandbox Reel", function () { return STUDIO_TOOLS.buildSandbox("viral_reel"); }); };
    sb3.onClick = function () { runTool("Sandbox Car", function () { return STUDIO_TOOLS.buildSandbox("velocity_car"); }); };

    var closeBtn = dlg.add("button", undefined, "Close");
    closeBtn.onClick = function () { dlg.close(); };
    dlg.show();
  };

  ui.onResizing = ui.onResize = function () {
    var s = sz(ui);
    var w = Math.max(260, s[0] - 20);
    var h = Math.max(170, s[1] - 220);
    gallery.preferredSize = [w, h];
    descLbl.preferredSize = [w, 68];
    statusLbl.preferredSize = [w, 22];
    this.layout.layout(true);
    this.layout.resize();
  };

  tryAutoLoadPlugins();
  updateLabels();
  if (ui instanceof Window) ui.show();
  else ui.layout.layout(true);
})(this);
