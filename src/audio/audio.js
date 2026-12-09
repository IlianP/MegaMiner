// Öffentliche Klangschnittstelle von MegaMiner: `import { audio } from './audio/audio.js'`.
// Alles wird zur Laufzeit per Web Audio erzeugt, es gibt keine Klangdateien.
//
// Aufbau:
//   core.js    Master-Kette (Busse → Kompressor → Begrenzer), Rauschen, Hall
//   voice.js   Schichten-Baukasten für Einzelklänge
//   sfx.js     alle One-Shots + Stimmenverwaltung
//   loops.js   Motor, Bohrer, Turbo, Schmelze
//   music.js   Schrittsequenzer und fünf Themen
//   ambient.js Klangteppiche
//
// Nichts hier wirft Fehler nach außen: vor unlock(), ohne Web Audio oder bei
// angehaltenem Kontext sind alle Aufrufe stille No-ops.
import { createRig, applyVolumes, clamp, num } from './core.js';
import { SfxPlayer, SFX_NAMES, MATERIALS } from './sfx.js';
import { LoopBank, LOOP_NAMES } from './loops.js';
import { MusicPlayer } from './music.js';
import { AmbientPlayer } from './ambient.js';

const W = typeof window !== 'undefined' ? window : {};
const AC = W.AudioContext || W.webkitAudioContext;
const OAC = W.OfflineAudioContext || W.webkitOfflineAudioContext;

const TICK_MS = 50; // Taktgeber des Sequenzers (eigener Timer, kein requestAnimationFrame)
const LOOKAHEAD = 0.2; // so weit im Voraus werden Noten eingeplant
const WORLD_FADE = 1.5;

// Gewünschter Zustand. Wird auch vor unlock() gepflegt und dann nachgezogen.
const state = {
  vol: { master: 1, sfx: 1, music: 1, ambient: 1 },
  muted: false,
  paused: false,
  world: -1, // -1 = noch keine Welt gewählt: keine Musik, kein Klangteppich
  intensity: 0,
  loops: {},
};

let ctx = null, rig = null, sfx = null, loops = null;
let music = null, amb = null; // aktuelle Spieler
let fading = []; // ausblendende Spieler des letzten Weltwechsels: { p, until }
let timer = null, suspendTimer = null, broken = false;
const loopStamp = {}; // letzter Parameter-Zeitpunkt je Schleife (Ratenbegrenzung)

const running = () => !!ctx && ctx.state === 'running';

function guard(fn) {
  try {
    return fn();
  } catch (e) {
    console.warn('[audio]', e);
    return undefined;
  }
}

function init() {
  try {
    ctx = new AC({ latencyHint: 'interactive' });
  } catch (e) {
    ctx = new AC();
  }
  rig = createRig(ctx);
  applyVolumes(rig, state.vol, state.muted, true);
  sfx = new SfxPlayer(rig);
  loops = new LoopBank(rig);
  if (state.world >= 0) startWorld(state.world, 0.4);
  timer = setInterval(tick, TICK_MS);
  // iOS gibt den Ton erst frei, wenn in der Geste wirklich etwas abgespielt wurde.
  const b = ctx.createBufferSource();
  b.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  b.connect(ctx.destination);
  b.start(0);
}

function resume() {
  const p = ctx.resume();
  if (p && p.catch) p.catch(() => {});
}

// Taktgeber: plant Musik und Details des Klangteppichs ein, räumt auf und
// zieht Schleifen nach, die vor dem Start des Kontexts gesetzt wurden.
function tick() {
  if (!running()) return;
  guard(() => {
    const now = ctx.currentTime, until = now + LOOKAHEAD;
    if (music) music.schedule(until, now);
    if (amb) amb.schedule(until, now);
    if (fading.length) {
      fading = fading.filter((f) => {
        if (now < f.until) {
          if (f.p.schedule) f.p.schedule(until, now);
          return true;
        }
        f.p.dispose();
        return false;
      });
    }
    for (const name of LOOP_NAMES) {
      const want = state.loops[name];
      if (want && want.on && !(loops.loops[name] && loops.loops[name].on)) loops.set(name, want);
    }
    loops.tick(now);
  });
}

function startWorld(index, fadeIn) {
  const t = ctx.currentTime;
  rig.world = index;
  music = new MusicPlayer(rig, index, state.intensity, t, fadeIn);
  amb = new AmbientPlayer(rig, index, t, fadeIn);
}

function stopWorld() {
  const t = ctx.currentTime;
  for (const p of [music, amb]) {
    if (!p) continue;
    p.fadeOut(t, WORLD_FADE);
    fading.push({ p, until: t + WORLD_FADE + 0.3 });
  }
  music = amb = null;
}

function stats(buf, wantSamples) {
  let peak = 0, sum = 0, bad = 0;
  const n = buf.length, chs = buf.numberOfChannels;
  const mono = wantSamples ? new Float32Array(n) : null;
  for (let c = 0; c < chs; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const x = d[i];
      if (!Number.isFinite(x)) {
        bad++;
        continue;
      }
      const a = x < 0 ? -x : x;
      if (a > peak) peak = a;
      sum += x * x;
      if (mono) mono[i] += x / chs;
    }
  }
  const res = { peak, rms: Math.sqrt(sum / (n * chs)), length: n, sampleRate: buf.sampleRate, nonFinite: bad };
  if (mono) res.samples = mono;
  return res;
}

export const audio = {
  SFX_NAMES,
  MATERIALS,
  LOOP_NAMES,

  // Aus einer Nutzergeste aufrufen. Legt Kontext und Master-Kette beim ersten Mal
  // an und setzt den Kontext fort. Beliebig oft aufrufbar.
  unlock() {
    if (broken || !AC) return;
    try {
      if (!ctx) init();
      if (!state.paused && ctx.state !== 'running') resume();
    } catch (e) {
      broken = !ctx; // Kontext ließ sich nicht anlegen: Ton bleibt aus, das Spiel läuft weiter
      console.warn('[audio] unlock fehlgeschlagen', e);
    }
  },

  get ready() {
    return running();
  },

  // Einzelklang abfeuern. opts: { vol, pitch, pan, step, mat, world, level }
  play(name, opts) {
    if (!running()) return;
    guard(() => sfx.trigger(name, opts, ctx.currentTime + 0.003));
  },

  // Dauergeräusch steuern; darf in jedem Frame aufgerufen werden.
  setLoop(name, params) {
    if (!LOOP_NAMES.includes(name)) return;
    const p = { ...(state.loops[name] || {}), ...(params || {}) };
    p.on = !!p.on;
    const was = state.loops[name];
    state.loops[name] = p;
    if (!running()) return;
    // Höchstens alle 25 ms neue Rampen setzen; Ein/Aus geht immer sofort durch.
    const now = ctx.currentTime;
    if (was && was.on === p.on && now - (loopStamp[name] || -1) < 0.025) return;
    loopStamp[name] = now;
    guard(() => loops.set(name, p));
  },

  stopLoops() {
    for (const name of LOOP_NAMES) {
      if (state.loops[name] && state.loops[name].on) audio.setLoop(name, { on: false });
    }
  },

  // 0..4: Musikthema und Klangteppich der Welt einblenden (≈1,5 s Kreuzblende).
  // -1 / null: beides ausblenden (z. B. im Hauptmenü).
  setWorld(index) {
    const w = index == null || index < 0 ? -1 : clamp(num(index, 0) | 0, 0, 4);
    if (w === state.world) return;
    state.world = w;
    if (!ctx) return;
    guard(() => {
      stopWorld();
      if (w >= 0) startWorld(w, WORLD_FADE);
    });
  },

  // 0 ruhig | 1 mit leichter Perkussion und Arpeggio | 2 volle Besetzung
  setIntensity(level) {
    const l = clamp(num(level, 0) | 0, 0, 2);
    if (l === state.intensity) return;
    state.intensity = l;
    if (music) guard(() => music.setIntensity(l, ctx.currentTime));
  },

  // kind: 'master' | 'sfx' | 'music' | 'ambient', value 0..1.
  // Der Klangteppich hängt am Musikregler ('ambient' regelt ihn zusätzlich).
  setVolume(kind, value) {
    if (!(kind in state.vol)) return;
    state.vol[kind] = clamp(num(value, 1), 0, 1);
    if (rig) guard(() => applyVolumes(rig, state.vol, state.muted, false));
  },

  setMuted(muted) {
    state.muted = !!muted;
    if (rig) guard(() => applyVolumes(rig, state.vol, state.muted, false));
  },

  // true: in ≈60 ms ausblenden und Kontext anhalten; false: fortsetzen.
  setPaused(paused) {
    state.paused = !!paused;
    if (!ctx) return;
    guard(() => {
      clearTimeout(suspendTimer);
      const t = ctx.currentTime, g = rig.out.gain;
      if (state.paused) {
        g.setTargetAtTime(0, t, 0.012);
        suspendTimer = setTimeout(() => {
          if (state.paused && ctx.state === 'running') {
            const p = ctx.suspend();
            if (p && p.catch) p.catch(() => {});
          }
        }, 80);
      } else {
        g.setTargetAtTime(1, t, 0.04);
        if (ctx.state !== 'running') resume();
      }
    });
  },

  // Prüfschnittstelle: rendert durch dieselbe Synthese und dieselbe Master-Kette
  // in einen OfflineAudioContext. spec:
  //   { kind: 'sfx', name, opts, seconds = 1.5 }
  //   { kind: 'music', world, intensity, seconds = 8 }
  //   { kind: 'ambient', world, seconds = 4 }
  //   { kind: 'loop', name, params, seconds = 2 }
  //   { kind: 'multi', events: [{ name, opts, at }], seconds = 2, raw }   (Zusatz für Lasttests)
  // Zusätze für alle: world (Tonart der Effekte), samples: true → Mono-Abtastwerte mitliefern.
  renderOffline(spec) {
    if (!OAC) return Promise.reject(new Error('OfflineAudioContext nicht verfügbar'));
    try {
      const s = spec || {};
      const def = { sfx: 1.5, music: 8, ambient: 4, loop: 2, multi: 2 }[s.kind];
      if (!def) throw new Error('unbekannte Art: ' + s.kind);
      const sr = 44100, seconds = num(s.seconds, def);
      const off = new OAC(2, Math.ceil(sr * seconds), sr);
      const r = createRig(off);
      const w = clamp(num(s.world, 0) | 0, 0, 4);
      r.world = w;
      let extra = null;
      if (s.kind === 'sfx' || s.kind === 'multi') {
        const player = new SfxPlayer(r);
        const events = s.kind === 'sfx' ? [{ name: s.name, opts: s.opts, at: 0 }] : (s.events || []).slice().sort((a, b) => a.at - b.at);
        for (const e of events) player.trigger(e.name, e.opts, 0.02 + num(e.at, 0), !!s.raw);
      } else if (s.kind === 'music') {
        const m = new MusicPlayer(r, w, clamp(num(s.intensity, 0) | 0, 0, 2), 0, 0.05);
        m.schedule(seconds);
        extra = { notes: m.notes };
      } else if (s.kind === 'ambient') {
        const a = new AmbientPlayer(r, w, 0, 0.05);
        a.schedule(seconds);
      } else {
        new LoopBank(r).set(s.name, { on: true, ...(s.params || {}) });
      }
      return new Promise((resolve, reject) => {
        off.oncomplete = (e) => resolve({ ...stats(e.renderedBuffer, !!s.samples), ...extra });
        const p = off.startRendering(); // ältere WebKit-Versionen liefern kein Promise, nur das Ereignis
        if (p && p.catch) p.catch(reject);
      });
    } catch (e) {
      return Promise.reject(e);
    }
  },
};
