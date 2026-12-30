/**
 * 颜色引擎：OKLCH / OKLab ↔ sRGB。
 *
 * 设计目标：
 * 1. 用感知均匀的 OKLab 欧氏距离控制色差，而不是不可靠的 RGB 差值；
 * 2. 生成的颜色必须落在 sRGB 色域内（通过降低彩度做 gamut mapping），
 *    保证在仅支持 sRGB 的 Canvas/WebView 上不会出现“浏览器自行裁剪导致色差消失”；
 * 3. 所有颜色最终以 #RRGGBB 输出，杜绝多个方块因格式/精度差异而“不同色”。
 */

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/** 允许的最小可辨识色差（OKLab 距离）。低于此值的题目不会生成。 */
export const MIN_TILE_DELTA = 0.042;

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c) {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

/** 线性 RGB 是否位于 sRGB 色域（带极小容差） */
function inGamut(lin, eps = 1e-4) {
  return (
    lin.r >= -eps && lin.r <= 1 + eps &&
    lin.g >= -eps && lin.g <= 1 + eps &&
    lin.b >= -eps && lin.b <= 1 + eps
  );
}

/** OKLab (L, a, b) → 线性 sRGB（可能越界） */
export function oklabToLinearRgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

/** 线性 sRGB → OKLab，输入分量 0..1（线性值） */
export function linearRgbToOklab(lr, lg, lb) {
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function hexToRgb(hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }) {
  const to = (v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

/** sRGB (0..255) → OKLab */
export function rgbToOklab({ r, g, b }) {
  return linearRgbToOklab(
    srgbToLinear(r / 255),
    srgbToLinear(g / 255),
    srgbToLinear(b / 255),
  );
}

export function hexToOklab(hex) {
  return rgbToOklab(hexToRgb(hex));
}

/** OKLab → OKLCH（C=0 时色相记为 0） */
export function oklabToOklch({ L, a, b }) {
  const C = Math.sqrt(a * a + b * b);
  let h = Math.atan2(b, a) * RAD2DEG;
  if (h < 0) h += 360;
  return { L, C, h: C < 1e-6 ? 0 : h };
}

export function oklchToOklab(L, C, h) {
  return { L, a: C * Math.cos(h * DEG2RAD), b: C * Math.sin(h * DEG2RAD) };
}

/**
 * OKLab → 带色域映射的 sRGB。
 * 若越界，则保持 L 和色相不变，二分降低彩度直到进入 sRGB 色域。
 * 返回 hex 与映射后的实际 OKLCH / OKLab。
 */
export function oklabToSrgbMapped({ L, a, b }) {
  const Lc = clamp01(L);
  let lin = oklabToLinearRgb(Lc, a, b);
  if (!inGamut(lin)) {
    const oklch = oklabToOklch({ L: Lc, a, b });
    let lo = 0;
    let hi = oklch.C;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      const test = oklabToLinearRgb(Lc, mid * Math.cos(oklch.h * DEG2RAD), mid * Math.sin(oklch.h * DEG2RAD));
      if (inGamut(test)) lo = mid;
      else hi = mid;
    }
    lin = oklabToLinearRgb(Lc, lo * Math.cos(oklch.h * DEG2RAD), lo * Math.sin(oklch.h * DEG2RAD));
  }
  const rgb = {
    r: Math.round(clamp01(linearToSrgb(clamp01(lin.r))) * 255),
    g: Math.round(clamp01(linearToSrgb(clamp01(lin.g))) * 255),
    b: Math.round(clamp01(linearToSrgb(clamp01(lin.b))) * 255),
  };
  const hex = rgbToHex({ r: rgb.r / 255, g: rgb.g / 255, b: rgb.b / 255 });
  const lab = rgbToOklab(rgb);
  return { hex, rgb, lab, oklch: oklabToOklch(lab) };
}

export function oklchToHex(L, C, h) {
  return oklabToSrgbMapped(oklchToOklab(L, C, h)).hex;
}

/** 两个 OKLab 颜色的欧氏距离（感知色差） */
export function deltaEOkLab(lab1, lab2) {
  const dL = lab1.L - lab2.L;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  return Math.sqrt(dL * dL + da * da + db * db);
}

/** 两个 HEX 颜色的 OKLab 感知色差 */
export function deltaEHex(hex1, hex2) {
  return deltaEOkLab(hexToOklab(hex1), hexToOklab(hex2));
}

/** 相对亮度（WCAG），用于海报/UI 的文字对比色选择 */
export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r / 255) + 0.7152 * srgbToLinear(g / 255) + 0.0722 * srgbToLinear(b / 255);
}

export function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

/* ------------------------------------------------------------------ */
/* 方块颜色生成                                                        */
/* ------------------------------------------------------------------ */

const BASE_ATTEMPTS = 48;
const ODD_ATTEMPTS = 96;

/**
 * 生成一组“基础色 + 唯一异色”。
 *
 * @param {() => number} rng 0..1 随机源
 * @param {number} targetDelta 期望的 OKLab 色差
 * @param {{ minDelta?: number }} [options]
 * @returns {{
 *   baseHex: string, oddHex: string, actualDelta: number, targetDelta: number,
 *   baseOklch: {L:number,C:number,h:number}, oddOklch: {L:number,C:number,h:number},
 *   attempts: number
 * }}
 */
export function generateTileColors(rng, targetDelta, options = {}) {
  const minDelta = Math.max(MIN_TILE_DELTA, options.minDelta ?? MIN_TILE_DELTA);
  const desired = Math.max(minDelta, targetDelta);

  // ---- 1. 基础色：明亮、饱和、在深色背景上足够醒目，且处于 sRGB 色域内 ----
  let base = null;
  for (let i = 0; i < BASE_ATTEMPTS; i++) {
    const L = 0.6 + rng() * 0.17; // 0.60 ~ 0.77
    const C = 0.13 + rng() * 0.08; // 0.13 ~ 0.21
    const h = rng() * 360;
    const mapped = oklabToSrgbMapped(oklchToOklab(L, C, h));
    // 避免色域映射后变得过暗或接近灰色
    if (mapped.oklch.L >= 0.56 && mapped.oklch.C >= 0.085) {
      base = mapped;
      break;
    }
  }
  if (!base) {
    base = oklabToSrgbMapped(oklchToOklab(0.68, 0.15, 250));
  }

  // ---- 2. 异色：在 OKLab 空间沿随机方向移动 desired 的距离，再映射回 sRGB ----
  let best = null;
  let attempts = 0;
  for (let i = 0; i < ODD_ATTEMPTS; i++) {
    attempts = i + 1;
    // 方向：水平角 + 垂直角，垂直分量略受限，避免异色过亮/过暗
    const theta = rng() * Math.PI * 2;
    const phi = (rng() * 2 - 1) * 0.75;
    const hComp = Math.cos(phi);
    const vComp = Math.sin(phi);
    const dir = { L: vComp, a: hComp * Math.cos(theta), b: hComp * Math.sin(theta) };

    // 若色域映射吃掉了一部分色差，则尝试放大步长（最多 2 次）
    for (let scale = 1; scale <= 1.8; scale += 0.4) {
      const candL = base.lab.L + dir.L * desired * scale;
      const candA = base.lab.a + dir.a * desired * scale;
      const candB = base.lab.b + dir.b * desired * scale;
      if (candL < 0.3 || candL > 0.93) continue;
      const mapped = oklabToSrgbMapped({ L: candL, a: candA, b: candB });
      if (mapped.hex === base.hex) continue;
      const actual = deltaEOkLab(base.lab, mapped.lab);
      if (actual < minDelta) continue;
      const error = Math.abs(actual - desired);
      if (!best || error < best.error) {
        best = { mapped, actual, error };
      }
      // 足够接近目标，直接采用，保持难度曲线精确
      if (actual >= desired * 0.86 && actual <= desired * 1.22) {
        return buildResult(base, mapped, actual, desired, attempts);
      }
      break;
    }
  }

  if (best && best.actual >= minDelta) {
    return buildResult(base, best.mapped, best.actual, desired, attempts);
  }

  // 理论上不可达；极端情况下沿亮度方向强制生成一个仍然可辨识的异色
  const step = Math.max(minDelta, desired) * 1.15;
  const sign = base.lab.L > 0.65 ? -1 : 1;
  const fallback = oklabToSrgbMapped({ L: base.lab.L + sign * step, a: base.lab.a, b: base.lab.b });
  const actual = deltaEOkLab(base.lab, fallback.lab);
  return buildResult(base, fallback, actual, desired, attempts);
}

function buildResult(base, odd, actualDelta, targetDelta, attempts) {
  return {
    baseHex: base.hex,
    oddHex: odd.hex,
    actualDelta,
    targetDelta,
    baseOklch: base.oklch,
    oddOklch: odd.oklch,
    attempts,
  };
}
