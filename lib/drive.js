import { Readable } from "node:stream";

const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const DRIVE_HOSTS = new Set([
  "drive.google.com",
  "docs.google.com",
  "drive.usercontent.google.com",
]);

const FILE_ID_RE = /^[A-Za-z0-9_-]{10,128}$/;

export function isDriveFileId(value) {
  return FILE_ID_RE.test(String(value || ""));
}

export function extractDriveFileId(rawUrl) {
  const text = String(rawUrl || "").trim();
  if (!text) return null;
  if (isDriveFileId(text) && !text.includes("/")) return text;
  try {
    const url = new URL(text);
    const host = url.hostname.toLowerCase();
    if (!host.endsWith("google.com") && !host.endsWith("googleusercontent.com")) return null;
    const pathMatch = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    if (pathMatch) return pathMatch[1];
    const id = url.searchParams.get("id");
    if (id && isDriveFileId(id)) return id;
  } catch {
    const loose = text.match(/\/file\/d\/([A-Za-z0-9_-]+)/) || text.match(/[?&]id=([A-Za-z0-9_-]+)/);
    if (loose) return loose[1];
  }
  return null;
}

export function extractDriveFolderId(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (isDriveFileId(text) && !text.includes("/") && !text.includes(".")) return text;
  try {
    const url = new URL(text);
    const folder = url.pathname.match(/\/folders\/([A-Za-z0-9_-]+)/);
    if (folder) return folder[1];
    const id = url.searchParams.get("id");
    if (id && isDriveFileId(id)) return id;
  } catch {
    const loose = text.match(/\/folders\/([A-Za-z0-9_-]+)/);
    if (loose) return loose[1];
  }
  return "";
}

export function driveKindFromHint(rawUrl, mime = "", filename = "") {
  const type = String(mime || "").toLowerCase();
  if (type.startsWith("audio/")) return "audio";
  if (type.startsWith("video/")) return "video";
  if (type === "image/gif") return "gif";
  if (type.startsWith("image/")) return "image";
  const hash = String(rawUrl || "");
  if (/#sh1tp0st3r-audio\b/i.test(hash)) return "audio";
  if (/#sh1tp0st3r-video\b/i.test(hash)) return "video";
  if (/#sh1tp0st3r-gif\b/i.test(hash)) return "gif";
  if (/#sh1tp0st3r-image\b/i.test(hash)) return "image";
  const name = `${filename} ${hash}`.toLowerCase();
  if (/\.(mp3|m4a|aac|wav|ogg)(\?|#|$)/i.test(name)) return "audio";
  if (/\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(name)) return "video";
  if (/\.gif(\?|#|$)/i.test(name)) return "gif";
  if (/\.(png|jpe?g|webp)(\?|#|$)/i.test(name)) return "image";
  return "unknown";
}

export function formatDriveShareUrl(fileId, kind) {
  const hashes = {
    audio: "#sh1tp0st3r-audio",
    video: "#sh1tp0st3r-video",
    gif: "#sh1tp0st3r-gif",
    image: "#sh1tp0st3r-image",
  };
  return `https://drive.google.com/file/d/${fileId}/view?usp=sharing${hashes[kind] || ""}`;
}

export function drivePreviewUrl(fileId) {
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

function isAllowedDriveHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (DRIVE_HOSTS.has(host)) return true;
  return host.endsWith(".google.com") || host.endsWith(".googleusercontent.com");
}

function filenameFromDisposition(header) {
  const value = String(header || "");
  const utf = value.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf) {
    try {
      return decodeURIComponent(utf[1]);
    } catch {
      return utf[1];
    }
  }
  const plain = value.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1] : "";
}

async function fetchDrive(url, { range, method = "GET" } = {}) {
  let current = url;
  for (let hop = 0; hop < 8; hop += 1) {
    const parsed = new URL(current);
    if (!isAllowedDriveHost(parsed.hostname)) {
      const error = new Error("Drive redirect left Google hosts");
      error.status = 502;
      throw error;
    }
    const headers = { "User-Agent": UA, Accept: "*/*" };
    if (range) headers.Range = range;
    const response = await fetch(current, { method, headers, redirect: "manual" });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) break;
      current = new URL(location, current).href;
      continue;
    }
    return { response, finalUrl: current };
  }
  const error = new Error("Too many Drive redirects");
  error.status = 502;
  throw error;
}

function downloadUrl(fileId, confirm) {
  const url = new URL("https://drive.usercontent.google.com/download");
  url.searchParams.set("id", fileId);
  url.searchParams.set("export", "download");
  if (confirm) url.searchParams.set("confirm", confirm);
  return url.href;
}

async function openDriveFile(fileId, { range, method = "GET" } = {}) {
  let { response } = await fetchDrive(downloadUrl(fileId), { range, method });
  const type = response.headers.get("content-type") || "";
  if (/text\/html/i.test(type)) {
    const html = await response.text();
    const confirm =
      html.match(/confirm=([0-9A-Za-z_-]+)/)?.[1] ||
      html.match(/name="confirm"\s+value="([^"]+)"/)?.[1] ||
      "t";
    ({ response } = await fetchDrive(downloadUrl(fileId, confirm), { range, method }));
  }
  return response;
}

export async function inspectDriveFile(fileId, sourceUrl = "") {
  if (!isDriveFileId(fileId)) {
    const error = new Error("Invalid Google Drive file id");
    error.status = 400;
    throw error;
  }
  const response = await openDriveFile(fileId, { range: "bytes=0-0" });
  const mime = response.headers.get("content-type") || "";
  if (/text\/html/i.test(mime) || response.status === 404 || response.status === 403) {
    return {
      ok: false,
      id: fileId,
      public: false,
      error: "File is not publicly streamable. Set sharing to Anyone with the link can view.",
      previewUrl: drivePreviewUrl(fileId),
      shareUrl: formatDriveShareUrl(fileId),
    };
  }
  const filename = filenameFromDisposition(response.headers.get("content-disposition")) || fileId;
  const kind = driveKindFromHint(sourceUrl, mime, filename);
  const sizeHeader = response.headers.get("content-range") || "";
  const total = sizeHeader.split("/")[1] || response.headers.get("content-length") || "";
  return {
    ok: true,
    id: fileId,
    public: true,
    mime,
    filename,
    kind,
    size: total ? Number(total) : null,
    streamUrl: `/api/drive-media?id=${encodeURIComponent(fileId)}`,
    previewUrl: drivePreviewUrl(fileId),
    shareUrl: formatDriveShareUrl(fileId, kind === "unknown" ? "" : kind),
    acceptRanges: response.headers.get("accept-ranges") || "bytes",
  };
}

export async function streamDriveMedia(req, res, fileId) {
  if (!isDriveFileId(fileId)) {
    res.status(400).json({ ok: false, error: "Invalid Google Drive file id" });
    return;
  }
  const range = req.headers.range || "";
  const method = req.method === "HEAD" ? "HEAD" : "GET";
  const response = await openDriveFile(fileId, { range, method });
  const mime = response.headers.get("content-type") || "application/octet-stream";
  if (/text\/html/i.test(mime)) {
    res.status(403).json({
      ok: false,
      error: "Google Drive did not return a public media stream",
      previewUrl: drivePreviewUrl(fileId),
    });
    return;
  }

  res.status(response.status);
  res.setHeader("Content-Type", mime);
  res.setHeader("Accept-Ranges", response.headers.get("accept-ranges") || "bytes");
  res.setHeader("Cache-Control", "private, max-age=60");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const disposition = response.headers.get("content-disposition");
  if (disposition) {
    res.setHeader("Content-Disposition", disposition.replace(/^attachment/i, "inline"));
  }
  for (const header of ["content-length", "content-range", "etag", "last-modified"]) {
    const value = response.headers.get(header);
    if (value) res.setHeader(header, value);
  }

  if (method === "HEAD" || !response.body) {
    res.end();
    return;
  }
  Readable.fromWeb(response.body).pipe(res);
}
