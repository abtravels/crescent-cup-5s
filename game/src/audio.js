// Crescent Cup 5s — tiny WebAudio sound effects, all synthesized.
// Nothing is loaded from disk; every sound is an oscillator or filtered
// noise. Every method is safe to call before the audio context exists,
// and audio is always optional — the game plays on silently if it fails.

export const audio = {
  muted: false,
  ctx: null,
  master: null,

  // Call on the first user gesture (Enter or click).
  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch (err) {
      // Audio is optional; ignore any failure.
    }
  },

  tone(freq, dur, type = 'sine', vol = 0.2, delay = 0) {
    try {
      if (this.muted || !this.ctx) return;
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur);
    } catch (err) {
      // Ignore.
    }
  },

  kick() {
    this.tone(150, 0.09, 'triangle', 0.3);
    this.tone(70, 0.07, 'sine', 0.25);
  },

  whistle(times = 1) {
    for (let i = 0; i < times; i++) {
      this.tone(2300, 0.18, 'square', 0.1, i * 0.35);
    }
  },

  // Crowd roar: a burst of filtered noise that fades out.
  cheer() {
    try {
      if (this.muted || !this.ctx) return;
      const dur = 0.9;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start();
    } catch (err) {
      // Ignore.
    }
  },

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  },
};
