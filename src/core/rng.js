/**
 * 可复现的伪随机数工具。
 * 每日挑战、自动化测试都依赖同一 seed 产生同一序列。
 */

/** xmur3 字符串哈希 → 32 位种子 */
export function hashString(str) {
  let h = 1779033703 ^ String(str).length;
  for (let i = 0; i < String(str).length; i++) {
    h = Math.imul(h ^ String(str).charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** mulberry32：快速、无状态、可复现 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 将任意字符串/数字转换为 { next, int, pick, seed } 的 RNG 对象。
 */
export function createRng(seedInput) {
  const seed = typeof seedInput === 'number' ? seedInput >>> 0 : hashString(seedInput);
  const next = mulberry32(seed);
  const rng = () => next();
  rng.seed = seed;
  rng.int = (min, maxExclusive) => min + Math.floor(next() * (maxExclusive - min));
  rng.pick = (arr) => arr[Math.floor(next() * arr.length)];
  rng.range = (min, max) => min + next() * (max - min);
  return rng;
}

/** 生成非确定性种子（用于普通对局） */
export function randomSeed(prefix = 'run') {
  const rand = Math.floor(Math.random() * 0xffffffff).toString(36);
  return `${prefix}:${Date.now().toString(36)}:${rand}`;
}
