export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function round(value, digits = 0) {
  const p = 10 ** digits;
  return Math.round(value * p) / p;
}

/** 将数值映射到 0..1（超出范围时钳制） */
export function inverseLerp(a, b, value) {
  if (a === b) return 0;
  return clamp((value - a) / (b - a), 0, 1);
}
