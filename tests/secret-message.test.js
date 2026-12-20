import test from "node:test";
import assert from "node:assert/strict";
import {
  decryptSecret,
  encryptSecret,
  findSecretBlocks,
  isSecretBlock,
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
