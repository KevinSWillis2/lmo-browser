import test from "node:test";
import assert from "node:assert/strict";
import {
  disqusAuthHashState,
  isDisqusLoginSuccessUrl,
  isDisqusLoginUrl,
  pickLoginReturnUrl,
  shouldBounceDisqusLogin,
} from "../public/js/disqus-auth.js";
import {
  disqusAuthHashState as serverHashState,
  isDisqusLoginUrl as serverLoginUrl,
  shouldBounceDisqusLogin as serverShouldBounce,
} from "../lib/disqus-auth.js";
import { sessionCookieHeader as cookieHeader } from "../lib/cookies.js";

test("detects Disqus login and success URLs, including proxied forms", () => {
  assert.equal(isDisqusLoginUrl("https://disqus.com/next/login/?forum=lastmovieoutpost&evs=Ojo%3D"), true);
  assert.equal(
    isDisqusLoginUrl("/proxy?url=" + encodeURIComponent("https://disqus.com/next/login/?forum=lastmovieoutpost")),
    true
  );
  assert.equal(isDisqusLoginUrl("https://disqus.com/profile/login/"), true);
  assert.equal(isDisqusLoginUrl("https://lastmovieoutpost.com/"), false);
  assert.equal(isDisqusLoginSuccessUrl("https://disqus.com/next/login-success/"), true);
  assert.equal(serverLoginUrl("https://disqus.com/next/login/?forum=lastmovieoutpost"), true);
});

test("reads Disqus popup auth hash states", () => {
  assert.equal(disqusAuthHashState("#!auth%3Astart"), "start");
  assert.equal(disqusAuthHashState("#!auth:success"), "success");
  assert.equal(disqusAuthHashState("https://disqus.com/next/login/#!auth%3Afail"), "fail");
  assert.equal(serverHashState("#!auth%3Acancel"), "cancel");
});

test("bounces back to the previous LMO page after login success or a post-auth login loop", () => {
  const returnUrl = "https://lastmovieoutpost.com/imdb-top-250-review-das-boot-1981/";
  assert.equal(
    shouldBounceDisqusLogin({
      currentUrl: "https://disqus.com/next/login/?forum=lastmovieoutpost",
      hash: "#!auth%3Astart",
      returnUrl,
      sawLogin: true,
    }),
    false
  );
  assert.equal(
    shouldBounceDisqusLogin({
      currentUrl: "https://disqus.com/next/login/?forum=lastmovieoutpost",
      hash: "#!auth:success",
      returnUrl,
      sawLogin: true,
    }),
    true
  );
  assert.equal(
    shouldBounceDisqusLogin({
      currentUrl: "https://disqus.com/next/login-success/",
      returnUrl,
      sawLogin: true,
      authenticated: true,
    }),
    true
  );
  assert.equal(
    serverShouldBounce({
      currentUrl: "https://disqus.com/next/login/?forum=lastmovieoutpost",
      hash: "#!auth%3Astart",
      returnUrl,
      sawLogin: true,
      authenticated: true,
      loginCompleted: true,
    }),
    true
  );
  assert.equal(pickLoginReturnUrl(["https://disqus.com/next/login/", returnUrl]), returnUrl);
});

test("sets a Secure session cookie on HTTPS Render requests", () => {
  const httpsReq = { secure: false, headers: { "x-forwarded-proto": "https" } };
  const httpReq = { secure: false, headers: {} };
  assert.match(cookieHeader(httpsReq, "abc"), /SameSite=Lax/);
  assert.match(cookieHeader(httpsReq, "abc"), /Secure/);
  assert.match(cookieHeader(httpsReq, "abc"), /HttpOnly/);
  assert.doesNotMatch(cookieHeader(httpReq, "abc"), /Secure/);
});
