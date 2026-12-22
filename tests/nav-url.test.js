import test from "node:test";
import assert from "node:assert/strict";
import {
  commentIdFromHash,
  isCommentDeepLink,
  proxyUrlPreservingHash,
  restoreLogicalLocation,
  shouldOpenOffArticleTab,
  twitterIntentToHttps,
  twitterStatusId,
  unwrapProxyHref,
} from "../public/js/nav-url.js";
import { proxyUrl, rewriteHtml } from "../lib/rewrite.js";
import { inferProxyTarget } from "../lib/proxy-path.js";

const HASH_URL = "https://lastmovieoutpost.com/dcs-make-a-dream-foundation/#comment-6972181766";

test("preserves #comment hashes on proxy and reader URLs", () => {
  assert.equal(commentIdFromHash(HASH_URL), "6972181766");
  assert.equal(isCommentDeepLink(HASH_URL), true);
  assert.equal(
    proxyUrlPreservingHash(HASH_URL),
    "/proxy?url=https%3A%2F%2Flastmovieoutpost.com%2Fdcs-make-a-dream-foundation%2F#comment-6972181766"
  );
  assert.equal(
    proxyUrl(HASH_URL),
    "/proxy?url=https%3A%2F%2Flastmovieoutpost.com%2Fdcs-make-a-dream-foundation%2F#comment-6972181766"
  );
  assert.equal(
    unwrapProxyHref("/proxy?url=https%3A%2F%2Flastmovieoutpost.com%2Fdcs-make-a-dream-foundation%2F#comment-6972181766"),
    HASH_URL
  );
});

test("restoreLogicalPath keeps the Disqus comment hash for parentWindowHash", () => {
  assert.equal(
    restoreLogicalLocation({
      logicalUrl: HASH_URL,
      currentHash: "",
    }),
    "/dcs-make-a-dream-foundation/#comment-6972181766"
  );
  assert.equal(
    restoreLogicalLocation({
      logicalUrl: "https://lastmovieoutpost.com/dcs-make-a-dream-foundation/",
      currentHash: "#comment-6972181766",
    }),
    "/dcs-make-a-dream-foundation/#comment-6972181766"
  );
});

test("rewrites article comment links without dropping the hash", () => {
  const html = `<html><body><a href="${HASH_URL}">View</a></body></html>`;
  const out = rewriteHtml(html, "https://disqus.com/home/notifications/", "/inject/sh1tp0st3r-inject.js");
  assert.match(out, /\/proxy\?url=https%3A%2F%2Flastmovieoutpost.com%2Fdcs-make-a-dream-foundation%2F#comment-6972181766/);
});

test("maps restored comment-hash article paths back to LMO", () => {
  assert.equal(
    inferProxyTarget("/dcs-make-a-dream-foundation/"),
    "https://lastmovieoutpost.com/dcs-make-a-dream-foundation/"
  );
});

test("opens X/Twitter article links off the LMO tab and rewrites app traps", () => {
  assert.equal(
    shouldOpenOffArticleTab({
      currentUrl: "https://lastmovieoutpost.com/dcs-make-a-dream-foundation/",
      targetUrl: "https://x.com/alphafox/status/2135104053260767655",
    }),
    true
  );
  assert.equal(
    shouldOpenOffArticleTab({
      currentUrl: "https://x.com/alphafox/status/1",
      targetUrl: "https://x.com/alphafox/status/2",
    }),
    false
  );
  assert.equal(twitterIntentToHttps("twitter://status?id=20"), "https://x.com/i/status/20");
  assert.equal(twitterStatusId("https://x.com/jack/status/20"), "20");
});
