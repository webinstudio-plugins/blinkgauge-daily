let audio: AudioContext | undefined;
let muted = false;
export function unlockSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => undefined);
  } catch {
    /* Audio is optional on restricted clients. */
  }
}
export function muteSound(value: boolean) {
  muted = value;
}
export function tone(hz: number, duration = 0.08, delay = 0) {
  if (muted || !audio || audio.state !== 'running') return;
  const osc = audio.createOscillator(),
    gain = audio.createGain();
  const start = audio.currentTime + delay;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(hz, start);
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(0.09, start + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(start);
  osc.stop(start + duration);
}
export function finishChime() {
  [523, 659, 784, 1047].forEach((hz, i) => tone(hz, 0.16, i * 0.085));
}
