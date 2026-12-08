# MegaMiner – Konzept, Bau-Prompt und Akzeptanzkriterien

Dieses Dokument ist der vollständige Auftrag an Claude Code. Teil A sagt, wie gearbeitet wird, Teil B beschreibt das Spiel, Teil C legt fest, woran das Ergebnis gemessen wird. Die Umsetzung beginnt erst, wenn alle drei Teile stehen.

## Ausgangslage

Vorlage ist ein 20-Sekunden-Werbeclip von Supercent für „Spin Miner“ (`youtu.be/Ux2ignxEvDI`). Er zeigt: Ein Bohrfahrzeug fräst sich in schräger Draufsicht durch Massen aus Würfel-Erz, die Würfel stapeln sich auf dem Fahrzeug, wandern in einen Ofen, werden zu Barren, bringen Münzen, und mit den Münzen kauft man größere Bohrer und neue Anlagen auf Kauffeldern am Boden.

Übernommen wird das Genre und seine Stärke: das Gefühl, sich durch nachgebende Blockmassen zu pflügen, und die kurze Schleife aus Abbauen, Abliefern und Aufrüsten. Nicht übernommen werden Name, Figuren, Farbwelt, Modelle und Levelaufbau des Originals. MegaMiner bekommt eine eigene Optik, eigene Welten und zusätzlich Gegner, Bosse, Ereignisse und eine Reise durch fünf Welten.

Entscheidungen des Auftraggebers:

| Thema | Entscheidung |
|---|---|
| Welten | Fünf Welten, darunter Kristallhöhle und Weltraum-Asteroid |
| Aufbau | Welten mit klaren Zielen, dauerhafter Fortschritt |
| Spannung | Gefahren und Gegner, Schwierigkeit einstellbar |
| Levelwechsel | Darf sich nie wie ein Neuanfang anfühlen |
| Geräte | Desktop und Android (Touch) im Browser |
| Hosting | Cloudflare |

---

## Teil A – Prompt für Claude Code

Du baust „MegaMiner“, ein 3D-Arcade-Bergbauspiel für den Browser. Die Spezifikation steht in Teil B, die Abnahme in Teil C. Halte dich an beides; wo die Spezifikation schweigt, entscheidest du selbst im Sinne der drei Leitziele und hältst die Entscheidung im Abschlussbericht fest.

### Leitziele, in dieser Reihenfolge

1. **Spielgefühl.** Jede Sekunde am Bohrer soll sich gut anfühlen: Blöcke geben sichtbar und hörbar nach, Trümmer fliegen, Zahlen steigen. Wenn eine Funktion das Spielgefühl nicht verbessert, kommt sie nach allem anderen.
2. **Kein Leerlauf.** Der Spieler hat immer ein Ziel vor Augen, und alle ein bis zwei Minuten passiert etwas Unerwartetes.
3. **Ein Spiel für beide Geräte.** Touch und Desktop sind gleichwertig. Keine Funktion existiert nur auf einem der beiden.

### Arbeitsweise

Arbeite in vier Phasen und prüfe am Ende jeder Phase im echten Browser (Playwright, Chromium), nicht nur im Code.

1. **Kernschleife.** Eine Welt, Fahrzeug, Blöcke, Ladung, Schmelze, ein Upgrade, Grundsound. Erst weiter, wenn sich Fahren und Fräsen in Bildschirmfotos und Messwerten richtig verhalten.
2. **Systeme.** Ziele, Gegner, Boss, Ereignisse, Turbo, Speichern, Schwierigkeit, vollständige Steuerung.
3. **Inhalt.** Alle fünf Welten, Übergänge, Module, Musik und Klangteppiche je Welt.
4. **Feinschliff und Abnahme.** Qualitätsstufen, Balance über den Autopiloten, Tests, Veröffentlichung, Abschlussbericht.

### Regeln

- Alle Spielwerte (Welten, Erze, Gegner, Kosten, Schwierigkeit) stehen als Daten in einer Konfiguration, nicht verstreut im Code. Eine neue Welt darf keine Änderung an den Systemen erfordern.
- Keine fremden Dateien: Modelle entstehen aus Grundkörpern im Code, Texturen auf einer Zeichenfläche, Klänge und Musik per Web Audio. Zur Laufzeit lädt das Spiel nichts von fremden Servern.
- Kein Nachbau der Vorlage. Eigener Name, eigene Farben, eigene Formen.
- Leistung zählt von Anfang an: Blöcke, Trümmer und Partikel als Instanzen in festen Vorräten, keine Speicheranforderungen in der Spielschleife.
- Baue eine Prüfschnittstelle ein (`window.__mm`, nur mit `?debug=1` schreibend): Zustand auslesen, Zeitraffer, Welt wechseln, Autopilot. Sie macht die Abnahme automatisch prüfbar.
- Stelle keine Rückfragen mehr. Triff die Entscheidung, die den Leitzielen am besten dient.
- Sichere Zwischenstände regelmäßig im Arbeitszweig.

### Abschluss

Liefere einen Bericht mit einer Zeile je Akzeptanzkriterium: erfüllt, nicht erfüllt oder in dieser Umgebung nicht prüfbar, jeweils mit Nachweis (Test, Messwert oder Bildschirmfoto). Was nicht erfüllt ist, wird benannt und nicht beschönigt.

---

## Teil B – Spielkonzept

### B1 Kernschleife

Der Spieler steuert einen Bohr-Rover in schräger Draufsicht. Der Bohrer arbeitet von selbst, sobald er Erz berührt.

1. **Fräsen.** Blöcke haben Lebenspunkte. Weiches Erz zerplatzt fast im Durchfahren, hartes bremst den Rover. Ist ein Erz für den Bohrer zu hart, sprühen nur Funken, und eine Anzeige nennt die nötige Bohrerstufe.
2. **Sammeln.** Trümmerwürfel fliegen per Magnet in den Laderaum und stapeln sich sichtbar auf dem Anhänger. Ist er voll, bleibt Erz liegen, und ein Pfeil zeigt zur Basis.
3. **Abliefern.** Auf dem Feld vor der Schmelze fliegt die Ladung in hohem Bogen in den Trichter. Die Schmelze arbeitet sie ab und wirft Münzen aus.
4. **Kassieren.** Münzen liegen als Haufen bereit und fliegen beim Näherkommen zum Rover und in die Anzeige.
5. **Aufrüsten.** Auf einem Kauffeld stehen bleiben lässt Münzen hineinfließen. Ist der Preis erreicht, wird die Stufe gekauft. Verlässt man das Feld vorher, bleibt der eingezahlte Betrag dort.

Ein voller Durchlauf dauert 30 bis 60 Sekunden. Abgebaute Blöcke wachsen nach, sobald der Spieler weit genug entfernt ist; Erz geht nie aus.

### B2 Steuerung – ein Konzept für Touch und Desktop

Der Kern: Das Spiel kennt nur **eine Richtung** und **eine Taste**. Alles andere geschieht durch Hinfahren und Stehenbleiben. Dadurch gibt es nichts, was auf einem Gerät fummeliger wäre als auf dem anderen.

| Eingabe | Richtung | Turbo |
|---|---|---|
| Touch | Daumen irgendwo aufsetzen und ziehen: An dieser Stelle erscheint ein Steuerknüppel. Weiter ziehen heißt schneller fahren. | Großer Knopf unten rechts |
| Maus | Taste halten: Der Rover fährt auf den Mauszeiger zu. Je weiter der Zeiger entfernt ist, desto schneller. | Rechtsklick oder Knopf anklicken |
| Tastatur | WASD oder Pfeiltasten | Leertaste |
| Gamepad | Linker Stick | A-Taste |

Touch und Maus laufen über dieselbe Logik: Die Richtung ist der Vektor von einem Ankerpunkt zum Zeiger. Bei Touch ist der Anker der erste Berührpunkt, bei der Maus der Rover selbst. Alle vier Eingaben münden in denselben Richtungswert, und das Spiel weiß nicht, woher er kommt.

Weitere Festlegungen:

- Die Kamera folgt fest; es gibt keine Kamerasteuerung und damit keinen zweiten Knüppel.
- Kämpfen heißt lenken: Der Bohrer vorn verletzt Gegner, Treffer in Seite und Heck schaden dem Rover.
- Die Eingabeart wird erkannt, nicht eingestellt. Hinweise zeigen die Bedienung des zuletzt benutzten Geräts, der Bildschirmknopf erscheint nur bei Touch in voller Größe.
- Hoch- und Querformat werden beide unterstützt; die Kamera passt den Ausschnitt an, die Anzeigen ordnen sich um.
- Menüs sind vollständig per Tippen und Klick bedienbar. Esc oder P pausiert, M schaltet stumm.

### B3 Die fünf Welten

Die Reise hat eine Richtung: von der Oberfläche in die Tiefe, per Vulkanausbruch hinauf auf einen Gipfel und von dort ins All.

| # | Welt | Stimmung | Erze | Besonderheit | Gegner | Boss | Modul nach Abschluss |
|---|---|---|---|---|---|---|---|
| 1 | Rostcanyon | Warmes Tageslicht, roter Fels | Sandstein, Kupfer, Eisen | TNT-Fässer mit Kettenreaktion | Verfolger | Torwächter | Seitensägen: breitere Fräsbahn |
| 2 | Kristallhöhle | Dunkel, leuchtende Kristalle, Scheinwerfer | Quarz, Amethyst, Smaragd | Dunkelheit, Deckeneinstürze | Verfolger, Schütze | Geodenkönigin | Kristall-Laser: schießt selbsttätig auf Gegner |
| 3 | Magmaschlund | Glut, Rauch, Lavaströme | Obsidian, Rubin, Gold | Lava verletzt, Geysire brechen aus | Verfolger, Stürmer | Magmawurm | Nachbrenner: schneller, Turbo lädt rascher |
| 4 | Frostgipfel | Kaltes Blau, Schneetreiben | Eis, Saphir, Diamant | Glatter Boden, Eiszapfenregen | Schütze, Stürmer | Eistitan | Kryo-Schild: fängt regelmäßig einen Treffer ab |
| 5 | Asteroid X-9 | Sternenhimmel, Neon | Iridium, Plasmakristall, Xenit | Meteoritenschauer, schwebende Trümmer | alle drei | Kernwächter | Abspann und „Neues Spiel+“ |

Jede Welt besteht aus drei Zonen: Startzone mit weichem Erz, Mittelzone hinter einer Wand aus hartem Gestein (verlangt eine Bohrerstufe) und Bossarena hinter einem Tor, das drei Schlüsselsteine braucht. Eine Zielkette aus sechs bis sieben Schritten führt hindurch, zum Beispiel: Erz abbauen, abliefern, Bohrer aufrüsten, Wand durchbrechen, Schlüsselsteine holen, Boss besiegen, in den Lift fahren. Eine Zielanzeige mit Fortschritt und ein Pfeil zum Zielort sind immer sichtbar.

### B4 Levelwechsel ohne Neuanfang

Ein Weltwechsel soll sich wie eine Beförderung anfühlen. Dafür gelten sechs Regeln:

1. **Nichts wird zurückgesetzt.** Münzen, alle Upgrade-Stufen, Module und sogar die geladene Fracht kommen mit. Stufen zählen über alle Welten weiter; es gibt keine „Stufe 1“ pro Welt.
2. **Die Basis reist mit.** Die Schmelze ist eine mobile Anlage. Sie fährt mit auf den Lift und klappt in der neuen Welt mit ihrer Stufe wieder auf.
3. **Jeder Abschluss macht stärker.** Der besiegte Boss hinterlässt ein dauerhaftes Modul, das am Rover sichtbar ist und sofort wirkt.
4. **Die ersten Minuten sind ein Gewinn.** Das Start-Erz der neuen Welt ist mit dem mitgebrachten Bohrer leicht zu brechen und mehr wert als das beste Erz der alten Welt. Der Spieler kommt an und ist reich, bevor die Welt ihn fordert.
5. **Der Übergang ist eine Fahrt, kein Menü.** Rover und Basis fahren auf den Lift (vor Welt 5: in die Rakete). Während der Fahrt zeigt eine Einblendung Bilanz und neues Modul; danach rollt der Rover direkt in die neue Welt.
6. **Zurück geht immer.** Über die Weltkarte am Lift sind frühere Welten anfahrbar. Mit dem starken Rover zerfällt dort alles in Sekunden, und drei versteckte Relikte je Welt (dauerhaft +5 % Münzwert pro Stück) geben einen Grund dafür.

### B5 Gegner, Gefahren, Schwierigkeit

Drei Verhaltensweisen, je Welt anders eingekleidet:

- **Verfolger** laufen auf den Rover zu und beißen in Seite und Heck.
- **Schützen** halten Abstand und schießen langsame Geschosse, denen man ausweicht.
- **Stürmer** kündigen sich mit einer Linie am Boden an und preschen dann geradeaus.

Bosse stehen in einer Arena, haben eine Lebensleiste und greifen in angekündigten Mustern an: Einschlagzonen am Boden, Geschossspiralen, herbeigerufene Gegner, ab Welt 3 Ortswechsel. Jeder Angriff ist mindestens 0,8 Sekunden vorher sichtbar. Nach einem Treffer ist der Rover eine Sekunde unverwundbar. An der Basis repariert er sich schnell, unterwegs langsam.

Wird der Rover zerstört, schleppt ihn eine Drohne zur Basis. Was das kostet, bestimmt die Schwierigkeit. Sie ist jederzeit in den Einstellungen umstellbar.

| Stufe | Gegnerleben | Gegnerschaden | Gegnerzahl | Bei Zerstörung | Boss danach | Münzbonus |
|---|---|---|---|---|---|---|
| Entspannt | ×0,6 | ×0,5 | ×0,6 | kein Verlust | behält Schaden | – |
| Normal | ×1 | ×1 | ×1 | Fracht weg | heilt 20 % | – |
| Hart | ×1,5 | ×1,6 | ×1,4 | Fracht und 10 % Münzen weg | heilt voll | +25 % |

### B6 Dynamik

- **Combo.** Jeder Block innerhalb von 1,2 Sekunden nach dem vorigen erhöht die Combo. Der Bruchklang steigt die Tonleiter hinauf, bei 10, 25, 50 und 100 gibt es einen Ausruf. Die Combo lädt den Turbo schneller und gibt einen kleinen Münzbonus.
- **Turbo.** Volle Anzeige, eine Taste: sechs Sekunden dreifache Bohrkraft, breitere Bahn, mehr Tempo, unverwundbar. Die Musik zieht an.
- **Ereignisse.** Alle 45 bis 75 Sekunden eines, mit Banner und Klang angekündigt: Goldrausch (Goldader mit dreifachem Wert für 30 Sekunden), Schatztruhe, Gegnerwelle mit Belohnung, Einsturz oder Meteoriten (neues Erz fällt, Einschläge sind angekündigt), Glücksdrohne (einfangen gibt 20 Sekunden Doppelmünzen, Supermagnet oder Dauerturbo).
- **Sonderblöcke.** TNT löst Kettenreaktionen aus, Geoden schütten Edelsteine aus.

### B7 Wirtschaft und Upgrades

Sechs Kauffelder an der Basis, alle dauerhaft und nach oben offen: Bohrer (Kraft), Motor (Tempo), Laderaum (Fassungsvermögen), Magnet (Reichweite), Panzerung (Leben), Schmelze (Tempo und Ertrag). Preise steigen je Stufe um den Faktor 1,35 bis 1,5; Erzwerte steigen je Welt etwa um den Faktor 4. Jede Welt soll auf „Normal“ 8 bis 15 Minuten dauern. Ein Autopilot spielt die Welten im Zeitraffer durch und liefert die Messwerte für die Balance.

### B8 Grafik

Echtes 3D mit three.js. Ziel ist ein sauberer, plastischer Spielzeug-Look mit starkem Licht.

- Blöcke als abgerundete Würfel mit leichter Farb- und Lagestreuung; Kristalle und Lava leuchten.
- Ein Schattenlicht je Welt, Nebel in Weltfarbe, auf hoher Stufe Leuchteffekt (Bloom).
- Rover aus Grundkörpern: Ketten, Kabine mit Fahrer, drehender Bohrkegel mit Spirale, Scheinwerfer, Anhänger mit sichtbarer Ladung. Der Bohrer wechselt über die Stufen fünfmal Material und Größe, Module sitzen sichtbar am Rover.
- Rückmeldung bei jeder Aktion: Trümmer, Staub, Funken, schwebende Zahlen, Münzflug zur Anzeige, leichtes Kamerawackeln.
- Qualitätsstufen Niedrig, Mittel, Hoch und Automatik. Die Automatik senkt die Stufe, wenn die Bildrate länger einbricht.

### B9 Sound

Alle Klänge entstehen zur Laufzeit per Web Audio.

- **Geräusche**, mindestens 40 verschiedene: Motor und Bohrer als Schleifen, deren Tonhöhe Tempo und Last folgt; Anschlag und Bruch je Material (Fels, Metall, Kristall, Glut, Eis, Fremdmaterial); Aufsammeln mit steigender Tonfolge; Laderaum voll; Entladen; Schmelze; Münzen; Einzahlen; Kauf; Zielschritt; Gegner (Alarm, Treffer, Tod); eigener Treffer, Warnton, Schild; Geschoss; Explosion; Einsturz; Ankündigung; Boss (Brüllen, Phase, Ende); Turbo (Start, Schleife, Ende); Laser; Truhe; Ereignisse; Lift; Rakete; Menüklicks.
- **Variation.** Kein Geräusch klingt zweimal gleich: Tonhöhe und Klangfarbe streuen, häufige Geräusche haben mehrere Varianten.
- **Musik.** Je Welt ein eigenes Thema aus einem Schrittsequenzer (Bass, Fläche, Tonfolge, Schlagzeug) in drei Dichten: ruhig beim Fahren, voller bei Combo, voll bei Boss und Turbo.
- **Klangteppich.** Je Welt einer: Wind, Tropfen, Grollen, Eiswind, Raumbrummen.
- Getrennte Regler für Musik und Effekte, Stummtaste, ein Begrenzer am Ausgang.

### B10 Technik

- Vite, three.js, reines JavaScript in Modulen. Kein Server, Spielstand im `localStorage`.
- Oberfläche auf Deutsch und Englisch, gewählt nach Browsersprache, umschaltbar.
- Veröffentlichung als statische Seite auf Cloudflare (`wrangler.jsonc`, Verzeichnis `dist`).
- Playwright-Tests für Start, Eingaben, Speichern, Weltwechsel und Klangerzeugung.

---

## Teil C – Akzeptanzkriterien

Jedes Kriterium nennt, wie es nachgewiesen wird: **T** automatischer Test, **M** Messwert, **B** Bildschirmfoto, **G** nur auf echtem Gerät prüfbar.

### Kernspiel

| Nr. | Kriterium | Nachweis |
|---|---|---|
| K1 | Die Kernschleife (fräsen, sammeln, abliefern, kassieren, aufrüsten) ist in den ersten 90 Sekunden einmal vollständig durchlaufbar. | T |
| K2 | Vom Start bis zum Abspann ist immer ein Ziel mit Fortschritt und Richtungspfeil sichtbar. | T, B |
| K3 | Fünf Welten mit eigener Farbwelt, mindestens drei eigenen Erzen, eigener Besonderheit und eigenem Boss; alle fünf sind nacheinander abschließbar. | T, B |
| K4 | Der Autopilot braucht auf „Normal“ je Welt 8 bis 15 Minuten Spielzeit. | M |
| K5 | Zwischen zwei Ereignissen liegen höchstens 90 Sekunden. | T |
| K6 | Combo zählt hoch und verfällt nach 1,2 Sekunden; Turbo lädt, löst aus und endet nach 6 Sekunden. | T |
| K7 | Nach dem Neuladen der Seite stimmen Münzen, Upgrade-Stufen, Module, Welt, Zielschritt und Einstellungen. | T |
| K8 | Abgebautes Erz wächst nach; in keiner Welt kann der Spieler ohne erreichbares Erz dastehen. | T |

### Levelwechsel

| Nr. | Kriterium | Nachweis |
|---|---|---|
| L1 | Münzen, Upgrade-Stufen, Module, Schmelzenstufe und geladene Fracht sind nach dem Weltwechsel unverändert. | T |
| L2 | Jeder Weltabschluss schaltet ein Modul frei, das am Rover sichtbar ist und wirkt. | T, B |
| L3 | Das Start-Erz jeder neuen Welt bricht mit dem beim Autopilot-Durchlauf mitgebrachten Bohrer in höchstens einer Sekunde und ist mindestens so viel wert wie das beste Erz der vorigen Welt. | M |
| L4 | Der Übergang läuft als Fahrt mit Bilanz ab, führt nie ins Hauptmenü und dauert höchstens 10 Sekunden. | T, B |
| L5 | Frühere Welten sind über die Weltkarte erreichbar und bleiben abgeschlossen. | T |

### Gegner und Schwierigkeit

| Nr. | Kriterium | Nachweis |
|---|---|---|
| G1 | Drei Gegnerverhalten (Verfolger, Schütze, Stürmer); ab Welt 2 hat jede Welt mindestens zwei. | T |
| G2 | Jede Welt hat einen Boss mit Lebensleiste und mindestens zwei Angriffsmustern; jeder Angriff ist mindestens 0,8 Sekunden vorher sichtbar. | T, B |
| G3 | Drei Schwierigkeitsstufen mit den Werten aus B5, im laufenden Spiel umstellbar. | T |
| G4 | Nach einer Zerstörung steht der Rover nach höchstens 3 Sekunden an der Basis; der Verlust entspricht der Tabelle. | T |
| G5 | Jeder Treffer am Rover ist sichtbar und hörbar; danach ist er eine Sekunde unverwundbar. | T |

### Steuerung

| Nr. | Kriterium | Nachweis |
|---|---|---|
| S1 | Nur mit Touch spielbar: fahren, Turbo, kaufen, Menüs, Weltwechsel. | T |
| S2 | Nur mit Tastatur spielbar. | T |
| S3 | Nur mit Maus spielbar. | T |
| S4 | Gamepad wird erkannt (Stick und A-Taste). | G |
| S5 | Die Eingabeart wechselt ohne Einstellung; die Hinweise folgen dem zuletzt benutzten Gerät. | T |
| S6 | Hoch- und Querformat funktionieren, auch beim Drehen im laufenden Spiel; nichts ist abgeschnitten oder überdeckt (geprüft bei 360×740, 915×412 und 1280×720). | T, B |
| S7 | Bedienflächen sind mindestens 48 Pixel groß und liegen innerhalb der sicheren Bildschirmränder. | T |
| S8 | Im Spiel lösen Wischen, Doppeltippen und langes Drücken kein Scrollen, Zoomen, Markieren und kein Kontextmenü aus. | T, G |
| S9 | Beim Wechsel in einen anderen Tab pausiert das Spiel und wird still. | T |

### Grafik

| Nr. | Kriterium | Nachweis |
|---|---|---|
| V1 | 3D-Darstellung mit Schatten, eigener Beleuchtung und Nebel je Welt; auf „Hoch“ mit Leuchteffekt. | B |
| V2 | Jeder Blockbruch erzeugt Trümmer und Staub; Münzen fliegen zur Anzeige. | T, B |
| V3 | Der Bohrer hat fünf Aussehensstufen; Ladung und Module sind am Rover sichtbar. | B |
| V4 | Je Welt höchstens 200 Zeichenaufrufe und 500.000 Dreiecke pro Bild. | M |
| V5 | Die Spiellogik braucht im Mittel höchstens 4 Millisekunden pro Bild (Desktop). | M |
| V6 | Die Automatik senkt die Qualitätsstufe, wenn die Bildrate drei Sekunden unter 40 liegt. | T |
| V7 | Flüssig auf einem Mittelklasse-Android-Gerät (Ziel: 50 Bilder pro Sekunde auf „Mittel“). | G |
| V8 | Keine fremden Grafiken, Marken oder Figuren. | B |

### Sound

| Nr. | Kriterium | Nachweis |
|---|---|---|
| A1 | Mindestens 40 verschiedene Geräusche, alle im Spiel ausgelöst und keines stumm. | T |
| A2 | Jede der sechs Materialklassen hat einen eigenen Anschlag- und Bruchklang. | T |
| A3 | Wiederholte Geräusche streuen in der Tonhöhe; der Bruchklang steigt mit der Combo. | T |
| A4 | Fünf Musikthemen und fünf Klangteppiche; die Musik hat drei Dichten, die dem Geschehen folgen. | T |
| A5 | Kein Übersteuern: Die Spitze bleibt im Offline-Test unter 0 dBFS. | M |
| A6 | Getrennte Regler für Musik und Effekte, Stummtaste; Ton beginnt erst nach der ersten Eingabe. | T |
| A7 | Die Klänge wirken befriedigend und nicht störend. | G |

### Technik und Hosting

| Nr. | Kriterium | Nachweis |
|---|---|---|
| T1 | Statische Seite ohne Server; zur Laufzeit keine Anfragen an fremde Adressen. | T |
| T2 | JavaScript und CSS zusammen höchstens 500 kB (gzip). | M |
| T3 | Ein Autopilot-Lauf durch alle Welten erzeugt keine Konsolenfehler. | T |
| T4 | Chrome auf Desktop und Android ist Pflicht; für Firefox und Safari gibt es keine Sonderwege. | T, G |
| T5 | Das Spiel ist unter einer https-Adresse auf Cloudflare erreichbar. | T |
| T6 | README beschreibt Start, Build, Tests und Veröffentlichung. | B |
