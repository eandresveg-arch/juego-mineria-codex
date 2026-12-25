/** Sample-based mining audio. All source recordings are local effect assets.
 * No audio is synthesized by the game; Web Audio only plays, filters and mixes.
 */
const clamp01 = n => Math.min(1, Math.max(0, Number(n) || 0));
export const AUDIO_ASSETS = Object.freeze({
  diesel_idle: { loop: true },
  diesel_work: { loop: true },
  hydraulic: { loop: true },
  reverse: { loop: true },
  ventilation: { loop: true },
  rolling: { loop: true },
  rock_dump: { loop: false },
});
export function getAudioMix(state = {}, hydraulics = {}, actuators = {}, bucket = {}, mode = "exterior") {
  const engine = !!state.engineOn;
  const rpm = Math.max(0, Number(state.rpm) || 0);
  const speed = Math.abs(Number(state.speedMs) || 0);
  const demand = Math.max(
    0, ...Object.values(actuators).map(a => Math.abs(Number(a.velocity) || 0) / Math.max(.1, Number(a.speedRadS) || 1)),
    Math.abs(Number(state.steerRateRadS) || 0) * .9
  );
  const rev = clamp01((rpm - 720) / 1380);
  const workMix = Math.sin(rev * Math.PI / 2);
  const idleMix = Math.cos(rev * Math.PI / 2);
  const cab = mode === "interior";
  const exteriorGain = cab ? .68 : 1.0;
  const pressure = clamp01((Number(hydraulics.pumpPressureBar) - 38) / 260);
  const payload = clamp01((Number(state.payloadKg) || 0) / 14000);
  const underground = !!state.inUnderground;
  return {
    diesel_idle: { gain: engine ? .64 * idleMix * exteriorGain : 0, rate: (.94 + rev * .30)*(state.enginePitch||1) },
    diesel_work: { gain: engine ? (.59 + .08 * payload) * workMix * exteriorGain : 0, rate: (.80 + rev * .31)*(state.enginePitch||1) },
    hydraulic: { gain: engine ? .34 * clamp01(demand) * (.65 + .35 * pressure) * exteriorGain : 0, rate: .90 + pressure * .18 },
    reverse: { gain: engine && !!state.reverseAlarmActive ? .35 * exteriorGain : 0, rate: 1 },
    ventilation: { gain: underground ? .15 : 0, rate: 1 },
    rolling: { gain: speed > .10 ? .27 * clamp01(speed / 4.0) * exteriorGain : 0, rate: .78 + .36 * clamp01(speed / 5.0) },
    wet: underground ? .13 : .015,
    cutoff: cab ? 1600 : 11000,
    loading: !!bucket.isLoading,
    dumping: !!bucket.isDumping,
  };
}

export class AudioManager {
  constructor({ assetBase = new URL("../assets/audio/", import.meta.url), storage = undefined, onStatus = () => {} } = {}) {
    this.assetBase = assetBase;
    try { this.storage = storage === undefined ? (typeof localStorage !== "undefined" ? localStorage : null) : storage; } catch (_) { this.storage = null; }
    this.onStatus = onStatus;
    this.ctx = null; this.enabled = true; this.volume = .68;
    this.status = "waiting"; this.error = ""; this.buffers = new Map(); this.loops = new Map(); this.failed = [];
    this.loadPromise = null; this.hidden = false; this.lastMixAt = -Infinity;
    this.wasLoading = false; this.wasDumping = false; this.oneShots = new Set();
    this.lastMix = null;
    try {
      const saved = JSON.parse(this.storage?.getItem("mcg_audio_v1") || "{}");
      if (typeof saved.enabled === "boolean") this.enabled = saved.enabled;
      if (typeof saved.volume === "number" && Number.isFinite(saved.volume)) this.volume = clamp01(saved.volume);
    } catch (_) {}
  }
  _emit() { this.onStatus(this.getStatus()); }
  getStatus() {
    return { status: this.status, enabled: this.enabled, volume: this.volume, context: this.ctx?.state || "not-created",
      loaded: this.buffers.size, total: Object.keys(AUDIO_ASSETS).length, failed: [...this.failed], error: this.error,
      mix: this.lastMix };
  }
  _save() {
    try { this.storage?.setItem("mcg_audio_v1", JSON.stringify({ enabled: this.enabled, volume: this.volume })); } catch (_) {}
  }
  _init() {
    if (this.ctx) return;
    const AudioCtx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) throw new Error("Web Audio no disponible");
    this.ctx = new AudioCtx();
    const c = this.ctx;
    this.bus = c.createGain(); this.bus.gain.value = 1;
    this.filter = c.createBiquadFilter(); this.filter.type = "lowpass"; this.filter.frequency.value = 11000;
    this.wet = c.createGain(); this.wet.gain.value = 0;
    const delay = c.createDelay(.5); delay.delayTime.value = .095;
    const reflection = c.createBiquadFilter(); reflection.type = "lowpass"; reflection.frequency.value = 1900;
    this.compressor = c.createDynamicsCompressor();
    this.compressor.threshold.value = -15; this.compressor.knee.value = 12; this.compressor.ratio.value = 4;
    this.compressor.attack.value = .006; this.compressor.release.value = .18;
    this.master = c.createGain(); this.master.gain.value = 0;
    this.bus.connect(this.filter); this.filter.connect(this.compressor);
    this.filter.connect(delay); delay.connect(reflection); reflection.connect(this.wet); this.wet.connect(this.compressor);
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 2048;
    this.compressor.connect(this.master); this.master.connect(this.analyser); this.analyser.connect(c.destination);
    c.onstatechange = () => {
      if (this.status === "ready" || this.status === "partial" || this.status === "blocked") {
        if (c.state !== "running" && this.enabled) this.status = "blocked";
        else if (c.state === "running" && this.buffers.size) this.status = this.failed.length ? "partial" : "ready";
        this._emit();
      }
    };
  }
  // Must run directly from the start or sound button click to meet browser autoplay restrictions.
  async unlock() {
    if (!this.enabled || this.volume === 0) { this._emit(); return this.getStatus(); }
    try { this._init(); } catch(e) { this.status = "unsupported"; this.error = e.message; this._emit(); return this.getStatus(); }
    try {
      await this.ctx.resume();
    } catch(e) {
      this.status = "blocked"; this.error = e.message; this._emit(); return this.getStatus();
    }
    if (this.ctx.state !== "running") { this.status = "blocked"; this._emit(); return this.getStatus(); }
    if (!this.loadPromise) {
      this.status = "loading"; this._emit();
      this.loadPromise = Promise.all(Object.keys(AUDIO_ASSETS).map(async name => {
        try {
          const path = new URL(name + ".mp3", this.assetBase);
          const r = await fetch(path);
          if (!r.ok) throw new Error("HTTP " + r.status);
          const buffer = await this.ctx.decodeAudioData(await r.arrayBuffer());
          this.buffers.set(name, buffer);
          if (AUDIO_ASSETS[name].loop) this._startLoop(name);
        } catch(e) { this.failed.push(name); }
      })).then(() => {
        this.status = this.buffers.size ? (this.failed.length ? "partial" : "ready") : "error";
        this.error = this.failed.length ? "No se pudieron cargar: " + this.failed.join(", ") : "";
        this._setMaster(); this._emit();
      });
    }
    await this.loadPromise;
    if (this.ctx.state === "running" && this.buffers.size) this.status = this.failed.length ? "partial" : "ready";
    this._setMaster(); this._emit();
    return this.getStatus();
  }
  _startLoop(name) {
    if (this.loops.has(name)) return;
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = this.buffers.get(name); source.loop = true; source.loopStart = 0; source.loopEnd = source.buffer.duration;
    gain.gain.value = 0; source.connect(gain); gain.connect(this.bus); source.start();
    this.loops.set(name, { source, gain });
  }
  measureOutputRms() {
    if (!this.analyser || this.ctx?.state !== "running") return 0;
    const samples = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum,x)=>sum + x*x,0) / samples.length);
  }
  _setMaster() {
    if (!this.master || !this.ctx) return;
    // A single master prevents every loop and one-shot from leaking when muted.
    this.master.gain.setTargetAtTime(this.enabled && !this.hidden ? this.volume : 0, this.ctx.currentTime, .06);
  }
  setEnabled(on) {
    this.enabled = !!on;
    this._save(); this._setMaster();
    if (this.enabled) return this.unlock();
    this._emit(); return Promise.resolve(this.getStatus());
  }
  setVolume(v) { this.volume = clamp01(v); this._save(); this._setMaster(); this._emit(); }
  setHidden(on) { this.hidden = !!on; this._setMaster(); }
  playRock(gainValue = .46, rate = 1) {
    if (!this.enabled || this.hidden || !this.ctx || this.ctx.state !== "running" || !this.buffers.has("rock_dump")) return;
    if (this.oneShots.size >= 2) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buffers.get("rock_dump"); s.playbackRate.value = rate; g.gain.value = gainValue;
    s.connect(g); g.connect(this.bus); this.oneShots.add(s);
    s.onended = () => { this.oneShots.delete(s); s.disconnect(); g.disconnect(); };
    s.start();
  }
  update(state, hydraulics, actuators, bucket, cameraMode) {
    // Event edges follow real material transfer, not a pressed button.
    const mix = getAudioMix(state, hydraulics, actuators, bucket, cameraMode);
    if (mix.dumping && !this.wasDumping) this.playRock(.56, 1);
    else if (mix.loading && !this.wasLoading) this.playRock(.27, .88);
    this.wasDumping = mix.dumping; this.wasLoading = mix.loading;
    this.lastMix = mix;
    if (!this.ctx || this.ctx.state !== "running" || !this.master) return;
    const now = this.ctx.currentTime;
    if (now - this.lastMixAt < .045) return; // ~20 Hz mixer control; sample playback remains continuous.
    this.lastMixAt = now;
    for (const [name, channel] of this.loops) {
      const target = mix[name];
      if (!target) continue;
      channel.gain.gain.setTargetAtTime(target.gain, now, name === "reverse" ? .025 : .12);
      channel.source.playbackRate.setTargetAtTime(target.rate, now, .12);
    }
    this.filter.frequency.setTargetAtTime(mix.cutoff, now, .12);
    this.wet.gain.setTargetAtTime(mix.wet, now, .15);
  }
  /** Compatibility for any later player-on-foot integration. */
  updateEnvironment(isUnderground) {
    if (this.ctx && this.loops.has("ventilation")) this.loops.get("ventilation").gain.gain.setTargetAtTime(isUnderground ? .15 : 0, this.ctx.currentTime, .2);
  }
}
