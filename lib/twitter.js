import { parseHttpUrl } from "./allowlist.js";

const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const tweetCache = new Map();
const TWEET_TTL_MS = 1000 * 60 * 20;

let fetchImpl = globalThis.fetch.bind(globalThis);

export function setTwitterFetch(fn) {
  fetchImpl = typeof fn === "function" ? fn : globalThis.fetch.bind(globalThis);
}

export function resetTwitterFetch() {
  fetchImpl = globalThis.fetch.bind(globalThis);
  tweetCache.clear();
}

export function tweetStatusId(rawUrl) {
  const url = parseHttpUrl(rawUrl);
  if (!url) return "";
  const match = url.pathname.match(/\/(?:status(?:es)?|i\/status)\/(\d+)/i);
  return match ? match[1] : "";
}

export function canonicalTweetUrl(rawUrl) {
  const id = tweetStatusId(rawUrl);
  if (!id) return "";
  const url = parseHttpUrl(rawUrl);
  const user = url?.pathname.split("/").filter(Boolean)[0];
  if (user && !/^i$/i.test(user) && !/^status(es)?$/i.test(user)) {
    return `https://x.com/${user}/status/${id}`;
  }
  return `https://x.com/i/status/${id}`;
}

function cacheGet(key) {
  const hit = tweetCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  return null;
}

function cacheSet(key, value) {
  tweetCache.set(key, { expires: Date.now() + TWEET_TTL_MS, value });
  return value;
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&mdash;/g, "—");
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function parseOembedHtml(html) {
  const source = String(html || "");
  const paragraph = source.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
  const text = stripTags(paragraph ? paragraph[1] : source);
  const pic = source.match(/https?:\/\/pic\.twitter\.com\/[A-Za-z0-9]+/i);
  const photo = source.match(/https?:\/\/pbs\.twimg\.com\/media\/[A-Za-z0-9_?=&%-]+/i);
  return {
    text,
    thumbnail: photo ? photo[0] : "",
    picLink: pic ? pic[0] : "",
  };
}

async function twitterFetch(url, options = {}) {
  return fetchImpl(url, {
    redirect: options.redirect || "follow",
    headers: {
      Accept: options.accept || "application/json,text/html;q=0.9,*/*;q=0.8",
      "User-Agent": UA,
      ...(options.headers || {}),
    },
  });
}

async function fetchOembed(tweetUrl) {
  const endpoints = [
    `https://publish.twitter.com/oembed?omit_script=true&url=${encodeURIComponent(tweetUrl)}`,
    `https://publish.x.com/oembed?omit_script=true&url=${encodeURIComponent(tweetUrl)}`,
  ];
  let lastError = "";
  for (const endpoint of endpoints) {
    try {
      const response = await twitterFetch(endpoint);
      if (!response.ok) {
        lastError = `oEmbed HTTP ${response.status}`;
        continue;
      }
      return await response.json();
    } catch (error) {
      lastError = error.message || "oEmbed fetch failed";
    }
  }
  throw new Error(lastError || "oEmbed unavailable");
}

function syndicationToken(id) {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

async function fetchSyndication(id) {
  const token = syndicationToken(id);
  const urls = [
    `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(id)}&lang=en&token=${encodeURIComponent(token)}`,
    `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`,
  ];
  for (const endpoint of urls) {
    try {
      const response = await twitterFetch(endpoint, {
        headers: { Referer: "https://platform.twitter.com/" },
      });
      if (!response.ok) continue;
      const data = await response.json();
      if (data && (data.text || data.user || data.mediaDetails)) return data;
    } catch {
      /* try the next endpoint */
    }
  }
  return null;
}

function thumbnailFromSyndication(data) {
  const media = data?.mediaDetails || data?.photos || [];
  if (!Array.isArray(media) || !media.length) return "";
  const first = media[0] || {};
  return first.media_url_https || first.url || first.media_url || "";
}

export async function resolveTwitterCard(rawUrl) {
  const sourceUrl = canonicalTweetUrl(rawUrl) || String(rawUrl || "");
  const id = tweetStatusId(sourceUrl);
  if (!id) {
    return { ok: false, provider: "twitter", error: "Not a tweet URL", sourceUrl: rawUrl };
  }
  const cached = cacheGet(id);
  if (cached) return cached;

  const card = {
    ok: true,
    provider: "twitter",
    id,
    sourceUrl,
    tweetUrl: sourceUrl,
    embedUrl: null,
    card: true,
    fallback: false,
    title: "Post on X",
    author: "",
    authorUrl: "",
    text: "",
    thumbnail: "",
  };

  try {
    const oembed = await fetchOembed(sourceUrl);
    const parsed = parseOembedHtml(oembed.html || "");
    card.author = oembed.author_name || "";
    card.authorUrl = oembed.author_url || "";
    card.text = parsed.text || oembed.title || "";
    card.thumbnail = parsed.thumbnail || "";
    card.title = oembed.author_name ? `${oembed.author_name} on X` : "Post on X";
  } catch (error) {
    card.error = error.message || "Twitter oEmbed failed";
  }

  try {
    const syndicated = await fetchSyndication(id);
    if (syndicated) {
      card.text = syndicated.text || card.text;
      card.author = syndicated.user?.name || card.author;
      card.authorUrl = syndicated.user?.screen_name
        ? `https://x.com/${syndicated.user.screen_name}`
        : card.authorUrl;
      card.thumbnail = thumbnailFromSyndication(syndicated) || card.thumbnail;
      card.title = card.author ? `${card.author} on X` : card.title;
    }
  } catch {
    /* syndication is optional */
  }

  if (!card.text && !card.author) {
    card.fallback = true;
    card.text = "Open this post on X";
  }

  return cacheSet(id, card);
}
