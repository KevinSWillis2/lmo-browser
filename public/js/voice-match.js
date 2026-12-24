import { DEFAULT_VOICE_RULES } from "./voice-map.js";

export { DEFAULT_VOICE_RULES };

const LEET = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
  "!": "i",
};

const NAME_ALIASES = [
  [/aircanaut/g, "arcanaut"],
  [/ircanaut/g, "arcanaut"],
  [/tyrannosaurus/g, "tyranosaurus"],
];

export function normalizeName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[_./\\-]+/g, " ")
    .replace(/[^a-z0-9*\s@$]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function compactName(value) {
  let compact = String(value || "")
    .toLowerCase()
    .split("")
    .map((ch) => LEET[ch] || ch)
    .join("")
    .replace(/[^a-z0-9]+/g, "");
  for (const [pattern, replacement] of NAME_ALIASES) {
    compact = compact.replace(pattern, replacement);
  }
  return compact;
}

function nameTokens(value) {
  return normalizeName(value)
    .split(" ")
    .map((token) => compactName(token))
    .filter(Boolean);
}

function isBobWordName(name) {
  const tokens = nameTokens(name);
  if (tokens.some((token) => /^(e?bob)(?!cat|bin|white)/.test(token))) return true;
  const compact = compactName(name);
  if (compact.includes("hothman")) return true;
  if (compact.includes("bobcat") || compact.includes("bobbin") || compact.includes("bobwhite")) return false;
  return /(?:^|[^a-z])e?bob/.test(normalizeName(name).replace(/\s+/g, "")) && !/bobcat|bobbin|bobwhite/.test(compact);
}

function aliasMatches(name, alias, rule) {
  const hay = normalizeName(name);
  const needle = normalizeName(alias);
  const hayCompact = compactName(name);
  const needleCompact = compactName(alias);
  if (!hayCompact || !needleCompact) return false;
  if (hay === needle || hayCompact === needleCompact) return true;

  if (rule?.match === "bob-word" || needleCompact === "bob" || needleCompact === "ebob") {
    return isBobWordName(name);
  }

  if (rule?.id === "arcanaut" || needleCompact.includes("arcanaut")) {
    return hayCompact.includes("arcanaut");
  }

  if (rule?.match === "contains" && needleCompact.length >= 6) {
    return hayCompact.includes(needleCompact);
  }

  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*/g, "\\*?");
  const re = new RegExp(`(?:^|\\s|\\*)${escaped}(?:$|\\s|\\*)`, "i");
  if (re.test(hay) || re.test(` ${hay} `)) return true;
  if (needleCompact.length >= 4 && hayCompact.includes(needleCompact)) return true;
  return false;
}

export function mergedVoiceRules(customRules = []) {
  const extras = Array.isArray(customRules) ? customRules.filter((rule) => rule && rule.id) : [];
  return [...extras, ...DEFAULT_VOICE_RULES];
}

export function matchVoiceRule(name, customRules = []) {
  const rules = mergedVoiceRules(customRules);
  let best = null;
  let bestLen = -1;
  for (const rule of rules) {
    for (const alias of rule.aliases || []) {
      if (!aliasMatches(name, alias, rule)) continue;
      const len = Math.max(normalizeName(alias).length, compactName(alias).length);
      if (len > bestLen) {
        best = rule;
        bestLen = len;
      }
    }
    if (rule.match === "bob-word" && isBobWordName(name) && bestLen < 3) {
      best = rule;
      bestLen = 3;
    }
    if (rule.id === "arcanaut" && compactName(name).includes("arcanaut") && bestLen < 8) {
      best = rule;
      bestLen = 8;
    }
  }
  return best;
}

const playState = {
  downIndex: 0,
};

const folderClipCache = new Map();

export function setFolderClips(dir, clips) {
  if (!dir) return;
  folderClipCache.set(dir, Array.isArray(clips) ? clips.filter(Boolean) : []);
}

export function clipsForPack(pack = {}) {
  const listed = pack.clipDir ? folderClipCache.get(pack.clipDir) : null;
  if (listed && listed.length) return listed;
  return pack.clips || [];
}

export async function refreshFolderClips(dir = "/sounds/bob") {
  try {
    const response = await fetch(`/api/sounds?dir=${encodeURIComponent(dir)}`);
    const data = await response.json();
    if (data?.ok && Array.isArray(data.clips) && data.clips.length) {
      setFolderClips(dir, data.clips);
      return data.clips;
    }
  } catch {
    /* keep bundled fallback clips */
  }
  return folderClipCache.get(dir) || [];
}

export function pickVoiceAction(rule, direction = "up") {
  if (!rule) return null;
  const pack = direction === "down" ? rule.downvote : rule.upvote;
  const clips = clipsForPack(pack || {});
  if (!pack || (!clips.length && !(pack.speech || []).length)) return null;
  const speech = pack.speech || [];
  let index = 0;
  if (pack.alternate) {
    index = playState.downIndex % Math.max(clips.length, speech.length, 1);
    playState.downIndex += 1;
  } else if (clips.length > 1 || speech.length > 1) {
    index = Math.floor(Math.random() * Math.max(clips.length, speech.length));
  }
  return {
    clip: clips[index] || clips[0] || "",
    speech: speech[index] || speech[0] || "",
    speechVoice: pack.speechVoice || "female",
    ruleId: rule.id,
    label: rule.label,
    direction,
  };
}

function voiceForHint(hint) {
  const voices = globalThis.speechSynthesis?.getVoices?.() || [];
  const prefer = {
    british: /en-GB|Daniel|Oliver|Google UK English Male/i,
    deep: /en-US.*(Guy|Christopher|Male)|Google US English/i,
    deadpan: /en-US.*(Eric|Steffan|Male)/i,
    dry: /en-US.*(Guy|Male)/i,
    sarcastic: /en-US.*(Roger|Male)/i,
    energetic: /en-US.*(Andrew|Male)/i,
    female: /en-US.*(Jenny|Ava|Emma|Samantha|Female)|Google US English Female/i,
  }[hint] || /en-/i;
  return voices.find((voice) => prefer.test(`${voice.lang} ${voice.name}`)) || voices[0] || null;
}

export function speakFallback(text, hint = "female") {
  if (!text || !globalThis.speechSynthesis) return false;
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = voiceForHint(hint);
  if (voice) utterance.voice = voice;
  utterance.rate = hint === "deadpan" || hint === "dry" ? 0.92 : 1.02;
  utterance.pitch = hint === "deep" || hint === "dry" ? 0.7 : hint === "female" ? 1.15 : 1;
  globalThis.speechSynthesis.speak(utterance);
  return true;
}

export function resolveVoteFromTarget(target) {
  return voteDirectionFromEvent({ target });
}

export async function playVoiceAction(action) {
  if (!action) return { ok: false, mode: "none" };
  const { playClip, unlockAudio } = await import("./audio-unlock.js");
  await unlockAudio();
  if (action.clip) {
    const played = await playClip(action.clip);
    if (played.ok) return { ok: true, mode: "clip", clip: played.clip || action.clip, speech: action.speech };
  }
  const spoken = speakFallback(action.speech, action.speechVoice);
  return { ok: spoken, mode: spoken ? "speech" : "none", speech: action.speech };
}

export function voteTargetFromEvent(event) {
  return voteDirectionFromEvent(event);
}

export function findCommentRoot(node) {
  return node?.closest?.(
    ".post, .comment, [data-role='post'], article, li[id*='post'], .forum-post, .thread-post, [data-testid='post']"
  );
}

export function authorNameFromComment(root) {
  if (!root) return "";
  const author =
    root.querySelector?.(
      ":scope > .post-header [data-username], :scope > header [data-username], [data-username], .post-header .author a, .author a, .author, .username"
    ) || null;
  if (!author) return "";
  return (author.getAttribute("data-username") || author.textContent || "").trim().replace(/\s+/g, " ");
}

export function voteDirectionFromEvent(event) {
  const target = event.target?.closest?.(
    "button, a, [role='button'], .vote, .vote-up, .vote-down, [data-action='upvote'], [data-action='downvote'], [data-role*='vote'], [aria-label*='ote'], [title*='ote']"
  );
  if (!target) return null;
  const blob = [
    target.className,
    target.getAttribute("aria-label"),
    target.getAttribute("title"),
    target.getAttribute("data-role"),
    target.getAttribute("data-action"),
    target.textContent,
  ]
    .join(" ")
    .toLowerCase();
  if (/down.?vote|vote.?down|downvote|vote-down|thumbs.?down/.test(blob)) return { direction: "down", target };
  if (/up.?vote|vote.?up|upvote|vote-up|thumbs.?up/.test(blob)) return { direction: "up", target };
  return null;
}

export function allMappedClips(customRules = []) {
  const clips = [];
  for (const rule of mergedVoiceRules(customRules)) {
    for (const clip of clipsForPack(rule.upvote || {})) clips.push({ rule, clip, direction: "up" });
    for (const clip of clipsForPack(rule.downvote || {})) clips.push({ rule, clip, direction: "down" });
  }
  return clips;
}
