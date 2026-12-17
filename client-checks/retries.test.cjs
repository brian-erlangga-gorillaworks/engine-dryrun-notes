const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

const origin = "http://127.0.0.1:9123";
const pagePath = path.join(__dirname, "../notes.html");

const [control, caseId, ...extra] = process.argv.slice(2);
if (control && (!["--current", "--broken"].includes(control) || caseId !== "AC05" || extra.length)) {
  throw new Error("Select --current AC05 or --broken AC05");
}
let verified = false;
if (control) {
  process.on("exit", code => {
    if (code === 0) process.exitCode = verified ? (control === "--broken" ? 42 : 0) : 1;
  });
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function fixture(t, width, respond) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/") return route.fulfill({ path: pagePath });
    return respond(route, request, url);
  });
  await page.goto(origin);
  return {
    page,
    errors,
    button: name => page.getByRole("button", { name, exact: true }),
    visible: text => page.getByText(text, { exact: true }).waitFor(),
    search: page.getByLabel("Search titles", { exact: true }),
    title: page.getByLabel("Title", { exact: true })
  };
}

function list(route, notes, q) {
  return route.fulfill({
    json: notes.filter(note => note.title.toLowerCase().includes(q)),
    headers: { "X-Total-Count": String(notes.length) }
  });
}

function focused(control) {
  return control.evaluate(node => document.activeElement === node);
}

async function assertLayout(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function rejectedDraft(t, width, status) {
  const notes = [{ id: 14, title: "Milk tea" }, { id: 97, title: "Calls" }];
  const additions = [];
  const deletions = [];
  const previouslyRemoved = status === 410;
  const editor = await fixture(t, width, (route, req, url) => {
    if (url.pathname === "/api/notes" && req.method() === "GET") {
      return list(route, notes, url.searchParams.get("q") || "");
    }
    if (url.pathname === "/api/notes" && req.method() === "POST") {
      const { title } = req.postDataJSON();
      additions.push({ key: req.headers()["idempotency-key"], title });
      if (additions.length === 1) return route.abort("connectionreset");
      if (additions.length === 2) return route.fulfill({ status, json: { error: "Save rejected" } });
      const created = { id: 35, title };
      notes.push(created);
      return route.fulfill({ status: 201, json: created });
    }
    if (req.method() === "DELETE") {
      deletions.push(url.pathname);
      if (url.pathname !== "/api/notes/35") return route.abort();
      if (deletions.length === 1) {
        if (previouslyRemoved) notes.pop();
        return route.fulfill({ status: 503, json: { error: "Deletion unconfirmed" } });
      }
      if (previouslyRemoved) return route.fulfill({ status: 404, json: { error: "Already gone" } });
      notes.pop();
      return route.fulfill({ json: { ok: true } });
    }
    return route.abort();
  });

  const { button, search, title, visible } = editor;
  const warning = status === 410
    ? "The original note was deleted. Your title is still here."
    : "This save conflicts with a previous request. Your title is still here.";
  await visible("2 notes");
  await search.fill(" milk ");
  await visible("1 of 2 notes");
  await button("New note").click();
  await title.fill(" Milk tea ");
  // Count edits so restoring the original value cannot masquerade as an untouched draft.
  const edits = await title.evaluateHandle(input => {
    const draft = { edits: 0 };
    input.addEventListener("input", () => { draft.edits++; });
    return draft;
  });
  await button("Add note").click();
  await button("Retry").waitFor();
  assert.ok(await focused(button("Retry")));
  assert.equal(await title.inputValue(), " Milk tea ");
  await button("Retry").press("Enter");
  await visible(warning);
  assert.equal(await title.inputValue(), " Milk tea ");
  assert.equal(additions.length, 2);
  assert.deepEqual(additions[0], additions[1]);
  assert.ok(additions[0].key);
  assert.deepEqual(notes.map(note => note.id), [14, 97]);
  return { ...editor, additions, deletions, edits, notes, previouslyRemoved, warning };
}

async function rejectBlankRecoveryTitle({ page, button, visible, search, title, additions }) {
  await title.fill(" \u2800\u200d ");
  await button("Save as new note").press("Enter");
  await visible("Enter a title.");
  assert.ok(await focused(title));
  assert.equal(await search.inputValue(), " milk ");
  assert.equal(additions.length, 2);
  await assertLayout(page);
}

for (const width of [390, 1440]) {
  if (!control) test(`an old search cannot undo an overlapping save at ${width}px`, { timeout: 20000 }, async t => {
    const longTitle = "İ milk " + "unbroken".repeat(28);
    const notes = [{ id: 25, title: longTitle }, { id: 44, title: "Calls" }];
    const started = deferred();
    const release = deferred();
    const oldResponse = deferred();
    const postStarted = deferred();
    const allowPost = deferred();
    const posts = [];
    let delayed = false;
    const { page, errors, button, visible, search, title } = await fixture(t, width, async (route, req, url) => {
      if (url.pathname !== "/api/notes") return route.abort();
      if (req.method() === "POST") {
        const payload = req.postDataJSON();
        posts.push({ title: payload.title, key: req.headers()["idempotency-key"] });
        if (posts.length === 1) {
          postStarted.resolve();
          await allowPost.promise;
        }
        const note = { id: 100 + posts.length, title: payload.title };
        notes.push(note);
        return route.fulfill({ status: 201, json: note });
      }
      const q = url.searchParams.get("q") || "";
      if (q === "milk" && !delayed) {
        delayed = true;
        const snapshot = [...notes];
        started.resolve();
        await release.promise;
        try {
          await list(route, snapshot, q);
        } finally {
          oldResponse.resolve();
        }
        return;
      }
      return list(route, notes, q);
    });

    await visible("2 notes");
    const remove = button("Delete " + longTitle);
    const box = await remove.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= width);
    await assertLayout(page);
    await page.keyboard.press("/");
    assert.ok(await focused(search));
    assert.match(await search.evaluate(node => {
      const style = getComputedStyle(node.parentElement);
      return style.outlineStyle + " " + style.outlineWidth;
    }), /^solid [1-9]/);
    await search.fill(" MiLK ");
    try {
      await started.promise;
      await visible("Searching…");
      await page.keyboard.press("Shift+Tab");
      assert.ok(await focused(button("New note")));
      await page.keyboard.press("Enter");
      assert.ok(await focused(title));
      await title.press("Enter");
      await visible("Enter a title.");
      await title.fill(" Milk tea ");
      await title.press("Enter");
      await postStarted.promise;
      await visible("Saving…");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Escape");
      assert.ok(await page.getByRole("dialog").isVisible());
      assert.equal(await title.inputValue(), " Milk tea ");
    } finally {
      allowPost.resolve();
    }

    await visible("2 of 3 notes");
    assert.ok(await focused(search));
    assert.equal(await search.inputValue(), " MiLK ");
    assert.equal(posts.length, 1);
    assert.equal(posts[0].title, "Milk tea");
    assert.ok(posts[0].key);
    release.resolve();
    await oldResponse.promise;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await page.locator("mark").allTextContents(), ["milk", "Milk"]);

    await button("New note").click();
    await title.fill("Book tickets");
    await button("Add note").click();
    await visible("2 of 4 notes");
    await visible("Note added outside this search.");
    assert.equal(await button("Delete Book tickets").count(), 0);
    assert.ok(posts[1].key);
    assert.notEqual(posts[1].key, posts[0].key);
    await button("Show all").click();
    await visible("4 notes");
    await button("Delete Book tickets").waitFor();
    await search.fill("milk.*");
    await visible("No matches");
    await search.press("Escape");
    await visible("4 notes");
    await search.fill("   ");
    await visible("4 notes");
    await button("Clear search").click();
    assert.equal(await search.inputValue(), "");
    await visible("4 notes");
    notes.length = 0;
    await page.reload();
    await visible("No notes yet");
    await button("Create a note").press("Enter");
    assert.ok(await focused(title));
    await page.keyboard.press("Escape");
    assert.ok(await focused(button("Create a note")));
    await assertLayout(page);
    assert.deepEqual(errors, []);
  });

  const saveStatus = width === 390 ? 410 : 409;
  if (control && saveStatus !== 409) continue;

  test(`save recovery after ${saveStatus} and delete retry preserve identity at ${width}px`,
    { timeout: 20000 }, async t => {
      const draft = await rejectedDraft(t, width, saveStatus);
      const { page, errors, button, visible, search, title, additions, deletions, edits, notes, previouslyRemoved, warning } = draft;
      const assertUnedited = async () => {
        assert.equal(await edits.evaluate(draft => draft.edits), 0, "Recovery must start with the unchanged draft");
      };
      if (control === "--broken") {
        // The lost scenario validated a replacement before measuring layout and restoring the draft.
        await rejectBlankRecoveryTitle(draft);
        await title.fill(" Milk tea ");
        assert.equal(await title.inputValue(), " Milk tea ");
        await assert.rejects(assertUnedited, { code: "ERR_ASSERTION", message: /Recovery must start with the unchanged draft/ });
        verified = true;
        return;
      }

      await assertUnedited();
      await visible(warning);
      const saveAsNew = button("Save as new note");
      assert.ok(await focused(saveAsNew));
      const box = await page.getByRole("dialog").boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width);
      await assertLayout(page);
      await saveAsNew.press("Enter");
      await visible("2 of 3 notes");
      await assertUnedited();
      assert.equal(additions.length, 3);
      assert.equal(additions[2].title, "Milk tea");
      assert.notEqual(additions[2].key, additions[0].key);
      assert.ok(additions[2].key);
      assert.ok(await focused(search));
      assert.equal(await search.inputValue(), " milk ");

      const remove = button("Delete Milk tea").last();
      await remove.press("Enter");
      assert.ok(await focused(button("Cancel")));
      await page.keyboard.press("Escape");
      assert.ok(await focused(remove));
      await remove.press("Enter");
      await button("Delete note").click();
      await button("Retry").waitFor();
      assert.ok(await focused(button("Retry")));
      await button("Retry").press("Enter");
      await visible("1 of 2 notes");
      await visible(previouslyRemoved ? "This note is already gone." : "Note deleted.");
      assert.ok(await focused(search));
      assert.equal(await search.inputValue(), " milk ");
      assert.deepEqual(deletions, ["/api/notes/35", "/api/notes/35"]);
      assert.deepEqual(notes.map(note => note.id), [14, 97]);
      await page.reload();
      await visible("2 notes");
      assert.equal(await button("Delete Milk tea").count(), 1);
      assert.equal(await button("Delete Calls").count(), 1);
      await assertLayout(page);
      assert.deepEqual(errors, []);
      verified = true;
    });

  if (!control) test(`blank replacement after ${saveStatus} is rejected before saving at ${width}px`,
    { timeout: 20000 }, async t => {
      const draft = await rejectedDraft(t, width, saveStatus);
      const { additions, button, errors, search, title, visible } = draft;
      await rejectBlankRecoveryTitle(draft);
      await title.fill(" Milk tea ");
      await button("Save as new note").press("Enter");
      await visible("2 of 3 notes");
      assert.equal(additions.length, 3);
      assert.equal(additions[2].title, "Milk tea");
      assert.notEqual(additions[2].key, additions[0].key);
      assert.ok(additions[2].key);
      assert.equal(await search.inputValue(), " milk ");
      assert.deepEqual(errors, []);
    });
}
