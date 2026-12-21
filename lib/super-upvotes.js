import {
  isUpstashConfigured,
  parseHashResult,
  upstashPipeline,
} from "./upstash.js";

export const SUPER_UPVOTE_KEYS = {
  total: "s1p:super:total",
  authors: "s1p:super:authors",
  comments: "s1p:super:comments",
};

const memory = {
  total: 0,
  authors: new Map(),
  comments: new Map(),
};

export function resetMemorySuperUpvotes() {
  memory.total = 0;
  memory.authors.clear();
  memory.comments.clear();
}

export function sanitizeCommentId(value) {
  return String(value || "")
    .trim()
    .slice(0, 128)
    .replace(/[^\w:.-]/g, "");
}

export function sanitizeAuthor(value) {
  const name = String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return name || "unknown";
}

export function sanitizeAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 1;
  return Math.max(1, Math.min(5, Math.floor(amount)));
}

function leaderboardFrom(authors, limit = 20) {
  return [...authors.entries()]
    .map(([name, count]) => ({ name, count: Number(count) || 0 }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function snapshotFromMaps({ total, authors, comments, commentId, author, backend }) {
  const commentCounts = Object.fromEntries(comments);
  const authorCounts = Object.fromEntries(authors);
  const payload = {
    ok: true,
    backend,
    total: Number(total) || 0,
    authors: authorCounts,
    comments: commentCounts,
    leaderboard: leaderboardFrom(authors),
  };
  if (commentId) payload.comment = { id: commentId, count: Number(commentCounts[commentId] || 0) };
  if (author) payload.author = { name: author, count: Number(authorCounts[author] || 0) };
  return payload;
}

function memorySnapshot(query = {}) {
  return snapshotFromMaps({
    total: memory.total,
    authors: memory.authors,
    comments: memory.comments,
    commentId: query.commentId,
    author: query.author,
    backend: "memory",
  });
}

async function redisSnapshot(query = {}, env = process.env) {
  const [total, authorsRaw, commentsRaw] = await upstashPipeline(
    [
      ["GET", SUPER_UPVOTE_KEYS.total],
      ["HGETALL", SUPER_UPVOTE_KEYS.authors],
      ["HGETALL", SUPER_UPVOTE_KEYS.comments],
    ],
    env
  );
  const authors = new Map(Object.entries(parseHashResult(authorsRaw)));
  const comments = new Map(Object.entries(parseHashResult(commentsRaw)));
  return snapshotFromMaps({
    total: Number(total || 0),
    authors,
    comments,
    commentId: query.commentId,
    author: query.author,
    backend: "upstash",
  });
}

export async function getSuperUpvotes(query = {}, env = process.env) {
  const commentId = sanitizeCommentId(query.commentId);
  const author = query.author ? sanitizeAuthor(query.author) : "";
  const normalized = { commentId, author };
  if (isUpstashConfigured(env)) return redisSnapshot(normalized, env);
  return memorySnapshot(normalized);
}

function incrementMemory({ commentId, author, amount }) {
  memory.total += amount;
  memory.authors.set(author, (memory.authors.get(author) || 0) + amount);
  if (commentId) memory.comments.set(commentId, (memory.comments.get(commentId) || 0) + amount);
  return memorySnapshot({ commentId, author });
}

async function incrementRedis({ commentId, author, amount }, env = process.env) {
  const commands = [
    ["INCRBY", SUPER_UPVOTE_KEYS.total, amount],
    ["HINCRBY", SUPER_UPVOTE_KEYS.authors, author, amount],
  ];
  if (commentId) commands.push(["HINCRBY", SUPER_UPVOTE_KEYS.comments, commentId, amount]);
  const results = await upstashPipeline(commands, env);
  const snapshot = await redisSnapshot({ commentId, author }, env);
  snapshot.total = Number(results[0] || snapshot.total);
  if (snapshot.author) snapshot.author.count = Number(results[1] || snapshot.author.count);
  if (commentId && snapshot.comment) snapshot.comment.count = Number(results[2] || snapshot.comment.count);
  return snapshot;
}

export async function recordSuperUpvote(input = {}, env = process.env) {
  const commentId = sanitizeCommentId(input.commentId);
  const author = sanitizeAuthor(input.author);
  const amount = sanitizeAmount(input.amount);
  const payload = { commentId, author, amount };
  if (isUpstashConfigured(env)) return incrementRedis(payload, env);
  return incrementMemory(payload);
}

export function superUpvoteBackend(env = process.env) {
  return isUpstashConfigured(env) ? "upstash" : "memory";
}
