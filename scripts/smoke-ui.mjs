/**
 * v0.13 浏览器冒烟（含 v0.10 起的职业切片主流程）：用本机 Chromium 系浏览器的 CDP 驱动真实生产构建。
 * 不引入运行时依赖，使用 Node >= 22 的全局 fetch / WebSocket。
 *
 * 前置：单独启动 `npm run preview -- --host 127.0.0.1 --port 4175 --strictPort`，
 * 并以 --remote-debugging-port=<port> 启动一个隔离 profile 的浏览器。
 * 环境变量：NSHIFT_CDP_PORT、NSHIFT_APP_URL、NSHIFT_EVIDENCE_DIR、NSHIFT_REPORT_PATH、NSHIFT_SHOT_PREFIX。
 */
import fs from 'node:fs';
import path from 'node:path';

const debugPort = Number(process.env.NSHIFT_CDP_PORT ?? '9222');
const appUrl = process.env.NSHIFT_APP_URL ?? 'http://127.0.0.1:4175/';
const evidenceDir = path.resolve(process.env.NSHIFT_EVIDENCE_DIR ?? 'evidence/v0.13');
const shotPrefix = process.env.NSHIFT_SHOT_PREFIX ?? 'v0.13';
const reportPath = path.resolve(
  process.env.NSHIFT_REPORT_PATH ?? path.join(evidenceDir, 'browser-smoke-report.json'),
);
fs.mkdirSync(evidenceDir, { recursive: true });
fs.mkdirSync(path.dirname(reportPath), { recursive: true });

const report = {
  startedAt: new Date().toISOString(),
  appUrl,
  browser: null,
  viewport: { width: 1440, height: 1200 },
  screenshots: [],
  checks: [],
  milestones: [],
  browserExceptions: [],
  consoleErrors: [],
  logErrors: [],
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let socket;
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

  function check(condition, label, detail = undefined) {
    if (!condition) {
      throw new Error(`CHECK FAILED: ${label}${detail === undefined ? '' : ` | ${JSON.stringify(detail)}`}`);
    }
    report.checks.push(label);
  }

  async function poll(expression, label, timeout = 8000) {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      if (await evaluate(`Boolean(${expression})`)) return;
      await sleep(50);
    }
    throw new Error(`Timed out: ${label}`);
  }

  async function click(selector) {
    const result = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false, why: 'missing' };
      if (el.disabled) return { ok: false, why: 'disabled' };
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      el.click();
      return { ok: true };
    })()`);
    if (!result.ok) throw new Error(`Cannot click ${selector}: ${result.why}`);
    await sleep(80);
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

  const snapshotExpr = `(() => {
    const view = document.querySelector('.career-slice-view');
    const debrief = document.querySelector('.slice-debrief');
    const card = document.querySelector('.slice-case__title, .slice-summary__title, .slice-debrief__title');
    const saveKey = Object.keys(localStorage).find((key) => key.endsWith(':save:career-slice-auto')) ?? null;
    let envelope = null;
    if (saveKey) {
      try { envelope = JSON.parse(localStorage.getItem(saveKey)); } catch { envelope = null; }
    }
    const state = envelope?.state ?? null;
    return {
      phase: view?.getAttribute('data-slice-phase') ?? null,
      artTheme: view?.getAttribute('data-art-theme') ?? null,
      artScene: document.querySelector('.art-shift-banner')?.getAttribute('data-art-scene') ?? null,
      artSceneImages: document.querySelectorAll('.art-shift-banner picture img').length,
      reviewMode: view?.getAttribute('data-review-mode') ?? null,
      reviewOpen: view?.getAttribute('data-review-open') ?? null,
      shiftKind: document.querySelector('.slice-runstrip .slice-shift-badge')?.textContent?.trim() ?? null,
      department: document.querySelector('.slice-runstrip__shiftline strong')?.textContent?.trim() ?? null,
      topPhase: document.querySelector('.slice-topbar__phase, .slice-runstrip__item strong')?.textContent?.trim() ?? null,
      cardTitle: card?.textContent?.trim() ?? null,
      stats: Object.fromEntries([...document.querySelectorAll('.career-hud-stat')].map((el) => [
        el.getAttribute('data-stat'),
        Number(el.querySelector('strong')?.textContent),
      ])),
      options: [...document.querySelectorAll('button[data-option-id]')].map((el) => ({
        id: el.getAttribute('data-option-id'),
        disabled: el.disabled,
        selected: el.getAttribute('data-selected'),
        kind: el.getAttribute('data-kind'),
      })),
      introVisible: debrief?.getAttribute('data-intro-visible') ?? null,
      fieldCount: document.querySelectorAll('[data-slice-field]').length,
      dialogModal: Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]')),
      errors: [...document.querySelectorAll('.career-slice-messages [role="alert"]')].map((el) => el.textContent?.trim()),
      oldEntry: Boolean(document.querySelector('.career-entry')),
      saveKey,
      state: state === null ? null : {
        phase: state.phase,
        stats: state.stats,
        historyLength: state.history.length,
        pendingChoiceId: state.pendingChoiceId,
        debrief: state.debrief,
        completedShifts: state.career.completedShifts,
        completedByKind: state.career.completedByKind,
        activeShiftIndex: state.career.activeShift?.shiftIndex ?? null,
        nextShiftIndex: state.career.nextShiftIndex,
        logicalMinute: state.career.logicalMinute,
      },
      storageKeys: Object.keys(localStorage),
      buttons: [...document.querySelectorAll('button[data-slice-action]')].map((el) => el.getAttribute('data-slice-action')),
    };
  })()`;
  const snapshot = () => evaluate(snapshotExpr);
  const waitPhase = (phase) =>
    poll(`document.querySelector('.career-slice-view')?.getAttribute('data-slice-phase') === ${JSON.stringify(phase)}`, `phase ${phase}`);
  const sameStats = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const noErrors = (snap, label) => check(snap.errors.length === 0, `${label}: no inline error alerts`, snap.errors);
  async function reloadAndEnterSlice(expectedPhase) {
    await send('Page.reload', { ignoreCache: true });
    await poll(`document.querySelector('.title-screen')`, 'title screen after reload');
    await sleep(150);
    // 全页刷新回到标题；从主入口重新进入时，适配层必须从独立自动存档恢复阶段。
    await click('.title-actions--career .btn--primary');
    await waitPhase(expectedPhase);
    await sleep(150);
  }

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Storage.clearDataForOrigin', {
    origin: new URL(appUrl).origin,
    storageTypes: 'all',
  });
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1200,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send('Page.navigate', { url: appUrl });
  await poll(`document.querySelector('.title-screen')`, 'title screen');
  await sleep(250);
  const titleText = await evaluate(`document.querySelector('.title-actions--career')?.textContent ?? ''`);
  const legacyText = await evaluate(`document.querySelector('.title-legacy-label')?.textContent ?? ''`);
  check(titleText.includes('进入职业主线试玩切片'), 'title exposes main career slice entry');
  check(
    legacyText.includes('早期夜班占位引擎') && legacyText.includes('可跳过科普复盘'),
    'legacy night slice remains as secondary entry with skippable education',
    legacyText,
  );
  check((await snapshot()).saveKey === null, 'fresh profile has no career slice save');
  const titleArt = await evaluate(`({
    art: Boolean(document.querySelector('.title-screen--art[data-rd-theme="day"]')),
    heading: document.querySelector('#resident-doctor-title')?.textContent ?? '',
    bg: document.querySelector('.art-title-hero__bg')?.getAttribute('src') ?? '',
    mark: Boolean(document.querySelector('.art-title-hero__mark')),
    externalStyles: [...document.querySelectorAll('link[rel="stylesheet"]')].map((el) => el.href).filter((href) => !href.startsWith(location.origin)),
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
  })`);
  check(titleArt.art && titleArt.heading.includes('规培') && titleArt.heading.includes('医生'), 'title uses v0.13 art composition with real DOM heading', titleArt);
  check(titleArt.bg.includes('hero-title-bg-1920') && titleArt.mark, 'title uses wordmark-free hero background and original brand mark', titleArt);
  check(titleArt.externalStyles.length === 0 && !titleArt.overflow, 'desktop title has no external stylesheet and no horizontal overflow', titleArt);
  await screenshot(`${shotPrefix}-title.png`);
  await screenshot(`${shotPrefix}-title-full.png`, true);
  milestone('title-ready');

  await click('.title-actions--career .btn--primary');
  await poll(`document.querySelector('.career-slice-boot')`, 'career slice boot');
  const boot = await snapshot();
  check(boot.phase === null || boot.phase === 'boot', 'boot screen shown for fresh profile', boot.phase);
  await screenshot(`${shotPrefix}-boot.png`);
  await click('[data-slice-action="start-new"]');
  await waitPhase('between-shifts');
  const start = await snapshot();
  check(start.phase === 'between-shifts', 'new career slice starts at between-shifts', start.phase);
  check(start.state?.phase === 'between-shifts' && start.state.historyLength === 0 && start.state.completedShifts === 0, 'new session saved with zero history before first shift', start.state);
  check(sameStats(start.stats, { trust: 50, reputation: 50, fatigue: 20 }), 'initial HUD stats match starting values', start.stats);
  noErrors(start, 'boot/start');
  milestone('session-created', { saveKey: start.saveKey });
  await screenshot(`${shotPrefix}-between-start.png`);

  // 第 1 班：选择 → 待确认复盘 → 刷新 → 首次提示只确认一次 → 跳过复盘归档。
  await click('[data-slice-action="begin-shift"]');
  await waitPhase('decision');
  const firstDecision = await snapshot();
  check(firstDecision.shiftKind === '白班' && firstDecision.department === '急诊科', 'first shift is emergency day shift', { kind: firstDecision.shiftKind, department: firstDecision.department });
  check(firstDecision.options.length === 3 && firstDecision.options.every((option) => !option.disabled && option.kind === 'other'), 'first encounter renders three enabled synthetic work-situation options', firstDecision.options);
  check(firstDecision.state?.phase === 'decision' && firstDecision.state.activeShiftIndex === 0 && firstDecision.state.historyLength === 0, 'first decision is active before any history exists', firstDecision.state);
  check(firstDecision.oldEntry === false, 'old hand-written career-entry UI is no longer rendered');
  check(firstDecision.artTheme === 'day' && firstDecision.artScene === 'ed-day' && firstDecision.artSceneImages === 1, 'emergency day decision uses only authored day scene', firstDecision);
  noErrors(firstDecision, 'first decision');
  await screenshot(`${shotPrefix}-decision-first.png`);
  milestone('first-decision', { stats: firstDecision.stats, title: firstDecision.cardTitle });

  await click('button[data-option-id]:not([disabled])');
  await waitPhase('debrief');
  const firstDebrief = await snapshot();
  check(firstDebrief.introVisible === 'true', 'first visit shows the one-time intro');
  check(firstDebrief.fieldCount === 8, 'debrief renders eight optional education fields');
  check(firstDebrief.dialogModal === false, 'debrief is non-modal (no dialog/aria-modal)');
  check(firstDebrief.artTheme === 'review' && firstDebrief.artScene === 'none' && firstDebrief.artSceneImages === 0, 'day-shift debrief switches to calm review theme without day scene', firstDebrief);
  check(firstDebrief.state?.phase === 'debrief' && firstDebrief.state.activeShiftIndex === 0 && firstDebrief.state.historyLength === 0 && firstDebrief.state.completedShifts === 0, 'choice updates stats but does not complete shift before confirmation', firstDebrief.state);
  check(sameStats(firstDebrief.stats, { trust: 52, reputation: 51, fatigue: 23 }), 'first choice deterministically updates three long-term stats', firstDebrief.stats);
  check(JSON.stringify(firstDebrief.stats) === JSON.stringify(firstDebrief.state.stats), 'HUD reads the same stats persisted in save', { hud: firstDebrief.stats, save: firstDebrief.state.stats });
  check(firstDebrief.state.debrief?.introSeen === false && firstDebrief.state.debrief?.reviewOpen === false, 'debrief UI flags persisted as not yet seen', firstDebrief.state.debrief);
  noErrors(firstDebrief, 'first debrief');
  await screenshot(`${shotPrefix}-debrief-first.png`, true);
  milestone('first-debrief', { stats: firstDebrief.stats, delta: ['团队信任 +2', '职业声誉 +1', '疲劳 +3'] });

  await reloadAndEnterSlice('debrief');
  const reloadDebrief = await snapshot();
  check(reloadDebrief.state?.phase === 'debrief' && reloadDebrief.state.activeShiftIndex === 0 && reloadDebrief.state.pendingChoiceId !== null && reloadDebrief.state.pendingChoiceId === firstDebrief.state?.pendingChoiceId, 'reload restores pending choice from independent save', reloadDebrief.state);
  check(sameStats(reloadDebrief.stats, firstDebrief.stats) && sameStats(reloadDebrief.stats, reloadDebrief.state.stats), 'reload preserves settled stats without double applying', reloadDebrief.stats);
  check(reloadDebrief.introVisible === 'true' && reloadDebrief.fieldCount === 8, 'unacknowledged intro still shows after reload');
  await click('[data-slice-action="dismiss-intro"]');
  await poll(`document.querySelector('.slice-debrief')?.getAttribute('data-intro-visible') === 'false'`, 'intro dismissed');
  const acknowledged = await snapshot();
  check(acknowledged.phase === 'debrief', 'acknowledging intro does not leave debrief');
  check(sameStats(acknowledged.stats, firstDebrief.stats), 'acknowledging intro changes no stats');
  check(acknowledged.state?.historyLength === 0 && acknowledged.state?.completedShifts === 0 && acknowledged.state?.activeShiftIndex === 0, 'acknowledging intro does not end the shift', acknowledged.state);
  check(acknowledged.state?.debrief?.introSeen === true && acknowledged.state?.debrief?.reviewOpen === false, 'introSeen persisted without completing shift', acknowledged.state?.debrief);
  milestone('intro-acknowledged', { logicalMinute: acknowledged.state.logicalMinute });

  await reloadAndEnterSlice('debrief');
  const seenAfterReload = await snapshot();
  check(seenAfterReload.introVisible === 'false' && seenAfterReload.state?.debrief?.introSeen === true, 'intro does not reappear after reload');
  check(sameStats(seenAfterReload.stats, firstDebrief.stats) && seenAfterReload.state?.completedShifts === 0, 'second reload still keeps in-progress debrief and stats', seenAfterReload);

  await click('[data-slice-action="skip"]');
  await waitPhase('between-shifts');
  const afterFirst = await snapshot();
  check(afterFirst.state?.phase === 'between-shifts' && afterFirst.state.completedShifts === 1 && afterFirst.state.historyLength === 1 && afterFirst.state.activeShiftIndex === null && afterFirst.state.nextShiftIndex === 1, 'skip/confirm completes first shift exactly once', afterFirst.state);
  check(sameStats(afterFirst.stats, firstDebrief.stats) && sameStats(afterFirst.stats, afterFirst.state.stats), 'skip preserves already-settled stats', afterFirst.stats);
  check(afterFirst.state.debrief?.introSeen === true && afterFirst.state.debrief?.reviewOpen === false, 'completed shift keeps introSeen and closes review', afterFirst.state.debrief);
  check(['reopen', 'reopen-inline', 'begin-shift'].every((action) => afterFirst.buttons.includes(action)), 'between-shifts offers next shift, HUD reopen and inline reopen', afterFirst.buttons);
  noErrors(afterFirst, 'after first skip');
  await screenshot(`${shotPrefix}-between-first.png`);
  milestone('first-shift-archived', { stats: afterFirst.stats, logicalMinute: afterFirst.state.logicalMinute });

  // 再次查看：归档复盘持久化，不锁下一班、不改数值、不重播首次提示。
  await click('[data-slice-action="reopen-inline"]');
  await waitPhase('archive-review');
  const reopened = await snapshot();
  check(reopened.reviewMode === 'archived' && reopened.reviewOpen === 'true' && reopened.fieldCount === 8, 'archived review reopens with eight fields', { mode: reopened.reviewMode, open: reopened.reviewOpen });
  check(reopened.introVisible === 'false', 'archived review does not replay intro');
  check(sameStats(reopened.stats, afterFirst.stats) && reopened.state?.completedShifts === 1 && reopened.state?.historyLength === 1, 'reopening review does not mutate stats/history/completion', reopened.state);
  check(reopened.state?.debrief?.reviewOpen === true && reopened.buttons.includes('skip') && !reopened.buttons.includes('begin-shift'), 'reviewOpen saved; next-shift button hidden until review closes', reopened.buttons);
  check(reopened.artTheme === 'review' && reopened.artScene === 'none' && reopened.artSceneImages === 0, 'archived debrief keeps calm review theme, not the day scene', reopened);
  await screenshot(`${shotPrefix}-review-reopened.png`);

  await reloadAndEnterSlice('archive-review');
  const reopenedReload = await snapshot();
  check(reopenedReload.reviewOpen === 'true' && reopenedReload.state?.debrief?.reviewOpen === true, 'archived review stays open across reload');
  check(reopenedReload.introVisible === 'false' && reopenedReload.fieldCount === 8, 'reloaded archived review still hides intro and shows fields');
  check(sameStats(reopenedReload.stats, afterFirst.stats) && reopenedReload.state?.completedShifts === 1, 'reloaded archived review leaves state intact', reopenedReload.state);
  await click('[data-slice-action="skip"]');
  await waitPhase('between-shifts');
  const closedReview = await snapshot();
  check(closedReview.reviewOpen === 'false' && closedReview.state?.debrief?.reviewOpen === false, 'closing archived review persists reviewOpen=false');
  check(sameStats(closedReview.stats, afterFirst.stats) && closedReview.state?.historyLength === 1 && closedReview.state?.completedShifts === 1, 'closing archived review changes no progression');
  milestone('reopen-persisted');

  // 第 2 班：夜班与白班同等进入主流程；用底部确认按钮完成。
  await click('[data-slice-action="begin-shift"]');
  await waitPhase('decision');
  const secondDecision = await snapshot();
  check(secondDecision.shiftKind === '夜班' && secondDecision.department === '急诊科', 'second shift is emergency night shift', { kind: secondDecision.shiftKind, department: secondDecision.department });
  check(secondDecision.state?.activeShiftIndex === 1 && secondDecision.state?.completedShifts === 1, 'second shift starts after first was archived', secondDecision.state);
  check(secondDecision.introVisible === null, 'encounter screen is not debrief');
  check(secondDecision.artTheme === 'night' && secondDecision.artScene === 'none' && secondDecision.artSceneImages === 0, 'night shift uses night theme and never reuses the day illustration', secondDecision);
  noErrors(secondDecision, 'second decision');
  await screenshot(`${shotPrefix}-decision-second-night.png`);
  await click('button[data-option-id]:not([disabled])');
  await waitPhase('debrief');
  const secondDebrief = await snapshot();
  check(secondDebrief.introVisible === 'false' && secondDebrief.fieldCount === 8, 'later debrief keeps intro hidden and renders optional fields');
  check(secondDebrief.artTheme === 'review' && secondDebrief.artScene === 'none', 'night-shift debrief also uses calm review theme', secondDebrief);
  check(sameStats(secondDecision.stats, { trust: 52, reputation: 51, fatigue: 23 }), 'second shift starts with persisted stats from first shift', secondDecision.stats);
  check(secondDebrief.buttons.includes('skip-footer'), 'debrief offers bottom continue/skip control');
  await click('[data-slice-action="skip-footer"]');
  await waitPhase('between-shifts');
  const afterSecond = await snapshot();
  check(afterSecond.state?.completedShifts === 2 && afterSecond.state?.historyLength === 2 && afterSecond.state?.completedByKind?.day === 1 && afterSecond.state?.completedByKind?.night === 1, 'footer skip archives night shift; day/night each count once', afterSecond.state);
  check(!sameStats(afterSecond.stats, afterFirst.stats) && sameStats(afterSecond.stats, afterSecond.state.stats), 'second shift settlement changes persisted long-term stats', afterSecond.stats);
  noErrors(afterSecond, 'after second shift');
  milestone('two-shifts-complete', { stats: afterSecond.stats });

  // 其余 14 班：真实 DOM 点击，每班检查存档与 HUD 一致，直到开放终点。
  let current = afterSecond;
  let confirmations = 2;
  for (let shiftIndex = 2; shiftIndex < 16; shiftIndex += 1) {
    await click('[data-slice-action="begin-shift"]');
    await waitPhase('decision');
    const deciding = await snapshot();
    check(deciding.state?.phase === 'decision' && deciding.state.activeShiftIndex === shiftIndex && deciding.state.completedShifts === shiftIndex, `shift ${shiftIndex + 1}: activated with persisted stats`, deciding.state);
    check(sameStats(deciding.stats, current.stats), `shift ${shiftIndex + 1}: HUD carried prior stats`, { before: current.stats, now: deciding.stats });
    const enabledCount = deciding.options.filter((option) => !option.disabled).length;
    check(enabledCount > 0, `shift ${shiftIndex + 1}: at least one authorized synthetic option is available`, deciding.options);
    noErrors(deciding, `shift ${shiftIndex + 1} decision`);
    await click('button[data-option-id]:not([disabled])');
    await waitPhase('debrief');
    const reviewing = await snapshot();
    check(reviewing.introVisible === 'false' && reviewing.fieldCount === 8 && !reviewing.dialogModal, `shift ${shiftIndex + 1}: non-modal debrief without repeated intro`);
    check(reviewing.state?.phase === 'debrief' && reviewing.state.historyLength === shiftIndex && reviewing.state.activeShiftIndex === shiftIndex, `shift ${shiftIndex + 1}: settled but still pending confirmation`, reviewing.state);
    check(sameStats(reviewing.stats, reviewing.state.stats), `shift ${shiftIndex + 1}: HUD reflects saved stats before confirmation`);
    noErrors(reviewing, `shift ${shiftIndex + 1} debrief`);
    await click(shiftIndex % 2 === 0 ? '[data-slice-action="skip-footer"]' : '[data-slice-action="skip"]');
    confirmations += 1;
    const expectedPhase = shiftIndex === 15 ? 'finished' : 'between-shifts';
    await waitPhase(expectedPhase);
    const after = await snapshot();
    check(after.state?.phase === expectedPhase && after.state.completedShifts === shiftIndex + 1 && after.state.historyLength === shiftIndex + 1, `shift ${shiftIndex + 1}: confirmed once and archived`, after.state);
    check(sameStats(after.stats, reviewing.stats) && sameStats(after.stats, after.state.stats), `shift ${shiftIndex + 1}: confirmation preserves settled stats in HUD and save`);
    check(after.state.debrief?.introSeen === true && after.state.debrief?.reviewOpen === false, `shift ${shiftIndex + 1}: intro stays acknowledged and review closed`);
    noErrors(after, `shift ${shiftIndex + 1} archived`);
    current = after;
  }
  milestone('sixteen-shifts-confirmed', { confirmations, stats: current.stats });
  check(confirmations === 16, 'exactly sixteen explicit confirmations were clicked', confirmations);
  check(current.phase === 'finished' && current.state?.phase === 'finished', 'finished UI and save agree after sixteenth confirmation', { ui: current.phase, save: current.state?.phase });
  check(current.state?.historyLength === 16 && current.state?.completedShifts === 16 && current.state?.nextShiftIndex === 16 && current.state?.activeShiftIndex === null, 'finished save has 16 archived records and no active shift', current.state);
  check(current.state?.completedByKind?.day === 5 && current.state?.completedByKind?.night === 5, 'finished rotation counts five day and five night shifts', current.state?.completedByKind);
  const finalCard = await evaluate(`document.querySelector('.slice-summary__title')?.textContent?.trim() ?? ''`);
  const finalBody = await evaluate(`document.querySelector('.slice-summary__lead')?.textContent?.trim() ?? ''`);
  check(finalCard.includes('16 个班次走完了') && finalCard.includes('白班与夜班都算数'), 'finished screen states open slice endpoint without sole ending', finalCard);
  check(finalBody.includes('不宣布唯一固定') && finalBody.includes('正式主线'), 'finished screen explicitly leaves formal story and other endings to future content', finalBody);
  check(current.buttons.includes('restart') && current.buttons.includes('reopen') && !current.buttons.includes('begin-shift'), 'finished screen offers restart and review, not a nonexistent next shift', current.buttons);
  check(sameStats(current.stats, { trust: 83, reputation: 68, fatigue: 79 }), 'deterministic playthrough ends with expected synthetic stats', current.stats);
  check(current.artTheme === 'review' && current.artScene === 'none', 'finished slice uses calm review theme without reusing a shift illustration', current);
  await screenshot(`${shotPrefix}-finished.png`);
  milestone('finished', { finalStats: current.stats, finalCard, logicalMinute: current.state.logicalMinute });

  // 终点再次查看：不改变已完成的档案，也不重复首次提示。
  await click('[data-slice-action="reopen"]');
  await waitPhase('archive-review');
  const finalReview = await snapshot();
  check(finalReview.introVisible === 'false' && finalReview.fieldCount === 8 && finalReview.state?.phase === 'finished', 'finished archive review is optional and does not replay intro', { intro: finalReview.introVisible, state: finalReview.state?.phase });
  check(sameStats(finalReview.stats, current.stats) && finalReview.state?.historyLength === 16, 'finished archive review preserves stats and history');
  await click('[data-slice-action="skip"]');
  await waitPhase('finished');
  const finalClosed = await snapshot();
  check(finalClosed.phase === 'finished' && finalClosed.state?.phase === 'finished' && sameStats(finalClosed.stats, current.stats), 'closing finished archive review returns to open endpoint');
  noErrors(finalClosed, 'final');

  // 响应式快速检查：390×844 窄屏仍可阅读，且不产生明显水平溢出。
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(250);
  const mobileLayout = await evaluate(`({ width: window.innerWidth, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth })`);
  check(mobileLayout.width === 390, 'mobile viewport override applied', mobileLayout);
  check(mobileLayout.documentWidth <= mobileLayout.width + 1, 'finished screen has no horizontal overflow at 390px', mobileLayout);
  await screenshot(`${shotPrefix}-finished-mobile.png`);
  // 移动端标题：返回标题，检查真实 DOM 标题、背景与首屏无溢出。
  await click('.slice-topbar button');
  await poll(`document.querySelector('.title-screen--art')`, 'art title on mobile');
  await sleep(200);
  const mobileTitle = await evaluate(`({
    width: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    heading: document.querySelector('#resident-doctor-title')?.textContent ?? '',
    heroHeight: Math.round(document.querySelector('.art-title-hero')?.getBoundingClientRect().height ?? 0),
    ctaVisible: Boolean(document.querySelector('.title-actions--career .btn--primary')),
  })`);
  check(mobileTitle.width === 390 && mobileTitle.documentWidth <= mobileTitle.width + 1, 'mobile title has no horizontal overflow at 390px', mobileTitle);
  check(mobileTitle.heading.includes('规培医生') && mobileTitle.ctaVisible && mobileTitle.heroHeight > 0, 'mobile title keeps real heading and primary career CTA', mobileTitle);
  await screenshot(`${shotPrefix}-title-mobile.png`);
  await screenshot(`${shotPrefix}-title-mobile-full.png`, true);
  milestone('mobile-title-layout', mobileTitle);
  await click('.title-actions--career .btn--primary');
  await waitPhase('finished');
  milestone('mobile-layout', mobileLayout);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1200, deviceScaleFactor: 1, mobile: false });

  check(report.browserExceptions.length === 0, 'no uncaught browser exceptions', report.browserExceptions);
  check(report.consoleErrors.length === 0, 'no console.error output', report.consoleErrors);
  check(report.logErrors.length === 0, 'no browser Log error entries', report.logErrors);
  report.result = 'pass';
  report.summary = { decisions: 16, confirmations: 16, finalPhase: finalClosed.phase, finalStats: finalClosed.stats, completedByKind: finalClosed.state.completedByKind };
} catch (error) {
  exitCode = 1;
  report.result = 'fail';
  report.error = error instanceof Error ? error.stack ?? error.message : String(error);
  try {
    report.failureSnapshot = await snapshot();
    report.failureTextTail = (await evaluate(`document.body.innerText`)).slice(-1800);
  } catch {
    // 诊断快照尽力而为；原始错误已经保留。
  }
} finally {
  report.finishedAt = new Date().toISOString();
  report.exitCode = exitCode;
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  try {
    socket?.close();
  } catch {
    // 关闭连接失败不影响已经写出的报告；由外层终止测试浏览器进程。
  }
  console.log(`browser smoke ${report.result}: ${report.checks?.length ?? 0} checks, ${report.screenshots?.length ?? 0} screenshots`);
  if (report.error) console.error(report.error);
  process.exit(exitCode);
}
