(function () {
  if (window.__SH1TP0ST3R_INJECTED__) return;
  window.__SH1TP0ST3R_INJECTED__ = true;

  const PAGE_URL =
    document.currentScript?.getAttribute("data-page-url") ||
    document.documentElement.getAttribute("data-sh1tp0st3r-page") ||
    location.href;

  const settings = {
    compact: false,
    highlights: {},
    mutes: [],
    autoEmbed: true,
    autoOpenEmbeds: true,
    chatFxEnabled: true,
    chatFxLoopSec: 10,
    voiceEnabled: true,
    voiceRules: [],
    secretPassphrase: "",
    removeAds: false,
  };

  let chatFxApi = null;
  let voiceApi = null;
  let secretApi = null;
  let superApi = null;
  let composerApi = null;
  let audioApi = null;
  let sunoApi = null;
  let twitterApi = null;
  let disqusFrameApi = null;
  let disqusFrameSyncTimer = 0;
  let disqusFramePoll = 0;

  const seenEmbeds = new WeakSet();

  function post(payload) {
    const message = Object.assign({ source: "sh1tp0st3r-inject" }, payload);
    try {
      window.top.postMessage(message, "*");
    } catch {
      window.parent.postMessage(message, "*");
    }
  }

  function unwrapProxy(href) {
    try {
      const url = new URL(href, location.href);
      if (url.pathname === "/proxy" && url.searchParams.get("url")) {
        const inner = url.searchParams.get("url");
        if (url.hash && String(inner).indexOf("#") === -1) return inner + url.hash;
        return inner;
      }
      return cleanTweetUrl(unwrapDisqusRedirect(url.href));
    } catch {
      return href;
    }
  }

  function unwrapDisqusRedirect(href) {
    try {
      const url = new URL(href, currentLogicalUrl());
      const host = url.hostname.toLowerCase();
      const isDisqusRedirect =
        host === "disq.us" ||
        host.endsWith(".disq.us") ||
        ((host === "disqus.com" || host.endsWith(".disqus.com")) && /\/url\/?$/i.test(url.pathname));
      if (!isDisqusRedirect) return url.href;
      const inner = url.searchParams.get("url");
      if (!inner) return url.href;
      return unwrapDisqusRedirect(decodeURIComponent(inner));
    } catch {
      return href;
    }
  }

  function cleanTweetUrl(href) {
    return String(href || "").replace(/(\/(?:status(?:es)?|i\/status)\/\d+):[A-Za-z0-9_-]+/i, "$1");
  }

  function currentLogicalUrl() {
    try {
      const params = new URLSearchParams(location.search);
      if (location.pathname === "/proxy" && params.get("url")) {
        const inner = params.get("url");
        if (location.hash && String(inner).indexOf("#") === -1) return inner + location.hash;
        return inner;
      }
    } catch {
      /* ignore */
    }
    try {
      const page = new URL(PAGE_URL);
      if (location.pathname && location.pathname !== "/proxy") {
        const hash = location.hash || page.hash || "";
        return page.origin + location.pathname + location.search + hash;
      }
    } catch {
      /* ignore */
    }
    return PAGE_URL;
  }

  function restoreLogicalPath() {
    try {
      if (location.pathname !== "/proxy") {
        if (!location.hash) {
          try {
            const page = new URL(PAGE_URL);
            if (page.hash) history.replaceState(history.state, "", location.pathname + location.search + page.hash);
          } catch {
            /* keep current path */
          }
        }
        return;
      }
      const logical = new URL(currentLogicalUrl());
      const hash = logical.hash || location.hash || "";
      const next = logical.pathname + logical.search + hash;
      if (next && next !== location.pathname + location.search + location.hash) {
        history.replaceState(history.state, "", next);
      }
    } catch {
      /* keep the proxy URL if history is locked */
    }
  }

  function absolutize(href) {
    try {
      return new URL(href, currentLogicalUrl()).href;
    } catch {
      return href;
    }
  }

  function hostMatches(host, suffix) {
    return host === suffix || host.endsWith("." + suffix);
  }

  function isSocialHost(host) {
    return (
      host === "t.co" ||
      host === "fb.watch" ||
      host === "fb.me" ||
      host === "instagr.am" ||
      hostMatches(host, "rumble.com") ||
      hostMatches(host, "x.com") ||
      hostMatches(host, "twitter.com") ||
      hostMatches(host, "instagram.com") ||
      hostMatches(host, "facebook.com") ||
      hostMatches(host, "fb.com")
    );
  }

  function isSocialAssetHost(host) {
    return (
      isSocialHost(host) ||
      hostMatches(host, "twimg.com") ||
      hostMatches(host, "cdninstagram.com") ||
      hostMatches(host, "fbcdn.net") ||
      hostMatches(host, "facebook.net") ||
      hostMatches(host, "fbsbx.com")
    );
  }

  function isBrowsable(url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      return (
        host === "lastmovieoutpost.com" ||
        host.endsWith(".lastmovieoutpost.com") ||
        host === "disqus.com" ||
        host.endsWith(".disqus.com") ||
        host === "disq.us" ||
        host.endsWith(".disq.us") ||
        isSocialHost(host)
      );
    } catch {
      return false;
    }
  }

  function isTwitterHost(host) {
    return host === "t.co" || host === "www.t.co" || hostMatches(host, "x.com") || hostMatches(host, "twitter.com") || hostMatches(host, "twimg.com");
  }

  function isTwitterAppTrap(url) {
    const raw = String(url || "").trim().toLowerCase();
    return raw.startsWith("twitter:") || raw.startsWith("x:") || raw.startsWith("intent:");
  }

  function twitterIntentToHttps(rawUrl) {
    const raw = String(rawUrl || "").trim();
    const lower = raw.toLowerCase();
    if (lower.startsWith("twitter:") || lower.startsWith("x:")) {
      const idMatch = raw.match(/status(?:es)?\/(\d+)|[?&]id=(\d+)/i);
      const id = idMatch ? idMatch[1] || idMatch[2] : "";
      if (id) return "https://x.com/i/status/" + id;
      return "https://x.com/";
    }
    if (lower.startsWith("intent:")) {
      const fallback = raw.match(/S\.browser_fallback_url=([^;]+)/i);
      if (fallback) {
        try {
          return decodeURIComponent(fallback[1]);
        } catch {
          return fallback[1];
        }
      }
      const https = raw.match(/https?:\/\/[^\s;]+/i);
      if (https) return https[0];
    }
    return "";
  }

  function shouldOpenOffArticleTab(url) {
    try {
      const target = new URL(url);
      if (!isTwitterHost(target.hostname.toLowerCase())) return false;
      const current = new URL(currentLogicalUrl());
      const host = current.hostname.toLowerCase();
      return (
        host === "lastmovieoutpost.com" ||
        host.endsWith(".lastmovieoutpost.com") ||
        host === "disqus.com" ||
        host.endsWith(".disqus.com")
      );
    } catch {
      return false;
    }
  }

  function isSunoHost(host) {
    return host === "suno.com" || host.endsWith(".suno.com") || host === "suno.ai" || host.endsWith(".suno.ai") || host === "d2lwuy8qc234o3.cloudfront.net";
  }

  function isSunoEmbedUrl(url) {
    return /(?:suno\.com|suno\.ai)\/embed\//i.test(String(url || ""));
  }

  function isSunoPage() {
    try {
      return isSunoHost(new URL(currentLogicalUrl()).hostname);
    } catch {
      return false;
    }
  }

  function looksLikeMedia(url) {
    if (/facebook\.com|fb\.watch|instagram\.com/i.test(url)) {
      return /\/(videos|reel|reels|p|tv|watch|posts|photo|photos|share)\b|fb\.watch/i.test(url);
    }
    return /bitchute\.com|rumble\.com|youtube\.com|youtu\.be|drive\.google\.com|docs\.google\.com|suno\.com\/(?:song|embed|s)\/|suno\.ai\/(?:song|embed)\/|(?:x|twitter)\.com\/[^/]+\/status(?:es)?\/\d+|\/i\/status\/\d+|imgur\.com|tenor\.com|giphy\.com|uploads\.disquscdn\.com|media\.tenor\.com/i.test(
      url
    ) || /\.(mp4|webm|mov|mp3|m4a|gif|png|jpe?g|webp|avif)(\?|#|$)/i.test(url);
  }

  function proxyAsset(url) {
    try {
      const parsed = new URL(url, currentLogicalUrl());
      const hash = parsed.hash || "";
      parsed.hash = "";
      return "/proxy?url=" + encodeURIComponent(parsed.href) + hash;
    } catch {
      return "/proxy?url=" + encodeURIComponent(url);
    }
  }

  function shouldProxyAsset(url) {
    try {
      const parsed = new URL(url, currentLogicalUrl());
      if (parsed.origin === location.origin) return false;
      const host = parsed.hostname.toLowerCase();
      return (
        host === "lastmovieoutpost.com" ||
        host.endsWith(".lastmovieoutpost.com") ||
        host === "disqus.com" ||
        host.endsWith(".disqus.com") ||
        host === "disq.us" ||
        host.endsWith(".disq.us") ||
        host === "disquscdn.com" ||
        host.endsWith(".disquscdn.com") ||
        host === "gravatar.com" ||
        host.endsWith(".gravatar.com") ||
        isSunoHost(host) ||
        isSocialAssetHost(host) ||
        host === "imgur.com" ||
        host.endsWith(".imgur.com") ||
        host === "tenor.com" ||
        host.endsWith(".tenor.com") ||
        host === "giphy.com" ||
        host.endsWith(".giphy.com") ||
        host === "redd.it" ||
        host.endsWith(".redd.it")
      );
    } catch {
      return false;
    }
  }

  function proxiedAsset(url) {
    const raw = String(url || "").trim();
    if (!raw || raw.startsWith("blob:") || raw.startsWith("data:")) {
      return url;
    }
    if (raw.startsWith("/") && !raw.startsWith("//")) {
      return url;
    }
    if (!shouldProxyAsset(raw)) return url;
    try {
      return proxyAsset(new URL(raw, currentLogicalUrl()).href);
    } catch {
      return url;
    }
  }

  function patchUrlProperty(proto, prop) {
    const desc = Object.getOwnPropertyDescriptor(proto, prop);
    if (!desc || typeof desc.set !== "function") return;
    Object.defineProperty(proto, prop, {
      configurable: true,
      enumerable: desc.enumerable,
      get() {
        return desc.get.call(this);
      },
      set(value) {
        desc.set.call(this, proxiedAsset(value));
      },
    });
  }

  function installAssetProxy() {
    patchUrlProperty(HTMLScriptElement.prototype, "src");
    patchUrlProperty(HTMLIFrameElement.prototype, "src");
    patchUrlProperty(HTMLImageElement.prototype, "src");
    const originalSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      const attr = String(name || "").toLowerCase();
      if ((attr === "src" || attr === "href") && (this instanceof HTMLScriptElement || this instanceof HTMLIFrameElement || this instanceof HTMLImageElement || (this instanceof HTMLLinkElement && attr === "href"))) {
        return originalSetAttribute.call(this, name, proxiedAsset(value));
      }
      return originalSetAttribute.call(this, name, value);
    };
    const originalFetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        const raw = typeof input === "string" ? input : input?.url;
        const next = proxiedAsset(raw);
        if (next && next !== raw) {
          if (typeof input === "string") return originalFetch.call(this, next, init);
          return originalFetch.call(this, new Request(next, input), init);
        }
      } catch {
        /* fall through */
      }
      return originalFetch.apply(this, arguments);
    };
    const originalOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      return originalOpen.call(this, method, proxiedAsset(url), ...rest);
    };
  }

  function collectMatches(root, selector) {
    const scope = root || document;
    const found = [];
    if (scope.matches?.(selector)) found.push(scope);
    scope.querySelectorAll?.(selector).forEach((node) => found.push(node));
    return found;
  }

  function rewriteDisqusFrames(root) {
    collectMatches(root, "iframe[src]").forEach((frame) => {
      const current = frame.getAttribute("src") || "";
      const raw = unwrapProxy(current);
      if (isSunoEmbedUrl(raw)) {
        if (current !== raw) frame.setAttribute("src", raw);
        return;
      }
      if (current.includes("/proxy?url=")) return;
      if (/disqus\.com|disq\.us|disquscdn\.com|platform\.twitter\.com|syndication\.twitter\.com/i.test(raw) || isBrowsable(raw) || shouldProxyAsset(raw)) {
        frame.setAttribute("src", proxyAsset(raw));
      } else if (raw && !raw.startsWith("about:") && !raw.startsWith("/proxy")) {
        try {
          const absolute = absolutize(raw);
          if (!isBrowsable(absolute) && !shouldProxyAsset(absolute)) {
            frame.setAttribute("data-s1p-blocked-frame", absolute);
            frame.setAttribute("src", "about:blank");
          }
        } catch {
          /* keep the original frame source */
        }
      }
    });
    collectMatches(root, "script[src]").forEach((script) => {
      const current = script.getAttribute("src") || "";
      if (!current || current.includes("/proxy?url=")) return;
      const next = proxiedAsset(current);
      if (next && next !== current) script.setAttribute("src", next);
    });
  }

  async function resolveEmbed(url) {
    const response = await fetch("/api/embed?url=" + encodeURIComponent(url));
    return response.json();
  }

  function mediaBox(info, originalUrl) {
    const wrap = document.createElement("div");
    wrap.className = "s1p-embed";
    wrap.setAttribute("data-s1p-embed", originalUrl);

    const bar = document.createElement("button");
    bar.type = "button";
    bar.className = "s1p-embed-toggle media-view-toggle";
    bar.textContent = "View";

    const body = document.createElement("div");
    body.className = "s1p-embed-body";
    const startOpen = settings.autoOpenEmbeds !== false;
    body.style.display = startOpen ? "block" : "none";
    bar.textContent = startOpen ? "Hide" : "View";
    wrap.classList.toggle("s1p-embed-collapsed", !startOpen);

    bar.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const hidden = body.style.display === "none";
      body.style.display = hidden ? "block" : "none";
      bar.textContent = hidden ? "Hide" : "View";
      wrap.classList.toggle("s1p-embed-collapsed", !hidden);
    });

    if (String(info.provider || "").startsWith("drive")) {
      body.appendChild(driveBadge());
    }

    if (info.provider === "twitter") {
      if (twitterApi?.mountTwitterCard) {
        body.appendChild(twitterApi.mountTwitterCard(document, info, originalUrl));
      } else {
        const card = document.createElement("div");
        card.className = "s1p-tweet-card";
        card.innerHTML = `<div class="s1p-tweet-author">${info.author || "X"}</div><div class="s1p-tweet-text">${info.text || ""}</div>`;
        const open = document.createElement("a");
        open.className = "s1p-open-x";
        open.href = info.tweetUrl || originalUrl;
        open.target = "_blank";
        open.rel = "noopener noreferrer";
        open.textContent = "Open in X";
        card.appendChild(open);
        body.appendChild(card);
      }
    } else if (info.provider === "suno") {
      if (sunoApi?.mountSunoPlayer) {
        body.appendChild(sunoApi.mountSunoPlayer(document, info, originalUrl));
      } else {
        const card = document.createElement("div");
        card.className = "s1p-suno-player";
        const name = document.createElement("div");
        name.className = "s1p-suno-title";
        name.textContent = info.title || "Suno song";
        card.appendChild(name);
        if (info.streamUrl && info.playable !== false && !info.fallback) {
          const audio = document.createElement("audio");
          audio.controls = true;
          audio.playsInline = true;
          audio.setAttribute("playsinline", "");
          audio.setAttribute("webkit-playsinline", "");
          audio.preload = "metadata";
          audio.src = info.streamUrl;
          audio.addEventListener("error", () => {
            if (!info.embedUrl || card.dataset.fallback === "1") return;
            card.dataset.fallback = "1";
            const iframe = document.createElement("iframe");
            iframe.className = "s1p-suno-embed";
            iframe.src = info.embedUrl;
            iframe.loading = "lazy";
            audio.replaceWith(iframe);
          });
          card.appendChild(audio);
        } else if (info.embedUrl) {
          const iframe = document.createElement("iframe");
          iframe.className = "s1p-suno-embed";
          iframe.src = info.embedUrl;
          iframe.loading = "lazy";
          card.appendChild(iframe);
        }
        body.appendChild(card);
      }
    } else if (info.provider === "drive-audio" || info.provider === "audio") {
      const card = document.createElement("div");
      card.className = "s1p-drive-audio";
      const name = document.createElement("div");
      name.className = "s1p-drive-name";
      name.textContent = info.filename || info.title || "Audio";
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.playsInline = true;
      audio.setAttribute("playsinline", "");
      audio.setAttribute("webkit-playsinline", "");
      audio.preload = "metadata";
      audio.src = info.streamUrl || info.embedUrl;
      card.appendChild(name);
      card.appendChild(audio);
      body.appendChild(card);
    } else if (info.provider === "drive-gif" || info.provider === "drive-image") {
      const img = document.createElement("img");
      img.src = info.streamUrl || info.embedUrl;
      img.alt = info.filename || "Drive image";
      img.loading = "lazy";
      img.className = "s1p-drive-image";
      img.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        openLightbox(img.src, img.alt);
      });
      body.appendChild(img);
    } else if (info.provider === "drive-video") {
      const video = document.createElement("video");
      video.src = info.streamUrl || info.embedUrl;
      video.controls = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.setAttribute("webkit-playsinline", "");
      video.preload = "metadata";
      video.addEventListener("error", () => {
        if (video.dataset.fallback === "1") return;
        video.dataset.fallback = "1";
        const iframe = document.createElement("iframe");
        iframe.src = info.previewUrl || originalUrl;
        iframe.allowFullscreen = true;
        iframe.loading = "lazy";
        video.replaceWith(iframe);
      });
      body.appendChild(video);
    } else if (info.direct && (info.provider === "image" || info.provider === "gif")) {
      const img = document.createElement("img");
      img.src = proxiedAsset(info.embedUrl);
      img.alt = "Embedded image";
      img.loading = "eager";
      img.decoding = "async";
      img.addEventListener("error", () => {
        if (img.dataset.fallback === "1") return;
        img.dataset.fallback = "1";
        img.src = info.embedUrl;
      });
      body.appendChild(img);
    } else if (info.direct && info.provider === "video") {
      const video = document.createElement("video");
      video.src = info.embedUrl;
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      body.appendChild(video);
    } else if (info.embedUrl) {
      const iframe = document.createElement("iframe");
      iframe.src = info.embedUrl;
      iframe.allowFullscreen = true;
      iframe.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
      iframe.loading = "lazy";
      iframe.referrerPolicy = "no-referrer-when-downgrade";
      body.appendChild(iframe);
      if (info.provider === "facebook" || info.provider === "instagram" || info.fallback) {
        const fallback = document.createElement("a");
        fallback.href = originalUrl;
        fallback.className = "s1p-embed-fallback";
        fallback.textContent = "Open original if the embed is blank";
        fallback.addEventListener("click", (event) => {
          event.preventDefault();
          post({ type: "media", url: originalUrl });
        });
        body.appendChild(fallback);
      }
    } else {
      const fallback = document.createElement("a");
      fallback.href = originalUrl;
      fallback.className = "s1p-embed-fallback";
      fallback.textContent = "Open media";
      body.appendChild(fallback);
    }

    wrap.appendChild(bar);
    wrap.appendChild(body);
    return wrap;
  }

  function disqusMediaToggles(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const found = [];
    scope.querySelectorAll("a, button, span, div").forEach((node) => {
      const text = String(node.textContent || "").trim();
      if (!/^(view|hide|show)$/i.test(text)) return;
      if (node.closest(".s1p-embed, .s1p-lmo-panel, .s1p-secret")) return;
      if (node.children.length > 2) return;
      found.push(node);
    });
    scope.querySelectorAll(".media-preview-toggle, .media-toggle, [data-action='show-media'], [data-role='media-toggle']").forEach((node) => {
      if (!found.includes(node)) found.push(node);
    });
    return found;
  }

  function revealHiddenMedia(scope) {
    if (settings.autoOpenEmbeds === false) return;
    const root = scope && scope.querySelectorAll ? scope : document;
    root.querySelectorAll(".post-media, .media-container, .media-preview, [class*='post-media'], [data-role='media']").forEach((box) => {
      box.querySelectorAll("[hidden], .hidden").forEach((node) => {
        if (node.closest(".s1p-lmo-panel, .s1p-secret")) return;
        node.hidden = false;
        node.removeAttribute("hidden");
        node.classList.remove("hidden");
        if (node.style.display === "none") node.style.display = "";
      });
    });
  }

  function scanDisqusMedia(root) {
    const toggles = disqusMediaToggles(root);
    toggles.forEach((toggle) => {
      toggle.classList.add("s1p-disqus-view");
    });
    revealHiddenMedia(root);
    document.querySelectorAll(".s1p-embed").forEach((wrap) => {
      const body = wrap.querySelector(".s1p-embed-body");
      const bar = wrap.querySelector(".s1p-embed-toggle");
      if (!body || !bar) return;
      const mediaHost = wrap.closest(".post-media, .media-container, .media-preview");
      if (mediaHost && wrap.parentElement === mediaHost) {
        mediaHost.insertAdjacentElement("afterend", wrap);
      }
      if (settings.autoOpenEmbeds === false) return;
      if (body.style.display === "none") {
        body.style.display = "block";
        bar.textContent = "Hide";
        wrap.classList.remove("s1p-embed-collapsed");
      }
    });
  }

  function repairCommentImages(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll("img").forEach((img) => {
      const lazy = img.getAttribute("data-src") || img.getAttribute("data-lazy-src") || img.getAttribute("data-original");
      if (lazy && (!img.getAttribute("src") || img.getAttribute("src").startsWith("data:"))) {
        img.setAttribute("src", proxiedAsset(lazy));
      }
      const src = img.getAttribute("src") || "";
      if (src && shouldProxyAsset(unwrapProxy(src) || src) && !src.includes("/proxy?url=")) {
        img.setAttribute("src", proxiedAsset(src));
      }
      if (img.getAttribute("loading") === "lazy") img.setAttribute("loading", "eager");
    });
  }

  async function enhanceLink(anchor) {
    if (!settings.autoEmbed || seenEmbeds.has(anchor) || anchor.closest(".s1p-embed, .s1p-embed-fallback")) return;
    const href = cleanTweetUrl(unwrapDisqusRedirect(unwrapProxy(anchor.getAttribute("href") || anchor.href || "")));
    if (!href || !looksLikeMedia(href)) return;
    seenEmbeds.add(anchor);
    try {
      const info = await resolveEmbed(href);
      if (!info || !info.ok) return;
      const comment = anchor.closest(".post, .comment, [data-role='post']") || document;
      const already = [...comment.querySelectorAll(".s1p-embed")].some((node) => node.getAttribute("data-s1p-embed") === href);
      if (already) return;
      const host = anchor.closest(".post-media, .media-container, .media-preview") || anchor;
      if (host.nextElementSibling && host.nextElementSibling.classList?.contains("s1p-embed")) return;
      if (anchor.nextElementSibling && anchor.nextElementSibling.classList?.contains("s1p-embed")) return;
      host.insertAdjacentElement("afterend", mediaBox(info, href));
    } catch {
      /* ignore embed failures */
    }
  }

  function scanEmbeds(root) {
    if (isSunoPage()) return;
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll("a[href]").forEach((anchor) => {
      enhanceLink(anchor);
    });
    scanDisqusMedia(scope);
    repairCommentImages(scope);
  }

  function authorName(node) {
    const author =
      node.querySelector?.("[data-username], .author a, .post-header .author, .username, [class*='author']") ||
      null;
    if (!author) return "";
    return (
      author.getAttribute("data-username") ||
      author.textContent ||
      ""
    )
      .trim()
      .replace(/\s+/g, " ");
  }

  function applyPeopleRules() {
    const posts = document.querySelectorAll(
      ".post, .comment, [data-role='post'], article, li[id*='post'], .forum-post, .thread-post"
    );
    posts.forEach((post) => {
      const name = authorName(post);
      if (!name) return;
      const muted = settings.mutes.some((entry) => entry.toLowerCase() === name.toLowerCase());
      post.classList.toggle("s1p-muted", muted);
      const color = settings.highlights[name] || settings.highlights[name.toLowerCase()];
      if (color) {
        post.classList.add("s1p-highlight");
        post.style.setProperty("--s1p-highlight", color);
        let badge = post.querySelector(".s1p-badge");
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "s1p-badge";
          const header = post.querySelector(".author, .post-header, header") || post;
          header.appendChild(badge);
        }
        badge.textContent = name;
        badge.style.background = color;
      }
    });
  }

  function applyCompact() {
    document.documentElement.classList.toggle("s1p-compact", !!settings.compact);
  }

  function jumpToNewest() {
    const candidates = [
      ...document.querySelectorAll(".post, .comment, [data-role='post'], .thread-post, article"),
    ];
    const last = candidates[candidates.length - 1];
    if (last) last.scrollIntoView({ behavior: "smooth", block: "end" });
    else window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    post({ type: "jumped" });
  }

  function relayCommentHash() {
    const hash = location.hash || "";
    if (!/(comment|reply|edit|report)-\d+/i.test(hash)) return;
    document.querySelectorAll("iframe[src*='embed%2Fcomments'], iframe[src*='embed/comments']").forEach((frame) => {
      if (/ads-iframe|taboola/i.test(frame.src || "")) return;
      try {
        const win = frame.contentWindow;
        if (!win) return;
        win.postMessage(JSON.stringify({ scope: "host", name: "window.hashchange", data: hash }), "*");
        const postId = (hash.match(/(?:comment|reply|edit|report)-(\d+)/i) || [])[1];
        const target = postId && win.document?.getElementById("post-" + postId);
        if (target) target.scrollIntoView({ block: "center" });
      } catch {
        /* lounge may still be loading */
      }
    });
  }

  function scheduleCommentHashRelay() {
    relayCommentHash();
    [800, 2000, 4500, 8000].forEach((delay) => setTimeout(relayCommentHash, delay));
  }

  function revealDisqusHome() {
    if (!/disqus\.com\/home\//i.test(currentLogicalUrl())) return;
    document.body?.classList.remove("home-drawer");
    document.querySelectorAll(".viewport").forEach((node) => {
      node.style.visibility = "visible";
      node.style.opacity = "1";
      node.style.pointerEvents = "";
      node.removeAttribute("data-s1p-hijack");
    });
  }

  function stripFrameLocks() {
    document.querySelectorAll('meta[http-equiv]').forEach((meta) => {
      const equiv = String(meta.getAttribute("http-equiv") || "").toLowerCase();
      if (equiv === "content-security-policy" || equiv === "x-frame-options") meta.remove();
    });
  }

  function isDisqusCommentsPage() {
    const logical = currentLogicalUrl();
    return /(?:disqus\.com)?\/embed\/comments/i.test(`${logical} ${location.pathname}`) || /embed%2Fcomments/i.test(logical);
  }

  function injectStyles() {
    if (document.getElementById("s1p-inject-style")) return;
    const style = document.createElement("style");
    style.id = "s1p-inject-style";
    const pageOverflowCss = isDisqusCommentsPage()
      ? `html, body, html.s1p-disqus-embed, html.s1p-disqus-embed body {
        max-width: 100% !important;
        overflow: visible !important;
        overflow-x: visible !important;
        overflow-y: visible !important;
        height: auto !important;
        max-height: none !important;
        position: static !important;
      }`
      : `html, body { max-width: 100% !important; overflow-x: hidden !important; }`;
    style.textContent = `
      ${pageOverflowCss}
      body.home-drawer .viewport, body.home-drawer .container-page .viewport {
        visibility: visible !important;
        opacity: 1 !important;
      }
      img, video, iframe, table, .wp-block-image, .entry-content { max-width: 100% !important; }
      iframe[src*="embed%2Fcomments"], iframe[src*="disqus.com/embed"], iframe[src*="disqus.com%2Fembed%2Fcomments"], iframe.disqus, iframe[title="Disqus comments"] {
        min-height: 240px !important;
        width: 100% !important;
        max-height: none !important;
        overflow: hidden !important;
      }
      iframe[src*="ads-iframe"], iframe[src*="ads%2Diframe"], iframe[src*="taboola"], .s1p-sponsored-collapsed { display: none !important; height: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; }
      img, video { height: auto; }
      .s1p-embed { margin: 8px 0 12px; border: 1px solid #2a3144; border-radius: 12px; overflow: hidden; background: #0d1018; }
      .s1p-embed-toggle { width: auto; border: 0; background: transparent; color: #2e9fff; font: 700 12px/1.2 -apple-system, sans-serif; padding: 6px 10px; text-align: left; cursor: pointer; }
      .s1p-disqus-view { color: #2e9fff !important; }
      .s1p-open-x { display: inline-flex; margin: 8px 10px 10px; min-height: 32px; align-items: center; padding: 0 12px; border-radius: 999px; background: #1d9bf0; color: #fff !important; font: 800 12px/1 -apple-system, sans-serif; text-decoration: none; }
      .s1p-tweet-card { display: grid; gap: 8px; padding: 12px; background: #121722; color: #eef2e8; }
      .s1p-tweet-kicker { color: #9ad0ff; font: 800 10px/1.2 -apple-system, sans-serif; letter-spacing: .04em; text-transform: uppercase; }
      .s1p-tweet-author { font: 800 14px/1.3 -apple-system, sans-serif; }
      .s1p-tweet-text { font: 500 13px/1.4 -apple-system, sans-serif; white-space: pre-wrap; }
      .s1p-tweet-media { display: block; width: 100%; max-height: 280px; object-fit: cover; }
      .s1p-embed-body iframe, .s1p-embed-body video, .s1p-embed-body img { display: block; width: 100%; max-width: 100%; border: 0; background: #000; }
      .s1p-embed-body iframe { aspect-ratio: 16 / 9; min-height: 220px; }
      .s1p-embed-body img { height: auto; }
      .s1p-drive-audio { padding: 10px; background: #121722; }
      .s1p-drive-name { color: #b6ff3b; font: 700 12px/1.3 -apple-system, sans-serif; margin-bottom: 8px; }
      .s1p-drive-audio audio { width: 100%; }
      .s1p-drive-badge { display: inline-flex; align-items: center; margin: 8px 10px 0; padding: 2px 7px; border-radius: 999px; background: #1a73e8; color: #fff; font: 800 10px/1.4 -apple-system, sans-serif; }
      .s1p-drive-image { cursor: zoom-in; background: #000; }
      .s1p-lightbox { position: fixed; inset: 0; z-index: 2147483000; background: rgba(0,0,0,.88); display: flex; align-items: center; justify-content: center; padding: 16px; }
      .s1p-lightbox img { max-width: 100%; max-height: 100%; object-fit: contain; }
      .s1p-ad-shell { position: relative; margin: 8px 0; transition: transform .22s ease, opacity .22s ease, max-height .22s ease; touch-action: pan-y; }
      .s1p-ad-shell.s1p-ad-gone { transform: translateX(110%); opacity: 0; max-height: 0; margin: 0; overflow: hidden; pointer-events: none; }
      .s1p-ad-close { position: absolute; top: 4px; right: 4px; z-index: 6; width: 28px; height: 28px; border: 0; border-radius: 999px; background: rgba(8,10,16,.82); color: #fff; font: 700 16px/28px sans-serif; }
      .s1p-ad-shield { position: absolute; inset: 0; z-index: 5; background: transparent; touch-action: pan-y; }
      .s1p-ad-open { position: absolute; left: 8px; bottom: 8px; z-index: 6; border: 0; border-radius: 999px; background: #1a73e8; color: #fff; font: 700 11px/1 sans-serif; padding: 7px 10px; }
      .s1p-ad-armed .s1p-ad-shield { display: none; }
      .s1p-ad-confirm .s1p-ad-open { background: #b45309; }
      .s1p-embed-fallback { display: block; padding: 8px 10px; color: #9ad0ff; font: 12px/1.3 -apple-system, sans-serif; }
      .s1p-muted { opacity: 0.28; filter: grayscale(0.4); max-height: 3.2em; overflow: hidden; }
      .s1p-highlight { outline: 2px solid var(--s1p-highlight, #b6ff3b); outline-offset: 2px; border-radius: 8px; }
      .s1p-badge { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 999px; color: #08100a; font: 700 10px/1.4 -apple-system, sans-serif; }
      html.s1p-compact body { font-size: 14px !important; line-height: 1.35 !important; }
      html.s1p-compact .post, html.s1p-compact .comment, html.s1p-compact article { margin: 0 0 6px !important; padding: 6px !important; }
      html.s1p-compact img { max-height: 180px; object-fit: contain; }
      #cmplz-cookiebanner-container { pointer-events: none; }
      .cmplz-cookiebanner.cmplz-show, .cmplz-manage-consent, #cmplz-manage-consent {
        pointer-events: auto;
        max-height: min(42vh, 320px) !important;
        overflow: auto !important;
      }
      .s1p-ad-collapsed, .s1p-ad-collapsed * { display: none !important; height: 0 !important; min-height: 0 !important; max-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; overflow: hidden !important; aspect-ratio: auto !important; }
      ${chatFxApi?.chatFxCss?.() || ""}
      ${composerApi?.composerToolsCss?.() || ""}
      ${sunoApi?.sunoPlayerCss?.() || ""}
      .s1p-suno-player { display: grid; grid-template-columns: 64px 1fr; gap: 10px; padding: 10px; background: #121722; }
      .s1p-suno-cover { width: 64px; height: 64px; object-fit: cover; border-radius: 10px; background: #0b0e16; }
      .s1p-suno-title { color: #eef2e8; font: 800 13px/1.3 -apple-system, sans-serif; }
      .s1p-suno-player audio, .s1p-suno-embed { width: 100%; }
      .s1p-suno-embed { display: block; width: 100% !important; max-width: 100%; height: 220px; min-height: 180px; border: 0; background: #000; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  document.addEventListener(
    "click",
    (event) => {
      const anchor = event.target.closest && event.target.closest("a[href]");
      if (!anchor) return;
      const hrefAttr = anchor.getAttribute("href") || "";
      if (!hrefAttr || hrefAttr.startsWith("#") || hrefAttr.toLowerCase().startsWith("javascript:")) return;
      const raw = cleanTweetUrl(unwrapDisqusRedirect(unwrapProxy(hrefAttr)));
      if (!raw || raw.startsWith("#") || raw.startsWith("javascript:")) return;
      if (anchor.classList?.contains("s1p-open-x") || anchor.closest?.(".s1p-open-x")) return;
      const absolute = absolutize(raw);
      if (isTwitterAppTrap(absolute) || isTwitterAppTrap(raw)) {
        event.preventDefault();
        event.stopPropagation();
        const https = twitterIntentToHttps(absolute) || twitterIntentToHttps(raw);
        if (https) post({ type: "open-tab", url: https });
        return;
      }
      if (isBrowsable(absolute)) {
        event.preventDefault();
        event.stopPropagation();
        if (/\/(?:status(?:es)?|i\/status)\/\d+/i.test(absolute) && isTwitterHost(new URL(absolute).hostname.toLowerCase())) {
          post({ type: "open-external", url: absolute });
          return;
        }
        const blank = String(anchor.getAttribute("target") || "").toLowerCase() === "_blank";
        post({
          type: blank || shouldOpenDisqusLoginTab(absolute) || shouldOpenOffArticleTab(absolute) ? "open-tab" : "navigate",
          url: absolute,
        });
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (looksLikeMedia(absolute)) post({ type: "media", url: absolute });
      else post({ type: "blocked", url: absolute, background: false });
    },
    true
  );

  document.addEventListener(
    "submit",
    (event) => {
      const form = event.target;
      if (!form || !form.getAttribute) return;
      const action = unwrapProxy(form.getAttribute("action") || currentLogicalUrl());
      const absolute = absolutize(action);
      if (!isBrowsable(absolute)) {
        event.preventDefault();
        post({ type: "blocked", url: absolute, background: false });
      }
    },
    true
  );

  function fallbackIsDisqusCommentsFrame(frame) {
    if (!frame || String(frame.tagName || "").toLowerCase() !== "iframe") return false;
    const blob = `${frame.id || ""} ${frame.title || ""} ${frame.className || ""} ${frame.getAttribute?.("src") || frame.src || ""}`;
    if (/ads-iframe|ads%2Diframe|taboola/i.test(blob)) return false;
    return /embed(?:%2F|\/)comments|disqus\.com(?:%2F|\/)embed|iframe\.disqus|Disqus comments/i.test(blob) || (/^dsq-app/i.test(frame.id || "") && /disqus/i.test(blob));
  }

  function reportDisqusEmbedHeight() {
    if (!isDisqusCommentsPage()) return;
    disqusFrameApi?.unlockDisqusEmbedDocument?.(document);
    const height = disqusFrameApi?.measureDocumentHeight?.(document) || Math.ceil(Math.max(document.documentElement?.scrollHeight || 0, document.body?.scrollHeight || 0));
    if (height < 80) return;
    const payload = { source: "sh1tp0st3r-inject", type: "disqus-embed-height", height };
    try {
      window.parent?.postMessage(payload, "*");
    } catch {
      /* parent can be unavailable */
    }
    try {
      if (window.top && window.top !== window.parent) window.top.postMessage(payload, "*");
    } catch {
      /* top can be unavailable */
    }
  }

  function syncDisqusThreadFrames(root) {
    const scope = root && root.querySelectorAll ? root : document;
    if (disqusFrameApi?.syncDisqusCommentsFrames) {
      disqusFrameApi.syncDisqusCommentsFrames(scope);
    } else {
      scope.querySelectorAll?.("iframe").forEach((frame) => {
        if (!fallbackIsDisqusCommentsFrame(frame)) return;
        try {
          const doc = frame.contentDocument;
          const height = Math.ceil(Math.max(doc?.documentElement?.scrollHeight || 0, doc?.body?.scrollHeight || 0));
          if (height >= 160) {
            frame.style.setProperty("height", `${height}px`, "important");
            frame.style.setProperty("min-height", `${height}px`, "important");
            frame.style.setProperty("max-height", "none", "important");
          }
        } catch {
          /* frame still loading */
        }
      });
    }
    reportDisqusEmbedHeight();
  }

  function scheduleDisqusFrameSync() {
    if (disqusFrameSyncTimer) return;
    disqusFrameSyncTimer = window.setTimeout(() => {
      disqusFrameSyncTimer = 0;
      syncDisqusThreadFrames(document);
    }, 50);
  }

  function bindDisqusThreadSync() {
    if (window.__s1pDisqusFrameBound) {
      scheduleDisqusFrameSync();
      return;
    }
    window.__s1pDisqusFrameBound = true;
    if (isDisqusCommentsPage()) {
      document.documentElement.classList.add("s1p-disqus-embed");
      disqusFrameApi?.unlockDisqusEmbedDocument?.(document);
      const report = () => {
        disqusFrameApi?.unlockDisqusEmbedDocument?.(document);
        reportDisqusEmbedHeight();
      };
      let embedReportTimer = 0;
      const scheduleReport = () => {
        if (embedReportTimer) return;
        embedReportTimer = window.setTimeout(() => {
          embedReportTimer = 0;
          report();
        }, 60);
      };
      window.addEventListener("load", scheduleReport);
      window.addEventListener("resize", scheduleReport);
      window.visualViewport?.addEventListener("resize", scheduleReport);
      document.addEventListener("focusin", () => setTimeout(scheduleReport, 60));
      document.addEventListener("focusout", () => setTimeout(scheduleReport, 60));
      const embedObserver = new MutationObserver(scheduleReport);
      embedObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
    document.querySelectorAll("iframe").forEach((frame) => {
      if (!fallbackIsDisqusCommentsFrame(frame) && !disqusFrameApi?.isDisqusCommentsFrame?.(frame)) return;
      frame.addEventListener("load", scheduleDisqusFrameSync);
    });
    window.addEventListener("message", (event) => {
      const data = event.data || {};
      if (data.source !== "sh1tp0st3r-inject" || data.type !== "disqus-embed-height") return;
      const height = Number(data.height) || 0;
      document.querySelectorAll("iframe").forEach((frame) => {
        try {
          if (frame.contentWindow !== event.source) return;
          if (disqusFrameApi?.applyDisqusFrameHeight) disqusFrameApi.applyDisqusFrameHeight(frame, height);
          else if (height >= 160) {
            frame.style.setProperty("height", `${height}px`, "important");
            frame.style.setProperty("min-height", `${height}px`, "important");
          }
        } catch {
          /* ignore */
        }
      });
    });
    let ticks = 0;
    disqusFramePoll = window.setInterval(() => {
      ticks += 1;
      syncDisqusThreadFrames(document);
      if (ticks === 40) {
        window.clearInterval(disqusFramePoll);
        disqusFramePoll = window.setInterval(() => syncDisqusThreadFrames(document), 1200);
      }
    }, 400);
    scheduleDisqusFrameSync();
  }

  window.addEventListener("message", (event) => {
    const data = event.data || {};
    if (data.source !== "sh1tp0st3r-shell") return;
    if (data.type === "settings") {
      Object.assign(settings, data.settings || {});
      applyCompact();
      applyPeopleRules();
      if (chatFxApi?.setChatFxLoopInterval) chatFxApi.setChatFxLoopInterval(settings.chatFxLoopSec || 10);
      scanEmbeds(document);
      scanAds(document);
      scanChatFx(document);
      scanSecrets(document);
      scanComposerUi(document);
      scheduleDisqusFrameSync();
      forwardToFrames(data);
    }
    if (data.type === "jump-newest") jumpToNewest();
    if (data.type === "rescan") {
      rewriteDisqusFrames(document);
      scanEmbeds(document);
      scanAds(document);
      neutralizeHijacks();
      applyPeopleRules();
      scanChatFx(document);
      scanSecrets(document);
      scanComposerUi(document);
      scheduleDisqusFrameSync();
      forwardToFrames(data);
    }
    if (data.type === "insert-composer" && data.text) {
      insertIntoComposer(data.text, data.composerId);
      forwardToFrames(data);
    }
    if (data.type === "composer-action") {
      handleComposerAction(data);
      forwardToFrames(data);
    }
    if (data.type === "play-voice" && data.action && voiceApi) {
      voiceApi.playVoiceAction(data.action);
    }
    if (data.type === "encrypt-composer") {
      encryptComposerInPlace();
      forwardToFrames(data);
    }
    if (data.type === "fill-login") {
      fillDisqusLogin(data);
      forwardToFrames(data);
    }
    if (data.type === "disqus-logout") {
      clearDisqusBrowserSession();
      forwardToFrames(data);
    }
  });

  function forwardToFrames(data) {
    document.querySelectorAll("iframe").forEach((frame) => {
      try {
        frame.contentWindow?.postMessage(data, "*");
      } catch {
        /* nested frame */
      }
    });
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.matches?.('meta[http-equiv]')) stripFrameLocks();
        rewriteDisqusFrames(node);
        scanEmbeds(node);
        repairCommentImages(node);
        scanDisqusMedia(node);
        scanAds(node);
        scanChatFx(node);
        scanSecrets(node);
      scanComposerUi(node);
        superApi?.syncSharedSuperUpvotes?.(node);
        if (node.matches?.("iframe") || node.querySelector?.("iframe")) scheduleDisqusFrameSync();
      });
    }
    applyPeopleRules();
    neutralizeHijacks();
    revealDisqusHome();
    relayCommentHash();
    scheduleDisqusFrameSync();
  });
  window.addEventListener("hashchange", relayCommentHash);

  function insertIntoComposer(text, composerId) {
    if (composerApi) {
      const result = composerApi.applyComposerAction(composerId || composerApi.getActiveComposer()?.id, "insert", { text });
      if (result?.ok) {
        post({ type: "inserted", ok: true, composerId: result.composerId });
        return true;
      }
    }
    const node = composerNode();
    if (!node) return false;
    node.focus();
    if (node.isContentEditable) {
      node.textContent = `${node.textContent || ""}${node.textContent ? " " : ""}${text}`;
      node.dispatchEvent(new InputEvent("input", { bubbles: true }));
    } else {
      const start = node.selectionStart || node.value.length;
      const next = `${node.value.slice(0, start)}${node.value ? " " : ""}${text}${node.value.slice(start)}`;
      node.value = next;
      node.dispatchEvent(new Event("input", { bubbles: true }));
    }
    post({ type: "inserted", ok: true });
    return true;
  }

  function composerHandlers() {
    return {
      onAction(detail) {
        if (detail.action === "drive") {
          post({ type: "composer-drive", composerId: detail.composerId });
          return;
        }
        if (detail.action === "secret") {
          toggleComposerSecret(detail.composerId);
          return;
        }
        if (detail.action === "meme") {
          post({ type: "composer-meme", composerId: detail.composerId });
        }
      },
    };
  }

  function scanComposerUi(root) {
    if (!composerApi) return;
    composerApi.scanComposerTools(root && root.querySelectorAll ? root : document, composerHandlers());
  }

  async function handleComposerAction(data) {
    if (!composerApi) return;
    if (data.action === "insert" && data.text) {
      insertIntoComposer(data.text, data.composerId);
    }
  }

  function driveBadge() {
    const badge = document.createElement("span");
    badge.className = "s1p-drive-badge";
    badge.textContent = "Drive";
    return badge;
  }

  function openLightbox(src, alt) {
    const existing = document.querySelector(".s1p-lightbox");
    if (existing) existing.remove();
    const box = document.createElement("div");
    box.className = "s1p-lightbox";
    box.appendChild(driveBadge());
    const img = document.createElement("img");
    img.src = src;
    img.alt = alt || "Drive image";
    box.appendChild(img);
    box.addEventListener("click", () => box.remove());
    document.body.appendChild(box);
  }

  const AD_SELECTOR = [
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
  ].join(",");

  function isOurUi(node) {
    return Boolean(node.closest && node.closest(".s1p-embed, .s1p-ad-shell, .s1p-lightbox, .s1p-drive-badge"));
  }

  function isConsentUi(node) {
    if (!node || node === document.body || node === document.documentElement) return false;
    const banner = node.closest?.(
      "#cmplz-cookiebanner-container, .cmplz-cookiebanner, .cmplz-manage-consent, #cmplz-manage-consent, .cmplz-blocked-content-container, .cc-window, .cookie-banner, .cookie-consent, #cookie-notice, #cookie-law-info-bar"
    );
    if (banner && banner !== document.body && banner !== document.documentElement) return true;
    const self = `${node.id || ""} ${typeof node.className === "string" ? node.className : ""}`;
    return /cmplz-cookiebanner|cmplz-manage-consent|cookie-banner|cookie-consent|cookie-notice/i.test(self);
  }

  function dismissAd(shell) {
    shell.classList.add("s1p-ad-gone");
    setTimeout(() => {
      shell.style.display = "none";
    }, 240);
  }

  function wrapAd(node) {
    if (!node || node.nodeType !== 1 || isOurUi(node) || node.dataset.s1pAd === "1") return;
    if (node === document.body || node === document.documentElement) return;
    if (node.closest && node.closest(".s1p-ad-shell")) return;
    if (isConsentUi(node)) return;
    if (/disqus/i.test(node.src || node.id || "")) return;
    node.dataset.s1pAd = "1";
    const shell = document.createElement("div");
    shell.className = "s1p-ad-shell";
    node.parentNode.insertBefore(shell, node);
    shell.appendChild(node);

    const close = document.createElement("button");
    close.type = "button";
    close.className = "s1p-ad-close";
    close.setAttribute("aria-label", "Dismiss ad");
    close.textContent = "×";
    close.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      dismissAd(shell);
    });

    const shield = document.createElement("div");
    shield.className = "s1p-ad-shield";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "s1p-ad-open";
    open.textContent = "Open Ad";

    let startX = 0;
    let startY = 0;
    let dragging = false;
    let confirmUntil = 0;
    let armedUntil = 0;
    let armTimer = 0;

    function resetOpen() {
      shell.classList.remove("s1p-ad-armed", "s1p-ad-confirm");
      confirmUntil = 0;
      armedUntil = 0;
      open.textContent = "Open Ad";
      clearTimeout(armTimer);
    }

    function arm() {
      shell.classList.add("s1p-ad-armed");
      shell.classList.remove("s1p-ad-confirm");
      armedUntil = Date.now() + 5000;
      open.textContent = "Tap ad to open";
      clearTimeout(armTimer);
      armTimer = setTimeout(resetOpen, 5000);
    }

    shield.addEventListener("pointerdown", (event) => {
      startX = event.clientX;
      startY = event.clientY;
      dragging = true;
    });
    shield.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
        shell.style.transform = `translateX(${dx}px)`;
        shell.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / 220));
      }
    });
    function endSwipe(event) {
      if (!dragging) return;
      dragging = false;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      shell.style.transform = "";
      shell.style.opacity = "";
      if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy)) dismissAd(shell);
    }
    shield.addEventListener("pointerup", endSwipe);
    shield.addEventListener("pointercancel", () => {
      dragging = false;
      shell.style.transform = "";
      shell.style.opacity = "";
    });
    shield.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });

    open.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (shell.classList.contains("s1p-ad-armed") && Date.now() < armedUntil) {
        resetOpen();
        return;
      }
      if (shell.classList.contains("s1p-ad-confirm") && Date.now() < confirmUntil) {
        arm();
        return;
      }
      shell.classList.add("s1p-ad-confirm");
      confirmUntil = Date.now() + 4000;
      open.textContent = "Confirm Open Ad";
      clearTimeout(armTimer);
      armTimer = setTimeout(resetOpen, 4000);
    });

    shell.appendChild(shield);
    shell.appendChild(open);
    shell.appendChild(close);
  }

  function collapseAdTree(node) {
    if (!node || node.nodeType !== 1) return;
    if (node === document.body || node === document.documentElement) return;
    const ident = `${node.id || ""} ${node.src || ""} ${node.title || ""}`;
    if (/disqus_thread|embed(?:%2F|\/)comments|dsq-app/i.test(ident) && !/ads-iframe|ads%2Diframe|taboola/i.test(ident)) return;
    if (/^dsq-app/i.test(node.id || "") && !/ads-iframe|taboola/i.test(node.src || "")) return;
    node.classList.add("s1p-ad-collapsed");
    node.setAttribute("data-s1p-ad-removed", "1");
    node.style.setProperty("display", "none", "important");
    node.style.setProperty("height", "0", "important");
    node.style.setProperty("min-height", "0", "important");
    node.style.setProperty("margin", "0", "important");
    node.style.setProperty("padding", "0", "important");
    let parent = node.parentElement;
    while (parent && parent !== document.body && parent !== document.documentElement) {
      if (parent.querySelector?.("#disqus_thread, article, .entry-content, .post, .comment, img, video, .s1p-embed, iframe[src*='embed%2Fcomments'], iframe[id^='dsq-app']")) break;
      const text = String(parent.textContent || "").replace(/\s+/g, " ").trim();
      if (text && text.length > 48 && !/sponsored|advertisement|open ad/i.test(text)) break;
      parent.classList.add("s1p-ad-collapsed");
      parent.setAttribute("data-s1p-ad-removed", "1");
      parent.style.setProperty("display", "none", "important");
      parent.style.setProperty("height", "0", "important");
      parent.style.setProperty("min-height", "0", "important");
      parent.style.setProperty("margin", "0", "important");
      parent.style.setProperty("padding", "0", "important");
      parent = parent.parentElement;
    }
  }

  function collapseSponsoredSlots(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll?.("iframe[src], [data-role='injection'], .advertisement, [class*='sponsored']").forEach((node) => {
      const blob = `${node.id || ""} ${node.className || ""} ${node.getAttribute?.("src") || ""} ${node.textContent || ""}`;
      if (/ads-iframe|ads%2Diframe|taboola|sponsored/i.test(blob) && !/embed(?:%2F|\/)comments/i.test(blob)) {
        collapseAdTree(node);
        node.classList.add("s1p-sponsored-collapsed");
      }
    });
    scope.querySelectorAll?.("*").forEach((node) => {
      if (node.children.length) return;
      if (/^\s*sponsored\s*$/i.test(node.textContent || "")) {
        collapseAdTree(node.parentElement || node);
      }
    });
  }

  function scanAds(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const nodes = [];
    if (scope.matches && scope.matches(AD_SELECTOR)) nodes.push(scope);
    scope.querySelectorAll?.(AD_SELECTOR).forEach((node) => nodes.push(node));
    scope.querySelectorAll?.("iframe[src]").forEach((frame) => {
      if (/taboola|ads-iframe|doubleclick|googlesyndication|adnxs|outbrain/i.test(frame.getAttribute("src") || "")) nodes.push(frame);
    });
    collapseSponsoredSlots(scope);
    if (settings.removeAds) {
      nodes.forEach(collapseAdTree);
      return;
    }
    nodes.forEach(wrapAd);
  }

  function neutralizeHijacks() {
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    document.querySelectorAll("body *").forEach((el) => {
      if (isOurUi(el)) return;
      if (el.matches?.(".viewport, .container-page, #container-page, .home-drawer")) return;
      const style = getComputedStyle(el);
      if (style.position !== "fixed" && style.position !== "sticky") return;
      const rect = el.getBoundingClientRect();
      const coversMost = rect.width >= vw * 0.85 && rect.height >= vh * 0.7;
      const invisible = Number(style.opacity) < 0.08 || style.backgroundColor === "rgba(0, 0, 0, 0)" || style.backgroundColor === "transparent";
      if (isConsentUi(el)) return;
      if (coversMost && (invisible || Number(style.zIndex) >= 999)) {
        el.style.pointerEvents = "none";
        el.setAttribute("data-s1p-hijack", "overlay");
      }
      const adBar =
        rect.height > 28 &&
        rect.height < 140 &&
        rect.width >= vw * 0.7 &&
        (rect.bottom > vh - 8 || rect.top < 8) &&
        (el.matches?.(AD_SELECTOR) || el.querySelector?.(AD_SELECTOR));
      if (adBar) wrapAd(el);
    });
  }

  function interceptExternal(url, { newTab = false } = {}) {
    const target = String(url || "");
    if (!target || target === "about:blank") return true;
    if (isTwitterAppTrap(target)) {
      const https = twitterIntentToHttps(target);
      if (https) post({ type: "open-tab", url: https });
      return true;
    }
    try {
      const absolute = new URL(target, currentLogicalUrl()).href;
      if (isBrowsable(absolute)) {
        post({
          type: newTab || shouldOpenDisqusLoginTab(absolute) || shouldOpenOffArticleTab(absolute) ? "open-tab" : "navigate",
          url: absolute,
        });
        return true;
      }
      if (looksLikeMedia(absolute)) post({ type: "media", url: absolute });
      else post({ type: "blocked", url: absolute, background: !newTab });
      return true;
    } catch {
      post({ type: "blocked", url: target, background: true });
      return true;
    }
  }

  function makePopupProxy() {
    const proxy = {
      closed: false,
      opener: window,
      close() {
        proxy.closed = true;
        post({ type: "close-popup" });
      },
      focus() {},
      blur() {},
      postMessage() {},
    };
    const locationObj = {
      assign(url) {
        locationObj.href = url;
      },
      replace(url) {
        locationObj.href = url;
      },
      toString() {
        return locationObj.href;
      },
    };
    let href = "about:blank";
    Object.defineProperty(locationObj, "href", {
      configurable: true,
      get() {
        return href;
      },
      set(url) {
        href = String(url || "about:blank");
        if (href && href !== "about:blank") interceptExternal(href, { newTab: true });
      },
    });
    Object.defineProperty(proxy, "location", {
      configurable: true,
      get() {
        return locationObj;
      },
      set(url) {
        locationObj.href = url;
      },
    });
    return proxy;
  }

  function proxiedNavigationTarget(url) {
    if (!url || url === "about:blank") return "";
    if (String(url).startsWith("#")) return "";
    if (isTwitterAppTrap(url)) return twitterIntentToHttps(url) || "";
    try {
      const absolute = new URL(String(url || ""), currentLogicalUrl()).href;
      if (absolute.startsWith(location.origin)) return "";
      if (isBrowsable(absolute) || shouldProxyAsset(absolute)) return proxyAsset(absolute);
    } catch {
      return "";
    }
    return "";
  }

  function guardPopups() {
    if (window.__s1pNavGuarded) return;
    window.__s1pNavGuarded = true;
    window.open = function (url) {
      const target = String(url || "");
      if (!target || target === "about:blank") return makePopupProxy();
      interceptExternal(target, { newTab: true });
      return makePopupProxy();
    };
    try {
      const assign = Location.prototype.assign;
      const replace = Location.prototype.replace;
      Location.prototype.assign = function (url) {
        if (isTwitterAppTrap(url)) return interceptExternal(url);
        const proxied = proxiedNavigationTarget(url);
        if (proxied) return assign.call(this, proxied);
        const absolute = new URL(String(url || ""), currentLogicalUrl()).href;
        if (isBrowsable(absolute) || absolute.startsWith(location.origin) || String(url || "").startsWith("#")) {
          return assign.call(this, url);
        }
        interceptExternal(absolute);
      };
      Location.prototype.replace = function (url) {
        if (isTwitterAppTrap(url)) return interceptExternal(url);
        const proxied = proxiedNavigationTarget(url);
        if (proxied) return replace.call(this, proxied);
        const absolute = new URL(String(url || ""), currentLogicalUrl()).href;
        if (isBrowsable(absolute) || absolute.startsWith(location.origin) || String(url || "").startsWith("#")) {
          return replace.call(this, url);
        }
        interceptExternal(absolute);
      };
    } catch {
      /* some browsers lock location methods */
    }
    try {
      if (window.navigation && typeof window.navigation.addEventListener === "function") {
        window.navigation.addEventListener("navigate", (event) => {
          const dest = event.destination?.url || "";
          if (!dest || dest.startsWith(location.origin) || String(dest).includes("/proxy?url=")) return;
          if (isTwitterAppTrap(dest)) {
            event.preventDefault();
            interceptExternal(dest, { newTab: true });
            return;
          }
          const proxied = proxiedNavigationTarget(dest);
          if (proxied && event.cancelable) {
            event.preventDefault();
            window.location.replace(proxied);
            return;
          }
          try {
            const absolute = new URL(dest, currentLogicalUrl()).href;
            if (!isBrowsable(absolute) && !shouldProxyAsset(absolute) && event.cancelable) {
              event.preventDefault();
              interceptExternal(absolute);
            }
          } catch {
            /* ignore malformed destinations */
          }
        });
      }
    } catch {
      /* Navigation API unavailable */
    }
  }

  function scanChatFx(root) {
    if (!settings.chatFxEnabled || !chatFxApi) return;
    chatFxApi.applyChatFx(root && root.querySelectorAll ? root : document);
  }

  function renderSecretPlain(body, plain) {
    if (!body) return;
    if (settings.chatFxEnabled && chatFxApi) {
      body.innerHTML = chatFxApi.renderChatFxHtml(plain);
      chatFxApi.bindChatFx(document);
    } else {
      body.textContent = plain;
    }
  }

  async function scanSecrets(root) {
    if (!secretApi) return;
    await secretApi.applySecretMessages(root && root.querySelectorAll ? root : document, settings.secretPassphrase, {
      renderPlain: renderSecretPlain,
    });
  }

  function composerNode() {
    const active = composerApi?.getActiveComposer?.()?.editor;
    if (active) return active;
    const selectors = [
      "[data-role='editable']",
      ".textarea[contenteditable]",
      "textarea.textarea",
      "textarea[placeholder]",
      "[contenteditable='true']",
      "[contenteditable='plaintext-only']",
      ".public-DraftEditor-content",
    ];
    for (const selector of selectors) {
      const node = document.querySelector(selector);
      if (node) return node;
    }
    return null;
  }

  function composerText(node) {
    if (!node) return "";
    return node.isContentEditable ? node.textContent || "" : node.value || "";
  }

  function setComposerText(node, text) {
    if (!node) return;
    node.focus();
    if (node.isContentEditable) {
      node.textContent = text;
      node.dispatchEvent(new InputEvent("input", { bubbles: true }));
    } else {
      node.value = text;
      node.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  async function toggleComposerSecret(composerId) {
    const composer = composerApi?.getComposerById?.(composerId);
    const node = composer?.editor || composerNode();
    const text = composerText(node).trim();
    if (!node) {
      post({ type: "secret-sheet", text: "", composerId: composer?.id || composerId || "" });
      return;
    }
    if (!secretApi) return;
    if (composerApi?.applyComposerAction) {
      const result = await composerApi.applyComposerAction(composer?.id || composerId, "secret", {
        passphrase: settings.secretPassphrase,
      }, {
        encrypt: (plain, passphrase) => secretApi.encryptSecret(plain, passphrase),
        decrypt: (block, passphrase) => secretApi.decryptSecret(block, passphrase),
      });
      post({
        type: result?.toggled === "off" ? "secret-restored" : "secret-encrypted",
        composerId: composer?.id || composerId || "",
      });
      return;
    }
    if (!text) {
      post({ type: "secret-sheet", text: "", composerId: composer?.id || composerId || "" });
      return;
    }
    const stored = node.dataset?.s1pSecretPlain || "";
    if (secretApi.isSecretBlock(text) && stored) {
      setComposerText(node, stored);
      delete node.dataset.s1pSecretPlain;
      post({ type: "secret-restored", composerId: composer?.id || composerId || "" });
      return;
    }
    if (secretApi.isSecretBlock(text)) {
      try {
        const plain = await secretApi.decryptSecret(text, settings.secretPassphrase);
        setComposerText(node, plain);
        post({ type: "secret-restored", composerId: composer?.id || composerId || "" });
        return;
      } catch {
        /* fall through and re-encrypt */
      }
    }
    if (node.dataset) node.dataset.s1pSecretPlain = text;
    const block = await secretApi.encryptSecret(text, settings.secretPassphrase);
    setComposerText(node, block);
    post({ type: "secret-encrypted", composerId: composer?.id || composerId || "" });
  }

  async function encryptComposerInPlace(composerId) {
    return toggleComposerSecret(composerId);
  }

  function removeFloatingSecretButtons() {
    document.querySelectorAll(".s1p-secret-btn").forEach((button) => button.remove());
  }

  function keepComposerCaretVisible() {
    const node = composerNode();
    const view = window.visualViewport;
    const keyboard = view ? Math.max(0, window.innerHeight - view.height - view.offsetTop) : 0;
    document.documentElement.style.setProperty("--s1p-keyboard", `${keyboard}px`);
    if (!isDisqusCommentsPage()) {
      document.body.style.paddingBottom = keyboard ? `${keyboard + 16}px` : "";
    } else if (document.body) {
      document.body.style.paddingBottom = "";
    }
    scheduleDisqusFrameSync();
    if (!node) return;
    try {
      if (isDisqusCommentsPage() && window.frameElement && window.parent && window.parent !== window) {
        const parentWin = window.parent;
        const nodeRect = node.getBoundingClientRect();
        const frameRect = window.frameElement.getBoundingClientRect();
        const parentView = parentWin.visualViewport;
        const visibleTop = (parentView ? parentView.offsetTop : 0) + 12;
        const visibleBottom = (parentView ? parentView.height + parentView.offsetTop : parentWin.innerHeight) - 12;
        const absTop = frameRect.top + nodeRect.top;
        const absBottom = frameRect.top + nodeRect.bottom;
        if (absBottom > visibleBottom) parentWin.scrollBy(0, absBottom - visibleBottom + 24);
        else if (absTop < visibleTop) parentWin.scrollBy(0, absTop - visibleTop - 24);
        return;
      }
      node.scrollIntoView({ block: "center", inline: "nearest" });
    } catch {
      /* ignore */
    }
  }

  function bindComposerViewport() {
    if (window.__s1pViewportBound) return;
    window.__s1pViewportBound = true;
    const refresh = () => keepComposerCaretVisible();
    window.visualViewport?.addEventListener("resize", refresh);
    window.visualViewport?.addEventListener("scroll", refresh);
    document.addEventListener("focusin", (event) => {
      if (event.target?.closest?.("[contenteditable], textarea, .s1p-lmo-btn, .s1p-lmo-panel")) {
        setTimeout(refresh, 50);
      }
    });
  }

  function hookVotes() {
    if (document.__s1pVotesBound) return;
    document.__s1pVotesBound = true;
    document.addEventListener(
      "click",
      (event) => {
        const vote = voiceApi?.voteDirectionFromEvent(event);
        if (vote && superApi?.handleDisqusUpvote(event, vote)) return;
        if (!settings.voiceEnabled || !voiceApi || !vote) return;
        const root = voiceApi.findCommentRoot(vote.target);
        const name = voiceApi.authorNameFromComment(root) || authorName(root || document);
        const rule = voiceApi.matchVoiceRule(name, settings.voiceRules || []);
        const action = voiceApi.pickVoiceAction(rule, vote.direction);
        if (!action) return;
        Promise.resolve(voiceApi.playVoiceAction(action)).then((result) => {
          if (!result?.ok) post({ type: "play-voice", action, name, direction: vote.direction });
        });
      },
      true
    );
  }

  async function loadEnhancers() {
    try {
      chatFxApi = await import("/js/chat-fx.js");
      voiceApi = await import("/js/voice-match.js");
      secretApi = await import("/js/secret-message.js");
      superApi = await import("/js/super-upvote.js");
      composerApi = await import("/js/composer-tools.js");
      audioApi = await import("/js/audio-unlock.js");
      sunoApi = await import("/js/suno-player.js");
      twitterApi = await import("/js/twitter-card.js");
      const style = document.getElementById("s1p-inject-style");
      if (style && chatFxApi.chatFxCss) style.textContent += chatFxApi.chatFxCss();
      if (style && secretApi.secretMessageCss) style.textContent += secretApi.secretMessageCss();
      if (style && superApi.superUpvoteCss) style.textContent += superApi.superUpvoteCss();
      if (style && composerApi.composerToolsCss) style.textContent += composerApi.composerToolsCss();
      if (style && sunoApi.sunoPlayerCss) style.textContent += sunoApi.sunoPlayerCss();
      if (style && twitterApi.twitterCardCss) style.textContent += twitterApi.twitterCardCss();
      chatFxApi.bindChatFx(document);
      if (chatFxApi.setChatFxLoopInterval) chatFxApi.setChatFxLoopInterval(settings.chatFxLoopSec || 10);
      voiceApi.refreshFolderClips?.("/sounds/bob").catch(() => {});
      secretApi.bindSecretMessages(document);
      superApi.bindLongPressReset(document);
      audioApi.bindAudioUnlock(document);
      audioApi.unlockAudio().catch(() => {});
      document.addEventListener("s1p-secret-toggle", (event) => {
        const box = event.target.closest?.(".s1p-secret");
        if (!box || box.dataset.s1pRaw === "1") return;
        renderSecretPlain(box.querySelector(".s1p-secret-body"), box.dataset.s1pPlain || "");
      });
      hookVotes();
      scanChatFx(document);
      await scanSecrets(document);
      removeFloatingSecretButtons();
      bindComposerViewport();
      scanComposerUi(document);
      superApi.syncSharedSuperUpvotes?.(document);
      scanEmbeds(document);
      scheduleDisqusFrameSync();
    } catch {
      /* enhancer modules unavailable */
    }
  }

  function isDisqusLoginPage() {
    return /disqus\.com\/(?:next\/login|profile\/login)/i.test(currentLogicalUrl());
  }

  function shouldOpenDisqusLoginTab(url) {
    if (isDisqusLoginPage()) return false;
    return /(?:^|\/\/|\.)disqus\.com\/(?:next\/login|profile\/login)/i.test(String(url || ""));
  }

  function isMaskedSecret(value) {
    return /^[•●∙*]+$/.test(String(value || ""));
  }

  function setNativeFieldValue(field, value) {
    if (!field) return;
    const next = String(value ?? "");
    try {
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      if (desc?.set) desc.set.call(field, next);
      else field.value = next;
    } catch {
      field.value = next;
    }
  }

  function fillDisqusLogin(data) {
    if (!isDisqusLoginPage() && !document.querySelector("#auth-form, input[name='username'], input[name='password']")) {
      return false;
    }
    const username =
      document.querySelector('input[name="username"]') ||
      document.querySelector("#username") ||
      document.querySelector('input[type="email"]');
    const password =
      document.querySelector('input[name="password"]') ||
      document.querySelector('input[type="password"]') ||
      document.querySelector("#password");
    if (!username || !password || password.tagName !== "INPUT") return false;
    const userValue = String(data.username || "");
    const passValue = String(data.password || "");
    if (!passValue || isMaskedSecret(passValue)) return false;
    username.focus();
    setNativeFieldValue(username, "");
    setNativeFieldValue(username, userValue);
    username.dispatchEvent(new Event("input", { bubbles: true }));
    username.dispatchEvent(new Event("change", { bubbles: true }));
    password.focus();
    setNativeFieldValue(password, "");
    setNativeFieldValue(password, passValue);
    password.dispatchEvent(new Event("input", { bubbles: true }));
    password.dispatchEvent(new Event("change", { bubbles: true }));
    if (password.value !== passValue) setNativeFieldValue(password, passValue);
    const captcha = Boolean(
      document.querySelector(".g-recaptcha, iframe[src*='recaptcha'], textarea[name='g-recaptcha-response'], #error-message")
    );
    const twoFactor = Boolean(
      document.querySelector("input[name='code'], input[name='otp'], input[autocomplete='one-time-code']")
    );
    if (data.submit && !captcha && !twoFactor) {
      const form = document.querySelector("#auth-form") || username.form;
      if (form?.requestSubmit) form.requestSubmit();
      else form?.submit();
    }
    post({
      type: "login-filled",
      captcha,
      twoFactor,
      submitted: Boolean(data.submit && !captcha && !twoFactor),
      passwordLength: String(password.value || "").length,
      exact: password.value === passValue,
    });
    return password.value === passValue;
  }

  function watchDisqusAuth() {
    const report = () => {
      if (!/disqus\.com\/(?:next\/login|profile\/login|next\/login-success|_ax\/)/i.test(currentLogicalUrl() + location.hash)) {
        if (!/!auth(?::|%3A)/i.test(location.hash)) return;
      }
      post({
        type: "disqus-auth",
        url: currentLogicalUrl(),
        hash: location.hash || "",
        errorText: document.querySelector("#error-message")?.textContent || "",
        captcha: Boolean(document.querySelector(".g-recaptcha, iframe[src*='recaptcha']")),
      });
    };
    window.addEventListener("hashchange", report);
    report();
    const originalClose = window.close.bind(window);
    window.close = function () {
      post({
        type: "disqus-auth-close",
        url: currentLogicalUrl(),
        hash: location.hash || "",
      });
      try {
        originalClose();
      } catch {
        /* tab close is handled by the shell */
      }
    };
  }

  function parseBusMessage(data) {
    if (data && typeof data === "object") return data;
    if (typeof data !== "string") return null;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  function isDisqusBusMessage(data) {
    const parsed = parseBusMessage(data);
    if (!parsed || typeof parsed !== "object") return false;
    if (parsed.source && String(parsed.source).startsWith("sh1tp0st3r")) return false;
    return parsed.scope === "host" || parsed.scope === "client";
  }

  function forgedDisqusOrigin() {
    const logical = currentLogicalUrl();
    if (/disqus\.com|disquscdn\.com|disq\.us/i.test(logical)) return "https://lastmovieoutpost.com";
    return "https://disqus.com";
  }

  function installDisqusFrameBoot() {
    const logical = currentLogicalUrl();
    if (!/disqus\.com\/embed\//i.test(logical)) return;
    try {
      if (typeof document.browsingTopics !== "function") {
        document.browsingTopics = () => Promise.resolve([]);
      } else {
        const originalTopics = document.browsingTopics.bind(document);
        document.browsingTopics = (...args) => {
          try {
            return originalTopics(...args);
          } catch {
            return Promise.resolve([]);
          }
        };
      }
    } catch {
      /* Topics API stays optional */
    }
  }

  function rewritePostMessageOrigin(recipient, targetOrigin) {
    if (targetOrigin == null || targetOrigin === "*") return targetOrigin || "*";
    if (typeof targetOrigin !== "string") return "*";
    try {
      const recipientOrigin = recipient?.location?.origin;
      if (recipientOrigin && targetOrigin !== recipientOrigin) return recipientOrigin;
    } catch {
      return "*";
    }
    if (targetOrigin !== location.origin) return location.origin;
    return targetOrigin;
  }

  function patchWindowPostMessage(win) {
    if (!win || win.__s1pPostMessagePatched) return;
    try {
      const original = win.postMessage.bind(win);
      const patched = function (message, targetOrigin, transfer) {
        const origin = rewritePostMessageOrigin(win, targetOrigin);
        if (transfer !== undefined) return original(message, origin, transfer);
        return original(message, origin);
      };
      win.postMessage = patched;
      win.__s1pPostMessagePatched = true;
    } catch {
      /* cross-origin windows cannot be patched from here */
    }
  }

  function installCookieDomainFix() {
    const proto = typeof Document !== "undefined" ? Document.prototype : null;
    const desc =
      (proto && Object.getOwnPropertyDescriptor(proto, "cookie")) ||
      Object.getOwnPropertyDescriptor(HTMLDocument.prototype, "cookie");
    if (!desc || typeof desc.set !== "function" || typeof desc.get !== "function") return;
    Object.defineProperty(document, "cookie", {
      configurable: true,
      enumerable: true,
      get() {
        return desc.get.call(document);
      },
      set(value) {
        const next = String(value || "").replace(/;\s*domain=\.?([^;]+)/gi, (full, domain) => {
          const host = String(domain || "").replace(/^\./, "").toLowerCase();
          if (host === "disqus.com" || host.endsWith(".disqus.com") || host === "disq.us" || host.endsWith(".disq.us")) {
            return "";
          }
          return full;
        });
        return desc.set.call(document, next);
      },
    });
  }

  function clearDisqusBrowserSession() {
    try {
      window.localStorage?.removeItem("sessionId");
      window.sessionStorage?.removeItem("sessionId");
    } catch {
      /* storage can be blocked */
    }
    const expire = (name) => {
      document.cookie = `${name}=; Path=/; Max-Age=0`;
    };
    ["disqusauth", "csrftoken", "dos", "sessionid"].forEach(expire);
  }

  function installMessageProxy() {
    patchWindowPostMessage(window);
    try {
      if (window.parent && window.parent !== window) patchWindowPostMessage(window.parent);
    } catch {
      /* parent can be cross-origin */
    }
    try {
      if (window.top && window.top !== window) patchWindowPostMessage(window.top);
    } catch {
      /* top can be cross-origin */
    }
    window.addEventListener(
      "message",
      (event) => {
        if (event.data?.source === "sh1tp0st3r-shell" && event.data?.type === "disqus-logout") {
          clearDisqusBrowserSession();
          return;
        }
        if (event.__s1pForged || event.origin !== location.origin) return;
        if (!isDisqusBusMessage(event.data)) return;
        event.stopImmediatePropagation();
        const forged = new MessageEvent("message", {
          data: event.data,
          origin: forgedDisqusOrigin(),
          source: event.source,
        });
        forged.__s1pForged = true;
        window.dispatchEvent(forged);
      },
      true
    );
  }

  restoreLogicalPath();
  installAssetProxy();
  installDisqusFrameBoot();
  installCookieDomainFix();
  installMessageProxy();
  watchDisqusAuth();
  stripFrameLocks();
  guardPopups();

  function boot() {
    stripFrameLocks();
    injectStyles();
    guardPopups();
    rewriteDisqusFrames(document);
    scanEmbeds(document);
    scanAds(document);
    neutralizeHijacks();
    revealDisqusHome();
    scheduleCommentHashRelay();
    applyPeopleRules();
    observer.observe(document.documentElement, { childList: true, subtree: true });
    loadEnhancers();
    removeFloatingSecretButtons();
    bindComposerViewport();
    scanComposerUi(document);
    import("/js/disqus-frame.js")
      .then((api) => {
        disqusFrameApi = api;
        bindDisqusThreadSync();
      })
      .catch(() => {
        bindDisqusThreadSync();
      });
    post({
      type: "ready",
      url: currentLogicalUrl(),
      title: document.title || "",
      hash: location.hash || "",
      errorText: document.querySelector("#error-message")?.textContent || "",
      captcha: Boolean(document.querySelector(".g-recaptcha, iframe[src*='recaptcha']")),
      twoFactor: Boolean(document.querySelector("input[name='code'], input[name='otp'], input[autocomplete='one-time-code']")),
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
