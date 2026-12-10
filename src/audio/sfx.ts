import { useSettings } from '../app/settings';

/**
 * Subtle interface sounds, synthesised with WebAudio (no audio files, nothing to license).
 * Off by default; only plays after a user gesture; never loops.
 */
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function ac() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    noise = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); // soft brown-ish noise
      d[i] = b * 4;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function burst(c: AudioContext, t0: number, dur: number, freq: number, q: number, gain: number, sweep = 1) {
  const src = c.createBufferSource();
  src.buffer = noise!;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(freq, t0);
  f.frequency.exponentialRampToValueAtTime(freq * sweep, t0 + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0, Math.random() * 0.5, dur + 0.05);
}

function tone(c: AudioContext, t0: number, freq: number, dur: number, gain: number) {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

export type Sfx = 'paper' | 'ribbon' | 'place' | 'tick' | 'chime' | 'envelope' | 'ember';

export function sfx(kind: Sfx) {
  const s = useSettings.getState();
  if (!s.sound) return;
  const c = ac();
  if (!c) return;
  const v = s.volume * 0.5;
  const t = c.currentTime + 0.01;
  switch (kind) {
    case 'paper':
      burst(c, t, 0.22, 2600, 0.6, 0.18 * v, 0.6);
      burst(c, t + 0.08, 0.18, 3800, 0.8, 0.12 * v, 0.7);
      break;
    case 'ribbon':
      burst(c, t, 0.35, 900, 1.5, 0.15 * v, 3);
      break;
    case 'place':
      tone(c, t, 660, 0.25, 0.05 * v);
      burst(c, t, 0.08, 1800, 2, 0.08 * v);
      break;
    case 'tick':
      burst(c, t, 0.05, 3000, 3, 0.1 * v);
      break;
    case 'chime':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, t + i * 0.09, f, 1.6, 0.045 * v));
      break;
    case 'envelope':
      burst(c, t, 0.4, 1400, 0.7, 0.16 * v, 0.5);
      tone(c, t + 0.1, 392, 1.2, 0.03 * v);
      break;
    case 'ember':
      for (let i = 0; i < 5; i++) burst(c, t + Math.random() * 0.4, 0.03, 4000 + Math.random() * 2000, 4, 0.06 * v);
      break;
  }
}
