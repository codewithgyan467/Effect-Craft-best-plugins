import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT, GENERATED_DIR, buildToolJsx } from "../../gateway/control-queue.mjs";
import { buildZipBuffer } from "../node-graph/ecpack.mjs";
import { sanitizeBlueprint, safeSlug } from "./blueprint-schema.mjs";

const TICKS_PER_SEC = 254016000000;
const MOGRT_DIR = path.join(ROOT, "assets", "mogrtkit");

function hexToRgb01(hex, fallback = [0.22, 0.74, 0.97]) {
  const clean = String(hex || "").replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    Number((parseInt(clean.slice(0, 2), 16) / 255).toFixed(4)),
    Number((parseInt(clean.slice(2, 4), 16) / 255).toFixed(4)),
    Number((parseInt(clean.slice(4, 6), 16) / 255).toFixed(4))
  ];
}

function makeTransform(nextUid, { anchor = [0, 0, 0], pos = [540, 960, 0], scale = [100, 100, 100], opacity = 100 }) {
  return {
    node: "Group",
    uid: nextUid(),
    match: "transform",
    name: "Transform",
    kind: { kind: "Plain" },
    enabled: true,
    children: [
      { node: "Prop", uid: nextUid(), match: "anchor", name: "Anchor Point", value: { t: "Vec3", v: anchor }, ui: { kind: "Point" }, spatial: true, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 2, static_only: false },
      { node: "Prop", uid: nextUid(), match: "position", name: "Position", value: { t: "Vec3", v: pos }, ui: { kind: "Point" }, spatial: true, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 2, static_only: false },
      { node: "Prop", uid: nextUid(), match: "scale", name: "Scale", value: { t: "Vec3", v: scale }, ui: { kind: "Percent" }, spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 2, static_only: false },
      { node: "Prop", uid: nextUid(), match: "orientation", name: "Orientation", value: { t: "Vec3", v: [0, 0, 0] }, ui: { kind: "Angle" }, spatial: false, hold_only: false, three_d_only: true, two_d_only: false, shown_dims: 0, static_only: false },
      { node: "Prop", uid: nextUid(), match: "rotationX", name: "X Rotation", value: { t: "Scalar", v: 0 }, ui: { kind: "Angle" }, spatial: false, hold_only: false, three_d_only: true, two_d_only: false, shown_dims: 0, static_only: false },
      { node: "Prop", uid: nextUid(), match: "rotationY", name: "Y Rotation", value: { t: "Scalar", v: 0 }, ui: { kind: "Angle" }, spatial: false, hold_only: false, three_d_only: true, two_d_only: false, shown_dims: 0, static_only: false },
      { node: "Prop", uid: nextUid(), match: "rotation", name: "Rotation", value: { t: "Scalar", v: 0 }, ui: { kind: "Angle" }, spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false },
      { node: "Prop", uid: nextUid(), match: "opacity", name: "Opacity", value: { t: "Scalar", v: opacity }, ui: { kind: "Percent" }, spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false }
    ]
  };
}

function makePlaceholderSolid(nextUid, items, folderId, { name, comment = "", color, width, height, inSec, outSec, adjustment = false }) {
  const solidId = nextUid();
  items[String(solidId)] = {
    id: solidId,
    name,
    label: adjustment ? "Yellow" : "Cyan",
    comment,
    parent: folderId,
    kind: { type: "Solid", color, width, height, pixel_aspect: 1.0 }
  };
  return {
    id: nextUid(),
    name,
    source: { type: "Solid", item: solidId },
    label: adjustment ? "Yellow" : "Cyan",
    comment,
    start_time: Math.round(inSec * TICKS_PER_SEC),
    in_point: Math.round(inSec * TICKS_PER_SEC),
    out_point: Math.round(outSec * TICKS_PER_SEC),
    stretch: 100.0,
    switches: {
      video: true, audio: false, solo: false, locked: false, shy: false, collapse: false,
      quality: "Best", sampling: "Bilinear", effects: true, frame_blend: "Off",
      motion_blur: false, adjustment, three_d: false, guide: false
    },
    blend_mode: "Normal",
    preserve_transparency: false,
    track_matte: null,
    parent: null,
    markers: [],
    auto_orient: "Off",
    props: {
      uid: nextUid(),
      match: "layer",
      name,
      kind: { kind: "Plain" },
      enabled: true,
      children: [
        { node: "Group", uid: nextUid(), match: "masks", name: "Masks", kind: { kind: "Plain" }, enabled: true, children: [] },
        { node: "Group", uid: nextUid(), match: "effects", name: "Effects", kind: { kind: "Plain" }, enabled: true, children: [] },
        makeTransform(nextUid, { anchor: [width * 0.5, height * 0.5, 0], pos: [width * 0.5, height * 0.5, 0], opacity: adjustment ? 100 : 100 })
      ]
    }
  };
}

function makeTextLayerNode(nextUid, { name, text, font, size, fill, pos, inSec, outSec }) {
  return {
    id: nextUid(),
    name,
    source: { type: "Text" },
    label: "Red",
    comment: "Editable Link-to-Template Overlay",
    start_time: Math.round(inSec * TICKS_PER_SEC),
    in_point: Math.round(inSec * TICKS_PER_SEC),
    out_point: Math.round(outSec * TICKS_PER_SEC),
    stretch: 100.0,
    switches: {
      video: true, audio: false, solo: false, locked: false, shy: false, collapse: false,
      quality: "Best", sampling: "Bilinear", effects: true, frame_blend: "Off",
      motion_blur: false, adjustment: false, three_d: false, guide: false
    },
    blend_mode: "Normal",
    preserve_transparency: false,
    track_matte: null,
    parent: null,
    markers: [],
    auto_orient: "Off",
    props: {
      uid: nextUid(),
      match: "layer",
      name,
      kind: { kind: "Plain" },
      enabled: true,
      children: [
        {
          node: "Group",
          uid: nextUid(),
          match: "text",
          name: "Text",
          kind: { kind: "Plain" },
          enabled: true,
          children: [
            {
              node: "Prop",
              uid: nextUid(),
              match: "sourceText",
              name: "Source Text",
              value: {
                t: "Text",
                v: {
                  text, font, style: "Bold", size,
                  fill, stroke: [0.04, 0.04, 0.06, 1.0],
                  stroke_width: 4.0, apply_fill: true, apply_stroke: true, stroke_over_fill: false,
                  tracking: 0.0, leading: null, justify: "Center", baseline_shift: 0.0,
                  h_scale: 100.0, v_scale: 100.0, faux_bold: false, faux_italic: false,
                  all_caps: false, small_caps: false, box_size: null, box_pos: [0.0, 0.0],
                  tsume: 0.0, baseline: "Normal", kerning: "Metrics", ligatures: true,
                  tate_chu_yoko: false, vertical_roman_upright: false,
                  indent_left: 0.0, indent_right: 0.0, indent_first: 0.0,
                  space_before: 0.0, space_after: 0.0, direction: "Ltr", composer: "EveryLine",
                  hanging_punctuation: false, vertical: false
                }
              },
              ui: { kind: "Text" },
              spatial: false, hold_only: true, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false
            }
          ]
        },
        { node: "Group", uid: nextUid(), match: "masks", name: "Masks", kind: { kind: "Plain" }, enabled: true, children: [] },
        { node: "Group", uid: nextUid(), match: "effects", name: "Effects", kind: { kind: "Plain" }, enabled: true, children: [] },
        makeTransform(nextUid, { pos })
      ]
    }
  };
}

export function buildEcprojDocFromBlueprint(rawBlueprint) {
  const bp = sanitizeBlueprint(rawBlueprint);
  let uidCounter = 10;
  const nextUid = () => ++uidCounter;
  const compId = nextUid();
  const folderId = nextUid();
  const items = {};
  items[String(folderId)] = { id: folderId, name: "Placeholder Slots", label: "Yellow", comment: "", parent: null, kind: { type: "Folder" } };

  const { width, height, fps, durationSec, title } = bp.meta;
  const bgRgb = hexToRgb01(bp.brandKit.bgColor, [0.04, 0.06, 0.11]);
  const accRgb = hexToRgb01(bp.brandKit.accentColor, [0.22, 0.74, 0.97]);
  const layers = [];

  // Top-level color grade adjustment layer referencing matched Cinema preset
  layers.push(makePlaceholderSolid(nextUid, items, folderId, {
    name: `Color Grade (${bp.colorProfile.matchedGradePresetId})`,
    comment: `Matched Grade: ${bp.colorProfile.matchedGradePresetId} | LUT: ${bp.colorProfile.lutSuggestion}`,
    color: accRgb,
    width,
    height,
    inSec: 0,
    outSec: durationSec,
    adjustment: true
  }));

  // Editable text overlays + shot placeholder slots (ZERO original media referenced!)
  for (let i = bp.shots.length - 1; i >= 0; i--) {
    const shot = bp.shots[i];
    for (const ov of shot.textOverlays || []) {
      const unit = Math.min(width, height);
      const pxSize = Math.round(unit * (ov.role === "headline" ? 0.072 : (ov.role === "caption" ? 0.052 : 0.036)));
      layers.push(makeTextLayerNode(nextUid, {
        name: `${shot.slotName} Text (${ov.role})`,
        text: ov.text,
        font: bp.brandKit.suggestedFont || "Inter",
        size: Math.max(22, pxSize),
        fill: [...hexToRgb01(ov.colorHex || bp.brandKit.textColor, [1, 1, 1]), 1.0],
        pos: [Math.round((ov.xPct / 100) * width), Math.round((ov.yPct / 100) * height), 0],
        inSec: shot.startSec,
        outSec: shot.endSec
      }));
    }

    const tint = [
      Math.max(0.05, Math.min(0.9, bgRgb[0] + ((i % 3) * 0.06))),
      Math.max(0.05, Math.min(0.9, bgRgb[1] + ((i % 2) * 0.07))),
      Math.max(0.06, Math.min(0.92, bgRgb[2] + 0.05))
    ];
    layers.push(makePlaceholderSolid(nextUid, items, folderId, {
      name: `${shot.slotName} [${shot.layout} · ${shot.motionStyle}]`,
      comment: `Placeholder slot for your own clip! TransitionIn=${shot.transitionInPresetId || "none"} | AutoSFX=${shot.sfxInFile}`,
      color: tint,
      width,
      height,
      inSec: shot.startSec,
      outSec: shot.endSec,
      adjustment: false
    }));
  }

  const markers = bp.beats.map((t, idx) => ({
    time: Math.round(t * TICKS_PER_SEC),
    duration: 0,
    comment: `Beat ${idx + 1}`,
    chapter: "",
    url: "",
    frame_target: "",
    cue_point_name: "",
    label: "None",
    protected_region: false
  }));

  items[String(compId)] = {
    id: compId,
    name: `${title} (Placeholder Template)`,
    label: "Sandstone",
    comment: "Copyright-safe Link-to-Template blueprint — zero original reference footage/audio included.",
    parent: null,
    kind: {
      type: "Comp",
      width,
      height,
      pixel_aspect: 1.0,
      frame_rate: { num: fps, den: 1 },
      duration: Math.round(durationSec * TICKS_PER_SEC),
      display_start: 0,
      background: bgRgb,
      work_area: [0, Math.round(durationSec * TICKS_PER_SEC)],
      layers,
      markers,
      shutter_angle: 180.0,
      shutter_phase: -90.0,
      motion_blur_samples: 16,
      motion_blur_adaptive_limit: 128,
      renderer: "Classic3D",
      hide_shy: false,
      enable_motion_blur: true,
      enable_frame_blending: true,
      draft_3d: false,
      preserve_frame_rate: false,
      preserve_resolution: false,
      poster_time: 0,
      global_light: {
        angle: { uid: 0, match: "globalLightAngle", name: "Global Light Angle", value: { t: "Scalar", v: 120.0 }, ui: { kind: "Angle" }, spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false },
        altitude: { uid: 0, match: "globalLightAltitude", name: "Global Light Altitude", value: { t: "Scalar", v: 30.0 }, ui: { kind: "Angle" }, spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false }
      }
    }
  };

  return {
    blueprint: bp,
    layerCount: layers.length,
    doc: {
      savedBy: "0.10.0",
      activeComp: compId,
      openComps: [compId],
      schema: 2,
      settings: {
        bit_depth: "Bpc8",
        linearize: false,
        working_space: null,
        blend_linear: false,
        time_display: "Timecode",
        frame_start: 0,
        audio_sample_rate: 48000,
        gpu_acceleration: true,
        color_engine: "Adobe",
        hdr: "Clip",
        output_space: null,
        working_gamma: 2.2
      },
      items,
      next_id: uidCounter + 5
    }
  };
}

export function compileBlueprintArtifacts(rawBlueprint, { saveToMogrt = false } = {}) {
  const { blueprint, doc, layerCount } = buildEcprojDocFromBlueprint(rawBlueprint);
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const slug = safeSlug(blueprint.meta.title, "link-template");
  const stamp = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const baseName = `tpl-link-${slug}-${stamp}`;

  const ecprojPath = path.join(GENERATED_DIR, `${baseName}.ecproj`);
  fs.writeFileSync(ecprojPath, JSON.stringify(doc, null, 2), "utf8");

  const sfxRefs = Array.from(new Set(blueprint.shots.map((s) => s.sfxInFile).filter(Boolean)));
  const packManifest = {
    format: "ecpack-v1",
    kind: "link-to-template",
    id: `link_${stamp}`,
    name: blueprint.meta.title,
    author: "EffectCraft Studio Link-to-Template",
    createdAt: new Date().toISOString(),
    copyrightSafe: true,
    originalMediaRetained: false,
    slotCount: blueprint.shots.length,
    gradePresetId: blueprint.colorProfile.matchedGradePresetId,
    sfxFiles: sfxRefs
  };

  const zipBuf = buildZipBuffer([
    { name: "pack.manifest.json", data: JSON.stringify(packManifest, null, 2) },
    { name: "blueprint.json", data: JSON.stringify(blueprint, null, 2) },
    { name: "brandKit.json", data: JSON.stringify(blueprint.brandKit, null, 2) },
    { name: "scene.ecproj", data: JSON.stringify(doc, null, 2) },
    { name: "sfx_refs.json", data: JSON.stringify(sfxRefs, null, 2) }
  ]);
  const ecpackPath = path.join(GENERATED_DIR, `${baseName}.ecpack`);
  fs.writeFileSync(ecpackPath, zipBuf);

  let savedPackPath = "";
  if (saveToMogrt) {
    fs.mkdirSync(MOGRT_DIR, { recursive: true });
    savedPackPath = path.join(MOGRT_DIR, `link_${stamp}.json`);
    fs.writeFileSync(savedPackPath, JSON.stringify({
      id: packManifest.id,
      name: `${blueprint.meta.title} (Placeholder Template)`,
      presetId: blueprint.colorProfile.matchedGradePresetId,
      category: "Link-to-Template",
      createdAt: packManifest.createdAt,
      blueprint,
      ecprojPath: ecprojPath.replace(/\\/g, "/"),
      ecpackPath: ecpackPath.replace(/\\/g, "/")
    }, null, 2), "utf8");
  }

  return {
    ok: true,
    baseName,
    layerCount,
    slotCount: blueprint.shots.length,
    sfxRefs,
    ecprojPath: ecprojPath.replace(/\\/g, "/"),
    ecpackPath: ecpackPath.replace(/\\/g, "/"),
    savedPackPath: savedPackPath ? savedPackPath.replace(/\\/g, "/") : "",
    blueprint
  };
}

/**
 * Generates strict ES3 ExtendScript building editable placeholder slots,
 * text overlays, beat markers, color grade, and CC0 SFX in one undo group.
 */
export function buildActiveCompJsx(rawBlueprint, includeSfx = true) {
  const bp = sanitizeBlueprint(rawBlueprint);
  const specJson = JSON.stringify({
    title: bp.meta.title,
    width: bp.meta.width,
    height: bp.meta.height,
    fps: bp.meta.fps,
    durationSec: bp.meta.durationSec,
    bgHex: bp.brandKit.bgColor,
    font: bp.brandKit.suggestedFont,
    gradeId: bp.colorProfile.matchedGradePresetId,
    beats: bp.beats,
    shots: bp.shots,
    includeSfx: Boolean(includeSfx)
  });

  const body = `
var spec = ${specJson};
var comp = app.project ? app.project.activeItem : null;
if (!(comp instanceof CompItem)) {
  comp = app.project.items.addComp(spec.title + " (Template)", spec.width, spec.height, 1, spec.durationSec, spec.fps);
  try { comp.openInViewer(); } catch (ignore) {}
}
var bgRgb = hexToRgb01(spec.bgHex);
for (var i = spec.shots.length - 1; i >= 0; i--) {
  var sh = spec.shots[i];
  var tint = [Math.min(0.9, bgRgb[0] + (i % 3) * 0.06), Math.min(0.9, bgRgb[1] + (i % 2) * 0.06), Math.min(0.92, bgRgb[2] + 0.05)];
  var slot = comp.layers.addSolid(tint, sh.slotName + " [" + sh.layout + "]", comp.width, comp.height, 1, Math.max(0.2, sh.durationSec));
  if (slot) {
    try { slot.startTime = sh.startSec; slot.inPoint = sh.startSec; slot.outPoint = sh.endSec; } catch (ignore) {}
  }
  if (sh.textOverlays && sh.textOverlays.length > 0) {
    for (var ti = 0; ti < sh.textOverlays.length; ti++) {
      var ov = sh.textOverlays[ti];
      var u = Math.min(comp.width, comp.height);
      var sz = Math.max(22, Math.round(u * (ov.role === "headline" ? 0.072 : 0.05)));
      var txtL = addTextLayer(comp, {
        name: sh.slotName + " Text",
        text: ov.text,
        font: spec.font || "Inter",
        size: sz,
        fill: ov.colorHex || "#FFFFFF",
        justify: "center",
        position: [Math.round((ov.xPct / 100) * comp.width), Math.round((ov.yPct / 100) * comp.height)]
      });
      if (txtL) {
        try { txtL.inPoint = sh.startSec; txtL.outPoint = sh.endSec; } catch (ignore) {}
      }
    }
  }
  if (spec.includeSfx && sh.sfxInFile) {
    try { importSfxToComp(comp, sh.sfxInFile, sh.startSec, -6); } catch (ignore) {}
  }
}
if (spec.beats && spec.beats.length > 0) {
  try { STUDIO_TOOLS.applyMarkers(spec.beats, false, "", -6); } catch (ignore) {}
}
if (spec.gradeId && ITEM_BY_ID && ITEM_BY_ID[spec.gradeId]) {
  try {
    var prevV = _PANEL_VARS;
    _PANEL_VARS = {};
    ITEM_BY_ID[spec.gradeId].apply();
    _PANEL_VARS = prevV;
  } catch (ignore) {}
}
"Built editable placeholder template '" + spec.title + "' (" + spec.shots.length + " slot(s)) in '" + comp.name + "'.";
`;
  return buildToolJsx("Link-to-Template Build", body);
}
