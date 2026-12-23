// Sons entièrement synthétisés : mer, vent, glisse, éclaboussures, carillons.
const Son = {
  ctx: null, muet: false,
  demarre() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(), g = this.sortie = c.createGain(); g.gain.value = this.muet ? 0 : .8; g.connect(c.destination);
    const b = this.bruit = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let r = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; r = r * .97 + w * .12; d[i] = r * .6 + w * .25; }
    const voie = (type, freq, q) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(); s.buffer = b; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; v.gain.value = 0; s.connect(f).connect(v).connect(g); s.start(0, Math.random() * 3); return { f: f.frequency, g: v.gain }; };
    this.mer = voie('lowpass', 420, .4); this.vent = voie('bandpass', 700, .8); this.glisse = voie('highpass', 1800, .3);
  },
  regle(vitesse, sol, carre, crete) {
    if (!this.ctx) return; const t = this.ctx.currentTime, p = (a, v) => a.setTargetAtTime(v, t, .09);
    p(this.mer.g, .34 + crete * .25); p(this.mer.f, 330 + crete * 500);
    p(this.vent.g, Math.min(.32, vitesse * .0085) * (sol ? .7 : 1.25)); p(this.vent.f, 380 + vitesse * 28);
    p(this.glisse.g, sol ? Math.min(.3, vitesse * .004 + carre * .04) : 0);
  },
  plouf(force) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.bruit; f.type = 'lowpass'; f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(260, t + .9);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(Math.min(1.1, .3 + force * .06), t + .02); g.gain.exponentialRampToValueAtTime(.001, t + 1.2);
    s.connect(f).connect(g).connect(this.sortie); s.start(t, Math.random() * 2, 1.3);
  },
  notes(liste, pas = .075, vol = .13) {
    if (!this.ctx) return; const c = this.ctx;
    liste.forEach((n, i) => { const t = c.currentTime + i * pas, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 440 * 2 ** (n / 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + .55); o.connect(g).connect(this.sortie); o.start(t); o.stop(t + .6); });
  },
  // Coup grave : fréquence de départ et d'arrivée, durée, volume, retard, timbre.
  coup(f0, f1, duree, vol, retard = 0, type = 'sine') { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + retard, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + duree); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + duree); o.connect(g).connect(this.sortie); o.start(t); o.stop(t + duree + .05); },
  coeur(force) { this.coup(92, 46, .2, .75 * force); this.coup(78, 40, .24, .55 * force, .16); },
  alerte() { this.notes([5, -1, 5, -1], .17, .16); this.coup(110, 55, .9, .3, 0, 'sawtooth'); },
  attaque() { this.notes([12, 12, 12], .09, .2); this.coup(70, 190, .5, .28, 0, 'sawtooth'); },
  croc() { this.coup(240, 48, .16, .9, 0, 'square'); this.coup(120, 34, .5, .9, .03); this.plouf(16); },
  bascule() { this.muet = !this.muet; if (this.ctx) this.sortie.gain.value = this.muet ? 0 : .8; return this.muet; },
};
