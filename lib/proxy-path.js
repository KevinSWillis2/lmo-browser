import { isAllowedProxyHost, isDisqusHost, parseHttpUrl } from "./allowlist.js";

const APP_PREFIXES = [
  "/proxy",
  "/api/",
  "/js/",
  "/css/",
  "/inject/",
  "/icons/",
  "/sounds/",
];

const APP_EXACT = new Set(["/", "/index.html", "/manifest.json", "/sw.js", "/health", "/favicon.ico"]);

const DISQUS_PATH = /^\/(home|next|embed|profile|by|logout|forum|admin)(\/|$)/i;

export function isAppShellPath(pathname) {
  const path = String(pathname || "");
  if (APP_EXACT.has(path)) return true;
  if (path.startsWith("/api/3.0/") || path === "/api/3.0") return false;
  return APP_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix));
}

export function inferProxyTarget(originalUrl, fallbackOrigin = "https://lastmovieoutpost.com") {
  const raw = String(originalUrl || "/");
  const path = raw.split("?")[0] || "/";
  if (isAppShellPath(path)) return null;
  const origin = DISQUS_PATH.test(path) || path.startsWith("/api/3.0") ? "https://disqus.com" : fallbackOrigin;
  const target = parseHttpUrl(raw, origin.endsWith("/") ? origin : `${origin}/`);
  if (!target || !isAllowedProxyHost(target.hostname)) return null;
  if (!DISQUS_PATH.test(path) && isDisqusHost(target.hostname)) return target.href;
  return target.href;
}

export function logicalPathFromUrl(rawUrl) {
  const url = parseHttpUrl(rawUrl);
  if (!url) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
