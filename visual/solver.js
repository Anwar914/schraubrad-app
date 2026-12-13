// Schraubradgetriebe Stahl/Kunststoff: Rechenkern für die drei Visualisierungen.
// Übertragen aus app.py (Bachelorarbeit, vereinfacht in Anlehnung an VDI 2736 / DIN 3990) und erweitert um:
//   - Werkstoffpaarung: Stahlritzel mit Rad aus POM (wie in der Arbeit) oder aus Bronze CuSn12 (Vergleich)
//   - Z_E aus beiden E-Moduln (Bronze ist viel steifer als POM, die Pressung steigt)
//   - Reibwert je Paarung
//   - Zahntemperatur ϑ = T_umg + P_V · (R_Gehäuse + R_Zahn); Y_T des Kunststoffrads aus ϑ statt aus T_umg
// Werkstoff- und Wärmewerte sind Richtwerte (Annahmen unten), nicht aus Datenblättern.
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const clip = (x, a, b) => Math.min(b, Math.max(a, x));

export const WERKSTOFFE = {
  POM: { name: 'POM', E: 2900, nu: 0.35, sigma_Flim: 36, sigma_Hlim: 19, T_max: 90, kunststoff: true },
  BRONZE: { name: 'Bronze CuSn12', E: 98000, nu: 0.35, sigma_Flim: 120, sigma_Hlim: 425, T_max: 100, kunststoff: false },
  STAHL: { name: 'Stahl C45', E: 210000, nu: 0.3, sigma_Flim: 220, sigma_Hlim: 590, T_max: 300, kunststoff: false },
};
// Paarung: Ritzel (Rad 1) / Rad (Rad 2). mu: Gleitreibwert (Richtwert; POM trocken, Bronze gefettet). T_max Bronze: Grenze des Schmierfetts. R_Z: Wärmewiderstand Zahn → Gehäuse [K/W] (Schätzwert)
export const PAARUNGEN = {
  'Stahl/POM': { w1: 'STAHL', w2: 'POM', mu: 0.18, R_Z: 0.35 },
  'Stahl/Bronze': { w1: 'STAHL', w2: 'BRONZE', mu: 0.06, R_Z: 0.1 },
};

export const BA_DEFAULT = {
  paarung: 'Stahl/POM', i: 2, m_n: 2, sigma: 90, beta1: 45, alpha_n: 20, z1: 20, b: 20,
  n1: 1500, T1: 0.3, L: 5000, T_umg: 40, SF_min: 1.5, SH_min: 1.2,
  K_A: 1.25, K_Fb: 1.3, K_Hb: 1.3, Z_P: 1.5,
  alpha_W: 15, A_G: 0.08, // Wärmeübergang Gehäuse [W/(m²K)], Gehäuseoberfläche [m²]
};

export function geometrie(p) {
  const z1 = p.z1, z2 = Math.max(1, Math.round(p.i * z1));
  const beta2 = p.sigma - p.beta1;
  const b1 = rad(p.beta1), b2 = rad(beta2), an = rad(p.alpha_n);
  const at1 = Math.atan(Math.tan(an) / Math.cos(b1)), at2 = Math.atan(Math.tan(an) / Math.cos(b2));
  const d1 = (p.m_n * z1) / Math.cos(b1), d2 = (p.m_n * z2) / Math.cos(b2);
  return {
    z1, z2, beta1: p.beta1, beta2, alpha_t1: deg(at1), alpha_t2: deg(at2), d1, d2,
    db1: d1 * Math.cos(at1), db2: d2 * Math.cos(at2), a: (d1 + d2) / 2, i_ist: z2 / z1,
    beta_b1: deg(Math.asin(Math.sin(b1) * Math.cos(an))),
    zn1: z1 / Math.cos(b1) ** 3, zn2: z2 / Math.cos(b2) ** 3,
    da1: d1 + 2 * p.m_n, da2: d2 + 2 * p.m_n,
  };
}

export function kraefte(p, g) {
  const P = PAARUNGEN[p.paarung];
  const an = rad(p.alpha_n), b1 = rad(g.beta1), b2 = rad(g.beta2);
  const Ft1 = (2000 * p.T1) / g.d1;
  const Fn = Ft1 / (Math.cos(an) * Math.cos(b1));
  const Ft2 = Fn * Math.cos(an) * Math.cos(b2);
  const Fa1 = Fn * Math.cos(an) * Math.sin(b1), Fa2 = Fn * Math.cos(an) * Math.sin(b2), Fr = Fn * Math.sin(an);
  const n2 = p.n1 / g.i_ist;
  const v1 = (Math.PI * g.d1 * p.n1) / 60000, v2 = (Math.PI * g.d2 * n2) / 60000;
  const s = rad(p.sigma);
  const v_g = Math.sqrt(v1 ** 2 + v2 ** 2 - 2 * v1 * v2 * Math.cos(s));
  const mu = P.mu;
  const eta = clip((Math.cos(an) - mu * Math.tan(b1)) / (Math.cos(an) + mu * Math.tan(b2)), 0.05, 0.99);
  const P1 = (p.T1 * p.n1 * Math.PI) / 30 / 1000;
  return { Ft1, Ft2, Fn, Fa1, Fa2, Fr, n2, v1, v2, v_g, eta, mu, P1, P2: P1 * eta, P_V: P1 * (1 - eta), T2: (Ft2 * g.d2) / 2000 };
}

const Y_T = (T, T_max) => clip(1 - 0.5 * ((T - 20) / Math.max(T_max - 20, 1)), 0.2, 1);
const Y_N = (N) => clip((1e7 / Math.max(N, 1)) ** 0.1, 0.6, 1.8);
const Y_Fa = (zn) => 2.1 + 14.5 / zn;
const Y_Sa = (zn) => 1.07 + 0.158 * Math.log(zn);

export function festigkeit(p, g, k) {
  const P = PAARUNGEN[p.paarung];
  const W = [WERKSTOFFE[P.w1], WERKSTOFFE[P.w2]];
  // Zahntemperatur: Verlustleistung über Gehäuse und Zahnkörper an die Umgebung
  const PV_W = k.P_V * 1000;
  const T_geh = p.T_umg + PV_W / (p.alpha_W * p.A_G);
  const T_zahn = T_geh + PV_W * P.R_Z;
  const K_V = 1 + 0.05 * k.v1, K = p.K_A * K_V;
  const N = [60 * p.n1 * p.L, 60 * k.n2 * p.L];
  const r = { T_geh, T_zahn, K_V, rad: [] };
  [[g.zn1, k.Ft1], [g.zn2, k.Ft2]].forEach(([zn, Ft], j) => {
    const w = W[j];
    const yT = w.kunststoff ? Y_T(T_zahn, w.T_max) : 1;
    const yN = Y_N(N[j]);
    const sF = (Ft / (p.b * p.m_n)) * Y_Fa(zn) * Y_Sa(zn) * K * p.K_Fb;
    const sFz = w.sigma_Flim * yT * yN;
    r.rad.push({ werkstoff: w.name, Y_T: yT, Y_N: yN, sigma_F: sF, sigma_F_zul: sFz, S_F: sFz / sF, N: N[j] });
  });
  const an = rad(p.alpha_n), at = rad(g.alpha_t1), bb = rad(g.beta_b1);
  const Z_H = Math.sqrt((2 * Math.cos(bb)) / (Math.cos(at) * Math.sin(at)));
  const Z_E = Math.sqrt(1 / (Math.PI * ((1 - W[0].nu ** 2) / W[0].E + (1 - W[1].nu ** 2) / W[1].E)));
  const u = g.z2 / g.z1;
  const sigma_H = Z_H * Z_E * Math.sqrt((k.Ft1 * K * p.K_Hb * (u + 1)) / (p.b * g.d1 * u)) * p.Z_P;
  // maßgebend ist der weichere Partner (Kunststoff)
  const weich = W[0].sigma_Hlim < W[1].sigma_Hlim ? W[0] : W[1];
  const sigma_H_zul = weich.sigma_Hlim * (weich.kunststoff ? Y_T(T_zahn, weich.T_max) : 1) * Y_N(Math.min(...N));
  Object.assign(r, { Z_H, Z_E, sigma_H, sigma_H_zul, S_H: sigma_H_zul / sigma_H });
  r.S_F = Math.min(r.rad[0].S_F, r.rad[1].S_F);
  r.S_F_rad = r.rad[0].S_F < r.rad[1].S_F ? 1 : 2;
  r.T_max = W[1].T_max;
  r.ok = r.S_F >= p.SF_min && r.S_H >= p.SH_min && T_zahn <= r.T_max;
  return r;
}

export function rechne(p0 = {}) {
  const p = { ...BA_DEFAULT, ...p0 };
  const g = geometrie(p), k = kraefte(p, g), f = festigkeit(p, g, k);
  return { p, g, k, f };
}

export const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
