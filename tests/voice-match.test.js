import test from "node:test";
import assert from "node:assert/strict";
import { matchVoiceRule, pickVoiceAction } from "../public/js/voice-match.js";

test("matches LMO regular name variants", () => {
  assert.equal(matchVoiceRule("eBob Junior").id, "bob-hothman");
  assert.equal(matchVoiceRule("Meteor Bob Junior").id, "bob-hothman");
  assert.equal(matchVoiceRule("Doom Bob").id, "bob-hothman");
  assert.equal(matchVoiceRule("*Bob*").id, "bob-hothman");
  assert.equal(matchVoiceRule("Dennis Hothman").id, "bob-hothman");
  assert.equal(matchVoiceRule("Sir Yancelot").id, "yancy");
  assert.equal(matchVoiceRule("Yancy").id, "yancy");
  assert.equal(matchVoiceRule("Manimal").id, "manimal");
  assert.equal(matchVoiceRule("Dom").id, "dom");
  assert.equal(matchVoiceRule("Dank Cthulu").id, "dc");
  assert.equal(matchVoiceRule("Banned As DC").id, "dc");
  assert.equal(matchVoiceRule("DC").id, "dc");
  assert.equal(pickVoiceAction(matchVoiceRule("Banned As DC"), "up").clip, "/sounds/dc-up.mp3");
  assert.equal(pickVoiceAction(matchVoiceRule("Banned As DC"), "up").speech, "Thanks, but your praise is meaningless.");
  assert.equal(pickVoiceAction(matchVoiceRule("Content Unavailable"), "up").clip, "/sounds/unavailable-up.mp3");
  assert.equal(pickVoiceAction(matchVoiceRule("Dom"), "up").clip, "/sounds/dom-up.mp3");
  assert.equal(matchVoiceRule("Content Unavailable").id, "unavailable");
  assert.equal(matchVoiceRule("Rowdy Roddy Rathtars").id, "rathtar");
  assert.equal(matchVoiceRule("Necron").id, "rathtar");
  assert.equal(matchVoiceRule("Random Poster"), null);
});

test("picks upvote and downvote actions", () => {
  const bob = matchVoiceRule("eBob");
  const up = pickVoiceAction(bob, "up");
  const down = pickVoiceAction(bob, "down");
  assert.match(up.clip, /bob-up-/);
  assert.match(down.clip, /bob-down-/);
  assert.equal(pickVoiceAction(matchVoiceRule("Yancy"), "down"), null);
});
