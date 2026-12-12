// A short burst excites the wood's resonances. The body rings longer than the attack.
let audio;
const patterns = {
  select: [[0, 1.5, 0.11]],
  review: [[0, 1.18, 0.32]],
  queue: [[0, 1.3, 0.33]],
  cancel: [[0, 0.86, 0.24]],
  move: [[0, 1, 0.85]],
  opponent: [[0, 0.91, 0.84]],
  capture: [
    [0, 1.24, 0.53],
    [0.045, 0.83, 1],
  ],
  castle: [
    [0, 1, 0.78],
    [0.11, 0.83, 0.9],
  ],
  promotion: [
    [0, 0.9, 0.85],
    [0.085, 1.4, 0.52],
  ],
  start: [
    [0, 0.82, 0.52],
    [0.1, 1.06, 0.65],
  ],
  finish: [
    [0, 0.89, 0.8],
    [0.16, 0.69, 0.64],
  ],
  check: [[0.075, 1.06, 0.24]],
};
function knock(delay, pitch, volume) {
  const rate = audio.sampleRate;
  const sample = audio.createBuffer(1, Math.floor(rate * 0.24), rate);
  const wave = sample.getChannelData(0);
  pitch *= 0.84 + 0.045 * Math.random();
  const modes = [
    [178, 0.028, 0.31],
    [343, 0.019, 0.21],
    [592, 0.022, 0.16],
    [917, 0.016, 0.072],
    [1460, 0.01, 0.048],
    [2810, 0.004, 0.015],
  ];
  for (const [hz, decay, weight] of modes) {
    const step = (2 * Math.PI * hz * pitch) / rate;
    const fade = Math.exp(-1 / (rate * decay));
    let amplitude = weight;
    for (let i = 0; i < wave.length; i++) {
      wave[i] += Math.sin(i * step) * amplitude;
      amplitude *= fade;
    }
  }
  let last = 0;
  for (let i = 0; i < wave.length; i++) {
    const t = i / rate;
    const noise = Math.random() - 0.5;
    last = 0.6 * last + 0.4 * noise;
    wave[i] =
      0.42 *
      volume *
      Math.min(1, t * 1250) *
      (wave[i] +
        last * (0.84 * Math.exp(-t / 0.004) + 0.09 * Math.exp(-t / 0.03)));
    if (t > 0.018) wave[i] += 0.095 * wave[i - Math.floor(0.018 * rate)];
  }
  const source = audio.createBufferSource();
  source.buffer = sample;
  source.connect(audio.destination);
  source.start(audio.currentTime + delay);
}
export function playEffect(name) {
  if (name === "select" || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume().catch(() => {});
  for (const hit of patterns[name] || patterns.move) knock(...hit);
}
