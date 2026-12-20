import test from "node:test";
import assert from "node:assert/strict";
import { rewriteHtml } from "../lib/rewrite.js";
import { isLmoArticleUrl, resolveEmbeddedNavigation } from "../public/js/browse-nav.js";

test("rewrites LMO home article links onto the proxy so the embed can navigate", () => {
  const html = `
    <html><body>
      <a class="elementor-cta" href="https://lastmovieoutpost.com/imdb-top-250-review-das-boot-1981/">DAS BOOT</a>
      <h1><a href="/review-i-play-rocky/">Review: I PLAY ROCKY</a></h1>
    </body></html>
  `;
  const rewritten = rewriteHtml(html, "https://lastmovieoutpost.com/", "/inject/sh1tp0st3r-inject.js");
  assert.match(rewritten, /\/proxy\?url=https%3A%2F%2Flastmovieoutpost.com%2Fimdb-top-250-review-das-boot-1981%2F/);
  assert.match(rewritten, /\/proxy\?url=https%3A%2F%2Flastmovieoutpost.com%2Freview-i-play-rocky%2F/);
});

test("clicking LMO article links resolves to in-app navigation", () => {
  const proxied = resolveEmbeddedNavigation(
    "/proxy?url=" + encodeURIComponent("https://lastmovieoutpost.com/imdb-top-250-review-das-boot-1981/"),
    "https://lastmovieoutpost.com/"
  );
  assert.equal(proxied.kind, "navigate");
  assert.equal(proxied.url, "https://lastmovieoutpost.com/imdb-top-250-review-das-boot-1981/");
  assert.equal(isLmoArticleUrl(proxied.url), true);

  const relative = resolveEmbeddedNavigation("/review-dune-part-3/", "https://lastmovieoutpost.com/");
  assert.equal(relative.kind, "navigate");
  assert.equal(relative.url, "https://lastmovieoutpost.com/review-dune-part-3/");
});

test("allowlisted social links resolve to in-app navigation", () => {
  assert.equal(resolveEmbeddedNavigation("https://rumble.com/vabc-clip.html").kind, "navigate");
  assert.equal(resolveEmbeddedNavigation("https://x.com/user/status/1").kind, "navigate");
  assert.equal(resolveEmbeddedNavigation("https://www.instagram.com/p/AbC123xyz/").kind, "navigate");
  assert.equal(resolveEmbeddedNavigation("https://m.facebook.com/story.php?story_fbid=1").kind, "navigate");
  assert.equal(resolveEmbeddedNavigation("https://evil.example/phish").kind, "blocked");
});
