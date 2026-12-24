import test from "node:test";
import assert from "node:assert/strict";
import {
  decryptSecret,
  encryptSecret,
  findSecretBlocks,
  isSecretBlock,
  renderSecretHtml,
  secretMessageCss,
} from "../public/js/secret-message.js";

test("encrypts and decrypts a Disqus-safe secret block", async () => {
  const block = await encryptSecret("Meet behind the concession stand. {boom}wow{/}");
  assert.match(block, /^\[\[SH1T:v1:[A-Za-z0-9_-]+\]\]$/);
  assert.equal(isSecretBlock(block), true);
  assert.equal(findSecretBlocks(`note ${block} end`).length, 1);
  assert.equal(await decryptSecret(block), "Meet behind the concession stand. {boom}wow{/}");
});

test("custom group passphrase changes the ciphertext", async () => {
  const block = await encryptSecret("private note", "outpost-crew");
  assert.equal(await decryptSecret(block, "outpost-crew"), "private note");
  await assert.rejects(() => decryptSecret(block, "wrong-key"));
});

test("decoded secret markup uses a readable purple style", () => {
  const html = renderSecretHtml("Meet behind the concession stand.", "[[SH1T:v1:abc]]");
  assert.match(html, /s1p-secret-body/);
  assert.match(html, /Meet behind the concession stand/);
  const css = secretMessageCss();
  assert.match(css, /#6d28d9/);
  assert.match(css, /#e9d5ff/);
  assert.match(css, /prefers-color-scheme: dark/);
});
