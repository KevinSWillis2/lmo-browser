import * as cheerio from "cheerio";

const AD_SELECTORS = [
  "ins.adsbygoogle",
  '[id*="google_ads"]',
  '[class*="ad-slot"]',
  '[class*="ad-banner"]',
  '[class*="adsbox"]',
  'iframe[src*="doubleclick"]',
  'iframe[src*="googlesyndication"]',
  'iframe[src*="taboola"]',
  'iframe[src*="ads-iframe"]',
  'iframe[src*="outbrain"]',
  '[id*="taboola"]',
  '[class*="taboola"]',
  ".advertisement",
  ".ad-container",
  ".ad-wrapper",
];

const COLLAPSE_STYLE =
  "display:none!important;height:0!important;min-height:0!important;margin:0!important;padding:0!important;overflow:hidden!important;border:0!important;";

function looksProtected($el) {
  const html = $el.html() || "";
  const id = String($el.attr("id") || "");
  const cls = String($el.attr("class") || "");
  if (/disqus_thread|entry-content|comment-content/i.test(`${id} ${cls}`)) return true;
  if ($el.find("#disqus_thread, article, .entry-content, .post, .comment").length) return true;
  if ($el.is("article, img, video, picture")) return true;
  if (/disqus\.com\/embed\/comments|embed(?:%2F|\/)comments/i.test($el.attr("src") || "")) return true;
  if (/^dsq-app/i.test($el.attr("id") || "") && !/ads-iframe|taboola/i.test($el.attr("src") || "")) return true;
  if (/<article|<img|<video|disqus_thread/i.test(html) && !$el.is("iframe, ins")) return true;
  return false;
}

export function stripAdSlots(html) {
  const $ = cheerio.load(String(html || ""), { decodeEntities: false });
  for (const selector of AD_SELECTORS) {
    $(selector).each((_, el) => {
      const node = $(el);
      if (looksProtected(node)) return;
      node.attr("data-s1p-ad-removed", "1");
      node.attr("hidden", "hidden");
      node.attr("style", `${node.attr("style") || ""};${COLLAPSE_STYLE}`);
      node.empty();
    });
  }
  $("iframe[src]").each((_, el) => {
    const src = String($(el).attr("src") || "");
    if (/taboola|doubleclick|googlesyndication|ads-iframe|adnxs|outbrain/i.test(src)) {
      $(el).attr("data-s1p-ad-removed", "1");
      $(el).attr("style", COLLAPSE_STYLE);
      $(el).attr("src", "about:blank");
    }
  });
  return $.html();
}

export function wantsAdRemoval(req) {
  const cookie = String(req?.headers?.cookie || "");
  if (/(?:^|;\s*)s1p_remove_ads=1(?:;|$)/.test(cookie)) return true;
  const query = String(req?.query?.removeAds || "");
  return query === "1" || query === "true";
}
