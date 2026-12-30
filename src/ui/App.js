import { MODES } from '../modes/index.js';
import { MODE_IDS } from '../core/constants.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { GameScreen } from './screens/GameScreen.js';
import { ResultScreen } from './screens/ResultScreen.js';
import { AchievementsScreen } from './screens/AchievementsScreen.js';
import { SettingsScreen } from './screens/SettingsScreen.js';
import { DailyScreen } from './screens/DailyScreen.js';

const SCREEN_MAP = {
  home: HomeScreen,
  game: GameScreen,
  result: ResultScreen,
  achievements: AchievementsScreen,
  settings: SettingsScreen,
  daily: DailyScreen,
};

function parseHash(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '').split('?')[0];
  const [name, param] = raw.split('/');
  return { name: name || 'home', param: param || null };
}

/**
 * 应用外壳：负责 hash 路由、屏幕生命周期、设置应用、全局提示与平台事件。
 * 屏幕（screens）只负责各自页面的渲染与交互，通过 app 访问共享服务。
 */
export class App {
  constructor({ platform, storage, progress, share, audio, toast, root }) {
    this.platform = platform;
    this.storage = storage;
    this.progress = progress;
    this.share = share;
    this.audio = audio;
    this.toast = toast;
    this.root = root;

    this.current = null;
    this.currentHash = '#/home';
    this.currentRoute = { name: 'home', param: null };
    this.lastResult = null;
    this._skipLeaveGuard = false;
    this._audioUnlocked = false;
    this._cleanups = [];
  }

  init() {
    const settings = this.storage.getSettings();
    this.audio.soundEnabled = settings.sound;
    this.audio.musicEnabled = settings.music;
    this.applyDisplaySettings();

    // 首次用户手势后解锁音频（符合浏览器自动播放策略）
    const unlock = () => {
      if (this._audioUnlocked) return;
      this._audioUnlocked = true;
      this.audio.unlock();
      if (this.storage.getSettings().music) this.audio.setMusicEnabled(true);
    };
    document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    document.addEventListener('keydown', unlock, { capture: true });
    this._cleanups.push(() => {
      document.removeEventListener('pointerdown', unlock, { capture: true });
      document.removeEventListener('keydown', unlock, { capture: true });
    });

    // 页面切后台：暂停当前屏幕（游戏计时/音乐）并挂起音频
    this._cleanups.push(
      this.platform.onVisibilityChange((hidden) => {
        if (hidden) {
          this.audio.suspend();
          this.current?.onHide?.();
        } else {
          this.audio.resume();
          this.current?.onShow?.();
        }
      }),
    );

    this._onHashChange = () => this._handleRoute();
    window.addEventListener('hashchange', this._onHashChange);
    this._cleanups.push(() => window.removeEventListener('hashchange', this._onHashChange));

    if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
      history.replaceState(null, '', '#/home');
    }
    this._handleRoute(true);
  }

  destroy() {
    this.current?.unmount?.();
    this.current = null;
    this._cleanups.forEach((fn) => {
      try {
        fn();
      } catch {
        /* ignore */
      }
    });
    this._cleanups = [];
    this.audio.dispose();
  }

  /* ----------------------------- 路由 ----------------------------- */

  _normalizeRoute(route) {
    if (!route.name || !SCREEN_MAP[route.name]) return { name: 'home', param: null };
    if (route.name === 'game') {
      if (!route.param || !MODES[route.param]) return { name: 'home', param: null };
    }
    if (route.name === 'result' && !this.lastResult) return { name: 'home', param: null };
    return route;
  }

  _routeToHash(route) {
    return route.param ? `#/${route.name}/${route.param}` : `#/${route.name}`;
  }

  _handleRoute(initial = false) {
    const raw = parseHash(window.location.hash);
    const route = this._normalizeRoute(raw);
    const canonicalHash = this._routeToHash(route);

    // 游戏进行中拦截离开（浏览器返回键 / 手动改 hash）
    if (!initial && !this._skipLeaveGuard && this.current && typeof this.current.beforeLeave === 'function') {
      const allow = this.current.beforeLeave(route);
      if (allow === false) {
        history.replaceState(null, '', this.currentHash);
        return;
      }
    }
    this._skipLeaveGuard = false;

    if (!initial && this.current && canonicalHash === this.currentHash) return;

    if (this.current) {
      try {
        this.current.unmount?.();
      } catch (err) {
        console.error('[App] screen unmount failed', err);
      }
      this.current = null;
    }

    if (canonicalHash !== window.location.hash) {
      history.replaceState(null, '', canonicalHash);
    }

    const Screen = SCREEN_MAP[route.name];
    const screen = new Screen(this, route.param);
    this.current = screen;
    this.currentRoute = route;
    this.currentHash = canonicalHash;
    this.root.innerHTML = '';
    try {
      screen.mount(this.root);
    } catch (err) {
      console.error('[App] screen mount failed', err);
      this.root.innerHTML = `<div class="screen error-screen"><h2>页面加载出错</h2><p>请返回首页重试。</p><button class="btn btn--primary" onclick="location.hash='#/home';location.reload()">返回首页</button></div>`;
    }
    window.scrollTo(0, 0);
  }

  /** 普通跳转（经过离开拦截） */
  go(hash) {
    if (hash === window.location.hash) {
      this._handleRoute();
      return;
    }
    window.location.hash = hash;
  }

  /** 强制跳转（已确认退出/结算后） */
  forceGo(hash) {
    this._skipLeaveGuard = true;
    if (window.location.hash === hash) {
      this._handleRoute();
    } else {
      window.location.hash = hash;
    }
  }

  /* ----------------------------- 设置 ----------------------------- */

  applyDisplaySettings() {
    const s = this.storage.getSettings();
    document.documentElement.dataset.theme = s.theme;
    document.documentElement.dataset.motion = s.animations ? 'on' : 'off';
  }

  /**
   * 修改设置：立即持久化并应用。
   * @param {string} key
   * @param {any} value
   */
  setSetting(key, value) {
    const ok = this.storage.setSetting(key, value);
    const s = this.storage.getSettings();
    this.applyDisplaySettings();
    if (key === 'sound') {
      this.audio.setSoundEnabled(s.sound);
    } else if (key === 'music') {
      this.audio.setMusicEnabled(s.music);
    }
    return ok;
  }

  isMotionOn() {
    return Boolean(this.storage.getSettings().animations);
  }

  haptic(kind = 'light') {
    if (!this.storage.getSettings().vibrate) return false;
    const pattern = kind === 'heavy' ? 26 : kind === 'success' ? [10, 30, 16] : 10;
    return this.platform.vibrate(pattern);
  }

  playSound(name, opts) {
    this.audio.play(name, opts);
  }

  notifyUnlocked(unlocked) {
    if (!Array.isArray(unlocked) || unlocked.length === 0) return;
    this.playSound('achievement');
    unlocked.forEach((def, i) => {
      setTimeout(() => this.toast.achievement(def), i * 450);
    });
  }

  /* ----------------------------- 结果数据 ----------------------------- */

  setLastResult(result) {
    this.lastResult = result;
  }

  clearLastResult() {
    this.lastResult = null;
  }
}

export { MODE_IDS };
