# Notes search v1

**Approved 2026-12-15** · [Prototype source](index.html)

The sample uses four synthetic titles. Reload to reset. Changes stay in memory. Press / to focus search and Escape to clear it. The owner chose live, case-insensitive title search with the filter retained after creation and deletion. A 180 ms delay, yellow match highlights, confirmation before deletion and the hidden-note notice are part of v1.

| Acceptance | Try it | Expected result |
|---|---|---|
| AC01 | Type mIlK, then sam | Two highlighted matches, then just Call Sam |
| AC02 | Type zebra and choose Show all notes. Also open [empty](index.html?state=empty) | No matches offers recovery. An empty notebook offers creation |
| AC03 | Search milk. Try a blank title, then add Milk powder and Book tickets | Only Milk powder joins the results. Show all reveals both additions |
| AC04 | Search milk. Cancel a deletion and then delete Buy milk | Only the selected row goes away. Clearing the field still shows Call Sam |
| AC05 | Try [search failure](index.html?fail=search), [slow search](index.html?fail=slow), [add failure](index.html?fail=add) or [delete failure](index.html?fail=delete) and perform that action | Errors keep the input. Retry succeeds once. A newer search replaces a slower one |
| AC06 | Open [long titles](index.html?state=worst), use Tab, Enter and Escape | Titles wrap, focus is visible, actions stay reachable |

Run `node interactions.cjs` here with Playwright and Chromium installed. It drives the controls and writes [phone](proof/search-390.png) and [desktop](proof/search-1440.png) screenshots. The engine’s [UI report](ui-check.jsonl) covers 11 states at both widths. There is one user role. No permissions or production connections are simulated.

These checks cover the interactive mock. The finished app requires a separate acceptance run.
