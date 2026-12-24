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

test("fuzzy-matches Arcanaut, Bob word boundaries, and new character names", () => {
  assert.equal(matchVoiceRule("AI.Rcanaut GPT").id, "arcanaut");
  assert.equal(matchVoiceRule("Arcanaut Textwall Ranger").id, "arcanaut");
  assert.equal(matchVoiceRule("A1.Rcanaut").id, "arcanaut");
  assert.equal(matchVoiceRule("eBob").id, "bob-hothman");
  assert.equal(matchVoiceRule("BobX").id, "bob-hothman");
  assert.equal(matchVoiceRule("Bobcat"), null);
  assert.equal(matchVoiceRule("RayRay").id, "rayray");
  assert.equal(matchVoiceRule("KittyBumps").id, "kittybumps");
  assert.equal(matchVoiceRule("Volbeck").id, "volbeck");
  assert.equal(matchVoiceRule("Winston C. Smith").id, "winston");
  assert.equal(matchVoiceRule("Tyrannosaurus Reich").id, "tyrano");
  assert.equal(matchVoiceRule("TyranosaurusReich").id, "tyrano");
  assert.equal(pickVoiceAction(matchVoiceRule("Rathtars"), "up").speech, "Chili has beans!");
  assert.equal(pickVoiceAction(matchVoiceRule("RayRay"), "up").clip, "/sounds/rayray-up.mp3");
});

test("picks upvote and downvote actions", () => {
  const bob = matchVoiceRule("eBob");
  const up = pickVoiceAction(bob, "up");
  const down = pickVoiceAction(bob, "down");
  assert.match(up.clip, /\/sounds\/bob\//);
  assert.match(down.clip, /bob-down-/);
  assert.equal(pickVoiceAction(matchVoiceRule("Yancy"), "down"), null);
});
