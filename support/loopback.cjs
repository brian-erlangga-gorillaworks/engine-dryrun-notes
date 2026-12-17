const assert = require("node:assert/strict");
const { once } = require("node:events");
const { chromium } = require("playwright");

async function openNotes(t, width, serverModule = "../server.mjs") {
  const { server, notes } = await import(serverModule);
  notes.length = 0;
  let browser;
  t.after(async () => {
    try {
      await browser?.close();
    } finally {
      await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const api = origin + "/api/notes";

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(4000);
  await page.context().route("**/*", route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));

  async function add(title) {
    const response = await page.request.post(api, { data: { title } });
    assert.equal(response.status(), 201);
    return response.json();
  }

  async function remove(id) {
    const response = await page.request.delete(api + "/" + id);
    assert.equal(response.status(), 200);
    assert.deepEqual(await response.json(), { ok: true });
  }

  async function checkNotes(expected, { query, total = expected.length } = {}) {
    const response = await page.request.get(api, { params: query === undefined ? {} : { q: query } });
    assert.equal(response.status(), 200);
    assert.equal(response.headers()["x-total-count"], String(total));
    assert.deepEqual(await response.json(), expected);
  }

  return {
    api, origin, page, add, remove, checkNotes,
    button: name => page.getByRole("button", { name, exact: true }),
    visible: text => page.getByText(text, { exact: true }).waitFor(),
    search: page.getByLabel("Search titles", { exact: true }),
    title: page.getByLabel("Title", { exact: true }),
    rows: () => page.locator("li span").allTextContents()
  };
}

async function checkFocus(control, outlineOnParent = false) {
  assert.ok(await control.evaluate(node => node === document.activeElement), "Expected keyboard focus");
  assert.ok(await control.evaluate((node, onParent) => {
    const style = getComputedStyle(onParent ? node.parentElement : node);
    return style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
  }, outlineOnParent), "Expected a visible focus outline");
}

module.exports = { openNotes, checkFocus };
