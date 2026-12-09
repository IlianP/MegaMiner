// Die Welt: Zellkarte, Erzeugung, Blöcke als Instanzen, Kollision, Schaden, Nachwachsen.
import * as THREE from 'three';
import { GRID, LAYOUT, T, ZONE, TUNING } from '../config.js';
import { chamferBox, canvasTexture, hash2, fbm, clamp, makeRng } from '../util.js';

const { W, H, ox, oz, chunk: CS } = GRID;
const CW = Math.ceil(W / CS), CH = Math.ceil(H / CS);
const ci = (x) => Math.floor(x - ox);
const cj = (z) => Math.floor(z - oz);
const cx = (i) => ox + i + 0.5;
const cz = (j) => oz + j + 0.5;
// Die Kauffelder ragen über den Basiskreis hinaus: auch dort steht kein Gestein.
const PAD_X = Math.max(...LAYOUT.pads.map((p) => Math.abs(p.x))) + 2.1, PAD_Z = LAYOUT.pads[0].z;
const inPadStrip = (x, z) => Math.abs(x) < PAD_X && z > PAD_Z - 2.6 && z < PAD_Z + 2.6;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const TALL = { [T.WALL]: 0.75, [T.BEDROCK]: 0.9, [T.KEY]: 0.8, [T.GATE]: 1.5, [T.GEODE]: 0.35, [T.TNT]: 0.05 };

export class World {
  constructor(game, index, cfg) {
    this.game = game; this.index = index; this.cfg = cfg; this.ores = cfg.ores;
    const n = W * H;
    this.type = new Uint8Array(n);
    this.orig = new Uint8Array(n);
    this.hp = new Float32Array(n);
    this.zone = new Uint8Array(n);
    this.floor = new Uint8Array(n);       // 0 normal, 1 Lava, 2 Eis
    this.regrow = new Float32Array(n);
    this.slot = new Int32Array(n).fill(-1);
    this.hasTop = new Uint8Array(n);
    this.broken = [];
    this.hurt = new Map();
    this.growing = new Map();
    this.pendingBooms = [];
    this.keyCells = []; this.relicCells = []; this.gateCells = [];
    this.oreCount = 0;
    this._tick = 0;
    this._time = 0;
    this.group = new THREE.Group();
    game.gfx.scene.add(this.group);
    this._generate();
    this._buildGround();
    this._buildChunks();
    this._buildFloorFx();
    this._buildBeacons();
  }

  // ---------- Erzeugung ----------
  _generate() {
    const { cfg } = this, seed = cfg.seed, hz = cfg.hazard, A = LAYOUT.arena, G = LAYOUT.gate;
    const prof = this.game.profile, wi = this.index;
    const gateOpen = prof.gate[wi];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const idx = j * W + i, x = cx(i), z = cz(j);
      const d = Math.hypot(x, z);
      const r = d + fbm(x * 0.09, z * 0.09, seed) * 1.6 * clamp((d - 12) / 4, 0, 1);
      const da = Math.hypot(x - A.x, z - A.z);
      const corr = Math.abs(x) < G.halfW && z < -30;
      let zone = ZONE.OUT, type = T.EMPTY, render = true, canRegrow = false, floor = 0;
      const h = hash2(i, j, seed + 3);
      if (da < A.r) { zone = ZONE.ARENA; }
      else if (corr && z > G.z0 && z < G.z1) { zone = ZONE.B; if (!gateOpen) { type = T.GATE; this.gateCells.push(idx); } }
      else if (d < LAYOUT.baseR || inPadStrip(x, z)) { zone = ZONE.BASE; render = false; }
      else if (r < LAYOUT.zoneA) {
        zone = ZONE.A;
        const cave = fbm(x * 0.16 + 50, z * 0.16, seed + 1);
        const vein = fbm(x * 0.13, z * 0.13 + 80, seed + 2);
        if (cave < -0.4 && d > 14) type = T.EMPTY;
        else {
          type = vein > 0.16 && d > 14 ? T.B : T.A;
          if (d > 13) { if (hz.tnt && h < hz.tnt) type = T.TNT; else if (h > 0.9925) type = T.GEODE; }
          canRegrow = true;
        }
      } else if (r < LAYOUT.wall && !(corr && z >= G.z1)) { zone = ZONE.WALL; type = T.WALL; }
      else if (r < LAYOUT.zoneB || (corr && z >= G.z1)) {
        zone = ZONE.B;
        const cave = fbm(x * 0.15 + 20, z * 0.15 + 33, seed + 4);
        const vein = fbm(x * 0.12 + 9, z * 0.12, seed + 5);
        if (cave < -0.42) type = T.EMPTY;
        else {
          type = vein > 0.12 ? T.C : T.B;
          if (hz.tnt && h < hz.tnt * 1.3) type = T.TNT; else if (h > 0.991) type = T.GEODE;
          canRegrow = true;
        }
      } else {
        zone = ZONE.OUT; type = T.BEDROCK;
        render = r < LAYOUT.zoneB + 2.6 || da < A.r + 2.6 || (Math.abs(x) < G.halfW + 2.6 && z > G.z0 - 1 && z < G.z1 + 1);
      }
      // Bodenbesonderheiten
      if ((zone === ZONE.A || zone === ZONE.B) && d > 13.5 && type !== T.GATE && !corr) {
        if (hz.lava) {
          const ln = fbm(x * 0.075 + 3, z * 0.075 + 7, seed + 9);
          if (Math.abs(ln) < hz.lava * 0.12) { floor = 1; type = T.EMPTY; canRegrow = false; }
        }
        if (hz.ice && fbm(x * 0.07 + 11, z * 0.07 + 5, seed + 10) > 0.25 - hz.ice * 0.6) floor = 2;
      }
      this.zone[idx] = zone; this.type[idx] = type; this.floor[idx] = floor;
      this.orig[idx] = canRegrow && type !== T.EMPTY ? type : 0;
      if (type !== T.EMPTY) this.hp[idx] = this.ores[type].hp;
      // Platz für eine Instanz: überall, wo je ein Block stehen kann
      const slotable = render && (zone === ZONE.A || zone === ZONE.B || zone === ZONE.WALL || (zone === ZONE.OUT && type === T.BEDROCK)) && floor !== 1;
      this.slot[idx] = slotable ? 0 : -1;
      this.hasTop[idx] = slotable && hash2(i, j, seed + 22) < 0.42 ? 1 : 0;
    }
    // Schlüsselsteine und Relikte an festen Stellen
    const put = (list, kind, found, store) => {
      list.forEach((k, n) => {
        const x = Math.cos(k.a) * k.r, z = Math.sin(k.a) * k.r;
        const i = ci(x), j = cj(z), idx = j * W + i;
        if (found.includes(n)) return;
        if (this.slot[idx] < 0) return;
        if (kind === T.KEY) {
          for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
            if (!di && !dj) continue;
            if (di * di + dj * dj > 5) continue;
            const q = (j + dj) * W + i + di;
            if (this.zone[q] === ZONE.A || this.zone[q] === ZONE.B) { this.type[q] = T.EMPTY; this.orig[q] = 0; }
          }
        }
        this.type[idx] = kind; this.orig[idx] = 0; this.hp[idx] = this.ores[kind].hp; this.floor[idx] = this.floor[idx] === 1 ? 0 : this.floor[idx];
        store.push({ idx, n, x: cx(i), z: cz(j) });
      });
    };
    put(this.cfg.keys, T.KEY, prof.keys[wi], this.keyCells);
    put(this.cfg.relics, T.RELIC, prof.relics[wi], this.relicCells);
  }

  // ---------- Darstellung ----------
  _buildGround() {
    const p = this.cfg.pal;
    const rng = makeRng(this.cfg.seed * 7 + 1);
    const tex = canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#' + new THREE.Color(p.ground).getHexString();
      c.fillRect(0, 0, w, h);
      const dark = '#' + new THREE.Color(p.ground2).getHexString();
      const light = '#' + new THREE.Color(p.ground).offsetHSL(0, 0, 0.07).getHexString();
      for (let i = 0; i < 260; i++) {
        c.globalAlpha = 0.08 + rng() * 0.2;
        c.fillStyle = rng() < 0.6 ? dark : light;
        const x = rng() * w, y = rng() * h, r = 3 + rng() * 16;
        c.beginPath(); c.ellipse(x, y, r, r * (0.5 + rng() * 0.7), rng() * 3, 0, 7); c.fill();
        // Kachelnaht vermeiden: an den Rändern gespiegelt wiederholen
        if (x < r) { c.beginPath(); c.ellipse(x + w, y, r, r * 0.7, 0, 0, 7); c.fill(); }
        if (y < r) { c.beginPath(); c.ellipse(x, y + h, r, r * 0.7, 0, 0, 7); c.fill(); }
      }
      c.globalAlpha = 0.35; c.strokeStyle = dark; c.lineWidth = 1.2;
      for (let i = 0; i < 14; i++) {
        let x = rng() * w, y = rng() * h;
        c.beginPath(); c.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (rng() - 0.5) * 40; y += (rng() - 0.5) * 40; c.lineTo(x, y); }
        c.stroke();
      }
      c.globalAlpha = 1;
    }, { repeat: 34, aniso: 8 });
    this.groundTex = tex;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0 }));
    g.rotation.x = -Math.PI / 2; g.position.set(0, 0, -11); g.receiveShadow = true;
    this.group.add(g);

    // Basisfläche und Arenaboden als weiche Scheiben
    const disc = (r, color, ring, x, z) => {
      const t = canvasTexture(256, 256, (c, w) => {
        const gr = c.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2);
        const col = new THREE.Color(color);
        const rgb = `${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0}`;
        gr.addColorStop(0, `rgba(${rgb},0.95)`); gr.addColorStop(0.8, `rgba(${rgb},0.9)`); gr.addColorStop(1, `rgba(${rgb},0)`);
        c.fillStyle = gr; c.fillRect(0, 0, w, w);
        c.strokeStyle = ring; c.lineWidth = 3; c.setLineDash([10, 9]); c.globalAlpha = 0.55;
        c.beginPath(); c.arc(w / 2, w / 2, w * 0.4, 0, 7); c.stroke();
      });
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.015, z); m.receiveShadow = true; m.renderOrder = 1;
      this.group.add(m);
      return m;
    };
    const acc = '#' + new THREE.Color(p.accent).getHexString();
    disc(LAYOUT.baseR + 1.2, p.baseFloor, acc, 0, 0);
    disc(LAYOUT.arena.r + 1, new THREE.Color(p.ground2).offsetHSL(0, 0, -0.04).getHex(), acc, LAYOUT.arena.x, LAYOUT.arena.z);
  }

  _buildChunks() {
    this.geo = chamferBox(1, 0.085, true);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aFx;\nvarying vec3 vFx;\nvarying float vLy;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = aFx;\nvLy = position.y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFx;\nvarying float vLy;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.5, 0.3, vLy));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.72, 0.26, vFx.z);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vFx.z;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vFx.x * 1.5) + vec3(vFx.y);');
    };
    this.mat = mat;
    // Plätze je Chunk vergeben
    const counts = new Int32Array(CW * CH);
    this.topSlot = new Int32Array(W * H).fill(-1);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const idx = j * W + i;
      if (this.slot[idx] < 0) continue;
      const c = Math.floor(j / CS) * CW + Math.floor(i / CS);
      this.slot[idx] = counts[c]++;
      if (this.hasTop[idx]) this.topSlot[idx] = counts[c]++;
    }
    this.chunks = [];
    for (let c = 0; c < CW * CH; c++) {
      if (!counts[c]) { this.chunks.push(null); continue; }
      const mesh = new THREE.InstancedMesh(this.geo, mat, counts[c]);
      const fx = new THREE.InstancedBufferAttribute(new Float32Array(counts[c] * 3), 3);
      fx.setUsage(THREE.DynamicDrawUsage);
      mesh.geometry = this.geo.clone();
      mesh.geometry.setAttribute('aFx', fx);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let k = 0; k < counts[c]; k++) { mesh.setMatrixAt(k, ZERO); mesh.setColorAt(k, _c.set(0xffffff)); }
      // feste Hülle, damit Ausblenden nach Sichtfeld auch bei leeren Plätzen stimmt
      const ccx = ox + ((c % CW) + 0.5) * CS, ccz = oz + (Math.floor(c / CW) + 0.5) * CS;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(ccx, 1, ccz), CS * 0.75 + 2);
      mesh.boundingBox = new THREE.Box3(new THREE.Vector3(ccx - CS / 2 - 1, -1, ccz - CS / 2 - 1), new THREE.Vector3(ccx + CS / 2 + 1, 5, ccz + CS / 2 + 1));
      this.group.add(mesh);
      this.chunks.push({ mesh, fx, dm: false, dc: false, df: false });
    }
    for (let idx = 0; idx < W * H; idx++) if (this.slot[idx] >= 0) this._draw(idx, 1, 0);
    this._flush();
    this.oreCount = this._countOre();
  }

  _countOre() { let n = 0; for (let i = 0; i < W * H; i++) { const t = this.type[i]; if (t === T.A || t === T.B || t === T.C) n++; } return n; }

  _chunkOf(idx) { const i = idx % W, j = (idx / W) | 0; return this.chunks[Math.floor(j / CS) * CW + Math.floor(i / CS)]; }

  // Instanzen einer Zelle setzen. k = Größe (für Animation), flash = kurzes Aufleuchten
  _draw(idx, k = 1, flash = 0) {
    const ch = this._chunkOf(idx);
    if (!ch) return;
    const s = this.slot[idx], ts = this.topSlot[idx], t = this.type[idx];
    if (t === T.EMPTY || k <= 0) {
      ch.mesh.setMatrixAt(s, ZERO);
      if (ts >= 0) ch.mesh.setMatrixAt(ts, ZERO);
      ch.dm = true;
      return;
    }
    const o = this.ores[t], i = idx % W, j = (idx / W) | 0, seed = this.cfg.seed;
    const h1 = hash2(i, j, seed + 20), h2 = hash2(i, j, seed + 21), h3 = hash2(i, j, seed + 22);
    const hgt = (0.92 + h1 * 0.5 + (TALL[t] || 0) * (0.8 + h2 * 0.5)) * (0.55 + 0.45 * k);
    const wd = (t === T.KEY || t === T.GEODE ? 1.12 : 0.985) * (0.75 + 0.25 * k);
    _e.set((h2 - 0.5) * 0.05, (h1 - 0.5) * 0.2, (h3 - 0.5) * 0.05);
    _m.compose(_p.set(cx(i), hgt / 2 - 0.02, cz(j)), _q.setFromEuler(_e), _s.set(wd, hgt, wd));
    ch.mesh.setMatrixAt(s, _m);
    _c.set(o.color).offsetHSL((h3 - 0.5) * 0.02, 0, (h2 - 0.5) * 0.11);
    ch.mesh.setColorAt(s, _c);
    ch.fx.setXYZ(s, o.glow, flash, o.metal);
    if (ts >= 0) {
      const show = h3 < Math.min(0.42, o.top || 0) && t !== T.KEY && t !== T.GEODE && t !== T.TNT && t !== T.RELIC;
      if (show) {
        const sz = (0.42 + h2 * 0.36) * k;
        _e.set((h1 - 0.5) * 0.5, h2 * 6.28, (h3 - 0.5) * 0.5);
        _m.compose(_p.set(cx(i) + (h1 - 0.5) * 0.36, hgt + sz * 0.42, cz(j) + (h2 - 0.5) * 0.36), _q.setFromEuler(_e), _s.set(sz, sz, sz));
        ch.mesh.setMatrixAt(ts, _m);
        _c.set(o.color).offsetHSL(0, 0, (h1 - 0.5) * 0.14 + 0.03);
        ch.mesh.setColorAt(ts, _c);
        ch.fx.setXYZ(ts, o.glow, flash, o.metal);
      } else ch.mesh.setMatrixAt(ts, ZERO);
    }
    ch.dm = ch.dc = ch.df = true;
  }

  _flush() {
    for (const ch of this.chunks) {
      if (!ch) continue;
      if (ch.dm) { ch.mesh.instanceMatrix.needsUpdate = true; ch.dm = false; }
      if (ch.dc) { if (ch.mesh.instanceColor) ch.mesh.instanceColor.needsUpdate = true; ch.dc = false; }
      if (ch.df) { ch.fx.needsUpdate = true; ch.df = false; }
    }
  }

  _buildFloorFx() {
    const lava = [], ice = [];
    for (let idx = 0; idx < W * H; idx++) { if (this.floor[idx] === 1) lava.push(idx); else if (this.floor[idx] === 2) ice.push(idx); }
    const quad = new THREE.PlaneGeometry(1.02, 1.02); quad.rotateX(-Math.PI / 2);
    const mk = (cells, mat, y) => {
      if (!cells.length) return null;
      const m = new THREE.InstancedMesh(quad, mat, cells.length);
      cells.forEach((idx, k) => { _m.makeTranslation(cx(idx % W), y, cz((idx / W) | 0)); m.setMatrixAt(k, _m); });
      m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 2;
      this.group.add(m);
      return m;
    };
    if (lava.length) {
      const tex = canvasTexture(128, 128, (c, w) => {
        c.fillStyle = '#ff5a12'; c.fillRect(0, 0, w, w);
        const rng = makeRng(5);
        for (let i = 0; i < 60; i++) {
          c.globalAlpha = 0.5; c.fillStyle = rng() < 0.5 ? '#ffd24a' : '#b3200a';
          const x = rng() * w, y = rng() * w, r = 6 + rng() * 18;
          for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.6, rng() * 3, 0, 7); c.fill(); }
        }
      }, { repeat: 1 });
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      mat.color.setScalar(1.35);
      this.lavaUniform = { value: new THREE.Vector2() };
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uOff = this.lavaUniform;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec2 uOff;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (instanceMatrix[3].xz + position.xz) * 0.16 + uOff;');
      };
      this.lavaMesh = mk(lava, mat, 0.03);
      this.lavaMesh.receiveShadow = false;
    }
    if (ice.length) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xbfeaff, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.8 });
      this.iceMesh = mk(ice, mat, 0.025);
    }
  }

  _buildBeacons() {
    this.beacons = [];
    const g = new THREE.CylinderGeometry(0.5, 0.5, 14, 12, 1, true);
    g.translate(0, 7, 0);
    const tex = canvasTexture(4, 64, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.9)');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    this.beaconMat = (color) => new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    this.beaconGeo = g;
    for (const k of this.keyCells) k.beacon = this.addBeacon(k.x, k.z, 0x3df5d0);
  }

  addBeacon(x, z, color) {
    const m = new THREE.Mesh(this.beaconGeo, this.beaconMat(color));
    m.position.set(x, 0, z); m.renderOrder = 7;
    this.group.add(m);
    this.beacons.push(m);
    return m;
  }

  removeBeacon(m) {
    if (!m) return;
    this.group.remove(m); m.material.dispose();
    const i = this.beacons.indexOf(m); if (i >= 0) this.beacons.splice(i, 1);
  }

  // ---------- Abfragen ----------
  idxAt(x, z) { const i = ci(x), j = cj(z); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; }
  solidAt(x, z) { const k = this.idxAt(x, z); return k < 0 || this.type[k] !== T.EMPTY; }
  zoneAt(x, z) { const k = this.idxAt(x, z); return k < 0 ? ZONE.OUT : this.zone[k]; }
  floorAt(x, z) { const k = this.idxAt(x, z); return k < 0 ? 0 : this.floor[k]; }
  cellPos(idx) { return { x: cx(idx % W), z: cz((idx / W) | 0) }; }
  heightAt(x, z) { const k = this.idxAt(x, z); return k >= 0 && this.type[k] !== T.EMPTY ? 1.1 + (TALL[this.type[k]] || 0) : 0; }

  // Kreis aus festen Zellen herausschieben. Gibt true zurück, wenn etwas berührt wurde.
  collide(p, r) {
    let hit = false;
    for (let it = 0; it < 2; it++) {
      const i0 = ci(p.x - r), i1 = ci(p.x + r), j0 = cj(p.z - r), j1 = cj(p.z + r);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const solid = i < 0 || j < 0 || i >= W || j >= H || this.type[j * W + i] !== T.EMPTY;
        if (!solid) continue;
        const x0 = ox + i, z0 = oz + j;
        const nx = clamp(p.x, x0, x0 + 1), nz = clamp(p.z, z0, z0 + 1);
        let dx = p.x - nx, dz = p.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
        else {
          // Mittelpunkt steckt in der Zelle: über die nächste Kante hinaus
          const l = p.x - x0, rr = x0 + 1 - p.x, t = p.z - z0, b = z0 + 1 - p.z;
          const m = Math.min(l, rr, t, b);
          if (m === l) p.x = x0 - r; else if (m === rr) p.x = x0 + 1 + r; else if (m === t) p.z = z0 - r; else p.z = z0 + 1 + r;
        }
      }
    }
    return hit;
  }

  // Schaden an allen Blöcken, die der Kreis berührt. out wird gefüllt.
  damage(x, z, r, dmg, level, out) {
    out.touch = 0; out.broke = 0; out.tooHard = 0; out.mat = null; out.color = 0; out.load = 0; out.gate = false;
    const i0 = Math.max(0, ci(x - r)), i1 = Math.min(W - 1, ci(x + r)), j0 = Math.max(0, cj(z - r)), j1 = Math.min(H - 1, cj(z + r));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const idx = j * W + i, t = this.type[idx];
      if (t === T.EMPTY) continue;
      const x0 = ox + i, z0 = oz + j;
      const nx = clamp(x, x0, x0 + 1), nz = clamp(z, z0, z0 + 1);
      if ((x - nx) * (x - nx) + (z - nz) * (z - nz) > r * r) continue;
      const o = this.ores[t];
      if (o.hp === Infinity) { if (t === T.GATE) out.gate = true; continue; }
      let eff = dmg;
      if (level < o.minLevel) { out.tooHard = Math.max(out.tooHard, o.minLevel); eff = dmg * 0.03; }
      out.touch++; out.mat = o.mat; out.color = o.color;
      this.hp[idx] -= eff;
      out.load = Math.max(out.load, clamp(o.hp / (dmg * 40 + 1e-6), 0.15, 1));
      if (this.hp[idx] <= 0) { this.breakCell(idx, 'drill'); out.broke++; }
      else this.hurt.set(idx, 0.12);
    }
    return out;
  }

  breakCell(idx, cause) {
    const t = this.type[idx];
    if (t === T.EMPTY) return;
    const o = this.ores[t];
    this.type[idx] = T.EMPTY;
    this.hurt.delete(idx); this.growing.delete(idx);
    this._draw(idx, 0);
    if (this.orig[idx]) {
      this.regrow[idx] = (this.zone[idx] === ZONE.A ? TUNING.regrowA : TUNING.regrowB) * (0.8 + Math.random() * 0.5);
      this.broken.push(idx);
    }
    this.game.onBlockBroken(idx, t, o, cx(idx % W), cz((idx / W) | 0), cause);
  }

  // Explosion: bricht alles Brechbare im Umkreis, TNT zündet verzögert weiter.
  explode(x, z, radius) {
    const i0 = Math.max(0, ci(x - radius)), i1 = Math.min(W - 1, ci(x + radius)), j0 = Math.max(0, cj(z - radius)), j1 = Math.min(H - 1, cj(z + radius));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const idx = j * W + i, t = this.type[idx];
      if (t === T.EMPTY || t === T.BEDROCK || t === T.GATE || t === T.KEY || t === T.RELIC || t === T.WALL) continue;
      const dx = cx(i) - x, dz = cz(j) - z, d = Math.hypot(dx, dz);
      if (d > radius) continue;
      if (t === T.TNT) { this.type[idx] = T.EMPTY; this._draw(idx, 0); if (this.orig[idx]) { this.regrow[idx] = TUNING.regrowB; this.broken.push(idx); } this.pendingBooms.push({ x: cx(i), z: cz(j), t: 0.1 + d * 0.05 }); continue; }
      this.breakCell(idx, 'boom');
    }
  }

  // Block in eine leere Zelle setzen (Einsturz, Meteorit). Gibt false zurück, wenn dort kein Platz ist.
  // Nächste freie Stelle (für den Fall, dass etwas in einem Block landet)
  freeSpot(x, z) {
    const i0 = clamp(ci(x), 0, W - 1), j0 = clamp(cj(z), 0, H - 1);
    for (let r = 0; r < 40; r++) {
      let best = -1, bd = Infinity;
      for (let j = Math.max(0, j0 - r); j <= Math.min(H - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(W - 1, i0 + r); i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue;
        const idx = j * W + i;
        if (this.type[idx] !== T.EMPTY || this.zone[idx] === ZONE.OUT) continue;
        const d = (cx(i) - x) ** 2 + (cz(j) - z) ** 2;
        if (d < bd) { bd = d; best = idx; }
      }
      if (best >= 0) return this.cellPos(best);
    }
    return { x: LAYOUT.spawn.x, z: LAYOUT.spawn.z };
  }

  spawnBlock(x, z, type) {
    const idx = this.idxAt(x, z);
    const rig = this.game.rig;
    if (rig && Math.abs(x - rig.pos.x) < 1.9 && Math.abs(z - rig.pos.z) < 1.9) return false;
    if (idx < 0 || this.slot[idx] < 0 || this.type[idx] !== T.EMPTY || this.floor[idx] === 1) return false;
    this.type[idx] = type; this.hp[idx] = this.ores[type].hp;
    this.growing.set(idx, 0);
    this._draw(idx, 0.05, 0.6);
    return true;
  }

  // Zelle vorübergehend umwandeln (Goldader)
  convert(idx, type) {
    this.type[idx] = type; this.hp[idx] = this.ores[type].hp;
    this._draw(idx, 1, 0.5);
    this.hurt.set(idx, 0.2);
  }

  openGate() {
    const fx = this.game.fx;
    for (const idx of this.gateCells) {
      if (this.type[idx] !== T.GATE) continue;
      this.type[idx] = T.EMPTY; this._draw(idx, 0);
      const p = this.cellPos(idx);
      fx.chunks(p.x, 1, p.z, this.ores[T.GATE].color, 3, 1.2);
      fx.dustBurst(p.x, 0.5, p.z, 0x888899, 4, 1.5);
    }
    this.gateCells.length = 0;
  }

  // Nächste Zelle, die pred erfüllt (für Zielpfeil und Autopilot)
  nearest(x, z, pred, maxR = 30) {
    const ci0 = ci(x), cj0 = cj(z);
    let best = -1, bd = Infinity;
    for (let j = Math.max(0, cj0 - maxR); j <= Math.min(H - 1, cj0 + maxR); j++) for (let i = Math.max(0, ci0 - maxR); i <= Math.min(W - 1, ci0 + maxR); i++) {
      const idx = j * W + i;
      if (!pred(this.type[idx], idx)) continue;
      const d = (i - ci0) * (i - ci0) + (j - cj0) * (j - cj0);
      if (d < bd) { bd = d; best = idx; }
    }
    return best;
  }

  // ---------- Ablauf ----------
  update(dt, rx, rz) {
    this._time += dt;
    // Trefferanimation
    if (this.hurt.size) {
      for (const [idx, t] of this.hurt) {
        const nt = t - dt;
        if (this.type[idx] === T.EMPTY) { this.hurt.delete(idx); continue; }
        const o = this.ores[this.type[idx]];
        const ratio = o.hp === Infinity ? 1 : clamp(this.hp[idx] / o.hp, 0, 1);
        if (nt <= 0) { this.hurt.delete(idx); this._draw(idx, 0.72 + 0.28 * ratio, 0); }
        else { this.hurt.set(idx, nt); this._draw(idx, 0.72 + 0.28 * ratio - 0.05 + Math.random() * 0.06, nt * 2.2); }
      }
    }
    if (this.growing.size) {
      for (const [idx, t] of this.growing) {
        const nt = t + dt * 3.2;
        if (nt >= 1) { this.growing.delete(idx); this._draw(idx, 1, 0); }
        else { this.growing.set(idx, nt); const e = 1 - (1 - nt) * (1 - nt); this._draw(idx, e * (1 + 0.25 * Math.sin(nt * Math.PI)), (1 - nt) * 0.4); }
      }
    }
    // Explosionen in Kette
    for (let k = this.pendingBooms.length - 1; k >= 0; k--) {
      const b = this.pendingBooms[k];
      b.t -= dt;
      if (b.t <= 0) { this.pendingBooms.splice(k, 1); this.game.onExplosion(b.x, b.z, 3.2); }
    }
    // Nachwachsen
    this._tick += dt;
    if (this._tick > 0.4) {
      const step = this._tick; this._tick = 0;
      const R2 = TUNING.regrowDist * TUNING.regrowDist;
      let grown = 0;
      for (let k = this.broken.length - 1; k >= 0; k--) {
        const idx = this.broken[k];
        this.regrow[idx] -= step;
        if (this.regrow[idx] > 0) continue;
        if (this.type[idx] !== T.EMPTY) { this.broken[k] = this.broken[this.broken.length - 1]; this.broken.pop(); continue; }
        const x = cx(idx % W), z = cz((idx / W) | 0);
        if ((x - rx) * (x - rx) + (z - rz) * (z - rz) < R2 || grown > 14) continue;
        let t = this.orig[idx];
        if (t === T.TNT || t === T.GEODE) t = Math.random() < 0.5 ? t : (this.zone[idx] === ZONE.A ? T.A : T.B);
        this.type[idx] = t; this.hp[idx] = this.ores[t].hp;
        this.growing.set(idx, 0);
        this.broken[k] = this.broken[this.broken.length - 1]; this.broken.pop();
        grown++;
      }
    }
    if (this.lavaUniform) { this.lavaUniform.value.set(this._time * 0.03, Math.sin(this._time * 0.4) * 0.03 + this._time * 0.012); }
    for (const b of this.beacons) { b.scale.x = b.scale.z = 1 + Math.sin(this._time * 3 + b.position.x) * 0.15; }
    this._flush();
  }

  dispose() {
    this.game.gfx.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); } }
    });
  }
}

export { ci, cj, cx, cz };
