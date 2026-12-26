import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { classifyNavigation, parseHttpUrl } from "./lib/allowlist.js";
import {
  clearDisqusCookies,
  expiredMirroredDisqusCookieHeaders,
  getSessionId,
  hasDisqusAuth,
  mirroredDisqusCookieHeaders,
} from "./lib/cookies.js";
import { inferProxyTarget, isAppShellPath } from "./lib/proxy-path.js";
import { isDisqusLoginUrl, shouldBounceDisqusLogin } from "./lib/disqus-auth.js";
import { inspectDriveFile, streamDriveMedia } from "./lib/drive.js";
import { resolveEmbed } from "./lib/embeds.js";
import { listSoundGroup } from "./lib/sounds.js";
import { proxyRequest } from "./lib/proxy.js";
import { getSuperUpvotes, recordSuperUpvote, superUpvoteBackend } from "./lib/super-upvotes.js";
import { streamSunoMedia } from "./lib/suno.js";
import {
  fetchDisqusLatest,
  fetchLmoPosts,
  fetchReaderArticle,
  renderReaderDocument,
} from "./lib/reader.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer-when-downgrade");
  next();
});

app.use(
  express.raw({
    type: "*/*",
    limit: "4mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

function injectSrc() {
  return "/inject/sh1tp0st3r-inject.js";
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    app: "Sh1tP0$t3r",
    lock: [
      "lastmovieoutpost.com",
      "disqus.com",
      "rumble.com",
      "x.com",
      "twitter.com",
      "instagram.com",
      "facebook.com",
      "suno.com",
      "suno.ai",
    ],
    superUpvotes: superUpvoteBackend(),
  });
});

app.use(
  "/sounds",
  express.static(path.join(__dirname, "public", "sounds"), {
    fallthrough: false,
    setHeaders(res, filePath) {
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=86400");
      if (String(filePath || "").endsWith(".mp3")) {
        res.setHeader("Content-Type", "audio/mpeg");
      }
    },
  })
);

app.get("/api/classify", (req, res) => {
  res.json(classifyNavigation(String(req.query.url || "")));
});

app.get("/api/sounds", (req, res) => {
  try {
    res.json(listSoundGroup(String(req.query.dir || req.query.group || "/sounds/bob")));
  } catch (error) {
    res.status(error.status || 400).json({ ok: false, error: error.message || "Could not list sounds" });
  }
});

app.get("/api/drive-meta", async (req, res) => {
  try {
    const info = await inspectDriveFile(String(req.query.id || ""), String(req.query.url || ""));
    res.status(info.ok ? 200 : 403).json(info);
  } catch (error) {
    res.status(error.status || 502).json({ ok: false, error: error.message || "Drive inspect failed" });
  }
});

app.get("/api/drive-media", async (req, res) => {
  try {
    await streamDriveMedia(req, res, String(req.query.id || ""));
  } catch (error) {
    if (!res.headersSent) {
      res.status(error.status || 502).json({ ok: false, error: error.message || "Drive stream failed" });
    }
  }
});

app.head("/api/drive-media", async (req, res) => {
  try {
    await streamDriveMedia(req, res, String(req.query.id || ""));
  } catch (error) {
    if (!res.headersSent) res.status(error.status || 502).end();
  }
});

function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body) && !ArrayBuffer.isView(req.body)) {
    return req.body;
  }
  const raw = req.rawBody
    ? req.rawBody.toString("utf8")
    : Buffer.isBuffer(req.body)
      ? req.body.toString("utf8")
      : String(req.body || "");
  if (!raw.trim()) return {};
  return JSON.parse(raw);
}

app.get("/api/super-upvotes", async (req, res) => {
  try {
    const snapshot = await getSuperUpvotes({
      commentId: String(req.query.commentId || ""),
      author: String(req.query.author || ""),
    });
    res.json(snapshot);
  } catch (error) {
    res.status(error.status || 502).json({ ok: false, error: error.message || "Could not load Super Upvotes" });
  }
});

app.post("/api/super-upvotes", async (req, res) => {
  try {
    const body = readJsonBody(req);
    const snapshot = await recordSuperUpvote(body);
    res.json(snapshot);
  } catch (error) {
    const status = error instanceof SyntaxError ? 400 : error.status || 502;
    res.status(status).json({ ok: false, error: error.message || "Could not record Super Upvote" });
  }
});

app.get("/api/suno-media", async (req, res) => {
  try {
    await streamSunoMedia(req, res, String(req.query.id || ""));
  } catch (error) {
    if (!res.headersSent) {
      res.status(error.status || 502).json({ ok: false, error: error.message || "Suno stream failed" });
    }
  }
});

app.head("/api/suno-media", async (req, res) => {
  try {
    await streamSunoMedia(req, res, String(req.query.id || ""));
  } catch (error) {
    if (!res.headersSent) res.status(error.status || 502).end();
  }
});

app.get("/api/embed", async (req, res) => {
  try {
    const result = await resolveEmbed(String(req.query.url || ""));
    res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    res.status(502).json({ ok: false, error: error.message || "Embed resolve failed" });
  }
});

app.get("/api/lmo/posts", async (_req, res) => {
  try {
    res.json({ ok: true, posts: await fetchLmoPosts(24) });
  } catch (error) {
    res.status(502).json({ ok: false, error: error.message });
  }
});

app.get("/api/disqus/latest", async (_req, res) => {
  try {
    res.json({ ok: true, items: await fetchDisqusLatest() });
  } catch (error) {
    res.status(502).json({ ok: false, error: error.message });
  }
});

app.get("/api/disqus/session", (req, res) => {
  const sessionId = getSessionId(req, res);
  for (const header of mirroredDisqusCookieHeaders(sessionId, req)) {
    res.append("Set-Cookie", header);
  }
  res.json({ ok: true, authenticated: hasDisqusAuth(sessionId) });
});

app.post("/api/disqus/logout", (req, res) => {
  const sessionId = getSessionId(req, res);
  for (const header of expiredMirroredDisqusCookieHeaders(sessionId, req)) {
    res.append("Set-Cookie", header);
  }
  const removed = clearDisqusCookies(sessionId);
  res.json({ ok: true, authenticated: false, removed });
});

app.get("/api/disqus/bounce", (req, res) => {
  const sessionId = getSessionId(req, res);
  const currentUrl = String(req.query.url || "");
  const returnUrl = String(req.query.return || "");
  const hash = String(req.query.hash || "");
  const sawLogin = String(req.query.sawLogin || "") === "1" || isDisqusLoginUrl(currentUrl);
  const loginCompleted = String(req.query.loginCompleted || "") === "1";
  const authenticated = hasDisqusAuth(sessionId);
  const bounce = shouldBounceDisqusLogin({
    currentUrl,
    hash,
    authenticated,
    sawLogin,
    loginCompleted,
    returnUrl,
  });
  res.json({ ok: true, bounce, authenticated, returnUrl: bounce ? returnUrl : "" });
});

app.get("/api/reader", async (req, res) => {
  try {
    const article = await fetchReaderArticle(String(req.query.url || "https://lastmovieoutpost.com/tubbys-hamburger-restaurant/"));
    if (req.query.format === "json") {
      res.json({ ok: true, article });
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(renderReaderDocument(article, injectSrc()));
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

async function handleProxy(req, res) {
  const sessionId = getSessionId(req, res);
  try {
    if (!req.query.url) {
      res.status(400).send("Missing url");
      return;
    }
    const parsed = parseHttpUrl(String(req.query.url));
    if (!parsed) {
      res.status(400).send("Invalid url");
      return;
    }
    await proxyRequest(req, res, sessionId, injectSrc());
  } catch (error) {
    const status = error.status || 502;
    if (req.headers.accept && req.headers.accept.includes("application/json")) {
      res.status(status).json({ ok: false, error: error.message, url: error.blockedUrl || req.query.url });
      return;
    }
    res.setHeader("X-Sh1tp0st3r-Blocked", "1");
    res.setHeader("X-Sh1tp0st3r-Blocked-Url", String(error.blockedUrl || req.query.url || ""));
    res.status(status).type("html").send(blockedDocument(error.blockedUrl || req.query.url, error.message));
  }
}

app.all("/proxy", handleProxy);

app.use(async (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "POST") return next();
  if (isAppShellPath(req.path)) return next();
  const target = inferProxyTarget(req.originalUrl);
  if (!target) return next();
  req.query.url = target;
  return handleProxy(req, res);
});

app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

function blockedDocument(url, message) {
  const safeUrl = escapeHtml(url || "");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Domain Locked</title></head>
  <body style="background:#07080c;color:#eef2e8;font-family:sans-serif;padding:24px">
    <h1>Domain Locked</h1>
    <p>${escapeHtml(message || "This URL is outside the Sh1tP0$t3r allowlist.")}</p>
    <p>${safeUrl}</p>
    <script>
      (function () {
        var payload = { source: "sh1tp0st3r-inject", type: "blocked-frame", url: ${JSON.stringify(String(url || ""))}, background: true };
        try { window.top.postMessage(payload, "*"); } catch (e) {}
        try { window.parent.postMessage(payload, "*"); } catch (e) {}
      })();
    </script>
  </body></html>`;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Sh1tP0$t3r listening on http://127.0.0.1:${PORT}`);
  });
}

export { app };
