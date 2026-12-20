import crypto from "node:crypto";

const sessions = new Map();
const MAX_SESSIONS = 500;

function prune() {
  if (sessions.size <= MAX_SESSIONS) return;
  const oldest = [...sessions.entries()].sort((a, b) => a[1].touched - b[1].touched);
  for (const [id] of oldest.slice(0, sessions.size - MAX_SESSIONS)) {
    sessions.delete(id);
  }
}

export function getSessionId(req, res) {
  const existing = parseCookies(req.headers.cookie || "").s1p_sid;
  if (existing && sessions.has(existing)) {
    sessions.get(existing).touched = Date.now();
    return existing;
  }
  const id = existing || crypto.randomBytes(16).toString("hex");
  if (!sessions.has(id)) {
    sessions.set(id, { touched: Date.now(), jars: new Map() });
    prune();
  }
  res.append(
    "Set-Cookie",
    `s1p_sid=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`
  );
  return id;
}

export function parseCookies(header) {
  const out = {};
  for (const part of String(header).split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}

function jarFor(sessionId, host) {
  const session = sessions.get(sessionId);
  if (!session) return new Map();
  const key = host.toLowerCase();
  if (!session.jars.has(key)) session.jars.set(key, new Map());
  return session.jars.get(key);
}

export function cookieHeaderFor(sessionId, hostname) {
  const host = hostname.toLowerCase();
  const parts = [];
  const session = sessions.get(sessionId);
  if (!session) return "";
  for (const [jarHost, jar] of session.jars.entries()) {
    if (host === jarHost || host.endsWith(`.${jarHost}`) || jarHost.endsWith(`.${host}`)) {
      for (const [name, cookie] of jar.entries()) {
        if (!cookie.expires || cookie.expires > Date.now()) {
          parts.push(`${name}=${cookie.value}`);
        }
      }
    }
  }
  return parts.join("; ");
}

export function storeSetCookies(sessionId, hostname, setCookieHeaders) {
  if (!setCookieHeaders || !setCookieHeaders.length) return;
  const defaultHost = hostname.toLowerCase();
  for (const raw of setCookieHeaders) {
    const segments = String(raw).split(";").map((s) => s.trim());
    const [nv, ...attrs] = segments;
    const eq = nv.indexOf("=");
    if (eq === -1) continue;
    const name = nv.slice(0, eq).trim();
    const value = nv.slice(eq + 1).trim();
    let domain = defaultHost;
    let expires = 0;
    let remove = false;
    for (const attr of attrs) {
      const [k, v = ""] = attr.split("=");
      const key = k.trim().toLowerCase();
      if (key === "domain") domain = v.trim().replace(/^\./, "").toLowerCase();
      if (key === "max-age" && Number(v) <= 0) remove = true;
      if (key === "expires") {
        const ts = Date.parse(v);
        if (!Number.isNaN(ts)) {
          expires = ts;
          if (ts <= Date.now()) remove = true;
        }
      }
    }
    const jar = jarFor(sessionId, domain || defaultHost);
    if (remove) jar.delete(name);
    else jar.set(name, { value, expires });
  }
}
