import { icon } from '../icons.js';
import { esc, delegate } from '../dom.js';
import { formatNumber, formatDateTime } from '../../utils/format.js';
import { TIER_LABELS } from '../../achievements/definitions.js';

const FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'unlocked', label: '已解锁' },
  { id: 'locked', label: '未解锁' },
];

export class AchievementsScreen {
  constructor(app) {
    this.app = app;
    this.filter = 'all';
  }

  mount(root) {
    this.root = root;
    root.innerHTML = this.template();
    this._cleanup = delegate(root, 'click', '[data-action], [data-filter]', (event, target) => {
      this.app.playSound('click');
      if (target.dataset.filter) {
        this.filter = target.dataset.filter;
        this._refreshList();
        return;
      }
      if (target.dataset.action === 'back') this.app.go('#/home');
    });
  }

  unmount() {
    this._cleanup?.();
  }

  _refreshList() {
    const list = this.root.querySelector('[data-hud="ach-list"]');
    const states = this.app.progress.getAchievementStates();
    const count = this.root.querySelector('[data-hud="ach-count"]');
    if (list) list.innerHTML = this._listHtml();
    if (count) count.textContent = `${states.filter((s) => s.unlocked).length} / ${states.length} 已解锁`;
    this.root.querySelectorAll('[data-filter]').forEach((btn) => {
      const active = btn.dataset.filter === this.filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  _filtered() {
    const states = this.app.progress.getAchievementStates();
    if (this.filter === 'unlocked') return states.filter((s) => s.unlocked);
    if (this.filter === 'locked') return states.filter((s) => !s.unlocked);
    return states;
  }

  _formatRatio(state) {
    const { current, target } = state;
    if (target >= 1000) return `${formatNumber(current)} / ${formatNumber(target)}`;
    return `${current} / ${target}`;
  }

  _listHtml() {
    const items = this._filtered();
    if (!items.length) {
      return `<div class="empty-state">${icon('trophy', { size: 30 })}<span>这个分类下还没有成就，去挑战一局吧。</span></div>`;
    }
    return items
      .map((s) => {
        const ratio = s.unlocked ? 1 : s.ratio;
        return `
          <article class="ach-card ach-card--${s.tier} ${s.unlocked ? 'is-unlocked' : ''}" aria-label="${esc(s.name)}，${s.unlocked ? '已解锁' : '未解锁'}">
            <span class="ach-card__icon">${icon(s.icon, { size: 20 })}</span>
            <div class="ach-card__main">
              <div class="ach-card__head">
                <span class="ach-card__name">${esc(s.name)}</span>
                <span class="ach-card__tier">${esc(TIER_LABELS[s.tier] || s.tier)}</span>
                <span class="ach-card__state">${
                  s.unlocked
                    ? `${icon('check', { size: 12 })} ${esc(formatDateTime(s.unlockedAt) || '已解锁')}`
                    : `${icon('lock', { size: 12 })} 未解锁`
                }</span>
              </div>
              <p class="ach-card__desc">${esc(s.desc)}</p>
              <div class="ach-card__progress">
                <div class="progress"><i style="width:${(ratio * 100).toFixed(1)}%"></i></div>
                <span class="ach-card__ratio">${s.unlocked ? '已达成' : this._formatRatio(s)}</span>
              </div>
            </div>
          </article>`;
      })
      .join('');
  }

  template() {
    const progress = this.app.progress;
    const states = progress.getAchievementStates();
    const unlockedCount = states.filter((s) => s.unlocked).length;
    const rank = progress.getRank();

    return `
      <div class="screen screen--scroll" data-screen="achievements">
        <header class="screen__top">
          <button type="button" class="icon-btn icon-btn--ghost" data-action="back" aria-label="返回首页">${icon('back', { size: 22 })}</button>
          <div class="screen__title">成就殿堂<small>ACHIEVEMENTS</small></div>
        </header>

        <section class="ach-summary" aria-label="段位与成就概览">
          <span class="rank-emblem ach-summary__emblem">${icon('crown', { size: 22 })}</span>
          <div class="ach-summary__main">
            <div class="ach-summary__rank"><strong>${esc(rank.name)}</strong><span>${esc(rank.nameEn)}</span></div>
            <p class="ach-summary__desc">${esc(rank.desc)}</p>
            <div class="progress progress--purple" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(rank.progress * 100)}"><i style="width:${(rank.progress * 100).toFixed(1)}%"></i></div>
            <div class="ach-summary__foot">
              <span>${rank.isMax ? '已达最高段位' : `距「${esc(rank.next.name)}」还差 ${formatNumber(rank.pointsToNext)} 分`}</span>
              <span>${formatNumber(rank.points)} 分</span>
            </div>
          </div>
        </section>

        <div class="ach-toolbar">
          <div class="ach-filters" role="group" aria-label="筛选成就">
            ${FILTERS.map(
              (f) => `<button type="button" class="ach-filter ${f.id === this.filter ? 'is-active' : ''}" data-filter="${f.id}" aria-pressed="${f.id === this.filter}">${f.label}</button>`,
            ).join('')}
          </div>
          <span class="ach-count" data-hud="ach-count">${unlockedCount} / ${states.length} 已解锁</span>
        </div>

        <section class="ach-list" data-hud="ach-list" aria-live="polite">${this._listHtml()}</section>

        <p class="home__foot">全部成就均依据真实游戏数据解锁，解锁后永久保留</p>
      </div>
    `;
  }
}
