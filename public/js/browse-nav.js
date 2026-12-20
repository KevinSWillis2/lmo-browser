export function unwrapProxyHref(href, base = "https://lastmovieoutpost.com/") {
  try {
    const url = new URL(String(href || ""), base);
    if (url.pathname === "/proxy" && url.searchParams.get("url")) {
      return url.searchParams.get("url");
    }
    return url.href;
  } catch {
    return String(href || "");
  }
}

export function isLmoArticleUrl(rawUrl) {
  try {
    const url = new URL(unwrapProxyHref(rawUrl));
    const host = url.hostname.toLowerCase();
    if (!(host === "lastmovieoutpost.com" || host.endsWith(".lastmovieoutpost.com"))) return false;
    if (url.pathname === "/" || url.pathname === "") return false;
    return true;
  } catch {
    return false;
  }
}

export function resolveEmbeddedNavigation(href, pageUrl = "https://lastmovieoutpost.com/") {
  const raw = unwrapProxyHref(href, pageUrl);
  if (!raw || raw.startsWith("#") || raw.toLowerCase().startsWith("javascript:")) {
    return { kind: "ignore", url: raw };
  }
  let absolute = raw;
  try {
    absolute = new URL(raw, pageUrl).href;
  } catch {
    return { kind: "blocked", url: raw };
  }
  try {
    const host = new URL(absolute).hostname.toLowerCase();
    const browsable =
      host === "lastmovieoutpost.com" ||
      host.endsWith(".lastmovieoutpost.com") ||
      host === "disqus.com" ||
      host.endsWith(".disqus.com") ||
      host === "disq.us" ||
      host.endsWith(".disq.us");
    if (browsable) return { kind: "navigate", url: absolute };
  } catch {
    return { kind: "blocked", url: absolute };
  }
  return { kind: "blocked", url: absolute };
}
