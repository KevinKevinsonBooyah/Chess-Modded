// Each voice is [start frequency, end frequency, duration, delay, volume, waveform].
const effects = {
  select: [[520, 420, 0.046, 0, 0.035]],
  move: [
    [330, 145, 0.085, 0, 0.13],
    [1200, 630, 0.033, 0, 0.048],
  ],
  opponent: [
    [250, 110, 0.092, 0, 0.12],
    [850, 390, 0.032, 0, 0.042],
  ],
  capture: [
    [440, 105, 0.13, 0, 0.13],
    [190, 65, 0.125, 0.024, 0.1, "sine"],
  ],
  castle: [
    [310, 155, 0.08, 0, 0.11],
    [440, 190, 0.092, 0.063, 0.1],
  ],
  check: [
    [494, 494, 0.13, 0.055, 0.075, "sine"],
    [622, 622, 0.15, 0.15, 0.065, "sine"],
  ],
  promotion: [
    [392, 392, 0.12, 0, 0.075, "sine"],
    [523, 523, 0.12, 0.069, 0.08, "sine"],
    [784, 784, 0.19, 0.137, 0.09, "sine"],
  ],
  start: [
    [330, 330, 0.14, 0, 0.07, "sine"],
    [440, 440, 0.15, 0.075, 0.075, "sine"],
    [554, 554, 0.19, 0.15, 0.077, "sine"],
  ],
  finish: [
    [440, 440, 0.22, 0, 0.08, "sine"],
    [349, 349, 0.22, 0.085, 0.08, "sine"],
    [262, 262, 0.31, 0.17, 0.095, "sine"],
  ],
  queue: [[659, 493, 0.085, 0, 0.078, "sine"]],
  cancel: [[270, 190, 0.075, 0, 0.055, "sine"]],
  review: [[440, 365, 0.043, 0, 0.045, "sine"]],
};
let audio;
export function playEffect(name) {
  try {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
    for (const [
      from,
      to,
      duration,
      delay,
      volume,
      wave = "triangle",
    ] of effects[name]) {
      const tone = audio.createOscillator(),
        gain = audio.createGain();
      const time = audio.currentTime + delay;
      tone.type = wave;
      tone.frequency.setValueAtTime(from, time);
      tone.frequency.exponentialRampToValueAtTime(to, time + duration);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.exponentialRampToValueAtTime(volume, time + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
      tone.connect(gain).connect(audio.destination);
      tone.start(time);
      tone.stop(time + duration);
    }
  } catch {}
}
