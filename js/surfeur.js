// Le surfeur : maillage généré par code, squelette, poses et cinématique inverse.
// Repère du personnage au repos : regard vers +z, sa gauche vers +x, bras écartés vers le bas (à 50°),
// une position proche de celles du jeu : les épaules se déforment peu.
const OS = { bassin: 0, torse: 1, tete: 2, brasG: 3, avantG: 4, brasD: 5, avantD: 6, cuisseG: 7, jambeG: 8, piedG: 9, cuisseD: 10, jambeD: 11, piedD: 12, planche: 13,
  epauleG: 14, torsionG: 15, mainG: 16, epauleD: 17, torsionD: 18, mainD: 19, chevelure: 20 };
const NB_OS = 21; // la chevelure suit la tête ; son numéro la signale au shader
const REPOS = {
  bassin: [0, .95, 0], taille: [0, 1.12, 0], cou: [0, 1.5, 0],
  hanche: [.095, .94, 0], genou: [.105, .51, .01], cheville: [.11, .085, -.02], orteil: [.12, .085, .15],
};
// Bras gauche : épaule e, direction d, dos de la main o (extérieur), longueurs du bras et de l'avant-bras.
const BRAS = { e: [.176, 1.432, -.006], d: [.643, -.766, 0], o: [.766, .643, 0], haut: .3, avant: .262 };
const surBras = (t, devant = 0, ext = 0) => [BRAS.e[0] + BRAS.d[0] * t + BRAS.o[0] * ext, BRAS.e[1] + BRAS.d[1] * t + BRAS.o[1] * ext, BRAS.e[2] + devant];
REPOS.coude = surBras(BRAS.haut); REPOS.poignet = surBras(BRAS.haut + BRAS.avant);
const miroir = p => [-p[0], p[1], p[2]];
// Part de chaque os le long du bras (t = distance à l'épaule) : épaule, bras, avant-bras, torsion, main.
function partsBras(t) {
  const e = 1 - lisse(-.01, .13, t), c = lisse(.225, .375, t), m = lisse(.542, .59, t), v = borne((t - .35) / .18, 0, 1);
  return [e, (1 - e) * (1 - c), c * (1 - v) * (1 - m), c * v * (1 - m), m];
}

// Champ de distance échantillonné sur une grille, dont on extrait une surface lisse.
class Volume {
  constructor(pas, min, n, fondu = 1) { Object.assign(this, { pas, min, n, fondu, champ: new Float32Array(n[0] * n[1] * n[2]).fill(1) }); }
  ajoute(bmin, bmax, dist, k, creux) {
    const { pas, min, n, champ } = this, [nx, ny] = n, marge = Math.max(k * this.fondu, pas * 4), a = [], b = [];
    for (let i = 0; i < 3; i++) { a[i] = Math.max(0, Math.floor((bmin[i] - marge - min[i]) / pas)); b[i] = Math.min(n[i] - 1, Math.ceil((bmax[i] + marge - min[i]) / pas)); }
    for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) {
      const i = x + nx * (y + ny * z), d = dist(min[0] + x * pas, min[1] + y * pas, min[2] + z * pas) * (creux ? -1 : 1), e = champ[i];
      const h = Math.max(k - Math.abs(d - e), 0) / k, a = h * h * k * .25; champ[i] = creux ? Math.max(d, e) + a : Math.min(d, e) - a;
    }
  }
  ellipse(c, r, k = .03, creux = false) {
    this.ajoute(V.sub(c, r), V.add(c, r), (x, y, z) => {
      const px = x - c[0], py = y - c[1], pz = z - c[2];
      const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
      return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
    }, k, creux);
  }
  cone(a, b, ra, rb, k = .03) {
    const m = Math.max(ra, rb), d = V.sub(b, a), dd = V.dot(d, d);
    this.ajoute([0, 1, 2].map(i => Math.min(a[i], b[i]) - m), [0, 1, 2].map(i => Math.max(a[i], b[i]) + m), (x, y, z) => {
      const p = [x - a[0], y - a[1], z - a[2]], t = borne(V.dot(p, d) / dd, 0, 1);
      return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - melange(ra, rb, t);
    }, k);
  }
  rentre(de, raccord) { // creuse la surface de « de(p) » mètres ; un raccord garde l'éclairage de la forme d'origine
    if (raccord) this.forme = this.champ.slice();
    const { pas, min, n: [nx, ny, nz], champ } = this;
    for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) if (champ[i] < .1) champ[i] += de([min[0] + x * pas, min[1] + y * pas, min[2] + z * pas]);
  }
  lit(p) { const [x, y, z] = p.map((v, i) => borne(Math.round((v - this.min[i]) / this.pas), 0, this.n[i] - 1)); return this.champ[x + this.n[0] * (y + this.n[1] * z)]; }
  surface() { // méthode « surface nets »
    const { pas, min, n: [nx, ny, nz], champ } = this, id = new Int32Array(champ.length).fill(-1), pos = [], nor = [], tri = [], D = [1, nx, nx * ny], l = melange;
    const coins = [...Array(8)].map((_, c) => [c & 1, c >> 1 & 1, c >> 2]), ar = [], v = new Array(8);
    for (let c = 0; c < 8; c++) for (let k = 0; k < 3; k++) if (!(c >> k & 1)) ar.push([c, c | 1 << k]);
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const i = x + nx * (y + ny * z); let neg = 0;
      for (let c = 0; c < 8; c++) { v[c] = champ[i + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * D[2]]; if (v[c] < 0) neg++; }
      if (!neg || neg === 8) continue;
      let s = [0, 0, 0], q = 0;
      for (const [a, b] of ar) if (v[a] < 0 !== v[b] < 0) { s = V.add(s, V.lerp(coins[a], coins[b], v[a] / (v[a] - v[b]))); q++; }
      s = V.mul(s, 1 / q); id[i] = pos.length; pos.push([min[0] + (x + s[0]) * pas, min[1] + (y + s[1]) * pas, min[2] + (z + s[2]) * pas]);
      const [fx, fy, fz] = s; if (this.forme) for (let c = 0; c < 8; c++) v[c] = this.forme[i + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * D[2]];
      nor.push(V.norm([l(l(v[1] - v[0], v[3] - v[2], fy), l(v[5] - v[4], v[7] - v[6], fy), fz), l(l(v[2] - v[0], v[3] - v[1], fx), l(v[6] - v[4], v[7] - v[5], fx), fz), l(l(v[4] - v[0], v[5] - v[1], fx), l(v[6] - v[2], v[7] - v[3], fx), fy)]));
    }
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const i = x + nx * (y + ny * z);
      for (let k = 0; k < 3; k++) {
        const u = D[(k + 1) % 3], w = D[(k + 2) % 3]; if (champ[i] < 0 === champ[i + D[k]] < 0) continue;
        const a = id[i], b = id[i - u], c = id[i - u - w], d = id[i - w]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0) tri.push(a, b, c, a, c, d);
      }
    }
    return { pos, nor, tri };
  }
}

// Avant-bras, du coude au poignet : même forme pour le corps et pour la main, qui se recouvrent sans raccord visible.
function formeAvantBras(cone, b) {
  cone(b(.29, 0, 0), b(.37, .002, .003), .033, .036, .03); cone(b(.37, .002, .003), b(.51, 0, 0), .036, .021, .03);
  cone(b(.25, .011, .012), b(.36, .013, .01), .017, .0225, .03); cone(b(.36, .013, .01), b(.49, .009, .002), .0225, .013, .03); // long supinateur
  for (const z of [-1, 1]) cone(b(.47, z * .006, 0), b(.562, z * .0105, 0), .0195, .0174, .016); // poignet, plus large qu'épais
}

// Une main gauche au repos, dans son repère : +x vers les doigts, +y dos de la main, +z côté pouce ; poignet à l'origine.
function mainRepos(pas) {
  const m = new Volume(pas, [-.162, -.085, -.062], [.371, .144, .151].map(l => Math.ceil(l / pas)));
  formeAvantBras((...p) => m.cone(...p), (t, devant, ext) => [t - BRAS.haut - BRAS.avant, ext, devant]);
  for (const z of [-.0105, .0105]) m.cone([0, 0, z], [.014, 0, z * 1.05], .0174, .0172, .012);
  const doigts = [ // base z, longueur, rayon, flexion, écartement
    [.0285, .076, .0092, .16, .1], [.0095, .084, .0095, .2, .015], [-.0095, .078, .0091, .3, -.07], [-.0275, .061, .008, .42, -.17]];
  for (const [z, lg, r, flex, ec] of doigts) {
    m.cone([.008, .001, z * .62], [.086, .003 - Math.abs(z) * .1, z], .0148, .0118, .014); // paume
    let p = [.088, .002 - Math.abs(z) * .1, z], a = flex;
    [[.46, 1, .93], [.3, .93, .85], [.24, .85, .72]].forEach(([part, r0, r1], i) => {
      const q = V.add(p, [Math.cos(a) * Math.cos(ec) * lg * part, -Math.sin(a) * lg * part, Math.sin(ec) * lg * part]);
      m.cone(p, q, r * r0, r * r1, i ? .003 : .006); p = q; a += flex * .9 + .16;
    });
  }
  m.cone([.012, -.007, .018], [.05, -.011, .036], .0165, .0135, .014); // base du pouce
  m.cone([.048, -.012, .036], [.08, -.018, .052], .0112, .01, .006); m.cone([.08, -.018, .052], [.106, -.023, .057], .0099, .0078, .003);
  m.cone([.02, -.006, -.018], [.07, -.006, -.024], .0125, .0115, .014); // talon de la main
  m.rentre(p => .006 * (1 - lisse(.39, .5, p[0] + BRAS.haut + BRAS.avant)), true); // début caché sous la peau du bras
  return m.surface();
}

// Cou et trapèzes : forme commune au corps et à la tête, qui se recouvrent sans raccord visible.
function formeCou(v) {
  v.ellipse([0, 1.33, -.005], [.158, .19, .108], .04); // cage thoracique
  v.cone([0, 1.47, -.012], [0, 1.6, 0], .055, .048, .04);
  for (const s of [-1, 1]) {
    v.cone([s * .025, 1.515, -.02], [s * .15, 1.458, -.014], .04, .036, .04); // trapèze
    v.cone([s * .046, 1.65, -.02], [s * .016, 1.485, .034], .0125, .0105, .022); // muscle du cou
  }
  v.cone([0, 1.665, -.044], [0, 1.56, -.023], .047, .043, .03); // nuque
}
// Où la peau de la tête remplace celle du corps (0 à 1).
const partPeauTete = p => Math.max(lisse(1.55, 1.58, p[1]), lisse(1.49, 1.55, p[1]) * (1 - lisse(.06, .09, Math.abs(p[0]))));
// Part de la tête dans le mouvement d'un point du cou.
const partTete = p => Math.max(lisse(1.59, 1.63, p[1]), lisse(1.475, 1.6, p[1]) * (1 - lisse(.075, .12, Math.abs(p[0])))); // les oreilles suivent la tête

// La tête, sculptée à part et plus finement. Yeux à y = 1,691 et x = ±0,0315.
function teteRepos(pas) {
  const v = new Volume(pas, [-.1, 1.465, -.125], [.2, .365, .252].map(l => Math.ceil(l / pas)), 1.8), E = (...p) => v.ellipse(...p), C = (...p) => v.cone(...p);
  E([0, 1.72, -.014], [.0745, .082, .094], .02); // crâne
  E([0, 1.682, .018], [.0585, .073, .0655], .03); // masse du visage
  E([0, 1.625, .03], [.043, .034, .044], .03); // sous la mâchoire
  E([0, 1.6295, .066], [.0265, .023, .0245], .02); // autour de la bouche
  E([0, 1.5985, .0765], [.0185, .0145, .0165], .02); // menton
  for (const s of [-1, 1]) {
    C([s * .0525, 1.67, -.01], [s * .0395, 1.631, .006], .0125, .0125, .025); C([s * .0395, 1.631, .006], [s * .0145, 1.5975, .068], .0125, .0125, .022); // mâchoire
    E([s * .0445, 1.668, .02], [.0165, .027, .034], .03); E([s * .0475, 1.688, 0], [.0165, .03, .034], .03); // joue, devant l'oreille
    E([s * .0435, 1.672, .0505], [.0195, .0125, .0195], .022); // pommette
    E([s * .028, 1.645, .052], [.0215, .027, .0245], .025); // joue
    C([s * .011, 1.7105, .0775], [s * .0445, 1.7095, .0615], .0085, .0075, .016); // arcade
  }
  for (const s of [-1, 1]) {
    E([s * .0315, 1.691, .0925], [.0175, .0105, .0145], .012, true); // orbite
    E([s * .0315, 1.691, .0672], [.0152, .0128, .0142], .004); // globe et paupières
  }
  C([0, 1.7, .0815], [0, 1.6605, .0985], .0066, .0074, .014); E([0, 1.6555, .1025], [.0092, .0078, .009], .008); // nez
  for (const s of [-1, 1]) { E([s * .0112, 1.6525, .0915], [.0062, .0062, .0088], .007); E([s * .0056, 1.6462, .0955], [.0032, .0034, .0044], .003, true); }
  E([0, 1.6405, .0945], [.0035, .0065, .003], .005, true); // sillon sous le nez
  for (const s of [-1, 1]) {
    C([0, 1.6305, .0895], [s * .0205, 1.6272, .0765], .0046, .0022, .006); C([0, 1.6212, .0885], [s * .0175, 1.6246, .077], .0054, .0024, .005); // lèvres
    E([s * .0765, 1.6835, -.018], [.0052, .0235, .0145], .006); // pavillon
    const ourlet = [[.0725, 1.69, -.003], [.0785, 1.7055, -.0085], [.083, 1.7095, -.02], [.0865, 1.702, -.031], [.086, 1.688, -.0345], [.0815, 1.674, -.0295], [.077, 1.6625, -.019], [.0745, 1.657, -.0105]];
    for (let i = 1; i < ourlet.length; i++) { const [a, b] = [ourlet[i - 1], ourlet[i]]; C([a[0] * s, a[1], a[2]], [b[0] * s, b[1], b[2]], .0036, i > 5 ? .0046 : .0036, .004); }
    E([s * .083, 1.6845, -.0165], [.0062, .0125, .0085], .004, true); E([s * .0735, 1.681, -.002], [.0045, .0065, .0035], .004); // conque, tragus
  }
  formeCou(v); E([0, 1.566, .05], [.008, .011, .0085], .014); // pomme d'Adam
  v.rentre(p => .01 * (1 - partPeauTete(p)), true); // base cachée sous la peau du corps
  return v.surface();
}

// La chevelure : une calotte coupée à la naissance des cheveux, couverte de mèches coiffées par le vent.
function cheveuxRepos(pas) {
  const v = new Volume(pas, [-.112, 1.555, -.142], [.224, .28, .24].map(l => Math.ceil(l / pas))), O = [0, 1.722, -.016], RX = [.0775, .0835, .0965];
  const bord = [[0, 1.752], [.5, 1.751], [.85, 1.736], [1.12, 1.702], [1.32, 1.695], [1.5, 1.716], [1.8, 1.704], [2.1, 1.65], [2.5, 1.612], [3.2, 1.604]];
  const limite = az => { az = Math.abs(az); for (let i = 1; i < bord.length; i++) if (az <= bord[i][0]) return melange(bord[i - 1][1], bord[i][1], (az - bord[i - 1][0]) / (bord[i][0] - bord[i - 1][0])); return 1.604; };
  const sur = (d, h) => { const l = 1 / Math.hypot(d[0] / RX[0], d[1] / RX[1], d[2] / RX[2]); return V.mad(O, d, l + h); };
  v.ellipse(O, [.0805, .0865, .0995], .01); v.cone([0, 1.68, -.05], [0, 1.6, -.027], .056, .053, .02);
  v.rentre(p => Math.max(0, limite(Math.atan2(p[0], p[2] + .016)) + .014 - p[1]) * .5); // s'amincit vers la lisière
  let g = 11; const al = (a = 1) => ((g = g * 16807 % 2147483647) / 2147483647 * 2 - 1) * a;
  for (let i = 0; i < 620; i++) {
    const y = 1 - (i + .5) / 620 * 1.8, az = angle(i * 2.39996), c = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.sin(az) * c, y, Math.cos(az) * c];
    let p = sur(d, -.001); if (p[1] < limite(az) + .001) continue;
    const devant = lisse(.1, .75, d[2]) * lisse(1.735, 1.765, p[1]), arriere = lisse(-.1, -.75, d[2]), cote = lisse(-.5, -.22, d[0]) * 2 - 1; // raie sur le côté
    const flux = V.add(V.lerp([cote * .1, -.5, -.75], [0, -1, -.12], arriere), V.mul([cote * .55, .75, -.35], devant * 1.3)), lg = .056 + .018 * al() + .02 * arriere + .02 * devant - .014 * (1 - arriere) * (1 - devant);
    const w = [flux[0] + al(.45), flux[1] + al(.26), flux[2] + al(.32)], lift = .0065 + .0045 * al() + .0175 * devant * lisse(.2, .7, d[2]), N = 5;
    for (let k = 0; k < N; k++) {
      const n = V.norm(V.sub(p, O)), t = V.norm(V.mad(w, n, -V.dot(w, n))); let q = V.mad(p, t, lg / N);
      const h = lift * Math.sin(Math.min(1, (k + 1) / N * 1.15) * 1.7) + (k === N - 1 ? .0025 : 0);
      if (q[1] > 1.668 || q[2] > 0) q = sur(V.norm(V.sub(q, O)), h);
      else { const c = Math.hypot(q[0], q[2] + .02) || 1, ray = melange(.0585, .078, lisse(1.6, 1.668, q[1])) + .003 + h * .5; q = [q[0] / c * ray, q[1] - .002, -.02 + (q[2] + .02) / c * ray]; } // la nuque suit le cou
      const ep = x => .0024 + .0031 * Math.sin(Math.PI * Math.min(1, .16 + x * .95)) * (1 - .35 * x); v.cone(p, q, ep(k / N), ep((k + 1) / N), .0025); p = q;
    }
  }
  return v.surface();
}

function corpsSurfeur(leger = false) {
  // Deux champs tenus à part (tronc et bras) indiquent à quoi appartient chaque point de l'épaule.
  const grille = [.0125, [-.68, -.03, -.2], [110, 150, 38]], tout = new Volume(...grille), tronc = new Volume(...grille), membres = new Volume(...grille); let part = tronc;
  const ellipse = (...p) => { tout.ellipse(...p); part.ellipse(...p); }, cone = (...p) => { tout.cone(...p); part.cone(...p); };
  // Tronc
  for (const v of [tout, tronc]) formeCou(v);
  ellipse([0, 1.13, 0], [.137, .17, .094], .05); ellipse([0, .97, 0], [.15, .11, .108], .05);
  for (const s of [-1, 1]) {
    const m = p => [p[0] * s, p[1], p[2]];
    ellipse(m([.075, 1.375, .068]), [.078, .055, .04], .03); ellipse(m([.115, 1.27, -.04]), [.06, .13, .06], .04); // pectoral, dorsal
    cone(m([.03, 1.448, .05]), m([.15, 1.462, .022]), .014, .014, .03); // clavicule
    ellipse(m([.12, 1.375, .045]), [.055, .05, .045], .035); // attache du pectoral vers l'épaule
    // Bras : t le long du bras, puis vers l'avant (biceps) et vers l'extérieur
    part = membres; const b = (...p) => m(surBras(...p));
    cone(b(-.012, .002, .006), b(.075, .002, .012), .056, .047, .03); cone(b(.06, .002, .012), b(.15, .002, .002), .044, .03, .03); // deltoïde
    cone(b(0, 0, 0), b(.3, 0, 0), .042, .0345, .03); // bras
    cone(b(.095, .017, 0), b(.175, .023, -.002), .026, .0325, .02); cone(b(.175, .023, -.002), b(.265, .012, 0), .0325, .018, .02); // biceps
    cone(b(.07, -.018, .004), b(.15, -.023, .004), .028, .032, .02); cone(b(.15, -.023, .004), b(.285, -.014, 0), .032, .018, .02); // triceps
    cone(b(.292, -.015, 0), b(.31, -.014, 0), .019, .018, .02); // pointe du coude
    formeAvantBras(cone, b);
    part = tronc;
    ellipse(m([.07, .93, -.055]), [.078, .085, .075], .04); // fessier
    cone(m([.095, .92, 0]), m([.105, .51, .01]), .088, .053, .04); // cuisse
    cone(m([.092, .94, 0]), m([.112, .595, .006]), .098, .084, .02); // jambe du short
    cone(m([.105, .51, .01]), m([.11, .1, -.02]), .052, .034, .03); ellipse(m([.108, .37, -.032]), [.046, .11, .046], .035); // jambe, mollet
    cone(m([.11, .045, -.045]), m([.123, .03, .13]), .036, .026, .03); ellipse(m([.12, .026, .125]), [.045, .022, .05], .025); // pied
  }
  tout.rentre(p => p[1] > 1.48 && Math.abs(p[0]) < .2 ? .01 * partPeauTete(p) + .1 * lisse(1.565, 1.6, p[1]) : Math.abs(p[0]) < .37 ? 0 : (t => .005 * lisse(.39, .5, t) + .03 * lisse(.485, .55, t))(V.dot(V.sub([Math.abs(p[0]), p[1], p[2]], BRAS.e), BRAS.d)), true); // le cou s'efface sous la tête, le bras sous la main
  const { pos: P, nor: N, tri } = tout.surface(), pos = P.flat(), nor = N.flat(), seg = [], os = [], poids = [], R = REPOS;
  // Poids : chaque sommet suit les os les plus proches, avec un fondu aux articulations.
  seg.push([0, [-.08, .95, 0], [.08, .95, 0]], [0, [0, .95, 0], [0, 1.06, 0]], [1, [0, 1.17, 0], [0, 1.45, 0]], [1, [-.13, 1.43, 0], [.13, 1.43, 0]], [2, [0, 1.56, 0], [0, 1.75, 0]]);
  for (const s of [1, -1]) {
    const m = p => [p[0] * s, p[1], p[2]], J = s > 0 ? 7 : 10;
    seg.push([J, m([.1, .88, 0]), m(R.genou), s], [J + 1, m(R.genou), m([.11, .11, -.02]), s], [J + 2, m([.11, .04, -.04]), m([.12, .03, .14]), s]);
  }
  const dense = []; // poids complets du corps, lissés autour des épaules avant d'être réduits à quatre os
  const range = l => { l = l.filter(e => e[1] > .001).sort((a, b) => b[1] - a[1]).slice(0, 4); const t = l.reduce((a, e) => a + e[1], 0); for (let k = 0; k < 4; k++) { os.push(l[k] ? l[k][0] : 0); poids.push(l[k] ? l[k][1] / t : 0); } };
  const bras = (p, w) => { const g = p[0] > 0, t = V.dot(V.sub(g ? p : miroir(p), BRAS.e), BRAS.d), o = g ? [14, 3, 4, 15, 16] : [17, 5, 6, 18, 19]; return partsBras(t).map((x, i) => [o[i], x * w]); };
  for (let i = 0; i < pos.length; i += 3) {
    const p = [pos[i], pos[i + 1], pos[i + 2]], best = new Map();
    for (const [o, a, b, cote] of seg) {
      if (cote && p[0] * cote < 0) continue;
      const d = V.sub(b, a), t = borne(V.dot(V.sub(p, a), d) / V.dot(d, d), 0, 1), e = V.len(V.sub(p, V.mad(a, d, t)));
      if (!best.has(o) || best.get(o) > e) best.set(o, e);
    }
    const l = [...best].sort((a, b) => a[1] - b[1]).slice(0, 4), m = l[0][1];
    const w = l.map(e => Math.max(0, 1 - (e[1] - m) / (e[0] < 2 && l[0][0] < 2 ? .13 : .055)) ** 2), t = w.reduce((a, b) => a + b);
    const wb = lisse(-.045, .045, tronc.lit(p) - membres.lit(p));
    const q = new Float32Array(NB_OS), nuque = p[1] > 1.475 ? 1 : 0, wt = partTete(p);
    if (nuque) { q[2] += wt * (1 - wb); q[1] += (1 - wt) * (1 - wb); } else l.forEach((e, k) => { q[e[0]] += w[k] / t * (1 - wb); });
    for (const [o, x] of bras(p, wb)) q[o] += x; dense.push(q);
  }
  const vois = new Map(), pres = P.map((p, i) => [p, i]).filter(([p]) => V.len(V.sub([Math.abs(p[0]), p[1], p[2]], [.165, 1.4, -.005])) < .15).map(e => e[1]);
  for (const i of pres) vois.set(i, new Set());
  for (let i = 0; i < tri.length; i += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) vois.get(tri[i + a])?.add(tri[i + b]);
  for (let passe = 0; passe < 14; passe++) {
    const neuf = pres.map(i => { const q = dense[i].map(x => x * .4), v = vois.get(i), c = .6 / v.size; for (const j of v) for (let o = 0; o < NB_OS; o++) q[o] += dense[j][o] * c; return q; });
    pres.forEach((i, k) => { dense[i] = neuf[k]; });
  }
  for (const q of dense) range([...q].map((x, o) => [o, x]));
  // Les mains, plus finement détaillées, prolongent les poignets.
  const main = mainRepos(leger ? .0052 : .0036), W = R.poignet, place = v => [0, 1, 2].map(i => BRAS.d[i] * v[0] + BRAS.o[i] * v[1] + (i === 2 ? v[2] : 0));
  for (const g of [1, 0]) {
    const base = pos.length / 3, c = g ? p => p : miroir;
    main.pos.forEach((p, i) => { const q = c(V.add(W, place(p))); pos.push(...q); nor.push(...c(place(main.nor[i]))); range(bras(q, 1)); });
    for (const i of main.tri) tri.push(base + i);
  }
  // Tête et cheveux
  for (const [m, part] of [[teteRepos(leger ? .0046 : .0031), p => [[2, partTete(p)], [1, 1 - partTete(p)]]], [cheveuxRepos(leger ? .0055 : .0032), () => [[20, 1]]]]) {
    const base = pos.length / 3; m.pos.forEach((p, i) => { pos.push(...p); nor.push(...m.nor[i]); range(part(p)); }); for (const i of m.tri) tri.push(base + i);
  }
  return { pos, nor, os, poids, tri };
}

function planche(m) {
  const NL = 56, NC = 24, ajoute = (p, n) => { m.pos.push(...p); m.nor.push(...n); m.os.push(13, 13, 13, 13); m.poids.push(1, 0, 0, 0); return m.pos.length / 3 - 1; };
  const courbe = z => .115 * Math.pow(Math.max(z, 0) / .95, 2.5) + .035 * Math.pow(Math.max(-z, 0) / .95, 2);
  const pt = (i, j) => {
    const t = i / NL, s = .5 - .5 * Math.cos(Math.PI * t), z = -.95 + 1.9 * s, a = j / NC * 2 * Math.PI;
    const l = s < .46 ? .252 * (1 - .46 * Math.pow((.46 - s) / .46, 2.4)) : .252 * Math.pow(Math.max(1 - Math.pow((s - .46) / .54, 2.2), 0), .72);
    const bout = Math.min(1, Math.sqrt(Math.max(0, Math.min(s / .02, (1 - s) / .05)))), c = Math.cos(a), si = Math.sin(a);
    return [l * bout * Math.sign(c) * Math.pow(Math.abs(c), .75), courbe(z) + .031 * bout * si * (si > 0 ? 1 : .8), z];
  };
  const base = m.pos.length / 3;
  for (let i = 0; i <= NL; i++) for (let j = 0; j < NC; j++) {
    const e = .02, I = borne(i, .3, NL - .3), du = V.sub(pt(I + e, j), pt(I - e, j)), dv = V.sub(pt(I, j + e), pt(I, j - e));
    let n = V.norm(V.cross(du, dv)); const p = pt(i, j), a = j / NC * 2 * Math.PI; if (n[0] * Math.cos(a) + n[1] * Math.sin(a) * 3 < 0) n = V.mul(n, -1);
    ajoute(p, n);
  }
  for (let i = 0; i < NL; i++) for (let j = 0; j < NC; j++) { const a = base + i * NC + j, b = base + i * NC + (j + 1) % NC; m.tri.push(a, b, b + NC, a, b + NC, a + NC); }
  // Trois dérives
  for (const [x, z, h, inc] of [[0, -.8, .12, 0], [.13, -.66, .11, .25], [-.13, -.66, .11, -.25]]) for (const c of [-1, 1]) {
    const y = courbe(z) - .018, q = [[0, 0, .07], [0, 0, -.05], [inc * h, -h, -.075], [inc * h * .6, -h * .6, .02]].map(v => ajoute([x + v[0] + c * .004, y + v[1], z + v[2]], [c, 0, 0]));
    m.tri.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  return m;
}

// --- Poses. Repère de la planche : +z nez, +y haut, +x gauche. Pied gauche devant. ---
// p : bassin ; bas/tor/tet : lacet, tangage, roulis ; pieds relatifs à la planche ; b/br : décalage de la planche.
// mg/md : poignets mesurés depuis l'épaule, dans le repère du torse [vers l'extérieur, vers le haut, vers l'avant].
// tg/td : à 1, la main tient le bord de la planche.
const POSES = {
  glisse: { p: [.07, .76, -.05], bas: [-1.05, .28, 0], tor: [-.6, .36, 0], tet: [-.12, .05, 0], mg: [.43, -.1, .27], md: [.4, .02, .13], pg: [0, .03, .33], pd: [.01, .03, -.42], b: [0, 0, 0], br: [0, 0, 0] },
  vitesse: { p: [.1, .58, -.02], bas: [-.95, .5, 0], tor: [-.5, .74, 0], tet: [-.1, -.45, 0], mg: [.32, -.23, .33], md: [.42, .05, -.12], pg: [0, .03, .36], pd: [.01, .03, -.42], b: [0, 0, 0], br: [0, 0, 0] },
  accroupi: { p: [.13, .44, -.04], bas: [-1.0, .55, 0], tor: [-.62, .8, 0], tet: [-.1, -.4, 0], mg: [.34, -.26, .3], md: [.41, -.12, .04], pg: [0, .03, .36], pd: [.01, .03, -.42], b: [0, 0, 0], br: [0, 0, 0] },
  virageG: { p: [.24, .56, -.05], bas: [-.95, .25, -.1], tor: [-.3, .3, -.25], tet: [.1, 0, .15], mg: [.47, -.12, .18], md: [.36, .1, .26], pg: [0, .03, .33], pd: [.01, .03, -.42], b: [0, 0, 0], br: [0, 0, 0] },
  virageD: { p: [-.06, .55, -.05], bas: [-1.15, .5, 0], tor: [-1.0, .7, 0], tet: [-.1, -.35, 0], mg: [.38, .14, .28], md: [.42, -.27, .12], pg: [0, .03, .33], pd: [.01, .03, -.42], b: [0, 0, 0], br: [0, 0, 0] },
  saut: { p: [.1, .5, -.03], bas: [-1.0, .4, 0], tor: [-.55, .4, 0], tet: [-.1, -.1, 0], mg: [.42, .24, .16], md: [.44, .18, .03], pg: [0, .03, .33], pd: [.01, .03, -.42], b: [0, 0, 0], br: [0, 0, 0] },
  salto: { p: [.12, .4, -.03], bas: [-1.0, .7, 0], tor: [-.7, 1.0, 0], tet: [-.1, .2, 0], mg: [.2, -.3, .33], md: [.24, -.32, .28], pg: [0, .03, .33], pd: [.01, .03, -.42], b: [0, 0, 0], br: [0, 0, 0] },
  grab: { p: [.14, .37, -.04], bas: [-1.1, .75, .1], tor: [-1.0, 1.0, .1], tet: [.1, -.6, 0], mg: [.4, .3, -.04], md: [.12, -.5, .15], td: [1, 0, 0], pg: [0, .03, .34], pd: [.01, .03, -.42], b: [0, 0, 0], br: [0, 0, 0] },
  // Planche tenue à bout de bras, corps tendu, comme dans la vidéo.
  superman: { p: [-.1, .75, 0], bas: [.1, .1, 0], tor: [.2, -.12, .06], tet: [.3, -.05, 0], mg: [.5, 0, .1], tg: [1, 0, 0], md: [.34, .37, .06], pg: [.05, -.08, -.22], pd: [-.16, -.02, -.34], b: [.86, 1.1, .16], br: [-.15, -1.35, .12] },
  chute: { p: [0, .7, 0], bas: [-.5, -.3, .5], tor: [-.2, -.4, .6], tet: [.3, .3, .3], mg: [.36, .32, .14], md: [.44, -.06, .24], pg: [.35, .1, .4], pd: [-.25, .05, -.3], b: [0, 0, 0], br: [0, 0, 0] },
};
for (const p of Object.values(POSES)) { p.tg ??= [0, 0, 0]; p.td ??= [0, 0, 0]; }
const copie = p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [...v]]));
function melangePoses(liste) { // [[nom, poids], …]
  const r = copie(POSES.glisse); for (const k in r) r[k] = [0, 0, 0]; let t = 0;
  for (const [nom, w] of liste) if (w > 0) { t += w; for (const k in r) for (let i = 0; i < 3; i++) r[k][i] += POSES[nom][k][i] * w; }
  for (const k in r) for (let i = 0; i < 3; i++) r[k][i] /= t; return r;
}
const approche = (a, b, t) => { for (const k in a) for (let i = 0; i < 3; i++) a[k][i] += (b[k][i] - a[k][i]) * t; };

// Repère orthonormé porté par une direction et un côté de pliure.
const repere = (d, pole) => { const x = V.norm(d); let z = V.cross(x, pole); if (V.len(z) < 1e-4) z = V.cross(x, [.3, .9, .2]); z = V.norm(z); return [x, V.cross(z, x), z]; };
function matOs(a0, d0, p0, a1, d1, p1) { // amène l'os au repos (a0, d0) sur (a1, d1)
  const F = repere(d0, p0), G = repere(d1, p1), col = [0, 1, 2].map(c => [0, 1, 2].map(l => G[0][l] * F[0][c] + G[1][l] * F[1][c] + G[2][l] * F[2][c]));
  return M.axes(col[0], col[1], col[2], V.sub(a1, V.add(V.add(V.mul(col[0], a0[0]), V.mul(col[1], a0[1])), V.mul(col[2], a0[2]))));
}
function pliure(a, c, l1, l2, pole) { // articulation intermédiaire (coude, genou)
  let d = V.sub(c, a), l = V.len(d); const max = (l1 + l2) * .995; if (l > max) { c = V.mad(a, d, max / l); d = V.sub(c, a); l = max; } l = Math.max(l, Math.abs(l1 - l2) + .02);
  const u = V.norm(d), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  const p = V.norm(V.mad(pole, u, -V.dot(pole, u))); return [V.mad(V.mad(a, u, x), p, h), c, p];
}
const autour = (R, pivot, but) => { const m = [...R], q = M.dir(R, pivot); m[12] = but[0] - q[0]; m[13] = but[1] - q[1]; m[14] = but[2] - q[2]; return m; };

// Rotation à mi-chemin de deux os, posée en un point : adoucit le pli de l'épaule.
function miChemin(A, B, pivot, but) {
  const c = k => [A[k] + B[k], A[k + 1] + B[k + 1], A[k + 2] + B[k + 2]], x = V.norm(c(0)); let y = c(4); y = V.norm(V.mad(y, x, -V.dot(x, y)));
  return autour(M.axes(x, y, V.cross(x, y), [0, 0, 0]), pivot, but);
}

// elan : inertie ressentie par les bras, dans le repère de la planche.
// memoire : { dt } conserve la position des poignets d'une image à l'autre pour plafonner la vitesse des gestes.
function calculeOs(pose, racine, vent = 0, regard = null, elan = [0, 0, 0], memoire = null) {
  const R = REPOS, os = new Array(NB_OS), mir = miroir;
  const mb = M.euler(...pose.br, pose.b);
  const bassin = autour(M.euler(...pose.bas), R.bassin, pose.p), torse = autour(M.euler(...pose.tor), R.taille, M.point(bassin, R.taille));
  const tete = autour(M.euler(pose.tor[0] + .55 * (Math.abs(pose.tor[0]) > .4 ? 1 : 0) + pose.tet[0], pose.tor[1] * .45 + pose.tet[1], pose.tor[2] * .4 + pose.tet[2]), R.cou, M.point(torse, R.cou));
  if (regard) { // la tête cherche l'horizon, dans les limites du cou
    const local = v => [0, 4, 8].map(i => racine[i] * v[0] + racine[i + 1] * v[1] + racine[i + 2] * v[2]);
    const t = [torse[8], torse[9], torse[10]]; let z = V.norm(V.lerp(t, local(regard), .8)); const y0 = V.norm(V.lerp([torse[4], torse[5], torse[6]], local([0, 1, 0]), .6)), x = V.norm(V.cross(y0, z)), y = V.cross(z, x);
    const c = M.point(torse, R.cou), m = autour(M.axes(x, y, z, [0, 0, 0]), R.cou, c); for (let i = 0; i < 16; i++) tete[i] = m[i];
  }
  os[0] = bassin; os[1] = torse; os[2] = tete;
  for (const g of [1, 0]) {
    const s = g ? p => p : mir, J = g ? 7 : 10;
    // Bras : la clavicule accompagne, le coude se plie, l'avant-bras vrille, le poignet s'assouplit
    const a = [...(g ? pose.mg : pose.md)], c = g ? 1 : -1, tient = (g ? pose.tg : pose.td)[0], ph = g ? 0 : 2.1;
    a[1] += .022 * Math.sin(vent * 2.3 + ph) + .01 * Math.sin(vent * 5.1 + ph * 2); a[2] += .02 * Math.sin(vent * 1.7 + ph + 1);
    const leve = borne(a[1] / .45, -.25, 1), ep = M.point(torse, V.add(s(BRAS.e), [c * .012 * leve, .042 * leve, .03 * borne(a[2] / .45, -.6, 1)]));
    let but = V.add(V.add(ep, M.dir(torse, [a[0] * c, a[1], a[2]])), V.mul(elan, 1 - tient)), bord = null;
    if (tient > .001) { bord = M.point(mb, [-.25, .01, g ? .12 : .02]); but = V.lerp(but, V.mad(bord, V.norm(V.sub(ep, bord)), .1), tient); }
    const portee = (BRAS.haut + BRAS.avant) * .97, dl = V.sub(but, ep), ll = V.len(dl); if (ll > portee) but = V.mad(ep, dl, portee / ll);
    if (memoire) {
      const rel = V.sub(but, ep), q = [0, 4, 8].map(i => torse[i] * rel[0] + torse[i + 1] * rel[1] + torse[i + 2] * rel[2]), av = memoire[g];
      if (av) { const d = V.sub(q, av), l = V.len(d), m = 6 * memoire.dt; if (l > m) { for (let i = 0; i < 3; i++) q[i] = av[i] + d[i] * m / l; but = V.add(ep, M.dir(torse, q)); } }
      memoire[g] = q;
    }
    const haut = Math.max(0, a[1]) / .45, pole = M.dir(torse, V.norm([c * (.15 + .7 * haut), -.75 + .45 * haut, -.75]));
    const [co, ma, pb] = pliure(ep, but, BRAS.haut, BRAS.avant, pole), d0 = s(BRAS.d), arr = [0, 0, -1], fa = V.norm(V.sub(ma, co));
    // Dos de la main : entre la position neutre du coude et la paume vers le bas.
    const pn = V.norm(V.mad(pb, fa, -V.dot(pb, fa))); let dos = V.add(V.mul(V.cross(fa, pn), c * .6), [0, .62 * (1 - tient), 0]); dos = V.norm(V.mad(dos, fa, -V.dot(dos, fa)));
    const pm = V.mul(V.cross(dos, fa), c), souple = .2 + .07 * Math.sin(vent * 2.9 + ph) - borne(V.dot(elan, dos) * 3, -.3, .3);
    let dm = V.norm(V.mad(fa, dos, souple)); if (bord) dm = V.norm(V.lerp(dm, V.norm(V.sub(bord, ma)), tient * .8));
    const B = g ? 3 : 5, X = g ? 14 : 17;
    os[B] = matOs(s(BRAS.e), d0, arr, ep, V.sub(co, ep), pb); os[B + 1] = matOs(s(R.coude), d0, arr, co, fa, V.norm(V.lerp(pn, pm, .33)));
    os[X] = miChemin(torse, os[B], s(BRAS.e), ep); os[X + 1] = matOs(s(R.coude), d0, arr, co, fa, pm); os[X + 2] = matOs(s(R.poignet), d0, arr, ma, dm, pm);
    // Jambe : le pied reste posé sur la planche
    const ha = M.point(bassin, s(R.hanche)), f = g ? pose.pg : pose.pd, libre = lisse(.15, .6, V.len(pose.b)), lacet = melange(g ? -1.0 : -1.4, pose.bas[0], libre);
    const avant = [Math.sin(lacet), -libre * .9, Math.cos(lacet)], ch = [f[0] - Math.sin(lacet) * .06, f[1] + .085, f[2] - Math.cos(lacet) * .06];
    const pj = V.norm(V.add(V.add(M.dir(bassin, [g ? .25 : -.25, 0, 1]), [0, .1, 0]), [0, 0, (g ? .35 : -.25) * (1 - libre)]));
    const [ge, che, pg] = pliure(ha, ch, V.len(V.sub(R.genou, R.hanche)), V.len(V.sub(R.cheville, R.genou)), pj);
    os[J] = matOs(s(R.hanche), V.sub(s(R.genou), s(R.hanche)), [0, 0, 1], ha, V.sub(ge, ha), pg);
    os[J + 1] = matOs(s(R.genou), V.sub(s(R.cheville), s(R.genou)), [0, 0, 1], ge, V.sub(che, ge), pg);
    os[J + 2] = matOs(s(R.cheville), [0, 0, 1], [0, 1, 0], che, V.norm(avant), [0, 1, .01]);
  }
  os[13] = mb; os[20] = os[2];
  return os.map(m => M.mul(racine, m));
}
