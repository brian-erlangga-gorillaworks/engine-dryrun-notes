# Notes search

Find a note by title, add a note while filtering, and delete the exact match you selected. This branch is the starting point for the build. The prototype runs entirely in the browser with four sample notes.

[Product requirements and six acceptance criteria](docs/prd/notes-search.md) | [API decision](docs/adr/0001-notes-search.md) | [Build plan](.engine/plan.md)

## Try the prototype

Download the [standalone HTML file](.engine/mocks/notes-search/v1/index.html) using **Download raw file** on GitHub and open it in your browser. Press `/` and type `milk`. Two titles match. Add `Book tickets` to see how a hidden addition works, then press Escape in the search field to show every note. Reload the page to reset the sample.

[Mockup walkthrough](.engine/mocks/notes-search/v1/README.md) | [Design notes](.engine/mocks/notes-search/v1/DESIGN.md) | [All mobile and desktop screens](.engine/mocks/notes-search/v1/proof)

![Desktop search results for milk](.engine/mocks/notes-search/v1/proof/search-1440.png)

## Verify the prototype

From the repository root with Node.js 22, run the following commands.

```sh
npm ci --ignore-scripts
npx --no-install playwright install chromium
node .engine/mocks/notes-search/v1/interactions.cjs
```

The interaction checks exercise search, keyboard controls, creation, deletion, retries and late responses at 390 and 1440 pixels. They refresh the two search screenshots. The [layout report](.engine/mocks/notes-search/v1/ui-check.jsonl) lists 11 states at each width.
