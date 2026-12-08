export const audio = {
  muted: false,
  ctx: null,

  ensure() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    return this.ctx;
  },

  tone(freq, dur, type = 'sine', vol = 0.1) {
    try {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = vol;
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch (e) {
      // no-op safely
    }
  },

  kick() {
    this.tone(110, 0.06, 'square', 0.12);
  },

  whistle(times = 3) {
    try {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      for (let i = 0; i < times; i++) {
        this.tone(880 + i * 40, 0.1, 'square', 0.1);
      }
    } catch (e) {
      // no-op safely
    }
  },

  cheer() {
    try {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      [330, 440, 550, 660].forEach((f, i) => this.tone(f, 0.15, 'sine', 0.06));
    } catch (e) {
      // no-op safely
    }
  },

  toggleMute() {
    this.muted = !this.muted;
  },
};
