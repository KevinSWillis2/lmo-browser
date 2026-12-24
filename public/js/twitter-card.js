function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function twitterCardCss() {
  return `
    .s1p-tweet-card { display: grid; gap: 8px; padding: 12px; background: #121722; color: #eef2e8; }
    .s1p-tweet-kicker { color: #9ad0ff; font: 800 10px/1.2 -apple-system, sans-serif; letter-spacing: .04em; text-transform: uppercase; }
    .s1p-tweet-author { color: #eef2e8; font: 800 14px/1.3 -apple-system, sans-serif; }
    .s1p-tweet-text { color: #d7dece; font: 500 13px/1.4 -apple-system, sans-serif; white-space: pre-wrap; }
    .s1p-tweet-media { display: block; width: 100%; max-height: 280px; object-fit: cover; border-radius: 10px; background: #000; }
    .s1p-open-x { display: inline-flex; align-items: center; justify-content: center; min-height: 34px; padding: 0 12px; border-radius: 999px; background: #1d9bf0; color: #fff !important; font: 800 12px/1 -apple-system, sans-serif; text-decoration: none; }
  `;
}

export function renderTwitterCardHtml(info = {}, originalUrl = "") {
  const tweetUrl = info.tweetUrl || info.sourceUrl || originalUrl;
  const author = escapeHtml(info.author || "X");
  const text = escapeHtml(info.text || "Open this post on X");
  const thumb = info.thumbnail
    ? `<img class="s1p-tweet-media" alt="" src="${escapeHtml(info.thumbnail)}">`
    : "";
  return `
    <div class="s1p-tweet-card" data-s1p-tweet="${escapeHtml(info.id || "")}">
      <div class="s1p-tweet-kicker">X / Twitter</div>
      <div class="s1p-tweet-author">${author}</div>
      <div class="s1p-tweet-text">${text}</div>
      ${thumb}
      <a class="s1p-open-x" href="${escapeHtml(tweetUrl)}" target="_blank" rel="noopener noreferrer">Open in X</a>
    </div>
  `;
}

export function mountTwitterCard(doc, info = {}, originalUrl = "") {
  const wrap = doc.createElement("div");
  wrap.innerHTML = renderTwitterCardHtml(info, originalUrl);
  return wrap.firstElementChild;
}
