// Tous les programmes graphiques du jeu.
const TETE = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DShadow;
`;
const PLEIN = TETE + `out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0,1);}`;

const CIEL = `
uniform sampler2D uCiel;uniform vec3 uSoleil;
const float PI=3.14159265;
const vec3 SOL=vec3(11.,8.1,5.3);
vec2 dirVersUv(vec3 d){return vec2(atan(d.x,-d.z)/(2.*PI)+.5,sqrt(max(asin(clamp(d.y,0.,1.)),0.)/(PI*.5)));}
vec4 ciel(vec3 d,float lod){vec2 u=dirVersUv(d);u.y=max(u.y,exp2(lod)*.6/1024.);return textureLod(uCiel,u,lod);}
`;

const SH = {};

// --- Ciel : atmosphère, cumulus volumétriques et îles, calculés une fois dans un panorama ---
SH.ciel = [PLEIN, TETE + `
in vec2 uv;out vec4 o;uniform sampler3D uBruit;uniform vec3 uSoleil;uniform int uPas;uniform float uJit;
const float PI=3.14159265,R=6371e3;
float n3(vec3 p){p=p-.5;vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture(uBruit,(i+f+.5)/64.).r;}
float fbm(vec3 p){return n3(p)*.5+n3(p*2.03+7.)*.25+n3(p*4.1+3.)*.125+n3(p*8.3+11.)*.0625;}
vec2 sph(vec3 ro,vec3 rd,float r){float b=dot(ro,rd),c=dot(ro,ro)-r*r,d=b*b-c;if(d<0.)return vec2(1e9,-1e9);d=sqrt(d);return vec2(-b-d,-b+d);}
vec3 atmosphere(vec3 rd,vec3 L){
  vec3 ro=vec3(0,R+30.,0),kr=vec3(5.5e-6,13.e-6,22.4e-6);float km=5e-6,len=sph(ro,rd,R+1e5).y,ds=len/20.;
  vec3 sr=vec3(0),sm=vec3(0);float or_=0.,om=0.;
  for(int i=0;i<20;i++){
    vec3 p=ro+rd*(float(i)+.5)*ds;float h=length(p)-R,hr=exp(-h/8e3)*ds,hm=exp(-h/1200.)*ds;or_+=hr;om+=hm;
    float dl=sph(p,L,R+1e5).y/6.,lr=0.,lm=0.;
    for(int j=0;j<6;j++){float g=length(p+L*(float(j)+.5)*dl)-R;lr+=exp(-g/8e3)*dl;lm+=exp(-g/1200.)*dl;}
    vec3 a=exp(-(kr*(or_+lr)+km*1.1*(om+lm)));sr+=hr*a;sm+=hm*a;
  }
  float m=dot(rd,L),g=.74,pr=3./(16.*PI)*(1.+m*m),pm=3./(8.*PI)*((1.-g*g)*(1.+m*m))/((2.+g*g)*pow(1.+g*g-2.*g*m,1.5));
  return 24.*(pr*kr*sr+pm*km*sm*vec3(1.,.9,.76));
}
const float BAS=1000.,HAUT=3600.;
float densite(vec3 p,bool fin){
  float hf=(length(p+vec3(0,R,0))-R-BAS)/(HAUT-BAS);if(hf<0.||hf>1.)return 0.;
  vec3 q=vec3(p.x+900.,0,p.z-2600.);
  float c=n3(q/6400.+3.)*.72+n3(q/2300.+9.)*.28;
  c=smoothstep(.52,.84,c);
  float d=c*1.15-hf*1.05-.06;d=min(d,hf*9.);
  if(d<-.35)return 0.;
  float b=1.-abs(n3(p/620.)*2.-1.),b2=1.-abs(n3(p/270.+5.)*2.-1.);
  d-=(1.-b)*.34+(1.-b2)*.16-.13;
  if(fin&&d>-.1)d-=(fbm(p/105.)-.45)*.24;
  return clamp(d*4.5,0.,1.);
}
float hg(float m,float g){return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*m,1.5));}
float ile(float az,float c,float l,float h,float s){float x=(az-c)/l;if(abs(x)>1.)return 0.;
  float b=pow(1.-x*x,1.6);return h*b*(.55+.75*n3(vec3(x*3.+s,s,0.))+.25*n3(vec3(x*11.+s,1.,s)))*smoothstep(1.,.8,abs(x));}
void main(){
  float az=(uv.x-.5)*2.*PI,el=uv.y*uv.y*PI*.5;
  vec3 rd=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)),L=uSoleil;
  vec3 col=atmosphere(rd,L);
  // l'horizon reçoit aussi de la lumière diffusée plusieurs fois : on le réchauffe
  float ho=exp(-max(rd.y,0.)*7.);col=mix(col,vec3(dot(col,vec3(.33)))*vec3(1.1,1.,.88),ho*.55);
  // voiles d'altitude
  if(rd.y>.02){vec2 q=rd.xz/(rd.y+.06);float c=fbm(vec3(q.x*.9+q.y*.3,q.y*3.2,2.)*1.6);c=smoothstep(.5,.8,c)*smoothstep(.03,.25,rd.y);col=mix(col,vec3(1.25,1.12,.98)+col*.4,c*.3);}
  float T=1.;vec3 S=vec3(0);
  vec3 ro=vec3(0,20.,0),C=ro+vec3(0,R,0);
  float a=sph(C,rd,R+BAS).y,b=sph(C,rd,R+HAUT).y;
  float pas=max((b-a)/float(uPas),45.);pas=min(pas,210.);
  float jit=fract(uJit+52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float t=a+pas*jit,m=dot(rd,L),phase=mix(hg(m,.72),hg(m,-.18),.42)+.035,prof=0.,poids=0.;
  if(a<52000.)for(int i=0;i<uPas;i++){
    if(T<.02||t>b)break;vec3 p=ro+rd*t;float d=densite(p,true);
    if(d>.001){
      float od=0.,s=45.;vec3 q=p;for(int j=0;j<6;j++){q+=L*s;od+=densite(q,j<2)*s;s*=1.75;}
      float hf=clamp((p.y-BAS)/(HAUT-BAS),0.,1.);
      float e=exp(-od*.0075)+.32*exp(-od*.0018);
      vec3 lum=vec3(15.,12.4,9.6)*e*phase*1.75*(1.-.55*exp(-d*pas*.05))+vec3(.30,.40,.58)*(.42+.75*hf);
      float dt=exp(-d*pas*.02);S+=T*(1.-dt)*lum;prof+=t*T*(1.-dt);poids+=T*(1.-dt);T*=dt;
    }
    t+=pas;
  }
  float ps=mix(.2,1.,smoothstep(.9997,.985,m));S*=ps;T=mix(1.,T,ps); // trouée devant le soleil
  if(poids>.001){float v=exp(-prof/poids/30000.);col=mix(col,S/max(1.-T,.001),(1.-T)*v);T=mix(1.,T,v);}
  // îles à l'horizon
  float h=max(max(ile(az,-.62,.13,.036,1.),ile(az,-.42,.06,.017,4.)),max(ile(az,.86,.2,.05,7.),ile(az,2.3,.24,.043,12.)));
  float i=smoothstep(-.0007,.0007,h-el);
  vec3 roche=mix(vec3(.07,.12,.19),vec3(.13,.17,.21),n3(vec3(az*60.,el*240.,3.)));
  vec3 brume=atmosphere(normalize(vec3(rd.x,.03,rd.z)),L);
  col=mix(col,mix(roche,brume*vec3(.95,1.,1.12),.42+.3*exp(-el*70.)),i);T*=1.-i;
  o=vec4(col,T);
}`];

SH.fond = [PLEIN, TETE + CIEL + `
in vec2 uv;out vec4 o;uniform mat4 uInvVP;uniform vec3 uCam;
void main(){vec4 q=uInvVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(q.xyz/q.w-uCam);
  vec4 c=ciel(d,0.);float m=dot(d,uSoleil);
  c.rgb+=vec3(60.,48.,34.)*smoothstep(.99965,.99988,m)*c.a+SOL*(.1*pow(max(m,0.),900.)+.02*pow(max(m,0.),60.));
  o=vec4(c.rgb,1.);}`];

// --- Vaguelettes : une texture répétable animée (hauteur, pentes) ---
SH.rides = [PLEIN, TETE + `
in vec2 uv;out vec4 o;uniform vec4 uO[44];
void main(){vec3 r=vec3(0);for(int i=0;i<44;i++){vec2 k=uO[i].xy;float a=6.2831853*dot(k,uv)+uO[i].w,s=uO[i].z,l=length(k)*6.2831853;
  float e=exp(sin(a)-1.);r+=s*vec3(e/l,e*cos(a)*k/length(k));}o=vec4(r,1.);}`];

// --- Motifs d'écume répétables : dentelle, bulles, bruit doux ---
SH.ecume = [PLEIN, TETE + `
in vec2 uv;out vec4 o;
vec2 h2(vec2 p,float n){p=mod(p,n);p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
float bn(vec2 p,float n){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h2(i,n).x,h2(i+vec2(1,0),n).x,f.x),mix(h2(i+vec2(0,1),n).x,h2(i+vec2(1,1),n).x,f.x),f.y);}
float fb(vec2 u,float n){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*bn(u*n,n);n*=2.;a*=.5;}return s;}
vec2 wor(vec2 p,float n){vec2 i=floor(p),f=p-i;float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=g+h2(i+g,n)-f;float d=dot(q,q);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}
void main(){
  vec2 w=vec2(fb(uv,6.),fb(uv+.37,6.))-.5;
  vec2 a=wor((uv+w*.13)*9.,9.),b=wor((uv+w*.1)*22.,22.),c=wor((uv+w*.05)*54.,54.);
  float l=(1.-smoothstep(0.,.32,a.y-a.x))*.6+(1.-smoothstep(0.,.34,b.y-b.x))*.42+(1.-smoothstep(0.,.4,c.y-c.x))*.2;
  float n=fb(uv+.2,5.);
  o=vec4(clamp(l*(.45+n),0.,1.),clamp(1.-c.x*1.2,0.,1.)*.6+fb(uv,32.)*.4,smoothstep(.2,.8,n),1.);}`];

// --- Sillage : bande d'écume vue de dessus, relue par le shader de l'eau ---
SH.sillage = [TETE + `
layout(location=0)in vec4 a;out vec2 q;uniform vec3 uZone;
void main(){q=a.zw;gl_Position=vec4((a.xy-uZone.xy)/uZone.z,0,1);}`, TETE + `
in vec2 q;out vec4 o;void main(){float x=abs(q.x);float f=smoothstep(1.,.55,x)*(.55+.45*smoothstep(.2,.8,x));o=vec4(f*q.y,smoothstep(1.,0.,x)*q.y,0,1);}`];

// --- Eau ---
SH.eau = [TETE + GLSL_VAGUES + `
layout(location=0)in vec2 a;uniform mat4 uVP;uniform vec3 uCam,uSoleil;uniform vec4 uEventail;uniform float uT;
out vec3 P;out float vOmbre;out float vD;
void main(){
  float r=.5*(exp(a.y*log(9000./.5+1.))-1.),an=uEventail.x+a.x*uEventail.y;
  vec2 p=uEventail.zw+vec2(sin(an),cos(an))*r;
  float att=1.-smoothstep(1300.,4800.,r);
  vec4 w=houle(p,uT,6,r*.004);P=vec3(p.x,w.x*att,p.y);vD=r;
  float s=1.;if(r<1500.){float d=5.;for(int i=0;i<(LEGER?4:8);i++){vec3 q=P+uSoleil*d;float h=houle(q.xz,uT,3,0.).x-q.y;s=min(s,1.-h/(d*.07+.4));d*=LEGER?2.3:1.55;}}
  vOmbre=clamp(s,0.,1.);
  gl_Position=uVP*vec4(P,1);
}`, TETE + GLSL_VAGUES + CIEL + `
in vec3 P;in float vOmbre;in float vD;out vec4 o;
uniform vec3 uCam;uniform float uT;uniform sampler2D uRides,uEcume,uSillage;uniform sampler2DShadow uOmbre;uniform mat4 uLum;uniform vec3 uZone;uniform vec4 uRequin; // x, z, cap, force
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
void main(){
  vec2 p=P.xz;vec3 V=uCam-P;float dist=length(V);V/=dist;
  float fw=max(length(dFdx(p)),length(dFdy(p))),att=1.-smoothstep(1300.,4800.,vD);
  vec4 w=houle(p,uT,6,fw*1.5);vec2 g=w.yz*att;
  float E=ampleur(p,uT),u=w.w,cr=clamp((w.x+3.)/13.,0.,1.);
  mat2 r1=mat2(.8,.6,-.6,.8);
  vec3 d1=texture(uRides,p/43.).xyz,d2=texture(uRides,r1*p/11.3+.3).xyz,d3=texture(uRides,(p*r1)/3.1).xyz;
  float force=.75+.5*cr;
  vec2 gd=(d1.yz+(d2.yz*r1)*.85+(r1*d3.yz)*.55)*force*mix(1.,.35,smoothstep(200.,2500.,dist));
  // sillage laissé par la planche
  vec2 su=(p-uZone.xy)/uZone.z*.5+.5;float sil=0.;
  if(all(greaterThan(su,vec2(.002)))&&all(lessThan(su,vec2(.998)))){sil=texture(uSillage,su).r;
    vec2 e=vec2(1.5/1024.,0);gd+=vec2(texture(uSillage,su-e).g-texture(uSillage,su+e).g,texture(uSillage,su-e.yx).g-texture(uSillage,su+e.yx).g)*1.1;}
  vec3 N=normalize(vec3(-g.x-gd.x,1.,-g.y-gd.y)),NM=normalize(vec3(-g.x,1.,-g.y));
  if(dot(N,V)<.02)N=normalize(N+V*(.04-dot(N,V)));
  vec3 L=uSoleil;float nl=max(dot(N,L),0.),nv=max(dot(N,V),.001);
  // ombre portée du surfeur
  vec4 lp=uLum*vec4(P,1);float om=1.;vec3 lq=lp.xyz*.5+.5;
  if(all(greaterThan(lq.xy,vec2(0.01)))&&all(lessThan(lq.xy,vec2(.99)))){om=0.;for(int i=0;i<9;i++)om+=texture(uOmbre,vec3(lq.xy+vec2(i%3-1,i/3-1)*.0022,lq.z-.0002));om/=9.;}
  float sol=vOmbre*vOmbre*(3.-2.*vOmbre),lum=sol*om;
  // reflet du ciel
  float rug=mix(.11,.3,smoothstep(20.,1500.,dist));
  float F=.02+.98*pow(1.-nv,5.)/(1.+rug*4.);
  vec3 Rf=reflect(-V,N);Rf.y=abs(Rf.y)+.015;Rf=normalize(Rf);
  vec3 refl=ciel(Rf,mix(2.5,5.,rug*3.)).rgb;refl*=mix(.72,1.,sol);
  // lumière qui traverse la vague
  vec3 amb=textureLod(uCiel,vec2(.5,.75),7.).rgb;
  float contre=pow(max(dot(L,-V),0.),3.);
  float mince=smoothstep(.35,1.,cr)*exp(-pow((u-.12)/.75,2.));
  vec3 eau=vec3(.005,.046,.07)*(amb*2.5+.9*sol)+vec3(.0,.036,.046)*(.35+.65*sol)*pow(max(dot(NM,V),0.),1.2);
  eau+=vec3(.015,.34,.32)*mince*(.22+1.5*contre)*(.35+.65*max(0.,.6-.5*dot(L,NM)))*om;
  eau+=vec3(.01,.12,.12)*max(d1.x+d2.x*.3-.06,0.)*2.*(.3+contre)*sol;
  // silhouette du requin sous la surface
  if(uRequin.w>0.){vec2 d=p-uRequin.xy,k=vec2(sin(uRequin.z),cos(uRequin.z));float l=dot(d,k),t=dot(d,vec2(k.y,-k.x));eau*=1.-.82*uRequin.w*smoothstep(1.25,.4,length(vec2(t/(.7*(.3+.7*smoothstep(-2.6,.5,l))),l/2.7)));}
  // soleil
  vec3 H=normalize(L+V);float a=rug*rug+.012;a=mix(a,.12,smoothstep(100.,1200.,dist));
  float spec=ggx(max(dot(N,H),0.),a)*nl*.25/max(nv*.6+.25,.1);
  vec3 c=mix(eau,refl,F)+SOL*min(spec,14.)*(.02+.98*pow(1.-max(dot(H,V),0.),5.))*lum;
  // écume : crêtes qui déferlent, traînées sur la face, sillage
  vec3 e1=texture(uEcume,p/vec2(17.,24.)+vec2(0,uT*.006)).rgb,e2=texture(uEcume,p/vec2(6.3,8.7)).rgb,e4=LEGER?vec3(0):texture(uEcume,(p*r1)/1.9).rgb,e3=texture(uEcume,p/vec2(9.,41.)+vec2(.3,uT*.02)).rgb,eg=texture(uEcume,p/190.).rgb;
  float gros=smoothstep(.66,.9,E+(eg.b-.5)*.3);
  float cov=gros*(exp(-pow((u-.12)/.26,2.))*1.05+(u<.12?exp((u-.12)*1.05)*.62:0.))*att;
  cov+=.27*eg.b+.1*smoothstep(.1,.35,d1.x)+smoothstep(.45,1.,cr)*.12;
  float face=smoothstep(1.7,.2,u)*smoothstep(-.1,.3,u);
  float motif=mix(e1.r*.6+e2.r*.55,e3.r*.75+e2.r*.4,face)+e2.g*.16;
  float pres=LEGER?0.:1.-smoothstep(6.,45.,dist);motif+=(e4.r*.5+e4.g*.35-.33)*pres*.5;
  cov=clamp(cov,0.,1.05);
  float ec=smoothstep(1.-cov,1.42-cov,motif)*smoothstep(0.,.25,cov);
  float em=clamp(sil*1.15,0.,1.);ec=max(ec,smoothstep(.95-em,1.25-em,e2.r*.6+e2.g*.45)*smoothstep(0.,.15,em));
  ec*=mix(1.,.55,smoothstep(150.,1800.,dist));
  vec3 NE=normalize(N+vec3(e2.g-.5,0,e2.r-.5)*.5);
  vec3 ecl=vec3(.86,.9,.92)*(SOL*.3*(max(dot(NE,L),0.)*.75+.16)*lum+amb*1.25+vec3(.04,.09,.1));
  ecl*=.72+.4*mix(e2.g,e4.g,pres*.6);
  c=mix(c,ecl,clamp(ec,0.,1.)*.93);
  // brume
  vec3 vd=normalize(vec3(-V.x,.012,-V.z));float br=1.-exp(-pow(dist/3300.,1.25));
  c=mix(c,ciel(vd,3.).rgb,br);
  o=vec4(c,1.);
}`];

// --- Surfeur et planche (maillage unique déformé par 21 os) ---
const SURF_V = TETE + `
layout(location=0)in vec3 a;layout(location=1)in vec3 n;layout(location=2)in vec4 b;layout(location=3)in vec4 w;
uniform mat4 uVP;uniform mat4 uOs[21];out vec3 P,N,Q;flat out int vPl;
void main(){ivec4 i=ivec4(b+.5);mat4 m=uOs[i.x]*w.x+uOs[i.y]*w.y+uOs[i.z]*w.z+uOs[i.w]*w.w;
  vec4 p=m*vec4(a,1);P=p.xyz;N=mat3(m)*n;Q=a;vPl=i.x==13?1:i.x==20?2:0;gl_Position=uVP*p;}`;
SH.surfeurOmbre = [SURF_V, TETE + `void main(){}`];
SH.surfeur = [SURF_V, TETE + CIEL + `
in vec3 P,N,Q;flat in int vPl;out vec4 o;uniform vec3 uCam;uniform sampler2DShadow uOmbre;uniform mat4 uLum;uniform sampler2D uEcume;uniform float uMouille,uCligne;
// Naissance des cheveux selon l'angle autour de la tête.
float lisiere(float a){a=abs(a);float y=mix(1.752,1.736,smoothstep(.5,.85,a));y=mix(y,1.696,smoothstep(.85,1.2,a));y=mix(y,1.715,smoothstep(1.35,1.5,a));y=mix(y,1.65,smoothstep(1.75,2.1,a));return mix(y,1.604,smoothstep(2.1,2.6,a));}
// Détails du visage, peints d'après la position au repos (en mètres).
void visage(inout vec3 alb,inout float rug,inout float peau,vec3 t){
  float x=abs(Q.x),y=Q.y,z=Q.z,av=smoothstep(.03,.055,z),px=max(length(fwidth(Q))*.7,.00012);
  vec3 g=texture(uEcume,Q.xy*vec2(9.,9.)+Q.z*7.).rgb;
  alb*=.95+.1*g.b;
  float rouge=exp(-dot(vec2(x-.04,y-1.664),vec2(x-.04,y-1.664))/.00032)*.5+exp(-dot(vec2(x,y-1.655),vec2(x,y-1.655))/.00012)*.55; // joues et nez
  rouge=max(rouge*av,smoothstep(.071,.077,x)*smoothstep(1.62,1.64,y)*.6);alb*=mix(vec3(1),vec3(1.05,.82,.76),rouge);
  // barbe de deux jours
  float barbe=smoothstep(1.652,1.632,y)*smoothstep(1.578,1.594,y)*smoothstep(-.012,.02,z);barbe=max(barbe,smoothstep(.0135,.0,abs(y-1.6385))*smoothstep(.03,.02,x)*av*.9);
  alb=mix(alb,alb*vec3(.55,.53,.56),barbe*(.62+.38*g.g));
  alb*=1.-.4*smoothstep(1.605,1.585,y)*smoothstep(.075,.03,z)*smoothstep(1.53,1.56,y); // ombre sous le menton
  // racines des cheveux, fondues dans la peau
  float az=atan(Q.x,z+.016),br=texture(uEcume,vec2(az*4.5,y*3.)).g,rac=smoothstep(-.008,.007,y-lisiere(az)+(br-.5)*.014)*step(x,.0775);
  alb=mix(alb,vec3(.13,.075,.036)*(.7+.6*br),rac*.92);
  // yeux
  vec2 e=vec2(x-.0315,y-1.691);e.y-=e.x*.09;float u=e.x/.0156,ouv=1.-uCligne;
  alb*=1.-.3*exp(-(e.x*e.x/.00026+pow(e.y-.0035,2.)/.00009))*av; // creux de l'orbite
  if(z>.05&&abs(u)<1.25){
    float a=max(1.-u*u,0.),hy=.0049*pow(a,.7)*mix(1.,-.35,uCligne)-.0004,by=-.0039*pow(a,.62);
    float dans=smoothstep(-px,px,min(hy-e.y,e.y-by))*step(abs(u),1.);
    float r=length(e-vec2(0.,.0003));
    vec3 oeil=vec3(.38,.36,.345)*(1.-.35*smoothstep(.5,1.,abs(u)));oeil=mix(oeil,vec3(.55,.22,.18),smoothstep(-.8,-1.,u));
    float ang=atan(e.y,e.x),fib=.8+.35*texture(uEcume,vec2(ang*.6,r*18.)).g;
    vec3 iris=mix(vec3(.045,.11,.14),vec3(.12,.20,.18),smoothstep(.0056,.0026,r))*fib;iris*=1.-.75*smoothstep(.0048,.0060,r);
    oeil=mix(oeil,iris,smoothstep(px,-px,r-.0060));oeil=mix(oeil,vec3(.008),smoothstep(px,-px,r-.0025));
    oeil*=mix(.45,1.,smoothstep(0.,.0028,hy-e.y)); // ombre de la paupière
    oeil+=vec3(.4)*smoothstep(.0011+px,.0011-px,length(e-vec2(-.0018,.0024)))*step(.0008,hy-e.y);
    alb=mix(alb,oeil,dans);peau*=1.-dans;rug=mix(rug,.2,dans);
    float bord=step(abs(u),1.12);
    float cils=smoothstep(.0011+px,.0004,abs(e.y-hy-.0004))*bord;alb=mix(alb,vec3(.035,.02,.014),cils*.92);
    alb=mix(alb,vec3(.2,.09,.06),smoothstep(.0007+px,.0002,abs(e.y-by+.0002))*bord*.55);
    alb*=1.-.35*smoothstep(.0012+px,.0002,abs(e.y-.0032-.0050*pow(max(1.-u*u*.75,0.),.75)))*step(abs(u),1.12)*(1.-dans); // pli de la paupière
  }
  // sourcils
  float sx=(x-.0125)/.0345;if(z>.04&&sx>-.1&&sx<1.1){
    float cy=1.7075+.0052*sin(clamp(sx,0.,1.)*2.35)-.0012,ep=mix(.0040,.0015,smoothstep(.45,1.,sx))*smoothstep(-.06,.12,sx);
    float poil=texture(uEcume,vec2(Q.x*16.+y*22.*sign(Q.x),y*7.)).g,s=smoothstep(ep+.0012,ep-.0010,abs(y-cy)+(poil-.5)*.0022)*smoothstep(1.05,.9,sx);
    alb=mix(alb,vec3(.085,.047,.026),s*.93);}
  // bouche
  float m=x/.0228;if(z>.05&&m<1.1&&abs(y-1.6262)<.014){
    float a=max(1.-m*m,0.),pli=1.6257+.0024*m*m,hy=pli+.0066*a*(1.-.24*exp(-pow(x/.0036,2.))),by=pli-.0082*pow(a,.8);
    float l=smoothstep(-.0006-px,.0006+px,min(hy-y,y-by))*step(m,1.);alb=mix(alb,vec3(.37,.135,.105)*(y>pli?.86:1.05)*(.9+.2*g.g),l*.78);rug=mix(rug,.38,l);
    alb*=1.-.78*smoothstep(.0009+px,.0002,abs(y-pli))*smoothstep(1.08,.95,m);
    alb*=1.-.22*exp(-pow((y-1.6115)/.0035,2.))*smoothstep(.9,.2,m);}
  // narines
  alb*=1.-.88*smoothstep(.0046,.0026,length((vec3(x,y,z)-vec3(.0056,1.6463,.0955))*vec3(1.,1.15,.8)));
  alb*=1.-.45*smoothstep(.0125,.004,length((vec3(x,y,z)-vec3(.0795,1.6845,-.0155))*vec3(.8,.62,1.)));
}
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
void main(){
  vec3 n=normalize(N),V=normalize(uCam-P),L=uSoleil;n-=2.*V*min(dot(n,V),0.);float occ=1.;
  vec3 alb;float rug=.45,peau=0.,f0=.04;vec3 t=texture(uEcume,Q.xy*2.3+Q.z).rgb;
  if(vPl==1){
    float z=Q.z,x=abs(Q.x);rug=.16;
    bool dessus=Q.y>.0+.115*pow(max(z,0.)/.95,2.5)+.035*pow(max(-z,0.)/.95,2.);
    if(dessus){
      alb=vec3(.9,.88,.82);
      float nez=smoothstep(.34,.92,z+.25*x);alb=mix(alb,vec3(.78,.045,.025),nez);
      alb=mix(alb,vec3(.74,.05,.03),step(z,-.62));
      alb=mix(alb,vec3(.95,.42,.1),step(.0,z-.27+x*.5)*step(z-.31+x*.5,0.));
      if(x<.006)alb*=.45;
      if(z<-.42&&z>-.86&&x<.17){alb=vec3(.035);rug=.8;alb*=.7+.6*step(.5,fract(z*24.))*step(.3,fract(Q.x*30.));}
    }else{
      alb=vec3(.10,.035,.03);float m=texture(uEcume,Q.xz*vec2(1.1,.8)).r;alb=mix(alb,vec3(.8,.78,.72),smoothstep(.42,.5,m)*.7);
      alb=mix(alb,vec3(.8,.05,.03),smoothstep(.55,.9,z));
    }
  }else if(vPl==2){
    // cheveux : mèches décolorées par le sel, racines sombres
    // fibres peignées du front vers la nuque : angle autour de la corde qui relie ces deux points
    vec3 c=normalize(Q-vec3(0,1.722,-.016)),w=c-vec3(0,.49,.872);float ph=atan(w.x,dot(w,vec3(0,.5886,-.8084)))/6.28318,th=dot(c,vec3(0,-.8084,-.5886))*1.2;
    float m=texture(uEcume,vec2(ph*7.,th*.05)).g*.5+texture(uEcume,vec2(ph*17.+.3,th*.09)).g*.5;
    float h=length((Q-vec3(0,1.722,-.016))/vec3(.0775,.0835,.0965))-1.;
    alb=mix(vec3(.10,.055,.026),vec3(.50,.335,.175),smoothstep(.3,.7,m)*.6+.4*smoothstep(.06,.24,h));alb=mix(alb*.55,alb,smoothstep(.02,.12,h));alb*=mix(1.,.72,uMouille);rug=.62;
  }else{
    peau=1.;alb=vec3(.56,.31,.19)*(.93+.14*t.b);rug=mix(.56,.4,uMouille);
    float y=Q.y,x=abs(Q.x);
    // pectoraux, abdominaux, colonne : ombres peintes légères
    if(Q.z>.02&&y>1.06&&y<1.3&&x<.075)alb*=1.-.16*(1.-smoothstep(.0,.007,min(x,abs(fract((y-1.06)/.075)-.5)*.075)));
    if(Q.z<-.03&&y>1.02&&y<1.45)alb*=1.-.2*(1.-smoothstep(0.,.014,x));
    if(y<1.035-.02*step(0.,Q.z)&&y>.585&&x<.32){peau=0.;rug=.75;alb=vec3(.022,.028,.04);
      float m=texture(uEcume,vec2(Q.x+Q.z,y)*1.4).r;alb=mix(alb,vec3(.75,.2,.09),smoothstep(.5,.56,m)*.85);
      if(y>.995)alb=vec3(.75,.72,.66);if(y<.6)alb=vec3(.75,.72,.66);}
    vec3 ais=(vec3(x,y,Q.z)-vec3(.172,1.335,0.))*vec3(1.,1.,.6);occ=1.-.6*exp(-dot(ais,ais)/.0022);alb*=mix(vec3(1),vec3(occ,occ*occ,occ*occ),.8); // creux de l'aisselle
    if(y>1.5){visage(alb,rug,peau,t);occ*=1.-.85*smoothstep(1.615,1.595,y)*smoothstep(1.535,1.56,y)*smoothstep(-.01,.03,Q.z);}
  }
  vec4 lp=uLum*vec4(P+n*.02,1);vec3 lq=lp.xyz*.5+.5;float om=0.;for(int i=0;i<9;i++)om+=texture(uOmbre,vec3(lq.xy+vec2(i%3-1,i/3-1)*.0011,lq.z-.00012));om/=9.;
  float nl=dot(n,L);vec3 dif=mix(vec3(max(nl,0.)),max((nl+vec3(.35,.14,.07))/(1.+vec3(.35,.14,.07)),0.),peau);
  vec3 haut=textureLod(uCiel,vec2(.5,.75),7.).rgb,hor=ciel(normalize(vec3(n.x,.12,n.z)),6.).rgb,bas=vec3(.03,.13,.15);
  vec3 amb=mix(mix(bas,hor*.75,smoothstep(-1.,.1,n.y)),haut*1.5+.05,smoothstep(0.,1.,n.y));
  vec3 c=alb*(SOL*mix(.36,.27,peau)*dif*mix(om,1.,.06)+amb*1.05);
  vec3 H=normalize(L+V);float F=f0+(1.-f0)*pow(1.-max(dot(n,V),0.),5.);F*=occ*occ;
  c+=SOL*min(ggx(max(dot(n,H),0.),rug*rug),9.)*max(nl,0.)*om*(vPl==2?.016:mix(.045,.026,peau));
  c+=ciel(normalize(vec3(reflect(-V,n).x,abs(reflect(-V,n).y)+.02,reflect(-V,n).z)),mix(3.,7.,rug)).rgb*F*(1.-rug*.8)*(vPl==1?1.:mix(.3,.38,peau));
  c+=SOL*.05*peau*pow(1.-max(dot(n,V),0.),3.)*max(dot(L,-V)*.6+.4,0.)*alb*4.;
  o=vec4(c,0.);
}`];

// --- Requin : la nage et la gueule sont calculées sommet par sommet, sans squelette ---
const REQ_V = TETE + `
layout(location=0)in vec3 a;layout(location=1)in vec3 n;layout(location=2)in vec4 m;
uniform mat4 uVP,uM;uniform float uGueule,uNage,uPli;out vec3 P,N,Q;out vec3 vMat;
void tour(inout vec3 p,inout vec3 q,vec2 c,float t){float s=sin(t),k=cos(t);vec2 d=p.yz-c;p.yz=c+vec2(d.x*k-d.y*s,d.x*s+d.y*k);q.yz=vec2(q.y*k-q.z*s,q.y*s+q.z*k);}
void main(){
  vec3 p=a,q=n;
  tour(p,q,vec2(-.16,1.42),(uGueule-.45)*m.x);
  tour(p,q,vec2(.1,1.05),-.3*uGueule*smoothstep(1.,1.6,a.z)*(1.-.55*m.x)); // le museau se relève quand la gueule s'ouvre
  float t=clamp((1.3-p.z)/4.,0.,1.),am=.015+.34*t*t,ph=uNage+p.z*1.35;
  float pente=am*1.35*cos(ph)-.17*t*sin(ph)-uPli*t*.5;
  p.x+=am*sin(ph)+uPli*t*t;q=normalize(vec3(q.x-0.,q.y,q.z-pente*q.x));
  vec4 w=uM*vec4(p,1);P=w.xyz;N=mat3(uM)*q;Q=a;vMat=m.yzw;gl_Position=uVP*w;}`;
SH.requinOmbre = [REQ_V, TETE + `void main(){}`];
SH.requin = [REQ_V, TETE + CIEL + `
in vec3 P,N,Q,vMat;out vec4 o;uniform vec3 uCam;uniform sampler2DShadow uOmbre;uniform mat4 uLum;uniform sampler2D uEcume;
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
void main(){
  vec3 n=normalize(N),V=normalize(uCam-P),L=uSoleil;n-=2.*V*min(dot(n,V),0.);
  vec3 g=texture(uEcume,Q.zy*vec2(.55,.8)+Q.x*.3).rgb,h=texture(uEcume,Q.zy*vec2(2.1,2.6)+Q.x).rgb;float x=abs(Q.x),occ=vMat.z,rug=.42,px=max(length(fwidth(Q))*.7,.0004);
  // dos ardoise, ventre clair, limite irrégulière
  float lim=-.1+.06*smoothstep(1.2,2.2,Q.z)+.1*smoothstep(-.6,-1.8,Q.z)+(g.b-.5)*.22+(h.r-.3)*.05;
  float dos=smoothstep(-.035,.035,Q.y-lim);if(x>.56)dos=smoothstep(-.02,.02,n.y);
  vec3 alb=mix(vec3(.60,.61,.58),mix(vec3(.105,.135,.155),vec3(.19,.215,.225),g.g*.6+h.b*.25),dos);
  alb*=.86+.28*h.b;
  if(x>.56)alb=mix(alb,vec3(.035,.04,.045),smoothstep(1.05,1.3,x)); // pointe des pectorales
  float cic=smoothstep(.62,.7,texture(uEcume,Q.zy*vec2(.9,2.4)+.6).r);alb=mix(alb,vec3(.42,.42,.40),cic*.35*dos); // cicatrices
  // ouïes
  float br=0.;if(Q.z>.88&&Q.z<1.34&&Q.y>-.27&&Q.y<.13&&x>.2&&x<.6){float u=(Q.z+.10*pow((Q.y+.06)/.2,2.)*.35-.9)/.088,k=abs(fract(u)-.5)*.088;br=smoothstep(.011+px,.003,k)*smoothstep(-.27,-.2,Q.y)*smoothstep(.13,.07,Q.y);}
  alb*=1.-.85*br;occ*=1.-.5*br;
  // oeil noir et narine
  vec2 e=vec2(Q.z-1.93,Q.y-.075);float oe=length(e);
  if(x>.12){alb*=1.-.45*smoothstep(.075,.04,oe);float d=smoothstep(.036+px,.036-px,oe);alb=mix(alb,vec3(.004),d);rug=mix(rug,.09,d);}
  alb*=1.-.8*smoothstep(.022,.012,length(vec2(Q.z-2.27,Q.y+.02)*vec2(.7,1.)))*step(.05,x);
  // chair de la gueule et dents
  float ch=vMat.y*(1.-vMat.x);alb=mix(alb,vec3(.42,.07,.065)*(.8+.4*h.g),ch);rug=mix(rug,.25,ch);
  float lev=smoothstep(.02,.3,vMat.y)*smoothstep(.7,.3,vMat.y);alb=mix(alb,vec3(.55,.2,.18),lev*.6*(1.-vMat.x));
  if(vMat.x>.5){alb=vec3(.86,.83,.74);rug=.22;}
  vec4 lp=uLum*vec4(P+n*.03,1);vec3 lq=lp.xyz*.5+.5;float om=1.;
  if(all(greaterThan(lq.xy,vec2(.01)))&&all(lessThan(lq.xy,vec2(.99)))){om=0.;for(int i=0;i<9;i++)om+=texture(uOmbre,vec3(lq.xy+vec2(i%3-1,i/3-1)*.0016,lq.z-.0004));om/=9.;}
  float nl=max(dot(n,L),0.);om=mix(om,om*occ,.9);
  vec3 haut=textureLod(uCiel,vec2(.5,.75),7.).rgb,hor=ciel(normalize(vec3(n.x,.12,n.z)),6.).rgb,bas=vec3(.03,.13,.15);
  vec3 amb=mix(mix(bas,hor*.75,smoothstep(-1.,.1,n.y)),haut*1.5+.05,smoothstep(0.,1.,n.y))*occ;
  vec3 c=alb*(SOL*.34*nl*om+amb*1.1);
  float F=(.04+.96*pow(1.-max(dot(n,V),0.),5.))*occ;vec3 H=normalize(L+V),r=reflect(-V,n);
  c+=SOL*min(ggx(max(dot(n,H),0.),rug*rug),9.)*nl*om*.055;
  c+=ciel(normalize(vec3(r.x,abs(r.y)+.02,r.z)),mix(3.,7.,rug)).rgb*F*(1.-rug*.6)*.6;
  o=vec4(c,0.);
}`];

// --- Embruns ---
// Deux passes : la brume (uGenre 0) en demi-résolution, les gouttes (uGenre 1) en pleine résolution. Ce qui est transparent n'est pas dessiné.
SH.embruns = [TETE + CIEL + `
layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec2 c;
uniform mat4 uVP;uniform vec3 uDroite,uHaut,uCam;uniform float uGenre;out vec2 q;out vec4 v;out vec3 P;out float Z;flat out vec3 amb;
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=k;vec3 p=a.xyz;
  float z=(uVP*vec4(p,1)).w,vis=b.w*(c.y<.5?smoothstep(1.+a.w*1.2,3.+a.w*4.,z):smoothstep(1.2,3.6,z)); // s'efface tout près de la caméra
  v=vec4(vis,c.y,c.x,a.w);P=p;Z=z;amb=vec3(0);gl_Position=vec4(0,0,2,1);if(vis<.0008||abs(c.y-uGenre)>.5)return;
  if(c.y<.5){float s=sin(c.x),t=cos(c.x);k=vec2(k.x*t-k.y*s,k.x*s+k.y*t);p+=(uDroite*k.x+uHaut*k.y)*a.w;}
  else{vec3 d=normalize(b.xyz+1e-4),e=normalize(cross(d,uCam-p));p+=e*k.x*a.w+d*k.y*a.w*(1.+length(b.xyz)*.22);}
  P=p;gl_Position=uVP*vec4(p,1);Z=gl_Position.w;amb=textureLod(uCiel,vec2(.5,.75),7.).rgb;}`, TETE + CIEL + `
in vec2 q;in vec4 v;in vec3 P;in float Z;flat in vec3 amb;out vec4 o;uniform sampler2D uProf,uEcume;uniform vec3 uCam;uniform vec2 uEcran;
float lin(float z){return 2.*.15*12000./(12000.15-(z*2.-1.)*(12000.-.15));}
void main(){
  float r=dot(q,q);if(r>1.)discard;float a=1.-r;
  float dz=lin(texture(uProf,gl_FragCoord.xy/uEcran).r)-Z;
  if(dz<0.)discard;
  if(v.y<.5){float n=texture(uEcume,q*.21+v.z*.37).b*.65+texture(uEcume,q*.5+v.z).g*.5;a=a*a*smoothstep(.25,.85,n*(.55+a*.7));a*=clamp(dz/(v.w*.6),0.,1.);}
  a*=v.x;
  vec3 d=normalize(P-uCam);float m=max(dot(d,uSoleil),0.);
  vec3 c=vec3(.9,.94,.96)*(SOL*(.17+.3*pow(m,5.))+amb*1.2);
  o=vec4(c*a,a);}`];
SH.copie = [PLEIN, TETE + `in vec2 uv;out vec4 o;uniform sampler2D uA;void main(){o=texture(uA,uv);}`];

// --- Image finale ---
SH.reduit = [PLEIN, TETE + `in vec2 uv;out vec4 o;uniform sampler2D uA;uniform vec2 uPx;uniform float uSeuil;
void main(){vec3 c=texture(uA,uv).rgb*4.;for(int i=0;i<4;i++)c+=texture(uA,uv+uPx*(vec2(i&1,i>>1)*2.-1.)).rgb;c/=8.;c=min(c,vec3(24.));
  if(uSeuil>0.){float l=max(c.r,max(c.g,c.b));c*=max(l-uSeuil,0.)/max(l,.001);}o=vec4(c,1);}`];
SH.agrandit = [PLEIN, TETE + `in vec2 uv;out vec4 o;uniform sampler2D uA;uniform vec2 uPx;
void main(){vec3 c=vec3(0);for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;c+=texture(uA,uv+uPx*d).rgb*2.+texture(uA,uv+uPx*2.*vec2(d.x*float(i%3==0),d.y*float(i%3!=0))).rgb;}o=vec4(c/12.,1);}`];
SH.rayons = [PLEIN, TETE + `in vec2 uv;out vec4 o;uniform sampler2D uA;uniform vec3 uS;
void main(){vec3 c=vec3(0);vec2 d=(uS.xy-uv)/40.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 p=uv+d*j;float w=1.;
  for(int i=0;i<36;i++){c+=min(texture(uA,p).rgb,vec3(3.))*w;w*=.965;p+=d;}o=vec4(c/36.*uS.z,1);}`];
SH.finale = [PLEIN, TETE + `in vec2 uv;out vec4 o;
uniform sampler2D uImg,uProf,uHalo,uRayons;uniform mat4 uInvVP,uAvant;uniform float uFlou,uT,uRatio,uChoc;
void main(){
  vec4 m=texture(uImg,uv);vec3 c=m.rgb;
  float z=texture(uProf,uv).r;vec4 w=uInvVP*vec4(vec3(uv,z)*2.-1.,1);w/=w.w;vec4 q=uAvant*vec4(w.xyz,1);
  vec2 v=(uv-(q.xy/q.w*.5+.5))*uFlou;float l=length(v);v*=min(1.,.05/max(l,1e-5));
  if(m.a>.5&&l>.0008){float n=1.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uT*37.,vec2(.06711056,.00583715))))-.5;
    int nb=LEGER?5:11;for(int i=0;i<nb;i++){vec4 s=texture(uImg,uv+v*((float(i)+j)/float(nb-1)-.5));float k=step(.6,s.a);c+=s.rgb*k;n+=k;}c/=n;}
  c=mix(c,texture(uHalo,uv).rgb/6.,.17)+texture(uRayons,uv).rgb;
  c*=.5;c*=vec3(1.035,1.,.965);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
  float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,1.24);
  c=mix(c,c*c*(3.-2.*c),.32);
  vec2 e=(uv-.5)*vec2(min(uRatio,1.),1.);c*=1.-dot(e,e)*.55;
  c=mix(c,vec3(.75,.88,.9),uChoc);
  c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;
  o=vec4(c,1);}`];
