export const SECRET_BLOCK_RE = /\[\[SH1T:v1:([A-Za-z0-9_-]+)\]\]/g;
export const DEFAULT_GROUP_PASSPHRASE = "Sh1tP0$t3r";
const PBKDF2_SALT = "sh1tp0st3r.secret.v1";
const PBKDF2_ITERATIONS = 120000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64Url(bytes) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value) {
  const padded = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function groupPassphrase(custom) {
  const value = String(custom || "").trim();
  return value || DEFAULT_GROUP_PASSPHRASE;
}

export function isSecretBlock(text) {
  return /\[\[SH1T:v1:[A-Za-z0-9_-]+\]\]/.test(String(text || ""));
}

export function findSecretBlocks(text) {
  const source = String(text || "");
  const blocks = [];
  source.replace(SECRET_BLOCK_RE, (match, payload, offset) => {
    blocks.push({ match, payload, offset });
    return match;
  });
  return blocks;
}

async function deriveKey(passphrase) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(groupPassphrase(passphrase)),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: encoder.encode(PBKDF2_SALT),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptSecret(plain, passphrase) {
  const text = String(plain || "");
  if (!text.trim()) throw new Error("Type a secret message first.");
  if (isSecretBlock(text) && findSecretBlocks(text).length === 1 && text.trim() === findSecretBlocks(text)[0].match) {
    return text.trim();
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(text))
  );
  const packed = new Uint8Array(iv.length + cipher.length);
  packed.set(iv, 0);
  packed.set(cipher, iv.length);
  return `[[SH1T:v1:${bytesToBase64Url(packed)}]]`;
}

export async function decryptSecret(blockOrPayload, passphrase) {
  const raw = String(blockOrPayload || "").trim();
  const payload = raw.startsWith("[[SH1T:v1:") ? findSecretBlocks(raw)[0]?.payload : raw;
  if (!payload) throw new Error("No secret block found.");
  const packed = base64UrlToBytes(payload);
  if (packed.length < 13) throw new Error("Secret block is too short.");
  const iv = packed.slice(0, 12);
  const cipher = packed.slice(12);
  const key = await deriveKey(passphrase);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
  return decoder.decode(plain);
}

export function secretMessageCss() {
  return `
    .s1p-secret, .post-message .s1p-secret, .s1p-secret-body, .s1p-secret-body * {
      color: #6d28d9 !important;
    }
    .s1p-secret { display: block; margin: 6px 0; padding: 7px 9px; border-radius: 8px; background: rgba(109, 40, 217, 0.14) !important; border: 1px solid #7c3aed; font: 13px/1.35 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: -0.02em; }
    .s1p-secret-flag { display: inline-flex; align-items: center; gap: 4px; margin: 0 0 4px; padding: 0; border: 0; background: transparent; color: #5b21b6 !important; font: 800 10px/1.2 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: 0.04em; cursor: pointer; }
    .s1p-secret-body { color: #6d28d9 !important; white-space: pre-wrap; word-break: break-word; font-weight: 700; }
    .s1p-secret-raw { color: #5b21b6 !important; word-break: break-all; }
    .s1p-secret-locked { color: #6d28d9 !important; }
    .s1p-secret-btn { display: none !important; }
    @media (prefers-color-scheme: dark) {
      .s1p-secret, .post-message .s1p-secret, .s1p-secret-body, .s1p-secret-body * { color: #e9d5ff !important; }
      .s1p-secret { background: rgba(88, 28, 135, 0.42) !important; border-color: #c084fc; }
      .s1p-secret-flag, .s1p-secret-raw { color: #ddd6fe !important; }
    }
    html.s1p-compact .s1p-secret, html.s1p-compact .s1p-secret-body, html.s1p-compact .s1p-secret-body * { color: #e9d5ff !important; }
  `;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderSecretHtml(plain, cipher, { locked = false, raw = false } = {}) {
  const flag = locked ? "🔒 locked" : "🔓 decoded";
  const body = locked || raw
    ? `<div class="s1p-secret-body s1p-secret-raw">${escapeHtml(cipher)}</div>`
    : `<div class="s1p-secret-body" style="color:#6d28d9">${escapeHtml(plain)}</div>`;
  return `<button type="button" class="s1p-secret-flag">${flag}${raw ? " · raw" : ""}</button>${body}`;
}

export function bindSecretMessages(root = document) {
  const scope = root && root.addEventListener ? root : document;
  if (scope.__s1pSecretBound) return;
  scope.__s1pSecretBound = true;
  scope.addEventListener("click", (event) => {
    const flag = event.target.closest?.(".s1p-secret-flag");
    if (!flag) return;
    const box = flag.closest(".s1p-secret");
    if (!box || box.classList.contains("s1p-secret-locked")) return;
    const showingRaw = box.dataset.s1pRaw === "1";
    box.dataset.s1pRaw = showingRaw ? "0" : "1";
    box.innerHTML = renderSecretHtml(box.dataset.s1pPlain || "", box.dataset.s1pCipher || "", {
      raw: !showingRaw,
    });
    box.dispatchEvent(new CustomEvent("s1p-secret-toggle", { bubbles: true }));
  });
}

function shouldSkipSecretNode(node) {
  const parent = node.parentElement;
  if (!parent) return true;
  return Boolean(parent.closest("script, style, textarea, noscript, .s1p-secret, .s1p-embed"));
}

export async function applySecretMessages(root, passphrase, { renderPlain } = {}) {
  const doc = root?.ownerDocument || root || document;
  const scope = root?.body || root || doc;
  if (!scope || !doc.createTreeWalker) return 0;
  const walker = doc.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  let changed = 0;
  for (const node of nodes) {
    const value = node.nodeValue || "";
    if (!value.includes("[[SH1T:v1:") || shouldSkipSecretNode(node)) continue;
    const blocks = findSecretBlocks(value);
    if (!blocks.length) continue;
    const parent = node.parentElement;
    if (!parent || !node.isConnected) continue;
    const frag = doc.createDocumentFragment();
    const pending = [];
    let last = 0;
    for (const block of blocks) {
      if (block.offset > last) frag.appendChild(doc.createTextNode(value.slice(last, block.offset)));
      const box = doc.createElement("div");
      box.className = "s1p-secret";
      box.dataset.s1pCipher = block.match;
      box.innerHTML = `<button type="button" class="s1p-secret-flag">🔒 decoding</button><div class="s1p-secret-body s1p-secret-raw">${escapeHtml(block.match)}</div>`;
      frag.appendChild(box);
      pending.push({ box, block });
      last = block.offset + block.match.length;
      changed += 1;
    }
    if (last < value.length) frag.appendChild(doc.createTextNode(value.slice(last)));
    parent.replaceChild(frag, node);
    for (const item of pending) {
      try {
        const plain = await decryptSecret(item.block.payload, passphrase);
        item.box.dataset.s1pPlain = plain;
        item.box.innerHTML = renderSecretHtml(plain, item.block.match);
        if (typeof renderPlain === "function") renderPlain(item.box.querySelector(".s1p-secret-body"), plain);
      } catch {
        item.box.classList.add("s1p-secret-locked");
        item.box.innerHTML = renderSecretHtml("", item.block.match, { locked: true });
      }
    }
  }
  return changed;
}
