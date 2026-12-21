import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("bottom bar keeps core tabs and drops redundant composer action buttons", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const app = await readFile(new URL("../public/js/app.js", import.meta.url), "utf8");
  assert.match(html, /data-tab="lmo"/);
  assert.match(html, /data-tab="disqus"/);
  assert.match(html, /data-tab="pinned"/);
  assert.match(html, /data-tab="tools"/);
  assert.match(html, /id="btn-newest"/);
  assert.doesNotMatch(html, /id="btn-media"/);
  assert.doesNotMatch(html, /id="btn-memes"/);
  assert.doesNotMatch(html, /id="btn-secret-fab"/);
  assert.doesNotMatch(html, /Drive<\/span> Upload/);
  assert.match(app, /composer-drive/);
  assert.match(app, /composer-meme/);
});

test("green LMO composer popover still exposes Drive, Chat FX, Secret Message, and memes", async () => {
  const composer = await readFile(new URL("../public/js/composer-tools.js", import.meta.url), "utf8");
  assert.match(composer, /data-s1p-action="drive"/);
  assert.match(composer, /data-s1p-action="fx"/);
  assert.match(composer, /data-s1p-action="secret"/);
  assert.match(composer, /data-s1p-action="meme"/);
  assert.match(composer, /Text for \$\{tag/);
  assert.match(composer, /captureComposerSelection/);
});
