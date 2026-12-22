export const AD_COLLAPSE_CSS = `
  .s1p-ad-collapsed,
  .s1p-ad-collapsed * {
    display: none !important;
    height: 0 !important;
    min-height: 0 !important;
    max-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    overflow: hidden !important;
    aspect-ratio: auto !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
`;

export const AD_SELECTOR = [
  "ins.adsbygoogle",
  '[id*="ad-"]',
  '[class*="ad-slot"]',
  '[class*="ad-banner"]',
  '[class*="adsbox"]',
  '[id*="google_ads"]',
  'iframe[src*="doubleclick"]',
  'iframe[src*="googlesyndication"]',
  'iframe[src*="adnxs"]',
  'iframe[src*="taboola"]',
  'iframe[src*="outbrain"]',
  'iframe[src*="ads-iframe"]',
  'iframe[src*="ads%2Diframe"]',
  'iframe[id*="google_ads"]',
  '[id*="taboola"]',
  '[class*="taboola"]',
  '[data-ad]',
  '[data-ad-slot]',
  ".advertisement",
  ".ad-container",
  ".ad-wrapper",
].join(",");

const KEEP_SELECTOR = [
  "article",
  ".entry-content",
  ".post",
  ".comment",
  "[data-role='post']",
  "#disqus_thread",
  "iframe[src*='embed%2Fcomments']",
  "iframe[src*='embed/comments']",
  "iframe[src*='disqus.com/embed']",
  "iframe[src*='disqus.com%2Fembed']",
  "iframe[title*='Disqus']",
  "iframe[id^='dsq-app']",
  "#dsq-app",
  "img",
  "video",
  "picture",
  ".s1p-embed",
  ".s1p-lmo-btn",
  ".s1p-fx-preview-strip",
].join(",");

function classNameOf(node) {
  return typeof node?.className === "string" ? node.className : "";
}

export function isProtectedContent(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node.matches?.(KEEP_SELECTOR)) return true;
  if (node.closest?.(KEEP_SELECTOR) && !node.matches?.(AD_SELECTOR) && !node.closest?.(".s1p-ad-shell")) {
    const keep = node.closest(KEEP_SELECTOR);
    if (keep && keep !== node && !keep.matches?.(AD_SELECTOR)) {
      if (node.querySelector?.(KEEP_SELECTOR) || /disqus/i.test(node.id || node.src || "")) return true;
    }
  }
  const blob = `${node.src || ""} ${node.id || ""} ${classNameOf(node)}`;
  if (/disqus/i.test(blob) && !/ads-iframe|ads%2Diframe|taboola/i.test(blob)) {
    return true;
  }
  if (/embed(?:%2F|\/)comments/i.test(blob)) return true;
  return false;
}

export function looksLikeAdNode(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node === node.ownerDocument?.body || node === node.ownerDocument?.documentElement) return false;
  if (isProtectedContent(node) && !node.matches?.(AD_SELECTOR) && !/ads-iframe|taboola|adsbygoogle/i.test(`${node.src || ""} ${node.id || ""}`)) {
    return false;
  }
  if (node.matches?.(AD_SELECTOR)) return true;
  const blob = `${node.id || ""} ${classNameOf(node)} ${node.getAttribute?.("src") || ""}`;
  return /ads-iframe|taboola|adsbygoogle|doubleclick|googlesyndication|advertisement|ad-slot|ad-banner/i.test(blob);
}

export function hasRealContent(node) {
  if (!node || node.nodeType !== 1) return false;
  if (isProtectedContent(node)) return true;
  const text = String(node.textContent || "")
    .replace(/\s+/g, " ")
    .trim();
    if (node.querySelector?.("article, .entry-content, #disqus_thread, .post, .comment, [data-role='post'], img, video, picture, .s1p-embed, iframe[src*='embed%2Fcomments'], iframe[id^='dsq-app']")) {
    const media = [...node.querySelectorAll("img, video, picture, iframe, .s1p-embed, article, #disqus_thread, .post, .comment")];
    if (media.some((child) => isProtectedContent(child) || (!looksLikeAdNode(child) && !child.closest?.(".s1p-ad-collapsed, .s1p-ad-shell")))) return true;
  }
  if (text && !/^(sponsored|advertisement|ad|open ad|×|x)$/i.test(text) && text.length > 40) {
    if (!looksLikeAdNode(node)) return true;
  }
  return false;
}

export function collapseAdNode(node) {
  if (!node || node.nodeType !== 1) return false;
  node.classList.add("s1p-ad-collapsed");
  node.setAttribute("data-s1p-ad-removed", "1");
  node.setAttribute("aria-hidden", "true");
  node.style.setProperty("display", "none", "important");
  node.style.setProperty("height", "0", "important");
  node.style.setProperty("min-height", "0", "important");
  node.style.setProperty("margin", "0", "important");
  node.style.setProperty("padding", "0", "important");
  return true;
}

export function collapseEmptyAdAncestors(node) {
  let current = node?.parentElement;
  let collapsed = 0;
  while (current && current !== current.ownerDocument?.body && current !== current.ownerDocument?.documentElement) {
    if (hasRealContent(current)) break;
    const kids = [...current.children];
    const leftover = kids.filter((child) => !child.classList?.contains("s1p-ad-collapsed") && child.getAttribute?.("data-s1p-ad-removed") !== "1");
    if (leftover.length && leftover.some((child) => hasRealContent(child))) break;
    if (!looksLikeAdNode(current) && leftover.length && leftover.some((child) => !looksLikeAdNode(child) && String(child.textContent || "").trim())) {
      break;
    }
    collapseAdNode(current);
    collapsed += 1;
    current = current.parentElement;
  }
  return collapsed;
}

export function removeAdsFromRoot(root = document) {
  const scope = root && root.querySelectorAll ? root : document;
  const found = [];
  if (scope.matches?.(AD_SELECTOR) || looksLikeAdNode(scope)) found.push(scope);
  scope.querySelectorAll?.(AD_SELECTOR).forEach((node) => found.push(node));
  scope.querySelectorAll?.("iframe[src], ins, aside, div, section").forEach((node) => {
    if (looksLikeAdNode(node)) found.push(node);
  });
  let count = 0;
  for (const node of found) {
    if (!node || node.getAttribute?.("data-s1p-ad-removed") === "1") continue;
    if (isProtectedContent(node) && !looksLikeAdNode(node)) continue;
    collapseAdNode(node);
    collapseEmptyAdAncestors(node);
    count += 1;
  }
  return count;
}
