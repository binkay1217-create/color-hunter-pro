import { EventBus } from './EventBus.js';
import { LevelGenerator } from './LevelGenerator.js';
import { ScoreManager } from './ScoreManager.js';
import { createRng } from './rng.js';
import { buildRunSeed } from './seeds.js';
import { MODE_IDS, OVER_REASON, PHASE, TIMING } from './constants.js';

const NO_LIFE_MODES = new Set([MODE_IDS.TIME_ATTACK]);

/**
 * 通用游戏引擎：与 DOM / Canvas 完全解耦。
 *
 * - 通过 mode 定义驱动不同玩法（生命、总时长、单关时限、得分倍率、网格与色差曲线）；
 * - 所有计时都基于注入的 `now()`（默认 performance.now），由外部每帧调用 `tick(now)` 推进；
 *   因此单元测试可以完全确定性地控制时间；
 * - 使用 phase 状态机锁定输入：只在 PLAYING 阶段接受点击，
 *   彻底避免连点升级、动画期间重复结算、结束后继续计分等竞态问题。
 */
export class GameEngine {
  /**
   * @param {object} options
   * @param {object} options.mode 模式定义（见 src/modes）
   * @param {string} [options.seed] 随机种子；不传则随机生成
   * @param {string|null} [options.dateKey] 每日挑战日期 YYYY-MM-DD
   * @param {{canUse12?: boolean}} [options.context] 设备上下文
   * @param {() => number} [options.now] 时钟
   * @param {number} [options.transitionMs] 正确后的锁定时长
   * @param {number} [options.wrongFeedbackMs] 错误反馈锁定时长
   */
  constructor({ mode, seed, dateKey = null, context = {}, now = () => performance.now(), transitionMs, wrongFeedbackMs } = {}) {
    if (!mode || typeof mode.gridSizeForLevel !== 'function') {
      throw new Error('GameEngine: invalid mode');
    }
    this.mode = mode;
    this.bus = new EventBus();
    this.context = { ...context };
    this._now = now;
    this.baseSeed = seed || buildRunSeed(mode.id);
    this.dateKey = dateKey;

    this.correctLockMs = transitionMs ?? mode.correctLockMs ?? TIMING.CORRECT_TRANSITION_MS;
    this.wrongLockMs = wrongFeedbackMs ?? mode.wrongFeedbackMs ?? TIMING.WRONG_FEEDBACK_MS;

    this.phase = PHASE.IDLE;
    this.paused = false;

    // 成绩数据
    this.level = 1;
    this.lives = mode.lives ?? 0;
    this.maxLives = mode.maxLives ?? mode.lives ?? 0;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.correct = 0;
    this.wrong = 0;
    this.timeouts = 0;
    this.reactions = [];
    this.penaltyTotalMs = 0;

    // 时间与关卡状态（均以“活跃时间”为基准）
    this.startedAt = null;
    this.pausedAt = null;
    this.totalPausedMs = 0;
    this.levelStartedAt = null;
    this.levelDeadline = null;
    this.levelTimeLimitMs = null;
    this.phaseUntil = null;
    this.pendingEndReason = null;
    this._pendingTimeoutRegen = false;

    this.board = null;
    this.levelNumber = 0; // 真正开局后递增，确保 IDLE 时不会生成题目
    this._levelAttempts = new Map();
    this.endedSession = null;
  }

  get hasLives() {
    return !NO_LIFE_MODES.has(this.mode.id) && (this.mode.lives ?? 0) > 0;
  }

  get hasOverallTimer() {
    return Number(this.mode.durationMs) > 0;
  }

  get hasLevelTimer() {
    return typeof this.mode.timeForLevel === 'function';
  }

  on(event, handler) {
    return this.bus.on(event, handler);
  }

  /* ---------------------------- 生命周期 ---------------------------- */

  start(now = this._now()) {
    if (this.phase !== PHASE.IDLE) return false;
    this.startedAt = now;
    this.totalPausedMs = 0;
    this.paused = false;
    this.pausedAt = null;
    this.phase = PHASE.PLAYING;
    this._beginLevel(1, now);
    this.bus.emit('start', { modeId: this.mode.id, seed: this.baseSeed, level: 1, board: this.board });
    return true;
  }

  /** 外部每帧调用（rAF 或测试中的手动时间推进） */
  tick(now = this._now()) {
    if (this.phase === PHASE.OVER || this.phase === PHASE.IDLE || this.paused) return;

    if (this.phase === PHASE.PLAYING) {
      const active = this._activeNow(now);
      if (this.hasOverallTimer && this.getTimeLeftMs(now) <= 0) {
        this._end(OVER_REASON.TIME, now);
        return;
      }
      if (this.hasLevelTimer && active >= this.levelDeadline) {
        this._handleLevelTimeout(now);
        return;
      }
      return;
    }

    // FEEDBACK / TRANSITION：到达锁定结束时间后推进状态
    const active = this._activeNow(now);
    if (active >= this.phaseUntil) {
      this._resolveLockedPhase(now);
    }
  }

  pause(now = this._now()) {
    if (this.paused) return false;
    if (this.phase !== PHASE.PLAYING && this.phase !== PHASE.FEEDBACK && this.phase !== PHASE.TRANSITION) return false;
    this.paused = true;
    this.pausedAt = now;
    this.bus.emit('pause', {});
    return true;
  }

  resume(now = this._now()) {
    if (!this.paused) return false;
    this.totalPausedMs += Math.max(0, now - this.pausedAt);
    this.paused = false;
    this.pausedAt = null;
    this.bus.emit('resume', {});
    return true;
  }

  /** 主动退出：不产生结算事件 */
  abort() {
    this.phase = PHASE.OVER;
    this.paused = false;
  }

  /* ---------------------------- 玩家输入 ---------------------------- */

  /**
   * 玩家点击某个格子。任何非 PLAYING 状态（含暂停、动画锁定、已结束）都会被忽略。
   * @returns {{result:'correct'|'wrong'|'ignored', [key:string]:any}}
   */
  selectCell(index, now = this._now()) {
    if (this.phase !== PHASE.PLAYING || this.paused) {
      return { result: 'ignored', reason: this.paused ? 'paused' : this.phase };
    }
    if (!this.board || !Number.isInteger(index) || index < 0 || index >= this.board.cellCount) {
      return { result: 'ignored', reason: 'out-of-range' };
    }

    const active = this._activeNow(now);

    // 玩家在计时归零的同一帧抢先点击：以超时处理，保证不会多得分
    if (this.hasOverallTimer && this.getTimeLeftMs(now) <= 0) {
      this._end(OVER_REASON.TIME, now);
      return { result: 'ignored', reason: 'time-up' };
    }
    if (this.hasLevelTimer && active >= this.levelDeadline) {
      this._handleLevelTimeout(now);
      return { result: 'ignored', reason: 'time-up' };
    }

    if (index === this.board.targetIndex) return this._handleCorrect(index, now, active);
    return this._handleWrong(index, now, active);
  }

  _handleCorrect(index, now, active) {
    const reactionMs = Math.max(0, Math.round(active - this.levelStartedAt));
    const scoredLevel = this.level;

    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.correct += 1;
    this.reactions.push(reactionMs);

    const breakdown = ScoreManager.calculateCorrect({
      level: scoredLevel,
      comboStreak: this.combo,
      reactionMs,
      modeMultiplier: this.mode.scoreMultiplier,
    });
    this.score += breakdown.gained;

    const payload = {
      index,
      level: scoredLevel,
      reactionMs,
      gained: breakdown.gained,
      breakdown,
      combo: this.combo,
      score: this.score,
      board: this.board,
    };

    // 生存模式：每通过 N 关奖励 1 条生命（不超过上限）
    let lifeGained = false;
    if (this.mode.lifeBonusEvery && scoredLevel % this.mode.lifeBonusEvery === 0 && this.lives < this.maxLives) {
      this.lives += 1;
      lifeGained = true;
    }

    if (this.mode.totalLevels && scoredLevel >= this.mode.totalLevels) {
      this.pendingEndReason = OVER_REASON.CLEARED;
    } else {
      this.pendingEndReason = null;
    }

    this.phase = PHASE.TRANSITION;
    this.phaseUntil = active + this.correctLockMs;

    this.bus.emit('correct', payload);
    if (lifeGained) this.bus.emit('lifeGained', { lives: this.lives, level: scoredLevel });

    return {
      result: 'correct',
      gained: breakdown.gained,
      breakdown,
      reactionMs,
      combo: this.combo,
      targetIndex: payload.board.targetIndex,
    };
  }

  _handleWrong(index, now, active) {
    this.combo = 0;
    this.wrong += 1;

    let livesLost = 0;
    if (this.hasLives) {
      livesLost = 1;
      this.lives = Math.max(0, this.lives - 1);
    }

    let timePenaltyMs = 0;
    if (this.hasOverallTimer) {
      timePenaltyMs = ScoreManager.wrongTimePenalty(this.mode);
      this.penaltyTotalMs += timePenaltyMs;
      if (this.getTimeLeftMs(now) < 0) {
        // 允许为负，getTimeLeftMs 会钳制为 0；保留实际扣除值供 UI 展示
      }
    }

    let endReason = null;
    if (this.hasLives && this.lives <= 0) endReason = OVER_REASON.LIVES;
    else if (this.hasOverallTimer && this.getTimeLeftMs(now) <= 0) endReason = OVER_REASON.TIME;

    this.pendingEndReason = endReason;
    this._pendingTimeoutRegen = false;
    this.phase = PHASE.FEEDBACK;
    this.phaseUntil = active + this.wrongLockMs;

    this.bus.emit('wrong', {
      index,
      targetIndex: this.board.targetIndex,
      livesLost,
      lives: this.lives,
      timePenaltyMs,
      combo: 0,
      board: this.board,
    });

    return { result: 'wrong', livesLost, timePenaltyMs, lives: this.lives, targetIndex: this.board.targetIndex };
  }

  _handleLevelTimeout(now) {
    this.combo = 0;
    this.timeouts += 1;
    let livesLost = 0;
    if (this.hasLives) {
      livesLost = 1;
      this.lives = Math.max(0, this.lives - 1);
    }
    const endReason = this.hasLives && this.lives <= 0 ? OVER_REASON.LIVES : null;

    this.pendingEndReason = endReason;
    this._pendingTimeoutRegen = !endReason;
    this.phase = PHASE.FEEDBACK;
    this.phaseUntil = this._activeNow(now) + (this.mode.timeoutFeedbackMs ?? TIMING.TIMEOUT_FEEDBACK_MS);

    this.bus.emit('timeout', {
      livesLost,
      lives: this.lives,
      targetIndex: this.board?.targetIndex ?? -1,
      board: this.board,
    });
  }

  /* ---------------------------- 状态推进 ---------------------------- */

  _resolveLockedPhase(now) {
    if (this.pendingEndReason) {
      this._end(this.pendingEndReason, now);
      return;
    }

    if (this.phase === PHASE.TRANSITION) {
      // 通过一关，进入下一关
      this._beginLevel(this.level + 1, now);
      this.bus.emit('level', { level: this.level, board: this.board });
      return;
    }

    // FEEDBACK 结束
    if (this.phase === PHASE.FEEDBACK) {
      if (this._pendingTimeoutRegen) {
        // 超时后同一关换一道新题，并重置该关倒计时
        this._pendingTimeoutRegen = false;
        this._generateBoard(this.level);
        this._startLevelClock(now);
        this.bus.emit('level', { level: this.level, board: this.board, regenerated: true });
      }
      this.phase = PHASE.PLAYING;
      this.phaseUntil = null;
    }
  }

  _beginLevel(level, now) {
    this.level = level;
    this.phase = PHASE.PLAYING;
    this.phaseUntil = null;
    this._generateBoard(level);
    this._startLevelClock(now);
    this.pendingEndReason = null;
  }

  _startLevelClock(now) {
    const active = this._activeNow(now);
    this.levelStartedAt = active;
    if (this.hasLevelTimer) {
      this.levelTimeLimitMs = Math.max(0, this.mode.timeForLevel(this.level) * 1000);
      this.levelDeadline = active + this.levelTimeLimitMs;
    } else {
      this.levelTimeLimitMs = null;
      this.levelDeadline = null;
    }
  }

  _generateBoard(level) {
    const attempt = this._levelAttempts.get(level) ?? 0;
    const rng = createRng(`${this.baseSeed}:level:${level}:attempt:${attempt}`);
    this._levelAttempts.set(level, attempt + 1);
    this.board = LevelGenerator.generate({
      mode: this.mode,
      level,
      rng,
      context: this.context,
    });
    this.levelNumber = Math.max(this.levelNumber, level);
    return this.board;
  }

  _end(reason, now) {
    if (this.phase === PHASE.OVER) return;
    const active = this._activeNow(now);
    this.phase = PHASE.OVER;
    this.pendingEndReason = reason;
    this.paused = false;

    const reactionTotal = this.reactions.reduce((sum, v) => sum + v, 0);
    this.endedSession = {
      modeId: this.mode.id,
      seed: this.baseSeed,
      dateKey: this.dateKey,
      reason,
      cleared: reason === OVER_REASON.CLEARED,
      score: this.score,
      level: this.level,
      levelsCleared: this.correct,
      correct: this.correct,
      wrong: this.wrong,
      timeouts: this.timeouts,
      bestCombo: this.bestCombo,
      lives: this.lives,
      maxLives: this.maxLives,
      avgReactionMs: this.correct > 0 ? Math.round(reactionTotal / this.correct) : 0,
      reactionTotalMs: reactionTotal,
      elapsedMs: Math.max(0, Math.round(active)),
      durationMs: this.hasOverallTimer ? this.mode.durationMs : Math.max(0, Math.round(active)),
      timeoutsIncludedInMistakes: true,
    };
    this.bus.emit('over', this.endedSession);
  }

  /* ---------------------------- 查询 ---------------------------- */

  _activeNow(now) {
    let elapsed = now - this.startedAt - this.totalPausedMs;
    if (this.paused) elapsed -= now - this.pausedAt;
    return elapsed;
  }

  /**
   * 当前生效的倒计时（毫秒）：
   * - 限时模式：总时长 - 已用活跃时间 - 错误惩罚；钳制到 0
   * - 极限模式：单关剩余时间；钳制到 0
   * - 其他模式：null
   */
  getTimeLeftMs(now = this._now()) {
    if (this.phase === PHASE.IDLE || this.startedAt === null) {
      return this.hasOverallTimer ? this.mode.durationMs : null;
    }
    const active = this._activeNow(now);
    if (this.hasOverallTimer) {
      return Math.max(0, this.mode.durationMs - active - this.penaltyTotalMs);
    }
    if (this.hasLevelTimer) {
      if (this.levelDeadline === null) return null;
      return Math.max(0, this.levelDeadline - active);
    }
    return null;
  }

  getSnapshot(now = this._now()) {
    const reactionTotal = this.reactions.reduce((sum, v) => sum + v, 0);
    return {
      modeId: this.mode.id,
      phase: this.phase,
      paused: this.paused,
      level: this.level,
      levelsCleared: this.correct,
      lives: this.lives,
      maxLives: this.maxLives,
      hasLives: this.hasLives,
      score: this.score,
      combo: this.combo,
      bestCombo: this.bestCombo,
      correct: this.correct,
      wrong: this.wrong,
      timeouts: this.timeouts,
      avgReactionMs: this.correct > 0 ? Math.round(reactionTotal / this.correct) : 0,
      timeLeftMs: this.getTimeLeftMs(now),
      levelTimeLimitMs: this.levelTimeLimitMs,
      hasOverallTimer: this.hasOverallTimer,
      hasLevelTimer: this.hasLevelTimer,
      totalLevels: this.mode.totalLevels ?? null,
      board: this.board,
    };
  }
}
