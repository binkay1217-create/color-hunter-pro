import { icon } from '../icons.js';
import { esc, delegate } from '../dom.js';
import { getDateKey, formatDateCN, formatShortDate } from '../../utils/date.js';
import { formatScore, formatSeconds, formatNumber } from '../../utils/format.js';
import { openModal } from '../components/Modal.js';
import { DAILY_TOTAL_LEVELS } from '../../modes/daily.js';

const STATUS_LABEL = {
  none: '今日待挑战',
  played: '已完成 · 可再次挑战',
  cleared: '今日已通关',
};

export class DailyScreen {
  constructor(app) {
    this.app = app;
  }

  mount(root) {
    this.root = root;
    root.innerHTML = this.template();
    this._cleanup = delegate(root, 'click', '[data-action], [data-date]', (event, target) => {
      this.app.playSound('click');
      const action = target.dataset.action;
      if (action === 'back') {
        this.app.go('#/home');
      } else if (action === 'start') {
        this.app.go('#/game/daily');
      } else if (target.dataset.date) {
        this._showDetail(target.dataset.date);
      }
    });
  }

  unmount() {
    this._cleanup?.();
  }

  _historyKeys() {
    return Object.keys(this.app.storage.getData().daily)
      .filter((key) => /^\d{4}-\d{2}-\d{2}$/.test(key))
      .sort((a, b) => (a < b ? 1 : -1));
  }

  _showDetail(dateKey) {
    const entry = this.app.storage.getData().daily[dateKey];
    if (!entry) return;
    const cell = (label, value) => `<div class="daily-mini"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`;
    const body = `
      <div class="daily-hero__stats" style="margin-top:0">
        ${cell('最佳得分', formatScore(entry.bestScore))}
        ${cell('最高关卡', `${entry.bestLevel}/${DAILY_TOTAL_LEVELS}`)}
        ${cell('最佳连击', formatNumber(entry.bestCombo))}
        ${cell('正确点击', formatNumber(entry.correct))}
        ${cell('错误点击', formatNumber(entry.wrong))}
        ${cell('平均反应', formatSeconds(entry.bestAvgReactionMs))}
      </div>
      <p class="modal__text" style="margin-top:14px">状态：<strong>${entry.cleared ? '已通关' : '未通关'}</strong> · 共挑战 <strong>${entry.attempts}</strong> 次${
        entry.lastPlayedAt ? ` · 最近一次 ${esc(formatDateCN(getDateKey(new Date(entry.lastPlayedAt))))}` : ''
      }</p>
      <p class="modal__text">当天的题目序列由日期「${esc(dateKey)}」唯一决定，重复挑战不会改变题目。</p>
    `;
    openModal({
      title: `${formatDateCN(dateKey)} · 挑战详情`,
      subtitle: '每日挑战历史成绩',
      body,
      actions: [{ label: '关闭', variant: 'ghost' }],
    });
  }

  template() {
    const todayKey = getDateKey();
    const data = this.app.storage.getData();
    const today = data.daily[todayKey];
    const status = today ? (today.cleared ? 'cleared' : 'played') : 'none';
    const historyKeys = this._historyKeys().filter((k) => k !== todayKey);

    const historyHtml = historyKeys.length
      ? historyKeys
          .map((key) => {
            const d = data.daily[key];
            return `
              <button type="button" class="daily-row" data-date="${key}" aria-label="${esc(formatDateCN(key))} 成绩详情">
                <span class="daily-row__date"><strong>${esc(formatShortDate(key))}</strong><small>${key.slice(0, 4)} 年</small></span>
                <span class="daily-row__main">
                  <span class="daily-row__score">${formatScore(d.bestScore)}<small>分</small></span>
                  <span class="daily-row__meta">通过 ${d.bestLevel}/${DAILY_TOTAL_LEVELS} 关 · 连击 ${d.bestCombo} · 反应 ${formatSeconds(d.bestAvgReactionMs)}</span>
                </span>
                <span class="daily-row__tags">
                  <span class="chip ${d.cleared ? 'chip--ok' : 'chip--warn'}">${d.cleared ? '通关' : '未通关'}</span>
                  <span class="chip">${d.attempts} 次</span>
                </span>
              </button>`;
          })
          .join('')
      : `<div class="empty-state">${icon('calendar', { size: 30 })}<span>还没有历史战绩。完成今天的挑战后，记录会出现在这里。</span></div>`;

    const todayCells = today
      ? `
        <div class="daily-mini"><small>今日最佳</small><strong>${formatScore(today.bestScore)}</strong></div>
        <div class="daily-mini"><small>最高关卡</small><strong>${today.bestLevel}/${DAILY_TOTAL_LEVELS}</strong></div>
        <div class="daily-mini"><small>已挑战</small><strong>${today.attempts} 次</strong></div>`
      : `
        <div class="daily-mini"><small>题目数量</small><strong>${DAILY_TOTAL_LEVELS} 关</strong></div>
        <div class="daily-mini"><small>生命值</small><strong>3 条</strong></div>
        <div class="daily-mini"><small>最高网格</small><strong>10×10</strong></div>`;

    return `
      <div class="screen screen--scroll" data-screen="daily">
        <header class="screen__top">
          <button type="button" class="icon-btn icon-btn--ghost" data-action="back" aria-label="返回首页">${icon('back', { size: 22 })}</button>
          <div class="screen__title">每日挑战<small>DAILY CHALLENGE</small></div>
        </header>

        <section class="daily-hero" aria-label="今日挑战">
          <div class="daily-hero__top">
            <span class="daily-hero__date">${esc(todayKey)}</span>
            <span class="chip ${status === 'cleared' ? 'chip--ok' : status === 'played' ? 'chip--accent' : 'chip--purple'}">${
              status === 'cleared' ? icon('check', { size: 12 }) : icon('sparkles', { size: 12 })
            } ${STATUS_LABEL[status]}</span>
          </div>
          <h1 class="daily-hero__title">${esc(formatDateCN(todayKey))}</h1>
          <p class="daily-hero__desc">以日期为种子生成 ${DAILY_TOTAL_LEVELS} 关固定题目，同一天所有玩家面对完全相同的颜色与位置。3 条生命，全部通过即为通关。</p>
          <div class="daily-hero__stats">${todayCells}</div>
          <button type="button" class="btn btn--primary btn--lg btn--block" data-action="start">
            ${icon('play', { size: 18 })} ${today ? '再次挑战今日题目' : '开始今日挑战'}
          </button>
        </section>

        <section class="daily-section" aria-label="历史战绩">
          <div class="section__head">
            <h2>历史战绩</h2>
            <span>${historyKeys.length} DAYS</span>
          </div>
          <div class="daily-list">${historyHtml}</div>
        </section>

        <p class="daily-note">
          <strong>为什么大家题目一样？</strong><br>
          每日挑战的每一关都由「日期 + 关卡号」计算随机种子，颜色、网格与异色位置完全确定。日期按设备本地时间计算，跨过 00:00 后会更新为新的一天。所有成绩只保存在本机，不上传、不排名。
        </p>
      </div>
    `;
  }
}
