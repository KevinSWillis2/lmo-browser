import * as cheerio from "cheerio";
import {
  isAllowedProxyHost,
  isBrowsableHost,
  parseHttpUrl,
} from "./allowlist.js";

const SKIP_PREFIXES = ["javascript:", "mailto:", "tel:", "data:", "blob:", "about:"];

export function proxyUrl(absoluteUrl) {
  try {
    const url = new URL(String(absoluteUrl || ""));
    const hash = url.hash || "";
    url.hash = "";
    return `/proxy?url=${encodeURIComponent(url.href)}${hash}`;
  } catch {
    return `/proxy?url=${encodeURIComponent(absoluteUrl)}`;
  }
}

export function resolveAgainst(base, value) {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  const lower = trimmed.toLowerCase();
  if (SKIP_PREFIXES.some((prefix) => lower.startsWith(prefix))) return null;
  if (lower.startsWith("twitter:") || lower.startsWith("x:") || lower.startsWith("intent:")) return null;
  return parseHttpUrl(trimmed, base);
}

function isAppLocalPath(value) {
  const trimmed = String(value || "").trim();
  return (
    trimmed.startsWith("/proxy?") ||
    trimmed.startsWith("/api/") ||
    trimmed.startsWith("/inject/") ||
    trimmed.startsWith("/css/") ||
    trimmed.startsWith("/js/") ||
    trimmed.startsWith("/icons/") ||
    trimmed.startsWith("/sounds/")
  );
}

export function rewriteMaybeProxy(base, value, { navigation = false } = {}) {
  if (isAppLocalPath(value)) return value;
  const resolved = resolveAgainst(base, value);
  if (!resolved) return value;
  if (navigation) {
    if (isBrowsableHost(resolved.hostname) || isAllowedProxyHost(resolved.hostname)) {
      return proxyUrl(resolved.href);
    }
    return resolved.href;
  }
  if (isAllowedProxyHost(resolved.hostname)) {
    return proxyUrl(resolved.href);
  }
  return resolved.href;
}

function rewriteSrcset(base, srcset) {
  return String(srcset)
    .split(",")
    .map((part) => {
      const bits = part.trim().split(/\s+/);
      if (!bits[0]) return part;
      bits[0] = rewriteMaybeProxy(base, bits[0]);
      return bits.join(" ");
    })
    .join(", ");
}

function rewriteCssUrls(base, css) {
  return String(css).replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (full, quote, raw) => {
    const next = rewriteMaybeProxy(base, raw);
    return `url(${quote}${next}${quote})`;
  });
}

export function rewriteHtml(html, pageUrl, injectSrc) {
  const $ = cheerio.load(html, { decodeEntities: false });

  $("meta[http-equiv]").each((_, el) => {
    const equiv = String($(el).attr("http-equiv") || "").toLowerCase();
    if (equiv === "content-security-policy" || equiv === "x-frame-options") {
      $(el).remove();
    }
    if (equiv === "refresh") {
      const content = $(el).attr("content") || "";
      const match = content.match(/url\s*=\s*([^;]+)/i);
      if (match) {
        const resolved = resolveAgainst(pageUrl, match[1].trim());
        if (resolved && !isBrowsableHost(resolved.hostname) && !isAllowedProxyHost(resolved.hostname)) {
          $(el).remove();
          return;
        }
        const next = rewriteMaybeProxy(pageUrl, match[1].trim(), { navigation: true });
        $(el).attr("content", content.replace(match[1], next));
      }
    }
  });

  $("base").remove();

  const attrMap = [
    ["a", "href", true],
    ["area", "href", true],
    ["link", "href", false],
    ["script", "src", false],
    ["img", "src", false],
    ["image", "href", false],
    ["source", "src", false],
    ["video", "src", false],
    ["video", "poster", false],
    ["audio", "src", false],
    ["iframe", "src", true],
    ["embed", "src", false],
    ["object", "data", false],
    ["form", "action", true],
    ["use", "href", false],
    ["input", "src", false],
  ];

  for (const [tag, attr, navigation] of attrMap) {
    $(`${tag}[${attr}]`).each((_, el) => {
      const current = $(el).attr(attr);
      const rewritten = rewriteMaybeProxy(pageUrl, current, { navigation });
      if (tag === "iframe" && navigation) {
        const resolved = resolveAgainst(pageUrl, current);
        if (resolved && !isBrowsableHost(resolved.hostname) && !isAllowedProxyHost(resolved.hostname)) {
          $(el).attr(attr, "about:blank");
          $(el).attr("data-s1p-blocked-frame", resolved.href);
          return;
        }
      }
      $(el).attr(attr, rewritten);
    });
  }

  $("[srcset]").each((_, el) => {
    $(el).attr("srcset", rewriteSrcset(pageUrl, $(el).attr("srcset")));
  });

  $("[style]").each((_, el) => {
    $(el).attr("style", rewriteCssUrls(pageUrl, $(el).attr("style")));
  });

  $("style").each((_, el) => {
    $(el).text(rewriteCssUrls(pageUrl, $(el).html() || ""));
  });

  for (const attr of ["data-src", "data-lazy-src", "data-original", "data-url", "data-lazy"]) {
    $(`img[${attr}], source[${attr}], [${attr}]`).each((_, el) => {
      const current = $(el).attr(attr);
      if (current) $(el).attr(attr, rewriteMaybeProxy(pageUrl, current));
    });
  }

  $("[data-srcset]").each((_, el) => {
    $(el).attr("data-srcset", rewriteSrcset(pageUrl, $(el).attr("data-srcset")));
  });

  const inject = `<script src="${injectSrc}" data-sh1tp0st3r="1" data-page-url="${escapeAttr(pageUrl)}"></script>`;
  if ($("head").length) {
    $("head").append(
      `<meta name="referrer" content="no-referrer-when-downgrade">${inject}`
    );
  } else {
    $.root().append(inject);
  }

  $("html").attr("data-sh1tp0st3r-page", pageUrl);
  return patchDisqusBootstrap($.html());
}

export function patchDisqusBootstrap(html) {
  let out = String(html || "");
  if (!/lounge\.load/.test(out)) return out;

  out = out.replace(
    /var v = window\.location\.href\.match\([\s\S]*?\);/,
    `var v = (function () {
      var href = window.location.href;
      try {
        var parsed = new URL(href);
        if (parsed.pathname === "/proxy" && parsed.searchParams.get("url")) href = parsed.searchParams.get("url");
      } catch (e) {}
      var page = document.documentElement && document.documentElement.getAttribute("data-sh1tp0st3r-page");
      if (page) href = page;
      return String(href).match(/[#&?]version=([0-9a-f]{32})/);
    })();`
  );

  out = out.replace(
    /s\.src = src;/,
    's.removeAttribute("crossorigin"); s.crossOrigin = null; s.src = "/proxy?url=" + encodeURIComponent(src);'
  );

  out = out.replace(
    /m\.setAttribute\(\s*(['"])content\1\s*,\s*(['"])script-src https:;\2\s*\);/,
    'm.setAttribute("content", "script-src \'self\' \'unsafe-inline\' \'unsafe-eval\' https: http: data: blob:;");'
  );

  return out;
}

export function rewriteCss(css, pageUrl) {
  return rewriteCssUrls(pageUrl, css);
}

export function rewriteJs(js, pageUrl) {
  // Leave script URL strings intact. Disqus builds embed URLs by prefixing
  // https:// onto a base string, so rewriting those bases into /proxy paths
  // turns the iframe into https://proxy/?url=... and drops the query.
  // sh1tp0st3r-inject.js proxies script, iframe, fetch, and XHR targets at runtime.
  void pageUrl;
  // Nested Disqus waits for a parent "init" handshake. Reader view has no
  // embed.js host, and a proxied host can miss that ping. Treat the lounge as
  // top-level so it bootstraps from the embedded thread JSON on its own.
  return String(js).replace(
    /define\("core\/utils\/isIframed",\[\],function\(\)\{"use strict";return function\(a\)\{try\{return a\.self!==a\.top\}catch\(b\)\{return!0\}\}\}\)/,
    'define("core/utils/isIframed",[],function(){"use strict";return function(){return!1}})'
  );
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

export function looksLikeCloudflareChallenge(html, headers) {
  const server = String(headers?.get?.("server") || "").toLowerCase();
  const text = String(html || "");
  if (/challenge-platform|cf-browser-verification|Just a moment|Attention Required/i.test(text)) {
    return true;
  }
  if (server.includes("cloudflare") && /cf-chl|challenge-form/i.test(text)) {
    return true;
  }
  return false;
}
