// Petites fonctions de calcul 3D (vecteurs = tableaux, matrices 4x4 en colonnes).
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const melange = (a, b, t) => a + (b - a) * t;
const lisse = (a, b, x) => { const t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angle = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
const versT = (vitesse, dt) => 1 - Math.exp(-vitesse * dt); // lissage indépendant du nombre d'images

const M = {
  axes: (x, y, z, t) => [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, t[0], t[1], t[2], 1],
  mul(a, b) {
    const r = new Array(16);
    for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++)
      r[c * 4 + l] = a[l] * b[c * 4] + a[4 + l] * b[c * 4 + 1] + a[8 + l] * b[c * 4 + 2] + a[12 + l] * b[c * 4 + 3];
    return r;
  },
  point: (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]),
  dir: (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2]),
  // Rotation lacet (y), puis tangage (x), puis roulis (z).
  euler(yaw, pitch, roll, t = [0, 0, 0]) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
    return [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, 0,
      -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, 0,
      sy * cx, -sx, cy * cx, 0, t[0], t[1], t[2], 1];
  },
  perspective(fov, ratio, n, f) {
    const s = 1 / Math.tan(fov / 2);
    return [s / ratio, 0, 0, 0, 0, s, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0];
  },
  ortho: (r, n, f) => [1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1],
  vue(oeil, cible, haut) {
    const z = V.norm(V.sub(oeil, cible)), x = V.norm(V.cross(haut, z)), y = V.cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, oeil), -V.dot(y, oeil), -V.dot(z, oeil), 1];
  },
  inverse(m) {
    const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m;
    const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g;
    const G = i * o - j * n, H = i * p - k * n, I = i * q - l * n, J = j * p - k * o, K = j * q - l * o, L = k * q - l * p;
    const s = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
    return [(f * L - g * K + h * J) * s, (c * K - b * L - d * J) * s, (o * F - p * E + q * D) * s, (k * E - j * F - l * D) * s,
      (g * I - e * L - h * H) * s, (a * L - c * I + d * H) * s, (p * C - n * F - q * B) * s, (i * F - k * C + l * B) * s,
      (e * K - f * I + h * G) * s, (b * I - a * K - d * G) * s, (n * E - o * C + q * A) * s, (j * C - i * E - l * A) * s,
      (f * H - e * J - g * G) * s, (a * J - b * H + c * G) * s, (o * B - n * D - p * A) * s, (i * D - j * B + k * A) * s];
  },
};
