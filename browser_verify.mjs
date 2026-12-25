import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_SHOTS_DIR = path.join(__dirname, "capturas_validacion");
fs.mkdirSync(OUT_SHOTS_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || "/").split("?")[0];
      const rel = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
      const full = path.join(__dirname, rel);
      if (!full.startsWith(__dirname) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

/**
 * Cliente WebSocket RFC 6455 mínimo en Node puro (sin dependencias externas) para hablar CDP con Chromium.
 */
class SimpleCDPClient {
  constructor(wsUrl) {
    this.wsUrl = new URL(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.buf = Buffer.alloc(0);
  }

  connect() {
    return new Promise((resolve, reject) => {
      const sock = net.connect(Number(this.wsUrl.port), this.wsUrl.hostname);
      this.sock = sock;
      const key = crypto.randomBytes(16).toString("base64");
      let upgraded = false;

      sock.on("connect", () => {
        sock.write(
          `GET ${this.wsUrl.pathname}${this.wsUrl.search} HTTP/1.1\r\n` +
          `Host: ${this.wsUrl.host}\r\n` +
          `Upgrade: websocket\r\n` +
          `Connection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\n` +
          `Sec-WebSocket-Version: 13\r\n\r\n`
        );
      });

      sock.on("data", (chunk) => {
        this.buf = Buffer.concat([this.buf, chunk]);
        if (!upgraded) {
          const idx = this.buf.indexOf("\r\n\r\n");
          if (idx === -1) return;
          upgraded = true;
          this.buf = this.buf.subarray(idx + 4);
          resolve();
        }
        this._parseFrames();
      });
      sock.on("error", reject);
    });
  }

  _parseFrames() {
    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        offset = 10;
      }
      if (this.buf.length < offset + len) return;
      const payload = this.buf.subarray(offset, offset + len);
      this.buf = this.buf.subarray(offset + len);
      if (opcode === 1) {
        const msg = JSON.parse(payload.toString("utf8"));
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        } else if (msg.method) {
          this.events.push(msg);
        }
      }
    }
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = Buffer.from(JSON.stringify({ id, method, params }), "utf8");
    const mask = crypto.randomBytes(4);
    let header;
    if (payload.length < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x81;
      header[1] = 0x80 | payload.length;
      mask.copy(header, 2);
    } else if (payload.length < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x81;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(payload.length, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x81;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(payload.length), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(payload.length);
    for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
    this.sock.write(Buffer.concat([header, masked]));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  close() {
    try { this.sock.end(); } catch {}
  }
}

async function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on("error", reject);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { server, port } = await startStaticServer();
  const cdpPort = 9229;
  function findBrowserBin() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error("No se encontró Chrome/Edge/Chromium. Define la variable CHROME_PATH.");
}
const chrome = spawn(findBrowserBin(), [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--window-size=1280,720",
    `--remote-debugging-port=${cdpPort}`,
    "about:blank",
  ], { stdio: "ignore" });

  let cdp = null;
  try {
    // Esperar a que Chromium abra CDP
    let targets = null;
    for (let i = 0; i < 30; i++) {
      try {
        targets = await fetchJson(`http://127.0.0.1:${cdpPort}/json`);
        if (Array.isArray(targets) && targets.length > 0) break;
      } catch {}
      await sleep(250);
    }
    if (!targets || !targets.length) throw new Error("Chromium CDP no respondió");
    const pageTarget = targets.find(t => t.type === "page") || targets[0];

    cdp = new SimpleCDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280, height: 720, deviceScaleFactor: 1, mobile: false
    });

    const evalJS = async (expr, awaitPromise = false) => {
      const r = await cdp.send("Runtime.evaluate", {
        expression: expr,
        returnByValue: true,
        awaitPromise,
      });
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      }
      return r.result?.value;
    };

    // Navegar a la app servida 100% offline en HTTP local
    await cdp.send("Page.navigate", { url: `http://localhost:${port}/index.html?nosw=1` });

    // Esperar a que window.__MCG_DEBUG__ esté disponible
    for (let i = 0; i < 60; i++) {
      const ready = await evalJS("Boolean(window.__MCG_DEBUG__)");
      if (ready) break;
      await sleep(300);
    }

    // Esperar carga completa de los 4 GLB reales vía GLTFLoader
    const hasDbg = await evalJS("Boolean(window.__MCG_DEBUG__)");
    if (!hasDbg) {
      console.error("DOM STAGE:", await evalJS("document.getElementById('load-stage')?.textContent")); console.error("DOM LOG:", await evalJS("document.getElementById('load-log')?.innerText")); console.error("NET FAILED:", JSON.stringify(cdp.events.filter(e => e.method === "Network.loadingFailed"), null, 2)); console.error("CONSOLE/RUNTIME EVENTS:", JSON.stringify(cdp.events.filter(e => e.method === "Runtime.exceptionThrown" || e.method === "Runtime.consoleAPICalled" || (e.method === "Network.responseReceived" && e.params.response.status >= 400)), null, 2));
      throw new Error("window.__MCG_DEBUG__ no inicializó");
    }
    const glbs = await evalJS("window.__MCG_DEBUG__.waitAllGlbs()", true);
    await sleep(600);

    // Ocultar pantalla de carga vía clic real en #btn-enter-sim
    await evalJS("document.getElementById('btn-enter-sim').click()");
    await sleep(400);

    // Capturar las 6 vistas reales WebGL del videojuego
    const views = [
      ["superficie", "captura_01_superficie.png"],
      ["rajo", "captura_02_rajo.png"],
      ["portal", "captura_03_portal.png"],
      ["galerias", "captura_04_galerias.png"],
      ["caserones", "captura_05_caserones.png"],
      ["scooptram", "captura_06_scooptram.png"],
    ];
    for (const [preset, fname] of views) {
      await evalJS(`window.__MCG_DEBUG__.setViewPreset(${JSON.stringify(preset)})`);
      await sleep(350);
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(OUT_SHOTS_DIR, fname), Buffer.from(shot.data, "base64"));
    }

    // Verificar interacción UI: Diagnóstico GPU/Gálibo + Táctil + Ciclo Productivo completo desde UI
    await evalJS("document.getElementById('btn-diag').click()");
    await evalJS("document.getElementById('btn-touch-toggle').click()");
    const cycleRes = await evalJS("window.__MCG_DEBUG__.runUiProductiveCycle()");
    await evalJS("document.getElementById('btn-prod').click()");
    await sleep(300);
    const prodShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_SHOTS_DIR, "captura_07_ciclo_produccion.png"), Buffer.from(prodShot.data, "base64"));

    const status = await evalJS("window.__MCG_DEBUG__.getStatus()");
    const consoleErrors = cdp.events
      .filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"))
      .map(e => e.params.exceptionDetails?.text || JSON.stringify(e.params.args));
    const httpErrors = cdp.events
      .filter(e => e.method === "Network.responseReceived" && e.params.response.status >= 400)
      .map(e => `${e.params.response.status} ${e.params.response.url}`);

    const summary = {
      browser: "Chromium Headless (WebGL SwiftShader)",
      offlineLocalHttp: true,
      gpuDiag: status.gpuDiag,
      glbsLoaded: glbs,
      allFourGlbsOk: Object.keys(glbs).length === 4 && Object.values(glbs).every(g => g.ok),
      drawCalls: status.drawCalls,
      triangles: status.triangles,
      uiCycle: {
        loadedTonnes: cycleRes.afterLoad.tonnes,
        loadedCuPct: cycleRes.afterLoad.cuPct,
        dumpedTonnes: cycleRes.afterDump.accumulatedHauledTonnes,
        cycles: cycleRes.afterDump.cycleCount,
        massErrorTonnes: cycleRes.afterDump.massBalance.massErrorTonnes,
        isConserved: cycleRes.afterDump.massBalance.isConserved,
      },
      consoleErrors,
      httpErrors,
      screenshotsCaptured: views.map(v => v[1]).concat(["captura_07_ciclo_produccion.png"]),
    };

    console.log(JSON.stringify(summary, null, 2));
    if (!summary.allFourGlbsOk || consoleErrors.length > 0 || httpErrors.length > 0 || !summary.uiCycle.isConserved) {
      process.exitCode = 1;
    }
  } finally {
    if (cdp) cdp.close();
    chrome.kill("SIGKILL");
    server.close();
  }
}

main().catch((err) => {
  console.error("BROWSER VERIFY FAILED:", err);
  process.exit(1);
});
