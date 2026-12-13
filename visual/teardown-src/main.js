// Schraubradgetriebe Stahl/POM (Vergleich Stahl/Bronze) als Teardown-Seite: eine Konsole (1600 × 900), die man Baugruppe für Baugruppe
// zerlegt. Ein Eingang treibt alles: der Ritzelwinkel aus n1 (gezeigt 1:12). Kräfte, Temperatur und Sicherheiten
// kommen aus solver.js (Rechenmodell der Bachelorarbeit). Ohne Eingabe läuft eine Tour mit Cursor; ein Klick,
// Ziehen oder eine Taste übernimmt, nach 25 s Ruhe läuft die Tour weiter. ?render: Uhr steht, window.seek(t) zeichnet
// den Tour-Zeitpunkt t (für die Filmaufnahme mit capture.mjs).
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {rechne, BA_DEFAULT, PAARUNGEN, fmt} from '../solver.js';

const W = 1600, H = 900, IDLE = 25, DURATION = 32;
const RENDER = new URLSearchParams(location.search).has('render');
const C = {bg: '#f3ece1', ink: '#2a2521', mute: '#9b8f80', faint: '#d9cdbb', line: '#eadfcd', panel: 'rgba(252,249,244,.95)', or: '#e3562a', green: '#2fa36b', blue: '#3c79a8', red: '#c8342b'};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => { const u = clamp(x, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
const ss = (a, b, t) => sm((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;

// ------------------------------------------------------------ Geometrie (Meter), Werte der BA
const R0 = rechne();
const G = R0.g, mm = 0.001;
const a = G.a * mm, r1 = (G.d1 / 2) * mm, r2 = (G.d2 / 2) * mm, bw = BA_DEFAULT.b * mm;
const mt = (BA_DEFAULT.m_n / Math.cos(Math.PI / 4)) * mm;
const yW = 0.078, yP = yW + a, HT = yP + 0.03;

function gearGeo(teeth, module, width, bore, helix, spokes = 0, rim = 0) {
  const rp = (teeth * module) / 2, ra = rp + module, rf = rp - 1.25 * module, da = (Math.PI * 2) / teeth;
  const hw = (r) => da * lerp(0.31, 0.13, Math.pow(clamp((r - rf) / (ra - rf), 0, 1), 0.85));
  const sh = new THREE.Shape();
  let first = true;
  const P = (r, ang) => { const x = r * Math.cos(ang), y = r * Math.sin(ang); if (first) { sh.moveTo(x, y); first = false; } else sh.lineTo(x, y); };
  for (let i = 0; i < teeth; i++) {
    const c = (i + 0.5) * da;
    P(rf, i * da);
    for (let k = 0; k <= 6; k++) { const r = lerp(rf, ra, k / 6); P(r, c - hw(r)); }
    for (let k = 6; k >= 0; k--) { const r = lerp(rf, ra, k / 6); P(r, c + hw(r)); }
  }
  sh.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, bore, 0, Math.PI * 2, true); sh.holes.push(hole);
  if (spokes) {
    const ri = rf - rim, rh = Math.max(bore * 1.9, rp * 0.3);
    for (let s = 0; s < spokes; s++) {
      const w = 0.22 * (rp / ri), a0 = (s / spokes) * Math.PI * 2 + w, a1 = ((s + 1) / spokes) * Math.PI * 2 - w;
      const h = new THREE.Path(); h.absarc(0, 0, ri, a0, a1, false); h.absarc(0, 0, rh, a1 - w * 0.4, a0 + w * 0.4, true); h.closePath(); sh.holes.push(h);
    }
  }
  const g = new THREE.ExtrudeGeometry(sh, {depth: width, bevelEnabled: true, bevelThickness: module * 0.15, bevelSize: module * 0.12, bevelSegments: 2, curveSegments: 20, steps: 6});
  g.translate(0, 0, -width / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), an = (z / width) * helix, x = p.getX(i), y = p.getY(i); p.setXY(i, x * Math.cos(an) - y * Math.sin(an), x * Math.sin(an) + y * Math.cos(an)); }
  g.computeVertexNormals();
  return g;
}
const cyl = (r, h, seg = 48) => new THREE.CylinderGeometry(r, r, h, seg);
const tube = (ro, ri, h) => { const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI * 2); const p = new THREE.Path(); p.absarc(0, 0, ri, 0, Math.PI * 2, true); s.holes.push(p); const g = new THREE.ExtrudeGeometry(s, {depth: h, bevelEnabled: false, curveSegments: 40}); g.translate(0, 0, -h / 2); return g; }; // Achse z
const box = (w, h, d, r = 0.002) => new RoundedBoxGeometry(w, h, d, 3, r);

const MATS = {
  alu: {color: '#cfd2d6', metalness: 1, roughness: 0.38},
  anod: {color: '#26313d', metalness: 0.7, roughness: 0.38},
  steel: {color: '#a7aaad', metalness: 1, roughness: 0.26},
  chrome: {color: '#d4d6d8', metalness: 1, roughness: 0.1},
  dark: {color: '#3a3c40', metalness: 0.9, roughness: 0.35},
  pom: {color: '#e3ddcf', metalness: 0, roughness: 0.42, clearcoat: 0.2},
  bronze: {color: '#c8915a', metalness: 1, roughness: 0.3},
  pomBlack: {color: '#1d1e20', metalness: 0, roughness: 0.38, clearcoat: 0.2},
  paint: {color: '#24272b', metalness: 0.2, roughness: 0.4, clearcoat: 0.5},
  rubber: {color: '#151516', metalness: 0, roughness: 0.85},
};
const mat = (k) => new THREE.MeshPhysicalMaterial({...MATS[k], transparent: true, opacity: 1});

// Baugruppen: jede bekommt eigene Materialien (für Isolieren / Röntgen) und eine Explosionsrichtung
const GROUPS = ['gehaeuse', 'lager', 'ritzel', 'rad', 'wellen', 'motor'];
const LABEL = {gehaeuse: 'GEHÄUSE', lager: 'LAGER', ritzel: 'RITZEL', rad: 'RAD', wellen: 'WELLEN', motor: 'ANTRIEB'};
const EXPLODE = {gehaeuse: [0, -0.02, -0.06], lager: [0, 0.03, -0.03], ritzel: [0, 0.07, 0.02], rad: [0, -0.01, 0.08], wellen: [0, 0.035, 0.05], motor: [-0.09, 0, 0]};

function build() {
  const root = new THREE.Group();
  const grp = Object.fromEntries(GROUPS.map((g) => { const o = new THREE.Group(); o.name = g; root.add(o); return [g, o]; }));
  const add = (g, geo, m, pos = [0, 0, 0], rot = [0, 0, 0], parent = null) => { const me = new THREE.Mesh(geo, mat(m)); me.position.set(...pos); me.rotation.set(...rot); me.castShadow = me.receiveShadow = true; (parent ?? grp[g]).add(me); return me; };
  // Gehäuse
  add('gehaeuse', box(0.2, 0.012, 0.12, 0.003), 'anod', [0, 0.006, -0.01]);
  add('gehaeuse', box(0.17, HT - 0.012, 0.01), 'alu', [0, 0.012 + (HT - 0.012) / 2, -0.05]);
  add('gehaeuse', tube(0.02, 0.0076, 0.03), 'alu', [0, yW, -0.04]);
  for (const s of [-1, 1]) {
    add('gehaeuse', box(0.012, HT - 0.012, 0.07), 'alu', [s * 0.083, 0.012 + (HT - 0.012) / 2, -0.015]);
    add('gehaeuse', tube(0.019, 0.0141, 0.016), 'alu', [s * 0.083, yP, 0], [0, Math.PI / 2, 0]);
    add('lager', tube(0.014, 0.006, 0.01), 'chrome', [s * 0.083, yP, 0], [0, Math.PI / 2, 0]);
  }
  add('lager', tube(0.0165, 0.0076, 0.012), 'chrome', [0, yW, -0.022]);
  // Ritzel (Stahl), Achse x
  const pin = new THREE.Group(); pin.position.set(0, yP, 0); grp.ritzel.add(pin);
  const pinGear = add('ritzel', gearGeo(G.z1, mt, bw, 0.006, (bw * Math.tan(Math.PI / 4)) / r1), 'steel', [0, 0, 0], [0, Math.PI / 2, 0], pin);
  // Rad (POM, im Vergleich Bronze) mit Stahlnabe, Achse z
  const whl = new THREE.Group(); whl.position.set(0, yW, 0); grp.rad.add(whl);
  const whlGear = add('rad', gearGeo(G.z2, mt, bw, 0.012, (bw * Math.tan(Math.PI / 4)) / r2, 5, 0.006), 'pom', [0, 0, 0], [0, 0, 0], whl);
  add('rad', tube(0.019, 0.0075, bw + 0.008), 'steel', [0, 0, 0], [0, 0, 0], whl);
  for (let i = 0; i < 5; i++) { const an = (i / 5) * Math.PI * 2; add('rad', cyl(0.0018, 0.003, 12), 'dark', [0.0145 * Math.cos(an), 0.0145 * Math.sin(an), bw / 2 + 0.0055], [Math.PI / 2, 0, 0], whl); }
  // Wellen, Passfeder, Kupplung
  const pinShaftG = new THREE.Group(); pinShaftG.position.set(0, yP, 0); grp.wellen.add(pinShaftG);
  add('wellen', cyl(0.006, 0.25), 'steel', [-0.03, 0, 0], [0, 0, Math.PI / 2], pinShaftG);
  add('wellen', cyl(0.011, 0.022), 'alu', [-0.11, 0, 0], [0, 0, Math.PI / 2], pinShaftG);
  const whlShaftG = new THREE.Group(); whlShaftG.position.set(0, yW, 0); grp.wellen.add(whlShaftG);
  add('wellen', cyl(0.0075, 0.15), 'steel', [0, 0, 0.01], [Math.PI / 2, 0, 0], whlShaftG);
  add('wellen', box(0.005, 0.0035, 0.024, 0.0008), 'dark', [0, 0.0075, 0.07], [0, 0, 0], whlShaftG);
  // Antrieb
  add('motor', box(0.05, yP - 0.021, 0.034, 0.003), 'anod', [-0.168, (yP - 0.021) / 2, 0]);
  add('motor', cyl(0.021, 0.07), 'paint', [-0.168, yP, 0], [0, 0, Math.PI / 2]);
  add('motor', box(0.008, 0.05, 0.05, 0.003), 'alu', [-0.129, yP, 0]);
  add('motor', cyl(0.018, 0.008), 'pomBlack', [-0.207, yP, 0], [0, 0, Math.PI / 2]);
  const cable = new THREE.CatmullRomCurve3([[-0.19, yP + 0.018, 0.01], [-0.21, yP, 0.03], [-0.22, yP - 0.03, 0.06], [-0.23, 0.003, 0.08]].map((p) => new THREE.Vector3(...p)));
  add('motor', new THREE.TubeGeometry(cable, 40, 0.0022, 10), 'rubber');
  const base = Object.fromEntries(GROUPS.map((g) => [g, grp[g].position.clone()]));
  return {root, grp, base, pin, whl, pinShaftG, whlShaftG, pinGear, whlGear};
}

// ------------------------------------------------------------ Kraftpfeile am Eingriffspunkt (Kräfte auf das Rad)
function arrow(color) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({color, transparent: true, depthTest: false});
  const shaft = new THREE.Mesh(cyl(1, 1, 16), m), head = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 20), m);
  shaft.renderOrder = head.renderOrder = 20;
  g.add(shaft, head);
  g.set = (dir, len, r = 0.0018) => {
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const hl = Math.min(0.012, len * 0.4);
    shaft.scale.set(r, len - hl, r); shaft.position.y = (len - hl) / 2;
    head.scale.set(r * 2.6, hl, r * 2.6); head.position.y = len - hl / 2;
  };
  g.mat = m;
  return g;
}

// ------------------------------------------------------------ Tour: ein Skript, jeder Zeitpunkt reproduzierbar
// ev: Knopf (Cursor fährt hin und klickt), slide: T1 auf Wert ziehen
const SCRIPT = [
  {t: 2.2, ev: 'ritzel'},
  {t: 6.0, ev: 'rad'},
  {t: 9.6, ev: 'alle'},
  {t: 10.6, ev: 'kraefte'},
  {t: 14.2, ev: 'kraefte'},
  {t: 15.2, ev: 'explosion'},
  {t: 18.8, ev: 'explosion'},
  {t: 19.8, ev: 'kraefte'},
  {t: 21.0, slide: 1.0},
  {t: 24.0, ev: 'Stahl/Bronze'},
  {t: 26.8, ev: 'Stahl/POM'},
  {t: 28.4, slide: 0.3},
  {t: 30.6, ev: 'kraefte'},
];
const INIT = () => ({sel: 'alle', selT: -9, prevSel: 'alle', T1: BA_DEFAULT.T1, pair: 'Stahl/POM', tog: {explosion: {on: 0, t: -9}, roentgen: {on: 0, t: -9}, kraefte: {on: 0, t: -9}, beschriftung: {on: 1, t: -9}}});
function apply(s, e, t) {
  if (e.slide !== undefined) { s.T1 = e.slide; return; }
  const k = e.ev;
  if (GROUPS.includes(k) || k === 'alle') { s.prevSel = s.sel; s.sel = s.sel === k ? 'alle' : k; s.selT = t; }
  else if (k in PAARUNGEN) s.pair = k;
  else if (s.tog[k]) { s.tog[k].on = s.tog[k].on ? 0 : 1; s.tog[k].t = t; }
}
function tourState(c) {
  const s = INIT();
  let slideFrom = s.T1;
  for (const e of SCRIPT) {
    if (e.slide !== undefined) {
      // gezogen über 1,6 s
      if (c >= e.t) { const k = ss(e.t, e.t + 1.6, c); s.T1 = lerp(slideFrom, e.slide, k); slideFrom = e.slide; if (k < 1) break; s.T1 = e.slide; }
      continue;
    }
    if (c >= e.t) apply(s, e, e.t);
  }
  return s;
}

// Kamera je Auswahl: az, el in Grad, d in m, Ziel
const VIEW = {
  alle: {az: 28, el: 16, d: 0.72, t: [-0.025, 0.1, 0]},
  gehaeuse: {az: 38, el: 22, d: 0.66, t: [0, 0.1, -0.02]},
  lager: {az: 55, el: 14, d: 0.42, t: [0.04, 0.12, -0.01]},
  ritzel: {az: 20, el: 10, d: 0.26, t: [0, yP, 0]},
  rad: {az: 14, el: 10, d: 0.46, t: [0, yW + 0.01, 0]},
  wellen: {az: 30, el: 14, d: 0.56, t: [-0.04, 0.12, 0]},
  motor: {az: -30, el: 12, d: 0.38, t: [-0.15, yP - 0.02, 0]},
  kraefte: {az: 34, el: 24, d: 0.4, t: [-0.005, yW + r2 - 0.012, 0.01]},
};

// ------------------------------------------------------------ Konsole
const CSS = `
html,body{margin:0;background:${C.bg};overflow:hidden;height:100%}
#app{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;font-family:Inter,system-ui,sans-serif;color:${C.ink};-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
#gl{position:absolute;inset:0;width:${W}px;height:${H}px;touch-action:none;cursor:grab}
#gl.drag{cursor:grabbing}
.ui{position:absolute;inset:0;pointer-events:none}
.cp{position:absolute;background:${C.panel};border:1px solid ${C.line};border-radius:6px;box-shadow:0 2px 10px rgba(120,90,50,.08)}
.ph{position:absolute;display:flex;align-items:center;gap:9px;font:700 10.5px 'JetBrains Mono',monospace;letter-spacing:1.8px}
.ph i{display:block;width:3px;height:13px;background:${C.or}}
.pn{position:absolute;font:500 9.5px 'JetBrains Mono',monospace;color:${C.mute};letter-spacing:1px}
.sm{font:500 9px 'JetBrains Mono',monospace;letter-spacing:1.6px;color:${C.mute};text-transform:uppercase;white-space:nowrap}
.bt{position:absolute;height:24px;padding:0 10px;display:flex;align-items:center;justify-content:center;border:1px solid ${C.faint};border-radius:4px;background:#fffdf9;font:700 9.6px 'JetBrains Mono',monospace;letter-spacing:1.3px;color:${C.ink};white-space:nowrap;pointer-events:auto;cursor:pointer}
.bt:hover{filter:brightness(.96)}
.bt[aria-pressed=true]{background:${C.ink};color:#fffdf9;border-color:${C.ink}}
.bt:focus-visible{outline:2px solid ${C.or};outline-offset:2px}
.row{position:absolute;display:flex;justify-content:space-between;font:500 10px 'JetBrains Mono',monospace;letter-spacing:1px}
.row span{color:${C.mute}} .row b{font-weight:700}
.row b.bad{color:${C.red}} .row b.ok{color:${C.green}}
.call{position:absolute;white-space:nowrap;transform:translate(8px,-50%)}
.call b{display:flex;align-items:center;gap:6px;font:700 9.6px 'JetBrains Mono',monospace;letter-spacing:1.3px}
.call b i{display:block;width:6px;height:6px;background:${C.or}}
.call span{display:block;font:500 8.2px 'JetBrains Mono',monospace;letter-spacing:1.1px;color:${C.mute};margin-top:2px}
.cur{position:absolute;left:0;top:0;z-index:50;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}
.ring{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:1.5px solid ${C.or};opacity:0;z-index:49}
.tourchip{position:absolute;left:800px;top:104px;transform:translateX(-50%);display:flex;align-items:center;gap:7px;height:24px;padding:0 12px;border:1px solid ${C.line};border-radius:4px;background:${C.panel};font:700 9px 'JetBrains Mono',monospace;letter-spacing:1.3px;white-space:nowrap;cursor:pointer;pointer-events:auto}
.tourchip i{display:block;width:6px;height:6px;border-radius:50%;background:${C.or}}
.tourchip.on i{animation:blink 1.2s steps(2) infinite}
@keyframes blink{50%{opacity:.15}}
input.sl{position:absolute;pointer-events:auto;accent-color:${C.or};margin:0}
.bar{position:absolute;height:6px;background:${C.line};border-radius:3px;overflow:hidden}
.bar div{height:100%;border-radius:3px}
.info{position:absolute;font:500 10.5px/1.55 Inter,sans-serif;color:#4c443c;white-space:normal}
.info b{font-weight:700;color:${C.ink}}
.turn{position:fixed;left:0;right:0;bottom:14px;text-align:center;font:600 12px/1.4 'JetBrains Mono',monospace;letter-spacing:1px;color:${C.mute};text-transform:uppercase;display:none}
@media (orientation:portrait) and (max-width:820px){.turn{display:block}}
`;
const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };

function createConsole(app) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const ui = el('<div class="ui"></div>'); app.appendChild(ui);
  const add = (h) => { const n = el(h); ui.appendChild(n); return n; };
  const panel = (x, y, w, h, title, n) => { add(`<div class="cp" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`); add(`<div class="ph" style="left:${x + 14}px;top:${y + 13}px"><i></i>${title}</div>`); add(`<div class="pn" style="right:${W - x - w + 14}px;top:${y + 15}px">${n}</div>`); };
  const btn = {}, spots = {};
  const mkBtn = (key, label, x, y, w) => { const b = add(`<button type="button" class="bt" style="left:${x}px;top:${y}px;width:${w}px">${label}</button>`); b.setAttribute('aria-pressed', 'false'); btn[key] = b; spots[key] = [x + w / 2, y + 12]; return b; };
  // Kopf
  add(`<div style="position:absolute;left:0;top:0;width:150px;height:84px;background:${C.or}"></div>`);
  add(`<svg style="position:absolute;left:44px;top:14px" width="60" height="56" viewBox="-30 -28 60 56" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="3"><circle r="13"/><circle r="5"/>${Array.from({length: 10}, (_, i) => { const an = (i / 10) * Math.PI * 2; return `<path d="M${(13 * Math.cos(an)).toFixed(1)} ${(13 * Math.sin(an)).toFixed(1)}L${(19 * Math.cos(an + 0.15)).toFixed(1)} ${(19 * Math.sin(an + 0.15)).toFixed(1)}"/>`; }).join('')}</g></svg>`);
  add(`<div class="sm" style="position:absolute;left:174px;top:20px;letter-spacing:2.4px">TEARDOWN · GEKREUZTE ACHSEN Σ = 90°</div>`);
  add(`<div style="position:absolute;left:173px;top:34px;font-size:31px;font-weight:700;letter-spacing:-.6px;line-height:1">Schraubradgetriebe <span style="color:${C.or};font-weight:400">/</span> <span id="pairname">Stahl · POM</span></div>`);
  add(`<div style="position:absolute;left:174px;top:70px;font:500 10.5px 'JetBrains Mono',monospace;letter-spacing:2px;color:#6d6357">RECHENMODELL DER BACHELORARBEIT · VDI 2736 VEREINFACHT</div>`);
  add(`<div class="sm" style="position:absolute;right:40px;top:26px;text-align:right;line-height:15px">z1 ${G.z1} · z2 ${G.z2} · m<sub>n</sub> 2 mm · β 45°<br>a ${fmt(G.a, 2)} mm · b 20 mm</div>`);
  add(`<a href="./index.html" class="sm" style="position:absolute;right:40px;top:62px;pointer-events:auto;color:${C.ink};text-decoration:none">← ÜBERSICHT</a>`);

  // 01 Baugruppen
  panel(28, 126, 282, 380, 'BAUGRUPPEN', '01');
  ['alle', ...GROUPS].forEach((g, i) => mkBtn(g, g === 'alle' ? 'ALLES' : LABEL[g], 42 + (i % 2) * 130, 160 + Math.floor(i / 2) * 32, 124));
  const info = add(`<div class="info" style="left:42px;top:296px;width:254px"></div>`);
  // 02 Anzeige
  panel(28, 520, 282, 160, 'ANZEIGE', '02');
  [['explosion', 'EXPLOSION'], ['roentgen', 'RÖNTGEN GEHÄUSE'], ['kraefte', 'KRÄFTE'], ['beschriftung', 'BESCHRIFTUNG']].forEach(([k, l], i) => mkBtn(k, l, 42 + (i % 2) * 130, 556 + Math.floor(i / 2) * 32, 124));
  add(`<div class="sm" style="position:absolute;left:42px;top:630px;line-height:14px">ZIEHEN: DREHEN · RAD: ZOOM<br>TASTEN 1–7, E, X, K, L, LEER</div>`);

  // 03 Kräfte am Rad
  panel(1290, 126, 282, 250, 'KRÄFTE AM RAD', '03');
  const fRows = [['Ft2', 'F_t2 UMFANG', C.or], ['Fa2', 'F_a2 AXIAL', C.blue], ['Fr', 'F_r RADIAL', C.green]].map(([k, l, col], i) => {
    const y = 166 + i * 44;
    const row = add(`<div class="row" style="left:1304px;top:${y}px;width:254px"><span>${l}</span><b></b></div>`);
    const bar = add(`<div class="bar" style="left:1304px;top:${y + 18}px;width:254px"><div style="background:${col};width:0"></div></div>`);
    return {k, b: row.querySelector('b'), bar: bar.firstElementChild};
  });
  add(`<div class="info" style="left:1304px;top:300px;width:254px">Σ = 90°: die Umfangskraft des Ritzels ist die Axialkraft des Rads, und umgekehrt. <b>F_t1 = F_a2</b>, <b>F_a1 = F_t2</b>.</div>`);
  // 04 Betrieb
  panel(1290, 390, 282, 290, 'BETRIEB', '04');
  const ROWS = [['n1', 'DREHZAHL n1'], ['n2', 'DREHZAHL n2'], ['vg', 'GLEITGESCHW. v_g'], ['eta', 'WIRKUNGSGRAD η'], ['pv', 'VERLUST P_V'], ['tz', 'ZAHNTEMP. ϑ'], ['sf', 'S_F RAD'], ['sh', 'S_H FLANKE']];
  const rows = Object.fromEntries(ROWS.map(([k, l], i) => [k, add(`<div class="row" style="left:1304px;top:${428 + i * 22}px;width:254px"><span>${l}</span><b></b></div>`).querySelector('b')]));
  mkBtn('Stahl/POM', 'STAHL / POM', 1304, 612, 124); mkBtn('Stahl/Bronze', 'STAHL / BRONZE', 1434, 612, 124);
  add(`<div class="sm" style="position:absolute;left:1304px;top:648px">PAARUNG RITZEL / RAD</div>`);

  // unten: Moment
  add(`<div class="cp" style="left:330px;top:790px;width:940px;height:72px"></div>`);
  add(`<div class="ph" style="left:346px;top:803px"><i></i>ANTRIEBSMOMENT T1</div>`);
  const tVal = add(`<div style="position:absolute;left:346px;top:826px;font:700 22px 'JetBrains Mono',monospace"></div>`);
  const slider = add(`<input class="sl" type="range" min="0.05" max="1.2" step="0.01" aria-label="Antriebsmoment T1 in Nm" style="left:520px;top:818px;width:600px">`);
  add(`<div class="sm" style="position:absolute;left:520px;top:842px">0,05 NM</div>`);
  add(`<div class="sm" style="position:absolute;left:1070px;top:842px">1,2 NM</div>`);
  const state = add(`<div style="position:absolute;left:1140px;top:808px;width:120px;text-align:right;font:700 10px/1.5 'JetBrains Mono',monospace;letter-spacing:1px"></div>`);
  mkBtn('play', 'PAUSE', 1146, 838, 110);

  const calls = add(`<div style="position:absolute;inset:0"></div>`);
  const lines = add(`<svg style="position:absolute;left:0;top:0" width="${W}" height="${H}"></svg>`);
  const ring = add(`<div class="ring"></div>`);
  const cur = add(`<svg class="cur" width="22" height="22" viewBox="0 0 24 24"><path d="M3 2 L3 19.5 L7.6 15.4 L10.6 22 L13.6 20.7 L10.7 14.3 L16.8 14.1 Z" fill="#111" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg>`);
  const chip = add(`<div class="tourchip"></div>`);
  return {ui, btn, spots, info, fRows, rows, tVal, slider, state, calls, lines, ring, cur, chip};
}

const INFO = (g, r) => ({
  alle: `Offenes Schraubradgetriebe auf einem Prüfgestell. Ein <b>Stahlritzel</b> (z1 = ${G.z1}) treibt ein <b>${r.p.paarung === 'Stahl/POM' ? 'POM-Rad' : 'Bronzerad'}</b> (z2 = ${G.z2}), Achsen 90° gekreuzt, Achsabstand <b>${fmt(G.a, 2)} mm</b>.`,
  gehaeuse: `Grundplatte, Rückwand und zwei Seitenwände aus Aluminium. Sie führen die Verlustwärme ab: Gehäuse <b>${fmt(r.f.T_geh, 0)} °C</b> bei ${fmt(r.k.P_V * 1000, 1)} W.`,
  lager: `Zwei Rillenkugellager tragen die Ritzelwelle, die Radwelle sitzt fliegend in der Lagernabe. Die Axialkraft des Ritzels <b>F_a1 = ${fmt(r.k.Fa1, 1)} N</b> geht in die Seitenwand.`,
  ritzel: `Stahl C45, d1 = <b>${fmt(G.d1, 2)} mm</b>, β1 = 45°. Zahnfuß S_F1 = <b>${fmt(r.f.rad[0].S_F, 2)}</b>. Stahl leitet die Reibungswärme aus dem Eingriff ab.`,
  rad: `${r.p.paarung === 'Stahl/POM' ? 'POM, trocken' : 'Bronze CuSn12, gefettet'}, d2 = <b>${fmt(G.d2, 2)} mm</b>, β2 = 45°, Stahlnabe mit fünf Schrauben. Maßgebend: Zahnfuß S_F2 = <b>${fmt(r.f.rad[1].S_F, 2)}</b>, Grenze ϑ ≤ ${fmt(r.f.T_max, 0)} °C.`,
  wellen: `Ritzelwelle Ø12 mit Kupplung zum Motor, Radwelle Ø15 mit Passfeder. Abtrieb <b>T2 = ${fmt(r.k.T2, 2)} Nm</b> bei n2 = ${fmt(r.k.n2, 0)} 1/min.`,
  motor: `Motor Ø42, n1 = <b>${fmt(r.p.n1, 0)} 1/min</b>, Antriebsleistung P1 = <b>${fmt(r.k.P1 * 1000, 1)} W</b>.`,
}[g]);

// ------------------------------------------------------------ Bühne
function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: RENDER, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;
  const camera = new THREE.PerspectiveCamera(28, W / H, 0.01, 20);
  const sun = new THREE.DirectionalLight('#fff4e6', 2.2);
  sun.position.set(-0.35, 0.9, 0.5); sun.castShadow = true;
  Object.assign(sun.shadow.camera, {left: -0.3, right: 0.3, top: 0.3, bottom: -0.3, near: 0.1, far: 3});
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004;
  scene.add(sun, new THREE.HemisphereLight('#fffaf2', '#d9c6a6', 0.5));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({color: '#7a5a3a', opacity: 0.28}));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const m = build(); scene.add(m.root);
  const arrows = {Ft2: arrow(C.or), Fa2: arrow(C.blue), Fr: arrow(C.green)};
  for (const k in arrows) scene.add(arrows[k]);
  const resize = (pr) => { renderer.setPixelRatio(pr); renderer.setSize(W, H, false); };
  const v = new THREE.Vector3();
  const project = (p) => { v.set(...p).project(camera); return {x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, ok: v.z < 1}; };
  return {renderer, scene, camera, m, arrows, resize, project};
}

// ------------------------------------------------------------ Seite
export function run() {
  const app = document.getElementById('app');
  const canvas = document.createElement('canvas'); canvas.id = 'gl'; app.appendChild(canvas);
  const S3 = createStage(canvas);
  const ui = createConsole(app);
  const note = el(`<div class="turn">Handy quer drehen für die ganze Konsole</div>`); document.body.appendChild(note);
  let scale = 1;
  const fit = () => { scale = Math.min(innerWidth / W, innerHeight / H); app.style.transform = `translate(${(innerWidth - W * scale) / 2}px, ${(innerHeight - H * scale) / 2}px) scale(${scale})`; S3.resize(RENDER ? 1 : clamp((devicePixelRatio || 1) * scale, 0.75, 2)); };
  fit(); addEventListener('resize', fit);

  // Zustand (live) und Tour
  let T = 0, live = INIT(), paused = false, theta = 0, lastInput = -99;
  const tour = {on: !matchMedia('(prefers-reduced-motion: reduce)').matches || RENDER, t0: 0};
  const off = {az: 0, el: 0, k: 1};
  let ringAt = {t: -9, x: 0, y: 0};
  const takeOver = () => { lastInput = T; if (!tour.on) return; tour.on = false; live = tourState((T - tour.t0) % DURATION); live.selT = T - 0.0; Object.values(live.tog).forEach((x) => (x.t = -9)); };
  const click = (k) => { takeOver(); const p = ui.spots[k]; if (p) ringAt = {t: T, x: p[0], y: p[1]}; if (k === 'play') { paused = !paused; return; } apply(live, {ev: k}, T); };
  for (const k in ui.btn) ui.btn[k].addEventListener('click', (e) => { e.stopPropagation(); click(k); });
  ui.slider.addEventListener('input', () => { takeOver(); live.T1 = Number(ui.slider.value); });
  ui.chip.addEventListener('click', (e) => { e.stopPropagation(); if (tour.on) takeOver(); else { tour.on = true; tour.t0 = T; Object.assign(off, {az: 0, el: 0, k: 1}); paused = false; } });
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.tagName === 'INPUT') return;
    const k = {1: 'alle', 2: 'gehaeuse', 3: 'lager', 4: 'ritzel', 5: 'rad', 6: 'wellen', 7: 'motor', e: 'explosion', x: 'roentgen', k: 'kraefte', l: 'beschriftung', ' ': 'play'}[e.key.toLowerCase()];
    if (k) { e.preventDefault(); click(k); }
  });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { takeOver(); drag = {x: e.clientX, y: e.clientY}; canvas.setPointerCapture(e.pointerId); canvas.classList.add('drag'); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; off.az += ((e.clientX - drag.x) / scale) * 0.3; off.el = clamp(off.el + ((e.clientY - drag.y) / scale) * 0.2, -20, 60); drag = {x: e.clientX, y: e.clientY}; lastInput = T; });
  const end = () => { drag = null; canvas.classList.remove('drag'); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); takeOver(); off.k = clamp(off.k * Math.exp(e.deltaY * 0.0012), 0.4, 2.4); }, {passive: false});

  // Cursor der Tour: fährt 0,9 s vor jedem Ereignis zum Knopf (oder zum Regler) und drückt
  const target = (e, s) => e.slide !== undefined ? [520 + ((e.slide - 0.05) / 1.15) * 600, 826] : ui.spots[e.ev];
  const tourCursor = (c) => {
    let prev = [1160, 560], press = 0, ring = 0, rx = 0, ry = 0;
    for (const e of SCRIPT) {
      const p = e.slide !== undefined ? null : target(e);
      if (e.slide !== undefined) {
        const from = [520 + ((tourStateAt(e.t - 0.01).T1 - 0.05) / 1.15) * 600, 826];
        if (c < e.t - 0.9) return {x: prev[0], y: prev[1], press, ring, rx, ry};
        if (c < e.t) { const k = ss(e.t - 0.9, e.t - 0.1, c); return {x: lerp(prev[0], from[0], k), y: lerp(prev[1], from[1], k), press: 0}; }
        const k = ss(e.t, e.t + 1.6, c), to = target(e);
        if (c < e.t + 1.6) return {x: lerp(from[0], to[0], k), y: 826, press: 1};
        prev = to; continue;
      }
      if (c < e.t - 0.9) break;
      const k = ss(e.t - 0.9, e.t - 0.1, c);
      if (c < e.t) return {x: lerp(prev[0], p[0], k), y: lerp(prev[1], p[1], k), press: 0};
      prev = p; press = c - e.t < 0.18 ? 1 : 0; ring = Math.max(0, 1 - (c - e.t) / 0.55); rx = p[0]; ry = p[1];
    }
    return {x: prev[0], y: prev[1], press, ring, rx, ry};
  };
  const tourStateAt = (c) => tourState(c);

  // Kamera: weicher Übergang von der vorherigen zur aktuellen Ansicht ab dem Wechselzeitpunkt
  const camFor = (s, now) => {
    const key = s.tog.kraefte.on && s.sel === 'alle' ? 'kraefte' : s.sel;
    const prevKey = s.prevSel;
    const k = ss(s.selT, s.selT + 1.3, now);
    const A = VIEW[prevKey] ?? VIEW.alle, B = VIEW[key];
    const fk = s.tog.kraefte.t > s.selT ? ss(s.tog.kraefte.t, s.tog.kraefte.t + 1.3, now) : 1;
    const B2 = fk < 1 ? VIEW[s.tog.kraefte.on ? s.sel : 'kraefte'] : B;
    const mix = (P, Q, u) => ({az: lerp(P.az, Q.az, u), el: lerp(P.el, Q.el, u), d: Math.exp(lerp(Math.log(P.d), Math.log(Q.d), u)), t: P.t.map((x, i) => lerp(x, Q.t[i], u))});
    let c = mix(A, B, k);
    if (fk < 1) c = mix(B2, B, fk);
    return c;
  };

  const eased = (s, k, now, dur = 0.8) => { const d = s.tog[k]; const x = ss(d.t, d.t + dur, now); return d.on ? x : 1 - x; };
  const fmax = rechne({T1: 1.2}).k;

  const draw = (s, now, cursor, showTour) => {
    const r = rechne({paarung: s.pair, T1: s.T1});
    // Bewegung: ein Eingang, der Ritzelwinkel
    const {m, arrows} = S3;
    m.pin.rotation.x = theta; m.pinShaftG.rotation.x = theta;
    m.whl.rotation.z = -theta * (G.z1 / G.z2) + (Math.PI / G.z2) * 0.5; m.whlShaftG.rotation.z = m.whl.rotation.z;
    const wm = MATS[s.pair === 'Stahl/POM' ? 'pom' : 'bronze'];
    m.whlGear.material.color.set(wm.color); m.whlGear.material.metalness = wm.metalness; m.whlGear.material.roughness = wm.roughness; m.whlGear.material.clearcoat = wm.clearcoat || 0;
    const ex = eased(s, 'explosion', now, 1.0), xr = eased(s, 'roentgen', now, 0.6), fo = eased(s, 'kraefte', now, 0.6);
    const isoK = ss(s.selT, s.selT + 0.7, now);
    for (const g of GROUPS) {
      const o = m.grp[g];
      o.position.copy(m.base[g]).addScaledVector(new THREE.Vector3(...EXPLODE[g]), ex);
      const wasOn = s.prevSel === 'alle' || s.prevSel === g, isOn = s.sel === 'alle' || s.sel === g;
      let op = lerp(wasOn ? 1 : 0.08, isOn ? 1 : 0.08, isoK);
      if (g === 'gehaeuse') op *= lerp(1, 0.12, xr);
      o.traverse((me) => { if (me.isMesh) { me.material.opacity = op; me.material.depthWrite = op > 0.6; me.castShadow = op > 0.6; } });
    }
    // Kräfte am Rad im Eingriffspunkt (oben am Rad): F_t2 entlang x, F_a2 entlang z, F_r zur Radachse (−y)
    const cp = new THREE.Vector3(0, yW + r2, 0).add(m.grp.rad.position).sub(m.base.rad);
    const Lf = (F, Fm) => 0.012 + (F / Fm) * 0.07;
    arrows.Ft2.set(new THREE.Vector3(-1, 0, 0), Lf(r.k.Ft2, fmax.Ft2)); arrows.Fa2.set(new THREE.Vector3(0, 0, 1), Lf(r.k.Fa2, fmax.Fa2)); arrows.Fr.set(new THREE.Vector3(0, -1, 0), Lf(r.k.Fr, fmax.Ft2));
    for (const k in arrows) { arrows[k].position.copy(cp); arrows[k].visible = fo > 0.01; arrows[k].mat.opacity = fo; }
    // Kamera
    const cv = camFor(s, now);
    const az = ((cv.az + (showTour ? 0 : off.az)) * Math.PI) / 180, el = (clamp(cv.el + (showTour ? 0 : off.el), -15, 80) * Math.PI) / 180, d = cv.d * (showTour ? 1 : off.k);
    const cam = S3.camera;
    cam.position.set(cv.t[0] + d * Math.cos(el) * Math.sin(az), cv.t[1] + d * Math.sin(el), cv.t[2] + d * Math.cos(el) * Math.cos(az));
    cam.lookAt(...cv.t);
    cam.setViewOffset(W, H, -40, 10, W, H);
    cam.updateMatrixWorld();
    S3.renderer.render(S3.scene, cam);

    // Konsole
    const keyBtns = ['alle', ...GROUPS];
    for (const k of keyBtns) ui.btn[k].setAttribute('aria-pressed', String(s.sel === k));
    for (const k in s.tog) ui.btn[k].setAttribute('aria-pressed', String(!!s.tog[k].on));
    for (const k of Object.keys(PAARUNGEN)) ui.btn[k].setAttribute('aria-pressed', String(s.pair === k));
    ui.btn.play.textContent = paused && !showTour ? 'WEITER' : 'PAUSE';
    const pn = s.pair === 'Stahl/POM' ? 'Stahl · POM' : 'Stahl · Bronze'; const pnEl = document.getElementById('pairname'); if (pnEl && pnEl.textContent !== pn) pnEl.textContent = pn;
    const html = INFO(s.sel, r); if (ui.info.innerHTML !== html) ui.info.innerHTML = html;
    for (const f of ui.fRows) { const F = r.k[f.k]; f.b.textContent = `${fmt(F, 1)} N`; f.bar.style.width = `${clamp(F / fmax.Ft2, 0, 1) * 100}%`; }
    const R = ui.rows, bad = (b) => (b ? 'bad' : 'ok');
    R.n1.textContent = `${fmt(r.p.n1, 0)} 1/min`; R.n2.textContent = `${fmt(r.k.n2, 0)} 1/min`; R.vg.textContent = `${fmt(r.k.v_g, 2)} m/s`;
    R.eta.textContent = `${fmt(r.k.eta * 100, 1)} %`; R.pv.textContent = `${fmt(r.k.P_V * 1000, 1)} W`;
    R.tz.textContent = `${fmt(r.f.T_zahn, 0)} °C`; R.tz.className = bad(r.f.T_zahn > r.f.T_max);
    R.sf.textContent = fmt(r.f.rad[1].S_F, 2); R.sf.className = bad(r.f.rad[1].S_F < r.p.SF_min);
    R.sh.textContent = fmt(r.f.S_H, 2); R.sh.className = bad(r.f.S_H < r.p.SH_min);
    ui.tVal.textContent = `${fmt(s.T1, 2)} Nm`;
    if (document.activeElement !== ui.slider) ui.slider.value = s.T1;
    const verdict = r.f.T_zahn > r.f.T_max ? ['ZU HEISS', C.red] : r.f.rad[1].S_F < r.p.SF_min ? ['ZAHNFUSS', C.red] : r.f.S_H < r.p.SH_min ? ['FLANKE S_H < 1,2', C.red] : ['IN ORDNUNG', C.green];
    ui.state.innerHTML = `<span style="color:${C.mute}">NACHWEIS</span><br><span style="color:${verdict[1]}">${verdict[0]}</span>`;
    // Beschriftung mit Linien
    const lab = eased(s, 'beschriftung', now, 0.5) * (1 - fo);
    const calls = [
      ['RITZEL', 'STAHL C45 · z1 20', [0, yP + r1, 0], 'ritzel', [60, -50]],
      ['RAD', `${s.pair === 'Stahl/POM' ? 'POM' : 'BRONZE'} · z2 40 · ϑ ${fmt(r.f.T_zahn, 0)} °C`, [r2 * 0.7, yW - r2 * 0.7, 0.01], 'rad', [80, 40]],
      ['LAGER', `F_a1 ${fmt(r.k.Fa1, 1)} N`, [0.083, yP + 0.019, 0], 'lager', [70, -40]],
      ['ANTRIEB', `${fmt(r.k.P1 * 1000, 1)} W · 1500 1/min`, [-0.168, yP + 0.021, 0], 'motor', [-40, -60]],
    ];
    let callHtml = '', lineHtml = '';
    if (lab > 0.01) for (const [t1, t2, p, g, [dx, dy]] of calls) {
      const q = S3.project(p.map((x, i) => x + m.grp[g].position.getComponent(i) - m.base[g].getComponent(i)));
      if (!q.ok) continue;
      const x2 = q.x + dx, y2 = q.y + dy;
      if (q.x < 330 || q.x > 1270 || q.y < 100 || q.y > 770 || (dx < 0 ? x2 - 150 < 320 : x2 + 160 > 1285) || y2 < 100 || y2 > 770) continue;
      lineHtml += `<path d="M${q.x} ${q.y}L${x2} ${y2}" stroke="${C.ink}" stroke-width="1" opacity="${lab * 0.6}"/><circle cx="${q.x}" cy="${q.y}" r="2.5" fill="${C.or}" opacity="${lab}"/>`;
      callHtml += `<div class="call" style="left:${dx < 0 ? x2 - 150 : x2}px;top:${y2}px;opacity:${lab}${dx < 0 ? ';text-align:right;width:142px' : ''}"><b>${dx < 0 ? '' : '<i></i>'}${t1}</b><span>${t2}</span></div>`;
    }
    if (fo > 0.01) for (const [k, dir, txt, col] of [['Ft2', [-1, 0, 0], `F_t2 ${fmt(r.k.Ft2, 1)} N`, C.or], ['Fa2', [0, 0, 1], `F_a2 ${fmt(r.k.Fa2, 1)} N`, C.blue], ['Fr', [0, -1, 0], `F_r ${fmt(r.k.Fr, 1)} N`, C.green]]) {
      const len = k === 'Fr' ? Lf(r.k.Fr, fmax.Ft2) : Lf(r.k[k], fmax[k]);
      const q = S3.project([cp.x + dir[0] * len, cp.y + dir[1] * len, cp.z + dir[2] * len]);
      if (q.ok) callHtml += `<div class="call" style="left:${q.x + 4}px;top:${q.y}px;opacity:${fo}"><b style="color:${col}">${txt}</b></div>`;
    }
    ui.calls.innerHTML = callHtml; ui.lines.innerHTML = lineHtml;
    // Cursor und Klickring
    ui.cur.style.display = cursor ? 'block' : 'none';
    if (cursor) ui.cur.style.transform = `translate(${cursor.x - 3}px, ${cursor.y - 2}px) scale(${cursor.press ? 0.88 : 1})`;
    const rr = cursor ? cursor.ring : Math.max(0, 1 - (now - ringAt.t) / 0.55);
    const rx = cursor ? cursor.rx : ringAt.x, ry = cursor ? cursor.ry : ringAt.y;
    ui.ring.style.opacity = rr ? String(rr) : '0'; ui.ring.style.left = `${rx}px`; ui.ring.style.top = `${ry}px`; ui.ring.style.transform = `scale(${1.4 - 0.4 * rr})`;
    const chipTxt = showTour ? '<i></i>AUTOMATISCHE TOUR · KLICKEN ZUM ÜBERNEHMEN' : '▶ TOUR FORTSETZEN';
    if (ui.chip.innerHTML !== chipTxt) { ui.chip.innerHTML = chipTxt; ui.chip.classList.toggle('on', showTour); }
    ui.chip.style.display = RENDER ? 'none' : 'flex';
    return r;
  };

  const SHOW = 12; // Drehung 1:12
  const omega = (r) => ((r.p.n1 / 60) * 2 * Math.PI) / SHOW;
  // Film: reiner Zeitpunkt t der Tour
  window.DURATION = DURATION;
  window.seek = (t) => { const s = tourState(t); theta = omega(rechne()) * t; draw(s, t, tourCursor(t), true); };
  window.LIVE = {get T() { return T; }, click, tourState, S3};
  if (RENDER) { window.seek(0); return; }

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; T += dt;
    if (!tour.on && T - lastInput > IDLE && !matchMedia('(prefers-reduced-motion: reduce)').matches) { tour.on = true; tour.t0 = T; Object.assign(off, {az: 0, el: 0, k: 1}); paused = false; }
    if (tour.on) {
      const c = (T - tour.t0) % DURATION;
      theta += dt * omega(rechne());
      draw(tourState(c), c, tourCursor(c), true);
    } else {
      if (!paused) theta += dt * omega(rechne({paarung: live.pair, T1: live.T1}));
      draw(live, T, null, false);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
run();
