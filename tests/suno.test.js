import test from "node:test";
import assert from "node:assert/strict";
import { resolveEmbed } from "../lib/embeds.js";
import {
  parseSunoUrl,
  resetSunoFetch,
  resolveSunoSong,
  setSunoFetch,
} from "../lib/suno.js";
import { looksLikeSunoUrl, renderSunoPlayerHtml } from "../public/js/suno-player.js";
import { readFile } from "node:fs/promises";

const SONG_ID = "5c43d35b-0175-4349-aced-ddf8b67e3f26";

test("parses Suno song, embed, and short links", () => {
  assert.equal(parseSunoUrl(`https://suno.com/song/${SONG_ID}`).id, SONG_ID);
  assert.equal(parseSunoUrl(`https://suno.ai/song/${SONG_ID}`).id, SONG_ID);
  assert.equal(parseSunoUrl(`https://www.suno.com/embed/${SONG_ID}`).kind, "embed");
  assert.equal(parseSunoUrl("https://suno.com/s/KOsjD3sC38V5UA23").shortId, "KOsjD3sC38V5UA23");
  assert.equal(looksLikeSunoUrl(`https://suno.com/song/${SONG_ID}`), true);
  assert.equal(looksLikeSunoUrl("https://suno.com/s/KOsjD3sC38V5UA23"), true);
});

test("resolves Suno short links and clip metadata through the server helper", async () => {
  setSunoFetch(async (url) => {
    const href = String(url);
    if (href.includes("/s/KOsjD3sC38V5UA23")) {
      return {
        ok: false,
        status: 307,
        url: href,
        headers: { get: (name) => (name.toLowerCase() === "location" ? `/song/${SONG_ID}?sh=KOsjD3sC38V5UA23` : null) },
        text: async () => "",
      };
    }
    if (href.includes(`/1/clip/${SONG_ID}.m4a`)) {
      return {
        ok: true,
        status: 206,
        arrayBuffer: async () => Uint8Array.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]).buffer,
      };
    }
    if (href.includes(`/api/clip/${SONG_ID}`)) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: SONG_ID,
          title: "Lord of Darkness",
          display_name: "Entity Unknown",
          image_url: `https://cdn2.suno.ai/${SONG_ID}.jpeg`,
          audio_url: "https://studio-api.prod.suno.com/api/forbidden",
          media_urls: [
            {
              url: `https://d2lwuy8qc234o3.cloudfront.net/1/clip/${SONG_ID}.m4a`,
              content_type: "m4a-opus",
            },
          ],
        }),
      };
    }
    throw new Error(`unexpected fetch ${href}`);
  });

  try {
    const resolved = await resolveSunoSong("https://suno.com/s/KOsjD3sC38V5UA23");
    assert.equal(resolved.ok, true);
    assert.equal(resolved.provider, "suno");
    assert.equal(resolved.id, SONG_ID);
    assert.equal(resolved.title, "Lord of Darkness");
    assert.equal(resolved.artist, "Entity Unknown");
    assert.equal(resolved.streamUrl, `/api/suno-media?id=${SONG_ID}`);
    assert.equal(resolved.embedUrl, `https://suno.com/embed/${SONG_ID}`);
    assert.match(resolved.audioUrl, /\.m4a$/);

    const embed = await resolveEmbed(`https://suno.com/song/${SONG_ID}`);
    assert.equal(embed.ok, true);
    assert.equal(embed.provider, "suno");
    assert.equal(embed.title, "Lord of Darkness");
  } finally {
    resetSunoFetch();
  }
});

test("renders a mobile-friendly inline Suno player card", () => {
  const html = renderSunoPlayerHtml(
    {
      id: SONG_ID,
      title: "Lord of Darkness",
      artist: "Entity Unknown",
      imageUrl: `https://cdn2.suno.ai/${SONG_ID}.jpeg`,
      streamUrl: `/api/suno-media?id=${SONG_ID}`,
      embedUrl: `https://suno.com/embed/${SONG_ID}`,
      songUrl: `https://suno.com/song/${SONG_ID}`,
      playable: true,
    },
    `https://suno.com/song/${SONG_ID}`
  );
  assert.match(html, /s1p-suno-player/);
  assert.match(html, /Lord of Darkness/);
  assert.match(html, /<audio[^>]+playsinline/);
  assert.match(html, /\/api\/suno-media\?id=/);
  assert.match(html, /Open on Suno if playback fails/);
  const fallback = renderSunoPlayerHtml(
    {
      id: SONG_ID,
      title: "Lord of Darkness",
      artist: "Entity Unknown",
      embedUrl: `https://suno.com/embed/${SONG_ID}`,
      playable: false,
      fallback: true,
    },
    `https://suno.com/song/${SONG_ID}`
  );
  assert.match(fallback, /s1p-suno-embed/);
  assert.match(fallback, /suno\.com\/embed\//);
  assert.doesNotMatch(fallback, /<audio/);
});

test("inject detects Suno comment links and mounts the inline player", async () => {
  const inject = await readFile(new URL("../public/inject/sh1tp0st3r-inject.js", import.meta.url), "utf8");
  assert.match(inject, /suno\\.com/);
  assert.match(inject, /suno\\.ai/);
  assert.match(inject, /info\.provider === "suno"/);
  assert.match(inject, /mountSunoPlayer/);
  assert.match(inject, /\/js\/suno-player\.js/);
  assert.match(inject, /isSunoEmbedUrl/);
  assert.match(inject, /isSunoPage/);
});
