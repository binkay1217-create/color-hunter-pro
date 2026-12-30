/**
 * 内联 SVG 图标库（全部自绘几何图形，24×24 线性风格）。
 * 使用 currentColor，随文字/主题色变化，无需外部图标字体或图片。
 */
const PATHS = {
  diamond: '<path d="M12 3l7 9-7 9-7-9z"/><path d="M5 12h14"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
  heart: '<path d="M12 20s-7-4.4-9.2-8.8C1.2 8 3 4.5 6.4 4.5c2 0 3.4 1 4.4 2.6 1-1.6 2.4-2.6 4.4-2.6 3.4 0 5.2 3.5 3.6 6.7C19 15.6 12 20 12 20z"/>',
  flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 01-10 0c0-2 1-3.5 2-4.5 0 1.5.8 2.5 2 2.5 0-3 0-5.5 1-8z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  calendarCheck: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M9 15l2 2 4-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.2a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.2a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.2a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9v.1a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.2a1.7 1.7 0 00-1.4 1z"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4z"/><path d="M7 6H4v2a3 3 0 003 3M17 6h3v2a3 3 0 01-3 3"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor" stroke="none"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  refresh: '<path d="M20 11a8 8 0 10-2.3 6"/><path d="M20 4v7h-7"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  vibrate: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 9v6M2 11v2M20 9v6M22 11v2"/>',
  sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/>',
  palette: '<path d="M12 3a9 9 0 000 18c1.5 0 2-1 2-2s-.8-2-.2-3c.6-.9 1.7-1 3.2-1H19a2 2 0 002-2c0-4.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="14.5" cy="7" r="1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  gauge: '<path d="M4 17a8 8 0 1116 0"/><path d="M12 14l4-4"/><circle cx="12" cy="15" r="1.2"/>',
  rocket: '<path d="M12 3c3 2 5 5.5 5 10l3 3-4 1-1 4-3-3-3 3-1-4-4-1 3-3c0-4.5 2-8 5-10z"/><circle cx="12" cy="10" r="1.6"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/>',
  star: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.1L12 17.2 6.4 20l1.2-6.1L3 9.6l6.3-.8L12 3z"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/>',
  zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
  medal: '<circle cx="12" cy="14" r="6"/><path d="M8 3l2 5M16 3l-2 5M12 11l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2L9 13.3l2-.3 1-2z"/>',
  chevronRight: '<path d="M9 5l7 7-7 7"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
};

export function icon(name, { size = 20, className = '', strokeWidth = 1.8 } = {}) {
  const inner = PATHS[name] || PATHS.diamond;
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/** 品牌 LOGO：3×3 色块矩阵 + 唯一异色块 + 扫描准星 */
export function logoMark(size = 64, className = '') {
  return `<svg class="logo-mark ${className}" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="lg-tile" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#5aa5ff"/><stop offset="1" stop-color="#2fd8ff"/>
      </linearGradient>
      <linearGradient id="lg-odd" x1="26" y1="26" x2="38" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="#ff9f1c"/>
      </linearGradient>
      <radialGradient id="lg-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#3d8bff" stop-opacity="0.55"/><stop offset="1" stop-color="#3d8bff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="17" fill="#0b1224" stroke="rgba(120,170,255,.35)" stroke-width="1.2"/>
    <circle cx="32" cy="32" r="28" fill="url(#lg-glow)"/>
    <g fill="url(#lg-tile)">
      <rect x="12" y="12" width="11" height="11" rx="3"/>
      <rect x="26.5" y="12" width="11" height="11" rx="3"/>
      <rect x="41" y="12" width="11" height="11" rx="3"/>
      <rect x="12" y="26.5" width="11" height="11" rx="3"/>
      <rect x="41" y="26.5" width="11" height="11" rx="3"/>
      <rect x="12" y="41" width="11" height="11" rx="3"/>
      <rect x="26.5" y="41" width="11" height="11" rx="3"/>
      <rect x="41" y="41" width="11" height="11" rx="3"/>
    </g>
    <rect x="26.5" y="26.5" width="11" height="11" rx="3" fill="url(#lg-odd)"/>
    <circle cx="32" cy="32" r="14.5" stroke="rgba(255,255,255,.55)" stroke-width="1" stroke-dasharray="4 5"/>
  </svg>`;
}
