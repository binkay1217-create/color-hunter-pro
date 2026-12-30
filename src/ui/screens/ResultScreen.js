import { icon } from '../icons.js';
import { esc } from '../dom.js';
import { delegate } from '../dom.js';
import { openModal } from '../components/Modal.js';
import { renderPoster } from '../../render/PosterRenderer.js';
import { formatNumber, formatScore, formatSeconds } from '../../utils/format.js';
import { formatDateCN } from '../../utils/date.js';

function formatClock(ms) {
  const total = Math.max(0, Math.round((Number(ms) || 0) / 100) / 10);
  if (total < 60) return `${total.toFixed(1)}s`;
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const REASON_SUBTITLE = {
  time: '倒计时结束，每一秒都算数',
  lives: '生命耗尽，调整节奏再来一局',
  cleared: '全部关卡通过，今天的手感很不错',
};

export class ResultScreen {
  constructor(app) {
    this.app = app;
    this._cleanup = null;
    this._timers = [];
    this._raf = null;
  }

  mount(root) {
    const result = this.app.lastResult;
    if (!result) {
      this.app.forceGo('#/home');
      return;
    }
    this.result = result;
    this.root = root;
    root.innerHTML = this.template();

    this._cleanup = delegate(root, 'click', '[data-action]', (event, target) => {
      this.app.playSound('click');
      const action = target.dataset.action;
      if (action === 'replay') this.app.forceGo(`#/game/${this.result.modeId}`);
      else if (action === 'home') {
        this.app.clearLastResult();
        this.app.forceGo('#/home');
      } else if (action === 'share') this._handleShare(target);
    });

    // 成就解锁提示（结算页展示 + Toast）
    const unlocked = result.progress?.unlocked;
    if (unlocked?.length) {
      this._timers.push(setTimeout(() => this.app.notifyUnlocked(unlocked), 380));
    }

    this._animateScore();
  }

  unmount() {
    this._cleanup?.();
    this._cleanup = null;
    this._timers.forEach(clearTimeout);
    this._timers = [];
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  _animateScore() {
    const el = this.root?.querySelector('[data-hud="result-score"]');
    const target = this.result.session.score;
    if (!el) return;
    if (!this.app.isMotionOn() || target <= 0) {
      el.textContent = formatScore(target);
      return;
    }
    const duration = 760;
    const start = performance.now();
    el.textContent = '0';
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - p) ** 3;
      el.textContent = formatScore(Math.round(target * eased));
      if (p < 1) this._raf = requestAnimationFrame(tick);
      else el.textContent = formatScore(target);
    };
    this._raf = requestAnimationFrame(tick);
  }

  template() {
    const { session, progress, mode, dateKey } = this.result;
    const rank = progress?.rankAfter ?? this.app.progress.getRank();
    const rankBefore = progress?.rankBefore ?? rank;
    const nr = progress?.newRecords || {};
    const unlocked = progress?.unlocked || [];

    const headline =
      session.reason === 'cleared'
        ? session.modeId === 'daily'
          ? '每日挑战通关'
          : '全部通关'
        : session.modeId === 'daily'
          ? '每日挑战结束'
          : '本局结算';
    const subtitle = REASON_SUBTITLE[session.reason] || '';

    const chips = [`<span class="chip chip--accent">${icon(mode.icon, { size: 13 })} ${esc(mode.name)}</span>`];
    if (session.modeId === 'daily' && dateKey) chips.push(`<span class="chip chip--purple">${esc(formatDateCN(dateKey))}</span>`);
    if (session.reason === 'cleared') chips.push(`<span class="chip chip--ok">${icon('check', { size: 13 })} 通关</span>`);

    const badges = [];
    if (nr.daily || (session.modeId === 'daily' && nr.score)) badges.push('今日最佳刷新');
    else if (session.modeId !== 'daily') {
      if (nr.score) badges.push('最高分刷新');
      if (nr.level) badges.push('最高关卡刷新');
      if (nr.combo) badges.push('最佳连击刷新');
    }
    if (progress?.rankUp) badges.push('段位晋升');
    const badgesHtml = badges
      .map((b) => `<span class="record-badge">${icon('sparkles', { size: 13 })} ${esc(b)}</span>`)
      .join('');

    const levelValue = mode.totalLevels
      ? `${session.levelsCleared}<small> / ${mode.totalLevels}</small>`
      : `${session.levelsCleared}`;
    const wrongNote = session.timeouts > 0 ? `另有 ${session.timeouts} 次超时未计入错误点击` : '';

    const rankHtml = progress
      ? `
        <section class="result__rank ${progress.rankUp ? 'is-up' : ''}" aria-label="段位变化">
          <span class="rank-emblem">${icon(progress.rankUp ? 'crown' : 'medal', { size: 19 })}</span>
          <div class="result__rank-main">
            <div class="result__rank-top">
              <strong>${progress.rankUp ? `段位晋升 · ${esc(rank.name)}` : esc(rank.name)}</strong>
              <span>${formatNumber(rank.points)} 分${progress.rankUp ? ` (+${formatNumber(progress.pointsGained)})` : ''}</span>
            </div>
            <div class="progress ${progress.rankUp ? 'progress--purple' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(rank.progress * 100)}">
              <i style="width:${(rank.progress * 100).toFixed(1)}%"></i>
            </div>
            <p class="result__rank-sub">${
              progress.rankUp
                ? `从「${esc(rankBefore.name)}」晋升至「${esc(rank.name)}」，段位分 +${formatNumber(progress.pointsGained)}`
                : rank.isMax
                  ? '已达最高段位 · PRO 王者'
                  : `距「${esc(rank.next.name)}」还差 ${formatNumber(rank.pointsToNext)} 分`
            }</p>
          </div>
        </section>`
      : '';

    const unlockedHtml = unlocked.length
      ? `
        <section class="result__unlocked" aria-label="新解锁成就">
          <h2 class="result__section-title">${icon('trophy', { size: 16 })} 新解锁成就 · ${unlocked.length}</h2>
          ${unlocked
            .map(
              (def) => `
            <div class="unlocked-item">
              <span class="unlocked-item__icon">${icon(def.icon, { size: 19 })}</span>
              <span class="unlocked-item__text"><strong>${esc(def.name)}</strong><small>${esc(def.desc)}</small></span>
            </div>`,
            )
            .join('')}
        </section>`
      : '';

    return `
      <div class="screen result" data-screen="result">
        <header class="screen__top">
          <button type="button" class="icon-btn icon-btn--ghost" data-action="home" aria-label="返回首页">${icon('back', { size: 22 })}</button>
          <div class="screen__title">成绩结算<small>RESULT</small></div>
        </header>

        <section class="result__hero">
          <div class="result__chips">${chips.join('')}</div>
          <h1 class="result__title">${esc(headline)}</h1>
          ${subtitle ? `<p class="result__subtitle">${esc(subtitle)}</p>` : ''}
        </section>

        <section class="result__score-card" aria-label="最终得分">
          <div class="result__score-label">最 终 得 分</div>
          <div class="result__score"><span data-hud="result-score">${formatScore(session.score)}</span><small>分</small></div>
          ${badgesHtml ? `<div class="result__records">${badgesHtml}</div>` : ''}
        </section>

        <section class="result__stats" aria-label="本局数据">
          <div class="result-stat"><span class="result-stat__value">${levelValue}</span><span class="result-stat__label">最高关卡</span></div>
          <div class="result-stat"><span class="result-stat__value">${formatNumber(session.correct)}</span><span class="result-stat__label">正确点击</span></div>
          <div class="result-stat"><span class="result-stat__value">${formatNumber(session.wrong)}</span><span class="result-stat__label">错误点击</span></div>
          <div class="result-stat"><span class="result-stat__value">${formatNumber(session.bestCombo)}</span><span class="result-stat__label">最佳连击</span></div>
          <div class="result-stat"><span class="result-stat__value">${session.correct > 0 ? formatSeconds(session.avgReactionMs) : '--'}</span><span class="result-stat__label">平均反应</span></div>
          <div class="result-stat"><span class="result-stat__value">${formatClock(session.elapsedMs)}</span><span class="result-stat__label">本局用时</span></div>
        </section>
        ${wrongNote ? `<p class="result__note">${esc(wrongNote)}</p>` : ''}
        ${progress ? '' : '<p class="result__note">本局成绩未能写入本地存档，请检查浏览器存储权限。</p>'}

        ${rankHtml}
        ${unlockedHtml}

        <div class="result__actions">
          <button type="button" class="btn btn--primary btn--lg btn--block" data-action="replay">${icon('refresh', { size: 19 })} 重新挑战</button>
          <div class="result__actions-row">
            <button type="button" class="btn btn--ghost" data-action="share">${icon('share', { size: 18 })} 分享海报</button>
            <button type="button" class="btn btn--ghost" data-action="home">${icon('home', { size: 18 })} 返回首页</button>
          </div>
        </div>
      </div>
    `;
  }

  async _handleShare(button) {
    if (this._sharing) return;
    this._sharing = true;
    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `${icon('sparkles', { size: 18 })} 生成海报中…`;

    try {
      const { session, progress, mode, modeId, dateKey } = this.result;
      const rank = progress?.rankAfter ?? this.app.progress.getRank();
      const canvas = renderPoster({ session, progress, mode, rank, dateKey });
      const fileName = `color-hunter-pro-${modeId}-${session.score}.png`;
      const meta = {
        filename: fileName,
        title: '找色差 PRO · 成绩海报',
        text: `我在「${mode.name}」拿下 ${formatScore(session.score)} 分，来挑战你的观察力！`,
      };
      const shareResult = await this.app.share.sharePoster(canvas, meta);
      const preview = canvas.toDataURL('image/png');

      let status;
      if (shareResult.method === 'system') {
        status = '<strong>已调起系统分享。</strong>如果没有保存成功，也可以点击下方“保存图片”或长按图片保存。';
      } else if (shareResult.method === 'cancelled') {
        status = '已取消系统分享。海报仍然有效，可点击“保存图片”或长按图片保存到相册。';
      } else if (shareResult.method === 'download') {
        status = '<strong>海报已生成并开始下载。</strong>如果没有自动保存，请点击“保存图片”或长按图片保存到相册。';
      } else {
        status = '当前环境不支持自动保存，请长按图片保存到相册，或截屏保留。';
      }

      const modalActions = [];
      if (shareResult.blob) {
        modalActions.push({
          label: '保存图片',
          variant: 'primary',
          icon: 'download',
          closeOnClick: false,
          onClick: () => {
            const ok = this.app.share.download(shareResult.blob, shareResult.fileName);
            if (ok) this.app.toast.success('已开始下载', '若未看到文件，请检查浏览器下载权限');
            else this.app.toast.warn('无法自动下载', '请长按图片保存到相册');
          },
        });
      }
      modalActions.push({ label: '完成', variant: 'ghost' });

      openModal({
        title: '成绩海报',
        subtitle: '1080 × 1440 PNG · 完全在本地生成',
        body: `<img class="modal__poster" src="${preview}" alt="找色差 PRO 成绩海报预览"><p class="modal__status">${status}</p>`,
        actions: modalActions,
        className: 'modal--poster',
      });
    } catch (err) {
      console.error('[ResultScreen] share failed', err);
      this.app.toast.error('海报生成失败', '请稍后重试');
    } finally {
      this._sharing = false;
      if (button && button.isConnected) {
        button.disabled = false;
        button.innerHTML = original;
      }
    }
  }
}
