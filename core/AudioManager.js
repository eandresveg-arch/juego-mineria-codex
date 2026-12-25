/**
 * Sistema de Audio Espacial Procedural (Web Audio API)
 * - Sin archivos externos obligatorios (100% sintético y libre de dependencias)
 * - Sonidos: viento superficial, zumbido de ventiladores, bombas, goteo de agua y pasos
 * - Reverberación diferenciada: superficie abierta vs galería estrecha vs caserón amplio
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.ambientGain = null;
    this.windFilter = null;
    this.fanOsc = null;
    this.fanGain = null;
    this.lastStepTime = 0;
  }

  init() {
    if (this.ctx || typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    // Filtered noise for wind / airflow
    const bufSize = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 1.4;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.0;

    noise.connect(this.windFilter);
    this.windFilter.connect(this.ambientGain);
    this.ambientGain.connect(this.ctx.destination);
    noise.start();

    // Low hum for underground ventilation fans & pumps
    this.fanOsc = this.ctx.createOscillator();
    this.fanOsc.type = "sawtooth";
    this.fanOsc.frequency.value = 58;
    const fanFilter = this.ctx.createBiquadFilter();
    fanFilter.type = "lowpass";
    fanFilter.frequency.value = 140;
    this.fanGain = this.ctx.createGain();
    this.fanGain.gain.value = 0.0;

    this.fanOsc.connect(fanFilter);
    fanFilter.connect(this.fanGain);
    this.fanGain.connect(this.ctx.destination);
    this.fanOsc.start();

    this.enabled = true;
  }

  setEnabled(on) {
    if (on && !this.ctx) this.init();
    this.enabled = Boolean(on && this.ctx);
    if (this.ctx && this.ctx.state === "suspended" && this.enabled) {
      this.ctx.resume();
    }
    if (!this.enabled && this.ambientGain && this.fanGain) {
      this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      this.fanGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    }
  }

  updateEnvironment(isUnderground, isInStope = false) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (isUnderground) {
      this.windFilter.frequency.setTargetAtTime(isInStope ? 160 : 210, now, 0.25);
      this.ambientGain.gain.setTargetAtTime(0.035, now, 0.25);
      this.fanGain.gain.setTargetAtTime(isInStope ? 0.03 : 0.06, now, 0.25);
      // Occasional water drip in underground galleries
      if (Math.random() < 0.008) this.playWaterDrip(isInStope ? 0.55 : 0.22);
    } else {
      this.windFilter.frequency.setTargetAtTime(420, now, 0.25);
      this.ambientGain.gain.setTargetAtTime(0.05, now, 0.25);
      this.fanGain.gain.setTargetAtTime(0.005, now, 0.25);
    }
  }

  playWaterDrip(reverbTail = 0.25) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1100 + Math.random() * 500, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    g.gain.setValueAtTime(0.03, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + reverbTail);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + reverbTail + 0.02);
  }

  playFootstep(isUnderground = false) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStepTime < 0.36) return;
    this.lastStepTime = now;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(isUnderground ? 95 : 130, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }
}
