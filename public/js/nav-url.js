export function parseMaybeUrl(rawUrl, base = "https://lastmovieoutpost.com/") {
  try {
    return new URL(String(rawUrl || ""), base);
  } catch {
    return null;
  }
}

export function splitUrlHash(rawUrl, base = "https://lastmovieoutpost.com/") {
  const url = parseMaybeUrl(rawUrl, base);
  if (!url) return { href: String(rawUrl || ""), hash: "", withoutHash: String(rawUrl || "") };
  const hash = url.hash || "";
  url.hash = "";
  return { href: `${url.href}${hash}`, hash, withoutHash: url.href };
}

export function commentIdFromHash(hashOrUrl) {
  const raw = String(hashOrUrl || "");
  const hash = raw.includes("#") ? raw.slice(raw.indexOf("#")) : raw.startsWith("comment-") ? `#${raw}` : raw;
  const match = hash.match(/#comment-(\d+)/i);
  return match ? match[1] : "";
}

export function isCommentDeepLink(rawUrl) {
  return Boolean(commentIdFromHash(rawUrl));
}

export function unwrapProxyHref(href, base = "https://lastmovieoutpost.com/") {
  const url = parseMaybeUrl(href, base);
  if (!url) return String(href || "");
  if (url.pathname === "/proxy" && url.searchParams.get("url")) {
    const inner = url.searchParams.get("url");
    if (url.hash && !String(inner).includes("#")) return `${inner}${url.hash}`;
    return inner;
  }
  return url.href;
}

export function proxyUrlPreservingHash(absoluteUrl) {
  const split = splitUrlHash(absoluteUrl);
  return `/proxy?url=${encodeURIComponent(split.withoutHash)}${split.hash || ""}`;
}

export function readerUrlPreservingHash(absoluteUrl) {
  const split = splitUrlHash(absoluteUrl);
  return `/api/reader?url=${encodeURIComponent(split.withoutHash)}${split.hash || ""}`;
}

export function restoreLogicalLocation({ logicalUrl, currentHash = "" } = {}) {
  const split = splitUrlHash(logicalUrl);
  let pathname = "/";
  let search = "";
  try {
    const logical = new URL(split.withoutHash);
    pathname = logical.pathname || "/";
    search = logical.search || "";
  } catch {
    pathname = "/";
  }
  const hash = split.hash || currentHash || "";
  return `${pathname}${search}${hash}`;
}

export function twitterIntentToHttps(rawUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (lower.startsWith("twitter:") || lower.startsWith("x:")) {
    try {
      const parsed = new URL(raw.replace(/^(twitter|x):/i, "https://x.com/"));
      const id = parsed.searchParams.get("id") || parsed.pathname.split("/").filter(Boolean).pop();
      if (/status/i.test(raw) && id && /^\d+$/.test(id)) return `https://x.com/i/status/${id}`;
      const user = parsed.searchParams.get("screen_name") || parsed.searchParams.get("user");
      if (user) return `https://x.com/${user}`;
    } catch {
      /* fall through */
    }
    return "https://x.com/";
  }
  if (lower.startsWith("intent:")) {
    const fallback = raw.match(/S\.browser_fallback_url=([^;]+)/i);
    if (fallback) {
      try {
        return decodeURIComponent(fallback[1]);
      } catch {
        return fallback[1];
      }
    }
    const https = raw.match(/https?:\/\/[^\s;]+/i);
    if (https) return https[0];
  }
  return "";
}

export function isTwitterAppTrap(rawUrl) {
  const raw = String(rawUrl || "").trim().toLowerCase();
  return raw.startsWith("twitter:") || raw.startsWith("x:") || raw.startsWith("intent:");
}

export function isTwitterHost(hostname) {
  const host = String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
  return (
    host === "t.co" ||
    host === "www.t.co" ||
    host === "x.com" ||
    host.endsWith(".x.com") ||
    host === "twitter.com" ||
    host.endsWith(".twitter.com") ||
    host === "twimg.com" ||
    host.endsWith(".twimg.com")
  );
}

export function isTwitterStatusUrl(rawUrl) {
  try {
    const url = new URL(String(rawUrl || ""));
    if (!isTwitterHost(url.hostname)) return false;
    return /\/status(?:es)?\/\d+/i.test(url.pathname) || /\/i\/status\/\d+/i.test(url.pathname);
  } catch {
    return false;
  }
}

export function twitterStatusId(rawUrl) {
  try {
    const url = new URL(String(rawUrl || ""));
    const match = url.pathname.match(/\/(?:status(?:es)?|i\/status)\/(\d+)/i);
    return match ? match[1] : "";
  } catch {
    return "";
  }
}

export function shouldOpenOffArticleTab({ currentUrl = "", targetUrl = "" } = {}) {
  try {
    const current = new URL(String(currentUrl || ""), "https://lastmovieoutpost.com/");
    const target = new URL(String(targetUrl || ""), current.href);
    const currentHost = current.hostname.toLowerCase();
    const targetHost = target.hostname.toLowerCase();
    const onArticle =
      currentHost === "lastmovieoutpost.com" ||
      currentHost.endsWith(".lastmovieoutpost.com") ||
      currentHost === "disqus.com" ||
      currentHost.endsWith(".disqus.com");
    if (!onArticle) return false;
    return isTwitterHost(targetHost);
  } catch {
    return false;
  }
}
