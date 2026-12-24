# Sh1tP0$t3r

Mobile-first locked browser for **Last Movie Outpost** (`lastmovieoutpost.com`) and **Disqus** (`*.disqus.com`, `disq.us`, and Disqus CDN assets). Built as a PWA so it runs in iPhone/Android browsers, with Capacitor config ready for later native packaging.

## What it does

- Domain lock with mobile chrome: Back, Forward, Reload, `LOCKED: LMO + SOCIAL`, and a URL bar that accepts Last Movie Outpost, Disqus, Rumble, X/Twitter, Instagram, and Facebook. `#comment-...` article links keep the hash through the proxy so Disqus can load and jump to the target comment. X/Twitter links from an LMO article open in a new in-app tab, and `twitter://` / `x://` / `intent:` traps are rewritten to https
- Bottom tabs: **LMO**, **Disqus**, **Pinned**, **Tools**
- Express proxy/rewriter that fetches allowed pages, strips `X-Frame-Options` / restrictive CSP, rewrites links and assets, and injects `sh1tp0st3r-inject.js`
- Inline embeds for BitChute, Rumble (server-side oEmbed), Facebook, Instagram, YouTube/Shorts, Suno, and direct image/video/GIF URLs. X/Twitter posts render as a server-side card (author, text, media thumbnail) with an **Open in X** link, because the official widget cannot reliably load through the proxy. Embeds collapse behind a Disqus-style **View** control. Tools → **Auto-open embeds** expands them automatically (on by default for phone-sized screens)
- Reader + Disqus viewer fallback when live proxying hits a challenge or you want a cleaner article layout. Nested Disqus comments boot inside the locked browser, including Super Upvote on real upvote buttons
- Local shitpost tools: auto-refresh, jump to newest, highlights/mutes, compact mode, meme drawer, pinned threads
- User-owned Google Drive media: Audio/Video (`.mp3` `.m4a` `.mp4` `.mov` `.webm`) and GIF/Image (`.gif` `.png` `.jpg` `.jpeg` `.webp`, 25 MB max) upload to the user's own Drive folder, optionally with a browser OAuth Client ID (`drive.file` scope). Disqus comments expand public Drive links into inline players/viewers with a Drive badge
- Ads stay visible so LMO stays supported, but `sh1tp0st3r-inject.js` wraps common ad slots in a swipe-to-dismiss shell and an anti-click-hijack shield that requires an explicit Open Ad tap. Tools includes **Remove Ads**, which collapses ad slots and empty ad wrappers (`display/height/min-height/margin/padding` zeroed) on the client and, when the `s1p_remove_ads` cookie is set, on the proxy as well. A `MutationObserver` keeps collapsing lazily injected ad containers without removing article, image, video, or Disqus nodes. Popups and off-site ad redirects still hit the domain lock
- Disqus Chat FX: `{boom}`, `{throb}`, `{melt}`, `{flip}`, `{shake}`, `{rainbow}`, `{confetti}`, and `{spoiler}` markup becomes animated text that plays once and then replays on a timer (default every 10s, adjustable from 1–60s in Tools). `prefers-reduced-motion` skips the automatic replay; tap-to-replay still works. The LMO popover animates each effect option and shows a live preview of the selected or typed phrase. A compact preview strip appears above the Disqus composer whenever the draft contains Chat FX tags. Select a word or phrase and tap an effect in the LMO popover to wrap that selection, or tap the effect with nothing selected and type the phrase in the inline prompt. The caret lands after the closing tag so the next keystrokes stay normal text. Tools includes a composer and live tester
- Bundled upvote/downvote voice reactions for LMO regulars, with fuzzy name matching (case, punctuation, leetspeak) and a Tools soundboard / name-match tester. DC / Banned As DC upvotes play “Thanks, but your praise is meaningless.” Mapping lives in `public/js/voice-map.js`. Bob-family names play a random clip from `/sounds/bob/` — drop more MP3s in that folder to expand the set. Clips are decoded with the Web Audio API so rapid votes overlap instead of cutting off. Extra people and aliases can be added in Tools. `/sounds/*.mp3` is served as an app asset with Range support so iPhone Safari can play the clips. See `public/sounds/CREDITS.md`
- Disqus composers get a circular **LMO** button beside the formatting toolbar. The popover stays anchored to the composer so Drive upload, Chat FX, Secret Message, and meme snippets can target that exact editor while the phone keyboard is open. Secret Message lives only in that popover. Chat FX and embed inserts keep the native contenteditable selection so iPhone Backspace and Paste still work, and the caret is scrolled into view above the keyboard
- Background ads, iframes, and off-allowlist redirects stay blocked without replacing the current tab or trapping Back on a Domain Locked error page
- Per-post Secret Message: encrypt a reply with AES-GCM into `[[SH1T:v1:...]]` before it hits Disqus, then auto-decrypt it inside Sh1tP0$t3r as clearly purple text (dark purple on light pages, light purple on dark pages). Tapping Secret Message again restores the original composer text. Optional custom group passphrase lives in Tools
- Super Upvote Arcade Combo Mode: the first Disqus upvote tap votes normally, and later mashes keep that upvote while firing growing heat colors, confetti, arcade chimes, and combo score flashes. Shared Super Upvote totals, per-comment counts, and a per-author leaderboard sync through `/api/super-upvotes`. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to persist those counters in Upstash Redis; without those env vars the server keeps an in-memory store for local dev and tests. Tools includes a Super Upvote Masher demo. Long-press or the tiny reset control clears the combo so a real un-upvote can go through
- Suno song links (`suno.com/song/<id>`, `suno.com/s/<shortId>`, `suno.ai/song/<id>`) expand into an inline player in Disqus comments. The server resolves short links and metadata, then streams audio with Range headers when the file is browser-playable. Current Suno CDN clips may be encoded (`m4a-opus` / encoding 1.0.0); in that case the official Suno embed is the fallback player. Suno hosts and CDNs are allowlisted so those links and embeds stay unblocked

## Run locally

```bash
npm install
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). On a phone, use the same host on your LAN or add the PWA to the home screen.

Shared Super Upvotes use Upstash Redis when both of these are set:

```bash
export UPSTASH_REDIS_REST_URL="https://your-db.upstash.io"
export UPSTASH_REDIS_REST_TOKEN="your-rest-token"
```

```bash
npm test
```

## PWA

`public/manifest.json`, service worker, safe-area CSS, and `100dvh` layout are already wired. In Safari/Chrome use **Add to Home Screen**.

## Capacitor (future iOS / Android)

The static `public/` folder is the web UI. Native shells still need the Node proxy, so host this server first, then point Capacitor at that origin.

```bash
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
npx cap add ios
npx cap add android
```

Edit `capacitor.config.ts` and set:

```ts
server: {
  url: "https://your-hosted-sh1tp0st3r.example",
  androidScheme: "https",
}
```

Then:

```bash
npx cap sync
npx cap open ios
npx cap open android
```

## Notes

- The proxy only fetches allowlisted hosts and refuses private IPs
- Rumble embeds go through `/api/embed`, which caches `https://rumble.com/api/Media/oembed.json?url=...`
- Facebook and Instagram sometimes refuse third-party iframes; the UI keeps a fallback card and **Open Externally**
- Disqus login cookies are kept in a per-session server jar so proxied comment auth can persist. Readable cookies such as `disqusauth` and `csrftoken` are also mirrored onto the app origin so the comments embed can see the signed-in user.. Login popups open as in-app tabs. Fill writes the exact saved password, and the login tab stays open for CAPTCHA or form errors. The app returns to the previous Last Movie Outpost page only after Disqus auth actually succeeds.
- In-app tabs: the top-bar tab count opens a switcher for allowlisted LMO/Disqus pages, including `window.open` / `target="_blank"` navigations
- Disqus Password / Account Manager stores multiple labeled accounts in this browser's `localStorage` only, with masked passwords, one-tap Fill on the login page, an Auto-login toggle, and a logout/switch action that clears the proxied Disqus session. Auto-login uses the saved credentials only on this device, with a cooldown and max-attempt guard, and stops for CAPTCHA, 2FA, or credential errors
- Google Drive prefs live in `localStorage`. The optional Connect button uses Google Identity Services in the browser; this server never stores OAuth secrets or user media
- `/api/drive-media?id=` streams a **public** Drive file and forwards HTTP Range requests so iPhone Safari can scrub audio/video; `/api/drive-meta` reports content-type so GIF/image/audio/video render correctly
- GIF/image Drive uploads are rejected above 25 MB
- You are responsible for Drive quota and for setting files to Anyone with the link can view
