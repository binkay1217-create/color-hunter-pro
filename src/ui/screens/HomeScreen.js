import { icon, logoMark } from '../icons.js';
import { esc } from '../dom.js';
import { delegate } from '../dom.js';
import { PLAYABLE_MODES } from '../../modes/index.js';
import { APP_VERSION } from '../../core/constants.js';
import { getDateKey, formatShortDate } from '../../utils/date.js';
import { formatNumber, formatScore } from '../../utils/format.js';

function modeBestLabel(app, mode) {
  const record = app.progress.getModeRecord(mode.id);
  if (!record || !record.games) return '尚未挑战';
  if (mode.id === 'timeAttack') return record.bestScore > 0 ? `最高 ${formatScore(record.bestScore)} 分` : '尚未得分';
  return record.bestLevel > 0 ? `最高 第 ${record.bestLevel} 关` : '尚未过关';
}

export class HomeScreen {
  constructor(app) {
    this.app = app;
  }

  mount(root) {
    this.root = root;
    root.innerHTML = this.template();
    this._cleanup = delegate(root, 'click', '[data-action], [data-mode]', (event, target) => {
      const modeId = target.dataset.mode;
      const action = target.dataset.action;
      this.app.playSound('click');
      if (modeId) {
        this.app.go(`#/game/${modeId}`);
        return;
      }
      switch (action) {
        case 'play':
          this.app.go('#/game/classic');
          break;
        case 'daily':
          this.app.go('#/daily');
          break;
        case 'achievements':
          this.app.go('#/achievements');
          break;
        case 'settings':
          this.app.go('#/settings');
          break;
        default:
          break;
      }
    });
  }

  unmount() {
    this._cleanup?.();
  }

  template() {
    const app = this.app;
    const s = app.progress.getHomeSummary();
    const rank = s.rank;
    const todayKey = getDateKey();
    const today = app.storage.getData().daily[todayKey];
    const dailySideTop = today ? (today.cleared ? '今日已通关' : '今日最佳') : '今日待挑战';
    const dailySideValue = today ? formatScore(today.bestScore) : '--';

    const modeCards = PLAYABLE_MODES.map(
      (mode) => `
        <button type="button" class="mode-card mode-card--${mode.accent}" data-mode="${mode.id}" aria-label="${esc(mode.name)}：${esc(mode.shortDesc)}">
          <span class="mode-card__icon">${icon(mode.icon, { size: 19 })}</span>
          <span class="mode-card__name">${esc(mode.name)}</span>
          <span class="mode-card__en">${esc(mode.nameEn)}</span>
          <span class="mode-card__desc">${esc(mode.shortDesc)}</span>
          <span class="mode-card__best"><span>历史最佳</span><b>${esc(modeBestLabel(app, mode))}</b></span>
        </button>`,
    ).join('');

    const rankFoot =
      rank.isMax
        ? '已达最高段位 · 继续刷新纪录'
        : `距 ${esc(rank.next.name)} 还差 ${formatNumber(rank.pointsToNext)} 分`;

    return `
      <div class="screen home" data-screen="home">
        <header class="home__top">
          <div class="brand-mini">
            ${logoMark(30)}
            <span class="brand-mini__text">COLOR HUNTER <b>PRO</b></span>
          </div>
          <div class="home__top-actions">
            <button type="button" class="rank-chip" data-action="achievements" aria-label="当前段位 ${esc(rank.name)}，点击查看成就">
              <span class="rank-chip__dot"></span><span>${esc(rank.name)}</span>
            </button>
            <button type="button" class="icon-btn icon-btn--ghost" data-action="settings" aria-label="设置">
              ${icon('settings', { size: 21 })}
            </button>
          </div>
        </header>

        <section class="hero" aria-label="找色差 PRO">
          <div class="hero__logo">${logoMark(92)}</div>
          <p class="hero__eyebrow">COLOR HUNTER PRO</p>
          <h1 class="hero__title">找色差<span class="hero__title-pro">PRO</span></h1>
          <p class="hero__tagline">在相近的色彩中，锁定唯一的不同</p>
        </section>

        <section class="stats-strip" aria-label="历史最佳">
          <div class="stat-card">
            <span class="stat-card__label">最高关卡</span>
            <strong class="stat-card__value">${formatNumber(s.bestLevel)}</strong>
            <span class="stat-card__unit">LEVEL</span>
          </div>
          <div class="stat-card">
            <span class="stat-card__label">最高分数</span>
            <strong class="stat-card__value">${formatScore(s.bestScore)}</strong>
            <span class="stat-card__unit">SCORE</span>
          </div>
          <div class="stat-card">
            <span class="stat-card__label">最佳连击</span>
            <strong class="stat-card__value">${formatNumber(s.bestCombo)}</strong>
            <span class="stat-card__unit">COMBO</span>
          </div>
        </section>

        <button type="button" class="btn btn--primary btn--hero" data-action="play" aria-label="开始游戏，进入经典模式">
          <span class="btn__play">${icon('play', { size: 18 })}</span>
          <span class="btn__label"><span>开始游戏</span><small>经典模式 · 3 条生命</small></span>
          ${icon('chevronRight', { size: 20, className: 'btn__arrow' })}
        </button>

        <section class="section" aria-label="游戏模式">
          <div class="section__head">
            <h2>游戏模式</h2>
            <span>4 MODES</span>
          </div>
          <div class="mode-grid">${modeCards}</div>
        </section>

        <button type="button" class="daily-banner" data-action="daily" aria-label="每日挑战，${esc(dailySideTop)} ${dailySideValue}">
          <span class="daily-banner__icon">${icon('calendar', { size: 22 })}</span>
          <span class="daily-banner__main">
            <span class="daily-banner__title">每日挑战 <span class="chip chip--purple">${formatShortDate(todayKey)}</span></span>
            <span class="daily-banner__desc">12 关固定题目 · 同一天所有玩家同题竞技</span>
          </span>
          <span class="daily-banner__side">
            <small>${esc(dailySideTop)}</small>
            <b>${esc(dailySideValue)}</b>
          </span>
        </button>

        <section class="quick-grid" aria-label="更多">
          <button type="button" class="quick-card" data-action="achievements">
            <span class="quick-card__icon">${icon('trophy', { size: 18 })}</span>
            <span class="quick-card__text"><strong>成就</strong><small>已解锁 ${s.achievementsUnlocked} / ${s.achievementsTotal}</small></span>
            ${icon('chevronRight', { size: 16 })}
          </button>
          <button type="button" class="quick-card" data-action="settings">
            <span class="quick-card__icon">${icon('settings', { size: 18 })}</span>
            <span class="quick-card__text"><strong>设置</strong><small>音效 · 主题</small></span>
            ${icon('chevronRight', { size: 16 })}
          </button>
        </section>

        <section class="rank-card" aria-label="段位进度">
          <div class="rank-card__head">
            <span class="rank-emblem">${icon('crown', { size: 19 })}</span>
            <span class="rank-card__info"><small>当前段位</small><strong>${esc(rank.name)}</strong></span>
            <span class="rank-card__points">${formatNumber(rank.points)} 分</span>
          </div>
          <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(rank.progress * 100)}" aria-label="段位进度">
            <i style="width:${(rank.progress * 100).toFixed(1)}%"></i>
          </div>
          <div class="rank-card__foot">
            <span>${rankFoot}</span>
            <span>${s.achievementsUnlocked}/${s.achievementsTotal} 成就</span>
          </div>
        </section>

        <footer class="home__foot">v${APP_VERSION} · 全部成绩仅保存在本机 · 不上传任何数据</footer>
      </div>
    `;
  }
}
