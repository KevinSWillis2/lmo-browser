import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOUNDS_ROOT = path.join(__dirname, "..", "public", "sounds");

export function listSoundGroup(rawDir = "/sounds/bob") {
  const cleaned = String(rawDir || "")
    .replace(/^\/sounds\/?/, "")
    .replace(/[^a-z0-9/_-]/gi, "");
  if (!cleaned || cleaned.includes("..")) {
    const error = new Error("Invalid sound folder");
    error.status = 400;
    throw error;
  }
  const abs = path.join(SOUNDS_ROOT, cleaned);
  if (!abs.startsWith(SOUNDS_ROOT)) {
    const error = new Error("Invalid sound folder");
    error.status = 400;
    throw error;
  }
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) {
    return { ok: true, dir: `/sounds/${cleaned}`, clips: [] };
  }
  const clips = fs
    .readdirSync(abs)
    .filter((name) => name.toLowerCase().endsWith(".mp3"))
    .sort()
    .map((name) => `/sounds/${cleaned}/${name}`);
  return { ok: true, dir: `/sounds/${cleaned}`, clips };
}
