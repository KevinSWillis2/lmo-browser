import test from "node:test";
import assert from "node:assert/strict";
import { applySharedSuperCounts, heatTier, scoreLabel } from "../public/js/super-upvote.js";
import { JSDOM } from "jsdom";

test("maps super upvote combos to heat tiers and arcade labels", () => {
  assert.equal(heatTier(1), "green");
  assert.equal(heatTier(4), "yellow");
  assert.equal(heatTier(8), "orange");
  assert.equal(heatTier(12), "red");
  assert.equal(heatTier(20), "rainbow");
  assert.equal(scoreLabel(2), "+100!");
  assert.equal(scoreLabel(5), "SUPER UPVOTE!");
  assert.equal(scoreLabel(7), "MEGA!");
  assert.equal(scoreLabel(25), "OVER 9000!");
});

test("paints shared Super Upvote totals onto matching comments", () => {
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <article class="post" data-id="post-1"><div class="vote">▲</div></article>
  </body></html>`);
  applySharedSuperCounts(dom.window.document, { comments: { "post-1": 7 } });
  assert.equal(dom.window.document.querySelector(".s1p-super-shared").textContent, "▲ 7");
});
