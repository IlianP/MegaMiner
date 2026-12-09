// Erfolge: werden aus dem Spielstand berechnet, freigeschaltete merkt sich der Spielstand (für die Meldung im Spiel).
const N = (de, en) => ({ de, en });
const relics = (p) => p.relics.reduce((n, r) => n + r.length, 0);
// Welten zählen über alle Durchgänge: „Neues Spiel+“ setzt nur die laufende Runde zurück
export const worlds = (p) => p.done.filter(Boolean).length + 5 * (p.ngPlus || 0);

// id, Name, Beschreibung, aktueller Wert, Ziel
export const ACHIEVEMENTS = [
  { id: 'b1', name: N('Erster Schutt', 'First rubble'), text: N('Zerlege 250 Blöcke', 'Break 250 blocks'), val: (p) => p.stats.blocks, goal: 250 },
  { id: 'b2', name: N('Tunnelbauer', 'Tunneller'), text: N('Zerlege 5.000 Blöcke', 'Break 5,000 blocks'), val: (p) => p.stats.blocks, goal: 5000 },
  { id: 'b3', name: N('Bergfresser', 'Mountain eater'), text: N('Zerlege 25.000 Blöcke', 'Break 25,000 blocks'), val: (p) => p.stats.blocks, goal: 25000 },
  { id: 'k1', name: N('Kammerjäger', 'Exterminator'), text: N('Besiege 100 Gegner', 'Defeat 100 enemies'), val: (p) => p.stats.kills, goal: 100 },
  { id: 'k2', name: N('Schwarmbrecher', 'Swarm breaker'), text: N('Besiege 1.000 Gegner', 'Defeat 1,000 enemies'), val: (p) => p.stats.kills, goal: 1000 },
  { id: 'c1', name: N('Im Fluss', 'In the flow'), text: N('Erreiche eine 25er-Kombo', 'Reach a combo of 25'), val: (p) => p.stats.bestCombo, goal: 25 },
  { id: 'c2', name: N('Kettenreaktion', 'Chain reaction'), text: N('Erreiche eine 60er-Kombo', 'Reach a combo of 60'), val: (p) => p.stats.bestCombo, goal: 60 },
  { id: 'd1', name: N('Titanbohrer', 'Titanium drill'), text: N('Bohrer auf Stufe 6', 'Drill at level 6'), val: (p) => p.levels.drill, goal: 6 },
  { id: 'd2', name: N('Plasmabohrer', 'Plasma drill'), text: N('Bohrer auf Stufe 21', 'Drill at level 21'), val: (p) => p.levels.drill, goal: 21 },
  { id: 'w1', name: N('Durch das Tor', 'Through the gate'), text: N('Schließe die erste Welt ab', 'Finish the first world'), val: worlds, goal: 1 },
  { id: 'w2', name: N('Bis zum Kern', 'To the core'), text: N('Schließe alle fünf Welten ab', 'Finish all five worlds'), val: worlds, goal: 5 },
  { id: 'r1', name: N('Schatzsucher', 'Treasure hunter'), text: N('Finde 5 Relikte', 'Find 5 relics'), val: relics, goal: 5 },
  { id: 'r2', name: N('Archäologe', 'Archaeologist'), text: N('Finde alle 15 Relikte', 'Find all 15 relics'), val: relics, goal: 15 },
  { id: 'n1', name: N('Noch eine Runde', 'One more round'), text: N('Starte „Neues Spiel+“', 'Start “New Game+”'), val: (p) => p.ngPlus, goal: 1 },
];

// Einmal erreicht bleibt erreicht, auch wenn der Wert später wieder sinkt
export const achieved = (a, p) => (Array.isArray(p.ach) && p.ach.includes(a.id)) || a.val(p) >= a.goal;

// Liefert neu erreichte Erfolge und trägt sie im Spielstand ein
export function checkAchievements(p) {
  if (!Array.isArray(p.ach)) p.ach = [];
  const out = [];
  for (const a of ACHIEVEMENTS) if (!p.ach.includes(a.id) && a.val(p) >= a.goal) { p.ach.push(a.id); out.push(a); }
  return out;
}
