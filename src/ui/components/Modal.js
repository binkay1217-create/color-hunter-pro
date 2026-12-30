import { icon } from '../icons.js';
import { esc } from '../dom.js';

/**
 * 通用弹窗：支持标题、正文 HTML、操作按钮、点遮罩/ESC 关闭。
 * 返回 { el, close }。
 */
export function openModal({
  title = '',
  subtitle = '',
  body = '',
  actions = [],
  dismissible = true,
  className = '',
  onClose = null,
  labelledBy,
} = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const titleId = `modal-title-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;

  const actionsHtml = actions
    .map((action, index) => {
      const variant = action.variant || 'ghost';
      return `<button type="button" class="btn btn--${variant} ${action.className || ''}" data-modal-action="${index}">${
        action.icon ? icon(action.icon, { size: 18 }) : ''
      }<span>${esc(action.label)}</span></button>`;
    })
    .join('');

  overlay.innerHTML = `
    <div class="modal ${className}" role="dialog" aria-modal="true" aria-labelledby="${labelledBy || (title ? titleId : '')}">
      ${
        dismissible
          ? `<button type="button" class="modal__close icon-btn icon-btn--ghost" data-modal-close aria-label="关闭">${icon('close', { size: 20 })}</button>`
          : ''
      }
      ${
        title
          ? `<header class="modal__head"><h2 class="modal__title" id="${titleId}">${esc(title)}</h2>${
              subtitle ? `<p class="modal__subtitle">${esc(subtitle)}</p>` : ''
            }</header>`
          : ''
      }
      <div class="modal__body">${body}</div>
      ${actionsHtml ? `<footer class="modal__actions">${actionsHtml}</footer>` : ''}
    </div>
  `;

  document.body.appendChild(overlay);
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => overlay.classList.add('is-open'));

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let closed = false;

  const close = (reason = 'close') => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeyDown);
    overlay.classList.remove('is-open');
    const remove = () => {
      overlay.remove();
      if (!document.querySelector('.modal-overlay')) document.body.classList.remove('modal-open');
      if (previousFocus && typeof previousFocus.focus === 'function') {
        try {
          previousFocus.focus({ preventScroll: true });
        } catch {
          /* ignore */
        }
      }
      if (typeof onClose === 'function') onClose(reason);
    };
    setTimeout(remove, 180);
  };

  function onKeyDown(event) {
    if (event.key === 'Escape' && dismissible) close('escape');
  }
  document.addEventListener('keydown', onKeyDown);

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay && dismissible) close('backdrop');
  });

  overlay.querySelectorAll('[data-modal-close]').forEach((btn) => btn.addEventListener('click', () => close('close')));

  overlay.querySelectorAll('[data-modal-action]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      const action = actions[Number(btn.dataset.modalAction)];
      if (!action) return;
      let keepOpen = false;
      if (typeof action.onClick === 'function') {
        keepOpen = action.onClick({ close, event }) === false;
      }
      if (!keepOpen && action.closeOnClick !== false) close('action');
    });
  });

  // 焦点移入弹窗，键盘用户可直接回车
  const focusTarget =
    overlay.querySelector('.modal__actions .btn--primary, .modal__actions .btn--danger') ||
    overlay.querySelector('.modal__actions .btn') ||
    overlay.querySelector('[data-modal-close]');
  if (focusTarget) {
    setTimeout(() => focusTarget.focus({ preventScroll: true }), 30);
  }

  return { el: overlay, close };
}

/** 二次确认弹窗（危险操作） */
export function confirmModal({ title, message, confirmLabel = '确认', cancelLabel = '取消', danger = true, onConfirm }) {
  return openModal({
    title,
    body: `<p class="modal__text">${message}</p>`,
    dismissible: true,
    actions: [
      { label: cancelLabel, variant: 'ghost' },
      {
        label: confirmLabel,
        variant: danger ? 'danger' : 'primary',
        onClick: ({ close }) => {
          close('confirm');
          if (typeof onConfirm === 'function') onConfirm();
        },
      },
    ],
  });
}
