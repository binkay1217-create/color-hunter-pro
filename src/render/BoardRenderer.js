import { clamp, lerp } from '../utils/math.js';
import { roundRectPath } from '../ui/dom.js';

const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const FONT_STACK = '-apple-system, BlinkMacSystemFont, "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif';

/**
 * Canvas 2D 棋盘渲染器。
 * - 所有方块使用同一套几何参数，只有填充色不同（baseHex / oddHex 二选一），
 *   不在方块上叠加任何渐变或描边，避免削弱色差；
 * - 负责指针命中检测（Pointer Events / Touch 降级）、DPR 适配与 ResizeObserver；
 * - 特效（扩散环、粒子、飘字、抖动）只作用于反馈层，不改变未选中方块的颜色。
 */
export class BoardRenderer {
  /**
   * @param {object} options
   * @param {HTMLCanvasElement} options.canvas
   * @param {(index:number)=>void} options.onTap
   * @param {boolean} [options.motion]
   */
  constructor({ canvas, onTap, motion = true }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onTap = onTap;
    this.motion = motion;

    this.board = null;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.layout = null;
    this.dirty = true;

    this.effects = [];
    this.particles = [];
    this.floats = [];
    this.shake = null;
    this.intro = null;

    this._onResize = () => this.resize();
    this._bindInput();
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(canvas);
    }
    if (typeof window !== 'undefined') window.addEventListener('resize', this._onResize);
    this.resize();
  }

  destroy() {
    if (this._ro) this._ro.disconnect();
    if (typeof window !== 'undefined') window.removeEventListener('resize', this._onResize);
    this._unbindInput?.();
    this._unbindInput = null;
    this.effects = [];
    this.particles = [];
    this.floats = [];
  }

  setMotion(enabled) {
    this.motion = Boolean(enabled);
    if (!this.motion) {
      this.particles = [];
      this.shake = null;
    }
    this.dirty = true;
  }

  /* ----------------------------- 输入 ----------------------------- */

  _bindInput() {
    const handler = (event) => {
      if (event.cancelable) event.preventDefault();
      const point = event.touches?.[0] ?? event.changedTouches?.[0] ?? event;
      if (point.clientX === undefined) return;
      const index = this.hitTest(point.clientX, point.clientY);
      if (index !== null && typeof this.onTap === 'function') this.onTap(index);
    };
    this._handler = handler;
    if (typeof window !== 'undefined' && 'PointerEvent' in window) {
      this.canvas.addEventListener('pointerdown', handler, { passive: false });
      this._unbindInput = () => this.canvas.removeEventListener('pointerdown', handler);
    } else {
      this.canvas.addEventListener('touchstart', handler, { passive: false });
      this.canvas.addEventListener('mousedown', handler);
      this._unbindInput = () => {
        this.canvas.removeEventListener('touchstart', handler);
        this.canvas.removeEventListener('mousedown', handler);
      };
    }
  }

  /** 客户端坐标 → 格子下标；点在缝隙/棋盘外返回 null */
  hitTest(clientX, clientY) {
    if (!this.board || !this.layout) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    const x = ((clientX - rect.left) / rect.width) * this.width;
    const y = ((clientY - rect.top) / rect.height) * this.height;
    const { ox, oy, cell, gap } = this.layout;
    const n = this.board.gridSize;
    const stride = cell + gap;
    const col = Math.floor((x - ox) / stride);
    const row = Math.floor((y - oy) / stride);
    if (col < 0 || col >= n || row < 0 || row >= n) return null;
    const localX = x - ox - col * stride;
    const localY = y - oy - row * stride;
    // 允许 2px 的触摸容差，避免圆角边缘误判
    if (localX > cell + 2 || localY > cell + 2) return null;
    return row * n + col;
  }

  /* ----------------------------- 布局 ----------------------------- */

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) {
      this.width = 0;
      this.height = 0;
      return;
    }
    const dpr = Math.min(3, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = dpr;
    const pixelW = Math.max(1, Math.round(rect.width * dpr));
    const pixelH = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }
    this._computeLayout();
    this.dirty = true;
  }

  _computeLayout() {
    if (!this.board || this.width < 2) {
      this.layout = null;
      return;
    }
    const n = this.board.gridSize;
    const size = Math.min(this.width, this.height);
    const padding = clamp(size * 0.024, 5, 13);
    const gap = clamp(size * (n >= 12 ? 0.009 : 0.0115), 2.5, 7);
    const cell = (size - padding * 2 - gap * (n - 1)) / n;
    this.layout = {
      size,
      areaX: (this.width - size) / 2,
      areaY: (this.height - size) / 2,
      padding,
      gap,
      cell,
      radius: clamp(cell * 0.2, 3, 14),
      ox: (this.width - size) / 2 + padding,
      oy: (this.height - size) / 2 + padding,
    };
  }

  _cellCenter(index) {
    const n = this.board.gridSize;
    const col = index % n;
    const row = Math.floor(index / n);
    const { ox, oy, cell, gap } = this.layout;
    return {
      x: ox + col * (cell + gap) + cell / 2,
      y: oy + row * (cell + gap) + cell / 2,
      col,
      row,
    };
  }

  /* ----------------------------- 棋局 ----------------------------- */

  setBoard(board, { animate = true, now = performance.now() } = {}) {
    this.board = board;
    // 新题目出现时清空上一题的全部反馈层，避免飘字/粒子遮挡新方块影响辨色
    this.effects = [];
    this.particles = [];
    this.floats = [];
    this.shake = null;
    if (!this.layout) this.resize();
    this._computeLayout();
    if (animate && this.motion) {
      this.intro = { start: now, dur: 240 };
    } else {
      this.intro = null;
    }
    this.dirty = true;
  }

  /* ----------------------------- 特效入口 ----------------------------- */

  flashCorrect(index, gained, combo, now = performance.now()) {
    if (!this.board || !this.layout) return;
    const c = this._cellCenter(index);
    const cell = this.layout.cell;
    this.effects.push({
      type: 'ring',
      index,
      start: now,
      dur: 560,
      color: '#3dffa8',
      from: 0.34,
      to: 1.05,
      width: 3.2,
    });
    const kicker = Math.min(1, cell / 34);
    if (this.motion) {
      const palette = ['#3dffa8', '#2fd8ff', '#ffe066', '#ffffff', '#8f7bff'];
      const count = 14;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const speed = (90 + Math.random() * 150) * kicker;
        this.particles.push({
          x: c.x,
          y: c.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40 * kicker,
          size: (3 + Math.random() * 4) * clamp(cell / 40, 0.6, 1.15),
          color: palette[i % palette.length],
          start: now,
          life: 460 + Math.random() * 200,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 10,
          round: i % 2 === 0,
        });
      }
    }
    const cellFont = clamp(cell * 0.44, 13, 22);
    this.floats.push({
      x: clamp(c.x, 44, this.width - 44),
      y: clamp(c.y - cell * 0.25, 30, this.height - 20),
      text: `+${gained}`,
      color: '#c9ffe4',
      size: cellFont,
      start: now,
      dur: 760,
      rise: this.motion ? 42 : 12,
      glow: 'rgba(61,255,168,.65)',
    });
    if (combo >= 3) {
      this.floats.push({
        x: clamp(c.x, 52, this.width - 52),
        y: clamp(c.y + cell * 0.55, 40, this.height - 14),
        text: `${combo} 连击`,
        color: '#7fe4ff',
        size: clamp(cellFont * 0.78, 11, 16),
        start: now + 90,
        dur: 800,
        rise: this.motion ? 30 : 8,
        glow: 'rgba(47,216,255,.55)',
      });
    }
    this.dirty = true;
  }

  flashWrong(selectedIndex, targetIndex, now = performance.now()) {
    if (!this.board || !this.layout) return;
    if (this.motion) this.shake = { start: now, dur: 320, amp: 7 };
    this.effects.push({
      type: 'ring',
      index: selectedIndex,
      start: now,
      dur: 460,
      color: '#ff4d6d',
      from: 0.3,
      to: 0.92,
      width: 3,
    });
    this.effects.push({ type: 'cross', index: selectedIndex, start: now, dur: 460, color: '#ff5d78' });
    this.effects.push({
      type: 'ring',
      index: targetIndex,
      start: now + 140,
      delay: 140,
      dur: 620,
      color: '#9dffd0',
      from: 0.34,
      to: 1.02,
      width: 2.6,
    });
    this.dirty = true;
  }

  flashTimeout(targetIndex, now = performance.now()) {
    if (!this.board || !this.layout) return;
    if (this.motion) this.shake = { start: now, dur: 360, amp: 8 };
    this.effects.push({
      type: 'ring',
      index: targetIndex,
      start: now,
      dur: 620,
      color: '#ffc247',
      from: 0.34,
      to: 1.08,
      width: 3.2,
    });
    this.effects.push({ type: 'cross', index: targetIndex, start: now, dur: 620, color: '#ffc247' });
    const c = this._cellCenter(targetIndex);
    this.floats.push({
      x: clamp(c.x, 40, this.width - 40),
      y: clamp(c.y - this.layout.cell * 0.3, 26, this.height - 20),
      text: '超时',
      color: '#ffd27a',
      size: clamp(this.layout.cell * 0.42, 13, 20),
      start: now,
      dur: 760,
      rise: this.motion ? 34 : 8,
      glow: 'rgba(255,194,71,.6)',
    });
    this.dirty = true;
  }

  /* ----------------------------- 渲染循环 ----------------------------- */

  hasActive(now) {
    return (
      this.particles.length > 0 ||
      this.floats.length > 0 ||
      this.effects.length > 0 ||
      Boolean(this.shake && now < this.shake.start + this.shake.dur) ||
      Boolean(this.intro && now < this.intro.start + this.intro.dur)
    );
  }

  update(now = performance.now()) {
    if (this.dirty || this.hasActive(now)) this.draw(now);
  }

  draw(now = performance.now()) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.board || !this.layout || this.width < 2) {
      this.dirty = false;
      return;
    }
    const { width, height, dpr, layout, board } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const { areaX, areaY, size, ox, oy, cell, gap, radius } = layout;
    const n = board.gridSize;
    const stride = cell + gap;

    // ---- 棋盘底板 ----
    roundRectPath(ctx, areaX + 1.5, areaY + 1.5, size - 3, size - 3, clamp(size * 0.045, 14, 24));
    ctx.fillStyle = 'rgba(8, 14, 28, 0.62)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(122, 164, 255, 0.13)';
    ctx.stroke();

    // ---- 入场/抖动变换 ----
    let introP = 1;
    if (this.intro && now < this.intro.start + this.intro.dur) {
      introP = clamp((now - this.intro.start) / this.intro.dur, 0, 1);
    } else {
      this.intro = null;
    }
    const scale = this.motion ? lerp(0.955, 1, easeOutCubic(introP)) : 1;
    let shakeX = 0;
    let shakeY = 0;
    if (this.shake) {
      const elapsed = now - this.shake.start;
      if (elapsed < this.shake.dur) {
        const decay = 1 - elapsed / this.shake.dur;
        const amp = this.shake.amp * decay;
        shakeX = Math.sin(elapsed * 0.085) * amp;
        shakeY = Math.cos(elapsed * 0.11) * amp * 0.55;
      } else {
        this.shake = null;
      }
    }

    ctx.save();
    ctx.globalAlpha = this.motion ? lerp(0.25, 1, introP) : 1;
    ctx.translate(shakeX, shakeY);
    if (scale !== 1) {
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-width / 2, -height / 2);
    }

    // ---- 方块：只有填充色不同，几何完全一致 ----
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const index = row * n + col;
        const x = ox + col * stride;
        const y = oy + row * stride;
        roundRectPath(ctx, x, y, cell, cell, radius);
        ctx.fillStyle = index === board.targetIndex ? board.oddHex : board.baseHex;
        ctx.fill();
      }
    }

    // ---- 反馈环 / 叉号 ----
    this.effects = this.effects.filter((fx) => {
      const begin = fx.start + (fx.delay ?? 0);
      if (now < begin) return true;
      const p = clamp((now - begin) / fx.dur, 0, 1);
      if (p >= 1) return false;
      const c = this._cellCenter(fx.index);
      const fade = 1 - easeOutCubic(p);
      ctx.save();
      ctx.globalAlpha = fade;
      if (fx.type === 'ring') {
        const r = cell * lerp(fx.from, fx.to, easeOutCubic(p));
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.width * (0.6 + 0.4 * fade);
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.type === 'cross') {
        const arm = cell * 0.24;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = Math.max(2.5, cell * 0.085);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(c.x - arm, c.y - arm);
        ctx.lineTo(c.x + arm, c.y + arm);
        ctx.moveTo(c.x + arm, c.y - arm);
        ctx.lineTo(c.x - arm, c.y + arm);
        ctx.stroke();
      }
      ctx.restore();
      return true;
    });

    ctx.restore();

    // ---- 粒子（屏幕上层坐标） ----
    if (this.motion && this.particles.length) {
      this.particles = this.particles.filter((pt) => {
        const age = now - pt.start;
        if (age >= pt.life) return false;
        const t = age / 1000;
        const x = pt.x + pt.vx * t + shakeX;
        const y = pt.y + pt.vy * t + 220 * t * t + shakeY;
        const alpha = 1 - t * t * 1.6;
        const s = pt.size * (1 - 0.45 * (age / pt.life));
        ctx.save();
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.fillStyle = pt.color;
        ctx.translate(x, y);
        ctx.rotate(pt.rot + pt.vr * t);
        if (pt.round) {
          ctx.beginPath();
          ctx.arc(0, 0, s / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          roundRectPath(ctx, -s / 2, -s / 2, s, s, s * 0.25);
          ctx.fill();
        }
        ctx.restore();
        return true;
      });
    }

    // ---- 飘字 ----
    this.floats = this.floats.filter((ft) => {
      const age = now - ft.start;
      if (age < 0) return true;
      if (age >= ft.dur) return false;
      const p = age / ft.dur;
      const y = ft.y - ft.rise * easeOutCubic(p) + shakeY;
      const alpha = p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.55) / 0.45);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = `800 ${ft.size}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (ft.glow) {
        ctx.shadowColor = ft.glow;
        ctx.shadowBlur = 12;
      }
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, clamp(ft.x + shakeX, 30, width - 30), y);
      ctx.restore();
      return true;
    });

    this.dirty = this.hasActive(now) && (this.particles.length > 0 || this.floats.length > 0 || this.effects.length > 0 || Boolean(this.shake) || Boolean(this.intro));
  }
}
