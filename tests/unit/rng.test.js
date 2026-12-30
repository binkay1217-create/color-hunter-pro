import { describe, it, expect } from 'vitest';
import { createRng, hashString, mulberry32, randomSeed } from '../../src/core/rng.js';

describe('伪随机数与种子', () => {
  it('hashString 对相同输入稳定，对不同输入基本不碰撞', () => {
    expect(hashString('color-hunter')).toBe(hashString('color-hunter'));
    expect(hashString('2026-12-30')).not.toBe(hashString('2026-12-31'));
    const set = new Set();
    for (let i = 0; i < 500; i++) set.add(hashString(`seed-${i}`));
    expect(set.size).toBe(500);
  });

  it('mulberry32 输出落在 [0, 1)，且相同种子序列一致', () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 50; i++) {
      const x = a();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      expect(x).toBe(b());
    }
  });

  it('createRng 同种子同序列，不同种子不同序列', () => {
    const seq = (seed) => Array.from({ length: 20 }, createRng(seed));
    expect(seq('daily:2026-12-30')).toEqual(seq('daily:2026-12-30'));
    expect(seq('daily:2026-12-30')).not.toEqual(seq('daily:2026-12-31'));
    expect(seq(42)).toEqual(seq(42));
  });

  it('int(min, maxExclusive) 始终落在范围内并覆盖全区间', () => {
    const rng = createRng('int-test');
    const seen = new Set();
    for (let i = 0; i < 500; i++) {
      const v = rng.int(3, 8);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThan(8);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6, 7]);
  });

  it('pick 与 range 工作正常', () => {
    const rng = createRng('pick-test');
    const arr = ['a', 'b', 'c'];
    for (let i = 0; i < 30; i++) expect(arr).toContain(rng.pick(arr));
    for (let i = 0; i < 30; i++) {
      const v = rng.range(-2, 5);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThan(5);
    }
  });

  it('randomSeed 生成带前缀的唯一字符串', () => {
    const a = randomSeed('run');
    const b = randomSeed('run');
    expect(a.startsWith('run:')).toBe(true);
    expect(a).not.toBe(b);
  });
});
