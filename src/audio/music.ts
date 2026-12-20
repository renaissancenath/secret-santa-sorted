/**
 * Christmas music made in the browser with the Web Audio API: no audio files, nothing to licence.
 * The melody is "Jingle Bells" (James Lord Pierpont, 1857), which is in the public domain.
 * The arrangement (bells, sleigh bells, bass) is synthesised here, note by note.
 * It never starts on its own: only after the user taps the music button.
 */

const NOTE: Record<string, number> = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
  C3: 130.81, D3: 146.83, F3: 174.61, G3: 196.0, A3: 220.0, E3: 164.81,
};

// [note, beats]
const CHORUS: [string, number][] = [
  ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
  ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
  ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4],
];
// one bass root per bar (4 beats)
const BASS = ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'D3', 'G3', 'C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G3', 'C3'];
const BPM = 140;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let reverb: ConvolverNode | null = null;
let timer: number | null = null;
let nextLoopAt = 0;
const listeners = new Set<(on: boolean) => void>();

function setup() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.0001;
  master.connect(ctx.destination);
  // A small generated reverb, for a snowy-hall feel
  reverb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.2;
  const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = impulse.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  reverb.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  reverb.connect(wet).connect(master);
}

function out(node: AudioNode) {
  node.connect(master!);
  node.connect(reverb!);
}

/** A bell: FM synthesis with a bright attack and a long decay. */
function bell(freq: number, t: number, dur: number, vol = 0.18) {
  const c = ctx!;
  const carrier = c.createOscillator();
  const mod = c.createOscillator();
  const modGain = c.createGain();
  const amp = c.createGain();
  carrier.type = 'sine';
  carrier.frequency.value = freq;
  mod.frequency.value = freq * 3.5;
  modGain.gain.setValueAtTime(freq * 2.2, t);
  modGain.gain.exponentialRampToValueAtTime(freq * 0.1, t + dur);
  mod.connect(modGain).connect(carrier.frequency);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, 0.25) * 1.6);
  carrier.connect(amp);
  out(amp);
  // a soft triangle underneath gives the bell a body
  const body = c.createOscillator();
  const bodyAmp = c.createGain();
  body.type = 'triangle';
  body.frequency.value = freq;
  bodyAmp.gain.setValueAtTime(0.0001, t);
  bodyAmp.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.02);
  bodyAmp.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.95);
  body.connect(bodyAmp);
  out(bodyAmp);
  for (const o of [carrier, mod, body]) {
    o.start(t);
    o.stop(t + Math.max(dur, 0.25) * 1.7);
  }
}

let noiseBuffer: AudioBuffer | null = null;
/** Sleigh bells: a short burst of high-passed noise. */
function sleigh(t: number, vol = 0.05) {
  const c = ctx!;
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate * 0.3, c.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7000;
  const amp = c.createGain();
  amp.gain.setValueAtTime(vol, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  src.connect(hp).connect(amp);
  amp.connect(master!);
  src.start(t);
  src.stop(t + 0.15);
}

function bass(freq: number, t: number, dur: number) {
  const c = ctx!;
  const o = c.createOscillator();
  const amp = c.createGain();
  o.type = 'triangle';
  o.frequency.value = freq;
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(amp).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function scheduleLoop(start: number) {
  const beat = 60 / BPM;
  let t = start;
  for (const [n, beats] of CHORUS) {
    bell(NOTE[n], t, beats * beat);
    t += beats * beat;
  }
  const bars = BASS.length;
  for (let bar = 0; bar < bars; bar++) {
    const barStart = start + bar * 4 * beat;
    bass(NOTE[BASS[bar]], barStart, beat * 1.8);
    bass(NOTE[BASS[bar]] * 1.5, barStart + 2 * beat, beat * 1.6);
    for (let e = 0; e < 8; e++) sleigh(barStart + e * beat * 0.5, e % 2 === 0 ? 0.05 : 0.025);
  }
  return start + bars * 4 * beat;
}

function tick() {
  if (!ctx) return;
  // keep one loop scheduled ahead
  if (nextLoopAt - ctx.currentTime < 2) nextLoopAt = scheduleLoop(Math.max(nextLoopAt, ctx.currentTime + 0.1));
}

export function isPlaying() {
  return timer !== null;
}

export function onMusicChange(fn: (on: boolean) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function startMusic() {
  setup();
  await ctx!.resume();
  if (timer !== null) return;
  master!.gain.cancelScheduledValues(ctx!.currentTime);
  master!.gain.setValueAtTime(0.0001, ctx!.currentTime);
  master!.gain.exponentialRampToValueAtTime(0.6, ctx!.currentTime + 1.5);
  nextLoopAt = ctx!.currentTime + 0.15;
  tick();
  timer = window.setInterval(tick, 500);
  listeners.forEach((l) => l(true));
}

export function stopMusic() {
  if (!ctx || timer === null) return;
  window.clearInterval(timer);
  timer = null;
  master!.gain.cancelScheduledValues(ctx.currentTime);
  master!.gain.setValueAtTime(master!.gain.value, ctx.currentTime);
  master!.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
  // Stop everything already scheduled by recreating the graph next time.
  const old = ctx;
  setTimeout(() => {
    if (timer === null && ctx === old) {
      old.close();
      ctx = null;
      noiseBuffer = null;
    }
  }, 700);
  listeners.forEach((l) => l(false));
}

/** A happy rising chime, for unwrapping a present. Plays even with music off, only after a tap. */
export async function playChime() {
  setup();
  await ctx!.resume();
  if (timer === null) master!.gain.setValueAtTime(0.5, ctx!.currentTime);
  const t = ctx!.currentTime + 0.02;
  ['C5', 'E5', 'G5', 'C5'].forEach((n, i) => bell(NOTE[n] * (i === 3 ? 2 : 1), t + i * 0.09, 0.6, 0.14));
  for (let i = 0; i < 6; i++) sleigh(t + i * 0.06, 0.04);
}
