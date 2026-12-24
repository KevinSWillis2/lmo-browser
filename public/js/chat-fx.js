export const FX_TAGS = [
  "boom",
  "throb",
  "throbbing",
  "melt",
  "melting",
  "flip",
  "flipping",
  "shake",
  "rainbow",
  "confetti",
  "spoiler",
];

const TAG_ALIASES = {
  throbbing: "throb",
  melting: "melt",
  flipping: "flip",
};

const FX_RE = /\{(boom|throb|throbbing|melt|melting|flip|flipping|shake|rainbow|confetti|spoiler)\}([\s\S]*?)\{\/(boom|throb|throbbing|melt|melting|flip|flipping|shake|rainbow|confetti|spoiler)?\}/gi;

export function canonicalFxTag(tag) {
  const key = String(tag || "").toLowerCase();
  return TAG_ALIASES[key] || key;
}

export function parseChatFx(text) {
  const source = String(text || "");
  const parts = [];
  let last = 0;
  source.replace(FX_RE, (match, tag, inner, close, offset) => {
    if (close && canonicalFxTag(close) !== canonicalFxTag(tag)) return match;
    if (offset > last) parts.push({ type: "text", value: source.slice(last, offset) });
    parts.push({ type: "fx", tag: canonicalFxTag(tag), value: inner });
    last = offset + match.length;
    return match;
  });
  if (last < source.length) parts.push({ type: "text", value: source.slice(last) });
  return parts;
}

export function hasChatFx(text) {
  return parseChatFx(text).some((part) => part.type === "fx");
}

export function wrapChatFx(text, tag) {
  const canonical = canonicalFxTag(tag);
  const body = String(text ?? "");
  if (!body) return "";
  return `{${canonical}}${body}{/}`;
}

export function escapeFxHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderChatFxHtml(text) {
  return parseChatFx(text)
    .map((part) => {
      if (part.type !== "fx") return escapeFxHtml(part.value).replace(/\n/g, "<br>");
      return `<span class="s1p-fx s1p-fx-${part.tag} s1p-fx-play" data-s1p-fx="${part.tag}" tabindex="0">${escapeFxHtml(part.value)}</span>`;
    })
    .join("");
}

export const DEFAULT_FX_LOOP_SEC = 10;

export function clampFxLoopSec(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_FX_LOOP_SEC;
  return Math.min(60, Math.max(1, Math.round(num)));
}

export function prefersReducedMotion(view = globalThis) {
  try {
    return Boolean(view.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

export function chatFxCss() {
  return `
    .s1p-fx { display: inline-block; position: relative; transform: translateZ(0); will-change: transform, opacity, filter; cursor: pointer; }
    @media (prefers-reduced-motion: reduce) {
      .s1p-fx-play { animation-duration: .01ms !important; animation-iteration-count: 1 !important; }
      .s1p-fx-shock, .s1p-fx-spark, .s1p-fx-confetti-bit { display: none !important; }
    }
    .s1p-fx-play.s1p-fx-boom { animation: s1p-boom .72s cubic-bezier(.2,1.4,.3,1) both; }
    .s1p-fx-play.s1p-fx-throb { animation: s1p-throb 1.05s ease-in-out 2 both; }
    .s1p-fx-play.s1p-fx-melt { animation: s1p-melt 1.15s ease-in both; }
    .s1p-fx-play.s1p-fx-flip { animation: s1p-flip .9s cubic-bezier(.2,.8,.2,1) both; transform-style: preserve-3d; }
    .s1p-fx-play.s1p-fx-shake { animation: s1p-shake .55s ease-in-out both; }
    .s1p-fx-play.s1p-fx-rainbow { animation: s1p-rainbow 1.2s linear both; }
    .s1p-fx-spoiler { color: transparent; background: #3a4158; border-radius: 6px; padding: 0 4px; }
    .s1p-fx-spoiler.s1p-fx-revealed { color: inherit; background: transparent; }
    .s1p-fx-shock { position: absolute; inset: -8px; border: 2px solid rgba(255, 214, 90, .9); border-radius: 999px; pointer-events: none; animation: s1p-shock .7s ease-out both; }
    .s1p-fx-spark { position: absolute; width: 6px; height: 6px; border-radius: 50%; pointer-events: none; animation: s1p-spark .7s ease-out both; }
    .s1p-fx-confetti-bit { position: absolute; width: 6px; height: 10px; pointer-events: none; animation: s1p-confetti .9s ease-out both; }
    @keyframes s1p-boom { 0% { transform: scale(.4) rotate(-8deg); filter: brightness(2); } 45% { transform: scale(1.28) rotate(3deg); } 100% { transform: scale(1) rotate(0); filter: none; } }
    @keyframes s1p-throb { 0%,100% { transform: scale(1); text-shadow: 0 0 0 transparent; } 50% { transform: scale(1.16); text-shadow: 0 0 12px #ff5d9a, 0 0 22px #b6ff3b; } }
    @keyframes s1p-melt { 0% { transform: scaleY(1) skewX(0); filter: none; } 55% { transform: scaleY(1.18) skewX(-8deg) translateY(4px); filter: blur(.4px); } 100% { transform: scaleY(.92) skewX(4deg) translateY(7px); filter: blur(.2px); } }
    @keyframes s1p-flip { 0% { transform: perspective(420px) rotateY(0) rotateZ(0); } 50% { transform: perspective(420px) rotateY(180deg) rotateZ(12deg); } 100% { transform: perspective(420px) rotateY(360deg) rotateZ(0); } }
    @keyframes s1p-shake { 0%,100% { transform: translateX(0); } 20% { transform: translateX(-5px) rotate(-2deg); } 40% { transform: translateX(5px) rotate(2deg); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
    @keyframes s1p-rainbow { 0% { color: #ff5d73; } 25% { color: #ffd65a; } 50% { color: #b6ff3b; } 75% { color: #5ad0ff; } 100% { color: #d48cff; } }
    @keyframes s1p-shock { 0% { transform: scale(.4); opacity: .95; } 100% { transform: scale(1.8); opacity: 0; } }
    @keyframes s1p-spark { 0% { transform: translate(0,0) scale(1); opacity: 1; } 100% { transform: translate(var(--dx), var(--dy)) scale(.2); opacity: 0; } }
    @keyframes s1p-confetti { 0% { transform: translate(0,0) rotate(0); opacity: 1; } 100% { transform: translate(var(--dx), var(--dy)) rotate(220deg); opacity: 0; } }
  `;
}

function retrigger(node) {
  node.classList.remove("s1p-fx-play");
  void node.offsetWidth;
  node.classList.add("s1p-fx-play");
  decorateFx(node);
}

function decorateFx(node) {
  node.querySelectorAll(".s1p-fx-shock, .s1p-fx-spark, .s1p-fx-confetti-bit").forEach((bit) => bit.remove());
  const tag = node.dataset.s1pFx;
  if (tag === "boom") {
    const shock = node.ownerDocument.createElement("i");
    shock.className = "s1p-fx-shock";
    node.appendChild(shock);
    for (let i = 0; i < 8; i += 1) {
      const spark = node.ownerDocument.createElement("i");
      spark.className = "s1p-fx-spark";
      const angle = (Math.PI * 2 * i) / 8;
      spark.style.setProperty("--dx", `${Math.cos(angle) * 28}px`);
      spark.style.setProperty("--dy", `${Math.sin(angle) * 22}px`);
      spark.style.background = i % 2 ? "#ffd65a" : "#ff5d73";
      spark.style.left = "50%";
      spark.style.top = "50%";
      node.appendChild(spark);
    }
  }
  if (tag === "confetti") {
    const colors = ["#b6ff3b", "#ff5d73", "#5ad0ff", "#ffd65a", "#d48cff"];
    for (let i = 0; i < 10; i += 1) {
      const bit = node.ownerDocument.createElement("i");
      bit.className = "s1p-fx-confetti-bit";
      bit.style.background = colors[i % colors.length];
      bit.style.left = "50%";
      bit.style.top = "40%";
      bit.style.setProperty("--dx", `${(i - 5) * 10}px`);
      bit.style.setProperty("--dy", `${18 + (i % 4) * 8}px`);
      node.appendChild(bit);
    }
  }
}

const loopState = {
  intervalSec: DEFAULT_FX_LOOP_SEC,
  timer: 0,
  reducedMotion: false,
};

export function setChatFxLoopInterval(seconds) {
  loopState.intervalSec = clampFxLoopSec(seconds);
  loopState.reducedMotion = prefersReducedMotion();
  scheduleChatFxLoop(typeof document !== "undefined" ? document : null);
  return loopState.intervalSec;
}

export function getChatFxLoopInterval() {
  return loopState.intervalSec;
}

function replayAllFx(root) {
  const scope = root && root.querySelectorAll ? root : typeof document !== "undefined" ? document : null;
  if (!scope) return 0;
  let count = 0;
  scope.querySelectorAll(".s1p-fx").forEach((node) => {
    if (node.classList.contains("s1p-fx-spoiler") && !node.classList.contains("s1p-fx-revealed")) return;
    retrigger(node);
    count += 1;
  });
  return count;
}

export function scheduleChatFxLoop(root = typeof document !== "undefined" ? document : null) {
  if (loopState.timer) {
    clearTimeout(loopState.timer);
    loopState.timer = 0;
  }
  if (!root) return;
  loopState.reducedMotion = prefersReducedMotion(root.defaultView || globalThis);
  if (loopState.reducedMotion) return;
  const wait = clampFxLoopSec(loopState.intervalSec) * 1000;
  loopState.timer = setTimeout(() => {
    replayAllFx(root);
    scheduleChatFxLoop(root);
  }, wait);
  loopState.timer.unref?.();
}

export function stopChatFxLoop() {
  if (loopState.timer) {
    clearTimeout(loopState.timer);
    loopState.timer = 0;
  }
}

export function bindChatFx(root = document) {
  const scope = root && root.addEventListener ? root : document;
  if (scope.__s1pFxBound) {
    scheduleChatFxLoop(scope.ownerDocument || scope);
    return;
  }
  scope.__s1pFxBound = true;
  scope.addEventListener("click", (event) => {
    const node = event.target.closest?.(".s1p-fx");
    if (!node) return;
    if (node.classList.contains("s1p-fx-spoiler")) node.classList.add("s1p-fx-revealed");
    retrigger(node);
  });
  scheduleChatFxLoop(scope.ownerDocument || scope);
}

export function applyChatFx(root = document) {
  const doc = root.ownerDocument || root;
  const scope = root.body || root;
  if (!scope || !doc.createTreeWalker) return 0;
  const walker = doc.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  let changed = 0;
  for (const node of nodes) {
    const value = node.nodeValue || "";
    if (!/\{[a-z]+\}/i.test(value) || !/\{\//.test(value)) continue;
    const parent = node.parentElement;
    if (!parent || parent.closest("script, style, textarea, noscript, .s1p-fx, .s1p-embed, [contenteditable='true'], [contenteditable='plaintext-only'], .s1p-fx-preview, .s1p-fx-preview-strip")) continue;
    const parts = parseChatFx(value);
    if (!parts.some((part) => part.type === "fx")) continue;
    const frag = doc.createDocumentFragment();
    for (const part of parts) {
      if (part.type !== "fx") {
        frag.appendChild(doc.createTextNode(part.value));
        continue;
      }
      const span = doc.createElement("span");
      span.className = `s1p-fx s1p-fx-${part.tag} s1p-fx-play`;
      span.dataset.s1pFx = part.tag;
      span.tabIndex = 0;
      span.textContent = part.value;
      decorateFx(span);
      frag.appendChild(span);
    }
    parent.replaceChild(frag, node);
    changed += 1;
  }
  if (changed) scheduleChatFxLoop(doc);
  return changed;
}
