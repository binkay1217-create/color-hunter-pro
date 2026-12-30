import './styles/tokens.css';
import './styles/base.css';
import './styles/animations.css';
import './styles/components.css';
import './styles/screens.css';

import { createPlatformAdapter } from './platform/index.js';
import { StorageManager } from './storage/StorageManager.js';
import { ProgressService } from './services/ProgressService.js';
import { ShareService } from './services/ShareService.js';
import { createToastHost } from './ui/components/Toast.js';
import { App } from './ui/App.js';
import { APP_VERSION } from './core/constants.js';

function showFatalError(root, error) {
  console.error('[ColorHunterPRO] fatal error', error);
  root.innerHTML = `
    <div class="boot boot-error">
      <img src="./favicon.svg" alt="找色差 PRO" />
      <strong>游戏启动失败</strong>
      <span>请刷新页面重试；如果问题仍然存在，请确认浏览器允许本地存储与 JavaScript。</span>
    </div>`;
}

function boot() {
  const root = document.getElementById('app');
  if (!root) return;
  try {
    // 平台适配层：自动探测抖音容器，探测不到时使用标准浏览器实现
    const platform = createPlatformAdapter();
    const storage = new StorageManager();
    const progress = new ProgressService(storage);
    const audio = platform.createAudio();
    const share = new ShareService(platform);
    const toast = createToastHost();

    const app = new App({ platform, storage, progress, share, audio, toast, root });
    // 供自动化测试与问题排查读取运行状态（不参与游戏逻辑）
    window.__COLOR_HUNTER__ = { app, version: APP_VERSION };
    app.init();
  } catch (error) {
    showFatalError(root, error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
