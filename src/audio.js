// Procedural Web Audio API soundscape: directional meadow breeze + mood-matched chimes

const MOOD_SCALES = {
  twilight: [587.33, 659.25, 739.99, 880.00, 987.77, 1174.66, 1318.51, 1479.98, 1760.00], // D Lydian
  aurora:   [493.88, 587.33, 659.25, 739.99, 880.00, 987.77, 1174.66, 1318.51, 1479.98], // E sus crystal
  golden:   [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51, 1567.98], // C warm major
  moonlit:  [554.37, 659.25, 739.99, 830.61, 987.77, 1108.73, 1318.51, 1479.98, 1661.22], // F# nocturnal
};

export class MeadowAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;
    this.lastChimeTime = 0;
    this.breezeLayers = null;
    this.moodKey = 'twilight';
  }

  setMood(moodKey) {
    if (MOOD_SCALES[moodKey]) {
      this.moodKey = moodKey;
    }
  }

  toggle() {
    if (!this.enabled) {
      this.enable();
    } else {
      this.disable();
    }
    return this.enabled;
  }

  enable() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
      this.startBreeze();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.enabled = true;
    this.masterGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.35);
  }

  disable() {
    this.enabled = false;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
    }
  }

  /**
   * Creates a seamless looping stereo pink-noise buffer (no tonal hum).
   */
  createPinkNoiseBuffer(seconds = 6) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }

      // Crossfade edges for click-free seamless looping
      const fadeSamples = Math.min(4096, Math.floor(length * 0.08));
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const head = out[i];
        const tail = out[length - fadeSamples + i];
        out[i] = head * t + tail * (1 - t);
      }
    }
    return buffer;
  }

  startBreeze() {
    if (!this.ctx) return;
    const noiseBuf = this.createPinkNoiseBuffer(6);

    const makeBreezeLayer = (filterType, baseFreq, q, baseGain, offsetSec) => {
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = baseFreq;
      filter.Q.value = q;

      const gain = this.ctx.createGain();
      gain.gain.value = baseGain;

      const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

      src.connect(filter);
      filter.connect(gain);
      if (panner) {
        gain.connect(panner);
        panner.connect(this.masterGain);
      } else {
        gain.connect(this.masterGain);
      }

      src.start(0, offsetSec);
      return { filter, gain, panner };
    };

    // Layer 1: Soft low meadow airflow drifting left <-> right
    const lowWind = makeBreezeLayer('lowpass', 360, 0.55, 0.14, 0);
    // Layer 2: Delicate petal/grass rustle sweeping from an independent direction
    const highRustle = makeBreezeLayer('bandpass', 880, 0.85, 0.055, 2.3);
    // Layer 3: Gentle cursor-responsive air gust
    const cursorGust = makeBreezeLayer('bandpass', 620, 0.7, 0.005, 4.1);

    this.breezeLayers = { lowWind, highRustle, cursorGust };
  }

  /**
   * Modulates directional breeze panning, filter warmth, and rustle gusts synced to field wind + camera glide.
   */
  updateBreeze(simTime, wind, cursorNormX = 0, cursorSpeed = 0, cursorActive = false, cameraSpeed = 0) {
    if (!this.enabled || !this.ctx || !this.breezeLayers) return;

    const now = this.ctx.currentTime;
    const { lowWind, highRustle, cursorGust } = this.breezeLayers;

    const strength = wind ? wind.strength : 0.4;
    const windDirX = wind ? wind.nx : 0;
    const travelBoost = Math.min(0.65, cameraSpeed / 750);

    // Gentle multi-directional sweeping tied to current breeze direction + secondary gust angle
    const dirA = windDirX * 0.65 + Math.sin(simTime * 0.17) * 0.22;
    const dirB = -windDirX * 0.35 + Math.cos(simTime * 0.29 + 1.3) * 0.55;

    const subGust = 0.5 + 0.5 * Math.sin(simTime * 0.41 + 2.1);

    lowWind.filter.frequency.setTargetAtTime(220 + (strength + travelBoost * 0.7) * 310, now, 0.2);
    lowWind.gain.gain.setTargetAtTime(0.055 + (strength + travelBoost * 0.65) * 0.125, now, 0.22);
    if (lowWind.panner) {
      lowWind.panner.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, dirA)), now, 0.22);
    }

    highRustle.filter.frequency.setTargetAtTime(600 + (strength + travelBoost * 0.6) * 540 + subGust * 180, now, 0.2);
    highRustle.gain.gain.setTargetAtTime(0.014 + (strength + travelBoost * 0.5) * 0.058 + subGust * 0.015, now, 0.22);
    if (highRustle.panner) {
      highRustle.panner.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, dirB)), now, 0.22);
    }

    // Subtle directional air whoosh following quick mouse sweeps across the field
    const moveBoost = cursorActive ? Math.min(1, cursorSpeed / 700) : 0;
    cursorGust.filter.frequency.setTargetAtTime(480 + moveBoost * 680, now, 0.1);
    cursorGust.gain.gain.setTargetAtTime(0.004 + moveBoost * 0.075, now, 0.1);
    if (cursorGust.panner) {
      const clampedPan = Math.max(-0.85, Math.min(0.85, cursorNormX));
      cursorGust.panner.pan.setTargetAtTime(clampedPan, now, 0.08);
    }
  }

  playBloomChime(noteIndex = 0, intensity = 0.5, pan = 0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.065) return;
    this.lastChimeTime = now;

    const scale = MOOD_SCALES[this.moodKey] || MOOD_SCALES.twilight;
    const freq = scale[Math.abs(noteIndex) % scale.length];
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.12;

    const peak = Math.min(0.22, 0.07 + intensity * 0.12);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    osc.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);

    if (panner) {
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), now);
      env.connect(panner);
      panner.connect(this.masterGain);
    } else {
      env.connect(this.masterGain);
    }

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.4);
    overtone.stop(now + 1.4);
  }

  playRippleChord(pan = 0) {
    if (!this.enabled || !this.ctx) return;
    const offsets = [-0.45, -0.15, 0.15, 0.45];
    [0, 2, 4, 5].forEach((idx, step) => {
      setTimeout(() => {
        this.lastChimeTime = 0;
        const notePan = Math.max(-0.85, Math.min(0.85, pan * 0.5 + offsets[step]));
        this.playBloomChime(idx, 0.8, notePan);
      }, step * 55);
    });
  }

  playWordReleaseChord() {
    if (!this.enabled || !this.ctx) return;
    const offsets = [0.4, 0.15, -0.15, -0.4];
    [5, 4, 2, 0].forEach((idx, step) => {
      setTimeout(() => {
        this.lastChimeTime = 0;
        this.playBloomChime(idx, 0.55, offsets[step]);
      }, step * 75);
    });
  }

  /**
   * Soft glassy water-drop tone for Dew Pool ripples.
   */
  playWaterDrop(pan = 0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.12) return;
    this.lastChimeTime = now;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    const startFreq = 720 + Math.random() * 260;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.48, now + 0.11);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.11, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(env);
    if (panner) {
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), now);
      env.connect(panner);
      panner.connect(this.masterGain);
    } else {
      env.connect(this.masterGain);
    }

    osc.start(now);
    osc.stop(now + 0.38);
  }
}
