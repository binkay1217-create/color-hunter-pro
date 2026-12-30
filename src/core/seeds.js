/** 每日挑战基础种子：仅由本地日期决定；引擎再按 level / attempt 派生子种子 */
export function buildDailyBaseSeed(dateKey) {
  return `color-hunter-pro:daily:${dateKey}`;
}

/** 每日挑战某一关的完整种子（用于测试与排查） */
export function buildDailySeed(dateKey, level, attempt = 0) {
  return `${buildDailyBaseSeed(dateKey)}:level:${level}:attempt:${attempt}`;
}

/** 普通对局种子：随机，但可复现（记录在会话中便于排查） */
export function buildRunSeed(modeId, random = Math.random, now = Date.now()) {
  const rand = Math.floor(random() * 0xffffffff).toString(36);
  return `color-hunter-pro:${modeId}:${now.toString(36)}:${rand}`;
}
