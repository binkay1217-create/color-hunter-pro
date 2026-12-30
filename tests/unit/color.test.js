import { describe, it, expect } from 'vitest';
import {
  MIN_TILE_DELTA,
  deltaEHex,
  deltaEOkLab,
  generateTileColors,
  hexToOklab,
  hexToRgb,
  oklabToSrgbMapped,
  oklchToHex,
  oklchToOklab,
  relativeLuminance,
  contrastRatio,
  rgbToHex,
} from '../../src/core/color.js';
import { createRng } from '../../src/core/rng.js';

const HEX_RE = /^#[0-9A-F]{6}$/;

describe('OKLCH / OKLab ↔ sRGB 转换', () => {
  it('纯红 #FF0000 的 OKLab 值与参考实现一致', () => {
    const lab = hexToOklab('#FF0000');
    expect(lab.L).toBeCloseTo(0.62796, 3);
    expect(lab.a).toBeCloseTo(0.22486, 3);
    expect(lab.b).toBeCloseTo(0.12585, 3);
  });

  it('白色与黑色的 OKLab 亮度分别为 1 与 0', () => {
    expect(hexToOklab('#FFFFFF').L).toBeCloseTo(1, 4);
    expect(hexToOklab('#000000').L).toBeCloseTo(0, 4);
  });

  it('在 sRGB 色域内的颜色：hex → OKLab → hex 可无损还原', () => {
    const samples = ['#FF0000', '#00FF00', '#0000FF', '#15BB85', '#A38CC4', '#FF9F1C', '#123456', '#FEDCBA', '#808080'];
    for (const hex of samples) {
      const lab = hexToOklab(hex);
      const mapped = oklabToSrgbMapped(lab);
      expect(mapped.hex).toBe(hex);
    }
  });

  it('超出 sRGB 色域的高彩度颜色会被映射回合法 HEX，且不再越界', () => {
    for (const C of [0.3, 0.4, 0.5]) {
      for (let h = 0; h < 360; h += 23) {
        const hex = oklchToHex(0.7, C, h);
        expect(hex).toMatch(HEX_RE);
        // 对映射后的颜色再次映射应保持不变（已在色域内）
        expect(oklabToSrgbMapped(hexToOklab(hex)).hex).toBe(hex);
      }
    }
  });

  it('相同颜色色差为 0，黑白感知色差约等于 1', () => {
    expect(deltaEHex('#15BB85', '#15BB85')).toBe(0);
    expect(deltaEHex('#000000', '#FFFFFF')).toBeCloseTo(1, 3);
    expect(deltaEOkLab(hexToOklab('#000000'), hexToOklab('#FFFFFF'))).toBeCloseTo(1, 3);
  });

  it('rgbToHex 与 hexToRgb 互相转换正确并钳制越界值', () => {
    expect(rgbToHex({ r: 1, g: 0.5, b: 0 })).toBe('#FF8000');
    expect(rgbToHex({ r: 2, g: -1, b: 0.5 })).toBe('#FF0080');
    expect(hexToRgb('#abc')).toEqual({ r: 170, g: 187, b: 204 });
  });

  it('相对亮度与对比度符合 WCAG 定义', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });
});

describe('generateTileColors（基础色 + 唯一异色）', () => {
  const deltas = [0.2, 0.14, 0.1, 0.06, 0.05, 0.042];

  it('所有目标色差下都生成两个不同的合法 HEX，且实际色差不低于安全下限', () => {
    for (const d of deltas) {
      for (let i = 0; i < 120; i++) {
        const c = generateTileColors(createRng(`delta-${d}-${i}`), d);
        expect(c.baseHex).toMatch(HEX_RE);
        expect(c.oddHex).toMatch(HEX_RE);
        expect(c.oddHex).not.toBe(c.baseHex);
        const actual = deltaEHex(c.baseHex, c.oddHex);
        expect(actual).toBeGreaterThanOrEqual(MIN_TILE_DELTA - 1e-9);
        expect(actual).toBeGreaterThanOrEqual(0.0419);
        // 返回的 actualDelta 与对最终 HEX 的独立复算一致（量化误差内）
        expect(Math.abs(actual - c.actualDelta)).toBeLessThan(0.002);
      }
    }
  });

  it('实际色差围绕目标值，不会离谱地偏大或偏小', () => {
    for (const d of deltas) {
      let sum = 0;
      let min = Infinity;
      let max = 0;
      for (let i = 0; i < 100; i++) {
        const c = generateTileColors(createRng(`range-${d}-${i}`), d);
        const actual = deltaEHex(c.baseHex, c.oddHex);
        sum += actual;
        min = Math.min(min, actual);
        max = Math.max(max, actual);
      }
      const avg = sum / 100;
      expect(avg).toBeGreaterThan(d * 0.9);
      expect(avg).toBeLessThan(d * 1.2 + 0.012);
      expect(min).toBeGreaterThanOrEqual(Math.min(d, MIN_TILE_DELTA) * 0.82);
      expect(max).toBeLessThan(d * 2.4 + 0.03);
    }
  });

  it('目标色差低于安全下限时自动抬升到 MIN_TILE_DELTA 以上', () => {
    for (let i = 0; i < 60; i++) {
      const c = generateTileColors(createRng(`floor-${i}`), 0.005);
      expect(c.targetDelta).toBe(MIN_TILE_DELTA);
      expect(deltaEHex(c.baseHex, c.oddHex)).toBeGreaterThanOrEqual(MIN_TILE_DELTA - 1e-9);
    }
  });

  it('基础色明亮且有一定彩度：在深色背景上足够醒目', () => {
    for (let i = 0; i < 200; i++) {
      const c = generateTileColors(createRng(`base-${i}`), 0.08);
      const lab = hexToOklab(c.baseHex);
      const chroma = Math.sqrt(lab.a ** 2 + lab.b ** 2);
      expect(lab.L).toBeGreaterThanOrEqual(0.55);
      expect(lab.L).toBeLessThanOrEqual(0.84);
      expect(chroma).toBeGreaterThanOrEqual(0.07);
    }
  });

  it('异色亮度不会掉到近乎黑色，避免与深色背景混为一体', () => {
    for (let i = 0; i < 200; i++) {
      const c = generateTileColors(createRng(`odd-${i}`), 0.06);
      expect(hexToOklab(c.oddHex).L).toBeGreaterThan(0.3);
    }
  });

  it('相同随机种子得到完全相同的颜色（可复现）', () => {
    const a = generateTileColors(createRng('repro-seed'), 0.071);
    const b = generateTileColors(createRng('repro-seed'), 0.071);
    expect(a.baseHex).toBe(b.baseHex);
    expect(a.oddHex).toBe(b.oddHex);
    expect(a.actualDelta).toBe(b.actualDelta);
  });

  it('不同种子产生足够多样的基础色，而非固定几种', () => {
    const set = new Set();
    for (let i = 0; i < 60; i++) set.add(generateTileColors(createRng(`variety-${i}`), 0.12).baseHex);
    expect(set.size).toBeGreaterThan(40);
  });

  it('色差目标值在色相/明度/彩度方向上都可能发生变化', () => {
    let hueShifts = 0;
    let lightShifts = 0;
    let chromaShifts = 0;
    for (let i = 0; i < 120; i++) {
      const c = generateTileColors(createRng(`dir-${i}`), 0.08);
      const dL = Math.abs(c.oddOklch.L - c.baseOklch.L);
      const dC = Math.abs(c.oddOklch.C - c.baseOklch.C);
      let dH = Math.abs(c.oddOklch.h - c.baseOklch.h);
      if (dH > 180) dH = 360 - dH;
      if (dH > 3) hueShifts++;
      if (dL > 0.01) lightShifts++;
      if (dC > 0.008) chromaShifts++;
    }
    expect(hueShifts).toBeGreaterThan(30);
    expect(lightShifts).toBeGreaterThan(30);
    expect(chromaShifts).toBeGreaterThan(10);
  });

  it('oklchToOklab 与 oklabToSrgbMapped 可组合出合法颜色', () => {
    const hex = oklchToHex(0.7, 0.12, 145);
    expect(hex).toMatch(HEX_RE);
    const lab = oklabToSrgbMapped(oklchToOklab(0.7, 0.12, 145)).lab;
    expect(Math.abs(deltaEOkLab(lab, hexToOklab(hex)))).toBeLessThan(0.002);
  });
});
