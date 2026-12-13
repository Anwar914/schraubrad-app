// Schraubradpaar Stahl/POM (Vergleich Stahl/Bronze) als isometrische Zeichnung (anatomy-Kit, im Browser gezeichnet).
// Welt: 1 Einheit = 1 mm. x/y Boden, z oben. Rad (POM oder Bronze) um z bei (0,0), Ritzel (Stahl) um y bei x = −a.
// Alle Maße aus dem Rechenkern (solver.js): d1, d2, da, a, b, β = 45°.
const W = 720, H = 500;
const R0 = rechne();
const g0 = R0.g, p0 = R0.p;
const A = g0.a, B = p0.b, ZC = B / 2;
const r1 = g0.d1 / 2, ra1 = g0.da1 / 2, rf1 = r1 - 1.25 * p0.m_n;
const r2 = g0.d2 / 2, ra2 = g0.da2 / 2, rf2 = r2 - 1.25 * p0.m_n;
const k1 = Math.tan((g0.beta1 * Math.PI) / 180) / r1;   // Ritzel: Drall in rad pro mm Achslänge
const k2 = -Math.tan((g0.beta2 * Math.PI) / 180) / r2;  // Rad: gleiche Steigungsrichtung, Zähne an der Eingriffsstelle parallel
const ZP = -30; // Oberkante Grundplatte
const PX = -A;  // Ritzelachse x

const extent = [
  [-160, -150, ZP - 6], [100, -150, ZP - 6], [100, 112, ZP - 6], [-160, 112, ZP - 6],
  [-160, -150, 44], [100, 112, 36], [PX, -130, 44], [0, 0, 36], [-128, 32, 40],
];
const P = fitProjection(extent, W, H, { pad: 26 });
const at = (p) => iso(p, P);
const S = (paths, o) => solidSvg(paths, o);
const L = (d, o) => lineSvg(d, o);
const D = (pts, o) => dotsSvg(pts, o);
const cam = cameraOf(P);
const VIEW = [cam.cosA * cam.cosE, cam.sinA * cam.cosE, cam.sinE];
const LIGHT = (() => { const v = [-cam.sinA, cam.cosA, 0.9]; const n = Math.hypot(...v); return v.map((c) => c / n); })();

// ---------- liegender Zylinder (Achse x oder y), gleiche Form wie extrude() ----------
function hull(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function axisCyl(axis, c1, c2, a0, a1, r, { steps = 40, cap = null } = {}) {
  // axis 'y': Punkt (c1 + r cosθ, s, c2 + r sinθ); axis 'x': (s, c1 + r cosθ, c2 + r sinθ)
  const pt = (s, th, rr = r) => (axis === 'y' ? [c1 + rr * Math.cos(th), s, c2 + rr * Math.sin(th)] : [s, c1 + rr * Math.cos(th), c2 + rr * Math.sin(th)]);
  const nrm = (th) => (axis === 'y' ? [Math.cos(th), 0, Math.sin(th)] : [0, Math.cos(th), Math.sin(th)]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const th = Array.from({ length: steps }, (_, i) => (i / steps) * Math.PI * 2);
  const ring0 = th.map((t) => at(pt(a0, t))), ring1 = th.map((t) => at(pt(a1, t)));
  const fill = pathOf(hull([...ring0, ...ring1]), true);
  const buckets = [[], [], [], []];
  const facing = th.map((t) => dot(nrm(t + Math.PI / steps), VIEW) > 1e-6);
  th.forEach((t, i) => {
    if (!facing[i]) return;
    const n = nrm(t + Math.PI / steps);
    const lit = (dot(n, LIGHT) + 1) / 2;
    const b = Math.min(3, Math.max(0, Math.floor(lit * 4)));
    const j = (i + 1) % steps;
    buckets[b].push(pathOf([ring0[i], ring0[j], ring1[j], ring1[i]], true));
  });
  // Umriss: Silhouettenlinien + hintere Endkante (nur der abgewandte Bogen) + vordere Endkante
  const outline = [];
  th.forEach((_, i) => {
    const j = (i + 1) % steps;
    if (facing[i] !== facing[j]) outline.push(pathOf([ring0[j], ring1[j]]));
    if (!facing[i]) outline.push(pathOf([ring0[i], ring0[j]]));
  });
  const top = cap ? pathOf(cap.map((q) => at(q)), true) : pathOf(ring1, true);
  outline.push(top);
  return { fill, outline: outline.join(''), crease: '', top, shades: buckets.map((x) => x.join('')), pt, nrm, dot };
}
const facingAxis = (axis, th) => { const n = axis === 'y' ? [Math.cos(th), 0, Math.sin(th)] : [0, Math.cos(th), Math.sin(th)]; return n[0] * VIEW[0] + n[1] * VIEW[1] + n[2] * VIEW[2]; };

// Zahnprofil als Polygon (Stirnschnitt vereinfacht: Trapezzähne), Mittelpunkt (u,v) in einer Ebene
function gearProfile(z, ra, rf, phase, map) {
  const out = [];
  const pitch = (Math.PI * 2) / z;
  for (let i = 0; i < z; i++) {
    const c = phase + i * pitch;            // Lückenmitte
    const marks = [[-0.5, rf], [-0.2, rf], [-0.12, ra], [0.12, ra], [0.2, rf]];
    // Lücke um c, Zahn um c + pitch/2
    const tooth = c + pitch / 2;
    for (const [f, rr] of [[-0.5, rf], [-0.3, rf], [-0.17, ra], [0.17, ra], [0.3, rf]]) out.push(map(tooth + f * pitch, rr));
    void marks;
  }
  return out;
}

// ---------- statische Teile ----------
const plate = { x: -160, y: -150, w: 260, d: 262, r: 8 };
function staticBack() {
  const o = [];
  o.push(`<path class="iso-halo" d="${haloOf(plate, ZP - 11, 11, P)}"/>`);
  const feet = corners(plate, 20).sort((a, b) => depthOf([...a, 0], P) - depthOf([...b, 0], P));
  for (const [x, y] of feet) {
    o.push(S(cylinder(x, y, 8, ZP - 11, 2, P, 28), { tone: 'lo' }));
    o.push(S(cylinder(x, y, 6, ZP - 9, 3, P, 28), { tone: 'mid' }));
  }
  o.push(S(slabOf(plate, ZP - 6, 6, P, 8, 1.4), { tone: 'mid' }));
  o.push(L(planOutline(insetPlan(plate, 5), ZP, P), { tone: 'faint' }));
  const screws = corners(plate, 11);
  o.push(L(screws.map(([x, y]) => ring(x, y, 2.4, ZP, P, 16)).join(''), { tone: 'lo' }));
  o.push(D(screws.map(([x, y]) => at([x, y, ZP])), { size: 0.55 }));
  // Linealstreifen an der Vorderkante
  const ruler = { x: -146, y: 100, w: 150, d: 7, r: 1 };
  o.push(S(slabOf(ruler, ZP, 0.6, P, 3), { tone: 'lo', crease: 'none' }));
  const t = topTicks(ruler.x + 5, ruler.x + ruler.w - 5, 5, 5, ruler.y + 0.6, ZP + 0.6, [2.2, 4], P);
  o.push(L(t.minor, { tone: 'lo' }), L(t.major, { tone: 'mid' }));
  // Typenschild
  const lp = { x: 22, y: 96, w: 66, d: 13, r: 1.5 };
  o.push(S(slabOf(lp, ZP, 0.8, P, 3), { tone: 'lo', crease: 'none' }));
  o.push(D(corners(lp, 2).map(([x, y]) => at([x, y, ZP + 0.8])), { size: 0.45 }));
  o.push(faceTextSvg(topMatrix([lp.x + 5, lp.y + 6.2], ZP + 0.8, P, 'x'), 'SCHRAUBRAD Σ 90°', { size: 4.2, tone: 'mid' }));
  o.push(L([0.72, 0.86].map((f) => lineOnTop([lp.x + 5, lp.y + lp.d * f], [lp.x + lp.w - 5 - (f > 0.8 ? 14 : 0), lp.y + lp.d * f], ZP + 0.8, P)).join(''), { tone: 'lo', free: true }));

  // Motor: Konsole, Körper mit Kühlrippen, Lagerschild, Klemmkasten
  o.push(S(slabOf({ x: PX - 22, y: -128, w: 44, d: 52, r: 2 }, ZP, 6, P, 4, 0.6), { tone: 'mid' }));
  o.push(D(corners({ x: PX - 22, y: -128, w: 44, d: 52 }, 4).map(([x, y]) => at([x, y, ZP + 6])), { size: 0.5 }));
  o.push(S(slabOf({ x: PX - 15, y: -122, w: 30, d: 40, r: 1 }, ZP + 6, 12, P, 4, 0.6), { tone: 'mid' }));
  o.push(S(axisCyl('y', PX, ZC, -134, -126, 19), { tone: 'mid' }));
  const motor = axisCyl('y', PX, ZC, -126, -76, 24, { steps: 48 });
  const fins = [];
  for (let i = 0; i < 18; i++) {
    const th = (i / 18) * Math.PI * 2 + 0.09;
    const f = facingAxis('y', th);
    if (f < 0.04) continue;
    fins.push([pathOf([at(motor.pt(-123, th)), at(motor.pt(-80, th))]), Math.min(1, f / 0.35)]);
  }
  o.push(S(motor, { tone: 'hi', inner: fadedSvg(fins, { tone: 'lo' }) }));
  o.push(S(slabOf({ x: PX - 10, y: -112, w: 20, d: 22, r: 1.5 }, ZC + 22, 11, P, 4, 0.6), { tone: 'mid' }));
  o.push(D(corners({ x: PX - 10, y: -112, w: 20, d: 22 }, 2.5).map(([x, y]) => at([x, y, ZC + 33])), { size: 0.45 }));
  o.push(S(axisCyl('y', PX, ZC, -76, -72, 15), { tone: 'mid' }));
  // Welle hinten, Kupplung, Welle, hinteres Stehlager
  o.push(S(axisCyl('y', PX, ZC, -72, -68, 5), { tone: 'mid' }));
  const coup = axisCyl('y', PX, ZC, -68, -54, 11);
  o.push(S(coup, { tone: 'hi', inner: L(pathOf(Array.from({ length: 25 }, (_, i) => { const th = -Math.PI / 2 + (i / 24) * Math.PI + 0.6; return at(coup.pt(-61, th)); })), { tone: 'lo' }) }));
  o.push(S(axisCyl('y', PX, ZC, -54, -46, 5), { tone: 'mid' }));
  o.push(pillow(-46));
  o.push(S(axisCyl('y', PX, ZC, -34, -10, 5), { tone: 'mid' }));
  return o.join('');
}
function pillow(y0) {
  const o = [];
  const foot = { x: PX - 22, y: y0, w: 44, d: 12, r: 1.5 };
  o.push(S(slabOf(foot, ZP, 6, P, 4, 0.6), { tone: 'mid' }));
  o.push(L([-15, 15].map((dx) => ring(PX + dx, y0 + 6, 2.3, ZP + 6, P, 14)).join(''), { tone: 'lo' }));
  o.push(D([-15, 15].map((dx) => at([PX + dx, y0 + 6, ZP + 6])), { size: 0.5 }));
  o.push(S(slabOf({ x: PX - 11, y: y0 + 1, w: 22, d: 10, r: 1 }, ZP + 6, ZC - ZP - 6, P, 4, 0.5), { tone: 'mid' }));
  const hous = axisCyl('y', PX, ZC, y0 + 0.5, y0 + 11.5, 13);
  o.push(S(hous, { tone: 'mid', inner: L(pathOf(Array.from({ length: 33 }, (_, i) => at(hous.pt(y0 + 11.5, (i / 32) * Math.PI * 2, 9)))), { tone: 'lo' }) }));
  o.push(D([at([PX, y0 + 6, ZC + 13])], { size: 0.6 }));
  return o.join('');
}
function staticMid() {
  const o = [];
  o.push(S(axisCyl('y', PX, ZC, 10, 22, 5), { tone: 'mid' }));
  o.push(pillow(22));
  o.push(S(axisCyl('y', PX, ZC, 34, 42, 5), { tone: 'mid' }));
  o.push(S(axisCyl('y', PX, ZC, 42, 44, 6.5), { tone: 'mid' }));
  // Temperaturfühler auf Säule, Linse zeigt auf die Eingriffsstelle
  o.push(S(cylinder(-120, 44, 6, ZP, 2, P, 24), { tone: 'lo' }));
  o.push(S(cylinder(-120, 44, 2.6, ZP + 2, 52, P, 20), { tone: 'mid' }));
  o.push(S(slabOf({ x: -128, y: 37, w: 16, d: 14, r: 2 }, ZP + 54, 10, P, 4, 0.6), { tone: 'mid' }));
  o.push(S(axisCyl('x', 44, ZP + 59, -112, -106, 4.2, { steps: 24 }), { tone: 'hi' }));
  o.push(D([at([-106, 44, ZP + 59])], { size: 0.8, tone: 'hi' }));
  // Lagerbock des Rades
  o.push(S(cylinder(0, 0, 30, ZP, 4, P, 48, 0.6), { tone: 'mid' }));
  o.push(D([0, 1, 2, 3].map((i) => { const t = Math.PI / 4 + (i * Math.PI) / 2; return at([25 * Math.cos(t), 25 * Math.sin(t), ZP + 4]); }), { size: 0.55 }));
  o.push(S(cylinder(0, 0, 20, ZP + 4, 20, P, 44, 0.6), { tone: 'mid' }));
  o.push(S(cylinder(0, 0, 7, ZP + 24, -ZP - 24, P, 24), { tone: 'mid' }));
  return o.join('');
}
function staticFront() {
  const o = [];
  // Nabe (Stahl), Mutter, Wellenende
  o.push(S(cylinder(0, 0, 15, B, 6, P, 40, 0.5), { tone: 'hi' }));
  const hex = Array.from({ length: 6 }, (_, i) => { const t = (i / 6) * Math.PI * 2 + Math.PI / 12; return [9.5 * Math.cos(t), 9.5 * Math.sin(t)]; });
  o.push(S(extrude(hex, B + 6, 5, P, { convex: true, bevel: 0.5 }), { tone: 'mid' }));
  o.push(S(cylinder(0, 0, 4.5, B + 11, 2, P, 20), { tone: 'mid' }));
  // Anzeigegerät: Gehäuse, Skala, Ziffernblatt
  const box = { x: 26, y: 56, w: 66, d: 34, r: 3 };
  o.push(`<path class="iso-halo" d="${haloOf(box, ZP, 1, P)}"/>`);
  o.push(S(slabOf(box, ZP, 16, P, 6, 1), { tone: 'mid' }));
  o.push(D(corners(box, 3.5).map(([x, y]) => at([x, y, ZP + 16])), { size: 0.45 }));
  o.push(S(cylinder(50, 73, 14.5, ZP + 16, 2.5, P, 48, 0.5), { tone: 'mid' }));
  const z = ZP + 18.5;
  const tk = radialTicks(50, 73, 12.6, 20, 5, z, [1.6, 3.2], P, DIAL0, DIALSPAN);
  o.push(L(tk.minor, { tone: 'lo' }), L(tk.major, { tone: 'mid' }));
  const tFrom = DIAL0 + ((90 - 20) / 100) * DIALSPAN;
  const red = radialTicks(50, 73, 12.6, 6, 7, z, [3.2, 3.2], P, tFrom, DIALSPAN * 0.3);
  o.push(L(red.minor + red.major, { tone: 'red' }));
  o.push(L(ring(50, 73, 13.6, z, P, 48), { tone: 'faint' }));
  // Taster unter der Skala
  for (const dy of [-9, 0, 9]) o.push(S(cylinder(81, 73 + dy, 2.6, ZP + 16, 1.2, P, 16), { tone: 'lo' }));
  // Kabel Fühler → Anzeige, am Boden geführt
  const wz = ZP + 0.8;
  o.push(wireSvg(at([-120, 50, ZP + 3]), at([40, 90, ZP + 6]), { via: [at([-120, 50, wz]), at([-120, 93, wz]), at([40, 93, wz]), at([40, 91, wz])], tone: 'lo', size: 1.1 }));
  return o.join('');
}
const DIAL0 = (-135 * Math.PI) / 180, DIALSPAN = (270 * Math.PI) / 180;

// ---------- bewegte Teile ----------
const pinionSolid = (phi1) => {
  const cap = gearProfile(g0.z1, ra1, rf1, phi1 + k1 * (B / 2), (th, rr) => [PX + rr * Math.cos(th), B / 2, ZC + rr * Math.sin(th)]);
  return axisCyl('y', PX, ZC, -B / 2, B / 2, ra1, { steps: 60, cap });
};
function drawPinion(phi1) {
  const s = pinionSolid(phi1);
  const lines = [];
  const pitch = (Math.PI * 2) / g0.z1;
  for (let i = 0; i < g0.z1; i++) {
    const pts = [];
    for (let j = 0; j <= 8; j++) {
      const y = -B / 2 + (j / 8) * B;
      const th = phi1 + i * pitch + k1 * y;
      pts.push([at(s.pt(y, th)), facingAxis('y', th)]);
    }
    for (let j = 0; j < 8; j++) {
      const f = Math.min(pts[j][1], pts[j + 1][1]);
      if (f > 0.03) lines.push([pathOf([pts[j][0], pts[j + 1][0]]), Math.min(1, f / 0.3)]);
    }
  }
  // Wellenbund auf der Stirnfläche
  const boss = pathOf(Array.from({ length: 29 }, (_, i) => at([PX + 9 * Math.cos((i / 28) * Math.PI * 2), B / 2, ZC + 9 * Math.sin((i / 28) * Math.PI * 2)])), true);
  const key = [-1, 1].map((sgn) => at([PX + sgn * 1.6, B / 2, ZC + 5]));
  return S(s, { tone: 'hi', inner: fadedSvg(lines, { tone: 'mid' }) + L(boss, { tone: 'lo' }) + L(pathOf(key), { tone: 'lo' }) });
}
let wheelBody = null;
function drawWheel(phi2, heat) {
  if (!wheelBody) wheelBody = cylinder(0, 0, ra2, 0, B, P, 96, 0.6);
  const pitch = (Math.PI * 2) / g0.z2;
  const lines = [], notches = [];
  for (let i = 0; i < g0.z2; i++) {
    const pts = [];
    for (let j = 0; j <= 6; j++) {
      const z = (j / 6) * B;
      const ps = phi2 + i * pitch + k2 * (z - ZC);
      pts.push([at([ra2 * Math.cos(ps), ra2 * Math.sin(ps), z]), Math.cos(ps - Math.atan2(cam.sinA, cam.cosA))]);
    }
    for (let j = 0; j < 6; j++) {
      const f = Math.min(pts[j][1], pts[j + 1][1]);
      if (f > 0.03) lines.push([pathOf([pts[j][0], pts[j + 1][0]]), Math.min(1, f / 0.3)]);
    }
    const c = phi2 + i * pitch + k2 * (B - ZC), d = pitch * 0.2;
    notches.push(pathOf([at([ra2 * Math.cos(c - d), ra2 * Math.sin(c - d), B]), at([rf2 * Math.cos(c - d * 0.45), rf2 * Math.sin(c - d * 0.45), B]), at([rf2 * Math.cos(c + d * 0.45), rf2 * Math.sin(c + d * 0.45), B]), at([ra2 * Math.cos(c + d), ra2 * Math.sin(c + d), B])]));
  }
  const top = [];
  top.push(L(ring(0, 0, rf2 - 3.5, B, P, 96), { tone: 'faint' }));
  // Aussparungen im Radkörper (5 Fenster), drehen mit
  const holes = [];
  for (let j = 0; j < 5; j++) {
    const t = phi2 + (j / 5) * Math.PI * 2;
    holes.push(ring(31 * Math.cos(t), 31 * Math.sin(t), 8.5, B, P, 28));
  }
  top.push(`<path class="iso-shade" data-shade="0" d="${holes.join('')}"/>`, L(holes.join(''), { tone: 'mid' }));
  top.push(L(notches.join(''), { tone: 'mid' }));
  const out = S(wheelBody, { tone: 'hi', lit: true, inner: fadedSvg(lines, { tone: 'mid' }) + top.join('') });
  // Wärme an der Eingriffsstelle (Rad oben, bei ψ = π)
  const hot = [];
  if (heat > 0.02) {
    for (let j = -6; j <= 6; j++) {
      const ps = Math.PI + j * 0.035;
      for (const rr of [ra2 - 1.5, ra2 - 4.5]) hot.push([...at([rr * Math.cos(ps), rr * Math.sin(ps), B]), heat * (1 - Math.abs(j) / 7)]);
    }
  }
  return out + `<g class="heat">${D(hot, { size: 1.1, tone: 'red' })}</g>`;
}
function drawNeedle(T) {
  const z = ZP + 18.5;
  const f = Math.min(1, Math.max(0, (T - 20) / 100));
  const a = DIAL0 + f * DIALSPAN;
  const tip = [50 + Math.sin(a) * 11, 73 - Math.cos(a) * 11];
  const tail = [50 - Math.sin(a) * 3, 73 + Math.cos(a) * 3];
  return L(lineOnTop(tail, tip, z + 0.4, P), { tone: T > res.f.T_max ? 'red' : 'hi', free: true }) + D([at([50, 73, z + 0.4])], { size: 1.2, tone: 'hi' });
}
const TMAX = R0.f.T_max;

// ---------- Seite aufbauen ----------
const svg = document.querySelector('#fig svg');
svg.innerHTML = `<g>${staticBack()}</g><g id="dynP"></g><g>${staticMid()}</g><g id="dynW"></g><g>${staticFront()}</g><g id="dynN"></g>`;
const dynP = svg.querySelector('#dynP'), dynW = svg.querySelector('#dynW'), dynN = svg.querySelector('#dynN');
const readout = document.querySelector('[data-readout]');
const titleEl = document.querySelector('[data-corner="title"]');
const t1Out = document.getElementById('t1v');
const pairBtns = [...document.querySelectorAll('[data-pair]')];

const state = { paar: 'Stahl/POM', T1: 0.3, T1goal: 0.3, Tz: rechne({ paarung: 'Stahl/POM', T1: 0.3 }).f.T_zahn, phi1: 0, phi2: Math.PI, touched: -1e9 };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let res = rechne({ paarung: state.paar, T1: state.T1 });
function solve() { res = rechne({ paarung: state.paar, T1: state.T1 }); }
function paint() {
  const heat = Math.min(1, Math.max(0, (state.Tz - 45) / (res.f.T_max - 45)));
  dynP.innerHTML = drawPinion(state.phi1);
  dynW.innerHTML = drawWheel(state.phi2, heat);
  dynN.innerHTML = drawNeedle(state.Tz);
  const f = res.f;
  readout.textContent = `T₁ ${fmt(state.T1, 2)} Nm · ϑ ${fmt(state.Tz, 0)} °C · S_F ${fmt(f.S_F, 1)} · S_H ${fmt(f.S_H, 2)}`;
  readout.dataset.bad = f.ok ? '' : 'x';
  titleEl.textContent = `Schraubradpaar ${state.paar}`;
  t1Out.textContent = `${fmt(state.T1, 2)} Nm`;
  pairBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pair === state.paar)));
}
solve(); paint();

// Bedienung: ziehen = Drehmoment, Pfeiltasten, Paarung umschalten
const fig = document.getElementById('fig');
const setGoal = (v) => { state.T1goal = Math.min(1.2, Math.max(0.05, v)); state.touched = performance.now(); kick(); };
let drag = null;
fig.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, v: state.T1goal }; fig.setPointerCapture(e.pointerId); state.touched = performance.now(); });
fig.addEventListener('pointermove', (e) => { if (drag) setGoal(drag.v + ((e.clientX - drag.x) / fig.clientWidth) * 1.4); });
fig.addEventListener('pointerup', () => { drag = null; });
fig.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setGoal(state.T1goal + 0.05); e.preventDefault(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setGoal(state.T1goal - 0.05); e.preventDefault(); }
});
pairBtns.forEach((b) => b.addEventListener('click', () => { state.paar = b.dataset.pair; state.touched = performance.now(); solve(); paint(); kick(); }));
document.getElementById('t1-').addEventListener('click', () => setGoal(state.T1goal - 0.1));
document.getElementById('t1+').addEventListener('click', () => setGoal(state.T1goal + 0.1));

// Ruhige Bewegung: Drehmoment folgt exponentiell, Zahntemperatur mit thermischer Trägheit,
// Drehung stark verlangsamt (n1 = 1500 1/min wäre nur ein Flimmern). Leerlauf-Rundgang nach 6 s.
const W1 = 0.55; // rad/s Ritzel in der Zeichnung
let last = performance.now(), running = false, visible = true;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const idle = now - state.touched > 6000;
  if (idle && !reduced) state.T1goal = 0.3 + 0.35 * (1 - Math.cos(now / 1000 * 0.28));
  const T1prev = state.T1;
  state.T1 += (state.T1goal - state.T1) * (1 - Math.exp(-dt / 0.25));
  if (Math.abs(state.T1 - T1prev) > 1e-5) solve();
  state.Tz += (res.f.T_zahn - state.Tz) * (1 - Math.exp(-dt / 1.6));
  if (!reduced) { state.phi1 += W1 * dt; state.phi2 += (W1 * dt * g0.z1) / g0.z2; }
  paint();
  if (visible && !reduced) requestAnimationFrame(frame); else running = false;
}
function kick() {
  if (reduced) { state.T1 = state.T1goal; solve(); state.Tz = res.f.T_zahn; paint(); return; }
  if (!running && visible) { running = true; last = performance.now(); requestAnimationFrame(frame); }
}
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(fig);
kick();
window.sr = { state, rechne, seek(T1, paar) { if (paar) state.paar = paar; state.T1 = state.T1goal = T1; state.touched = performance.now(); solve(); state.Tz = res.f.T_zahn; paint(); } };
