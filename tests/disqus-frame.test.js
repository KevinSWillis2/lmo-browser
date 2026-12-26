import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import {
  applyDisqusFrameHeight,
  findDisqusCommentsFrames,
  isDisqusAdFrame,
  isDisqusCommentsDocument,
  isDisqusCommentsFrame,
  measureDocumentHeight,
  nextDisqusFrameHeight,
  syncDisqusCommentsFrame,
  unlockDisqusEmbedDocument,
} from "../public/js/disqus-frame.js";
import { LMO_HOME } from "../public/js/hosts.js";

test("identifies Disqus comment frames and ignores sponsored iframes", () => {
  const dom = new JSDOM(`<!DOCTYPE html><body>
    <iframe id="dsq-app1" title="Disqus" src="/proxy?url=https%3A%2F%2Fdisqus.com%2Fembed%2Fcomments%2F%3Ff%3Dlastmovieoutpost"></iframe>
    <iframe id="dsq-app2" title="Disqus" src="/proxy?url=https%3A%2F%2Ftempest.services.disqus.com%2Fads-iframe%2Ftaboola%2F%3Fposition%3Dtop"></iframe>
    <iframe class="disqus" title="Disqus comments" src="/proxy?url=https%3A%2F%2Fdisqus.com%2Fembed%2Fcomments%2F"></iframe>
  </body>`);
  const frames = [...dom.window.document.querySelectorAll("iframe")];
  assert.equal(isDisqusCommentsFrame(frames[0]), true);
  assert.equal(isDisqusAdFrame(frames[1]), true);
  assert.equal(isDisqusCommentsFrame(frames[1]), false);
  assert.equal(isDisqusCommentsFrame(frames[2]), true);
  assert.equal(findDisqusCommentsFrames(dom.window.document).length, 2);
  assert.equal(isDisqusCommentsDocument("https://disqus.com/embed/comments/?f=lastmovieoutpost", "/embed/comments/"), true);
  assert.equal(isDisqusCommentsDocument("https://lastmovieoutpost.com/tubbys-hamburger-restaurant/", "/tubbys-hamburger-restaurant/"), false);
});

test("expands a clipped Disqus iframe to the full thread height", () => {
  const dom = new JSDOM(`<!DOCTYPE html><html><body style="height:2400px">
    <div id="posts">five comments live here</div>
  </body></html>`);
  const doc = dom.window.document;
  Object.defineProperty(doc.documentElement, "scrollHeight", { configurable: true, value: 2400 });
  Object.defineProperty(doc.body, "scrollHeight", { configurable: true, value: 2400 });
  Object.defineProperty(doc.body, "offsetHeight", { configurable: true, value: 2400 });
  assert.equal(measureDocumentHeight(doc) >= 2400, true);
  assert.equal(nextDisqusFrameHeight(2400, 456), 2400);
  unlockDisqusEmbedDocument(doc);
  assert.equal(doc.documentElement.classList.contains("s1p-disqus-embed"), true);
  assert.equal(doc.documentElement.style.getPropertyValue("overflow"), "visible");
  assert.equal(doc.body.style.getPropertyPriority("overflow-y"), "important");

  const parent = new JSDOM(`<!DOCTYPE html><iframe id="dsq-app9" title="Disqus" src="/proxy?url=https%3A%2F%2Fdisqus.com%2Fembed%2Fcomments%2F" style="height:0px"></iframe>`);
  const frame = parent.window.document.querySelector("iframe");
  Object.defineProperty(frame, "offsetHeight", { configurable: true, get: () => Number.parseInt(frame.style.height, 10) || 0 });
  Object.defineProperty(frame, "contentDocument", { configurable: true, value: doc });
  assert.equal(syncDisqusCommentsFrame(frame) >= 2400, true);
  assert.equal(frame.style.getPropertyValue("height"), "2400px");
  assert.equal(frame.style.getPropertyPriority("min-height"), "important");
  assert.equal(applyDisqusFrameHeight(frame, 2400), false);
});

test("inject keeps Disqus thread height in sync after login, keyboard, and iframe reloads", async () => {
  const inject = await readFile(new URL("../public/inject/sh1tp0st3r-inject.js", import.meta.url), "utf8");
  assert.match(inject, /disqus-frame\.js/);
  assert.match(inject, /syncDisqusThreadFrames/);
  assert.match(inject, /disqus-embed-height/);
  assert.match(inject, /unlockDisqusEmbedDocument/);
  assert.match(inject, /s1p-disqus-embed/);
  assert.match(inject, /isDisqusCommentsPage/);
  assert.doesNotMatch(inject, /min-height: 72vh !important/);
  assert.match(inject, /parentWin\.scrollBy/);
});

test("default home URL opens the Tubby's testing thread", async () => {
  assert.equal(LMO_HOME, "https://lastmovieoutpost.com/tubbys-hamburger-restaurant/");
  const app = await readFile(new URL("../public/js/app.js", import.meta.url), "utf8");
  const server = await readFile(new URL("../server.js", import.meta.url), "utf8");
  assert.match(app, /LMO_HOME/);
  assert.match(app, /navigate\(LMO_HOME, \{ push: true, tab: "lmo" \}\)/);
  assert.match(server, /tubbys-hamburger-restaurant/);
});
