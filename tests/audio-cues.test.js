import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { isAppShellPath } from "../lib/proxy-path.js";
import { resolveSoundUrl, toolsTestAction } from "../public/js/audio-unlock.js";
import {
  authorNameFromComment,
  findCommentRoot,
  matchVoiceRule,
  pickVoiceAction,
  voteDirectionFromEvent,
} from "../public/js/voice-match.js";

test("serves bundled MP3 cues as app assets instead of proxying them to LMO", () => {
  assert.equal(isAppShellPath("/sounds/bob-up-1.mp3"), true);
  assert.equal(isAppShellPath("/sounds/yancy-up.mp3"), true);
  assert.equal(resolveSoundUrl("/sounds/bob-up-1.mp3", "https://sh1tp0st3r.onrender.com"), "https://sh1tp0st3r.onrender.com/sounds/bob-up-1.mp3");
});

test("builds a Tools test action that points at the real clip", () => {
  const action = toolsTestAction("/sounds/manimal-up.mp3", "Thanks");
  assert.equal(action.source, "tools-test");
  assert.match(action.clip, /\/sounds\/manimal-up\.mp3$/);
});

test("detects Disqus upvote and downvote buttons for matched commenters", () => {
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <div class="post" data-testid="post">
      <span class="author">Meteor Bob Junior</span>
      <div class="post-votes">
        <a href="#" class="vote-up" data-action="upvote" aria-label="Vote up"><span>▲</span></a>
        <a href="#" class="vote-down" data-action="downvote" aria-label="Vote down"><span>▼</span></a>
      </div>
    </div>
  </body></html>`);
  const up = voteDirectionFromEvent({ target: dom.window.document.querySelector(".vote-up span") });
  const down = voteDirectionFromEvent({ target: dom.window.document.querySelector(".vote-down span") });
  assert.equal(up.direction, "up");
  assert.equal(down.direction, "down");
  const root = findCommentRoot(up.target);
  const name = authorNameFromComment(root);
  assert.equal(name, "Meteor Bob Junior");
  const rule = matchVoiceRule(name);
  assert.equal(rule.id, "bob-hothman");
  assert.match(pickVoiceAction(rule, "up").clip, /\/sounds\/bob-up-/);
  assert.match(pickVoiceAction(rule, "down").clip, /\/sounds\/bob-down-/);
});
