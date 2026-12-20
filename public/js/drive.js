const TOKEN_KEY = "sh1tp0st3r.drive.token";
const AV_EXT = /\.(mp3|m4a|mp4|mov|webm)$/i;
const IMAGE_EXT = /\.(gif|png|jpe?g|webp)$/i;
export const IMAGE_MAX_BYTES = 25 * 1024 * 1024;
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

export function extractDriveFolderId(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^[A-Za-z0-9_-]{10,128}$/.test(text) && !text.includes(".")) return text;
  try {
    const url = new URL(text);
    const folder = url.pathname.match(/\/folders\/([A-Za-z0-9_-]+)/);
    if (folder) return folder[1];
    const id = url.searchParams.get("id");
    if (id && /^[A-Za-z0-9_-]{10,128}$/.test(id)) return id;
  } catch {
    const loose = text.match(/\/folders\/([A-Za-z0-9_-]+)/);
    if (loose) return loose[1];
  }
  return "";
}

export function extractDriveFileId(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  try {
    const url = new URL(text);
    const pathMatch = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    if (pathMatch) return pathMatch[1];
    const id = url.searchParams.get("id");
    if (id) return id;
  } catch {
    const loose = text.match(/\/file\/d\/([A-Za-z0-9_-]+)/) || text.match(/[?&]id=([A-Za-z0-9_-]+)/);
    if (loose) return loose[1];
  }
  return /^[A-Za-z0-9_-]{10,128}$/.test(text) ? text : "";
}

export function mediaKindFromName(name) {
  if (/\.(mp3|m4a)$/i.test(name)) return "audio";
  if (/\.(mp4|mov|webm)$/i.test(name)) return "video";
  if (/\.gif$/i.test(name)) return "gif";
  if (/\.(png|jpe?g|webp)$/i.test(name)) return "image";
  return "";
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

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

export function folderOpenUrl(folderId) {
  return folderId
    ? `https://drive.google.com/drive/folders/${folderId}`
    : "https://drive.google.com/drive/my-drive";
}

export function isAllowedMediaFile(file, mode = "av") {
  if (!file) return false;
  return mode === "image" ? IMAGE_EXT.test(file.name || "") : AV_EXT.test(file.name || "");
}

export function imageExceedsLimit(file) {
  return Boolean(file && file.size > IMAGE_MAX_BYTES);
}

export function loadDriveToken() {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.accessToken || parsed.expiresAt < Date.now() + 15_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDriveToken(accessToken, expiresIn) {
  const payload = {
    accessToken,
    expiresAt: Date.now() + Number(expiresIn || 3500) * 1000,
  };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(payload));
  return payload;
}

export function clearDriveToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector("script[data-gis]");
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Google Identity Services failed to load")));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.gis = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google Identity Services failed to load"));
    document.head.appendChild(script);
  });
}

export async function connectGoogleDrive(clientId) {
  if (!clientId) throw new Error("Add your Google OAuth Client ID first");
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
          return;
        }
        resolve(saveDriveToken(response.access_token, response.expires_in));
      },
    });
    client.requestAccessToken({ prompt: "consent" });
  });
}

function mimeForFile(file) {
  if (file.type) return file.type;
  if (/\.mp3$/i.test(file.name)) return "audio/mpeg";
  if (/\.m4a$/i.test(file.name)) return "audio/mp4";
  if (/\.mp4$/i.test(file.name)) return "video/mp4";
  if (/\.mov$/i.test(file.name)) return "video/quicktime";
  if (/\.webm$/i.test(file.name)) return "video/webm";
  if (/\.gif$/i.test(file.name)) return "image/gif";
  if (/\.png$/i.test(file.name)) return "image/png";
  if (/\.jpe?g$/i.test(file.name)) return "image/jpeg";
  if (/\.webp$/i.test(file.name)) return "image/webp";
  return "application/octet-stream";
}

export function uploadDriveFile({ file, folderId, accessToken, onProgress }) {
  return new Promise((resolve, reject) => {
    const metadata = { name: file.name, mimeType: mimeForFile(file) };
    if (folderId) metadata.parents = [folderId];
    const boundary = `s1p_${Date.now()}`;
    const metaPart =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`;
    const fileHead = `--${boundary}\r\nContent-Type: ${metadata.mimeType}\r\n\r\n`;
    const tail = `\r\n--${boundary}--`;
    const body = new Blob([metaPart, fileHead, file, tail]);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink");
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.setRequestHeader("Content-Type", `multipart/related; boundary=${boundary}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
        return;
      }
      const error = new Error(parseDriveError(xhr.responseText) || `Drive upload failed (${xhr.status})`);
      error.status = xhr.status;
      reject(error);
    };
    xhr.onerror = () => reject(new Error("Drive upload network error"));
    xhr.send(body);
  });
}

export async function makeDriveFilePublic(fileId, accessToken) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ role: "reader", type: "anyone" }),
  });
  if (!response.ok) {
    throw new Error(parseDriveError(await response.text()) || "Could not set Anyone-with-the-link sharing");
  }
  return response.json();
}

function parseDriveError(text) {
  try {
    const data = JSON.parse(text);
    return data.error?.message || data.error_description || "";
  } catch {
    return "";
  }
}
