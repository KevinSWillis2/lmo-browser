const DEFAULT_TIMEOUT_MS = 8000;

let fetchImpl = globalThis.fetch.bind(globalThis);

export function setUpstashFetch(fn) {
  fetchImpl = typeof fn === "function" ? fn : globalThis.fetch.bind(globalThis);
}

export function resetUpstashFetch() {
  fetchImpl = globalThis.fetch.bind(globalThis);
}

export function upstashConfig(env = process.env) {
  const url = String(env.UPSTASH_REDIS_REST_URL || "").trim().replace(/\/+$/, "");
  const token = String(env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  return { url, token, enabled: Boolean(url && token) };
}

export function isUpstashConfigured(env = process.env) {
  return upstashConfig(env).enabled;
}

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

async function upstashFetch(path, body, env = process.env) {
  const { url, token, enabled } = upstashConfig(env);
  if (!enabled) {
    const error = new Error("Upstash Redis REST is not configured");
    error.status = 503;
    throw error;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetchImpl(`${url}${path}`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.error || `Upstash HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

export async function upstashCommand(args, env = process.env) {
  const command = Array.isArray(args) ? args : [args];
  const payload = await upstashFetch("", command, env);
  if (payload?.error) {
    const error = new Error(payload.error);
    error.status = 502;
    throw error;
  }
  return payload?.result;
}

export async function upstashPipeline(commands, env = process.env) {
  const payload = await upstashFetch("/pipeline", commands, env);
  if (!Array.isArray(payload)) {
    const error = new Error("Upstash pipeline returned an unexpected payload");
    error.status = 502;
    throw error;
  }
  return payload.map((entry) => {
    if (entry?.error) {
      const error = new Error(entry.error);
      error.status = 502;
      throw error;
    }
    return entry?.result;
  });
}

export function parseHashResult(result) {
  if (!result) return {};
  if (Array.isArray(result)) {
    const out = {};
    for (let i = 0; i < result.length; i += 2) {
      const field = result[i];
      if (field == null) continue;
      out[String(field)] = Number(result[i + 1] || 0);
    }
    return out;
  }
  if (typeof result === "object") {
    const out = {};
    for (const [field, value] of Object.entries(result)) {
      out[field] = Number(value || 0);
    }
    return out;
  }
  return {};
}
