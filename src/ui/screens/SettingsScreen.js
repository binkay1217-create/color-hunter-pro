import { icon } from '../icons.js';
import { esc, delegate } from '../dom.js';
import { openModal, confirmModal } from '../components/Modal.js';
import { ALL_MODES } from '../../modes/index.js';
import { THEMES } from '../../storage/defaults.js';
import { APP_VERSION, APP_NAME } from '../../core/constants.js';

export class SettingsScreen {
  constructor(app) {
    this.app = app;
  }

  mount(root) {
    this.root = root;
    root.innerHTML = this.template();
    this._cleanup = delegate(root, 'click', '[data-action], [data-toggle], [data-theme-option]', (event, target) => {
      const action = target.dataset.action;
      const toggleKey = target.dataset.toggle;
      const themeId = target.dataset.themeOption;

      if (toggleKey) {
        const current = Boolean(this.app.storage.getSettings()[toggleKey]);
        const next = !current;
        const ok = this.app.setSetting(toggleKey, next);
        if (!ok) {
          this.app.toast.error('设置保存失败', '当前环境无法写入本地存储');
        }
        target.setAttribute('aria-checked', String(next));
        if (toggleKey !== 'sound') this.app.playSound('click');
        if (toggleKey === 'vibrate' && next) this.app.haptic('light');
        return;
      }

      if (themeId) {
        this.app.setSetting('theme', themeId);
        this.app.playSound('click');
        root.querySelectorAll('[data-theme-option]').forEach((btn) => {
          const active = btn.dataset.themeOption === themeId;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', String(active));
        });
        return;
      }

      this.app.playSound('click');
      if (action === 'back') {
        this.app.go('#/home');
      } else if (action === 'rules') {
        this._showRules();
      } else if (action === 'about') {
        this._showAbout();
      } else if (action === 'clear-data') {
        this._confirmClear();
      }
    });
  }

  unmount() {
    this._cleanup?.();
  }

  _switchRow({ key, iconName, title, desc, tone = '' }) {
    const on = Boolean(this.app.storage.getSettings()[key]);
    return `
      <div class="setting-row">
        <span class="setting-row__icon ${tone ? `setting-row__icon--${tone}` : ''}">${icon(iconName, { size: 18 })}</span>
        <span class="setting-row__text"><strong>${esc(title)}</strong><small>${esc(desc)}</small></span>
        <button type="button" class="switch" role="switch" aria-checked="${on}" aria-label="${esc(title)}" data-toggle="${key}"></button>
      </div>`;
  }

  _showRules() {
    const blocks = ALL_MODES.map(
      (mode) => `
        <div class="rules-block">
          <h3>${icon(mode.icon, { size: 16 })} ${esc(mode.name)} <span class="chip chip--accent">${esc(mode.nameEn)}</span></h3>
          <ul class="rules-list">${mode.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        </div>`,
    ).join('');
    openModal({
      title: '游戏规则说明',
      subtitle: '四种常驻模式 + 每日挑战',
      body: `
        <div class="rules-block" style="margin-bottom:14px">
          <h3>${icon('target', { size: 16 })} 通用规则</h3>
          <ul class="rules-list">
            <li>每道题的所有方块形状、大小完全相同，只有填充颜色不一样，其中恰好有一个方块颜色不同。</li>
            <li>点击那个不同的方块即可过关；连续答对会累积连击，连击越高得分倍数越高（最高 2.5 倍）。</li>
            <li>平均反应时间只统计答对时从题目出现到点击的用时；用时越短，速度加成越高。</li>
            <li>页面切到后台时，所有计时自动冻结，回到游戏后需要点击“继续挑战”并重新倒数。</li>
          </ul>
        </div>
        ${blocks}
        <p class="modal__text" style="margin-top:16px;color:var(--text-2)">温馨提示：本游戏是休闲观察力挑战，不用于医疗诊断，不能检测或判断色盲、色弱及任何眼科疾病。请在光线充足的环境下适度游戏。</p>
      `,
      actions: [{ label: '我知道了', variant: 'primary' }],
      className: 'modal--rules',
    });
  }

  _showAbout() {
    const describe = this.app.platform.describe();
    const caps = describe.capabilities || {};
    const capName = {
      systemShare: '系统分享',
      fileShare: '文件分享',
      vibration: '震动',
      audio: '音频合成',
      douyinBridge: '抖音 JS Bridge',
    };
    const capsHtml = Object.keys(capName)
      .map(
        (key) =>
          `<span class="chip ${caps[key] ? 'chip--ok' : ''}">${caps[key] ? icon('check', { size: 12 }) : icon('close', { size: 12 })} ${capName[key]}</span>`,
      )
      .join('');

    openModal({
      title: `关于 ${APP_NAME}`,
      subtitle: `版本 v${APP_VERSION} · Color Hunter PRO`,
      body: `
        <p class="modal__text">一款暗黑科技风的观察力挑战小游戏：在几乎相同的色块中，找到唯一不同的那一个。所有画面、音效与成绩海报均在本地实时生成。</p>
        <p class="modal__text"><strong>数据与隐私</strong><br>不需要登录，不采集个人信息，不包含第三方统计或广告 SDK，成绩与设置只保存在当前设备的本地存储中。</p>
        <p class="modal__text"><strong>健康提示</strong><br>本游戏仅用于休闲娱乐和观察力练习，不用于医疗诊断，不能检测、诊断或判断色盲、色弱及其他眼科疾病。如对颜色辨识有疑问，请咨询专业医疗机构。</p>
        <p class="modal__text"><strong>当前运行环境</strong><br>适配器：${esc(describe.adapter)}；抖音桥接：${describe.isDouyin ? '已探测到' : '未探测到（使用标准浏览器能力降级）'}。</p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${capsHtml}</div>
        ${describe.note ? `<p class="modal__text" style="margin-top:10px;color:var(--text-2);font-size:12.5px">${esc(describe.note)}</p>` : ''}
      `,
      actions: [{ label: '关闭', variant: 'ghost' }],
    });
  }

  _confirmClear() {
    confirmModal({
      title: '清除本地游戏数据？',
      message: '这会删除全部历史成绩、最高纪录、段位进度、成就、每日挑战记录和个性化设置。<br><strong>此操作不可恢复。</strong>',
      confirmLabel: '继续',
      cancelLabel: '取消',
      danger: true,
      onConfirm: () => {
        // 二次确认
        confirmModal({
          title: '再次确认清除',
          message: '确定要永久清除本机上的全部游戏数据吗？<br>清除后所有纪录将归零，且无法找回。',
          confirmLabel: '确认清除',
          cancelLabel: '我再想想',
          danger: true,
          onConfirm: () => this._doClear(),
        });
      },
    });
  }

  _doClear() {
    const ok = this.app.storage.resetAll();
    this.app.clearLastResult();
    const settings = this.app.storage.getSettings();
    this.app.audio.soundEnabled = settings.sound;
    this.app.applyDisplaySettings();
    this.app.audio.setMusicEnabled(false);
    this.app.toast.success('本地数据已清除', ok ? '所有成绩与设置已恢复初始状态' : '当前环境无法持久化，已重置本次会话数据');
    // 重新渲染设置页，反映默认设置
    this.root.innerHTML = this.template();
  }

  template() {
    const settings = this.app.storage.getSettings();
    const themeOptions = THEMES.map(
      (t) => `
        <button type="button" class="theme-option theme-option--${t.id} ${settings.theme === t.id ? 'is-active' : ''}" data-theme-option="${t.id}" aria-pressed="${settings.theme === t.id}" aria-label="色彩主题：${esc(t.name)}">
          <span class="theme-option__dot"></span><span>${esc(t.name)}</span>
        </button>`,
    ).join('');

    return `
      <div class="screen screen--scroll" data-screen="settings">
        <header class="screen__top">
          <button type="button" class="icon-btn icon-btn--ghost" data-action="back" aria-label="返回首页">${icon('back', { size: 22 })}</button>
          <div class="screen__title">设置<small>SETTINGS</small></div>
        </header>

        <section class="settings-group" aria-label="声音与触感">
          <h2 class="settings-group__title">声音与触感 / FEEDBACK</h2>
          <div class="settings-card">
            ${this._switchRow({ key: 'sound', iconName: 'sound', title: '音效', desc: '正确、错误、连击与结算提示音' })}
            ${this._switchRow({ key: 'music', iconName: 'music', title: '背景音乐', desc: '实时合成的低音量环境音乐，默认关闭' })}
            ${this._switchRow({ key: 'vibrate', iconName: 'vibrate', title: '震动反馈', desc: '答对轻震、答错重震，取决于设备是否支持' })}
          </div>
        </section>

        <section class="settings-group" aria-label="显示与主题">
          <h2 class="settings-group__title">显示与主题 / DISPLAY</h2>
          <div class="settings-card">
            ${this._switchRow({ key: 'animations', iconName: 'sparkles', title: '动态效果', desc: '界面过渡、粒子、屏幕抖动与飘字特效' })}
            <div class="theme-picker" role="group" aria-label="色彩主题">${themeOptions}</div>
            <div class="setting-row" style="border-top:1px solid var(--line)">
              <span class="setting-row__icon setting-row__icon--purple">${icon('palette', { size: 18 })}</span>
              <span class="setting-row__text"><strong>色彩主题</strong><small>仅改变界面强调色，不影响游戏内方块颜色与难度</small></span>
            </div>
          </div>
        </section>

        <section class="settings-group" aria-label="玩法与说明">
          <h2 class="settings-group__title">玩法与说明 / GUIDE</h2>
          <div class="settings-card">
            <button type="button" class="setting-row setting-row--button" data-action="rules">
              <span class="setting-row__icon">${icon('target', { size: 18 })}</span>
              <span class="setting-row__text"><strong>游戏规则说明</strong><small>五种模式的计分、生命、倒计时与色差规则</small></span>
              ${icon('chevronRight', { size: 18, className: 'setting-row__arrow' })}
            </button>
            <button type="button" class="setting-row setting-row--button" data-action="about">
              <span class="setting-row__icon">${icon('info', { size: 18 })}</span>
              <span class="setting-row__text"><strong>关于与隐私</strong><small>版本信息、运行环境能力与健康提示</small></span>
              ${icon('chevronRight', { size: 18, className: 'setting-row__arrow' })}
            </button>
          </div>
        </section>

        <section class="settings-group" aria-label="数据管理">
          <h2 class="settings-group__title">数据管理 / DATA</h2>
          <div class="settings-card">
            <button type="button" class="setting-row setting-row--button setting-row--danger" data-action="clear-data">
              <span class="setting-row__icon setting-row__icon--danger">${icon('trash', { size: 18 })}</span>
              <span class="setting-row__text"><strong>清除本地游戏数据</strong><small>删除全部成绩、成就、每日记录并恢复默认设置（需二次确认）</small></span>
              ${icon('chevronRight', { size: 18, className: 'setting-row__arrow' })}
            </button>
          </div>
        </section>

        <div class="settings-about">
          <strong>${APP_NAME} · v${APP_VERSION}</strong>
          无登录 · 无广告 · 无统计 SDK<br>
          所有数据仅保存在本机浏览器，不会上传到任何服务器。
        </div>
      </div>
    `;
  }
}

export { confirmModal };
