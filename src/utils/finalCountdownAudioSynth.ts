/**
 * Procedural 20-second Web Audio synthesizer playing an epic synth-brass + driving bass
 * arrangement inspired by "The Final Countdown" (F#m -> D -> Bm -> E progression, ~118 BPM).
 * Routes to both speakers and an optional MediaStreamAudioDestinationNode for video recording.
 */

export interface CountdownSynthController {
  stream: MediaStream | null;
  stop: () => void;
  setMuted: (muted: boolean) => void;
}

const STEP_SEC = 0.25; // 120 BPM sixteenth/eighth drive cleanly fitting 20.0s (80 steps)

// Frequencies (Hz)
const N: Record<string, number> = {
  E2: 82.41,
  F2s: 92.5,
  G2s: 103.83,
  A2: 110.0,
  B2: 123.47,
  C3s: 138.59,
  D3: 146.83,
  E3: 164.81,
  F3s: 185.0,
  G3s: 207.65,
  A3: 220.0,
  B3: 246.94,
  C4s: 277.18,
  D4: 293.66,
  E4: 329.63,
  F4s: 369.99,
  G4s: 415.3,
  A4: 440.0,
  B4: 493.88,
  C5s: 554.37,
  D5: 587.33,
  E5: 659.25,
  F5s: 739.99,
};

interface MelodyEvent {
  step: number;
  durSteps: number;
  freq: number;
}

// 20-second epic fanfare sequence (steps 0..79)
const MELODY_SEQUENCE: MelodyEvent[] = [
  // Intro Atmospheric Brass Pad Hit (0.0s - 2.0s)
  { step: 0, durSteps: 6, freq: N.F4s },
  { step: 6, durSteps: 2, freq: N.C5s },

  // Phrase 1: C#5 - B4 - C#5 - F#4 (2.0s - 5.5s)
  { step: 8, durSteps: 1, freq: N.C5s },
  { step: 9, durSteps: 1, freq: N.B4 },
  { step: 10, durSteps: 3, freq: N.C5s },
  { step: 13, durSteps: 5, freq: N.F4s },

  // Phrase 2: D5 - C#5 - D5 - C#5 - B4 (5.5s - 9.0s)
  { step: 18, durSteps: 1, freq: N.D5 },
  { step: 19, durSteps: 1, freq: N.C5s },
  { step: 20, durSteps: 2, freq: N.D5 },
  { step: 22, durSteps: 2, freq: N.C5s },
  { step: 24, durSteps: 6, freq: N.B4 },

  // Phrase 3: D5 - C#5 - D5 - F#4 (9.0s - 12.25s)
  { step: 30, durSteps: 1, freq: N.D5 },
  { step: 31, durSteps: 1, freq: N.C5s },
  { step: 32, durSteps: 3, freq: N.D5 },
  { step: 35, durSteps: 5, freq: N.F4s },

  // Phrase 4: B4 - A4 - B4 - A4 - G#4 - B4 - A4 (12.25s - 16.5s)
  { step: 40, durSteps: 1, freq: N.B4 },
  { step: 41, durSteps: 1, freq: N.A4 },
  { step: 42, durSteps: 2, freq: N.B4 },
  { step: 44, durSteps: 2, freq: N.A4 },
  { step: 46, durSteps: 2, freq: N.G4s },
  { step: 48, durSteps: 2, freq: N.B4 },
  { step: 50, durSteps: 6, freq: N.A4 },

  // Climax Repeat + Grand Finale Cadence (16.5s - 20.0s)
  { step: 56, durSteps: 1, freq: N.C5s },
  { step: 57, durSteps: 1, freq: N.B4 },
  { step: 58, durSteps: 3, freq: N.C5s },
  { step: 61, durSteps: 3, freq: N.F4s },
  { step: 64, durSteps: 2, freq: N.G4s },
  { step: 66, durSteps: 2, freq: N.A4 },
  { step: 68, durSteps: 2, freq: N.B4 },
  { step: 70, durSteps: 2, freq: N.C5s },
  { step: 72, durSteps: 8, freq: N.F5s },
];

function getBassAndChordAtStep(step: number): { bass: number; chord: number[] } {
  const bar = Math.floor(step / 8) % 4;
  if (bar === 0) return { bass: N.F2s, chord: [N.F3s, N.A3, N.C4s] }; // F#m
  if (bar === 1) return { bass: N.D3, chord: [N.D3, N.F3s, N.A3] }; // D
  if (bar === 2) return { bass: N.B2, chord: [N.B2, N.D3, N.F3s] }; // Bm
  return { bass: N.E2, chord: [N.E3, N.G3s, N.B3] }; // E
}

export function startCountdownSynth(options?: {
  muted?: boolean;
  volume?: number;
  captureStream?: boolean;
  startAtSec?: number;
}): CountdownSynthController {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }

  const masterGain = ctx.createGain();
  const baseVol = Math.max(0, Math.min(1, options?.volume ?? 0.65));
  masterGain.gain.value = options?.muted ? 0 : baseVol;
  masterGain.connect(ctx.destination);

  let streamDest: MediaStreamAudioDestinationNode | null = null;
  if (options?.captureStream && typeof ctx.createMediaStreamDestination === 'function') {
    streamDest = ctx.createMediaStreamDestination();
    // Always send audio to streamDest even if local speakers are muted
    const recGain = ctx.createGain();
    recGain.gain.value = baseVol;
    // We route a submix bus -> masterGain AND recGain
    masterGain.disconnect();
    const mixBus = ctx.createGain();
    mixBus.gain.value = 1;
    mixBus.connect(masterGain);
    mixBus.connect(recGain);
    masterGain.connect(ctx.destination);
    recGain.connect(streamDest);

    scheduleEvents(ctx, mixBus, options?.startAtSec ?? 0);
  } else {
    scheduleEvents(ctx, masterGain, options?.startAtSec ?? 0);
  }

  return {
    stream: streamDest ? streamDest.stream : null,
    setMuted: (muted: boolean) => {
      masterGain.gain.setTargetAtTime(muted ? 0 : baseVol, ctx.currentTime, 0.03);
    },
    stop: () => {
      try {
        void ctx.close();
      } catch {
        // Ignore close errors
      }
    },
  };
}

function scheduleEvents(ctx: AudioContext, dest: AudioNode, startOffsetSec: number): void {
  const now = ctx.currentTime + 0.04;
  const totalSteps = 80; // 20.0s

  // 1. Driving Synth Bass + Percussive Pulse + Pad Chords
  for (let step = 0; step < totalSteps; step += 1) {
    const evTime = step * STEP_SEC - startOffsetSec;
    if (evTime < -0.05) continue;
    const t = now + Math.max(0, evTime);
    const { bass, chord } = getBassAndChordAtStep(step);

    // Driving 8th bass pulse
    const bassOsc = ctx.createOscillator();
    const bassFilter = ctx.createBiquadFilter();
    const bassGain = ctx.createGain();
    bassOsc.type = 'sawtooth';
    bassOsc.frequency.setValueAtTime(bass, t);
    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(520, t);
    bassGain.gain.setValueAtTime(0.001, t);
    bassGain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    bassGain.gain.exponentialRampToValueAtTime(0.001, t + STEP_SEC * 0.9);
    bassOsc.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(dest);
    bassOsc.start(t);
    bassOsc.stop(t + STEP_SEC);

    // Pad chord on beat 1 & 5 of each bar
    if (step % 4 === 0) {
      chord.forEach((freq) => {
        const pad = ctx.createOscillator();
        const padGain = ctx.createGain();
        pad.type = 'triangle';
        pad.frequency.setValueAtTime(freq, t);
        padGain.gain.setValueAtTime(0.001, t);
        padGain.gain.linearRampToValueAtTime(0.055, t + 0.06);
        padGain.gain.exponentialRampToValueAtTime(0.001, t + STEP_SEC * 3.8);
        pad.connect(padGain);
        padGain.connect(dest);
        pad.start(t);
        pad.stop(t + STEP_SEC * 3.9);
      });
    }

    // Kick on even steps, snare crisp noise hit on step % 4 === 2
    if (step % 2 === 0) {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(118, t);
      kick.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      kGain.gain.setValueAtTime(0.24, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      kick.connect(kGain);
      kGain.connect(dest);
      kick.start(t);
      kick.stop(t + 0.18);
    }

    if (step % 4 === 2) {
      const snareOsc = ctx.createOscillator();
      const sGain = ctx.createGain();
      snareOsc.type = 'square';
      snareOsc.frequency.setValueAtTime(210, t);
      snareOsc.frequency.exponentialRampToValueAtTime(95, t + 0.09);
      sGain.gain.setValueAtTime(0.08, t);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      snareOsc.connect(sGain);
      sGain.connect(dest);
      snareOsc.start(t);
      snareOsc.stop(t + 0.12);
    }
  }

  // 2. Iconic Detuned Brass Lead Fanfare
  MELODY_SEQUENCE.forEach((ev) => {
    const relTime = ev.step * STEP_SEC - startOffsetSec;
    const dur = ev.durSteps * STEP_SEC;
    if (relTime + dur <= 0) return;

    const t = now + Math.max(0, relTime);
    const playDur = relTime < 0 ? dur + relTime : dur;

    [-7, 0, 7].forEach((detuneCents) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(ev.freq, t);
      osc.detune.setValueAtTime(detuneCents, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.exponentialRampToValueAtTime(3400, t + Math.min(0.12, playDur * 0.4));
      filter.frequency.exponentialRampToValueAtTime(1700, t + playDur);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.03);
      gain.gain.setValueAtTime(0.08, Math.max(t + 0.04, t + playDur - 0.06));
      gain.gain.exponentialRampToValueAtTime(0.001, t + playDur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + playDur + 0.02);
    });
  });
}
