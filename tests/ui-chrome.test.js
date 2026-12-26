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
  assert.match(composer, /s1p-fx-preview/);
  assert.match(composer, /s1p-fx-preview-strip/);
});

test("tools expose Remove Ads and account auto-login controls", async () => {
  const app = await readFile(new URL("../public/js/app.js", import.meta.url), "utf8");
  assert.match(app, /remove-ads-toggle/);
  assert.match(app, /data-autologin-account/);
  assert.match(app, /maybeAutoLoginDisqus/);
  assert.match(app, /proxyUrlPreservingHash/);
});

test("Newest FAB sits on the left so it does not cover the LMO scroll-to-top button", async () => {
  const css = await readFile(new URL("../public/css/app.css", import.meta.url), "utf8");
  assert.match(css, /\.fabrow \{[\s\S]*left: 10px/);
  assert.doesNotMatch(css, /\.fabrow \{[\s\S]*right: 10px/);
});

test("inject removes the floating Secret Message pill and keeps sponsored ads from stretching the thread", async () => {
  const inject = await readFile(new URL("../public/inject/sh1tp0st3r-inject.js", import.meta.url), "utf8");
  assert.doesNotMatch(inject, /placeSecretButtons/);
  assert.match(inject, /removeFloatingSecretButtons/);
  assert.match(inject, /collapseSponsoredSlots/);
  assert.match(inject, /visualViewport/);
  assert.doesNotMatch(inject, /iframe\[title\*="Disqus"\] \{ min-height: 72vh/);
  assert.match(inject, /syncDisqusThreadFrames/);
  assert.match(inject, /s1p-disqus-embed/);
});

test("app opens on the Tubby hamburger testing thread", async () => {
  const app = await readFile(new URL("../public/js/app.js", import.meta.url), "utf8");
  const hosts = await readFile(new URL("../public/js/hosts.js", import.meta.url), "utf8");
  assert.match(hosts, /tubbys-hamburger-restaurant/);
  assert.match(app, /import \{ isBrowsableUrl, isDisqusHost, hostFromUrl, LMO_HOME \} from "\.\/hosts\.js"/);
  assert.match(app, /navigate\(LMO_HOME/);
});

