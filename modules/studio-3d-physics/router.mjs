import fs from "node:fs";
import path from "node:path";
import {
  ROOT,
  TEMP_JOBS_DIR,
  execControl,
  buildToolJsx,
  invalidateStatusCache,
  readJsonBody,
  sendJson
} from "../../gateway/control-queue.mjs";

const THREE_ROOT = path.resolve(ROOT, "node_modules", "three");
const MATTER_FILE = path.resolve(ROOT, "node_modules", "matter-js", "build", "matter.min.js");

const VENDOR_MIME = {
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8"
};

function sanitizeLayerNameForEs3(str) {
  return String(str || "").replace(/[^\w .-]/g, "_").slice(0, 60);
}

export async function handleRequest(req, res, subPath, fullUrl) {
  // Lazy-served vendor assets for Three.js & Matter.js
  if (req.method === "GET" && subPath.startsWith("/vendor/")) {
    const rel = subPath.slice("/vendor/".length);
    if (rel === "matter.min.js") {
      if (!fs.existsSync(MATTER_FILE)) return sendJson(res, 404, { ok: false, error: "matter.min.js not installed." });
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=3600" });
      fs.createReadStream(MATTER_FILE).pipe(res);
      return true;
    }
    if (rel.startsWith("three/")) {
      const target = path.resolve(THREE_ROOT, rel.slice("three/".length));
      if (!target.startsWith(THREE_ROOT + path.sep) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        return sendJson(res, 404, { ok: false, error: "Three.js asset not found." });
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { "Content-Type": VENDOR_MIME[ext] || "application/javascript; charset=utf-8" });
      fs.createReadStream(target).pipe(res);
      return true;
    }
    return false;
  }

  // Sub-Tab A: Read active 3D camera transform
  if (req.method === "GET" && subPath === "/stage/camera") {
    const jsx = buildToolJsx(
      "3D Stage: Inspect Camera",
      `
      var c = activeComp();
      var cam = null;
      for (var i = 1; i <= c.numLayers; i++) {
        if (c.layer(i).matchName === "ADBE Camera Layer" || String(c.layer(i).name).toLowerCase().indexOf("camera") >= 0) {
          cam = c.layer(i);
          break;
        }
      }
      var pos = [c.width * 0.5, c.height * 0.5, -1400];
      var poi = [c.width * 0.5, c.height * 0.5, 0];
      var zoom = c.width * 0.9;
      if (cam) {
        try { pos = cam.transform.position.value; } catch (e) {}
        try { if (cam.transform.pointOfInterest) poi = cam.transform.pointOfInterest.value; } catch (e) {}
        try {
          var opt = cam.property("ADBE Camera Options Group");
          if (opt && opt.property("ADBE Camera Zoom")) zoom = Number(opt.property("ADBE Camera Zoom").value) || zoom;
        } catch (e) {}
      }
      var fovDeg = Math.round((2 * Math.atan((c.height * 0.5) / Math.max(100, zoom)) * 180 / Math.PI) * 10) / 10;
      JSON.stringify({ width: c.width, height: c.height, frameRate: c.frameRate, position: pos, target: poi, fov: fovDeg, cameraName: cam ? cam.name : null });
      `
    );
    try {
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "StageReadCamera" } });
      if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error });
      return sendJson(res, 200, { ok: true, camera: JSON.parse(r?.result || "{}") });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // Sub-Tab A: Push Three.js camera transform to EffectCraft
  if (req.method === "POST" && subPath === "/stage/camera") {
    const body = await readJsonBody(req);
    const pos = Array.isArray(body.position) && body.position.length === 3 ? body.position.map(Number) : [0, 0, 5];
    const tgt = Array.isArray(body.target) && body.target.length === 3 ? body.target.map(Number) : [0, 0, 0];
    const fov = Math.max(15, Math.min(110, Number(body.fov) || 45));

    const jsx = buildToolJsx(
      "3D Stage: Sync Camera",
      `
      var c = activeComp();
      var cam = null;
      for (var i = 1; i <= c.numLayers; i++) {
        if (c.layer(i).matchName === "ADBE Camera Layer" || String(c.layer(i).name).indexOf("Studio 3D Camera") === 0) {
          cam = c.layer(i);
          break;
        }
      }
      if (!cam) {
        cam = c.layers.addCamera("Studio 3D Camera", [c.width * 0.5, c.height * 0.5]);
      }
      var scalePx = Math.max(180, c.width * 0.22);
      var ecPos = [c.width * 0.5 + (${pos[0]}) * scalePx, c.height * 0.5 - (${pos[1]}) * scalePx, -(${pos[2]}) * scalePx];
      var ecPoi = [c.width * 0.5 + (${tgt[0]}) * scalePx, c.height * 0.5 - (${tgt[1]}) * scalePx, -(${tgt[2]}) * scalePx];
      safeSetValue(c, cam.transform.position, ecPos);
      try { if (cam.transform.pointOfInterest) safeSetValue(c, cam.transform.pointOfInterest, ecPoi); } catch (e) {}
      try {
        var opt = cam.property("ADBE Camera Options Group");
        if (opt && opt.property("ADBE Camera Zoom")) {
          var zoomPx = (c.height * 0.5) / Math.tan((${fov} * Math.PI / 180) * 0.5);
          safeSetValue(c, opt.property("ADBE Camera Zoom"), zoomPx);
        }
      } catch (e) {}
      "Synced 3D Camera transform to " + cam.name;
      `
    );
    try {
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "StagePushCamera" } });
      if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error });
      invalidateStatusCache();
      return sendJson(res, 200, { ok: true, message: r?.result || "Synced 3D Camera." });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // Sub-Tab A: Write rendered RGBA pass + optional Z-Depth pass to temp/jobs/<id>/ & import into comp
  if (req.method === "POST" && subPath === "/stage/export-import") {
    const body = await readJsonBody(req, 35 * 1024 * 1024);
    const beautyFrames = Array.isArray(body.beautyFrames) ? body.beautyFrames : [];
    const depthFrames = Array.isArray(body.depthFrames) ? body.depthFrames : [];
    if (beautyFrames.length === 0) {
      return sendJson(res, 400, { ok: false, error: "No rendered frame data received." });
    }

    const jobId = `stage3d_${Date.now().toString(36)}`;
    const outDir = path.join(TEMP_JOBS_DIR, jobId);
    fs.mkdirSync(outDir, { recursive: true });

    const savedBeauty = [];
    for (let i = 0; i < beautyFrames.length; i++) {
      const b64 = String(beautyFrames[i] || "").replace(/^data:[^;]+;base64,/, "");
      if (!b64) continue;
      const fp = path.join(outDir, `beauty_${String(i).padStart(4, "0")}.png`);
      fs.writeFileSync(fp, Buffer.from(b64, "base64"));
      savedBeauty.push(fp.replace(/\\/g, "/"));
    }

    const savedDepth = [];
    for (let i = 0; i < depthFrames.length; i++) {
      const b64 = String(depthFrames[i] || "").replace(/^data:[^;]+;base64,/, "");
      if (!b64) continue;
      const fp = path.join(outDir, `zdepth_${String(i).padStart(4, "0")}.png`);
      fs.writeFileSync(fp, Buffer.from(b64, "base64"));
      savedDepth.push(fp.replace(/\\/g, "/"));
    }

    if (body.saveOnly) {
      return sendJson(res, 200, {
        ok: true,
        jobId,
        beautyFiles: savedBeauty,
        depthFiles: savedDepth,
        message: `Rendered ${savedBeauty.length} beauty frame(s) + ${savedDepth.length} Z-depth frame(s) to temp/jobs/${jobId}/`
      });
    }

    const firstBeauty = savedBeauty[0];
    const firstDepth = savedDepth[0] || "";
    const isSeq = savedBeauty.length > 1;
    const jsx = buildToolJsx(
      "3D Stage: Import Render & Z-Depth",
      `
      var c = activeComp();
      var bLayer = importMediaToComp(c, ${JSON.stringify(firstBeauty)}, ${isSeq ? "true" : "false"});
      if (!bLayer) throw new Error("Failed importing 3D Stage render.");
      fitCover(c, bLayer, 0);
      bLayer.name = "3D Stage Render";
      var msg = "Imported 3D Stage RGBA pass";
      var hasDepth = ${JSON.stringify(Boolean(firstDepth))};
      if (hasDepth) {
        var dLayer = importMediaToComp(c, ${JSON.stringify(firstDepth)}, ${savedDepth.length > 1 ? "true" : "false"});
        if (dLayer) {
          fitCover(c, dLayer, 0);
          dLayer.name = "3D Stage Z-Depth Pass";
          try { dLayer.enabled = false; } catch (ignore) {}
          msg += " + Z-Depth pass";
        }
      }
      msg + " into " + c.name;
      `
    );

    try {
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "StageImportRender" } }, 30000);
      if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error });
      invalidateStatusCache();
      return sendJson(res, 200, {
        ok: true,
        jobId,
        beautyFiles: savedBeauty,
        depthFiles: savedDepth,
        message: r?.result || "Imported 3D Stage render into EffectCraft."
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // Sub-Tab B: Inspect comp layer bounding boxes for Physics Sandbox
  if (req.method === "GET" && subPath === "/physics/layers") {
    const jsx = buildToolJsx(
      "Physics: Inspect Layers",
      `
      var c = activeComp();
      var targets = (c.selectedLayers && c.selectedLayers.length > 0) ? c.selectedLayers : [];
      if (targets.length === 0) {
        for (var i = 1; i <= Math.min(8, c.numLayers); i++) {
          var cand = c.layer(i);
          if (!(cand instanceof CameraLayer) && !cand.adjustmentLayer) targets.push(cand);
        }
      }
      var list = [];
      for (var k = 0; k < targets.length; k++) {
        var l = targets[k];
        var p = [c.width * 0.5, c.height * 0.5];
        var rDeg = 0;
        var bw = 180;
        var bh = 120;
        try { p = l.transform.position.value; } catch (e) {}
        try { rDeg = Number(l.transform.rotation.value) || 0; } catch (e) {}
        try {
          if (typeof l.sourceRectAtTime === "function") {
            var rect = l.sourceRectAtTime(c.time, false);
            var sx = (l.transform.scale.value[0] || 100) / 100.0;
            var sy = (l.transform.scale.value[1] || 100) / 100.0;
            bw = Math.max(30, Math.abs(rect.width * sx));
            bh = Math.max(30, Math.abs(rect.height * sy));
          } else if (l.width && l.height) {
            bw = Math.max(30, l.width * 0.3);
            bh = Math.max(30, l.height * 0.3);
          }
        } catch (e) {}
        list.push({ index: l.index, id: l.id, name: l.name, x: p[0], y: p[1], width: Math.min(c.width * 0.85, bw), height: Math.min(c.height * 0.85, bh), rotation: rDeg });
      }
      JSON.stringify({ comp: { name: c.name, width: c.width, height: c.height, frameRate: c.frameRate || 30, time: c.time || 0 }, bodies: list });
      `
    );
    try {
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "PhysicsInspectLayers" } });
      if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error });
      return sendJson(res, 200, { ok: true, ...JSON.parse(r?.result || "{}") });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // Sub-Tab B: Bake Matter.js Position & Rotation keyframes in ONE atomic undo group
  if (req.method === "POST" && subPath === "/physics/bake") {
    const body = await readJsonBody(req, 12 * 1024 * 1024);
    const tracks = Array.isArray(body.tracks) ? body.tracks : [];
    if (tracks.length === 0) {
      return sendJson(res, 400, { ok: false, error: "No physics keyframe tracks to bake." });
    }

    const jsx = buildToolJsx(
      "Physics Baker: Bake 2D Keyframes",
      `
      var c = activeComp();
      var baseT = Number(c.time) || 0;
      var tracks = ${JSON.stringify(tracks)};
      var bakedCount = 0;
      var spawnedSolids = 0;
      for (var i = 0; i < tracks.length; i++) {
        var tr = tracks[i];
        var layer = null;
        if (tr.layerIndex && tr.layerIndex >= 1 && tr.layerIndex <= c.numLayers) {
          layer = c.layer(tr.layerIndex);
        }
        if (!layer && tr.name) {
          try { layer = c.layer(String(tr.name)); } catch (e) {}
        }
        if (!layer) {
          layer = c.layers.addSolid([0.22, 0.74, 0.97], String(tr.name || ("Physics Body " + (i + 1))), Math.max(40, Math.round(tr.width || 120)), Math.max(40, Math.round(tr.height || 80)), 1.0, Math.max(4.0, c.duration - baseT));
          spawnedSolids++;
        }
        var frames = tr.frames || [];
        if (frames.length === 0) continue;
        var posProp = layer.transform.position;
        var rotProp = layer.transform.rotation;
        for (var f = 0; f < frames.length; f++) {
          var kt = baseT + Number(frames[f].t || 0);
          try { posProp.setValueAtTime(kt, [Number(frames[f].x), Number(frames[f].y)]); } catch (e1) {}
          try { rotProp.setValueAtTime(kt, Number(frames[f].deg)); } catch (e2) {}
        }
        bakedCount++;
      }
      "Baked 2D physics keyframes onto " + bakedCount + " layer(s)" + (spawnedSolids > 0 ? (" (spawned " + spawnedSolids + " physics block layer(s))") : "") + ".";
      `
    );

    try {
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "PhysicsBakeKeyframes" } }, 35000);
      if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error });
      invalidateStatusCache();
      return sendJson(res, 200, { ok: true, message: r?.result || "Baked physics keyframes." });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // Sub-Tab C: List active comp layers & auto-suggest modular 2D sprite roles
  if (req.method === "GET" && subPath === "/character/layers") {
    const jsx = buildToolJsx(
      "Character Rig: Inspect Layers",
      `
      var c = activeComp();
      var names = [];
      for (var i = 1; i <= c.numLayers; i++) {
        names.push({ index: i, name: c.layer(i).name });
      }
      JSON.stringify({ compName: c.name, layers: names });
      `
    );
    try {
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "CharInspectLayers" } });
      if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error });
      return sendJson(res, 200, { ok: true, ...JSON.parse(r?.result || "{}") });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // Sub-Tab C: Modular 2D Character Auto-Rigger (strict ES3 JSX inside one undo group)
  if (req.method === "POST" && subPath === "/character/rig") {
    const body = await readJsonBody(req);
    const roles = body.roles || {};
    const cleanupMatte = Boolean(body.cleanupMatte);
    const snapAnchors = body.snapAnchors !== false;
    const hairSpring = body.hairSpring !== false;
    const hairDamping = Math.max(10, Math.min(95, Number(body.hairDamping ?? 68)));
    const autoBlink = body.autoBlink !== false;
    const blinkIntervalSec = Math.max(0.8, Math.min(10, Number(body.blinkIntervalSec ?? 3.2)));
    const addTurn360 = body.addTurn360 !== false;
    const turnAngleDeg = Math.max(0, Math.min(360, Number(body.turnAngleDeg ?? 0)));
    const enableLipSync = Boolean(body.enableLipSync);
    const createStarterRigIfMissing = body.createStarterRigIfMissing !== false;

    const cleanRoles = {
      baseBody: sanitizeLayerNameForEs3(roles.baseBody || ""),
      head: sanitizeLayerNameForEs3(roles.head || ""),
      hair: sanitizeLayerNameForEs3(roles.hair || ""),
      eyes: sanitizeLayerNameForEs3(roles.eyes || ""),
      mouth: sanitizeLayerNameForEs3(roles.mouth || ""),
      arms: sanitizeLayerNameForEs3(roles.arms || "")
    };

    const jsx = buildToolJsx(
      "Character Rig: Auto-Rig 2D Sprite",
      `
      var c = activeComp();
      function findByName(name) {
        if (!name || name === "None") return null;
        try { return c.layer(name); } catch (e) {}
        return null;
      }
      function setSliderVal(ctrlLayer, sliderName, val) {
        var sl = ctrlLayer.effect.addProperty("ADBE Slider Control");
        sl.name = sliderName;
        safeSetValue(c, sl.property(1), val);
        return sl;
      }

      var master = c.layers.addNull();
      master.name = "Character Master Null";
      safeSetValue(c, master.transform.position, [c.width * 0.5, c.height * 0.62]);

      var headCtrl = c.layers.addNull();
      headCtrl.name = "Head Controller Null";
      safeSetValue(c, headCtrl.transform.position, [c.width * 0.5, c.height * 0.42]);
      headCtrl.parent = master;

      setSliderVal(master, "Turn Angle (0-360)", ${turnAngleDeg});
      setSliderVal(master, "Hair Spring Damp", ${hairDamping});
      setSliderVal(master, "Blink Interval (sec)", ${blinkIntervalSec});

      var lBody = findByName(${JSON.stringify(cleanRoles.baseBody)});
      var lHead = findByName(${JSON.stringify(cleanRoles.head)});
      var lHair = findByName(${JSON.stringify(cleanRoles.hair)});
      var lEyes = findByName(${JSON.stringify(cleanRoles.eyes)});
      var lMouth = findByName(${JSON.stringify(cleanRoles.mouth)});
      var lArms = findByName(${JSON.stringify(cleanRoles.arms)});

      if (!lBody && !lHead && ${createStarterRigIfMissing ? "true" : "false"}) {
        var cx = c.width * 0.5;
        lBody = c.layers.addSolid([0.15, 0.22, 0.36], "Char_Base_Body", 220, 280, 1.0, c.duration);
        safeSetValue(c, lBody.transform.position, [cx, c.height * 0.65]);
        lHead = c.layers.addSolid([0.96, 0.80, 0.69], "Char_Head", 170, 175, 1.0, c.duration);
        safeSetValue(c, lHead.transform.position, [cx, c.height * 0.40]);
        lHair = c.layers.addSolid([0.12, 0.14, 0.24], "Char_Hair", 190, 95, 1.0, c.duration);
        safeSetValue(c, lHair.transform.position, [cx, c.height * 0.33]);
        lEyes = c.layers.addSolid([0.09, 0.10, 0.14], "Char_Eyes", 110, 26, 1.0, c.duration);
        safeSetValue(c, lEyes.transform.position, [cx, c.height * 0.39]);
        lMouth = c.layers.addSolid([0.85, 0.28, 0.36], "Char_Mouth", 54, 18, 1.0, c.duration);
        safeSetValue(c, lMouth.transform.position, [cx, c.height * 0.45]);
      }

      if (lBody) lBody.parent = master;
      if (lArms) lArms.parent = master;
      if (lHead) lHead.parent = headCtrl;
      if (lHair) lHair.parent = lHead || headCtrl;
      if (lEyes) lEyes.parent = lHead || headCtrl;
      if (lMouth) lMouth.parent = lHead || headCtrl;

      var allParts = [lBody, lHead, lHair, lEyes, lMouth, lArms];
      if (${cleanupMatte ? "true" : "false"}) {
        try {
          tryAutoLoadPlugins();
          for (var pIdx = 0; pIdx < allParts.length; pIdx++) {
            var part = allParts[pIdx];
            if (!part) continue;
            if (hasPluginLoaded("ecfx.spill-lightwrap")) part.effect.addProperty("ecfx.spill-lightwrap");
            if (hasPluginLoaded("ecfx.matte-defringe")) part.effect.addProperty("ecfx.matte-defringe");
          }
        } catch (ignore) {}
      }

      if (${snapAnchors ? "true" : "false"}) {
        try {
          if (lHead && typeof lHead.sourceRectAtTime === "function") {
            var rH = lHead.sourceRectAtTime(c.time, false);
            safeSetValue(c, lHead.transform.anchorPoint, [rH.left + rH.width * 0.5, rH.top + rH.height * 0.88]);
          }
          if (lHair && typeof lHair.sourceRectAtTime === "function") {
            var rHr = lHair.sourceRectAtTime(c.time, false);
            safeSetValue(c, lHair.transform.anchorPoint, [rHr.left + rHr.width * 0.5, rHr.top + rHr.height * 0.14]);
          }
        } catch (ignore) {}
      }

      if (${hairSpring ? "true" : "false"} && lHair && lHair.transform.rotation && lHair.transform.rotation.canSetExpression) {
        lHair.transform.rotation.expression = "var m=thisComp.layer('Character Master Null'); var h=thisComp.layer('Head Controller Null'); var d=Math.max(10, m.effect('Hair Spring Damp')(1))/100.0; var v=h.transform.position.velocityAtTime(time)[0]; value - Math.sin(time*9.0)*(v*0.015)*Math.exp(-d*1.4);";
      }

      if (${autoBlink ? "true" : "false"} && lEyes && lEyes.transform.scale && lEyes.transform.scale.canSetExpression) {
        lEyes.transform.scale.expression = "var m=thisComp.layer('Character Master Null'); var iv=Math.max(0.8, m.effect('Blink Interval (sec)')(1)); var ph=time%iv; var sy=(ph<0.14)?(12 + 88*Math.abs(ph-0.07)/0.07):100; [value[0], value[1]*sy/100];";
      }

      if (${addTurn360 ? "true" : "false"}) {
        var featureTargets = [lEyes, lMouth, lHair];
        var shifts = [26, 22, -10];
        for (var fi = 0; fi < featureTargets.length; fi++) {
          var fl = featureTargets[fi];
          if (!fl) continue;
          try {
            if (fl.transform.position && fl.transform.position.canSetExpression) {
              fl.transform.position.expression = "var a=thisComp.layer('Character Master Null').effect('Turn Angle (0-360)')(1)*Math.PI/180; [value[0]+Math.sin(a)*" + shifts[fi] + ", value[1]];";
            }
          } catch (ignore) {}
        }
        if (lEyes && lEyes.transform.opacity && lEyes.transform.opacity.canSetExpression) {
          lEyes.transform.opacity.expression = "var a=Math.cos(thisComp.layer('Character Master Null').effect('Turn Angle (0-360)')(1)*Math.PI/180); a>-0.15 ? value : 0;";
        }
        if (lMouth && lMouth.transform.opacity && lMouth.transform.opacity.canSetExpression) {
          lMouth.transform.opacity.expression = "var a=Math.cos(thisComp.layer('Character Master Null').effect('Turn Angle (0-360)')(1)*Math.PI/180); a>-0.15 ? value : 0;";
        }
      }

      if (${enableLipSync ? "true" : "false"} && lMouth && lMouth.transform.scale && lMouth.transform.scale.canSetExpression) {
        lMouth.transform.scale.expression = "var amp=0; try{ amp=thisComp.layer('Audio Amplitude').effect('Both Channels')(1); }catch(e){ amp=5+Math.abs(Math.sin(time*14))*18; } var sy=Math.min(185, 65+amp*3.2); [value[0], value[1]*sy/100];";
      }

      "Built Modular 2D Character Rig (Character Master Null + 360 Turn + Hair Spring + Auto-Blink" + (${enableLipSync ? "true" : "false"} ? " + Lip-Sync" : "") + ").";
      `
    );

    try {
      const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "CharacterAutoRig" } }, 30000);
      if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error });
      invalidateStatusCache();
      return sendJson(res, 200, { ok: true, message: r?.result || "Built Modular Character Rig." });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  return false;
}
