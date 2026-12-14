#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";

const ROOT = import.meta.dirname;
const args = process.argv.slice(2);

const isCanary = args.includes("--canary");
const isStable = args.includes("--stable");
const noBrowser = args.includes("--no-browser");
const portArgIdx = args.indexOf("--port");
const httpPort = Number((portArgIdx >= 0 && args[portArgIdx + 1]) ? args[portArgIdx + 1] : (process.env.STUDIO_BROWSER_PORT || 47321));
const controlPort = Number(
  isCanary ? 9878 : (isStable ? 9877 : (process.env.EC_CONTROL_PORT || process.env.EFFECTCRAFT_CONTROL_PORT || 9877))
);

process.env.EC_CONTROL_PORT = String(controlPort);
process.env.STUDIO_BROWSER_PORT = String(httpPort);

function checkTcpListening(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const s = net.createConnection({ port, host });
    s.setTimeout(500);
    s.on("connect", () => { s.destroy(); resolve(true); });
    s.on("timeout", () => { s.destroy(); resolve(false); });
    s.on("error", () => { s.destroy(); resolve(false); });
  });
}

function findEffectCraftGui() {
  if (process.platform === "win32") {
    const cands = [
      process.env.EFFECTCRAFT_EXE_PATH,
      isCanary ? path.join(process.env.LOCALAPPDATA || "", "EffectCraft-Canary", "effectcraft.exe") : null,
      path.join(process.env.ProgramFiles || "C:/Program Files", "EffectCraft", "effectcraft.exe"),
      path.join(process.env.LOCALAPPDATA || "", "Programs", "EffectCraft", "effectcraft.exe")
    ].filter(Boolean);
    return cands.find((p) => fs.existsSync(p)) || null;
  }
  if (process.platform === "darwin") {
    const cands = [
      process.env.EFFECTCRAFT_EXE_PATH,
      isCanary ? "/Applications/EffectCraft Canary.app/Contents/MacOS/EffectCraft" : null,
      "/Applications/EffectCraft.app/Contents/MacOS/EffectCraft"
    ].filter(Boolean);
    return cands.find((p) => fs.existsSync(p)) || null;
  }
  const cands = [
    process.env.EFFECTCRAFT_EXE_PATH,
    "/usr/local/bin/effectcraft",
    "/usr/bin/effectcraft"
  ].filter(Boolean);
  return cands.find((p) => fs.existsSync(p)) || null;
}

function openBrowserUrl(url) {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  }
}

async function main() {
  const modeLabel = controlPort === 9878 ? "Canary (v0.26.0+)" : "Stable (v0.10.0)";
  console.log(`EffectCraft Studio Launcher — Profile: ${modeLabel} | Control Port: ${controlPort} | HTTP: ${httpPort}`);

  const ecRunning = await checkTcpListening(controlPort);
  if (!ecRunning) {
    const guiExe = findEffectCraftGui();
    if (guiExe) {
      console.log(`Launching EffectCraft host (${guiExe}) with --control ${controlPort}...`);
      spawn(guiExe, ["--control", String(controlPort)], { detached: true, stdio: "ignore" }).unref();
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, 800));
        if (await checkTcpListening(controlPort)) break;
      }
    } else {
      console.log(`EffectCraft GUI not running on port ${controlPort}; Visual Browser starting in Offline / Safe Preview mode.`);
    }
  } else {
    console.log(`Detected active EffectCraft host on 127.0.0.1:${controlPort}.`);
  }

  const { startServer } = await import("./preview-browser/server.mjs");
  const srv = await startServer({ port: httpPort });
  const url = `http://127.0.0.1:${httpPort}`;
  console.log(`Visual Studio Browser listening at ${url}`);
  if (!noBrowser) {
    openBrowserUrl(url);
  }
  process.on("SIGINT", () => { srv.close(); process.exit(0); });
  process.on("SIGTERM", () => { srv.close(); process.exit(0); });
}

main().catch((err) => {
  console.error("Launcher failed:", err);
  process.exit(1);
});
