import fs from "node:fs";
import path from "node:path";
import { GENERATED_DIR } from "../../gateway/control-queue.mjs";

const TICKS_PER_SEC = 254016000000;

function hexToRgb01(hex, fallback = [1, 1, 1]) {
  const clean = String(hex || "").replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    Number((parseInt(clean.slice(0, 2), 16) / 255).toFixed(4)),
    Number((parseInt(clean.slice(2, 4), 16) / 255).toFixed(4)),
    Number((parseInt(clean.slice(4, 6), 16) / 255).toFixed(4))
  ];
}

function makeTransformGroup(nextUid, { anchor = [0, 0, 0], pos = [960, 540, 0], scale = [100, 100, 100], rot = 0, opacity = 100 }) {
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
      { node: "Prop", uid: nextUid(), match: "rotation", name: "Rotation", value: { t: "Scalar", v: rot }, ui: { kind: "Angle" }, spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false },
      { node: "Prop", uid: nextUid(), match: "opacity", name: "Opacity", value: { t: "Scalar", v: opacity }, ui: { kind: "Percent" }, spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false }
    ]
  };
}

function makeTextLayer(nextUid, { name, text, font = "Inter", size = 72, fill = [1, 1, 1, 1], pos = [540, 960, 0], inSec = 0, outSec = 1 }) {
  const layerId = nextUid();
  return {
    id: layerId,
    name,
    source: { type: "Text" },
    label: "Red",
    comment: "",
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
                  fill, stroke: [0.03, 0.03, 0.05, 1.0],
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
        makeTransformGroup(nextUid, { pos })
      ]
    }
  };
}

function makeSolidLayer(nextUid, itemsMap, folderId, { name, color = [0.05, 0.07, 0.12], width = 1080, height = 1920, durSec = 10 }) {
  const solidId = nextUid();
  itemsMap[String(solidId)] = {
    id: solidId,
    name,
    label: "Lavender",
    comment: "",
    parent: folderId,
    kind: { type: "Solid", color, width, height, pixel_aspect: 1.0 }
  };
  return {
    id: nextUid(),
    name,
    source: { type: "Solid", item: solidId },
    label: "Lavender",
    comment: "",
    start_time: 0,
    in_point: 0,
    out_point: Math.round(durSec * TICKS_PER_SEC),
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
        { node: "Group", uid: nextUid(), match: "masks", name: "Masks", kind: { kind: "Plain" }, enabled: true, children: [] },
        { node: "Group", uid: nextUid(), match: "effects", name: "Effects", kind: { kind: "Plain" }, enabled: true, children: [] },
        makeTransformGroup(nextUid, { anchor: [width * 0.5, height * 0.5, 0], pos: [width * 0.5, height * 0.5, 0] })
      ]
    }
  };
}

/**
 * Compiles heavy multi-layer scenes (e.g. 200+ timed captions, recipe stacks,
 * or node graph backdrops) into append-only EffectCraft .ecproj files under assets/generated/.
 */
export function compileEcprojScene({
  name = "Compiled Studio Scene",
  width = 1080,
  height = 1920,
  fps = 30,
  brandKit = null,
  cues = null,
  syntheticCaptionCount = 0,
  writeFile = true
}) {
  let uidCounter = 10;
  const nextUid = () => ++uidCounter;

  const compId = nextUid();
  const folderId = nextUid();
  const items = {};

  items[String(folderId)] = {
    id: folderId,
    name: "Solids",
    label: "Yellow",
    comment: "",
    parent: null,
    kind: { type: "Folder" }
  };

  let cueList = Array.isArray(cues) && cues.length > 0 ? cues : [];
  if (cueList.length === 0) {
    const total = Math.max(1, Number(syntheticCaptionCount) || 220);
    for (let i = 0; i < total; i++) {
      const start = i * 0.35;
      cueList.push({ start, end: start + 0.34, text: `CUE ${String(i + 1).padStart(3, "0")} STUDIO` });
    }
  }

  const maxEnd = cueList.reduce((acc, c) => Math.max(acc, Number(c.end) || 1), 10);
  const compDurSec = Math.max(10, Math.ceil(maxEnd + 1));
  const fillCol = [...hexToRgb01(brandKit?.primaryColor || "#F8FAFC"), 1.0];
  const font = brandKit?.font || "Inter";

  const layers = [];
  for (let i = cueList.length - 1; i >= 0; i--) {
    const c = cueList[i];
    layers.push(makeTextLayer(nextUid, {
      name: `Caption_${String(i + 1).padStart(3, "0")}`,
      text: String(c.text || ""),
      font,
      size: Math.round(Math.min(width, height) * 0.068),
      fill: fillCol,
      pos: [width * 0.5, height * 0.62, 0],
      inSec: Number(c.start) || 0,
      outSec: Math.max((Number(c.start) || 0) + 0.12, Number(c.end) || 0.4)
    }));
  }

  layers.push(makeSolidLayer(nextUid, items, folderId, {
    name: "Studio Backdrop",
    color: [0.03, 0.04, 0.08],
    width,
    height,
    durSec: compDurSec
  }));

  items[String(compId)] = {
    id: compId,
    name,
    label: "Sandstone",
    comment: "",
    parent: null,
    kind: {
      type: "Comp",
      width,
      height,
      pixel_aspect: 1.0,
      frame_rate: { num: fps, den: 1 },
      duration: Math.round(compDurSec * TICKS_PER_SEC),
      display_start: 0,
      background: [0.02, 0.03, 0.06],
      work_area: [0, Math.round(compDurSec * TICKS_PER_SEC)],
      layers,
      markers: [],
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
        angle: {
          uid: 0, match: "globalLightAngle", name: "Global Light Angle",
          value: { t: "Scalar", v: 120.0 }, ui: { kind: "Angle" },
          spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false
        },
        altitude: {
          uid: 0, match: "globalLightAltitude", name: "Global Light Altitude",
          value: { t: "Scalar", v: 30.0 }, ui: { kind: "Angle" },
          spatial: false, hold_only: false, three_d_only: false, two_d_only: false, shown_dims: 0, static_only: false
        }
      }
    }
  };

  const doc = {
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
  };

  if (!writeFile) {
    return { doc, layerCount: layers.length, durationSec: compDurSec };
  }

  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "studio_scene";
  const fileName = `${slug}-${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}.ecproj`;
  const outPath = path.join(GENERATED_DIR, fileName);
  fs.writeFileSync(outPath, JSON.stringify(doc, null, 2), "utf8");

  return {
    ok: true,
    fileName,
    outputPath: outPath.replace(/\\/g, "/"),
    layerCount: layers.length,
    durationSec: compDurSec
  };
}
