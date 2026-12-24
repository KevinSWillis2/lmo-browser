const SUNO_URL_RE =
  /(?:https?:\/\/)?(?:www\.)?(?:suno\.com|suno\.ai)\/(?:song|embed)\/[0-9a-f-]{36}|(?:https?:\/\/)?(?:www\.)?suno\.com\/s\/[A-Za-z0-9_-]{6,64}/i;

export function looksLikeSunoUrl(rawUrl) {
  return SUNO_URL_RE.test(String(rawUrl || ""));
}

export function sunoPlayerCss() {
  return `
    .s1p-suno-player { display: grid; grid-template-columns: 64px 1fr; gap: 10px; padding: 10px; background: #121722; }
    .s1p-suno-cover { width: 64px; height: 64px; object-fit: cover; border-radius: 10px; background: #0b0e16; }
    .s1p-suno-meta { min-width: 0; }
    .s1p-suno-kicker { color: #f9a8d4; font: 800 10px/1.2 -apple-system, sans-serif; letter-spacing: .04em; text-transform: uppercase; }
    .s1p-suno-title { color: #eef2e8; font: 800 13px/1.3 -apple-system, sans-serif; margin: 2px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .s1p-suno-artist { color: #93a08a; font: 600 12px/1.3 -apple-system, sans-serif; margin-bottom: 6px; }
    .s1p-suno-player audio { width: 100%; }
    .s1p-suno-embed { display: block; width: 100% !important; max-width: 100%; height: 220px; min-height: 180px; border: 0; background: #000; }
    .s1p-suno-fallback { display: block; padding: 0 10px 10px; color: #9ad0ff; font: 12px/1.3 -apple-system, sans-serif; }
  `;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderSunoPlayerHtml(info = {}, originalUrl = "") {
  const title = escapeHtml(info.title || "Suno song");
  const artist = escapeHtml(info.artist || "Suno");
  const cover = info.imageUrl
    ? `<img class="s1p-suno-cover" alt="" src="${escapeHtml(info.imageUrl)}">`
    : `<div class="s1p-suno-cover" aria-hidden="true"></div>`;
  const stream = info.playable === false ? "" : info.streamUrl || "";
  const embed = info.embedUrl || "";
  const audio = stream
    ? `<audio class="s1p-suno-audio" controls playsinline webkit-playsinline preload="metadata" src="${escapeHtml(stream)}"></audio>`
    : "";
  const iframe =
    embed && (!stream || info.fallback || info.playable === false)
      ? `<iframe class="s1p-suno-embed" src="${escapeHtml(embed)}" allow="autoplay; encrypted-media" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`
      : "";
  const fallbackHref = escapeHtml(info.songUrl || originalUrl || embed);
  return `
    <div class="s1p-suno-player" data-s1p-suno="${escapeHtml(info.id || "")}">
      ${cover}
      <div class="s1p-suno-meta">
        <div class="s1p-suno-kicker">Suno</div>
        <div class="s1p-suno-title">${title}</div>
        <div class="s1p-suno-artist">${artist}</div>
        ${audio}
      </div>
    </div>
    ${iframe}
    <a class="s1p-suno-fallback" href="${fallbackHref}">Open on Suno if playback fails</a>
  `;
}

function proxied(url) {
  const raw = String(url || "");
  if (!raw || raw.startsWith("/") || raw.startsWith("blob:") || raw.startsWith("data:")) return raw;
  return `/proxy?url=${encodeURIComponent(raw)}`;
}

export function mountSunoPlayer(doc, info = {}, originalUrl = "") {
  const wrap = doc.createElement("div");
  wrap.className = "s1p-suno-card";
  wrap.innerHTML = renderSunoPlayerHtml(
    {
      ...info,
      imageUrl: info.imageUrl ? proxied(info.imageUrl) : "",
      embedUrl: info.embedUrl || "",
    },
    originalUrl
  );
  const audio = wrap.querySelector("audio");
  if (audio) {
    audio.setAttribute("playsinline", "");
    audio.setAttribute("webkit-playsinline", "");
    audio.playsInline = true;
    const useEmbedFallback = () => {
      if (wrap.dataset.fallback === "1" || !info.embedUrl) return;
      wrap.dataset.fallback = "1";
      const iframe = doc.createElement("iframe");
      iframe.className = "s1p-suno-embed";
      iframe.src = info.embedUrl;
      iframe.loading = "lazy";
      iframe.setAttribute("allow", "autoplay; encrypted-media");
      audio.replaceWith(iframe);
    };
    audio.addEventListener("error", useEmbedFallback);
    audio.addEventListener("loadedmetadata", () => {
      if (!Number.isFinite(audio.duration) || audio.duration === 0) useEmbedFallback();
    });
  }
  return wrap;
}
