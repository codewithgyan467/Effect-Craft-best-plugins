import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const HUB_PATH = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
const PREVIEWS_DIR = path.join(ROOT, "preview-browser", "public", "previews");
const CATALOG_PATH = path.join(ROOT, "preview-browser", "public", "catalog.json");
const GEN_JSX = path.join(ROOT, ".build-wasm-gen", "render_previews.jsx");
const PLUGINS_DIR = path.join(ROOT, "dist", "Plug-ins").replace(/\\/g, "/");
const MEDIA_DIR = path.join(ROOT, "assets", "media", "starter").replace(/\\/g, "/");
const CLI_EXE = "C:\\Program Files\\EffectCraft\\effectcraft-cli.exe";

const hubSrc = fs.readFileSync(HUB_PATH, "utf8");
const m = hubSrc.match(/\/\/ ==STUDIO_CORE_START==([\s\S]*?)\/\/ ==STUDIO_CORE_END==/);
if (!m) {
  console.error("Could not find STUDIO_CORE markers in EffectCraft Studio Hub.jsx");
  process.exit(1);
}
const studioCore = m[1];

const onlyArg = process.argv.find((a) => a.startsWith("--only="));
const onlySet = onlyArg
  ? new Set(onlyArg.slice(7).split(",").map((s) => s.trim()).filter(Boolean))
  : null;

fs.mkdirSync(PREVIEWS_DIR, { recursive: true });
fs.mkdirSync(path.dirname(GEN_JSX), { recursive: true });

const previewScript = `
var __STUDIO_VARS = { mediaDir: "${MEDIA_DIR}" };
${studioCore}

app.run("effect.plugins.load", { folder: "${PLUGINS_DIR}" });

var outRoot = "${PREVIEWS_DIR.replace(/\\/g, "/")}";
var mediaRoot = "${MEDIA_DIR}";
var onlyFilter = ${onlySet ? JSON.stringify(Array.from(onlySet)) : "null"};
var catalog = [];

function buildScene(opts) {
  app.run("file.newProject", {});
  var c = app.project.items.addComp("PrevComp", 320, 400, 1, 2.5, 24);
  app.run("comp.open", { comp: c.id });
  c.time = 0.5;

  if (opts && opts.emptyTemplate) {
    return { comp: c, target: null };
  }

  var sampleFile = (opts && opts.sampleFile) ? opts.sampleFile : "01_neon_tokyo.jpg";
  var bg = importMediaToComp(c, mediaRoot + "/" + sampleFile, true);
  if (bg) {
    fitCover(c, bg, 16);
  } else {
    bg = c.layers.addSolid([0.07, 0.09, 0.15], "Backdrop", 320, 400, 1, 2.5);
  }

  if (opts && opts.photoOnly) {
    app.run("layer.select", { layers: [bg.id] });
    return { comp: c, target: bg };
  }

  // Dim backdrop subtly so Typography & Motion cards read with punch
  try {
    var ex = bg.effect.addProperty("ec.color.exposure");
    ex.property(1).setValue(-0.7);
  } catch (ignore) {}

  if (opts && opts.noHeroText) {
    app.run("layer.select", { layers: [bg.id] });
    return { comp: c, target: bg };
  }

  if (opts && opts.isBoxCard) {
    var card = importMediaToComp(c, mediaRoot + "/02_leica_camera.jpg", false);
    if (card) {
      fitBox(card, 190, 220);
      card.transform.position.setValue([160, 200]);
      app.run("layer.style.add", { style: "dropShadow", layers: [card.id] });
      app.run("layer.select", { layers: [card.id] });
      return { comp: c, target: card };
    }
  }

  var txt = addTextLayer(c, {
    text: "STUDIO",
    name: "HeroText",
    position: [160, 212],
    size: 46,
    fill: "#FFFFFF",
    stroke: "#09090B",
    applyStroke: true,
    strokeWidth: 4,
    strokeOverFill: false,
    justify: "center"
  });
  app.run("layer.style.add", { style: "dropShadow", layers: [txt.id] });
  app.run("layer.select", { layers: [txt.id] });
  return { comp: c, target: txt };
}

var basePhoto = onlyFilter ? null : buildScene({ photoOnly: true, sampleFile: "01_neon_tokyo.jpg" });
if (basePhoto) app.run("comp.saveFrameAs", { comp: basePhoto.comp.id, path: outRoot + "/_baseline.png", time: 0.5 });

var baseText = onlyFilter ? null : buildScene({});
if (baseText) app.run("comp.saveFrameAs", { comp: baseText.comp.id, path: outRoot + "/_baseline_text.png", time: 0.5 });

var baseBox = onlyFilter ? null : buildScene({ isBoxCard: true });
if (baseBox) app.run("comp.saveFrameAs", { comp: baseBox.comp.id, path: outRoot + "/_baseline_card.png", time: 0.5 });

var baseMountain = onlyFilter ? null : buildScene({ photoOnly: true, sampleFile: "03_mountain_golden.jpg" });
if (baseMountain) app.run("comp.saveFrameAs", { comp: baseMountain.comp.id, path: outRoot + "/_baseline_mountain.png", time: 0.5 });

var basePortrait = onlyFilter ? null : buildScene({ photoOnly: true, sampleFile: "04_street_portrait.jpg" });
if (basePortrait) app.run("comp.saveFrameAs", { comp: basePortrait.comp.id, path: outRoot + "/_baseline_portrait.png", time: 0.5 });

var baseAcademia = onlyFilter ? null : buildScene({ photoOnly: true, sampleFile: "06_dark_academia.jpg" });
if (baseAcademia) app.run("comp.saveFrameAs", { comp: baseAcademia.comp.id, path: outRoot + "/_baseline_academia.png", time: 0.5 });

var burstIds = {
  vfx_beat_prism: 1, vfx_anime_impact: 1, trn_whip_zoom: 1, trn_whip_left: 1,
  trn_whip_spin: 1, trn_burn_leak: 1, trn_glitch_tear: 1, trn_pixel_dissolve: 1,
  trn_radial_vortex_cut: 1, trn_kaleido_flip_cut: 1, trn_ripple_dissolve: 1,
  trn_godray_flash_cut: 1, trn_sketch_morph_cut: 1, trn_blur_dissolve: 1,
  trn_morph_twist_zoom: 1, trn_morph_jelly_whip: 1, trn_morph_heartbeat: 1, trn_flare_sweep_cut: 1,
  trn_whoosh_audio_whip: 1, trn_light_sweep_wipe: 1, trn_arc_motion_blur_cut: 1,
  mot_camera_shake_impact: 1, mot_morph_bounce_jelly: 1, mot_speed_ramp_curve: 1, mot_bcc_beat_reactor: 1, snd_whoosh_cut: 1, snd_impact_boom: 1,
  sty_negative_flash: 1, sty_natt_velocity: 1, sty_opium_fisheye: 1, sty_y2k_digicam: 1,
  sty_cyber_hologram_hit: 1, tpl_velocity_edit: 1
};

for (var i = 0; i < ITEMS.length; i++) {
  var it = ITEMS[i];
  var isTemplate = it.category === "Templates";
  var isText = it.category === "Typography";
  var isTransformCard = (it.category === "Motion & Rig" || it.category === "Transitions");
  var isCardStyle = (it.id === "sty_floating_clones" || it.id === "sty_freeze_pop" || it.id === "sty_saas_promo_pack");
  var isCtiBurst = !!burstIds[it.id];

  var sample = "01_neon_tokyo.jpg";
  if (it.id === "cine_kodak_2383" || it.id === "cine_sunset_golden" || it.id === "cine_dune_amber" || it.id === "cine_hdr_enhance" || it.id === "cine_vibrant_daylight" || it.id === "cine_match_light_warmth" || it.id === "vfx_god_rays" || it.id === "vfx_sapphire_rays" || it.id === "sty_sam_kolder" || it.id === "sty_turbo_matte_bg") sample = "03_mountain_golden.jpg";
  else if (it.id === "cine_noir" || it.id === "cine_bw_silver" || it.id === "cine_spiderverse_print" || it.id === "cine_wes_pastel" || it.id === "cine_natural_film" || it.id === "cine_looks_mojo_studio" || it.id === "vfx_cosmo_skin_beauty" || it.id === "vfx_double_exposure" || it.id === "vfx_pencil_sketch" || it.id === "vfx_oil_painting" || it.id === "sty_easy_roto" || it.id === "sty_floating_clones" || it.id === "sty_opium_fisheye" || it.id === "sty_wes_anderson_sym" || it.id === "sty_spiderverse_sketch" || it.id === "vfx_fisheye_skate" || it.id === "vfx_thermal_ir") sample = "04_street_portrait.jpg";
  else if (it.id === "sty_posterize_12fps") sample = "06_dark_academia.jpg";
  else if (it.id === "cine_euphoria_bloom" || it.id === "cine_cyberpunk_rain" || it.id === "cine_matrix_green" || it.id === "cine_lowlight_rescue" || it.id === "sty_y2k_digicam") sample = "07_tokyo_dusk.jpg";

  var itemDir = outRoot + "/" + it.id;
  var framePaths = [
    "/previews/" + it.id + "/0.png",
    "/previews/" + it.id + "/1.png",
    "/previews/" + it.id + "/2.png",
    "/previews/" + it.id + "/3.png"
  ];
  var ok = true;

  var shouldRender = true;
  if (onlyFilter) {
    shouldRender = false;
    for (var fi = 0; fi < onlyFilter.length; fi++) {
      if (onlyFilter[fi] === it.id) { shouldRender = true; break; }
    }
  }

  if (shouldRender) {
    var isFloatCutoutVfx = (it.id === "vfx_long_shadow" || it.id === "vfx_rim_light_3d");
    var isEmptyRigPreview = (it.id === "mot_ik_2bone");
    var scene = buildScene({
      emptyTemplate: isTemplate || isEmptyRigPreview,
      photoOnly: !isTemplate && !isText && !isTransformCard && !isCardStyle && !isFloatCutoutVfx,
      isBoxCard: (isTransformCard && it.category === "Motion & Rig" && it.id !== "mot_audio_react" && !isEmptyRigPreview) || isCardStyle || isFloatCutoutVfx,
      noHeroText: it.id === "type_lower_third" || it.id === "type_word_pop_srt" || it.id === "type_gradient_glow_cap" || it.id === "type_kinetype_tumble_cascade" || it.id === "type_highlightr_wipe" || it.id === "cap_srt_timeline" || it.id === "cap_karaoke_highlight" || it.id === "cap_podcast_dual_sub",
      sampleFile: sample
    });

    if (isTemplate || isText || (it.category === "Motion & Rig" && !isCtiBurst) || (it.category === "Transitions" && !isCtiBurst && it.id.indexOf("trn_whip") < 0 && it.id.indexOf("trn_morph") < 0 && it.id !== "trn_flare_sweep_cut" && it.id !== "trn_light_sweep_wipe" && it.id !== "trn_whoosh_audio_whip")) {
      scene.comp.time = 0.06;
    } else {
      scene.comp.time = 0.50;
    }

    if (it.id === "mot_loop_pingpong" || it.id === "mot_snappy_ease" || it.id === "mot_elastic_expr") {
      scene.target.transform.position.setValueAtTime(0.08, [95, 200]);
      scene.target.transform.position.setValueAtTime(0.55, [225, 200]);
      scene.target.transform.scale.setValueAtTime(0.08, [72, 72]);
      scene.target.transform.scale.setValueAtTime(0.55, [106, 106]);
    }

    var times = isCtiBurst ? [0.22, 0.48, 0.52, 0.85] : [0.10, 0.35, 0.65, 0.95];
    try {
      if (it.id === "mot_audio_react") {
        var wave = scene.comp.layers.addSolid([1, 1, 1], "AudioWave", 320, 400, 1, 2.5);
        wave.effect.addProperty("ec.generate.audiowaveform");
      } else {
        it.apply();
      }
    } catch (err) {
      ok = false;
      writeLn("WARN [" + it.id + "]: " + err.message);
    }

    for (var f = 0; f < times.length; f++) {
      app.run("comp.saveFrameAs", { comp: scene.comp.id, path: itemDir + "/" + f + ".png", time: times[f] });
    }
  }

  var beforeRef = "/previews/_baseline.png";
  if (isTemplate) {
    beforeRef = "/previews/_baseline.png";
  } else if (isText) {
    beforeRef = "/previews/_baseline_text.png";
  } else if ((isTransformCard && it.category === "Motion & Rig" && it.id !== "mot_audio_react" && it.id !== "mot_ik_2bone") || isCardStyle || it.id === "vfx_long_shadow" || it.id === "vfx_rim_light_3d") {
    beforeRef = "/previews/_baseline_card.png";
  } else if (sample === "03_mountain_golden.jpg") {
    beforeRef = "/previews/_baseline_mountain.png";
  } else if (sample === "04_street_portrait.jpg") {
    beforeRef = "/previews/_baseline_portrait.png";
  } else if (sample === "06_dark_academia.jpg") {
    beforeRef = "/previews/_baseline_academia.png";
  }

  catalog.push({
    id: it.id,
    name: it.name,
    category: it.category,
    kind: it.kind,
    role: it.role || it.category,
    desc: it.desc,
    guide: it.guide || {},
    schema: it.schema || [],
    beforeFrame: beforeRef,
    ok: ok,
    frames: framePaths
  });
}

writeLn("CATALOG_JSON_START");
writeLn(JSON.stringify(catalog));
writeLn("CATALOG_JSON_END");
`;

const idMatches = [...studioCore.matchAll(/\n\s{6}id:\s*"([^"]+)"/g)].map((x) => x[1]);
for (const id of idMatches) {
  fs.mkdirSync(path.join(PREVIEWS_DIR, id), { recursive: true });
}

fs.writeFileSync(GEN_JSX, previewScript, "utf8");

console.log(`Rendering 4:5 real-footage previews for ${idMatches.length} presets via EffectCraft CLI...`);
const res = spawnSync(CLI_EXE, ["--empty", "script", GEN_JSX], {
  cwd: ROOT,
  encoding: "utf8",
  maxBuffer: 16 * 1024 * 1024
});

if (res.status !== 0) {
  console.error("Preview generation failed:\n", res.stdout, res.stderr);
  process.exit(res.status ?? 1);
}

const catMatch = res.stdout.match(/CATALOG_JSON_START\r?\n([\s\S]*?)\r?\nCATALOG_JSON_END/);
if (!catMatch) {
  console.error("Missing CATALOG_JSON output:\n", res.stdout);
  process.exit(1);
}

let catalog = JSON.parse(catMatch[1]);
if (onlySet && fs.existsSync(CATALOG_PATH)) {
  const prev = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  const prevById = new Map(prev.map((x) => [x.id, x]));
  catalog = catalog.map((x) => {
    const old = prevById.get(x.id);
    return (!onlySet.has(x.id) && old) ? { ...x, schema: old.schema || x.schema, frames: old.frames || x.frames, ok: old.ok } : x;
  });
}
fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2), "utf8");
console.log(`Generated ${catalog.length} real 4:5 previews -> ${CATALOG_PATH}`);
