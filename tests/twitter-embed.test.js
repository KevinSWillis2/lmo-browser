import test from "node:test";
import assert from "node:assert/strict";
import { classifyMedia, isAllowedProxyHost, isBrowsableHost } from "../lib/allowlist.js";
import { rewriteHtml } from "../lib/rewrite.js";

const HOSTS = [
  "x.com",
  "twitter.com",
  "mobile.x.com",
  "mobile.twitter.com",
  "platform.twitter.com",
  "syndication.twitter.com",
  "cdn.syndication.twimg.com",
  "publish.twitter.com",
  "pbs.twimg.com",
  "abs.twimg.com",
  "video.twimg.com",
  "twimg.com",
  "t.co",
];

test("allowlists Twitter/X browse and asset hosts used by embeds", () => {
  for (const host of HOSTS) {
    assert.equal(isAllowedProxyHost(host), true, host);
  }
  assert.equal(isBrowsableHost("x.com"), true);
  assert.equal(isBrowsableHost("mobile.twitter.com"), true);
  assert.equal(isBrowsableHost("platform.twitter.com"), true);
  assert.equal(isBrowsableHost("pbs.twimg.com"), false);
});

test("classifies X/Twitter status URLs as inline tweet embeds", () => {
  const tweet = classifyMedia("https://x.com/alphafox/status/2135104053260767655");
  assert.equal(tweet.provider, "twitter");
  assert.equal(tweet.id, "2135104053260767655");
  assert.match(tweet.embedUrl, /platform\.twitter\.com\/embed\/Tweet\.html\?id=2135104053260767655/);
  const legacy = classifyMedia("https://twitter.com/jack/status/20");
  assert.equal(legacy.provider, "twitter");
});

test("rewrites Twitter widget iframes onto the proxy", () => {
  const html = `<html><body>
    <iframe src="https://platform.twitter.com/embed/Tweet.html?id=20"></iframe>
    <script src="//platform.twitter.com/widgets.js"></script>
  </body></html>`;
  const out = rewriteHtml(html, "https://disqus.com/embed/comments/", "/inject/sh1tp0st3r-inject.js");
  assert.match(out, /\/proxy\?url=https%3A%2F%2Fplatform.twitter.com%2Fembed%2FTweet.html/);
  assert.match(out, /\/proxy\?url=https%3A%2F%2Fplatform.twitter.com%2Fwidgets.js/);
});
