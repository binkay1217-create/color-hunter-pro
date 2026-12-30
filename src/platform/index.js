import { BrowserAdapter } from './BrowserAdapter.js';
import { DouyinAdapter } from './DouyinAdapter.js';

export { PlatformAdapter } from './PlatformAdapter.js';
export { BrowserAdapter } from './BrowserAdapter.js';
export { DouyinAdapter } from './DouyinAdapter.js';

/**
 * 根据运行环境选择适配器：
 * 探测到宿主注入的抖音 JS Bridge（window.tt / window.byteDance）时使用 DouyinAdapter，
 * 否则使用标准 BrowserAdapter。二者接口一致，可随时替换。
 */
export function createPlatformAdapter() {
  try {
    if (typeof window !== 'undefined' && (window.tt || window.byteDance)) {
      return new DouyinAdapter();
    }
  } catch {
    /* ignore */
  }
  return new BrowserAdapter();
}
