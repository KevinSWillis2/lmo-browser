import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  applyComposerAction,
  captureComposerSelection,
  composerText,
  injectLmoButton,
  previewChatFxHtml,
  rememberActiveComposer,
  resetComposerRegistry,
  scanComposerTools,
  syncComposerFxStrip,
  wrapComposerSelection,
} from "../public/js/composer-tools.js";

function mount(html) {
  resetComposerRegistry();
  const dom = new JSDOM(`<!DOCTYPE html><html><body>${html}</body></html>`, { pretendToBeVisual: true });
  globalThis.document = dom.window.document;
  globalThis.Event = dom.window.Event;
  globalThis.InputEvent = dom.window.InputEvent;
  globalThis.Node = dom.window.Node;
  globalThis.NodeFilter = dom.window.NodeFilter;
  globalThis.getSelection = () => dom.window.getSelection();
  return dom;
}

const TEXTAREA = `
  <div class="textarea-wrapper" data-role="textarea">
    <textarea class="textarea" placeholder="Join the discussion">hello melting world</textarea>
    <div class="post-actions">
      <div class="wysiwyg">
        <button type="button" class="aa-toggle">Aa</button>
      </div>
    </div>
  </div>
`;

const MAIN = `
  <div class="textarea-wrapper" data-role="textarea">
    <div class="textarea" data-role="editable" contenteditable="true">hello</div>
    <div class="post-actions">
      <div class="wysiwyg">
        <button type="button" class="aa-toggle">Aa</button>
      </div>
    </div>
  </div>
`;

const SLATE = `
  <div class="textarea-wrapper textarea-wrapper--embedv2" data-role="textarea">
    <div role="textbox" data-slate-editor="true" contenteditable="true">hello slate</div>
    <div class="_toolbar_1lm2c_50">
      <div class="_toolbar-primary_1lm2c_54">
        <div class="_menu_1lm2c_44">
          <button title="GIF">GIF</button>
          <span class="_expand_1lm2c_1">Aa</span>
        </div>
      </div>
    </div>
  </div>
`;

const REPLY = `
  <div class="textarea-wrapper reply" data-role="reply-form">
    <div class="textarea" data-role="editable" contenteditable="true">reply text</div>
    <div class="wysiwyg"><span class="wysiwyg__item" data-action="text-editor-tag">B</span></div>
  </div>
`;

test("injects a circular LMO button next to the Disqus Aa control", () => {
  const dom = mount(MAIN);
  const button = injectLmoButton(dom.window.document.querySelector("[data-role='editable']"));
  assert.equal(button.textContent, "LMO");
  assert.equal(button.className, "s1p-lmo-btn");
  assert.equal(button.previousElementSibling.textContent, "Aa");
});

test("scans dynamically inserted reply editors and targets the active composer", () => {
  const dom = mount(MAIN);
  scanComposerTools(dom.window.document);
  dom.window.document.body.insertAdjacentHTML("beforeend", REPLY);
  scanComposerTools(dom.window.document);
  const buttons = [...dom.window.document.querySelectorAll(".s1p-lmo-btn")];
  assert.equal(buttons.length, 2);

  const replyEditor = dom.window.document.querySelector("[data-role='reply-form'] [data-role='editable']");
  const replyId = rememberActiveComposer(replyEditor);
  const result = applyComposerAction(replyId, "insert", { text: "https://drive.google.com/file/d/abc/view" });
  assert.equal(result.ok, true);
  assert.match(composerText(replyEditor), /drive\.google\.com/);
  assert.equal(composerText(dom.window.document.querySelector("[data-role='textarea'] [data-role='editable']")), "hello");
});

test("places the LMO button next to the refreshed Disqus Aa span", () => {
  const dom = mount(SLATE);
  const button = injectLmoButton(dom.window.document.querySelector("[data-slate-editor='true']"));
  assert.equal(button.previousElementSibling.textContent, "Aa");
});

test("popover actions wrap Chat FX in the same editor", () => {
  const dom = mount(MAIN);
  const editor = dom.window.document.querySelector("[data-role='editable']");
  const id = rememberActiveComposer(editor);
  const result = applyComposerAction(id, "fx", {
    tag: "boom",
    selection: { start: 0, end: 5, text: "hello" },
  });
  assert.equal(result.ok, true);
  assert.equal(composerText(editor), "{boom}hello{/}");
});

test("wraps only the selected words and leaves the caret after the closing tag", () => {
  const dom = mount(TEXTAREA);
  const editor = dom.window.document.querySelector("textarea.textarea");
  editor.setSelectionRange(6, 13);
  const id = rememberActiveComposer(editor);
  captureComposerSelection(editor);
  const result = wrapComposerSelection(editor, "melt");
  assert.equal(result.ok, true);
  assert.equal(editor.value, "hello {melt}melting{/} world");
  assert.equal(editor.selectionStart, "hello {melt}melting{/}".length);
  assert.equal(editor.selectionEnd, editor.selectionStart);
  assert.equal(applyComposerAction(id, "fx", { tag: "melt" }).ok, false);
});

test("does not insert a wow placeholder when nothing is selected", () => {
  const dom = mount(MAIN);
  const editor = dom.window.document.querySelector("[data-role='editable']");
  rememberActiveComposer(editor);
  const result = wrapComposerSelection(editor, "melt");
  assert.equal(result.ok, false);
  assert.equal(result.reason, "needs-text");
  assert.equal(composerText(editor), "hello");
  assert.doesNotMatch(composerText(editor), /wow/);
});

test("LMO popover asks for effect text, then inserts wrapped Chat FX", () => {
  const dom = mount(TEXTAREA);
  const editor = dom.window.document.querySelector("textarea.textarea");
  editor.setSelectionRange(editor.value.length, editor.value.length);
  const button = injectLmoButton(editor);
  button.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  const panel = dom.window.document.querySelector(".s1p-lmo-panel");
  assert.ok(panel);
  panel.querySelector('[data-fx="melt"]').dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  const prompt = panel.querySelector("[data-s1p-fx-prompt]");
  assert.equal(prompt.hidden, false);
  assert.match(prompt.querySelector("[data-s1p-fx-input]").placeholder, /Text for Melt/);
  prompt.querySelector("[data-s1p-fx-input]").value = "This is melting text";
  prompt.querySelector("[data-s1p-fx-insert]").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  assert.equal(editor.value, "hello melting world{melt}This is melting text{/}");
  assert.equal(editor.selectionStart, editor.value.length);
  assert.doesNotMatch(editor.value, /wow/);
  assert.ok(panelHtmlHasComposerTools(dom));
  const strip = dom.window.document.querySelector(".s1p-fx-preview-strip");
  assert.ok(strip);
  assert.match(strip.innerHTML, /s1p-fx-melt/);
});

test("Chat FX picker animates options and live-previews the typed phrase", () => {
  const dom = mount(TEXTAREA);
  const editor = dom.window.document.querySelector("textarea.textarea");
  editor.setSelectionRange(editor.value.length, editor.value.length);
  const button = injectLmoButton(editor);
  button.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  const panel = dom.window.document.querySelector(".s1p-lmo-panel");
  const melt = panel.querySelector('[data-fx="melt"]');
  assert.match(melt.className, /s1p-fx-melt/);
  melt.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  const input = panel.querySelector("[data-s1p-fx-input]");
  input.value = "melting preview";
  input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  assert.match(panel.querySelector("[data-s1p-fx-preview]").innerHTML, /s1p-fx-melt/);
  assert.match(panel.querySelector("[data-s1p-fx-typed-preview]").innerHTML, /melting preview/);
  assert.match(previewChatFxHtml("slam", "boom"), /s1p-fx-boom/);
  editor.value = "hello {rainbow}neon{/}";
  syncComposerFxStrip(editor);
  assert.match(dom.window.document.querySelector(".s1p-fx-preview-strip").innerHTML, /s1p-fx-rainbow/);
});


function panelHtmlHasComposerTools(dom) {
  const button = injectLmoButton(dom.window.document.querySelector("textarea.textarea"));
  button.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  const panel = dom.window.document.querySelector(".s1p-lmo-panel");
  return Boolean(
    panel?.querySelector('[data-s1p-action="drive"]') &&
      panel?.querySelector('[data-s1p-action="fx"]') &&
      panel?.querySelector('[data-s1p-action="secret"]') &&
      panel?.querySelector('[data-s1p-action="meme"]')
  );
}
