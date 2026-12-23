// KRD Underground 3D — 5-Gear Turbo Engine & Drift Audio Synthesizer (Web Audio API)

const MUTE_KEY = "krd_u3d_muted";

export class KRDAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.turboOsc = null;
    this.turboGain = null;
    this.screechGain = null;
    this.screechFilter = null;
    this.nitroGain = null;
    this.nitroFilter = null;
    this.noiseBuffer = null;

    this.running = false;
    this.muted = false;
    this.lastGear = 1;
    this.wasNitro = false;
    this.shiftDipTimer = 0;

    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {}
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    } catch {}
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._buildGraph();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.42;
    this.master.connect(ctx.destination);

    // Reusable 2s white noise buffer
    const sr = ctx.sampleRate;
    this.noiseBuffer = ctx.createBuffer(1, sr * 2, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Engine dual oscillator -> lowpass filter -> gain
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 2.4;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = "sawtooth";
    this.engineOsc1.frequency.value = 55;

    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = "triangle";
    this.engineOsc2.frequency.value = 110;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Turbo spool whine
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = "sine";
    this.turboOsc.frequency.value = 1400;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0.0001;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.master);
    this.turboOsc.start();

    // Tire screech loop
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;
    this.screechFilter = ctx.createBiquadFilter();
    this.screechFilter.type = "bandpass";
    this.screechFilter.frequency.value = 1850;
    this.screechFilter.Q.value = 6.5;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0.0001;
    screechSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.master);
    screechSrc.start();

    // Nitro whoosh loop
    const nitroSrc = ctx.createBufferSource();
    nitroSrc.buffer = this.noiseBuffer;
    nitroSrc.loop = true;
    this.nitroFilter = ctx.createBiquadFilter();
    this.nitroFilter.type = "bandpass";
    this.nitroFilter.frequency.value = 420;
    this.nitroFilter.Q.value = 1.4;
    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0.0001;
    nitroSrc.connect(this.nitroFilter);
    this.nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.master);
    nitroSrc.start();

    this.running = true;
  }

  setIdle(active) {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.turboGain.gain.setTargetAtTime(0.0001, now, 0.06);
      this.screechGain.gain.setTargetAtTime(0.0001, now, 0.06);
      this.nitroGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }
  }

  // Compute simulated 5-speed gear and RPM from km/h
  computeGearRpm(kmh, throttle, nitro) {
    const thresholds = [0, 52, 98, 146, 196, 290];
    let gear = 1;
    for (let g = 1; g <= 5; g++) {
      if (kmh >= thresholds[g - 1]) gear = g;
    }
    const low = thresholds[gear - 1];
    const high = thresholds[gear];
    const frac = Math.max(0, Math.min(1, (kmh - low) / Math.max(1, high - low)));
    const baseRpm = gear === 1 ? 1150 + frac * 6250 : 3200 + frac * 4400;
    const boostRpm = nitro ? 550 : throttle > 0.2 ? 220 : 0;
    const rpm = Math.min(7900, baseRpm + boostRpm);
    return { gear, rpm };
  }

  update(dt, { kmh, throttle, slipAngle, drifting, nitro }) {
    const { gear, rpm } = this.computeGearRpm(kmh, throttle, nitro);

    if (gear > this.lastGear && kmh > 45) {
      this.shiftDipTimer = 0.11;
      this.playBlowOff(0.75);
    }
    if (this.wasNitro && !nitro && kmh > 60) {
      this.playBlowOff(1.0);
    }
    this.lastGear = gear;
    this.wasNitro = !!nitro;

    if (this.shiftDipTimer > 0) {
      this.shiftDipTimer = Math.max(0, this.shiftDipTimer - dt);
    }

    if (!this.ctx || !this.running || this.muted) return { gear, rpm };

    const now = this.ctx.currentTime;
    const rpmNorm = Math.max(0, Math.min(1, (rpm - 1100) / 6800));
    const dipMul = this.shiftDipTimer > 0 ? 0.52 : 1.0;

    // Engine fundamental & harmonic
    const baseFreq = 46 + rpmNorm * 145 + (nitro ? 16 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.03);
    this.engineFilter.frequency.setTargetAtTime(260 + rpmNorm * 1450 + throttle * 400, now, 0.04);
    const engVol = (0.11 + rpmNorm * 0.16 + throttle * 0.05) * dipMul;
    this.engineGain.gain.setTargetAtTime(engVol, now, 0.04);

    // Turbo spool whine
    const turboLevel = Math.max(0, (rpmNorm - 0.35) * (throttle > 0.1 || nitro ? 1 : 0.25));
    this.turboOsc.frequency.setTargetAtTime(1350 + rpmNorm * 2200 + (nitro ? 650 : 0), now, 0.05);
    this.turboGain.gain.setTargetAtTime(turboLevel * (nitro ? 0.055 : 0.028), now, 0.05);

    // Tire screech based on slip angle & speed
    const slipIntensity = drifting && kmh > 28
      ? Math.min(1, Math.max(0, (slipAngle - 8) / 35))
      : 0;
    this.screechFilter.frequency.setTargetAtTime(1600 + slipIntensity * 720, now, 0.05);
    this.screechGain.gain.setTargetAtTime(slipIntensity * 0.16, now, 0.04);

    // Nitro roar
    this.nitroFilter.frequency.setTargetAtTime(nitro ? 580 + rpmNorm * 320 : 320, now, 0.05);
    this.nitroGain.gain.setTargetAtTime(nitro ? 0.24 : 0.0001, now, 0.04);

    return { gear, rpm };
  }

  // Turbo blow-off valve PSSSHT!
  playBlowOff(intensity = 0.85) {
    if (!this.ctx || !this.running || this.muted || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(3400, now);
    filt.frequency.exponentialRampToValueAtTime(1400, now + 0.22);
    filt.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14 * intensity, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.master);

    src.start(now);
    src.stop(now + 0.26);
  }

  playMakasChime() {
    if (!this.ctx || !this.running || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [660, 990];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      g.gain.setValueAtTime(0.001, now + i * 0.065);
      g.gain.linearRampToValueAtTime(0.16, now + i * 0.065 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.18);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.2);
    });
  }

  playBump(strength = 0.7) {
    if (!this.ctx || !this.running || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    g.gain.setValueAtTime(0.26 * Math.min(1, strength), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playCountdown(go = false) {
    if (!this.ctx || !this.running || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(go ? 880 : 440, now);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (go ? 0.38 : 0.18));
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + (go ? 0.4 : 0.2));
  }

  playHorn() {
    if (!this.ctx || !this.running || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [0, 0.18].forEach((offset) => {
      [420, 525].forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now + offset);
        const f = ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = 1400;
        g.gain.setValueAtTime(0.09, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
        osc.connect(f);
        f.connect(g);
        g.connect(this.master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.14);
      });
    });
  }
}
