import {
  connectGoogleDrive,
  extractDriveFileId,
  extractDriveFolderId,
  folderOpenUrl,
  formatBytes,
  formatDriveShareUrl,
  IMAGE_MAX_BYTES,
  imageExceedsLimit,
  isAllowedMediaFile,
  loadDriveToken,
  makeDriveFilePublic,
  mediaKindFromName,
  uploadDriveFile,
} from "./drive.js";
import { loadState, resolvedAutoOpenEmbeds, saveState, uid } from "./storage.js";
import { bindChatFx, renderChatFxHtml, setChatFxLoopInterval, wrapChatFx } from "./chat-fx.js";
import {
  bindSecretMessages,
  decryptSecret,
  encryptSecret,
  renderSecretHtml,
} from "./secret-message.js";
import { bindMasher, fetchSharedSuperUpvotes, superUpvoteCss } from "./super-upvote.js";
import { looksLikeSunoUrl, renderSunoPlayerHtml, sunoPlayerCss } from "./suno-player.js";
import {
  matchVoiceRule,
  mergedVoiceRules,
  pickVoiceAction,
  playVoiceAction,
  refreshFolderClips,
  DEFAULT_VOICE_RULES,
} from "./voice-match.js";
import { bindAudioUnlock, preloadClips, toolsTestAction, unlockAudio } from "./audio-unlock.js";
import { renderTwitterCardHtml, twitterCardCss } from "./twitter-card.js";
import { isBrowsableUrl, isDisqusHost, hostFromUrl } from "./hosts.js";
import {
  createBlockedNotice,
  isDomainLockedDocument,
  blockedUrlFromDocument,
  nextSafeHistoryIndex,
  restoreTargetAfterBlock,
} from "./blocked-nav.js";
import {
  closeTab,
  createTabState,
  findTab,
  getActiveTab,
  openTab,
  switchTab,
  tabCountLabel,
} from "./tabs.js";
import {
  disqusAuthHashState,
  isDisqusLoginUrl,
  loginPageLooksFailed,
  pickLoginReturnUrl,
  shouldBounceDisqusLogin,
} from "./disqus-auth.js";
import {
  accountLabel,
  addAccount,
  deleteAccount,
  loadAccounts,
  maskPassword,
  saveAccounts,
  setAccountAutoLogin,
  updateAccount,
} from "./disqus-accounts.js";
import {
  autoLoginAccount,
  blockAutoLogin,
  canAttemptAutoLogin,
  detectLoginChallenge,
  loadAutoLoginState,
  recordAutoLoginAttempt,
  resetAutoLoginState,
  saveAutoLoginState,
} from "./disqus-autologin.js";
import {
  isTwitterAppTrap,
  proxyUrlPreservingHash,
  readerUrlPreservingHash,
  shouldOpenOffArticleTab,
  twitterIntentToHttps,
} from "./nav-url.js";

const LMO_HOME = "https://lastmovieoutpost.com/";
const DISQUS_FORUM = "https://disqus.com/home/forum/lastmovieoutpost/";

const els = {
  back: document.getElementById("btn-back"),
  forward: document.getElementById("btn-forward"),
  reload: document.getElementById("btn-reload"),
  pin: document.getElementById("btn-pin"),
  tabsBtn: document.getElementById("btn-tabs"),
  stack: document.getElementById("browser-stack"),
  loginFill: document.getElementById("login-fill"),
  upload: document.getElementById("btn-upload"),
  mode: document.getElementById("btn-mode"),
  form: document.getElementById("url-form"),
  input: document.getElementById("url-input"),
  status: document.getElementById("statusline"),
  browser: document.getElementById("browser"),
  disqus: document.getElementById("panel-disqus"),
  pinned: document.getElementById("panel-pinned"),
  tools: document.getElementById("panel-tools"),
  tabs: document.getElementById("tabs"),
  sheet: document.getElementById("sheet"),
  newest: document.getElementById("btn-newest"),
  memes: document.getElementById("btn-memes"),
  media: document.getElementById("btn-media"),
  secret: document.getElementById("btn-secret"),
  secretFab: document.getElementById("btn-secret-fab"),
  fabrow: document.getElementById("fabrow"),
  toast: document.getElementById("toast"),
};

const state = loadState();
const tabs = createTabState(LMO_HOME);
const tabFrames = new Map();
let accounts = loadAccounts();
let visiblePasswords = new Set();
const nav = {
  stack: [],
  index: -1,
  current: LMO_HOME,
  title: "Last Movie Outpost",
  tab: "lmo",
  mode: state.readerPreferred ? "reader" : "live",
};

function activeTab() {
  return getActiveTab(tabs);
}

function syncNavFromTab() {
  const tab = activeTab();
  if (!tab) return;
  nav.stack = tab.stack;
  nav.index = tab.index;
  nav.current = tab.url;
  nav.title = tab.title || tab.url;
  els.browser = tabFrames.get(tab.id) || els.browser;
  if (els.tabsBtn) els.tabsBtn.textContent = tabCountLabel(tabs);
}

function persistActiveTab() {
  const tab = activeTab();
  if (!tab) return;
  tab.stack = nav.stack;
  tab.index = nav.index;
  tab.url = nav.current;
  tab.title = nav.title;
}

let refreshTimer = null;
let refreshLeft = 0;
let countdownTimer = null;
let restoringFrame = false;
let pendingComposerId = "";
let toastTimer = 0;
let lastBlockedNotice = { url: "", at: 0 };

function persist() {
  saveState(state);
  document.body.classList.toggle("compact", !!state.compact);
}

function setStatus(text) {
  els.status.textContent = text;
}

function showToast(text) {
  if (!els.toast) {
    setStatus(text);
    return;
  }
  els.toast.textContent = text;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 3200);
}

function showBlockedNotice(url, { background = false } = {}) {
  const now = Date.now();
  if (lastBlockedNotice.url === url && now - lastBlockedNotice.at < 2500) return;
  lastBlockedNotice = { url, at: now };
  const message = createBlockedNotice(url, { background });
  showToast(message);
  setStatus(message);
}

function proxySrc(url) {
  if (nav.mode === "reader" && isLmoUrl(url) && !isHome(url)) {
    return readerUrlPreservingHash(url);
  }
  return proxyUrlPreservingHash(url);
}

function persistRemoveAdsCookie() {
  const enabled = state.removeAds ? "1" : "0";
  document.cookie = `s1p_remove_ads=${enabled}; Path=/; SameSite=Lax`;
}

function isLmoUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "lastmovieoutpost.com" || host.endsWith(".lastmovieoutpost.com");
  } catch {
    return false;
  }
}

function isHome(url) {
  try {
    const parsed = new URL(url);
    return isLmoUrl(url) && (parsed.pathname === "/" || parsed.pathname === "");
  } catch {
    return false;
  }
}

function updateChrome() {
  els.input.value = nav.current;
  els.back.disabled = nav.index <= 0;
  els.forward.disabled = nav.index >= nav.stack.length - 1;
  const refresh = state.refreshSec ? ` · live ${refreshLeft}s` : "";
  const mode = nav.mode === "reader" ? "Reader" : "Live";
  setStatus(`${mode} · ${nav.title || nav.current}${refresh}`);
}

function pushHistory(url) {
  if (nav.stack[nav.index] === url) return;
  nav.stack = nav.stack.slice(0, nav.index + 1);
  nav.stack.push(url);
  nav.index = nav.stack.length - 1;
  persistActiveTab();
}

function showBrowser() {
  els.browser.classList.remove("hidden");
  els.stack?.classList.remove("hidden");
  els.disqus.classList.remove("active");
  els.pinned.classList.remove("active");
  els.tools.classList.remove("active");
  els.fabrow.classList.remove("hidden");
  renderLoginFill();
}

function showPanel(name) {
  els.browser.classList.add("hidden");
  els.stack?.classList.add("hidden");
  els.disqus.classList.toggle("active", name === "disqus");
  els.pinned.classList.toggle("active", name === "pinned");
  els.tools.classList.toggle("active", name === "tools");
  els.fabrow.classList.add("hidden");
  els.loginFill?.classList.add("hidden");
}

async function classify(url) {
  const response = await fetch(`/api/classify?url=${encodeURIComponent(url)}`);
  return response.json();
}

async function navigate(url, { push = true, tab, reload = false } = {}) {
  if (isTwitterAppTrap(url)) {
    const https = twitterIntentToHttps(url);
    if (https) return navigate(https, { push, tab, reload });
    showBlockedNotice(url, { background: false });
    return;
  }
  const result = await classify(url);
  if (result.kind === "browse") {
    if (push) pushHistory(result.url);
    nav.current = result.url;
    nav.title = result.url;
    const tab = activeTab();
    if (tab && isDisqusLoginUrl(result.url)) {
      tab.sawDisqusLogin = true;
      tab.loginReturnUrl = pickLoginReturnUrl([
        tab.loginReturnUrl,
        tab.stack[tab.index - 1],
        nav.stack[nav.index - 1],
        LMO_HOME,
      ]);
    }
    persistActiveTab();
    if (tab) setTab(tab, { keepBrowse: true });
    else if (nav.tab === "disqus" || nav.tab === "pinned" || nav.tab === "tools") {
      setTab(isDisqusHost(hostFromUrl(result.url)) ? "disqus" : "lmo", { keepBrowse: true });
    }
    showBrowser();
    const src = proxySrc(result.url);
    if (reload) els.browser.src = "about:blank";
    els.browser.src = src;
    updateChrome();
    sendSettings();
    renderLoginFill();
    if (nav.mode === "live" && isLmoUrl(result.url)) {
      fetch(src, { method: "GET" })
        .then((probe) => {
          if (probe.headers.get("X-Sh1tp0st3r-Challenge") === "1") {
            nav.mode = "reader";
            setStatus("Live LMO hit a challenge — switched to reader + Disqus");
            els.browser.src = proxySrc(result.url);
          }
        })
        .catch(() => {
          nav.mode = "reader";
          els.browser.src = proxySrc(result.url);
        });
    }
    return;
  }
  if (result.kind === "media") {
    openMediaSheet(result.url, result.media);
    updateChrome();
    return;
  }
  showBlockedNotice(result.url || url, { background: false });
  updateChrome();
}

function sendSettings() {
  const payload = {
    source: "sh1tp0st3r-shell",
    type: "settings",
    settings: {
      compact: state.compact,
      highlights: state.highlights,
      mutes: state.mutes,
      autoEmbed: true,
      autoOpenEmbeds: resolvedAutoOpenEmbeds(state),
      chatFxEnabled: state.chatFxEnabled !== false,
      chatFxLoopSec: Number(state.chatFxLoopSec) || 10,
      voiceEnabled: state.voiceEnabled !== false,
      voiceRules: state.voiceRules || [],
      secretPassphrase: state.secretPassphrase || "",
      removeAds: Boolean(state.removeAds),
    },
  };
  try {
    els.browser.contentWindow?.postMessage(payload, "*");
  } catch {
    /* iframe not ready */
  }
}

function setTab(tab, { keepBrowse = false } = {}) {
  nav.tab = tab;
  [...els.tabs.querySelectorAll("button")].forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
  if (tab === "lmo") {
    showBrowser();
    if (!keepBrowse && !isLmoUrl(nav.current)) navigate(LMO_HOME);
    else if (!keepBrowse && !els.browser.src) navigate(nav.current || LMO_HOME, { push: false });
  } else if (tab === "disqus") {
    if (keepBrowse) showBrowser();
    else {
      showPanel("disqus");
      renderDisqus();
    }
  } else if (tab === "pinned") {
    showPanel("pinned");
    renderPinned();
  } else if (tab === "tools") {
    showPanel("tools");
    renderTools();
  }
}

function openSheet(html) {
  els.sheet.innerHTML = `<div class="card">${html}</div>`;
  els.sheet.classList.add("open");
  els.sheet.onclick = (event) => {
    if (event.target === els.sheet) closeSheet();
  };
}

function closeSheet() {
  els.sheet.classList.remove("open");
  els.sheet.innerHTML = "";
}

function openLockSheet(url) {
  showBlockedNotice(url, { background: false });
}

async function openMediaSheet(url, mediaHint) {
  openSheet(`<h2>Media</h2><p class="muted">Loading embed…</p>`);
  let info = mediaHint && mediaHint.embedUrl ? { ok: true, ...mediaHint, sourceUrl: url } : null;
  try {
    const response = await fetch(`/api/embed?url=${encodeURIComponent(url)}`);
    info = await response.json();
  } catch {
    info = { ok: false, sourceUrl: url };
  }
  const preview = renderEmbedPreview(info, url);
  const driveTitle = String(info?.provider || "").startsWith("drive")
    ? `${driveBadgeHtml()} ${escapeHtml(info?.title || info?.filename || "Google Drive")}`
    : escapeHtml(info?.title || info?.provider || "Media");
  openSheet(`
    <h2>${driveTitle}</h2>
    <div class="embed-preview">${preview}</div>
    <p class="muted">${escapeHtml(url)}</p>
    <div class="actions">
      <button type="button" id="sheet-close">Close</button>
      <button type="button" class="primary" id="sheet-external">Open Externally</button>
    </div>
  `);
  document.getElementById("sheet-close").onclick = closeSheet;
  document.getElementById("sheet-external").onclick = () => {
    window.open(url, "_blank", "noopener,noreferrer");
  };
}

function renderEmbedPreview(info, url) {
  if (!info || !info.ok) {
    return `<p class="muted">Could not expand this link.</p>`;
  }
  if (info.provider === "suno" || looksLikeSunoUrl(url)) {
    return renderSunoPlayerHtml(
      {
        ...info,
        embedUrl: info.embedUrl || "",
        imageUrl: info.imageUrl || "",
      },
      url
    );
  }
  if (info.provider === "drive-audio" || info.provider === "audio") {
    return `<div class="drive-player">${driveBadgeHtml()}<strong>${escapeHtml(info.filename || info.title || "Audio")}</strong>
      <audio controls playsinline preload="metadata" src="${escapeAttr(info.streamUrl || info.embedUrl)}"></audio>
      <p class="muted">${escapeHtml(info.shareUrl || url)}</p></div>`;
  }
  if (info.provider === "drive-video") {
    return `<div class="drive-player">${driveBadgeHtml()}<strong>${escapeHtml(info.filename || info.title || "Video")}</strong>
      <video controls playsinline preload="metadata" src="${escapeAttr(info.streamUrl || info.embedUrl)}"></video>
      <p class="muted">If the native player fails, Drive preview is used as fallback.</p></div>`;
  }
  if (info.provider === "drive-gif" || info.provider === "drive-image") {
    return `<div class="drive-player">${driveBadgeHtml()}<strong>${escapeHtml(info.filename || info.title || "Image")}</strong>
      <img alt="${escapeAttr(info.filename || "Drive image")}" src="${escapeAttr(info.streamUrl || info.embedUrl)}">
      <p class="muted">${escapeHtml(info.shareUrl || url)}</p></div>`;
  }
  if (info.provider === "twitter") {
    return renderTwitterCardHtml(info, url);
  }
  if (info.direct && (info.provider === "image" || info.provider === "gif")) {
    return `<img alt="" src="${escapeAttr(info.embedUrl)}">`;
  }
  if (info.direct && info.provider === "video") {
    return `<video controls playsinline src="${escapeAttr(info.embedUrl)}"></video>`;
  }
  if (info.direct && info.provider === "audio") {
    return `<audio controls playsinline src="${escapeAttr(info.embedUrl)}"></audio>`;
  }
  if (info.embedUrl) {
    return `<iframe src="${escapeAttr(info.embedUrl)}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture; fullscreen"></iframe>
      <p class="muted">If the player stays blank, the host blocked embedding. Use Open Externally.</p>`;
  }
  return `<p class="muted">No inline player available for ${escapeHtml(url)}.</p>`;
}

function pinCurrent() {
  const existing = state.pinned.find((item) => item.url === nav.current);
  if (existing) {
    setStatus("Already pinned");
    return;
  }
  state.pinned.unshift({
    id: uid(),
    url: nav.current,
    title: nav.title || nav.current,
    savedAt: Date.now(),
  });
  persist();
  setStatus("Pinned thread");
}

async function renderDisqus() {
  els.disqus.innerHTML = `<div class="card"><h2>Disqus</h2><p class="muted">Loading latest LMO comments…</p></div>`;
  try {
    const response = await fetch("/api/disqus/latest");
    const data = await response.json();
    const items = data.items || [];
    els.disqus.innerHTML = `
      <div class="card">
        <h2>Disqus channels / threads</h2>
        <p class="muted">Latest comments from the Last Movie Outpost forum. Open a thread or browse Disqus live.</p>
        <div class="actions">
          <button type="button" class="primary" id="open-forum">Open live forum</button>
          <button type="button" id="open-accounts">Disqus accounts</button>
        </div>
      </div>
      ${renderAccountManagerHtml()}
      <div class="list">
        ${items
          .map(
            (item) => `
          <button type="button" data-url="${escapeAttr(item.link)}">
            <strong>${escapeHtml(item.creator || "Anon")}</strong>
            <div>${escapeHtml(item.title || "Thread")}</div>
            <div class="muted">${escapeHtml(item.description || "")}</div>
          </button>`
          )
          .join("")}
      </div>
    `;
    document.getElementById("open-forum").onclick = () => navigate(DISQUS_FORUM, { tab: "disqus" });
    document.getElementById("open-accounts").onclick = () => setTab("tools");
    bindAccountManager(els.disqus);
    els.disqus.querySelectorAll("[data-url]").forEach((button) => {
      button.onclick = () => navigate(button.dataset.url, { tab: "lmo" });
    });
  } catch (error) {
    els.disqus.innerHTML = `<div class="card"><h2>Disqus</h2><p class="muted">${escapeHtml(error.message)}</p></div>`;
  }
}

function renderPinned() {
  if (!state.pinned.length) {
    els.pinned.innerHTML = `<div class="card"><h2>Pinned</h2><p class="muted">Pin private shitposting threads from the top bar. They stay in localStorage on this device.</p></div>`;
    return;
  }
  els.pinned.innerHTML = `
    <div class="card"><h2>Pinned threads</h2><p class="muted">Saved locally for fast re-entry.</p></div>
    <div class="list">
      ${state.pinned
        .map(
          (item) => `
        <div class="card">
          <strong>${escapeHtml(item.title)}</strong>
          <div class="muted">${escapeHtml(item.url)}</div>
          <div class="actions">
            <button type="button" class="primary" data-open="${escapeAttr(item.url)}">Open</button>
            <button type="button" class="danger" data-remove="${escapeAttr(item.id)}">Remove</button>
          </div>
        </div>`
        )
        .join("")}
    </div>
  `;
  els.pinned.querySelectorAll("[data-open]").forEach((button) => {
    button.onclick = () => navigate(button.dataset.open);
  });
  els.pinned.querySelectorAll("[data-remove]").forEach((button) => {
    button.onclick = () => {
      state.pinned = state.pinned.filter((item) => item.id !== button.dataset.remove);
      persist();
      renderPinned();
    };
  });
}

function renderTools() {
  const highlightRows = Object.entries(state.highlights)
    .map(
      ([name, color]) =>
        `<span class="chip" style="background:${escapeAttr(color)};color:#08100a">${escapeHtml(name)} <button type="button" data-unhighlight="${escapeAttr(name)}">×</button></span>`
    )
    .join("");
  const muteRows = state.mutes
    .map((name) => `<span class="chip">${escapeHtml(name)} <button type="button" data-unmute="${escapeAttr(name)}">×</button></span>`)
    .join("");
  const snippetRows = state.snippets
    .map(
      (snippet) => `
      <div class="row">
        <button type="button" data-copy="${escapeAttr(snippet.id)}">${escapeHtml(snippet.label)}</button>
        <button type="button" class="danger" data-delsnip="${escapeAttr(snippet.id)}">×</button>
      </div>`
    )
    .join("");

  els.tools.innerHTML = `
    <div class="toolblock" id="disqus-accounts-tools">
      ${renderAccountManagerHtml()}
    </div>
    <div class="toolblock">
      <h2>Embed tester</h2>
      <p class="muted">Paste a BitChute, Rumble, Facebook, Instagram, YouTube, Suno, Google Drive audio/video/GIF/image, or direct media URL.</p>
      <div class="row">
        <input id="embed-input" type="url" placeholder="https://rumble.com/v...">
        <button type="button" class="primary" id="embed-run">Preview</button>
      </div>
      <div class="embed-preview" id="embed-preview"></div>
      <button type="button" id="embed-clear" class="hidden">Close preview</button>
    </div>
    <div class="toolblock">
      <h2><span class="drive-badge">Drive</span> Google Drive media</h2>
      <p class="note">You host the files in your own Drive. Keep clips small enough for your quota, and set the folder/files to Anyone with the link can view. GIF/image uploads are capped at 25 MB. Sh1tP0$t3r stores no user media.</p>
      <label class="muted">Drive folder URL or ID</label>
      <input id="drive-folder" value="${escapeAttr(state.drive.folderInput || state.drive.folderId || "")}" placeholder="https://drive.google.com/drive/folders/...">
      <label class="muted">Optional Google OAuth Client ID</label>
      <input id="drive-client" value="${escapeAttr(state.drive.clientId || "")}" placeholder="xxxxx.apps.googleusercontent.com">
      <div class="actions">
        <button type="button" id="drive-save">Save Drive prefs</button>
        <button type="button" class="primary" id="drive-connect">Connect Google Drive</button>
      </div>
      <div class="actions">
        <button type="button" id="drive-open-folder">Open Drive folder</button>
        <button type="button" id="drive-upload-open"><span class="drive-badge">Drive</span> Upload media</button>
      </div>
      <p class="muted" id="drive-status">${loadDriveToken() ? "Drive connected for this browser session." : "OAuth is optional. You can still paste a public share link."}</p>
    </div>
    <div class="toolblock">
      <h2>Secret Message</h2>
      <p class="muted">Encrypt a post with the group key before it hits Disqus. Sh1tP0$t3r auto-decrypts [[SH1T:v1:...]] blocks into dark-purple code text. Leave the passphrase blank to use the built-in group key.</p>
      <label class="muted">Optional custom group passphrase</label>
      <input id="secret-pass" type="password" value="${escapeAttr(state.secretPassphrase || "")}" placeholder="Built-in Sh1tP0$t3r group key">
      <div class="actions">
        <button type="button" id="secret-pass-save">Save passphrase</button>
        <button type="button" class="primary" id="secret-open">Open Secret Message</button>
      </div>
      <textarea id="secret-input" rows="3" placeholder="Type a secret note...">{boom}Meet me after the credits{/}</textarea>
      <div class="actions">
        <button type="button" class="primary" id="secret-encrypt">Encrypt</button>
        <button type="button" id="secret-decrypt">Decrypt</button>
      </div>
      <div class="secret-preview" id="secret-preview"></div>
    </div>
    <div class="toolblock">
      <h2>Chat FX composer</h2>
      <p class="muted">Wrap Disqus text in tags like {boom}Absolute cinema{/}. Animations replay every ${Number(state.chatFxLoopSec) || 10}s. Select text in a comment, or type the phrase in the LMO popover. Tap the preview to replay the animation.</p>
      <textarea id="fx-input" rows="3" placeholder="Type a shitpost...">{boom}Absolute cinema{/}</textarea>
      <div class="fx-buttons" id="fx-buttons">
        ${["boom", "throb", "melt", "flip", "shake", "rainbow", "confetti", "spoiler"]
          .map((tag) => `<button type="button" data-fx="${tag}">{${tag}}</button>`)
          .join("")}
      </div>
      <div class="fx-preview" id="fx-preview"></div>
      <div class="actions">
        <button type="button" class="primary" id="fx-copy">Copy tagged text</button>
        <button type="button" id="fx-insert">Insert into Disqus</button>
      </div>
    </div>
    <div class="toolblock">
      <h2>Soundboard and name-match tester</h2>
      <p class="muted">Play every bundled upvote/downvote clip, or type a Disqus name variant to see which LMO regular it matches.</p>
      <label class="row"><input id="voice-toggle" type="checkbox" ${state.voiceEnabled !== false ? "checked" : ""}> Play vote reaction sounds</label>
      <div class="row">
        <input id="voice-name" placeholder="Meteor Bob Junior or Sir Yancelot">
        <button type="button" class="primary" id="voice-match">Match</button>
      </div>
      <p class="muted" id="voice-match-result">No name tested yet.</p>
      <div class="sound-grid" id="sound-grid"></div>
      <h2>Super Upvote Masher</h2>
      <p class="muted">Mash this arcade upvote. The first Disqus tap still votes for real; later taps keep the upvote and fire combo FX. Shared totals sync for every Sh1tP0$t3r user.</p>
      <button type="button" class="s1p-super-masher" id="super-masher">▲ SUPER UPVOTE</button>
      <p class="muted" id="super-masher-label">Combo 0 · tap to start the arcade.</p>
      <p class="muted" id="super-shared-total">Shared Super Upvotes: loading…</p>
      <div class="list" id="super-leaderboard"></div>
      <h2>Voice rules</h2>
      <div id="voice-rules"></div>
      <label class="muted">Add a person</label>
      <input id="voice-rule-label" placeholder="Display label">
      <input id="voice-rule-aliases" placeholder="Aliases, comma separated">
      <input id="voice-rule-up" placeholder="Upvote speech line">
      <input id="voice-rule-down" placeholder="Optional downvote speech line">
      <div class="actions">
        <button type="button" class="primary" id="voice-rule-add">Add rule</button>
      </div>
    </div>
    <div class="toolblock">
      <h2>Live thread mode</h2>
      <p class="muted">Auto-refresh the current page. Countdown: <span class="countdown" id="refresh-count">${state.refreshSec ? refreshLeft : "off"}</span></p>
      <select id="refresh-select">
        <option value="0">Off</option>
        <option value="15">Every 15s</option>
        <option value="30">Every 30s</option>
        <option value="60">Every 60s</option>
      </select>
    </div>
    <div class="toolblock">
      <h2>Reading modes</h2>
      <label class="row"><input id="compact-toggle" type="checkbox" ${state.compact ? "checked" : ""}> Compact dark / shitpost mode</label>
      <label class="row"><input id="reader-toggle" type="checkbox" ${state.readerPreferred ? "checked" : ""}> Prefer LMO article + Disqus viewer</label>
      <label class="row"><input id="remove-ads-toggle" type="checkbox" ${state.removeAds ? "checked" : ""}> Remove Ads</label>
      <label class="row"><input id="auto-open-embeds" type="checkbox" ${resolvedAutoOpenEmbeds(state) ? "checked" : ""}> Auto-open embeds</label>
      <label class="muted" for="fx-loop-sec">Chat FX replay every <span id="fx-loop-label">${Number(state.chatFxLoopSec) || 10}</span>s</label>
      <input id="fx-loop-sec" type="range" min="1" max="60" step="1" value="${Number(state.chatFxLoopSec) || 10}">
      <div class="actions">
        <button type="button" id="jump-tools">Jump to newest</button>
        <button type="button" id="reader-now">Open reader view</button>
      </div>
    </div>
    <div class="toolblock">
      <h2>User highlights</h2>
      <div class="row">
        <input id="highlight-name" placeholder="Disqus username">
        <input id="highlight-color" type="color" value="#b6ff3b">
        <button type="button" id="highlight-add">Add</button>
      </div>
      <div>${highlightRows || '<p class="muted">No highlights yet.</p>'}</div>
    </div>
    <div class="toolblock">
      <h2>Muted users</h2>
      <div class="row">
        <input id="mute-name" placeholder="Username to collapse">
        <button type="button" id="mute-add">Mute</button>
      </div>
      <div>${muteRows || '<p class="muted">No mutes yet.</p>'}</div>
    </div>
    <div class="toolblock">
      <h2>Meme / reaction drawer</h2>
      <div class="row">
        <input id="snip-label" placeholder="Label">
        <input id="snip-value" placeholder="GIF URL or text snippet">
        <button type="button" id="snip-add">Save</button>
      </div>
      ${snippetRows}
    </div>
  `;

  document.getElementById("refresh-select").value = String(state.refreshSec || 0);
  bindAccountManager(els.tools);
  wireChatFxTools();
  wireVoiceTools();
  wireSecretTools();
  document.getElementById("embed-run").onclick = runEmbedTester;
  document.getElementById("embed-clear").onclick = () => {
    document.getElementById("embed-preview").innerHTML = "";
    document.getElementById("embed-clear").classList.add("hidden");
  };
  document.getElementById("drive-save").onclick = saveDrivePrefs;
  document.getElementById("drive-connect").onclick = connectDriveFromTools;
  document.getElementById("drive-open-folder").onclick = openDriveFolder;
  document.getElementById("drive-upload-open").onclick = openUploadSheet;
  document.getElementById("refresh-select").onchange = (event) => {
    state.refreshSec = Number(event.target.value);
    persist();
    setupRefresh();
  };
  document.getElementById("compact-toggle").onchange = (event) => {
    state.compact = event.target.checked;
    persist();
    sendSettings();
  };
  document.getElementById("reader-toggle").onchange = (event) => {
    state.readerPreferred = event.target.checked;
    nav.mode = state.readerPreferred ? "reader" : "live";
    persist();
  };
  document.getElementById("remove-ads-toggle").onchange = (event) => {
    state.removeAds = event.target.checked;
    persist();
    persistRemoveAdsCookie();
    sendSettings();
    if (nav.current) navigate(nav.current, { push: false, reload: true });
  };
  document.getElementById("auto-open-embeds").onchange = (event) => {
    state.autoOpenEmbeds = event.target.checked;
    persist();
    sendSettings();
  };
  document.getElementById("fx-loop-sec").oninput = (event) => {
    state.chatFxLoopSec = Number(event.target.value) || 10;
    const label = document.getElementById("fx-loop-label");
    if (label) label.textContent = String(state.chatFxLoopSec);
    persist();
    setChatFxLoopInterval(state.chatFxLoopSec);
    sendSettings();
  };
  document.getElementById("jump-tools").onclick = jumpNewest;
  document.getElementById("reader-now").onclick = () => {
    nav.mode = "reader";
    navigate(nav.current, { push: false });
  };
  document.getElementById("highlight-add").onclick = () => {
    const name = document.getElementById("highlight-name").value.trim();
    const color = document.getElementById("highlight-color").value;
    if (!name) return;
    state.highlights[name] = color;
    persist();
    sendSettings();
    renderTools();
  };
  document.getElementById("mute-add").onclick = () => {
    const name = document.getElementById("mute-name").value.trim();
    if (!name || state.mutes.includes(name)) return;
    state.mutes.push(name);
    persist();
    sendSettings();
    renderTools();
  };
  document.getElementById("snip-add").onclick = () => {
    const label = document.getElementById("snip-label").value.trim();
    const value = document.getElementById("snip-value").value.trim();
    if (!label || !value) return;
    state.snippets.unshift({ id: uid(), label, value });
    persist();
    renderTools();
  };
  els.tools.querySelectorAll("[data-unhighlight]").forEach((button) => {
    button.onclick = () => {
      delete state.highlights[button.dataset.unhighlight];
      persist();
      sendSettings();
      renderTools();
    };
  });
  els.tools.querySelectorAll("[data-unmute]").forEach((button) => {
    button.onclick = () => {
      state.mutes = state.mutes.filter((name) => name !== button.dataset.unmute);
      persist();
      sendSettings();
      renderTools();
    };
  });
  els.tools.querySelectorAll("[data-copy]").forEach((button) => {
    button.onclick = async () => {
      const snippet = state.snippets.find((item) => item.id === button.dataset.copy);
      if (!snippet) return;
      await copyText(snippet.value);
      setStatus(`Copied: ${snippet.label}`);
    };
  });
  els.tools.querySelectorAll("[data-delsnip]").forEach((button) => {
    button.onclick = () => {
      state.snippets = state.snippets.filter((item) => item.id !== button.dataset.delsnip);
      persist();
      renderTools();
    };
  });
}

function wireChatFxTools() {
  const input = document.getElementById("fx-input");
  const preview = document.getElementById("fx-preview");
  const refresh = () => {
    preview.innerHTML = renderChatFxHtml(input.value);
  };
  bindChatFx(preview);
  input.addEventListener("input", refresh);
  refresh();
  document.getElementById("fx-buttons").onclick = (event) => {
    const button = event.target.closest("[data-fx]");
    if (!button) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const hasSelection = end > start;
    if (hasSelection) {
      const tagged = wrapChatFx(input.value.slice(start, end), button.dataset.fx);
      input.value = input.value.slice(0, start) + tagged + input.value.slice(end);
      const caret = start + tagged.length;
      input.setSelectionRange?.(caret, caret);
    } else if (input.value.trim()) {
      const inner = input.value.replace(/^\{[a-z]+\}([\s\S]*)\{\/[a-z]*\}$/i, "$1");
      input.value = wrapChatFx(inner, button.dataset.fx);
      input.setSelectionRange?.(input.value.length, input.value.length);
    }
    refresh();
  };
  document.getElementById("fx-copy").onclick = async () => {
    await copyText(input.value);
    setStatus("Copied Chat FX text");
  };
  document.getElementById("fx-insert").onclick = () => insertShareLink(input.value);
}

function clipButtons(rule) {
  const ups = (rule.upvote?.clips || []).map(
    (clip, index) =>
      `<button type="button" data-play-clip="${escapeAttr(clip)}" data-play-speech="${escapeAttr(rule.upvote.speech?.[index] || rule.upvote.speech?.[0] || "")}">${escapeHtml(rule.label)} up ${index + 1}</button>`
  );
  const downs = (rule.downvote?.clips || []).map(
    (clip, index) =>
      `<button type="button" data-play-clip="${escapeAttr(clip)}" data-play-speech="${escapeAttr(rule.downvote.speech?.[index] || "")}">${escapeHtml(rule.label)} down ${index + 1}</button>`
  );
  return [...ups, ...downs].join("");
}

async function refreshSharedSuperBoard() {
  const totalNode = document.getElementById("super-shared-total");
  const board = document.getElementById("super-leaderboard");
  if (!totalNode && !board) return;
  try {
    const snapshot = await fetchSharedSuperUpvotes();
    if (totalNode) {
      totalNode.textContent = snapshot?.ok
        ? `Shared Super Upvotes: ${snapshot.total || 0} · ${snapshot.backend === "upstash" ? "Upstash Redis" : "local memory"}`
        : "Shared Super Upvotes unavailable";
    }
    if (board) {
      const rows = snapshot?.leaderboard || [];
      board.innerHTML = rows.length
        ? rows
            .map(
              (entry) =>
                `<div class="card"><strong>${escapeHtml(entry.name)}</strong><div class="muted">${Number(entry.count) || 0} Super Upvotes</div></div>`
            )
            .join("")
        : `<p class="muted">No shared Super Upvotes yet. Mash a Disqus upvote combo to start the board.</p>`;
    }
  } catch {
    if (totalNode) totalNode.textContent = "Shared Super Upvotes unavailable";
  }
}

function wireVoiceTools() {
  const rules = mergedVoiceRules(state.voiceRules);
  document.getElementById("sound-grid").innerHTML = rules.map(clipButtons).join("");
  refreshFolderClips("/sounds/bob").then((clips) => {
    const bob = rules.find((rule) => rule.id === "bob-hothman");
    if (bob && clips.length) bob.upvote.clips = clips;
    const grid = document.getElementById("sound-grid");
    if (grid) grid.innerHTML = mergedVoiceRules(state.voiceRules).map(clipButtons).join("");
    preloadClips(mergedVoiceRules(state.voiceRules).flatMap((rule) => [...(rule.upvote?.clips || []), ...(rule.downvote?.clips || [])])).catch(() => {});
  });
  if (!document.getElementById("s1p-super-style")) {
    const style = document.createElement("style");
    style.id = "s1p-super-style";
    style.textContent = superUpvoteCss();
    document.head.appendChild(style);
  }
  bindMasher(document.getElementById("super-masher"), document.getElementById("super-masher-label"));
  refreshSharedSuperBoard();
  document.getElementById("voice-rules").innerHTML = rules
    .map(
      (rule) => `
      <div class="card">
        <strong>${escapeHtml(rule.label)}</strong>
        <div class="muted">${escapeHtml((rule.aliases || []).join(", "))}</div>
        ${rule.id && state.voiceRules.some((item) => item.id === rule.id) ? `<button type="button" class="danger" data-delrule="${escapeAttr(rule.id)}">Remove</button>` : ""}
      </div>`
    )
    .join("");
  document.getElementById("sound-grid").onclick = async (event) => {
    const button = event.target.closest("[data-play-clip]");
    if (!button) return;
    await unlockAudio();
    const result = await playVoiceAction(
      toolsTestAction(button.dataset.playClip, button.dataset.playSpeech)
    );
    setStatus(result.ok ? `Played ${button.dataset.playClip}` : "Could not play that clip");
  };
  document.getElementById("voice-match").onclick = async () => {
    const name = document.getElementById("voice-name").value.trim();
    const rule = matchVoiceRule(name, state.voiceRules);
    const result = document.getElementById("voice-match-result");
    if (!rule) {
      result.textContent = `${name || "That name"} did not match a voice rule.`;
      return;
    }
    const action = pickVoiceAction(rule, "up");
    result.textContent = `${name} → ${rule.label}`;
    await unlockAudio();
    await playVoiceAction(action);
  };
  document.getElementById("voice-toggle").onchange = (event) => {
    state.voiceEnabled = event.target.checked;
    persist();
    sendSettings();
  };
  document.getElementById("voice-rule-add").onclick = () => {
    const label = document.getElementById("voice-rule-label").value.trim();
    const aliases = document.getElementById("voice-rule-aliases").value.split(",").map((item) => item.trim()).filter(Boolean);
    const up = document.getElementById("voice-rule-up").value.trim();
    const down = document.getElementById("voice-rule-down").value.trim();
    if (!label || !aliases.length || !up) return;
    state.voiceRules.unshift({
      id: uid(),
      label,
      aliases,
      upvote: { clips: [], speech: [up], speechVoice: "female" },
      downvote: down ? { clips: [], speech: [down], speechVoice: "female" } : undefined,
    });
    persist();
    sendSettings();
    renderTools();
  };
  document.getElementById("voice-rules").onclick = (event) => {
    const button = event.target.closest("[data-delrule]");
    if (!button) return;
    state.voiceRules = state.voiceRules.filter((rule) => rule.id !== button.dataset.delrule);
    persist();
    sendSettings();
    renderTools();
  };
}

async function runEmbedTester() {
  const url = document.getElementById("embed-input").value.trim();
  const preview = document.getElementById("embed-preview");
  preview.innerHTML = `<p class="muted">Resolving…</p>`;
  try {
    const response = await fetch(`/api/embed?url=${encodeURIComponent(url)}`);
    const info = await response.json();
    preview.innerHTML = renderEmbedPreview(info, url);
    document.getElementById("embed-clear")?.classList.remove("hidden");
    document.getElementById("embed-input")?.scrollIntoView({ block: "nearest" });
  } catch (error) {
    preview.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
  }
}

function openMemeDrawer() {
  openSheet(`
    <h2>Quick meme drawer</h2>
    <p class="muted">One-tap copy, then paste into a Disqus reply.</p>
    <div class="list">
      ${state.snippets
        .map(
          (snippet) => `
        <button type="button" data-copy-sheet="${escapeAttr(snippet.id)}">
          <strong>${escapeHtml(snippet.label)}</strong>
          <div class="muted">${escapeHtml(snippet.value)}</div>
        </button>`
        )
        .join("")}
    </div>
    <div class="actions"><button type="button" id="sheet-close">Close</button></div>
  `);
  document.getElementById("sheet-close").onclick = closeSheet;
  els.sheet.querySelectorAll("[data-copy-sheet]").forEach((button) => {
    button.onclick = async () => {
      const snippet = state.snippets.find((item) => item.id === button.dataset.copySheet);
      if (!snippet) return;
      await copyText(snippet.value);
      if (pendingComposerId) insertShareLink(snippet.value, pendingComposerId);
      setStatus(`Copied: ${snippet.label}`);
      closeSheet();
    };
  });
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

function saveDrivePrefs() {
  const folderInput = document.getElementById("drive-folder")?.value.trim() || state.drive.folderInput;
  const clientId = document.getElementById("drive-client")?.value.trim() || state.drive.clientId;
  state.drive.folderInput = folderInput;
  state.drive.folderId = extractDriveFolderId(folderInput);
  state.drive.clientId = clientId;
  persist();
  setStatus(state.drive.folderId ? `Drive folder ${state.drive.folderId}` : "Drive prefs saved");
}

async function connectDriveFromTools() {
  saveDrivePrefs();
  try {
    await connectGoogleDrive(state.drive.clientId);
    setStatus("Google Drive connected");
    const status = document.getElementById("drive-status");
    if (status) status.textContent = "Drive connected for this browser session.";
  } catch (error) {
    setStatus(error.message);
  }
}

function openDriveFolder() {
  saveDrivePrefs();
  window.open(folderOpenUrl(state.drive.folderId), "_blank", "noopener,noreferrer");
}

function secretPassphrase() {
  return state.secretPassphrase || "";
}

function openSecretSheet(prefill = "") {
  openSheet(`
    <h2>Secret Message</h2>
    <p class="muted">Type plain English, then encrypt it into a Disqus-safe [[SH1T:v1:...]] block. Inside Sh1tP0$t3r the comment decrypts automatically.</p>
    <textarea id="secret-sheet-input" rows="4" placeholder="Type the secret post...">${escapeHtml(prefill)}</textarea>
    <div class="secret-preview" id="secret-sheet-preview"></div>
    <div class="actions">
      <button type="button" id="sheet-close">Close</button>
      <button type="button" id="secret-sheet-copy">Encrypt & Copy</button>
      <button type="button" class="primary" id="secret-sheet-insert">Encrypt & Insert</button>
    </div>
  `);
  document.getElementById("sheet-close").onclick = closeSheet;
  document.getElementById("secret-sheet-copy").onclick = async () => {
    try {
      const block = await encryptSecret(document.getElementById("secret-sheet-input").value, secretPassphrase());
      await copyText(block);
      document.getElementById("secret-sheet-preview").innerHTML = `<p class="muted">${escapeHtml(block)}</p>`;
      setStatus("Encrypted secret copied");
    } catch (error) {
      setStatus(error.message);
    }
  };
  document.getElementById("secret-sheet-insert").onclick = async () => {
    try {
      const block = await encryptSecret(document.getElementById("secret-sheet-input").value, secretPassphrase());
      insertShareLink(block, pendingComposerId);
      closeSheet();
      setStatus("Encrypted secret inserted into Disqus");
    } catch (error) {
      setStatus(error.message);
    }
  };
}

function wireSecretTools() {
  bindChatFx(document);
  bindSecretMessages(document);
  document.getElementById("secret-pass-save").onclick = () => {
    state.secretPassphrase = document.getElementById("secret-pass").value.trim();
    persist();
    sendSettings();
    setStatus(state.secretPassphrase ? "Custom group passphrase saved" : "Using the built-in group key");
  };
  document.getElementById("secret-open").onclick = () => openSecretSheet(document.getElementById("secret-input").value);
  document.getElementById("secret-encrypt").onclick = async () => {
    const preview = document.getElementById("secret-preview");
    try {
      const plain = document.getElementById("secret-input").value;
      const block = await encryptSecret(plain, secretPassphrase());
      preview.innerHTML = `<p class="muted">${escapeHtml(block)}</p><div class="s1p-secret">${renderSecretHtml(plain, block)}</div>`;
      const body = preview.querySelector(".s1p-secret-body");
      if (body) body.innerHTML = renderChatFxHtml(plain);
    } catch (error) {
      preview.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
    }
  };
  document.getElementById("secret-decrypt").onclick = async () => {
    const preview = document.getElementById("secret-preview");
    try {
      const raw = document.getElementById("secret-input").value.trim();
      const plain = await decryptSecret(raw, secretPassphrase());
      preview.innerHTML = `<div class="s1p-secret">${renderSecretHtml(plain, raw)}</div>`;
      const body = preview.querySelector(".s1p-secret-body");
      if (body) body.innerHTML = renderChatFxHtml(plain);
      document.getElementById("secret-input").value = plain;
    } catch (error) {
      preview.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
    }
  };
  document.getElementById("secret-preview").addEventListener("s1p-secret-toggle", (event) => {
    const box = event.target.closest?.(".s1p-secret");
    if (!box || box.dataset.s1pRaw === "1") return;
    const body = box.querySelector(".s1p-secret-body");
    if (body) body.innerHTML = renderChatFxHtml(box.dataset.s1pPlain || "");
  });
}

function insertShareLink(shareUrl, composerId = pendingComposerId) {
  copyText(shareUrl);
  showBrowser();
  els.browser.contentWindow?.postMessage(
    { source: "sh1tp0st3r-shell", type: "insert-composer", text: shareUrl, composerId: composerId || "" },
    "*"
  );
  setStatus("Drive link copied — paste or insert into Disqus");
}

let uploadMode = "av";

function driveBadgeHtml() {
  return `<span class="drive-badge" title="Google Drive upload">Drive</span>`;
}

function setUploadMode(mode) {
  uploadMode = mode;
  const fileInput = document.getElementById("drive-file");
  const hint = document.getElementById("drive-mode-hint");
  document.getElementById("drive-mode-av")?.classList.toggle("primary", mode === "av");
  document.getElementById("drive-mode-image")?.classList.toggle("primary", mode === "image");
  if (!fileInput) return;
  fileInput.value = "";
  if (mode === "image") {
    fileInput.accept = ".gif,.png,.jpg,.jpeg,.webp,image/gif,image/png,image/jpeg,image/webp";
    if (hint) hint.textContent = "GIF / Image: .gif .png .jpg .jpeg .webp · 25 MB max";
  } else {
    fileInput.accept = ".mp3,.m4a,.mp4,.mov,.webm,audio/mpeg,audio/mp4,video/mp4,video/quicktime,video/webm";
    if (hint) hint.textContent = "Audio / Video: .mp3 .m4a .mp4 .mov .webm";
  }
  const size = document.getElementById("drive-file-size");
  if (size) size.textContent = "";
}

function openUploadSheet(composerId = pendingComposerId) {
  pendingComposerId = composerId || pendingComposerId;
  const token = loadDriveToken();
  uploadMode = "av";
  openSheet(`
    <h2><span class="drive-badge">Drive</span> Upload to Disqus</h2>
    <p class="note">Files go to your Google Drive, not this app. Sharing must be Anyone with the link can view. GIF/image uploads are limited to 25 MB so a thread cannot blow up your Drive.</p>
    <p class="muted">${token ? "Drive is connected." : "Connect Drive in Tools, or use the paste-link workflow below."}</p>
    <div class="actions">
      <button type="button" class="primary" id="drive-mode-av">Audio / Video</button>
      <button type="button" id="drive-mode-image">GIF / Image</button>
    </div>
    <p class="muted" id="drive-mode-hint">Audio / Video: .mp3 .m4a .mp4 .mov .webm</p>
    <input id="drive-file" type="file" accept=".mp3,.m4a,.mp4,.mov,.webm,audio/mpeg,audio/mp4,video/mp4,video/quicktime,video/webm">
    <p class="muted" id="drive-file-size"></p>
    <div class="progress"><span id="drive-progress"></span></div>
    <div class="actions">
      <button type="button" class="primary" id="drive-do-upload">Upload to Drive</button>
      <button type="button" id="drive-open-folder-sheet">Open folder</button>
    </div>
    <label class="muted">Or paste a public Drive share link</label>
    <div class="row">
      <input id="drive-paste" type="url" placeholder="https://drive.google.com/file/d/...">
      <button type="button" id="drive-format">Format + copy</button>
    </div>
    <p class="muted" id="drive-upload-status"></p>
    <div class="actions"><button type="button" id="sheet-close">Close</button></div>
  `);
  document.getElementById("sheet-close").onclick = closeSheet;
  document.getElementById("drive-open-folder-sheet").onclick = openDriveFolder;
  document.getElementById("drive-mode-av").onclick = () => setUploadMode("av");
  document.getElementById("drive-mode-image").onclick = () => setUploadMode("image");
  document.getElementById("drive-file").onchange = () => {
    const file = document.getElementById("drive-file").files?.[0];
    const size = document.getElementById("drive-file-size");
    if (!file) {
      size.textContent = "";
      return;
    }
    size.textContent = `${file.name} · ${formatBytes(file.size)}`;
    if (uploadMode === "image" && imageExceedsLimit(file)) {
      size.textContent += ` — over the 25 MB GIF/image limit (${formatBytes(IMAGE_MAX_BYTES)}). Choose a smaller file.`;
      size.classList.add("warn");
    } else {
      size.classList.remove("warn");
    }
  };
  document.getElementById("drive-format").onclick = () => {
    const pasted = document.getElementById("drive-paste").value.trim();
    const id = extractDriveFileId(pasted);
    if (!id) {
      document.getElementById("drive-upload-status").textContent = "That is not a Google Drive file link.";
      return;
    }
    const kind = /#sh1tp0st3r-audio/i.test(pasted)
      ? "audio"
      : /#sh1tp0st3r-video/i.test(pasted)
        ? "video"
        : /#sh1tp0st3r-gif/i.test(pasted)
          ? "gif"
          : /#sh1tp0st3r-image/i.test(pasted)
            ? "image"
            : "";
    const share = formatDriveShareUrl(id, kind);
    insertShareLink(share);
    document.getElementById("drive-upload-status").textContent = share;
  };
  document.getElementById("drive-do-upload").onclick = runDriveUpload;
}

async function runDriveUpload() {
  const status = document.getElementById("drive-upload-status");
  const file = document.getElementById("drive-file").files?.[0];
  if (!isAllowedMediaFile(file, uploadMode)) {
    status.textContent =
      uploadMode === "image"
        ? "Choose a .gif, .png, .jpg, .jpeg, or .webp file."
        : "Choose an .mp3, .m4a, .mp4, .mov, or .webm file.";
    return;
  }
  if (uploadMode === "image" && imageExceedsLimit(file)) {
    status.textContent = `${file.name} is ${formatBytes(file.size)}. GIF/image uploads must be 25 MB or smaller.`;
    return;
  }
  let token = loadDriveToken();
  if (!token) {
    if (!state.drive.clientId) {
      status.textContent = "Add a Google OAuth Client ID in Tools, or paste a share link instead.";
      return;
    }
    try {
      token = await connectGoogleDrive(state.drive.clientId);
    } catch (error) {
      status.textContent = error.message;
      return;
    }
  }
  const bar = document.getElementById("drive-progress");
  status.textContent = "Uploading…";
  try {
    let uploaded;
    try {
      uploaded = await uploadDriveFile({
        file,
        folderId: state.drive.folderId,
        accessToken: token.accessToken,
        onProgress: (ratio) => {
          bar.style.width = `${Math.round(ratio * 100)}%`;
        },
      });
    } catch (error) {
      if (state.drive.folderId && (error.status === 403 || error.status === 404)) {
        status.textContent = "Folder write needs Drive access; uploading to My Drive instead…";
        uploaded = await uploadDriveFile({
          file,
          folderId: "",
          accessToken: token.accessToken,
          onProgress: (ratio) => {
            bar.style.width = `${Math.round(ratio * 100)}%`;
          },
        });
      } else {
        throw error;
      }
    }
    await makeDriveFilePublic(uploaded.id, token.accessToken);
    const kind = mediaKindFromName(file.name);
    const share = formatDriveShareUrl(uploaded.id, kind);
    insertShareLink(share);
    status.textContent = share;
  } catch (error) {
    status.textContent = error.message;
  }
}

function jumpNewest() {
  showBrowser();
  els.browser.contentWindow?.postMessage({ source: "sh1tp0st3r-shell", type: "jump-newest" }, "*");
}

function setupRefresh() {
  clearInterval(refreshTimer);
  clearInterval(countdownTimer);
  refreshTimer = null;
  countdownTimer = null;
  if (!state.refreshSec) {
    refreshLeft = 0;
    updateChrome();
    return;
  }
  refreshLeft = state.refreshSec;
  countdownTimer = setInterval(() => {
    refreshLeft -= 1;
    if (refreshLeft <= 0) refreshLeft = state.refreshSec;
    updateChrome();
    const count = document.getElementById("refresh-count");
    if (count) count.textContent = `${refreshLeft}s`;
  }, 1000);
  refreshTimer = setInterval(() => {
    if (nav.tab === "lmo" || els.browser.src) {
      els.browser.contentWindow?.location.reload();
    }
  }, state.refreshSec * 1000);
}

function stripHash(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.href;
  } catch {
    return url;
  }
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}

function renderAccountManagerHtml() {
  const rows = accounts
    .map((account) => {
      const shown = visiblePasswords.has(account.id);
      return `
        <div class="card" data-account-id="${escapeAttr(account.id)}">
          <strong>${escapeHtml(accountLabel(account))}</strong>
          <div class="muted">${escapeHtml(account.username)}</div>
          <div class="muted">${escapeHtml(maskPassword(account.password, shown))}</div>
          <label class="row"><input type="checkbox" data-autologin-account="${escapeAttr(account.id)}" ${account.autoLogin ? "checked" : ""}> Auto-login</label>
          <div class="actions">
            <button type="button" data-toggle-pass="${escapeAttr(account.id)}">${shown ? "Hide" : "Show"}</button>
            <button type="button" data-edit-account="${escapeAttr(account.id)}">Edit</button>
            <button type="button" class="danger" data-delete-account="${escapeAttr(account.id)}">Delete</button>
          </div>
        </div>`;
    })
    .join("");
  return `
    <h2>Disqus Password / Account Manager</h2>
    <p class="muted">Saved only in this browser's localStorage. Nothing is stored on the Render server. Auto-login stays on this device and stops if Disqus asks for a CAPTCHA, 2FA, or rejects the password.</p>
    <label class="muted">Optional nickname</label>
    <input data-account-nick placeholder="Movie night">
    <label class="muted">Email or username</label>
    <input data-account-user placeholder="you@example.com">
    <label class="muted">Password</label>
    <div class="row">
      <input data-account-pass type="password" placeholder="Disqus password">
      <button type="button" data-toggle-new-pass>Show</button>
    </div>
    <input type="hidden" data-account-edit-id value="">
    <div class="actions">
      <button type="button" class="primary" data-save-account>Save account</button>
      <button type="button" data-switch-account>Log out Disqus session</button>
    </div>
    <p class="muted" data-account-status>${accounts.length ? `${accounts.length} saved account${accounts.length === 1 ? "" : "s"}` : "No saved Disqus accounts yet."}</p>
    <div class="list">${rows || ""}</div>
  `;
}

function bindAccountManager(root) {
  if (!root) return;
  const nick = root.querySelector("[data-account-nick]");
  const user = root.querySelector("[data-account-user]");
  const pass = root.querySelector("[data-account-pass]");
  const editId = root.querySelector("[data-account-edit-id]");
  const status = root.querySelector("[data-account-status]");
  root.querySelector("[data-toggle-new-pass]")?.addEventListener("click", () => {
    if (!pass) return;
    pass.type = pass.type === "password" ? "text" : "password";
  });
  root.querySelector("[data-save-account]")?.addEventListener("click", () => {
    const payload = {
      nickname: nick?.value || "",
      username: user?.value || "",
      password: pass?.value || "",
    };
    const result = editId?.value
      ? updateAccount(accounts, editId.value, payload)
      : addAccount(accounts, payload);
    if (!result.ok) {
      if (status) status.textContent = result.error;
      return;
    }
    accounts = saveAccounts(result.accounts);
    if (nav.tab === "tools") renderTools();
    else if (nav.tab === "disqus") renderDisqus();
  });
  root.querySelector("[data-switch-account]")?.addEventListener("click", () => switchDisqusAccount());
  root.querySelectorAll("[data-toggle-pass]").forEach((button) => {
    button.onclick = () => {
      const id = button.dataset.togglePass;
      if (visiblePasswords.has(id)) visiblePasswords.delete(id);
      else visiblePasswords.add(id);
      if (nav.tab === "tools") renderTools();
      else renderDisqus();
    };
  });
  root.querySelectorAll("[data-edit-account]").forEach((button) => {
    button.onclick = () => {
      const account = accounts.find((item) => item.id === button.dataset.editAccount);
      if (!account) return;
      if (nick) nick.value = account.nickname || "";
      if (user) user.value = account.username || "";
      if (pass) pass.value = account.password || "";
      if (editId) editId.value = account.id;
      if (status) status.textContent = `Editing ${accountLabel(account)}`;
    };
  });
  root.querySelectorAll("[data-delete-account]").forEach((button) => {
    button.onclick = () => {
      accounts = saveAccounts(deleteAccount(accounts, button.dataset.deleteAccount));
      if (nav.tab === "tools") renderTools();
      else renderDisqus();
    };
  });
  root.querySelectorAll("[data-autologin-account]").forEach((input) => {
    input.onchange = () => {
      accounts = saveAccounts(setAccountAutoLogin(accounts, input.dataset.autologinAccount, input.checked));
      if (input.checked) resetAutoLoginState();
      if (nav.tab === "tools") renderTools();
      else renderDisqus();
      if (input.checked) maybeAutoLoginDisqus();
    };
  });
}

function notifyDisqusLogout() {
  const payload = { source: "sh1tp0st3r-shell", type: "disqus-logout" };
  for (const frame of tabFrames.values()) {
    try {
      frame.contentWindow?.postMessage(payload, "*");
    } catch {
      /* frame not ready */
    }
  }
}

async function switchDisqusAccount(accountId) {
  try {
    await fetch("/api/disqus/logout", { method: "POST", credentials: "same-origin" });
  } catch {
    /* local logout still continues */
  }
  notifyDisqusLogout();
  const loginUrl = "https://disqus.com/next/login/?forum=lastmovieoutpost";
  await navigate(loginUrl, { reload: true });
  if (accountId) fillActiveLogin(accountId, { submit: false });
  else renderLoginFill();
  setStatus("Disqus session cleared. Pick a saved account to fill.");
}

function fillActiveLogin(accountId, { submit = false } = {}) {
  const account = accounts.find((item) => item.id === accountId);
  if (!account) return;
  const payload = {
    source: "sh1tp0st3r-shell",
    type: "fill-login",
    username: account.username,
    password: account.password,
    submit,
  };
  try {
    els.browser.contentWindow?.postMessage(payload, "*");
  } catch {
    /* iframe not ready */
  }
}

function renderLoginFill() {
  if (!els.loginFill) return;
  if (!isDisqusLoginUrl(nav.current) || !accounts.length) {
    els.loginFill.classList.add("hidden");
    els.loginFill.innerHTML = "";
    return;
  }
  els.loginFill.classList.remove("hidden");
  els.loginFill.innerHTML = `
    <strong>Fill saved Disqus account</strong>
    <div class="row">
      <select id="login-fill-account">
        ${accounts
          .map((account) => `<option value="${escapeAttr(account.id)}">${escapeHtml(accountLabel(account))}</option>`)
          .join("")}
      </select>
      <button type="button" id="login-fill-btn">Fill</button>
      <button type="button" class="primary" id="login-fill-submit">Fill & Log In</button>
    </div>
    <p class="muted">Fill only inserts the saved email and password. If Disqus shows a CAPTCHA, complete it and tap Log In.</p>
  `;
  document.getElementById("login-fill-btn").onclick = () => {
    fillActiveLogin(document.getElementById("login-fill-account").value, { submit: false });
  };
  document.getElementById("login-fill-submit").onclick = () => {
    fillActiveLogin(document.getElementById("login-fill-account").value, { submit: true });
  };
}

function ensureFrame(tab) {
  let frame = tabFrames.get(tab.id);
  if (frame) return frame;
  frame = document.createElement("iframe");
  frame.className = "browser-frame";
  frame.title = tab.title || "Locked browser";
  frame.referrerPolicy = "no-referrer-when-downgrade";
  frame.dataset.tabId = tab.id;
  frame.addEventListener("load", () => onBrowserLoad(frame));
  els.stack.appendChild(frame);
  tabFrames.set(tab.id, frame);
  return frame;
}

function showActiveFrame() {
  const tab = activeTab();
  for (const [id, frame] of tabFrames.entries()) {
    frame.classList.toggle("active", id === tab.id);
  }
  syncNavFromTab();
}

function openInNewTab(url, { openerId = activeTab()?.id } = {}) {
  persistActiveTab();
  const { tab } = openTab(tabs, { url, title: url, openerId, activate: true });
  const frame = ensureFrame(tab);
  if (isDisqusLoginUrl(url)) {
    const opener = findTab(tabs, openerId);
    tab.sawDisqusLogin = true;
    tab.loginReturnUrl = pickLoginReturnUrl([opener?.url, nav.current, LMO_HOME]);
  }
  showActiveFrame();
  showBrowser();
  navigate(url, { push: true });
}

function renderTabSwitcher() {
  openSheet(`
    <h2>Tabs</h2>
    <div class="actions">
      <button type="button" class="primary" id="tab-new">New tab</button>
      <button type="button" id="sheet-close">Close</button>
    </div>
    <div class="tab-list">
      ${tabs.tabs
        .map(
          (tab) => `
        <div class="tab-row ${tab.id === tabs.activeId ? "active" : ""}">
          <button type="button" class="tab-open" data-switch-tab="${escapeAttr(tab.id)}">
            <strong>${escapeHtml(tab.title || tab.url)}</strong>
            <div class="muted">${escapeHtml(tab.url)}</div>
          </button>
          <button type="button" class="danger" data-close-tab="${escapeAttr(tab.id)}" ${tabs.tabs.length <= 1 ? "disabled" : ""}>×</button>
        </div>`
        )
        .join("")}
    </div>
  `);
  document.getElementById("sheet-close").onclick = closeSheet;
  document.getElementById("tab-new").onclick = () => {
    closeSheet();
    openInNewTab(LMO_HOME);
  };
  els.sheet.querySelectorAll("[data-switch-tab]").forEach((button) => {
    button.onclick = () => {
      persistActiveTab();
      switchTab(tabs, button.dataset.switchTab);
      showActiveFrame();
      showBrowser();
      updateChrome();
      renderLoginFill();
      closeSheet();
    };
  });
  els.sheet.querySelectorAll("[data-close-tab]").forEach((button) => {
    button.onclick = (event) => {
      event.stopPropagation();
      const id = button.dataset.closeTab;
      const frame = tabFrames.get(id);
      frame?.remove();
      tabFrames.delete(id);
      closeTab(tabs, id);
      showActiveFrame();
      updateChrome();
      renderTabSwitcher();
    };
  });
}

async function disqusAuthenticated() {
  try {
    const response = await fetch("/api/disqus/session");
    const data = await response.json();
    return Boolean(data.authenticated);
  } catch {
    return false;
  }
}

function currentLoginFrameState() {
  try {
    const doc = els.browser?.contentDocument;
    return {
      hash: els.browser?.contentWindow?.location?.hash || "",
      errorText: doc?.querySelector("#error-message")?.textContent || "",
      captcha: Boolean(doc?.querySelector(".g-recaptcha, iframe[src*='recaptcha']")),
    };
  } catch {
    return { hash: "", errorText: "", captcha: false };
  }
}

async function maybeBounceDisqusLogin(url, hash = "", extra = {}) {
  const tab = activeTab();
  if (!tab) return false;
  const frameState = currentLoginFrameState();
  const resolvedHash = hash || extra.hash || frameState.hash || "";
  const failed = loginPageLooksFailed({
    hash: resolvedHash,
    currentUrl: url,
    errorText: extra.errorText || frameState.errorText,
    captcha: Boolean(extra.captcha || frameState.captcha),
  });
  const returnUrl = pickLoginReturnUrl([tab.loginReturnUrl, tab.openerId && findTab(tabs, tab.openerId)?.url, LMO_HOME]);
  const authenticated = await disqusAuthenticated();
  if (!failed && (disqusAuthHashState(resolvedHash) === "success" || (authenticated && tab.sawDisqusLogin && !isDisqusLoginUrl(url)))) {
    tab.loginCompleted = true;
  }
  const bounce = shouldBounceDisqusLogin({
    currentUrl: url,
    hash: resolvedHash,
    authenticated,
    sawLogin: tab.sawDisqusLogin || isDisqusLoginUrl(url),
    loginCompleted: tab.loginCompleted,
    returnUrl,
    failed,
  });
  if (!bounce) return false;
  tab.loginCompleted = true;
  const openerId = tab.openerId;
  if (openerId && findTab(tabs, openerId) && tabs.tabs.length > 1) {
    const frame = tabFrames.get(tab.id);
    frame?.remove();
    tabFrames.delete(tab.id);
    closeTab(tabs, tab.id);
    switchTab(tabs, openerId);
    showActiveFrame();
    showBrowser();
    await navigate(returnUrl, { push: false, reload: true });
    resetAutoLoginState();
    setStatus("Disqus login finished — returned to the previous page");
    return true;
  }
  tab.sawDisqusLogin = false;
  showActiveFrame();
  showBrowser();
  await navigate(returnUrl, { push: true, reload: true });
  resetAutoLoginState();
  setStatus("Disqus login finished — returned to the previous page");
  return true;
}

function restoreSafeFrame(frame, blockedUrl) {
  if (restoringFrame) return;
  restoringFrame = true;
  const target = restoreTargetAfterBlock({
    currentUrl: nav.current,
    stack: nav.stack,
    index: nav.index,
    homeUrl: LMO_HOME,
  });
  nav.current = target;
  persistActiveTab();
  showBlockedNotice(blockedUrl || target, { background: true });
  frame.src = proxySrc(target);
  updateChrome();
  setTimeout(() => {
    restoringFrame = false;
  }, 900);
}

function onBrowserLoad(frame) {
  if (frame !== els.browser && frame.dataset.tabId !== tabs.activeId) return;
  sendSettings();
  try {
    const href = frame.contentWindow?.location?.href || "";
    if (!href || href === "about:blank") return;
    const logicalFromFrame =
      frame.contentDocument?.documentElement?.getAttribute("data-sh1tp0st3r-page") ||
      (href.includes("/proxy?url=") ? new URL(href).searchParams.get("url") : "");
    if (href.includes("/proxy?url=") || logicalFromFrame) {
      const url = logicalFromFrame || new URL(href).searchParams.get("url");
      const doc = frame.contentDocument;
      const locked = isDomainLockedDocument(doc);
      if (locked) {
        restoreSafeFrame(frame, blockedUrlFromDocument(doc, url || href));
        return;
      }
      if (url && isBrowsableUrl(url)) {
        const frameHash = frame.contentWindow?.location?.hash || "";
        nav.current = frameHash && !String(url).includes("#") ? `${url}${frameHash}` : url;
        persistActiveTab();
        updateChrome();
        renderLoginFill();
        maybeBounceDisqusLogin(url, frameHash, {
          errorText: doc?.querySelector("#error-message")?.textContent || "",
          captcha: Boolean(doc?.querySelector(".g-recaptcha, iframe[src*='recaptcha']")),
        });
        maybeHandleAutoLoginChallenge({
          captcha: Boolean(doc?.querySelector(".g-recaptcha, iframe[src*='recaptcha']")),
          twoFactor: Boolean(doc?.querySelector("input[name='code'], input[name='otp'], input[autocomplete='one-time-code']")),
          errorText: doc?.querySelector("#error-message")?.textContent || "",
        });
      } else if (url) {
        restoreSafeFrame(frame, url);
      }
    } else if (href && !href.startsWith(location.origin)) {
      if (isBrowsableUrl(href) || isTwitterAppTrap(href)) {
        const next = isTwitterAppTrap(href) ? twitterIntentToHttps(href) || href : href;
        frame.src = proxySrc(next);
        return;
      }
      restoreSafeFrame(frame, href);
    }
  } catch {
    if (nav.current && isBrowsableUrl(nav.current)) {
      frame.src = proxySrc(nav.current);
      return;
    }
    restoreSafeFrame(frame, "An ad or external page tried to leave the allowlist.");
  }
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = els.input.value.trim();
  if (value) navigate(value);
});

els.back.onclick = () => {
  if (nav.index <= 0) return;
  const nextIndex = nextSafeHistoryIndex(nav.stack, nav.index - 1);
  if (nextIndex < 0) return;
  nav.index = nextIndex;
  persistActiveTab();
  navigate(nav.stack[nav.index], { push: false });
};
els.forward.onclick = () => {
  if (nav.index >= nav.stack.length - 1) return;
  nav.index += 1;
  persistActiveTab();
  navigate(nav.stack[nav.index], { push: false });
};
els.reload.onclick = () => {
  if (nav.tab === "lmo" || !els.browser.classList.contains("hidden")) {
    els.browser.src = proxySrc(nav.current);
  } else if (nav.tab === "disqus") renderDisqus();
};
els.pin.onclick = pinCurrent;
els.upload.onclick = openUploadSheet;
if (els.media) els.media.onclick = openUploadSheet;
els.mode.onclick = () => {
  nav.mode = nav.mode === "reader" ? "live" : "reader";
  state.readerPreferred = nav.mode === "reader";
  persist();
  navigate(nav.current, { push: false });
};
els.newest.onclick = jumpNewest;
if (els.memes) els.memes.onclick = openMemeDrawer;
els.secret.onclick = () => openSecretSheet();
if (els.secretFab) els.secretFab.onclick = () => openSecretSheet();

els.tabs.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-tab]");
  if (button) setTab(button.dataset.tab);
});

els.browser.dataset.tabId = activeTab().id;
els.browser.addEventListener("load", () => onBrowserLoad(els.browser));
tabFrames.set(activeTab().id, els.browser);
els.tabsBtn.onclick = () => renderTabSwitcher();

function fromTopBrowser(event) {
  try {
    return event.source === els.browser.contentWindow;
  } catch {
    return false;
  }
}

window.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.source !== "sh1tp0st3r-inject") return;
  if (data.type === "ready") {
    if (!fromTopBrowser(event)) {
      sendSettings();
      return;
    }
    if (data.url && isBrowsableUrl(data.url)) nav.current = data.url;
    if (data.title) nav.title = data.title;
    persistActiveTab();
    updateChrome();
    sendSettings();
    renderLoginFill();
    maybeBounceDisqusLogin(data.url || nav.current, data.hash || "", data);
  }
  if (data.type === "navigate" && data.url) {
    if (isDisqusLoginUrl(data.url) && isLmoUrl(nav.current)) openInNewTab(data.url);
    else if (shouldOpenOffArticleTab({ currentUrl: nav.current, targetUrl: data.url })) openInNewTab(data.url);
    else navigate(data.url);
  }
  if (data.type === "open-tab" && data.url) openInNewTab(data.url);
  if (data.type === "open-external" && data.url) {
    window.open(data.url, "_blank", "noopener,noreferrer");
  }
  if ((data.type === "blocked" || data.type === "blocked-frame") && data.url) {
    showBlockedNotice(data.url, { background: data.background !== false || data.type === "blocked-frame" });
  }
  if (data.type === "media" && data.url) openMediaSheet(data.url);
  if (data.type === "secret-sheet") {
    pendingComposerId = data.composerId || pendingComposerId;
    openSecretSheet(data.text || "");
  }
  if (data.type === "composer-drive") {
    pendingComposerId = data.composerId || "";
    openUploadSheet(pendingComposerId);
  }
  if (data.type === "composer-meme") {
    pendingComposerId = data.composerId || "";
    openMemeDrawer();
  }
  if (data.type === "play-voice" && data.action) {
    playVoiceAction(data.action);
  }
  if (data.type === "login-filled") {
    if (data.exact === false) setStatus("Saved password did not fill cleanly — tap Fill again");
    else setStatus(data.captcha || data.twoFactor ? "Filled saved login — complete the CAPTCHA or 2FA, then tap Log In" : "Filled saved Disqus login");
    maybeHandleAutoLoginChallenge(data);
  }
  if (data.type === "disqus-auth" || data.type === "disqus-auth-close" || data.type === "close-popup") {
    const hash = data.hash || "";
    const url = data.url || nav.current;
    const state = disqusAuthHashState(hash);
    if (data.type === "close-popup" || data.type === "disqus-auth-close") {
      if (state === "cancel") {
        const tab = activeTab();
        if (tab?.openerId && (isDisqusLoginUrl(tab.url) || tab.sawDisqusLogin)) {
          const returnUrl = pickLoginReturnUrl([tab.loginReturnUrl, findTab(tabs, tab.openerId)?.url, LMO_HOME]);
          const frame = tabFrames.get(tab.id);
          frame?.remove();
          tabFrames.delete(tab.id);
          closeTab(tabs, tab.id);
          switchTab(tabs, tab.openerId);
          showActiveFrame();
          navigate(returnUrl, { push: false, reload: true });
        }
        return;
      }
      maybeBounceDisqusLogin(url, hash, data);
      return;
    }
    maybeBounceDisqusLogin(url, hash, data);
  }
});

if (!document.getElementById("s1p-suno-style")) {
  const sunoStyle = document.createElement("style");
  sunoStyle.id = "s1p-suno-style";
  sunoStyle.textContent = `${sunoPlayerCss()}\n${twitterCardCss()}`;
  document.head.appendChild(sunoStyle);
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

function patchShellPostMessage() {
  if (window.__s1pPostMessagePatched) return;
  const original = window.postMessage.bind(window);
  window.postMessage = function (message, targetOrigin, transfer) {
    let origin = targetOrigin;
    try {
      if (typeof origin === "string" && origin !== "*" && origin !== window.location.origin) {
        origin = window.location.origin;
      }
    } catch {
      origin = "*";
    }
    if (transfer !== undefined) return original(message, origin, transfer);
    return original(message, origin);
  };
  window.__s1pPostMessagePatched = true;
}

async function maybeAutoLoginDisqus() {
  const account = autoLoginAccount(accounts);
  const authenticated = await disqusAuthenticated();
  const gate = canAttemptAutoLogin({ authenticated, account, state: loadAutoLoginState() });
  if (!gate.ok) return false;
  saveAutoLoginState(recordAutoLoginAttempt(loadAutoLoginState()));
  const loginUrl = "https://disqus.com/next/login/?forum=lastmovieoutpost";
  if (!isDisqusLoginUrl(nav.current)) openInNewTab(loginUrl);
  else await navigate(loginUrl, { reload: true });
  setTimeout(() => fillActiveLogin(account.id, { submit: true }), 900);
  setStatus(`Auto-login started for ${accountLabel(account)}`);
  return true;
}

function maybeHandleAutoLoginChallenge(detail = {}) {
  const reason = detectLoginChallenge({
    captcha: Boolean(detail.captcha),
    twoFactor: Boolean(detail.twoFactor),
    errorText: detail.errorText || "",
  });
  if (!reason) return false;
  if (!autoLoginAccount(accounts)) return false;
  saveAutoLoginState(blockAutoLogin(loadAutoLoginState(), reason));
  setStatus(
    reason === "captcha"
      ? "Auto-login paused for CAPTCHA — finish login in this tab"
      : reason === "2fa"
        ? "Auto-login paused for 2FA — finish login in this tab"
        : "Auto-login stopped after a Disqus login error"
  );
  return true;
}

patchShellPostMessage();
bindAudioUnlock(document);
bindChatFx(document);
setChatFxLoopInterval(state.chatFxLoopSec || 10);
refreshFolderClips("/sounds/bob")
  .then((clips) => {
    const bob = DEFAULT_VOICE_RULES.find((rule) => rule.id === "bob-hothman");
    if (bob && clips.length) bob.upvote.clips = clips;
    return preloadClips(
      DEFAULT_VOICE_RULES.flatMap((rule) => [...(rule.upvote?.clips || []), ...(rule.downvote?.clips || [])])
    );
  })
  .catch(() => {});
persist();
persistRemoveAdsCookie();
setupRefresh();
navigate(LMO_HOME, { push: true, tab: "lmo" });
setTimeout(() => {
  maybeAutoLoginDisqus().catch(() => {});
}, 1200);
