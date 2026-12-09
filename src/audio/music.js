// Musik: ein Schrittsequenzer auf Sechzehntel-Raster mit fünf Themen.
// Der Sequenzer selbst kennt keinen Timer: `schedule(until)` plant alle
// Schritte bis zu einem Zeitpunkt. Live ruft ihn der 50-ms-Taktgeber aus
// audio.js mit 0,2 s Vorlauf auf, offline wird einmal die ganze Dauer geplant.
import { mtof, mod } from './core.js';
import { deg7 } from './voice.js';

// ---------------------------------------------------------------------------
// Instrumente. Signatur immer (S, out, t, …): S = Spieler (ctx, rig), out = Spurbus.

// Knoten nach Notenende vom Bus trennen, sonst sammeln sie sich dort an.
const done = (src, last) => {
  src.onended = () => {
    try {
      last.disconnect();
    } catch (e) {
      /* schon getrennt */
    }
  };
};

// Anschlag-Abkling-Hüllkurve (Schlagwerk, Zupfen, Glocken)
function ad(ctx, t, a, peak, d) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(peak * 0.001, t + a + d);
  g.gain.linearRampToValueAtTime(0, t + a + d + 0.005);
  return [g, t + a + d + 0.01];
}

// gehaltene Hüllkurve (Bass, Lead, Flächen)
function asr(ctx, t, a, peak, dur, r) {
  const g = ctx.createGain();
  const te = t + Math.max(dur, a + 0.005);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, te);
  g.gain.linearRampToValueAtTime(0, te + r);
  return [g, te + r + 0.01];
}

// optionales Panorama am Kettenende
function panTo(S, out, pan) {
  if (!pan || !S.ctx.createStereoPanner) return null;
  const p = S.ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(out);
  return p;
}

// Rauschstoß durch ein Filter: Grundlage für Snare, Hi-Hat, Shaker …
function nz(S, out, t, v, type, f, q, d, a = 0.001, c = 'white') {
  const ctx = S.ctx;
  const src = ctx.createBufferSource();
  src.buffer = S.rig.noise(c);
  src.loop = true;
  const fl = ctx.createBiquadFilter();
  fl.type = type;
  fl.frequency.value = f;
  fl.Q.value = q;
  const [g, te] = ad(ctx, t, a, v, d);
  src.connect(fl);
  fl.connect(g);
  g.connect(out);
  src.start(t, Math.random() * 2);
  src.stop(te);
  done(src, g);
}

// einzelner Oszillator mit Abkling-Hüllkurve und optionalem Tonhöhenfall
function blip(S, out, t, type, f, v, a, d, f2, sweep) {
  const ctx = S.ctx;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + sweep);
  const [g, te] = ad(ctx, t, a, v, d);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(te);
  done(o, g);
}

const I = {
  kick(S, out, t, v, o = {}) {
    const f = o.f || 50;
    blip(S, out, t, 'sine', f * (o.drop || 3.4), v, 0.002, o.d || 0.3, f, o.sweep || 0.07);
    nz(S, out, t, v * (o.click ?? 0.3), 'highpass', 2500, 0.7, 0.012);
  },
  snare(S, out, t, v, o = {}) {
    const d = o.d || 0.17;
    nz(S, out, t, v * 0.8, 'highpass', o.hp || 1400, 0.7, d);
    nz(S, out, t, v * 0.5, 'bandpass', o.bp || 2400, 1, d * 0.7);
    blip(S, out, t, 'triangle', o.tone || 195, v * 0.6, 0.002, 0.09, (o.tone || 195) * 0.75, 0.06);
  },
  hat(S, out, t, v, o = {}) {
    nz(S, out, t, v, 'highpass', o.f || 7500, 0.7, o.d || 0.04);
  },
  clap(S, out, t, v) {
    for (const dt of [0, 0.011, 0.023]) nz(S, out, t + dt, v * 0.6, 'bandpass', 1400, 1.3, 0.02);
    nz(S, out, t + 0.03, v, 'bandpass', 1500, 1, 0.14);
  },
  tom(S, out, t, v, f, d = 0.26) {
    blip(S, out, t, 'sine', f * 1.7, v, 0.002, d, f, 0.05);
    nz(S, out, t, v * 0.25, 'lowpass', 700, 0.7, 0.03);
  },
  wood(S, out, t, v, f) {
    blip(S, out, t, 'sine', f, v, 0.001, 0.05);
    blip(S, out, t, 'sine', f * 2.7, v * 0.4, 0.001, 0.025);
    nz(S, out, t, v * 0.3, 'highpass', 3000, 0.7, 0.006);
  },
  shaker(S, out, t, v, o = {}) {
    nz(S, out, t, v, 'bandpass', o.f || 6000, 1.2, o.d || 0.05, 0.012);
  },
  sleigh(S, out, t, v) {
    nz(S, out, t, v, 'bandpass', 9000, 4, 0.1, 0.004);
    blip(S, out, t, 'sine', 5200, v * 0.12, 0.002, 0.06);
    blip(S, out, t, 'sine', 6900, v * 0.09, 0.002, 0.05);
  },
  crash(S, out, t, v) {
    nz(S, out, t, v, 'highpass', 4200, 0.7, 1.5);
    nz(S, out, t, v * 0.6, 'bandpass', 3000, 1.5, 0.5);
  },
  // Bass: Oszillator durch Tiefpass mit Filterhüllkurve, optional Sinus darunter
  bass(S, out, t, f, dur, v, o = {}) {
    const ctx = S.ctx;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sawtooth';
    osc.frequency.value = f;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = o.q ?? 2;
    const cut = o.cut || 400;
    fl.frequency.setValueAtTime(cut * (o.env ?? 3), t);
    fl.frequency.exponentialRampToValueAtTime(cut, t + (o.fd || 0.12));
    const [g, te] = asr(ctx, t, 0.005, v, dur, o.r || 0.05);
    osc.connect(fl);
    fl.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(te);
    done(osc, g);
    if (o.sub) {
      const s = ctx.createOscillator();
      s.frequency.value = f;
      const [sg, se] = asr(ctx, t, 0.006, v * o.sub, dur, o.r || 0.05);
      s.connect(sg);
      sg.connect(out);
      s.start(t);
      s.stop(se);
      done(s, sg);
    }
  },
  // Zupfton: Dreieck + Sägezahn, Filter fällt schnell zu (Gitarre/Banjo/Synthpluck)
  pluck(S, out, t, f, dur, v, o = {}) {
    const ctx = S.ctx;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = o.q ?? 1;
    fl.frequency.setValueAtTime(Math.min(12000, f * (o.bright || 6)), t);
    fl.frequency.exponentialRampToValueAtTime(Math.min(12000, f * 1.3), t + (o.fd || 0.1));
    const [g, te] = ad(ctx, t, 0.002, v, Math.max(0.1, dur));
    const p = panTo(S, out, o.pan);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = 'triangle';
    o2.type = o.type || 'sawtooth';
    o1.frequency.value = o2.frequency.value = f;
    o2.detune.value = 5;
    const g2 = ctx.createGain();
    g2.gain.value = o.saw ?? 0.45;
    o1.connect(fl);
    o2.connect(g2);
    g2.connect(fl);
    fl.connect(g);
    g.connect(p || out);
    o1.start(t);
    o2.start(t);
    o1.stop(te);
    o2.stop(te);
    done(o1, p || g);
  },
  // FM-Glocke: Index fällt schnell ab → heller Anschlag, reiner Ausklang
  bell(S, out, t, f, dur, v, o = {}) {
    const ctx = S.ctx;
    const car = ctx.createOscillator(), mo = ctx.createOscillator(), mg = ctx.createGain();
    car.frequency.value = f;
    mo.frequency.value = f * (o.ratio || 3.5);
    const dev = f * (o.ratio || 3.5);
    mg.gain.setValueAtTime(dev * (o.idx ?? 1.4), t);
    mg.gain.exponentialRampToValueAtTime(dev * 0.03, t + dur * 0.4);
    mo.connect(mg);
    mg.connect(car.frequency);
    const [g, te] = ad(ctx, t, 0.002, v, dur);
    const p = panTo(S, out, o.pan);
    car.connect(g);
    g.connect(p || out);
    car.start(t);
    mo.start(t);
    car.stop(te);
    mo.stop(te);
    done(car, p || g);
  },
  // Celesta/Glas: Sinus mit zwei leisen Obertönen
  chime(S, out, t, f, dur, v, o = {}) {
    const ctx = S.ctx;
    const [g, te] = ad(ctx, t, 0.003, v, dur);
    const p = panTo(S, out, o.pan);
    let last;
    for (const [m, k] of [[1, 1], [2, 0.3], [o.top || 3.01, 0.13]]) {
      const os = ctx.createOscillator(), og = ctx.createGain();
      os.frequency.value = f * m;
      og.gain.value = k;
      os.connect(og);
      og.connect(g);
      os.start(t);
      os.stop(te);
      last = os;
    }
    g.connect(p || out);
    done(last, p || g);
  },
  // Fläche: je Ton zwei verstimmte Oszillatoren links/rechts, gemeinsamer Tiefpass
  pad(S, out, t, freqs, dur, v, o = {}) {
    const ctx = S.ctx;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = o.q ?? 0.8;
    const cut = o.cut || 900;
    fl.frequency.setValueAtTime(cut, t);
    if (o.open) fl.frequency.linearRampToValueAtTime(cut * o.open, t + dur);
    const a = o.a ?? 0.4, r = o.r ?? 0.6;
    const peak = (v * 0.5) / Math.sqrt(freqs.length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + r);
    const te = t + dur + r + 0.02;
    let pl = fl, pr = fl;
    if (ctx.createStereoPanner) {
      pl = ctx.createStereoPanner();
      pr = ctx.createStereoPanner();
      pl.pan.value = -0.6;
      pr.pan.value = 0.6;
      pl.connect(fl);
      pr.connect(fl);
    }
    let last;
    for (const f of freqs) {
      for (const [det, dst] of [[-(o.det || 8), pl], [o.det || 8, pr]]) {
        const os = ctx.createOscillator();
        os.type = o.type || 'sawtooth';
        os.frequency.value = f;
        os.detune.value = det;
        os.connect(dst);
        os.start(t);
        os.stop(te);
        last = os;
      }
    }
    let node = fl;
    if (o.hp) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = o.hp;
      fl.connect(hp);
      node = hp;
    }
    node.connect(g);
    g.connect(out);
    done(last, g);
  },
  // Lead: ein oder zwei Oszillatoren, Tiefpass, verzögert einsetzendes Vibrato
  lead(S, out, t, f, dur, v, o = {}) {
    const ctx = S.ctx;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = o.q ?? 1.5;
    const cut = Math.min(11000, o.cut || f * 4);
    fl.frequency.setValueAtTime(cut * 1.6, t);
    fl.frequency.exponentialRampToValueAtTime(cut, t + 0.15);
    const [g, te] = asr(ctx, t, o.a ?? 0.012, v, dur, o.r ?? 0.09);
    const oscs = [];
    for (const det of o.fat ? [-8, 8] : [0]) {
      const os = ctx.createOscillator();
      os.type = o.type || 'sawtooth';
      os.frequency.value = f;
      os.detune.value = det;
      os.connect(fl);
      os.start(t);
      os.stop(te);
      oscs.push(os);
    }
    if (o.vib && dur > 0.28) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = o.vib;
      lg.gain.setValueAtTime(0, t + 0.12);
      lg.gain.linearRampToValueAtTime(f * 0.007, t + 0.32);
      lfo.connect(lg);
      for (const os of oscs) lg.connect(os.frequency);
      lfo.start(t);
      lfo.stop(te);
    }
    fl.connect(g);
    g.connect(out);
    done(oscs[0], g);
  },
  // Pfiff/Flöte: Sinus mit kleinem Anschleifer, Vibrato und Atemrauschen
  whistle(S, out, t, f, dur, v, o = {}) {
    const ctx = S.ctx;
    const os = ctx.createOscillator();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(f * 0.965, t);
    os.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    const [g, te] = asr(ctx, t, 0.035, v, dur, 0.1);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 5.3;
    lg.gain.setValueAtTime(0, t + 0.1);
    lg.gain.linearRampToValueAtTime(f * 0.008, t + 0.3);
    lfo.connect(lg);
    lg.connect(os.frequency);
    os.connect(g);
    g.connect(out);
    os.start(t);
    lfo.start(t);
    os.stop(te);
    lfo.stop(te);
    done(os, g);
    if (o.oct) blip(S, out, t, 'triangle', f * 2, v * o.oct, 0.03, Math.max(0.15, dur));
    // Atem: schmal gefiltertes Rauschen auf der Tonhöhe
    const src = ctx.createBufferSource();
    src.buffer = S.rig.noise('pink');
    src.loop = true;
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = Math.min(9000, f * 2);
    bf.Q.value = 2.5;
    const [bg, be] = asr(ctx, t, 0.03, v * (o.breath ?? 0.5), dur, 0.08);
    src.connect(bf);
    bf.connect(bg);
    bg.connect(out);
    src.start(t, Math.random() * 2);
    src.stop(be);
    done(src, bg);
  },
  // Blech: zwei Sägezähne, Filter öffnet sich im Anschlag
  brass(S, out, t, f, dur, v, o = {}) {
    const ctx = S.ctx;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 1.3;
    fl.frequency.setValueAtTime(f * 1.4, t);
    fl.frequency.linearRampToValueAtTime(Math.min(9000, f * (o.bright || 5)), t + 0.07);
    fl.frequency.exponentialRampToValueAtTime(Math.min(9000, f * 2.6), t + 0.07 + Math.max(0.1, dur * 0.7));
    const [g, te] = asr(ctx, t, 0.03, v, dur, 0.12);
    let last;
    for (const det of [-7, 7]) {
      const os = ctx.createOscillator();
      os.type = 'sawtooth';
      os.frequency.value = f;
      os.detune.value = det;
      os.connect(fl);
      os.start(t);
      os.stop(te);
      last = os;
    }
    fl.connect(g);
    g.connect(out);
    done(last, g);
  },
};

// Jede Instrumentstimme zählt als ein Anschlag: daran lässt sich messen, wie dicht die Musik gerade ist.
for (const k of Object.keys(I)) {
  const f = I[k];
  I[k] = (S, ...a) => {
    S.notes++;
    return f(S, ...a);
  };
}

// ---------------------------------------------------------------------------
// Notation

// Akkord: Grundton (Halbtöne über dem Themengrundton, auf −5…+6 gefaltet) + Typ.
const QUAL = {
  M: [0, 4, 7], m: [0, 3, 7], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14],
  add9: [0, 4, 7, 14], p5: [0, 7, 12],
};
const ch = (root, q, bass) => {
  const r = root > 6 ? root - 12 : root;
  return { r: bass ?? r, t: QUAL[q].map((x) => x + r), third: QUAL[q][1] };
};

// Melodie: 16 Zeichen je Takt (Sechzehntel). Zahl = Skalenstufe (1 = Grundton,
// 8 = Oktave …), "-" = Ton halten, "." = Pause.
function parseMel(bars) {
  return bars.map((str, bi) => {
    const tok = str.trim().split(/\s+/);
    if (tok.length !== 16) console.warn(`[audio] Melodietakt ${bi} hat ${tok.length} statt 16 Schritte`);
    const ev = [];
    for (let i = 0; i < tok.length; i++) {
      if (tok[i] === '.' || tok[i] === '-') continue;
      let len = 1;
      while (i + len < tok.length && tok[i + len] === '-') len++;
      ev[i] = { deg: parseInt(tok[i], 10), len };
    }
    return ev;
  });
}

// Schlagmuster: x = Akzent, o = normal, g = Geisternote, . = Pause
const vel = (pat, st) => {
  const c = pat.charCodeAt(st);
  return c === 120 ? 1 : c === 111 ? 0.62 : c === 103 ? 0.3 : 0;
};
const hum = () => 0.88 + Math.random() * 0.24; // menschliche Anschlagsstreuung

// Bassmuster: 1 = Grundton, 5 = Quinte, l = Quinte darunter, 8 = Oktave,
// 3 = Akkordterz, 7 = kleine Septime. Ton hält bis zum nächsten Zeichen.
function bassNote(pat, c) {
  const k = pat[c.st];
  if (k === '.') return null;
  const semis = k === '1' ? 0 : k === '5' ? 7 : k === 'l' ? -5 : k === '8' ? 12 : k === '3' ? c.ch.third : 10;
  let len = 1;
  while (c.st + len < 16 && pat[c.st + len] === '.') len++;
  return { semis, len };
}

const arpSemis = (chord, i) => chord.t[mod(i, chord.t.length)] + 12 * Math.floor(i / chord.t.length);

// Akkordtöne eng in eine Oktave ab `lo` falten → weiche Stimmführung der Fläche
function voicing(th, chord, lo) {
  const set = new Set();
  for (const x of chord.t) set.add(lo + mod(x - lo, 12));
  return [...set].map((s) => mtof(th.tonic + s));
}

// --- wiederverwendbare Spuren ---

// Fläche: jeder Takt schlägt den Akkord neu an, die Ausklänge überlappen.
const padTrack = (lo, v, o) => (S, c, out) => {
  if (c.st !== 0) return;
  I.pad(S, out, c.t, voicing(S.th, c.ch, lo), c.d * 16, v, o);
};

// Bass nach Muster; `pats` = [normal, Fülltakt]
const bassTrack = (pats, oct, v, o, lenMax = 16) => (S, c, out) => {
  const n = bassNote(c.fill ? pats[1] : pats[0], c);
  if (!n) return;
  const acc = c.st % 4 === 0 ? 1 : 0.8;
  I.bass(S, out, c.t, mtof(S.th.tonic + 12 * oct + c.ch.r + n.semis), Math.min(n.len, lenMax) * c.d * 0.92, v * acc * hum(), o);
};

// Melodie aus th.mel. `bars`: Filter, in welchen Takten gespielt wird.
const melTrack = (inst, oct, v, o, bars) => (S, c, out) => {
  const ev = S.th.mel[c.bar][c.st];
  if (!ev || (bars && !bars(c.bar))) return;
  const f = mtof(S.th.tonic + 12 * oct + deg7(S.th.scale, ev.deg));
  inst(S, out, c.t, f, ev.len * c.d * 0.94, v * hum(), o);
};

// Arpeggio über die Akkordtöne. seqs = [A-Teil, B-Teil]; null = Pause.
const arpTrack = (inst, seqs, oct, v, dur, o = {}, spread = 0) => (S, c, out) => {
  const i = (c.B ? seqs[1] : seqs[0])[c.st];
  if (i == null) return;
  const f = mtof(S.th.tonic + 12 * oct + arpSemis(c.ch, i));
  const acc = c.st % 4 === 0 ? 1 : 0.75;
  inst(S, out, c.t, f, dur, v * acc * hum(), spread ? { ...o, pan: c.st % 2 ? spread : -spread } : o);
};

const half = (bar) => bar % 4 < 2; // "gelegentliche Melodie": zwei Takte spielen, zwei ruhen

// ---------------------------------------------------------------------------
// Themen. Jede Spur: lv = [von, bis] Intensität, vol, rev/dly = Sendpegel,
// pan, dry = zusätzlicher trockener Bus (für Bassdrum), play(S, c, out, dry).
// c = { st, bar, abs, t, d, ch, fill, B, lv }.
const N = null;

const THEMES = [
  // 0 ── Rostcanyon: warm, vorwärts, Western-Abenteuer. G-Dur-Pentatonik, leichter Shuffle.
  {
    name: 'Rostcanyon', bpm: 104, swing: 0.16, tonic: 43, scale: [0, 2, 4, 5, 7, 9, 11], echo: 3,
    prog: [
      ch(0, 'M'), ch(0, 'M'), ch(5, 'M'), ch(0, 'M'), ch(9, 'm'), ch(5, 'M'), ch(7, 'M'), ch(7, 'M'),
      ch(0, 'M'), ch(4, 'm'), ch(5, 'M'), ch(0, 'M'), ch(9, 'm'), ch(5, 'M'), ch(7, 'M'), ch(0, 'M'),
    ],
    mel: parseMel([
      '5 - - 6 8 - - - 6 - 5 - 3 - - -',
      '5 - - - - - . . 3 - 5 - 6 - 5 -',
      '8 - - 6 8 - - - 9 - 8 - 6 - - -',
      '5 - - - - - - - . . . . 3 - 5 -',
      '6 - - 5 6 - - - 8 - 6 - 5 - - -',
      '6 - - 8 6 - - - 5 - 6 - 5 - - -',
      '2 - - 3 5 - - - 6 - 5 - 3 - 2 -',
      '2 - - - - - - - - - - - . . . .',
      '8 - - 9 10 - - - 9 - 8 - 6 - - -',
      '10 - - 9 10 - - - 12 - 10 - 9 - - -',
      '8 - - 10 12 - - - 13 - 12 - 10 - - -',
      '12 - - - - - - - 10 - 9 - 8 - - -',
      '6 - - 8 10 - - - 9 - 8 - 6 - - -',
      '8 - - 6 8 - - - 9 - 10 - 9 - - -',
      '9 - - 10 12 - - - 10 - 9 - 10 - 9 -',
      '8 - - - - - - - - - - - . . . .',
    ]),
    tracks: [
      { lv: [0, 2], vol: 0.5, rev: 0.35, play: padTrack(12, 1, { cut: 950, a: 0.3, r: 0.5, det: 7 }) },
      { lv: [0, 1], vol: 0.7, play: bassTrack(['1.........l.....', '1.........l...3.'], 0, 0.7, { type: 'triangle', cut: 520, env: 1.6, sub: 0.5 }, 6) },
      // Country-Bass: Grundton und Quinte im Wechsel, mit Galopp-Auftakten
      { lv: [2, 2], vol: 0.8, play: bassTrack(['1..1l..l1..1l.l1', '1..1l..l1..13.5.'], 0, 0.75, { type: 'sawtooth', cut: 420, env: 3, q: 2, sub: 0.6 }, 2) },
      // gezupfte Akkordtöne im Galopp (Achtel + zwei Sechzehntel)
      {
        lv: [1, 2], vol: 0.42, rev: 0.2, dly: 0.22, pan: -0.25,
        play: arpTrack(I.pluck, [[0, N, 2, 1, 2, N, 3, 2, 1, N, 2, 3, 2, N, 1, 2], [3, N, 2, 1, 2, N, 1, 2, 3, N, 4, 3, 2, N, 3, 2]], 2, 0.5, 0.2, { bright: 5 }),
      },
      { lv: [0, 1], vol: 0.42, rev: 0.45, dly: 0.2, play: melTrack(I.whistle, 2, 0.5, { breath: 0.35 }, half) },
      // Lead: Mundharmonika-artig (Rechteck + Vibrato), dazu Zupfanschlag für Kontur
      {
        lv: [2, 2], vol: 0.5, rev: 0.25, dly: 0.25, pan: 0.15,
        play(S, c, out) {
          const ev = S.th.mel[c.bar][c.st];
          if (!ev) return;
          const f = mtof(S.th.tonic + 24 + deg7(S.th.scale, ev.deg));
          I.lead(S, out, c.t, f, ev.len * c.d * 0.94, 0.3 * hum(), { type: 'square', cut: f * 3, vib: 5.5 });
          I.pluck(S, out, c.t, f, 0.25, 0.35, { bright: 6 });
        },
      },
      // leichte Perkussion: Shaker und Hufschlag (hoher/tiefer Holzblock)
      {
        lv: [1, 1], vol: 0.5, rev: 0.15,
        play(S, c, out) {
          const s = vel('o.x.o.x.o.x.o.x.', c.st);
          if (s) I.shaker(S, out, c.t, 0.3 * s * hum());
          if (c.st === 0 || c.st === 8) I.wood(S, out, c.t, 0.5, 880);
          if (c.st === 3 || c.st === 11) I.wood(S, out, c.t, 0.4, 620);
        },
      },
      {
        lv: [2, 2], vol: 0.8, rev: 0.15, dry: true,
        play(S, c, out, dry) {
          const k = vel('x.......x.x.....', c.st), sn = vel(c.fill ? '....x.......x.xx' : '....x.......x...', c.st);
          const h = vel('x.oox.oox.oox.oo', c.st);
          if (k) I.kick(S, dry, c.t, 0.9 * k, { f: 52 });
          if (sn) I.snare(S, out, c.t, 0.5 * sn * hum(), { d: 0.14 });
          if (h) I.hat(S, out, c.t, 0.16 * h * hum());
          if (c.st === 4 || c.st === 12) I.shaker(S, out, c.t, 0.3, { f: 8000, d: 0.09 }); // Tamburin
          if (c.fill && c.st >= 12) I.tom(S, out, c.t, 0.4, 150 - (c.st - 12) * 15);
        },
      },
    ],
  },

  // 1 ── Kristallhöhle: geheimnisvoll, Glasglocken über tiefer Fläche. D-dorisch.
  {
    name: 'Kristallhöhle', bpm: 92, swing: 0, tonic: 38, scale: [0, 2, 3, 5, 7, 9, 10], echo: 3,
    prog: [
      ch(0, 'm9'), ch(0, 'm9'), ch(5, 'M'), ch(5, 'M'), ch(7, 'm7'), ch(10, 'M'), ch(0, 'm'), ch(0, 'm'),
      ch(0, 'm9'), ch(3, 'M'), ch(5, 'M'), ch(0, 'm'), ch(7, 'm7'), ch(10, 'M'), ch(5, 'M'), ch(0, 'm'),
    ],
    mel: parseMel([
      '5 - - - 4 - 3 - 4 - - - 1 - - -',
      '2 - - - - - 3 - 5 - - - - - - -',
      '6 - - - 5 - 4 - 5 - - - 2 - - -',
      '4 - - - - - 5 - 6 - - - - - - -',
      '8 - - - 7 - 5 - 7 - - - 5 - - -',
      '7 - - - - - 9 - 8 - - - 7 - 5 -',
      '4 - - - 3 - 2 - 1 - - - - - - -',
      '. . . . . . . . 5 - 8 - 9 - 8 -',
      '10 - - - 9 - 8 - 9 - - - 5 - - -',
      '10 - - - - - 12 - 11 - - - 10 - - -',
      '11 - - - 13 - 12 - 13 - - - 9 - - -',
      '8 - - - - - - - . . . . 5 - 7 -',
      '8 - - - 7 - 5 - 9 - - - 8 - - -',
      '7 - - - - - 9 - 11 - - - 9 - - -',
      '6 - - - 5 - 4 - 6 - - - 5 - - -',
      '8 - - - - - - - - - - - . . . .',
    ]),
    tracks: [
      { lv: [0, 2], vol: 0.55, rev: 0.5, play: padTrack(12, 1, { cut: 560, a: 0.8, r: 1.0, det: 10, open: 1.5 }) },
      { lv: [0, 1], vol: 0.7, play: bassTrack(['1...............', '1...........5...'], 0, 0.7, { type: 'triangle', cut: 380, env: 1.2, sub: 0.6 }, 14) },
      { lv: [2, 2], vol: 0.8, play: bassTrack(['1.....1...1.5...', '1.....1...1.5.78'], 0, 0.75, { type: 'square', cut: 380, env: 2.6, q: 3, sub: 0.6 }, 3) },
      // ruhig: einzelne Glocken, die lange im Hall stehen
      {
        lv: [0, 0], vol: 0.5, rev: 0.6, dly: 0.4,
        play(S, c, out) {
          const i = c.bar % 2 === 0 ? (c.st === 0 ? 2 : c.st === 10 ? 4 : N) : c.st === 6 ? 3 : N;
          if (i == null) return;
          I.bell(S, out, c.t, mtof(S.th.tonic + 36 + arpSemis(c.ch, i)), 1.8, 0.3 * hum(), { pan: c.st ? 0.4 : -0.4 });
        },
      },
      {
        lv: [1, 2], vol: 0.42, rev: 0.5, dly: 0.4,
        play: arpTrack(I.bell, [[0, N, 2, N, 3, N, 2, N, 4, N, 2, N, 3, N, 1, N], [4, N, 3, N, 2, N, 1, N, 3, N, 2, N, 1, N, 0, N]], 3, 0.3, 0.75, { idx: 1.1 }, 0.4),
      },
      { lv: [0, 1], vol: 0.42, rev: 0.55, dly: 0.35, play: melTrack(I.chime, 2, 0.4, { top: 2.76 }, half) },
      {
        lv: [2, 2], vol: 0.5, rev: 0.5, dly: 0.35,
        play(S, c, out) {
          const ev = S.th.mel[c.bar][c.st];
          if (!ev) return;
          const f = mtof(S.th.tonic + 24 + deg7(S.th.scale, ev.deg));
          const dur = ev.len * c.d;
          I.chime(S, out, c.t, f, dur + 0.5, 0.42 * hum(), { top: 2.76 });
          I.lead(S, out, c.t, f, dur * 0.9, 0.1, { type: 'triangle', cut: f * 3, a: 0.04, vib: 5 }); // trägt den Ton
        },
      },
      // leichte Perkussion: Herzschlag-Tom, Rimklick im Hall, leiser Shaker
      {
        lv: [1, 1], vol: 0.5, rev: 0.4,
        play(S, c, out) {
          const tm = vel('x.....o.........', c.st);
          if (tm) I.tom(S, out, c.t, 0.6 * tm, 73, 0.3);
          if (c.st === 4 || c.st === 12) I.wood(S, out, c.t, 0.3, 1200);
          if (c.st % 2 === 0) I.shaker(S, out, c.t, 0.1 * hum(), { f: 7000 });
        },
      },
      {
        lv: [2, 2], vol: 0.75, rev: 0.25, dry: true,
        play(S, c, out, dry) {
          const k = vel(c.fill ? 'x.....x...x..x.x' : 'x.....x...x.....', c.st);
          const sn = vel(c.fill ? '....x.......x.gx' : '....x.......x...', c.st);
          const h = vel('o.o.x.o.o.o.x.o.', c.st);
          if (k) I.kick(S, dry, c.t, 0.9 * k, { f: 46, d: 0.34 });
          if (sn) I.snare(S, out, c.t, 0.42 * sn * hum(), { d: 0.2, hp: 1100 });
          if (h) I.hat(S, out, c.t, 0.13 * h * hum(), { f: 8000 });
        },
      },
    ],
  },

  // 2 ── Magmaschlund: angespannt, treibend, tief und perkussiv. E-phrygisch.
  {
    name: 'Magmaschlund', bpm: 120, swing: 0, tonic: 40, scale: [0, 1, 3, 5, 7, 8, 10], echo: 3,
    prog: [
      ch(0, 'm'), ch(0, 'm'), ch(1, 'M'), ch(0, 'm'), ch(0, 'm'), ch(10, 'm'), ch(1, 'M'), ch(0, 'm'),
      ch(0, 'm'), ch(3, 'M'), ch(1, 'M'), ch(0, 'm'), ch(5, 'm'), ch(3, 'M'), ch(1, 'M'), ch(1, 'M'),
    ],
    mel: parseMel([
      '5 - - - - - - - 6 - - - 5 - - -',
      '3 - - - - - 2 - 1 - - - - - - -',
      '4 - - - - - - - 6 - - - 4 - - -',
      '5 - - - - - - - - - - - . . . .',
      '8 - - - - - - - 9 - - - 8 - - -',
      '7 - - - - - 6 - 4 - - - - - - -',
      '6 - - - - - 4 - 2 - - - - - 3 -',
      '1 - - - - - - - - - - - . . . .',
      '8 - - - 9 - 8 - 7 - - - 5 - - -',
      '7 - - - - - - - 10 - - - 7 - - -',
      '9 - - - - - 8 - 6 - - - 4 - - -',
      '5 - - - - - - - - - - - . . . .',
      '8 - - - 6 - - - 4 - - - 6 - - -',
      '7 - - - 5 - - - 3 - - - 5 - - -',
      '6 - - - 4 - - - 2 - - - 4 - - -',
      '2 - - - - - - - 2 - 3 - 2 - 0 -',
    ]),
    tracks: [
      // dunkle Fläche: Grundton, Quinte, Oktave + Terz, stark gefiltert
      {
        lv: [0, 2], vol: 0.55, rev: 0.3,
        play(S, c, out) {
          if (c.st !== 0) return;
          const r = S.th.tonic + c.ch.r;
          I.pad(S, out, c.t, [r, r + 7, r + 12, r + 12 + c.ch.third].map(mtof), c.d * 16, 1, { cut: 430, a: 0.5, r: 0.5, det: 9, open: 1.7 });
        },
      },
      // Herzschlag des Vulkans: dumpfe Viertel
      { lv: [0, 1], vol: 0.75, play: bassTrack(['1...1...1...1...', '1...1...1...1.1.'], 0, 0.75, { type: 'sawtooth', cut: 230, env: 2.2, fd: 0.08, sub: 0.5 }, 2) },
      { lv: [2, 2], vol: 0.85, play: bassTrack(['1.11.11.1.11.118', '1.11.11.1.118787'], 0, 0.7, { type: 'sawtooth', cut: 430, env: 4, q: 4, fd: 0.07, sub: 0.6 }, 1) },
      // phrygisches Ostinato in Achteln um den Akkordgrundton: 1 ♭2 1 ♭3 1 ♭2 1 7
      {
        lv: [1, 2], vol: 0.5, rev: 0.2, dly: 0.15, pan: 0.2,
        play(S, c, out) {
          if (c.st % 2) return;
          const th = S.th;
          const rootIdx = th.scale.indexOf(mod(c.ch.r, 12));
          const k = [0, 1, 0, 2, 0, 1, 0, -1][c.st / 2] + (c.B && c.st >= 8 ? 2 : 0);
          const f = mtof(th.tonic + 12 + deg7(th.scale, rootIdx + 1 + k) + (c.ch.r < 0 ? -12 : 0));
          I.pluck(S, out, c.t, f, 0.16, (c.st % 4 ? 0.4 : 0.55) * hum(), { bright: 3.5, saw: 0.7, fd: 0.06 });
          I.wood(S, out, c.t, 0.12, f * 2);
        },
      },
      { lv: [0, 1], vol: 0.45, rev: 0.4, dly: 0.2, play: melTrack(I.brass, 1, 0.42, { bright: 3 }, half) },
      { lv: [2, 2], vol: 0.55, rev: 0.35, dly: 0.2, play: melTrack(I.brass, 2, 0.42, { bright: 5 }) },
      // leichte Perkussion: tiefe Trommeln, metallisches Ticken
      {
        lv: [1, 1], vol: 0.6, rev: 0.3,
        play(S, c, out) {
          const tm = vel('x..x..x.....x.x.', c.st);
          if (tm) I.tom(S, out, c.t, 0.7 * tm * hum(), c.st === 12 || c.st === 14 ? 98 : 78, 0.3);
          if (c.st % 4 === 2) I.hat(S, out, c.t, 0.14, { f: 5000, d: 0.03 });
        },
      },
      {
        lv: [2, 2], vol: 0.85, rev: 0.2, dry: true,
        play(S, c, out, dry) {
          if (c.st % 4 === 0) I.kick(S, dry, c.t, 0.95, { f: 48, d: 0.28 });
          if (c.st === 4 || c.st === 12) I.snare(S, out, c.t, 0.5 * hum(), { d: 0.16, tone: 170 });
          const tm = vel(c.fill ? '..x..x..x.xxx.xx' : '..x..x....x..x.x', c.st);
          if (tm) I.tom(S, out, c.t, 0.5 * tm * hum(), c.fill && c.st >= 8 ? 150 - (c.st - 8) * 9 : c.st % 4 === 1 ? 82 : 110, 0.22);
          if (c.st % 4 === 2) I.hat(S, out, c.t, 0.15 * hum(), { f: 6500 });
          if (c.st === 0 && c.bar % 8 === 0 && c.abs > 0) I.crash(S, out, c.t, 0.22);
        },
      },
    ],
  },

  // 3 ── Frostgipfel: luftig, weit, kristalline Arpeggien. D-lydisch.
  {
    name: 'Frostgipfel', bpm: 100, swing: 0, tonic: 38, scale: [0, 2, 4, 6, 7, 9, 11], echo: 3,
    prog: [
      ch(0, 'M7'), ch(2, 'M', 0), ch(0, 'M7'), ch(2, 'M', 0), ch(9, 'm7'), ch(11, 'm7'), ch(0, 'M7'), ch(2, 'M'),
      ch(0, 'M7'), ch(2, 'M', 0), ch(4, 'm7'), ch(2, 'M'), ch(9, 'm7'), ch(11, 'm7'), ch(0, 'add9'), ch(0, 'M'),
    ],
    mel: parseMel([
      '3 - - - 5 - - - 7 - - - 5 - - -',
      '4 - - - - - 2 - 4 - - - 6 - - -',
      '5 - - - 7 - - - 8 - - - 7 - 5 -',
      '6 - - - - - - - 4 - - - - - - -',
      '5 - - - 6 - - - 8 - - - 6 - - -',
      '7 - - - 6 - - - 4 - - - 2 - - -',
      '3 - - - 5 - - - 8 - - - 10 - - -',
      '9 - - - - - - - - - - - . . . .',
      '10 - - - 8 - - - 7 - - - 5 - - -',
      '6 - - - - - 9 - 11 - - - 9 - - -',
      '10 - - - 12 - - - 10 - - - 7 - - -',
      '9 - - - - - - - 6 - - - - - - -',
      '8 - - - 6 - - - 5 - - - 6 - - -',
      '7 - - - 9 - - - 11 - - - 9 - - -',
      '10 - - - 9 - - - 8 - - - 5 - - -',
      '8 - - - - - - - - - - - . . . .',
    ]),
    tracks: [
      // helle, luftige Fläche: Hochpass nimmt ihr das Gewicht, dazu ein Hauch Rauschen
      {
        lv: [0, 2], vol: 0.45, rev: 0.6,
        play(S, c, out) {
          if (c.st !== 0) return;
          I.pad(S, out, c.t, voicing(S.th, c.ch, 24), c.d * 16, 1, { cut: 2400, hp: 320, a: 0.7, r: 0.9, det: 11 });
          nz(S, out, c.t, 0.05, 'bandpass', 4200, 0.7, c.d * 14, c.d * 6, 'pink');
        },
      },
      { lv: [0, 1], vol: 0.65, play: bassTrack(['1...............', '1.........5.....'], 0, 0.7, { type: 'triangle', cut: 420, env: 1.2, sub: 0.6 }, 14) },
      { lv: [2, 2], vol: 0.75, play: bassTrack(['1.1.8.1.1.1.8.5.', '1.1.8.1.1.5.8.87'], 0, 0.7, { type: 'square', cut: 480, env: 2.2, q: 2, sub: 0.6 }, 2) },
      {
        lv: [0, 0], vol: 0.45, rev: 0.5, dly: 0.45,
        play: arpTrack(I.chime, [[0, N, N, N, 2, N, N, N, 1, N, N, N, 3, N, N, N], [3, N, N, N, 1, N, N, N, 2, N, N, N, 0, N, N, N]], 3, 0.36, 1.0, {}, 0.5),
      },
      {
        lv: [1, 2], vol: 0.4, rev: 0.45, dly: 0.35,
        play: arpTrack(I.chime, [[0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 5, 3, 2, 1], [4, 3, 2, 1, 0, 1, 2, 3, 5, 4, 3, 2, 1, 2, 3, 4]], 3, 0.32, 0.3, {}, 0.5),
      },
      { lv: [0, 1], vol: 0.42, rev: 0.5, dly: 0.3, play: melTrack(I.whistle, 2, 0.42, { type: 'sine', oct: 0.15, breath: 0.6 }, half) },
      {
        lv: [2, 2], vol: 0.5, rev: 0.45, dly: 0.3,
        play(S, c, out) {
          const ev = S.th.mel[c.bar][c.st];
          if (!ev) return;
          const f = mtof(S.th.tonic + 24 + deg7(S.th.scale, ev.deg));
          I.whistle(S, out, c.t, f, ev.len * c.d * 0.94, 0.4 * hum(), { oct: 0.2, breath: 0.5 });
          I.chime(S, out, c.t, f * 2, 0.5, 0.14);
        },
      },
      // leichte Perkussion: Schlittenglöckchen
      {
        lv: [1, 1], vol: 0.45, rev: 0.3,
        play(S, c, out) {
          const s = vel('o.x.o.x.o.x.o.x.', c.st);
          if (s) I.sleigh(S, out, c.t, 0.3 * s * hum());
          if (c.st === 8) I.wood(S, out, c.t, 0.35, 1000);
        },
      },
      {
        lv: [2, 2], vol: 0.7, rev: 0.25, dry: true,
        play(S, c, out, dry) {
          const k = vel('x.....x.x.......', c.st), sn = vel(c.fill ? '....x.....g.x.gx' : '....x.......x...', c.st);
          const h = vel('xgogxgogxgogxgog', c.st);
          if (k) I.kick(S, dry, c.t, 0.8 * k, { f: 55, d: 0.24 });
          if (sn) {
            I.snare(S, out, c.t, 0.34 * sn * hum(), { d: 0.15, hp: 1800 });
            if (sn === 1) I.clap(S, out, c.t, 0.25);
          }
          if (h) I.hat(S, out, c.t, 0.14 * h * hum(), { f: 9000, d: 0.03 });
          if (c.st % 4 === 2) I.sleigh(S, out, c.t, 0.16);
          if (c.fill && c.st === 8) nz(S, out, c.t, 0.14, 'highpass', 5000, 0.7, 0.08, c.d * 8); // Schwung in den nächsten Abschnitt
        },
      },
    ],
  },

  // 4 ── Asteroid X-9: Synthwave. a-Moll, pulsierender Bass, Echo-Arpeggien.
  {
    name: 'Asteroid X-9', bpm: 112, swing: 0, tonic: 45, scale: [0, 2, 3, 5, 7, 8, 10], echo: 3,
    prog: [
      ch(0, 'm'), ch(0, 'm'), ch(8, 'M'), ch(8, 'M'), ch(3, 'M'), ch(3, 'M'), ch(10, 'M'), ch(10, 'M'),
      ch(0, 'm'), ch(0, 'm'), ch(8, 'M'), ch(8, 'M'), ch(5, 'm'), ch(5, 'm'), ch(7, 'M'), ch(7, 'M'),
    ],
    mel: parseMel([
      '5 - - - - - 3 - 5 - - - 8 - - -',
      '7 - - - 5 - - - - - - - 3 - 5 -',
      '6 - - - - - 5 - 6 - - - 8 - - -',
      '10 - - - 8 - - - - - - - 6 - 8 -',
      '7 - - - - - 5 - 7 - - - 10 - - -',
      '9 - - - 7 - - - - - - - 5 - 7 -',
      '9 - - - - - 7 - 9 - - - 11 - - -',
      '11 - - - 9 - - - 7 - - - 9 - 7 -',
      '8 - - - - - 7 - 8 - - - 10 - - -',
      '12 - - - 10 - - - - - - - 8 - 10 -',
      '13 - - - - - 12 - 13 - - - 10 - - -',
      '8 - - - - - - - . . . . 6 - 8 -',
      '11 - - - - - 10 - 11 - - - 13 - - -',
      '13 - - - 11 - - - - - - - 8 - 11 -',
      '12 - - - - - 9 - 12 - - - 9 - - -',
      '9 - - - - - - - 12 - - - . . . .',
    ]),
    tracks: [
      { lv: [0, 2], vol: 0.5, rev: 0.4, play: padTrack(12, 1, { cut: 650, open: 2.4, a: 0.25, r: 0.6, det: 13, q: 1.5 }) },
      { lv: [0, 1], vol: 0.7, play: bassTrack(['1...1...1...1...', '1...1...1...1.8.'], 0, 0.7, { type: 'sawtooth', cut: 280, env: 2, fd: 0.1, sub: 0.4 }, 2) },
      // rollender Sechzehntel-Bass mit Oktavsprüngen
      { lv: [2, 2], vol: 0.85, play: bassTrack(['1181118111811188', '1181118111815878'], 0, 0.62, { type: 'sawtooth', cut: 400, env: 5, q: 5, fd: 0.09, sub: 0.45 }, 1) },
      {
        lv: [1, 2], vol: 0.4, rev: 0.3, dly: 0.4,
        play: arpTrack(I.pluck, [[0, 2, 1, 2, 3, 2, 1, 2, 0, 2, 1, 2, 3, 2, 4, 2], [3, 2, 1, 2, 4, 2, 1, 2, 3, 2, 1, 2, 5, 4, 3, 2]], 2, 0.42, 0.14, { bright: 8, saw: 0.9, q: 3 }, 0.45),
      },
      { lv: [0, 1], vol: 0.4, rev: 0.45, dly: 0.35, play: melTrack(I.lead, 1, 0.34, { type: 'triangle', a: 0.03, vib: 5 }, half) },
      { lv: [2, 2], vol: 0.5, rev: 0.35, dly: 0.35, play: melTrack(I.lead, 2, 0.3, { type: 'sawtooth', fat: 1, vib: 5.6, q: 2.5 }) },
      {
        lv: [1, 1], vol: 0.6, dry: true,
        play(S, c, out, dry) {
          if (c.st === 0 || c.st === 8) I.kick(S, dry, c.t, 0.8, { f: 50 });
          if (c.st % 4 === 2) I.hat(S, out, c.t, 0.16 * hum());
        },
      },
      // volle Drums: Viertel-Kick, große Snare mit Clap, Toms im Fülltakt
      {
        lv: [2, 2], vol: 0.85, rev: 0.3, dry: true,
        play(S, c, out, dry) {
          if (c.st % 4 === 0) I.kick(S, dry, c.t, 0.95, { f: 50, d: 0.3 });
          if (c.st === 4 || c.st === 12) {
            I.snare(S, out, c.t, 0.5 * hum(), { d: 0.26, hp: 900, tone: 180 });
            I.clap(S, out, c.t, 0.3);
          }
          const h = vel('x.o.x.o.x.o.x.oo', c.st);
          if (h) I.hat(S, out, c.t, 0.15 * h * hum());
          if (c.fill && c.st >= 12) I.tom(S, out, c.t, 0.55, 165 - (c.st - 12) * 22, 0.24);
          if (c.st === 0 && c.bar % 8 === 0 && c.abs > 0) I.crash(S, out, c.t, 0.2);
        },
      },
    ],
  },
];

export const THEME_INFO = THEMES.map((t) => ({ name: t.name, bpm: t.bpm }));

// ---------------------------------------------------------------------------
// Spieler für ein Thema. Für den Weltwechsel laufen kurz zwei Spieler parallel
// (der alte blendet aus, der neue ein).
export class MusicPlayer {
  constructor(rig, world, level, t0, fadeIn = 1.5) {
    const ctx = rig.ctx, G = rig.G;
    this.rig = rig;
    this.ctx = ctx;
    this.world = world;
    const th = (this.th = THEMES[world]);
    this.level = level;
    this.notes = 0;
    this.d = 60 / th.bpm / 4;
    this.endAt = Infinity;

    this.out = G(0);
    this.out.connect(rig.music);
    this.revOut = G(0);
    this.revOut.connect(rig.musicRev);
    for (const p of [this.out.gain, this.revOut.gain]) {
      p.setValueAtTime(0, t0);
      p.setTargetAtTime(1, t0, fadeIn / 4);
    }

    // Ping-Pong-Echo im Tempo (punktierte Achtel): macht Arpeggien und Melodien weit
    const dl = ctx.createDelay(1.5), dr = ctx.createDelay(1.5);
    dl.delayTime.value = dr.delayTime.value = this.d * th.echo;
    const fb = G(0.36);
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2800;
    this.dly = G(1);
    this.dly.connect(dl);
    dl.connect(damp);
    damp.connect(dr);
    dr.connect(fb);
    fb.connect(dl);
    const side = (node, pan) => {
      if (!ctx.createStereoPanner) return node.connect(this.out);
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      node.connect(p);
      p.connect(this.out);
    };
    side(dl, -0.55);
    side(dr, 0.55);

    this.tracks = th.tracks.map((def) => {
      const on = level >= def.lv[0] && level <= def.lv[1];
      const g = G(on ? def.vol : 0);
      let tail = g;
      if (def.pan && ctx.createStereoPanner) {
        tail = ctx.createStereoPanner();
        tail.pan.value = def.pan;
        g.connect(tail);
      }
      tail.connect(this.out);
      if (def.rev) {
        const s = G(def.rev);
        g.connect(s);
        s.connect(this.revOut);
      }
      if (def.dly) {
        const s = G(def.dly);
        g.connect(s);
        s.connect(this.dly);
      }
      let gd = null;
      if (def.dry) {
        gd = G(on ? def.vol : 0);
        gd.connect(this.out);
      }
      return { def, g, gd, on, offUntil: 0 };
    });

    this.step = 0;
    this.nextT = t0 + 0.06;
  }

  // Dichte wechseln: Spuren blenden über ≈0,8 s; eine abgeschaltete Spur spielt
  // währenddessen noch weiter, damit nichts abreißt.
  setIntensity(level, t) {
    this.level = level;
    for (const tr of this.tracks) {
      const on = level >= tr.def.lv[0] && level <= tr.def.lv[1];
      if (on === tr.on) continue;
      tr.on = on;
      if (!on) tr.offUntil = t + 0.6;
      tr.g.gain.setTargetAtTime(on ? tr.def.vol : 0, t, 0.27);
      if (tr.gd) tr.gd.gain.setTargetAtTime(on ? tr.def.vol : 0, t, 0.27);
    }
  }

  // Alle Schritte bis `until` einplanen. `now` nur live: liegt der nächste
  // Schritt schon in der Vergangenheit (Timer gedrosselt), wird auf dem Raster
  // vorgesprungen statt alles Versäumte auf einmal abzufeuern.
  schedule(until, now = -1) {
    if (now >= 0 && this.nextT < now - 0.03) {
      const skip = Math.ceil((now + 0.02 - this.nextT) / this.d);
      this.step += skip;
      this.nextT += skip * this.d;
    }
    while (this.nextT < until && this.nextT < this.endAt) {
      this._step(this.step, this.nextT);
      this.step++;
      this.nextT += this.d;
    }
  }

  _step(n, t) {
    const th = this.th;
    const st = n & 15, abs = n >> 4, bar = abs % th.prog.length;
    const tt = t + (st & 1 ? th.swing * this.d : 0);
    const c = { st, bar, abs, t: tt, d: this.d, ch: th.prog[bar], fill: bar % 4 === 3, B: bar >= 8, lv: this.level };
    for (const tr of this.tracks) {
      if (tr.on || tt < tr.offUntil) tr.def.play(this, c, tr.g, tr.gd);
    }
  }

  fadeOut(t, dur) {
    this.endAt = t + dur;
    this.out.gain.setTargetAtTime(0, t, dur / 4);
    this.revOut.gain.setTargetAtTime(0, t, dur / 4);
  }

  dispose() {
    this.endAt = -1;
    try {
      this.out.disconnect();
      this.revOut.disconnect();
    } catch (e) {
      /* schon getrennt */
    }
  }
}
