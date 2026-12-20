import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  applyComposerAction,
  composerText,
  injectLmoButton,
  rememberActiveComposer,
  resetComposerRegistry,
  scanComposerTools,
} from "../public/js/composer-tools.js";

function mount(html) {
  resetComposerRegistry();
  const dom = new JSDOM(`<!DOCTYPE html><html><body>${html}</body></html>`, { pretendToBeVisual: true });
  globalThis.document = dom.window.document;
  globalThis.Event = dom.window.Event;
  globalThis.InputEvent = dom.window.InputEvent;
  globalThis.Node = dom.window.Node;
  return dom;
}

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
  const result = applyComposerAction(id, "fx", { tag: "boom" });
  assert.equal(result.ok, true);
  assert.equal(composerText(editor), "{boom}hello{/}");
});
