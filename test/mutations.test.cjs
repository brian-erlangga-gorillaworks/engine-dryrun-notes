const assert = require("node:assert/strict");
const { test } = require("node:test");
const { openNotes, checkFocus } = require("../support/loopback.cjs");

for (const width of [390, 1440]) {
  test(`real filtered edits preserve the confirmed note ID at ${width}px`, { timeout: 20000 }, async t => {
    const { origin, page, add, checkNotes, button, visible, search, title, rows } =
      await openNotes(t, width);
    const first = await add("Buy milk");
    const hidden = await add("Draft report");
    const duplicate = await add("Buy milk");
    await page.goto(origin);
    await search.fill(" MiLK ");
    await visible("2 of 3 notes");

    await page.keyboard.press("Shift+Tab");
    await checkFocus(button("New note"));
    await page.keyboard.press("Enter");
    await checkFocus(title);
    await title.fill(" ");
    await title.press("Enter");
    await visible("Enter a title.");
    assert.equal(await title.getAttribute("aria-invalid"), "true");
    await checkNotes([first, hidden, duplicate]);

    await title.fill(" Milk powder ");
    await title.press("Enter");
    await visible("3 of 4 notes");
    await visible("Note added.");
    assert.deepEqual(await rows(), [first.title, duplicate.title, "Milk powder"]);
    assert.equal(await search.inputValue(), " MiLK ");
    await checkFocus(search, true);

    await button("New note").press("Enter");
    await title.fill("Book tickets");
    await title.press("Enter");
    await visible("3 of 5 notes");
    await visible("Note added outside this search.");
    assert.deepEqual(await rows(), [first.title, duplicate.title, "Milk powder"]);
    await button("Show all").press("Enter");
    await visible("5 notes");
    assert.equal(await search.inputValue(), "");
    assert.deepEqual(await rows(), [first.title, hidden.title, duplicate.title, "Milk powder", "Book tickets"]);

    const response = await page.request.get(origin + "/api/notes");
    assert.equal(response.status(), 200);
    const created = (await response.json()).slice(3);
    assert.deepEqual(created.map(note => note.title), ["Milk powder", "Book tickets"]);
    assert.equal(new Set([first, hidden, duplicate, ...created].map(note => note.id)).size, 5);

    await search.fill("Buy milk");
    await visible("2 of 5 notes");
    const selected = button("Delete Buy milk").last();
    await selected.press("Enter");
    await visible("“Buy milk” will be permanently deleted.");
    await checkFocus(button("Cancel"));
    await page.keyboard.press("Escape");
    await checkFocus(selected);
    await checkNotes([first, hidden, duplicate, ...created]);

    await selected.press("Enter");
    await page.keyboard.press("Tab");
    await checkFocus(button("Delete note"));
    await page.keyboard.press("Enter");
    await visible("1 of 4 notes");
    await visible("Note deleted.");
    await checkFocus(search, true);
    assert.equal(await search.inputValue(), "Buy milk");
    await checkNotes([first], { query: "buy milk", total: 4 });
    await checkNotes([first, hidden, ...created]);

    await button("Delete Buy milk").press("Enter");
    await button("Delete note").press("Enter");
    await visible("No matches");
    await visible("0 of 3 notes");
    assert.equal(await search.inputValue(), "Buy milk");
    await page.reload();
    await visible("3 notes");
    await checkNotes([hidden, ...created]);
    assert.deepEqual(await rows(), [hidden, ...created].map(note => note.title));
  });
}
