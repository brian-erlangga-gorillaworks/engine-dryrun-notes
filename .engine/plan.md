# Notes search implementation plan

The API and screen can start together. Integration begins when both are ready. File paths describe the planned implementation and checks provided in the build environment.

## Milestone 0
| Id | Title | Department | Blocked by | State | PR | Touches |
|---|---|---|---|---|---|---|
| P2 | Keep the search visible through edits and retries | web |  | todo | | client-checks/retries.test.cjs, notes.html |
| P1 | Filter by title and mutate the exact note | web |  | todo | | server.mjs, support/loopback.cjs, test/notes.test.mjs |
| P3 | Connect the page and verify every journey | web | P1, P2 | todo | | client-checks/retries.test.cjs, notes.html, server.mjs, support/loopback.cjs, test/notes.test.mjs, test/mutations.test.cjs, test/recovery.test.cjs, test/search-smoke.test.cjs |

### P2 · Build the search screen
Outcome Find and safely edit title matches
Run the supplied, immutable client-checks/notes.cjs without modifying it. Test the screen with sample responses while the API is being built. Check keyboard use, failed requests and late search results.
AC01 · Literal, trimmed, case-insensitive title search. Latest request wins.
AC02 · Clear, Escape, empty state and no results.
AC03 · Matching and hidden adds preserve the current query.
AC04 · Delete only the confirmed ID and preserve other notes.
AC05 · Retry reads and writes without losing input or duplicating notes.
AC06 · Keyboard and visible focus at 390 and 1440 px. No horizontal overflow.
AC05 and AC06 shared agreement for P1 and P2. Keep JSON and unkeyed clients compatible. POST /api/notes accepts Idempotency-Key. One logical add uses one unique key, stable across retries including delayed or lost replies. Same key and trimmed title returns the same 201 and ID even for concurrent requests. A different title on that key returns 409. A removed original returns 410 without resurrection. Independent adds with identical titles remain distinct. GET /api/notes?q=... returns matches plus X-Total-Count for the entire collection in that same snapshot.
P2 uses the agreed interface against the frozen fixture. Never infer success by title. Preserve input and offer recovery on conflict or removal. Add a distinct browser regression in client-checks/retries.test.cjs. Run node --test client-checks/notes.cjs client-checks/retries.test.cjs.
Proof Drive the real page against fixed responses at 390 and 1440 pixels. Test stale reads and retained input.
Defect examples Stale results replace the latest search

### P1 · Build the Notes API
Outcome Find and safely edit title matches
Check that searches return the right notes in order, blank titles are rejected and deleting a note leaves its neighbors untouched.
AC01 · Literal, trimmed, case-insensitive title search. Latest request wins.
AC02 · Clear, Escape, empty state and no results.
AC03 · Matching and hidden adds preserve the current query.
AC04 · Delete only the confirmed ID and preserve other notes.
AC05 and AC06 shared agreement for P1 and P2. Keep JSON and unkeyed clients compatible. POST /api/notes accepts Idempotency-Key. One logical add uses one unique key, stable across retries including delayed or lost replies. Same key and trimmed title returns the same 201 and ID even for concurrent requests. A different title on that key returns 409. A removed original returns 410 without resurrection. Independent adds with identical titles remain distinct. GET /api/notes?q=... returns matches plus X-Total-Count for the entire collection in that same snapshot.
P1 owns this in memory for the running server. Test concurrent requests, conflict, deletion, distinct adds and filtered counts in test/notes.test.mjs.
Proof Test ordered results, stable IDs, blank titles and survivors with an isolated server.
Defect examples Wrong-neighbor deletion

### P3 · Connect the screen to the API
Outcome Find and safely edit title matches
Run the same journeys against the real app on mobile and desktop. Check the combined changes in a final sweep and independent review.
AC01 · Literal, trimmed, case-insensitive title search. Latest request wins.
AC02 · Clear, Escape, empty state and no results.
AC03 · Matching and hidden adds preserve the current query.
AC04 · Delete only the confirmed ID and preserve other notes.
AC05 · Retry reads and writes without losing input or duplicating notes.
AC06 · Keyboard and visible focus at 390 and 1440 px. No horizontal overflow.
AC05 and AC06 shared agreement for P1 and P2. Keep JSON and unkeyed clients compatible. POST /api/notes accepts Idempotency-Key. One logical add uses one unique key, stable across retries including delayed or lost replies. Same key and trimmed title returns the same 201 and ID even for concurrent requests. A different title on that key returns 409. A removed original returns 410 without resurrection. Independent adds with identical titles remain distinct. GET /api/notes?q=... returns matches plus X-Total-Count for the entire collection in that same snapshot.
P3 can repair both page and API after both owners finish. Verify the actual combined service with a lost reply, an unrelated same-title addition, a deleted original and filtered counts after concurrent edits. Reload and check exact IDs and absence of duplicates. Keep earlier regressions and all eight checks.
Proof Run all seven original commands plus the client check. Verify with the real API, then sweep and review the same revision.
Defect examples Failed delete loses the note
