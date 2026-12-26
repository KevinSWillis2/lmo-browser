import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  blockedUrlFromDocument,
  createBlockedNotice,
  isBlockedNavigationUrl,
  isDomainLockedDocument,
  nextSafeHistoryIndex,
  restoreTargetAfterBlock,
  shouldIgnoreBackgroundBlock,
  shouldReloadAfterBlockedFrame,
} from "../public/js/blocked-nav.js";
import { rewriteHtml } from "../lib/rewrite.js";
import { isBrowsableHost } from "../lib/allowlist.js";

test("treats Rumble, X, Instagram, and Facebook as safe history targets", () => {
  assert.equal(isBlockedNavigationUrl("https://rumble.com/vabc.html"), false);
  assert.equal(isBlockedNavigationUrl("https://x.com/user/status/1"), false);
  assert.equal(isBlockedNavigationUrl("https://instagram.com/p/abc"), false);
  assert.equal(isBlockedNavigationUrl("https://facebook.com/watch/?v=1"), false);
  assert.equal(isBlockedNavigationUrl("https://evil.example/ad"), true);
  assert.equal(isBrowsableHost("pbs.twimg.com"), false);
});

test("restores the last safe page instead of looping through blocked history", () => {
  const stack = [
    "https://lastmovieoutpost.com/",
    "https://evil.example/ad",
    "https://tracker.example/bounce",
  ];
  assert.equal(nextSafeHistoryIndex(stack, 2), 0);
  assert.equal(
    restoreTargetAfterBlock({
      currentUrl: "https://evil.example/ad",
      stack,
      index: 2,
    }),
    "https://lastmovieoutpost.com/"
  );
  assert.equal(
    restoreTargetAfterBlock({
      currentUrl: "https://evil.example/ad",
      stack: [],
      index: -1,
    }),
    "https://lastmovieoutpost.com/tubbys-hamburger-restaurant/"
  );
  assert.equal(shouldReloadAfterBlockedFrame({ restoring: true, currentUrl: stack[0] }), false);
  assert.equal(shouldIgnoreBackgroundBlock({ source: "iframe" }), true);
  assert.match(createBlockedNotice("https://evil.example/ad", { background: true }), /Stayed on this page/);
});

test("detects Domain Locked documents without treating them as a new destination", () => {
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <h1>Domain Locked</h1>
    <p>An ad or redirect tried to leave the allowlist.</p>
    <p>https://evil.example/ad</p>
  </body></html>`);
  assert.equal(isDomainLockedDocument(dom.window.document), true);
  assert.equal(blockedUrlFromDocument(dom.window.document), "https://evil.example/ad");
});

test("neutralizes blocked iframes and meta refreshes", () => {
  const html = `<html><head>
    <meta http-equiv="refresh" content="0;url=https://evil.example/ad">
  </head><body>
    <iframe src="https://evil.example/pixel"></iframe>
    <a href="https://x.com/LastMovieOutpost">X</a>
  </body></html>`;
  const out = rewriteHtml(html, "https://lastmovieoutpost.com/", "/inject/sh1tp0st3r-inject.js");
  assert.doesNotMatch(out, /evil\.example\/ad/);
  assert.match(out, /about:blank/);
  assert.match(out, /data-s1p-blocked-frame="https:\/\/evil.example\/pixel"/);
  assert.match(out, /\/proxy\?url=https%3A%2F%2Fx.com%2FLastMovieOutpost/);
});
