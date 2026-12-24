const LMO_HOSTS = new Set(["lastmovieoutpost.com", "www.lastmovieoutpost.com"]);

const SOCIAL_BROWSE_SUFFIXES = [
  "rumble.com",
  "x.com",
  "twitter.com",
  "instagram.com",
  "facebook.com",
  "fb.com",
];

const SOCIAL_BROWSE_HOSTS = new Set([
  "t.co",
  "www.t.co",
  "fb.watch",
  "www.fb.watch",
  "fb.me",
  "www.fb.me",
  "instagr.am",
  "www.instagr.am",
]);

const SOCIAL_ASSET_SUFFIXES = [
  "rumble.com",
  "x.com",
  "twitter.com",
  "twimg.com",
  "instagram.com",
  "cdninstagram.com",
  "facebook.com",
  "fb.com",
  "fbcdn.net",
  "facebook.net",
  "fbsbx.com",
];

const IMAGE_CDN_SUFFIXES = [
  "imgur.com",
  "tenor.com",
  "giphy.com",
  "gph.is",
  "redd.it",
  "redditmedia.com",
  "wp.com",
  "pinimg.com",
];

const SUNO_HOST_SUFFIXES = ["suno.com", "suno.ai"];
const SUNO_MEDIA_HOSTS = new Set(["d2lwuy8qc234o3.cloudfront.net"]);

const ASSET_HOST_SUFFIXES = [
  ".disquscdn.com",
  ".disqus.com",
  ".gravatar.com",
  ".wp.com",
  ".w.org",
  ".googleapis.com",
  ".gstatic.com",
  ".google.com",
  ".googletagmanager.com",
  ".google-analytics.com",
  ".suno.com",
  ".suno.ai",
  ...SOCIAL_ASSET_SUFFIXES.map((suffix) => `.${suffix}`),
  ...IMAGE_CDN_SUFFIXES.map((suffix) => `.${suffix}`),
];

const ASSET_HOSTS = new Set([
  "disquscdn.com",
  "disqus.com",
  "disq.us",
  "www.disq.us",
  "gravatar.com",
  "secure.gravatar.com",
  "www.gravatar.com",
  "s.w.org",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "www.googletagmanager.com",
  "www.google-analytics.com",
  "suno.com",
  "www.suno.com",
  "suno.ai",
  "www.suno.ai",
  "cdn1.suno.ai",
  "cdn2.suno.ai",
  "d2lwuy8qc234o3.cloudfront.net",
  ...SOCIAL_BROWSE_HOSTS,
  ...SOCIAL_BROWSE_SUFFIXES,
  ...SOCIAL_ASSET_SUFFIXES,
  ...IMAGE_CDN_SUFFIXES,
]);

export function normalizeHost(hostname) {
  return String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
}

export function isLmoHost(hostname) {
  const host = normalizeHost(hostname);
  return LMO_HOSTS.has(host) || host.endsWith(".lastmovieoutpost.com");
}

export function isDisqusHost(hostname) {
  const host = normalizeHost(hostname);
  return (
    host === "disqus.com" ||
    host.endsWith(".disqus.com") ||
    host === "disq.us" ||
    host.endsWith(".disq.us")
  );
}

export function isDisqusCdnHost(hostname) {
  const host = normalizeHost(hostname);
  return host === "disquscdn.com" || host.endsWith(".disquscdn.com");
}

export function isSunoHost(hostname) {
  const host = normalizeHost(hostname);
  if (!host) return false;
  if (SUNO_MEDIA_HOSTS.has(host)) return true;
  return SUNO_HOST_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
}

function hostMatchesSuffix(hostname, suffix) {
  const host = normalizeHost(hostname);
  const needle = String(suffix || "")
    .trim()
    .toLowerCase()
    .replace(/^\./, "");
  return Boolean(needle) && (host === needle || host.endsWith(`.${needle}`));
}

export function isSocialBrowseHost(hostname) {
  const host = normalizeHost(hostname);
  if (!host) return false;
  if (SOCIAL_BROWSE_HOSTS.has(host)) return true;
  return SOCIAL_BROWSE_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
}

export function isSocialAssetHost(hostname) {
  const host = normalizeHost(hostname);
  if (!host) return false;
  if (isSocialBrowseHost(host)) return true;
  return SOCIAL_ASSET_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
}

export function isBrowsableHost(hostname) {
  return isLmoHost(hostname) || isDisqusHost(hostname) || isSocialBrowseHost(hostname);
}

export function isAllowedAssetHost(hostname) {
  const host = normalizeHost(hostname);
  if (isBrowsableHost(host) || isDisqusCdnHost(host) || isSunoHost(host)) return true;
  if (ASSET_HOSTS.has(host)) return true;
  return ASSET_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function isAllowedProxyHost(hostname) {
  return isAllowedAssetHost(hostname);
}

export function parseHttpUrl(value, base) {
  try {
    const url = new URL(value, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

export function classifyNavigation(rawUrl, base = "https://lastmovieoutpost.com/") {
  const url = parseHttpUrl(rawUrl, base);
  if (!url) {
    return { kind: "invalid", url: String(rawUrl || "") };
  }
  if (isBrowsableHost(url.hostname)) {
    return { kind: "browse", url: url.href, host: url.hostname };
  }
  const media = classifyMedia(url.href);
  if (media) {
    return { kind: "media", url: url.href, media };
  }
  return { kind: "blocked", url: url.href, host: url.hostname };
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?|#|$)/i;
const VIDEO_EXT = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?|#|$)/i;
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|oga)(\?|#|$)/i;

export function extractDriveFileIdFromUrl(rawUrl) {
  const url = parseHttpUrl(rawUrl);
  if (!url) return null;
  const host = normalizeHost(url.hostname);
  if (!(host === "drive.google.com" || host === "docs.google.com" || host.endsWith(".google.com"))) {
    return null;
  }
  const pathMatch = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
  if (pathMatch) return pathMatch[1];
  const id = url.searchParams.get("id");
  if (id && /^[A-Za-z0-9_-]{10,128}$/.test(id) && /\/(uc|open|file)/.test(url.pathname + url.search)) {
    return id;
  }
  if (id && /^[A-Za-z0-9_-]{10,128}$/.test(id) && (url.pathname === "/open" || url.pathname === "/uc")) {
    return id;
  }
  return null;
}

export function classifyMedia(rawUrl) {
  const url = parseHttpUrl(rawUrl);
  if (!url) return null;
  const host = normalizeHost(url.hostname);
  const href = url.href;
  const path = url.pathname;

  const driveId = extractDriveFileIdFromUrl(href);
  if (driveId) {
    const hint = /#sh1tp0st3r-audio\b/i.test(href)
      ? "audio"
      : /#sh1tp0st3r-video\b/i.test(href)
        ? "video"
        : /#sh1tp0st3r-gif\b/i.test(href)
          ? "gif"
          : /#sh1tp0st3r-image\b/i.test(href)
            ? "image"
            : "unknown";
    const provider =
      hint === "audio"
        ? "drive-audio"
        : hint === "video"
          ? "drive-video"
          : hint === "gif"
            ? "drive-gif"
            : hint === "image"
              ? "drive-image"
              : "drive";
    return {
      provider,
      id: driveId,
      sourceUrl: href,
      needsDriveInspect: true,
      previewUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      streamUrl: `/api/drive-media?id=${encodeURIComponent(driveId)}`,
    };
  }

  if (host === "bitchute.com" || host.endsWith(".bitchute.com")) {
    const match =
      path.match(/\/video\/([A-Za-z0-9_-]+)/) ||
      path.match(/\/embed\/([A-Za-z0-9_-]+)/) ||
      path.match(/\/torrent\/([A-Za-z0-9_-]+)/);
    if (match) {
      return {
        provider: "bitchute",
        id: match[1],
        embedUrl: `https://www.bitchute.com/embed/${match[1]}/`,
        sourceUrl: href,
      };
    }
  }

  if (host === "rumble.com" || host.endsWith(".rumble.com")) {
    if (/\/embed\//.test(path) || /\/v[a-z0-9]+/i.test(path) || path.endsWith(".html")) {
      return {
        provider: "rumble",
        embedUrl: null,
        sourceUrl: href,
        needsOembed: true,
      };
    }
  }

  if (
    host === "facebook.com" ||
    host.endsWith(".facebook.com") ||
    host === "fb.watch" ||
    host === "fb.com" ||
    host.endsWith(".fb.com")
  ) {
    const isVideo =
      /\/videos?\//.test(path) ||
      /\/reel\//.test(path) ||
      /\/watch\/?/.test(path) ||
      url.searchParams.has("v") ||
      host === "fb.watch";
    const plugin = isVideo
      ? "https://www.facebook.com/plugins/video.php"
      : "https://www.facebook.com/plugins/post.php";
    const embed = new URL(plugin);
    embed.searchParams.set("href", href);
    embed.searchParams.set("show_text", isVideo ? "false" : "true");
    embed.searchParams.set("width", "560");
    return {
      provider: "facebook",
      embedUrl: embed.href,
      sourceUrl: href,
      facebookKind: isVideo ? "video" : "post",
    };
  }

  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    const match = path.match(/\/(p|reel|tv)\/([A-Za-z0-9_-]+)/);
    if (match) {
      const kind = match[1] === "p" ? "p" : match[1];
      return {
        provider: "instagram",
        id: match[2],
        embedUrl: `https://www.instagram.com/${kind}/${match[2]}/embed/`,
        sourceUrl: href,
      };
    }
  }

  if (
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtu.be" ||
    host === "www.youtu.be" ||
    host === "youtube-nocookie.com" ||
    host.endsWith(".youtube-nocookie.com")
  ) {
    let id = null;
    if (host.includes("youtu.be")) {
      id = path.split("/").filter(Boolean)[0] || null;
    } else if (path.startsWith("/shorts/")) {
      id = path.split("/")[2] || null;
    } else if (path.startsWith("/embed/")) {
      id = path.split("/")[2] || null;
    } else {
      id = url.searchParams.get("v");
    }
    if (id) {
      return {
        provider: "youtube",
        id,
        embedUrl: `https://www.youtube.com/embed/${id}`,
        sourceUrl: href,
      };
    }
  }

  if (
    host === "x.com" ||
    host.endsWith(".x.com") ||
    host === "twitter.com" ||
    host.endsWith(".twitter.com") ||
    host === "t.co" ||
    host === "www.t.co"
  ) {
    const status = path.match(/\/(?:status(?:es)?|i\/status)\/(\d+)/i);
    if (status) {
      return {
        provider: "twitter",
        id: status[1],
        embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${status[1]}`,
        sourceUrl: href,
      };
    }
  }

  if (host === "imgur.com" || host.endsWith(".imgur.com")) {
    const imgur = path.match(/^\/(?:gallery\/|a\/)?([A-Za-z0-9]{5,10})(?:\.[A-Za-z]+)?$/);
    if (imgur && !IMAGE_EXT.test(path)) {
      return {
        provider: "image",
        embedUrl: `https://i.imgur.com/${imgur[1]}.jpg`,
        sourceUrl: href,
        direct: true,
      };
    }
  }

  if (isSunoHost(host)) {
    const song = path.match(/\/(?:song|embed)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    const short = path.match(/\/s\/([A-Za-z0-9_-]{6,64})/);
    if (song || short) {
      const id = song ? song[1].toLowerCase() : "";
      return {
        provider: "suno",
        id,
        shortId: short ? short[1] : "",
        sourceUrl: href,
        embedUrl: id ? `https://suno.com/embed/${id}` : null,
        needsSunoResolve: true,
      };
    }
  }

  if (VIDEO_EXT.test(path) || VIDEO_EXT.test(href)) {
    return { provider: "video", embedUrl: href, sourceUrl: href, direct: true };
  }
  if (AUDIO_EXT.test(path) || AUDIO_EXT.test(href)) {
    return { provider: "audio", embedUrl: href, sourceUrl: href, direct: true };
  }
  if (IMAGE_EXT.test(path) || IMAGE_EXT.test(href) || /\.gif(\?|#|$)/i.test(href)) {
    return {
      provider: path.toLowerCase().includes(".gif") || href.toLowerCase().includes(".gif") ? "gif" : "image",
      embedUrl: href,
      sourceUrl: href,
      direct: true,
    };
  }

  return null;
}

export function isPrivateIp(ip) {
  if (!ip) return true;
  const value = ip.toLowerCase();
  if (value === "127.0.0.1" || value === "::1" || value === "0.0.0.0") return true;
  if (value.startsWith("10.")) return true;
  if (value.startsWith("192.168.")) return true;
  if (value.startsWith("169.254.")) return true;
  if (value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe80")) return true;
  const match = value.match(/^172\.(\d+)\./);
  if (match) {
    const second = Number(match[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}
