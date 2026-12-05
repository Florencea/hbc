import {
  createDistortionCurve,
  createNoiseBuffer,
  getActiveAudioContext,
} from "./soundContext.js";

function playCounterNoiseBurst(ctx, now) {
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.08);
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.setValueAtTime(1800, now);
  noiseFilter.Q.setValueAtTime(5, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.2, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);
}

function playPierceSlice(ctx, now) {
  const sliceOsc = ctx.createOscillator();
  sliceOsc.type = "triangle";
  sliceOsc.frequency.setValueAtTime(1600, now);
  sliceOsc.frequency.exponentialRampToValueAtTime(360, now + 0.14);

  const sliceGain = ctx.createGain();
  sliceGain.gain.setValueAtTime(0.01, now);
  sliceGain.gain.linearRampToValueAtTime(0.28, now + 0.01);
  sliceGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

  sliceOsc.connect(sliceGain);
  sliceGain.connect(ctx.destination);
  sliceOsc.start(now);
  sliceOsc.stop(now + 0.2);
}

function playPierceGust(ctx, now) {
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.16);
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.setValueAtTime(3600, now);
  noiseFilter.frequency.exponentialRampToValueAtTime(900, now + 0.14);
  noiseFilter.Q.setValueAtTime(3.5, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.18, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.2);
}

function playPierceChime(ctx, now) {
  const chime1 = ctx.createOscillator();
  chime1.type = "sine";
  chime1.frequency.setValueAtTime(1318.5, now);

  const chime2 = ctx.createOscillator();
  chime2.type = "sine";
  chime2.frequency.setValueAtTime(2637, now);

  const chimeGain = ctx.createGain();
  chimeGain.gain.setValueAtTime(0.01, now);
  chimeGain.gain.linearRampToValueAtTime(0.16, now + 0.02);
  chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

  chime1.connect(chimeGain);
  chime2.connect(chimeGain);
  chimeGain.connect(ctx.destination);
  chime1.start(now);
  chime2.start(now);
  chime1.stop(now + 0.45);
  chime2.stop(now + 0.45);
}

/**
 * Metallic clang / shield deflection impact.
 */
export function playBlockSound() {
  const ctx = getActiveAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const osc1 = ctx.createOscillator();
  osc1.type = "square";
  osc1.frequency.setValueAtTime(840, now);

  const osc2 = ctx.createOscillator();
  osc2.type = "triangle";
  osc2.frequency.setValueAtTime(1260, now);

  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.setValueAtTime(600, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.2, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + 0.23);
  osc2.stop(now + 0.23);
}

/**
 * Deep ominous low-frequency bass swell and void snap for COUNTER.
 */
export function playCounterSound() {
  const ctx = getActiveAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(65, now);
  osc.frequency.exponentialRampToValueAtTime(32, now + 0.45);

  const subOsc = ctx.createOscillator();
  subOsc.type = "sine";
  subOsc.frequency.setValueAtTime(45, now);
  subOsc.frequency.exponentialRampToValueAtTime(22, now + 0.5);

  playCounterNoiseBurst(ctx, now);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(260, now);
  filter.frequency.exponentialRampToValueAtTime(60, now + 0.45);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(0.35, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

  osc.connect(filter);
  subOsc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  subOsc.start(now);
  osc.stop(now + 0.5);
  subOsc.stop(now + 0.5);
}

/**
 * Resonant distortion explosion tone with layered thunder for BOMB.
 */
export function playBombSound() {
  const ctx = getActiveAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.exponentialRampToValueAtTime(24, now + 0.45);

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.5);

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "lowpass";
  noiseFilter.frequency.setValueAtTime(900, now);
  noiseFilter.frequency.exponentialRampToValueAtTime(45, now + 0.5);

  const shaper = ctx.createWaveShaper();
  shaper.curve = createDistortionCurve(35);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.38, now);
  masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

  osc.connect(shaper);
  noise.connect(noiseFilter);
  noiseFilter.connect(shaper);
  shaper.connect(masterGain);
  masterGain.connect(ctx.destination);

  osc.start(now);
  noise.start(now);
  osc.stop(now + 0.52);
}

/**
 * High-pitched harmonic celestial chimes for PURIFY.
 */
export function playPurifySound() {
  const ctx = getActiveAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Tri-tone harmonic frequencies: A5 (880Hz), E6 (1320Hz), A6 (1760Hz), C#7 (2217Hz)
  const freqs = [880, 1320, 1760, 2217];
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
  gain.connect(ctx.destination);

  for (const freq of freqs) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.62);
  }
}

/**
 * Sharp crystalline astral penetration strike with celestial chime for PIERCE.
 */
export function playPierceSound() {
  const ctx = getActiveAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playPierceSlice(ctx, now);
  playPierceGust(ctx, now);
  playPierceChime(ctx, now);
}
