/**
 * Deterministic, zero-GPU RGB color fingerprinting and motion heuristics.
 * Operates on raw interleaved RGB24 pixel buffers sampled from extracted frames.
 */

function toHex(r, g, b) {
  const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${clampByte(r)}${clampByte(g)}${clampByte(b)}`.toUpperCase();
}

function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function saturation(r, g, b) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}

function avgVec(list, fallback) {
  if (!list.length) return fallback;
  let r = 0, g = 0, b = 0;
  for (const p of list) {
    r += p[0]; g += p[1]; b += p[2];
  }
  return [Math.round(r / list.length), Math.round(g / list.length), Math.round(b / list.length)];
}

export function matchCinematographyGrade({ shadowsRgb, highlightsRgb, contrast, saturation: sat }) {
  const sCool = shadowsRgb[2] - shadowsRgb[0];
  const hWarm = highlightsRgb[0] - highlightsRgb[2];
  const avgLuma = (luma(...shadowsRgb) + luma(...highlightsRgb)) * 0.5;

  if (sat < 0.12) {
    return { matchedGradePresetId: "cine_noir", lutSuggestion: "Noir_HighContrast_BW.cube" };
  }
  if (sCool > 18 && hWarm > 18) {
    return { matchedGradePresetId: "cine_teal_orange", lutSuggestion: "Teal_Orange_Blockbuster.cube" };
  }
  if (avgLuma < 86 && shadowsRgb[2] > shadowsRgb[0] + 10) {
    return { matchedGradePresetId: "cine_cinestill_800t_night", lutSuggestion: "CineStill_800T_Tungsten.cube" };
  }
  if (avgLuma < 92 && sat > 0.42 && highlightsRgb[2] > highlightsRgb[1]) {
    return { matchedGradePresetId: "cine_cyberpunk_rain", lutSuggestion: "Neon_Cyber_Night.cube" };
  }
  if (hWarm > 16 && sat < 0.42 && avgLuma > 130) {
    return { matchedGradePresetId: "cine_portra_400_editorial", lutSuggestion: "Portra_400_Warm.cube" };
  }
  if (avgLuma > 152 && sat < 0.35) {
    return { matchedGradePresetId: "cine_dreamy_pastel", lutSuggestion: "Pastel_Editorial.cube" };
  }
  if (contrast > 1.35 && sat < 0.36) {
    return { matchedGradePresetId: "cine_imax_65mm_nolan", lutSuggestion: "IMAX_65mm_Daylight.cube" };
  }
  if (contrast > 1.05 && sat >= 0.25) {
    return { matchedGradePresetId: "cine_kodak_2383", lutSuggestion: "Kodak_2383_Print.cube" };
  }
  return { matchedGradePresetId: "cine_color_wheels_master", lutSuggestion: "Rec709_Neutral_Balanced.cube" };
}

export function fingerprintRgbFrames(rgbBuffers) {
  const shadows = [];
  const midtones = [];
  const highlights = [];
  const vivid = [];
  const lumas = [];
  const sats = [];

  for (const buf of rgbBuffers || []) {
    if (!buf || buf.length < 3) continue;
    const step = Math.max(1, Math.floor((buf.length / 3) / 1500)) * 3;
    for (let i = 0; i + 2 < buf.length; i += step) {
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      const y = luma(r, g, b);
      const s = saturation(r, g, b);
      lumas.push(y);
      sats.push(s);
      if (y < 76) shadows.push([r, g, b]);
      else if (y > 180) highlights.push([r, g, b]);
      else midtones.push([r, g, b]);
      if (s > 0.38 && y > 45 && y < 235) vivid.push([r, g, b]);
    }
  }

  if (lumas.length === 0) {
    return {
      colorProfile: {
        shadowsRgb: [16, 20, 32],
        midtonesRgb: [112, 120, 134],
        highlightsRgb: [224, 226, 232],
        contrast: 1.0,
        saturation: 0.4,
        matchedGradePresetId: "cine_kodak_2383",
        lutSuggestion: "Kodak_2383_Print.cube"
      },
      brandKit: {
        primaryColor: "#F8FAFC",
        accentColor: "#38BDF8",
        bgColor: "#0B0F1A",
        textColor: "#FFFFFF",
        suggestedFont: "Inter"
      }
    };
  }

  const shadowsRgb = avgVec(shadows, [18, 22, 32]);
  const midtonesRgb = avgVec(midtones, [120, 122, 128]);
  const highlightsRgb = avgVec(highlights, [225, 222, 214]);
  const meanY = lumas.reduce((a, b) => a + b, 0) / lumas.length;
  const varianceY = lumas.reduce((a, b) => a + (b - meanY) * (b - meanY), 0) / lumas.length;
  const stdY = Math.sqrt(varianceY);
  const contrast = Number(Math.max(0.2, Math.min(2.0, stdY / 58)).toFixed(2));
  const avgSat = Number((sats.reduce((a, b) => a + b, 0) / sats.length).toFixed(2));

  const accentVec = avgVec(vivid, highlightsRgb);
  const grade = matchCinematographyGrade({
    shadowsRgb,
    highlightsRgb,
    contrast,
    saturation: avgSat
  });

  const isLightFrame = meanY > 148;
  const brandKit = {
    primaryColor: isLightFrame ? "#141413" : "#F8FAFC",
    accentColor: toHex(accentVec[0], accentVec[1], accentVec[2]),
    bgColor: toHex(shadowsRgb[0], shadowsRgb[1], shadowsRgb[2]),
    textColor: isLightFrame ? "#141413" : "#FFFFFF",
    suggestedFont: contrast > 1.25 ? "Montserrat" : "Inter"
  };

  return {
    colorProfile: {
      shadowsRgb,
      midtonesRgb,
      highlightsRgb,
      contrast,
      saturation: avgSat,
      matchedGradePresetId: grade.matchedGradePresetId,
      lutSuggestion: grade.lutSuggestion
    },
    brandKit
  };
}

export function classifyMotionFromFrames(startRgb, midRgb, endRgb, durationSec = 1.5) {
  if (!startRgb || !endRgb || startRgb.length !== endRgb.length || startRgb.length < 12) {
    return durationSec < 0.9 ? "velocity" : "static";
  }
  let diffSum = 0;
  let midDiff = 0;
  const samples = Math.min(1200, Math.floor(startRgb.length / 3));
  const step = Math.max(1, Math.floor(startRgb.length / 3 / samples)) * 3;
  let cnt = 0;
  for (let i = 0; i + 2 < startRgb.length; i += step) {
    const d1 = Math.abs(endRgb[i] - startRgb[i]) + Math.abs(endRgb[i + 1] - startRgb[i + 1]) + Math.abs(endRgb[i + 2] - startRgb[i + 2]);
    diffSum += d1 / 3;
    if (midRgb && midRgb.length === startRgb.length) {
      const d2 = Math.abs(midRgb[i] - startRgb[i]) + Math.abs(midRgb[i + 1] - startRgb[i + 1]) + Math.abs(midRgb[i + 2] - startRgb[i + 2]);
      midDiff += d2 / 3;
    }
    cnt++;
  }
  const meanDiff = diffSum / Math.max(1, cnt);
  const meanMidDiff = midDiff / Math.max(1, cnt);
  if (durationSec < 0.8 && meanDiff > 24) return "velocity";
  if (meanDiff > 42 && meanMidDiff > 30) return "shake";
  if (meanDiff > 24) return "pan";
  if (meanDiff > 12) return "zoom_in";
  return "static";
}

export function mapMotionToTransitionAndSfx(motionStyle, shotIdx) {
  if (shotIdx === 0) return { transitionInPresetId: "", sfxInFile: "sfx_whoosh_deep.wav" };
  switch (motionStyle) {
    case "velocity":
      return { transitionInPresetId: "trn_graph_zoom_curve", sfxInFile: "sfx_impact_boom.wav" };
    case "shake":
      return { transitionInPresetId: "trn_glitch_tear", sfxInFile: "sfx_glitch_zap.wav" };
    case "pan":
      return { transitionInPresetId: "trn_whip_left", sfxInFile: "sfx_whoosh_fast.wav" };
    case "zoom_in":
      return { transitionInPresetId: "trn_whip_zoom", sfxInFile: "sfx_whoosh_fast.wav" };
    case "zoom_out":
      return { transitionInPresetId: "trn_grid_tile_flip", sfxInFile: "sfx_ui_pop.wav" };
    default:
      return { transitionInPresetId: "trn_fade_in", sfxInFile: "sfx_ui_click.wav" };
  }
}
