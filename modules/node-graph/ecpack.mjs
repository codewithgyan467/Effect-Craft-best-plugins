import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { GENERATED_DIR, SFX_DIR } from "../../gateway/control-queue.mjs";

const MAX_ZIP_ENTRIES = 64;
const MAX_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function isSafeArchivePath(entryName) {
  const raw = String(entryName || "");
  if (!raw || raw.includes("\0") || raw.includes("\\")) return false;
  if (raw.startsWith("/") || /^[A-Za-z]:/.test(raw)) return false;
  const parts = raw.split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) return false;
  return true;
}

export function validateDagGraph(graph) {
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  const nodeMap = new Map();
  for (const n of nodes) {
    if (!n || typeof n.id !== "string" || !n.id) {
      throw new Error("Every node must have a string id.");
    }
    if (nodeMap.has(n.id)) {
      throw new Error(`Duplicate node id: ${n.id}`);
    }
    nodeMap.set(n.id, n);
  }

  const adj = new Map();
  const inDeg = new Map();
  for (const id of nodeMap.keys()) {
    adj.set(id, []);
    inDeg.set(id, 0);
  }

  for (const e of edges) {
    if (!e || !nodeMap.has(e.from) || !nodeMap.has(e.to)) {
      throw new Error(`Edge references missing node: ${JSON.stringify(e)}`);
    }
    if (e.from === e.to) {
      throw new Error(`Self-loop cycle detected on node "${e.from}".`);
    }
    adj.get(e.from).push(e.to);
    inDeg.set(e.to, inDeg.get(e.to) + 1);
  }

  // Kahn's topological sort
  const q = [];
  for (const [id, deg] of inDeg.entries()) {
    if (deg === 0) q.push(id);
  }
  const topoOrder = [];
  while (q.length > 0) {
    const cur = q.shift();
    topoOrder.push(cur);
    for (const nxt of adj.get(cur)) {
      const nd = inDeg.get(nxt) - 1;
      inDeg.set(nxt, nd);
      if (nd === 0) q.push(nxt);
    }
  }

  if (topoOrder.length !== nodeMap.size) {
    throw new Error("Cycle detected in FX Node Graph (must remain a strict DAG).");
  }

  return { ok: true, topoOrder, nodeCount: nodes.length, edgeCount: edges.length };
}

export function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const ent of entries) {
    if (!isSafeArchivePath(ent.name)) {
      throw new Error(`Unsafe zip entry name rejected: ${ent.name}`);
    }
    const nameBuf = Buffer.from(ent.name, "utf8");
    const raw = Buffer.isBuffer(ent.data) ? ent.data : Buffer.from(String(ent.data), "utf8");
    const crc = crc32(raw);
    const compressed = zlib.deflateRawSync(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

export function readZipBuffer(zipBuf) {
  if (!Buffer.isBuffer(zipBuf) || zipBuf.length < 22) {
    throw new Error("Invalid .ecpack ZIP container.");
  }
  const entries = new Map();
  let pos = 0;
  let totalSize = 0;

  // Read central directory via End of Central Directory record so data descriptors / sizes are exact
  let eocdPos = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65560); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) throw new Error("Missing ZIP end-of-central-directory marker.");
  const entryCount = zipBuf.readUInt16LE(eocdPos + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdPos + 16);
  if (entryCount > MAX_ZIP_ENTRIES) {
    throw new Error(`Too many files inside .ecpack (max ${MAX_ZIP_ENTRIES}).`);
  }

  pos = cdOffset;
  for (let idx = 0; idx < entryCount; idx++) {
    if (pos + 46 > zipBuf.length || zipBuf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error("Corrupt ZIP central directory.");
    }
    const method = zipBuf.readUInt16LE(pos + 10);
    const expectedCrc = zipBuf.readUInt32LE(pos + 16);
    const compSize = zipBuf.readUInt32LE(pos + 20);
    const uncompSize = zipBuf.readUInt32LE(pos + 24);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localOff = zipBuf.readUInt32LE(pos + 42);
    const name = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    pos += 46 + nameLen + extraLen + commentLen;

    if (!isSafeArchivePath(name)) {
      throw new Error(`Rejected unsafe path inside .ecpack: "${name}"`);
    }
    totalSize += uncompSize;
    if (totalSize > MAX_UNCOMPRESSED_BYTES) {
      throw new Error(".ecpack exceeds 25 MB uncompressed limit.");
    }
    if (localOff + 30 > zipBuf.length || zipBuf.readUInt32LE(localOff) !== 0x04034b50) {
      throw new Error(`Invalid local header for ${name}`);
    }
    const lNameLen = zipBuf.readUInt16LE(localOff + 26);
    const lExtraLen = zipBuf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const compSlice = zipBuf.subarray(dataStart, dataStart + compSize);

    let outData;
    if (method === 0) {
      outData = Buffer.from(compSlice);
    } else if (method === 8) {
      outData = zlib.inflateRawSync(compSlice);
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);
    }
    if (crc32(outData) !== expectedCrc) {
      throw new Error(`CRC32 checksum mismatch for ${name}`);
    }
    entries.set(name, outData);
  }
  return entries;
}

export function exportEcpackBundle({
  name = "Studio Custom Pack",
  author = "EffectCraft Creator",
  description = "Open EffectCraft Studio node chain & template bundle",
  graph,
  brandKit = null,
  sfxFiles = [],
  previewPngBase64 = "",
  ecprojFragment = null
}) {
  const dagCheck = validateDagGraph(graph);
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "studio_pack";
  const stamp = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const fileName = `${slug}-${stamp}.ecpack`;
  const outPath = path.join(GENERATED_DIR, fileName);

  const manifest = {
    schemaVersion: "1.0.0",
    format: "ecpack",
    id: `${slug}_${stamp}`,
    name,
    author,
    description,
    createdAt: new Date().toISOString(),
    topoOrder: dagCheck.topoOrder,
    files: ["pack.manifest.json", "graph.json"]
  };

  const entries = [];
  entries.push({ name: "graph.json", data: JSON.stringify(graph, null, 2) });

  if (brandKit) {
    manifest.files.push("brand-kit.json");
    entries.push({ name: "brand-kit.json", data: JSON.stringify(brandKit, null, 2) });
  }

  for (const sfxName of sfxFiles) {
    const clean = path.basename(String(sfxName || ""));
    if (!clean.endsWith(".wav")) continue;
    const sfxPath = path.join(SFX_DIR, clean);
    if (fs.existsSync(sfxPath)) {
      const arcName = `sfx/${clean}`;
      manifest.files.push(arcName);
      entries.push({ name: arcName, data: fs.readFileSync(sfxPath) });
    }
  }

  if (previewPngBase64) {
    const cleanB64 = String(previewPngBase64).replace(/^data:[^;]+;base64,/, "");
    if (cleanB64) {
      manifest.files.push("preview_4x5.png");
      entries.push({ name: "preview_4x5.png", data: Buffer.from(cleanB64, "base64") });
    }
  }

  if (ecprojFragment) {
    manifest.files.push("template-fragment.ecproj");
    entries.push({ name: "template-fragment.ecproj", data: JSON.stringify(ecprojFragment, null, 2) });
  }

  entries.unshift({ name: "pack.manifest.json", data: JSON.stringify(manifest, null, 2) });
  const zipBuf = buildZipBuffer(entries);
  fs.writeFileSync(outPath, zipBuf);

  return {
    ok: true,
    fileName,
    outputPath: outPath.replace(/\\/g, "/"),
    bytes: zipBuf.length,
    manifest
  };
}

export function importEcpackBundle(buffer) {
  const entries = readZipBuffer(buffer);
  if (!entries.has("pack.manifest.json") || !entries.has("graph.json")) {
    throw new Error("Invalid .ecpack: missing pack.manifest.json or graph.json.");
  }
  const manifest = JSON.parse(entries.get("pack.manifest.json").toString("utf8"));
  if (!manifest || manifest.format !== "ecpack" || !manifest.id || !manifest.name) {
    throw new Error("Invalid pack.manifest.json schema.");
  }
  const graph = JSON.parse(entries.get("graph.json").toString("utf8"));
  const dag = validateDagGraph(graph);

  let brandKit = null;
  if (entries.has("brand-kit.json")) {
    brandKit = JSON.parse(entries.get("brand-kit.json").toString("utf8"));
  }
  let ecprojFragment = null;
  if (entries.has("template-fragment.ecproj")) {
    ecprojFragment = JSON.parse(entries.get("template-fragment.ecproj").toString("utf8"));
  }

  const sfxNames = [];
  for (const [k] of entries.entries()) {
    if (k.startsWith("sfx/")) sfxNames.push(path.basename(k));
  }

  return {
    ok: true,
    manifest,
    graph,
    dag,
    brandKit,
    sfxNames,
    hasPreview: entries.has("preview_4x5.png"),
    hasEcprojFragment: Boolean(ecprojFragment)
  };
}
