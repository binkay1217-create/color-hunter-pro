/**
 * 极简发布订阅，用于游戏引擎与 UI 解耦。
 */
export class EventBus {
  constructor() {
    this._handlers = new Map();
  }

  on(event, handler) {
    if (!this._handlers.has(event)) this._handlers.set(event, new Set());
    this._handlers.get(event).add(handler);
    return () => this.off(event, handler);
  }

  off(event, handler) {
    this._handlers.get(event)?.delete(handler);
  }

  emit(event, payload) {
    const set = this._handlers.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      try {
        handler(payload);
      } catch (err) {
        // 单个监听器异常不能中断游戏循环
        console.error(`[EventBus] handler error for "${event}"`, err);
      }
    }
  }

  clear() {
    this._handlers.clear();
  }
}
