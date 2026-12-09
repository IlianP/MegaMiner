// Kleine Helfer: Zufall, Rauschen, Mathe, Zahlenformat, Geometrie.
import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const TAU = Math.PI * 2;

export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// Deterministischer Zufall (mulberry32)
export function makeRng(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(i, j, seed = 0) {
  let h = (i * 374761393 + j * 668265263 + seed * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Wert-Rauschen in [-1, 1]
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return (lerp(lerp(a, b, xf), lerp(c, d, xf), yf)) * 2 - 1;
}

export function fbm(x, y, seed = 0) {
  return noise2(x, y, seed) * 0.6 + noise2(x * 2.1, y * 2.1, seed + 7) * 0.3 + noise2(x * 4.3, y * 4.3, seed + 13) * 0.1;
}

const SUFFIX = ['', 'k', 'M', 'B', 'T', 'Qa', 'Qi'];
export function fmt(n) {
  n = Math.floor(n);
  if (n < 1000) return String(n);
  let i = 0;
  let v = n;
  while (v >= 1000 && i < SUFFIX.length - 1) { v /= 1000; i++; }
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + SUFFIX[i];
}

// Auf zwei geltende Stellen runden, damit Preise ruhig aussehen.
export function nice(n) {
  if (n < 10) return Math.max(1, Math.round(n));
  const p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
}

// Würfel mit gebrochenen Kanten: 44 Dreiecke, wirkt plastisch und bleibt billig.
// open = true lässt die Unterseite weg (für Blöcke, die auf dem Boden stehen)
export function chamferBox(size = 1, c = 0.1, open = false) {
  const h = size / 2, k = h - c;
  const P = [];
  const idx = [];
  const quad = (a, b, cc, d) => {
    const n = P.length / 3;
    P.push(...a, ...b, ...cc, ...d);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const tri = (a, b, cc) => {
    const n = P.length / 3;
    P.push(...a, ...b, ...cc);
    idx.push(n, n + 1, n + 2);
  };
  const S = [-1, 1];
  // Flächen
  for (const s of S) {
    const f = s > 0;
    const X = [[s * h, -k, -k], [s * h, k, -k], [s * h, k, k], [s * h, -k, k]];
    quad(...(f ? X : X.slice().reverse()));
    const Y = [[-k, s * h, -k], [-k, s * h, k], [k, s * h, k], [k, s * h, -k]];
    quad(...(f ? Y : Y.slice().reverse()));
    const Z = [[-k, -k, s * h], [k, -k, s * h], [k, k, s * h], [-k, k, s * h]];
    quad(...(f ? Z : Z.slice().reverse()));
  }
  // Kanten
  for (const a of S) for (const b of S) {
    const fl = a * b > 0;
    const E1 = [[a * h, b * k, -k], [a * k, b * h, -k], [a * k, b * h, k], [a * h, b * k, k]]; // entlang z
    quad(...(fl ? E1 : E1.slice().reverse()));
    const E2 = [[-k, a * h, b * k], [-k, a * k, b * h], [k, a * k, b * h], [k, a * h, b * k]]; // entlang x
    quad(...(fl ? E2 : E2.slice().reverse()));
    const E3 = [[a * k, -k, b * h], [a * h, -k, b * k], [a * h, k, b * k], [a * k, k, b * h]]; // entlang y
    quad(...(fl ? E3 : E3.slice().reverse()));
  }
  // Ecken
  for (const a of S) for (const b of S) for (const d of S) {
    const T = [[a * h, b * k, d * k], [a * k, b * h, d * k], [a * k, b * k, d * h]];
    if (a * b * d > 0) tri(...T); else tri(...T.slice().reverse());
  }
  // Nicht indiziert ausgeben und die Drehrichtung jedes Dreiecks nach außen richten.
  if (open) {
    for (let t = idx.length - 3; t >= 0; t -= 3) {
      const my = (P[idx[t] * 3 + 1] + P[idx[t + 1] * 3 + 1] + P[idx[t + 2] * 3 + 1]) / 3;
      if (my < -k + 1e-6) idx.splice(t, 3);
    }
  }
  const out = new Float32Array(idx.length * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, cc = idx[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[cc] - P[a], vy = P[cc + 1] - P[a + 1], vz = P[cc + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = P[a] + P[b] + P[cc], my = P[a + 1] + P[b + 1] + P[cc + 1], mz = P[a + 2] + P[b + 2] + P[cc + 2];
    const flip = nx * mx + ny * my + nz * mz < 0;
    const order = flip ? [a, cc, b] : [a, b, cc];
    for (let k = 0; k < 3; k++) {
      out[(t + k) * 3] = P[order[k]]; out[(t + k) * 3 + 1] = P[order[k] + 1]; out[(t + k) * 3 + 2] = P[order[k] + 2];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

// Zeichenfläche als Textur
export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat, opts.repeat); }
  t.anisotropy = opts.aniso || 4;
  t.userData.canvas = c;
  t.userData.ctx = ctx;
  return t;
}

export function hex(c) { return new THREE.Color(c); }

// Geometrie mit einer Farbe einfärben (für zusammengefügte Modelle mit Eckenfarben)
export function paint(geo, color, emissive = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const col = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  const em = new Float32Array(n);
  for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; em[i] = emissive; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.setAttribute('aEm', new THREE.BufferAttribute(em, 1));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}

export function place(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
  geo.applyMatrix4(m);
  return geo;
}

// Material für Modelle mit Eckenfarben; aEm lässt einzelne Teile leuchten.
export function modelMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: opts.roughness ?? 0.55, metalness: opts.metalness ?? 0.15,
    flatShading: opts.flat ?? false,
  });
  m.userData.glow = { value: opts.glow ?? 1.6 };
  m.userData.flash = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = m.userData.glow;
    sh.uniforms.uFlash = m.userData.flash;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEm;\nvarying float vEm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEm = aEm;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEm;\nuniform float uGlow;\nuniform float uFlash;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vEm * uGlow + vec3(uFlash);');
  };
  return m;
}
