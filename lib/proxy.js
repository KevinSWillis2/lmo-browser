import dns from "node:dns/promises";
import {
  isAllowedProxyHost,
  isPrivateIp,
  parseHttpUrl,
} from "./allowlist.js";
import { cookieHeaderFor, isDisqusCookieHost, mirroredDisqusCookieHeaders, storeSetCookies } from "./cookies.js";
import { stripAdSlots, wantsAdRemoval } from "./ads.js";
import { withDisqusEmbedVersion } from "./disqus.js";
import {
  looksLikeCloudflareChallenge,
  proxyUrl,
  rewriteCss,
  rewriteHtml,
  rewriteJs,
} from "./rewrite.js";

const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
  "content-security-policy",
  "content-security-policy-report-only",
  "x-frame-options",
  "cross-origin-opener-policy",
  "cross-origin-embedder-policy",
  "cross-origin-resource-policy",
  "permissions-policy",
]);

export async function assertSafeTarget(rawUrl) {
  const url = parseHttpUrl(rawUrl);
  if (!url) {
    const error = new Error("Invalid URL");
    error.status = 400;
    throw error;
  }
  if (!isAllowedProxyHost(url.hostname)) {
    const error = new Error("Host is outside the Sh1tP0$t3r allowlist");
    error.status = 403;
    error.blockedUrl = url.href;
    throw error;
  }
  const records = await dns.lookup(url.hostname, { all: true });
  if (!records.length || records.some((record) => isPrivateIp(record.address))) {
    const error = new Error("Refusing to proxy a private or unresolved host");
    error.status = 403;
    throw error;
  }
  return url;
}

const DISQUS_PUBLIC_API_KEY = "E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F";

export function withDisqusApiKey(url) {
  const host = String(url?.hostname || "").toLowerCase();
  if (!(host === "disqus.com" || host.endsWith(".disqus.com"))) return url;
  if (!String(url.pathname || "").startsWith("/api/3.0/")) return url;
  if (url.searchParams.get("api_key")) return url;
  const next = new URL(url.href);
  next.searchParams.set("api_key", DISQUS_PUBLIC_API_KEY);
  return next;
}

export async function proxyRequest(req, res, sessionId, injectSrc) {
  const target = withDisqusApiKey(await withDisqusEmbedVersion(await assertSafeTarget(req.query.url)));
  const method = req.method === "HEAD" ? "HEAD" : req.method === "POST" ? "POST" : "GET";

  const headers = {
    "User-Agent": UA,
    Accept: req.headers.accept || "*/*",
    "Accept-Language": req.headers["accept-language"] || "en-US,en;q=0.9",
    Referer: target.origin + "/",
  };
  const cookie = cookieHeaderFor(sessionId, target.hostname);
  if (cookie) headers.Cookie = cookie;
  if (req.headers["content-type"]) headers["Content-Type"] = req.headers["content-type"];
  const csrf = req.headers["x-csrftoken"] || req.headers["x-csrf-token"];
  if (csrf) headers["X-CSRFToken"] = csrf;
  if (req.headers["x-requested-with"]) headers["X-Requested-With"] = req.headers["x-requested-with"];
  headers.Origin = target.origin;

  const init = {
    method,
    headers,
    redirect: "manual",
  };
  if (method === "POST") {
    init.body = req.rawBody || undefined;
  }

  let current = target;
  let response = await fetch(current, init);

  for (let hop = 0; hop < 6 && isRedirect(response.status); hop += 1) {
    storeSetCookies(sessionId, current.hostname, getSetCookie(response));
    const location = response.headers.get("location");
    if (!location) break;
    const next = parseHttpUrl(location, current.href);
    if (!next) break;
    if (!isAllowedProxyHost(next.hostname)) {
      res.status(403);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("X-Sh1tp0st3r-Blocked", "1");
      res.setHeader("X-Sh1tp0st3r-Blocked-Url", next.href);
      res.send(blockedRedirectDocument(next.href));
      return { blocked: true, url: next.href };
    }
    current = await assertSafeTarget(next.href);
    const nextHeaders = { ...headers, Referer: current.origin + "/" };
    const nextCookie = cookieHeaderFor(sessionId, current.hostname);
    if (nextCookie) nextHeaders.Cookie = nextCookie;
    else delete nextHeaders.Cookie;
    response = await fetch(current, { method: "GET", headers: nextHeaders, redirect: "manual" });
  }

  storeSetCookies(sessionId, current.hostname, getSetCookie(response));
  syncMirroredDisqusCookies(req, res, sessionId, current.hostname);

  const contentType = response.headers.get("content-type") || "application/octet-stream";
  copySafeHeaders(response, res);
  res.setHeader("X-Sh1tp0st3r-Proxy", current.href);
  res.setHeader("Cache-Control", "no-store");
  res.removeHeader("X-Frame-Options");
  res.removeHeader("Content-Security-Policy");

  if (method === "HEAD") {
    res.status(response.status).end();
    return { url: current.href };
  }

  if (/text\/html/i.test(contentType)) {
    const html = await response.text();
    if (looksLikeCloudflareChallenge(html, response.headers)) {
      res.setHeader("X-Sh1tp0st3r-Challenge", "1");
    }
    const rewritten = rewriteHtml(html, current.href, injectSrc);
    const cleaned = wantsAdRemoval(req) ? stripAdSlots(rewritten) : rewritten;
    res.status(response.status);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(cleaned);
    return { url: current.href, challenge: looksLikeCloudflareChallenge(html, response.headers) };
  }

  if (/text\/css/i.test(contentType)) {
    const css = rewriteCss(await response.text(), current.href);
    res.status(response.status);
    res.setHeader("Content-Type", contentType);
    res.send(css);
    return { url: current.href };
  }

  if (/javascript|ecmascript/i.test(contentType) || current.pathname.endsWith(".js")) {
    const js = rewriteJs(await response.text(), current.href);
    res.status(response.status);
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.send(js);
    return { url: current.href };
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  res.status(response.status);
  res.setHeader("Content-Type", contentType);
  res.send(buffer);
  return { url: current.href };
}

function isRedirect(status) {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

function blockedRedirectDocument(url) {
  const safe = String(url || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Domain Locked</title></head>
    <body style="background:#07080c;color:#eef2e8;font-family:sans-serif;padding:24px">
      <h1>Domain Locked</h1>
      <p>An ad or redirect tried to leave the allowlist.</p>
      <p>${safe}</p>
      <script>
        (function () {
          var payload = { source: "sh1tp0st3r-inject", type: "blocked-frame", url: ${JSON.stringify(String(url || ""))}, background: true };
          try { window.top.postMessage(payload, "*"); } catch (e) {}
          try { window.parent.postMessage(payload, "*"); } catch (e) {}
        })();
      </script>
    </body></html>`;
}

function syncMirroredDisqusCookies(req, res, sessionId, hostname) {
  if (!isDisqusCookieHost(hostname)) return;
  for (const header of mirroredDisqusCookieHeaders(sessionId, req)) {
    res.append("Set-Cookie", header);
  }
}

function getSetCookie(response) {
  if (typeof response.headers.getSetCookie === "function") {
    return response.headers.getSetCookie();
  }
  const single = response.headers.get("set-cookie");
  return single ? [single] : [];
}

function copySafeHeaders(response, res) {
  response.headers.forEach((value, key) => {
    if (HOP_BY_HOP.has(key.toLowerCase())) return;
    if (key.toLowerCase() === "set-cookie") return;
    if (key.toLowerCase() === "location") {
      const next = parseHttpUrl(value, "https://lastmovieoutpost.com/");
      if (next && isAllowedProxyHost(next.hostname)) {
        res.setHeader("Location", proxyUrl(next.href));
      }
      return;
    }
    try {
      res.setHeader(key, value);
    } catch {
      // ignore invalid header combinations
    }
  });
}
