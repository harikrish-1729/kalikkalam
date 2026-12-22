// Short sound effects for each theme, made in the browser (no sound files to download).
// They only play when the player has switched sound effects on in the theme chooser.
let ac = null;
let out = null;

function audio() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ac = new C();
    out = ac.createGain();
    out.gain.value = 0.55;
    out.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** One note. `inst` shapes it: oscillator type, volume, length of the fade, filter, pitch slide. */
function note(a, midi, at, len, inst) {
  const t0 = a.currentTime + 0.02 + at;
  const dur = len * (inst.stretch || 1);
  const voices = inst.partials || [[1, 1]];
  for (const [mult, level] of voices) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = inst.type || 'sine';
    o.frequency.setValueAtTime(hz(midi) * mult, t0);
    if (inst.slide) o.frequency.exponentialRampToValueAtTime(hz(midi + inst.slide) * mult, t0 + dur);
    if (inst.detune) o.detune.value = inst.detune;
    const vol = (inst.vol || 0.12) * level;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (inst.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = o;
    if (inst.filter) {
      const f = a.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(inst.filter, t0);
      if (inst.sweep) f.frequency.exponentialRampToValueAtTime(inst.sweep, t0 + dur);
      o.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(out);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }
}

// Instruments
const I = {
  brass: { type: 'triangle', vol: 0.16, attack: 0.02 },
  clean: { type: 'sine', vol: 0.14, partials: [[1, 1], [2, 0.25]] },
  chip: { type: 'square', vol: 0.05 },
  soft: { type: 'sine', vol: 0.08, attack: 0.02 },
  sax: { type: 'sawtooth', vol: 0.07, filter: 1600, attack: 0.03 },
  synth: { type: 'sawtooth', vol: 0.05, filter: 500, sweep: 5000, detune: 7 },
  harp: { type: 'triangle', vol: 0.12, attack: 0.005, stretch: 1.6 },
  bell: { type: 'sine', vol: 0.1, attack: 0.005, stretch: 2.2, partials: [[1, 1], [2.76, 0.35], [5.4, 0.15]] },
};

// [midi note, start (s), length (s)] for each moment, per theme.
const C = (inst, notes) => ({ inst, notes });
const SONGS = {
  classic: {
    win: C(I.brass, [[72, 0, 0.18], [76, 0.14, 0.18], [79, 0.28, 0.18], [84, 0.42, 0.7]]),
    lose: C(I.brass, [[67, 0, 0.3], [64, 0.25, 0.3], [60, 0.5, 0.6]]),
    draw: C(I.brass, [[67, 0, 0.25], [72, 0.2, 0.5]]),
    nice: C(I.brass, [[79, 0, 0.12], [84, 0.08, 0.25]]),
    great: C(I.brass, [[76, 0, 0.12], [79, 0.08, 0.12], [84, 0.16, 0.12], [88, 0.24, 0.4]]),
  },
  modern: {
    win: C(I.clean, [[72, 0, 0.2], [76, 0.08, 0.2], [79, 0.16, 0.2], [83, 0.24, 0.2], [84, 0.32, 0.8], [79, 0.32, 0.8], [76, 0.32, 0.8]]),
    lose: C(I.clean, [[64, 0, 0.35], [60, 0.22, 0.6]]),
    draw: C(I.clean, [[72, 0, 0.3], [79, 0.15, 0.5]]),
    nice: C(I.clean, [[84, 0, 0.3]]),
    great: C(I.clean, [[84, 0, 0.2], [88, 0.1, 0.4]]),
  },
  retro: {
    win: C(I.chip, [[60, 0, 0.07], [64, 0.07, 0.07], [67, 0.14, 0.07], [72, 0.21, 0.07], [76, 0.28, 0.07], [79, 0.35, 0.07], [84, 0.42, 0.5]]),
    lose: C({ ...I.chip, slide: -12 }, [[67, 0, 0.25], [63, 0.25, 0.25], [60, 0.5, 0.7]]),
    draw: C(I.chip, [[72, 0, 0.1], [72, 0.15, 0.1], [79, 0.3, 0.3]]),
    nice: C(I.chip, [[83, 0, 0.06], [88, 0.06, 0.25]]),
    great: C(I.chip, [[72, 0, 0.05], [76, 0.05, 0.05], [79, 0.1, 0.05], [84, 0.15, 0.05], [88, 0.2, 0.3]]),
  },
  simple: {
    win: C(I.soft, [[76, 0, 0.2], [84, 0.15, 0.45]]),
    lose: C(I.soft, [[64, 0, 0.4]]),
    draw: C(I.soft, [[72, 0, 0.3]]),
    nice: C(I.soft, [[81, 0, 0.12]]),
    great: C(I.soft, [[81, 0, 0.1], [88, 0.08, 0.2]]),
  },
  jazzy: {
    win: C(I.sax, [[67, 0, 0.14], [70, 0.16, 0.12], [72, 0.3, 0.14], [75, 0.46, 0.12], [76, 0.6, 0.5], [64, 0.95, 0.6], [67, 0.95, 0.6], [72, 0.95, 0.6], [76, 0.95, 0.6]]),
    lose: C({ ...I.sax, slide: -5 }, [[67, 0, 0.35], [66, 0.35, 0.35], [65, 0.7, 0.8]]),
    draw: C(I.sax, [[72, 0, 0.15], [76, 0.18, 0.15], [79, 0.36, 0.4]]),
    nice: C(I.sax, [[79, 0, 0.1], [84, 0.12, 0.2]]),
    great: C(I.sax, [[72, 0, 0.1], [76, 0.1, 0.1], [79, 0.2, 0.1], [82, 0.3, 0.35]]),
  },
  complex: {
    win: C(I.synth, [[60, 0, 1.4], [67, 0, 1.4], [72, 0, 1.4], [76, 0.1, 1.3], [96, 0.6, 0.15], [100, 0.75, 0.15], [103, 0.9, 0.3]]),
    lose: C({ ...I.synth, filter: 2000, sweep: 200 }, [[48, 0, 1], [55, 0, 1]]),
    draw: C(I.synth, [[60, 0, 0.6], [67, 0, 0.6]]),
    nice: C({ ...I.synth, slide: 12, filter: 3000 }, [[84, 0, 0.12]]),
    great: C({ ...I.synth, slide: 12, filter: 3000 }, [[79, 0, 0.12], [84, 0.1, 0.12], [91, 0.2, 0.25]]),
  },
  beautiful: {
    win: C(I.harp, [72, 74, 76, 79, 81, 84, 86, 88, 91].map((n, i) => [n, i * 0.06, 0.6])),
    lose: C(I.harp, [[72, 0, 0.6], [67, 0.25, 0.6], [64, 0.5, 0.9]]),
    draw: C(I.harp, [[76, 0, 0.5], [79, 0.15, 0.5], [84, 0.3, 0.7]]),
    nice: C(I.harp, [[84, 0, 0.4], [88, 0.07, 0.5]]),
    great: C(I.harp, [[79, 0, 0.4], [84, 0.06, 0.4], [88, 0.12, 0.4], [91, 0.18, 0.6]]),
  },
  elegant: {
    win: C(I.bell, [[79, 0, 0.8], [84, 0.28, 0.8], [91, 0.56, 1.2]]),
    lose: C(I.bell, [[72, 0, 0.8], [67, 0.35, 1]]),
    draw: C(I.bell, [[76, 0, 0.8], [79, 0.3, 0.9]]),
    nice: C(I.bell, [[91, 0, 0.5]]),
    great: C(I.bell, [[84, 0, 0.5], [91, 0.15, 0.7]]),
  },
};

/** Play a theme's sound for a moment: win, lose, draw, nice or great. */
export function play(theme, moment) {
  try {
    if (localStorage.getItem('kk:sound') !== '1') return;
  } catch {
    return;
  }
  const song = (SONGS[theme] || SONGS.classic)[moment];
  const a = song && audio();
  if (!a) return;
  for (const [midi, at, len] of song.notes) note(a, midi, at, len, song.inst);
}
