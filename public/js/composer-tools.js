import { bindChatFx, chatFxCss, hasChatFx, renderChatFxHtml, wrapChatFx } from "./chat-fx.js";

export const COMPOSER_EDITOR_SELECTOR = [
  "[data-slate-editor='true']",
  "[data-role='editable']",
  ".textarea[contenteditable]",
  "textarea.textarea",
  "textarea[placeholder]",
  "[role='textbox'][contenteditable='true']",
  "[contenteditable='true']",
  "[contenteditable='plaintext-only']",
  ".public-DraftEditor-content",
].join(",");

export const FORMAT_BUTTON_SELECTOR = [
  "[data-s1p-aa]",
  "button",
  "[role='button']",
  ".wysiwyg__item",
  "[data-action='text-editor-tag']",
  "[aria-label*='format']",
  "[aria-label*='Format']",
  "[title*='format']",
  "[title*='Format']",
].join(",");

const FX_TAGS = ["boom", "throb", "melt", "flip", "shake", "rainbow", "confetti", "spoiler"];

let composerSeq = 0;
const composers = new Map();
let activeComposerId = "";

export function resetComposerRegistry() {
  composerSeq = 0;
  composers.clear();
  activeComposerId = "";
  resetCapturedComposerSelection();
}

function inputEvent(node) {
  const View = node?.ownerDocument?.defaultView;
  if (View?.InputEvent) return new View.InputEvent("input", { bubbles: true });
  return new Event("input", { bubbles: true });
}

export function composerText(node) {
  if (!node) return "";
  if (node.isContentEditable || node.getAttribute?.("contenteditable")) return node.textContent || "";
  return node.value || "";
}

export function setComposerText(node, text) {
  if (!node) return false;
  const next = String(text ?? "");
  try {
    node.focus?.();
  } catch {
    /* keep going even if focus is blocked */
  }
  if (node.isContentEditable || node.getAttribute?.("contenteditable")) {
    if (!replaceEditableText(node, next)) {
      node.textContent = next;
      node.dispatchEvent(inputEvent(node));
    }
  } else {
    node.value = next;
    node.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return true;
}

export function insertComposerText(node, text) {
  if (!node) return false;
  const addition = String(text ?? "");
  if (!addition) return false;
  try {
    node.focus?.();
  } catch {
    /* ignore */
  }
  if (node.isContentEditable || node.getAttribute?.("contenteditable")) {
    const current = composerText(node).replace(/\uFEFF/g, "").trim();
    const payload = `${current ? " " : ""}${addition}`;
    if (insertEditableText(node, payload)) return true;
    node.textContent = `${current}${current ? " " : ""}${addition}`;
    node.dispatchEvent(inputEvent(node));
    return true;
  }
  const start = node.selectionStart ?? node.value.length;
  const end = node.selectionEnd ?? start;
  const value = node.value || "";
  const prefix = value && start === value.length && !/\s$/.test(value) ? " " : "";
  node.value = `${value.slice(0, start)}${prefix}${addition}${value.slice(end)}`;
  const caret = start + prefix.length + addition.length;
  try {
    node.setSelectionRange?.(caret, caret);
  } catch {
    /* contenteditable path already handled */
  }
  node.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

function placeCaretAtEnd(node) {
  const doc = node.ownerDocument;
  const sel = doc.getSelection?.();
  if (!sel || !doc.createRange) return;
  const range = doc.createRange();
  range.selectNodeContents(node);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

function insertEditableText(node, text) {
  const doc = node.ownerDocument;
  try {
    node.focus?.();
    placeCaretAtEnd(node);
    if (doc.execCommand?.("insertText", false, text)) return true;
  } catch {
    /* fall through to manual insertion */
  }
  return false;
}

function revealComposerCaret(node) {
  if (!node) return;
  try {
    node.focus?.();
    const sel = node.ownerDocument?.getSelection?.();
    const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
    const rect = range?.getBoundingClientRect?.();
    if (rect && (rect.bottom > (node.ownerDocument.defaultView?.visualViewport?.height || 0) - 12 || rect.top < 0)) {
      node.scrollIntoView?.({ block: "center", inline: "nearest" });
    } else {
      node.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
  } catch {
    /* keep typing even if scroll fails */
  }
}

function replaceEditableRange(node, start, end, insertion) {
  const doc = node.ownerDocument;
  try {
    node.focus?.();
    placeCaretAtOffset(node, start);
    const sel = doc.getSelection?.();
    if (sel && doc.createRange) {
      const range = doc.createRange();
      const walkerStart = start;
      placeCaretAtOffset(node, walkerStart);
      if (end > start) {
        const endRange = doc.createRange();
        placeCaretAtOffset(node, end);
        const endSel = doc.getSelection();
        const endPoint = endSel?.rangeCount ? endSel.getRangeAt(0) : null;
        placeCaretAtOffset(node, start);
        const startSel = doc.getSelection();
        const startPoint = startSel?.rangeCount ? startSel.getRangeAt(0) : null;
        if (startPoint && endPoint) {
          range.setStart(startPoint.startContainer, startPoint.startOffset);
          range.setEnd(endPoint.startContainer, endPoint.startOffset);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
    }
    if (doc.execCommand?.("insertText", false, insertion)) return true;
    const live = doc.getSelection?.();
    if (live?.rangeCount) {
      const range = live.getRangeAt(0);
      range.deleteContents();
      const text = doc.createTextNode(insertion);
      range.insertNode(text);
      range.setStartAfter(text);
      range.collapse(true);
      live.removeAllRanges();
      live.addRange(range);
      node.dispatchEvent(inputEvent(node));
      return true;
    }
  } catch {
    /* fall through */
  }
  return false;
}

function replaceEditableText(node, text) {
  const doc = node.ownerDocument;
  try {
    node.focus?.();
    const sel = doc.getSelection?.();
    if (sel && doc.createRange) {
      const range = doc.createRange();
      range.selectNodeContents(node);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    if (doc.execCommand?.("insertText", false, text)) return true;
  } catch {
    /* fall through */
  }
  return false;
}

const capturedSelections = new WeakMap();
let lastCapturedSelection = null;

function isEditableNode(node) {
  return Boolean(node && (node.isContentEditable || node.getAttribute?.("contenteditable")));
}

function offsetWithin(root, target, targetOffset) {
  if (!root || !target) return 0;
  const doc = root.ownerDocument;
  if (!doc?.createTreeWalker) {
    const text = composerText(root);
    const selected = String(root.ownerDocument?.getSelection?.()?.toString?.() || "");
    const index = selected ? text.indexOf(selected) : text.length;
    return index < 0 ? text.length : index + (target === root ? 0 : selected.length);
  }
  const showText = doc.defaultView?.NodeFilter?.SHOW_TEXT || 4;
  const walker = doc.createTreeWalker(root, showText);
  let offset = 0;
  while (walker.nextNode()) {
    const current = walker.currentNode;
    if (current === target) return offset + Math.max(0, targetOffset || 0);
    offset += current.nodeValue?.length || 0;
  }
  if (target === root) {
    return Math.min(composerText(root).length, Math.max(0, targetOffset || 0));
  }
  return offset;
}

export function readComposerSelection(node) {
  if (!node) return { start: 0, end: 0, text: "", caret: 0 };
  if (!isEditableNode(node)) {
    const start = node.selectionStart ?? 0;
    const end = node.selectionEnd ?? start;
    const value = node.value || "";
    return { start, end, text: value.slice(start, end), caret: end };
  }
  const doc = node.ownerDocument;
  const sel = doc?.getSelection?.();
  if (!sel || sel.rangeCount < 1) {
    const length = composerText(node).length;
    return { start: length, end: length, text: "", caret: length };
  }
  const range = sel.getRangeAt(0);
  if (!node.contains(range.commonAncestorContainer) && range.commonAncestorContainer !== node) {
    const length = composerText(node).length;
    return { start: length, end: length, text: "", caret: length };
  }
  const start = offsetWithin(node, range.startContainer, range.startOffset);
  const end = offsetWithin(node, range.endContainer, range.endOffset);
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  return { start: from, end: to, text: composerText(node).slice(from, to), caret: to };
}

export function captureComposerSelection(node) {
  if (!node) return lastCapturedSelection;
  const snapshot = { node, ...readComposerSelection(node) };
  capturedSelections.set(node, snapshot);
  lastCapturedSelection = snapshot;
  return snapshot;
}

export function getCapturedComposerSelection(node) {
  if (node && capturedSelections.has(node)) return capturedSelections.get(node);
  if (lastCapturedSelection && (!node || lastCapturedSelection.node === node)) return lastCapturedSelection;
  return node ? readComposerSelection(node) : null;
}

export function resetCapturedComposerSelection() {
  lastCapturedSelection = null;
}

function placeCaretAtOffset(node, caret) {
  const target = Math.max(0, caret || 0);
  if (!isEditableNode(node)) {
    try {
      node.setSelectionRange?.(target, target);
    } catch {
      /* some inputs reject selection */
    }
    return;
  }
  const doc = node.ownerDocument;
  const sel = doc.getSelection?.();
  if (!sel || !doc.createRange) return;
  const showText = doc.defaultView?.NodeFilter?.SHOW_TEXT || 4;
  const walker = doc.createTreeWalker(node, showText);
  let remaining = target;
  let last = null;
  while (walker.nextNode()) {
    last = walker.currentNode;
    const length = last.nodeValue?.length || 0;
    if (remaining <= length) {
      const range = doc.createRange();
      range.setStart(last, remaining);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    remaining -= length;
  }
  const range = doc.createRange();
  if (last) range.setStart(last, last.nodeValue?.length || 0);
  else {
    range.selectNodeContents(node);
    range.collapse(false);
  }
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function replaceComposerRange(node, start, end, insertion) {
  const tagged = String(insertion || "");
  if (!node || !tagged) return false;
  const from = Math.max(0, start || 0);
  const to = Math.max(from, end || from);
  try {
    node.focus?.();
  } catch {
    /* keep going */
  }
  if (isEditableNode(node)) {
    const inserted = replaceEditableRange(node, from, to, tagged);
    if (!inserted) {
      const current = composerText(node);
      const next = `${current.slice(0, from)}${tagged}${current.slice(to)}`;
      node.textContent = next;
      node.dispatchEvent(inputEvent(node));
    }
    const caret = from + tagged.length;
    placeCaretAtOffset(node, caret);
    captureComposerSelection(node);
    revealComposerCaret(node);
    return true;
  }
  const value = node.value || "";
  node.value = `${value.slice(0, from)}${tagged}${value.slice(to)}`;
  const caret = from + tagged.length;
  placeCaretAtOffset(node, caret);
  node.dispatchEvent(new Event("input", { bubbles: true }));
  captureComposerSelection(node);
  return true;
}

export function wrapComposerSelection(node, tag, snapshot) {
  if (!node) return { ok: false, reason: "missing-editor" };
  const live = readComposerSelection(node);
  const captured = snapshot || (live.text ? live : getCapturedComposerSelection(node));
  const selected = String(captured?.text || "");
  if (!selected) return { ok: false, reason: "needs-text", tag };
  const tagged = wrapChatFx(selected, tag);
  const ok = replaceComposerRange(node, captured.start ?? 0, captured.end ?? selected.length, tagged);
  return { ok, reason: ok ? "" : "insert-failed", tagged, caret: (captured.start ?? 0) + tagged.length };
}

export function insertWrappedChatFx(node, tag, text, snapshot) {
  if (!node) return { ok: false, reason: "missing-editor" };
  const body = String(text ?? "");
  if (!body.trim()) return { ok: false, reason: "empty-text" };
  const tagged = wrapChatFx(body, tag);
  const captured = snapshot || getCapturedComposerSelection(node) || readComposerSelection(node);
  const start = captured?.text ? captured.start : captured?.caret ?? composerText(node).length;
  const end = captured?.text ? captured.end : start;
  const ok = replaceComposerRange(node, start, end, tagged);
  return { ok, tagged, caret: start + tagged.length };
}

function editorFromRoot(root) {
  if (!root) return null;
  if (root.matches?.(COMPOSER_EDITOR_SELECTOR)) return root;
  return root.querySelector?.(COMPOSER_EDITOR_SELECTOR) || null;
}

export function findComposerRoot(node) {
  return (
    node?.closest?.(
      ".textarea-wrapper, .textarea-outer-wrapper, [data-role='textarea'], [data-role='reply-form'], form, .reply, .edit-textarea-wrapper"
    ) || node?.parentElement || null
  );
}

export function findFormatAnchor(root) {
  const scope = root || document;
  const nodes = [...(scope.querySelectorAll?.("*") || [])];
  const aa = nodes.find((node) => String(node.textContent || "").replace(/\s+/g, " ").trim() === "Aa" && node.children.length === 0);
  if (aa) return aa;
  const candidates = [...(scope.querySelectorAll?.(FORMAT_BUTTON_SELECTOR) || [])];
  const labeled = candidates.find((node) => {
    const text = String(node.textContent || "").replace(/\s+/g, " ").trim();
    const label = `${node.getAttribute?.("aria-label") || ""} ${node.getAttribute?.("title") || ""}`;
    return text === "Aa" || /^aa$/i.test(text) || /\bformat/i.test(label);
  });
  if (labeled) return labeled;
  return (
    scope.querySelector?.(
      "[class*='_expand_'], [class*='_menu_'], [class*='_toolbar-primary_'], .wysiwyg .wysiwyg__item, .wysiwyg, .post-actions, [data-action='text-editor-buttons']"
    ) || null
  );
}

function placeButton(button, composerRoot) {
  const anchor = findFormatAnchor(composerRoot);
  if (anchor && anchor !== composerRoot && anchor !== button) {
    if (button.previousElementSibling !== anchor) anchor.insertAdjacentElement("afterend", button);
    return;
  }
  const toolbar = composerRoot.querySelector?.("[class*='_toolbar-primary_'], [class*='_menu_'], .wysiwyg, .post-actions");
  if (toolbar && button.parentElement !== toolbar) toolbar.appendChild(button);
}

function ensureComposerId(root, editor) {
  const host = root || editor;
  if (!host) return "";
  if (!host.dataset.s1pComposerId) {
    composerSeq += 1;
    host.dataset.s1pComposerId = `composer-${composerSeq}`;
  }
  const id = host.dataset.s1pComposerId;
  composers.set(id, { id, root: host, editor });
  if (editor) editor.dataset.s1pComposerId = id;
  return id;
}

export function rememberActiveComposer(node) {
  const editor = editorFromRoot(node) || (node?.matches?.(COMPOSER_EDITOR_SELECTOR) ? node : null);
  if (!editor) return activeComposerId;
  const root = findComposerRoot(editor) || editor;
  activeComposerId = ensureComposerId(root, editor);
  return activeComposerId;
}

export function getActiveComposer() {
  if (activeComposerId && composers.get(activeComposerId)?.editor?.isConnected !== false) {
    return composers.get(activeComposerId);
  }
  const first = [...composers.values()].find((item) => item.editor);
  return first || null;
}

export function getComposerById(id) {
  if (id && composers.has(id)) return composers.get(id);
  return getActiveComposer();
}

export function findComposerEditors(root = document) {
  const scope = root && root.querySelectorAll ? root : document;
  const found = [];
  if (scope.matches?.(COMPOSER_EDITOR_SELECTOR)) found.push(scope);
  scope.querySelectorAll?.(COMPOSER_EDITOR_SELECTOR).forEach((node) => found.push(node));
  return found.filter((node, index, list) => list.indexOf(node) === index);
}

function keepComposerFocus(event) {
  const target = event.target;
  if (target?.closest?.("input, textarea, [data-s1p-fx-insert]")) return;
  event.preventDefault();
  event.stopPropagation();
}

function closePanels(doc) {
  doc.querySelectorAll(".s1p-lmo-panel").forEach((panel) => panel.remove());
  doc.querySelectorAll(".s1p-lmo-btn[aria-expanded='true']").forEach((button) => {
    button.setAttribute("aria-expanded", "false");
  });
}

function placePanel(panel, anchor) {
  const view = anchor.ownerDocument.defaultView;
  const rect = anchor.getBoundingClientRect();
  const width = Math.min(280, Math.max(220, (view?.innerWidth || 320) - 16));
  const viewportHeight = view?.innerHeight || 480;
  panel.style.width = `${width}px`;
  panel.style.maxHeight = `${Math.max(220, viewportHeight - 24)}px`;
  panel.style.overflow = "auto";
  const top = Math.max(8, rect.top - 8);
  panel.style.left = `${Math.max(8, Math.min(rect.left, (view?.innerWidth || 320) - width - 8))}px`;
  panel.style.bottom = `${Math.max(8, viewportHeight - top)}px`;
}

function panelHtml() {
  return `
    <div class="s1p-lmo-panel-title">Comment tools</div>
    <button type="button" data-s1p-action="drive">Image / Drive upload</button>
    <div class="s1p-lmo-fx">
      ${FX_TAGS.map(
        (tag) =>
          `<button type="button" class="s1p-fx s1p-fx-${tag} s1p-fx-play" data-s1p-action="fx" data-fx="${tag}" data-s1p-fx="${tag}">{${tag}}</button>`
      ).join("")}
    </div>
    <div class="s1p-fx-preview" data-s1p-fx-preview>Pick an effect to preview it here.</div>
    <button type="button" data-s1p-action="secret" data-s1p-secret-toggle>Secret Message</button>
    <button type="button" data-s1p-action="meme">Meme / snippet</button>
    <div class="s1p-lmo-fx-prompt hidden" data-s1p-fx-prompt hidden>
      <label class="s1p-lmo-fx-label" data-s1p-fx-label>Text for effect…</label>
      <input type="text" data-s1p-fx-input maxlength="280" placeholder="Text for Melt…">
      <div class="s1p-fx-preview" data-s1p-fx-typed-preview></div>
      <button type="button" data-s1p-fx-insert>Insert</button>
    </div>
  `;
}

export function previewChatFxHtml(text, tag) {
  const phrase = String(text || "").trim() || "Preview";
  if (hasChatFx(phrase)) return renderChatFxHtml(phrase);
  return renderChatFxHtml(wrapChatFx(phrase, tag || "boom"));
}

function updatePanelPreview(panel, tag, text) {
  const preview = panel.querySelector("[data-s1p-fx-preview]");
  const typed = panel.querySelector("[data-s1p-fx-typed-preview]");
  const html = previewChatFxHtml(text, tag);
  if (preview) preview.innerHTML = html;
  if (typed) typed.innerHTML = html;
  bindChatFx(panel);
}

function showFxPrompt(panel, tag, seed = "") {
  const prompt = panel.querySelector("[data-s1p-fx-prompt]");
  if (!prompt) return;
  prompt.hidden = false;
  prompt.classList.remove("hidden");
  prompt.dataset.fx = tag;
  const label = prompt.querySelector("[data-s1p-fx-label]");
  const input = prompt.querySelector("[data-s1p-fx-input]");
  if (label) label.textContent = `Text for ${tag[0].toUpperCase()}${tag.slice(1)}…`;
  if (input) {
    input.placeholder = `Text for ${tag[0].toUpperCase()}${tag.slice(1)}…`;
    input.value = seed;
    updatePanelPreview(panel, tag, seed);
    setTimeout(() => input.focus(), 0);
  } else {
    updatePanelPreview(panel, tag, seed);
  }
}

export function syncComposerFxStrip(editor) {
  if (!editor) return null;
  const root = findComposerRoot(editor) || editor.parentElement;
  if (!root) return null;
  const text = composerText(editor);
  let strip = root.querySelector?.(".s1p-fx-preview-strip");
  if (!hasChatFx(text)) {
    strip?.remove();
    return null;
  }
  if (!strip) {
    strip = editor.ownerDocument.createElement("div");
    strip.className = "s1p-fx-preview-strip";
    strip.setAttribute("data-s1p-fx-strip", "1");
    const host = editor.closest?.(".textarea-wrapper, .textarea-outer-wrapper, [data-role='textarea']") || root;
    host.insertAdjacentElement("afterbegin", strip);
  }
  strip.innerHTML = `<div class="s1p-fx-preview-label">Chat FX preview</div>${renderChatFxHtml(text)}`;
  bindChatFx(strip);
  return strip;
}

export function applyComposerAction(composerId, action, payload = {}, helpers = {}) {
  const composer = getComposerById(composerId);
  const editor = composer?.editor;
  if (!editor) return { ok: false, reason: "missing-editor" };
  rememberActiveComposer(editor);
  if (action === "insert") return { ok: insertComposerText(editor, payload.text || ""), composerId: composer.id };
  if (action === "fx") {
    const tag = payload.tag || "boom";
    if (payload.text) {
      const inserted = insertWrappedChatFx(editor, tag, payload.text, payload.selection);
      syncComposerFxStrip(editor);
      return { ...inserted, composerId: composer.id };
    }
    const wrapped = wrapComposerSelection(editor, tag, payload.selection);
    syncComposerFxStrip(editor);
    return { ...wrapped, composerId: composer.id };
  }
  if (action === "secret") {
    const current = composerText(editor);
    const storedPlain = editor.dataset?.s1pSecretPlain || composer.secretPlain || "";
    const looksEncrypted = /\[\[SH1T:v1:[A-Za-z0-9_-]+\]\]/.test(current);
    if (looksEncrypted && storedPlain) {
      setComposerText(editor, storedPlain);
      if (editor.dataset) delete editor.dataset.s1pSecretPlain;
      composer.secretPlain = "";
      composer.secretOn = false;
      return { ok: true, composerId: composer.id, toggled: "off", text: storedPlain };
    }
    if (looksEncrypted && typeof helpers.decrypt === "function") {
      return Promise.resolve(helpers.decrypt(current, payload.passphrase || "")).then((plain) => {
        setComposerText(editor, plain);
        composer.secretOn = false;
        return { ok: true, composerId: composer.id, toggled: "off", text: plain };
      });
    }
    if (typeof helpers.encrypt === "function") {
      const plain = current;
      return Promise.resolve(helpers.encrypt(plain, payload.passphrase || "")).then((block) => {
        composer.secretPlain = plain;
        composer.secretOn = true;
        if (editor.dataset) editor.dataset.s1pSecretPlain = plain;
        setComposerText(editor, block);
        return { ok: true, composerId: composer.id, toggled: "on", block };
      });
    }
    return { ok: false, reason: "missing-encrypt", composerId: composer.id };
  }
  if (action === "replace") return { ok: setComposerText(editor, payload.text || ""), composerId: composer.id };
  return { ok: false, reason: "unknown-action", composerId: composer.id };
}

function openPanel(button, composerId, handlers) {
  const doc = button.ownerDocument;
  const existing = doc.querySelector(`.s1p-lmo-panel[data-s1p-composer-id="${composerId}"]`);
  closePanels(doc);
  if (existing) return null;
  const panel = doc.createElement("div");
  panel.className = "s1p-lmo-panel";
  panel.dataset.s1pComposerId = composerId;
  panel.setAttribute("role", "dialog");
  panel.innerHTML = panelHtml();
  panel.addEventListener("pointerdown", keepComposerFocus);
  panel.addEventListener("mousedown", keepComposerFocus);
  panel.addEventListener("click", (event) => {
    const insertBtn = event.target.closest?.("[data-s1p-fx-insert]");
    if (insertBtn) {
      event.preventDefault();
      event.stopPropagation();
      const prompt = panel.querySelector("[data-s1p-fx-prompt]");
      const input = panel.querySelector("[data-s1p-fx-input]");
      const tag = prompt?.dataset.fx || "melt";
      const text = String(input?.value || "");
      const result = applyComposerAction(composerId, "fx", { tag, text });
      handlers.onAction?.({ action: "fx", composerId, tag, text, result });
      if (result.ok) {
        const editor = getComposerById(composerId)?.editor;
        syncComposerFxStrip(editor);
        closePanels(doc);
      }
      return;
    }
    const actionBtn = event.target.closest?.("[data-s1p-action]");
    if (!actionBtn) return;
    event.preventDefault();
    event.stopPropagation();
    const action = actionBtn.dataset.s1pAction;
    if (action === "fx") {
      const tag = actionBtn.dataset.fx;
      const composer = getComposerById(composerId);
      const selection = getCapturedComposerSelection(composer?.editor);
      if (selection?.text) {
        const result = applyComposerAction(composerId, "fx", { tag, selection });
        handlers.onAction?.({ action, composerId, tag, result });
        if (result.ok) {
          syncComposerFxStrip(composer?.editor);
          closePanels(doc);
        }
        return;
      }
      const selected = selection?.text || "";
      updatePanelPreview(panel, tag, selected || composerText(composer?.editor) || tag);
      showFxPrompt(panel, tag, selected);
      handlers.onAction?.({ action, composerId, tag, needsText: true });
      return;
    }
    handlers.onAction?.({ action, composerId });
    if (action === "secret") {
      const composer = getComposerById(composerId);
      actionBtn.textContent = composer?.secretOn ? "Undo Secret Message" : "Secret Message";
    }
    if (action !== "drive" && action !== "meme" && action !== "secret") closePanels(doc);
  });
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const input = event.target.closest?.("[data-s1p-fx-input]");
    if (!input) return;
    event.preventDefault();
    panel.querySelector("[data-s1p-fx-insert]")?.click();
  });
  panel.addEventListener("input", (event) => {
    const input = event.target.closest?.("[data-s1p-fx-input]");
    if (!input) return;
    const prompt = panel.querySelector("[data-s1p-fx-prompt]");
    updatePanelPreview(panel, prompt?.dataset.fx || "melt", input.value);
  });
  doc.body.appendChild(panel);
  placePanel(panel, button);
  const composer = getComposerById(composerId);
  const seed = getCapturedComposerSelection(composer?.editor)?.text || composerText(composer?.editor);
  if (seed) updatePanelPreview(panel, "boom", seed);
  button.setAttribute("aria-expanded", "true");
  composer?.editor?.focus?.();
  return panel;
}

export function injectLmoButton(root, handlers = {}) {
  const editor = editorFromRoot(root) || findComposerEditors(root)[0];
  if (!editor) return null;
  const composerRoot = findComposerRoot(editor) || editor.parentElement;
  if (!composerRoot) return null;
  const composerId = ensureComposerId(composerRoot, editor);
  const existing = composerRoot.querySelector?.(".s1p-lmo-btn");
  if (existing) {
    placeButton(existing, composerRoot);
    return existing;
  }

  const button = editor.ownerDocument.createElement("button");
  button.type = "button";
  button.className = "s1p-lmo-btn";
  button.textContent = "LMO";
  button.setAttribute("aria-label", "Open LMO comment tools");
  button.setAttribute("aria-expanded", "false");
  button.dataset.s1pComposerId = composerId;
  const captureThenKeep = (event) => {
    captureComposerSelection(editor);
    keepComposerFocus(event);
  };
  button.addEventListener("pointerdown", captureThenKeep);
  button.addEventListener("mousedown", captureThenKeep);
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    rememberActiveComposer(editor);
    captureComposerSelection(editor);
    openPanel(button, composerId, handlers);
  });

  composerRoot.appendChild(button);
  placeButton(button, composerRoot);
  return button;
}

export function scanComposerTools(root = document, handlers = {}) {
  const editors = findComposerEditors(root);
  const buttons = [];
  for (const editor of editors) {
    const button = injectLmoButton(editor, handlers);
    if (button) buttons.push(button);
    syncComposerFxStrip(editor);
    if (!editor.__s1pComposerFocusBound) {
      editor.__s1pComposerFocusBound = true;
      editor.addEventListener("keyup", () => captureComposerSelection(editor));
      editor.addEventListener("mouseup", () => captureComposerSelection(editor));
      editor.addEventListener("select", () => captureComposerSelection(editor));
      editor.ownerDocument?.addEventListener?.("selectionchange", () => {
        const active = editor.ownerDocument.activeElement;
        if (active === editor || editor.contains?.(active)) captureComposerSelection(editor);
      });
      editor.addEventListener("input", () => syncComposerFxStrip(editor));
      editor.addEventListener("keyup", () => syncComposerFxStrip(editor));
      editor.addEventListener("focus", () => {
        rememberActiveComposer(editor);
        captureComposerSelection(editor);
        const root = findComposerRoot(editor) || editor.parentElement;
        const button = root?.querySelector?.(".s1p-lmo-btn");
        if (button) placeButton(button, root);
        setTimeout(() => {
          const later = root?.querySelector?.(".s1p-lmo-btn");
          if (later) placeButton(later, root);
        }, 50);
      });
    }
  }
  return buttons;
}

export function composerToolsCss() {
  return `
    .s1p-lmo-btn {
      display: inline-flex !important;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      min-width: 26px;
      margin: 0 0 0 6px;
      flex: 0 0 auto;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: #111827;
      color: #b6ff3b;
      font: 800 8px/1 -apple-system, sans-serif;
      letter-spacing: -0.04em;
      vertical-align: middle;
      cursor: pointer;
      z-index: 6;
      position: relative;
    }
    .s1p-lmo-panel {
      position: fixed;
      z-index: 2147483002;
      display: grid;
      gap: 8px;
      padding: 10px;
      border-radius: 14px;
      background: #10131c;
      color: #eef2e8;
      border: 1px solid #2a3144;
      box-shadow: 0 10px 30px rgba(0,0,0,.35);
    }
    .s1p-lmo-panel-title { font: 800 12px/1.2 -apple-system, sans-serif; color: #b6ff3b; }
    .s1p-lmo-panel button {
      min-height: 40px;
      border: 0;
      border-radius: 10px;
      background: #171c28;
      color: #eef2e8;
      font: 700 13px/1.2 -apple-system, sans-serif;
      text-align: left;
      padding: 0 10px;
    }
    .s1p-lmo-fx { display: flex; flex-wrap: wrap; gap: 6px; }
    .s1p-lmo-fx button { min-height: 34px; padding: 0 8px; font-size: 12px; }
    .s1p-fx-preview, .s1p-fx-preview-strip {
      min-height: 36px;
      padding: 8px 10px;
      border-radius: 10px;
      background: #0b0e16;
      border: 1px solid #2a3144;
      color: #eef2e8;
      font: 600 14px/1.4 -apple-system, sans-serif;
    }
    .s1p-fx-preview-strip { margin: 0 0 8px; }
    .s1p-fx-preview-label { color: #93a08a; font: 800 10px/1.2 -apple-system, sans-serif; margin-bottom: 4px; letter-spacing: .04em; text-transform: uppercase; }
    ${chatFxCss()}
    .s1p-lmo-fx-prompt { display: grid; gap: 6px; }
    .s1p-lmo-fx-prompt.hidden, .s1p-lmo-fx-prompt[hidden] { display: none !important; }
    .s1p-lmo-fx-label { color: #93a08a; font: 700 12px/1.2 -apple-system, sans-serif; }
    .s1p-lmo-fx-prompt input {
      min-height: 40px;
      border: 1px solid #2a3144;
      border-radius: 10px;
      background: #0b0e16;
      color: #eef2e8;
      padding: 0 10px;
    }
    .s1p-lmo-fx-prompt button {
      background: #b6ff3b;
      color: #08100a;
      text-align: center;
      font-weight: 800;
    }
  `;
}
