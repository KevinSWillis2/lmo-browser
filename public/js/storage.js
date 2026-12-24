const KEY = "sh1tp0st3r.v1";

const DEFAULTS = {
  pinned: [],
  highlights: {},
  mutes: [],
  snippets: [
    { id: "s1", label: "Cinema", value: "Absolute cinema." },
    { id: "s2", label: "Cope", value: "Massive cope." },
  ],
  compact: false,
  refreshSec: 0,
  readerPreferred: false,
  drive: {
    folderInput: "",
    folderId: "",
    clientId: "",
  },
  voiceRules: [],
  voiceEnabled: true,
  chatFxEnabled: true,
  chatFxLoopSec: 10,
  autoOpenEmbeds: null,
  secretPassphrase: "",
  removeAds: false,
};

export function defaultAutoOpenEmbeds(width = globalThis.innerWidth || 390) {
  return Number(width) <= 820;
}

export function resolvedAutoOpenEmbeds(state, width) {
  if (state?.autoOpenEmbeds === true || state?.autoOpenEmbeds === false) return state.autoOpenEmbeds;
  return defaultAutoOpenEmbeds(width);
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULTS),
      ...parsed,
      drive: { ...structuredClone(DEFAULTS).drive, ...(parsed.drive || {}) },
      voiceRules: Array.isArray(parsed.voiceRules) ? parsed.voiceRules : [],
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function saveState(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}
