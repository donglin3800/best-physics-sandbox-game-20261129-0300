// TUMBLEYARD sound: every effect is synthesised with WebAudio, so the
// game ships no audio files and makes no network request. The context is
// created on the first user gesture; until then the game is silent.

export function createAudio() {
  return { ctx: null, muted: false };
}

export function ensureAudio(audio) {
  if (!audio.ctx) {
    try {
      audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      audio.ctx = null;
    }
  }
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
}

function noiseBuffer(ctx, seconds = 0.3) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function playNoise(audio, { duration = 0.15, freq = 800, gain = 0.2, type = 'lowpass', sweepTo = null }) {
  if (!audio.ctx || audio.muted) return;
  const ctx = audio.ctx;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, duration + 0.05);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, ctx.currentTime);
  if (sweepTo !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), ctx.currentTime + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start();
  src.stop(ctx.currentTime + duration + 0.05);
}

function playTone(audio, { freq = 440, to = null, duration = 0.12, gain = 0.15, type = 'sine', when = 0 }) {
  if (!audio.ctx || audio.muted) return;
  const ctx = audio.ctx;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export const sfx = {
  thud(audio, strength = 0.5) {
    playNoise(audio, { duration: 0.12, freq: 300 + strength * 200, gain: 0.1 + strength * 0.25 });
    playTone(audio, { freq: 90, to: 50, duration: 0.14, gain: 0.12 + strength * 0.2, type: 'sine' });
  },
  snap(audio) {
    playNoise(audio, { duration: 0.07, freq: 2400, gain: 0.16, type: 'highpass' });
    playTone(audio, { freq: 700, to: 180, duration: 0.09, gain: 0.1, type: 'square' });
  },
  pop(audio) {
    playTone(audio, { freq: 500, to: 1400, duration: 0.12, gain: 0.14, type: 'sine' });
  },
  boom(audio) {
    playNoise(audio, { duration: 0.6, freq: 900, sweepTo: 90, gain: 0.5 });
    playTone(audio, { freq: 120, to: 30, duration: 0.55, gain: 0.4, type: 'sine' });
  },
  click(audio) {
    playTone(audio, { freq: 880, duration: 0.05, gain: 0.07, type: 'square' });
  },
  chime(audio) {
    [523, 659, 784, 1047].forEach((f, i) => playTone(audio, { freq: f, duration: 0.22, gain: 0.12, when: i * 0.09 }));
  },
  splash(audio) {
    playNoise(audio, { duration: 0.25, freq: 1200, sweepTo: 300, gain: 0.14, type: 'bandpass' });
  },
};
