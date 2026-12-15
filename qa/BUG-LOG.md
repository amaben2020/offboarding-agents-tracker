# QA bug log (Agent 3)

Re-verify round 2026-12-15: `src/app.js` 12771 bytes, `src/logic.js` 6892, `src/storage.js` 846, `styles.css` 6223, `index.html` 3650. Bug 5 round, same day: `src/app.js` 13239 bytes. `node --test tests/*.test.js` gives 70/70. A headless Chrome smoke test passed: add, tick all 6 (Not Started, In Progress x5, then Ready for Final Pay), save `1,250,000` + date (Closed, ₦1,250,000.00, input `1,250,000`), and refresh (Closed, 6 ticks, amount, note and totals kept). No console errors. Browser checks for the bug 1-3 round ran in headless Chrome over the DevTools protocol at real 1280px and 375px viewports, with no console errors or dialogs.

Tested 2026-12-15 against `src/app.js` (11972 bytes), `src/logic.js` (6892), `src/storage.js` (846), Node v24.3.0, Chrome (claude-in-chrome extension for flows, headless Chrome over DevTools for screenshots), served on http://localhost:8792.

| # | Found by | What happened | Expected (source) | Severity | Status |
|---|---|---|---|---|---|
| 1 | browser | Final pay values that were typed but not saved were wiped by any re-render (clearance tick, saving another card, search/filter), because `render()` rebuilds every card. | Unsaved input survives re-renders (brief feature 4) | Medium | **Fixed** (re-verified). Original repro: typed `999` on a Closed card, then ticked and unticked IT, and the input still showed `999`. A draft on another card (`77,000`, `2027-03-01`, `draft note`) survived a tick on a third card, a save on a third card, typing in `#search`, and a department filter that hid then re-showed the card. Drafts are not written to storage until Save. Save then persists them and clears the draft. Drafts live in memory, so a page refresh drops them and shows the saved values (expected). |
| 2 | browser | At 375px the Total final pay stat broke inside the number (`₦1,250,000.0` / `0`). | Amount on one line (mobile layout) | Low | **Fixed** (re-verified). At 375px `.stats` is 3 columns (101.7px each) and the money stat spans the row. `₦1,327,000.00` and a stress value of `₦987,731,321.99` each render on 1 line (`scrollWidth <= clientWidth`). Page `scrollWidth` 375 = `clientWidth`, and no element extends past the viewport (`04-list-mobile-375.png`, `06-large-total-mobile-375.png`). |
| 3 | browser | The saved amount showed as `1250000` in the input, with no separators. | Shown with separators (spec section 3) | Low | **Fixed** (re-verified). Saved `1,250,000` shows `1,250,000`, `2500.5` shows `2,500.5`, and `0` shows `0`. Re-saving the comma-formatted value unchanged still stores `1250000`. |
| 4 | unit test | `createEmployee` set `finalPay.note` to `DEFAULT_PAY_NOTE`, so the notice would also show as a "Management note". | `finalPay` = `{amount:null, payDate:"", note:""}` (contract; spec section 1.4) | Medium | **Fixed** (unit test passes) |
| 5 | browser | New, found while re-verifying bug 1. Type `abc` in Final pay and click Save: the error "Enter a valid amount of 0 or more..." shows and nothing is saved (correct). Now tick any clearance on any card: the draft `abc` is still in the input, but the error message is gone, so the bad value sits there with no explanation. Storage stays correct (`1250000`). | Either keep the error for an invalid draft across re-renders, or drop the invalid draft (spec section 3: invalid amount "shows an inline error") | Low | **Fixed** (re-verified, `src/app.js` 13239 bytes). Repro: type `abc` and Save. The error shows, `aria-invalid="true"` is set, and storage keeps `1250000`. The error and `abc` both survive a tick on another card, a search, and editing the note followed by a re-render. Editing the amount (to `-5`) clears the error and `aria-invalid`, and it stays clear after a re-render. Saving `-5` shows the error again and stores nothing. Saving `2,000,000` clears the error, stores `2000000` with the edited note, shows `₦2,000,000.00`, and the error stays clear after a re-render. |

### Checks that passed in the browser (first round; the regression pass in the re-verify round repeated add, status flow, refresh, filters, edit, cancel edit, HTML name and corrupt storage, and all passed)

- Empty first visit: 0 / 0 / 0 / ₦0.00, `#empty-state` shows "No employees yet. Add one above.", no console errors.
- Add validation: all-blank form and a spaces-only name show per-field errors and add nothing.
- Add "Ada Obi": Not Started, Total = 1, form resets.
- Ticking Handover through HR: In Progress x5, then Ready for Final Pay, Fully cleared = 1.
- Amounts `-500` and `abc`: inline error, nothing saved. Blank amount + date: stays Ready. `0` + date: Closed. `1,250,000` + date + note: Closed, Total final pay ₦1,250,000.00, "Management note: ..." shown. The DEFAULT_PAY_NOTE notice shows on every card.
- Unticking Finance on a Closed employee gives In Progress, amount and date stay filled, Fully cleared drops to 0. Re-ticking gives Closed.
- A refresh keeps the status, all 6 ticks, the amount, the note and the total.
- Overdue: last working day yesterday shows `[data-overdue]` and Overdue = 1. Today: not overdue. A Closed employee with a 2025 date: not overdue.
- Filters: Status (each value and "Overdue"), Department (options sorted A to Z), case-insensitive search on name and on department, AND combination, `#empty-state` shows "No employees match these filters." when nothing matches, and stats ignore filters.
- Edit: form pre-fills, title "Edit <name>", `#cancel-edit` shows. Saving keeps the id, clearances, finalPay and createdAt, and refreshes the department filter options. A blank name while editing is rejected. Cancel leaves the stored data byte-for-byte unchanged and resets the form.
- The name `<b>x</b><img src=x onerror=alert(1)>` renders as literal text (0 `<b>` and 0 `<img>` in the list) and no alert runs.
- localStorage set to `not json`, then to `{"a":1}`: the app loads empty with no crash, and adding an employee still works. An array with junk keeps only the valid record (exitType repaired to "Other").
- At 375px and 1280px, `scrollWidth === clientWidth` and no element extends past the viewport, including the long HTML name and the long department.
- List order is newest createdAt first.

Screenshots (re-taken in the re-verify round): `qa/screenshots/01-empty-desktop.png`, `02-empty-mobile-375.png`, `03-list-desktop.png`, `04-list-mobile-375.png`, `05-corrupt-storage-desktop.png`, `06-large-total-mobile-375.png` (new: a ₦987,731,321.99 total at 375px).

## Conflicts for the orchestrator

1. **Test command in the contract does not run on Node 24.** The contract says `node --test tests/`. On Node v24.3.0 this fails: `Error: Cannot find module '.../tests'`, giving 1 test, 0 pass, 1 fail. Node 22+ treats the positional argument as a file or glob, not a directory. Reading A (contract): keep the command and require Node 18-20. Reading B: change the documented command to `node --test` (default discovery) or `node --test "tests/*.test.js"`. Both give 70/70 here. The README should not tell graders to run a command that fails.
2. **"Fully cleared count" (brief feature 5).** Reading A (spec section 4 and the builder's code): all 6 clearances Done, so Ready for Final Pay + Closed. Reading B: only Closed (the case is fully finished). The brief does not say. My tests follow the spec (reading A). The spec does not mark this as a (decision), so the orchestrator may not have noticed it was a choice.
3. **Empty-stat money format inside the spec.** Spec section 5 item 1 expects stats "0 / 0 / 0 / ₦0", but spec section 4 formats money as "₦1,250,000.00", and the app shows `₦0.00`. Reading A: `₦0.00` is fine (it follows section 4). Reading B: zero is shown as `₦0`. I treated it as passing.
4. **Text of `#empty-state` when filters match nothing.** The spec only says `#empty-state` shows "No employees yet" and that a filtered list with no matches "also shows `#empty-state`". The app shows "No employees match these filters." in the filtered case. I think the app's wording is better, but it does not follow the spec word for word.

No disagreements were found between the spec and the builder's logic for the status rules, the overdue rule, parseAmount, normalizeEmployee repairs, duplicate ids or total final pay.

## Conflict rulings (orchestrator decisions)

1. Test command: `node --test tests/*.test.js`. Verified: 70 tests, 70 pass.
2. Fully cleared means all 6 clearances Done (Ready for Final Pay + Closed). This matches the tests and the app.
3. The empty money stat shows `₦0.00`. The app shows `₦0.00` (01-empty-desktop.png).
4. Keep the filtered empty-state wording "No employees match these filters.". The app shows it.

## `node --test` output summary

Re-verify round, ruled command:

```
$ node --test tests/*.test.js
ℹ tests 70
ℹ suites 12
ℹ pass 70
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

First round (official run, after the source files kept the same sizes across two checks):

```
$ node --test tests/                    # contract command
ℹ pass 0
ℹ fail 1      (Error: Cannot find module '.../tests', see conflict 1)

$ node --test "tests/*.test.js"         # same files, explicit glob (plain `node --test` gives the same result)
ℹ tests 70
ℹ suites 12
ℹ pass 70
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

Test files: `tests/logic.test.js` (61 tests), `tests/storage.test.js` (9 tests).
