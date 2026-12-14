import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { runQueuedControl, resolveControlPort } from "./control-queue.mjs";

let cachedCliBaseline = null;
let cachedCapabilities = null;

export function parseSemver(verStr) {
  const clean = String(verStr || "0.0.0").trim().replace(/^v/i, "");
  const m = clean.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return [0, 0, 0];
  return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3]) || 0];
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

export function findEffectCraftCli() {
  const candidates = [
    process.env.EFFECTCRAFT_CLI_PATH,
    "C:/Program Files/EffectCraft/effectcraft-cli.exe",
    path.join(process.env.LOCALAPPDATA || "", "EffectCraft", "effectcraft-cli.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Programs", "EffectCraft", "effectcraft-cli.exe"),
    "/usr/local/bin/effectcraft-cli",
    "/usr/bin/effectcraft-cli",
    "effectcraft-cli"
  ].filter(Boolean);

  for (const c of candidates) {
    if (c === "effectcraft-cli" || fs.existsSync(c)) {
      try {
        const verOut = execFileSync(c, ["--version"], {
          encoding: "utf8",
          timeout: 3000,
          stdio: ["ignore", "pipe", "pipe"]
        }).trim();
        return { path: c, versionOutput: verOut };
      } catch {}
    }
  }
  return null;
}

export function probeCliBaseline() {
  if (cachedCliBaseline) return cachedCliBaseline;
  const found = findEffectCraftCli();
  if (!found) {
    cachedCliBaseline = {
      cliAvailable: false,
      effectcraftCliPath: "",
      hostVersion: "0.0.0",
      supportsMcp: false
    };
    return cachedCliBaseline;
  }
  let hostVersion = "0.10.0";
  const vm = found.versionOutput.match(/(\d+\.\d+\.\d+)/);
  if (vm) hostVersion = vm[1];

  let supportsMcp = false;
  try {
    const mcpHelp = execFileSync(found.path, ["mcp", "--help"], {
      encoding: "utf8",
      timeout: 3000,
      stdio: ["ignore", "pipe", "pipe"]
    });
    if (/mcp|JSON-RPC/i.test(mcpHelp)) supportsMcp = true;
  } catch (err) {
    // Check usage summary from `--help` as fallback
    try {
      const h = execFileSync(found.path, ["--help"], {
        encoding: "utf8",
        timeout: 3000,
        stdio: ["ignore", "pipe", "pipe"]
      });
      if (/\bmcp\b/i.test(h)) supportsMcp = true;
    } catch {}
  }

  cachedCliBaseline = {
    cliAvailable: true,
    effectcraftCliPath: found.path.replace(/\\/g, "/"),
    hostVersion,
    supportsMcp
  };
  return cachedCliBaseline;
}

function buildCapabilityPayload({
  hostVersion,
  controlPort,
  connected,
  cli,
  replaceSourceOverride = null,
  simulated = false
}) {
  const abi2 = compareSemver(hostVersion, "0.26.0") >= 0;
  return {
    hostVersion,
    controlPort,
    connected,
    supportsAbi2: abi2,
    supportsReplaceSource: replaceSourceOverride !== null ? Boolean(replaceSourceOverride) : abi2,
    replaceSourceFallback: "mot_swap_card_media",
    supportsFolderInstall: abi2,
    supportsHelperHost: abi2,
    supportsMcp: Boolean(cli.supportsMcp || abi2),
    cliAvailable: Boolean(cli.cliAvailable),
    effectcraftCliPath: cli.effectcraftCliPath || "",
    simulated,
    probedAt: new Date().toISOString()
  };
}

export async function probeHostCapabilities({ force = false } = {}) {
  const controlPort = resolveControlPort();
  const simVer = process.env.EC_SIMULATE_HOST_VERSION ? String(process.env.EC_SIMULATE_HOST_VERSION).trim() : "";
  const cli = probeCliBaseline();

  if (simVer) {
    cachedCapabilities = buildCapabilityPayload({
      hostVersion: simVer,
      controlPort,
      connected: false,
      cli,
      simulated: true
    });
    return cachedCapabilities;
  }

  if (!force && cachedCapabilities && cachedCapabilities.controlPort === controlPort) {
    const age = Date.now() - Date.parse(cachedCapabilities.probedAt || 0);
    if (age < 15000) return cachedCapabilities;
  }

  // Always allow quick offline capability baseline first, then attempt lightweight live probe
  let liveConnected = false;
  let hostVersion = cli.hostVersion || "0.0.0";
  let replaceProbe = null;

  try {
    const probeRes = await runQueuedControl(async (stepBatch) => {
      const [inspectRes] = await stepBatch([{ method: "ui.inspect", params: {} }], 2500);
      let scriptRes = null;
      try {
        const [sr] = await stepBatch([{
          method: "engine.execute",
          params: {
            command: "script.run",
            params: {
              name: "ProbeHostCapabilities",
              code: "(function(){ var v=''; try{ if(typeof app!=='undefined' && app.version) v=String(app.version); }catch(e){} var rep=false; try{ rep=(typeof AVLayer!=='undefined' && AVLayer.prototype && typeof AVLayer.prototype.replaceSource==='function'); }catch(e){} return JSON.stringify({ appVersion:v, supportsReplaceSource:rep }); })();"
            }
          }
        }], 2500);
        scriptRes = sr;
      } catch {}
      return { inspectRes, scriptRes };
    });

    liveConnected = true;
    const inspectVer = probeRes?.inspectRes?.version || probeRes?.inspectRes?.hostVersion || "";
    if (inspectVer) hostVersion = String(inspectVer);
    if (probeRes?.scriptRes?.result) {
      try {
        const parsed = JSON.parse(probeRes.scriptRes.result);
        if (parsed.appVersion) hostVersion = String(parsed.appVersion);
        if (typeof parsed.supportsReplaceSource === "boolean") {
          replaceProbe = parsed.supportsReplaceSource;
        }
      } catch {}
    }
  } catch {
    liveConnected = false;
  }

  cachedCapabilities = buildCapabilityPayload({
    hostVersion,
    controlPort,
    connected: liveConnected,
    cli,
    replaceSourceOverride: replaceProbe,
    simulated: false
  });
  return cachedCapabilities;
}

export function getCachedCapabilities() {
  if (cachedCapabilities) return cachedCapabilities;
  const controlPort = resolveControlPort();
  const simVer = process.env.EC_SIMULATE_HOST_VERSION ? String(process.env.EC_SIMULATE_HOST_VERSION).trim() : "";
  const cli = probeCliBaseline();
  const hostVersion = simVer || cli.hostVersion || "0.0.0";
  cachedCapabilities = buildCapabilityPayload({
    hostVersion,
    controlPort,
    connected: false,
    cli,
    simulated: Boolean(simVer)
  });
  return cachedCapabilities;
}

export function invalidateHostCapabilities() {
  cachedCapabilities = null;
}
