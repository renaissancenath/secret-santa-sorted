/**
 * Sound for the app. Sound effects (the unwrap chime) are synthesised with the Web Audio API.
 * Background music is a looping playlist of royalty-free tracks in public/music.
 */

const NOTE: Record<string, number> = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
  C3: 130.81, D3: 146.83, F3: 174.61, G3: 196.0, A3: 220.0, E3: 164.81,
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let reverb: ConvolverNode | null = null;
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


/**
 * Background music: royalty-free Christmas tracks from Pixabay (see README credits),
 * played as a shuffled playlist that loops forever. Never starts until the user taps.
 */
const TRACKS = [
  'mickeyscat-jazz-christmas',
  'leberch-christmas',
  'tatamusic-christmas',
  'gr0za-christmas',
  'vibehorn-christmas',
  'soulfuljamtracks-christmas-melody',
  'nra-lab-christmas',
  'starostin-christmas',
].map((name) => `${import.meta.env.BASE_URL}music/${name}.mp3`);

const VOLUME = 0.45;
let player: HTMLAudioElement | null = null;
let order: number[] = [];
let pos = 0;
let fade: number | null = null;
let playing = false;

function shuffled() {
  const a = TRACKS.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fadeTo(target: number, ms: number, done?: () => void) {
  if (!player) return;
  if (fade !== null) window.clearInterval(fade);
  const from = player.volume;
  const steps = Math.max(1, Math.round(ms / 50));
  let i = 0;
  fade = window.setInterval(() => {
    i++;
    if (player) player.volume = Math.min(1, Math.max(0, from + ((target - from) * i) / steps));
    if (i >= steps) {
      window.clearInterval(fade!);
      fade = null;
      done?.();
    }
  }, 50);
}

function playCurrent() {
  if (!player) return;
  player.src = TRACKS[order[pos]];
  player.play().catch(() => nextTrack());
}

function nextTrack() {
  pos++;
  if (pos >= order.length) {
    // whole playlist done: reshuffle and go round again
    const last = order[order.length - 1];
    order = shuffled();
    if (order[0] === last && order.length > 1) order.push(order.shift()!);
    pos = 0;
  }
  playCurrent();
}

export function isPlaying() {
  return playing;
}

export function onMusicChange(fn: (on: boolean) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function startMusic() {
  if (playing) return;
  if (!player) {
    player = new Audio();
    player.preload = 'auto';
    player.addEventListener('ended', nextTrack);
    order = shuffled();
    pos = 0;
    player.src = TRACKS[order[pos]];
  }
  player.volume = 0;
  playing = true;
  listeners.forEach((l) => l(true));
  try {
    await player.play();
  } catch {
    playing = false;
    listeners.forEach((l) => l(false));
    return;
  }
  fadeTo(VOLUME, 1500);
}

export function stopMusic() {
  if (!player || !playing) return;
  playing = false;
  fadeTo(0, 600, () => {
    if (!playing) player?.pause();
  });
  listeners.forEach((l) => l(false));
}

/** A happy rising chime, for unwrapping a present. Plays even with music off, only after a tap. */
export async function playChime() {
  setup();
  await ctx!.resume();
  master!.gain.setValueAtTime(0.5, ctx!.currentTime);
  const t = ctx!.currentTime + 0.02;
  ['C5', 'E5', 'G5', 'C5'].forEach((n, i) => bell(NOTE[n] * (i === 3 ? 2 : 1), t + i * 0.09, 0.6, 0.14));
  for (let i = 0; i < 6; i++) sleigh(t + i * 0.06, 0.04);
}

/** A little mail bell: ding-ding, ding. Used when new letters arrive. */
export async function playBell() {
  setup();
  await ctx!.resume().catch(() => {});
  master!.gain.setValueAtTime(0.55, ctx!.currentTime);
  const t = ctx!.currentTime + 0.02;
  [['G5', 0], ['E5', 0.18], ['C5', 0.5]].forEach(([n, d]) => bell(NOTE[n as string], t + (d as number), 1.2, 0.2));
  for (let i = 0; i < 8; i++) sleigh(t + i * 0.05, 0.05);
}
