import { PlatformAdapter } from './PlatformAdapter.js';
import { AudioService } from './AudioService.js';

/**
 * 标准浏览器适配器：
 * - 分享：优先 Web Share API（需支持文件分享），否则由 ShareService 降级为 PNG 下载；
 * - 震动：navigator.vibrate 存在才调用；
 * - 音频：Web Audio 实时合成。
 */
export class BrowserAdapter extends PlatformAdapter {
  constructor() {
    super();
    this.name = 'browser';
    this._audio = null;
  }

  createAudio() {
    if (!this._audio) this._audio = new AudioService();
    return this._audio;
  }

  _probeCapabilities() {
    if (typeof navigator === 'undefined') return;
    const nav = navigator;
    const hasShare = typeof nav.share === 'function';
    const hasCanShare = typeof nav.canShare === 'function';
    this.capabilities.systemShare = hasShare;
    this.capabilities.fileShare = Boolean(hasShare && hasCanShare && typeof File === 'function');
    this.capabilities.vibration = typeof nav.vibrate === 'function';
    this.capabilities.audio = typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
  }

  async shareFile(file, meta = {}) {
    this._probeCapabilities();
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (!nav || typeof nav.share !== 'function') return { method: 'unsupported' };
    let canShare = false;
    try {
      canShare = typeof nav.canShare === 'function' ? nav.canShare({ files: [file] }) : false;
    } catch {
      canShare = false;
    }
    if (!canShare) return { method: 'unsupported' };

    try {
      // 某些 WebView 暴露了 navigator.share 却永远不会 resolve/reject：
      // 用超时兜底，避免分享按钮永久卡在“生成中”。
      const timeout = new Promise((resolve) => setTimeout(() => resolve({ __shareTimeout: true }), 20000));
      const outcome = await Promise.race([nav.share({ files: [file], title: meta.title, text: meta.text }), timeout]);
      if (outcome && outcome.__shareTimeout) return { method: 'cancelled', error: 'timeout' };
      return { method: 'system' };
    } catch (err) {
      if (err && (err.name === 'AbortError' || /abort|cancel/i.test(String(err.message || '')))) {
        return { method: 'cancelled' };
      }
      return { method: 'unsupported', error: String(err?.message || err) };
    }
  }

  downloadFile(blob, filename) {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      return true;
    } catch {
      return false;
    }
  }

  vibrate(pattern) {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    try {
      return navigator.vibrate(pattern);
    } catch {
      return false;
    }
  }

  onVisibilityChange(callback) {
    if (typeof document === 'undefined') return () => {};
    const handler = () => callback(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }

  onPageHide(callback) {
    if (typeof window === 'undefined') return () => {};
    const onHide = () => callback();
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('beforeunload', onHide);
    };
  }

  getViewport() {
    if (typeof window === 'undefined') return { width: 390, height: 844 };
    return {
      width: window.innerWidth || document.documentElement?.clientWidth || 390,
      height: window.innerHeight || document.documentElement?.clientHeight || 844,
    };
  }
}
