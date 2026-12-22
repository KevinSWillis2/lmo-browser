export const ACCOUNTS_KEY = "sh1tp0st3r.disqusAccounts.v1";

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function maskPassword(password, visible = false) {
  const value = String(password || "");
  if (visible) return value;
  if (!value) return "";
  return "•".repeat(Math.min(12, Math.max(8, value.length)));
}

export function normalizeAccount(input = {}) {
  const username = String(input.username || input.email || "").trim();
  const password = String(input.password || "");
  const nickname = String(input.nickname || "").trim();
  return {
    id: String(input.id || ""),
    nickname,
    username,
    password,
    autoLogin: Boolean(input.autoLogin),
    updatedAt: Number(input.updatedAt) || Date.now(),
  };
}

export function validateAccount(input = {}) {
  const account = normalizeAccount(input);
  if (!account.username) return { ok: false, error: "Email or username is required." };
  if (!account.password) return { ok: false, error: "Password is required." };
  return { ok: true, account };
}

export function loadAccounts(storage = defaultStorage()) {
  try {
    const raw = storage?.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeAccount).filter((account) => account.id && account.username);
  } catch {
    return [];
  }
}

export function saveAccounts(accounts, storage = defaultStorage()) {
  const next = (accounts || []).map(normalizeAccount);
  storage?.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  return next;
}

export function addAccount(accounts, input, { id, now = Date.now() } = {}) {
  const check = validateAccount(input);
  if (!check.ok) return { ok: false, error: check.error, accounts };
  const account = {
    ...check.account,
    id: id || `acct-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    updatedAt: now,
  };
  return { ok: true, account, accounts: [account, ...accounts.filter((item) => item.id !== account.id)] };
}

export function updateAccount(accounts, id, patch, { now = Date.now() } = {}) {
  const current = accounts.find((item) => item.id === id);
  if (!current) return { ok: false, error: "Account not found.", accounts };
  const check = validateAccount({ ...current, ...patch, id });
  if (!check.ok) return { ok: false, error: check.error, accounts };
  const account = { ...check.account, id, updatedAt: now };
  return {
    ok: true,
    account,
    accounts: accounts.map((item) => (item.id === id ? account : item)),
  };
}

export function deleteAccount(accounts, id) {
  return accounts.filter((item) => item.id !== id);
}

export function accountLabel(account) {
  if (!account) return "Disqus account";
  return account.nickname || account.username || "Disqus account";
}

export function isMaskedPassword(value) {
  return /^[•●∙*]+$/.test(String(value || ""));
}

export function exactLoginSecret(value) {
  const text = String(value || "");
  if (!text || isMaskedPassword(text)) return "";
  return text;
}

export function setNativeFieldValue(field, value) {
  if (!field) return;
  const next = String(value ?? "");
  try {
    const proto = globalThis.HTMLInputElement?.prototype;
    const desc = proto && Object.getOwnPropertyDescriptor(proto, "value");
    if (desc?.set) desc.set.call(field, next);
    else field.value = next;
  } catch {
    field.value = next;
  }
}

function isFillableInput(node) {
  if (!node) return false;
  const tag = String(node.tagName || "INPUT").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || typeof node.value === "string";
}

export function findLoginFields(root = globalThis.document) {
  if (!root?.querySelector) return { username: null, password: null, form: null, captcha: false, twoFactor: false };
  const usernameCandidates = [
    root.querySelector('input[name="username"]'),
    root.querySelector("#username"),
    root.querySelector('input[type="email"]'),
    root.querySelector('input[autocomplete="username"]'),
  ];
  const passwordCandidates = [
    root.querySelector('input[name="password"]'),
    root.querySelector('input[type="password"]'),
    root.querySelector("#password"),
  ];
  const username = usernameCandidates.find(isFillableInput) || null;
  const password = passwordCandidates.find(isFillableInput) || null;
  const form = root.querySelector("#auth-form") || username?.form || password?.form || null;
  const captcha = Boolean(
    root.querySelector(".g-recaptcha, iframe[src*='recaptcha'], textarea[name='g-recaptcha-response'], #error-message")
  );
  const twoFactor = Boolean(
    root.querySelector(
      "input[name='code'], input[name='otp'], input[name='totp'], input[autocomplete='one-time-code'], input[inputmode='numeric'][maxlength='6']"
    )
  );
  return { username, password, form, captcha, twoFactor };
}

export function fireFieldEvents(field) {
  if (!field) return;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.dispatchEvent(new Event("change", { bubbles: true }));
  try {
    field.dispatchEvent(new InputEvent("input", { bubbles: true, data: field.value }));
  } catch {
    /* InputEvent may be unavailable */
  }
}

export function fillLoginForm(root, { username, password } = {}, { submit = false } = {}) {
  const fields = findLoginFields(root);
  if (!fields.username || !fields.password) {
    return { ok: false, error: "Disqus login fields were not found.", captcha: fields.captcha };
  }
  const userValue = String(username || "");
  const passValue = exactLoginSecret(password);
  if (!passValue) {
    return { ok: false, error: "Saved password is missing or masked.", captcha: fields.captcha };
  }
  fields.username.focus?.();
  setNativeFieldValue(fields.username, "");
  setNativeFieldValue(fields.username, userValue);
  fireFieldEvents(fields.username);
  fields.password.focus?.();
  setNativeFieldValue(fields.password, "");
  setNativeFieldValue(fields.password, passValue);
  fireFieldEvents(fields.password);
  if (fields.password.value !== passValue) {
    setNativeFieldValue(fields.password, passValue);
  }
  const captcha = fields.captcha;
  let submitted = false;
  if (submit && !captcha && !fields.twoFactor && fields.form) {
    if (typeof fields.form.requestSubmit === "function") fields.form.requestSubmit();
    else fields.form.submit();
    submitted = true;
  }
  return {
    ok: fields.username.value === userValue && fields.password.value === passValue,
    captcha,
    twoFactor: fields.twoFactor,
    submitted,
    username: fields.username.value,
    password: fields.password.value,
    passwordLength: String(fields.password.value || "").length,
    passwordFilled: fields.password.value === passValue,
  };
}

export function publicAccountView(account, { showPassword = false } = {}) {
  return {
    id: account.id,
    nickname: account.nickname,
    username: account.username,
    password: maskPassword(account.password, showPassword),
    passwordMasked: !showPassword,
    autoLogin: Boolean(account.autoLogin),
  };
}

export function setAccountAutoLogin(accounts, id, enabled) {
  const next = (accounts || []).map((account) => ({
    ...account,
    autoLogin: account.id === id ? Boolean(enabled) : false,
  }));
  return next;
}
