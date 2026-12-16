# cotrack-Archiv MegaMiner (vormals Projekt MM)

Stand 2026-12-16: Das cotrack-Projekt `megaminer` (MM) wurde in das Projekt **Games** (GAM) überführt und danach gelöscht.
Offene Punkte stehen jetzt unter https://cotrack.ilianos1.workers.dev/#games mit dem Label `megaminer` (Notiz „vormals MM:…“).
Diese Datei bewahrt alle 24 Punkte (offen und erledigt) als Dokumentation.

## Aufgaben

### MM:A1 – Konzept, Bau-Prompt und Akzeptanzkriterien schreiben

- Status: done · zuständig: KI · Aufwand/Nutzen: M/high
- Angelegt 2026-12-08 · geschlossen 2026-12-08
- Quelle: https://github.com/IlianP/MegaMiner/blob/ccr-2e9ed223-jv2996/docs/KONZEPT.md

Ziel: Spielkonzept, ausführlicher Prompt für Claude Code und prüfbare Akzeptanzkriterien als Dokument im Repo – vor Beginn der Umsetzung.
Vorgaben: 5 Welten (u. a. Kristallhöhle, Asteroid), Welten mit Zielen, Gegner mit einstellbarer Schwierigkeit, Levelwechsel ohne Neuanfang-Gefühl, Desktop + Android.

### MM:A2 – Cloudflare-Connector in claude.ai autorisieren

- Status: done · zuständig: Du · Aufwand/Nutzen: XS/high
- Angelegt 2026-12-08 · geschlossen 2026-12-08

Ziel: Der Cloudflare-Connector ist in der Session nicht angemeldet; ohne ihn kann die KI nicht veröffentlichen.
Schritt: In claude.ai unter Einstellungen → Connectors den Cloudflare-Connector verbinden und danach Bescheid geben.

### MM:A3 – Spiel umsetzen und gegen die Akzeptanzkriterien prüfen

- Status: done · zuständig: KI · Aufwand/Nutzen: XL/high
- Angelegt 2026-12-08 · geschlossen 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/1

Ziel: Browser-Spiel nach docs/KONZEPT.md bauen (3D, 5 Welten, Gegner, Sounds, Desktop + Touch) und jedes Akzeptanzkriterium nachweisen.

### MM:A4 – Spiel auf Cloudflare veröffentlichen

- Status: done · zuständig: KI · Aufwand/Nutzen: S/high
- Angelegt 2026-12-08 · geschlossen 2026-12-09
- Quelle: https://megaminer.ilianos1.workers.dev

Ziel: Fertigen Build als statische Seite auf Cloudflare veröffentlichen und die Adresse nennen; auf Desktop- und Android-Ansicht gegenprüfen.
Stand: Worker „megaminer“ angelegt und mit dem GitHub-Repo verbunden (Build: npm run build, Deploy: npx wrangler deploy). Vorschau aus dem Entwicklungszweig ist live; nach dem Merge baut Cloudflare automatisch aus main. Offen: Endstand veröffentlichen und gegenprüfen.

### MM:A5 – Prototyp anspielen (Desktop + Android) und Eindruck melden

- Status: open · zuständig: Du · Aufwand/Nutzen: S/high
- Angelegt 2026-12-09
- Quelle: https://megaminer.ilianos1.workers.dev

Vorschau aus dem Entwicklungszweig, Stand kann sich während der Arbeit ändern.
Besonders hilfreich: Steuerung per Touch (Android), Tempo der ersten Minuten, Lautstärke/Klang, Lesbarkeit der Anzeige.
Neustart mit leerem Spielstand: Einstellungen → „Neues Spiel“.

### MM:A6 – Am Handy prüfen: Blendet der Scheinwerfer in der Kristallhöhle noch?

- Status: open · zuständig: Du · Aufwand/Nutzen: S/high
- Angelegt 2026-12-09

Gemeldet mit drei Handy-Bildschirmfotos (Welt 2, Hochformat): weiße Fläche vor dem Rover.
Stand: Scheinwerfer, Leuchteffekt und Quarzfarbe gedämpft, neu veröffentlicht; Bestätigung am Handy steht aus.

### MM:A7 – Pull Request #1 mergen (danach veröffentlicht Cloudflare main von selbst)

- Status: done · zuständig: Du · Aufwand/Nutzen: XS/high
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/1

### MM:A8 – Vier Spielstände mit Export und Import als Datei

- Status: done · zuständig: KI · Aufwand/Nutzen: M/high
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/1

Bis zu 4 Spielstände, je mit freigeschalteter Welt, Gesamtspielzeit und ein paar Statistiken. Export als Datei und Import, damit der Stand aufs andere Gerät mitkommt. Bestehender Stand wird Spielstand 1.

### MM:A9 – Schmelze mit begrenztem Fassungsvermögen und Füllbalken

- Status: done · zuständig: KI · Aufwand/Nutzen: M/medium
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/2

Heute nimmt die Schmelze unbegrenzt auf. Idee: Fassungsvermögen je Schmelzenstufe plus Balken an der Schmelze, der sich beim Abladen füllt und beim Ausmünzen leert. Macht das Schmelze-Upgrade spürbarer, ändert aber die Balance.

### MM:A10 – Relikte auffindbar machen: Hinweis oder Radar in abgeschlossenen Welten

- Status: done · zuständig: KI · Aufwand/Nutzen: S/medium
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/2

Relikte stecken unsichtbar im Gestein. Idee: In abgeschlossenen Welten zeigt ein schwacher Pfeil oder ein Piepton die Richtung zum nächsten fehlenden Relikt – ein Grund, mit dem Lift zurückzufahren.

### MM:A11 – Statistikseite und Erfolge (Bestzeiten je Welt, Sammelziele)

- Status: done · zuständig: KI · Aufwand/Nutzen: M/medium
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/2

Die Werte werden schon erfasst (Zeit, Blöcke, Gegner, beste Combo je Welt). Idee: eigene Seite im Menü mit Bestzeiten je Welt und ein paar Erfolgen, z. B. alle 15 Relikte, Boss ohne Treffer, Combo ×50.

### MM:A12 – Rückmeldung 3: Kauf-Fenster, Spielstand-Knöpfe, Neues Spiel auf freiem Platz, Ausrichtung

- Status: done · zuständig: KI · Aufwand/Nutzen: L/high
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/2

Kauffelder öffnen ein Fenster mit genauen Werten, Kauf erst per Knopf. Knöpfe im Spielstand-Menü überlappen nicht mehr. Neues Spiel nutzt einen freien Platz. Im Vollbild bleibt die Ausrichtung fest. Tests in Hoch- und Querformat.

### MM:A13 – Am Handy prüfen: Kauf-Fenster, Vollbild-Ausrichtung und Spielstand-Menü

- Status: done · zuständig: Du · Aufwand/Nutzen: S/high
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: https://megaminer.ilianos1.workers.dev

Nur auf dem echten Gerät prüfbar: Fühlt sich der Kauf per Knopf gut an? Bleibt die Ausrichtung im Vollbild fest (OnePlus 15)? Sind die Knöpfe im Spielstand-Menü sauber?

### MM:A14 – Hinweis mit Vollbild-Knopf, wenn der Bildschirm versehentlich hin- und zurückkippt

- Status: done · zuständig: KI · Aufwand/Nutzen: S/medium
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/3

Auslöser: Ausrichtung wechselt im laufenden Spiel zweimal binnen weniger Sekunden (hin und zurück), nicht im Vollbild. Dann kleine Einblendung am Rand mit Knopf „Vollbild – Ausrichtung bleibt fest“, die nach einigen Sekunden verschwindet; höchstens zweimal je Sitzung, abschaltbar. Kein blockierendes Pop-up.

### MM:A15 – Zweite Runde anspielen: Sind Gegner und Bosse jetzt angemessen hart?

- Status: open · zuständig: Du · Aufwand/Nutzen: S/high
- Angelegt 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/5

Neues Spiel+ zählt die Welten jetzt weiter (Welt 1 wie Welt 6). Dein Stand beginnt die Runde ggf. noch einmal in Welt 1. Bitte Eindruck melden; bei Auffälligkeiten im Pausenmenü „Diagnose kopieren“ und den Text schicken.

## Ideen

### MM:I1 – Schmelze mit begrenztem Fassungsvermögen und Füllbalken

- Status: done (→ A9) · Aufwand/Nutzen: M/medium
- Angelegt 2026-12-09 · geschlossen 2026-12-09

Heute nimmt die Schmelze unbegrenzt auf. Idee: Fassungsvermögen je Schmelzenstufe plus Balken an der Schmelze, der sich beim Abladen füllt und beim Ausmünzen leert. Macht das Schmelze-Upgrade spürbarer, ändert aber die Balance.

### MM:I2 – Relikte auffindbar machen: Hinweis oder Radar in abgeschlossenen Welten

- Status: done (→ A10) · Aufwand/Nutzen: S/medium
- Angelegt 2026-12-09 · geschlossen 2026-12-09

Relikte stecken unsichtbar im Gestein. Idee: In abgeschlossenen Welten zeigt ein schwacher Pfeil oder ein Piepton die Richtung zum nächsten fehlenden Relikt – ein Grund, mit dem Lift zurückzufahren.

### MM:I3 – Statistikseite und Erfolge (Bestzeiten je Welt, Sammelziele)

- Status: done (→ A11) · Aufwand/Nutzen: M/medium
- Angelegt 2026-12-09 · geschlossen 2026-12-09

Die Werte werden schon erfasst (Zeit, Blöcke, Gegner, beste Combo je Welt). Idee: eigene Seite im Menü mit Bestzeiten je Welt und ein paar Erfolgen, z. B. alle 15 Relikte, Boss ohne Treffer, Combo ×50.

### MM:I4 – Relikt-Vision als Fundstück: Seher-Kristalle im Gestein schalten Visionen frei

- Status: open · Aufwand/Nutzen: M/medium
- Angelegt 2026-12-09

Derzeit ist die Vision im Pausenmenü immer verfügbar. Spannender: seltene Kristalle im Gestein oder Boss-Belohnungen schalten je eine Vision frei, mit kurzer Einblendung im Spiel statt Menü.

### MM:I5 – Erfolge mit Belohnung (z. B. Rover-Lackierungen) und Bestzeiten je Welt

- Status: open · Aufwand/Nutzen: M/medium
- Angelegt 2026-12-09

Erfolge sind bisher reine Sammelziele. Idee: jeder Erfolg schaltet eine Lackierung oder einen kleinen Bonus frei; dazu Bestzeiten je Welt auf der Statistikseite.

### MM:I6 – Hinweis mit Vollbild-Knopf, wenn der Bildschirm versehentlich hin- und zurückkippt

- Status: done (→ A14) · Aufwand/Nutzen: S/medium
- Angelegt 2026-12-09 · geschlossen 2026-12-09

Auslöser: Ausrichtung wechselt im laufenden Spiel zweimal binnen weniger Sekunden (hin und zurück), nicht im Vollbild. Dann kleine Einblendung am Rand mit Knopf „Vollbild – Ausrichtung bleibt fest“, die nach einigen Sekunden verschwindet; höchstens zweimal je Sitzung, abschaltbar. Kein blockierendes Pop-up.

## Warnungen

### MM:W1 – Stufe „Hart“ noch unausgewogen: erster Boss kaum zu schaffen

- Status: done
- Angelegt 2026-12-09 · geschlossen 2026-12-09
- Quelle: src/config.js

Folge: Der Testautopilot hängt auf „Hart“ am ersten Boss (über 30 Min., mehrere Zerstörungen); „Entspannt“ und „Normal“ laufen durch (rund 8–13 Min. je Welt).
Gegenmaßnahme: Boss-Erholung und Schaden auf „Hart“ nachjustieren und erneut messen (Teil von A3).

### MM:W2 – Spielzeit je Welt streut stark (Welt 1 und 2 zeitweise nahe 8 min)

- Status: open
- Angelegt 2026-12-09

Der Autopilot braucht je Welt 8–14 min, einzelne Läufe lagen vor der Anpassung unter 8 min. Nach PR 2 sechs Messungen in Folge im Zielbereich (Welt 1: 8,4–11,8 min, Welt 2: 8,1–10,2 min). Gegenmaßnahme bei Bedarf: Zielmengen in PACE (src/config.js) anheben.

### MM:W3 – Münzen kommen in späten Welten gefühlt zu schnell (Rückmeldung bei Bohrer Stufe 24)

- Status: open
- Angelegt 2026-12-09
- Quelle: https://github.com/IlianP/MegaMiner/pull/5

Nutzer findet es nicht schlimm und will keine deutliche Abschwächung. Ursache nicht gemessen. Vermutungen: Tausch billiges gegen wertvolles Erz bei vollem Laderaum (seit PR 1). Seit PR 5 skaliert die zweite Runde wie Welt 6–10, Kosten und Erzwerte wachsen dort gemeinsam. Bei Bedarf Einkommen je Minute in Welt 4/5 messen.
