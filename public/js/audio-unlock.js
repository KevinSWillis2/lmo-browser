const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAwF8AAAB9AAACABAAZGF0YQEAAACAgA==";

const state = {
  unlocked: false,
  context: null,
  buffers: new Map(),
  playing: new Set(),
  htmlVoices: new Set(),
};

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

async function decodeClip(src) {
  if (state.buffers.has(src)) return state.buffers.get(src);
  const ctx = audioContext();
  if (!ctx) return null;
  const response = await fetch(src);
  if (!response.ok) throw new Error(`clip HTTP ${response.status}`);
  const bytes = await response.arrayBuffer();
  const buffer = await ctx.decodeAudioData(bytes.slice(0));
  state.buffers.set(src, buffer);
  return buffer;
}

export async function preloadClip(clip) {
  const src = resolveSoundUrl(clip);
  if (!src) return null;
  try {
    return await decodeClip(src);
  } catch {
    return null;
  }
}

export async function preloadClips(clips = []) {
  const unique = [...new Set((clips || []).filter(Boolean))];
  await Promise.all(unique.map((clip) => preloadClip(clip)));
  return unique.length;
}

export async function unlockAudio() {
  const ctx = audioContext();
  try {
    if (ctx?.state === "suspended") await ctx.resume();
  } catch {
    /* resume can fail before a gesture */
  }
  if (ctx) {
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      /* ignore silent tick failures */
    }
  }
  try {
    const audio = new Audio(SILENT_WAV);
    audio.playsInline = true;
    audio.muted = true;
    audio.setAttribute("playsinline", "");
    audio.setAttribute("webkit-playsinline", "");
    await audio.play();
    audio.pause();
  } catch {
    /* HTMLAudio unlock is best-effort */
  }
  state.unlocked = Boolean(ctx ? ctx.state === "running" : true);
  return { ok: true, unlocked: state.unlocked };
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

function playHtmlFallback(src) {
  if (typeof Audio === "undefined") return Promise.resolve({ ok: false, mode: "none" });
  const audio = new Audio(src);
  audio.playsInline = true;
  audio.setAttribute("playsinline", "");
  audio.setAttribute("webkit-playsinline", "");
  audio.preload = "auto";
  state.htmlVoices.add(audio);
  const done = audio.play().then(
    () =>
      new Promise((resolve) => {
        const finish = () => {
          state.htmlVoices.delete(audio);
          resolve({ ok: true, mode: "clip-element", clip: src });
        };
        audio.addEventListener("ended", finish, { once: true });
        audio.addEventListener("error", () => {
          state.htmlVoices.delete(audio);
          resolve({ ok: false, mode: "clip-element", clip: src });
        }, { once: true });
      })
  );
  return done.catch((error) => {
    state.htmlVoices.delete(audio);
    return { ok: false, mode: "clip-element", clip: src, error: error?.message || "play failed" };
  });
}

export async function playClip(clip) {
  const src = resolveSoundUrl(clip);
  if (!src) return { ok: false, mode: "none" };
  await unlockAudio();
  const ctx = audioContext();
  if (ctx) {
    try {
      if (ctx.state === "suspended") await ctx.resume();
      const buffer = await decodeClip(src);
      if (buffer) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        state.playing.add(source);
        source.onended = () => state.playing.delete(source);
        source.start(0);
        return { ok: true, mode: "webaudio", clip: src, duration: buffer.duration };
      }
    } catch (error) {
      const fallback = await playHtmlFallback(src);
      if (fallback.ok) return fallback;
      return { ok: false, mode: "webaudio", clip: src, error: error?.message || "decode failed" };
    }
  }
  return playHtmlFallback(src);
}

export function playingClipCount() {
  return state.playing.size + state.htmlVoices.size;
}

export function toolsTestAction(clip, speech = "") {
  return {
    clip: resolveSoundUrl(clip),
    speech,
    speechVoice: "female",
    source: "tools-test",
  };
}
