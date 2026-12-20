import test from "node:test";
import assert from "node:assert/strict";
import {
  clearDisqusCookies,
  cookieHeaderFor,
  expiredMirroredDisqusCookieHeaders,
  hasDisqusAuth,
  listReadableDisqusCookies,
  mirroredDisqusCookieHeaders,
  resetSessionsForTests,
  sessionCookieHeader,
  storeSetCookies,
} from "../lib/cookies.js";

test("builds HTTPS session cookies with Secure and keeps Lax for first-party tabs", () => {
  assert.equal(
    sessionCookieHeader({ headers: { "x-forwarded-proto": "https" } }, "sid123"),
    "s1p_sid=sid123; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=2592000"
  );
});

test("detects and clears a Disqus authenticated session jar", async () => {
  resetSessionsForTests();
  const { getSessionId } = await import("../lib/cookies.js");
  const req = { headers: { cookie: "" } };
  const cookies = [];
  const res = { append: (_name, value) => cookies.push(value) };
  const sessionId = getSessionId(req, res);
  storeSetCookies(sessionId, "disqus.com", [
    "csrftoken=token; Domain=.disqus.com; Path=/",
    "sessionid=logged-in; Domain=.disqus.com; Path=/; HttpOnly; secure",
    "disqusauth=1|user; Domain=.disqus.com; Path=/",
  ]);
  assert.match(cookieHeaderFor(sessionId, "disqus.com"), /sessionid=logged-in/);
  assert.match(cookieHeaderFor(sessionId, "lastmovieoutpost.disqus.com"), /csrftoken=token/);
  assert.match(cookieHeaderFor(sessionId, "disqus.com"), /disqusauth=1\|user/);
  assert.equal(hasDisqusAuth(sessionId), true);
  clearDisqusCookies(sessionId);
  assert.equal(hasDisqusAuth(sessionId), false);
  assert.equal(cookieHeaderFor(sessionId, "disqus.com"), "");
});

test("mirrors readable Disqus cookies onto the app origin and keeps sessionid server-side", async () => {
  resetSessionsForTests();
  const { getSessionId } = await import("../lib/cookies.js");
  const req = { headers: { cookie: "", "x-forwarded-proto": "https" } };
  const res = { append() {} };
  const sessionId = getSessionId(req, res);
  storeSetCookies(sessionId, "disqus.com", [
    "csrftoken=token; Domain=.disqus.com; Path=/",
    "sessionid=logged-in; Domain=.disqus.com; Path=/; HttpOnly; secure",
    "disqusauth=99|lmo-fan|0; Domain=.disqus.com; Path=/",
  ]);
  const readable = listReadableDisqusCookies(sessionId).map((cookie) => cookie.name).sort();
  assert.deepEqual(readable, ["csrftoken", "disqusauth"]);
  const mirrored = mirroredDisqusCookieHeaders(sessionId, req);
  assert.equal(mirrored.some((header) => header.startsWith("disqusauth=99|lmo-fan|0;")), true);
  assert.equal(mirrored.some((header) => header.startsWith("csrftoken=token;")), true);
  assert.equal(mirrored.some((header) => /sessionid=/.test(header)), false);
  assert.equal(mirrored.every((header) => /SameSite=Lax/.test(header) && /Secure/.test(header)), true);
  assert.match(cookieHeaderFor(sessionId, "disqus.com"), /sessionid=logged-in/);
  const expired = expiredMirroredDisqusCookieHeaders(sessionId, req);
  assert.equal(expired.some((header) => header.startsWith("disqusauth=;")), true);
  assert.equal(expired.every((header) => /Max-Age=0/.test(header)), true);
});
