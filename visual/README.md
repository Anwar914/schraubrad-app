# Visualisierungen: Schraubräder Stahl/POM

Eigenständige Seiten zum Getriebe aus der Bachelorarbeit. Die Streamlit-App (`app.py`) bleibt unverändert.

| Datei | Inhalt |
|---|---|
| `index.html` | Übersicht mit Film und Vergleichstabelle POM-Rad vs. Bronzerad |
| `machine.html` | 3D-Prüfstand mit Zahntemperatur, Momentregler und Zahnbruch (three.js über jsDelivr) |
| `teardown.html` | Zerlegbares 3D-Getriebe mit Kräften und Konsole, läuft offline (three.js eingebettet) |
| `anatomie.html` | Isometrische, bewegte SVG-Zeichnung |
| `film/schraubrad-teardown.mp4` | Rundgang aus `teardown.html`, 1280×720, 60 fps, 32 s |
| `solver.js` | Rechenkern: JS-Übertragung von `app.py`, erweitert um ein Vergleichsrad aus Bronze CuSn12, Z_E aus beiden E-Moduln und Zahntemperatur |

Ohne die Wärmeterme liefert `solver.js` dieselben Werte wie `app.py`.
Reibwerte, Wärmewiderstände und die Werte für C45 und CuSn12 sind Schätzungen (Annahmen im Kopf von `solver.js`).

Lokal starten: `python3 -m http.server` im Ordner `visual/`, dann `http://localhost:8000/` öffnen.

Neu bauen:
- `anatomie.html`: `node anatomie-src/build.mjs` (braucht das anatomy-Kit unter `~/.claude/skills/anatomy`)
- `teardown.html`: aus `teardown-src/` mit dem Bundler des teardown-Kits
