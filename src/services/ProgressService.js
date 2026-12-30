import { getRankFromData, computeRankPoints, getRankInfo, RANKS } from '../core/RankSystem.js';
import { MODE_IDS } from '../core/constants.js';
import { ACHIEVEMENTS } from '../achievements/definitions.js';
import { createEmptyDailyEntry } from '../storage/defaults.js';

const PLAYABLE_RECORD_KEYS = ['classic', 'timeAttack', 'survival', 'extreme'];
const MIN_AVG_REACTION_SAMPLE = 5;

/**
 * 进度服务：负责把一局游戏结果写入存档、判定新纪录、解锁成就、计算段位变化。
 * 所有写入都通过 StorageManager 完成，刷新页面后数据仍在。
 */
export class ProgressService {
  constructor(storage, now = () => Date.now()) {
    this.storage = storage;
    this._now = now;
  }

  get data() {
    return this.storage.getData();
  }

  /** 已解锁成就数量 */
  unlockedCount() {
    return Object.keys(this.data.achievements).length;
  }

  /** 当前段位信息 */
  getRank() {
    return getRankFromData(this.data, this.unlockedCount());
  }

  /** 某模式的历史记录（每日挑战返回按日期聚合的概要） */
  getModeRecord(modeId) {
    if (modeId === MODE_IDS.DAILY) {
      const days = Object.keys(this.data.daily);
      let bestScore = 0;
      let clearedDays = 0;
      for (const day of Object.values(this.data.daily)) {
        bestScore = Math.max(bestScore, day.bestScore);
        if (day.cleared) clearedDays += 1;
      }
      return { games: this.data.totals.dailyGames, bestScore, bestLevel: days.length, clearedDays };
    }
    return this.data.records[modeId] ?? null;
  }

  /**
   * 记录一局已结束的游戏（session 来自 GameEngine 的 over 事件）。
   * @returns {{
   *   newRecords:{score:boolean, level:boolean, combo:boolean, daily:boolean},
   *   unlocked:Array<object>, rankBefore:object, rankAfter:object, rankUp:boolean,
   *   pointsGained:number, dailyBest:object|null
   * }}
   */
  recordGame(session) {
    if (!session || !session.modeId) throw new Error('ProgressService.recordGame: invalid session');
    const isDaily = session.modeId === MODE_IDS.DAILY;
    const isPlayable = PLAYABLE_RECORD_KEYS.includes(session.modeId);
    // 先校验再写入，避免非法入参污染累计数据
    if (!isDaily && !isPlayable) throw new Error(`ProgressService.recordGame: unknown mode ${session.modeId}`);
    if (isDaily && !session.dateKey) throw new Error('ProgressService.recordGame: daily session requires dateKey');

    const data = this.data;
    const now = this._now();
    const rankBefore = this.getRank();
    const newRecords = { score: false, level: false, combo: false, daily: false };
    const totals = data.totals;

    totals.games += 1;
    totals.correct += session.correct;
    totals.wrong += session.wrong;
    totals.timeouts += session.timeouts ?? 0;
    totals.score += session.score;
    totals.timePlayedMs += session.elapsedMs ?? 0;
    if (session.modeId === MODE_IDS.DAILY) totals.dailyGames += 1;
    data.meta.lastPlayedAt = now;

    let dailyBest = null;

    if (isDaily) {
      const dateKey = session.dateKey;
      const prev = data.daily[dateKey] ?? createEmptyDailyEntry();
      const entry = { ...prev, attempts: prev.attempts + 1, lastPlayedAt: now };

      if (session.score > prev.bestScore) {
        newRecords.daily = true;
        newRecords.score = true;
        entry.bestScore = session.score;
        // 最佳关卡/连击与最佳分数相互独立，只增不减
        entry.bestLevel = Math.max(prev.bestLevel, session.levelsCleared);
        entry.bestCombo = Math.max(prev.bestCombo, session.bestCombo);
        entry.correct = session.correct;
        entry.wrong = session.wrong;
        entry.bestAvgReactionMs = session.avgReactionMs;
      } else {
        // 分数未刷新时仍保留更有意义的关卡/连击纪录
        entry.bestLevel = Math.max(prev.bestLevel, session.levelsCleared);
        entry.bestCombo = Math.max(prev.bestCombo, session.bestCombo);
      }
      if (session.levelsCleared > prev.bestLevel) newRecords.level = true;
      if (session.bestCombo > prev.bestCombo) newRecords.combo = true;
      entry.cleared = prev.cleared || Boolean(session.cleared);
      data.daily[dateKey] = entry;
      dailyBest = entry;
    } else {
      const record = data.records[session.modeId];
      record.games += 1;
      record.totalCorrect += session.correct;
      record.totalWrong += session.wrong;
      record.totalTimeMs += session.elapsedMs ?? 0;

      if (session.score > record.bestScore) {
        record.bestScore = session.score;
        newRecords.score = true;
      }
      if (session.levelsCleared > record.bestLevel) {
        record.bestLevel = session.levelsCleared;
        newRecords.level = true;
      }
      if (session.bestCombo > record.bestCombo) {
        record.bestCombo = session.bestCombo;
        newRecords.combo = true;
      }
      if (session.correct >= MIN_AVG_REACTION_SAMPLE && session.avgReactionMs > 0) {
        if (record.bestAvgReactionMs === 0 || session.avgReactionMs < record.bestAvgReactionMs) {
          record.bestAvgReactionMs = session.avgReactionMs;
        }
      }
    }

    // 成就判定（必须在数据合并之后，使用最新的 records / totals）
    const unlocked = this._unlockAchievements(session, now);

    this.storage.save();

    const rankAfter = getRankFromData(data, Object.keys(data.achievements).length);
    return {
      newRecords,
      unlocked,
      rankBefore,
      rankAfter,
      rankUp: rankAfter.index > rankBefore.index,
      pointsGained: rankAfter.points - rankBefore.points,
      dailyBest,
    };
  }

  _rankIndexOptimistic(data, unlockedCount) {
    const points = computeRankPoints(data, unlockedCount + 1);
    return getRankInfo(points).index;
  }

  _unlockAchievements(session, now) {
    const data = this.data;
    const unlockedNow = [];
    const unlockedCount = Object.keys(data.achievements).length;
    const ctx = {
      data,
      session,
      unlockedCount,
      rankIndexOptimistic: this._rankIndexOptimistic(data, unlockedCount),
    };

    for (const def of ACHIEVEMENTS) {
      if (data.achievements[def.id]) continue;
      const [current, target] = def.progress(ctx);
      if (current >= target) {
        data.achievements[def.id] = { unlockedAt: now };
        unlockedNow.push({ ...def, unlockedAt: now });
      }
    }
    return unlockedNow;
  }

  /**
   * 返回全部成就的展示状态（用于成就页与测试）。
   * @param {object|null} session 当前会话（可选，用于展示“本局可解锁”的进度）
   */
  getAchievementStates(session = null) {
    const data = this.data;
    const unlockedCount = Object.keys(data.achievements).length;
    const ctx = {
      data,
      session,
      unlockedCount,
      rankIndexOptimistic: this._rankIndexOptimistic(data, unlockedCount),
    };
    return ACHIEVEMENTS.map((def) => {
      const unlockedAt = data.achievements[def.id]?.unlockedAt ?? null;
      let [current, target] = def.progress(ctx);
      if (unlockedAt) current = target;
      current = Math.max(0, Math.min(current, target));
      return {
        ...def,
        unlocked: Boolean(unlockedAt),
        unlockedAt,
        current,
        target,
        ratio: target > 0 ? Math.min(1, current / target) : 0,
      };
    });
  }

  /** 首页展示用的概要数据 */
  getHomeSummary() {
    const data = this.data;
    const recordKeys = PLAYABLE_RECORD_KEYS;
    let bestLevel = 0;
    let bestScore = 0;
    let bestCombo = 0;
    for (const key of recordKeys) {
      bestLevel = Math.max(bestLevel, data.records[key].bestLevel);
      bestScore = Math.max(bestScore, data.records[key].bestScore);
      bestCombo = Math.max(bestCombo, data.records[key].bestCombo);
    }
    for (const day of Object.values(data.daily)) {
      bestCombo = Math.max(bestCombo, day.bestCombo ?? 0);
      bestScore = Math.max(bestScore, day.bestScore ?? 0);
      bestLevel = Math.max(bestLevel, day.bestLevel ?? 0);
    }
    const rank = this.getRank();
    return {
      bestLevel,
      bestScore,
      bestCombo,
      rank,
      rankPoints: rank.points,
      gamesPlayed: data.totals.games,
      achievementsUnlocked: this.unlockedCount(),
      achievementsTotal: ACHIEVEMENTS.length,
    };
  }
}

export { RANKS };
