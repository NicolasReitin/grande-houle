// La mer : une grande houle et cinq trains de vagues plus petits.
// Les mêmes formules servent à la physique (JS) et à l'image (GLSL) : le surfeur touche vraiment l'eau affichée.
const HOULE = [
  // longueur d'onde (m), hauteur (m), direction (degrés), pointu, asymétrie
  { L: 128, A: 13.5, dir: 4, b: 2.3, a: .5 },
  { L: 67, A: 2.1, dir: 40, b: 1.5, a: .3 },
  { L: 41, A: 1.05, dir: -33, b: 1.4, a: .3 },
  { L: 23, A: .5, dir: 63, b: 1.3, a: .2 },
  { L: 12.5, A: .27, dir: -52, b: 1.3, a: .2 },
  { L: 7.1, A: .15, dir: 17, b: 1.3, a: .2 },
].map((w, i) => {
  const k = 2 * Math.PI / w.L, d = w.dir * Math.PI / 180;
  let m = 0; // hauteur moyenne, retirée pour garder la mer autour de y = 0
  for (let j = 0; j < 256; j++) { const u = j / 256 * 2 * Math.PI; m += Math.exp(w.b * (Math.cos(u + w.a * (1 - Math.cos(u))) - 1)) / 256; }
  return { ...w, kx: Math.sin(d) * k, kz: Math.cos(d) * k, w: Math.sqrt(9.81 * k), m, ph: i * 1.7 };
});
const VAGUES_PHYSIQUE = 4; // les deux plus petites ne sont que visuelles

const ampleur = (x, z, t) => .7 + .3 * Math.sin(x * .0105 + z * .0037 + t * .045) * Math.cos(x * .0041 - z * .0058 + 1.3 - t * .03);
const phaseHoule = (x, z, t) => HOULE[0].kx * x + HOULE[0].kz * z - HOULE[0].w * t + .55 * Math.sin(x * .012 + z * .004);
function hauteur(x, z, t, n = VAGUES_PHYSIQUE) {
  let h = 0;
  for (let i = 0; i < n; i++) {
    const w = HOULE[i];
    const u = i ? w.kx * x + w.kz * z - w.w * t + w.ph : phaseHoule(x, z, t);
    h += w.A * (i ? 1 : ampleur(x, z, t)) * (Math.exp(w.b * (Math.cos(u + w.a * (1 - Math.cos(u))) - 1)) - w.m);
  }
  return h;
}
function normaleEau(x, z, t, e = .35) {
  return V.norm([hauteur(x - e, z, t) - hauteur(x + e, z, t), 2 * e, hauteur(x, z - e, t) - hauteur(x, z + e, t)]);
}

const f = x => { const s = x.toPrecision(8); return /[.e]/.test(s) ? s : s + '.'; };
const GLSL_VAGUES = `
const vec4 W[6]=vec4[6](${HOULE.map(w => `vec4(${[w.kx, w.kz, w.w, w.A].map(f)})`)});
const vec4 S[6]=vec4[6](${HOULE.map(w => `vec4(${[w.b, w.a, w.m, w.ph].map(f)})`)});
float ampleur(vec2 p,float t){return .7+.3*sin(p.x*.0105+p.y*.0037+t*.045)*cos(p.x*.0041-p.y*.0058+1.3-t*.03);}
// x : hauteur, yz : pente, w : phase de la grande houle (0 = crête). fw : taille du pixel sur l'eau.
vec4 houle(vec2 p,float t,int n,float fw){
  vec3 r=vec3(0);float u0=0.;
  for(int i=0;i<n;i++){
    vec4 w=W[i],s=S[i];vec2 g=w.xy;float A=w.w,u=dot(w.xy,p)-w.z*t+s.w;
    if(i==0){float q=p.x*.012+p.y*.004;u+=.55*sin(q);g+=.55*cos(q)*vec2(.012,.004);u0=u;A*=ampleur(p,t);}
    else{float q=fw*length(w.xy);A*=exp(-q*q*.35);}
    float c=cos(u),th=u+s.y*(1.-c),e=exp(s.x*(cos(th)-1.));
    r+=A*vec3(e-s.z,-s.x*sin(th)*e*(1.+s.y*sin(u))*g);
  }
  return vec4(r,atan(sin(u0),cos(u0)));
}`;
