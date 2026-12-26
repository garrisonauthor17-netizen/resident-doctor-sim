#!/usr/bin/env node
/**
 * 真实浏览器回归（Edge headless + 原生 CDP，无额外依赖）。
 * 先构建：npx vite build --config src/ui/slice/vite.preview.config.ts
 * 再运行：node tests/ui/slice/browser-check.mjs
 * 产物：src/ui/slice/evidence/browser-report.json 与 *.jpg 截图。
 */
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const DIST = join(ROOT, 'dist', 'ui-slice-preview');
const EVIDENCE = join(ROOT, 'src', 'ui', 'slice', 'evidence');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
// 默认验证未注入真实引擎时的诚实降级；整合分支构建时以 SLICE_AUDIO_EXPECT=real 跑真实音频冒烟。
const EXPECT_REAL_AUDIO = process.env.SLICE_AUDIO_EXPECT === 'real';

if (!existsSync(EDGE)) throw new Error(`找不到 Edge：${EDGE}`);
if (!existsSync(join(DIST, 'preview.html'))) {
  throw new Error('找不到 dist/ui-slice-preview/preview.html，请先运行独立预览构建。');
}
mkdirSync(EVIDENCE, { recursive: true });

const report = {
  title: '《规培医生》首波垂直切片 UI · 真实浏览器验证报告',
  startedAt: new Date().toISOString(),
  finishedAt: null,
  status: 'running',
  browser: null,
  audioMode: EXPECT_REAL_AUDIO ? 'real-engine' : 'fallback-unavailable',
  userAgent: null,
  viewport: null,
  checks: [],
  screenshots: [],
  consoleErrors: [],
  notes: [],
  error: null,
};
let passed = 0;

function check(name, condition, detail = '') {
  const pass = Boolean(condition);
  report.checks.push({ name, pass, detail });
  if (pass) passed += 1;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  if (!pass) throw new Error(`断言失败：${name}`);
}

function checkOverflow(label, overflow) {
  check(
    `${label}：无横向溢出`,
    overflow.docScrollWidth <= overflow.clientWidth + 1 &&
      overflow.bodyScrollWidth <= overflow.clientWidth + 1 &&
      overflow.offenders.length === 0,
    overflow,
  );
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
    if (pathname === '/favicon.ico') {
      response.writeHead(204);
      response.end();
      return;
    }
    const relativePath = pathname === '/' ? 'preview.html' : pathname.replace(/^\/+/, '');
    const target = resolve(DIST, relativePath);
    if (target !== DIST && !target.startsWith(DIST + sep)) {
      response.writeHead(403);
      response.end('forbidden');
      return;
    }
    const data = await readFile(target);
    response.writeHead(200, {
      'content-type': MIME[extname(target)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    response.end(data);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const profileDir = await mkdtemp(join(tmpdir(), 'resident-slice-edge-'));
const edge = spawn(
  EDGE,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-extensions',
    '--disable-background-networking',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--window-size=1440,1000',
    'about:blank',
  ],
  { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
);

const browserWsUrl = await new Promise((resolvePromise, rejectPromise) => {
  let logs = '';
  let settled = false;
  const timeout = setTimeout(() => {
    if (!settled) {
      settled = true;
      rejectPromise(new Error(`Edge 启动超时：${logs.slice(-800)}`));
    }
  }, 25000);
  const onData = (chunk) => {
    logs += chunk.toString();
    const match = logs.match(/DevTools listening on (ws:\/\/\S+)/);
    if (match && !settled) {
      settled = true;
      clearTimeout(timeout);
      resolvePromise(match[1]);
    }
  };
  edge.stderr.on('data', onData);
  edge.stdout.on('data', onData);
  edge.on('exit', (code) => {
    if (!settled) {
      settled = true;
      clearTimeout(timeout);
      rejectPromise(new Error(`Edge 提前退出 code=${code}：${logs.slice(-800)}`));
    }
  });
});

const httpEndpoint = browserWsUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '');
const versionInfo = await (await fetch(`${httpEndpoint}/json/version`)).json();
report.browser = versionInfo.Browser ?? 'Microsoft Edge (headless)';
let targets = [];
for (let attempt = 0; attempt < 25; attempt += 1) {
  targets = await (await fetch(`${httpEndpoint}/json/list`)).json();
  if (targets.some((target) => target.type === 'page')) break;
  await sleep(120);
}
const pageTarget = targets.find((target) => target.type === 'page');
if (!pageTarget) throw new Error('未发现可用的 Edge page target');

const cdp = {
  socket: new WebSocket(pageTarget.webSocketDebuggerUrl),
  nextId: 0,
  pending: new Map(),
};
await new Promise((resolvePromise, rejectPromise) => {
  cdp.socket.addEventListener('open', resolvePromise, { once: true });
  cdp.socket.addEventListener('error', rejectPromise, { once: true });
});
cdp.socket.addEventListener('message', (event) => {
  let message;
  try {
    message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
  } catch {
    return;
  }
  if (message.id) {
    const pending = cdp.pending.get(message.id);
    if (!pending) return;
    cdp.pending.delete(message.id);
    if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`));
    else pending.resolve(message.result ?? {});
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params?.exceptionDetails;
    report.consoleErrors.push(`exception: ${details?.exception?.description ?? details?.text ?? 'unknown'}`);
  } else if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
    report.consoleErrors.push(`console.error: ${(message.params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' ')}`);
  } else if (message.method === 'Log.entryAdded' && message.params?.entry?.level === 'error') {
    report.consoleErrors.push(`log: ${message.params.entry.text}`);
  }
});
function send(method, params = {}) {
  const id = ++cdp.nextId;
  return new Promise((resolvePromise, rejectPromise) => {
    cdp.pending.set(id, { resolve: resolvePromise, reject: rejectPromise, method });
    cdp.socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (result.exceptionDetails) {
    throw new Error(`页面内求值失败：${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
  }
  return result.result?.value;
}
async function waitFor(expression, timeoutMs = 7000, label = expression) {
  const started = Date.now();
  let lastError = null;
  while (Date.now() - started < timeoutMs) {
    try {
      if (await evaluate(`Boolean(${expression})`)) return;
    } catch (error) {
      lastError = error;
    }
    await sleep(50);
  }
  throw new Error(`等待超时：${label}${lastError ? `（${lastError.message}）` : ''}`);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
// 观察真实音频引擎是否调用 HTMLMediaElement.play；探针不创建、不启用、不播放任何媒体。
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => {
    const probe = { plays: [] };
    window.__sliceAudioProbe = probe;
    const nativePlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function patchedPlay(...args) {
      probe.plays.push({
        src: this.currentSrc || this.src || '',
        loop: Boolean(this.loop),
        volume: Number(this.volume),
        at: Date.now(),
      });
      return nativePlay.apply(this, args);
    };
  })();`,
});

let viewport = { width: 1440, height: 960 };
async function setViewport(width, height, deviceScaleFactor = 1) {
  viewport = { width, height };
  report.viewport = { ...viewport, deviceScaleFactor };
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor,
    mobile: false,
    screenWidth: width,
    screenHeight: height,
  });
}
async function open(pathname) {
  await send('Page.navigate', { url: `${baseUrl}${pathname}` });
  await sleep(160);
  await waitFor("document.readyState === 'complete' && !!document.querySelector('.slice-shell')", 8000, pathname);
  await sleep(140);
}
function stateUrl(state, extra = '') {
  return `/preview.html?bar=0&state=${encodeURIComponent(JSON.stringify(state))}${extra}`;
}

async function capture(name, { fullPage = true, quality = 82, resetScroll = true } = {}) {
  let params;
  let record;
  if (fullPage) {
    if (resetScroll) await evaluate('window.scrollTo(0, 0)');
    await sleep(80);
    const metrics = await send('Page.getLayoutMetrics');
    const content = metrics.cssContentSize ?? metrics.contentSize;
    const width = viewport.width;
    const height = Math.ceil(Math.max(content.height, viewport.height));
    const limited = Math.min(height, 12000);
    params = {
      format: 'jpeg',
      quality,
      fromSurface: true,
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height: limited, scale: 1 },
    };
    record = { name, file: `${name}.jpg`, width, height: limited, truncated: height > limited, fullPage: true };
  } else {
    if (resetScroll) await evaluate('window.scrollTo(0, 0)');
    await sleep(80);
    params = { format: 'jpeg', quality, fromSurface: true, captureBeyondViewport: false };
    record = { name, file: `${name}.jpg`, width: viewport.width, height: viewport.height, fullPage: false };
  }
  const shot = await send('Page.captureScreenshot', params);
  const buffer = Buffer.from(shot.data, 'base64');
  writeFileSync(join(EVIDENCE, record.file), buffer);
  record.bytes = buffer.length;
  report.screenshots.push(record);
  console.log(`SHOT  ${record.file}  ${record.width}x${record.height}  ${Math.round(buffer.length / 1024)} KB`);
}

const KEYS = {
  Tab: { key: 'Tab', code: 'Tab', vk: 9 },
  Enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
  ' ': { key: ' ', code: 'Space', vk: 32, text: ' ' },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
  Home: { key: 'Home', code: 'Home', vk: 36 },
  Escape: { key: 'Escape', code: 'Escape', vk: 27 },
};
async function pressKey(name) {
  const key = KEYS[name];
  if (!key) throw new Error(`未知按键：${name}`);
  const common = {
    key: key.key,
    code: key.code,
    windowsVirtualKeyCode: key.vk,
    nativeVirtualKeyCode: key.vk,
  };
  await send('Input.dispatchKeyEvent', {
    type: key.text ? 'keyDown' : 'rawKeyDown',
    ...common,
    ...(key.text ? { text: key.text, unmodifiedText: key.text } : {}),
  });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
  await sleep(90);
}
const ACTIVE = `(() => {
  const el = document.activeElement;
  if (!el) return null;
  return {
    tag: el.tagName,
    className: typeof el.className === 'string' ? el.className : '',
    action: el.getAttribute?.('data-slice-action') ?? null,
    optionId: el.getAttribute?.('data-option-id') ?? null,
    field: el.getAttribute?.('data-slice-field-toggle') ?? null,
    text: (el.innerText ?? '').replace(/\\s+/g, ' ').trim().slice(0, 48),
  };
})()`;
const FOCUS_STYLE = `(() => {
  const el = document.activeElement;
  if (!el) return null;
  const cs = getComputedStyle(el);
  return {
    outlineStyle: cs.outlineStyle,
    outlineWidth: cs.outlineWidth,
    outlineColor: cs.outlineColor,
    outlineOffset: cs.outlineOffset,
    boxShadow: cs.boxShadow,
  };
})()`;
const OVERFLOW = `(() => {
  const doc = document.documentElement;
  const body = document.body;
  const vw = doc.clientWidth;
  const offenders = [];
  for (const el of document.querySelectorAll('.slice-shell *')) {
    if (el.closest('.slice-sr-only')) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && (r.right > vw + 1 || r.left < -1)) {
      offenders.push({
        tag: el.tagName,
        cls: (typeof el.className === 'string' ? el.className : '').slice(0, 70),
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
      });
      if (offenders.length >= 6) break;
    }
  }
  return {
    innerWidth: window.innerWidth,
    clientWidth: vw,
    docScrollWidth: doc.scrollWidth,
    bodyScrollWidth: body.scrollWidth,
    offenders,
  };
})()`;

async function snapshot(label) {
  return evaluate(`(() => {
    const $ = (selector) => document.querySelector(selector);
    const $$ = (selector) => [...document.querySelectorAll(selector)];
    const text = (selector) => ($(selector)?.innerText ?? '').replace(/\\s+/g, ' ').trim();
    const attr = (selector, name) => $(selector)?.getAttribute(name) ?? null;
    return {
      label: ${JSON.stringify(label)},
      active: ${ACTIVE},
      shellClass: attr('.slice-shell', 'class'),
      shiftKind: attr('.slice-shell', 'data-shift-kind'),
      anchorDepartment: attr('.slice-shell', 'data-anchor-department'),
      authorizationScope: attr('.slice-shell', 'data-authorization-scope'),
      hudText: text('.slice-hud'),
      handoffText: text('.slice-handoff'),
      summaryText: text('.slice-summary'),
      outcome: attr('.slice-summary', 'data-review-outcome'),
      feedback: {
        hasFeedback: attr('.slice-feedback', 'data-has-feedback'),
        role: attr('.slice-feedback', 'role'),
        ariaLive: attr('.slice-feedback', 'aria-live'),
        ariaAtomic: attr('.slice-feedback', 'aria-atomic'),
        text: text('.slice-feedback'),
      },
      optionCount: $$('[data-option-id]').length,
      disabledOptionCount: $$('[data-option-id][disabled]').length,
      selectedOptions: $$('[data-selected="true"]').map((el) => el.getAttribute('data-option-id')),
      pressedTrue: $$('[aria-pressed="true"]').filter((el) => el.hasAttribute('data-option-id')).map((el) => el.getAttribute('data-option-id')),
      enabledOptionIds: $$('[data-option-id]:not([disabled])').map((el) => el.getAttribute('data-option-id')),
      debrief: {
        exists: !!$('.slice-debrief'),
        introVisible: attr('.slice-debrief', 'data-intro-visible'),
        introExists: !!$('[data-slice-intro="true"]'),
        introText: text('[data-slice-intro="true"]'),
        reviewStatus: attr('.slice-debrief', 'data-review-status'),
        fieldCount: $$('[data-slice-field]').length,
        expandedFields: $$('[data-slice-field][data-expanded="true"]').length,
        collapsedFields: $$('[data-slice-field][data-expanded="false"]').length,
        toggleCount: $$('[data-slice-field-toggle]').length,
        toggleExpandedCount: $$('[data-slice-field-toggle][aria-expanded="true"]').length,
        topSkip: text('[data-slice-action="skip"]'),
        footerSkip: text('[data-slice-action="skip-footer"]'),
        collapse: text('[data-slice-action="collapse"]'),
        hasDialog: !!$('[role="dialog"]'),
        hasAriaModal: !!$('[aria-modal]'),
        title: text('.slice-debrief__title'),
        reviewBadge: text('.slice-review-badge'),
        context: text('.slice-debrief__context'),
        introMarkText: text('.slice-debrief__intro'),
      },
      reopen: !!$('[data-slice-action="reopen"]'),
      reopenCount: $$('[data-slice-action="reopen"]').length,
      firstField: {
        expanded: attr('[data-slice-field="diagnosis_plain"]', 'data-expanded'),
        ariaExpanded: attr('[data-slice-field-toggle="diagnosis_plain"]', 'aria-expanded'),
        bodyHidden: $('.slice-edu-section__body[hidden]') !== null,
        bodyDisplay: $('[data-slice-field="diagnosis_plain"] .slice-edu-section__body')
          ? getComputedStyle($('[data-slice-field="diagnosis_plain"] .slice-edu-section__body')).display
          : null,
      },
    };
  })()`);
}

async function audioSnapshot(label = 'audio') {
  return evaluate(`(() => {
    const root = document.querySelector('[data-slice-audio]');
    if (!root) return { label: ${JSON.stringify(label)}, exists: false };
    const text = (el) => (el?.innerText ?? '').replace(/\\s+/g, ' ').trim();
    const attr = (el, name) => el?.getAttribute(name) ?? null;
    const toggle = root.querySelector('[data-slice-action="audio-toggle"]');
    const unavailable = root.querySelector('[data-slice-action="audio-unavailable"]');
    const fieldset = root.querySelector('fieldset.slice-audio__mix');
    const summary = root.querySelector('summary');
    const feedback = root.querySelector('[data-audio-feedback="true"]');
    const probe = window.__sliceAudioProbe ?? { plays: [] };
    const plays = probe.plays.map((entry) => ({
      file: String(entry.src).split('/').slice(-2).join('/'),
      loop: entry.loop,
      volume: entry.volume,
    }));
    return {
      label: ${JSON.stringify(label)},
      exists: true,
      open: root.open,
      available: attr(root, 'data-audio-available'),
      enabled: attr(root, 'data-audio-enabled'),
      scene: attr(root, 'data-audio-scene'),
      summaryText: text(summary),
      panelText: text(root.querySelector('.slice-audio__panel')),
      // details 收起时 innerText 为空，但按钮仍在 DOM 中；用 textContent 读取其稳定标签。
      toggle: toggle ? { text: (toggle.textContent ?? '').replace(/[▶■]/g, '').replace(/\\s+/g, ' ').trim(), ariaPressed: attr(toggle, 'aria-pressed'), disabled: toggle.disabled } : null,
      unavailable: unavailable ? { text: (unavailable.textContent ?? '').trim() } : null,
      fieldsetDisabled: fieldset ? fieldset.disabled : null,
      ranges: [...root.querySelectorAll('input[data-audio-channel]')].map((input) => ({
        channel: input.getAttribute('data-audio-channel'),
        value: input.value,
        ariaLabel: input.getAttribute('aria-label'),
        ariaValueText: input.getAttribute('aria-valuetext'),
        disabled: input.disabled,
        min: input.min,
        max: input.max,
        step: input.step,
        labelText: text(input.closest('label')),
      })),
      feedback: feedback
        ? {
            role: attr(feedback, 'role'),
            ariaLive: attr(feedback, 'aria-live'),
            ariaAtomic: attr(feedback, 'aria-atomic'),
            text: text(feedback),
            errorClass: feedback.className.includes('--error'),
          }
        : null,
      plays,
      probeAvailable: Array.isArray(probe.plays),
    };
  })()`);
}

async function clickSelector(selector) {
  const rect = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  })()`);
  if (!rect || rect.width <= 0 || rect.height <= 0) throw new Error(`无法点击不可见元素：${selector}`);
  const x = Math.round((rect.left + rect.right) / 2);
  const y = Math.round((rect.top + rect.bottom) / 2);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(180);
}

async function clickPreviewButton(groupLabel, buttonText) {
  const rect = await evaluate(`(() => {
    const group = [...document.querySelectorAll('.preview-bar [role="group"]')].find(
      (node) => node.getAttribute('aria-label') === ${JSON.stringify(groupLabel)},
    );
    const button = group
      ? [...group.querySelectorAll('button')].find((node) => node.innerText.includes(${JSON.stringify(buttonText)}))
      : null;
    if (!button) return null;
    const r = button.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  })()`);
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    throw new Error(`找不到预览控制台按钮：${groupLabel} / ${buttonText}`);
  }
  const x = Math.round((rect.left + rect.right) / 2);
  const y = Math.round((rect.top + rect.bottom) / 2);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(180);
}

const AUDIO_SUMMARY = '[data-slice-audio] > summary';
const AUDIO_TOGGLE = '[data-slice-audio] [data-slice-action="audio-toggle"]';

let edgeCleanedUp = false;
async function cleanup() {
  if (edgeCleanedUp) return;
  edgeCleanedUp = true;
  try {
    cdp.socket.close();
  } catch {
    // ignore
  }
  try {
    if (edge.pid) spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  } catch {
    // ignore
  }
  await new Promise((resolvePromise) => server.close(resolvePromise));
  await sleep(250);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await rm(profileDir, { recursive: true, force: true });
      break;
    } catch {
      await sleep(300);
    }
  }
}

try {
  // ───────────────────────── 0. 身份与环境 ─────────────────────────
  await setViewport(1440, 960);
  await open('/preview.html?bar=0');
  report.userAgent = await evaluate('navigator.userAgent');
  check('真实浏览器：Microsoft Edge headless（非 SSR / 非 jsdom）', /Edg\/\d+/.test(report.userAgent ?? ''), `${report.browser} / ${report.userAgent}`);
  check('初始页面加载完成且无脚本异常', report.consoleErrors.length === 0, report.consoleErrors);

  // ───────────────────────── 1. 桌面 · 夜班 HUD 与初始遭遇 ─────────────────────────
  let s = await snapshot('initial-night');
  check('HUD：规培最后一周 + 急诊科 + 夜班 + 急诊主轴', s.hudText.includes('规培最后一周') && s.hudText.includes('急诊科') && s.hudText.includes('夜班') && s.hudText.includes('急诊主轴') && s.shiftKind === 'night' && s.anchorDepartment === 'true', s.hudText.slice(0, 180));
  check('HUD：双授权状态与当前高亮（授权内一线）', s.hudText.includes('授权内一线') && s.hudText.includes('需请示审签') && s.hudText.includes('当前：授权内一线') && s.authorizationScope === 'in-scope', 'in-scope');
  check('HUD：逻辑时钟 T+02:40、进度条与待办摘要 3 / 4', s.hudText.includes('T+02:40') && s.hudText.includes('未完成 3 / 4') && s.hudText.includes('等待回传 1') && s.hudText.includes('已完成 1'), s.hudText.match(/待办摘要.*?已完成 1/)?.[0]?.slice(0, 160));
  check('初始遭遇：5 个选项、仅复评项被禁用、无预选、反馈区为占位', s.optionCount === 5 && s.disabledOptionCount === 1 && s.enabledOptionIds.length === 4 && s.selectedOptions.length === 0 && s.feedback.hasFeedback === 'false' && s.feedback.role === 'status' && s.feedback.ariaLive === 'polite' && s.feedback.ariaAtomic === 'true', { enabledOptionIds: s.enabledOptionIds, disabledOptionCount: s.disabledOptionCount });
  const initialText = await evaluate("document.querySelector('.slice-case').innerText");
  check('初始遭遇：患者概要、主诉、关键信息、信息更新与复测提示可见', ['占位患者 · 合成代号 A-01', '主诉', '占位主诉 A', '关键信息', '信息更新与复评', '1 条更新需复评', '新信息', '需复评', '禁用理由：逻辑时钟未到复评时点'].every((piece) => initialText.includes(piece)), '夹具字段齐全');
  checkOverflow('桌面初始遭遇', await evaluate(OVERFLOW));
  await capture('01-encounter-night-desktop');

  // ───────────────────────── 1b. 音频设置入口：默认静音 / 真实手势开启 / 三通道 / 场景同步 / SFX / 降级 ─────────────────────────
  const countPlays = (audioState, suffix) => audioState.plays.filter((entry) => entry.file.endsWith(suffix)).length;
  let active = null;
  let a = await audioSnapshot('initial-muted');
  check(
    '音频入口：HUD 内入口存在、默认静音、初始场景=风险收紧、无任何自动播放请求',
    a.exists &&
      a.open === false &&
      a.available === String(EXPECT_REAL_AUDIO) &&
      a.enabled === 'false' &&
      a.scene === 'risk-tightening' &&
      a.summaryText.includes('音频设置') &&
      a.summaryText.includes(EXPECT_REAL_AUDIO ? '默认静音' : '音频未接入') &&
      a.ranges.length === 3 &&
      a.ranges.every((range) => range.disabled === !EXPECT_REAL_AUDIO) &&
      a.plays.length === 0 &&
      (EXPECT_REAL_AUDIO
        ? a.toggle?.text === '开启声音' && a.toggle?.ariaPressed === 'false' && a.toggle?.disabled === false
        : a.toggle === null && a.unavailable?.text.includes('音频引擎未接入')),
    { audioMode: report.audioMode, available: a.available, enabled: a.enabled, scene: a.scene, summary: a.summaryText, toggle: a.toggle, unavailable: a.unavailable, ranges: a.ranges.map((range) => ({ channel: range.channel, disabled: range.disabled })), plays: a.plays },
  );
  await clickSelector(AUDIO_SUMMARY);
  a = await audioSnapshot('expanded-muted');
  check(
    '音频入口：原生 details 通过真实指针点击展开，首屏可操作且不占满屏、不是 modal',
    a.exists && a.open === true && a.feedback?.role === 'status' && a.feedback?.ariaLive === 'polite' && a.feedback?.ariaAtomic === 'true',
    { open: a.open, feedback: a.feedback },
  );
  checkOverflow('桌面音频设置面板（展开）', await evaluate(OVERFLOW));

  if (!EXPECT_REAL_AUDIO) {
    check(
      '音频降级（当前构建未含引擎）：明确显示“音频未接入 / 不会播放”，无开启按钮、fieldset 与三滑块全部禁用',
      a.available === 'false' &&
        a.enabled === 'false' &&
        a.toggle === null &&
        a.unavailable?.text.includes('音频引擎未接入 · 不会播放') &&
        a.fieldsetDisabled === true &&
        a.ranges.length === 3 &&
        a.ranges.every((range) => range.disabled === true) &&
        a.panelText.includes('本构建未包含音频引擎，所以不会播放声音') &&
        a.feedback?.text === '音频引擎尚未接入当前构建，本预览保持静音。' &&
        a.plays.length === 0,
      { unavailable: a.unavailable, fieldsetDisabled: a.fieldsetDisabled, feedback: a.feedback?.text },
    );
    await capture('audio-01-fallback-desktop', { fullPage: false, resetScroll: false });
  } else {
    check(
      '音频真实绑定：引擎可用、默认静音、按钮 aria-pressed=false、三通道启用且默认 0.6 / 0.5 / 0.75、滑块语义齐全',
      a.available === 'true' &&
        a.toggle?.text === '开启声音' &&
        a.toggle?.ariaPressed === 'false' &&
        a.toggle?.disabled === false &&
        a.fieldsetDisabled === false &&
        a.feedback?.text === '默认静音：点击“开启声音”后才会播放。' &&
        a.ranges.length === 3 &&
        JSON.stringify(a.ranges.map((range) => [range.channel, range.value, range.ariaValueText, range.min, range.max, range.step])) ===
          JSON.stringify([
            ['music', '0.6', '60%', '0', '1', '0.01'],
            ['ambience', '0.5', '50%', '0', '1', '0.01'],
            ['sfx', '0.75', '75%', '0', '1', '0.01'],
          ]) &&
        a.ranges.map((range) => range.ariaLabel).join('|') === '音乐音量|环境声音量|提示音音量' &&
        a.plays.length === 0,
      { toggle: a.toggle, ranges: a.ranges, feedback: a.feedback?.text, plays: a.plays },
    );
    await capture('audio-02-muted-expanded-desktop', { fullPage: false, resetScroll: false });

    // 只有真实指针点击（受信用户手势）才 enable；静默期间不创建/播放媒体。
    await clickSelector(AUDIO_TOGGLE);
    await waitFor(
      "document.querySelector('[data-slice-audio]')?.getAttribute('data-audio-enabled') === 'true' && window.__sliceAudioProbe.plays.some((p) => p.src.includes('bgm-risk-tightening.ogg'))",
      8000,
      '用户手势开启真实音频',
    );
    await sleep(260);
    a = await audioSnapshot('enabled-risk');
    check(
      '音频开启（真实点击）：enabled=true、按钮变“关闭声音” aria-pressed=true、文本/ARIA 反馈当前场景=风险收紧',
      a.enabled === 'true' &&
        a.toggle?.text === '关闭声音' &&
        a.toggle?.ariaPressed === 'true' &&
        a.summaryText.includes('声音已开启') &&
        a.feedback?.text.includes('声音已开启，当前场景：风险收紧') &&
        a.feedback?.errorClass === false,
      { toggle: a.toggle, feedback: a.feedback, summary: a.summaryText },
    );
    check(
      '音频场景 setScene：开启后实际播放 risk-tightening 音乐与等待/时间层环境声，未播放白班或复盘曲目',
      countPlays(a, 'bgm/bgm-risk-tightening.ogg') >= 1 &&
        countPlays(a, 'ambience/amb-waiting-time-bed.ogg') >= 1 &&
        countPlays(a, 'bgm-day-shift.ogg') === 0 &&
        countPlays(a, 'bgm-review-warmth.ogg') === 0,
      a.plays,
    );
    await capture('audio-03-enabled-risk-desktop', { fullPage: false, resetScroll: false });

    // 三通道之一：真实键盘调整音乐音量，验证受控值、ARIA 百分比与真实控制器持久化。
    await evaluate("document.querySelector('input[data-audio-channel=\"music\"]').focus()");
    await pressKey('ArrowRight');
    await waitFor("document.querySelector('input[data-audio-channel=\"music\"]').value === '0.61'", 4000, '音乐音量滑块键盘 +1 步');
    a = await audioSnapshot('music-volume-61');
    const musicRange = a.ranges.find((range) => range.channel === 'music');
    const storedVolumes = await evaluate(`(() => {
      try { return JSON.parse(localStorage.getItem('resident-doctor.audio.slice01.v1') || 'null'); } catch { return null; }
    })()`);
    check(
      '三通道音量：真实键盘 ArrowRight 调整音乐 0.60→0.61，受控值/aria-valuetext/可见百分比同步，并写入真实音频存储',
      musicRange?.value === '0.61' &&
        musicRange?.ariaValueText === '61%' &&
        musicRange?.labelText.includes('61%') &&
        a.ranges.find((range) => range.channel === 'ambience')?.value === '0.5' &&
        a.ranges.find((range) => range.channel === 'sfx')?.value === '0.75' &&
        storedVolumes?.version === 1 &&
        storedVolumes?.volumes?.music === 0.61 &&
        storedVolumes?.volumes?.ambience === 0.5 &&
        storedVolumes?.volumes?.sfx === 0.75,
      { musicRange, storedVolumes },
    );

    // 关闭 / 再开启：关闭即停止（不再发出 play 请求），偏好保留，重新开启恢复。
    const playsBeforeMute = a.plays.length;
    await clickSelector(AUDIO_TOGGLE);
    await waitFor("document.querySelector('[data-slice-audio]')?.getAttribute('data-audio-enabled') === 'false'", 6000, '关闭音频');
    await sleep(180);
    a = await audioSnapshot('muted-again');
    check(
      '音频关闭：按钮恢复“开启声音” aria-pressed=false、反馈“声音已关闭，音量偏好已保留”，静音后不再新增 play 请求',
      a.enabled === 'false' &&
        a.toggle?.text === '开启声音' &&
        a.toggle?.ariaPressed === 'false' &&
        a.feedback?.text === '声音已关闭，音量偏好已保留。' &&
        a.ranges.find((range) => range.channel === 'music')?.value === '0.61' &&
        a.plays.length === playsBeforeMute,
      { toggle: a.toggle, feedback: a.feedback?.text, before: playsBeforeMute, after: a.plays.length },
    );
    const playsBeforeResume = a.plays.length;
    await clickSelector(AUDIO_TOGGLE);
    await waitFor("document.querySelector('[data-slice-audio]')?.getAttribute('data-audio-enabled') === 'true'", 6000, '重新开启音频');
    await sleep(240);
    a = await audioSnapshot('resumed');
    check(
      '音频重新开启：沿用已调音量，反馈恢复“声音已开启，当前场景：风险收紧”，再次请求播放 risk-tightening 场景音乐',
      a.enabled === 'true' &&
        a.feedback?.text.includes('声音已开启，当前场景：风险收紧') &&
        a.feedback?.errorClass === false &&
        a.ranges.find((range) => range.channel === 'music')?.value === '0.61' &&
        a.plays.length > playsBeforeResume &&
        a.plays.slice(playsBeforeResume).some((entry) => entry.file.endsWith('bgm/bgm-risk-tightening.ogg')),
      { feedback: a.feedback, after: a.plays.slice(playsBeforeResume) },
    );

    // 真实 SFX 事件链：请示→检查/进入复盘→提示→翻页→结束/收束。全部用真实键盘操作，探针统计真实媒体 play 请求。
    await clickSelector(AUDIO_SUMMARY);
    a = await audioSnapshot('collapsed-before-sfx-flow');
    check('音频面板可再次收起，开启状态保留', a.open === false && a.enabled === 'true', { open: a.open, enabled: a.enabled });
    await clickSelector('.slice-case__title');
    await sleep(100);
    await pressKey('Tab');
    active = await evaluate(ACTIVE);
    check('真实音频流程：从正文标题起 Tab 到首个选项', active?.optionId === 'first-line', active);
    await pressKey('ArrowDown');
    active = await evaluate(ACTIVE);
    check('真实音频流程：方向键移至请示审签', active?.optionId === 'escalation', active);
    await pressKey('Enter');
    await waitFor("!!document.querySelector('[data-selected-option=\"escalation\"]')", 5000, '真实音频流程选择请示');
    await sleep(240);
    a = await audioSnapshot('after-escalation-sfx');
    check(
      'SFX 请示/审签：选择请示触发 consult-request 一次，未重复、未误播一线确认音',
      countPlays(a, 'sfx/sfx-08-consult-request.wav') === 1 &&
        countPlays(a, 'sfx/sfx-02-confirm.wav') === 0 &&
        a.feedback?.errorClass === false,
      a.plays,
    );
    await capture('audio-04-escalation-sfx-desktop', { fullPage: false });
    await pressKey('Tab');
    active = await evaluate(ACTIVE);
    check('真实音频流程：选择后 Tab 到结束本例按钮', active?.action === 'finish-case', active);
    await pressKey('Enter');
    await waitFor("!!document.querySelector('.slice-debrief')", 6000, '真实音频流程进入科普复盘');
    await waitFor("window.__sliceAudioProbe.plays.some((p) => p.src.includes('bgm-review-warmth.ogg'))", 7000, '真实音频切换到复盘场景');
    await sleep(260);
    a = await audioSnapshot('after-enter-debrief');
    check(
      'SFX + 场景：结束本例进入复盘触发 review-enter 一次，场景切到 debrief 并实际播放复盘音乐',
      countPlays(a, 'sfx/sfx-15-review-enter.wav') === 1 &&
        a.scene === 'debrief' &&
        countPlays(a, 'bgm/bgm-review-warmth.ogg') >= 1 &&
        a.feedback?.errorClass === false,
      { plays: a.plays, scene: a.scene, feedback: a.feedback?.text },
    );
    await pressKey('Tab');
    await pressKey('Tab');
    await pressKey('Tab');
    active = await evaluate(ACTIVE);
    check('真实音频流程：Tab×3 到首次提示“知道了”', active?.action === 'dismiss-intro', active);
    await pressKey('Enter');
    await waitFor("document.querySelector('.slice-debrief')?.getAttribute('data-intro-visible') === 'false'", 4000, '真实音频流程关闭首次提示');
    await sleep(220);
    a = await audioSnapshot('after-dismiss-intro');
    check('SFX 提示：关闭首次提示触发中性提示 notice 一次', countPlays(a, 'sfx/sfx-04-neutral-notice.wav') === 1, a.plays);
    await pressKey('Enter');
    await waitFor("document.querySelector('[data-slice-field=\"diagnosis_plain\"]')?.getAttribute('data-expanded') === 'false'", 4000, '真实音频流程折叠字段');
    await sleep(160);
    await pressKey(' ');
    await waitFor("document.querySelector('[data-slice-field=\"diagnosis_plain\"]')?.getAttribute('data-expanded') === 'true'", 4000, '真实音频流程展开字段');
    await sleep(240);
    a = await audioSnapshot('after-field-toggles');
    check(
      'SFX 翻页：折叠/展开科普字段各触发 page-turn 一次（共 2 次，未重复触发）',
      countPlays(a, 'sfx/sfx-05-page-turn.wav') === 2,
      a.plays,
    );
    for (let index = 1; index <= 7; index += 1) await pressKey('Tab');
    await pressKey('Tab');
    active = await evaluate(ACTIVE);
    check('真实音频流程：Tab×8 到“继续（不强制阅读）”', active?.action === 'skip-footer', active);
    await pressKey('Enter');
    await waitFor("!!document.querySelector('.slice-summary')", 5000, '真实音频流程跳过科普');
    await sleep(260);
    a = await audioSnapshot('after-debrief-skip');
    check(
      'SFX 复盘跳过/收束：触发 review-complete 一次，音频保持开启且无错误反馈',
      countPlays(a, 'sfx/sfx-16-review-complete.wav') === 1 &&
        a.enabled === 'true' &&
        a.feedback?.errorClass === false &&
        a.scene === 'ending',
      { counts: a.plays.reduce((acc, entry) => ({ ...acc, [entry.file]: (acc[entry.file] ?? 0) + 1 }), {}), enabled: a.enabled, scene: a.scene },
    );
    checkOverflow('真实音频 SFX 流程结束小结', await evaluate(OVERFLOW));
  }

  // 重载到干净初始态（真实音频只持久化音量，不持久化开启状态），再跑既有无音频依赖的键盘/复盘回归。
  await open('/preview.html?bar=0');
  a = await audioSnapshot('fresh-after-reload');
  check(
    '刷新后恢复默认静音（不自动恢复播放）：无新增 play，真实构建沿用已保存的音乐音量',
    a.enabled === 'false' &&
      a.plays.length === 0 &&
      (EXPECT_REAL_AUDIO
        ? a.available === 'true' && a.toggle?.text === '开启声音' && a.ranges.find((range) => range.channel === 'music')?.value === '0.61'
        : a.available === 'false' && a.toggle === null),
    { audioMode: report.audioMode, enabled: a.enabled, music: a.ranges.find((range) => range.channel === 'music')?.value, plays: a.plays },
  );

  // ───────────────────────── 2. 仅键盘：Tab / 方向键 / Enter 选择 · 受控反馈与 HUD 联动 ─────────────────────────
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('键盘：第一次 Tab 聚焦第一个可用选项（跳过被禁用项不可达）', active?.optionId === 'first-line', active);
  const focusRing = await evaluate(FOCUS_STYLE);
  check('键盘：选项 focus-visible 焦点环可见（实线轮廓）', focusRing?.outlineStyle === 'solid' && parseFloat(focusRing.outlineWidth) >= 2, focusRing);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('键盘：第二次 Tab 到请示审签选项', active?.optionId === 'escalation', active);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('键盘：第三次 Tab 到会诊选项（被禁用项不在 Tab 序列）', active?.optionId === 'consult', active);
  await pressKey('ArrowUp');
  active = await evaluate(ACTIVE);
  check('键盘：方向键 ↑ 回到请示审签', active?.optionId === 'escalation', active);
  await pressKey('ArrowDown');
  active = await evaluate(ACTIVE);
  check('键盘：方向键 ↓ 到会诊', active?.optionId === 'consult', active);
  await pressKey('ArrowUp');
  active = await evaluate(ACTIVE);
  check('键盘：方向键 ↑ 再次回到请示审签', active?.optionId === 'escalation', active);
  await pressKey('Enter');
  await waitFor("document.querySelector('[data-selected-option=\"escalation\"]') && document.querySelector('[data-has-feedback=\"true\"]')", 5000, '选择请示审签后的反馈');
  s = await snapshot('selected-escalation');
  check('选择后：键盘 Enter 记录选择并锁定其余选项', s.selectedOptions.join(',') === 'escalation' && s.pressedTrue.join(',') === 'escalation' && s.disabledOptionCount === 5 && s.enabledOptionIds.length === 0, { selected: s.selectedOptions, disabled: s.disabledOptionCount });
  check('选择后：反馈区域（role=status / aria-live=polite）展示占位反馈', s.feedback.hasFeedback === 'true' && s.feedback.text.includes('已发起：请示与审签（占位）') && s.feedback.text.includes('回传前不视为已执行') && s.feedback.text.includes('占位反馈'), s.feedback.text.slice(0, 150));
  check('选择后：HUD 授权切换到“需请示审签”并加入待审签回传待办', s.authorizationScope === 'needs-escalation' && s.hudText.includes('当前：需请示审签') && s.hudText.includes('4 项未完成') && s.hudText.includes('待回传 1') && s.hudText.includes('等待上级审签回传（占位）'), s.hudText.match(/当前：需请示审签/)?.[0]);
  check('选择后：出现“结束本例，查看科普复盘”入口', s.handoffText.includes('结束本例，查看科普复盘') && s.handoffText.includes('默认展示病例科普复盘'), s.handoffText.slice(0, 90));
  checkOverflow('桌面选择后的遭遇', await evaluate(OVERFLOW));
  await capture('02-encounter-escalation-desktop');

  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('选择后 Tab：焦点直接到“结束本例”按钮（禁用选项被跳过）', active?.action === 'finish-case', active);
  const finishRing = await evaluate(FOCUS_STYLE);
  check('键盘：结束按钮 focus-visible 焦点环可见', finishRing?.outlineStyle === 'solid' && parseFloat(finishRing.outlineWidth) >= 2, finishRing);
  await pressKey('Enter');
  await waitFor("!!document.querySelector('.slice-debrief')", 5000, '进入科普复盘');
  await sleep(180);

  // ───────────────────────── 3. 方案 B 科普复盘：默认八字段、首次提示、可折叠、可跳过、可再次查看 ─────────────────────────
  s = await snapshot('first-debrief');
  check('进入复盘：焦点自动交给复盘区域（article，非模态）', s.active?.className.includes('slice-debrief') === true && s.debrief.hasDialog === false && s.debrief.hasAriaModal === false, s.active);
  check('复盘默认展示八个字段并全部展开', s.debrief.fieldCount === 8 && s.debrief.expandedFields === 8 && s.debrief.toggleCount === 8 && s.debrief.toggleExpandedCount === 8, { fields: s.debrief.fieldCount, expanded: s.debrief.expandedFields });
  check('复盘审校标识：开发占位（未标审校通过）', s.debrief.reviewStatus === 'placeholder' && s.debrief.reviewBadge === '开发占位', s.debrief.reviewBadge);
  check('首次提示显示且不是阻断层：顶部跳过与底部继续同时存在', s.debrief.introVisible === 'true' && s.debrief.introExists && s.debrief.introText.includes('首次提示') && s.debrief.introText.includes('这条提示只出现一次') && s.debrief.topSkip.includes('跳过科普，继续') && s.debrief.footerSkip.includes('继续（不强制阅读）') && s.debrief.collapse.includes('收起复盘'), { introVisible: s.debrief.introVisible, topSkip: s.debrief.topSkip, footerSkip: s.debrief.footerSkip });
  const debriefText = await evaluate("document.querySelector('.slice-debrief').innerText");
  check('复盘内容：八个字段标题与夹具占位正文均已渲染', ['通俗解读', '需要留意的信号', '常见误区', '复盘思路', '何时应及时求助', '延伸一点 · 冷知识', '参考来源', '适用范围与边界', '【占位】用通俗语言解释本病例发生了什么的段落', '【占位】常见误区 B：待医学审校填写', 'fixture://resident-ui/slice-01/placeholder'].every((piece) => debriefText.includes(piece)), '8 字段 + 来源占位');
  check('复盘上下文与 HUD：夜班复盘标题保留、授权状态保持需请示审签', s.debrief.context.includes('夜班复盘 · 占位病例 01') && s.debrief.context.includes('对应病例：夜间合成遭遇 01 · 占位病例') && s.authorizationScope === 'needs-escalation', s.debrief.context);
  checkOverflow('桌面首次复盘', await evaluate(OVERFLOW));
  await capture('03-debrief-first-visit-desktop');

  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('复盘键盘：Tab 首先到显眼的顶部“跳过科普，继续”按钮', active?.action === 'skip' && active.text.includes('跳过科普，继续'), active);
  const skipRing = await evaluate(FOCUS_STYLE);
  check('复盘键盘：跳过按钮 focus-visible 焦点环可见', skipRing?.outlineStyle === 'solid' && parseFloat(skipRing.outlineWidth) >= 2, skipRing);
  await capture('04-debrief-skip-focus-desktop', { fullPage: false });
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('复盘键盘：第二个 Tab 到“收起复盘”', active?.action === 'collapse', active);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('复盘键盘：第三个 Tab 到首次提示的“知道了”', active?.action === 'dismiss-intro', active);
  await pressKey('Enter');
  await waitFor("document.querySelector('.slice-debrief')?.getAttribute('data-intro-visible') === 'false'", 4000, '关闭首次提示');
  s = await snapshot('intro-dismissed');
  check('首次提示“知道了”：提示条消失，焦点移至第一个字段开关而非掉回 body', s.debrief.introVisible === 'false' && s.debrief.introExists === false && s.active?.field === 'diagnosis_plain', s.active);
  await pressKey('Enter');
  await waitFor("document.querySelector('[data-slice-field=\"diagnosis_plain\"]')?.getAttribute('data-expanded') === 'false'", 4000, '折叠通俗解读');
  s = await snapshot('first-collapsed');
  check('字段键盘：Enter 折叠“通俗解读”，aria-expanded=false 且正文不可见', s.firstField.ariaExpanded === 'false' && s.firstField.bodyHidden === true && s.firstField.bodyDisplay === 'none' && s.debrief.collapsedFields === 1 && s.debrief.expandedFields === 7, s.firstField);
  await pressKey(' ');
  await waitFor("document.querySelector('[data-slice-field=\"diagnosis_plain\"]')?.getAttribute('data-expanded') === 'true'", 4000, '再次展开通俗解读');
  s = await snapshot('first-expanded');
  check('字段键盘：空格再次展开“通俗解读”，aria-expanded=true 且正文恢复可见', s.firstField.ariaExpanded === 'true' && s.firstField.bodyHidden === false && s.firstField.bodyDisplay !== 'none' && s.debrief.expandedFields === 8, s.firstField);
  for (let index = 1; index <= 7; index += 1) await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('复盘键盘：依次 Tab 经过其余 7 个字段开关，到达最后一个字段', active?.field === 'scope_disclaimer', active);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('复盘键盘：再 Tab 到底部“继续（不强制阅读）”按钮', active?.action === 'skip-footer' && active.text.includes('继续（不强制阅读）'), active);
  await pressKey('Enter');
  await waitFor("!!document.querySelector('.slice-summary')", 5000, '底部按钮跳过复盘后的结算占位页');
  await sleep(150);
  s = await snapshot('closed-after-footer-skip');
  check('底部继续：进入病例小结，复盘结果 skipped，焦点跟到小结标题', s.outcome === 'skipped' && s.active?.className.includes('slice-summary__title') === true && s.summaryText.includes('已跳过科普') && s.summaryText.includes('本例处置已结算（占位）'), { outcome: s.outcome, active: s.active });
  check('小结：首次提示文案不再出现，HUD 出现“再次查看病例科普与复盘”入口', !s.summaryText.includes('第一次遇到病例科普复盘') && !s.summaryText.includes('这条提示只出现一次') && s.reopen === true && s.reopenCount === 1 && s.debrief.exists === false, { reopen: s.reopen, reopenCount: s.reopenCount });
  await capture('05-summary-skipped-desktop');

  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('小结键盘：Tab 到“再次查看科普复盘”（inline）', active?.action === 'reopen-inline', active);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('小结键盘：再 Tab 到“重新开始演示”', active?.action === 'restart-demo', active);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('小结键盘：第三次 Tab 到 HUD 的原生音频设置入口（details/summary，可键盘展开）', active?.className.includes('slice-audio__summary') === true && active?.text.includes('音频设置'), active);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('小结键盘：第四次 Tab 到 HUD 的再次查看入口（reopen slot）', active?.action === 'reopen', active);
  await pressKey('Enter');
  await waitFor("!!document.querySelector('.slice-debrief')", 5000, '从 HUD 再次查看复盘');
  await sleep(180);
  s = await snapshot('reopen-after-skip');
  check('再次查看：复盘重新展示八字段，但首次提示不再出现', s.debrief.introVisible === 'false' && s.debrief.introExists === false && !s.debrief.introMarkText.includes('第一次遇到') && s.debrief.expandedFields === 8 && s.debrief.fieldCount === 8 && s.active?.className.includes('slice-debrief') === true, { introVisible: s.debrief.introVisible, introText: s.debrief.introMarkText });
  await pressKey('Escape');
  await waitFor("!!document.querySelector('.slice-summary')", 5000, 'Esc 跳过复盘');
  await sleep(150);
  s = await snapshot('closed-after-escape');
  check('Esc：从再次查看的复盘直接跳过，结果为 skipped，焦点回到小结标题', s.outcome === 'skipped' && s.active?.className.includes('slice-summary__title') === true && s.summaryText.includes('已跳过科普'), s.active);

  // 从这次小结再次通过 HUD 打开，验证“收起复盘”同样关闭且不重复提示。
  for (let index = 0; index < 4; index += 1) await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('Esc 后小结：Tab×4 再次到 HUD reopen 入口', active?.action === 'reopen', active);
  await pressKey('Enter');
  await waitFor("!!document.querySelector('.slice-debrief')", 5000, '再次打开复盘以验证收起');
  await sleep(160);
  s = await snapshot('reopen-for-collapse');
  check('第二次再次查看：首次提示依旧隐藏', s.debrief.introVisible === 'false' && s.debrief.introExists === false, s.debrief.introVisible);
  await pressKey('Tab');
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('复盘键盘：Tab×2 到“收起复盘”', active?.action === 'collapse', active);
  await pressKey('Enter');
  await waitFor("document.querySelector('.slice-summary')?.getAttribute('data-review-outcome') === 'collapsed'", 4000, '收起整条复盘');
  await sleep(120);
  s = await snapshot('closed-after-collapse');
  check('收起复盘：进入小结，结果 collapsed，文案正确，首次提示不再出现', s.outcome === 'collapsed' && s.summaryText.includes('已收起整条科普复盘') && s.active?.className.includes('slice-summary__title') === true && s.reopen === true, { outcome: s.outcome, active: s.active });
  await capture('06-summary-collapsed-desktop');

  // ───────────────────────── 4. 新会话直接落在复盘：顶部跳过在首次提示可见时可用，且跳过视为已提示 ─────────────────────────
  await setViewport(1440, 960);
  await open(stateUrl({ phase: 'debrief', shift: 'day', selection: 'first-line' }));
  s = await snapshot('fresh-debrief-day');
  check('新会话直接进入日间复盘：首次提示显示、八字段默认展开', s.debrief.introVisible === 'true' && s.debrief.introExists === true && s.debrief.expandedFields === 8 && s.shiftKind === 'day', { shift: s.shiftKind, intro: s.debrief.introVisible });
  active = await evaluate(ACTIVE);
  check('直接进入复盘：初始焦点在复盘区域', active?.className.includes('slice-debrief') === true, active);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('直接进入复盘：Tab 到顶部跳过按钮', active?.action === 'skip', active);
  await pressKey('Enter');
  await waitFor("!!document.querySelector('.slice-summary')", 5000, '首次提示显示时直接跳过');
  await sleep(120);
  s = await snapshot('skip-while-intro-visible');
  check('首次提示可见时直接跳过：结果 skipped，无阻断', s.outcome === 'skipped' && s.active?.className.includes('slice-summary__title') === true, s.outcome);
  for (let index = 0; index < 4; index += 1) await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('跳过并再次查看：Tab×4 到 HUD reopen', active?.action === 'reopen', active);
  await pressKey('Enter');
  await waitFor("!!document.querySelector('.slice-debrief')", 5000, '跳过后的再次查看');
  await sleep(160);
  s = await snapshot('reopen-after-direct-skip');
  check('跳过时自动记录“已提示”：再次查看不重复显示首次提示，审校标识仍为占位', s.debrief.introVisible === 'false' && s.debrief.introExists === false && s.debrief.reviewStatus === 'placeholder' && s.debrief.fieldCount === 8, { introVisible: s.debrief.introVisible, review: s.debrief.reviewStatus });
  await pressKey('Escape');
  await waitFor("!!document.querySelector('.slice-summary')", 4000, 'Esc 跳过');
  await sleep(100);

  // ───────────────────────── 5. 白班 / 轮转科室：与夜班共用同一外壳 ─────────────────────────
  await open(stateUrl({ phase: 'encounter', shift: 'day' }));
  s = await snapshot('day-encounter');
  check('白班轮转：同一外壳展示白班、心血管内科、轮转科室（占位）与 T+03:25', s.shiftKind === 'day' && s.anchorDepartment === 'false' && s.hudText.includes('白班') && s.hudText.includes('心血管内科') && s.hudText.includes('轮转科室（占位）') && s.hudText.includes('T+03:25') && s.hudText.includes('白班与夜班同为正式班次'), s.hudText.slice(0, 200));
  check('白班 HUD：不显示急诊主轴标签，授权内一线初始高亮', !s.hudText.includes('急诊主轴') && s.authorizationScope === 'in-scope' && s.hudText.includes('当前：授权内一线'), s.authorizationScope);
  checkOverflow('桌面白班遭遇', await evaluate(OVERFLOW));
  await capture('07-encounter-day-desktop');

  // ───────────────────────── 6. 窄屏 390×844：遭遇与复盘均无横向溢出，跳过按钮首屏可达 ─────────────────────────
  await setViewport(390, 844);
  await open('/preview.html?bar=0');
  s = await snapshot('narrow-encounter');
  check('窄屏遭遇：核心内容与全部选项仍渲染', s.optionCount === 5 && s.hudText.includes('规培最后一周') && s.hudText.includes('急诊科'), { optionCount: s.optionCount });
  checkOverflow('窄屏 390px 遭遇', await evaluate(OVERFLOW));
  const narrowLayout = await evaluate(`(() => { const hud = document.querySelector('.slice-hud'); const stage = document.querySelector('.slice-stage'); return { stageWidth: Math.round(stage.getBoundingClientRect().width), hudColumns: getComputedStyle(hud).gridTemplateColumns.split(' ').length, hudTop: Math.round(hud.getBoundingClientRect().top + window.scrollY), hudWidth: Math.round(hud.getBoundingClientRect().width) }; })()`);
  check('窄屏遭遇：HUD 单列堆叠在工作区之后且不超出屏幕', narrowLayout.hudColumns === 1 && narrowLayout.stageWidth <= 390 && narrowLayout.hudWidth <= 390, narrowLayout);
  await capture('08-encounter-night-390');

  // 窄屏音频入口：真实指针展开，检查三通道与入口在 390px 下可操作、无横向溢出。
  await clickSelector(AUDIO_SUMMARY);
  a = await audioSnapshot('narrow-audio-open');
  const narrowAudioPanel = await evaluate(`(() => { const panel = document.querySelector('[data-slice-audio] .slice-audio__panel'); const summary = document.querySelector('[data-slice-audio] > summary'); const p = panel.getBoundingClientRect(); const s = summary.getBoundingClientRect(); return { panelLeft: Math.round(p.left), panelRight: Math.round(p.right), panelWidth: Math.round(p.width), summaryHeight: Math.round(s.height), panelHeight: Math.round(p.height) }; })()`);
  check(
    '窄屏 390px 音频面板：真实指针展开成功、三通道与 entry 完整、面板在视口内且 summary 触控高度≥44px',
    a.exists &&
      a.open === true &&
      a.ranges.length === 3 &&
      a.ranges.every((range) => range.disabled === !EXPECT_REAL_AUDIO) &&
      a.plays.length === 0 &&
      narrowAudioPanel.panelLeft >= 0 &&
      narrowAudioPanel.panelRight <= 390 &&
      narrowAudioPanel.panelWidth > 240 &&
      narrowAudioPanel.summaryHeight >= 44,
    { audioMode: report.audioMode, ...narrowAudioPanel, summary: a.summaryText },
  );
  checkOverflow('窄屏 390px 音频面板（展开）', await evaluate(OVERFLOW));
  await capture('audio-05-narrow-390', { fullPage: false, resetScroll: false });

  await open(stateUrl({ phase: 'debrief', shift: 'night' }));
  s = await snapshot('narrow-debrief');
  check('窄屏复盘：八字段默认展开、首次提示与跳过按钮可见', s.debrief.fieldCount === 8 && s.debrief.expandedFields === 8 && s.debrief.introExists === true && s.debrief.topSkip.includes('跳过科普，继续'), { fields: s.debrief.fieldCount });
  checkOverflow('窄屏 390px 复盘', await evaluate(OVERFLOW));
  const skipRect = await evaluate(`(() => { const el = document.querySelector('[data-slice-action="skip"]'); const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height), width: Math.round(r.width), display: cs.display, visibility: cs.visibility }; })()`);
  check('窄屏复盘：顶部跳过按钮完整位于首屏 390px 内且尺寸充足', skipRect.left >= 0 && skipRect.right <= 390 && skipRect.top >= 0 && skipRect.bottom <= 844 && skipRect.width >= 120 && skipRect.height >= 44, skipRect);
  await capture('09-debrief-first-visit-390');
  const center = { x: Math.round((skipRect.left + skipRect.right) / 2), y: Math.round((skipRect.top + skipRect.bottom) / 2) };
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: center.x, y: center.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: center.x, y: center.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: center.x, y: center.y, button: 'left', clickCount: 1 });
  await waitFor("document.querySelector('.slice-summary')?.getAttribute('data-review-outcome') === 'skipped'", 4000, '窄屏指针点击跳过');
  await sleep(140);
  s = await snapshot('narrow-summary');
  check('窄屏复盘：真实指针点击顶部跳过成功，进入 skipped 小结且保留 HUD 再次查看入口', s.outcome === 'skipped' && s.reopen === true && s.summaryText.includes('已跳过科普'), s.outcome);
  checkOverflow('窄屏 390px 小结', await evaluate(OVERFLOW));
  await capture('10-summary-390', { fullPage: false });

  // ───────────────────────── 7. 200% 缩放：预览字号放大与浏览器 200% 等效视口 ─────────────────────────
  await setViewport(1440, 960);
  await open(stateUrl({ phase: 'encounter', shift: 'night', fontScale: 2 }));
  const zoomInfo = await evaluate(`({ rootFont: getComputedStyle(document.documentElement).fontSize, bodyWidth: document.body.scrollWidth, innerWidth: window.innerWidth })`);
  check('字号放大 200%：根字号为 32px（默认 16px 的两倍）', zoomInfo.rootFont === '32px', zoomInfo);
  s = await snapshot('zoom200-encounter');
  check('字号放大 200%：遭遇选项完整、无横向溢出', s.optionCount === 5 && s.disabledOptionCount === 1, { optionCount: s.optionCount });
  checkOverflow('字号 200% 遭遇', await evaluate(OVERFLOW));
  await capture('11-encounter-zoom200', { quality: 80 });

  await clickSelector(AUDIO_SUMMARY);
  a = await audioSnapshot('zoom200-audio-open');
  check(
    '字号 200% 音频面板：真实指针展开，三通道与开关仍完整渲染（降级模式明确禁用）',
    a.open === true &&
      a.ranges.length === 3 &&
      a.ranges.every((range) => range.disabled === !EXPECT_REAL_AUDIO) &&
      a.fieldsetDisabled === !EXPECT_REAL_AUDIO,
    { audioMode: report.audioMode, open: a.open, ranges: a.ranges.length, fieldsetDisabled: a.fieldsetDisabled },
  );
  checkOverflow('字号 200% 音频面板（展开）', await evaluate(OVERFLOW));
  await capture('audio-06-zoom200', { fullPage: false, resetScroll: false, quality: 80 });

  await open(stateUrl({ phase: 'debrief', shift: 'night', fontScale: 2 }));
  s = await snapshot('zoom200-debrief');
  const zoomSkip = await evaluate(`(() => { const el = document.querySelector('[data-slice-action="skip"]'); const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; })()`);
  check('字号放大 200% 复盘：八字段、提示、跳过按钮完整，无横向溢出', s.debrief.fieldCount === 8 && s.debrief.introExists === true && zoomSkip.left >= 0 && zoomSkip.right <= 1440 && zoomSkip.top >= 0 && zoomSkip.height >= 44, zoomSkip);
  checkOverflow('字号 200% 复盘', await evaluate(OVERFLOW));
  await capture('12-debrief-zoom200', { quality: 80 });

  // 浏览器整页 200% 缩放：1440×960 物理窗口下 CSS 视口为 720×480，DPR=2。
  await setViewport(720, 480, 2);
  await open('/preview.html?bar=0');
  await evaluate('window.scrollTo(0, 0)');
  s = await snapshot('browser-zoom200-equivalent');
  check('浏览器 200% 缩放等效（720 CSS px / DPR 2）遭遇：全部选项渲染且 HUD 重排', s.optionCount === 5 && s.disabledOptionCount === 1, { optionCount: s.optionCount });
  checkOverflow('浏览器 200% 缩放等效遭遇', await evaluate(OVERFLOW));
  await capture('13-encounter-browserzoom200', { quality: 80 });

  // ───────────────────────── 8. prefers-reduced-motion：关闭非必要过渡/动画 ─────────────────────────
  await setViewport(1440, 960);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open('/preview.html?bar=0');
  const motion = await evaluate(`(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sample = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return {
        selector,
        animationDuration: cs.animationDuration,
        animationIterationCount: cs.animationIterationCount,
        transitionDuration: cs.transitionDuration,
        transitionDelay: cs.transitionDelay,
        scrollBehavior: cs.scrollBehavior,
        transform: cs.transform,
      };
    };
    return { media, samples: ['.slice-shell', '.slice-option', '.slice-option__state', '.slice-hud__card', '.slice-update__dot'].map(sample).filter(Boolean) };
  })()`);
  const motionOk = motion.media === true && motion.samples.every((sample) => parseFloat(sample.animationDuration) <= 0.001 && sample.animationIterationCount === '1' && parseFloat(sample.transitionDuration) <= 0.001 && (sample.transitionDelay === '0s' || parseFloat(sample.transitionDelay) <= 0.001));
  check('prefers-reduced-motion=reduce：过渡/动画时长降至 ≤0.001s，非必要动效关闭', motionOk, motion);
  await pressKey('Tab');
  active = await evaluate(ACTIVE);
  check('减少动效模式下键盘操作仍然可用（Tab 到首个选项）', active?.optionId === 'first-line', active);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  // ───────────────────────── 9. 开发预览控制台冒烟：夹具切换按钮真实生效 ─────────────────────────
  await open('/preview.html');
  const previewBar = await evaluate(`(() => { const bar = document.querySelector('.preview-bar'); return { exists: !!bar, label: bar?.getAttribute('aria-label') ?? '', buttons: bar ? bar.querySelectorAll('button').length : 0, selects: bar ? bar.querySelectorAll('select').length : 0 }; })()`);
  check('预览控制台：可见、可访问命名、包含夹具/阶段/缩放/阅读开关', previewBar.exists && previewBar.buttons >= 10 && previewBar.selects === 1 && previewBar.label.includes('原型预览控制台'), previewBar);
  a = await audioSnapshot('preview-initial');
  check(
    '预览控制台初始：音频入口默认静音、场景=风险收紧、尚未发出播放请求',
    a.exists && a.enabled === 'false' && a.scene === 'risk-tightening' && a.plays.length === 0,
    { enabled: a.enabled, scene: a.scene, plays: a.plays },
  );
  if (EXPECT_REAL_AUDIO) {
    await clickSelector(AUDIO_SUMMARY);
    await clickSelector(AUDIO_TOGGLE);
    await waitFor(
      "document.querySelector('[data-slice-audio]')?.getAttribute('data-audio-enabled') === 'true' && window.__sliceAudioProbe.plays.some((p) => p.src.includes('bgm-risk-tightening.ogg'))",
      8000,
      '预览控制台真实开启音频',
    );
  }
  await clickPreviewButton('夹具班次', '白班');
  await waitFor(
    "document.querySelector('.slice-shell')?.getAttribute('data-shift-kind') === 'day' && document.querySelector('[data-slice-audio]')?.getAttribute('data-audio-scene') === 'day-shift'",
    5000,
    '预览控制台切换白班并同步音频场景',
  );
  if (EXPECT_REAL_AUDIO) {
    await waitFor("window.__sliceAudioProbe.plays.some((p) => p.src.includes('bgm-day-shift.ogg'))", 7000, '真实音频切到白班场景');
  }
  await sleep(260);
  a = await audioSnapshot('preview-day');
  check(
    '按 UI 场景 setScene：切换白班心内后场景=day-shift，开启状态跨夹具保留；真实模式实际播放白班音乐与诊室环境声',
    a.scene === 'day-shift' &&
      a.enabled === String(EXPECT_REAL_AUDIO) &&
      (EXPECT_REAL_AUDIO
        ? a.available === 'true' &&
          a.summaryText.includes('声音已开启') &&
          a.toggle?.text === '关闭声音' &&
          a.feedback?.errorClass === false &&
          countPlays(a, 'bgm/bgm-day-shift.ogg') >= 1 &&
          countPlays(a, 'ambience/amb-day-clinic-roomtone.ogg') >= 1
        : a.available === 'false' && a.toggle === null && a.plays.length === 0),
    { audioMode: report.audioMode, scene: a.scene, enabled: a.enabled, summary: a.summaryText, feedback: a.feedback?.text, plays: a.plays },
  );
  if (EXPECT_REAL_AUDIO) {
    // 夹具切换后原生 details 会重新收起；用真实指针再次展开，验证玩家可见的文本/ARIA 反馈。
    await clickSelector(AUDIO_SUMMARY);
    await sleep(140);
    a = await audioSnapshot('preview-day-expanded');
    check(
      '真实模式展开白班音频设置：可见状态反馈“声音已开启，当前场景：白班日常。”，无错误样式',
      a.open === true && a.feedback?.text === '声音已开启，当前场景：白班日常。' && a.feedback?.errorClass === false && a.feedback?.role === 'status' && a.feedback?.ariaLive === 'polite',
      { feedback: a.feedback },
    );
    await capture('audio-07-preview-day-enabled-desktop', { fullPage: false });
  }
  let previewShift = await evaluate(ACTIVE);
  previewShift = await evaluate("document.querySelector('.slice-hud').innerText.includes('心血管内科') && document.querySelector('.slice-hud').innerText.includes('白班')");
  check('预览控制台：点击“白班 · 心内科”后夹具切换到白班轮转科室', previewShift === true, previewShift);
  await clickPreviewButton('起始阶段', '科普复盘');
  await waitFor(
    "!!document.querySelector('.slice-debrief') && document.querySelector('[data-slice-audio]')?.getAttribute('data-audio-scene') === 'debrief'",
    5000,
    '预览控制台切换科普复盘并同步音频场景',
  );
  if (EXPECT_REAL_AUDIO) {
    await waitFor("window.__sliceAudioProbe.plays.some((p) => p.src.includes('bgm-review-warmth.ogg'))", 7000, '真实音频切到复盘场景');
  }
  await sleep(220);
  a = await audioSnapshot('preview-debrief');
  check(
    '按 UI 阶段 setScene：进入科普复盘后场景=debrief；真实模式实际播放复盘曲目，开启状态与无错误反馈保持',
    a.scene === 'debrief' &&
      a.enabled === String(EXPECT_REAL_AUDIO) &&
      (EXPECT_REAL_AUDIO
        ? a.available === 'true' &&
          a.summaryText.includes('声音已开启') &&
          a.toggle?.text === '关闭声音' &&
          a.feedback?.errorClass === false &&
          countPlays(a, 'bgm/bgm-review-warmth.ogg') >= 1
        : a.available === 'false' && a.toggle === null && a.plays.length === 0),
    { audioMode: report.audioMode, scene: a.scene, enabled: a.enabled, summary: a.summaryText, feedback: a.feedback?.text, plays: a.plays },
  );
  if (EXPECT_REAL_AUDIO) {
    await clickSelector(AUDIO_SUMMARY);
    await sleep(140);
    a = await audioSnapshot('preview-debrief-expanded');
    check(
      '真实模式展开复盘音频设置：可见状态反馈“声音已开启，当前场景：科普复盘。”，无错误样式',
      a.open === true && a.feedback?.text === '声音已开启，当前场景：科普复盘。' && a.feedback?.errorClass === false && a.feedback?.role === 'status' && a.feedback?.ariaLive === 'polite',
      { feedback: a.feedback },
    );
    await capture('audio-08-preview-debrief-enabled-desktop', { fullPage: false });
  }
  const previewDebrief = await snapshot('preview-bar-debrief');
  check('预览控制台：点击“科普复盘”后直接展示复盘与首次提示', previewDebrief.debrief.exists && previewDebrief.debrief.introVisible === 'true' && previewDebrief.shiftKind === 'day' && previewDebrief.debrief.fieldCount === 8, { shift: previewDebrief.shiftKind, intro: previewDebrief.debrief.introVisible });
  await capture('14-preview-console-desktop', { fullPage: false });

  check('全过程无未捕获异常 / console.error / 资源加载错误', report.consoleErrors.length === 0, report.consoleErrors);
  report.status = 'passed';
} catch (error) {
  report.status = 'failed';
  report.error = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error);
  console.error(`\nERROR  ${report.error}`);
} finally {
  report.finishedAt = new Date().toISOString();
  report.summary = { passed, failed: report.checks.length - passed, total: report.checks.length, screenshots: report.screenshots.length };
  await writeFile(join(EVIDENCE, 'browser-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  await cleanup();
  console.log(`\nSUMMARY  ${report.status}  checks ${report.summary.passed}/${report.summary.total}  screenshots ${report.summary.screenshots}  consoleErrors ${report.consoleErrors.length}`);
  process.exit(report.status === 'passed' ? 0 : 1);
}
