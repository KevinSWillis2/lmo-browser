import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCOUNTS_KEY,
  addAccount,
  deleteAccount,
  fillLoginForm,
  isMaskedPassword,
  loadAccounts,
  maskPassword,
  publicAccountView,
  saveAccounts,
  updateAccount,
  validateAccount,
} from "../public/js/disqus-accounts.js";

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

function fakeRoot() {
  const events = [];
  const username = {
    value: "",
    form: null,
    focus() {},
    dispatchEvent(event) {
      events.push(["username", event.type]);
    },
  };
  const password = {
    value: "",
    form: null,
    focus() {},
    dispatchEvent(event) {
      events.push(["password", event.type]);
    },
  };
  const form = {
    submitted: false,
    requestSubmit() {
      this.submitted = true;
    },
  };
  username.form = form;
  password.form = form;
  return {
    events,
    form,
    querySelector(selector) {
      if (selector === "#username" || selector === 'input[name="username"]') return username;
      if (selector === "#password" || selector === 'input[name="password"]' || selector === 'input[type="password"]') {
        return password;
      }
      if (selector === "#auth-form") return form;
      if (selector.includes("recaptcha") || selector === "#error-message") return this.captcha || null;
      return null;
    },
  };
}

test("stores multiple Disqus accounts locally and masks passwords by default", () => {
  const storage = memoryStorage();
  let accounts = [];
  const first = addAccount(accounts, {
    nickname: "Night shift",
    username: "lmo-fan",
    password: "secret-one",
  });
  assert.equal(first.ok, true);
  accounts = first.accounts;
  const second = addAccount(accounts, { username: "other", password: "secret-two" });
  accounts = saveAccounts(second.accounts, storage);
  const loaded = loadAccounts(storage);
  assert.equal(loaded.length, 2);
  assert.equal(storage.getItem(ACCOUNTS_KEY).includes("secret-one"), true);
  assert.equal(maskPassword("secret-one"), "••••••••••");
  assert.equal(publicAccountView(loaded[0]).passwordMasked, true);
  assert.doesNotMatch(publicAccountView(loaded[0]).password, /secret/);
});

test("adds, edits, and deletes saved Disqus accounts", () => {
  let accounts = addAccount([], { username: "one", password: "pw1", nickname: "One" }).accounts;
  const id = accounts[0].id;
  const edited = updateAccount(accounts, id, { nickname: "Primary", password: "pw1b" });
  assert.equal(edited.ok, true);
  assert.equal(edited.account.nickname, "Primary");
  accounts = deleteAccount(edited.accounts, id);
  assert.equal(accounts.length, 0);
  assert.equal(validateAccount({ username: "", password: "x" }).ok, false);
});

test("fills the exact saved password without masking, doubling, or length drift", () => {
  const root = fakeRoot();
  const filled = fillLoginForm(root, { username: "lmo-fan", password: "12345678" }, { submit: false });
  assert.equal(filled.ok, true);
  assert.equal(filled.password, "12345678");
  assert.equal(filled.passwordLength, 8);
  assert.equal(root.querySelector('input[name="password"]').value, "12345678");
  const again = fillLoginForm(root, { username: "lmo-fan", password: "12345678" }, { submit: false });
  assert.equal(again.passwordLength, 8);
  assert.equal(again.password, "12345678");
  assert.equal(isMaskedPassword("••••••••"), true);
  const masked = fillLoginForm(root, { username: "lmo-fan", password: "••••••••" }, { submit: false });
  assert.equal(masked.ok, false);
});

test("fills Disqus login fields and does not submit through a CAPTCHA", () => {
  const root = fakeRoot();
  const filled = fillLoginForm(root, { username: "lmo-fan", password: "secret-one" }, { submit: false });
  assert.equal(filled.ok, true);
  assert.equal(filled.username, "lmo-fan");
  assert.equal(filled.password, "secret-one");
  assert.equal(root.form.submitted, false);
  assert.equal(root.events.some((entry) => entry[1] === "input"), true);
  assert.equal(root.events.some((entry) => entry[1] === "change"), true);

  root.captcha = { id: "captcha" };
  const blocked = fillLoginForm(root, { username: "lmo-fan", password: "secret-one" }, { submit: true });
  assert.equal(blocked.captcha, true);
  assert.equal(blocked.submitted, false);
  assert.equal(root.form.submitted, false);

  root.captcha = null;
  const submitted = fillLoginForm(root, { username: "lmo-fan", password: "secret-one" }, { submit: true });
  assert.equal(submitted.submitted, true);
  assert.equal(root.form.submitted, true);
});
