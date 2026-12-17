const assert = require("node:assert/strict");
const { test } = require("node:test");
const { openNotes, checkFocus } = require("../support/loopback.cjs");

const tea = "Milk tea";
const variants = [
  { width: 390, removed: false },
  { width: 390, removed: true },
  { width: 1440, removed: false },
  { width: 1440, removed: true }
];

for (const { width, removed } of variants) {
  test(`lost save reply with original ${removed ? "removed" : "present"} at ${width}px`,
    { timeout: 20000 }, async t => {
      const { api, origin, page, add, remove, checkNotes, button, visible, search, title, rows } =
        await openNotes(t, width);
      const matching = await add("Buy milk");
      const hidden = await add("Draft report");
      const replaced = await add("Book tickets");
      await page.goto(origin);
      await search.fill(" MiLK ");
      await visible("1 of 3 notes");

      const committed = Promise.withResolvers();
      const release = Promise.withResolvers();
      const attempts = [];
      await page.route(api, async route => {
        const request = route.request();
        if (request.method() !== "POST") return route.fallback();
        attempts.push({
          key: request.headers()["idempotency-key"],
          title: request.postDataJSON().title
        });
        if (attempts.length > 1) return route.continue();
        const response = await route.fetch();
        committed.resolve({ status: response.status(), note: await response.json() });
        await release.promise;
        await route.abort("connectionreset");
      });

      let original, independent;
      try {
        await button("New note").press("Enter");
        await title.fill(" Milk tea ");
        await title.press("Enter");
        const saved = await committed.promise;
        assert.equal(saved.status, 201);
        original = saved.note;
        assert.equal(original.title, tea);
        await visible("Saving…");
        await page.keyboard.press("Enter");
        await page.keyboard.press("Escape");
        await visible("Saving…");
        assert.equal(await title.inputValue(), " Milk tea ");

        [independent] = await Promise.all([add(tea), remove(replaced.id)]);
        assert.notEqual(independent.id, original.id);
        await checkNotes([matching, original, independent], { query: " milk ", total: 4 });
        if (removed) {
          await remove(original.id);
          await checkNotes([matching, independent], { query: " milk ", total: 3 });
        }
      } finally {
        release.resolve();
      }

      await visible("Couldn’t confirm this save. Retry to check the same request.");
      await checkFocus(button("Retry"));
      assert.equal(await title.inputValue(), " Milk tea ");
      assert.equal(await search.inputValue(), " MiLK ");
      assert.equal(attempts.length, 1);
      const retry = page.waitForResponse(response => response.url() === api &&
        response.request().method() === "POST");
      await button("Retry").press("Enter");
      const reply = await retry;
      assert.equal(reply.status(), removed ? 410 : 201);
      assert.equal(attempts[0].title, tea);
      assert.ok(attempts[0].key);
      assert.deepEqual(attempts[1], attempts[0]);

      let teaNotes;
      if (removed) {
        await visible("The original note was deleted. Your title is still here.");
        await visible("2 of 3 notes");
        assert.equal(await title.inputValue(), " Milk tea ");
        await checkNotes([matching, hidden, independent]);
        await checkFocus(button("Save as new note"));
        const save = page.waitForResponse(response => response.url() === api &&
          response.request().method() === "POST");
        await button("Save as new note").press("Enter");
        const newReply = await save;
        assert.equal(newReply.status(), 201);
        const replacement = await newReply.json();
        assert.equal(replacement.title, tea);
        assert.notEqual(replacement.id, original.id);
        assert.notEqual(replacement.id, independent.id);
        assert.ok(attempts[2].key);
        assert.notEqual(attempts[2].key, attempts[0].key);
        teaNotes = [independent, replacement];
      } else {
        assert.deepEqual(await reply.json(), original);
        teaNotes = [original, independent];
      }
      assert.equal(attempts.length, removed ? 3 : 2);
      await visible("Note added.");
      await visible("3 of 4 notes");
      await checkFocus(search, true);
      assert.equal(await search.inputValue(), " MiLK ");
      await checkNotes([matching, ...teaNotes], { query: " MiLK ", total: 4 });
      await page.reload();
      await visible("4 notes");
      await checkNotes([matching, hidden, ...teaNotes]);
      assert.deepEqual(await rows(), [matching.title, hidden.title, tea, tea]);
    });

  test(`read recovery and delete retry with target ${removed ? "removed" : "present"} at ${width}px`,
    { timeout: 20000 }, async t => {
      const { api, origin, page, add, remove, checkNotes, button, visible, search, rows } =
        await openNotes(t, width);
      const first = await add(tea);
      const hidden = await add("Draft report");
      const selected = await add(tea);
      await page.goto(origin);
      await visible("3 notes");
      await page.route(api + "?q=milk", route => route.fulfill({ status: 503 }), { times: 1 });
      await search.fill(" milk ");
      await visible("Couldn’t load notes");
      assert.equal(await search.inputValue(), " milk ");
      await button("Retry").press("Enter");
      await visible("2 of 3 notes");
      await checkFocus(search, true);

      const deletes = [];
      await page.route(url => url.href.startsWith(api + "/"), async route => {
        const request = route.request();
        if (request.method() !== "DELETE") return route.fallback();
        deletes.push(request.url());
        if (deletes.length > 1) return route.continue();
        return route.fulfill({ status: 503 });
      });
      await button("Delete " + tea).last().press("Enter");
      await visible("“Milk tea” will be permanently deleted.");
      await checkFocus(button("Cancel"));
      await button("Delete note").press("Enter");
      await visible("Couldn’t confirm this deletion. Retry to check the same note.");
      await checkFocus(button("Retry"));
      await checkNotes([first, hidden, selected]);

      // Another caller can remove the confirmed note before the same ID is retried.
      if (removed) await remove(selected.id);
      await button("Retry").press("Enter");
      await visible("1 of 2 notes");
      assert.deepEqual(deletes, [api + "/" + selected.id, api + "/" + selected.id]);
      assert.equal(await search.inputValue(), " milk ");
      await checkFocus(search, true);
      await checkNotes([first], { query: "milk", total: 2 });
      await page.reload();
      await visible("2 notes");
      await checkNotes([first, hidden]);
      assert.deepEqual(await rows(), [tea, hidden.title]);
    });
}
