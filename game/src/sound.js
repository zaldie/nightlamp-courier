// sound.js — the night office's ears: a synthesized engine, wind,
// and the small bells of the mail service. One job: sound, made
// from oscillators and filtered noise — no audio files. The engine
// is a low saw whose pitch and loudness follow the prop; the wind
// rises with speed; a two-note bell marks a delivery, because at
// night you hear the mail land before you see the receipt.

export function createSound() {
  let ctx = null;
  let master = null;
  let engineOsc = null, engineGain = null, engineFilter = null;
  let windSrc = null, windGain = null, windFilter = null;
  let volume = 0.7;

  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 55;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 300;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 500;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();
  }

  function bell(f1, f2, when, dur) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    for (const [f, dt] of [[f1, 0], [f2, 0.09]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + dt);
      g.gain.linearRampToValueAtTime(0.16, t0 + dt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dt + dur);
      o.connect(g).connect(master);
      o.start(t0 + dt);
      o.stop(t0 + dt + dur + 0.05);
    }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === "suspended") ctx.resume(); },
    setVolume(v) { volume = v; if (master) master.gain.value = v; },
    update(dt, { rpm, speed, stalled }) {
      if (!ctx) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(42 + rpm * 68, t, 0.08);
      engineFilter.frequency.setTargetAtTime(220 + rpm * 700, t, 0.1);
      engineGain.gain.setTargetAtTime(rpm * 0.11, t, 0.09);
      windFilter.frequency.setTargetAtTime(300 + speed * 16, t, 0.12);
      windGain.gain.setTargetAtTime(Math.min(0.14, speed * 0.0028), t, 0.12);
      void stalled;
    },
    delivered() { bell(784, 1175, 0, 0.5); },
    tookOff() { bell(523, 784, 0, 0.35); },
    thud(hard) { bell(hard ? 130 : 180, 90, 0, 0.22); },
    failed() { bell(392, 262, 0, 0.7); },
  };
}
