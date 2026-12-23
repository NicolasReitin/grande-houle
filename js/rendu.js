// Moteur d'affichage WebGL2.
const SOLEIL = V.norm([.3, .4, -.9]);
class Rendu {
  constructor(canvas, leger, mobile) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 indisponible');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Textures HDR indisponibles');
    gl.getExtension('OES_texture_float_linear');
    this.canvas = canvas; this.leger = leger; this.min = leger ? .3 : .42;
    // départ : moitié de la résolution sans carte graphique, environ 750 000 pixels sur téléphone, tout sur ordinateur
    const d = Math.min(devicePixelRatio || 1, 1.5); this.echelle = !leger ? 1 : mobile ? borne(Math.sqrt(7.5e5 / (canvas.clientWidth * canvas.clientHeight * d * d || 1)), .4, 1) : .5; this.prog = {};
    for (const k in SH) this.prog[k] = this.programme(k, ...SH[k]);
    this.vide = gl.createVertexArray();
    this.creeTextures(); this.creeEau(); this.creeSurfeur(); this.creeRequin(); this.creeEmbruns(); this.creeSillage();
    this.avant = null;
  }
  // Vrai si le navigateur calcule l'image avec le processeur, sans carte graphique.
  static logiciel() {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false;
    const x = gl.getExtension('WEBGL_debug_renderer_info'), n = gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER); gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|basic render|llvmpipe|softpipe|software/i.test(n);
  }
  programme(nom, vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t); gl.shaderSource(o, s.replace('precision highp float;', `precision highp float;\n#define LEGER ${this.leger}\n`)); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(nom + ' : ' + gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(nom + ' : ' + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), c = a.name.replace('[0]', ''); u[c] = { l: gl.getUniformLocation(p, a.name), t: a.type }; }
    return { p, u };
  }
  // Active un programme et remplit ses paramètres ; les textures sont { t, c } (texture, cible).
  utilise(nom, val = {}) {
    const gl = this.gl, { p, u } = this.prog[nom]; gl.useProgram(p); let unite = 0;
    for (const k in val) {
      const i = u[k]; if (!i) continue; const v = val[k];
      if (i.t === gl.FLOAT) gl.uniform1f(i.l, v); else if (i.t === gl.INT) gl.uniform1i(i.l, v);
      else if (i.t === gl.FLOAT_VEC2) gl.uniform2fv(i.l, v); else if (i.t === gl.FLOAT_VEC3) gl.uniform3fv(i.l, v); else if (i.t === gl.FLOAT_VEC4) gl.uniform4fv(i.l, v);
      else if (i.t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(i.l, false, v);
      else { gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(v.c || gl.TEXTURE_2D, v.t); gl.uniform1i(i.l, unite++); }
    }
  }
  texture(l, h, interne, format, type, o = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, o.mips || 1, interne, l, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.net ? gl.NEAREST : o.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.net ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.rep ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.rep === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return { t, l, h };
  }
  cible(tex, prof) {
    const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (tex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.t, 0);
    if (prof) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, prof.t, 0);
    return f;
  }
  plein(fbo, l, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, l, h); gl.bindVertexArray(this.vide); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  creeTextures() {
    const gl = this.gl, n = 64, d = new Uint8Array(n ** 3); let g = 1234567;
    for (let i = 0; i < d.length; i++) { g = Math.imul(g ^ g >>> 15, 2246822519) + 1 | 0; g ^= g << 13; g ^= g >>> 17; g ^= g << 5; d[i] = g >>> 11 & 255; }
    const b = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, b); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    this.bruit = { t: b, c: gl.TEXTURE_3D };
    this.tCiel = this.texture(...(this.leger ? [2048, 512] : [4096, 1024]), gl.RGBA16F, 0, 0, { mips: this.leger ? 10 : 11, rep: 1 }); this.fCiel = this.cible(this.tCiel);
    this.tEcume = this.texture(1024, 1024, gl.RGBA8, 0, 0, { mips: 11, rep: 2 }); this.utilise('ecume'); this.plein(this.cible(this.tEcume), 1024, 1024);
    gl.bindTexture(gl.TEXTURE_2D, this.tEcume.t); gl.generateMipmap(gl.TEXTURE_2D);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    this.nR = this.leger ? 256 : 512; this.tRides = this.texture(this.nR, this.nR, gl.RGBA16F, 0, 0, { mips: Math.log2(this.nR) + 1, rep: 2 }); this.fRides = this.cible(this.tRides);
    if (an) { gl.bindTexture(gl.TEXTURE_2D, this.tRides.t); gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    let s = 7; const al = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.rides = [...Array(44)].map((_, i) => { const m = 1.5 + 15 * (i / 44) ** 1.5, a = Math.PI / 2 + (al() + al() - 1) * 1.5; let x = Math.round(Math.cos(a) * m), y = Math.round(Math.sin(a) * m); if (!x && !y) y = 1; return { x, y, p: .052 * (.7 + .6 * al()), w: Math.sqrt(9.81 * 2 * Math.PI * Math.hypot(x, y) / 43), f: al() * 6.28 }; });
    this.tOmbre = this.texture(1024, 1024, gl.DEPTH_COMPONENT24, 0, 0, {}); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); this.fOmbre = this.cible(null, this.tOmbre); gl.drawBuffers([gl.NONE]);
  }
  // Le ciel est calculé par tuiles pour ne pas bloquer la carte graphique.
  *prepareCiel() {
    const gl = this.gl, { l, h } = this.tCiel, n = this.leger ? 256 : 256; let fait = 0; const total = Math.ceil(l / n) * Math.ceil(h / n);
    for (let y = 0; y < h; y += n) for (let x = 0; x < l; x += n) {
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, n, n); // plusieurs passes décalées puis moyennées : les nuages sont lisses
      gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      for (let k = 0; k < (this.leger ? 3 : 4); k++) { gl.blendColor(0, 0, 0, 1 / (k + 1)); this.utilise('ciel', { uBruit: this.bruit, uSoleil: SOLEIL, uPas: this.leger ? 48 : 90, uJit: k * .25 }); this.plein(this.fCiel, l, h); }
      gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
      yield ++fait / total;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tCiel.t); gl.generateMipmap(gl.TEXTURE_2D);
  }
  tampon(donnees, cible, mode) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(cible, b); gl.bufferData(cible, donnees, mode || gl.STATIC_DRAW); return b; }
  creeEau() {
    const gl = this.gl, A = this.leger ? 150 : 460, R = this.leger ? 210 : 520, p = new Float32Array((A + 1) * (R + 1) * 2), t = new Uint32Array(A * R * 6); let k = 0;
    for (let r = 0; r <= R; r++) for (let a = 0; a <= A; a++) { p[k++] = a / A * 2 - 1; p[k++] = r / R; }
    k = 0; for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) { const i = r * (A + 1) + a; t.set([i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1], k); k += 6; }
    this.vaoEau = gl.createVertexArray(); gl.bindVertexArray(this.vaoEau); this.tampon(p, gl.ARRAY_BUFFER); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.tampon(t, gl.ELEMENT_ARRAY_BUFFER); this.nEau = k;
  }
  creeSurfeur() {
    const gl = this.gl, m = planche(corpsSurfeur(this.leger)); this.vaoSurf = gl.createVertexArray(); gl.bindVertexArray(this.vaoSurf);
    [[m.pos, 3], [m.nor, 3], [m.os, 4], [m.poids, 4]].forEach(([d, n], i) => { this.tampon(new Float32Array(d), gl.ARRAY_BUFFER); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
    this.tampon(new Uint32Array(m.tri), gl.ELEMENT_ARRAY_BUFFER); this.nSurf = m.tri.length;
  }
  creeRequin() {
    const gl = this.gl, m = corpsRequin(this.leger); this.vaoReq = gl.createVertexArray(); gl.bindVertexArray(this.vaoReq);
    [[m.pos, 3], [m.nor, 3], [m.mat, 4]].forEach(([d, n], i) => { this.tampon(new Float32Array(d), gl.ARRAY_BUFFER); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
    this.tampon(new Uint32Array(m.tri), gl.ELEMENT_ARRAY_BUFFER); this.nReq = m.tri.length; this.essais = 3;
  }
  creeEmbruns() {
    const gl = this.gl; this.maxE = 5000; this.dE = new Float32Array(this.maxE * 10); this.vaoE = gl.createVertexArray(); gl.bindVertexArray(this.vaoE); this.bE = this.tampon(this.dE, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    [[4, 0], [4, 16], [2, 32]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(i, 1); });
  }
  creeSillage() {
    const gl = this.gl; this.tSil = this.texture(1024, 1024, gl.RGBA8, 0, 0, {}); this.fSil = this.cible(this.tSil);
    this.dS = new Float32Array(6000 * 4); this.vaoS = gl.createVertexArray(); gl.bindVertexArray(this.vaoS); this.bS = this.tampon(this.dS, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  }
  taille() {
    const gl = this.gl, c = this.canvas, d = Math.min(devicePixelRatio || 1, 1.5) * this.echelle, l = Math.max(64, Math.round(c.clientWidth * d)), h = Math.max(64, Math.round(c.clientHeight * d));
    if (this.l === l && this.h === h) return; this.l = c.width = l; this.h = c.height = h; this.avant = null;
    if (this.cibles) { this.cibles.tex.forEach(t => gl.deleteTexture(t.t)); this.cibles.fbo.forEach(f => gl.deleteFramebuffer(f)); this.cibles.rb.forEach(r => gl.deleteRenderbuffer(r)); }
    const C = this.cibles = { tex: [], fbo: [], rb: [] }, T = (...a) => { const t = this.texture(...a); C.tex.push(t); return t; }, F = (...a) => { const f = this.cible(...a); C.fbo.push(f); return f; };
    const ms = this.leger ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    this.fMs = gl.createFramebuffer(); C.fbo.push(this.fMs); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMs);
    for (const [f, a] of [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { const r = gl.createRenderbuffer(); C.rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, f, l, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); }
    this.tImg = T(l, h, gl.RGBA16F, 0, 0, {}); this.tProf = T(l, h, gl.DEPTH_COMPONENT24, 0, 0, { net: 1 }); this.fImg = F(this.tImg); this.fRes = F(this.tImg, this.tProf);
    this.halo = []; let a = l, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); const t = T(a, b, gl.RGBA16F, 0, 0, {}); this.halo.push({ t, f: F(t) }); }
    const r = T(this.halo[1].t.l, this.halo[1].t.h, gl.RGBA16F, 0, 0, {}); this.ray = { t: r, f: F(r) };
  }
  dessine(s) { // s : scène { t, dt, oeil, cible, haut, fov, os, centre, nE, nS, choc, mouille, cligne, requin }
    const gl = this.gl; this.taille(); const { l, h } = this, ratio = l / h;
    // les premières images dessinent un requin réduit à un point : la carte graphique est prête quand il surgit en pleine partie
    const VP = M.mul(M.perspective(s.fov, ratio, .15, 12000), M.vue(s.oeil, s.cible, s.haut)), inv = M.inverse(VP), rq = s.requin || (this.essais-- > 0 ? { M: new Array(16).fill(0), gueule: 0, nage: 0, pli: 0, ombre: true } : null), uR = rq && { uM: rq.M, uGueule: rq.gueule, uNage: rq.nage, uPli: rq.pli }, av = V.norm(V.sub(s.cible, s.oeil));
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    // vaguelettes
    const o = new Float32Array(44 * 4); this.rides.forEach((r, i) => o.set([r.x, r.y, r.p, (r.f - r.w * s.t) % (2 * Math.PI)], i * 4));
    this.utilise('rides', { uO: o }); this.plein(this.fRides, this.nR, this.nR); gl.bindTexture(gl.TEXTURE_2D, this.tRides.t); gl.generateMipmap(gl.TEXTURE_2D);
    // sillage
    const zone = [s.centre[0], s.centre[2], 60];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSil); gl.viewport(0, 0, 1024, 1024); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (s.nS) { gl.bindVertexArray(this.vaoS); gl.bindBuffer(gl.ARRAY_BUFFER, this.bS); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dS, 0, s.nS * 4); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); this.utilise('sillage', { uZone: zone }); gl.drawArrays(gl.TRIANGLES, 0, s.nS); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); }
    // ombre du surfeur
    const lum = M.mul(M.ortho(3.4, 1, 260), M.vue(V.mad(s.corps, SOLEIL, 60), s.corps, [0, 1, 0])), os = new Float32Array(s.os.flat());
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fOmbre); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT);
    this.utilise('surfeurOmbre', { uVP: lum, uOs: os }); gl.bindVertexArray(this.vaoSurf); if (!s.cache) gl.drawElements(gl.TRIANGLES, this.nSurf, gl.UNSIGNED_INT, 0);
    if (rq?.ombre) { this.utilise('requinOmbre', { uVP: lum, ...uR }); gl.bindVertexArray(this.vaoReq); gl.drawElements(gl.TRIANGLES, this.nReq, gl.UNSIGNED_INT, 0); }
    // scène
    const com = { uVP: VP, uCam: s.oeil, uSoleil: SOLEIL, uCiel: this.tCiel, uT: s.t, uEcume: this.tEcume, uOmbre: this.tOmbre, uLum: lum };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMs); gl.viewport(0, 0, l, h); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); this.utilise('fond', { ...com, uInvVP: inv }); gl.bindVertexArray(this.vide); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
    if (!s.cache) { this.utilise('surfeur', { ...com, uOs: os, uMouille: s.mouille, uCligne: s.cligne || 0 }); gl.bindVertexArray(this.vaoSurf); gl.drawElements(gl.TRIANGLES, this.nSurf, gl.UNSIGNED_INT, 0); }
    if (rq) { this.utilise('requin', { ...com, ...uR }); gl.bindVertexArray(this.vaoReq); gl.drawElements(gl.TRIANGLES, this.nReq, gl.UNSIGNED_INT, 0); }
    const demi = Math.min(Math.PI, Math.atan(Math.tan(s.fov / 2) * ratio) + .35 + Math.abs(av[1]) * 1.4), recul = 4;
    this.utilise('eau', { ...com, uEventail: [Math.atan2(av[0], av[2]), demi, s.oeil[0] - av[0] * recul, s.oeil[2] - av[2] * recul], uRides: this.tRides, uSillage: this.tSil, uZone: zone, uRequin: rq?.eau || [0, 0, 0, 0] });
    gl.bindVertexArray(this.vaoEau); gl.drawElements(gl.TRIANGLES, this.nEau, gl.UNSIGNED_INT, 0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fMs); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fRes); gl.blitFramebuffer(0, 0, l, h, 0, 0, l, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    // embruns
    if (s.nE) {
      const z = V.mul(av, -1), dr = V.norm(V.cross(s.haut, z)), ha = V.cross(z, dr);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bE); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dE, 0, s.nE * 10); gl.enable(gl.BLEND);
      const passe = (f, l, h, uGenre) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, l, h); this.utilise('embruns', { ...com, uDroite: dr, uHaut: ha, uProf: this.tProf, uEcran: [l, h], uGenre }); gl.bindVertexArray(this.vaoE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.nE); };
      // la brume, floue par nature, est dessinée en demi-résolution (dans la première image du halo, encore libre) puis reportée sur la scène
      const B = this.halo[0]; gl.bindFramebuffer(gl.FRAMEBUFFER, B.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); passe(B.f, B.t.l, B.t.h, 0);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); this.utilise('copie', { uA: B.t }); this.plein(this.fImg, l, h);
      passe(this.fImg, l, h, 1); gl.disable(gl.BLEND);
    }
    // halo lumineux et rayons de soleil
    let src = this.tImg; for (const c of this.halo) { this.utilise('reduit', { uA: src, uPx: [.5 / c.t.l, .5 / c.t.h], uSeuil: 0 }); this.plein(c.f, c.t.l, c.t.h); src = c.t; }
    const ps = [0, 1, 3].map(i => VP[i] * SOLEIL[0] + VP[4 + i] * SOLEIL[1] + VP[8 + i] * SOLEIL[2]), face = Math.max(0, V.dot(av, SOLEIL));
    const soleil = ps[2] > .05 ? [ps[0] / ps[2] * .5 + .5, ps[1] / ps[2] * .5 + .5] : [.5, 2];
    this.utilise('rayons', { uA: this.halo[2].t, uS: [...soleil, .05 * lisse(.35, .9, face)] }); this.plein(this.ray.f, this.ray.t.l, this.ray.t.h);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = 5; i > 0; i--) { const a = this.halo[i], b = this.halo[i - 1]; this.utilise('agrandit', { uA: a.t, uPx: [.5 / a.t.l, .5 / a.t.h] }); this.plein(b.f, b.t.l, b.t.h); }
    gl.disable(gl.BLEND);
    this.utilise('finale', { uImg: this.tImg, uProf: this.tProf, uHalo: this.halo[0].t, uRayons: this.ray.t, uInvVP: inv, uAvant: this.avant || VP, uFlou: Math.min(2, .0125 / Math.max(s.dt, .004)), uT: s.t, uRatio: ratio, uChoc: s.choc || 0 });
    this.plein(null, l, h); this.avant = this.VP = VP;
  }
}
