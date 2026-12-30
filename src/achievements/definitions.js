/**
 * 成就定义：全部依据真实游戏数据解锁，无装饰性假成就。
 *
 * ctx = { data, session, unlockedCount, rankIndexOptimistic }
 * progress(ctx) 返回 [当前值, 目标值]；当前值 ≥ 目标值即解锁。
 * 一旦解锁会写入存档，不会因为后续成绩变化而重新锁定。
 */

const ALL_RECORD_KEYS = ['classic', 'timeAttack', 'survival', 'extreme'];

export function bestComboAcross(data) {
  let best = 0;
  for (const key of ALL_RECORD_KEYS) {
    best = Math.max(best, data.records[key]?.bestCombo ?? 0);
  }
  for (const day of Object.values(data.daily ?? {})) {
    best = Math.max(best, day.bestCombo ?? 0);
  }
  return best;
}

function mistakesOf(session) {
  return (session?.wrong ?? 0) + (session?.timeouts ?? 0);
}

export const ACHIEVEMENTS = Object.freeze([
  {
    id: 'first_clear',
    name: '初出茅庐',
    desc: '完成第一关，迈出成为色彩猎手的第一步。',
    hint: '任意模式通过 1 关',
    icon: 'sparkles',
    tier: 'bronze',
    progress: ({ data }) => [Math.min(data.totals.correct, 1), 1],
  },
  {
    id: 'combo_5',
    name: '连击达人',
    desc: '在单局游戏中达成 5 连击。',
    hint: '单局连击达到 5',
    icon: 'bolt',
    tier: 'bronze',
    progress: ({ data }) => [Math.min(bestComboAcross(data), 5), 5],
  },
  {
    id: 'combo_10',
    name: '十连超神',
    desc: '在单局游戏中达成 10 连击，手感火热。',
    hint: '单局连击达到 10',
    icon: 'flame',
    tier: 'silver',
    progress: ({ data }) => [Math.min(bestComboAcross(data), 10), 10],
  },
  {
    id: 'combo_20',
    name: '连击宗师',
    desc: '在单局游戏中达成 20 连击，节奏完全在你手中。',
    hint: '单局连击达到 20',
    icon: 'crown',
    tier: 'gold',
    progress: ({ data }) => [Math.min(bestComboAcross(data), 20), 20],
  },
  {
    id: 'classic_10',
    name: '观察大师',
    desc: '在经典模式中通过第 10 关。',
    hint: '经典模式最高关卡 ≥ 10',
    icon: 'eye',
    tier: 'silver',
    progress: ({ data }) => [Math.min(data.records.classic.bestLevel, 10), 10],
  },
  {
    id: 'classic_25',
    name: '鹰眼初成',
    desc: '在经典模式中通过第 25 关，细微色差也难不倒你。',
    hint: '经典模式最高关卡 ≥ 25',
    icon: 'target',
    tier: 'gold',
    progress: ({ data }) => [Math.min(data.records.classic.bestLevel, 25), 25],
  },
  {
    id: 'time_first',
    name: '挑战者',
    desc: '完整进行一局限时模式（倒计时结束）。',
    hint: '完成 1 局限时模式',
    icon: 'clock',
    tier: 'bronze',
    progress: ({ data }) => [Math.min(data.records.timeAttack.games, 1), 1],
  },
  {
    id: 'time_1500',
    name: '时间掌控者',
    desc: '在限时模式中单局得分达到 1500。',
    hint: '限时模式单局 ≥ 1500 分',
    icon: 'gauge',
    tier: 'silver',
    progress: ({ data }) => [Math.min(data.records.timeAttack.bestScore, 1500), 1500],
  },
  {
    id: 'time_3000',
    name: '极速风暴',
    desc: '在限时模式中单局得分达到 3000。',
    hint: '限时模式单局 ≥ 3000 分',
    icon: 'rocket',
    tier: 'epic',
    progress: ({ data }) => [Math.min(data.records.timeAttack.bestScore, 3000), 3000],
  },
  {
    id: 'survival_10',
    name: '生存专家',
    desc: '在生存模式中通过第 10 关。',
    hint: '生存模式最高关卡 ≥ 10',
    icon: 'heart',
    tier: 'silver',
    progress: ({ data }) => [Math.min(data.records.survival.bestLevel, 10), 10],
  },
  {
    id: 'survival_20',
    name: '不死鸟',
    desc: '在生存模式中通过第 20 关，浴火重生。',
    hint: '生存模式最高关卡 ≥ 20',
    icon: 'shield',
    tier: 'gold',
    progress: ({ data }) => [Math.min(data.records.survival.bestLevel, 20), 20],
  },
  {
    id: 'extreme_8',
    name: '极限玩家',
    desc: '在极限模式中通过第 8 关。',
    hint: '极限模式最高关卡 ≥ 8',
    icon: 'flame',
    tier: 'silver',
    progress: ({ data }) => [Math.min(data.records.extreme.bestLevel, 8), 8],
  },
  {
    id: 'extreme_15',
    name: '极限之巅',
    desc: '在极限模式中通过第 15 关，读秒与密集网格都无法阻挡你。',
    hint: '极限模式最高关卡 ≥ 15',
    icon: 'crown',
    tier: 'epic',
    progress: ({ data }) => [Math.min(data.records.extreme.bestLevel, 15), 15],
  },
  {
    id: 'daily_first',
    name: '每日打卡',
    desc: '完成一次每日挑战。',
    hint: '完成 1 次每日挑战',
    icon: 'calendar',
    tier: 'bronze',
    progress: ({ data }) => [Math.min(data.totals.dailyGames, 1), 1],
  },
  {
    id: 'daily_7',
    name: '七日之约',
    desc: '在 7 个不同的日期完成每日挑战。',
    hint: '累计完成 7 天每日挑战',
    icon: 'calendarCheck',
    tier: 'gold',
    progress: ({ data }) => [Math.min(Object.keys(data.daily).length, 7), 7],
  },
  {
    id: 'games_10',
    name: '百炼成钢',
    desc: '累计完成 10 局游戏（含全部模式）。',
    hint: '累计完成 10 局游戏',
    icon: 'layers',
    tier: 'bronze',
    progress: ({ data }) => [Math.min(data.totals.games, 10), 10],
  },
  {
    id: 'score_10000',
    name: '万分猎手',
    desc: '历史累计得分达到 10000 分。',
    hint: '累计得分 ≥ 10000',
    icon: 'star',
    tier: 'silver',
    progress: ({ data }) => [Math.min(data.totals.score, 10000), 10000],
  },
  {
    id: 'flawless',
    name: '稳如磐石',
    desc: '单局答对至少 15 题且全程零失误（点错与超时均为 0）。',
    hint: '单局 ≥ 15 题且零失误',
    icon: 'shield',
    tier: 'gold',
    progress: ({ session }) => {
      if (!session || mistakesOf(session) > 0) return [0, 15];
      return [Math.min(session.correct, 15), 15];
    },
  },
  {
    id: 'lightning',
    name: '闪电之眼',
    desc: '单局答对至少 10 题，且平均反应时间不超过 0.90 秒。',
    hint: '单局 ≥ 10 题且平均反应 ≤ 0.90s',
    icon: 'zap',
    tier: 'gold',
    progress: ({ session }) => {
      if (!session || session.correct < 10 || session.avgReactionMs > 900) return [0, 10];
      return [Math.min(session.correct, 10), 10];
    },
  },
  {
    id: 'perfect_time',
    name: '完美限时',
    desc: '在限时模式中单局零失误并答对至少 10 题。',
    hint: '限时模式 ≥ 10 题且零失误',
    icon: 'medal',
    tier: 'epic',
    progress: ({ session }) => {
      if (!session || session.modeId !== 'timeAttack' || mistakesOf(session) > 0) return [0, 10];
      return [Math.min(session.correct, 10), 10];
    },
  },
  {
    id: 'rank_pro',
    name: 'PRO 王者',
    desc: '段位分达到 1500，晋升 PRO 王者。',
    hint: '段位达到 PRO 王者',
    icon: 'crown',
    tier: 'epic',
    progress: ({ rankIndexOptimistic }) => [Math.min(rankIndexOptimistic, 7), 7],
  },
]);

export const ACHIEVEMENT_MAP = Object.freeze(
  Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a])),
);

export const TIER_LABELS = Object.freeze({
  bronze: '青铜',
  silver: '白银',
  gold: '黄金',
  epic: '史诗',
});
