import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SRC_DIR = path.join(import.meta.dirname, "src");
const GEN_DIR = path.join(ROOT, ".build-wasm-gen", "abi2");
const DIST_ABI2 = path.join(ROOT, "dist", "Plug-ins-ABI2");
const ASC_JS = path.join(ROOT, "node_modules", "assemblyscript", "bin", "asc.js");

fs.mkdirSync(GEN_DIR, { recursive: true });
fs.mkdirSync(DIST_ABI2, { recursive: true });

const manifests = fs.readdirSync(SRC_DIR).filter((f) => f.endsWith(".manifest.json")).sort();
if (manifests.length === 0) {
  console.error("No ABI-2 .manifest.json files found in", SRC_DIR);
  process.exit(1);
}

const libraryEntries = [];

for (const mfName of manifests) {
  const baseName = mfName.replace(/\.manifest\.json$/, "");
  const tsPath = path.join(SRC_DIR, `${baseName}.ts`);
  const mfPath = path.join(SRC_DIR, mfName);
  if (!fs.existsSync(tsPath)) {
    console.error(`Missing ABI-2 effect source for ${mfName}: ${tsPath}`);
    process.exit(1);
  }

  const manifestObj = JSON.parse(fs.readFileSync(mfPath, "utf8"));
  const manifestStr = JSON.stringify(manifestObj);
  const manifestBytes = Array.from(Buffer.from(manifestStr, "utf8"));
  if (manifestBytes.length >= 65536) {
    throw new Error(`Manifest too large: ${mfName}`);
  }

  const entryFile = path.join(GEN_DIR, `${baseName}.entry.ts`);
  const relEffect = path.relative(GEN_DIR, path.join(SRC_DIR, baseName)).replace(/\\/g, "/");
  const relCommon = path.relative(GEN_DIR, path.join(import.meta.dirname, "common", "ec_abi2")).replace(/\\/g, "/");

  const wrapper = `// Auto-generated ABI-2 build entry for ${manifestObj.id}
export { ec_api_version, ec_alloc, ec_set_temporal_frames } from "${relCommon}";
export { ec_render, ec_render_temporal } from "${relEffect}";
export function ecAbort(_msg: usize, _file: usize, _line: u32, _col: u32): void { unreachable(); }

const MANIFEST_BYTES: usize = memory.data<u8>([${manifestBytes.join(",")}]);
const MANIFEST_LEN: i32 = ${manifestBytes.length};

export function ec_manifest_ptr(): i32 {
  return MANIFEST_BYTES as i32;
}

export function ec_manifest_len(): i32 {
  return MANIFEST_LEN;
}
`;
  fs.writeFileSync(entryFile, wrapper, "utf8");

  const outWasm = path.join(DIST_ABI2, `${manifestObj.id}.wasm`);
  const relEntry = path.relative(ROOT, entryFile).replace(/\\/g, "/");
  const relCommonAbort = "modules/wasm-abi2/common/ec_abi2/ecAbort";

  const res = spawnSync(
    process.execPath,
    [
      ASC_JS,
      relEntry,
      "-o",
      outWasm,
      "--runtime",
      "stub",
      "--noAssert",
      "--optimizeLevel",
      "3",
      "--shrinkLevel",
      "1",
      "--use",
      `abort=${relCommonAbort}`,
      "--exportStart",
      ""
    ],
    {
      cwd: ROOT,
      encoding: "utf8"
    }
  );

  if (res.status !== 0) {
    console.error(`Failed compiling ABI-2 ${baseName}:\n${res.stdout}\n${res.stderr}`);
    process.exit(res.status ?? 1);
  }

  const wasmBytes = fs.readFileSync(outWasm);
  const mod = new WebAssembly.Module(wasmBytes);
  const imports = WebAssembly.Module.imports(mod);
  if (imports.length > 0) {
    console.error(`ERROR: ${manifestObj.id}.wasm has forbidden imports:`, imports);
    process.exit(1);
  }
  const exportsSet = new Set(WebAssembly.Module.exports(mod).map((e) => e.name));
  const reqExports = [
    "memory",
    "ec_api_version",
    "ec_manifest_ptr",
    "ec_manifest_len",
    "ec_alloc",
    "ec_render",
    "ec_render_temporal",
    "ec_set_temporal_frames"
  ];
  for (const req of reqExports) {
    if (!exportsSet.has(req)) {
      console.error(`ERROR: ${manifestObj.id}.wasm missing required ABI-2 export: ${req}`);
      process.exit(1);
    }
  }

  const inst = new WebAssembly.Instance(mod, {});
  const apiVer = inst.exports.ec_api_version();
  if (apiVer !== 2) {
    console.error(`ERROR: ${manifestObj.id}.wasm ec_api_version() returned ${apiVer}, expected 2`);
    process.exit(1);
  }

  const sha256 = crypto.createHash("sha256").update(wasmBytes).digest("hex");
  libraryEntries.push({
    id: manifestObj.id,
    file: `${manifestObj.id}.wasm`,
    name: manifestObj.name,
    category: manifestObj.category,
    version: manifestObj.version,
    apiVersion: 2,
    temporal: manifestObj.temporal || { inputs: ["prev", "cur", "next"], radiusFrames: 1 },
    bytes: wasmBytes.length,
    sha256,
    zeroImports: true,
    exports: reqExports,
    params: manifestObj.params
  });

  console.log(`Built ABI-2 ${manifestObj.id}.wasm (${wasmBytes.length} bytes, 0 imports, api=2)`);
}

const libraryManifest = {
  schemaVersion: "1.0.0",
  libraryId: "effectcraft-studio-abi2-temporal",
  name: "EffectCraft Studio ABI-2 Temporal Shaders",
  minHostVersion: "0.26.0",
  abiVersion: 2,
  toolchain: "AssemblyScript 0.28.21 (--optimizeLevel 3 --runtime stub)",
  zeroImportsVerified: true,
  generatedAt: new Date().toISOString(),
  plugins: libraryEntries
};

fs.writeFileSync(
  path.join(DIST_ABI2, "plugin-library-manifest.json"),
  JSON.stringify(libraryManifest, null, 2) + "\n",
  "utf8"
);

console.log(`\nSuccessfully built ${libraryEntries.length} ABI-2 temporal WASM plug-in(s) into dist/Plug-ins-ABI2/`);
