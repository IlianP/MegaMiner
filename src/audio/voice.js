// Eine "Voice" ist ein einzelnes Klangereignis aus mehreren Schichten
// (Klick, Körper, Rauschfahne …). Sie kennt nur ihr Rig, ihr Ziel und ihre
// Startzeit – dadurch läuft derselbe Code im echten und im Offline-Kontext.
import { rpm, clamp, mtof, mod, MAJ, PENT, WORLD_KEYS, shapeCurve } from './core.js';

// Skalenstufe (1 = Grundton, 8 = Oktave, 10 = Terz darüber …) → Halbtöne.
export const deg7 = (scale, deg) => {
  const d = deg - 1;
  return scale[mod(d, 7)] + 12 * Math.floor(d / 7);
};

const pentMidi = (pc, i) => pc + PENT[mod(i, 5)] + 12 * Math.floor(i / 5);

function nearestPent(pc, midi) {
  const o = Math.floor((midi - pc) / 12) * 5;
  let best = o, bd = 1e9;
  for (let i = o - 1; i <= o + 6; i++) {
    const d = Math.abs(pentMidi(pc, i) - midi);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

// Leiterstufe: steigt bis `top` und kreist danach durch die obersten fünf Töne.
// So klingt auch eine 100er-Combo weiter nach "es geht aufwärts", ohne in
// schrille Höhen zu laufen.
export function ladderIdx(step, top) {
  const s = Math.max(0, step | 0);
  return s <= top ? s : top - 4 + ((s - top - 1) % 5);
}

// Klangfarben für gestimmte Töne in Jingles.
const TIMBRE = {
  bell(v, f, at, len, g, w) {
    v.fm({ f, mus: 1, r: 3.5, i: 1.5, i2: 0.04, id: len * 0.4, at, a: 0.002, d: len, g, w });
  },
  glass(v, f, at, len, g, w) {
    v.tone({ f, mus: 1, at, a: 0.002, d: len, g, w });
    v.tone({ f: f * 2.76, mus: 1, at, a: 0.002, d: len * 0.45, g: g * 0.3, w });
    if (!v.lite) v.tone({ f: f * 5.4, mus: 1, at, a: 0.002, d: len * 0.25, g: g * 0.12, w });
  },
  chime(v, f, at, len, g, w) {
    v.tone({ f, mus: 1, at, a: 0.003, d: len, g, w });
    v.tone({ f: f * 2, mus: 1, at, a: 0.003, d: len * 0.6, g: g * 0.3, w });
    v.tone({ f: f * 3.01, mus: 1, at, a: 0.003, d: len * 0.4, g: g * 0.14, w });
  },
  pluck(v, f, at, len, g, w) {
    v.tone({ type: 'triangle', f, mus: 1, at, a: 0.002, d: len, g, w });
    v.tone({ type: 'sawtooth', f, mus: 1, at, a: 0.002, d: len * 0.7, g: g * 0.45, lp: f * 7, lpTo: f * 1.3, lpGl: 0.09, w });
  },
  brass(v, f, at, len, g, w) {
    for (const det of [-6, 7]) {
      v.tone({ type: 'sawtooth', f, det, mus: 1, at, a: 0.025, h: Math.max(0, len - 0.1), d: 0.16, g: g * 0.6, lp: f * 1.6, lpTo: f * 4.5, lpGl: 0.07, q: 1.2, w });
    }
  },
  soft(v, f, at, len, g, w) {
    v.tone({ f, mus: 1, at, a: 0.012, d: len, g, w });
    v.tone({ type: 'triangle', f: f * 2, mus: 1, at, a: 0.012, d: len * 0.6, g: g * 0.2, w });
  },
  square(v, f, at, len, g, w) {
    v.tone({ type: 'square', f, mus: 1, at, a: 0.004, h: Math.max(0, len - 0.06), d: 0.07, g: g * 0.5, lp: Math.min(5000, f * 4), w });
    v.tone({ f, mus: 1, at, a: 0.004, h: Math.max(0, len - 0.06), d: 0.07, g: g * 0.5, w });
  },
  saw(v, f, at, len, g, w) {
    for (const det of [-9, 9]) {
      v.tone({ type: 'sawtooth', f, det, mus: 1, at, a: 0.006, h: Math.max(0, len - 0.12), d: 0.2, g: g * 0.5, lp: f * 6, lpTo: f * 2, lpGl: len, q: 2, w });
    }
  },
};

export class Voice {
  // o: { vol, pitch, pan, world, var, lite }, gain: Grundpegel des Klangs
  constructor(rig, t, o = {}, gain = 1, dest = rig.sfx, revDest = rig.sfxRev) {
    const ctx = rig.ctx;
    this.rig = rig;
    this.ctx = ctx;
    this.t = t;
    this.key = WORLD_KEYS[o.world ?? rig.world] || WORLD_KEYS[0];
    const pitch = o.pitch ?? 1;
    this.p = pitch * (1 + rpm(o.var ?? 0.045)); // Geräuschanteile: deutliche Streuung
    this.pm = pitch * (1 + rpm(0.004)); // gestimmte Töne: nur ein Hauch, damit sie zur Musik passen
    this.lite = !!o.lite; // bei hoher Dichte lassen Klänge ihre Zierschichten weg
    this.level = (o.vol ?? 1) * gain;
    this.out = rig.G(this.level);
    this.tail = this.out;
    if (o.pan && ctx.createStereoPanner) {
      const pn = ctx.createStereoPanner();
      pn.pan.value = clamp(o.pan, -1, 1);
      this.out.connect(pn);
      this.tail = pn;
    }
    this.tail.connect(dest);
    this.revDest = revDest;
    this.end = t;
    this.srcs = [];
    this.last = null;
    this.wetBus = null;
    this.sendG = null;
    this.sendAmt = 0.2;
  }

  // Hallanteil für alle Schichten mit `w: 1` festlegen.
  wet(amount) {
    this.sendAmt = amount;
    if (this.sendG) this.sendG.gain.value = amount * this.level;
    return this;
  }

  _wetBus() {
    if (!this.wetBus) {
      this.wetBus = this.rig.G(1);
      this.wetBus.connect(this.out);
      this.sendG = this.rig.G(this.sendAmt * this.level);
      this.wetBus.connect(this.sendG);
      this.sendG.connect(this.revDest);
    }
    return this.wetBus;
  }

  // Verzerrer-Zweig: Rückgabe ist der Eingang, in den Schichten per `dst` spielen.
  drive(kind = 'hard', pre = 2, post = 0.5, wet = false) {
    const ws = this.ctx.createWaveShaper();
    ws.curve = shapeCurve(kind);
    const gi = this.rig.G(pre);
    const go = this.rig.G(post);
    gi.connect(ws);
    ws.connect(go);
    go.connect(wet ? this._wetBus() : this.out);
    return gi;
  }

  _run(src, t0, t1, offset) {
    if (offset === undefined) src.start(t0);
    else src.start(t0, offset);
    src.stop(t1);
    this.srcs.push(src);
    if (t1 > this.end) {
      this.end = t1;
      this.last = src;
    }
  }

  // Hüllkurve: linearer Anstieg, optionales Halten, exponentielles (natürliches)
  // oder lineares Abklingen. `d` ist die Zeit bis −60 dB.
  _env(g, t0, a, h, d, peak, lin) {
    const p = g.gain;
    p.setValueAtTime(0, t0);
    p.linearRampToValueAtTime(peak, t0 + a);
    let t1 = t0 + a;
    if (h > 0) {
      t1 += h;
      p.setValueAtTime(peak, t1);
    }
    if (lin) p.linearRampToValueAtTime(0, t1 + d);
    else {
      p.exponentialRampToValueAtTime(peak * 0.001, t1 + d);
      p.linearRampToValueAtTime(0, t1 + d + 0.006);
    }
    return t1 + d + 0.012;
  }

  _freq(param, t0, f, to, gl, pts, k = 1) {
    const top = this.ctx.sampleRate * 0.45;
    const fx = (x) => clamp(x * k, 8, top);
    param.setValueAtTime(fx(f), t0);
    if (pts) for (const [dt, fr] of pts) param.exponentialRampToValueAtTime(fx(fr), t0 + dt);
    else if (to) param.exponentialRampToValueAtTime(fx(to), t0 + gl);
  }

  // Gemeinsames Ende jeder Schicht: optionales Filter → optionale
  // Amplitudenmodulation (am/amTo/amD) → Hüllkurve → Ziel.
  _post(node, o, t0, a, h, d) {
    const ctx = this.ctx;
    if (o.lp) {
      const fl = ctx.createBiquadFilter();
      fl.type = o.ft || 'lowpass';
      fl.Q.value = o.q ?? 0.7;
      this._freq(fl.frequency, t0, o.lp, o.lpTo, o.lpGl ?? a + h + d, o.lpPts);
      node.connect(fl);
      node = fl;
    }
    if (o.am) {
      // Amplitudenmodulation: macht Töne rau (Knurren, Motoren, Knarren)
      const depth = (o.amD ?? 0.5) * 0.5;
      const ag = this.rig.G(1 - depth);
      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(o.am, t0);
      if (o.amTo) lfo.frequency.exponentialRampToValueAtTime(o.amTo, t0 + a + h + d);
      const lg = this.rig.G(depth);
      lfo.connect(lg);
      lg.connect(ag.gain);
      node.connect(ag);
      node = ag;
      this._run(lfo, t0, t0 + a + h + d + 0.012);
    }
    const g = ctx.createGain();
    const t1 = this._env(g, t0, a, h, d, o.g ?? 0.3, o.lin);
    node.connect(g);
    g.connect(o.dst || (o.w ? this._wetBus() : this.out));
    return t1;
  }

  // Oszillator-Schicht. f/to/gl/pts: Tonhöhenverlauf, vib/vibD: Vibrato,
  // lp…: Filter dahinter, mus: gestimmter Ton (kaum Zufallsverstimmung).
  tone(o) {
    const ctx = this.ctx;
    const k = o.raw ? 1 : o.mus ? this.pm : this.p;
    const t0 = this.t + (o.at || 0);
    const a = Math.max(0.001, o.a ?? 0.003), h = o.h || 0, d = o.d ?? 0.15;
    if (!((o.g ?? 0.3) > 0)) return;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    this._freq(osc.frequency, t0, o.f, o.to, o.gl ?? a + h + d, o.pts, k);
    if (o.det) osc.detune.value = o.det;
    const t1 = this._post(osc, o, t0, a, h, d);
    if (o.vib) {
      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(o.vib, t0);
      if (o.vibTo) lfo.frequency.exponentialRampToValueAtTime(o.vibTo, t1);
      const lg = ctx.createGain();
      lg.gain.value = (o.vibD ?? 0.02) * o.f * k;
      lfo.connect(lg);
      lg.connect(osc.frequency);
      this._run(lfo, t0, t1);
    }
    this._run(osc, t0, t1);
  }

  // Rausch-Schicht aus den geteilten Puffern (c: white | pink | brown | crackle).
  noise(o) {
    const ctx = this.ctx;
    const t0 = this.t + (o.at || 0);
    const a = Math.max(0.001, o.a ?? 0.002), h = o.h || 0, d = o.d ?? 0.1;
    if (!((o.g ?? 0.3) > 0)) return;
    const src = ctx.createBufferSource();
    src.buffer = this.rig.noise(o.c || 'white');
    src.loop = true;
    src.playbackRate.value = o.rate || 1;
    const fl = ctx.createBiquadFilter();
    fl.type = o.type || 'bandpass';
    fl.Q.value = o.q ?? 1;
    this._freq(fl.frequency, t0, o.f, o.to, o.gl ?? a + h + d, o.pts, this.p);
    src.connect(fl);
    const t1 = this._post(fl, o, t0, a, h, d);
    this._run(src, t0, t1, Math.random() * (src.buffer.duration - 0.2));
  }

  // Zwei-Operator-FM: glockige, metallische und "Zap"-Klänge.
  // r: Frequenzverhältnis, i → i2 über id: Modulationsindex (Helligkeit).
  fm(o) {
    const ctx = this.ctx;
    const k = o.raw ? 1 : o.mus ? this.pm : this.p;
    const t0 = this.t + (o.at || 0);
    const a = Math.max(0.001, o.a ?? 0.002), h = o.h || 0, d = o.d ?? 0.2;
    if (!((o.g ?? 0.3) > 0)) return;
    const r = o.r ?? 2, len = a + h + d;
    const car = ctx.createOscillator();
    car.type = o.type || 'sine';
    const mo = ctx.createOscillator();
    this._freq(car.frequency, t0, o.f, o.to, o.gl ?? len, o.pts, k);
    this._freq(mo.frequency, t0, o.f * r, o.to && o.to * r, o.gl ?? len, o.pts && o.pts.map(([dt, f]) => [dt, f * r]), k);
    const mg = ctx.createGain();
    const dev = o.f * k * r;
    const i1 = Math.max(0.001, o.i ?? 2), i2 = Math.max(0.001, o.i2 ?? i1 * 0.1);
    mg.gain.setValueAtTime(i1 * dev, t0);
    mg.gain.exponentialRampToValueAtTime(i2 * dev, t0 + (o.id ?? len * 0.5));
    mo.connect(mg);
    mg.connect(car.frequency);
    const t1 = this._post(car, o, t0, a, h, d);
    this._run(mo, t0, t1);
    this._run(car, t0, t1);
  }

  // Mehrere Sinus-Teiltöne: list = [[Verhältnis, Pegel, Abklingfaktor], …]
  partials(f, list, o = {}) {
    for (const [ratio, gain, dm] of list) {
      this.tone({ ...o, f: f * ratio, g: (o.g ?? 0.3) * gain, d: (o.d ?? 0.3) * (dm ?? 1) });
    }
  }

  // Gestimmter Ton in einer Klangfarbe (siehe TIMBRE).
  note(timbre, f, at, len, g, w = 1) {
    TIMBRE[timbre](this, f, at, len, g, w);
  }

  // Dur-Stufe über dem hellen Grundton der Welt (für Belohnungen und Jingles).
  hz(deg, oct = 4) {
    return mtof(12 * (oct + 1) + this.key.happy + deg7(MAJ, deg));
  }

  // Stufe in der eigentlichen Skala des Musikthemas (für düstere Stinger).
  mhz(deg, oct = 3) {
    return mtof(12 * (oct + 1) + this.key.tonic + deg7(this.key.scale, deg));
  }

  // Pentatonische Leiter: `base` (MIDI) rastet auf den nächsten Leiterton der
  // Welttonart ein, `step` klettert von dort, `extra` versetzt zusätzlich.
  lad(base, step, top = 12, extra = 0) {
    const pc = this.key.happy;
    return mtof(pentMidi(pc, nearestPent(pc, base) + ladderIdx(step, top) + extra));
  }

  // Nach dem Aufbau aufrufen: räumt die Knoten ab, sobald die letzte Quelle endet.
  finish() {
    if (this.last) this.last.onended = () => this.dispose();
    return this.end;
  }

  dispose() {
    try {
      this.tail.disconnect();
      if (this.sendG) this.sendG.disconnect();
    } catch (e) {
      /* schon getrennt */
    }
  }

  // Stimme vorzeitig beenden (Stimmenklau): kurz ausblenden statt hart abschneiden.
  kill(now) {
    try {
      this.out.gain.setTargetAtTime(0, now, 0.008);
      if (this.sendG) this.sendG.gain.setTargetAtTime(0, now, 0.008);
      for (const s of this.srcs) s.stop(now + 0.05);
    } catch (e) {
      /* Quelle war schon zu Ende */
    }
    this.end = Math.min(this.end, now + 0.05);
  }
}
