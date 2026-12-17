// Notes: a tiny web app used by gwstack's own evals. Notes live in memory.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

export const notes = [];
let nextId = 1;
// Keep original results after deletion so a retry cannot recreate the note.
const notesByKey = new Map();

const page = readFileSync(new URL("./notes.html", import.meta.url));
// Match the standalone editor. Braille Pattern Blank is a symbol, so exclude it explicitly.
const hasTitleContent = value => /[^\s\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u.test(value);

function json(res, code, value, headers) {
  res.writeHead(code, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(value));
}

async function addNote(req, res) {
  let title;
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) body += chunk;
    title = String(JSON.parse(body || "{}")?.title ?? "").trim();
  } catch {
    if (!res.destroyed) json(res, 400, { error: "Invalid note body." });
    return;
  }
  if (!hasTitleContent(title)) return json(res, 400, { error: "Enter a title." });

  // Read the key and commit the insert without yielding to another request.
  const key = req.headers["idempotency-key"];
  const previous = key && notesByKey.get(key);
  if (previous) {
    if (title !== previous.title) {
      return json(res, 409, { error: "This key already belongs to a different title." });
    }
    if (!notes.includes(previous)) {
      return json(res, 410, { error: "The original note was deleted." });
    }
    return json(res, 201, previous);
  }

  const note = { id: nextId++, title };
  notes.push(note);
  if (key) notesByKey.set(key, note);
  return json(res, 201, note);
}

export const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(page);
  }
  if (req.method === "GET" && url.pathname === "/api/notes") {
    const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const matches = query ? notes.filter(note => note.title.toLowerCase().includes(query)) : notes;
    return json(res, 200, matches, { "X-Total-Count": notes.length });
  }
  if (req.method === "POST" && url.pathname === "/api/notes") {
    return addNote(req, res);
  }
  const match = url.pathname.match(/^\/api\/notes\/(\d+)$/);
  if (req.method === "DELETE" && match) {
    const id = Number(match[1]);
    const index = notes.findIndex(note => note.id === id);
    if (index >= 0) notes.splice(index, 1);
    return json(res, 200, { ok: true });
  }
  json(res, 404, { error: "not found" });
});

if (import.meta.url === pathToFileURL(process.argv[1]).href) server.listen(Number(process.argv[2] || 3000), "127.0.0.1");
