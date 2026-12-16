/**
 * Zero-dependency SVG parser converting vector logos/icons into normalized
 * EffectCraft-ready polygon/polyline shape descriptors.
 */

const NAMED_COLORS = {
  black: "#000000",
  white: "#FFFFFF",
  red: "#EF4444",
  green: "#22C55E",
  blue: "#3B82F6",
  yellow: "#FACC15",
  cyan: "#06B6D4",
  magenta: "#D946EF",
  orange: "#F97316",
  purple: "#A855F7",
  pink: "#EC4899",
  gray: "#94A3B8",
  grey: "#94A3B8",
  silver: "#CBD5E1",
  navy: "#1E3A8A",
  teal: "#14B8A6",
  lime: "#84CC16",
  gold: "#EAB308"
};

export function normalizeSvgColor(raw, fallback = null) {
  if (raw === undefined || raw === null) return fallback;
  const s = String(raw).trim();
  if (!s || s.toLowerCase() === "none" || s.toLowerCase() === "transparent") return false;
  if (s.toLowerCase() === "currentcolor") return fallback || "#FFFFFF";
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return ("#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
  }
  const rgbM = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgbM) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(Number(n)))).toString(16).padStart(2, "0");
    return ("#" + toHex(rgbM[1]) + toHex(rgbM[2]) + toHex(rgbM[3])).toUpperCase();
  }
  const named = NAMED_COLORS[s.toLowerCase()];
  if (named) return named;
  return fallback;
}

function parseAttrs(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrStr)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : (m[3] || "");
  }
  if (attrs.style) {
    for (const part of attrs.style.split(";")) {
      const idx = part.indexOf(":");
      if (idx > 0) {
        const k = part.slice(0, idx).trim().toLowerCase();
        const v = part.slice(idx + 1).trim();
        if (k && attrs[k] === undefined) attrs[k] = v;
      }
    }
  }
  return attrs;
}

function parseMatrixTransform(str, parentMat = [1, 0, 0, 1, 0, 0]) {
  if (!str) return parentMat;
  let mat = parentMat.slice();
  const mult = (a, b) => [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5]
  ];
  const fnRe = /(translate|scale|rotate|matrix)\s*\(([^)]+)\)/gi;
  let m;
  while ((m = fnRe.exec(str)) !== null) {
    const fn = m[1].toLowerCase();
    const nums = (m[2].match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || []).map(Number);
    if (fn === "translate") {
      mat = mult(mat, [1, 0, 0, 1, nums[0] || 0, nums[1] || 0]);
    } else if (fn === "scale") {
      const sx = nums[0] !== undefined ? nums[0] : 1;
      const sy = nums[1] !== undefined ? nums[1] : sx;
      mat = mult(mat, [sx, 0, 0, sy, 0, 0]);
    } else if (fn === "rotate" && nums.length >= 1) {
      const rad = (nums[0] * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      if (nums.length >= 3) {
        mat = mult(mat, [1, 0, 0, 1, nums[1], nums[2]]);
        mat = mult(mat, [c, s, -s, c, 0, 0]);
        mat = mult(mat, [1, 0, 0, 1, -nums[1], -nums[2]]);
      } else {
        mat = mult(mat, [c, s, -s, c, 0, 0]);
      }
    } else if (fn === "matrix" && nums.length >= 6) {
      mat = mult(mat, nums.slice(0, 6));
    }
  }
  return mat;
}

function applyMat(mat, x, y) {
  return [mat[0] * x + mat[2] * y + mat[4], mat[1] * x + mat[3] * y + mat[5]];
}

function sampleCubic(p0, p1, p2, p3, steps = 8) {
  const out = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    out.push([x, y]);
  }
  return out;
}

function sampleQuad(p0, p1, p2, steps = 6) {
  const out = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]
    ]);
  }
  return out;
}

function sampleArc(p0, rxIn, ryIn, xRotDeg, largeArc, sweep, x, y, steps = 10) {
  if (p0[0] === x && p0[1] === y) return [];
  if (rxIn === 0 || ryIn === 0) return [[x, y]];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  const phi = (xRotDeg * Math.PI) / 180;
  const cPhi = Math.cos(phi);
  const sPhi = Math.sin(phi);
  const dx2 = (p0[0] - x) / 2;
  const dy2 = (p0[1] - y) / 2;
  const x1p = cPhi * dx2 + sPhi * dy2;
  const y1p = -sPhi * dx2 + cPhi * dy2;
  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;
  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const sc = Math.sqrt(lambda);
    rx *= sc;
    ry *= sc;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq);
  const den = rx2 * y1pSq + ry2 * x1pSq || 1e-9;
  const sign = (largeArc === sweep) ? -1 : 1;
  const coef = sign * Math.sqrt(num / den);
  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);
  const cx = cPhi * cxp - sPhi * cyp + (p0[0] + x) / 2;
  const cy = sPhi * cxp + cPhi * cyp + (p0[1] + y) / 2;

  const vecAngle = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
    const a = Math.acos(Math.max(-1, Math.min(1, dot / len)));
    return (ux * vy - uy * vx) < 0 ? -a : a;
  };
  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep && dTheta < 0) dTheta += Math.PI * 2;

  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = theta1 + (dTheta * i) / steps;
    const px = rx * Math.cos(t);
    const py = ry * Math.sin(t);
    pts.push([cx + cPhi * px - sPhi * py, cy + sPhi * px + cPhi * py]);
  }
  return pts;
}

function tokenizeSvgPath(d) {
  const tokens = [];
  const re = /([a-zA-Z])|([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/g;
  let m;
  while ((m = re.exec(d || "")) !== null) {
    if (m[1]) tokens.push({ type: "cmd", v: m[1] });
    else tokens.push({ type: "num", v: Number(m[2]) });
  }
  return tokens;
}

export function parseSvgPathData(d) {
  const tokens = tokenizeSvgPath(d);
  const subpaths = [];
  let cur = null;
  let cx = 0, cy = 0;
  let sx = 0, sy = 0;
  let lastCmd = "";
  let prevCtrl = null;
  let i = 0;

  const flush = (closed = false) => {
    if (cur && cur.points.length >= 2) {
      cur.closed = closed || cur.closed;
      subpaths.push(cur);
    }
    cur = null;
  };
  const nextNum = () => (i < tokens.length && tokens[i].type === "num" ? tokens[i++].v : 0);
  const hasNum = () => i < tokens.length && tokens[i].type === "num";

  let cmd = "";
  while (i < tokens.length) {
    if (tokens[i].type === "cmd") {
      cmd = tokens[i++].v;
    } else if (!cmd) {
      i++;
      continue;
    }

    if (cmd === "Z" || cmd === "z") {
      flush(true);
      cx = sx; cy = sy;
      lastCmd = cmd;
      prevCtrl = null;
      cmd = "";
      continue;
    }

    if (cmd === "M" || cmd === "m") {
      flush(false);
      const x = nextNum() + (cmd === "m" ? cx : 0);
      const y = nextNum() + (cmd === "m" ? cy : 0);
      cx = x; cy = y; sx = x; sy = y;
      cur = { points: [[cx, cy]], closed: false };
      prevCtrl = null;
      lastCmd = cmd;
      cmd = cmd === "m" ? "l" : "L";
      continue;
    }

    if (!cur) cur = { points: [[cx, cy]], closed: false };
    if (!hasNum()) { cmd = ""; continue; }

    if (cmd === "L" || cmd === "l") {
      const x = nextNum() + (cmd === "l" ? cx : 0);
      const y = nextNum() + (cmd === "l" ? cy : 0);
      cx = x; cy = y;
      cur.points.push([cx, cy]);
      prevCtrl = null;
    } else if (cmd === "H" || cmd === "h") {
      cx = nextNum() + (cmd === "h" ? cx : 0);
      cur.points.push([cx, cy]);
      prevCtrl = null;
    } else if (cmd === "V" || cmd === "v") {
      cy = nextNum() + (cmd === "v" ? cy : 0);
      cur.points.push([cx, cy]);
      prevCtrl = null;
    } else if (cmd === "C" || cmd === "c") {
      const rel = cmd === "c";
      const x1 = nextNum() + (rel ? cx : 0);
      const y1 = nextNum() + (rel ? cy : 0);
      const x2 = nextNum() + (rel ? cx : 0);
      const y2 = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cur.points.push(...sampleCubic([cx, cy], [x1, y1], [x2, y2], [x, y], 8));
      prevCtrl = [x2, y2];
      cx = x; cy = y;
    } else if (cmd === "S" || cmd === "s") {
      const rel = cmd === "s";
      const rx1 = (lastCmd === "C" || lastCmd === "c" || lastCmd === "S" || lastCmd === "s") && prevCtrl
        ? 2 * cx - prevCtrl[0] : cx;
      const ry1 = (lastCmd === "C" || lastCmd === "c" || lastCmd === "S" || lastCmd === "s") && prevCtrl
        ? 2 * cy - prevCtrl[1] : cy;
      const x2 = nextNum() + (rel ? cx : 0);
      const y2 = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cur.points.push(...sampleCubic([cx, cy], [rx1, ry1], [x2, y2], [x, y], 8));
      prevCtrl = [x2, y2];
      cx = x; cy = y;
    } else if (cmd === "Q" || cmd === "q") {
      const rel = cmd === "q";
      const x1 = nextNum() + (rel ? cx : 0);
      const y1 = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cur.points.push(...sampleQuad([cx, cy], [x1, y1], [x, y], 6));
      prevCtrl = [x1, y1];
      cx = x; cy = y;
    } else if (cmd === "T" || cmd === "t") {
      const rel = cmd === "t";
      const rx1 = (lastCmd === "Q" || lastCmd === "q" || lastCmd === "T" || lastCmd === "t") && prevCtrl
        ? 2 * cx - prevCtrl[0] : cx;
      const ry1 = (lastCmd === "Q" || lastCmd === "q" || lastCmd === "T" || lastCmd === "t") && prevCtrl
        ? 2 * cy - prevCtrl[1] : cy;
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cur.points.push(...sampleQuad([cx, cy], [rx1, ry1], [x, y], 6));
      prevCtrl = [rx1, ry1];
      cx = x; cy = y;
    } else if (cmd === "A" || cmd === "a") {
      const rel = cmd === "a";
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const large = nextNum() ? 1 : 0;
      const sweep = nextNum() ? 1 : 0;
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cur.points.push(...sampleArc([cx, cy], rx, ry, rot, large, sweep, x, y, 10));
      cx = x; cy = y;
      prevCtrl = null;
    } else {
      break;
    }
    lastCmd = cmd;
  }
  flush(false);
  return subpaths;
}

export function parseSvgToShapes(svgText, options = {}) {
  const raw = String(svgText || "").trim();
  if (!raw || !/<svg[\s>]/i.test(raw)) {
    throw new Error("Input does not contain a valid <svg> root element.");
  }

  const targetSizePx = Math.max(60, Math.min(1800, Number(options.targetSizePx) || 520));
  const maxShapes = Math.max(1, Math.min(96, Number(options.maxShapes) || 64));

  const svgOpenM = raw.match(/<svg\b([^>]*)>/i);
  const svgAttrs = parseAttrs(svgOpenM ? svgOpenM[1] : "");
  let vbW = parseFloat(svgAttrs.width) || 512;
  let vbH = parseFloat(svgAttrs.height) || 512;
  if (svgAttrs.viewbox) {
    const vbNums = svgAttrs.viewbox.trim().split(/[\s,]+/).map(Number);
    if (vbNums.length >= 4 && vbNums[2] > 0 && vbNums[3] > 0) {
      vbW = vbNums[2];
      vbH = vbNums[3];
    }
  }

  // Walk tags linearly maintaining stack of group inherited attributes and transforms
  const stack = [{
    fill: svgAttrs.fill !== undefined ? normalizeSvgColor(svgAttrs.fill, "#FFFFFF") : "#FFFFFF",
    stroke: svgAttrs.stroke !== undefined ? normalizeSvgColor(svgAttrs.stroke, false) : false,
    strokeWidth: parseFloat(svgAttrs["stroke-width"]) || 0,
    mat: [1, 0, 0, 1, 0, 0],
    skip: false
  }];

  const rawShapes = [];
  const tagRe = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)([^>]*)(\/?)>/g;
  let tm;
  while ((tm = tagRe.exec(raw)) !== null) {
    if (!tm[2]) continue;
    const isClose = tm[1] === "/";
    const tag = tm[2].toLowerCase();
    const selfClose = tm[4] === "/";

    if (isClose) {
      if ((tag === "g" || tag === "defs" || tag === "clippath" || tag === "mask" || tag === "symbol") && stack.length > 1) {
        stack.pop();
      }
      continue;
    }

    const parent = stack[stack.length - 1];
    const a = parseAttrs(tm[3] || "");

    if (tag === "defs" || tag === "clippath" || tag === "mask" || tag === "symbol") {
      if (!selfClose) {
        stack.push({ ...parent, skip: true });
      }
      continue;
    }

    const fill = a.fill !== undefined ? normalizeSvgColor(a.fill, parent.fill) : parent.fill;
    const stroke = a.stroke !== undefined ? normalizeSvgColor(a.stroke, false) : parent.stroke;
    const sw = a["stroke-width"] !== undefined ? (parseFloat(a["stroke-width"]) || 2) : (stroke ? (parent.strokeWidth || 2) : 0);
    const mat = a.transform ? parseMatrixTransform(a.transform, parent.mat) : parent.mat;

    if (tag === "g") {
      if (!selfClose) {
        stack.push({ fill, stroke, strokeWidth: sw, mat, skip: parent.skip });
      }
      continue;
    }

    if (parent.skip) continue;
    if (rawShapes.length >= maxShapes) break;

    const pushPoly = (pts, closed, suffix) => {
      if (!pts || pts.length < 2) return;
      if (fill === false && stroke === false) return;
      const mapped = pts.slice(0, 360).map(([x, y]) => applyMat(mat, x, y));
      rawShapes.push({
        name: a.id || `${tag}_${rawShapes.length + 1}${suffix || ""}`,
        points: mapped,
        closed: Boolean(closed),
        fill: fill === false ? false : (fill || "#FFFFFF"),
        stroke: stroke === false ? false : (stroke || false),
        strokeWidth: sw
      });
    };

    if (tag === "path" && a.d) {
      const subs = parseSvgPathData(a.d);
      subs.forEach((sp, idx) => pushPoly(sp.points, sp.closed, subs.length > 1 ? `_p${idx + 1}` : ""));
    } else if (tag === "rect") {
      const x = parseFloat(a.x) || 0;
      const y = parseFloat(a.y) || 0;
      const w = parseFloat(a.width) || 0;
      const h = parseFloat(a.height) || 0;
      if (w > 0 && h > 0) {
        const rx = Math.min(w * 0.5, parseFloat(a.rx || a.ry) || 0);
        const ry = Math.min(h * 0.5, parseFloat(a.ry || a.rx) || 0);
        if (rx > 0.5 || ry > 0.5) {
          const pts = [];
          const corners = [
            [x + w - rx, y + ry, -Math.PI / 2, 0],
            [x + w - rx, y + h - ry, 0, Math.PI / 2],
            [x + rx, y + h - ry, Math.PI / 2, Math.PI],
            [x + rx, y + ry, Math.PI, Math.PI * 1.5]
          ];
          for (const [cx, cy, a0, a1] of corners) {
            for (let s = 0; s <= 4; s++) {
              const ang = a0 + ((a1 - a0) * s) / 4;
              pts.push([cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry]);
            }
          }
          pushPoly(pts, true);
        } else {
          pushPoly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true);
        }
      }
    } else if (tag === "circle") {
      const cx = parseFloat(a.cx) || 0;
      const cy = parseFloat(a.cy) || 0;
      const r = parseFloat(a.r) || 0;
      if (r > 0) {
        const pts = [];
        for (let k = 0; k < 28; k++) {
          const ang = (k / 28) * Math.PI * 2;
          pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
        }
        pushPoly(pts, true);
      }
    } else if (tag === "ellipse") {
      const cx = parseFloat(a.cx) || 0;
      const cy = parseFloat(a.cy) || 0;
      const rx = parseFloat(a.rx) || 0;
      const ry = parseFloat(a.ry) || 0;
      if (rx > 0 && ry > 0) {
        const pts = [];
        for (let k = 0; k < 28; k++) {
          const ang = (k / 28) * Math.PI * 2;
          pts.push([cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry]);
        }
        pushPoly(pts, true);
      }
    } else if ((tag === "polygon" || tag === "polyline") && a.points) {
      const nums = (a.points.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || []).map(Number);
      const pts = [];
      for (let k = 0; k + 1 < nums.length; k += 2) pts.push([nums[k], nums[k + 1]]);
      pushPoly(pts, tag === "polygon");
    } else if (tag === "line") {
      const x1 = parseFloat(a.x1) || 0;
      const y1 = parseFloat(a.y1) || 0;
      const x2 = parseFloat(a.x2) || 0;
      const y2 = parseFloat(a.y2) || 0;
      pushPoly([[x1, y1], [x2, y2]], false);
    }
  }

  if (rawShapes.length === 0) {
    throw new Error("No convertible SVG paths or vector shapes found inside SVG.");
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const sh of rawShapes) {
    for (const [x, y] of sh.points) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const spanW = Math.max(1e-3, maxX - minX);
  const spanH = Math.max(1e-3, maxY - minY);
  const scale = targetSizePx / Math.max(spanW, spanH);
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;

  const shapes = rawShapes.map((sh) => ({
    name: sh.name,
    closed: sh.closed,
    fill: sh.fill,
    stroke: sh.stroke,
    strokeWidth: sh.strokeWidth > 0 ? Math.max(1, Math.round(sh.strokeWidth * scale * 10) / 10) : 0,
    points: sh.points.map(([x, y]) => [
      Math.round((x - midX) * scale * 10) / 10,
      Math.round((y - midY) * scale * 10) / 10
    ])
  }));

  return {
    viewBoxWidth: vbW,
    viewBoxHeight: vbH,
    normalizedWidth: Math.round(spanW * scale),
    normalizedHeight: Math.round(spanH * scale),
    shapes
  };
}
