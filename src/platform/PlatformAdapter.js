/**
 * 平台适配层基类。
 * 游戏逻辑只依赖这里定义的接口；具体能力由 BrowserAdapter / DouyinAdapter 提供。
 * 所有平台能力都必须“探测后再调用”，不可用时就地降级，绝不伪造成功。
 */
export class PlatformAdapter {
  constructor() {
    this.name = 'base';
    this.capabilities = {
      systemShare: false,
      fileShare: false,
      vibration: false,
      audio: false,
      douyinBridge: false,
    };
  }

  /** 是否运行在抖音相关容器内 */
  isDouyin() {
    return false;
  }

  /** 创建音频服务（每个应用实例一个） */
  createAudio() {
    throw new Error('createAudio must be implemented by adapter');
  }

  /**
   * 尝试调用系统分享文件。
   * @returns {Promise<{method:'system'|'cancelled'|'unsupported', error?:string}>}
   */
  async shareFile(_file, _meta) {
    return { method: 'unsupported' };
  }

  /** 通过浏览器下载文件；返回是否成功发起 */
  downloadFile(_blob, _filename) {
    return false;
  }

  /** 触发一次短震动；返回是否真正执行 */
  vibrate(_pattern) {
    return false;
  }

  /** 订阅页面可见性变化；返回取消订阅函数 */
  onVisibilityChange(_callback) {
    return () => {};
  }

  /** 订阅页面隐藏（关闭/切走）事件；返回取消订阅函数 */
  onPageHide(_callback) {
    return () => {};
  }

  /** 当前视口尺寸（CSS 像素） */
  getViewport() {
    if (typeof window === 'undefined') return { width: 390, height: 844 };
    return {
      width: window.innerWidth || 390,
      height: window.innerHeight || 844,
    };
  }

  /** 供“关于/兼容性”展示的环境信息 */
  describe() {
    return {
      adapter: this.name,
      isDouyin: this.isDouyin(),
      capabilities: { ...this.capabilities },
    };
  }
}
