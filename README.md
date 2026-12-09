# MegaMiner

3D-Arcade-Bergbauspiel für den Browser. Ein Bohr-Rover fräst sich durch fünf Welten: Erz abbauen, an der Schmelze abliefern, Münzen einsammeln, aufrüsten, Boss besiegen, mit dem Lift in die nächste Welt. Läuft auf Desktop (Maus, Tastatur, Gamepad) und Android (Touch) mit derselben Steuerung: eine Richtung und eine Aktion (Turbo).

**Spielen:** <https://megaminer.ilianos1.workers.dev>

Alle Grafiken, Klänge und die Musik entstehen im Code; es gibt keine Bilddateien, keine Tondateien und keinen Server. Konzept und Akzeptanzkriterien stehen in [docs/KONZEPT.md](docs/KONZEPT.md).

## Steuerung

| Gerät | Fahren | Turbo | Pause |
|---|---|---|---|
| Touch | Daumen aufsetzen und ziehen | Turbo-Knopf unten rechts | Pause-Knopf |
| Maus | Taste halten, der Rover fährt zum Zeiger | Rechtsklick | Pause-Knopf |
| Tastatur | WASD oder Pfeiltasten | Leertaste | Esc oder P, Ton mit M |
| Gamepad | linker Stick | A | Start |

Gebohrt wird von selbst, sobald der Rover gegen Gestein fährt. Wer auf einem Kauffeld kurz stehen bleibt, bekommt ein Kauf-Fenster mit den genauen Werten; gekauft wird erst mit dem Knopf darin (Leertaste, rechte Maustaste, A oder Antippen).

## Start

Voraussetzung: Node.js ab Version 20.

```bash
npm install
npm run dev        # Entwicklungsserver, Adresse steht in der Ausgabe
```

## Build

```bash
npm run build      # schreibt die fertige Seite nach dist/
npm run preview    # liefert dist/ lokal aus (Port 4173)
```

## Tests

```bash
npm test                              # alle Abnahmetests gegen einen frischen Build
node tests/run.mjs --kurz             # ohne den langen Autopilot-Durchlauf
node tests/run.mjs --only S6,klang    # einzelne Kriterien oder Gruppen
node tests/run.mjs --live https://megaminer.ilianos1.workers.dev   # zusätzlich die veröffentlichte Seite prüfen
```

Die Tests steuern das Spiel in Chromium über Playwright. Fehlt Playwright, installiert man es mit `npm i -D playwright && npx playwright install chromium`. Jede Prüfung gehört zu einem Akzeptanzkriterium aus dem Konzept (Teil C); der Bericht landet in `tests/out/report.json`, Bildschirmfotos daneben.

Zum Ausprobieren von Hand gibt es eine Prüfschnittstelle: Mit `?debug=1` in der Adresse lässt sich das Spiel über `window.__mm` in der Browser-Konsole steuern, zum Beispiel `__mm.autopilot(true)`, `__mm.world(2)` oder `__mm.coins(5000)`. Weitere Schalter: `fresh=1` (leerer Spielstand), `q=low|med|high`, `diff=easy|normal|hard`, `lang=de|en`, `auto=1` (Autopilot ab Start).

## Veröffentlichung

Die Seite läuft als Cloudflare Worker „megaminer“, der nur die Dateien aus `dist/` ausliefert (`wrangler.jsonc`). Cloudflare baut selbst: Jeder Push auf `main` löst dort `npm run build` und `npx wrangler deploy` aus.

Von Hand geht es auch, wenn Wrangler angemeldet ist:

```bash
npm run deploy     # baut und lädt hoch
```

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/config.js` | alle Spielwerte: Welten, Erze, Upgrades, Schwierigkeit, Zielkette |
| `src/game/` | Spiellogik: Welt, Rover, Basis, Gegner, Bosse, Ereignisse, Autopilot |
| `src/ui/` | Anzeige im Spiel, Menüs, Fahrt zwischen den Welten |
| `src/audio/` | Klangerzeugung: Geräusche, Musik, Klangteppiche |
| `src/gfx.js`, `src/input.js` | Darstellung und Eingabe |
| `tests/` | Abnahmetests |

Der Spielstand liegt im Browser (localStorage, Schlüssel `megaminer.save.v1`). Sprache: Deutsch und Englisch, je nach Browser.
