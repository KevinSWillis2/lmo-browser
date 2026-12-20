const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const FALLBACK_LOUNGE_VERSION = "97cdf0ae0b81b2ff4e1edb1a65f0b613";
const VERSION_RE = /^[0-9a-f]{32}$/i;

let cache = { version: "", expires: 0 };

export async function disqusLoungeVersion() {
  if (cache.version && cache.expires > Date.now()) return cache.version;
  try {
    const response = await fetch("https://lastmovieoutpost.disqus.com/embed.js", {
      headers: { "User-Agent": UA, Accept: "application/javascript" },
    });
    const js = await response.text();
    const match = js.match(/lounge\.load\.([0-9a-f]{32})\.js/i);
    const version = match ? match[1].toLowerCase() : FALLBACK_LOUNGE_VERSION;
    cache = { version, expires: Date.now() + 60 * 60 * 1000 };
    return version;
  } catch {
    return cache.version || FALLBACK_LOUNGE_VERSION;
  }
}

export async function withDisqusEmbedVersion(url) {
  const host = String(url?.hostname || "").toLowerCase();
  if (!(host === "disqus.com" || host.endsWith(".disqus.com"))) return url;
  if (!String(url.pathname || "").startsWith("/embed/comments")) return url;
  if (VERSION_RE.test(url.searchParams.get("version") || "")) return url;
  const next = new URL(url.href);
  next.searchParams.set("version", await disqusLoungeVersion());
  return next;
}
