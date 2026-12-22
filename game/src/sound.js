// WebAudio synth for TIDEPOOL GP: engine hum, drift screech, item jingles,
// countdown beeps and a little fanfare. Starts on first user interaction.
export function createSound() {
  let ctx = null, engine = null, engineGain = null, driftNode = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = ctx.createOscillator(); engine.type = "sawtooth";
    const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 900;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
    engine.start();
    return true;
  }
  function tone(freq, dur, type = "square", vol = 0.12, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.1, freq = 1800) {
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
  }
  return {
    ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    engine(speedPct, racing) {
      if (!ctx || !engine) return;
      const target = muted || !racing ? 0 : 0.028 + speedPct * 0.03;
      engine.frequency.setTargetAtTime(55 + speedPct * 165, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.09);
    },
    drift(on) {
      if (!ctx || muted) { if (driftNode) { try { driftNode.stop(); } catch { /* done */ } driftNode = null; } return; }
      if (on && !driftNode) {
        const len = ctx.sampleRate;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        driftNode = ctx.createBufferSource(); driftNode.buffer = buf; driftNode.loop = true;
        const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2400; f.Q.value = 2;
        const g = ctx.createGain(); g.gain.value = 0.035;
        driftNode.connect(f); f.connect(g); g.connect(ctx.destination); driftNode.start();
      } else if (!on && driftNode) {
        try { driftNode.stop(); } catch { /* done */ }
        driftNode = null;
      }
    },
    event(ev) {
      if (!ctx || muted) return;
      if (ev.type === "beep") tone(440, 0.16, "square", 0.14);
      else if (ev.type === "go") tone(880, 0.45, "square", 0.16);
      else if (ev.type === "box") { tone(660, 0.09, "square", 0.1); tone(990, 0.12, "square", 0.1, null, 0.08); }
      else if (ev.type === "itemget") tone(1320, 0.14, "triangle", 0.14);
      else if (ev.type === "itemuse") tone(520, 0.18, "sawtooth", 0.08, 1040);
      else if (ev.type === "spin") { noise(0.35, 0.14, 900); tone(700, 0.4, "square", 0.08, 140); }
      else if (ev.type === "shieldpop") tone(1500, 0.2, "sine", 0.14, 700);
      else if (ev.type === "driftboost" || ev.type === "pad") noise(0.4, 0.1, 700);
      else if (ev.type === "bell") { tone(1568, 0.5, "sine", 0.16); tone(2093, 0.5, "sine", 0.1, null, 0.05); }
      else if (ev.type === "spritehit") noise(0.2, 0.16, 300);
      else if (ev.type === "fanfare") [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, "triangle", 0.16, null, i * 0.16));
    },
  };
}
