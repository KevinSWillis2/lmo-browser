const comboByKey = new Map();

export function heatTier(combo) {
  if (combo >= 20) return "rainbow";
  if (combo >= 12) return "red";
  if (combo >= 8) return "orange";
  if (combo >= 4) return "yellow";
  return "green";
}

export function scoreLabel(combo) {
  if (combo >= 25) return "OVER 9000!";
  if (combo >= 18) return "GODLIKE!";
  if (combo >= 14) return "UNSTOPPABLE!";
  if (combo >= 10) return "ULTRA!";
  if (combo >= 7) return "MEGA!";
  if (combo >= 5) return "SUPER UPVOTE!";
  if (combo >= 3) return `×${combo} COMBO!`;
  if (combo === 2) return "+100!";
  return `+${100 + combo * 50}!`;
}

export function superUpvoteCss() {
  return `
    .s1p-super-btn { transform-origin: center center; transition: transform .18s cubic-bezier(.2,1.6,.3,1), filter .18s ease, background-color .18s ease, color .18s ease; max-width: 4.8em; overflow: visible; }
    .s1p-super-btn.s1p-heat-rainbow, .s1p-super-btn.s1p-heat-red, .s1p-super-btn.s1p-heat-orange { margin-right: 8px; }
    .s1p-super-btn.s1p-heat-green { color: #16a34a !important; filter: drop-shadow(0 0 4px rgba(34,197,94,.7)); }
    .s1p-super-btn.s1p-heat-yellow { color: #eab308 !important; filter: drop-shadow(0 0 6px rgba(234,179,8,.8)); }
    .s1p-super-btn.s1p-heat-orange { color: #f97316 !important; filter: drop-shadow(0 0 8px rgba(249,115,22,.85)); }
    .s1p-super-btn.s1p-heat-red { color: #ef4444 !important; filter: drop-shadow(0 0 10px rgba(239,68,68,.9)); }
    .s1p-super-btn.s1p-heat-rainbow { animation: s1p-super-rainbow .7s linear infinite; filter: drop-shadow(0 0 12px rgba(255,255,255,.8)); }
    .s1p-super-pop { position: fixed; z-index: 2147483001; pointer-events: none; font: 900 16px/1 "Trebuchet MS", sans-serif; color: #fff; text-shadow: 0 2px 0 #111, 0 0 10px #facc15; animation: s1p-super-float .85s ease-out both; }
    .s1p-super-bit { position: fixed; z-index: 2147483000; width: 7px; height: 11px; pointer-events: none; border-radius: 2px; animation: s1p-super-confetti .8s ease-out both; }
    .s1p-super-reset { margin-left: 4px; border: 0; border-radius: 999px; background: transparent; color: #94a3b8; font: 700 10px/1 sans-serif; padding: 2px 5px; cursor: pointer; }
    .s1p-super-masher { width: 100%; min-height: 72px; margin: 22px 0 36px; border-radius: 18px; background: #14532d; color: #ecfccb; font-weight: 900; font-size: 18px; }
    .s1p-super-masher.s1p-heat-green { background: #166534 !important; color: #ecfccb !important; }
    .s1p-super-masher.s1p-heat-yellow { background: #a16207 !important; color: #fef9c3 !important; }
    .s1p-super-masher.s1p-heat-orange { background: #c2410c !important; color: #ffedd5 !important; }
    .s1p-super-masher.s1p-heat-red { background: #b91c1c !important; color: #fee2e2 !important; }
    .s1p-super-masher.s1p-heat-rainbow { background: linear-gradient(90deg, #ef4444, #facc15, #22c55e, #38bdf8, #e879f9) !important; color: #111827 !important; }
    .s1p-super-shared { display: inline-flex; align-items: center; margin-left: 6px; padding: 1px 6px; border-radius: 999px; background: #14532d; color: #bbf7d0; font: 800 10px/1.4 -apple-system, sans-serif; }
    @keyframes s1p-super-float { 0% { transform: translate(-50%, 0) scale(.6); opacity: 0; } 20% { opacity: 1; transform: translate(-50%, -8px) scale(1.15); } 100% { transform: translate(-50%, -46px) scale(1); opacity: 0; } }
    @keyframes s1p-super-confetti { 0% { transform: translate(0,0) rotate(0); opacity: 1; } 100% { transform: translate(var(--dx), var(--dy)) rotate(240deg); opacity: 0; } }
    @keyframes s1p-super-rainbow { 0% { color: #ef4444; } 25% { color: #facc15; } 50% { color: #22c55e; } 75% { color: #38bdf8; } 100% { color: #e879f9; } }
  `;
}

function commentRoot(button) {
  return button?.closest?.(".post, .comment, [data-role='post'], article, [data-testid='post'], [data-s1p-masher]") || null;
}

function commentKey(button) {
  const root = commentRoot(button);
  return root?.getAttribute("data-id") || root?.id || root?.getAttribute("data-s1p-masher") || button;
}

export function commentIdFromButton(button) {
  const root = commentRoot(button);
  return String(root?.getAttribute("data-id") || root?.id || root?.getAttribute("data-s1p-masher") || "").trim();
}

export function authorFromButton(button) {
  const root = commentRoot(button);
  if (!root) return "";
  const author =
    root.querySelector?.("[data-username], .author a, .post-header .author, .username, [class*='author']") || null;
  return String(author?.getAttribute?.("data-username") || author?.textContent || "")
    .trim()
    .replace(/\s+/g, " ");
}

export function getCombo(button) {
  return comboByKey.get(commentKey(button)) || 0;
}

function setCombo(button, combo) {
  comboByKey.set(commentKey(button), combo);
  const root = button.closest?.(".post, .comment, [data-role='post'], article, [data-testid='post']");
  if (root) root.dataset.s1pSuperCombo = String(combo);
}

let audioCtx = null;
function audio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioCtx;
}

export function playArcadeSound(combo) {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const base = 420 + Math.min(combo, 24) * 38;
  const notes = combo >= 10 ? [base, base * 1.25, base * 1.5, base * 2] : combo >= 5 ? [base, base * 1.5] : [base];
  notes.forEach((freq, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = combo >= 12 ? "square" : "triangle";
    osc.frequency.setValueAtTime(freq, now + index * 0.06);
    gain.gain.setValueAtTime(0.0001, now + index * 0.06);
    gain.gain.exponentialRampToValueAtTime(0.12, now + index * 0.06 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.06 + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + index * 0.06);
    osc.stop(now + index * 0.06 + 0.18);
  });
}

function burstConfetti(button) {
  const rect = button.getBoundingClientRect();
  const colors = ["#22c55e", "#facc15", "#fb923c", "#ef4444", "#38bdf8", "#e879f9"];
  for (let i = 0; i < 12; i += 1) {
    const bit = button.ownerDocument.createElement("i");
    bit.className = "s1p-super-bit";
    bit.style.left = `${rect.left + rect.width / 2}px`;
    bit.style.top = `${rect.top + rect.height / 2}px`;
    bit.style.background = colors[i % colors.length];
    bit.style.setProperty("--dx", `${(i - 6) * 12}px`);
    bit.style.setProperty("--dy", `${-20 - (i % 5) * 10}px`);
    button.ownerDocument.body.appendChild(bit);
    setTimeout(() => bit.remove(), 850);
  }
}

function popScore(button, combo) {
  const rect = button.getBoundingClientRect();
  const pop = button.ownerDocument.createElement("div");
  pop.className = "s1p-super-pop";
  pop.textContent = scoreLabel(combo);
  pop.style.left = `${rect.left + rect.width / 2}px`;
  pop.style.top = `${rect.top - 6}px`;
  button.ownerDocument.body.appendChild(pop);
  setTimeout(() => pop.remove(), 900);
}

export function applyHeat(button, combo) {
  button.classList.add("s1p-super-btn");
  button.classList.remove("s1p-heat-green", "s1p-heat-yellow", "s1p-heat-orange", "s1p-heat-red", "s1p-heat-rainbow");
  button.classList.add(`s1p-heat-${heatTier(combo)}`);
  const scale = 1 + Math.min(combo, 8) * 0.015;
  button.style.transform = `scale(${Math.min(scale, 1.12)})`;
  button.style.zIndex = "1";
  button.style.position = "relative";
}

export function fireSuperUpvote(button, combo) {
  applyHeat(button, combo);
  burstConfetti(button);
  popScore(button, combo);
  playArcadeSound(combo);
}

function placeReset(button) {
  const host = button.parentElement;
  if (!host || host.querySelector(".s1p-super-reset")) return;
  const reset = button.ownerDocument.createElement("button");
  reset.type = "button";
  reset.className = "s1p-super-reset";
  reset.textContent = "reset";
  reset.title = "Clear Super Upvote and allow a real un-upvote";
  reset.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    setCombo(button, 0);
    button.classList.remove("s1p-super-btn", "s1p-heat-green", "s1p-heat-yellow", "s1p-heat-orange", "s1p-heat-red", "s1p-heat-rainbow");
    button.style.transform = "";
    button.dataset.s1pBypass = "1";
    button.click();
    reset.remove();
  });
  host.appendChild(reset);
}

export function handleDisqusUpvote(event, vote) {
  if (!vote || vote.direction !== "up") return false;
  const button = vote.target;
  if (button.dataset.s1pBypass === "1") {
    delete button.dataset.s1pBypass;
    setCombo(button, 0);
    return false;
  }
  const combo = getCombo(button);
  if (combo < 1) {
    setCombo(button, 1);
    applyHeat(button, 1);
    return false;
  }
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  const next = combo + 1;
  setCombo(button, next);
  fireSuperUpvote(button, next);
  placeReset(button);
  recordSharedSuperUpvote({
    commentId: commentIdFromButton(button),
    author: authorFromButton(button),
  }).catch(() => {});
  return true;
}

export function bindLongPressReset(root = document) {
  const scope = root && root.addEventListener ? root : document;
  if (scope.__s1pSuperPress) return;
  scope.__s1pSuperPress = true;
  let timer = 0;
  let target = null;
  scope.addEventListener("pointerdown", (event) => {
    const button = event.target.closest?.("button, a, [role='button']");
    if (!button || getCombo(button) < 1) return;
    target = button;
    timer = window.setTimeout(() => {
      if (!target) return;
      target.dataset.s1pBypass = "1";
      target.title = "Release, then tap again to un-upvote";
    }, 700);
  }, true);
  const clear = () => {
    window.clearTimeout(timer);
    target = null;
  };
  scope.addEventListener("pointerup", clear, true);
  scope.addEventListener("pointercancel", clear, true);
}

export function bindMasher(button, labelNode) {
  if (!button || button.__s1pMasherBound) return;
  button.__s1pMasherBound = true;
  button.setAttribute("data-s1p-masher", "tools");
  button.addEventListener("click", () => {
    const next = getCombo(button) + 1;
    setCombo(button, next);
    fireSuperUpvote(button, next);
    if (labelNode) labelNode.textContent = `${scoreLabel(next)} · combo ${next} · ${heatTier(next)}`;
    recordSharedSuperUpvote({ commentId: "tools-masher", author: "Tools masher" }).catch(() => {});
  });
}

export async function fetchSharedSuperUpvotes(query = {}) {
  const params = new URLSearchParams();
  if (query.commentId) params.set("commentId", query.commentId);
  if (query.author) params.set("author", query.author);
  const suffix = params.toString() ? `?${params}` : "";
  const response = await fetch(`/api/super-upvotes${suffix}`);
  return response.json();
}

export async function recordSharedSuperUpvote(payload = {}) {
  const response = await fetch("/api/super-upvotes", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      commentId: payload.commentId || "",
      author: payload.author || "",
      amount: payload.amount || 1,
    }),
  });
  const data = await response.json();
  if (data?.ok) applySharedSuperCounts(document, data);
  return data;
}

export function applySharedSuperCounts(root = document, snapshot = {}) {
  const scope = root && root.querySelectorAll ? root : document;
  const comments = snapshot.comments || {};
  const posts = scope.querySelectorAll?.(".post, .comment, [data-role='post'], article, [data-testid='post']") || [];
  posts.forEach((post) => {
    const id = String(post.getAttribute("data-id") || post.id || "").trim();
    if (!id || comments[id] == null) return;
    let badge = post.querySelector(".s1p-super-shared");
    if (!badge) {
      badge = post.ownerDocument.createElement("span");
      badge.className = "s1p-super-shared";
      const host = post.querySelector(".vote, .voting, [class*='vote'], .post-footer, footer") || post;
      host.appendChild(badge);
    }
    badge.textContent = `▲ ${comments[id]}`;
    badge.title = "Shared Super Upvotes";
  });
  return comments;
}

export async function syncSharedSuperUpvotes(root = document) {
  try {
    const snapshot = await fetchSharedSuperUpvotes();
    if (snapshot?.ok) applySharedSuperCounts(root, snapshot);
    return snapshot;
  } catch {
    return { ok: false };
  }
}
