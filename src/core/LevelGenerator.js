import { generateTileColors, MIN_TILE_DELTA } from './color.js';
import { buildDailySeed } from './seeds.js';

/**
 * 关卡生成器：把“模式规则 + 关卡号 + 随机源”转换为一道可玩的题目。
 * 不依赖 DOM，可在 Node 环境完整测试。
 */
export class LevelGenerator {
  /**
   * @param {object} params
   * @param {object} params.mode 模式定义
   * @param {number} params.level 关卡号（从 1 开始）
   * @param {() => number} params.rng 随机源（需带 int 方法，见 createRng）
   * @param {{ canUse12?: boolean }} [params.context] 设备上下文
   */
  static generate({ mode, level, rng, context = {} }) {
    const lv = Math.max(1, Math.floor(Number(level) || 1));
    const gridSize = mode.gridSizeForLevel(lv, context);
    const cellCount = gridSize * gridSize;
    const targetDelta = Math.max(MIN_TILE_DELTA, mode.deltaForLevel(lv));

    // 颜色生成失败时自动重试（generateTileColors 内部已带重试与兜底）
    const colors = generateTileColors(rng, targetDelta, { minDelta: MIN_TILE_DELTA });
    const targetIndex = rng.int(0, cellCount);

    if (targetIndex < 0 || targetIndex >= cellCount) {
      throw new Error('LevelGenerator: target index out of range');
    }
    if (colors.baseHex === colors.oddHex) {
      throw new Error('LevelGenerator: odd tile equals base tile');
    }

    return {
      level: lv,
      gridSize,
      cellCount,
      targetIndex,
      baseHex: colors.baseHex,
      oddHex: colors.oddHex,
      targetDelta,
      actualDelta: colors.actualDelta,
    };
  }
}

/**
 * 每日挑战种子：日期 + 关卡号。同一天同一关永远得到同一个种子。
 */
export function dailyLevelSeed(dateKey, level) {
  return buildDailySeed(dateKey, level);
}
