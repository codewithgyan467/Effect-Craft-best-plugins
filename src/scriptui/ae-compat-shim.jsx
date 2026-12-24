// ===========================================================================
// Adobe After Effects Compatibility Shim (Strict ES3 ExtendScript)
// Allows EffectCraft Studio Hub presets, templates, shapes, text, masks,
// cameras, and built-in FX to run natively inside Adobe After Effects 2022-2025.
// When running inside EffectCraft, all calls delegate straight to app.run / effect.addProperty.
// ===========================================================================

var IS_AFTER_EFFECTS = false;
try {
  IS_AFTER_EFFECTS = (typeof app.run !== "function") ||
    (String(app.name || "").toLowerCase().indexOf("after effects") >= 0);
} catch (eHost) {
  IS_AFTER_EFFECTS = true;
}

var _AE_EC_MAP = {
  "ec.blur.gaussian": "ADBE Gaussian Blur 2",
  "ec.blur.directional": "ADBE Motion Blur",
  "ec.blur.cameralens": "ADBE Camera Lens Blur",
  "ec.color.exposure": "ADBE Exposure2",
  "ec.color.tint": "ADBE Tint",
  "ec.color.vignette": "CC Vignette",
  "ec.stylize.ccvignette": "CC Vignette",
  "ec.control.slider": "ADBE Slider Control",
  "ec.control.checkbox": "ADBE Checkbox Control",
  "ec.control.color": "ADBE Color Control",
  "ec.distort.cornerpin": "ADBE Corner Pin",
  "ec.distort.liquify": "ADBE Liquify",
  "ec.generate.fill": "ADBE Fill",
  "ec.generate.gradientramp": "ADBE Ramp",
  "ec.generate.grid": "ADBE Grid",
  "ec.generate.lensflare": "ADBE Lens Flare",
  "ec.generate.vegas": "ADBE Vegas",
  "ec.keying.lumakey": "ADBE Luma Key",
  "ec.matte.simplechoker": "ADBE Simple Choker",
  "ec.matte.refinesoft": "ADBE Refine Soft Matte",
  "ec.perspective.dropshadow": "ADBE Drop Shadow",
  "ec.stylize.glow": "ADBE Glo2",
  "ec.stylize.roughenedges": "ADBE Roughen Edges",
  "ec.stylize.motiontile": "ADBE Tile",
  "ec.text.timecode": "ADBE Numbers2",
  "ec.time.echo": "ADBE Echo",
  "ec.time.posterizetime": "ADBE Posterize Time",
  "ec.transition.linearwipe": "ADBE Linear Wipe",
  "ec.transition.ccradialscalewipe": "CC Radial ScaleWipe"
};

// Native AE built-in approximations for EffectCraft WASM shaders (AE cannot execute .wasm effects)
var _AE_ECFX_MAP = {
  "ecfx.deep-glow": "ADBE Glo2",
  "ecfx.kolder-glow": "ADBE Glo2",
  "ecfx.film-halation": "ADBE Glo2",
  "ecfx.saber-energy": "ADBE Glo2",
  "ecfx.glow-edge-neon": "ADBE Glo2",
  "ecfx.sapphire-glint": "ADBE Glo2",
  "ecfx.anamorphic-streak": "ADBE Glo2",
  "ecfx.light-sweep": "CC Light Sweep",
  "ecfx.cine-grade": "ADBE Exposure2",
  "ecfx.aces-linear-lab": "ADBE Exposure2",
  "ecfx.imax-emulsion-65mm": "ADBE Noise2",
  "ecfx.color-wheels-pro": "ADBE Exposure2",
  "ecfx.filmic-density": "ADBE Exposure2",
  "ecfx.hsl-curves": "ADBE HUE SATURATION",
  "ecfx.gradient-map": "ADBE Tint",
  "ecfx.halftone-duotone": "ADBE Tint",
  "ecfx.lut-3d-pro": "ADBE Exposure2",
  "ecfx.lens-bokeh": "ADBE Camera Lens Blur",
  "ecfx.cinema-lens-optics": "ADBE Optics Compensation",
  "ecfx.fisheye-lens": "ADBE Optics Compensation",
  "ecfx.arc-motion-blur": "ADBE Motion Blur",
  "ecfx.radial-blur": "ADBE Radial Blur",
  "ecfx.pro-morph-blur": "ADBE Gaussian Blur 2",
  "ecfx.motion-tile": "ADBE Tile",
  "ecfx.glass-refraction": "ADBE Turbulent Displace",
  "ecfx.liquid-wave-warp": "ADBE Wave Warp",
  "ecfx.liquid-morph": "ADBE Turbulent Displace",
  "ecfx.heat-haze-refract": "ADBE Turbulent Displace",
  "ecfx.slit-scan": "ADBE Wave Warp",
  "ecfx.greenscreen-matte": "ADBE Color Key",
  "ecfx.ibk-keyer-pro": "ADBE Color Key",
  "ecfx.matte-defringe": "ADBE Simple Choker",
  "ecfx.edge-extend-pro": "ADBE Simple Choker",
  "ecfx.spill-lightwrap": "ADBE Spill2",
  "ecfx.glitch-blocks": "ADBE Wave Warp",
  "ecfx.rgb-prism": "ADBE Shift Channels",
  "ecfx.film-damage-16mm": "ADBE Noise2",
  "ecfx.vhs-crt": "ADBE Noise2",
  "ecfx.dirty-lens": "ADBE Gaussian Blur 2",
  "ecfx.cosmo-beauty": "ADBE Gaussian Blur 2",
  "ecfx.pro-enhance": "ADBE Unsharp Mask2",
  "ecfx.pixel-mosaic-blur": "ADBE Mosaic",
  "ecfx.pixel-sorter": "ADBE Linear Wipe",
  "ecfx.burning-paper": "ADBE Linear Wipe",
  "ecfx.dust-disintegration": "ADBE Linear Wipe",
  "ecfx.shatter-glass": "ADBE Linear Wipe",
  "ecfx.grid-transition": "ADBE Linear Wipe",
  "ecfx.whip-flash": "ADBE Exposure2",
  "ecfx.long-shadow": "ADBE Drop Shadow",
  "ecfx.rim-light-3d": "ADBE Glo2",
  "ecfx.extrude-3d": "ADBE Drop Shadow",
  "ecfx.pencil-sketch": "ADBE Find Edges",
  "ecfx.risograph-print": "ADBE Noise2",
  "ecfx.paper-collage": "ADBE Roughen Edges",
  "ecfx.mirror-kaleido": "ADBE Mirror",
  "ecfx.crt-xp-bevel": "ADBE Bevel Alpha",
  "ecfx.thermal-vision": "ADBE Tint",
  "ecfx.ascii-matrix": "ADBE Mosaic",
  "ecfx.hologram-hud": "ADBE Venetian Blinds",
  "ecfx.sunburst-rays": "ADBE Radial Blur",
  "ecfx.fire-explosion": "ADBE Glo2",
  "ecfx.lightning-arc": "ADBE Lightning 2",
  "ecfx.smoke-mist": "ADBE Fractal Noise",
  "ecfx.particles-pro": "ADBE Fractal Noise",
  "ecfx.shockwave-blast": "ADBE Wave Warp",
  "ecfx.sling-portal": "ADBE Glo2",
  "ecfx.energy-shield-hex": "ADBE Grid",
  "ecfx.muzzle-flash-pro": "ADBE Lens Flare",
  "ecfx.studio-condensation": "ADBE Noise2",
  "ecfx.negative-xray": "ADBE Invert",
  "ecfx.oil-impasto": "ADBE Oil Paint"
};

function _aeToRgb01(val, fallback) {
  var fb = fallback || [1, 1, 1];
  if (val === undefined || val === null || val === false) return fb;
  if (val instanceof Array) {
    return [Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0];
  }
  var s = String(val).replace("#", "");
  if (s.length === 3) {
    s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
  }
  if (/^[0-9a-fA-F]{6}$/.test(s)) {
    return [
      parseInt(s.substr(0, 2), 16) / 255.0,
      parseInt(s.substr(2, 2), 16) / 255.0,
      parseInt(s.substr(4, 2), 16) / 255.0
    ];
  }
  return fb;
}

function _aeActiveComp() {
  var c = app.project ? app.project.activeItem : null;
  return (c && c instanceof CompItem) ? c : null;
}

function _aeFindLayer(comp, idOrName) {
  if (!comp || idOrName === undefined || idOrName === null) return null;
  var i;
  for (i = 1; i <= comp.numLayers; i++) {
    var l = comp.layer(i);
    if (l.id === idOrName || l.name === idOrName) return l;
  }
  return null;
}

function _aeLayerId(layer) {
  if (!layer) return null;
  try {
    if (layer.id !== undefined) return layer.id;
  } catch (ignore) {}
  return layer.index;
}

function _aeSafeAddMatch(fxGroup, matchName) {
  try {
    return fxGroup.addProperty(matchName);
  } catch (e1) {
    // Common AE legacy fallbacks
    if (matchName === "ADBE Gaussian Blur 2") {
      try { return fxGroup.addProperty("ADBE Gaussian Blur"); } catch (e2) {}
    } else if (matchName === "ADBE Exposure2") {
      try { return fxGroup.addProperty("ADBE Exposure"); } catch (e3) {}
    } else if (matchName === "ADBE Noise2") {
      try { return fxGroup.addProperty("ADBE Noise"); } catch (e4) {}
    } else if (matchName === "ADBE Unsharp Mask2") {
      try { return fxGroup.addProperty("ADBE Unsharp Mask"); } catch (e5) {}
    }
  }
  return null;
}

function studioAddEffect(layerOrGroup, id) {
  var fxGroup = layerOrGroup;
  try {
    if (layerOrGroup && layerOrGroup.effect) fxGroup = layerOrGroup.effect;
  } catch (ignore) {}
  if (!fxGroup) return null;
  if (!IS_AFTER_EFFECTS) {
    return fxGroup.addProperty(id);
  }
  var key = String(id || "");
  if (key.indexOf("ADBE ") === 0 || key.indexOf("CC ") === 0) {
    return _aeSafeAddMatch(fxGroup, key);
  }
  if (_AE_EC_MAP.hasOwnProperty(key)) {
    return _aeSafeAddMatch(fxGroup, _AE_EC_MAP[key]);
  }
  if (_AE_ECFX_MAP.hasOwnProperty(key)) {
    var mapped = _aeSafeAddMatch(fxGroup, _AE_ECFX_MAP[key]);
    if (mapped) {
      try { mapped.name = key.replace("ecfx.", "AE "); } catch (ignoreName) {}
    }
    return mapped;
  }
  if (key.indexOf("objectmatte") >= 0 || key.indexOf("rotobrush") >= 0) {
    return null;
  }
  try { return fxGroup.addProperty(key); } catch (eLast) { return null; }
}

function _aeMakeRectShape(w, h, cx, cy) {
  var s = new Shape();
  var hw = w * 0.5;
  var hh = h * 0.5;
  s.vertices = [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]];
  s.closed = true;
  return s;
}

function _aeMakeEllipseShape(w, h, cx, cy) {
  var s = new Shape();
  var rx = w * 0.5;
  var ry = h * 0.5;
  var k = 0.5522847498;
  s.vertices = [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
  s.inTangents = [[-rx * k, 0], [0, -ry * k], [rx * k, 0], [0, ry * k]];
  s.outTangents = [[rx * k, 0], [0, ry * k], [-rx * k, 0], [0, -ry * k]];
  s.closed = true;
  return s;
}

function _aeBlendMode(mode) {
  var m = String(mode || "normal").toLowerCase().replace(/[\s_-]+/g, "");
  if (m === "add" || m === "lineardodge") return BlendingMode.ADD;
  if (m === "screen") return BlendingMode.SCREEN;
  if (m === "multiply") return BlendingMode.MULTIPLY;
  if (m === "overlay") return BlendingMode.OVERLAY;
  if (m === "softlight") return BlendingMode.SOFT_LIGHT;
  if (m === "hardlight") return BlendingMode.HARD_LIGHT;
  if (m === "lighten") return BlendingMode.LIGHTEN;
  if (m === "darken") return BlendingMode.DARKEN;
  if (m === "difference") return BlendingMode.DIFFERENCE;
  if (m === "exclusion") return BlendingMode.EXCLUSION;
  if (m === "colordodge") return BlendingMode.COLOR_DODGE;
  if (m === "colorburn") return BlendingMode.COLOR_BURN;
  if (m === "hue") return BlendingMode.HUE;
  if (m === "saturation") return BlendingMode.SATURATION;
  if (m === "color") return BlendingMode.COLOR;
  if (m === "luminosity") return BlendingMode.LUMINOSITY;
  return BlendingMode.NORMAL;
}

function _aeNewText(comp, opts) {
  opts = opts || {};
  var l = comp.layers.addText(opts.text !== undefined ? String(opts.text) : "");
  if (opts.name) l.name = String(opts.name);
  try {
    var tdProp = l.property("ADBE Text Properties").property("ADBE Text Document");
    var td = tdProp.value;
    if (opts.size !== undefined) td.fontSize = Math.max(4, Number(opts.size) || 48);
    if (opts.font) {
      try {
        td.font = String(opts.font);
      } catch (eFont) {
        try { td.font = String(opts.font).replace(/\s+/g, ""); } catch (eFont2) {}
      }
    }
    if (opts.fill !== undefined && opts.fill !== false) {
      td.applyFill = true;
      td.fillColor = _aeToRgb01(opts.fill, [1, 1, 1]);
    }
    if (opts.applyStroke || (opts.stroke && Number(opts.strokeWidth) > 0)) {
      td.applyStroke = true;
      td.strokeColor = _aeToRgb01(opts.stroke, [0, 0, 0]);
      td.strokeWidth = Math.max(0.5, Number(opts.strokeWidth) || 2);
      if (opts.strokeOverFill !== undefined) td.strokeOverFill = !!opts.strokeOverFill;
    }
    if (opts.tracking !== undefined) td.tracking = Number(opts.tracking) || 0;
    if (opts.leading !== undefined) td.leading = Number(opts.leading) || 0;
    var j = String(opts.justify || "center").toLowerCase();
    if (j === "left") td.justification = ParagraphJustification.LEFT_JUSTIFY;
    else if (j === "right") td.justification = ParagraphJustification.RIGHT_JUSTIFY;
    else td.justification = ParagraphJustification.CENTER_JUSTIFY;
    tdProp.setValue(td);
  } catch (ignoreTd) {}
  if (opts.position && opts.position.length >= 2) {
    try { l.transform.position.setValue([Number(opts.position[0]) || 0, Number(opts.position[1]) || 0]); } catch (ignorePos) {}
  }
  if (opts.opacity !== undefined) {
    try { l.transform.opacity.setValue(Number(opts.opacity)); } catch (ignoreOp) {}
  }
  return { layer: _aeLayerId(l), name: l.name };
}

function _aeNewShape(comp, opts) {
  opts = opts || {};
  var l = comp.layers.addShape();
  if (opts.name) l.name = String(opts.name);
  var contents = l.property("ADBE Root Vectors Group");
  var grp = contents.addProperty("ADBE Vector Group");
  grp.name = opts.groupName || "Shape 1";
  var vecs = grp.property("ADBE Vectors Group");
  var kind = String(opts.kind || "rect").toLowerCase();
  var sz = opts.size || [240, 120];
  var sw = Number(sz[0]) || 240;
  var sh = Number(sz[1]) || 120;
  if (kind === "ellipse" || kind === "circle") {
    var el = vecs.addProperty("ADBE Vector Shape - Ellipse");
    el.property("ADBE Vector Ellipse Size").setValue([sw, sh]);
  } else if (kind === "polygon" || kind === "star") {
    var st = vecs.addProperty("ADBE Vector Shape - Star");
    try { st.property("ADBE Vector Star Type").setValue(kind === "star" ? 1 : 2); } catch (eSt) {}
    try { st.property("ADBE Vector Star Points").setValue(Number(opts.points) || (kind === "star" ? 5 : 6)); } catch (ePt) {}
    try { st.property("ADBE Vector Star Outer Radius").setValue(Math.max(sw, sh) * 0.5); } catch (eOr) {}
    if (kind === "star") {
      try { st.property("ADBE Vector Star Inner Radius").setValue(Math.max(sw, sh) * 0.25); } catch (eIr) {}
    }
  } else {
    var rc = vecs.addProperty("ADBE Vector Shape - Rect");
    rc.property("ADBE Vector Rect Size").setValue([sw, sh]);
    var rad = opts.radius !== undefined ? Number(opts.radius) : (kind === "rounded" ? Math.min(sw, sh) * 0.12 : 0);
    if (rad > 0) {
      try { rc.property("ADBE Vector Rect Roundness").setValue(rad); } catch (eRad) {}
    }
  }
  if (opts.fill !== false && opts.fill !== undefined && opts.fill !== null) {
    var fl = vecs.addProperty("ADBE Vector Graphic - Fill");
    fl.property("ADBE Vector Fill Color").setValue(_aeToRgb01(opts.fill, [1, 1, 1]));
    if (opts.fillOpacity !== undefined) fl.property("ADBE Vector Fill Opacity").setValue(Number(opts.fillOpacity));
  }
  if (opts.stroke && opts.stroke !== false && Number(opts.strokeWidth || 0) > 0) {
    var sk = vecs.addProperty("ADBE Vector Graphic - Stroke");
    sk.property("ADBE Vector Stroke Color").setValue(_aeToRgb01(opts.stroke, [1, 1, 1]));
    sk.property("ADBE Vector Stroke Width").setValue(Number(opts.strokeWidth) || 2);
  }
  if (opts.position && opts.position.length >= 2) {
    try { l.transform.position.setValue([Number(opts.position[0]) || 0, Number(opts.position[1]) || 0]); } catch (eP) {}
  }
  if (opts.opacity !== undefined) {
    try { l.transform.opacity.setValue(Number(opts.opacity)); } catch (eO) {}
  }
  return { layer: _aeLayerId(l), group: grp.name, name: l.name };
}

function _aeShapeNewPath(comp, opts) {
  opts = opts || {};
  var l = comp.layers.addShape();
  if (opts.name) l.name = String(opts.name);
  var contents = l.property("ADBE Root Vectors Group");
  var grp = contents.addProperty("ADBE Vector Group");
  grp.name = opts.groupName || "Path 1";
  var vecs = grp.property("ADBE Vectors Group");
  var pAtom = vecs.addProperty("ADBE Vector Shape - Group");
  var rawVerts = opts.vertices || [];
  var verts = [];
  var isCompSpace = String(opts.space || "comp").toLowerCase() === "comp";
  var ox = isCompSpace ? comp.width * 0.5 : 0;
  var oy = isCompSpace ? comp.height * 0.5 : 0;
  var i;
  for (i = 0; i < rawVerts.length; i++) {
    verts.push([(Number(rawVerts[i][0]) || 0) - ox, (Number(rawVerts[i][1]) || 0) - oy]);
  }
  var shp = new Shape();
  shp.vertices = verts;
  if (opts.inTangents && opts.inTangents.length === verts.length) shp.inTangents = opts.inTangents;
  if (opts.outTangents && opts.outTangents.length === verts.length) shp.outTangents = opts.outTangents;
  shp.closed = !!opts.closed;
  pAtom.property("ADBE Vector Shape").setValue(shp);

  if (opts.fill && opts.fill !== false) {
    var fl = vecs.addProperty("ADBE Vector Graphic - Fill");
    fl.property("ADBE Vector Fill Color").setValue(_aeToRgb01(opts.fill, [1, 1, 1]));
  }
  if (opts.stroke && opts.stroke !== false) {
    var sk = vecs.addProperty("ADBE Vector Graphic - Stroke");
    sk.property("ADBE Vector Stroke Color").setValue(_aeToRgb01(opts.stroke, [1, 1, 1]));
    sk.property("ADBE Vector Stroke Width").setValue(Math.max(0.5, Number(opts.strokeWidth) || 4));
    try { sk.property("ADBE Vector Stroke Line Cap").setValue(2); } catch (eCap) {}
  }
  return { layer: _aeLayerId(l), group: grp.name, name: l.name };
}

function _aeApplyTextPreset(comp, params) {
  var l = _aeFindLayer(comp, params.layer);
  if (!l || !l.property("ADBE Text Properties")) return { ok: false };
  var pName = String(params.preset || "fadeUpCharacters");
  var t0 = comp.time || 0;
  try {
    var anims = l.property("ADBE Text Properties").property("ADBE Text Animators");
    var anim = anims.addProperty("ADBE Text Animator");
    anim.name = "Studio " + pName;
    var props = anim.property("ADBE Text Animator Properties");
    var sel = anim.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    var startP = sel.property("ADBE Text Percent Start");
    if (pName === "trackingIn") {
      props.addProperty("ADBE Text Tracking Amount").setValue(45);
      props.addProperty("ADBE Text Opacity").setValue(0);
    } else if (pName === "blurIn") {
      props.addProperty("ADBE Text Blur").setValue([24, 24]);
      props.addProperty("ADBE Text Opacity").setValue(0);
    } else if (pName === "bounceInWords") {
      props.addProperty("ADBE Text Position 3D").setValue([0, 65, 0]);
      props.addProperty("ADBE Text Scale 3D").setValue([70, 70, 100]);
      props.addProperty("ADBE Text Opacity").setValue(0);
    } else {
      props.addProperty("ADBE Text Position 3D").setValue([0, 38, 0]);
      props.addProperty("ADBE Text Opacity").setValue(0);
    }
    startP.setValueAtTime(t0, 0);
    startP.setValueAtTime(t0 + 0.65, 100);
  } catch (ignoreAn) {}
  return { ok: true };
}

function studioRun(cmd, params) {
  if (!IS_AFTER_EFFECTS) {
    return app.run(cmd, params);
  }
  params = params || {};
  var comp = _aeActiveComp();
  var name = String(cmd || "");
  var i, l, layers;

  if (name === "effect.plugins.list") {
    var plugList = [];
    for (var pk in _AE_ECFX_MAP) {
      if (_AE_ECFX_MAP.hasOwnProperty(pk)) plugList.push({ id: pk, nativeFallback: _AE_ECFX_MAP[pk] });
    }
    return { plugins: plugList };
  }
  if (name === "effect.plugins.load") {
    return { loaded: 0, mode: "after-effects-native-fallback" };
  }
  if (name === "layer.newText" && comp) {
    return _aeNewText(comp, params);
  }
  if (name === "layer.newShape" && comp) {
    return _aeNewShape(comp, params);
  }
  if (name === "shape.newPath" && comp) {
    return _aeShapeNewPath(comp, params);
  }
  if (name === "layer.addShapeItem" && comp) {
    l = _aeFindLayer(comp, params.layer);
    if (l && String(params.kind) === "trim") {
      try {
        var grp = l.property("ADBE Root Vectors Group").property(1);
        var sub = grp ? grp.property("ADBE Vectors Group") : null;
        if (sub) {
          var tr = sub.addProperty("ADBE Vector Filter - Trim");
          return { ok: true, item: tr ? tr.name : "Trim Paths" };
        }
      } catch (eTr) {}
    }
    return { ok: false };
  }
  if (name === "layer.addMask" && comp) {
    l = _aeFindLayer(comp, params.layer);
    if (l) {
      try {
        var r = params.rect || [0, 0, comp.width * 0.5, comp.height * 0.5];
        var mg = l.property("ADBE Mask Parade");
        var m = mg.addProperty("ADBE Mask Atom");
        var kind = String(params.shape || "rect").toLowerCase();
        var cx = Number(r[0]) + Number(r[2]) * 0.5;
        var cy = Number(r[1]) + Number(r[3]) * 0.5;
        var shp = (kind === "ellipse" || kind === "circle")
          ? _aeMakeEllipseShape(Number(r[2]), Number(r[3]), cx, cy)
          : _aeMakeRectShape(Number(r[2]), Number(r[3]), cx, cy);
        m.property("ADBE Mask Shape").setValue(shp);
        return { ok: true, mask: m.name };
      } catch (eMsk) {}
    }
    return { ok: false };
  }
  if (name === "layer.newCamera" && comp) {
    try {
      var cam = comp.layers.addCamera(params.name || "Studio Camera", [comp.width * 0.5, comp.height * 0.5]);
      if (params.position && params.position.length >= 3) {
        cam.transform.position.setValue([Number(params.position[0]), Number(params.position[1]), Number(params.position[2])]);
      }
      if (params.pointOfInterest && params.pointOfInterest.length >= 3) {
        try { cam.transform.pointOfInterest.setValue(params.pointOfInterest); } catch (ePoi) {}
      }
      var focalMap = { "24mm": 1200, "28mm": 1400, "35mm": 1866, "50mm": 2666, "85mm": 4533 };
      if (params.preset && focalMap[params.preset]) {
        try { cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(focalMap[params.preset]); } catch (eZm) {}
      }
      return { layer: _aeLayerId(cam), name: cam.name };
    } catch (eCam) {}
    return { ok: false };
  }
  if (name === "camera.linkFocusToPoi" && comp) {
    var camL = _aeFindLayer(comp, params.camera);
    if (camL) {
      try {
        camL.property("ADBE Camera Options Group").property("ADBE Camera Focus Distance").expression =
          "length(toWorld([0,0,0]), transform.pointOfInterest);";
      } catch (eFoc) {}
    }
    return { ok: true };
  }
  if (name === "layer.setBlendMode" && comp) {
    layers = params.layers || [];
    var bm = _aeBlendMode(params.mode);
    for (i = 0; i < layers.length; i++) {
      l = _aeFindLayer(comp, layers[i]);
      if (l) {
        try { l.blendingMode = bm; } catch (eBm) {}
      }
    }
    return { ok: true };
  }
  if (name === "layer.style.add" && comp) {
    layers = params.layers || [];
    var st = String(params.style || "");
    for (i = 0; i < layers.length; i++) {
      l = _aeFindLayer(comp, layers[i]);
      if (!l) continue;
      if (st === "dropShadow") studioAddEffect(l, "ADBE Drop Shadow");
      else if (st === "outerGlow") studioAddEffect(l, "ADBE Glo2");
      else if (st === "bevelEmboss") studioAddEffect(l, "ADBE Bevel Alpha");
    }
    return { ok: true };
  }
  if (name === "layer.select" && comp) {
    for (i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
    layers = params.layers || [];
    for (i = 0; i < layers.length; i++) {
      l = _aeFindLayer(comp, layers[i]);
      if (l) l.selected = true;
    }
    return { ok: true };
  }
  if (name === "layer.applyTextPreset" && comp) {
    return _aeApplyTextPreset(comp, params);
  }
  if (name === "file.import") {
    var paths = params.paths || [];
    var imported = [];
    for (i = 0; i < paths.length; i++) {
      try {
        var fp = new File(paths[i]);
        if (fp.exists) {
          var item = app.project.importFile(new ImportOptions(fp));
          if (item) imported.push(item.id);
        }
      } catch (eImp) {}
    }
    return { items: imported };
  }
  if (name === "comp.addMarker" && comp) {
    try {
      var mv = new MarkerValue(String(params.comment || "Beat"));
      comp.markerProperty.setValueAtTime(Number(params.time) || 0, mv);
    } catch (eMk) {}
    return { ok: true };
  }
  if (name === "markers.list" && comp) {
    var out = [];
    try {
      var mp = comp.markerProperty;
      for (i = 1; i <= mp.numKeys; i++) out.push({ index: i, time: mp.keyTime(i), comment: mp.keyValue(i).comment });
    } catch (eMl) {}
    return { markers: out };
  }
  if (name === "markers.delete" && comp) {
    try {
      var mpD = comp.markerProperty;
      for (i = mpD.numKeys; i >= 1; i--) mpD.removeKey(i);
    } catch (eMd) {}
    return { ok: true };
  }
  if (name === "layer.freezeFrame" && comp) {
    layers = params.layers || [];
    for (i = 0; i < layers.length; i++) {
      l = _aeFindLayer(comp, layers[i]);
      if (l && l.canSetTimeRemapEnabled) {
        try {
          l.timeRemapEnabled = true;
          var tr = l.property("ADBE Time Remapping");
          var tv = tr.valueAtTime(comp.time, false);
          while (tr.numKeys > 0) tr.removeKey(1);
          tr.setValueAtTime(comp.time, tv);
        } catch (eFrz) {}
      }
    }
    return { ok: true };
  }
  if (name === "view.res.half" && comp) {
    try { comp.resolutionFactor = [2, 2]; } catch (eRh) {}
    return { ok: true };
  }
  if (name === "view.res.full" && comp) {
    try { comp.resolutionFactor = [1, 1]; } catch (eRf) {}
    return { ok: true };
  }
  if (name === "edit.undo") {
    try { app.executeCommand(16); } catch (eU) {}
    return { ok: true };
  }
  if (name === "roto.models") {
    return { models: [] };
  }
  if (name === "objectMatte.apply") {
    // AE uses its own native Roto Brush tool; return updated:false so callers apply a clean soft matte mask instead
    return { updated: false, note: "Use native After Effects Roto Brush tool for AI segmentation." };
  }
  if (name === "keys.easyEase") {
    try { app.executeCommand(app.findMenuCommandId("Easy Ease")); } catch (eEe) {}
    return { ok: true };
  }
  if (name === "keys.audioToKeyframes") {
    try { app.executeCommand(app.findMenuCommandId("Convert Audio to Keyframes")); } catch (eAtk) {}
    return { ok: true };
  }
  if (name === "track.camera") {
    try { app.executeCommand(app.findMenuCommandId("Track Camera")); } catch (eTc) {}
    return { ok: true };
  }
  return { ok: false, skipped: true, command: name };
}
