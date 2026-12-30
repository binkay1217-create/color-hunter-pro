import { icon } from '../icons.js';
import { esc } from '../dom.js';

/**
 * 全局提示条（顶部安全区下方），支持普通消息与成就解锁弹条。
 * 自动销毁，最多同时显示 3 条。
 */
export function createToastHost() {
  let host = document.querySelector('.toast-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-host';
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }

  function push({ title, text = '', iconName = 'info', variant = 'info', duration = 2200, eyebrow = '' }) {
    while (host.children.length >= 3) host.firstElementChild?.remove();
    const el = document.createElement('div');
    el.className = `toast toast--${variant}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <span class="toast__icon">${icon(iconName, { size: 18 })}</span>
      <span class="toast__body">
        ${eyebrow ? `<small class="toast__eyebrow">${esc(eyebrow)}</small>` : ''}
        <strong class="toast__title">${esc(title)}</strong>
        ${text ? `<span class="toast__text">${esc(text)}</span>` : ''}
      </span>
    `;
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-visible'));
    const remove = () => {
      el.classList.remove('is-visible');
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 260);
    };
    const timer = setTimeout(remove, duration);
    el.addEventListener('click', () => {
      clearTimeout(timer);
      remove();
    });
    return el;
  }

  return {
    info: (title, text) => push({ title, text, iconName: 'info', variant: 'info' }),
    success: (title, text) => push({ title, text, iconName: 'check', variant: 'success' }),
    warn: (title, text) => push({ title, text, iconName: 'info', variant: 'warn' }),
    error: (title, text) => push({ title, text, iconName: 'close', variant: 'danger', duration: 3200 }),
    achievement: (def) =>
      push({
        eyebrow: '成就解锁',
        title: def.name,
        text: def.desc,
        iconName: def.icon || 'trophy',
        variant: 'achievement',
        duration: 3000,
      }),
  };
}
