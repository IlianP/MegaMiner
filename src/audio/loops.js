// Dauergeräusche: Motor, Bohrer, Turbo, Schmelze. Jede Schleife ist ein kleiner
// fester Knotengraph, dessen Parameter weich nachgeführt werden (setTargetAtTime).
// Sie entstehen erst beim ersten Einschalten und werden abgebaut, wenn sie eine
// Weile aus sind – so kosten ungenutzte Schleifen keine Rechenzeit.
import { clamp, num, mtof, shapeCurve, WORLD_KEYS } from './core.js';

// Kleiner Baukasten für einen Dauerklang-Graphen (auch von den Klangteppichen
// benutzt). Merkt sich alle Quellen zum Stoppen.
export function kit(rig, dest = rig.loops) {
  const ctx = rig.ctx;
  const srcs = [];
  const k = {
    ctx,
    out: rig.G(0),
    osc(type, f) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.start();
      srcs.push(o);
      return o;
    },
    noise(type, rate = 1) {
      const s = ctx.createBufferSource();
      s.buffer = rig.noise(type);
      s.loop = true;
      s.playbackRate.value = rate;
      s.start(0, Math.random() * 2);
      srcs.push(s);
      return s;
    },
    filter(type, f, q = 0.7) {
      const fl = ctx.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      return fl;
    },
    shaper(kind) {
      const ws = ctx.createWaveShaper();
      ws.curve = shapeCurve(kind);
      return ws;
    },
    gain: (v) => rig.G(v),
    // a → b → c … verketten, Rückgabe ist der letzte Knoten
    chain(...nodes) {
      for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
      return nodes[nodes.length - 1];
    },
    // LFO auf einen Parameter legen
    lfo(f, depth, param, type = 'sine') {
      const o = k.osc(type, f);
      const g = rig.G(depth);
      o.connect(g);
      g.connect(param);
      return { osc: o, gain: g };
    },
    dispose() {
      for (const s of srcs) {
        try {
          s.stop();
        } catch (e) {
          /* lief nicht */
        }
      }
      try {
        k.out.disconnect();
      } catch (e) {
        /* schon getrennt */
      }
    },
  };
  k.out.connect(dest);
  return k;
}

// Parameter weich oder (beim Aufbau) sofort setzen.
const mover = (ctx, instant) => (param, v, tc = 0.08) => {
  if (instant) param.setValueAtTime(v, ctx.currentTime);
  else param.setTargetAtTime(v, ctx.currentTime, tc);
};

// --- Motor: tiefes Brummen, das mit dem Tempo höher und heller wird --------
function makeEngine(rig) {
  const k = kit(rig);
  const o1 = k.osc('sawtooth', 40), o2 = k.osc('sawtooth', 40), sub = k.osc('square', 20);
  const mix = k.gain(0.3), subG = k.gain(0.4);
  o1.connect(mix);
  o2.connect(mix);
  k.chain(sub, subG, mix);
  const lp = k.filter('lowpass', 250, 1.4);
  const am = k.gain(0.75); // Tuckern: ein LFO im Zündtakt moduliert die Lautstärke
  k.chain(mix, lp, am, k.out);
  const puls = k.lfo(9, 0.25, am.gain);
  const rumbleG = k.gain(0.5);
  k.chain(k.noise('brown'), k.filter('lowpass', 150), rumbleG, k.out);
  const whineF = k.filter('bandpass', 700, 7), whineG = k.gain(0.03); // elektrisches Sirren
  k.chain(k.noise('pink'), whineF, whineG, k.out);
  return {
    kit: k,
    apply(p, instant) {
      const set = mover(k.ctx, instant);
      const s = clamp(num(p.speed, 0), 0, 1);
      const f = 36 + 60 * s;
      set(o1.frequency, f);
      set(o2.frequency, f * 1.008);
      set(sub.frequency, f / 2);
      set(lp.frequency, 230 + 1700 * s * s);
      set(puls.osc.frequency, 7 + 21 * s);
      set(puls.gain.gain, 0.25 - 0.1 * s);
      set(whineF.frequency, 520 + 1500 * s);
      set(whineG.gain, 0.02 + 0.12 * s);
      set(rumbleG.gain, 0.35 + 0.3 * s);
      set(k.out.gain, p.on ? 0.34 + 0.4 * s : 0, p.on ? 0.08 : 0.06);
    },
  };
}

// --- Bohrer: Grundton + Zahnschlag + Mahlgeräusch je Material ---------------
// nf/nq/ng: Rauschband (Mahlen), cf/cq/cg: Knisterband (Splitter), ring/rg:
// mitschwingender Ton, wob: Filterwobbeln (nur Fremdmaterial).
const DRILL_MAT = {
  rock: { nf: 900, nq: 0.7, ng: 0.6, cf: 1900, cq: 0.8, cg: 0.6, ring: 196, rg: 0 },
  metal: { nf: 2600, nq: 5, ng: 0.55, cf: 5000, cq: 3, cg: 0.5, ring: 1320, rg: 0.07 },
  crystal: { nf: 5200, nq: 8, ng: 0.7, cf: 7000, cq: 10, cg: 1.6, ring: 2637, rg: 0.05 },
  ember: { nf: 1500, nq: 1.2, ng: 0.4, cf: 3000, cq: 0.7, cg: 1.0, ring: 147, rg: 0.04 },
  ice: { nf: 3400, nq: 2.5, ng: 0.45, cf: 6500, cq: 6, cg: 1.3, ring: 3520, rg: 0.03 },
  alien: { nf: 1200, nq: 6, ng: 0.7, cf: 2400, cq: 4, cg: 0.4, ring: 440, rg: 0.1, wob: 700 },
};

function makeDrill(rig) {
  const k = kit(rig);
  const o1 = k.osc('sawtooth', 90), o2 = k.osc('sawtooth', 135), sub = k.osc('sine', 45);
  const pre = k.gain(1), o2G = k.gain(0.5), subG = k.gain(0.2);
  o1.connect(pre);
  k.chain(o2, o2G, pre);
  const body = k.filter('lowpass', 900, 1);
  const toneG = k.gain(0.3);
  const am = k.gain(0.7); // Zahnschlag moduliert alles gemeinsam
  k.chain(pre, k.shaper('hard'), body, toneG, am);
  k.chain(sub, subG, am);
  const teeth = k.lfo(20, 0.2, am.gain, 'triangle');
  const nf = k.filter('bandpass', 900, 0.7), nG = k.gain(0);
  k.chain(k.noise('white', 0.6), nf, nG, am);
  const cf = k.filter('bandpass', 1900, 0.8), cG = k.gain(0);
  k.chain(k.noise('crackle', 1.7), cf, cG, am);
  const ring = k.osc('triangle', 196), ringG = k.gain(0);
  k.chain(ring, ringG, am);
  const wob = k.lfo(5.5, 0, nf.frequency);
  am.connect(k.out);
  return {
    kit: k,
    apply(p, instant) {
      const set = mover(k.ctx, instant);
      const L = clamp(num(p.load, 0), 0, 1), T = clamp(num(p.tier, 0), 0, 4);
      const m = DRILL_MAT[p.mat] || DRILL_MAT.rock;
      // Leerlauf dreht hoch, unter Last sackt die Drehzahl ab und es wird laut.
      const f = (92 - 11 * T) * (1.32 - 0.32 * L);
      set(o1.frequency, f);
      set(o2.frequency, f * 1.498);
      set(sub.frequency, f / 2);
      set(pre.gain, 0.6 + 1.6 * L + 0.4 * T); // größere Bohrer verzerren stärker
      set(body.frequency, 520 + 1300 * L + 160 * T);
      set(toneG.gain, 0.22 + 0.05 * T);
      set(subG.gain, 0.1 + 0.11 * T);
      set(teeth.osc.frequency, (15 + 4 * T) * (1.35 - 0.4 * L));
      set(teeth.gain.gain, 0.08 + 0.2 * L);
      set(nf.frequency, m.nf * (1 - 0.06 * T));
      set(nf.Q, m.nq);
      set(nG.gain, m.ng * Math.pow(L, 1.2) * (0.75 + 0.1 * T));
      set(cf.frequency, m.cf);
      set(cf.Q, m.cq);
      set(cG.gain, m.cg * L);
      set(ring.frequency, m.ring);
      set(ringG.gain, m.rg * L);
      set(wob.gain.gain, (m.wob || 0) * L);
      set(k.out.gain, p.on ? 0.3 + 0.45 * L + 0.04 * T : 0, p.on ? 0.05 : 0.06);
    },
  };
}

// --- Turbo: schimmernde, flirrende Schicht in der Tonart der Welt -----------
function makeTurbo(rig) {
  const k = kit(rig);
  const root = mtof(48 + (WORLD_KEYS[rig.world] || WORLD_KEYS[0]).happy);
  const hp = k.filter('highpass', 600, 0.7);
  const trem = k.gain(0.75);
  for (const [m, det] of [[1, -8], [1.5, 6], [2, 9], [3, -5]]) {
    const o = k.osc('sawtooth', root * m);
    o.detune.value = det;
    o.connect(hp);
  }
  k.chain(hp, trem, k.gain(0.07), k.out);
  k.lfo(11.5, 0.25, trem.gain);
  const shF = k.filter('bandpass', 5000, 3);
  k.chain(k.noise('white'), shF, k.gain(0.2), k.out); // wandernder Schimmer
  k.lfo(0.9, 2200, shF.frequency);
  k.chain(k.noise('pink'), k.filter('bandpass', 950, 0.7), k.gain(0.22), k.out); // Düsenstrahl
  k.chain(k.noise('crackle', 2.2), k.filter('bandpass', 8000, 6), k.gain(1.6), k.out); // Funkeln
  return {
    kit: k,
    apply(p, instant) {
      mover(k.ctx, instant)(k.out.gain, p.on ? 0.6 : 0, p.on ? 0.12 : 0.1);
    },
  };
}

// --- Schmelze: Ofenbrausen mit flackernder Flamme und Netzbrummen ------------
function makeSmelter(rig) {
  const k = kit(rig);
  const flick = k.gain(0.7);
  k.chain(k.noise('brown'), k.filter('lowpass', 420, 0.8), flick, k.gain(0.9), k.out);
  k.lfo(6.3, 0.16, flick.gain);
  k.lfo(9.7, 0.12, flick.gain);
  const hum = k.gain(0.1);
  k.osc('sine', 55).connect(hum);
  k.chain(k.osc('triangle', 110), k.gain(0.4), hum);
  hum.connect(k.out);
  k.chain(k.noise('pink'), k.filter('bandpass', 2800, 0.8), k.gain(0.07), k.out); // Gebläse
  k.chain(k.noise('crackle', 0.6), k.filter('bandpass', 1800, 1), k.gain(0.5), k.out); // Funkenknistern
  return {
    kit: k,
    apply(p, instant) {
      mover(k.ctx, instant)(k.out.gain, p.on ? 0.55 : 0, p.on ? 0.15 : 0.12);
    },
  };
}

const MAKERS = { engine: makeEngine, drill: makeDrill, turbo: makeTurbo, smelter: makeSmelter };
export const LOOP_NAMES = Object.keys(MAKERS);

export class LoopBank {
  constructor(rig) {
    this.rig = rig;
    this.loops = {};
  }

  // Parameter übernehmen. Baut die Schleife beim ersten Einschalten.
  set(name, p) {
    if (!MAKERS[name]) return;
    let L = this.loops[name];
    if (!L) {
      if (!p.on) return;
      L = this.loops[name] = MAKERS[name](this.rig);
      L.apply({ ...p, on: false }, true); // Startwerte ohne Gleiten, dann weich einblenden
    }
    L.apply(p, false);
    L.on = !!p.on;
    if (!L.on) L.offAt = this.rig.ctx.currentTime;
  }

  // Vom Taktgeber aufgerufen: lange stumme Schleifen abbauen.
  tick(now) {
    for (const name of LOOP_NAMES) {
      const L = this.loops[name];
      if (L && !L.on && now - L.offAt > 1.5) {
        L.kit.dispose();
        delete this.loops[name];
      }
    }
  }
}
