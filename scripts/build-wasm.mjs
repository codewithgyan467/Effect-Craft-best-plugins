import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const EFFECTS_DIR = path.join(ROOT, "src", "wasm", "effects");
const GEN_DIR = path.join(ROOT, ".build-wasm-gen");
const DIST_PLUGINS = path.join(ROOT, "dist", "Plug-ins");
const ASC_JS = path.join(ROOT, "node_modules", "assemblyscript", "bin", "asc.js");

fs.mkdirSync(GEN_DIR, { recursive: true });
fs.mkdirSync(DIST_PLUGINS, { recursive: true });

const manifests = fs.readdirSync(EFFECTS_DIR).filter((f) => f.endsWith(".manifest.json")).sort();
if (manifests.length === 0) {
  console.error("No .manifest.json files found in", EFFECTS_DIR);
  process.exit(1);
}

let okCount = 0;

for (const mfName of manifests) {
  const baseName = mfName.replace(/\.manifest\.json$/, "");
  const tsPath = path.join(EFFECTS_DIR, `${baseName}.ts`);
  const mfPath = path.join(EFFECTS_DIR, mfName);
  if (!fs.existsSync(tsPath)) {
    console.error(`Missing effect source for ${mfName}: ${tsPath}`);
    process.exit(1);
  }

  const manifestObj = JSON.parse(fs.readFileSync(mfPath, "utf8"));
  const manifestStr = JSON.stringify(manifestObj);
  const manifestBytes = Array.from(Buffer.from(manifestStr, "utf8"));
  if (manifestBytes.length >= 65536) {
    throw new Error(`Manifest too large: ${mfName}`);
  }

  const entryFile = path.join(GEN_DIR, `${baseName}.entry.ts`);
  const relEffect = path.relative(GEN_DIR, path.join(EFFECTS_DIR, baseName)).replace(/\\/g, "/");
  const relCommon = path.relative(GEN_DIR, path.join(ROOT, "src", "wasm", "common", "ec_abi")).replace(/\\/g, "/");

  const wrapper = `// Auto-generated build entry for ${manifestObj.id}
export { ec_api_version, ec_alloc } from "${relCommon}";
export { ec_render } from "${relEffect}";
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

  const outWasm = path.join(DIST_PLUGINS, `${manifestObj.id}.wasm`);
  const relEntry = path.relative(ROOT, entryFile).replace(/\\/g, "/");
  const relCommonAbort = `src/wasm/common/ec_abi/ecAbort`;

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
    console.error(`Failed compiling ${baseName}:\n${res.stdout}\n${res.stderr}`);
    process.exit(res.status ?? 1);
  }

  // Validate ABI contract: zero imports, required exports present
  const wasmBytes = fs.readFileSync(outWasm);
  const mod = new WebAssembly.Module(wasmBytes);
  const imports = WebAssembly.Module.imports(mod);
  if (imports.length > 0) {
    console.error(`ERROR: ${manifestObj.id}.wasm has forbidden imports:`, imports);
    process.exit(1);
  }
  const exportsSet = new Set(WebAssembly.Module.exports(mod).map((e) => e.name));
  for (const req of ["memory", "ec_api_version", "ec_manifest_ptr", "ec_manifest_len", "ec_alloc", "ec_render"]) {
    if (!exportsSet.has(req)) {
      console.error(`ERROR: ${manifestObj.id}.wasm missing required export: ${req}`);
      process.exit(1);
    }
  }

  okCount++;
  console.log(`Built ${manifestObj.id}.wasm (${wasmBytes.length} bytes, 0 imports)`);
}

console.log(`\nSuccessfully built ${okCount} EffectCraft WASM plug-in(s) into dist/Plug-ins/`);
