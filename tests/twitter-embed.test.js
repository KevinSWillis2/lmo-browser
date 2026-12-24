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

test("resolves a server-side tweet card from oEmbed when widgets cannot run", async () => {
  const { resolveTwitterCard, resetTwitterFetch, setTwitterFetch, parseOembedHtml } = await import("../lib/twitter.js");
  const { resolveEmbed } = await import("../lib/embeds.js");
  setTwitterFetch(async (url) => {
    const href = String(url);
    if (href.includes("/oembed")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          author_name: "Israel ישראל",
          author_url: "https://x.com/Israel",
          html: '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">Oy to the world.</p>&mdash; Israel</blockquote>',
        }),
      };
    }
    return { ok: false, status: 403, json: async () => ({ error: "Forbidden." }) };
  });
  try {
    const parsed = parseOembedHtml('<blockquote><p>Oy to the world.</p></blockquote>');
    assert.equal(parsed.text, "Oy to the world.");
    const card = await resolveTwitterCard("https://x.com/Israel/status/2135436456156188927");
    assert.equal(card.ok, true);
    assert.equal(card.card, true);
    assert.equal(card.author, "Israel ישראל");
    assert.match(card.text, /Oy to the world/);
    assert.equal(card.tweetUrl, "https://x.com/Israel/status/2135436456156188927");
    const embed = await resolveEmbed("https://x.com/Israel/status/2135436456156188927");
    assert.equal(embed.provider, "twitter");
    assert.equal(embed.card, true);
    assert.equal(embed.embedUrl, null);
  } finally {
    resetTwitterFetch();
  }
});

test("unwraps Disqus redirect wrappers around tweet URLs", async () => {
  const inject = await (await import("node:fs/promises")).readFile(new URL("../public/inject/sh1tp0st3r-inject.js", import.meta.url), "utf8");
  assert.match(inject, /unwrapDisqusRedirect/);
  assert.match(inject, /disq\\.us/);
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
