import { parseHttpUrl } from "./allowlist.js";

const AUTH_COOKIE_NAMES = new Set([
  "sessionid",
  "disqusauth",
  "sessionid_secure",
  "dos",
]);

export function unwrapMaybeProxyUrl(rawUrl) {
  const url = parseHttpUrl(rawUrl, "https://lastmovieoutpost.com/");
  if (!url) return String(rawUrl || "");
  if (url.pathname === "/proxy" && url.searchParams.get("url")) {
    const inner = url.searchParams.get("url");
    if (url.hash && !String(inner).includes("#")) return `${inner}${url.hash}`;
    return inner;
  }
  return url.href;
}

export function parseDisqusUrl(rawUrl) {
  return parseHttpUrl(unwrapMaybeProxyUrl(rawUrl));
}

export function isDisqusLoginUrl(rawUrl) {
  const url = parseDisqusUrl(rawUrl);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  if (!(host === "disqus.com" || host.endsWith(".disqus.com"))) return false;
  return /^\/(?:next\/login|profile\/login)\/?$/i.test(url.pathname);
}

export function isDisqusLoginSuccessUrl(rawUrl) {
  const url = parseDisqusUrl(rawUrl);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  if (!(host === "disqus.com" || host.endsWith(".disqus.com"))) return false;
  return (
    /^\/next\/login-success\/?$/i.test(url.pathname) ||
    /^\/_ax\/[^/]+\/complete\/?$/i.test(url.pathname) ||
    /^\/embed\/comments\/?/i.test(url.pathname)
  );
}

export function disqusAuthHashState(hashOrUrl) {
  const raw = String(hashOrUrl || "");
  const hash = raw.includes("#") ? raw.slice(raw.indexOf("#")) : raw;
  const decoded = decodeURIComponent(hash.replace(/^#/, ""));
  if (/!auth:success/i.test(decoded) || /!oauthComplete/i.test(decoded)) return "success";
  if (/!auth:fail/i.test(decoded)) return "fail";
  if (/!auth:cancel/i.test(decoded)) return "cancel";
  if (/!auth:start/i.test(decoded)) return "start";
  return "";
}

export function isDisqusAuthCookieName(name) {
  return AUTH_COOKIE_NAMES.has(String(name || "").toLowerCase());
}

export function loginPageLooksFailed({ hash = "", currentUrl = "", errorText = "", captcha = false } = {}) {
  const state = disqusAuthHashState(hash || currentUrl);
  if (state === "fail" || state === "cancel" || state === "start") return true;
  if (captcha) return true;
  return /captcha|incorrect|invalid|error|could not|unable to log/i.test(String(errorText || ""));
}

export function shouldBounceDisqusLogin({
  currentUrl,
  hash = "",
  authenticated = false,
  sawLogin = false,
  loginCompleted = false,
  returnUrl = "",
  failed = false,
} = {}) {
  if (!returnUrl) return false;
  const state = disqusAuthHashState(hash || currentUrl);
  if (failed || state === "fail" || state === "cancel" || state === "start") return false;
  if (state === "success") return true;
  if (isDisqusLoginUrl(currentUrl)) return false;
  if (isDisqusLoginSuccessUrl(currentUrl) && authenticated && (sawLogin || loginCompleted)) return true;
  if (authenticated && loginCompleted && sawLogin && !isDisqusLoginUrl(currentUrl)) return true;
  return false;
}
