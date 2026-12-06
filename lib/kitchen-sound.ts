"use client";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new Ctx();
  }
  return sharedCtx;
}

export async function unlockKitchenAudio(): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    return ctx.state === "running";
  } catch {
    return false;
  }
}

function strikeBell(ctx: AudioContext, startTime: number, baseFreq: number, duration: number, gainPeak: number) {
  const freqs = [baseFreq, baseFreq * 1.5, baseFreq * 2.02];
  const weights = [0.65, 0.25, 0.1];

  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak * weights[idx], startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  });
}

/** Synthesizes a clear multi-strike service bell chime via Web Audio API. */
export async function playKitchenBell(kind: "order" | "ready" = "order"): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    if (ctx.state !== "running") return false;

    const now = ctx.currentTime + 0.02;
    if (kind === "order") {
      // Distinct double-strike service bell (D6 -> F#6 -> A6)
      strikeBell(ctx, now, 1174.66, 0.55, 0.45);
      strikeBell(ctx, now + 0.24, 1479.98, 0.65, 0.45);
      strikeBell(ctx, now + 0.52, 1760.0, 0.85, 0.48);
    } else {
      strikeBell(ctx, now, 880.0, 0.45, 0.35);
      strikeBell(ctx, now + 0.2, 1318.51, 0.6, 0.35);
    }
    return true;
  } catch {
    return false;
  }
}
