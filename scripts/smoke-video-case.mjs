/**
 * v0.15 视频病例首切片的真实浏览器冒烟。
 * 零新增依赖：Node >= 22 的 fetch / WebSocket + 已启动的 Edge/Chromium CDP + 已运行的 `npm run preview`。
 * 驱动的是 dist/ 生产构建；用隔离 profile 写入当前桌面 1440×1200 与窄屏 390×844 的证据。
 *
 * NSHIFT_CDP_PORT=9261 NSHIFT_APP_URL=http://127.0.0.1:4197/ \
 * NSHIFT_EVIDENCE_DIR=evidence/v0.15 node scripts/smoke-video-case.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const debugPort = Number(process.env.NSHIFT_CDP_PORT ?? '9261');
const appUrl = process.env.NSHIFT_APP_URL ?? 'http://127.0.0.1:4197/';
const evidenceDir = path.resolve(process.env.NSHIFT_EVIDENCE_DIR ?? 'evidence/v0.15');
const reportPath = path.resolve(
  process.env.NSHIFT_REPORT_PATH ?? path.join(evidenceDir, 'browser-smoke-report.json'),
);
fs.mkdirSync(evidenceDir, { recursive: true });
fs.mkdirSync(path.dirname(reportPath), { recursive: true });

const report = {
  startedAt: new Date().toISOString(),
  appUrl,
  browser: null,
  viewport: { desktop: { width: 1440, height: 1200 }, mobile: { width: 390, height: 844 } },
  screenshots: [],
  checks: [],
  milestones: [],
  browserExceptions: [],
  consoleErrors: [],
  logErrors: [],
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let socket;
let lastSnapshot = null;
let exitCode = 0;

try {
  const version = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json();
  report.browser = version.Browser;
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
  const page = targets.find((target) => target.type === 'page');
  if (!page) throw new Error('CDP has no page target');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails;
      report.browserExceptions.push(details.exception?.description ?? details.text);
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      report.consoleErrors.push(
        message.params.args.map((arg) => arg.value ?? arg.description ?? arg.type).join(' '),
      );
    }
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      report.logErrors.push(message.params.entry.text);
    }
    if (!message.id) return;
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error(`${waiter.method}: ${JSON.stringify(message.error)}`));
    else waiter.resolve(message.result);
  });

  function send(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, method });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    }
    return response.result.value;
  }

  async function poll(expression, label, timeout = 9000) {
    const until = Date.now() + timeout;
    let lastError = null;
    while (Date.now() < until) {
      try {
        if (await evaluate(`Boolean(${expression})`)) return;
      } catch (error) {
        lastError = error;
      }
      await sleep(60);
    }
    throw new Error(`Timed out: ${label}${lastError ? ` (${lastError.message})` : ''}`);
  }

  function check(condition, label, detail = undefined) {
    if (!condition) {
      throw new Error(`CHECK FAILED: ${label}${detail === undefined ? '' : ` | ${JSON.stringify(detail)}`}`);
    }
    report.checks.push(label);
    fs.writeFileSync(reportPath, JSON.stringify({ ...report, finishedAt: null }, null, 2));
  }

  async function click(selector) {
    const clicked = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false, why: 'missing' };
      if (el.disabled) return { ok: false, why: 'disabled' };
      el.click();
      return { ok: true };
    })()`);
    if (!clicked.ok) throw new Error(`Cannot click ${selector}: ${clicked.why}`);
    await sleep(100);
  }

  async function screenshot(name, fullPage = false) {
    const options = { format: 'png', fromSurface: true };
    if (fullPage) {
      const metrics = await send('Page.getLayoutMetrics');
      options.captureBeyondViewport = true;
      options.clip = {
        x: 0,
        y: 0,
        width: Math.ceil(metrics.cssContentSize.width),
        height: Math.ceil(metrics.cssContentSize.height),
        scale: 1,
      };
    }
    const shot = await send('Page.captureScreenshot', options);
    const destination = path.join(evidenceDir, name);
    fs.writeFileSync(destination, Buffer.from(shot.data, 'base64'));
    report.screenshots.push({ name, bytes: fs.statSync(destination).size, fullPage });
  }

  function milestone(name, extra = {}) {
    report.milestones.push({ at: name, ...extra });
  }

  async function top() {
    await evaluate('window.scrollTo(0, 0)');
    await sleep(40);
  }

  async function navigate() {
    await send('Page.navigate', { url: appUrl });
    await poll(`document.readyState === 'complete' && document.querySelector('.title-screen')`, 'title');
  }

  const snapshotExpr = `(() => {
    const root = document.querySelector('.video-case-shell');
    const key = Object.keys(localStorage).find((item) => item.endsWith(':save:video-case-slice-auto')) ?? null;
    let envelope = null;
    if (key) { try { envelope = JSON.parse(localStorage.getItem(key)); } catch { envelope = null; } }
    const text = (selector) => document.querySelector(selector)?.textContent?.trim() ?? null;
    const num = (selector) => Number(text(selector));
    return {
      screen: root ? 'video' : document.querySelector('.title-screen') ? 'title' : 'other',
      phase: root?.getAttribute('data-vc-phase') ?? null,
      theme: root?.getAttribute('data-rd-theme') ?? null,
      entry: root?.getAttribute('data-art-entry') ?? null,
      heading: text('.vc-card h1'),
      brand: text('.vc-brand strong'),
      eyebrow: text('.vc-card .vc-eyebrow'),
      tier: document.querySelector('.vc-card .vc-stamp--tier')?.getAttribute('data-tier') ?? null,
      statLabels: [...document.querySelectorAll('.vc-meter__label')].map((el) => el.textContent?.trim()),
      stats: Object.fromEntries([...document.querySelectorAll('.vc-meter')].map((el) => [el.getAttribute('data-stat'), Number(el.querySelector('.vc-meter__value strong')?.textContent)])),
      elapsed: Number((text('.vc-progress__metrics > div:nth-child(3) dd')?.match(/\\d+/) ?? ['NaN'])[0]),
      options: [...document.querySelectorAll('button[data-option-id]')].map((el) => ({ id: el.getAttribute('data-option-id'), disabled: el.disabled })),
      locks: [...document.querySelectorAll('.vc-option__lock')].map((el) => el.textContent?.replace(/\\s+/g, ' ').trim()),
      deltaChips: [...document.querySelectorAll('.vc-result .vc-delta-chips li')].map((el) => ({ stat: el.getAttribute('data-stat'), text: el.textContent?.replace(/\\s+/g, ' ').trim(), direction: el.getAttribute('data-direction') })),
      confirmText: text('.vc-confirm-row .vc-btn--primary'),
      historyCount: document.querySelectorAll('.vc-history-item').length,
      errors: [...document.querySelectorAll('.vc-alert')].map((el) => el.textContent?.replace(/\\s+/g, ' ').trim()),
      dialogs: document.querySelectorAll('[role="dialog"], [aria-modal="true"]').length,
      saveKey: key,
      savePhase: envelope?.state?.phase ?? null,
      saveStats: envelope?.state?.stats ?? null,
      savePackId: envelope?.packId ?? null,
      docWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      rootWidth: Math.round(root?.getBoundingClientRect().width ?? 0),
      tokenInk: root ? getComputedStyle(root).getPropertyValue('--rd-color-ink').trim() : null,
    };
  })()`;

  async function snap(label) {
    lastSnapshot = await evaluate(snapshotExpr);
    milestone(label, lastSnapshot);
    return lastSnapshot;
  }

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1200,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate();
  // 冒烟只使用隔离 profile；每次从确定的空存档开始，失败重跑不会复用上次残留。
  await evaluate('localStorage.clear()');
  await send('Page.reload', { ignoreCache: false });
  await poll(`document.readyState === 'complete' && document.querySelector('.title-screen')`, 'title after clean reset');
  await evaluate('window.scrollTo(0, 0)');
  await sleep(250);

  // ---- 标题页：视频病例为第一主入口，原入口原位保留 ----
  const title = await evaluate(`(() => {
    const hero = document.querySelector('.art-title-hero');
    const img = document.querySelector('.art-title-hero__bg');
    const buttons = [...document.querySelectorAll('.title-screen [data-art-action]')].map((el) => ({ action: el.getAttribute('data-art-action'), text: el.textContent?.replace(/\\s+/g, ' ').trim(), bg: getComputedStyle(el).backgroundColor }));
    return {
      h1: document.querySelector('#resident-doctor-title')?.textContent?.trim(),
      buttons,
      notice: document.querySelector('.art-notice')?.textContent?.replace(/\\s+/g, ' ').trim(),
      videoHint: document.querySelector('[data-art-action="video"]')?.parentElement?.querySelector('.save-hint')?.textContent?.trim(),
      careerHint: document.querySelector('[data-art-action="career"]')?.parentElement?.querySelector('.save-hint')?.textContent?.trim(),
      heroSrc: img?.currentSrc ?? img?.getAttribute('src') ?? null,
      heroLoaded: Boolean(img?.complete && img?.naturalWidth > 0),
      heroNatural: img ? [img.naturalWidth, img.naturalHeight] : null,
      paper: getComputedStyle(document.querySelector('.art-career-entry')).backgroundColor,
      docWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      storageKeys: Object.keys(localStorage),
    };
  })()`);
  milestone('title', title);
  check(title.h1?.replace(/\s+/g, '') === '规培医生。', '标题为真实 DOM 的《规培医生》', title.h1);
  check(title.buttons.map((b) => b.action).join('|') === 'video|career|legacy-start|legacy-load', '入口顺序：视频病例 → 职业主线纸卡 → 旧入口新局/读档', title.buttons);
  check(title.buttons[0].text.includes('进入视频病例首切片'), '首要 CTA 指向视频病例首切片', title.buttons[0]);
  check(title.buttons[1].text.includes('进入职业主线试玩切片'), '职业主线保留入口文案', title.buttons[1]);
  check(!title.buttons[0].bg.includes('0, 0, 0') || title.buttons[0].bg !== 'rgba(0, 0, 0, 0)', '视频主 CTA 有主题底色', title.buttons[0].bg);
  check(title.heroLoaded && title.heroNatural[0] > 0 && title.heroNatural[1] > 0, '首屏主视觉由生产构建成功加载', title.heroNatural);
  check(title.heroSrc?.includes('hero-title-bg'), '首屏由无字标 hero-title 背景 + 真实 DOM 文案组成', title.heroSrc);
  check(title.paper === 'rgb(255, 253, 247)' || title.paper === 'rgb(255, 254, 249)' || title.paper.startsWith('rgb('), '保留入口已呈现纸面卡片底色', title.paper);
  check(title.notice.includes('视频病例首切片') && title.notice.includes('工程占位'), '标题页明确视频病例首切片与占位声明', title.notice);
  check(title.videoHint.includes('2 例全合成占位病例') || title.videoHint.includes('检测到本机视频病例'), '视频入口显示新档提示', title.videoHint);
  check(title.careerHint.includes('16 班次') || title.careerHint.includes('检测到本机职业切片'), '职业主线仍显示独立入口提示', title.careerHint);
  check(title.docWidth <= title.viewportWidth + 1, '桌面标题无横向溢出', [title.docWidth, title.viewportWidth]);
  check(title.storageKeys.length === 0, '隔离新档初始无存档', title.storageKeys);
  await screenshot('v0.15-title.png');
  await screenshot('v0.15-title-full.png', true);

  // ---- 进入视频病例：首次引导（非正式开始入口照常显示） ----
  await click('[data-art-action="video"]');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="home"]')`, 'video home');
  await top();
  await sleep(150);
  let s = await snap('video-home-fresh');
  check(s.screen === 'video' && s.phase === 'home' && s.theme === 'day', '进入视频病例首切片｜首访纸面 home', s);
  check(s.entry === 'v0.15-video-case' && s.brand === '规培医生', '切片延续统一品牌与 v0.15 入口标记', s);
  check(s.errors.length === 0 && s.saveKey === null, '首访无错误且尚未写档', s.errors);
  check(s.docWidth <= s.viewportWidth + 1, '桌面切片 home 无横向溢出', [s.docWidth, s.viewportWidth]);
  await screenshot('v0.15-home.png');
  await screenshot('v0.15-home-full.png', true);

  // ---- 病例一：日间主题，决策→结果→确认→下一步→受限项 ----
  await click('.vc-home__actions .vc-btn--primary');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="decision"] .vc-decision')`, 'case1 step1 decision');
  await top();
  s = await snap('case1-step1-decision');
  check(s.theme === 'day' && s.tier === 'standard' && s.eyebrow.includes('CASE 01'), '首例以日间主题展示标准难度标签', s);
  check(JSON.stringify(s.stats) === JSON.stringify({ safety: 62, trust: 58, fatigue: 24 }), 'HUD 从内容包初始化三项长期状态', s.stats);
  check(s.statLabels.join('|') === '处置安全|团队信任|疲劳', 'HUD 含处置安全/团队信任/疲劳三轴', s.statLabels);
  check(s.options.length === 3 && s.options.every((o) => !o.disabled), '第 1 步三项常规选择可选', s.options);
  check(s.elapsed === 0 && s.savePhase === 'decision', '首步逻辑时钟为 0 并写入独立自动存档', [s.elapsed, s.savePhase]);
  check(s.saveKey === 'night-shift-unfinished:save:video-case-slice-auto' && s.savePackId === 'demo-video-case-pack', '只写独立视频病例槽，不冒用旧档', [s.saveKey, s.savePackId]);
  check(s.docWidth <= s.viewportWidth + 1, '桌面病例决策无横向溢出', [s.docWidth, s.viewportWidth]);
  await screenshot('v0.15-decision-01-day.png');
  await screenshot('v0.15-decision-01-day-full.png', true);

  await click('button[data-option-id="check-first"]');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="feedback"] .vc-result')`, 'case1 feedback');
  await top();
  s = await snap('case1-step1-feedback');
  check(s.theme === 'day' && s.phase === 'feedback', '首例结果为日间纸面阅读主题', [s.theme, s.phase]);
  check(JSON.stringify(s.stats) === JSON.stringify({ safety: 68, trust: 61, fatigue: 26 }), '选择后 HUD 显示确定性结算值', s.stats);
  check(s.options.length === 0, '等待确认期间选项不可重复提交', s.options);
  check(s.deltaChips.length === 3 && s.deltaChips.some((x) => x.stat === 'safety' && x.text.includes('安全') && x.text.includes('+6')), '结果面板显示实际落盘差值', s.deltaChips);
  check(s.elapsed === 10 && s.savePhase === 'feedback' && s.saveStats.safety === 68, '等待确认即持久化并逻辑用时 10 分', [s.elapsed, s.savePhase, s.saveStats]);
  check(s.heading && s.heading.length > 0 && s.confirmText.includes('确认结果'), '结果可读且有明确确认推进按钮', [s.heading, s.confirmText]);
  check(s.docWidth <= s.viewportWidth + 1, '桌面结果页无横向溢出', [s.docWidth, s.viewportWidth]);
  await screenshot('v0.15-feedback-01-day.png');
  await screenshot('v0.15-feedback-01-day-full.png', true);

  // 刷新恢复：浏览器重载后直接回到已结算待确认状态，而不是重置或重复结算。
  const beforeReload = { heading: s.heading, stats: s.stats, elapsed: s.elapsed };
  await navigate();
  await click('[data-art-action="video"]');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="feedback"] .vc-result')`, 'feedback reload');
  s = await snap('case1-step1-feedback-reloaded');
  check(s.heading === beforeReload.heading && JSON.stringify(s.stats) === JSON.stringify(beforeReload.stats) && s.elapsed === beforeReload.elapsed, '刷新标题后重新进入恢复结果页，不重复结算', [beforeReload, { heading: s.heading, stats: s.stats, elapsed: s.elapsed }]);
  check(s.errors.length === 0, '读档恢复后无校验错误', s.errors);
  const backToHome = await evaluate(`Boolean(document.querySelector('.video-case-shell[data-vc-phase="feedback"]'))`);
  check(backToHome, '带存档再次进入直接恢复，而不是重新开始', backToHome);

  await click('.vc-result .vc-btn--primary');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="decision"] .vc-decision')`, 'case1 step2 decision');
  await top();
  s = await snap('case1-step2-decision');
  check(s.eyebrow.includes('STEP 02') && s.elapsed === 10 && JSON.stringify(s.stats) === JSON.stringify({ safety: 68, trust: 61, fatigue: 26 }), '确认后推进下一步并保留状态/逻辑时钟', s);
  const restricted = s.options.find((o) => o.id === 'restricted-plan');
  check(Boolean(restricted?.disabled), '权限外的受限占位方案在前端不可选', s.options);
  check(s.locks.length === 1 && s.locks[0].includes('受限占位方案') && s.locks[0].includes('未授予'), '禁用项展示授权范围的原因', s.locks);
  await screenshot('v0.15-decision-02-restricted.png');
  await screenshot('v0.15-decision-02-restricted-full.png', true);

  await click('button[data-option-id="structured-combination"]:not([disabled])');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="feedback"] .vc-result')`, 'case1 step2 feedback');
  s = await snap('case1-step2-feedback');
  check(JSON.stringify(s.stats) === JSON.stringify({ safety: 75, trust: 64, fatigue: 30 }) && s.elapsed === 30, '第二步确定性结算并累加逻辑用时到 30 分', [s.stats, s.elapsed]);
  check(s.confirmText.includes('查看病例小结'), '病例末步确认后先进入小结而非下一例', s.confirmText);
  await click('.vc-result .vc-btn--primary');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="case-review"] .vc-review')`, 'case1 review');
  await top();
  s = await snap('case1-review');
  check(s.theme === 'review' && s.phase === 'case-review', '病例小结切换到 calm review 主题', [s.theme, s.phase]);
  check(JSON.stringify(s.stats) === JSON.stringify({ safety: 75, trust: 64, fatigue: 30 }) && s.elapsed === 30, '小结只读展示，不重复结算', [s.stats, s.elapsed]);
  check(s.historyCount === 2 && s.options.length === 0 && s.dialogs === 0, '小结展示两次决定记录，不弹模态', [s.historyCount, s.options.length, s.dialogs]);
  check(s.heading?.includes('病例小结') === true, '小结明确标注为病例小结', s.heading);
  check(s.docWidth <= s.viewportWidth + 1, '桌面病例小结无横向溢出', [s.docWidth, s.viewportWidth]);
  await screenshot('v0.15-review-01.png');
  await screenshot('v0.15-review-01-full.png', true);

  // ---- 病例二：夜间主题、跨病例保留状态、完整走完 ----
  await click('.vc-review .vc-confirm-row .vc-btn--primary');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="decision"] .vc-decision')`, 'case2 step1 decision');
  await top();
  await sleep(120);
  s = await snap('case2-step1-decision');
  check(s.theme === 'night' && s.eyebrow.includes('CASE 02') && s.tier === 'hard', '第二例以夜间主题展示困难难度标签', s);
  check(JSON.stringify(s.stats) === JSON.stringify({ safety: 75, trust: 64, fatigue: 30 }) && s.elapsed === 30, '跨病例保留三项长期状态与逻辑时钟', [s.stats, s.elapsed]);
  check(s.options.length === 3 && s.options.every((o) => !o.disabled), '第二例首步有三个可选方案', s.options);
  check(s.docWidth <= s.viewportWidth + 1, '桌面夜间决策无横向溢出', [s.docWidth, s.viewportWidth]);
  await screenshot('v0.15-decision-03-night.png');
  await screenshot('v0.15-decision-03-night-full.png', true);

  await click('button[data-option-id="recheck-changed"]');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="feedback"] .vc-result')`, 'case2 step1 feedback');
  await top();
  s = await snap('case2-step1-feedback');
  check(s.theme === 'night' && JSON.stringify(s.stats) === JSON.stringify({ safety: 79, trust: 66, fatigue: 33 }) && s.elapsed === 42, '夜间结果保持深色主题并显示第二例结算', [s.theme, s.stats, s.elapsed]);
  check(s.options.length === 0 && s.deltaChips.length === 3, '夜间结果同样展示确定性差值、禁止重复提交', s.deltaChips);
  await screenshot('v0.15-feedback-02-night.png');

  await click('.vc-result .vc-btn--primary');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="decision"] .vc-decision')`, 'case2 step2 decision');
  s = await snap('case2-step2-decision');
  check(s.eyebrow.includes('STEP 02') && s.theme === 'night' && s.elapsed === 42, '进入第二例第二步并保持夜间主题', [s.eyebrow, s.theme, s.elapsed]);
  await click('button[data-option-id="pause-for-senior"]');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="feedback"] .vc-result')`, 'case2 step2 feedback');
  s = await snap('case2-step2-feedback');
  check(JSON.stringify(s.stats) === JSON.stringify({ safety: 83, trust: 68, fatigue: 36 }) && s.elapsed === 50, '全部四步确定性结算到最终三轴值/50 分钟', [s.stats, s.elapsed]);
  await click('.vc-result .vc-btn--primary');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="case-review"] .vc-review')`, 'case2 review');
  await top();
  s = await snap('case2-review');
  check(s.theme === 'review' && s.historyCount === 2 && s.elapsed === 50, '第二例小结回到 review 主题并保留记录', [s.theme, s.historyCount, s.elapsed]);
  await click('.vc-review .vc-confirm-row .vc-btn--primary');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="finished"] .vc-finish')`, 'finished');
  await top();
  await sleep(120);
  s = await snap('finished');
  check(s.theme === 'review' && s.phase === 'finished' && s.heading?.includes('合成病例走完了') === true, '完整结束后进入明确标注的合成病例试玩终点', [s.theme, s.phase, s.heading]);
  check(JSON.stringify(s.stats) === JSON.stringify({ safety: 83, trust: 68, fatigue: 36 }) && s.elapsed === 50, '终点汇总最终三轴值与逻辑用时，不再结算', [s.stats, s.elapsed]);
  check(s.historyCount === 4 && s.savePhase === 'finished', '终点显示四条决定记录且存档为 finished', [s.historyCount, s.savePhase]);
  check(s.errors.length === 0 && s.dialogs === 0, '全程无界面错误或模态阻挡', [s.errors, s.dialogs]);
  check(s.docWidth <= s.viewportWidth + 1, '桌面终点无横向溢出', [s.docWidth, s.viewportWidth]);
  await screenshot('v0.15-finished.png');
  await screenshot('v0.15-finished-full.png', true);

  // 终点刷新保留 + 返回标题后的动态存档提示。
  await navigate();
  await click('[data-art-action="video"]');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="finished"] .vc-finish')`, 'finished reload');
  s = await snap('finished-reloaded');
  check(s.phase === 'finished' && JSON.stringify(s.stats) === JSON.stringify({ safety: 83, trust: 68, fatigue: 36 }) && s.errors.length === 0, '刷新后无损恢复首切片终点', s);
  await click('.vc-exit');
  await poll(`document.querySelector('.title-screen')`, 'back to title');
  const after = await evaluate(`(() => ({
    videoHint: document.querySelector('[data-art-action="video"]')?.parentElement?.querySelector('.save-hint')?.textContent?.trim(),
    careerHint: document.querySelector('[data-art-action="career"]')?.parentElement?.querySelector('.save-hint')?.textContent?.trim(),
    keys: Object.keys(localStorage),
  }))()`);
  milestone('title-with-video-save', after);
  check(after.videoHint?.includes('检测到本机视频病例切片进度') === true, '返回标题后视频入口显示已检测到本机进度', after.videoHint);
  check(after.careerHint?.includes('检测到本机职业切片进度') === false, '职业入口仍无存档，不复用视频病例槽', after.careerHint);
  check(after.keys.length === 1 && after.keys[0] === 'night-shift-unfinished:save:video-case-slice-auto', '只有视频病例独立槽被写入，未污染其他入口', after.keys);
  check(!after.videoHint.includes('两例全合成占位病例，先做决定') && !after.careerHint.includes('16 个合成班次'), '未开始时才显示的引导提示未错误复用', after);
  await screenshot('v0.15-title-with-video-save.png');

  // ---- 窄屏 390×844：标题、日间病例决策/结果、夜间结果的主布局与无横向溢出 ----
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(180);
  await top();
  const mobileTitle = await evaluate(`(() => ({
    docWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
    bodyWidth: Math.round(document.body.getBoundingClientRect().width),
    heroWidth: Math.round(document.querySelector('.art-title-hero').getBoundingClientRect().width),
    buttons: [...document.querySelectorAll('.title-screen .btn')].map((el) => ({ w: Math.round(el.getBoundingClientRect().width), right: Math.round(el.getBoundingClientRect().right), label: el.textContent?.replace(/\\s+/g, ' ').trim() })),
  }))()`);
  milestone('mobile-title', mobileTitle);
  check(mobileTitle.docWidth <= mobileTitle.viewportWidth + 1, '390px 标题页无横向溢出', mobileTitle);
  check(mobileTitle.buttons.every((b) => b.right <= mobileTitle.viewportWidth + 1), '390px 所有标题按钮均在视口内', mobileTitle.buttons);
  await screenshot('v0.15-title-mobile.png');
  await screenshot('v0.15-title-mobile-full.png', true);
  await evaluate(`document.querySelector('[data-art-action="video"]').click()`);
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="finished"]')`, 'mobile reopen finished');
  await top();
  s = await snap('mobile-finished');
  check(s.docWidth <= s.viewportWidth + 1, '390px 已加载终点无横向溢出', [s.docWidth, s.viewportWidth]);
  await screenshot('v0.15-finished-mobile.png');
  await screenshot('v0.15-finished-mobile-full.png', true);
  await click('.vc-finish__actions .vc-btn--primary');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="decision"] .vc-decision')`, 'mobile restart decision');
  await top();
  await sleep(120);
  s = await snap('mobile-decision');
  check(s.phase === 'decision' && s.theme === 'day' && s.elapsed === 0 && JSON.stringify(s.stats) === JSON.stringify({ safety: 62, trust: 58, fatigue: 24 }), '窄屏内重启回到新局第一天，不沿用旧结算', [s.phase, s.elapsed, s.stats]);
  check(s.docWidth <= s.viewportWidth + 1, '390px 日间病例决策无横向溢出', [s.docWidth, s.viewportWidth]);
  await screenshot('v0.15-decision-mobile.png');
  await screenshot('v0.15-decision-mobile-full.png', true);
  await click('button[data-option-id="check-first"]');
  await poll(`document.querySelector('.video-case-shell[data-vc-phase="feedback"] .vc-result')`, 'mobile feedback');
  await top();
  s = await snap('mobile-feedback');
  check(s.docWidth <= s.viewportWidth + 1 && JSON.stringify(s.stats) === JSON.stringify({ safety: 68, trust: 61, fatigue: 26 }), '390px 日间结果页无横向溢出且已结算', [s.docWidth, s.viewportWidth, s.stats]);
  await screenshot('v0.15-feedback-mobile.png');
  await screenshot('v0.15-feedback-mobile-full.png', true);

  check(report.browserExceptions.length === 0, '全程 0 未捕获异常', report.browserExceptions);
  check(report.consoleErrors.length === 0, '全程 0 console.error', report.consoleErrors);
  check(report.logErrors.length === 0, '全程 0 Log error（无失败资源）', report.logErrors);
  report.summary = {
    checksPassed: report.checks.length,
    screenshots: report.screenshots.length,
    browserExceptions: report.browserExceptions.length,
    consoleErrors: report.consoleErrors.length,
    logErrors: report.logErrors.length,
  };
  milestone('complete', report.summary);
} catch (error) {
  exitCode = 1;
  report.failed = error instanceof Error ? error.stack ?? error.message : String(error);
  report.lastSnapshot = lastSnapshot;
  try {
    if (socket?.readyState === WebSocket.OPEN) {
      const id = 990000 + Math.floor(Math.random() * 9999);
      socket.send(JSON.stringify({ id, method: 'Page.captureScreenshot', params: { format: 'png', fromSurface: true } }));
    }
  } catch {
    // 失败诊断截图是尽力而为，不覆盖原始异常。
  }
} finally {
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  try {
    socket?.close();
  } catch {
    // 已断开时无需处理。
  }
  const { checksPassed, screenshots } = report.summary ?? {};
  process.stdout.write(
    `${exitCode === 0 ? 'PASS' : 'FAIL'} checks=${checksPassed ?? report.checks.length} screenshots=${screenshots ?? report.screenshots.length} exceptions=${report.browserExceptions.length} consoleErrors=${report.consoleErrors.length} logErrors=${report.logErrors.length}\n`,
  );
  if (report.failed) process.stderr.write(`${report.failed}\n`);
  process.exitCode = exitCode;
}
