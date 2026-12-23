// Le requin : maillage, nage, chasse et bond. Repère du corps : +z museau, +y dos, +x gauche ; 5 m de long.

// --- Maillage ---
const GUEULE = { y: -.16, z: 1.42, pente: .16, ouverte: .45 }; // charnière de la mâchoire, et ouverture du modèle au repos
const PROFIL = [ // z, demi-largeur, hauteur du dos, hauteur du ventre
  [-2.45, .02, .05, .05], [-2.3, .05, .09, .09], [-2, .11, .11, .11], [-1.6, .17, .2, .18], [-1.1, .29, .33, .3], [-.5, .44, .46, .44], [.2, .54, .54, .52],
  [.8, .53, .52, .48], [1.4, .44, .41, .37], [1.85, .35, .31, .26], [2.15, .26, .22, .17], [2.36, .165, .135, .1], [2.45, .06, .05, .04]];
function coupe(z) { // largeur et hauteurs du corps à cette distance, sans cassure entre les points du profil
  z = borne(z, -2.449, 2.449); let i = 0; while (PROFIL[i + 1][0] < z) i++;
  const p = k => PROFIL[borne(k, 0, PROFIL.length - 1)], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)], t = (z - b[0]) / (c[0] - b[0]), e = c[0] - b[0];
  return [1, 2, 3].map(j => { const m = (c[j] - a[j]) / (c[0] - a[0]) * e, n = (d[j] - b[j]) / (d[0] - b[0]) * e, u = t * t, v = u * t; return (2 * v - 3 * u + 1) * b[j] + (v - 2 * u + t) * m + (3 * u - 2 * v) * c[j] + (v - u) * n; });
}
function corpsRequin(leger) {
  const m = { pos: [], nor: [], mat: [], tri: [] }; // mat : poids de la mâchoire, dent, chair, lumière
  const table = [...Array(1025)].map((_, i) => coupe(-2.45 + 4.9 * i / 1024)), ovale = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d); return (k - 1) * Math.min(...r); };
  const corps = (x, y, z) => { const [w, hu, hd] = table[borne(Math.round((z + 2.45) / 4.9 * 1024), 0, 1024)], h = y > 0 ? hu : hd, a = x / w, b = y / h, k0 = Math.hypot(a, b), k1 = Math.hypot(a / w, b / h), d = k1 < 1e-6 ? -Math.min(w, h) : k0 * (k0 - 1) / k1; return Math.max(d, Math.abs(z) - 2.45); };
  const plan = z => GUEULE.y + GUEULE.pente * (z - GUEULE.z), doux = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
  const tourne = (y, z, a) => { const c = Math.cos(a), s = Math.sin(a), dy = y - GUEULE.y, dz = z - GUEULE.z; return [GUEULE.y + dy * c - dz * s, GUEULE.z + dy * s + dz * c]; }; // a > 0 : ouvre
  const haut = (x, y, z) => { // tout le corps, sans ce qui est sous la ligne de la bouche, creusé par le palais et la gorge
    let d = corps(x, y, z); if (z > GUEULE.z - .3) { d = doux(d, Math.min(plan(z) - y, 9) - Math.max(0, (GUEULE.z - z) * 3), .03); d = doux(d, -ovale(x, y, z, [0, plan(1.72) - .01, 1.72], [.25, .13, .43]), .04); }
    return Math.abs(z - 1.35) < .5 ? doux(d, -ovale(x, y, z, [0, -.16, 1.36], [.21, .13, .36]), .04) : d;
  };
  const bas = (x, y, z) => { // mâchoire inférieure, décrite bouche fermée
    const [yy, zz] = tourne(y, z, -GUEULE.ouverte); if (zz < 1.1) return 1;
    return doux(doux(doux(doux(corps(x, yy, zz), yy - plan(zz) + .012, .03), Math.hypot(x / .5, (zz - 1.4) / .7) * .5 - .5, .03), 1.24 - zz, .05), -ovale(x, yy, zz, [0, plan(1.7) + .02, 1.68], [.24, .12, .41]), .04);
  };
  const pas = leger ? .04 : .027, min = [-.62, -.82, -2.55], v = new Volume(pas, min, [1.24, 1.44, 5.1].map(q => Math.ceil(q / pas) + 1)), [nx, ny, nz] = v.n;
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    const X = min[0] + x * pas, Y = min[1] + y * pas, Z = min[2] + z * pas, a = haut(X, Y, Z), b = Z > 1 ? bas(X, Y, Z) : 1, h = Math.max(.05 - Math.abs(a - b), 0) / .05; v.champ[i] = Math.min(a, b) - h * h * .0125;
  }
  const s = v.surface(); m.tri = s.tri;
  s.pos.forEach((p, i) => {
    const [x, y, z] = p, [yy, zz] = tourne(y, z, -GUEULE.ouverte), an = Math.atan2(GUEULE.y - y, z - GUEULE.z) + Math.atan(GUEULE.pente), r = Math.hypot(y - GUEULE.y, z - GUEULE.z);
    const w = lisse(GUEULE.ouverte * .5 - .12, GUEULE.ouverte * .5 + .12, an) * lisse(-.06, .16, zz - GUEULE.z) * lisse(0, .14, r), dedans = z > 1 ? lisse(-.018, -.045, w > .5 ? corps(x, yy, zz) : corps(x, y, z)) : 0;
    m.pos.push(...p); m.nor.push(...s.nor[i]); m.mat.push(w, 0, dedans, melange(1, melange(.12, .85, lisse(1.35, 2, z)), dedans));
  });
  const sommet = (p, w, dent, lum = 1) => { m.pos.push(...p); m.nor.push(0, 0, 0); m.mat.push(w, dent, 0, lum); return m.pos.length / 3 - 1; };
  const debut = m.pos.length / 3, debutT = m.tri.length;
  // Nageoires : une aile dont le profil suit l'avant A(s) et l'arrière B(s), de la base à la pointe.
  const aile = (A, B, ep, cote, NS = 14, NC = 9) => {
    const g = []; for (let i = 0; i <= NS; i++) { const s = i / NS, a = A(s), b = B(s), l = []; for (let j = 0; j < NC * 2; j++) { const q = j / NC - 1, c = q * q, e = ep * (1 - .8 * s) * 2.6 * Math.sqrt(c) * (1 - c) * Math.sign(q) * Math.sqrt(1 - s ** 6); l.push(sommet(V.mad(V.lerp(a, b, c), cote, e), 0, 0)); } g.push(l); }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NC * 2; j++) { const k = (j + 1) % (NC * 2); m.tri.push(g[i][j], g[i][k], g[i + 1][k], g[i][j], g[i + 1][k], g[i + 1][j]); }
  };
  const X = [1, 0, 0], bosse = s => Math.sin(Math.PI * s);
  aile(s => [0, .4 + .82 * s, .6 - .72 * s ** 1.25 - .2 * s ** 5], s => [0, .4 + .8 * s, -.36 + .1 * bosse(s) - .02 * s], .062, X); // grande dorsale
  aile(s => [0, .2 + .2 * s, -1.2 - .16 * s], s => [0, .2 + .19 * s, -1.38 - .06 * s], .02, X, 6, 5);
  aile(s => [0, -.18 - .2 * s, -1.32 - .16 * s], s => [0, -.18 - .19 * s, -1.5 - .06 * s], .02, X, 6, 5);
  aile(s => [0, 1.14 * s, -1.9 - .8 * s ** .8], s => [0, 1.12 * s, -2.4 - .52 * s ** 1.5 - .02 * bosse(s)], .05, X); // queue
  aile(s => [0, -.9 * s, -1.9 - .58 * s ** .8], s => [0, -.88 * s, -2.4 - .26 * s ** 1.5 - .02 * bosse(s)], .05, X);
  for (const c of [1, -1]) {
    aile(s => [c * (.4 + .98 * s), -.2 - .42 * s ** 1.1, .98 - .72 * s ** 1.35], s => [c * (.4 + .98 * s), -.2 - .42 * s ** 1.1, .44 - .3 * s + .1 * bosse(s)], .05, V.norm([c * .4, 1, 0]));
    aile(s => [c * (.2 + .24 * s), -.36 - .12 * s, -.62 - .2 * s], s => [c * (.2 + .24 * s), -.36 - .12 * s, -.9 - .1 * s], .02, V.norm([c * .4, 1, 0]), 6, 5);
  }
  // Dents : deux rangées en haut, deux en bas, plantées juste à l'intérieur de la lèvre.
  const bord = (y, z) => { let a = 0, b = .6; for (let k = 0; k < 14; k++) { const q = (a + b) / 2; if (corps(q, y, z) < 0) a = q; else b = q; } return a; };
  for (const bas of [0, 1]) for (const rang of [0, 1]) for (let i = 0, n = 25 - bas * 2; i < n; i++) {
    const a = ((i + rang * .5) / (n - 1) - .5) * 2.75, z = 1.46 + (bas ? .55 : .64) * Math.cos(a) - rang * .045, y = plan(z), lim = bord(y, z) - .04 - rang * .035, x = borne((bas ? .36 : .4) * Math.sin(a), -lim, lim), c = Math.cos(a);
    const t = [Math.cos(a), 0, -Math.sin(a) * 1.3], l = V.norm(t), n0 = [l[2], 0, -l[0]], h = (.045 + .045 * Math.max(0, c)) * (rang ? .7 : 1) * (bas ? .85 : 1), e = .023 + .012 * Math.max(0, c), sens = bas ? 1 : -1;
    const P = (k, q, r) => { let p = V.mad(V.mad([x, y - sens * .022 + sens * r, z], l, k), n0, q); if (bas) { const [yy, zz] = tourne(p[1], p[2], GUEULE.ouverte); p = [p[0], yy, zz]; } return p; };
    const F = [P(-e, 0, 0), P(0, .009, 0), P(e, 0, 0), P(0, -.009, 0), P(0, -.012 * (rang + 1), h + .022)], tris = [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]];
    for (const f of tris) m.tri.push(...f.map(k => sommet(F[k], bas, 1, k === 4 ? 1 : .55)));
  }
  // normales des nageoires et des dents, déduites des triangles
  const lis = i => m.pos.slice(i * 3, i * 3 + 3);
  for (let i = debutT; i < m.tri.length; i += 3) { const t = m.tri.slice(i, i + 3), [a, b, c] = t.map(lis), n = V.cross(V.sub(b, a), V.sub(c, a)); for (const k of t) for (let j = 0; j < 3; j++) m.nor[k * 3 + j] += n[j]; }
  for (let i = debut; i < m.pos.length / 3; i++) { const n = V.norm(m.nor.slice(i * 3, i * 3 + 3)); for (let j = 0; j < 3; j++) m.nor[i * 3 + j] = n[j]; }
  return m;
}

// --- Chasse ---
// loin → approche → rode (aileron sorti, devant et sur le côté) → plonge (c'est le signal) → bond vers l'endroit où serait
// le surfeur s'il continuait tout droit → esquive ou morsure. Virer, sauter ou lancer le turbo suffit donc à l'éviter.
const PENALITE = 10, ALLONGE = 1.95; // secondes perdues ; distance entre le centre du requin et sa gueule
const nouveauRequin = () => ({ etat: 'loin', t: 0, attente: PARAM.has('requin') ? 4 : 20 + 6 * Math.random(), n: 0, cote: 1, rel: [0, 0], cap: 0, dir: Math.PI, prof: -2.5, nage: 0, gueule: .04, pli: 0, tang: 0, p: null, vue: null, coeur: 0, sol: 0, danger: 0, trace: [] });

function changeRequin(r, etat) { r.etat = etat; r.t = 0; }
function majRequin(dt) {
  const s = S, r = s.requin; if (!r) return; const joue = etat.mode === 'jeu' && !etat.libre;
  if (!joue && r.etat !== 'bond' && r.etat !== 'part') { r.vue = null; r.danger = 0; return; }
  r.t += dt; r.sol = s.sol && s.chute <= 0 ? r.sol + dt : 0; const vh = Math.hypot(s.v[0], s.v[2]);
  if (vh > 2 && !s.croque) r.dir += angle(Math.atan2(s.v[0], s.v[2]) - r.dir) * versT(2, dt);
  const T = Math.max(.54, .66 - .02 * r.n), portrait = R.canvas.clientWidth < R.canvas.clientHeight;
  const poste = portrait ? [r.cote * 3.2, borne(vh * T + 5, 9, 27)] : [r.cote * 5.6, borne(vh * T + 1.5, 6, 24)]; // à côté de l'endroit du bond ; devant en portrait, où l'écran est étroit
  const eau = (x, z) => hauteur(x, z, etat.t, 6), av = [Math.sin(r.dir), 0, Math.cos(r.dir)], co = [av[2], 0, -av[0]];
  const suit = prof => { // nage à une position donnée par rapport au surfeur
    const avant = r.p, q = V.mad(V.mad(s.p, co, r.rel[0]), av, r.rel[1]); r.prof = melange(r.prof, prof, versT(5, dt)); q[1] = eau(q[0], q[2]) + r.prof;
    if (avant) { const dx = q[0] - avant[0], dz = q[2] - avant[2]; if (Math.hypot(dx, dz) > .5 * dt) r.cap += angle(Math.atan2(dx, dz) - r.cap) * versT(6, dt); }
    const f = [Math.sin(r.cap), 0, Math.cos(r.cap)]; r.tang = melange(r.tang, Math.atan2(eau(q[0] + f[0] * 1.6, q[2] + f[2] * 1.6) - eau(q[0] - f[0] * 1.6, q[2] - f[2] * 1.6), 3.2), versT(9, dt)); r.p = q;
  };
  r.gueule = melange(r.gueule, .04, versT(9, dt)); r.pli = melange(r.pli, 0, versT(4, dt)); let menace = 0;
  if (r.etat === 'loin') {
    r.vue = null; r.danger = melange(r.danger, 0, versT(3, dt)); if (s.chute <= 0) r.attente -= dt;
    if (r.attente > 0 || (etat.temps < 9)) return;
    r.n++; r.cote = Math.random() < .5 ? 1 : -1; r.depart = [r.cote * 34, 46]; r.rel = [...r.depart]; r.duree = 4.2; r.p = null; r.prof = -1.6; r.cap = r.dir = Math.atan2(s.v[0], s.v[2]); r.rejoue = r.n > 2 && Math.random() < .6; changeRequin(r, 'approche'); Son.alerte();
  }
  if (r.etat === 'approche') { const u = lisse(0, r.duree, r.t); r.rel = [melange(r.depart[0], poste[0], u), melange(r.depart[1], poste[1], u)]; suit(-.4); menace = .2 + .3 * u; if (r.t > r.duree) changeRequin(r, 'rode'); }
  else if (r.etat === 'rode') {
    const k = versT(2.6, dt); r.rel = [melange(r.rel[0], poste[0] + .5 * Math.sin(etat.t * 1.7), k), melange(r.rel[1], poste[1], k)]; suit(-.36); menace = .55;
    // le signal part au plus tôt juste avant la réception d'un saut, pour que le bond trouve toujours le surfeur sur l'eau
    r.preavis = Math.max(.55, .8 - .05 * r.n); const vol = s.sol ? 0 : s.air ? s.air.prevu - s.air.t : 9;
    if (r.t > 1.2 && s.chute <= 0 && vol < r.preavis - .15 && Math.abs(r.rel[1] - poste[1]) < 4 && (r.t > 14 || !crete(s, vol + .1, Math.max(r.preavis, vol + .34) + T))) { changeRequin(r, 'plonge'); gerbe([r.p[0], eau(r.p[0], r.p[2]), r.p[2]], s.v, 26, .6); Son.attaque(); vibre([40, 40, 40]); }
  } else if (r.etat === 'plonge') {
    const k = versT(5, dt), u = lisse(0, r.preavis, r.t); r.rel = [melange(r.rel[0], poste[0] * (1 + .25 * u), k), melange(r.rel[1], poste[1], k)]; suit(-2.1); r.cap = melange(r.cap, r.cap + angle(r.dir - r.cote * 1.5 - r.cap), versT(5, dt)); menace = .9;
    if (s.chute > 0) changeRequin(r, 'rode'); else if (r.t > r.preavis && r.sol > .34) bondit(r, T); // toujours un tiers de seconde sur l'eau pour réagir
     else if (r.t > r.preavis + 1) changeRequin(r, 'rode');
  } else if (r.etat === 'bond') {
    const b = r.bond, vy = b.vy - b.g * r.t; r.p = [b.p0[0] + b.h[0] * r.t, b.p0[1] + b.vy * r.t - b.g * r.t * r.t / 2, b.p0[2] + b.h[1] * r.t];
    if (s.saute && !b.fini) b.aide = b.saut = true; if (s.turboActif && !b.fini) b.aide = b.court = true; // un vrai saut ou un coup de turbo est récompensé
    b.baisse = melange(b.baisse, b.saut ? 1.8 : 0, versT(7, dt)); r.p[1] -= b.baisse; b.ecart = melange(b.ecart, b.court ? 1.6 : 0, versT(7, dt)); r.p[0] += b.cote[0] * b.ecart; r.p[2] += b.cote[2] * b.ecart; // saut : il passe sous la planche, même si la vague monte avec le surfeur ; turbo : il retombe trop court, sur le côté
    r.cap += angle(b.cap - r.cap) * versT(16, dt); r.tang = melange(r.tang, borne(Math.atan2(vy, b.vit) * .85, -1, .9), versT(18, dt)); r.gueule = r.t < T + .03 && !b.mordu ? .82 * lisse(0, T * .5, r.t) : melange(r.gueule, .02, versT(40, dt)); r.pli = .5 * r.cote * Math.sin(r.t * 5); menace = b.fini ? .2 : 1;
    const f = [Math.sin(r.cap) * Math.cos(r.tang), Math.sin(r.tang), Math.cos(r.cap) * Math.cos(r.tang)], gueule = V.mad(r.p, f, ALLONGE), e = eau(r.p[0], r.p[2]);
    if (!b.sorti && r.p[1] > e - .5) { b.sorti = true; gerbe([r.p[0], e, r.p[2]], V.mul(s.v, .6), 130, 1.5); Son.plouf(12); }
    if (joue && !b.fini && s.chute <= 0) {
      const d = V.len(V.sub(gueule, V.mad(s.p, s.haut, .8))); if (r.t > T - .16) b.min = Math.min(b.min, d);
      if (b.min < (b.aide ? .7 : 1.4)) mord(r); else if (r.t > T + .14) esquive(r);
    } else b.fini ||= !b.mordu;
    if (b.mordu) { // le surfeur est emporté, couché en travers de la gueule
      s.cap = r.cap; s.haut = V.norm([f[2] * r.cote, .25, -f[0] * r.cote]); s.p = V.add(V.mad(gueule, s.haut, -.75), [0, -.42, 0]); s.v = [b.h[0] * .5, 0, b.h[1] * .5]; s.croque += dt;
      if (s.croque > 1.45) { const h = hauteur(s.p[0], s.p[2], etat.t); s.croque = 0; s.haut = [0, 1, 0]; s.cap = r.dir; s.p[1] = h - .4; s.v = [av[0] * 8, 5, av[2] * 8]; s.chute = 1.2; s.dSalto = 0; gerbe([s.p[0], h, s.p[2]], [0, 0, 0], 60, 1); changeRequin(r, 'part'); }
    }
    if (vy < 0 && r.p[1] < e - .3 && !b.replonge) { b.replonge = true; gerbe([r.p[0], e, r.p[2]], [b.h[0], 0, b.h[1]], 170, 1.7); Son.plouf(16); s.tremble = Math.max(s.tremble, .6); }
    if (!b.mordu && b.replonge && r.p[1] < e - 2.2) { if (!b.fini && joue) esquive(r); // il repasse sous l'eau, et revient parfois de l'autre côté
      const d = V.sub(r.p, s.p); r.depart = [V.dot(d, co), V.dot(d, av)]; r.cote = -r.cote; r.prof = -2.4;
      if (r.rejoue && joue && etat.temps > 8) { r.rejoue = false; r.duree = 2.6; r.rel = [...r.depart]; changeRequin(r, 'approche'); Son.alerte(); } else changeRequin(r, 'part');
    }
  } else if (r.etat === 'part') { r.prof -= dt * .8; r.p[1] = eau(r.p[0], r.p[2]) + Math.min(-1.4, r.prof); if (r.t > 1.5) { changeRequin(r, 'loin'); r.attente = Math.max(9, 17 - r.n) + 7 * Math.random(); } }

  r.danger = melange(r.danger, menace, versT(6, dt)); r.nage += dt * (r.etat === 'rode' || r.etat === 'approche' ? 8 : 15);
  if (menace > .1 && r.etat !== 'bond' && (r.coeur -= dt) < 0) { Son.coeur(.5 + menace * .5); r.coeur = melange(1.05, .36, menace); }
  // aileron : filet d'embruns et sillage
  const e = eau(r.p[0], r.p[2]), sort = r.p[1] > e - .95 && (r.etat === 'rode' || r.etat === 'approche');
  if (sort) { const f = [Math.sin(r.cap), 0, Math.cos(r.cap)]; if (Math.random() < dt * 26) goutte(V.add([r.p[0], e + .1, r.p[2]], V.mul(f, alea(.4))), [s.v[0] * .55 + alea(.5), .5 + .7 * Math.random(), s.v[2] * .55 + alea(.5)], .22 + .16 * Math.random(), .8, .34, 0);
    for (let i = 0; i < 3; i++) if (Math.random() < dt * 60) goutte(V.add([r.p[0], e + .05, r.p[2]], V.mul(f, .35)), [s.v[0] * .5 + alea(1.6), 1.2 + 2 * Math.random(), s.v[2] * .5 + alea(1.6)], .014 + .018 * Math.random(), .9, .85, 1); }
  const X = V.norm([Math.cos(r.cap), 0, -Math.sin(r.cap)]), Z = [Math.sin(r.cap) * Math.cos(r.tang), Math.sin(r.tang), Math.cos(r.cap) * Math.cos(r.tang)];
  r.vue = { M: M.axes(X, V.cross(Z, X), Z, r.p), gueule: r.gueule, nage: r.nage, pli: r.pli, ombre: r.etat === 'bond', eau: [r.p[0], r.p[2], r.cap, lisse(-3.6, -.8, r.p[1] - e) * lisse(2.6, .4, r.p[1] - e)] };
  r.sillage = sort ? { p: [r.p[0], e, r.p[2]], c: X } : null;
}
// Vrai si le surfeur va passer une crête, donc s'envoler tout seul, dans les secondes qui viennent : le requin attend.
function crete(s, debut, fin) { for (let t = debut; t <= fin; t += .1) if (Math.abs(angle(phaseHoule(s.p[0] + s.v[0] * t, s.p[2] + s.v[2] * t, etat.t + t))) < .3) return true; return false; }
// Le saut est calculé pour que la gueule soit sur le surfeur dans T secondes, s'il garde sa vitesse. Le virage en cours est
// un peu anticipé : une petite courbe ne suffit pas, il faut virer franchement.
function bondit(r, T) {
  const s = S, tour = s.sol ? s.vire * 1.7 * T * .5 * .4 : 0, c = Math.cos(tour), q = Math.sin(tour), x = s.p[0] + (s.v[0] * c + s.v[2] * q) * T, z = s.p[2] + (s.v[2] * c - s.v[0] * q) * T, h = hauteur(x, z, etat.t + T), y = (s.sol ? h : borne(s.p[1] + s.v[1] * T - G * T * T / 2, h, h + 2)) + .8, p0 = [...r.p], g = 15;
  const cap = Math.atan2(x - p0[0], z - p0[2]), bx = x - Math.sin(cap) * ALLONGE, bz = z - Math.cos(cap) * ALLONGE, hx = (bx - p0[0]) / T, hz = (bz - p0[2]) / T, vit = Math.max(4, Math.hypot(hx, hz));
  let vy = (y - p0[1]) / T + g * T / 2; for (let i = 0; i < 3; i++) vy = (y - Math.sin(borne(Math.atan2(vy - g * T, vit) * .85, -1, .9)) * ALLONGE - p0[1]) / T + g * T / 2;
  r.bond = { p0, h: [hx, hz], vy, g, vit, cap, T, min: 99, baisse: 0, ecart: 0, cote: [Math.cos(r.dir) * r.cote, 0, -Math.sin(r.dir) * r.cote], mordu: false, fini: false, sorti: false, replonge: false }; s.stats.requins++; changeRequin(r, 'bond');
}
function esquive(r) {
  const s = S, ras = r.bond.min < 2.3; r.bond.fini = true; const pts = (ras ? 800 : 400) * s.combo; etat.score += pts; s.stats.esquives++; s.turbo = Math.min(100, s.turbo + 25); s.combo = Math.min(8, s.combo + 1); s.comboT = 8; s.stats.combo = Math.max(s.stats.combo, s.combo);
  annonce(ras ? 'De justesse !' : 'Requin esquivé', `+${nb(pts)}`); Son.notes([0, 5, 9, 12], .06); vibre(25);
}
function mord(r) {
  const s = S; r.bond.mordu = r.bond.fini = true; s.croque = .001; s.chute = 2.3; s.sol = false; s.air = null; s.charge = 0; s.turboActif = false; s.tremble = 1; s.choc = .3; s.combo = 1; s.comboT = 0; if (!etat.libre) etat.temps = Math.max(0, etat.temps - PENALITE);
  gerbe(s.p, s.v, 90, 1.2); Son.croc(); vibre([120, 40, 200]); annonce('Croqué !', `−${PENALITE} secondes, combo perdu`, true);
}
// Le temps ralentit pendant le bond : on voit la gueule arriver et on a le temps de réagir.
let tempo = 1;
function ralenti(dt) { const b = S.requin?.etat === 'bond' && !S.requin.bond.fini; tempo = melange(tempo, b ? .5 : 1, versT(b ? 16 : 7, dt)); return dt * tempo; }

// --- Alerte : bandeau, repère au-dessus de l'aileron et bords de l'écran qui rougissent ---
function alerteRequin() {
  const r = S.requin, actif = r?.vue && etat.mode === 'jeu' && S.chute <= 0, e = r?.etat, bond = e === 'bond' && !r.bond.fini, fort = e === 'plonge' || bond, vu = actif && (fort || e === 'approche' || e === 'rode'), d = $('danger');
  document.body.dataset.requin = vu ? fort ? 'esquive' : 'approche' : ''; d.style.opacity = r && etat.mode === 'jeu' ? (r.danger * (fort ? 1 : .75 + .25 * Math.sin(etat.t * 7))).toFixed(2) : 0;
  const m = $('repere'); m.hidden = !vu || bond || !R.VP; if (!vu) return;
  const metres = Math.round(Math.hypot(...r.rel)); ecrit('alerteT', fort ? 'Esquive !' : `Requin à ${r.cote > 0 ? 'gauche' : 'droite'}`); ecrit('alerteD', fort ? 'Vire, saute ou turbo' : `${metres} m`);
  if (m.hidden) return; const q = [r.p[0], r.p[1] + 1.5, r.p[2]], [x, y, w] = [0, 1, 3].map(i => R.VP[i] * q[0] + R.VP[4 + i] * q[1] + R.VP[8 + i] * q[2] + R.VP[12 + i]), L = innerWidth, H = innerHeight, k = w > .1 ? 1 / w : 0;
  const px = k ? borne((x * k * .5 + .5) * L, 26, L - 26) : r.cote > 0 ? 26 : L - 26, py = k ? borne((.5 - y * k * .5) * H, H * .26, H * .7) : H * .45; m.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; m.classList.toggle('vif', fort);
}
