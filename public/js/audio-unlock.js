const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAwF8AAAB9AAACABAAZGF0YQEAAACAgA==";

const state = {
  unlocked: false,
  audio: null,
  context: null,
};

function audioElement() {
  if (typeof Audio === "undefined") return null;
  if (!state.audio) {
    state.audio = new Audio();
    state.audio.playsInline = true;
    state.audio.setAttribute("playsinline", "");
    state.audio.setAttribute("webkit-playsinline", "");
    state.audio.preload = "auto";
  }
  return state.audio;
}

function audioContext() {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctx) return null;
  if (!state.context) state.context = new Ctx();
  return state.context;
}

export function isAudioUnlocked() {
  return state.unlocked;
}

export function resolveSoundUrl(clip, origin = globalThis.location?.origin || "") {
  const raw = String(clip || "");
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw) || raw.startsWith("data:") || raw.startsWith("blob:")) return raw;
  if (raw.startsWith("/")) return `${origin}${raw}`;
  return raw;
}

export async function unlockAudio() {
  const audio = audioElement();
  const ctx = audioContext();
  try {
    if (ctx?.state === "suspended") await ctx.resume();
  } catch {
    /* resume can fail before a gesture */
  }
  if (audio) {
    try {
      audio.muted = true;
      audio.src = SILENT_WAV;
      await audio.play();
      audio.pause();
      audio.muted = false;
      audio.currentTime = 0;
    } catch {
      audio.muted = false;
    }
  }
  state.unlocked = true;
  return { ok: true, unlocked: true };
}

export function bindAudioUnlock(root = globalThis.document) {
  if (!root || root.__s1pAudioUnlockBound) return;
  root.__s1pAudioUnlockBound = true;
  const unlock = () => {
    unlockAudio().catch(() => {});
  };
  root.addEventListener("pointerdown", unlock, { capture: true, passive: true });
  root.addEventListener("touchstart", unlock, { capture: true, passive: true });
  root.addEventListener("keydown", unlock, { capture: true });
}

export async function playClip(clip) {
  const src = resolveSoundUrl(clip);
  if (!src) return { ok: false, mode: "none" };
  await unlockAudio();
  const audio = audioElement();
  if (!audio) return { ok: false, mode: "none" };
  try {
    audio.pause();
    audio.muted = false;
    audio.src = src;
    audio.playsInline = true;
    await audio.play();
    return { ok: true, mode: "clip", clip: src };
  } catch (error) {
    return { ok: false, mode: "clip", clip: src, error: error?.message || "play failed" };
  }
}

export function toolsTestAction(clip, speech = "") {
  return {
    clip: resolveSoundUrl(clip),
    speech,
    speechVoice: "female",
    source: "tools-test",
  };
}
