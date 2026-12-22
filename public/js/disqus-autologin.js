export const AUTOLOGIN_STATE_KEY = "sh1tp0st3r.disqusAutoLogin.v1";
export const AUTOLOGIN_MAX_ATTEMPTS = 2;
export const AUTOLOGIN_COOLDOWN_MS = 60 * 1000;

function defaultSession() {
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
}

export function loadAutoLoginState(storage = defaultSession()) {
  try {
    const raw = storage?.getItem(AUTOLOGIN_STATE_KEY);
    if (!raw) return { attempts: 0, lastAt: 0, blocked: false, reason: "" };
    const parsed = JSON.parse(raw);
    return {
      attempts: Number(parsed.attempts) || 0,
      lastAt: Number(parsed.lastAt) || 0,
      blocked: Boolean(parsed.blocked),
      reason: String(parsed.reason || ""),
    };
  } catch {
    return { attempts: 0, lastAt: 0, blocked: false, reason: "" };
  }
}

export function saveAutoLoginState(state, storage = defaultSession()) {
  const next = {
    attempts: Number(state?.attempts) || 0,
    lastAt: Number(state?.lastAt) || 0,
    blocked: Boolean(state?.blocked),
    reason: String(state?.reason || ""),
  };
  storage?.setItem(AUTOLOGIN_STATE_KEY, JSON.stringify(next));
  return next;
}

export function resetAutoLoginState(storage = defaultSession()) {
  return saveAutoLoginState({ attempts: 0, lastAt: 0, blocked: false, reason: "" }, storage);
}

export function autoLoginAccount(accounts = []) {
  return (accounts || []).find((account) => account?.autoLogin && account.username && account.password) || null;
}

export function detectLoginChallenge({
  captcha = false,
  errorText = "",
  html = "",
  twoFactor = false,
} = {}) {
  const blob = `${errorText} ${html}`.toLowerCase();
  if (captcha || /captcha|recaptcha|hcaptcha/.test(blob)) return "captcha";
  if (twoFactor || /two[- ]factor|2fa|verification code|one[- ]time|authenticator|otp/.test(blob)) return "2fa";
  if (/incorrect|invalid|could not|unable to log|wrong password|error/.test(blob)) return "credentials";
  return "";
}

export function canAttemptAutoLogin({
  authenticated = false,
  account = null,
  state = loadAutoLoginState(),
  now = Date.now(),
  maxAttempts = AUTOLOGIN_MAX_ATTEMPTS,
  cooldownMs = AUTOLOGIN_COOLDOWN_MS,
} = {}) {
  if (authenticated) return { ok: false, reason: "already-authenticated" };
  if (!account?.autoLogin) return { ok: false, reason: "disabled" };
  if (!account.username || !account.password) return { ok: false, reason: "missing-credentials" };
  if (state.blocked) return { ok: false, reason: state.reason || "blocked" };
  if (state.attempts >= maxAttempts) return { ok: false, reason: "max-attempts" };
  if (state.lastAt && now - state.lastAt < cooldownMs && state.attempts > 0) {
    return { ok: false, reason: "cooldown" };
  }
  return { ok: true, reason: "" };
}

export function recordAutoLoginAttempt(state = loadAutoLoginState(), { now = Date.now(), blocked = false, reason = "" } = {}) {
  return {
    attempts: (Number(state.attempts) || 0) + 1,
    lastAt: now,
    blocked: Boolean(blocked),
    reason: String(reason || ""),
  };
}

export function blockAutoLogin(state = loadAutoLoginState(), reason = "challenge") {
  return {
    attempts: Number(state.attempts) || 0,
    lastAt: Number(state.lastAt) || Date.now(),
    blocked: true,
    reason: String(reason || "challenge"),
  };
}
