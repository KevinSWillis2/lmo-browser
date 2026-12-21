import { Readable } from "node:stream";
import { isSunoHost, parseHttpUrl } from "./allowlist.js";

const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const SONG_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const CLIP_API = "https://studio-api.prod.suno.com/api/clip/";
const SUNO_MEDIA_HOSTS = new Set(["d2lwuy8qc234o3.cloudfront.net"]);

const resolveCache = new Map();
const RESOLVE_TTL_MS = 1000 * 60 * 20;

let fetchImpl = globalThis.fetch.bind(globalThis);

export function setSunoFetch(fn) {
  fetchImpl = typeof fn === "function" ? fn : globalThis.fetch.bind(globalThis);
}

export function resetSunoFetch() {
  fetchImpl = globalThis.fetch.bind(globalThis);
  resolveCache.clear();
}

export function isSunoSongId(value) {
  return SONG_ID_RE.test(String(value || ""));
}

export function isSunoShortId(value) {
  return SHORT_ID_RE.test(String(value || "")) && !isSunoSongId(value);
}

export function isSunoMediaHost(hostname) {
  const host = String(hostname || "")
    .trim()
    .toLowerCase();
  if (!host) return false;
  if (isSunoHost(host)) return true;
  return SUNO_MEDIA_HOSTS.has(host);
}

export function parseSunoUrl(rawUrl) {
  const url = parseHttpUrl(rawUrl);
  if (!url || !isSunoHost(url.hostname)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "song" && isSunoSongId(parts[1])) {
    return { kind: "song", id: parts[1].toLowerCase(), sourceUrl: url.href };
  }
  if (parts[0] === "embed" && isSunoSongId(parts[1])) {
    return { kind: "embed", id: parts[1].toLowerCase(), sourceUrl: url.href };
  }
  if (parts[0] === "s" && isSunoShortId(parts[1])) {
    return { kind: "short", shortId: parts[1], sourceUrl: url.href };
  }
  return null;
}

export function sunoEmbedUrl(id) {
  return `https://suno.com/embed/${id}`;
}

export function sunoSongUrl(id) {
  return `https://suno.com/song/${id}`;
}

export function sunoStreamPath(id) {
  return `/api/suno-media?id=${encodeURIComponent(id)}`;
}

function cacheGet(key) {
  const hit = resolveCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  return null;
}

function cacheSet(key, value) {
  resolveCache.set(key, { expires: Date.now() + RESOLVE_TTL_MS, value });
  return value;
}

async function sunoFetch(url, options = {}) {
  return fetchImpl(url, {
    redirect: options.redirect || "follow",
    method: options.method || "GET",
    headers: {
      Accept: options.accept || "*/*",
      "User-Agent": UA,
      ...(options.headers || {}),
    },
  });
}

export async function resolveSunoShortLink(rawUrl) {
  const parsed = parseSunoUrl(rawUrl);
  if (!parsed) return null;
  if (parsed.id) return parsed;
  const response = await sunoFetch(parsed.sourceUrl, { redirect: "manual", accept: "text/html" });
  const location = response.headers.get("location") || "";
  const next = parseHttpUrl(location, parsed.sourceUrl);
  const resolved = next ? parseSunoUrl(next.href) : null;
  if (resolved?.id) {
    return { ...resolved, shortId: parsed.shortId, sourceUrl: parsed.sourceUrl };
  }
  if (response.status >= 300 && response.status < 400 && next) {
    const followed = await sunoFetch(next.href, { accept: "text/html" });
    const finalParsed = parseSunoUrl(followed.url || next.href);
    if (finalParsed?.id) {
      return { ...finalParsed, shortId: parsed.shortId, sourceUrl: parsed.sourceUrl };
    }
  }
  const html = response.ok ? await response.text() : "";
  const match = html.match(/\/song\/([0-9a-f-]{36})/i);
  if (match && isSunoSongId(match[1])) {
    return { kind: "song", id: match[1].toLowerCase(), shortId: parsed.shortId, sourceUrl: parsed.sourceUrl };
  }
  return parsed;
}

export function looksLikePlayableAudio(bytes) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes || []);
  if (buf.length < 12) return false;
  if (buf.slice(4, 8).toString("ascii") === "ftyp") return true;
  if (buf.slice(0, 3).toString("ascii") === "ID3") return true;
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true;
  const tag = buf.slice(0, 4).toString("ascii");
  return tag === "OggS" || tag === "RIFF" || tag === "fLaC";
}

async function probePlayableAudio(audioUrl) {
  if (!audioUrl || !isAllowedSunoMediaUrl(audioUrl)) return false;
  try {
    const response = await sunoFetch(audioUrl, { headers: { Range: "bytes=0-31" } });
    if (!response.ok && response.status !== 206) return false;
    const bytes = Buffer.from(await response.arrayBuffer());
    return looksLikePlayableAudio(bytes);
  } catch {
    return false;
  }
}

function pickAudioUrl(clip, id) {
  const media = Array.isArray(clip?.media_urls) ? clip.media_urls : [];
  const progressive = media.find((entry) => entry?.url && /m4a|mp3|aac|opus/i.test(`${entry.content_type || ""} ${entry.url}`));
  if (progressive?.url) return progressive.url;
  if (media[0]?.url) return media[0].url;
  const audio = String(clip?.audio_url || "");
  if (audio && !/\/api\/forbidden\/?$/i.test(audio)) return audio;
  return `https://cdn1.suno.ai/${id}.mp3`;
}

export function isAllowedSunoMediaUrl(rawUrl, songId = "") {
  const url = parseHttpUrl(rawUrl);
  if (!url || url.protocol !== "https:") return false;
  if (!isSunoMediaHost(url.hostname)) return false;
  if (songId && url.pathname.includes(songId)) return true;
  if (isSunoHost(url.hostname)) return true;
  return /\/1\/clip\/[0-9a-f-]{36}\.(m4a|mp3)$/i.test(url.pathname);
}

export async function fetchSunoClip(id) {
  if (!isSunoSongId(id)) {
    const error = new Error("Invalid Suno song id");
    error.status = 400;
    throw error;
  }
  const response = await sunoFetch(`${CLIP_API}${id}`, { accept: "application/json" });
  if (!response.ok) {
    const error = new Error(`Suno clip HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export async function resolveSunoSong(rawUrl) {
  const cached = cacheGet(rawUrl);
  if (cached) return cached;

  const parsed = parseSunoUrl(rawUrl);
  if (!parsed) {
    return { ok: false, error: "Unsupported Suno URL", sourceUrl: rawUrl };
  }

  let target = parsed;
  try {
    if (parsed.kind === "short") {
      target = (await resolveSunoShortLink(parsed.sourceUrl)) || parsed;
    }
  } catch (error) {
    return cacheSet(rawUrl, {
      ok: true,
      provider: "suno",
      sourceUrl: parsed.sourceUrl,
      embedUrl: null,
      fallback: true,
      error: error.message || "Could not resolve Suno short link",
    });
  }

  if (!target?.id) {
    return cacheSet(rawUrl, {
      ok: true,
      provider: "suno",
      sourceUrl: parsed.sourceUrl,
      shortId: parsed.shortId || "",
      embedUrl: null,
      fallback: true,
      error: "Could not resolve Suno song id",
    });
  }

  const embedUrl = sunoEmbedUrl(target.id);
  const base = {
    ok: true,
    provider: "suno",
    id: target.id,
    shortId: target.shortId || parsed.shortId || "",
    sourceUrl: parsed.sourceUrl,
    songUrl: sunoSongUrl(target.id),
    embedUrl,
    streamUrl: sunoStreamPath(target.id),
    direct: true,
  };

  try {
    const clip = await fetchSunoClip(target.id);
    const audioUrl = pickAudioUrl(clip, target.id);
    const playable = await probePlayableAudio(audioUrl);
    const value = {
      ...base,
      title: clip.title || "Suno song",
      artist: clip.display_name || clip.handle || "Suno",
      imageUrl: clip.image_url || clip.image_large_url || "",
      audioUrl,
      mime: /\.mp3(\?|#|$)/i.test(audioUrl) ? "audio/mpeg" : "audio/mp4",
      playable,
      direct: playable,
      fallback: !playable,
    };
    return cacheSet(rawUrl, value);
  } catch (error) {
    return cacheSet(rawUrl, {
      ...base,
      title: "Suno song",
      artist: "Suno",
      fallback: true,
      direct: false,
      error: error.message || "Suno metadata lookup failed",
    });
  }
}

async function openSunoMedia(audioUrl, { range, method = "GET" } = {}) {
  let current = audioUrl;
  for (let hop = 0; hop < 6; hop += 1) {
    const parsed = parseHttpUrl(current);
    if (!parsed || !isAllowedSunoMediaUrl(parsed.href)) {
      const error = new Error("Suno media redirect left allowlisted hosts");
      error.status = 502;
      throw error;
    }
    const headers = { "User-Agent": UA, Accept: "*/*" };
    if (range) headers.Range = range;
    const response = await sunoFetch(current, { method, headers, redirect: "manual" });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) break;
      current = new URL(location, current).href;
      continue;
    }
    return { response, finalUrl: current };
  }
  const error = new Error("Too many Suno media redirects");
  error.status = 502;
  throw error;
}

function mediaContentType(audioUrl, upstreamType) {
  const type = String(upstreamType || "").toLowerCase();
  if (type.startsWith("audio/")) return type;
  if (/\.mp3(\?|#|$)/i.test(audioUrl)) return "audio/mpeg";
  if (/\.m4a(\?|#|$)/i.test(audioUrl) || /m4a|mp4|opus/i.test(type)) return "audio/mp4";
  return "audio/mp4";
}

export async function streamSunoMedia(req, res, songId) {
  if (!isSunoSongId(songId)) {
    res.status(400).json({ ok: false, error: "Invalid Suno song id" });
    return;
  }
  const resolved = await resolveSunoSong(sunoSongUrl(songId));
  if (!resolved?.audioUrl || !isAllowedSunoMediaUrl(resolved.audioUrl, songId)) {
    res.status(404).json({
      ok: false,
      error: resolved?.error || "Suno audio is not streamable",
      embedUrl: sunoEmbedUrl(songId),
    });
    return;
  }

  const range = req.headers.range || "";
  const method = req.method === "HEAD" ? "GET" : "GET";
  const { response } = await openSunoMedia(resolved.audioUrl, { range, method });
  if (!response.ok && response.status !== 206) {
    res.status(response.status === 403 ? 502 : response.status).json({
      ok: false,
      error: `Suno media HTTP ${response.status}`,
      embedUrl: sunoEmbedUrl(songId),
    });
    return;
  }

  res.status(req.method === "HEAD" ? 200 : response.status);
  res.setHeader("Content-Type", mediaContentType(resolved.audioUrl, response.headers.get("content-type")));
  res.setHeader("Accept-Ranges", response.headers.get("accept-ranges") || "bytes");
  res.setHeader("Cache-Control", "private, max-age=60");
  res.setHeader("X-Content-Type-Options", "nosniff");
  for (const header of ["content-length", "content-range", "etag", "last-modified"]) {
    const value = response.headers.get(header);
    if (value) res.setHeader(header, value);
  }

  if (req.method === "HEAD" || !response.body) {
    res.end();
    return;
  }
  Readable.fromWeb(response.body).pipe(res);
}
