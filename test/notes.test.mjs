import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { request } from "node:http";
import { server, notes } from "../server.mjs";

let api;

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  api = `http://127.0.0.1:${server.address().port}/api/notes`;
});

beforeEach(() => {
  notes.length = 0;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
});

const add = (title, key) => fetch(api, {
  method: "POST",
  headers: key === undefined ? {} : { "Idempotency-Key": key },
  body: JSON.stringify({ title }),
});

async function createNote(title, key) {
  const res = await add(title, key);
  assert.equal(res.status, 201);
  return res.json();
}

async function checkNotes(expected, { query, total = expected.length } = {}) {
  const url = new URL(api);
  if (query !== undefined) url.searchParams.set("q", query);
  const res = await fetch(url);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("X-Total-Count"), String(total));
  assert.deepEqual(await res.json(), expected);
}

async function remove(id) {
  const res = await fetch(`${api}/${id}`, { method: "DELETE" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
}

test("adds a note", async () => {
  const note = await createNote("milk");
  assert.equal(note.title, "milk");
  assert.equal(notes.at(-1).title, "milk");
});

test("searches titles literally in insertion order and returns the collection count", async () => {
  await checkNotes([]);
  const first = await createNote("Buy [Milk]+");
  const middle = await createNote("Draft report");
  const last = await createNote("Try [MILK]+ again");
  const all = [first, middle, last];

  await checkNotes([first, last], { query: "  [mIlK]+  ", total: 3 });
  await checkNotes([], { query: "zebra", total: 3 });
  await checkNotes(all, { query: "" });
  await checkNotes(all, { query: " \t " });
  await checkNotes(all);
});

test("filtered additions and exact deletion preserve nearby IDs and counts", async () => {
  const first = await createNote("Buy milk");
  const hidden = await createNote("Book tickets");
  const matching = await createNote("  Milk powder  ");
  assert.equal(matching.title, "Milk powder");
  await checkNotes([first, matching], { query: "milk", total: 3 });

  await remove(first.id);
  await remove(first.id);
  await checkNotes([matching], { query: "milk", total: 2 });
  await checkNotes([hidden, matching]);

  await remove(matching.id);
  await checkNotes([], { query: "milk", total: 1 });
  await checkNotes([hidden]);
});

test("a failed add leaves notes and its key available for a corrected retry", async () => {
  const key = "corrected-add";
  const existing = await createNote("Keep this");
  for (const title of [" \t ", "", undefined, "\u2800", "\u200b\u2800\u00ad"]) {
    const res = await add(title, key);
    assert.equal(res.status, 400);
    assert.equal(typeof (await res.json()).error, "string");
  }
  await checkNotes([existing]);

  const corrected = await createNote("Corrected title", key);
  assert.deepEqual(await createNote("Corrected title", key), corrected);
  await checkNotes([existing, corrected]);
});

test("a late blank submission cannot disturb a corrected or deleted note", { timeout: 5000 }, async t => {
  const key = "late-blank";
  const started = once(server, "request");
  const slow = request(api, { method: "POST", headers: { "Idempotency-Key": key } });
  t.after(() => slow.destroy());
  const reply = once(slow, "response");
  slow.write('{"title":"\u2800');
  await started;
  const corrected = await createNote("\u2801", key);
  const independent = await createNote("\u2801");
  slow.end('\u200b"}');
  const [response] = await reply;
  response.resume();
  assert.equal(response.statusCode, 400);
  assert.deepEqual(await createNote("\u2801", key), corrected);
  await checkNotes([corrected, independent]);

  await remove(corrected.id);
  assert.equal((await add("\u2800", key)).status, 400);
  assert.equal((await add("\u2801", key)).status, 410);
  await checkNotes([independent]);
});

test("malformed JSON returns an error and the server accepts the next request", async () => {
  const res = await fetch(api, { method: "POST", body: "{" });
  assert.equal(res.status, 400);
  assert.equal(typeof (await res.json()).error, "string");
  await checkNotes([]);
  const note = await createNote("Valid title");
  await checkNotes([note]);
});

test("overlapping retries share one ID and preserve independent same-title adds", { timeout: 5000 }, async t => {
  const key = "overlapping-add";
  const started = once(server, "request");
  const slow = request(api, {
    method: "POST",
    headers: { "Idempotency-Key": key },
  });
  t.after(() => slow.destroy());
  const reply = once(slow, "response");
  slow.write('{"title":"  Milk');

  const overlappingAdds = async () => {
    try {
      await started;
      const unrelated = await createNote("Draft report");
      await checkNotes([], { query: "milk", total: 1 });
      const original = await createNote("Milk tea", key);
      const independent = await createNote("Milk tea", "independent-add");
      const unkeyed = await createNote("Milk tea");
      const anotherUnkeyed = await createNote("Milk tea");
      return { unrelated, original, survivors: [independent, unkeyed, anotherUnkeyed] };
    } finally {
      slow.end(' tea  "}');
    }
  };
  const [[response], { unrelated, original, survivors }] = await Promise.all([reply, overlappingAdds()]);
  assert.equal(response.statusCode, 201);
  const chunks = [];
  for await (const chunk of response) chunks.push(chunk);
  assert.deepEqual(JSON.parse(Buffer.concat(chunks)), original);
  const matches = [original, ...survivors];
  assert.equal(new Set(matches.map(note => note.id)).size, matches.length);
  await checkNotes(matches, { query: "milk", total: 5 });

  const conflict = await add("Different title", key);
  assert.equal(conflict.status, 409);
  assert.equal(typeof (await conflict.json()).error, "string");
  await checkNotes([unrelated, ...matches]);

  await remove(original.id);
  const gone = await add("Milk tea", key);
  assert.equal(gone.status, 410);
  assert.equal(typeof (await gone.json()).error, "string");
  await checkNotes(survivors, { query: "milk", total: 4 });
  await checkNotes([unrelated, ...survivors]);
});

test("the command-line app starts on loopback at the requested port", () => {
  const entry = fileURLToPath(new URL("../server.mjs", import.meta.url));
  const probe = `
    import { pathToFileURL } from "node:url";
    import { once } from "node:events";
    const { server } = await import(pathToFileURL(process.argv[1]));
    if (!server.listening) await once(server, "listening");
    try {
      console.log(JSON.stringify(server.address()));
    } finally {
      server.close();
    }
  `;
  const address = JSON.parse(execFileSync(process.execPath,
    ["--input-type=module", "--eval", probe, entry, "0"],
    { encoding: "utf8", timeout: 10000, windowsHide: true }));
  assert.equal(address.address, "127.0.0.1");
  assert.ok(address.port > 0);
});
