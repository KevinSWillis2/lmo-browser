import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { collapseAdNode, looksLikeAdNode, removeAdsFromRoot } from "../public/js/ad-removal.js";
import { stripAdSlots, wantsAdRemoval } from "../lib/ads.js";

test("collapses ad slots and empty wrappers without removing article or Disqus content", () => {
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <article class="entry-content"><p>Real article copy stays put.</p><img src="poster.jpg" alt=""></article>
    <div class="ad-wrapper" style="min-height:280px;padding:16px;margin:12px">
      <iframe src="https://tempest.services.disqus.com/ads-iframe/taboola/?position=top"></iframe>
    </div>
    <div id="disqus_thread">comments</div>
    <iframe id="dsq-app99" title="Disqus" src="/proxy?url=https%3A%2F%2Fdisqus.com%2Fembed%2Fcomments%2F"></iframe>
  </body></html>`);
  const doc = dom.window.document;
  const removed = removeAdsFromRoot(doc);
  assert.ok(removed >= 1);
  const ad = doc.querySelector("iframe");
  assert.equal(ad.getAttribute("data-s1p-ad-removed"), "1");
  assert.equal(ad.classList.contains("s1p-ad-collapsed"), true);
  assert.match(doc.querySelector(".ad-wrapper").getAttribute("data-s1p-ad-removed") || "", /1/);
  assert.equal(doc.querySelector("article").textContent.includes("Real article copy"), true);
  assert.equal(doc.querySelector("#disqus_thread").getAttribute("data-s1p-ad-removed"), null);
  assert.equal(doc.querySelector("#dsq-app99").getAttribute("data-s1p-ad-removed"), null);
  assert.notEqual(doc.querySelector("#dsq-app99").style.display, "none");
  assert.equal(looksLikeAdNode(doc.querySelector("article")), false);
});

test("server-side ad stripping collapses known slots and leaves Disqus embeds", () => {
  const html = `<html><body>
    <div class="ad-slot" style="min-height:250px"><ins class="adsbygoogle"></ins></div>
    <iframe src="https://disqus.com/embed/comments/"></iframe>
    <iframe src="https://tempest.services.disqus.com/ads-iframe/taboola/"></iframe>
  </body></html>`;
  const out = stripAdSlots(html);
  assert.match(out, /data-s1p-ad-removed="1"/);
  assert.match(out, /disqus.com\/embed\/comments/);
  assert.match(out, /about:blank/);
  assert.equal(wantsAdRemoval({ headers: { cookie: "s1p_remove_ads=1" }, query: {} }), true);
  assert.equal(wantsAdRemoval({ headers: { cookie: "" }, query: {} }), false);
});

test("does not treat Disqus sponsored collapse as a comments embed", () => {
  const html = `<html><body>
    <iframe title="Disqus" src="https://tempest.services.disqus.com/ads-iframe/taboola/?position=top" style="min-height:72vh"></iframe>
    <iframe title="Disqus" src="https://disqus.com/embed/comments/"></iframe>
    <div>Sponsored</div>
  </body></html>`;
  const out = stripAdSlots(html);
  assert.match(out, /about:blank/);
  assert.match(out, /disqus.com\/embed\/comments/);
});

test("collapseAdNode zeros reserved ad space", () => {
  const dom = new JSDOM(`<!DOCTYPE html><div id="slot" style="min-height:240px;padding:12px"></div>`);
  const node = dom.window.document.getElementById("slot");
  collapseAdNode(node);
  assert.equal(node.style.getPropertyValue("display"), "none");
  assert.equal(node.style.getPropertyPriority("min-height"), "important");
});
