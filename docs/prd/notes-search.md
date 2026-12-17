# Find a note by title

Approved 2026-12-15

## Problem and scope

Someone with a growing list of short notes needs to find one by a fragment of its title. Today the entire list comes back for every query. The sample app can also remove the next note when someone deletes a result. The pilot covers title search, adding and deleting while filtered, error recovery, and mobile and keyboard access. The app still uses one in-memory collection. No accounts, durable storage, rich text, edit flow, or AI search.

## User flows

1. Open Notes. Type part of a title. Matching titles and a count appear without submitting. Clear the field to see every note again.
2. When nothing matches, change or clear the query. When a read fails, retry with the same text.
3. Add a title while searching. Matching notes join the results. If a new note is hidden, show that it was saved and offer to clear the filter.
4. Choose a result to delete. Cancel to keep it, or confirm the named note. Keep the query either way. Failure keeps the note and offers retry.

## Golden inputs and acceptance

Start with Buy milk, Call Sam, MILK again and Write report in that order.

- **AC01** Typing mIlK returns just Buy milk and MILK again. The latest query wins even when requests finish out of order. Match a literal substring, ignoring case and outer whitespace.
- **AC02** Zebra returns zero matches. Clearing the field, pressing Escape in it or searching for spaces restores all notes in their original order. An empty notebook offers an add action.
- **AC03** While filtering by milk, reject a blank title. Add Milk powder and then Book tickets. The first appears, the second stays hidden until the filter clears. Both survive clearing. Keep the filter after each addition.
- **AC04** Cancel deletion of Buy milk, then confirm it. MILK again and Call Sam must survive. Keep the filter. Removing the last result shows the no-match state if other notes remain.
- **AC05** A delayed read shows progress. Failed reads, adds and deletes preserve the query and unsaved input. Retrying once produces the requested result without a duplicate. Keyboard focus returns to a usable control.
- **AC06** At 390 and 1440 pixels, long titles wrap, all actions work from the keyboard, focus remains visible and there is no sideways scroll. The count describes the displayed list.

## Risks and open questions

Owner confirmed live, case-insensitive title search with the filter retained on add and delete. The approved draft uses a 180 ms delay after typing to limit requests, case-insensitive literal matching without accent folding, and confirmation before deletion. The sample has no user roles. The mock uses synthetic notes and resets on reload. Pipeline evaluation does not apply.
