// Règles, physique, caméra, embruns et interface.
const $ = id => document.getElementById(id);
const PARAM = new URLSearchParams(location.search);
const DUREE = 120, G = 9.81;
const etat = { mode: 'menu', t: 40, pause: false, temps: DUREE, score: 0, libre: false };
let R, S, cam, embruns = [], trace = [];
const touches = new Set(), presse = new Set(), tactile = { x: 0, y: 0 };
const TACTILE = matchMedia('(pointer:coarse)').matches; // téléphone ou tablette
const vibre = m => { if (TACTILE && etat.mode === 'jeu') try { navigator.vibrate?.(m); } catch { /* refusé par la page */ } };

function nouveauSurfeur() {
  const p = [0, 0, 0]; p[1] = hauteur(0, 0, etat.t);
  return {
    p, v: [0, 0, -12], cap: Math.PI, sol: true, vire: 0, charge: 0, turbo: 50, turboActif: false, haut: [0, 1, 0], roulis: 0,
    air: null, pivot: 0, chute: 0, combo: 1, comboT: 0, pose: copie(POSES.glisse), os: [], carre: 0, tremble: 0, choc: 0, mouille: .4, rattrape: 0,
    requin: nouveauRequin(), croque: 0,
    stats: { hauteur: 0, vitesse: 0, combo: 1, figures: 0, meilleure: ['—', 0], requins: 0, esquives: 0 },
  };
}

// --- Commandes : clavier (positions physiques, donc ZQSD et WASD), manette, tactile ---
const a = (...c) => c.some(k => touches.has(k));
function commandes() {
  const c = { x: (a('ArrowLeft', 'KeyA') ? 1 : 0) - (a('ArrowRight', 'KeyD') ? 1 : 0), y: (a('ArrowUp', 'KeyW') ? 1 : 0) - (a('ArrowDown', 'KeyS') ? 1 : 0), saut: a('Space'), grab: a('KeyE'), superman: a('KeyF'), turbo: a('ShiftLeft', 'ShiftRight') };
  let g = null; try { g = [...(navigator.getGamepads?.() || [])].find(Boolean); } catch { /* manettes refusées par la page */ }
  if (g) {
    const z = v => Math.abs(v) > .18 ? v : 0, b = i => !!g.buttons[i]?.pressed;
    c.x -= z(g.axes[0] || 0); c.y -= z(g.axes[1] || 0); c.saut ||= b(0); c.grab ||= b(2); c.superman ||= b(3); c.turbo ||= b(7) || b(1);
    if (b(9) && !S?.manetteStart) { if (etat.mode === 'jeu') pause(); else lance(false); } if (S) S.manetteStart = b(9);
  }
  if (TACTILE) {
    let { x, y } = tactile; c.doigt = true;
    if (S && !S.sol) { // en l'air, le geste le plus franc l'emporte : on ne lance pas un salto en voulant vriller
      if (Math.abs(x) > Math.abs(y) * 1.5) y = 0; else if (Math.abs(y) > Math.abs(x) * 1.5) x = 0; if (Math.abs(y) > .4) c.y += y;
    } else if (!c.y) c.y = y < -.55 ? -1 : 1; // sur l'eau, le surfeur avance seul ; tirer vers le bas freine
    c.x -= Math.sign(x) * Math.max(0, (Math.abs(x) - .12) / .88) ** 1.25;
  }
  c.x = borne(c.x, -1, 1); c.y = borne(c.y, -1, 1); return c;
}
// Pilote automatique du menu : il surfe et enchaîne quelques figures.
function pilote() {
  const vise = Math.PI + .55 * Math.sin(etat.t * .33), e = angle(vise - S.cap), c = { x: borne(e * 1.6, -1, 1), y: 1, saut: false, grab: false, superman: false, turbo: false };
  if (S.sol) { const u = angle(phaseHoule(S.p[0], S.p[2], etat.t)); c.saut = u > .25 && u < 1.6; }
  else { const n = Math.floor(etat.t / 9) % 3, A = S.air; c.x = 0; c.y = 0; if (A.prevu > 1.5) { if (n === 0 && Math.abs(A.salto) < 4.9) c.y = -1; if (n === 1 && A.t < A.prevu * .62) c.superman = true; if (n === 2) { if (Math.abs(A.vrille) < 5.4) c.x = 1; c.grab = A.t < A.prevu * .6; } } }
  return c;
}

// --- Physique ---
function pas(dt, c) {
  const t = etat.t += dt, s = S; let { p, v } = s;
  if (s.croque) return; // dans la gueule du requin, qui décide de sa position
  s.vire += (c.x - s.vire) * versT(9, dt);
  if (s.chute > 0) {
    s.chute -= dt; const h = hauteur(p[0], p[2], t); v[0] *= 1 - 1.4 * dt; v[2] *= 1 - 1.4 * dt; v[1] -= G * dt;
    if (p[1] < h - .4) v[1] += ((h - .5 - p[1]) * 26 - v[1] * 4) * dt;
    s.p = p = V.mad(p, v, dt);
    if (s.chute <= 0) { p[1] = hauteur(p[0], p[2], t); s.v = [Math.sin(s.cap) * 9, 0, Math.cos(s.cap) * 9]; s.sol = true; s.air = null; s.haut = [0, 1, 0]; s.rattrape = 1; }
    return;
  }
  const h0 = hauteur(p[0], p[2], t), n = normaleEau(p[0], p[2], t), eau = [0, (hauteur(p[0], p[2], t + .02) - hauteur(p[0], p[2], t - .02)) / .04, 0];
  if (s.sol) {
    const vit = V.len(v); s.cap += s.vire * melange(1.5, 1.95, lisse(30, 8, vit)) * (c.y < -.3 ? 1.35 : 1) * dt;
    const av = [Math.sin(s.cap), 0, Math.cos(s.cap)], F = V.norm(V.mad(av, n, -V.dot(av, n))), C = V.cross(n, F);
    v[1] -= G * dt;
    let vf = V.dot(v, F); const vc = V.dot(v, C), adh = versT(c.y < -.3 ? 3.2 : 6.5, dt);
    s.carre = melange(s.carre, Math.abs(vc) + Math.abs(s.vire) * vit * .12, versT(10, dt));
    // en carve, une partie de l'énergie du dérapage repart vers l'avant (jamais plus que ce qui est perdu)
    v = V.mad(v, C, -vc * adh); if (vf > 0) v = V.mad(v, F, Math.sqrt(vf * vf + .8 * vc * vc * (1 - (1 - adh) ** 2)) - vf);
    const cible = c.y > .2 ? 17 : c.y < -.3 ? 6 : 12; if (vf < cible) v = V.mad(v, F, (c.y > .2 ? 9 : 6) * dt); else if (c.y < -.3) v = V.mad(v, F, -7 * dt);
    s.turboActif = c.turbo && s.turbo > 0; if (s.turboActif) { v = V.mad(v, F, 17 * dt); s.turbo = Math.max(0, s.turbo - 26 * dt); }
    v = V.mul(v, 1 - (.012 + .0078 * V.len(v) * .55) * dt);
    // contact : l'eau pousse la planche, une légère adhérence la garde sur la vague
    const rel = V.dot(V.sub(v, eau), n); let lache = false;
    if (rel < 0) v = V.mad(v, n, -rel); else { const g = Math.min(rel, 5 * dt); v = V.mad(v, n, -g); if (p[1] > h0 + .22) lache = true; }
    s.saute = false;
    if (c.saut) s.charge = Math.min(1, s.charge + dt / .55);
    else if (s.charge > 0) { const f = 3.4 + 4.6 * s.charge; v = V.add(v, [n[0] * f * .35, f, n[2] * f * .35]); s.charge = 0; lache = true; s.saute = true; Son.plouf(1); gerbe(p, v, 14, .5); vibre(15); }
    s.p = p = V.mad(p, v, dt); const h1 = hauteur(p[0], p[2], t + dt); if (!lache && p[1] < h1 + .1) p[1] = Math.max(h1, p[1] - 1.5 * dt); if (p[1] < h1) p[1] = h1;
    s.haut = V.norm(V.lerp(s.haut, V.norm(V.mad(n, C, s.vire * lisse(3, 16, vit) * .62)), versT(11, dt)));
    if (lache) { v[1] = Math.min(v[1], 17); s.sol = false; s.air = { t: 0, salto: 0, vs: 0, vrille: 0, vv: 0, grab: 0, superman: 0, sommet: p[1], y0: p[1], prevu: 1, cap0: s.cap, verrou: Math.abs(c.y) > .3 ? Math.sign(c.y) : 0 }; }
    s.turbo = Math.min(100, s.turbo + (s.carre > 3 ? 4 : 1.2) * dt);
  } else {
    const A = s.air; A.t += dt;
    // au doigt, relâcher juste après avoir quitté la crête compte encore comme un saut
    if (c.doigt && s.charge > 0 && !c.saut) { if (A.t < .2 && !s.saute) { v = V.add(v, [0, 3.4 + 4.6 * s.charge, 0]); s.saute = true; Son.plouf(1); vibre(15); } s.charge = 0; }
    v[1] -= G * dt; v = V.mul(v, 1 - .02 * dt); s.p = p = V.mad(p, v, dt); s.carre *= 1 - 5 * dt;
    if (A.t % .1 < dt) { let q = 0, d = 0; for (; d < 5; d += .1) { if (p[1] + v[1] * d - G * d * d / 2 < hauteur(p[0] + v[0] * d, p[2] + v[2] * d, t + d)) break; } A.prevu = A.t + d; }
    const reste = A.prevu - A.t;
    // saltos : en relâchant, la planche revient d'elle-même à plat
    // la touche tenue avant le décollage ne compte pas : il faut rappuyer pour lancer un salto
    if (A.verrou && c.y * A.verrou < .3) A.verrou = 0;
    if (Math.abs(c.y) > .3 && !A.verrou) A.vs = melange(A.vs, c.y * 6.1, versT(7, dt));
    else { const but = Math.round(A.salto / (2 * Math.PI)) * 2 * Math.PI, e = but - A.salto; if (Math.abs(e) < 1.9) A.vs += (e * 42 - A.vs * 11) * dt; else A.vs = melange(A.vs, Math.sign(A.vs || 1) * 4.6, versT(3, dt)); }
    A.salto += A.vs * dt;
    A.vv = melange(A.vv, c.x * 6.6, versT(Math.abs(c.x) > .2 ? 7 : 5, dt)); A.vrille += A.vv * dt; s.cap = A.cap0 + A.vrille;
    A.enGrab = c.grab && !c.superman; A.enSuper = c.superman; if (A.enGrab) A.grab += dt; if (A.enSuper) A.superman += dt;
    A.sommet = Math.max(A.sommet, p[1]); A.creux = Math.min(A.creux ?? h0, h0);
    s.haut = V.norm(V.lerp(s.haut, V.norm(V.lerp([0, 1, 0], n, lisse(.8, .15, reste))), versT(6, dt)));
    if (p[1] <= h0) { p[1] = h0; atterrit(v, n, eau); v = s.v; }
  }
  s.v = v; s.stats.vitesse = Math.max(s.stats.vitesse, V.len(v));
}

function atterrit(v, n, eau) {
  const s = S, A = s.air, choc = Math.max(0, -V.dot(V.sub(v, eau), n)), e = Math.abs(angle(A.salto));
  s.air = null; Son.plouf(choc); gerbe(s.p, v, 50 + Math.min(choc, 16) * 16, Math.min(1.7, .8 + choc * .06)); s.mouille = 1;
  if (A.t > .35 && (e > 1.05 || s.pose.b[1] > .75)) { s.v = V.mul(v, .5); s.v[1] = 3; s.sol = false; s.chute = 2.3; s.dSalto = A.salto; s.tremble = 1; s.choc = .5; s.combo = 1; s.comboT = 0; vibre([60, 40, 110]); if (etat.mode === 'jeu') annonce('Chute !', 'Combo perdu', true); return; }
  vibre(Math.min(45, 8 + choc * 3)); s.sol = true; s.v = V.mad(v, n, choc); s.tremble = Math.min(1, choc * .06); s.tasse = Math.min(1, choc * .1);
  // réception à l'envers : la planche pivote pour repartir dans le bon sens
  const dir = Math.atan2(s.v[0], s.v[2]), d = angle(s.cap - dir); s.pivot = 0;
  if (Math.abs(d) > Math.PI / 2) { s.cap = angle(s.cap + Math.PI); s.pivot = Math.PI; } 
  figure(A, e);
}

function figure(A, e) {
  const s = S, tours = Math.round(Math.abs(A.salto) / (2 * Math.PI)), demi = Math.round(Math.abs(A.vrille) / Math.PI), H = A.sommet - (A.creux ?? A.y0), noms = []; let pts = 0;
  if (tours) { noms.push((tours > 1 ? ['', '', 'Double ', 'Triple '][Math.min(3, tours)] : '') + (A.salto > 0 ? 'frontflip' : 'backflip')); pts += 600 * tours * (1 + .4 * (tours - 1)); }
  if (demi) { noms.push(`${demi * 180}`); pts += 180 * demi * (1 + .12 * demi); }
  if (A.superman > .35) { noms.push('superman'); pts += 350 + 350 * A.superman; }
  if (A.grab > .3) { noms.push('indy'); pts += 180 + 260 * A.grab; }
  if (A.t > .9) pts += 60 * A.t * A.t + 15 * H;
  if (!noms.length) { // un simple saut rapporte peu et ne fait pas monter le combo
    s.stats.hauteur = Math.max(s.stats.hauteur, H); if (A.t < 1.2) return; pts = Math.round(pts * .3 / 10) * 10;
    if (etat.mode === 'jeu') { etat.score += pts; annonce(A.t > 2.2 ? 'Énorme saut' : 'Saut', `+${pts}`); } return;
  }
  const net = e < .22 && (tours || demi || A.superman || A.grab) ; if (net) pts *= 1.25;
  pts = Math.round(pts * s.combo / 10) * 10; const nom = noms.join(' + ').replace(/^./, x => x.toUpperCase());
  s.stats.hauteur = Math.max(s.stats.hauteur, H); s.stats.figures++; if (pts > s.stats.meilleure[1]) s.stats.meilleure = [nom, pts];
  s.turbo = Math.min(100, s.turbo + 12 + pts / 70);
  if (etat.mode === 'jeu') { etat.score += pts; annonce(nom, `+${pts.toLocaleString('fr-FR')}${net ? ', réception parfaite' : ''}`); Son.notes(net ? [0, 4, 7, 12, 16] : [0, 4, 7], .07); }
  s.combo = Math.min(8, s.combo + 1); s.comboT = 8; s.stats.combo = Math.max(s.stats.combo, s.combo);
}

// --- Embruns et sillage ---
const alea = (a = 1) => (Math.random() * 2 - 1) * a;
function goutte(p, v, taille, vie, alpha, type) { if (embruns.length < R.maxE - 10) embruns.push({ p, v, taille, vie, age: 0, alpha, type, rot: Math.random() * 6.28 }); }
function gerbe(p, v, n, force) {
  for (let i = 0; i < n; i++) { const an = Math.random() * 6.28, r = Math.random(); goutte(V.add(p, [alea(.5), .1, alea(.5)]), [v[0] * .45 + Math.cos(an) * 5 * r * force, (2 + 6.5 * Math.random()) * force, v[2] * .45 + Math.sin(an) * 5 * r * force], .012 + .02 * Math.random(), 1.6, .9, 1);
    if (i % 5 === 0) goutte(V.add(p, [alea(1.4), .1, alea(1.4)]), [v[0] * .4 + alea(2.5) * force, (1.2 + 3 * Math.random()) * force, v[2] * .4 + alea(2.5) * force], .35 + .5 * Math.random() * Math.min(force, 1.6), 1.2, .26, 0); }
}
function majEmbruns(dt) {
  const s = S, vit = V.len(s.v), av = [Math.sin(s.cap), 0, Math.cos(s.cap)], co = [av[2], 0, -av[0]];
  if (s.sol && s.chute <= 0) {
    const cote = Math.sign(s.vire) || 1, q = borne((vit - 6) / 16, 0, 1.3), car = borne(s.carre / 5, 0, 1.6);
    let n = (50 * q + 190 * car * q) * dt; n = Math.floor(n) + (Math.random() < n % 1);
    for (let i = 0; i < n; i++) {
      const l = alea(.7) - .25, b = V.mad(V.mad(s.p, av, l), co, cote * .2); b[1] += .05;
      goutte(b, V.add(V.add(V.mul(s.v, .45), V.mul(co, -cote * (1 + 5 * car) * Math.random())), [alea(.8), 1 + (1.4 + 4.2 * car) * Math.random(), alea(.8)]), .008 + .016 * Math.random(), 1.1, .85, 1);
      if (Math.random() < .3) goutte(V.mad(b, av, -.5), V.add(V.add(V.mul(s.v, .3), V.mul(co, -cote * 2.6 * car * Math.random())), [alea(.4), .6 + 2 * car * Math.random(), alea(.4)]), .25 + .5 * car, .9, .3 + .2 * car, 0);
    }
    const der = trace[trace.length - 1]; if (!der || der.fin || Math.hypot(der.p[0] - s.p[0], der.p[2] - s.p[2]) > .35) trace.push({ p: [...s.p], c: co, l: .22 + .1 * car, f: .55 + .4 * Math.min(1, car), age: 0 });
  } else if (trace.length && !trace[trace.length - 1].fin) trace[trace.length - 1].fin = true;
  // vent qui arrache des embruns au sommet des grosses vagues
  for (let i = 0; i < 150; i++) {
    const d = 12 + 190 * Math.random() ** 1.4, an = Math.atan2(cam.cible[0] - cam.oeil[0], cam.cible[2] - cam.oeil[2]) + alea(.9), x = cam.oeil[0] + Math.sin(an) * d, z = cam.oeil[2] + Math.cos(an) * d, u = angle(phaseHoule(x, z, etat.t));
    if (Math.abs(u) < .13 && Math.random() < dt * 60 * lisse(.68, .92, ampleur(x, z, etat.t))) goutte([x, hauteur(x, z, etat.t) + .3, z], [alea(1.2), 1.5 + 1.8 * Math.random(), 6 + 5 * Math.random()], (1 + 2 * Math.random()) * (1 + d / 80), 2.2, .045 + .05 * Math.random(), 0);
  }
  const D = R.dE; let k = 0, j = 0;
  for (const e of embruns) {
    e.age += dt; if (e.age > e.vie) continue; const f = e.type ? .35 : 1.3; e.v[1] -= (e.type ? G : 2.1) * dt; for (let i = 0; i < 3; i++) { e.v[i] *= 1 - f * dt; e.p[i] += e.v[i] * dt; }
    if (e.type && e.v[1] < 0 && e.p[1] < hauteur(e.p[0], e.p[2], etat.t, 2) - .8) continue;
    embruns[j++] = e; const x = e.age / e.vie, o = k++ * 10; D.set([...e.p, e.type ? e.taille : e.taille * (.6 + 1.5 * Math.sqrt(x)), ...e.v, e.alpha * (e.type ? 1 - x * x : Math.min(1, x * 7) * (1 - x) ** 1.4), e.rot + e.age * .3 * (e.rot > 3 ? 1 : -1), e.type], o);
  }
  const rs = s.requin?.sillage, tr = s.requin?.trace; // sillage de l'aileron
  if (rs) { const d = tr[tr.length - 1]; if (!d || Math.hypot(d.p[0] - rs.p[0], d.p[2] - rs.p[2]) > .7) tr.push({ ...rs, l: .3, f: 1, age: 0 }); if (d && Math.hypot(d.p[0] - rs.p[0], d.p[2] - rs.p[2]) > 4) d.fin = true; } else if (tr?.length) tr[tr.length - 1].fin = true;
  embruns.length = j; let m = 0; const T = R.dS; for (const q of trace) q.age += dt; trace = trace.filter(q => q.age < 7);
  if (tr) { for (const q of tr) q.age += dt; while (tr[0]?.age > 4) tr.shift(); }
  for (const L of [trace, tr || []]) for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i]; if (a.fin) continue; const pt = (q, c) => { const l = q.l + q.age * .2; T.set([q.p[0] + q.c[0] * l * c, q.p[2] + q.c[2] * l * c, c, q.f * (1 - q.age / 7) ** 1.2], m++ * 4); }; if (m > 5900) break; pt(a, -1); pt(a, 1); pt(b, 1); pt(a, -1); pt(b, 1); pt(b, -1); }
  return [k, m];
}

// --- Pose et caméra ---
function majCorps(dt, c) {
  const s = S, vit = V.len(s.v), L = []; let vitesse = 7;
  if (s.chute > 0) { L.push(['chute', 1]); vitesse = 9; }
  else if (!s.sol) { const A = s.air, tourne = borne(Math.abs(A.vs) / 5, 0, 1); if (A.enSuper) L.push(['superman', 1]); else if (A.enGrab) L.push(['grab', 1]); else L.push(['salto', tourne], ['saut', 1 - tourne + .001]); vitesse = 8.5; }
  else { const q = lisse(12, 27, vit) * .7 + (c.y > .2 ? .25 : 0), g = Math.max(0, s.vire), d = Math.max(0, -s.vire), a = Math.max(s.charge, s.tasse || 0); s.tasse = Math.max(0, (s.tasse || 0) - 2.2 * dt); L.push(['accroupi', a * 1.6], ['virageG', g * (1 - a)], ['virageD', d * (1 - a)], ['vitesse', q * (1 - a * .8)], ['glisse', Math.max(.02, 1 - Math.max(q, g, d, a))]); if (a > .3) vitesse = 13; }
  approche(s.pose, melangePoses(L), versT(vitesse, dt)); s.pivot = melange(s.pivot, 0, versT(7, dt)); s.mouille = Math.max(.3, s.mouille - dt * .06);
  const cap = s.cap + s.pivot, av = [Math.sin(cap), 0, Math.cos(cap)]; let Y = s.haut, X = V.norm(V.cross(Y, av)), Z = V.cross(X, Y);
  // les petites vagues, absentes de la physique, soulèvent quand même la planche à l'écran
  const petit = s.air ? 0 : Math.max(...[-.6, 0, .6].map(q => hauteur(s.p[0] + Z[0] * q, s.p[2] + Z[2] * q, etat.t, 6) - hauteur(s.p[0] + Z[0] * q, s.p[2] + Z[2] * q, etat.t)));
  s.flotte = melange(s.flotte || 0, petit, versT(s.air ? 5 : 22, dt)); const p = V.add(V.mad(s.p, Y, .06), [0, s.flotte, 0]);
  let salto = s.air ? s.air.salto : 0; if (s.chute > 0 && !s.croque) salto = (s.dSalto || 0) + (2.3 - s.chute) * 3.2;
  const vib = s.sol ? Math.sin(etat.t * 23) * .012 * lisse(8, 26, vit) : 0, base = M.axes(X, Y, Z, V.mad(p, Y, vib));
  const piv = .62, rac = M.mul(base, autour(M.euler(0, salto, 0), [0, piv, 0], [0, piv, 0]));
  // clignement des yeux, et regard plissé par la vitesse
  s.oeil = (s.oeil ?? 2) - dt; if (s.oeil < -.16) s.oeil = 1.6 + Math.random() * 3.4; s.cligne = s.oeil < 0 ? Math.sin(-s.oeil / .16 * Math.PI) : 0; s.cligne = Math.max(s.cligne, .3 * lisse(12, 28, vit));
  // les bras traînent un peu derrière les accélérations du corps
  const acc = V.mul(V.sub(s.v, s.vAvant || s.v), 1 / dt), al = V.len(acc); s.vAvant = [...s.v]; s.acc = V.lerp(s.acc || [0, 0, 0], al > 45 ? V.mul(acc, 45 / al) : acc, versT(9, dt));
  const elan = [0, 4, 8].map(i => -.0042 * (rac[i] * s.acc[0] + rac[i + 1] * s.acc[1] + rac[i + 2] * s.acc[2])), el = V.len(elan), em = el > .1 ? V.mul(elan, .1 / el) : elan;
  s.os = calculeOs(s.pose, rac, etat.t, s.chute <= 0 && Math.abs(angle(salto)) < 1.2 ? V.norm([Math.sin(s.cap + s.pivot), -.12, Math.cos(s.cap + s.pivot)]) : null, em, Object.assign(s.gestes ??= {}, { dt }));
  if (s.chute > 0) { const q = s.croque || 2.3 - s.chute, b = M.mul(base, M.euler(q * 2.4, q * 3.4 + 1, q * 1.7, [1.3 * q, Math.max(.1, 1.6 * Math.sin(Math.min(q * 2.2, 3.1))), .9 * q])); s.os[13] = b; }
  s.corps = M.point(rac, [0, piv, 0]);
}
function majCam(dt) {
  const s = S, vh = Math.hypot(s.v[0], s.v[2]), air = s.air ? lisse(.15, .9, s.air.t) : 0, dir = vh > 3 && s.chute <= 0 ? Math.atan2(s.v[0], s.v[2]) : cam.cap;
  cam.cap += angle(dir - cam.cap) * versT(melange(3.4, 1.2, air), dt); cam.air = melange(cam.air, air, versT(3.2, dt));
  const portrait = R.canvas.clientWidth < R.canvas.clientHeight, menu = etat.mode === 'menu' || etat.mode === 'fin';
  // en portrait, le champ s'ouvre pour garder au moins 42° de large : on voit arriver les vagues sur les côtés
  const champ = borne(2 * Math.atan(.384 * R.canvas.clientHeight / R.canvas.clientWidth) * 180 / Math.PI, 58, 80);
  const cap = cam.cap + (menu ? .5 * Math.sin(etat.t * .11) : 0), av = [Math.sin(cap), 0, Math.cos(cap)], d = (portrait ? 5.4 : 5.1) + cam.air * 1.7 + (menu ? 1 : 0) + lisse(14, 32, vh) * .5;
  const but = V.add(V.mad(s.corps, av, -d), [0, 1.35 - cam.air * .35, 0]); if (!cam.oeil) { cam.oeil = but; cam.y = but[1]; }
  cam.y = melange(cam.y, but[1], versT(8, dt)); const o = [but[0], cam.y, but[2]];
  const min = Math.max(...[0, 1.5, 3].map(q => hauteur(o[0] + av[0] * q, o[2] + av[2] * q, etat.t, 6))) + .75; if (o[1] < min) { o[1] = min; cam.y = melange(cam.y, min, .5); }
  s.tremble = Math.max(0, s.tremble - dt * 1.8); const tr = s.tremble ** 2 * .16, b = lisse(16, 34, vh) * .012; cam.oeil = V.add(o, [Math.sin(etat.t * 47) * (tr + b), Math.sin(etat.t * 61) * (tr + b), Math.cos(etat.t * 53) * tr]);
  cam.cible = V.add(V.mad(s.corps, av, 2.2), [0, portrait ? menu ? .1 : -.45 : .35, 0]); cam.roulis = melange(cam.roulis, s.sol ? s.vire * .1 : 0, versT(4, dt));
  const dr = [av[2], 0, -av[0]]; if (TACTILE && !portrait && etat.mode === 'menu') cam.cible = V.mad(cam.cible, dr, 1.9); // téléphone couché : le surfeur se décale à côté du texte
  cam.haut = V.norm(V.mad([0, 1, 0], dr, cam.roulis));
  cam.fov = melange(cam.fov, (champ + lisse(12, 34, vh) * (portrait ? 11 : 17) + (s.turboActif ? 6 : 0)) * Math.PI / 180, versT(4, dt)); s.choc = Math.max(0, s.choc - dt * .9);
}

// --- Interface ---
let finAnnonce = 0;
function annonce(titre, detail, mal) { const e = $('annonce'); e.className = ''; void e.offsetWidth; $('aTitre').textContent = titre; $('aDetail').textContent = detail; e.className = 'vu' + (mal ? ' mal' : ''); finAnnonce = etat.t + 2.4; }
const nb = n => Math.round(n).toLocaleString('fr-FR');
const record = v => { try { if (v !== undefined) localStorage.setItem('grande-houle-record', v); return +localStorage.getItem('grande-houle-record') || 0; } catch { return 0; } };
const ecrit = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function interfaceJeu() {
  const s = S; ecrit('score', nb(etat.score)); ecrit('vitesse', nb(V.len(s.v) * 3.6)); $('turbo').style.transform = `scaleX(${s.turbo / 100})`; $('turbo').parentNode.classList.toggle('actif', !!s.turboActif);
  ecrit('chrono', etat.libre ? 'Libre' : `${Math.floor(Math.max(0, etat.temps) / 60)}:${String(Math.floor(Math.max(0, etat.temps) % 60)).padStart(2, '0')}`); $('chrono').classList.toggle('bref', !etat.libre && etat.temps < 10);
  $('combo').classList.toggle('vu', s.combo > 1); ecrit('comboN', '×' + s.combo); $('comboT').style.transform = `scaleX(${s.comboT / 8})`;
  $('hauteur').classList.toggle('vu', !s.sol && s.chute <= 0 && s.air?.t > .4); if (s.air) ecrit('hauteurN', Math.max(0, s.p[1] - hauteur(s.p[0], s.p[2], etat.t)).toFixed(1).replace('.', ',') + ' m');
  if (etat.t > finAnnonce) $('annonce').className = '';
  alerteRequin(); if (TACTILE) { boutons(); guide(); }
}
// Deux boutons suffisent au doigt : Saut et Turbo sur l'eau, Grab et Superman en l'air. L'anneau montre la charge du saut et la réserve de turbo.
function boutons() {
  const s = S, air = !s.sol && s.chute <= 0 && s.air?.t > .1;
  for (const [id, sol, vol, q] of [['bA', ['Space', 'Saut'], ['KeyE', 'Grab'], s.charge], ['bB', ['ShiftLeft', 'Turbo'], ['KeyF', 'Superman'], s.turbo / 100]]) {
    const e = $(id), [code, nom] = air ? vol : sol, v = (air ? 0 : q).toFixed(2);
    if (!e.dataset.appui && e.dataset.t !== code) { e.dataset.t = code; e.firstChild.textContent = nom; }
    if (e.anneau !== v) { e.anneau = v; e.style.setProperty('--q', v); }
  }
}
// Prise en main au doigt : une consigne à la fois, qui disparaît quand le geste est réussi.
const memoire = (k, v) => { try { if (v !== undefined) localStorage.setItem('grande-houle-' + k, v); return localStorage.getItem('grande-houle-' + k); } catch { return null; } };
const LECONS = [
  ['Pose le pouce à gauche et glisse-le pour tourner.', s => (s.appris = (s.appris || 0) + (Math.abs(tactile.x) > .4 ? 1 : 0)) > 25],
  ['Garde Saut appuyé en montant la vague, relâche sur la crête.', s => s.saute && !s.sol],
  ['En l’air, garde Grab ou Superman, puis lâche avant de toucher l’eau.', s => s.stats.figures > 0],
  ['En l’air, pouce gauche vers le haut ou le bas : salto. Sur les côtés : vrille.', s => !s.sol && s.air && (Math.abs(s.air.salto) > 3 || Math.abs(s.air.vrille) > 2.5)],
];
let lecon = +memoire('guide') || 0;
function guide() {
  const l = LECONS[lecon], e = $('conseil'); if (!l || document.body.dataset.requin) { e.classList.remove('vu'); return; }
  if (l[1](S)) { lecon++; memoire('guide', lecon); e.classList.remove('vu'); guide.attend = etat.t + 1; return; }
  if (etat.t > (guide.attend || 0)) { ecrit('guide', l[0]); e.classList.add('vu'); }
}
// Sur téléphone, la partie passe en plein écran, sauf si le joueur en est sorti lui-même.
let sansPlein = false;
function pleinEcran() {
  if (!TACTILE || sansPlein || !document.fullscreenEnabled || document.fullscreenElement || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
// Oublie tous les appuis en cours.
function lache() { touches.clear(); tactile.x = tactile.y = 0; document.querySelectorAll('.rond').forEach(e => { delete e.dataset.appui; e.classList.remove('appui'); }); }
function montre(mode) { etat.mode = mode; document.body.dataset.mode = mode; }
function lance(libre) { Son.demarre(); etat.libre = libre; etat.score = 0; etat.temps = DUREE; etat.pause = false; embruns = []; trace = []; const cap = S.cap; S = nouveauSurfeur(); cam = nouvelleCam(); montre('jeu'); document.body.classList.remove('pause'); if (!TACTILE) { $('conseil').classList.add('vu'); setTimeout(() => $('conseil').classList.remove('vu'), 9000); } lache(); pleinEcran(); document.activeElement?.blur(); Son.notes([-5, 0, 7]); }
function termine() {
  const s = S, r = record(), n = etat.score > r; if (n) record(etat.score); ecrit('fScore', nb(etat.score)); ecrit('fRecord', n && etat.score ? 'Nouveau record' : `Record : ${nb(Math.max(r, etat.score))}`);
  const l = [['Meilleure figure', s.stats.meilleure[1] ? `${s.stats.meilleure[0]} (${nb(s.stats.meilleure[1])})` : 'Aucune'], ['Saut le plus haut', `${s.stats.hauteur.toFixed(1).replace('.', ',')} m`], ['Vitesse maximale', `${nb(s.stats.vitesse * 3.6)} km/h`], ['Meilleur combo', `×${s.stats.combo}`], ['Figures réussies', nb(s.stats.figures)], ...(s.stats.requins ? [['Requins esquivés', `${s.stats.esquives} sur ${s.stats.requins}`]] : [])];
  $('fStats').replaceChildren(...l.flatMap(([a, b]) => { const d = document.createElement('dt'), e = document.createElement('dd'); d.textContent = a; e.textContent = b; return [d, e]; }));
  montre('fin'); Son.notes([0, 4, 7, 12], .14); if (!TACTILE) $('rejouer').focus({ preventScroll: true });
}
function pause(v = !etat.pause) { if (etat.mode !== 'jeu') return; etat.pause = v; if (v) lache(); document.body.classList.toggle('pause', v); Son.ctx?.[v ? 'suspend' : 'resume'](); if (v && !TACTILE) $('reprendre').focus({ preventScroll: true }); }
function menu() { etat.pause = false; document.body.classList.remove('pause'); Son.ctx?.resume(); ecrit('mRecord', record() ? `Ton record : ${nb(record())}` : ''); montre('menu'); }
function son() { const m = Son.bascule(); ecrit('son', m ? 'Son coupé' : 'Son activé'); $('son').setAttribute('aria-pressed', !m); }
const nouvelleCam = () => ({ cap: Math.PI, air: 0, roulis: 0, fov: 1.05, oeil: null, cible: [0, 0, -1], haut: [0, 1, 0], y: 0 });

function branche() {
  const JEU = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (etat.mode === 'jeu' && !etat.pause && JEU.includes(e.code)) e.preventDefault();
    if (e.repeat) return; touches.add(e.code);
    if (e.code === 'Escape' || e.code === 'KeyP') pause(); if (e.key === 'm' || e.key === 'M') son(); if (e.code === 'KeyR' && etat.mode === 'jeu') lance(etat.libre);
  });
  addEventListener('keyup', e => touches.delete(e.code)); addEventListener('blur', () => { touches.clear(); if (!TACTILE) pause(true); }); document.addEventListener('visibilitychange', () => document.hidden && pause(true));
  $('jouer').onclick = $('rejouer').onclick = () => lance(false); $('libre').onclick = () => lance(true); $('reprendre').onclick = () => { pause(false); pleinEcran(); }; $('quitter').onclick = $('versMenu').onclick = menu; $('arreter').onclick = () => { pause(false); etat.libre ? termine() : (etat.temps = 0); }; $('son').onclick = son; $('qualite').onclick = changeQualite; $('bPause').onclick = () => pause();
  // manche flottant : il naît sous le pouce, n'importe où à gauche, et le suit s'il s'éloigne
  const z = $('zone'), m = $('manche'), b = $('boule'), RAYON = 52; let id = null, o = [0, 0];
  const bouge = e => {
    const r = z.getBoundingClientRect(); let x = e.clientX - r.left - o[0], y = e.clientY - r.top - o[1]; const d = Math.hypot(x, y);
    if (d > RAYON) { const t = (d - RAYON) / d; o[0] += x * t; o[1] += y * t; x *= 1 - t; y *= 1 - t; }
    m.style.left = o[0] + 'px'; m.style.top = o[1] + 'px'; b.style.transform = `translate(${x * .7}px,${y * .7}px)`; tactile.x = x / RAYON; tactile.y = -y / RAYON;
  };
  const quitte = e => { if (e.pointerId !== id) return; id = null; tactile.x = tactile.y = 0; m.className = ''; m.style.left = m.style.top = b.style.transform = ''; };
  z.onpointerdown = e => { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { z.setPointerCapture(id); } catch { /* doigt déjà levé */ } const r = z.getBoundingClientRect(); o = [e.clientX - r.left, e.clientY - r.top]; m.className = 'tenu'; bouge(e); };
  z.onpointermove = e => { if (e.pointerId === id) bouge(e); }; z.onpointerup = z.onpointercancel = z.onlostpointercapture = quitte;
  document.querySelectorAll('.rond').forEach(e => {
    e.onpointerdown = v => { v.preventDefault(); try { e.setPointerCapture(v.pointerId); } catch { /* doigt déjà levé */ } e.dataset.appui = e.dataset.t; e.classList.add('appui'); touches.add(e.dataset.t); };
    e.onpointerup = e.onpointercancel = e.onlostpointercapture = () => { if (!e.dataset.appui) return; touches.delete(e.dataset.appui); delete e.dataset.appui; e.classList.remove('appui'); };
  });
  addEventListener('gesturestart', e => e.preventDefault()); // pas de zoom à deux doigts sur iPhone
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { if (!document.hidden) sansPlein = true; pause(true); } });
  addEventListener('resize', () => { if (etat.pause && !occupe) requestAnimationFrame(() => image(1 / 60)); }); // le téléphone a tourné pendant la pause
  addEventListener('contextmenu', e => e.target.closest('#tactile') && e.preventDefault());
}

// --- Boucle principale ---
let reste = 0, nE = 0, nS = 0;
function avance(dt, forcees) {
  dt = ralenti(dt);
  const c = forcees || (etat.mode === 'jeu' ? commandes() : pilote()); reste += dt; while (reste >= 1 / 120) { pas(1 / 120, c); reste -= 1 / 120; }
  if (S.comboT > 0 && S.sol) { S.comboT -= dt; if (S.comboT <= 0) { S.combo = 1; S.comboT = 0; } }
  if (etat.mode === 'jeu') { if (!etat.libre) { etat.temps -= dt; if (etat.temps <= 0 && S.sol) termine(); } }
  majRequin(dt); majCorps(dt, c); majCam(dt);[nE, nS] = majEmbruns(dt);
  Son.regle(V.len(S.v), S.sol && S.chute <= 0, S.carre, lisse(1.4, 0, Math.abs(angle(phaseHoule(S.p[0], S.p[2], etat.t)))));
}
const image = dt => R.dessine({ t: etat.t, dt, ...cam, os: S.os, centre: S.p, corps: S.corps, nE, nS, choc: S.choc, mouille: S.mouille, cligne: S.cligne, requin: S.requin?.vue });
let avantT = 0, lent = 0, vite = 0, patience = 240, remontee = false, moy = 1 / 60, seuil = .021, essai = null;
function boucle(ms) {
  requestAnimationFrame(boucle); const reel = (ms - avantT) / 1000, dt = Math.min(.05, reel); avantT = ms; if (dt <= 0) return;
  if (occupe) return; if (etat.pause) { commandes(); return; }
  avance(dt); image(dt); interfaceJeu(); adapte(reel);
}
// Résolution adaptée à la puissance de la machine ; elle remonte de plus en plus prudemment si la machine ne suit pas.
function adapte(reel) {
  if (reel >= 1) return; moy += (reel - moy) * .06;
  if (reel > seuil) { lent++; vite = Math.max(0, vite - 20); } else { lent = Math.max(0, lent - .5); vite++; }
  if (lent > 22) {
    // réduire quatre fois sans rien gagner : la limite vient d'ailleurs (économie d'énergie à 30 images/s), on rend la netteté
    if (essai && (essai.n >= 4 || R.echelle <= R.min) && moy > essai.moy * .92) { R.echelle = essai.echelle; seuil = Math.max(seuil, moy * 1.3); essai = null; }
    else if (R.echelle > R.min) { essai ??= { n: 0, moy, echelle: R.echelle }; essai.n++; R.echelle = Math.max(R.min, R.echelle * (reel > .06 ? .7 : .87)); if (remontee) patience = Math.min(3600, patience * 2); remontee = false; }
    lent = vite = 0;
  }
  if (vite > patience && R.echelle < 1) { R.echelle = Math.min(1, R.echelle * 1.2); vite = 0; remontee = true; essai = null; }
}
const choix = v => { try { if (v) localStorage.setItem('grande-houle-qualite', v); return localStorage.getItem('grande-houle-qualite') || 'auto'; } catch { return 'auto'; } };
let logiciel = false, qualite = 'auto', occupe = false;
async function prepareRendu() {
  document.body.classList.remove('pret'); occupe = true; const leger = PARAM.has('leger') || qualite === 'legere' || (qualite === 'auto' && (logiciel || TACTILE));
  try {
    await new Promise(r => setTimeout(r, 30));
    // un canvas neuf à chaque changement de qualité : l'ancien libère toute sa mémoire graphique
    if (R) { const v = $('vue'), n = v.cloneNode(); R.gl.getExtension('WEBGL_lose_context')?.loseContext(); v.replaceWith(n); }
    const N = new Rendu($('vue'), leger, TACTILE && !logiciel); let d = performance.now(); R = N;
    // un téléphone peut reprendre la mémoire graphique quand on change d'application : on reconstruit l'image au retour
    N.canvas.addEventListener('webglcontextlost', e => { if (R !== N || occupe) return; e.preventDefault(); pause(true); const refait = () => { if (document.hidden) document.addEventListener('visibilitychange', refait, { once: true }); else prepareRendu(); }; refait(); });
    for (const x of R.prepareCiel()) { $('charge').style.transform = `scaleX(${x})`; if (performance.now() - d > 8) { R.gl.flush(); await new Promise(r => requestAnimationFrame(r)); d = performance.now(); } }
  } catch (e) { console.error(e); $('attente').textContent = 'Ce navigateur ne peut pas afficher le jeu : il faut WebGL2 et l’accélération graphique. Essaie une version récente de Chrome, Safari, Edge ou Firefox.'; return false; }
  occupe = false; embruns = []; nE = 0; lent = vite = 0; essai = null; moy = 1 / 60; seuil = logiciel ? .036 : .021; ecrit('qualite', `Qualité : ${{ auto: `automatique (${leger ? 'légère' : 'haute'})`, haute: 'haute', legere: 'légère' }[qualite]}`); document.body.classList.add('pret'); return true;
}
async function changeQualite() { const l = ['auto', 'haute', 'legere']; if (occupe) return; qualite = l[(l.indexOf(qualite) + 1) % 3]; choix(qualite); await prepareRendu(); }
async function demarre() {
  logiciel = Rendu.logiciel(); qualite = choix(); $('avis').hidden = !logiciel; if (!await prepareRendu()) return;
  S = nouveauSurfeur(); cam = nouvelleCam(); branche(); menu(); if (TACTILE) $('avis').hidden = true; $('installe').hidden = !/iPhone|iPod/.test(navigator.userAgent) || !!navigator.standalone;
  if (PARAM.has('test')) return; requestAnimationFrame(t => { avantT = t; requestAnimationFrame(boucle); });
}
demarre();
