#!/usr/bin/env node
/**
 * Render docs/art/preview.html in headless Microsoft Edge through the DevTools
 * protocol (no npm dependencies; Node >= 22 for the built-in WebSocket).
 * Outputs full-page and above-the-fold PNGs at 1440 and 390 CSS px, plus a
 * machine-readable smoke report. Run from anywhere:
 *   node art-sources/slice-01/scripts/render_preview.mjs
 * Set EDGE_PATH to use another Chromium-family executable.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT_DIR = path.join(ROOT, 'docs/art/previews');
const PREVIEW = path.join(ROOT, 'docs/art/preview.html');
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9400 + (process.pid % 400);
const PROFILE = path.join(os.tmpdir(), `resident-art-edge-${process.pid}`);
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

if (!fs.existsSync(PREVIEW)) throw new Error(`Missing preview: ${PREVIEW} (run build_preview.py first)`);
if (!fs.existsSync(EDGE)) throw new Error(`Edge executable not found: ${EDGE} (set EDGE_PATH)`);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });

const edge = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true },
);

let ws;
try {
  let targets;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await res.json();
      if (targets.some((t) => t.type === 'page')) break;
    } catch {
      // DevTools endpoint is not up yet.
    }
    await delay(250);
  }
  const target = targets?.find((t) => t.type === 'page');
  if (!target) throw new Error('No headless Edge page target became available');

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('CDP WebSocket failed to open')), { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  const exceptions = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id) {
      const waiter = pending.get(msg.id);
      pending.delete(msg.id);
      if (!waiter) return;
      if (msg.error) waiter.reject(new Error(`${waiter.method}: ${msg.error.message}`));
      else waiter.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      exceptions.push(msg.params?.exceptionDetails?.text || 'Runtime exception');
    }
    for (const fn of listeners.get(msg.method) || []) fn(msg.params);
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject, method });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const once = (method, timeoutMs = 15000) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), timeoutMs);
      const fn = (params) => {
        clearTimeout(timer);
        listeners.set(method, (listeners.get(method) || []).filter((f) => f !== fn));
        resolve(params);
      };
      listeners.set(method, [...(listeners.get(method) || []), fn]);
    });

  await send('Page.enable');
  await send('Runtime.enable');

  const READY_EXPR = `(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.complete ? Promise.resolve() : new Promise((resolve) => {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
      setTimeout(resolve, 4000);
    })));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const images = [...document.images].map((img) => ({
      src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0,
      naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, renderedWidth: Math.round(img.getBoundingClientRect().width)
    }));
    const iconCells = [...document.querySelectorAll('.icon-tile')];
    return {
      title: document.title,
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      fontsStatus: document.fonts.status,
      svgCount: document.querySelectorAll('svg').length,
      imageCount: images.length,
      brokenImages: images.filter((i) => !i.ok),
      images,
      iconCells: iconCells.length,
      iconCellsWithSvg: iconCells.filter((c) => c.querySelector('svg')).length,
      iconCellsWithTitle: iconCells.filter((c) => c.querySelector('svg title')?.textContent.trim()).length,
      iconCellsWithLabel: iconCells.filter((c) => c.querySelector('b')?.textContent.trim()).length,
      iconMinCssPx: iconCells.length ? Math.min(...iconCells.map((c) => c.querySelector('svg')?.getBoundingClientRect().width || 0)) : 0,
      h1: document.querySelector('h1')?.textContent.trim() || ''
    };
  })()`;

  async function capture(name, width, height, mobile) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    const loaded = once('Page.loadEventFired');
    await send('Page.navigate', { url: `${pathToFileURL(PREVIEW).href}?viewport=${width}` });
    await loaded;
    const evaluated = await send('Runtime.evaluate', { expression: READY_EXPR, awaitPromise: true, returnByValue: true });
    if (evaluated.exceptionDetails) throw new Error(`Page evaluation failed: ${evaluated.exceptionDetails.text}`);
    const info = evaluated.result.value;
    const fullHeight = Math.ceil(info.scrollHeight);
    const shot = await send('Page.captureScreenshot', {
      format: 'png', fromSurface: true, captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height: fullHeight, scale: 1 },
    });
    fs.writeFileSync(path.join(OUT_DIR, `${name}-full.png`), Buffer.from(shot.data, 'base64'));
    if (!mobile) {
      const top = await send('Page.captureScreenshot', {
        format: 'png', fromSurface: true, captureBeyondViewport: true,
        clip: { x: 0, y: 0, width, height: Math.min(height, fullHeight), scale: 1 },
      });
      fs.writeFileSync(path.join(OUT_DIR, `${name}-top.png`), Buffer.from(top.data, 'base64'));
    }
    return info;
  }

  const desktop = await capture('preview-desktop-1440', 1440, 900, false);
  const mobile = await capture('preview-mobile-390', 390, 844, true);
  const report = { renderedAt: new Date().toISOString(), browser: EDGE, exceptions, desktop, mobile };
  fs.writeFileSync(path.join(OUT_DIR, 'render-report.json'), `${JSON.stringify(report, null, 2)}\n`);

  for (const [label, info] of [['desktop', desktop], ['mobile', mobile]]) {
    console.log(`${label}: ${info.clientWidth}px wide, ${info.scrollHeight}px tall, overflow=${info.horizontalOverflow}, images=${info.imageCount}, broken=${info.brokenImages.length}, icons=${info.iconCellsWithSvg}/${info.iconCells}, titles=${info.iconCellsWithTitle}/${info.iconCells}, minIcon=${info.iconMinCssPx}px`);
  }
  console.log(`runtime exceptions: ${exceptions.length}`);
  for (const i of [...desktop.images, ...mobile.images].filter((x) => !x.ok)) console.log('BROKEN IMAGE:', JSON.stringify(i));

  if (desktop.horizontalOverflow || mobile.horizontalOverflow || desktop.brokenImages.length || mobile.brokenImages.length || exceptions.length || desktop.iconCellsWithSvg !== desktop.iconCells || desktop.iconCellsWithTitle !== desktop.iconCells) {
    process.exitCode = 2;
  }
} finally {
  try { ws?.close(); } catch { /* already closed */ }
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(edge.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  } else {
    edge.kill('SIGTERM');
  }
  await delay(500);
  try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 }); } catch { /* OS may still hold the temp profile */ }
}
