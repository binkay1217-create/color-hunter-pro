import { clamp } from '../utils/math.js';

/**
 * 计分器（纯函数式、可复现、可单元测试）。
 *
 * 单次正确点击得分：
 *   基础分      = 100
 *   关卡加成    = min(level, 25) × 10
 *   速度加成    = round(基础分 × 0.5 × speedFactor)
 *                 speedFactor = clamp((speedWindow - reactionMs) / speedWindow, 0, 1)
 *   小计        = 基础分 + 关卡加成 + 速度加成
 *   连击倍数    = 1 + min(comboStreak - 1, 15) × 0.1   （连击封顶 2.5 倍）
 *   模式倍数    = 模式定义中的 scoreMultiplier
 *   最终得分    = max(1, round(小计 × 连击倍数 × 模式倍数))
 */
export class ScoreManager {
  static BASE_SCORE = 100;
  static LEVEL_BONUS_STEP = 10;
  static MAX_LEVEL_BONUS_LEVEL = 25;
  static SPEED_BONUS_RATIO = 0.5;
  static SPEED_WINDOW_MS = 3000;
  static COMBO_STEP = 0.1;
  static MAX_COMBO_STEPS = 15;
  static MAX_COMBO_MULTIPLIER = 1 + ScoreManager.COMBO_STEP * ScoreManager.MAX_COMBO_STEPS;
  static MAX_WRONG_PENALTY_MS = 4000;

  /**
   * @param {object} params
   * @param {number} params.level 当前关卡（从 1 开始）
   * @param {number} params.comboStreak 本次答对后的连击数（首次答对为 1）
   * @param {number} params.reactionMs 从题目出现到点击的毫秒数
   * @param {number} [params.modeMultiplier=1]
   * @returns {{base:number, levelBonus:number, speedBonus:number, subtotal:number, comboMultiplier:number, modeMultiplier:number, gained:number}}
   */
  static calculateCorrect({ level, comboStreak, reactionMs, modeMultiplier = 1 }) {
    const lv = Math.max(1, Math.floor(Number(level) || 1));
    const combo = Math.max(1, Math.floor(Number(comboStreak) || 1));
    const reaction = Math.max(0, Number(reactionMs) || 0);
    const multiplier = Math.max(0.1, Number(modeMultiplier) || 1);

    const base = ScoreManager.BASE_SCORE;
    const levelBonus = Math.min(lv, ScoreManager.MAX_LEVEL_BONUS_LEVEL) * ScoreManager.LEVEL_BONUS_STEP;
    const speedFactor = clamp((ScoreManager.SPEED_WINDOW_MS - reaction) / ScoreManager.SPEED_WINDOW_MS, 0, 1);
    const speedBonus = Math.round(base * ScoreManager.SPEED_BONUS_RATIO * speedFactor);
    const subtotal = base + levelBonus + speedBonus;

    const comboSteps = Math.min(Math.max(combo - 1, 0), ScoreManager.MAX_COMBO_STEPS);
    const comboMultiplier = Math.round((1 + comboSteps * ScoreManager.COMBO_STEP) * 100) / 100;
    const gained = Math.max(1, Math.round(subtotal * comboMultiplier * multiplier));

    return {
      base,
      levelBonus,
      speedBonus,
      subtotal,
      comboMultiplier,
      modeMultiplier: multiplier,
      gained,
    };
  }

  /** 连击倍数（供 UI 展示） */
  static comboMultiplier(comboStreak) {
    const steps = Math.min(Math.max((Number(comboStreak) || 0) - 1, 0), ScoreManager.MAX_COMBO_STEPS);
    return Math.round((1 + steps * ScoreManager.COMBO_STEP) * 100) / 100;
  }

  /** 限时模式的错误时间惩罚（毫秒，正整数，封顶 4 秒） */
  static wrongTimePenalty(mode) {
    const p = Math.round(Number(mode?.wrongPenaltyMs) || 0);
    return clamp(p, 0, ScoreManager.MAX_WRONG_PENALTY_MS);
  }
}
