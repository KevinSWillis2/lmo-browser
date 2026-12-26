const AD_FRAME_RE = /ads-iframe|ads%2Diframe|taboola/i;
const COMMENTS_FRAME_RE = /embed(?:%2F|\/)comments|disqus\.com(?:%2F|\/)embed|iframe\.disqus|Disqus comments/i;
const MIN_THREAD_HEIGHT = 160;

export function disqusFrameBlob(frame) {
  if (!frame) return "";
  const src = frame.getAttribute?.("src") || frame.src || "";
  return `${frame.id || ""} ${frame.title || ""} ${frame.className || ""} ${src}`;
}

export function isDisqusAdFrame(frame) {
  return AD_FRAME_RE.test(disqusFrameBlob(frame));
}

export function isDisqusCommentsFrame(frame) {
  if (!frame || frame.nodeType && frame.nodeType !== 1) return false;
  if (String(frame.tagName || "").toLowerCase() !== "iframe") return false;
  if (isDisqusAdFrame(frame)) return false;
  const blob = disqusFrameBlob(frame);
  if (COMMENTS_FRAME_RE.test(blob)) return true;
  return /^dsq-app/i.test(frame.id || "") && /disqus/i.test(blob);
}

export function isDisqusCommentsDocument(logicalUrl = "", pathname = "") {
  const haystack = `${logicalUrl} ${pathname}`;
  return /(?:disqus\.com)?\/embed\/comments/i.test(haystack) || /embed%2Fcomments/i.test(haystack);
}

export function measureDocumentHeight(doc) {
  if (!doc) return 0;
  const html = doc.documentElement;
  const body = doc.body;
  return Math.ceil(
    Math.max(
      html?.scrollHeight || 0,
      html?.offsetHeight || 0,
      body?.scrollHeight || 0,
      body?.offsetHeight || 0,
      body?.getBoundingClientRect?.().height || 0
    )
  );
}

export function measureFrameContentHeight(frame) {
  try {
    return measureDocumentHeight(frame?.contentDocument);
  } catch {
    return 0;
  }
}

export function nextDisqusFrameHeight(measured, current = 0) {
  const content = Math.ceil(Number(measured) || 0);
  if (content >= MIN_THREAD_HEIGHT) return content;
  return Math.max(content, Math.ceil(Number(current) || 0), MIN_THREAD_HEIGHT);
}

export function applyDisqusFrameHeight(frame, height) {
  if (!frame || !height) return false;
  const next = Math.ceil(Number(height) || 0);
  if (next < MIN_THREAD_HEIGHT) return false;
  const current = Math.ceil(frame.offsetHeight || 0);
  const already =
    Math.abs(current - next) < 3 &&
    frame.style.getPropertyValue("height") === `${next}px` &&
    frame.style.getPropertyPriority("height") === "important";
  frame.setAttribute("scrolling", "no");
  frame.style.setProperty("overflow", "hidden", "important");
  if (already) return false;
  frame.style.setProperty("height", `${next}px`, "important");
  frame.style.setProperty("min-height", `${next}px`, "important");
  frame.style.setProperty("max-height", "none", "important");
  return true;
}

function setVisibleAuto(node) {
  if (!node?.style) return;
  if (node.style.getPropertyValue("overflow") === "visible" && node.style.getPropertyPriority("overflow") === "important") {
    return;
  }
  node.style.setProperty("overflow", "visible", "important");
  node.style.setProperty("overflow-x", "visible", "important");
  node.style.setProperty("overflow-y", "visible", "important");
  node.style.setProperty("height", "auto", "important");
  node.style.setProperty("max-height", "none", "important");
}

export function unlockDisqusEmbedDocument(doc) {
  if (!doc?.documentElement) return false;
  const html = doc.documentElement;
  const body = doc.body;
  html.classList.add("s1p-disqus-embed");
  setVisibleAuto(html);
  if (body) {
    setVisibleAuto(body);
    if (body.style.getPropertyValue("position") !== "static") {
      body.style.setProperty("position", "static", "important");
    }
  }
  return true;
}

export function findDisqusCommentsFrames(root = document) {
  const scope = root && root.querySelectorAll ? root : document;
  const frames = [];
  if (scope.matches?.("iframe") && isDisqusCommentsFrame(scope)) frames.push(scope);
  scope.querySelectorAll?.("iframe").forEach((frame) => {
    if (isDisqusCommentsFrame(frame)) frames.push(frame);
  });
  return frames;
}

export function syncDisqusCommentsFrame(frame) {
  if (!isDisqusCommentsFrame(frame)) return 0;
  try {
    if (frame.contentDocument) unlockDisqusEmbedDocument(frame.contentDocument);
  } catch {
    /* sandboxed or still loading */
  }
  const measured = measureFrameContentHeight(frame);
  const next = nextDisqusFrameHeight(measured, frame.offsetHeight || 0);
  applyDisqusFrameHeight(frame, next);
  return next;
}

export function syncDisqusCommentsFrames(root = document) {
  return findDisqusCommentsFrames(root).map((frame) => syncDisqusCommentsFrame(frame));
}
