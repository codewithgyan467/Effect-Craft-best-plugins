import path from "node:path";
import { ROOT, sendJson } from "../../gateway/control-queue.mjs";

const DIST_ABI2_UNIX = path.join(ROOT, "dist", "Plug-ins-ABI2").replace(/\\/g, "/");

function loadAbi2Snippet(pluginId) {
  return `
    var abi2Map = {};
    try {
      var listRes = app.run("effect.plugins.list", {});
      var pls = (listRes && listRes.plugins) ? listRes.plugins : [];
      for (var pi = 0; pi < pls.length; pi++) {
        if (pls[pi] && pls[pi].id) abi2Map[String(pls[pi].id)] = pls[pi];
      }
    } catch (ignore) {}
    if (!abi2Map[${JSON.stringify(pluginId)}]) {
      try { app.run("effect.plugins.load", { folder: ${JSON.stringify(DIST_ABI2_UNIX)} }); } catch (ignore) {}
    }
  `;
}

export async function buildPresetJsx(presetId) {
  if (presetId === "vfx_optical_motion_blur") {
    return `
      var c = activeComp();
      var l = targetFootageOrAdjustment(c, "Optical Motion Blur");
      ${loadAbi2Snippet("ecfx.optical-motion-blur")}
      var fx = l.effect.addProperty("ecfx.optical-motion-blur");
      safeSetValue(c, fx.property(1), vNum("shutterAngle", 180, 0, 360));
      safeSetValue(c, fx.property(2), vNum("flowSens", 100, 10, 300));
      safeSetValue(c, fx.property(3), vNum("maxBlurPx", 28, 1, 80));
      safeSetValue(c, fx.property(4), vNum("edgePreserve", 65, 0, 100));
      safeSetValue(c, fx.property(5), vNum("samples", 10, 4, 24));
      safeSetValue(c, fx.property(6), vNum("mix", 100, 0, 100));
      return "Applied ABI-2 Optical-Flow Motion Blur (RSMB) to " + l.name;
    `;
  }
  if (presetId === "cine_temporal_denoise") {
    return `
      var c = activeComp();
      var l = targetFootageOrAdjustment(c, "Temporal Denoise");
      ${loadAbi2Snippet("ecfx.temporal-denoise")}
      var fx = l.effect.addProperty("ecfx.temporal-denoise");
      safeSetValue(c, fx.property(1), vNum("denoiseStrength", 58, 0, 100));
      safeSetValue(c, fx.property(2), vNum("motionThreshold", 24, 1, 100));
      safeSetValue(c, fx.property(3), vNum("edgeDetailPreserve", 72, 0, 100));
      safeSetValue(c, fx.property(4), vNum("deflickerAmount", 40, 0, 100));
      safeSetValue(c, fx.property(5), vNum("chromaDenoise", 75, 0, 100));
      safeSetValue(c, fx.property(6), vNum("mix", 100, 0, 100));
      return "Applied ABI-2 Temporal Motion Denoise & Deflicker to " + l.name;
    `;
  }
  if (presetId === "vfx_true_datamosh") {
    return `
      var c = activeComp();
      var l = targetFootageOrAdjustment(c, "True Datamosh");
      ${loadAbi2Snippet("ecfx.true-datamosh")}
      var fx = l.effect.addProperty("ecfx.true-datamosh");
      safeSetValue(c, fx.property(1), vNum("moshIntensity", 76, 0, 100));
      safeSetValue(c, fx.property(2), vNum("blockSize", 16, 4, 64));
      safeSetValue(c, fx.property(3), vNum("vectorScale", 145, 10, 400));
      safeSetValue(c, fx.property(4), vNum("freezeHold", 62, 0, 100));
      safeSetValue(c, fx.property(5), vNum("chromaDrift", 48, 0, 100));
      safeSetValue(c, fx.property(6), vNum("mix", 100, 0, 100));
      return "Applied ABI-2 True Motion-Vector Datamosh to " + l.name;
    `;
  }
  if (presetId === "vfx_echo_trails") {
    return `
      var c = activeComp();
      var l = targetFootageOrAdjustment(c, "Velocity Echo Trails");
      ${loadAbi2Snippet("ecfx.echo-trails")}
      var fx = l.effect.addProperty("ecfx.echo-trails");
      var bmName = vStr("blendMode", "Screen");
      var bmIdx = bmName === "Additive" ? 1 : (bmName === "Normal" ? 2 : 0);
      safeSetValue(c, fx.property(1), vNum("trailDecay", 68, 5, 95));
      safeSetValue(c, fx.property(2), vNum("velThresh", 16, 1, 100));
      safeSetValue(c, fx.property(3), vCol("tintStart", "#38BDF8"));
      safeSetValue(c, fx.property(4), vCol("tintEnd", "#EC4899"));
      safeSetValue(c, fx.property(5), bmIdx);
      safeSetValue(c, fx.property(6), vNum("mix", 100, 0, 100));
      return "Applied ABI-2 Velocity-Gated Echo Trails to " + l.name;
    `;
  }
  return null;
}

export async function handleRequest(req, res, subPath) {
  if (req.method === "GET" && subPath === "/manifest") {
    sendJson(res, 200, { ok: true, plugInsDir: DIST_ABI2_UNIX });
    return true;
  }
  return false;
}
