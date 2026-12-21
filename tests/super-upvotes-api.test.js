import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { app } from "../server.js";
import {
  getSuperUpvotes,
  recordSuperUpvote,
  resetMemorySuperUpvotes,
  superUpvoteBackend,
} from "../lib/super-upvotes.js";
import { resetUpstashFetch, setUpstashFetch, upstashPipeline } from "../lib/upstash.js";

function listen() {
  return new Promise((resolve) => {
    const server = createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

test("falls back to an in-memory Super Upvote store when Upstash env vars are missing", async () => {
  const env = { ...process.env };
  delete env.UPSTASH_REDIS_REST_URL;
  delete env.UPSTASH_REDIS_REST_TOKEN;
  resetMemorySuperUpvotes();
  assert.equal(superUpvoteBackend(env), "memory");
  const first = await recordSuperUpvote({ commentId: "post-1", author: "Meteor Bob" }, env);
  const second = await recordSuperUpvote({ commentId: "post-1", author: "Meteor Bob" }, env);
  assert.equal(first.backend, "memory");
  assert.equal(second.total, 2);
  assert.equal(second.comment.count, 2);
  assert.equal(second.author.count, 2);
  const snapshot = await getSuperUpvotes({ commentId: "post-1", author: "Meteor Bob" }, env);
  assert.equal(snapshot.leaderboard[0].name, "Meteor Bob");
  assert.equal(snapshot.comments["post-1"], 2);
});

test("increments shared Super Upvotes through the Upstash Redis REST pipeline", async () => {
  const env = {
    UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "test-token",
  };
  const calls = [];
  const hashes = { authors: {}, comments: {} };
  let total = 0;
  setUpstashFetch(async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const commands = JSON.parse(init.body);
    const results = commands.map((command) => {
      const [name, key, a, b] = command;
      if (name === "INCRBY") {
        total += Number(a);
        return { result: total };
      }
      if (name === "HINCRBY") {
        const bucket = key.endsWith("authors") ? hashes.authors : hashes.comments;
        bucket[a] = (bucket[a] || 0) + Number(b);
        return { result: bucket[a] };
      }
      if (name === "GET") return { result: String(total) };
      if (name === "HGETALL") {
        const bucket = key.endsWith("authors") ? hashes.authors : hashes.comments;
        return { result: Object.entries(bucket).flat() };
      }
      return { result: null };
    });
    return {
      ok: true,
      status: 200,
      json: async () => results,
    };
  });

  try {
    assert.equal(superUpvoteBackend(env), "upstash");
    const snapshot = await recordSuperUpvote({ commentId: "abc", author: "Yancy", amount: 1 }, env);
    assert.equal(snapshot.backend, "upstash");
    assert.equal(snapshot.total, 1);
    assert.equal(snapshot.author.count, 1);
    assert.equal(snapshot.comment.count, 1);
    assert.equal(calls[0].url, "https://example.upstash.io/pipeline");
    assert.equal(calls[0].headers.Authorization, "Bearer test-token");
    assert.deepEqual(calls[0].body[0], ["INCRBY", "s1p:super:total", 1]);
    assert.deepEqual(calls[0].body[1], ["HINCRBY", "s1p:super:authors", "Yancy", 1]);
    assert.deepEqual(calls[0].body[2], ["HINCRBY", "s1p:super:comments", "abc", 1]);
    const piped = await upstashPipeline([["GET", "s1p:super:total"]], env);
    assert.equal(piped[0], "1");
  } finally {
    resetUpstashFetch();
  }
});

test("GET and POST /api/super-upvotes share totals in the memory fallback", async () => {
  resetMemorySuperUpvotes();
  const previousUrl = process.env.UPSTASH_REDIS_REST_URL;
  const previousToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const { server, origin } = await listen();
  try {
    const posted = await fetch(`${origin}/api/super-upvotes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId: "thread-9", author: "Dom" }),
    });
    const recorded = await posted.json();
    assert.equal(posted.status, 200);
    assert.equal(recorded.ok, true);
    assert.equal(recorded.backend, "memory");
    assert.equal(recorded.total, 1);

    const listed = await fetch(`${origin}/api/super-upvotes?commentId=thread-9&author=Dom`);
    const snapshot = await listed.json();
    assert.equal(snapshot.total, 1);
    assert.equal(snapshot.comment.count, 1);
    assert.equal(snapshot.author.name, "Dom");
    assert.equal(snapshot.leaderboard[0].name, "Dom");
  } finally {
    server.close();
    if (previousUrl) process.env.UPSTASH_REDIS_REST_URL = previousUrl;
    else delete process.env.UPSTASH_REDIS_REST_URL;
    if (previousToken) process.env.UPSTASH_REDIS_REST_TOKEN = previousToken;
    else delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});
