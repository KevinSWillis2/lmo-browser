import test from "node:test";
import assert from "node:assert/strict";
import {
  closeTab,
  createTabState,
  getActiveTab,
  openTab,
  pushTabHistory,
  shouldOpenInNewTab,
  switchTab,
  tabCountLabel,
} from "../public/js/tabs.js";
import { LMO_HOME } from "../public/js/hosts.js";

test("opens, switches, and closes in-app tabs", () => {
  const state = createTabState("https://lastmovieoutpost.com/");
  assert.equal(tabCountLabel(state), "1");
  const opened = openTab(state, {
    url: "https://disqus.com/next/login/?forum=lastmovieoutpost",
    openerId: state.activeId,
  });
  assert.equal(opened.reused, false);
  assert.equal(tabCountLabel(state), "2");
  assert.equal(getActiveTab(state).url.includes("/next/login/"), true);
  switchTab(state, "tab-1");
  assert.equal(getActiveTab(state).url, "https://lastmovieoutpost.com/");
  closeTab(state, opened.tab.id);
  assert.equal(tabCountLabel(state), "1");
  assert.equal(getActiveTab(state).id, "tab-1");
});

test("keeps per-tab history and opens allowlisted popups as new tabs", () => {
  const state = createTabState("https://lastmovieoutpost.com/");
  const tab = getActiveTab(state);
  pushTabHistory(tab, "https://lastmovieoutpost.com/review-dune-part-3/");
  assert.equal(tab.stack.length, 2);
  assert.equal(shouldOpenInNewTab({ url: "https://disqus.com/next/login/", target: "_blank" }), true);
  assert.equal(shouldOpenInNewTab({ url: "https://disqus.com/next/login/", disposition: "new-tab" }), true);
  assert.equal(shouldOpenInNewTab({ url: "https://lastmovieoutpost.com/", target: "" }), false);
});

test("refuses to close the last remaining tab", () => {
  const state = createTabState();
  closeTab(state, state.activeId);
  assert.equal(state.tabs.length, 1);
});

test("opens new sessions on the Tubby's testing thread", () => {
  const state = createTabState();
  assert.equal(getActiveTab(state).url, LMO_HOME);
  assert.equal(LMO_HOME, "https://lastmovieoutpost.com/tubbys-hamburger-restaurant/");
});
