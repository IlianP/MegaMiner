// Eigene Symbole als SVG-Pfade (24×24). Dieselben Pfade dienen der Oberfläche und den Bodenmarkierungen,
// damit nichts von Schriftarten des Geräts abhängt.
export const ICONS = {
  drill: 'M4 3h16l-2.2 6H6.2z M7 11h10l-1.8 5H8.8z M9.6 18h4.8L12 23z',
  speed: 'M3 5l7 7-7 7V5z M12 5l7 7-7 7V5z',
  cargo: 'M12 2l9 4.5v11L12 22l-9-4.5v-11L12 2zm0 2.3L5.6 7.5 12 10.7l6.4-3.2L12 4.3zM5 9.2v7.1l6 3v-7.1l-6-3zm14 0l-6 3v7.1l6-3V9.2z',
  magnet: 'M5 3h5v9a2 2 0 0 0 4 0V3h5v9a7 7 0 0 1-14 0V3zm0 0v3.5h5V3H5zm9 0v3.5h5V3h-5z',
  armor: 'M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5l8-3z',
  smelter: 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9.5z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h1.5v11h-13V10H7zm2.2 0h5.6V7a2.8 2.8 0 0 0-5.6 0v3z',
  lift: 'M8 3l5 6h-3v6H6V9H3l5-6z M16 21l-5-6h3V9h4v6h3l-5 6z',
  rocket: 'M12 2c3 2.5 4.5 6 4.5 10l2.5 3v4l-4-2H9l-4 2v-4l2.5-3C7.5 8 9 4.5 12 2z',
  down: 'M9 3h6v9h4l-7 9-7-9h4V3z',
  key: 'M12 2l7 8-7 12L5 10l7-8z',
  star: 'M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6 12 2z',
  saws: 'M12 1.5l2.3 4.4 4.8-1.5-1.5 4.8L22 11.5l-4.4 2.3 1.5 4.8-4.8-1.5L12 21.5l-2.3-4.4-4.8 1.5 1.5-4.8L2 11.5l4.4-2.3-1.5-4.8 4.8 1.5L12 1.5zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  laser: 'M13 2L5 13h5l-1 9 8-11h-5l1-9z',
  afterburner: 'M3 5l6 7-6 7V5z M10 5l6 7-6 7V5z M17 5l5 7-5 7V5z',
  shield: 'M12 2l8.7 5v10L12 22l-8.7-5V7L12 2zm0 3.2L6 8.6v6.8l6 3.4 6-3.4V8.6l-6-3.4z',
  core: 'M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6 12 2z',
  heart: 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z',
  pause: 'M6 4h4v16H6z M14 4h4v16h-4z',
  settings: 'M4 6h10v2H4z M16 4.5h4v5h-4z M4 16h4v2H4z M10 14.5h4v5h-4z M16 16h4v2h-4z',
  sound: 'M4 9h4l5-4v14l-5-4H4z M15.5 8.5a5 5 0 0 1 0 7l-1.4-1.4a3 3 0 0 0 0-4.2z M18.3 5.7a9 9 0 0 1 0 12.6l-1.4-1.4a7 7 0 0 0 0-9.8z',
  mute: 'M4 9h4l5-4v14l-5-4H4z M15.4 9l1.6 1.6L18.6 9 20 10.4 18.4 12l1.6 1.6-1.4 1.4-1.6-1.6-1.6 1.6-1.4-1.4 1.6-1.6L14 10.4z',
  trash: 'M9 3h6l1 2h4v2H4V5h4z M6 9h12l-1 12H7z M10 11v8h1.5v-8z M12.5 11v8H14v-8z',
  fullscreen: 'M4 4h6v2H6v4H4z M14 4h6v6h-2V6h-4z M4 14h2v4h4v2H4z M18 14h2v6h-6v-2h4z',
  skull: 'M12 2a8 8 0 0 0-5 14.2V20h10v-3.8A8 8 0 0 0 12 2zM9 12.4a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zm6 0a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4z',
  bolt: 'M13 2L5 13h5l-1 9 8-11h-5l1-9z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.4l3.6 2.2-1 1.7L11 13.5V7h2z',
  flag: 'M5 2h2v20H5z M8 3h11l-3 4.5 3 4.5H8z',
  check: 'M9.5 17.5L4 12l2-2 3.5 3.5L18 5l2 2z',
  relic: 'M12 2l4 5-4 5-4-5 4-5zm0 11l7 3-7 6-7-6 7-3z',
};

const cache = {};
function path(id) { return cache[id] || (cache[id] = new Path2D(ICONS[id] || ICONS.star)); }

// In eine Zeichenfläche malen; (cx, cy) ist die Mitte.
export function drawIcon(ctx, id, cx, cy, size, color = '#fff') {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  ctx.fill(path(id), 'evenodd');
  ctx.restore();
}

export function drawCoin(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = '#b87a00'; ctx.beginPath(); ctx.arc(cx, cy + r * 0.12, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff0a8'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffc61f'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, 7); ctx.fill();
  ctx.restore();
}

// Als HTML für die Oberfläche
export function iconSvg(id, cls = '') {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${ICONS[id] || ICONS.star}"/></svg>`;
}

export const COIN_SVG = '<svg class="ico coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="10" fill="#b87a00"/><circle cx="12" cy="11.5" r="10" fill="#ffd23a"/><circle cx="12" cy="11.5" r="6.2" fill="#fff0a8"/><circle cx="12" cy="11.5" r="5" fill="#ffc61f"/></svg>';
