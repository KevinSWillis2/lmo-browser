export const MAX_TABS = 12;

export function createTab({ id, url, title = "", openerId = null } = {}) {
  return {
    id,
    url: url || "https://lastmovieoutpost.com/",
    title: title || url || "New tab",
    openerId,
    stack: url ? [url] : [],
    index: url ? 0 : -1,
    loginReturnUrl: "",
    sawDisqusLogin: false,
    loginCompleted: false,
  };
}

export function createTabState(homeUrl = "https://lastmovieoutpost.com/") {
  const first = createTab({ id: "tab-1", url: homeUrl, title: "Last Movie Outpost" });
  return {
    tabs: [first],
    activeId: first.id,
    nextId: 2,
  };
}

export function getActiveTab(state) {
  return state.tabs.find((tab) => tab.id === state.activeId) || state.tabs[0] || null;
}

export function findTab(state, id) {
  return state.tabs.find((tab) => tab.id === id) || null;
}

export function openTab(state, { url, title = "", openerId = null, activate = true } = {}) {
  if (state.tabs.length >= MAX_TABS) {
    const active = getActiveTab(state);
    if (active && url) {
      active.url = url;
      active.title = title || url;
    }
    return { state, tab: active, reused: true };
  }
  const tab = createTab({
    id: `tab-${state.nextId}`,
    url,
    title: title || url,
    openerId,
  });
  state.nextId += 1;
  state.tabs.push(tab);
  if (activate) state.activeId = tab.id;
  return { state, tab, reused: false };
}

export function switchTab(state, id) {
  if (!findTab(state, id)) return getActiveTab(state);
  state.activeId = id;
  return getActiveTab(state);
}

export function closeTab(state, id) {
  if (state.tabs.length <= 1) return getActiveTab(state);
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index === -1) return getActiveTab(state);
  const closing = state.tabs[index];
  state.tabs.splice(index, 1);
  if (state.activeId === id) {
    const fallback =
      (closing.openerId && findTab(state, closing.openerId)) ||
      state.tabs[Math.max(0, index - 1)] ||
      state.tabs[0];
    state.activeId = fallback.id;
  }
  return getActiveTab(state);
}

export function updateTab(state, id, patch = {}) {
  const tab = findTab(state, id);
  if (!tab) return null;
  Object.assign(tab, patch);
  return tab;
}

export function pushTabHistory(tab, url) {
  if (!tab || !url) return tab;
  if (tab.stack[tab.index] === url) return tab;
  tab.stack = tab.stack.slice(0, tab.index + 1);
  tab.stack.push(url);
  tab.index = tab.stack.length - 1;
  tab.url = url;
  return tab;
}

export function tabCountLabel(state) {
  return String(state.tabs.length);
}

export function shouldOpenInNewTab({ url, target = "", disposition = "" } = {}) {
  const blank = String(target || "").toLowerCase() === "_blank" || disposition === "new-tab";
  return Boolean(blank && url);
}
