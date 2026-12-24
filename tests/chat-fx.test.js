import test from "node:test";
import assert from "node:assert/strict";
import { canonicalFxTag, clampFxLoopSec, hasChatFx, parseChatFx, renderChatFxHtml, wrapChatFx } from "../public/js/chat-fx.js";

test("parses chat fx markup and aliases", () => {
  const parts = parseChatFx("hi {boom}slam{/} and {throbbing}pulse{/throbbing} {spoiler}secret{/} {melt}cope{/melting}");
  assert.equal(parts.filter((part) => part.type === "fx").length, 4);
  assert.equal(parts.find((part) => part.tag === "melt")?.value, "cope");
  assert.equal(parts[1].tag, "boom");
  assert.equal(parts[1].value, "slam");
  assert.equal(parts[3].tag, "throb");
  assert.equal(canonicalFxTag("melting"), "melt");
  assert.equal(wrapChatFx("wow", "flip"), "{flip}wow{/}");
  assert.equal(wrapChatFx("This is melting text", "melt"), "{melt}This is melting text{/}");
  assert.equal(wrapChatFx("", "melt"), "");
  assert.equal(hasChatFx("plain"), false);
  assert.equal(hasChatFx("{melt}cope{/}"), true);
  assert.match(renderChatFxHtml("{boom}slam{/}"), /s1p-fx-boom/);
  assert.equal(clampFxLoopSec(10), 10);
  assert.equal(clampFxLoopSec(0), 1);
  assert.equal(clampFxLoopSec(99), 60);
});

