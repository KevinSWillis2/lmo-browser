import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { rewriteJs } from "../lib/rewrite.js";
import { isDisqusLoginUrl } from "../public/js/disqus-auth.js";

test("proxied Disqus embed.js still posts to the comments iframe with a disqus.com target origin", () => {
  const js =
    'i.postMessage=function(a,b,c){return a.postMessage(b,c)};this.origin=s(this.settings.adUrl);i.postMessage(this.window,a,this.origin)';
  const out = rewriteJs(js, "https://lastmovieoutpost.disqus.com/embed.js");
  assert.match(out, /a\.postMessage\(b,c\)/);
  assert.match(out, /this\.origin/);
});

test("inject patches the Window own-property postMessage, not just the prototype", async () => {
  const inject = await readFile(new URL("../public/inject/sh1tp0st3r-inject.js", import.meta.url), "utf8");
  assert.match(inject, /win\.postMessage = patched/);
  assert.match(inject, /rewritePostMessageOrigin/);
  assert.match(inject, /recipientOrigin/);
  assert.doesNotMatch(inject, /Window\.prototype\.postMessage = function/);
});

test("inject opens Disqus login from an article comments frame in a new tab", async () => {
  const inject = await readFile(new URL("../public/inject/sh1tp0st3r-inject.js", import.meta.url), "utf8");
  assert.match(inject, /shouldOpenDisqusLoginTab/);
  assert.match(inject, /blank \|\| shouldOpenDisqusLoginTab\(absolute\) \? "open-tab"/);
  assert.equal(isDisqusLoginUrl("https://disqus.com/next/login/?forum=lastmovieoutpost"), true);
});

test("inject rewrites Disqus cookie domains so lounge can persist disqusauth on the app origin", async () => {
  const inject = await readFile(new URL("../public/inject/sh1tp0st3r-inject.js", import.meta.url), "utf8");
  assert.match(inject, /installCookieDomainFix/);
  assert.match(inject, /domain=\\\.\?\(\[\^;\]\+\)/);
  assert.match(inject, /disqus-logout/);
});

test("login bounce reloads the previous article so the comments embed can pick up the session", async () => {
  const app = await readFile(new URL("../public/js/app.js", import.meta.url), "utf8");
  assert.match(app, /navigate\(returnUrl, \{ push: false, reload: true \}\)/);
  assert.match(app, /if \(reload\) els\.browser\.src = "about:blank"/);
  assert.match(app, /isDisqusLoginUrl\(data\.url\) && isLmoUrl\(nav\.current\)/);
});
