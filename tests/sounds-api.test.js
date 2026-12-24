import test from "node:test";
import assert from "node:assert/strict";
import { listSoundGroup } from "../lib/sounds.js";
import { readFile } from "node:fs/promises";

test("lists bob stingers from the drop-in folder", () => {
  const listed = listSoundGroup("/sounds/bob");
  assert.equal(listed.ok, true);
  assert.ok(listed.clips.length >= 3);
  assert.ok(listed.clips.every((clip) => clip.startsWith("/sounds/bob/") && clip.endsWith(".mp3")));
});

test("inject uses Disqus-style View toggles and server tweet cards", async () => {
  const inject = await readFile(new URL("../public/inject/sh1tp0st3r-inject.js", import.meta.url), "utf8");
  assert.match(inject, /scanDisqusMedia/);
  assert.match(inject, /autoOpenEmbeds/);
  assert.match(inject, /s1p-open-x/);
  assert.match(inject, /mountTwitterCard/);
  assert.doesNotMatch(inject, /Hide embed/);
  assert.doesNotMatch(inject, /Show embed/);
});
