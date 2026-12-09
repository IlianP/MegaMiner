// Klangteppiche: je Welt ein leises Dauerbett aus gefiltertem Rauschen und
// langsam modulierten Schichten, dazu vereinzelte Details (Tropfen, Blubbern,
// Funkpiepser …), die derselbe Taktgeber wie die Musik einplant.
import { rnd, pick } from './core.js';
import { Voice } from './voice.js';
import { kit } from './loops.js';

const BEDS = [
  // 0 ── Rostcanyon: trockener Wind, ferne Steinchen
  {
    build(k) {
      const f1 = k.filter('bandpass', 520, 0.9), g1 = k.gain(0.5); // Windkörper
      k.chain(k.noise('pink'), f1, g1, k.out);
      k.lfo(0.07, 220, f1.frequency);
      k.lfo(0.13, 0.22, g1.gain);
      const f2 = k.filter('bandpass', 1700, 5), g2 = k.gain(0.12); // pfeifende Böen
      k.chain(k.noise('white'), f2, g2, k.out);
      k.lfo(0.05, 500, f2.frequency);
      k.lfo(0.11, 0.1, g2.gain);
      k.chain(k.noise('brown'), k.filter('lowpass', 160), k.gain(0.3), k.out);
    },
    detail(A, t) {
      const v = A.voice(t, { vol: rnd(0.3, 0.7), pan: rnd(-0.8, 0.8) }).wet(0.6);
      if (Math.random() < 0.15) {
        v.noise({ c: 'pink', f: rnd(700, 1100), q: 1.5, a: 1.1, d: 1.6, g: 0.25 }); // Böe
      } else {
        // ein Steinchen kullert: Klicks werden schneller und leiser
        const n = 1 + ((Math.random() * 4) | 0);
        let at = 0;
        for (let i = 0; i < n; i++) {
          const f = rnd(900, 2200);
          v.tone({ type: 'triangle', f, d: 0.035, g: 0.35 * (1 - i * 0.15), at, w: 1 });
          v.noise({ f: f * 1.5, q: 2, d: 0.012, g: 0.3, at, w: 1 });
          at += rnd(0.06, 0.16) * (1 - i * 0.12);
        }
      }
      v.finish();
      return rnd(2.5, 8);
    },
  },
  // 1 ── Kristallhöhle: tiefer Höhlenton, Wassertropfen im Hall
  {
    build(k) {
      const dr = k.gain(0.16);
      k.osc('sine', 73.4).connect(dr);
      k.osc('sine', 73.9).connect(dr); // Schwebung
      k.chain(k.osc('sine', 110.2), k.gain(0.6), dr);
      dr.connect(k.out);
      k.lfo(0.06, 0.06, dr.gain);
      const f = k.filter('lowpass', 220, 0.7);
      k.chain(k.noise('brown'), f, k.gain(0.4), k.out);
      k.lfo(0.04, 70, f.frequency);
      const air = k.gain(0.035); // Luftzug weit hinten
      k.chain(k.noise('pink'), k.filter('bandpass', 2400, 0.6), air, k.out);
      k.lfo(0.09, 0.02, air.gain);
    },
    detail(A, t) {
      const v = A.voice(t, { vol: rnd(0.35, 0.8), pan: rnd(-0.8, 0.8) }).wet(0.8);
      const f = rnd(900, 1900);
      v.tone({ f, to: f * rnd(1.4, 1.9), gl: 0.03, a: 0.002, d: rnd(0.06, 0.12), g: 0.5, w: 1 }); // "Plip"
      if (Math.random() < 0.35) v.tone({ f: f * 1.3, to: f * 2, gl: 0.03, at: rnd(0.09, 0.2), d: 0.07, g: 0.25, w: 1 });
      v.finish();
      return rnd(0.6, 3.5);
    },
  },
  // 2 ── Magmaschlund: Lavagrollen und Blubbern
  {
    build(k) {
      const f = k.filter('lowpass', 120, 1), g = k.gain(0.75);
      k.chain(k.noise('brown'), f, g, k.out);
      k.lfo(0.08, 40, f.frequency);
      k.lfo(0.15, 0.2, g.gain);
      const g2 = k.gain(0.14); // fernes Tosen
      k.chain(k.noise('pink'), k.filter('bandpass', 330, 0.8), g2, k.out);
      k.lfo(0.1, 0.07, g2.gain);
      k.chain(k.noise('crackle', 0.5), k.filter('bandpass', 2600, 1), k.gain(0.12), k.out); // Glutknistern
    },
    detail(A, t) {
      const v = A.voice(t, { vol: rnd(0.4, 0.8), pan: rnd(-0.7, 0.7) }).wet(0.3);
      const n = 1 + ((Math.random() * 3) | 0);
      let at = 0;
      for (let i = 0; i < n; i++) {
        const f = rnd(110, 260);
        v.tone({ f, to: f * rnd(1.8, 2.8), gl: rnd(0.05, 0.11), a: 0.01, d: rnd(0.08, 0.16), g: 0.6, at }); // "Blub"
        at += rnd(0.08, 0.3);
      }
      if (Math.random() < 0.2) v.noise({ type: 'highpass', f: 3000, a: 0.15, d: 0.5, g: 0.12, at, w: 1 }); // Dampf
      v.finish();
      return rnd(0.4, 2.2);
    },
  },
  // 3 ── Frostgipfel: eisiger Wind, schwache Glöckchen
  {
    build(k) {
      const f1 = k.filter('bandpass', 1800, 3), g1 = k.gain(0.3);
      k.chain(k.noise('white'), f1, g1, k.out);
      k.lfo(0.09, 700, f1.frequency);
      k.lfo(0.14, 0.14, g1.gain);
      const f2 = k.filter('bandpass', 3200, 7), g2 = k.gain(0.1); // hohes Pfeifen
      k.chain(k.noise('white'), f2, g2, k.out);
      k.lfo(0.06, 900, f2.frequency);
      k.lfo(0.1, 0.08, g2.gain);
      k.chain(k.noise('pink'), k.filter('highpass', 5000), k.gain(0.05), k.out); // Schneegriesel
      k.chain(k.noise('pink'), k.filter('lowpass', 300), k.gain(0.2), k.out);
    },
    detail(A, t) {
      const v = A.voice(t, { vol: rnd(0.25, 0.5), pan: rnd(-0.8, 0.8) }).wet(0.7);
      const n = 1 + ((Math.random() * 3) | 0);
      let at = 0;
      for (let i = 0; i < n; i++) {
        v.note('glass', v.mhz(pick([1, 2, 3, 5, 6, 7, 8, 9, 10]), 6), at, rnd(0.6, 1.2), 0.25); // Töne der lydischen Skala
        at += rnd(0.15, 0.5);
      }
      v.finish();
      return rnd(2.5, 7);
    },
  },
  // 4 ── Asteroid X-9: tiefes Raumbrummen, Funkpiepser
  {
    build(k) {
      const hum = k.gain(0.2);
      k.osc('sine', 55).connect(hum);
      k.chain(k.osc('sine', 82.7), k.gain(0.7), hum);
      k.chain(k.osc('triangle', 110.4), k.gain(0.35), hum);
      hum.connect(k.out);
      k.lfo(0.05, 0.07, hum.gain);
      k.chain(k.noise('brown'), k.filter('lowpass', 110), k.gain(0.4), k.out);
      const hi = k.gain(0.006); // ganz leises Sirren weit oben
      k.osc('sine', 3520).connect(hi);
      k.osc('sine', 3527).connect(hi);
      hi.connect(k.out);
      k.lfo(0.2, 0.004, hi.gain);
      k.chain(k.noise('pink'), k.filter('bandpass', 1400, 0.5), k.gain(0.02), k.out);
    },
    detail(A, t) {
      const v = A.voice(t, { vol: rnd(0.3, 0.6), pan: rnd(-0.8, 0.8) }).wet(0.5);
      const r = Math.random();
      if (r < 0.6) {
        // Funkpiepser: kurze und lange Töne wie Morsezeichen
        const f0 = pick([880, 1175, 1568, 2093]);
        const n = 2 + ((Math.random() * 5) | 0);
        let at = 0;
        for (let i = 0; i < n; i++) {
          const len = pick([0.04, 0.04, 0.1]);
          v.tone({ type: 'square', f: f0 * pick([1, 1, 1.5, 0.75]), raw: 1, at, a: 0.003, h: len, d: 0.012, g: 0.3, ft: 'bandpass', lp: 2000, q: 2, w: 1 });
          at += len + 0.05;
        }
      } else if (r < 0.85) {
        v.noise({ c: 'crackle', rate: 3, f: 2200, q: 1.5, a: 0.02, h: rnd(0.1, 0.4), d: 0.08, g: 0.7 }); // Störrauschen
      } else {
        v.tone({ f: rnd(400, 900), to: rnd(1500, 3000), gl: 1.2, vib: 6, vibD: 0.01, a: 0.3, d: 1.0, g: 0.12, w: 1 }); // Signal zieht vorbei
      }
      v.finish();
      return rnd(2, 7);
    },
  },
];

// Ein laufender Klangteppich. Beim Weltwechsel blendet der alte aus, der neue ein.
export class AmbientPlayer {
  constructor(rig, world, t0, fadeIn = 1.5) {
    this.rig = rig;
    this.world = world;
    this.out = rig.G(0);
    this.out.connect(rig.amb);
    this.rev = rig.G(0);
    this.rev.connect(rig.ambRev);
    for (const p of [this.out.gain, this.rev.gain]) {
      p.setValueAtTime(0, t0);
      p.setTargetAtTime(1, t0, fadeIn / 4);
    }
    this.kit = kit(rig, this.out);
    this.kit.out.gain.value = 1;
    BEDS[world].build(this.kit);
    this.nextT = t0 + rnd(0.4, 1.5);
    this.endAt = Infinity;
  }

  voice(t, o) {
    return new Voice(this.rig, t, { ...o, world: this.world }, 1, this.out, this.rev);
  }

  // Details bis `until` einplanen; jedes Detail nennt den Abstand zum nächsten.
  schedule(until, now = -1) {
    if (now >= 0 && this.nextT < now) this.nextT = now + 0.05; // nach einer Pause nicht nachholen
    while (this.nextT < until && this.nextT < this.endAt) {
      this.nextT += BEDS[this.world].detail(this, this.nextT);
    }
  }

  fadeOut(t, dur) {
    this.endAt = t;
    this.out.gain.setTargetAtTime(0, t, dur / 4);
    this.rev.gain.setTargetAtTime(0, t, dur / 4);
  }

  dispose() {
    this.endAt = -1;
    this.kit.dispose();
    try {
      this.out.disconnect();
      this.rev.disconnect();
    } catch (e) {
      /* schon getrennt */
    }
  }
}
