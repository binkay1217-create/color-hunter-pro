import { BrowserAdapter } from './BrowserAdapter.js';

/**
 * 抖音环境适配器（H5 / WebView 场景）。
 *
 * 重要说明：
 * - 目前没有拿到官方 AppID、开放平台权限与真机容器文档，因此本适配器 **不会调用任何
 *   未经确认的抖音专属接口**（登录、支付、排行榜、tt.shareAppMessage 等一律未接入）；
 * - 只做“安全探测”：若宿主注入了 window.tt 且存在明确的通用能力（震动），则优先使用，
 *   其余能力（文件分享、下载、音频、可见性事件）全部继承浏览器实现；
 * - 所有抖音专属能力都是可替换模块：拿到官方文档与权限后，只需在此文件内补充实现。
 */
export class DouyinAdapter extends BrowserAdapter {
  constructor() {
    super();
    this.name = 'douyin-webview';
    this._bridge = this._detectBridge();
    this.capabilities.douyinBridge = Boolean(this._bridge);
  }

  _detectBridge() {
    if (typeof window === 'undefined') return null;
    const candidates = [window.tt, window.byteDance];
    for (const bridge of candidates) {
      if (bridge && typeof bridge === 'object') return bridge;
    }
    return null;
  }

  isDouyin() {
    return Boolean(this._bridge);
  }

  _probeCapabilities() {
    super._probeCapabilities();
    this.capabilities.douyinBridge = Boolean(this._bridge);
  }

  vibrate(pattern) {
    const bridge = this._bridge;
    // 仅使用“存在即调用”的短震动能力；若宿主未提供则回退到浏览器实现
    if (bridge && typeof bridge.vibrateShort === 'function') {
      try {
        bridge.vibrateShort({ type: Array.isArray(pattern) && pattern.length > 20 ? 'heavy' : 'light' });
        return true;
      } catch {
        /* 回退 */
      }
    }
    return super.vibrate(pattern);
  }

  describe() {
    return {
      adapter: this.name,
      isDouyin: this.isDouyin(),
      capabilities: { ...this.capabilities },
      note: '抖音专属接口（登录/支付/排行榜/站内分享）未接入；首版全部使用标准浏览器能力降级。',
    };
  }
}
