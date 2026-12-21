import test from "node:test";
import assert from "node:assert/strict";
import { inferProxyTarget, isAppShellPath, logicalPathFromUrl } from "../lib/proxy-path.js";
import { withDisqusApiKey } from "../lib/proxy.js";

test("keeps app shell paths out of the restored-site proxy", () => {
  assert.equal(isAppShellPath("/"), true);
  assert.equal(isAppShellPath("/proxy"), true);
  assert.equal(isAppShellPath("/js/app.js"), true);
  assert.equal(isAppShellPath("/sounds/bob-up-1.mp3"), true);
  assert.equal(isAppShellPath("/home/forum/lastmovieoutpost/"), false);
  assert.equal(isAppShellPath("/api/3.0/forums/details"), false);
  assert.equal(isAppShellPath("/api/disqus/latest"), true);
  assert.equal(isAppShellPath("/api/super-upvotes"), true);
  assert.equal(isAppShellPath("/api/suno-media"), true);
  assert.equal(isAppShellPath("/imdb-top-250-review-das-boot-1981/"), false);
});

test("maps restored Disqus and LMO paths back onto allowlisted origins", () => {
  assert.equal(
    inferProxyTarget("/home/forum/lastmovieoutpost/"),
    "https://disqus.com/home/forum/lastmovieoutpost/"
  );
  assert.equal(
    inferProxyTarget("/next/login/?forum=lastmovieoutpost"),
    "https://disqus.com/next/login/?forum=lastmovieoutpost"
  );
  assert.equal(
    inferProxyTarget("/api/3.0/forums/details?forum=lastmovieoutpost"),
    "https://disqus.com/api/3.0/forums/details?forum=lastmovieoutpost"
  );
  assert.equal(
    inferProxyTarget("/imdb-top-250-review-das-boot-1981/"),
    "https://lastmovieoutpost.com/imdb-top-250-review-das-boot-1981/"
  );
  assert.equal(inferProxyTarget("/js/app.js"), null);
  assert.equal(inferProxyTarget("/sounds/bob-up-1.mp3"), null);
  assert.equal(logicalPathFromUrl("https://disqus.com/home/forum/lastmovieoutpost/?x=1"), "/home/forum/lastmovieoutpost/?x=1");
});

test("adds the public Disqus API key to keyless forum feed requests", () => {
  const bare = withDisqusApiKey(new URL("https://disqus.com/api/3.0/timelines/activities?forum=lastmovieoutpost"));
  assert.match(bare.searchParams.get("api_key") || "", /^E8Uh5l5f/);
  const kept = withDisqusApiKey(new URL("https://disqus.com/api/3.0/forums/details?api_key=already"));
  assert.equal(kept.searchParams.get("api_key"), "already");
});
