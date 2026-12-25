// The app's one small sound (follow along + rest timer). Browser only.
// One AudioContext, started from a tap (iPhone only allows sound that way).
let audioCtx: AudioContext | null = null;

export function primeAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
    }
    void audioCtx.resume();
  } catch {
    /* no sound on this device */
  }
}

export function playBeep(hi: boolean) {
  try {
    const ctx = audioCtx;
    if (ctx && ctx.state === "running") {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = hi ? 880 : 520;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.18);
    }
  } catch {
    /* no sound */
  }
  try {
    navigator.vibrate?.(hi ? 40 : 20);
  } catch {
    /* no vibration */
  }
}

// Sound on/off, remembered on this phone (Follow along's Beeps button).
export const SOUND_KEY = "xclr-follow-sound";
export function soundOn(): boolean {
  try {
    return (localStorage.getItem(SOUND_KEY) ?? "on") === "on";
  } catch {
    return true;
  }
}
