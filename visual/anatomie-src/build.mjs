// Baut visual/anatomie.html: anatomy-Kit + Rechenkern + live.js in eine Datei.
// node visual/anatomie-src/build.mjs   (Kit unter ~/.claude/skills/anatomy, MIT)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = join(homedir(), '.claude/skills/anatomy');
const k = await import(join(SKILL, 'kit/iso-kit.mjs'));
const { kitScript } = await import(join(SKILL, 'scripts/inline-kit.mjs'));
const strip = (s) => s.replace(/^export /gm, '');
const solver = strip(readFileSync(join(HERE, '../solver.js'), 'utf8'));
const live = readFileSync(join(HERE, 'live.js'), 'utf8');

const figure = k.figureSvg({ width: 720, height: 500, label: 'Isometrische Zeichnung: Stahlritzel und POM-Rad, um 90° gekreuzt, mit Motor, Stehlagern, Temperaturfühler und Anzeige', body: '' });
const plate = k.plateHtml({
  fig: 'Abb. 3',
  title: 'Schraubradpaar Stahl/POM',
  hint: 'Ziehen ↔ Drehmoment',
  readout: '',
  keys: [
    { mark: 'lit', label: 'Rad (POM oder Bronze), z₂ = 40' },
    { mark: 'raised', label: 'Stahlritzel, z₁ = 20, β = 45°' },
    { mark: 'line', label: 'Fühler → Anzeige ϑ (rot ab 90 °C, Grenze POM)' },
  ],
  caption: 'Achsabstand a = 84,85 mm, m_n = 2 mm, b = 20 mm wie in der Bachelorarbeit. Die Drehung ist stark verlangsamt; Zahntemperatur und Sicherheiten kommen live aus dem Rechenkern (vereinfacht nach VDI 2736).',
  body: `<div id="fig" tabindex="0" aria-label="Zeichnung, mit Pfeiltasten das Drehmoment ändern">${figure}</div>`,
});

const head = `<nav class="top"><a href="index.html">← Übersicht</a><span>Schraubräder · Isometrie</span></nav>
<h1>Ein Schraubradpaar, Stück für Stück</h1>
<p class="lede">Das Stahlritzel sitzt hinter dem POM-Rad, die Achsen kreuzen sich unter 90°. Weil die Zahnflanken aneinander entlanggleiten, wird Reibung zu Wärme. Ein Fühler misst sie an der Eingriffsstelle, die Anzeige vorne zeigt sie an. Ziehe über die Zeichnung, um das Drehmoment zu ändern, oder ersetze das POM-Rad durch ein Rad aus Bronze.</p>`;
const controls = `<div class="ctl" role="group" aria-label="Bedienung">
  <span class="lab">Paarung</span>
  <button data-pair="Stahl/POM" aria-pressed="true">Stahl / POM</button>
  <button data-pair="Stahl/Bronze" aria-pressed="false">Stahl / Bronze</button>
  <span class="lab sep">T₁</span>
  <button id="t1-" aria-label="Drehmoment kleiner">−</button><output id="t1v">0,30 Nm</output><button id="t1+" aria-label="Drehmoment größer">+</button>
</div>
<section class="notes">
  <h2>Was die Zeichnung zeigt</h2>
  <ul>
    <li><b>Steigungsrichtung.</b> Beide Räder haben β = 45° mit gleicher Steigungsrichtung. Nur so stehen die Zahnlinien an der Eingriffsstelle parallel. Auf dem Radkranz laufen sie deshalb schräg nach unten, auf dem Ritzel schräg nach oben.</li>
    <li><b>Übersetzung.</b> i = z₂/z₁ = 2: Das Rad dreht sich halb so schnell. Die Fenster im Radkörper zeigen das.</li>
    <li><b>Wärme.</b> POM läuft trocken mit μ ≈ 0,18 und leitet Wärme schlecht (R_Z ≈ 0,35 K/W, Schätzwert). Das gefettete Bronzerad hat μ ≈ 0,06 und leitet gut (≈ 0,1 K/W). Bei gleichem Moment bleibt die Nadel mit Bronze deshalb fast in Ruhe, und an der Eingriffsstelle glüht nichts.</li>
    <li><b>Grenzen.</b> Das POM-Rad verliert mit der Temperatur Festigkeit (Y_T), oberhalb von 90 °C gilt es als überlastet. Seine Flankensicherheit S_H liegt schon im Auslegungspunkt der Arbeit unter 1,2. Bronze wird stärker gepresst (größeres Z_E), hält aber ein Vielfaches: S_H ≈ 4,2 bei 0,3 Nm.</li>
  </ul>
</section>`;
const css = `<style>
.top{display:flex;justify-content:space-between;font:12px/1 var(--anatomy-mono);letter-spacing:.06em;color:var(--anatomy-muted);margin-bottom:28px}
.top a{color:var(--anatomy-text);text-decoration:none}.top a:hover{color:var(--anatomy-strong)}
h1{color:var(--anatomy-strong);font-size:clamp(24px,4vw,34px);line-height:1.15;letter-spacing:-.01em;margin:0 0 12px;font-weight:600}
.lede{max-width:62ch;margin:0 0 28px}
#fig{outline:none;touch-action:pan-y;cursor:ew-resize}
#fig:focus-visible{box-shadow:0 0 0 1px var(--anatomy-mid)}
[data-readout][data-bad="x"]{color:var(--anatomy-red)}
.heat circle{fill:var(--anatomy-red);stroke:none}
.ctl{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:18px 0 8px;font:12px/1 var(--anatomy-mono)}
.ctl .lab{color:var(--anatomy-muted);letter-spacing:.08em;text-transform:uppercase}.ctl .sep{margin-left:14px}
.ctl button{font:inherit;color:var(--anatomy-text);background:var(--anatomy-card);border:0;box-shadow:0 0 0 1px var(--anatomy-lo);padding:8px 12px;cursor:pointer;min-height:34px}
.ctl button:hover{color:var(--anatomy-strong)}
.ctl button[aria-pressed="true"]{color:var(--anatomy-strong);box-shadow:0 0 0 1px var(--anatomy-hi)}
.ctl output{min-width:72px;text-align:center;color:var(--anatomy-strong);font-variant-numeric:tabular-nums}
.notes{margin-top:36px}.notes h2{color:var(--anatomy-strong);font-size:15px;margin:0 0 10px;font-weight:600}
.notes ul{margin:0;padding-left:18px;display:grid;gap:8px}.notes b{color:var(--anatomy-strong);font-weight:600}
@media (max-width:560px){.iso-plate-corner[data-corner="readout"]{white-space:normal;text-align:right;max-width:60%}}
</style>`;
const themeScript = `const mq=matchMedia('(prefers-color-scheme: light)');const setT=()=>document.body.dataset.theme=mq.matches?'light':'dark';setT();mq.addEventListener('change',setT);\n`;

let html = k.pageHtml({ title: 'Schraubräder Isometrie', theme: 'dark', width: 760, body: head + plate + controls, script: themeScript + kitScript() + '\n' + solver + '\n' + live });
html = html.replace('<html lang="en">', '<html lang="de">').replace('</head>', `<meta name="description" content="Isometrische, bewegte Zeichnung eines Schraubradpaars Stahl/POM mit Live-Werten aus dem Rechenkern.">${css}</head>`);
writeFileSync(join(HERE, '../anatomie.html'), html);
console.log('anatomie.html', (html.length / 1024).toFixed(0), 'KB');
