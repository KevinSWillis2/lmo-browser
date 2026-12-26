const LMO_SUFFIXES = ["lastmovieoutpost.com"];
export const LMO_HOME = "https://lastmovieoutpost.com/tubbys-hamburger-restaurant/";
const DISQUS_SUFFIXES = ["disqus.com", "disq.us"];
const SOCIAL_BROWSE_SUFFIXES = [
  "rumble.com",
  "x.com",
  "twitter.com",
  "instagram.com",
  "facebook.com",
  "fb.com",
];
const SOCIAL_BROWSE_HOSTS = new Set([
  "t.co",
  "www.t.co",
  "fb.watch",
  "www.fb.watch",
  "fb.me",
  "www.fb.me",
  "instagr.am",
  "www.instagr.am",
]);
const SOCIAL_ASSET_SUFFIXES = [
  "rumble.com",
  "x.com",
  "twitter.com",
  "twimg.com",
  "instagram.com",
  "cdninstagram.com",
  "facebook.com",
  "fb.com",
  "fbcdn.net",
  "facebook.net",
  "fbsbx.com",
  "imgur.com",
  "tenor.com",
  "giphy.com",
  "redd.it",
  "redditmedia.com",
  "pinimg.com",
];

export function normalizeHost(hostname) {
  return String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
}

function hostMatchesSuffix(hostname, suffix) {
  const host = normalizeHost(hostname);
  const needle = String(suffix || "")
    .trim()
    .toLowerCase()
    .replace(/^\./, "");
  return Boolean(needle) && (host === needle || host.endsWith(`.${needle}`));
}

export function hostFromUrl(rawUrl, base = "https://lastmovieoutpost.com/") {
  try {
    return normalizeHost(new URL(String(rawUrl || ""), base).hostname);
  } catch {
    return "";
  }
}

export function isLmoHost(hostname) {
  return LMO_SUFFIXES.some((suffix) => hostMatchesSuffix(hostname, suffix));
}

export function isDisqusHost(hostname) {
  return DISQUS_SUFFIXES.some((suffix) => hostMatchesSuffix(hostname, suffix));
}

export function isSocialBrowseHost(hostname) {
  const host = normalizeHost(hostname);
  if (!host) return false;
  if (SOCIAL_BROWSE_HOSTS.has(host)) return true;
  return SOCIAL_BROWSE_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
}

export function isSocialAssetHost(hostname) {
  const host = normalizeHost(hostname);
  if (!host) return false;
  if (isSocialBrowseHost(host)) return true;
  return SOCIAL_ASSET_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
}

export function isBrowsableHost(hostname) {
  return isLmoHost(hostname) || isDisqusHost(hostname) || isSocialBrowseHost(hostname);
}

export function isAllowedAssetHost(hostname) {
  const host = normalizeHost(hostname);
  if (!host) return false;
  if (isBrowsableHost(host) || isSocialAssetHost(host)) return true;
  return (
    host === "disquscdn.com" ||
    host.endsWith(".disquscdn.com") ||
    host === "gravatar.com" ||
    host.endsWith(".gravatar.com")
  );
}

export function isBrowsableUrl(rawUrl, base) {
  return isBrowsableHost(hostFromUrl(rawUrl, base));
}
