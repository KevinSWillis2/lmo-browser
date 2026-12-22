import test from "node:test";
import assert from "node:assert/strict";
import {
  autoLoginAccount,
  blockAutoLogin,
  canAttemptAutoLogin,
  detectLoginChallenge,
  recordAutoLoginAttempt,
} from "../public/js/disqus-autologin.js";
import { addAccount, normalizeAccount, setAccountAutoLogin } from "../public/js/disqus-accounts.js";

test("marks a single saved Disqus account for auto-login", () => {
  let accounts = addAccount([], { username: "one", password: "pw1" }).accounts;
  accounts = addAccount(accounts, { username: "two", password: "pw2" }).accounts;
  const two = accounts.find((account) => account.username === "two");
  accounts = setAccountAutoLogin(accounts, two.id, true);
  assert.equal(accounts.filter((account) => account.autoLogin).length, 1);
  assert.equal(autoLoginAccount(accounts).username, "two");
  assert.equal(normalizeAccount({ username: "x", password: "y", autoLogin: true }).autoLogin, true);
});

test("auto-login loop guard enforces cooldown, max attempts, and challenge stops", () => {
  const account = { username: "lmo", password: "secret", autoLogin: true };
  assert.equal(canAttemptAutoLogin({ authenticated: true, account }).ok, false);
  assert.equal(canAttemptAutoLogin({ authenticated: false, account, state: { attempts: 0, lastAt: 0 } }).ok, true);
  const first = recordAutoLoginAttempt({ attempts: 0, lastAt: 0 }, { now: 1000 });
  assert.equal(canAttemptAutoLogin({ account, state: first, now: 1500, cooldownMs: 60000 }).reason, "cooldown");
  const second = recordAutoLoginAttempt(first, { now: 70000 });
  assert.equal(canAttemptAutoLogin({ account, state: second, now: 140000, maxAttempts: 2 }).reason, "max-attempts");
  const blocked = blockAutoLogin(first, "captcha");
  assert.equal(canAttemptAutoLogin({ account, state: blocked }).reason, "captcha");
  assert.equal(detectLoginChallenge({ captcha: true }), "captcha");
  assert.equal(detectLoginChallenge({ twoFactor: true }), "2fa");
  assert.equal(detectLoginChallenge({ errorText: "Incorrect password" }), "credentials");
});
