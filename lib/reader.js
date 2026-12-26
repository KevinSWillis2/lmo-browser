import * as cheerio from "cheerio";
import { parseHttpUrl, isLmoHost } from "./allowlist.js";
import { rewriteHtml } from "./rewrite.js";

const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

export async function fetchLmoPosts(limit = 20) {
  const endpoint = new URL("https://lastmovieoutpost.com/wp-json/wp/v2/posts");
  endpoint.searchParams.set("per_page", String(limit));
  endpoint.searchParams.set("_fields", "id,date,link,title,excerpt,featured_media");
  const response = await fetch(endpoint, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`LMO posts HTTP ${response.status}`);
  }
  const posts = await response.json();
  return posts.map((post) => ({
    id: post.id,
    date: post.date,
    link: post.link,
    title: stripTags(post.title?.rendered || ""),
    excerpt: stripTags(post.excerpt?.rendered || ""),
  }));
}

export async function fetchReaderArticle(rawUrl) {
  const url = parseHttpUrl(rawUrl);
  if (!url || !isLmoHost(url.hostname)) {
    throw new Error("Reader mode only supports lastmovieoutpost.com URLs");
  }
  const requestedHash = url.hash || "";

  const slug = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean).pop();
  if (slug) {
    const api = new URL("https://lastmovieoutpost.com/wp-json/wp/v2/posts");
    api.searchParams.set("slug", slug);
    api.searchParams.set("_fields", "id,date,link,title,content,excerpt,author");
    const response = await fetch(api, { headers: { "User-Agent": UA, Accept: "application/json" } });
    if (response.ok) {
      const posts = await response.json();
      if (Array.isArray(posts) && posts[0]) {
        const post = posts[0];
        const pageUrl = `${post.link || url.href}${requestedHash && !(post.link || "").includes("#") ? requestedHash : ""}`;
        return {
          mode: "article",
          id: post.id,
          url: pageUrl,
          title: stripTags(post.title?.rendered || ""),
          date: post.date,
          html: sanitizeArticle(post.content?.rendered || ""),
          disqus: disqusEmbedUrl(post.link || url.href, post.id, stripTags(post.title?.rendered || "")),
        };
      }
    }
  }

  const page = await fetch(url.href, { headers: { "User-Agent": UA, Accept: "text/html" } });
  const html = await page.text();
  const $ = cheerio.load(html);
  const title = $("h1").first().text().trim() || $("title").text().trim() || url.href;
  const content =
    $(".entry-content").html() ||
    $("article").html() ||
    $("#main").html() ||
    $("body").html() ||
    "";
  return {
    mode: "page",
    url: url.href,
    title,
    date: null,
    html: sanitizeArticle(content),
    disqus: disqusEmbedUrl(url.href.split("#")[0], "", title),
  };
}

export function disqusEmbedUrl(pageUrl, postId, title) {
  const embed = new URL("https://disqus.com/embed/comments/");
  embed.searchParams.set("base", "default");
  embed.searchParams.set("f", "lastmovieoutpost");
  embed.searchParams.set("t_u", pageUrl);
  if (postId) embed.searchParams.set("t_i", `${postId} ${pageUrl}`);
  if (title) embed.searchParams.set("t_t", title);
  return embed.href;
}

export async function fetchDisqusLatest() {
  const response = await fetch("https://lastmovieoutpost.disqus.com/latest.rss", {
    headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml" },
  });
  if (!response.ok) throw new Error(`Disqus RSS HTTP ${response.status}`);
  const xml = await response.text();
  const items = [];
  const chunks = xml.split("<item>").slice(1);
  for (const chunk of chunks) {
    const title = decodeXml(pick(chunk, "title"));
    const link = decodeXml(pick(chunk, "link"));
    const creator = decodeXml(pick(chunk, "dc:creator"));
    const pubDate = decodeXml(pick(chunk, "pubDate"));
    const description = stripTags(decodeXml(pick(chunk, "description")));
    items.push({ title, link, creator, pubDate, description });
  }
  return items;
}

function pick(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? match[1].replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "").trim() : "";
}

function decodeXml(value) {
  return String(value || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function stripTags(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeArticle(html) {
  const $ = cheerio.load(`<div id="s1p-root">${html}</div>`, { decodeEntities: false });
  $("#s1p-root script, #s1p-root iframe, #s1p-root object, #s1p-root embed").remove();
  $("#s1p-root *").each((_, el) => {
    const attribs = el.attribs || {};
    for (const name of Object.keys(attribs)) {
      if (name.toLowerCase().startsWith("on")) $(el).removeAttr(name);
    }
  });
  return $("#s1p-root").html() || "";
}

export function renderReaderDocument(article, injectSrc) {
  const pageHash = (() => {
    try {
      return new URL(article.url).hash || "";
    } catch {
      return "";
    }
  })();
  const disqusProxy = `/proxy?url=${encodeURIComponent(article.disqus)}`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${escapeHtml(article.title)}</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #07080c; color: #eef2e8; }
    article { padding: 16px 16px 28px; max-width: 760px; margin: 0 auto; }
    h1 { font-size: 1.45rem; line-height: 1.25; margin: 0 0 8px; }
    .meta { color: #9aa38a; font-size: 0.85rem; margin-bottom: 16px; }
    .content { line-height: 1.65; font-size: 1.02rem; }
    .content img, .content video { max-width: 100%; height: auto; border-radius: 10px; }
    .content a { color: #b6ff3b; }
    .comments { border-top: 1px solid #232838; margin-top: 8px; }
    .comments h2 { font-size: 1rem; padding: 14px 16px 0; margin: 0; color: #b6ff3b; }
    iframe.disqus { width: 100%; min-height: 80vh; height: auto; border: 0; background: #fff; overflow: hidden; }
  </style>
</head>
<body>
  <article>
    <h1>${escapeHtml(article.title)}</h1>
    <div class="meta">${escapeHtml(article.date || "")}</div>
    <div class="content">${article.html}</div>
  </article>
  <section class="comments">
    <h2>Disqus thread</h2>
    <iframe class="disqus" title="Disqus comments" src="${disqusProxy}"></iframe>
    ${pageHash ? `<script>if (!location.hash) location.hash = ${JSON.stringify(pageHash)};</script>` : ""}
  </section>
</body>
</html>`;
  return rewriteHtml(html, article.url, injectSrc);
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
