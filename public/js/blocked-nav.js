import { isBrowsableUrl } from "./hosts.js";

export function isDomainLockedDocument(doc) {
  const heading = doc?.querySelector?.("h1")?.textContent || "";
  return heading.trim() === "Domain Locked";
}

export function blockedUrlFromDocument(doc, fallback = "") {
  const paragraphs = [...(doc?.querySelectorAll?.("p") || [])];
  const candidate = paragraphs.map((node) => String(node.textContent || "").trim()).find((text) => /^https?:\/\//i.test(text));
  return candidate || fallback;
}

export function isBlockedNavigationUrl(rawUrl, base = "https://lastmovieoutpost.com/") {
  if (!rawUrl) return false;
  try {
    const url = new URL(String(rawUrl), base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return !isBrowsableUrl(url.href, base);
  } catch {
    return false;
  }
}

export function shouldIgnoreBackgroundBlock({ source = "", disposition = "" } = {}) {
  const kind = String(source || disposition || "").toLowerCase();
  return (
    kind === "iframe" ||
    kind === "subresource" ||
    kind === "redirect" ||
    kind === "script" ||
    kind === "background" ||
    kind === "ad"
  );
}

export function nextSafeHistoryIndex(stack = [], index = -1, isBlocked = isBlockedNavigationUrl) {
  let cursor = Number(index);
  while (cursor >= 0 && isBlocked(stack[cursor])) cursor -= 1;
  return cursor;
}

export function restoreTargetAfterBlock({ currentUrl, stack = [], index = -1, homeUrl = "https://lastmovieoutpost.com/tubbys-hamburger-restaurant/" } = {}) {
  if (currentUrl && !isBlockedNavigationUrl(currentUrl)) return currentUrl;
  const safeIndex = nextSafeHistoryIndex(stack, index);
  if (safeIndex >= 0) return stack[safeIndex];
  return homeUrl;
}

export function shouldReloadAfterBlockedFrame({ restoring = false, currentUrl = "", blockedUrl = "" } = {}) {
  if (restoring) return false;
  if (!currentUrl) return true;
  if (blockedUrl && currentUrl === blockedUrl) return true;
  return isBlockedNavigationUrl(currentUrl);
}

export function createBlockedNotice(url, { background = false } = {}) {
  const target = String(url || "that site");
  if (background) {
    return `Stayed on this page. A background load tried to open ${target}.`;
  }
  return `Blocked ${target}. Sh1tP0$t3r stayed on the current page.`;
}
