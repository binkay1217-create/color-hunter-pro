/**
 * 段位系统：由真实历史成绩与成就计算“段位分”，再映射为 8 个成长称号。
 * 纯函数，便于测试与跨页面复用。
 */
export const RANKS = Object.freeze([
  { id: 'novice', name: '色彩新手', nameEn: 'ROOKIE', minPoints: 0, desc: '刚踏上色彩猎场，一切从第一眼开始。' },
  { id: 'apprentice', name: '观察学徒', nameEn: 'APPRENTICE', minPoints: 60, desc: '开始留意到别人忽略的细微差别。' },
  { id: 'hunter', name: '颜色猎手', nameEn: 'HUNTER', minPoints: 180, desc: '目光锐利，能在密集色块中锁定目标。' },
  { id: 'adept', name: '视觉达人', nameEn: 'ADEPT', minPoints: 380, desc: '稳定而迅速，色彩已不再是障碍。' },
  { id: 'expert', name: '色彩专家', nameEn: 'EXPERT', minPoints: 650, desc: '对色相与明度的变化了如指掌。' },
  { id: 'master', name: '色彩大师', nameEn: 'MASTER', minPoints: 950, desc: '再微小的偏移也逃不过你的眼睛。' },
  { id: 'legend', name: '传奇猎手', nameEn: 'LEGEND', minPoints: 1250, desc: '名字被写进猎场传说的高阶猎手。' },
  { id: 'pro', name: 'PRO 王者', nameEn: 'PRO KING', minPoints: 1500, desc: '色彩感知的顶点，PRO 之名当之无愧。' },
]);

/**
 * 计算段位分：
 *   经典最高关卡 × 12 + 生存最高关卡 × 15 + 极限最高关卡 × 20
 *   + 限时最高分 / 30 + 每日最佳分 / 50 + 已解锁成就数 × 8
 * 所有分项均取整，结果为确定值。
 */
export function computeRankPoints(data, achievementCount = 0) {
  const records = data?.records ?? {};
  const classicLevel = records.classic?.bestLevel ?? 0;
  const survivalLevel = records.survival?.bestLevel ?? 0;
  const extremeLevel = records.extreme?.bestLevel ?? 0;
  const timeScore = records.timeAttack?.bestScore ?? 0;

  let bestDaily = 0;
  const daily = data?.daily ?? {};
  for (const key of Object.keys(daily)) {
    if ((daily[key]?.bestScore ?? 0) > bestDaily) bestDaily = daily[key].bestScore;
  }

  return (
    classicLevel * 12 +
    survivalLevel * 15 +
    extremeLevel * 20 +
    Math.floor(timeScore / 30) +
    Math.floor(bestDaily / 50) +
    achievementCount * 8
  );
}

/**
 * 根据段位分得到完整段位信息。
 * @returns {{index:number, id:string, name:string, nameEn:string, desc:string, minPoints:number, points:number,
 *            next:object|null, pointsToNext:number, progress:number, isMax:boolean}}
 */
export function getRankInfo(points) {
  const p = Math.max(0, Math.floor(Number(points) || 0));
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (p >= RANKS[i].minPoints) index = i;
  }
  const current = RANKS[index];
  const next = RANKS[index + 1] ?? null;
  let progress = 1;
  let pointsToNext = 0;
  if (next) {
    const span = next.minPoints - current.minPoints;
    progress = Math.min(1, Math.max(0, (p - current.minPoints) / span));
    pointsToNext = next.minPoints - p;
  }
  return {
    index,
    ...current,
    points: p,
    next,
    pointsToNext,
    progress,
    isMax: !next,
  };
}

/** 根据存档计算段位信息 */
export function getRankFromData(data, achievementCount = 0) {
  return getRankInfo(computeRankPoints(data, achievementCount));
}
