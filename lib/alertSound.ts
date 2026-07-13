// Short synthesized alert tone for staff boards (Salón/Cocina/Barra/Caja) — no binary
// asset needed, built with the Web Audio API so it's identical everywhere. Pure client
// module: the AudioContext is created lazily inside the functions below, never at
// module scope, since these components' bodies also run once during SSR (no `window`).

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  return ctx;
}

// Two-note "ding" — short and non-alarming, meant to draw a glance, not a wince.
export function playAlertTone(): void {
  const audioCtx = getContext();
  if (!audioCtx) return;
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});

  const now = audioCtx.currentTime;
  [880, 1175].forEach((freq, i) => {
    const start = now + i * 0.14;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.2, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.14);
  });
}

// Browsers suspend audio until a user gesture. These are POS screens with frequent
// taps, so this is a low-risk gap — but it closes the window between a fresh page
// load and the very first tap of a shift. Call once on mount; cleanup on unmount.
export function unlockAudioOnFirstInteraction(): () => void {
  const audioCtx = getContext();
  if (!audioCtx) return () => {};
  const unlock = () => {
    audioCtx.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  return () => window.removeEventListener("pointerdown", unlock);
}
