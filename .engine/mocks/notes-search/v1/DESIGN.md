# Notes search · v1 design review

The main question is which note will change. Put search above one list, highlight literal matches, preserve the query after edits and repeat the selected title before deletion. The sample app's rows overflow their container. In the mock, long titles wrap and leave the delete button visible. Match counts and a Show all action explain additions that otherwise appear to vanish.

## Walkthrough

Four notes give six starting actions, one search, one add and four deletes. A search takes two visual stops, the input and the list. Add and delete use a third stop for confirmation or entry. The search text stays visible and the confirmation repeats the target. No identifier has to be memorized.

Scores out of four, based on keyboard and pointer walkthroughs at 390 and 1440 pixels.

| Heuristic | Search | Add | Delete | Limitation or evidence |
|---|---|---|---|---|
| Status | 4 | 4 | 4 | Search progress and result count, then a specific mutation confirmation |
| Language | 4 | 4 | 4 | Plain labels match the action |
| Control | 4 | 4 | 3 | Cancel before deletion. No undo after confirmation in this sample |
| Consistency | 4 | 4 | 4 | Shared controls for dialogs and retry |
| Error prevention | 4 | 3 | 3 | Blank titles rejected on submission. Identical titles are hard to tell apart |
| Recognition | 4 | 4 | 3 | Highlights and filter text stay visible. Duplicate titles lack distinguishing metadata |
| Efficiency | 4 | 3 | 3 | Search shortcuts. Adding and deleting are individual operations |
| Focus | 4 | 4 | 4 | Single list and one primary action |
| Recovery | 4 | 4 | 4 | A retry preserves input and can be tested with the failure fixtures |
| Help | 3 | 4 | 4 | The slash shortcut is shown on desktop only |

Keep the current single-note actions for the pilot. Bulk tools, timestamps and undo would change the product scope. No automated UI check exceptions. The 22 renders passed the engine checks. These are prototype results only.
