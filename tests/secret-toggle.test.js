import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { applyComposerAction, injectLmoButton, resetComposerRegistry } from "../public/js/composer-tools.js";
import { decryptSecret, encryptSecret } from "../public/js/secret-message.js";

test("Secret Message toggles back to the original composer text", async () => {
  resetComposerRegistry();
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <div class="textarea-wrapper" data-role="textarea">
      <textarea class="textarea">Meet me after the credits</textarea>
    </div>
  </body></html>`);
  globalThis.document = dom.window.document;
  globalThis.Event = dom.window.Event;
  const editor = dom.window.document.querySelector("textarea.textarea");
  const button = injectLmoButton(editor);
  const composerId = button.dataset.s1pComposerId;
  const helpers = {
    encrypt: (plain) => encryptSecret(plain),
    decrypt: (block) => decryptSecret(block),
  };
  const on = await applyComposerAction(composerId, "secret", {}, helpers);
  assert.equal(on.ok, true);
  assert.equal(on.toggled, "on");
  assert.match(editor.value, /^\[\[SH1T:v1:/);
  const off = await applyComposerAction(composerId, "secret", {}, helpers);
  assert.equal(off.toggled, "off");
  assert.equal(editor.value, "Meet me after the credits");
});
