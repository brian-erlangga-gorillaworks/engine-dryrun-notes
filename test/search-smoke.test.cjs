const assert = require("node:assert/strict");
const { test } = require("node:test");
const { openNotes, checkFocus } = require("../support/loopback.cjs");

for (const width of [390, 1440]) {
  test(`real search keeps the latest result and fits at ${width}px`, { timeout: 20000 }, async t => {
    const { api, origin, page, add, remove, checkNotes, button, visible, search, title, rows } =
      await openNotes(t, width);
    const first = await add("Buy [Milk]+");
    const other = await add("Draft report");
    const last = await add("Try [MILK]+ " + "unbroken".repeat(32));
    const all = [first, other, last];
    const response = await page.goto(origin);
    assert.equal(response.status(), 200);
    await visible("3 notes");
    assert.deepEqual(await rows(), all.map(note => note.title));

    const longDelete = await button("Delete " + last.title).boundingBox();
    assert.ok(longDelete && longDelete.x >= 0 && longDelete.x + longDelete.width <= width);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.keyboard.press("/");
    await checkFocus(search, true);

    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    const late = Promise.withResolvers();
    await page.route(url => url.href === api + "?q=draft", async route => {
      const snapshot = await route.fetch();
      started.resolve();
      await release.promise;
      try {
        await route.fulfill({ response: snapshot });
      } finally {
        late.resolve();
      }
    }, { times: 1 });

    try {
      await search.fill("draft");
      await started.promise;
      await visible("Searching…");
      await search.fill("  [mIlK]+  ");
      await visible("2 of 3 notes");
      assert.deepEqual(await rows(), [first.title, last.title]);
      assert.deepEqual(await page.locator("mark").allTextContents(), ["[Milk]+", "[MILK]+"]);
    } finally {
      release.resolve();
    }
    await late.promise;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await rows(), [first.title, last.title]);
    await visible("2 of 3 notes");
    assert.equal(await search.inputValue(), "  [mIlK]+  ");
    await checkNotes([first, last], { query: "  [mIlK]+  ", total: 3 });

    await search.fill("zebra");
    await visible("No matches");
    await search.press("Escape");
    await visible("3 notes");
    assert.equal(await search.inputValue(), "");
    await checkFocus(search, true);
    await search.fill("   ");
    await visible("3 notes");
    assert.deepEqual(await rows(), all.map(note => note.title));
    await button("Clear search").press("Enter");
    assert.equal(await search.inputValue(), "");

    await Promise.all(all.map(note => remove(note.id)));
    await page.reload();
    await visible("No notes yet");
    await button("Create a note").press("Enter");
    await checkFocus(title);
    await page.keyboard.press("Escape");
    await checkFocus(button("Create a note"));
  });
}
