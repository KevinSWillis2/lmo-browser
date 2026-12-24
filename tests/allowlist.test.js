import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyMedia,
  classifyNavigation,
  isAllowedProxyHost,
  isBrowsableHost,
  isLmoHost,
  isPrivateIp,
  isSunoHost,
} from "../lib/allowlist.js";
import { patchDisqusBootstrap, rewriteHtml, rewriteJs } from "../lib/rewrite.js";
import { withDisqusEmbedVersion } from "../lib/disqus.js";
import {
  driveKindFromHint,
  extractDriveFileId,
  extractDriveFolderId,
  formatDriveShareUrl,
} from "../lib/drive.js";

test("locks browsing to LMO, Disqus, and allowlisted social hosts", () => {
  assert.equal(isLmoHost("lastmovieoutpost.com"), true);
  assert.equal(isLmoHost("www.lastmovieoutpost.com"), true);
  assert.equal(isBrowsableHost("disqus.com"), true);
  assert.equal(isBrowsableHost("lastmovieoutpost.disqus.com"), true);
  assert.equal(isBrowsableHost("disq.us"), true);
  assert.equal(isBrowsableHost("rumble.com"), true);
  assert.equal(isBrowsableHost("www.rumble.com"), true);
  assert.equal(isBrowsableHost("x.com"), true);
  assert.equal(isBrowsableHost("twitter.com"), true);
  assert.equal(isBrowsableHost("mobile.twitter.com"), true);
  assert.equal(isBrowsableHost("t.co"), true);
  assert.equal(isBrowsableHost("instagram.com"), true);
  assert.equal(isBrowsableHost("www.instagram.com"), true);
  assert.equal(isBrowsableHost("facebook.com"), true);
  assert.equal(isBrowsableHost("m.facebook.com"), true);
  assert.equal(isBrowsableHost("fb.com"), true);
  assert.equal(isBrowsableHost("example.com"), false);
  assert.equal(isAllowedProxyHost("c.disquscdn.com"), true);
  assert.equal(isAllowedProxyHost("pbs.twimg.com"), true);
  assert.equal(isAllowedProxyHost("scontent.cdninstagram.com"), true);
  assert.equal(isAllowedProxyHost("scontent.xx.fbcdn.net"), true);
  assert.equal(isAllowedProxyHost("evil.example"), false);
  assert.equal(isSunoHost("suno.com"), true);
  assert.equal(isSunoHost("www.suno.com"), true);
  assert.equal(isSunoHost("suno.ai"), true);
  assert.equal(isSunoHost("cdn1.suno.ai"), true);
  assert.equal(isSunoHost("cdn2.suno.ai"), true);
  assert.equal(isSunoHost("audiopipe.suno.ai"), true);
  assert.equal(isAllowedProxyHost("suno.com"), true);
  assert.equal(isAllowedProxyHost("cdn1.suno.ai"), true);
  assert.equal(isAllowedProxyHost("cdn2.suno.ai"), true);
  assert.equal(isAllowedProxyHost("studio-api.prod.suno.com"), true);
  assert.equal(isBrowsableHost("suno.com"), false);
});

test("classifies navigation and media", () => {
  assert.equal(classifyNavigation("https://lastmovieoutpost.com/foo/").kind, "browse");
  assert.equal(classifyNavigation("https://disqus.com/home/forum/lastmovieoutpost/").kind, "browse");
  assert.equal(classifyNavigation("https://www.bitchute.com/video/kstcKMciM25T/").kind, "media");
  assert.equal(classifyNavigation("https://rumble.com/v7fimj8-free-access-restored-remastered-enhanced.html").kind, "browse");
  assert.equal(classifyNavigation("https://x.com/LastMovieOutpost/status/1").kind, "browse");
  assert.equal(classifyNavigation("https://twitter.com/LastMovieOutpost").kind, "browse");
  assert.equal(classifyNavigation("https://t.co/abc123").kind, "browse");
  assert.equal(classifyNavigation("https://www.instagram.com/reel/AbC123xyz/").kind, "browse");
  assert.equal(classifyNavigation("https://www.facebook.com/watch/?v=10153231379946729").kind, "browse");
  assert.equal(classifyNavigation("https://example.com/out").kind, "blocked");
  assert.equal(classifyNavigation("https://suno.com/song/5c43d35b-0175-4349-aced-ddf8b67e3f26").kind, "media");
  assert.equal(classifyNavigation("https://suno.com/s/KOsjD3sC38V5UA23").kind, "media");
  assert.equal(classifyNavigation("https://suno.ai/song/5c43d35b-0175-4349-aced-ddf8b67e3f26").kind, "media");
  assert.equal(
    classifyNavigation("https://drive.google.com/file/d/1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp/view?usp=sharing#sh1tp0st3r-audio").kind,
    "media"
  );
});

test("builds embed targets", () => {
  const bitchute = classifyMedia("https://www.bitchute.com/video/kstcKMciM25T/");
  assert.equal(bitchute.embedUrl, "https://www.bitchute.com/embed/kstcKMciM25T/");

  const instagram = classifyMedia("https://www.instagram.com/reel/AbC123xyz/");
  assert.equal(instagram.embedUrl, "https://www.instagram.com/reel/AbC123xyz/embed/");

  const youtube = classifyMedia("https://youtu.be/dQw4w9WgXcQ");
  assert.equal(youtube.embedUrl, "https://www.youtube.com/embed/dQw4w9WgXcQ");

  const facebook = classifyMedia("https://www.facebook.com/watch/?v=10153231379946729");
  assert.match(facebook.embedUrl, /facebook\.com\/plugins\/video\.php/);

  const rumble = classifyMedia("https://rumble.com/v7fimj8-free-access-restored-remastered-enhanced.html");
  assert.equal(rumble.needsOembed, true);

  const drive = classifyMedia("https://drive.google.com/file/d/1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp/view?usp=sharing#sh1tp0st3r-audio");
  assert.equal(drive.id, "1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp");
  assert.equal(drive.needsDriveInspect, true);
  assert.equal(drive.provider, "drive-audio");

  const driveGif = classifyMedia("https://drive.google.com/file/d/1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp/view#sh1tp0st3r-gif");
  assert.equal(driveGif.provider, "drive-gif");

  const suno = classifyMedia("https://suno.com/song/5c43d35b-0175-4349-aced-ddf8b67e3f26");
  assert.equal(suno.provider, "suno");
  assert.equal(suno.needsSunoResolve, true);
  assert.equal(suno.embedUrl, "https://suno.com/embed/5c43d35b-0175-4349-aced-ddf8b67e3f26");
  const sunoShort = classifyMedia("https://suno.com/s/KOsjD3sC38V5UA23");
  assert.equal(sunoShort.provider, "suno");
  assert.equal(sunoShort.shortId, "KOsjD3sC38V5UA23");

  const tweet = classifyMedia("https://x.com/LastMovieOutpost/status/20");
  assert.equal(tweet.provider, "twitter");

  const imgur = classifyMedia("https://imgur.com/AbC1234");
  assert.equal(imgur.provider, "image");
  assert.match(imgur.embedUrl, /i\.imgur\.com\/AbC1234/);
  assert.equal(classifyMedia("https://media.tenor.com/tHerqR2icnQAAAAM/drinking-fail.gif").provider, "gif");
});

test("allowlists image CDNs used by Disqus comments", async () => {
  const { isAllowedProxyHost } = await import("../lib/allowlist.js");
  assert.equal(isAllowedProxyHost("i.imgur.com"), true);
  assert.equal(isAllowedProxyHost("media.tenor.com"), true);
  assert.equal(isAllowedProxyHost("media.giphy.com"), true);
});


test("extracts Drive folder and file ids", () => {
  assert.equal(
    extractDriveFolderId("https://drive.google.com/drive/folders/1AbCDefGhijkLMNOPQRSTUV"),
    "1AbCDefGhijkLMNOPQRSTUV"
  );
  assert.equal(extractDriveFileId("https://drive.google.com/open?id=1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp"), "1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp");
  assert.equal(extractDriveFileId("https://drive.google.com/uc?id=1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp"), "1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp");
  assert.equal(driveKindFromHint("https://x#sh1tp0st3r-video", "application/octet-stream", "clip.bin"), "video");
  assert.equal(driveKindFromHint("", "image/gif", "party.gif"), "gif");
  assert.equal(driveKindFromHint("", "image/png", "still.png"), "image");
  assert.equal(driveKindFromHint("https://x#sh1tp0st3r-gif", "audio/mpeg", "sample.mp3"), "audio");
  assert.equal(driveKindFromHint("", "video/mp4", "clip.mp4"), "video");
  assert.match(formatDriveShareUrl("1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp", "audio"), /#sh1tp0st3r-audio$/);
  assert.match(formatDriveShareUrl("1IF_xefBFz9DlX22kLSpnSgPEXrF_FcRp", "gif"), /#sh1tp0st3r-gif$/);
});

test("rewrites html into the local proxy and injects the enhancer", () => {
  const html = `<html><head><meta http-equiv="Content-Security-Policy" content="frame-ancestors 'none'"></head>
    <body><a href="/reviews/">Reviews</a><img src="https://lastmovieoutpost.com/logo.png"><iframe src="https://disqus.com/embed/comments/"></iframe></body></html>`;
  const out = rewriteHtml(html, "https://lastmovieoutpost.com/", "https://app.local/inject/sh1tp0st3r-inject.js");
  assert.match(out, /\/proxy\?url=/);
  assert.match(out, /sh1tp0st3r-inject\.js/);
  assert.doesNotMatch(out, /frame-ancestors/);
});

test("leaves already-local proxy paths alone", () => {
  const html = `<html><body><iframe src="/proxy?url=https%3A%2F%2Fdisqus.com%2Fembed%2Fcomments%2F"></iframe></body></html>`;
  const out = rewriteHtml(html, "https://lastmovieoutpost.com/article/", "/inject/sh1tp0st3r-inject.js");
  assert.match(out, /src="\/proxy\?url=https%3A%2F%2Fdisqus.com%2Fembed%2Fcomments%2F"/);
  assert.doesNotMatch(out, /lastmovieoutpost.com%2Fproxy/);
});

test("leaves javascript URL strings intact so Disqus can append query params", () => {
  const js = 'var src = "https://lastmovieoutpost.disqus.com/embed.js"; var frame = "http://disqus.com/embed/comments/";';
  const out = rewriteJs(js, "https://lastmovieoutpost.com/");
  assert.equal(out, js);
});

test("lets nested Disqus lounge boot without a parent init handshake", () => {
  const js =
    'define("core/utils/isIframed",[],function(){"use strict";return function(a){try{return a.self!==a.top}catch(b){return!0}}});';
  const out = rewriteJs(js, "https://c.disquscdn.com/next/embed/lounge.bundle.js");
  assert.match(out, /return function\(\)\{return!1\}/);
  assert.doesNotMatch(out, /a\.self!==a\.top/);
});

test("patches the Disqus lounge bootstrap onto the local proxy", () => {
  const html = `<html><head></head><body><script>
    var v = window.location.href.match(/[#&?]version=([0-9a-f]{32})/);
    var src = 'https://c.disquscdn.com/next/embed/lounge.load';
    if (v) src += '.' + v[1];
    src += '.js';
    var s = d.createElement('script');
    s.src = src;
    var m = d.createElement('meta');
    m.setAttribute('content', "script-src https:;");
  </script></body></html>`;
  const out = rewriteHtml(html, "https://disqus.com/embed/comments/?f=lastmovieoutpost&version=97cdf0ae0b81b2ff4e1edb1a65f0b613", "/inject/sh1tp0st3r-inject.js");
  assert.match(out, /data-sh1tp0st3r-page/);
  assert.match(out, /searchParams\.get\("url"\)/);
  assert.match(out, /\/proxy\?url=" \+ encodeURIComponent\(src\)/);
  assert.doesNotMatch(out, /script-src https:;/);
  assert.match(patchDisqusBootstrap("no lounge here"), /no lounge here/);
});

test("adds a Disqus lounge version to bare embed URLs", async () => {
  const bare = new URL("https://disqus.com/embed/comments/?base=default&f=lastmovieoutpost");
  const next = await withDisqusEmbedVersion(bare);
  assert.match(next.searchParams.get("version") || "", /^[0-9a-f]{32}$/);
  const kept = await withDisqusEmbedVersion(new URL("https://disqus.com/embed/comments/?version=97cdf0ae0b81b2ff4e1edb1a65f0b613"));
  assert.equal(kept.searchParams.get("version"), "97cdf0ae0b81b2ff4e1edb1a65f0b613");
});

test("rejects private addresses", () => {
  assert.equal(isPrivateIp("127.0.0.1"), true);
  assert.equal(isPrivateIp("10.0.0.4"), true);
  assert.equal(isPrivateIp("8.8.8.8"), false);
});
