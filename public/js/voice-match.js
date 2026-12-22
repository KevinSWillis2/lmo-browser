export const DEFAULT_VOICE_RULES = [
  {
    id: "bob-hothman",
    label: "eBob / Hothman",
    aliases: [
      "ebob",
      "e bob",
      "ebob junior",
      "bob junior",
      "meteor bob",
      "meteor bob junior",
      "doom bob",
      "*bob*",
      "*bob junior",
      "bob",
      "dennis hothman",
      "hothman",
    ],
    upvote: {
      clips: [
        "/sounds/bob-up-1.mp3",
        "/sounds/bob-up-2.mp3",
        "/sounds/bob-up-3.mp3",
        "/sounds/bob-up-4.mp3",
        "/sounds/bob-up-5.mp3",
        "/sounds/bob-up-6.mp3",
        "/sounds/bob-up-7.mp3",
        "/sounds/bob-up-8.mp3",
      ],
      speech: ["Ooh!", "Aah, thank you!", "Mmm!", "Ooh, nice!", "Well, hello there.", "Mmm, thank you!", "Ooh, cheeky!", "Aah, you are sweet."],
      speechVoice: "female",
    },
    downvote: {
      clips: ["/sounds/bob-down-1.mp3", "/sounds/bob-down-2.mp3"],
      speech: [
        "Are you sure you don't want to reconsider that downvote?",
        "Your downvote hurts a real person. Is that really what you want to do?",
      ],
      speechVoice: "female",
      alternate: true,
    },
  },
  {
    id: "yancy",
    label: "Yancy / Sir Yancelot",
    aliases: ["yancy", "sir yancelot", "yancelot"],
    upvote: {
      clips: ["/sounds/yancy-up.mp3"],
      speech: ["Indubitably."],
      speechVoice: "british",
    },
  },
  {
    id: "manimal",
    label: "Manimal",
    aliases: ["manimal"],
    upvote: {
      clips: ["/sounds/manimal-up.mp3"],
      speech: ["Thanks, I'm already rich and incredibly handsome, but I'll take it."],
      speechVoice: "deep",
    },
  },
  {
    id: "dom",
    label: "Dom",
    aliases: ["dom"],
    upvote: {
      clips: ["/sounds/dom-up.mp3"],
      speech: ["Thanks, but I still hate you."],
      speechVoice: "deadpan",
    },
  },
  {
    id: "dc",
    label: "DC / Dank Cthulhu",
    aliases: ["dc", "d.c.", "dank cthulhu", "dank cthulu", "dankcthulhu", "banned as dc", "banned as dank cthulhu"],
    upvote: {
      clips: ["/sounds/dc-up.mp3"],
      speech: ["Thanks, but your praise is meaningless."],
      speechVoice: "dry",
    },
  },
  {
    id: "unavailable",
    label: "Content Unavailable",
    aliases: ["content unavailable"],
    upvote: {
      clips: ["/sounds/unavailable-up.mp3"],
      speech: ["What part of unavailable do you not understand?"],
      speechVoice: "sarcastic",
    },
  },
  {
    id: "rathtar",
    label: "Rathtars / Necron",
    aliases: [
      "hauling them rathtars",
      "rowdy roddy rathtars",
      "rathtars",
      "rathtar",
      "necron",
    ],
    upvote: {
      clips: ["/sounds/rathtar-up.mp3"],
      speech: ["Aye Carumba!"],
      speechVoice: "energetic",
    },
  },
];

export function normalizeName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[_./]+/g, " ")
    .replace(/[^a-z0-9*\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function aliasMatches(name, alias) {
  const hay = normalizeName(name);
  const needle = normalizeName(alias);
  if (!hay || !needle) return false;
  if (hay === needle) return true;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*/g, "\\*?");
  const re = new RegExp(`(?:^|\\s|\\*)${escaped}(?:$|\\s|\\*)`, "i");
  if (re.test(hay) || re.test(` ${hay} `)) return true;
  if (needle.includes("bob") && /\*?e?\s*bob(?:\s+junior)?\*?/.test(hay)) return true;
  if (needle === "bob" && /(?:^|[\s*])bob(?:\s+junior)?(?:$|[\s*])/.test(hay)) return true;
  return hay.includes(needle) && needle.length >= 4;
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
      if (!aliasMatches(name, alias)) continue;
      const len = normalizeName(alias).length;
      if (len > bestLen) {
        best = rule;
        bestLen = len;
      }
    }
  }
  return best;
}

const playState = {
  downIndex: 0,
};

export function pickVoiceAction(rule, direction = "up") {
  if (!rule) return null;
  const pack = direction === "down" ? rule.downvote : rule.upvote;
  if (!pack || (!(pack.clips || []).length && !(pack.speech || []).length)) return null;
  const clips = pack.clips || [];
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
  globalThis.speechSynthesis.cancel();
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
