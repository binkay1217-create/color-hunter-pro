/**
 * 找色差 PRO · 端到端测试（真实 Chrome + 真实点击 + 生产构建产物）
 *
 * 运行：npm run test:e2e
 * - 自动执行 vite build，并使用 vite preview 启动静态产物；
 * - 使用 playwright-core 驱动本机已安装的 Chrome / Edge（不下载浏览器）；
 * - 桌面浏览器 + 移动端视口模拟（触摸事件），不等同于真机 / 抖音容器实测。
 *
 * 可通过环境变量 CHROME_PATH 指定浏览器可执行文件。
 */
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SHOTS = path.join(__dirname, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const EXECUTABLE = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

/* ----------------------------- 断言与报告 ----------------------------- */

function fail(message) {
  throw new Error(message);
}
function ok(cond, message) {
  if (!cond) fail(message);
}
function eq(actual, expected, message = '') {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) fail(`${message ? message + ' — ' : ''}expected ${b}, got ${a}`);
}
function includes(haystack, needle, message = '') {
  if (!String(haystack).includes(needle)) fail(`${message ? message + ' — ' : ''}expected "${haystack}" to include "${needle}"`);
}
function between(value, min, max, message = '') {
  if (!(value >= min && value <= max)) fail(`${message ? message + ' — ' : ''}expected ${value} in [${min}, ${max}]`);
}

const results = [];
async function scenario(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - started });
    console.log(`✓ ${name}  (${Date.now() - started}ms)`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message, ms: Date.now() - started });
    console.log(`✗ ${name}  (${Date.now() - started}ms)\n    ${err.message}`);
    if (process.env.E2E_DEBUG) console.log(err.stack);
  }
}

/* ----------------------------- 页面辅助 ----------------------------- */

const INIT_SHARE = (mode) => {
  const def = (key, value) => {
    try {
      Object.defineProperty(navigator, key, { value, configurable: true, writable: true });
    } catch {
      /* ignore */
    }
  };
  if (mode === 'disable') {
    def('share', undefined);
    def('canShare', undefined);
  } else if (mode === 'system') {
    window.__shareCalls = [];
    def('canShare', () => true);
    def('share', async (data) => {
      window.__shareCalls.push({
        title: data.title,
        text: data.text,
        files: Array.from(data.files || []).map((f) => ({ name: f.name, size: f.size, type: f.type })),
      });
    });
  } else if (mode === 'abort') {
    window.__shareCalls = 0;
    def('canShare', () => true);
    def('share', async () => {
      window.__shareCalls += 1;
      throw new DOMException('Share canceled', 'AbortError');
    });
  } else if (mode === 'fail') {
    window.__shareCalls = 0;
    def('canShare', () => true);
    def('share', async () => {
      window.__shareCalls += 1;
      throw new Error('simulated share failure');
    });
  } else if (mode === 'cannot') {
    window.__shareCalled = false;
    def('canShare', () => false);
    def('share', async () => {
      window.__shareCalled = true;
    });
  }
};

let browser;
let BASE;

async function openContext({ width = 390, height = 844, mobile = true, touch = true, share = 'disable', dpr = 2 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: mobile ? dpr : 1,
    isMobile: mobile,
    hasTouch: touch,
    locale: 'zh-CN',
    acceptDownloads: true,
  });
  if (share) await context.addInitScript(INIT_SHARE, share);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const logs = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') logs.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => logs.push(`pageerror: ${err.message}`));
  return { context, page, logs, touch, width, height };
}

const shot = (name) => path.join(SHOTS, name);

async function freshHome(page) {
  await page.goto(`${BASE}?t=${Date.now()}#/home`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-screen="home"]');
}

async function getState(page) {
  return page.evaluate(() => {
    const app = window.__COLOR_HUNTER__?.app;
    const g = app?.current;
    const e = g?.engine;
    if (!e) return null;
    const b = e.board;
    return {
      route: app.currentRoute.name,
      phase: e.phase,
      paused: e.paused,
      level: e.level,
      grid: b?.gridSize,
      cellCount: b?.cellCount,
      target: b?.targetIndex,
      base: b?.baseHex,
      odd: b?.oddHex,
      delta: b?.actualDelta,
      score: e.score,
      correct: e.correct,
      wrong: e.wrong,
      timeouts: e.timeouts,
      combo: e.combo,
      bestCombo: e.bestCombo,
      lives: e.lives,
      maxLives: e.maxLives,
      timeLeft: e.getTimeLeftMs(),
      timeLimit: e.levelTimeLimitMs,
      hasLives: e.hasLives,
      totalLevels: e.mode.totalLevels ?? null,
      counting: Boolean(g.countdownActive),
      resumeCounting: Boolean(g._resumeCounting),
      resultExists: Boolean(app.lastResult),
    };
  });
}

const sig = (s) => `${s.grid}|${s.target}|${s.base}|${s.odd}`;

async function cellPoint(page, index) {
  return page.evaluate((idx) => {
    const g = window.__COLOR_HUNTER__.app.current;
    const b = g.engine.board;
    const L = g.renderer.layout;
    const col = idx % b.gridSize;
    const row = Math.floor(idx / b.gridSize);
    const x = L.ox + col * (L.cell + L.gap) + L.cell / 2;
    const y = L.oy + row * (L.cell + L.gap) + L.cell / 2;
    const r = g.refs.canvas.getBoundingClientRect();
    return { x: r.x + x * (r.width / g.renderer.width), y: r.y + y * (r.height / g.renderer.height) };
  }, index);
}

async function tapIndex(page, index, touch = true) {
  const p = await cellPoint(page, index);
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

async function waitPlaying(page, timeout = 8000) {
  await page.waitForFunction(
    () => {
      const g = window.__COLOR_HUNTER__?.app?.current;
      const e = g?.engine;
      return Boolean(e && e.phase === 'playing' && !e.paused && e.startedAt !== null && !g.countdownActive && !g._resumeCounting && g.refs.countdown.hidden);
    },
    null,
    { timeout },
  );
}

async function solve(page, touch, count, hold = 340) {
  for (let i = 0; i < count; i++) {
    const s = await getState(page);
    if (!s || s.phase !== 'playing') fail(`solve #${i + 1}: engine not playing (phase=${s?.phase}, level=${s?.level})`);
    await tapIndex(page, s.target, touch);
    await page.waitForTimeout(hold);
  }
}

async function answerWrong(page, touch, count, hold = 340) {
  let taps = 0;
  for (let i = 0; i < count; i++) {
    const s = await getState(page);
    if (!s || s.phase === 'over') break;
    if (s.phase !== 'playing') fail(`wrong #${i + 1}: engine not playing (phase=${s.phase})`);
    await tapIndex(page, (s.target + 1) % s.cellCount, touch);
    taps += 1;
    await page.waitForTimeout(hold);
  }
  return taps;
}

async function waitResult(page) {
  await page.waitForSelector('[data-screen="result"]', { timeout: 7000 });
  await page.waitForTimeout(900); // 等待分数滚动动画结束
}

async function startMode(page, modeId) {
  await page.click(`[data-mode="${modeId}"]`);
  await page.waitForSelector('[data-screen="game"]');
  await waitPlaying(page);
}

async function readStorage(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('color-hunter-pro:v1')));
}

async function homeStats(page) {
  return page.$$eval('.stat-card__value', (els) => els.map((e) => e.textContent.trim()));
}

async function resultScore(page) {
  const text = await page.textContent('[data-hud="result-score"]');
  return Number(String(text).replace(/[^0-9]/g, ''));
}

async function resultStatValues(page) {
  return page.$$eval('.result-stat__value', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
}

async function unlockedNames(page) {
  return page.$$eval('.unlocked-item__text strong', (els) => els.map((e) => e.textContent.trim()));
}

async function resultGoHome(page) {
  await page.click('.result__actions [data-action="home"]');
  await page.waitForSelector('[data-screen="home"]');
}


async function noHorizontalOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1;
  });
}

/* ----------------------------- 主流程 ----------------------------- */

async function main() {
  if (!EXECUTABLE) {
    console.error('未找到可用的 Chrome/Edge 浏览器，可通过环境变量 CHROME_PATH 指定。');
    process.exit(2);
  }

  console.log('▶ 构建生产产物…');
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const build = spawnSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, encoding: 'utf8' });
  if (build.status !== 0) {
    console.error(build.stdout, build.stderr);
    process.exit(1);
  }

  const server = await preview({ root: ROOT, preview: { host: '127.0.0.1', port: 4173, strictPort: false }, logLevel: 'silent' });
  const port = server.httpServer.address().port;
  BASE = `http://127.0.0.1:${port}/`;
  console.log(`▶ 预览服务：${BASE}`);
  console.log(`▶ 浏览器：${EXECUTABLE}\n`);

  browser = await chromium.launch({ executablePath: EXECUTABLE, headless: true });
  const version = browser.version();
  console.log(`▶ Chromium ${version}\n`);

  /* =====================================================================
     场景 1：经典模式完整流程
     ===================================================================== */
  await scenario('经典模式：首页 → 倒计时 → 防连点 → 连击 → 失误 → 结算 → 海报下载 → 重玩 → 退出守卫 → 刷新持久化', async () => {
    const { context, page, logs } = await openContext({ share: 'disable' });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-screen="home"]');
    eq(await page.title(), '找色差 PRO · Color Hunter PRO', 'title');
    eq(await page.evaluate(() => location.hash), '#/home', '默认路由');
    eq(await page.$$eval('.mode-card', (els) => els.length), 4, '四大模式入口');
    eq(await homeStats(page), ['0', '0', '0'], '初始统计');
    eq(await page.textContent('.rank-chip').then((t) => t.trim()), '色彩新手');
    ok(await noHorizontalOverflow(page), '首页不应横向滚动');
    const btnBox = await page.locator('[data-action="play"]').boundingBox();
    ok(btnBox && btnBox.height >= 56, `开始游戏按钮触控高度不足: ${btnBox?.height}`);
    const cardBoxes = await page.$$eval('.mode-card', (els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    ok(cardBoxes.every((b) => b.height >= 120 && b.width >= 140), '模式卡片过小');
    await page.screenshot({ path: shot('01-home-390.png'), fullPage: true });

    // 进入游戏 + 倒计时
    await page.click('[data-action="play"]');
    await page.waitForSelector('[data-screen="game"]');
    const early = await getState(page);
    eq(early.phase, 'idle', '倒计时期间引擎未开始');
    ok(early.counting, '应处于开场倒计时');
    ok(await page.isVisible('[data-hud="countdown"]'), '倒计时遮罩应显示');
    await waitPlaying(page);
    ok(!(await page.isVisible('[data-hud="countdown"]')), '倒计时结束后遮罩应隐藏');

    let s = await getState(page);
    eq([s.level, s.grid, s.lives, s.combo, s.score], [1, 3, 3, 0, 0], '第 1 关初始状态');
    ok(s.delta >= 0.0419, `第 1 关色差过小: ${s.delta}`);

    // 同格快速双击：只计一次
    await tapIndex(page, s.target, true);
    await tapIndex(page, s.target, true);
    await page.waitForTimeout(70);
    let mid = await getState(page);
    eq(mid.correct, 1, '双击只应计一次正确');
    eq(mid.phase, 'transition', '答对后应进入过渡锁定');
    eq(mid.level, 1, '锁定期间不应升级');
    const scoreAfterDouble = mid.score;
    ok(scoreAfterDouble > 0, '答对应得分');
    await page.waitForTimeout(340);
    s = await getState(page);
    eq([s.level, s.grid, s.phase, s.correct, s.score], [2, 4, 'playing', 1, scoreAfterDouble], '锁定结束进入第 2 关 4×4');
    eq(s.combo, 1);

    // 连击到 5，进入第 6 关 8×8
    await solve(page, true, 4);
    s = await getState(page);
    eq([s.level, s.grid, s.correct, s.combo, s.bestCombo], [6, 8, 5, 5, 5], '5 连击应到第 6 关、8×8');
    await page.screenshot({ path: shot('02-game-classic-level6.png') });

    // 点错一次：扣命、断连击、不加分
    const beforeWrong = s.score;
    await answerWrong(page, true, 1);
    s = await getState(page);
    eq([s.lives, s.wrong, s.combo, s.level, s.score], [2, 1, 0, 6, beforeWrong], '点错后状态');
    eq(await page.locator('.game__combo b').textContent(), '0');

    // 再错两次 → 生命耗尽
    await answerWrong(page, true, 2);
    await waitResult(page);
    const finalScore = await resultScore(page);
    const store = await readStorage(page);
    eq(store.records.classic.bestScore, finalScore, '结算分数应写入最高分');
    eq([store.records.classic.games, store.records.classic.bestLevel, store.records.classic.bestCombo], [1, 5, 5], '经典模式纪录');
    eq(store.totals.games, 1);
    eq(store.totals.score, finalScore);

    eq(await page.textContent('.result__title'), '本局结算');
    includes(await page.textContent('.result__subtitle'), '生命耗尽');
    eq(await resultStatValues(page).then((v) => v.slice(0, 4)), ['5', '5', '3', '5'], '结算：关卡/正确/错误/连击');
    const stats = await resultStatValues(page);
    ok(stats[4].endsWith('s') && stats[4] !== '--', `平均反应异常: ${stats[4]}`);
    ok(/^\d+:\d{2}$|^\d+(\.\d)?s$/.test(stats[5]), `用时格式异常: ${stats[5]}`);
    const badges = await page.$$eval('.record-badge', (els) => els.map((e) => e.textContent.trim()));
    for (const b of ['最高分刷新', '最高关卡刷新', '最佳连击刷新', '段位晋升']) ok(badges.some((t) => t.includes(b)), `缺少徽章 ${b}: ${badges}`);
    eq((await unlockedNames(page)).sort(), ['初出茅庐', '连击达人'].sort(), '新解锁成就');
    includes(await page.textContent('.result__rank-top strong'), '段位晋升 · 观察学徒');
    await page.screenshot({ path: shot('03-result-classic.png'), fullPage: true });

    // 分享海报：Web Share 不可用 → 自动下载 PNG
    const dlPromise = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
    await page.click('[data-action="share"]');
    await page.waitForSelector('.modal--poster', { timeout: 20000 });
    const dl = await dlPromise;
    ok(dl, 'Web Share 不可用时应自动下载海报');
    ok(/^color-hunter-pro-classic-\d+\.png$/.test(dl.suggestedFilename()), `海报文件名: ${dl.suggestedFilename()}`);
    const posterPath = shot('shared-poster.png');
    await dl.saveAs(posterPath);
    ok(fs.statSync(posterPath).size > 80000, `海报文件过小: ${fs.statSync(posterPath).size}`);
    includes((await page.textContent('.modal__status')).trim(), '下载', '海报状态提示');
    eq(await page.$eval('.modal__poster', (img) => img.naturalWidth), 1080, '海报预览宽度');
    await page.waitForTimeout(250);
    await page.screenshot({ path: shot('04-share-modal.png') });
    const dl2Promise = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
    await page.click('.modal--poster .modal__actions .btn--primary');
    ok(await dl2Promise, '点击“保存图片”应再次触发下载');
    await page.click('.modal--poster .modal__actions .btn--ghost');
    await page.waitForTimeout(350);

    // 重新挑战
    await page.click('.result__actions [data-action="replay"]');
    await waitPlaying(page);
    s = await getState(page);
    eq([s.level, s.score, s.lives, s.phase], [1, 0, 3, 'playing'], '重新挑战应为全新一局');
    eq(await page.evaluate(() => location.hash), '#/game/classic');

    // 浏览器返回键：拦截并弹出退出确认，URL 还原
    await page.goBack();
    await page.waitForSelector('.modal-overlay.is-open', { timeout: 3000 });
    includes(await page.textContent('.modal__title'), '退出本局');
    eq(await page.evaluate(() => location.hash), '#/game/classic', '取消前 URL 应保持在游戏中');
    await page.click('.modal__actions .btn--ghost');
    await page.waitForTimeout(350);
    eq(await page.$$eval('.modal-overlay', (els) => els.length), 0, '取消后弹窗应关闭');
    s = await getState(page);
    ok(s && s.phase === 'playing', '取消退出后应仍在游戏中');

    // 退出按钮 → 继续游戏 → 再退出
    await page.click('[data-action="quit"]');
    await page.waitForSelector('.modal-overlay.is-open');
    await page.screenshot({ path: shot('05-quit-modal.png') });
    await page.click('.modal__actions .btn--ghost');
    await page.waitForTimeout(350);
    s = await getState(page);
    ok(s && s.phase === 'playing', '取消退出后应仍在游戏中');
    await page.click('[data-action="quit"]');
    await page.waitForSelector('.modal-overlay.is-open');
    await page.click('.modal__actions .btn--danger');
    await page.waitForSelector('[data-screen="home"]');
    const finalScoreText = finalScore.toLocaleString('en-US');
    eq(await homeStats(page), ['5', finalScoreText, '5'], '退出后首页真实统计');
    includes(await page.textContent('.rank-chip'), '观察学徒');
    eq(await page.textContent('[data-mode="classic"] .mode-card__best b'), '最高 第 5 关');
    includes(await page.textContent('[data-action="achievements"].quick-card'), '已解锁 2 / 21');

    // 刷新后持久化
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-screen="home"]');
    eq(await homeStats(page), ['5', finalScoreText, '5'], '刷新后统计应保留');
    includes(await page.textContent('.rank-chip'), '观察学徒');
    eq(logs, [], '本场景不应有控制台错误');
    await context.close();
  });

  const { context, page, logs, touch } = await openContext({ share: 'disable' });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-screen="home"]');

  /* =====================================================================
     场景 2：限时模式
     ===================================================================== */
  await scenario('限时模式：60 秒倒计时、无生命、答对推进、点错 -4 秒、惩罚耗尽结束', async () => {
    await startMode(page, 'timeAttack');
    let s = await getState(page);
    eq([s.hasLives, s.level, s.grid], [false, 1, 3], '限时模式初始状态');
    includes(await page.textContent('.game__lives'), '无生命限制');
    eq((await page.textContent('[data-hud="timerLabel"]')).trim(), '剩余时间');
    between(s.timeLeft, 58500, 60000, '开局剩余时间');
    const timerText = (await page.textContent('[data-hud="timerText"]')).trim();
    ok(/^(?:5\d|60)\.\d$/.test(timerText.replace(/s$/, '').trim()), `倒计时文本: ${timerText}`);

    await solve(page, touch, 2);
    s = await getState(page);
    eq([s.level, s.grid, s.correct, s.combo], [3, 4, 2, 2], '2 题后第 3 关 4×4');
    between(s.timeLeft, 57000, 59400, '倒计时持续走时，不应重置');

    // 点错立即扣 4 秒
    const before = s.timeLeft;
    await tapIndex(page, (s.target + 1) % s.cellCount, touch);
    const after = await getState(page);
    const drop = before - after.timeLeft;
    between(drop, 3950, 4450, `点错应扣约 4 秒（实际 ${drop}ms）`);
    eq([after.wrong, after.combo, after.lives, after.phase, after.level], [1, 0, 0, 'feedback', 3], '点错后状态');
    await page.waitForTimeout(340);
    s = await getState(page);
    eq(s.phase, 'playing');
    eq(s.level, 3);

    // 继续点错直到时间耗尽
    const extraTaps = await answerWrong(page, touch, 25);
    await waitResult(page);
    eq(await page.textContent('.result__title'), '本局结算');
    includes(await page.textContent('.result__subtitle'), '倒计时结束');
    const vals = await resultStatValues(page);
    eq(vals[0], '2', '限时模式最高关卡');
    eq(vals[1], '2', '限时模式正确点击');
    eq(vals[2], String(1 + extraTaps), '限时模式错误点击');
    eq(vals[3], '2', '限时模式最佳连击');
    const score = await resultScore(page);
    ok(score > 0, '限时模式应有得分');
    const store = await readStorage(page);
    eq(store.records.timeAttack.games, 1);
    eq(store.records.timeAttack.bestScore, score);
    eq(store.records.timeAttack.bestLevel, 2);
    eq(store.records.timeAttack.bestCombo, 2);
    const unlocked = await unlockedNames(page);
    ok(unlocked.includes('挑战者'), `应解锁“挑战者”: ${unlocked}`);
    await page.screenshot({ path: shot('06-result-time-attack.png'), fullPage: true });

    await resultGoHome(page);
    eq(await page.textContent('[data-mode="timeAttack"] .mode-card__best b'), `最高 ${score.toLocaleString('en-US')} 分`);
    eq(logs, [], '本场景不应有控制台错误');
  });

  /* =====================================================================
     场景 3：生存模式
     ===================================================================== */
  await scenario('生存模式：2 条生命、通过 3 关、两次点错结束并记录最佳', async () => {
    await freshHome(page);
    await startMode(page, 'survival');
    let s = await getState(page);
    eq([s.lives, s.maxLives, s.grid, s.totalLevels], [2, 3, 3, null], '生存模式初始状态');
    eq(await page.locator('.game__lives .heart').count(), 3, '最多显示 3 颗心');
    await solve(page, touch, 3);
    s = await getState(page);
    eq([s.level, s.grid, s.lives, s.combo], [4, 6, 2, 3], '通过 3 关后第 4 关 6×6');
    await answerWrong(page, touch, 1);
    s = await getState(page);
    eq([s.lives, s.phase, s.level], [1, 'playing', 4], '第一次点错后剩 1 条命');
    await answerWrong(page, touch, 1);
    await waitResult(page);
    eq(await page.textContent('.result__title'), '本局结算');
    includes(await page.textContent('.result__chips'), '生存模式');
    const vals = await resultStatValues(page);
    eq(vals.slice(0, 4), ['3', '3', '2', '3'], '生存模式结算数据');
    const store = await readStorage(page);
    eq([store.records.survival.games, store.records.survival.bestLevel, store.records.survival.bestCombo, store.records.survival.bestScore], [1, 3, 3, await resultScore(page)]);
    await resultGoHome(page);
    eq(await page.textContent('[data-mode="survival"] .mode-card__best b'), '最高 第 3 关');
    eq(logs, [], '本场景不应有控制台错误');
  });

  /* =====================================================================
     场景 4：极限模式 + 超时 + 切后台暂停
     ===================================================================== */
  await scenario('极限模式：单关读秒、超时扣命换题、切后台冻结计时、继续倒数恢复', async () => {
    await freshHome(page);
    await startMode(page, 'extreme');
    let s = await getState(page);
    eq([s.lives, s.maxLives, s.level, s.grid, s.timeLimit], [2, 2, 1, 5, 7200], '极限模式初始状态');
    eq((await page.textContent('[data-hud="timerLabel"]')).trim(), '本关倒计时');
    between(s.timeLeft, 6800, 7200, '第 1 关初始倒计时');
    const firstSig = sig(s);
    await page.screenshot({ path: shot('07-game-extreme.png') });

    // 等待超时（7.2s + 反馈）
    await page.waitForFunction(
      (prevSig) => {
        const g = window.__COLOR_HUNTER__?.app?.current;
        const e = g?.engine;
        if (!e || e.timeouts !== 1 || e.phase !== 'playing') return false;
        const b = e.board;
        return `${b.gridSize}|${b.targetIndex}|${b.baseHex}|${b.oddHex}` !== prevSig;
      },
      firstSig,
      { timeout: 10000 },
    );
    s = await getState(page);
    eq([s.lives, s.timeouts, s.wrong, s.level, s.combo, s.correct, s.score], [1, 1, 0, 1, 0, 0, 0], '超时后状态');
    ok(sig(s) !== firstSig, '超时后同一关应更换新题');
    eq(s.timeLimit, 7200, '同一关时限不变');
    between(s.timeLeft, 6500, 7200, '新题倒计时应重置');

    // 切后台：冻结计时
    const visHidden = await page.evaluate(() => {
      try {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
        return document.visibilityState;
      } catch (e) {
        return `error:${e.message}`;
      }
    });
    const usedVisibilityEvent = visHidden === 'hidden';
    if (!usedVisibilityEvent) await page.evaluate(() => window.__COLOR_HUNTER__.app.current.onHide());
    await page.waitForTimeout(300);
    s = await getState(page);
    ok(s.paused, '切到后台后引擎应暂停');
    const frozenA = s.timeLeft;
    ok(await page.isVisible('[data-hud="pauseOverlay"]'), '应显示暂停遮罩');
    await page.waitForTimeout(1300);
    s = await getState(page);
    ok(s.paused, '保持后台时引擎持续暂停');
    between(s.timeLeft, frozenA - 2, frozenA + 2, '暂停期间倒计时必须冻结');
    await page.screenshot({ path: shot('08-extreme-paused.png') });

    // 回到前台：停在暂停遮罩，需要点击“继续挑战”
    if (usedVisibilityEvent) {
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
        document.dispatchEvent(new Event('visibilitychange'));
      });
    } else {
      await page.evaluate(() => window.__COLOR_HUNTER__.app.current.onShow());
    }
    await page.waitForTimeout(200);
    ok(await page.isVisible('[data-hud="resumeBtn"]'), '回到前台后应显示继续按钮');
    s = await getState(page);
    ok(s.paused, '回到前台不会自动恢复计时');

    await page.click('[data-hud="resumeBtn"]');
    await page.waitForTimeout(180);
    s = await getState(page);
    ok(s.paused && s.resumeCounting, '点击继续后先进行恢复倒数，期间保持暂停');
    ok(await page.isVisible('[data-hud="pauseOverlay"]'), '恢复倒数期间遮罩仍在');
    between(s.timeLeft, frozenA - 2, frozenA + 2, '恢复倒数期间计时仍冻结');
    await page.waitForFunction(
      () => {
        const g = window.__COLOR_HUNTER__?.app?.current;
        const e = g?.engine;
        return Boolean(e && !e.paused && e.phase === 'playing' && g.refs.pauseOverlay.hidden && !g._resumeCounting);
      },
      null,
      { timeout: 4000 },
    );
    s = await getState(page);
    between(s.timeLeft, frozenA - 900, frozenA + 30, '恢复后从冻结处继续计时');
    ok(s.lives === 1 && s.timeouts === 1, '恢复后状态保持');

    // 点错一次 → 生命耗尽 → 结算
    await tapIndex(page, (s.target + 1) % s.cellCount, touch);
    await page.waitForTimeout(380);
    await waitResult(page);
    eq(await page.textContent('.result__title'), '本局结算');
    includes(await page.textContent('.result__subtitle'), '生命耗尽');
    const vals = await resultStatValues(page);
    eq(vals.slice(0, 4), ['0', '0', '1', '0'], '极限模式结算数据');
    includes(await page.textContent('.result__note'), '另有 1 次超时未计入错误点击');
    const store = await readStorage(page);
    eq([store.records.extreme.games, store.records.extreme.bestLevel, store.records.extreme.bestScore], [1, 0, 0]);
    eq(store.totals.timeouts, 1);
    await resultGoHome(page);
    eq(await page.textContent('[data-mode="extreme"] .mode-card__best b'), '尚未过关');
    console.log(`    （切后台模拟方式：${usedVisibilityEvent ? '替换 visibilityState 并派发 visibilitychange 事件' : '直接调用 onHide/onShow 钩子'}）`);
    eq(logs, [], '本场景不应有控制台错误');
  });

  /* =====================================================================
     场景 5：每日挑战
     ===================================================================== */
  let todayKey = '';
  let dailyScore = 0;
  let yesterdayKey = '';
  await scenario('每日挑战：日期种子同题、12 关通关、重玩同题、失败不覆盖最佳、历史成绩查看', async () => {
    await freshHome(page);
    const keys = await page.evaluate(() => {
      const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { today: fmt(new Date()), yesterday: fmt(new Date(Date.now() - 86400000)) };
    });
    todayKey = keys.today;
    yesterdayKey = keys.yesterday;

    await page.click('[data-action="daily"]');
    await page.waitForSelector('[data-screen="daily"]');
    eq((await page.textContent('.daily-hero__date')).trim(), todayKey, '每日页日期');
    includes(await page.textContent('.daily-hero__top .chip'), '今日待挑战');
    ok(await page.isVisible('.daily-list .empty-state'), '无历史记录时显示空状态');
    await page.screenshot({ path: shot('09-daily-empty.png'), fullPage: true });

    await page.click('[data-action="start"]');
    await page.waitForSelector('[data-screen="game"]');
    await waitPlaying(page);
    let s = await getState(page);
    eq([s.totalLevels, s.level, s.grid, s.lives], [12, 1, 3, 3], '每日挑战初始状态');
    eq((await page.textContent('[data-hud="levelTotal"]')).trim(), '/ 12');
    const firstSig = sig(s);
    const sequence = [3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 9, 10];
    for (let level = 1; level <= 12; level++) {
      s = await getState(page);
      eq(s.level, level, `每日第 ${level} 关`);
      eq(s.grid, sequence[level - 1], `每日第 ${level} 关网格`);
      eq(s.phase, 'playing');
      ok(s.delta >= 0.0419, `每日第 ${level} 关色差过小: ${s.delta}`);
      await tapIndex(page, s.target, touch);
      await page.waitForTimeout(340);
    }
    await waitResult(page);
    eq(await page.textContent('.result__title'), '每日挑战通关');
    includes(await page.textContent('.result__subtitle'), '全部关卡通过');
    includes(await page.textContent('.result__chips'), '通关');
    dailyScore = await resultScore(page);
    const vals = await resultStatValues(page);
    eq(vals.slice(0, 4), ['12 / 12', '12', '0', '12'], '每日通关统计');
    const unlocked = await unlockedNames(page);
    // 本浏览器上下文此前只完成过限时/生存/极限对局（均未达到 5 连击）：
    // 12 连击 → 解锁“连击达人”“十连超神”；零失误且平均反应 < 0.9s → “闪电之眼”；首次完成每日 → “每日打卡”。
    // “初出茅庐”已在限时模式解锁；“稳如磐石”要求单局 ≥15 题，每日仅 12 关无法达成，符合设计。
    eq(unlocked.slice().sort(), ['十连超神', '每日打卡', '闪电之眼', '连击达人'].sort(), '每日通关新解锁成就');
    ok(!unlocked.includes('稳如磐石'), '每日仅 12 关，不应解锁要求 15 题的稳如磐石');
    let store = await readStorage(page);
    eq(store.daily[todayKey].cleared, true);
    eq(store.daily[todayKey].attempts, 1);
    eq(store.daily[todayKey].bestScore, dailyScore);
    eq(store.daily[todayKey].bestLevel, 12);
    eq(store.totals.dailyGames, 1);
    await page.screenshot({ path: shot('10-result-daily-cleared.png'), fullPage: true });

    // 重新挑战：同一天第一关题目完全一致；三次点错 → 失败
    await page.click('.result__actions [data-action="replay"]');
    await waitPlaying(page);
    s = await getState(page);
    eq(sig(s), firstSig, '同一天重新挑战，第 1 关题目应完全一致');
    await answerWrong(page, touch, 3);
    await waitResult(page);
    eq(await page.textContent('.result__title'), '每日挑战结束');
    includes(await page.textContent('.result__subtitle'), '生命耗尽');
    const retryScore = await resultScore(page);
    ok(retryScore < dailyScore, `失败局得分(${retryScore})应低于通关局(${dailyScore})`);
    store = await readStorage(page);
    eq(store.daily[todayKey].attempts, 2, '尝试次数累加');
    eq(store.daily[todayKey].bestScore, dailyScore, '失败局不覆盖今日最佳');
    eq(store.daily[todayKey].cleared, true, '通关状态不回退');
    eq(store.totals.dailyGames, 2);

    await resultGoHome(page);
    includes(await page.textContent('.daily-banner'), '今日已通关');
    includes(await page.textContent('.daily-banner'), dailyScore.toLocaleString('en-US'));

    await page.click('[data-action="daily"]');
    await page.waitForSelector('[data-screen="daily"]');
    includes(await page.textContent('.daily-hero__top .chip'), '今日已通关');
    const minis = await page.$$eval('.daily-hero__stats .daily-mini strong', (els) => els.map((e) => e.textContent.trim()));
    eq(minis, [dailyScore.toLocaleString('en-US'), '12/12', '2 次'], '每日页今日数据');
    ok(await page.isVisible('.daily-list .empty-state'), '历史战绩暂不包含今天');

    // 写入一条昨日历史记录（测试夹具），验证历史列表与详情查看
    await page.evaluate(
      ({ key }) => {
        const k = 'color-hunter-pro:v1';
        const d = JSON.parse(localStorage.getItem(k));
        d.daily[key] = { bestScore: 1234, bestLevel: 9, bestCombo: 7, bestAvgReactionMs: 640, correct: 9, wrong: 3, cleared: false, attempts: 2, lastPlayedAt: Date.now() - 86400000 };
        localStorage.setItem(k, JSON.stringify(d));
      },
      { key: yesterdayKey },
    );
    await freshHome(page);
    await page.click('[data-action="daily"]');
    await page.waitForSelector('[data-screen="daily"]');
    const row = page.locator(`.daily-row[data-date="${yesterdayKey}"]`);
    eq(await row.count(), 1, '应显示昨日历史记录');
    includes(await row.innerText(), '1,234');
    includes(await row.innerText(), '9/12');
    includes(await row.innerText(), '2 次');
    await page.screenshot({ path: shot('11-daily-history.png'), fullPage: true });
    await row.click();
    await page.waitForSelector('.modal-overlay.is-open');
    includes(await page.textContent('.modal__title'), '挑战详情');
    includes(await page.textContent('.modal__body'), '1,234');
    includes(await page.textContent('.modal__body'), '最佳得分');
    includes(await page.textContent('.modal__body'), '共挑战 2 次');
    await page.screenshot({ path: shot('12-daily-detail.png') });
    await page.click('.modal__actions .btn--ghost');
    await page.waitForTimeout(350);
    eq(logs, [], '本场景不应有控制台错误');
  });

  /* =====================================================================
     场景 6：成就页
     ===================================================================== */
  await scenario('成就殿堂：真实解锁数量、段位概览、筛选与进度展示', async () => {
    await freshHome(page);
    const store = await readStorage(page);
    const expectedUnlocked = Object.keys(store.achievements).length;
    ok(expectedUnlocked >= 6, `前置场景应已解锁多个成就，实际 ${expectedUnlocked}`);
    await page.click('.home__top-actions [data-action="achievements"]');
    await page.waitForSelector('[data-screen="achievements"]');
    const cards = await page.$$eval('.ach-card', (els) => els.map((e) => ({ name: e.querySelector('.ach-card__name').textContent.trim(), unlocked: e.classList.contains('is-unlocked'), ratio: e.querySelector('.ach-card__ratio').textContent.trim() })));
    eq(cards.length, 21, '成就总数');
    eq(cards.filter((c) => c.unlocked).length, expectedUnlocked, '已解锁数量应与存档一致');
    eq((await page.textContent('[data-hud="ach-count"]')).trim(), `${expectedUnlocked} / 21 已解锁`);
    const names = cards.filter((c) => c.unlocked).map((c) => c.name);
    for (const n of ['初出茅庐', '连击达人', '十连超神', '挑战者', '每日打卡', '闪电之眼']) ok(names.includes(n), `成就应已解锁：${n}`);
    ok(cards.filter((c) => c.unlocked).every((c) => c.ratio === '已达成'), '已解锁成就应显示已达成');
    ok(cards.filter((c) => !c.unlocked).every((c) => /\d+ \/ [\d,]+/.test(c.ratio)), '未解锁成就应显示进度');
    const rankName = await page.textContent('.ach-summary__rank strong');
    ok(rankName && rankName.trim().length >= 2, '成就页应显示当前段位名称');
    await page.screenshot({ path: shot('13-achievements.png'), fullPage: true });

    await page.click('[data-filter="locked"]');
    let visible = await page.$$eval('.ach-card', (els) => els.map((e) => e.classList.contains('is-unlocked')));
    eq(visible.length, 21 - expectedUnlocked, '未解锁筛选数量');
    ok(visible.every((v) => v === false), '未解锁筛选只应显示未解锁');
    await page.click('[data-filter="unlocked"]');
    visible = await page.$$eval('.ach-card', (els) => els.map((e) => e.classList.contains('is-unlocked')));
    eq(visible.length, expectedUnlocked, '已解锁筛选数量');
    ok(visible.every((v) => v === true), '已解锁筛选只应显示已解锁');
    await page.click('[data-filter="all"]');
    eq(await page.locator('.ach-card').count(), 21);
    eq(logs, [], '本场景不应有控制台错误');
  });

  /* =====================================================================
     场景 7：设置 / 规则 / 关于 / 二次确认清空数据
     ===================================================================== */
  await scenario('设置页：开关持久化、主题切换、规则与关于弹窗、二次确认清空数据', async () => {
    await freshHome(page);
    await page.click('.home__top-actions [data-action="settings"]');
    await page.waitForSelector('[data-screen="settings"]');
    await page.screenshot({ path: shot('14-settings.png'), fullPage: true });

    // 音效开关 + 刷新持久化
    await page.click('[data-toggle="sound"]');
    eq(await page.getAttribute('[data-toggle="sound"]', 'aria-checked'), 'false');
    eq((await readStorage(page)).settings.sound, false);
    await freshHome(page);
    await page.click('.home__top-actions [data-action="settings"]');
    await page.waitForSelector('[data-screen="settings"]');
    eq(await page.getAttribute('[data-toggle="sound"]', 'aria-checked'), 'false', '刷新后音效开关应保持关闭');
    await page.click('[data-toggle="sound"]');
    eq(await page.getAttribute('[data-toggle="sound"]', 'aria-checked'), 'true');

    // 动态效果
    await page.click('[data-toggle="animations"]');
    eq(await page.getAttribute('html', 'data-motion'), 'off');
    eq((await readStorage(page)).settings.animations, false);

    // 主题切换
    await page.click('[data-theme-option="violet"]');
    eq(await page.getAttribute('html', 'data-theme'), 'violet');
    eq((await readStorage(page)).settings.theme, 'violet');
    await page.waitForTimeout(200);
    await page.screenshot({ path: shot('15-settings-violet.png'), fullPage: true });
    await page.click('[data-theme-option="emerald"]');
    eq(await page.getAttribute('html', 'data-theme'), 'emerald');
    await page.click('[data-theme-option="neon"]');
    eq(await page.getAttribute('html', 'data-theme'), 'neon');
    await page.click('[data-toggle="animations"]');
    eq(await page.getAttribute('html', 'data-motion'), 'on');

    // 震动、音乐
    await page.click('[data-toggle="vibrate"]');
    eq((await readStorage(page)).settings.vibrate, false);
    await page.click('[data-toggle="music"]');
    eq(await page.getAttribute('[data-toggle="music"]', 'aria-checked'), 'true');
    eq((await readStorage(page)).settings.music, true);
    await page.waitForTimeout(350);
    await page.click('[data-toggle="music"]');
    eq((await readStorage(page)).settings.music, false, '关闭音乐应写入存档');

    // 规则弹窗
    await page.click('[data-action="rules"]');
    await page.waitForSelector('.modal--rules');
    const rulesText = await page.textContent('.modal--rules');
    for (const kw of ['经典模式', '限时模式', '生存模式', '极限模式', '每日挑战', '通用规则', '不用于医疗诊断']) includes(rulesText, kw, '规则说明');
    await page.waitForTimeout(250);
    await page.screenshot({ path: shot('16-rules-modal.png') });
    await page.click('.modal--rules [data-modal-close]');
    await page.waitForTimeout(350);

    // 关于弹窗
    await page.click('[data-action="about"]');
    await page.waitForSelector('.modal-overlay.is-open');
    const aboutText = await page.textContent('.modal-overlay.is-open .modal');
    includes(aboutText, '不用于医疗诊断');
    includes(aboutText, '适配器：browser');
    includes(aboutText, '不采集个人信息');
    await page.click('.modal-overlay.is-open [data-modal-close]');
    await page.waitForTimeout(350);

    // 清除数据：取消路径
    const beforeClear = await readStorage(page);
    ok(beforeClear.totals.games > 0 && beforeClear.records.timeAttack.games > 0, '清空前应有历史成绩');
    await page.click('[data-action="clear-data"]');
    await page.waitForSelector('.modal-overlay.is-open');
    includes(await page.textContent('.modal-overlay.is-open .modal__title'), '清除本地游戏数据');
    await page.click('.modal-overlay.is-open .modal__actions .btn--danger');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.modal__title')).some((el) => el.textContent.includes('再次确认清除')), null, { timeout: 3000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: shot('17-clear-confirm.png') });
    await page.locator('.modal-overlay').last().locator('.modal__actions .btn--ghost').click();
    await page.waitForTimeout(500);
    const afterCancel = await readStorage(page);
    eq(afterCancel.records.timeAttack.games, beforeClear.records.timeAttack.games, '取消清除后数据应保持不变');
    eq(Object.keys(afterCancel.achievements).sort(), Object.keys(beforeClear.achievements).sort(), '取消清除后成就应保持不变');

    // 清除数据：二次确认路径
    await page.click('[data-action="clear-data"]');
    await page.waitForSelector('.modal-overlay.is-open');
    await page.click('.modal-overlay.is-open .modal__actions .btn--danger');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.modal__title')).some((el) => el.textContent.includes('再次确认清除')), null, { timeout: 3000 });
    await page.waitForTimeout(250);
    await page.locator('.modal-overlay').last().locator('.modal__actions .btn--danger').click();
    await page.waitForTimeout(900);
    const after = await readStorage(page);
    eq(after.records.classic.games, 0, '清空后经典纪录');
    eq(after.records.timeAttack.games, 0);
    eq(after.records.survival.games, 0);
    eq(after.records.extreme.games, 0);
    eq(after.daily, {}, '清空后每日记录');
    eq(after.achievements, {}, '清空后成就');
    eq(after.totals.games, 0, '清空后累计数据');
    eq(after.settings, { sound: true, music: false, vibrate: true, animations: true, theme: 'neon' }, '清空后设置恢复默认');
    eq(await page.getAttribute('html', 'data-theme'), 'neon');
    eq(await page.getAttribute('html', 'data-motion'), 'on');
    eq(await page.getAttribute('[data-toggle="sound"]', 'aria-checked'), 'true');
    eq(await page.getAttribute('[data-toggle="music"]', 'aria-checked'), 'false');
    eq(await page.getAttribute('[data-toggle="vibrate"]', 'aria-checked'), 'true');
    includes(await page.textContent('.toast-host'), '本地数据已清除');

    await page.click('[data-action="back"]');
    await page.waitForSelector('[data-screen="home"]');
    eq(await homeStats(page), ['0', '0', '0'], '清空后首页统计归零');
    includes(await page.textContent('.rank-chip'), '色彩新手');
    includes(await page.textContent('[data-action="achievements"].quick-card'), '已解锁 0 / 21');
    includes(await page.textContent('.daily-banner'), '今日待挑战');
    await page.screenshot({ path: shot('18-home-cleared.png'), fullPage: true });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-screen="home"]');
    eq(await homeStats(page), ['0', '0', '0'], '清空后刷新仍为 0');
    eq(logs, [], '本场景不应有控制台错误');
  });

  await context.close();

  /* =====================================================================
     场景 8：Web Share / 下载降级行为
     ===================================================================== */
  async function seedSyntheticResult(targetPage) {
    await targetPage.evaluate(() => {
      const app = window.__COLOR_HUNTER__.app;
      const rank = app.progress.getRank();
      app.setLastResult({
        session: {
          modeId: 'classic', seed: 'e2e', dateKey: null, reason: 'lives', cleared: false, score: 1688, level: 8, levelsCleared: 7,
          correct: 7, wrong: 3, timeouts: 0, bestCombo: 6, lives: 0, maxLives: 3, avgReactionMs: 520, reactionTotalMs: 3640, elapsedMs: 22300, durationMs: 22300,
        },
        progress: { newRecords: { score: true, level: true, combo: true, daily: false }, unlocked: [], rankBefore: rank, rankAfter: rank, rankUp: false, pointsGained: 0 },
        mode: { id: 'classic', name: '经典模式', nameEn: 'CLASSIC', totalLevels: null, icon: 'diamond' },
        modeId: 'classic', dateKey: null, at: Date.now(),
      });
      location.hash = '#/result';
    });
    await targetPage.waitForSelector('[data-screen="result"]');
    await targetPage.waitForTimeout(950);
  }

  async function shareScenario(label, shareMode, expect) {
    await scenario(`分享适配：${label}`, async () => {
      const { context: c, page: p, logs: l } = await openContext({ share: shareMode });
      await p.goto(BASE, { waitUntil: 'networkidle' });
      await seedSyntheticResult(p);
      const dlPromise = p.waitForEvent('download', { timeout: expect.download ? 20000 : 5000 }).catch(() => null);
      await p.click('[data-action="share"]');
      await p.waitForSelector('.modal--poster', { timeout: 20000 });
      const dl = await dlPromise;
      const status = (await p.textContent('.modal__status')).trim();
      if (expect.download) {
        ok(dl, `${label}: 应触发下载降级`);
        ok(/^color-hunter-pro-classic-1688\.png$/.test(dl.suggestedFilename()), `文件名: ${dl.suggestedFilename()}`);
        await dl.saveAs(shot(`poster-${shareMode}.png`));
      } else {
        ok(!dl, `${label}: 不应触发下载`);
      }
      if (expect.status) includes(status, expect.status, `${label} 状态文案`);
      if (expect.shareCalls !== undefined) {
        const calls = await p.evaluate(() => (Array.isArray(window.__shareCalls) ? window.__shareCalls.length : window.__shareCalls));
        eq(calls, expect.shareCalls, `${label} share 调用次数`);
      }
      if (shareMode === 'cannot') eq(await p.evaluate(() => window.__shareCalled), false, 'canShare=false 时不应调用 navigator.share');
      if (shareMode === 'system') {
        const payload = await p.evaluate(() => window.__shareCalls[0]);
        eq(payload.files.length, 1, '应分享 1 个文件');
        ok(payload.files[0].name.endsWith('.png') && payload.files[0].size > 80000 && payload.files[0].type === 'image/png', `分享文件信息异常: ${JSON.stringify(payload.files)}`);
        includes(payload.text, '1,688');
        // 系统分享成功后，“保存图片”仍可手动下载
        const dl2Promise = p.waitForEvent('download', { timeout: 10000 }).catch(() => null);
        await p.click('.modal--poster .modal__actions .btn--primary');
        ok(await dl2Promise, '系统分享场景下点击“保存图片”也应可用');
      }
      eq(await p.$eval('.modal__poster', (img) => img.naturalWidth), 1080, '海报预览宽度');
      eq(l, [], '不应有控制台错误');
      await c.close();
    });
  }

  await shareScenario('canShare=false → 下载降级，不调用系统分享', 'cannot', { download: true, status: '下载' });
  await shareScenario('系统分享成功（文件分享）→ 不上传下载，可手动保存', 'system', { download: false, status: '系统分享', shareCalls: 1 });
  await shareScenario('用户取消系统分享 → 不自动下载，保留保存按钮', 'abort', { download: false, status: '取消', shareCalls: 1 });
  await shareScenario('系统分享抛错 → 自动降级下载', 'fail', { download: true, status: '下载', shareCalls: 1 });

  /* =====================================================================
     场景 9：多尺寸 / 多比例布局
     ===================================================================== */
  const viewports = [
    { width: 360, height: 640, label: '360x640 Android 小屏', touch: true },
    { width: 320, height: 568, label: '320x568 超小屏', touch: true },
    { width: 414, height: 896, label: '414x896 大屏手机', touch: true },
    { width: 844, height: 390, label: '844x390 手机横屏', touch: true },
    { width: 768, height: 1024, label: '768x1024 平板竖屏', touch: true },
    { width: 1280, height: 800, label: '1280x800 桌面浏览器', touch: false, mobile: false },
  ];
  for (const vp of viewports) {
    await scenario(`布局适配：${vp.label}`, async () => {
      const mobile = vp.mobile !== false;
      const { context: c, page: p, logs: l } = await openContext({ width: vp.width, height: vp.height, mobile, touch: vp.touch });
      await p.goto(BASE, { waitUntil: 'networkidle' });
      await p.waitForSelector('[data-screen="home"]');
      ok(await noHorizontalOverflow(p), `${vp.label} 首页出现横向滚动`);
      const homeFit = await p.evaluate(() => {
        const vw = window.innerWidth;
        const bad = [];
        for (const sel of ['.mode-card', '.daily-banner', '.quick-card', '.stats-strip', '.rank-card', '.btn--hero', '.home__top']) {
          document.querySelectorAll(sel).forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.left < -0.5 || r.right > vw + 0.5) bad.push(`${sel}:${Math.round(r.left)}-${Math.round(r.right)}`);
          });
        }
        return bad;
      });
      eq(homeFit, [], `${vp.label} 首页元素超出视口`);
      await p.screenshot({ path: shot(`layout-home-${vp.width}x${vp.height}.png`), fullPage: true });

      await p.click('[data-action="play"]');
      await p.waitForSelector('[data-screen="game"]');
      await waitPlaying(p);
      ok(await noHorizontalOverflow(p), `${vp.label} 游戏页出现横向滚动`);
      const geo = await p.evaluate(() => {
        const rect = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
        };
        return { vw: window.innerWidth, vh: window.innerHeight, hud: rect('.game__hud'), canvas: rect('.board-canvas'), wrap: rect('.board-wrap'), foot: rect('.game__foot'), screen: rect('.game') };
      });
      ok(geo.canvas && geo.canvas.width > 0, '画布不可见');
      ok(Math.abs(geo.canvas.width - geo.canvas.height) <= 1.5, `${vp.label} 画布非正方形: ${geo.canvas.width}×${geo.canvas.height}`);
      ok(geo.canvas.left >= -0.5 && geo.canvas.right <= geo.vw + 0.5, `${vp.label} 画布横向超出视口: ${JSON.stringify(geo.canvas)}`);
      ok(geo.canvas.top >= geo.hud.bottom - 0.5, `${vp.label} HUD 与棋盘重叠: hud.bottom=${geo.hud.bottom}, canvas.top=${geo.canvas.top}`);
      ok(geo.canvas.bottom <= geo.vh + 0.5, `${vp.label} 棋盘底部超出视口: ${geo.canvas.bottom} > ${geo.vh}`);
      ok(geo.foot.bottom <= geo.vh + 1, `${vp.label} 底部提示超出视口: ${geo.foot.bottom} > ${geo.vh}`);
      const minBoard = vp.height <= 400 ? 150 : 260;
      ok(geo.canvas.width >= minBoard, `${vp.label} 棋盘过小: ${geo.canvas.width}px < ${minBoard}px`);

      // 真实点击一次，确认不同视口均可操作
      const s = await getState(p);
      await tapIndex(p, s.target, vp.touch);
      await p.waitForTimeout(120);
      const after = await getState(p);
      eq(after.correct, 1, `${vp.label} 点击未生效`);
      await p.screenshot({ path: shot(`layout-game-${vp.width}x${vp.height}.png`) });
      eq(l, [], `${vp.label} 不应有控制台错误`);
      await c.close();
    });
  }

  /* =====================================================================
     汇总
     ===================================================================== */
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  console.log('\n================ E2E SUMMARY ================');
  console.log(`Chromium ${version} · ${BASE}`);
  console.log(`Scenarios: ${passed} passed, ${failed.length} failed, ${results.length} total`);
  if (failed.length) {
    console.log('\nFailed:');
    failed.forEach((f) => console.log(` - ${f.name}\n   ${f.error}`));
  }
  console.log('============================================');
  process.exit(failed.length ? 1 : 0);
}

main().catch(async (err) => {
  console.error('E2E fatal error:', err);
  try {
    if (browser) await browser.close();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
