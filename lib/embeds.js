import { classifyMedia, parseHttpUrl } from "./allowlist.js";
import { inspectDriveFile } from "./drive.js";
import { resolveSunoSong } from "./suno.js";
import { resolveTwitterCard } from "./twitter.js";

const rumbleCache = new Map();
const RUMBLE_TTL_MS = 1000 * 60 * 30;

export async function resolveEmbed(rawUrl) {
  const media = classifyMedia(rawUrl);
  if (!media) {
    return { ok: false, error: "Unsupported media URL", sourceUrl: rawUrl };
  }

  if (media.provider === "rumble") {
    const resolved = await resolveRumble(media.sourceUrl);
    return { ok: true, ...media, ...resolved };
  }

  if (media.provider === "suno" || media.needsSunoResolve) {
    const resolved = await resolveSunoSong(media.sourceUrl);
    return { ...media, ...resolved, provider: "suno" };
  }

  if (media.provider === "twitter") {
    const card = await resolveTwitterCard(media.sourceUrl);
    return { ...media, ...card, provider: "twitter", embedUrl: null, card: true };
  }

  if (media.needsDriveInspect && media.id) {
    try {
      const inspected = await inspectDriveFile(media.id, media.sourceUrl);
      if (!inspected.ok) {
        return {
          ok: true,
          ...media,
          provider: "drive",
          title: "Google Drive file",
          embedUrl: media.previewUrl,
          fallback: true,
          error: inspected.error,
        };
      }
      const provider =
        inspected.kind === "audio"
          ? "drive-audio"
          : inspected.kind === "video"
            ? "drive-video"
            : inspected.kind === "gif"
              ? "drive-gif"
              : inspected.kind === "image"
                ? "drive-image"
                : "drive";
      const playable = ["audio", "video", "gif", "image"].includes(inspected.kind);
      return {
        ok: true,
        ...media,
        ...inspected,
        provider,
        title: inspected.filename || "Google Drive media",
        embedUrl: playable ? inspected.streamUrl : inspected.previewUrl,
        direct: playable,
        fallback: !playable,
      };
    } catch (error) {
      return {
        ok: true,
        ...media,
        provider: "drive",
        title: "Google Drive file",
        embedUrl: media.previewUrl,
        fallback: true,
        error: error.message,
      };
    }
  }

  return {
    ok: true,
    ...media,
    title: media.provider,
    fallback: false,
  };
}

async function resolveRumble(sourceUrl) {
  const cached = rumbleCache.get(sourceUrl);
  if (cached && cached.expires > Date.now()) return cached.value;

  const endpoint = new URL("https://rumble.com/api/Media/oembed.json");
  endpoint.searchParams.set("url", sourceUrl);

  const response = await fetch(endpoint, {
    headers: {
      Accept: "application/json",
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    },
  });

  if (!response.ok) {
    const value = {
      embedUrl: null,
      title: "Rumble video",
      fallback: true,
      error: `Rumble oEmbed HTTP ${response.status}`,
    };
    rumbleCache.set(sourceUrl, { expires: Date.now() + 60_000, value });
    return value;
  }

  const data = await response.json();
  const html = String(data.html || "");
  const match = html.match(/src="([^"]+)"/i);
  const embedUrl = match ? match[1] : null;
  const value = {
    embedUrl,
    title: data.title || "Rumble video",
    thumbnail: data.thumbnail_url || null,
    author: data.author_name || null,
    fallback: !embedUrl,
    width: data.width || 16,
    height: data.height || 9,
  };
  rumbleCache.set(sourceUrl, { expires: Date.now() + RUMBLE_TTL_MS, value });
  return value;
}

export function facebookFallbackNeeded() {
  return true;
}

export function safeMediaUrl(rawUrl) {
  const url = parseHttpUrl(rawUrl);
  return url ? url.href : null;
}
