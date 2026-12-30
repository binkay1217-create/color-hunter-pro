import { clamp } from '../utils/math.js';

/** 网格尺寸序列：10×10 为主力上限，12×12 仅在满足设备空间条件时按规则开放 */
export const GRID_SERIES = [3, 4, 5, 6, 7, 8, 9, 10, 12];

/**
 * 渐进式网格：每 step 关升一档，封顶 maxSize。
 * allow12 + canUse12 同时满足且达到 twelveFrom 关后，开放 12×12。
 */
export function progressiveGrid(level, { start = 3, step = 1, maxSize = 10, allow12 = false, canUse12 = false, twelveFrom = 21 } = {}) {
  const startIdx = GRID_SERIES.indexOf(start);
  let endIdx = GRID_SERIES.indexOf(maxSize);
  if (startIdx < 0 || endIdx < 0) throw new Error('invalid grid config');
  if (allow12 && canUse12 && level >= twelveFrom) endIdx = GRID_SERIES.length - 1;
  const idx = Math.min(startIdx + Math.floor((Math.max(1, level) - 1) / step), endIdx);
  return GRID_SERIES[idx];
}

/** 指数衰减的色差曲线，带硬下限，保证不会出现不可辨识题目 */
export function decayDelta(level, { base, decay, floor }) {
  const lv = Math.max(1, level);
  const value = base * decay ** (lv - 1);
  return Math.max(floor, value);
}

/** 线性衰减的关卡时限（秒），带下限 */
export function decayTime(level, { base, step, floor }) {
  return Math.max(floor, base - (Math.max(1, level) - 1) * step);
}

/** 根据可用区域决定是否具备 12×12 的触控空间（单格 ≥ 26 CSS px） */
export function canUse12ForViewport(viewportWidth, viewportHeight) {
  const w = Number(viewportWidth) || 0;
  const h = Number(viewportHeight) || 0;
  const board = Math.min(w - 24, h * 0.56, 560);
  return board / 12 >= 26;
}

/** 连击对应的进度（0..1），用于 UI 展示 */
export function comboIntensity(combo) {
  return clamp(combo / 20, 0, 1);
}
