import test from "node:test";
import assert from "node:assert/strict";
import {
  disqusAuthHashState,
  isDisqusLoginSuccessUrl,
  isDisqusLoginUrl,
  loginPageLooksFailed,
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

test("does not close the login tab for an unauthenticated /next/login/ HTTP 200 reload", () => {
  const returnUrl = "https://lastmovieoutpost.com/imdb-top-250-review-das-boot-1981/";
  const loginUrl = "https://disqus.com/next/login/?forum=lastmovieoutpost";
  assert.equal(
    shouldBounceDisqusLogin({
      currentUrl: loginUrl,
      hash: "",
      returnUrl,
      sawLogin: true,
      authenticated: false,
    }),
    false
  );
  assert.equal(
    shouldBounceDisqusLogin({
      currentUrl: loginUrl,
      hash: "#!auth%3Afail",
      returnUrl,
      sawLogin: true,
      authenticated: false,
      failed: true,
    }),
    false
  );
  assert.equal(
    shouldBounceDisqusLogin({
      currentUrl: loginUrl,
      hash: "",
      returnUrl,
      sawLogin: true,
      authenticated: true,
      loginCompleted: true,
    }),
    false
  );
  assert.equal(
    serverShouldBounce({
      currentUrl: loginUrl,
      hash: "#!auth%3Astart",
      returnUrl,
      sawLogin: true,
      authenticated: true,
      loginCompleted: true,
    }),
    false
  );
  assert.equal(loginPageLooksFailed({ hash: "#!auth%3Afail", captcha: true }), true);
});

test("bounces back only after Disqus auth actually succeeds", () => {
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
    shouldBounceDisqusLogin({
      currentUrl: "https://disqus.com/next/login-success/",
      returnUrl,
      sawLogin: true,
      authenticated: false,
    }),
    false
  );
  assert.equal(pickLoginReturnUrl(["https://disqus.com/next/login/", returnUrl]), returnUrl);
  assert.equal(pickLoginReturnUrl(["https://disqus.com/next/login/"]), "https://lastmovieoutpost.com/tubbys-hamburger-restaurant/");
});

test("sets a Secure session cookie on HTTPS Render requests", () => {
  const httpsReq = { secure: false, headers: { "x-forwarded-proto": "https" } };
  const httpReq = { secure: false, headers: {} };
  assert.match(cookieHeader(httpsReq, "abc"), /SameSite=Lax/);
  assert.match(cookieHeader(httpsReq, "abc"), /Secure/);
  assert.match(cookieHeader(httpsReq, "abc"), /HttpOnly/);
  assert.doesNotMatch(cookieHeader(httpReq, "abc"), /Secure/);
});
