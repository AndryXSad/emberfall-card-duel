// audio.js — tiny WebAudio synth: card slides, flips, clashes and fanfares.
// No audio files, no network; everything is oscillators and filtered noise.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, gain = 0.08, when = 0, freq = 1800) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime + when;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  deal() { noiseBurst(0.09, 0.05, 0, 2600); },
  select() { tone(660, 0.07, 'triangle', 0.06); },
  flip() { noiseBurst(0.12, 0.09, 0, 1400); tone(320, 0.1, 'triangle', 0.05, 0.02, 520); },
  clashWin() { tone(523, 0.16, 'triangle', 0.12); tone(784, 0.22, 'triangle', 0.12, 0.09); noiseBurst(0.18, 0.06, 0, 3200); },
  clashLose() { tone(220, 0.25, 'sawtooth', 0.07, 0, 130); noiseBurst(0.2, 0.07, 0, 700); },
  tie() { tone(392, 0.14, 'triangle', 0.08); tone(392, 0.14, 'triangle', 0.08, 0.16); },
  guard() { tone(196, 0.18, 'sine', 0.12); tone(294, 0.18, 'sine', 0.08, 0.05); },
  heal() { tone(587, 0.2, 'sine', 0.08); tone(880, 0.26, 'sine', 0.08, 0.12); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.13, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, i * 0.18)); },
};
