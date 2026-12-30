import { GameEngine } from '../../core/GameEngine.js';
import { MODE_IDS, PHASE } from '../../core/constants.js';
import { ScoreManager } from '../../core/ScoreManager.js';
import { getMode } from '../../modes/index.js';
import { canUse12ForViewport } from '../../modes/helpers.js';
import { buildDailyBaseSeed, buildRunSeed } from '../../core/seeds.js';
import { getDateKey } from '../../utils/date.js';
import { formatScore, formatTimeLeft } from '../../utils/format.js';
import { BoardRenderer } from '../../render/BoardRenderer.js';
import { icon } from '../icons.js';
import { esc, retrigger, setHidden } from '../dom.js';
import { openModal } from '../components/Modal.js';

const ACCENT_VARS = {
  blue: 'var(--c-blue)',
  cyan: 'var(--c-cyan)',
  amber: 'var(--c-amber)',
  magenta: 'var(--c-magenta)',
  violet: 'var(--c-violet)',
};

const HINTS = {
  [MODE_IDS.CLASSIC]: '点击颜色不同的那个方块',
  [MODE_IDS.TIME_ATTACK]: '点击颜色不同的方块 · 点错扣 4 秒',
  [MODE_IDS.SURVIVAL]: '点击颜色不同的方块 · 每 10 关回复 1 条生命',
  [MODE_IDS.EXTREME]: '读秒挑战 · 点错或超时都会失去 1 条生命',
  [MODE_IDS.DAILY]: '今日同题 · 点击颜色不同的方块',
};

const COUNTDOWN_INTERVAL = 420;
const RESUME_INTERVAL = 340;

/**
 * 游戏页：把 GameEngine（纯逻辑）与 BoardRenderer（纯渲染）粘合起来。
 * 输入只通过引擎的 selectCell 进入，所有视觉/音效/震动反馈都由引擎事件驱动。
 */
export class GameScreen {
  constructor(app, modeId) {
    this.app = app;
    this.modeId = modeId;
    this.destroyed = false;
    this.overHandled = false;
    this.countdownActive = false;
    this._seqTimers = [];
    this._seqCancel = null;
  }

  /* ----------------------------- 生命周期 ----------------------------- */

  mount(root) {
    this.root = root;
    this.mode = getMode(this.modeId);
    const viewport = this.app.platform.getViewport();
    this.canUse12 = canUse12ForViewport(viewport.width, viewport.height);
    this.dateKey = this.mode.id === MODE_IDS.DAILY ? getDateKey() : null;
    this.seed =
      this.mode.id === MODE_IDS.DAILY ? buildDailyBaseSeed(this.dateKey) : buildRunSeed(this.mode.id);

    this.engine = new GameEngine({
      mode: this.mode,
      seed: this.seed,
      dateKey: this.dateKey,
      context: { canUse12: this.canUse12 },
    });

    root.innerHTML = this.template();
    this._collectRefs();
    this._bindStaticUI();
    this._bindEngine();

    this.renderer = new BoardRenderer({
      canvas: this.refs.canvas,
      onTap: (index) => this._handleTap(index),
      motion: this.app.isMotionOn(),
    });

    this._updateHud(this.engine.getSnapshot());
    this._renderTimerIdle();
    this._startInitialCountdown();
  }

  unmount() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    this._cancelSequence();
    if (this._overDelay) clearTimeout(this._overDelay);
    this._overDelay = null;
    this._unsubs?.forEach((fn) => fn());
    this._unsubs = [];
    this._cleanups?.forEach((fn) => fn());
    this._cleanups = [];
    if (this.engine && this.engine.phase !== PHASE.OVER) this.engine.abort();
    this.renderer?.destroy();
    this.renderer = null;
  }

  /** App 路由守卫：游戏未结束时拦截离开并弹出确认 */
  beforeLeave() {
    if (this._allowLeave) return true;
    if (!this.engine || this.engine.phase === PHASE.OVER) return true;
    this._confirmQuit();
    return false;
  }

  /** App 可见性回调：切到后台时暂停计时 */
  onHide() {
    if (this.destroyed || !this.engine) return;
    if (this._countdownActive) {
      // 开场倒计时尚未结束：取消计时，回到前台后重新倒数
      this._cancelSequence();
      this._restartCountdownOnShow = true;
      return;
    }
    if (this.engine.phase === PHASE.PLAYING || this.engine.phase === PHASE.FEEDBACK || this.engine.phase === PHASE.TRANSITION) {
      if (!this.engine.paused) this.engine.pause(performance.now());
      if (this._resumeCounting) {
        this._cancelSequence();
        this._resumeCounting = false;
      }
      this._showPauseOverlay('paused');
    }
  }

  onShow() {
    if (this.destroyed || !this.engine) return;
    if (this._restartCountdownOnShow) {
      this._restartCountdownOnShow = false;
      this._startInitialCountdown();
      return;
    }
    if (this.engine.paused && !this._resumeCounting) {
      this._showPauseOverlay('paused');
    }
  }

  /* ----------------------------- 模板 ----------------------------- */

  template() {
    const mode = this.mode;
    const modeColor = ACCENT_VARS[mode.accent] || 'var(--accent-2)';
    const hasTimer = Boolean(mode.durationMs) || typeof mode.timeForLevel === 'function';
    const livesHtml = mode.lives
      ? Array.from({ length: mode.maxLives || mode.lives }, () => icon('heart', { size: 20, className: 'heart', strokeWidth: 1.6 })).join('')
      : `<span class="game__no-lives">${icon('bolt', { size: 14 })} 无生命限制</span>`;
    const totalText = mode.totalLevels ? `<span data-hud="levelTotal"> / ${mode.totalLevels}</span>` : '';

    return `
      <div class="screen game" data-screen="game" data-mode="${mode.id}">
        <header class="game__hud" style="--mode-color:${modeColor}">
          <div class="game__hud-row">
            <button type="button" class="icon-btn icon-btn--ghost game__back" data-action="quit" aria-label="退出本局">
              ${icon('back', { size: 22 })}
            </button>
            <div class="game__mode">${esc(mode.name)}<small>${esc(mode.nameEn)}</small></div>
            <div class="game__score"><small>得分</small><strong data-hud="score">0</strong></div>
          </div>
          <div class="game__hud-row game__hud-row--status">
            <div class="game__level"><small>关卡</small><strong data-hud="level">1</strong>${totalText}</div>
            <div class="game__lives" data-hud="lives" aria-label="剩余生命">${livesHtml}</div>
            <div class="game__combo" data-hud="combo" aria-live="polite">连击 <b>0</b></div>
          </div>
          <div class="game__timer" data-hud="timerWrap" ${hasTimer ? '' : 'hidden'}>
            <div class="game__timer-head">
              <span data-hud="timerLabel">${mode.durationMs ? '剩余时间' : '本关倒计时'}</span>
              <strong data-hud="timerText">${mode.durationMs ? formatTimeLeft(mode.durationMs) + 's' : '--'}</strong>
            </div>
            <div class="timer-bar" data-hud="timerBar"><i data-hud="timerFill" style="width:100%"></i></div>
          </div>
        </header>

        <main class="game__board-area">
          <div class="game__flash" data-hud="flash" role="status" aria-live="polite" hidden></div>
          <div class="board-wrap" data-hud="boardWrap">
            <canvas class="board-canvas" data-hud="canvas" role="img" aria-label="找色差棋盘"></canvas>
            <div class="board-overlay board-overlay--countdown" data-hud="countdown" hidden>
              <span class="countdown__eyebrow" data-hud="cdEyebrow">GET READY</span>
              <div class="countdown__num" data-hud="cdNum">3</div>
              <p class="countdown__hint" data-hud="cdHint">${esc(mode.shortDesc)}</p>
            </div>
            <div class="board-overlay board-overlay--pause" data-hud="pauseOverlay" hidden>
              <div class="pause-card">
                <span class="countdown__eyebrow" data-hud="pauseEyebrow">PAUSED</span>
                <div class="countdown__num" data-hud="pauseNum" hidden>3</div>
                <strong class="pause-card__title" data-hud="pauseTitle">已暂停</strong>
                <p class="pause-card__desc" data-hud="pauseDesc">页面切到后台，倒计时已冻结。点击下方按钮继续挑战。</p>
                <button type="button" class="btn btn--primary" data-action="resume" data-hud="resumeBtn">${icon('play', { size: 16 })} 继续挑战</button>
              </div>
            </div>
          </div>
        </main>

        <footer class="game__foot">
          <p class="game__hint" data-hud="hint">${esc(HINTS[mode.id] || '点击颜色不同的那个方块')}</p>
          <span class="game__foot-meta" data-hud="meta">${esc(mode.nameEn)}</span>
        </footer>
      </div>
    `;
  }

  _collectRefs() {
    const q = (name) => this.root.querySelector(`[data-hud="${name}"]`);
    this.refs = {
      hud: this.root.querySelector('.game__hud'),
      score: q('score'),
      level: q('level'),
      levelTotal: q('levelTotal'),
      lives: q('lives'),
      combo: q('combo'),
      timerWrap: q('timerWrap'),
      timerLabel: q('timerLabel'),
      timerText: q('timerText'),
      timerBar: q('timerBar'),
      timerFill: q('timerFill'),
      boardWrap: q('boardWrap'),
      canvas: q('canvas'),
      flash: q('flash'),
      countdown: q('countdown'),
      cdEyebrow: q('cdEyebrow'),
      cdNum: q('cdNum'),
      cdHint: q('cdHint'),
      pauseOverlay: q('pauseOverlay'),
      pauseEyebrow: q('pauseEyebrow'),
      pauseNum: q('pauseNum'),
      pauseTitle: q('pauseTitle'),
      pauseDesc: q('pauseDesc'),
      resumeBtn: q('resumeBtn'),
      hint: q('hint'),
      meta: q('meta'),
    };
  }

  _bindStaticUI() {
    const onQuit = (event) => {
      event.preventDefault();
      this.app.playSound('click');
      if (this.engine && this.engine.phase === PHASE.OVER) return;
      this._confirmQuit();
    };
    const onResume = (event) => {
      event.preventDefault();
      this._beginResumeCountdown();
    };
    const quitBtn = this.root.querySelector('[data-action="quit"]');
    const resumeBtn = this.refs.resumeBtn;
    quitBtn?.addEventListener('click', onQuit);
    resumeBtn?.addEventListener('click', onResume);
    this._cleanups = [
      () => quitBtn?.removeEventListener('click', onQuit),
      () => resumeBtn?.removeEventListener('click', onResume),
    ];
  }

  _bindEngine() {
    const engine = this.engine;
    this._unsubs = [
      engine.on('start', ({ board }) => {
        this._now = performance.now();
        this.renderer.setBoard(board, { animate: true, now: this._now });
        this._updateHud(engine.getSnapshot(this._now));
        this._updateFootMeta(board);
        this._startLoop();
      }),
      engine.on('level', ({ level, board, regenerated }) => {
        const now = performance.now();
        this.renderer.setBoard(board, { animate: true, now });
        this._updateHud(engine.getSnapshot(now));
        this._updateFootMeta(board);
        if (regenerated) this._showFlash(`第 ${level} 关 · 已更换新题`, 'warn', 1100);
        else if (level > 1) this._showFlash(`第 ${level} 关 · ${board.gridSize}×${board.gridSize}`, 'ok', 900);
      }),
      engine.on('correct', (payload) => {
        const now = performance.now();
        this.renderer.flashCorrect(payload.index, payload.gained, payload.combo, now);
        this.app.playSound('correct', { combo: payload.combo });
        this.app.haptic(payload.combo >= 5 ? 'success' : 'light');
        this._updateHud(engine.getSnapshot(now));
        retrigger(this.refs.score, 'is-bumped');
        if (payload.combo >= 2) retrigger(this.refs.combo, 'is-bumped');
        if (this.app.isMotionOn()) retrigger(this.refs.boardWrap, 'is-correct-flash');
        if (payload.combo > 0 && payload.combo % 5 === 0) {
          this._showFlash(`${payload.combo} 连击！倍率 ×${ScoreManager.comboMultiplier(payload.combo).toFixed(1)}`, 'combo', 1000);
        } else if (this.mode.totalLevels && payload.level >= this.mode.totalLevels) {
          this._showFlash('全部通关！', 'ok', 1100);
        }
      }),
      engine.on('lifeGained', ({ level, lives }) => {
        this._updateHud(engine.getSnapshot());
        this._showFlash(`通过第 ${level} 关 · 生命 +1（${lives}/${engine.maxLives}）`, 'ok', 1200);
      }),
      engine.on('wrong', (payload) => {
        const now = performance.now();
        this.renderer.flashWrong(payload.index, payload.targetIndex, now);
        this.app.playSound('wrong');
        this.app.haptic('heavy');
        this._updateHud(engine.getSnapshot(now));
        retrigger(this.refs.combo, 'is-broken');
        if (this.app.isMotionOn()) retrigger(this.refs.boardWrap, 'is-wrong-flash');
        let msg = '点错了';
        if (payload.timePenaltyMs > 0) {
          msg = `点错了 · 时间 -${(payload.timePenaltyMs / 1000).toFixed(0)} 秒`;
          retrigger(this.refs.timerText, 'is-penalty');
        } else if (payload.livesLost > 0) {
          msg = payload.lives > 0 ? `点错了 · 生命 -1（剩余 ${payload.lives}）` : '点错了 · 生命耗尽';
        }
        this._showFlash(msg, payload.lives === 0 && payload.livesLost > 0 ? 'danger' : 'danger', 1100);
      }),
      engine.on('timeout', (payload) => {
        const now = performance.now();
        this.renderer.flashTimeout(payload.targetIndex, now);
        this.app.playSound('timeout');
        this.app.haptic('heavy');
        this._updateHud(engine.getSnapshot(now));
        retrigger(this.refs.combo, 'is-broken');
        if (this.app.isMotionOn()) retrigger(this.refs.boardWrap, 'is-wrong-flash');
        this._showFlash(payload.lives > 0 ? '超时 · 生命 -1，本关将更换新题' : '超时 · 生命耗尽', 'warn', 1300);
      }),
      engine.on('over', (session) => this._handleOver(session)),
    ];
  }

  /* ----------------------------- 倒计时 / 暂停 ----------------------------- */

  _runSequence(steps, interval, finalHold, onDone) {
    this._cancelSequence();
    let index = 0;
    const timers = [];
    const show = () => {
      if (this.destroyed) return;
      const step = steps[index];
      const el = step.numEl || this.refs.cdNum;
      el.textContent = step.text;
      el.classList.remove('is-pop');
      void el.offsetWidth;
      el.classList.add('is-pop');
      el.classList.toggle('is-go', Boolean(step.go));
      step.onShow?.();
      index += 1;
      if (index < steps.length) {
        timers.push(setTimeout(show, interval));
      } else {
        timers.push(
          setTimeout(() => {
            this._seqTimers = [];
            this._seqCancel = null;
            if (!this.destroyed) onDone();
          }, finalHold),
        );
      }
    };
    this._seqCancel = () => {
      timers.forEach((t) => clearTimeout(t));
      timers.length = 0;
    };
    this._seqTimers = timers;
    show();
  }

  _cancelSequence() {
    if (this._seqCancel) this._seqCancel();
    this._seqCancel = null;
    this._seqTimers = [];
  }

  _startInitialCountdown() {
    const mode = this.mode;
    this.countdownActive = true;
    this.refs.countdown.hidden = false;
    this.refs.pauseOverlay.hidden = true;
    this._updateHud(this.engine.getSnapshot());
    const setEyebrow = () => {
      const total = mode.totalLevels ? ` / ${mode.totalLevels}` : '';
      this.refs.cdEyebrow.textContent = `LEVEL 1${total} · ${mode.nameEn}`;
    };
    setEyebrow();
    const steps = [
      { text: '3', onShow: setEyebrow },
      { text: '2' },
      { text: '1' },
      { text: 'GO', go: true },
    ];
    this._runSequence(steps, COUNTDOWN_INTERVAL, 300, () => {
      if (this.destroyed) return;
      this.countdownActive = false;
      this.refs.countdown.hidden = true;
      this.engine.start(performance.now());
      this.app.playSound('start');
    });
  }

  _showPauseOverlay(kind) {
    const r = this.refs;
    r.pauseOverlay.hidden = false;
    if (kind === 'paused') {
      r.pauseEyebrow.textContent = 'PAUSED';
      r.pauseNum.hidden = true;
      r.pauseTitle.hidden = false;
      r.pauseDesc.hidden = false;
      r.resumeBtn.hidden = false;
    } else {
      r.pauseEyebrow.textContent = 'READY';
      r.pauseNum.hidden = false;
      r.pauseTitle.hidden = true;
      r.pauseDesc.hidden = true;
      r.resumeBtn.hidden = true;
    }
  }

  _beginResumeCountdown() {
    if (!this.engine || !this.engine.paused || this._resumeCounting) return;
    this.app.playSound('click');
    this._resumeCounting = true;
    this._showPauseOverlay('counting');
    const steps = [{ text: '3' }, { text: '2' }, { text: '1' }];
    this._runSequence(steps, RESUME_INTERVAL, 150, () => {
      this._resumeCounting = false;
      if (this.destroyed || !this.engine) return;
      const now = performance.now();
      this.engine.resume(now);
      this.refs.pauseOverlay.hidden = true;
      if (this.engine.board) this.renderer.setBoard(this.engine.board, { animate: true, now });
      this._updateHud(this.engine.getSnapshot(now));
      this._lastHudAt = 0;
      this.app.playSound('start');
    });
  }

  _confirmQuit() {
    if (this._quitModalOpen) return;
    this._quitModalOpen = true;
    openModal({
      title: '退出本局？',
      body: '<p class="modal__text">当前关卡进度和本局得分<strong>不会保存</strong>。确定要退出吗？</p>',
      dismissible: true,
      onClose: () => {
        this._quitModalOpen = false;
      },
      actions: [
        { label: '继续游戏', variant: 'ghost', icon: 'play' },
        {
          label: '退出本局',
          variant: 'danger',
          icon: 'close',
          onClick: () => this._quit(),
        },
      ],
    });
  }

  _quit() {
    this._allowLeave = true;
    if (this.engine && this.engine.phase !== PHASE.OVER) this.engine.abort();
    this.app.forceGo('#/home');
  }

  /* ----------------------------- 游戏循环 ----------------------------- */

  _startLoop() {
    if (this._raf || this.destroyed) return;
    this._lastHudAt = 0;
    const loop = (now) => {
      if (this.destroyed) return;
      this._raf = requestAnimationFrame(loop);
      this.engine.tick(now);
      if (this.destroyed) return;
      this.renderer.update(now);
      if (now - this._lastHudAt >= 70) {
        this._lastHudAt = now;
        this._updateTimerHud(now);
      }
    };
    this._raf = requestAnimationFrame(loop);
  }

  _handleTap(index) {
    if (this.destroyed || !this.engine || this.countdownActive || this._resumeCounting) return;
    const now = performance.now();
    this.engine.selectCell(index, now);
  }

  /* ----------------------------- HUD ----------------------------- */

  _updateHud(snap) {
    if (!snap || !this.refs) return;
    const r = this.refs;
    r.score.textContent = formatScore(snap.score);
    r.level.textContent = String(Math.min(snap.level, snap.totalLevels || snap.level));
    if (r.levelTotal) r.levelTotal.textContent = ` / ${snap.totalLevels}`;

    // 生命
    if (snap.hasLives) {
      const max = Math.max(1, snap.maxLives);
      let html = '';
      for (let i = 0; i < max; i++) {
        html += icon('heart', {
          size: 20,
          className: `heart${i < snap.lives ? '' : ' is-empty'}`,
          strokeWidth: 1.6,
        });
      }
      if (r.lives.innerHTML !== html) r.lives.innerHTML = html;
      r.lives.setAttribute('aria-label', `剩余生命 ${snap.lives} / ${max}`);
    }

    // 连击
    const comboText = snap.combo >= 2 ? `${snap.combo} 连击 ×${ScoreManager.comboMultiplier(snap.combo).toFixed(1)}` : `连击 ${snap.combo}`;
    if (r.combo.dataset.value !== String(snap.combo)) {
      r.combo.dataset.value = String(snap.combo);
      r.combo.innerHTML = snap.combo >= 2 ? `连击 <b>${snap.combo}</b> ×${ScoreManager.comboMultiplier(snap.combo).toFixed(1)}` : `连击 <b>${snap.combo}</b>`;
    }
    r.combo.classList.toggle('is-active', snap.combo >= 2 && snap.combo < 5);
    r.combo.classList.toggle('is-hot', snap.combo >= 5);
    r.combo.setAttribute('aria-label', comboText);
  }

  _updateFootMeta(board) {
    if (!board || !this.refs) return;
    this.refs.meta.textContent = `GRID ${board.gridSize}×${board.gridSize} · ${this.mode.nameEn}`;
    this.refs.canvas.setAttribute(
      'aria-label',
      `第 ${Math.min(this.engine.level, this.mode.totalLevels || this.engine.level)} 关，${board.gridSize} 乘 ${board.gridSize} 网格，请找出颜色不同的方块`,
    );
  }

  _renderTimerIdle() {
    const mode = this.mode;
    if (!this.refs) return;
    if (mode.durationMs) {
      this.refs.timerText.textContent = `${formatTimeLeft(mode.durationMs)}s`;
      this.refs.timerFill.style.width = '100%';
    } else if (typeof mode.timeForLevel === 'function') {
      this.refs.timerText.textContent = `${formatTimeLeft(mode.timeForLevel(1) * 1000)}s`;
      this.refs.timerFill.style.width = '100%';
    }
  }

  _updateTimerHud(now) {
    const engine = this.engine;
    if (!engine || !this.refs) return;
    if (!engine.hasOverallTimer && !engine.hasLevelTimer) return;
    if (engine.phase === PHASE.IDLE || engine.phase === PHASE.OVER) return;

    const timeLeft = engine.getTimeLeftMs(now);
    if (timeLeft === null) return;
    const total = engine.hasOverallTimer ? this.mode.durationMs : engine.levelTimeLimitMs || 1;
    const ratio = Math.max(0, Math.min(1, timeLeft / total));
    this.refs.timerText.textContent = `${formatTimeLeft(timeLeft)}s`;
    this.refs.timerFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    this.refs.timerBar.classList.toggle('is-danger', ratio <= 0.18);
    this.refs.timerBar.classList.toggle('is-warning', ratio > 0.18 && ratio <= 0.38);
    this.refs.timerText.classList.toggle('is-warning', ratio <= 0.38 && ratio > 0.18);
  }

  _showFlash(text, variant = 'ok', duration = 1000) {
    const el = this.refs?.flash;
    if (!el) return;
    el.className = `game__flash game__flash--${variant}`;
    el.textContent = text;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    if (this._flashTimer) clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => {
      if (this.refs?.flash) this.refs.flash.hidden = true;
    }, duration);
  }

  /* ----------------------------- 结算 ----------------------------- */

  _handleOver(session) {
    if (this.overHandled) return;
    this.overHandled = true;
    this._cancelSequence();
    this.countdownActive = false;
    this.refs.countdown.hidden = true;
    this.refs.pauseOverlay.hidden = true;

    const cleared = session.reason === 'cleared';
    this.app.playSound(cleared ? 'achievement' : 'over');
    this._showFlash(
      cleared ? '全部通关！' : session.reason === 'time' ? '时间到！' : '生命耗尽',
      cleared ? 'ok' : 'danger',
      1000,
    );

    let progress = null;
    try {
      progress = this.app.progress.recordGame(session);
    } catch (err) {
      console.error('[GameScreen] recordGame failed', err);
      this.app.toast.error('成绩保存失败', '本局数据未能写入本地存档');
    }

    this.app.setLastResult({
      session,
      progress,
      mode: this.mode,
      modeId: this.mode.id,
      dateKey: this.dateKey,
      at: Date.now(),
    });
    this.app.haptic('heavy');

    // 留出短暂反馈时间，再进入结算页
    this._overDelay = setTimeout(() => {
      if (this.destroyed) return;
      this._allowLeave = true;
      this.app.forceGo('#/result');
    }, 560);
  }
}
