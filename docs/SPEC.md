# Offboarding Tracker: Spec

Source: `docs/BRIEF.md`. Field and function names come from `agents/CONTRACT.md`. Rules marked **(decision)** were not settled by the brief. The orchestrator should review them.

## 1. Features

1. **Add employee.** HR can add an employee with Name, Department, Exit Type (Resignation / Termination / End of Contract / Other) and Last Working Day. All four are required. A new employee starts with every clearance Pending and final pay not entered.
2. **Clearance checklist.** HR can mark each of the 6 items (Handover, Manager, IT, Admin, Finance, HR) Done or Pending with a checkbox. The change saves straight away, with no separate save button.
3. **Auto status.** The status is always worked out from the data (`getStatus`) and is never stored or edited by hand (see section 2).
4. **Final pay.** HR can enter Final Pay (NGN), a Pay Date and an optional management note, then save them with `save-pay`. Every final pay section always shows the default notice `DEFAULT_PAY_NOTE`. When HR enters a note, the app shows it under the notice as "Management note: ..." **(decision)**.
5. **Dashboard and list.** HR can see total exits, fully cleared count, overdue count and total final pay. HR can filter the list by Status (including "Overdue") and by Department.
6. **Persistence.** All data is saved to localStorage key `offboarding-tracker.v1` after every change and is still there after a refresh.
7. **Bonus: search.** HR can type into `#search` to filter by name or department. The search ignores case and matches part of a word. It combines with the other filters using AND.
8. **Bonus: edit.** HR can edit the name, department, exit type and last working day of an employee. Editing reuses the add form and shows `#cancel-edit`.
9. **Bonus: overdue.** HR can see an overdue flag (`[data-overdue]`) on every employee whose last working day has passed and who is not Closed.

Out of scope **(decision)**: deleting employees, logging in, and exporting data.

## 2. Status rules

Let `done` be the number of `clearances.*` that are `true` (0 to 6). "Pay recorded" means `finalPay.amount !== null` **and** `finalPay.payDate !== ""`.

| Condition (checked top to bottom) | Status |
|---|---|
| `done === 6` and pay recorded | **Closed** |
| `done === 6` | **Ready for Final Pay** |
| `1 <= done <= 5` | **In Progress** |
| `done === 0` | **Not Started** |

- **Closed** requires all 6 clearances Done, an amount entered (0 or more), and a pay date set. A pay date in the future still counts, because it is the scheduled salary-run date **(decision)**.
- HR can enter final pay before the clearances are finished. The app stores it, but the status follows the clearances until all 6 are Done **(decision)**.

## 3. Edge cases

| Case | Rule |
|---|---|
| Blank amount | `null`, meaning "not entered". The list shows "Not entered". It adds 0 to the total but is **not** the same as 0. |
| Amount of 0 | Valid and counts as entered (nothing owed). It can lead to Closed. |
| Negative, non-numeric, `NaN` or `Infinity` | The app rejects it with an inline error and saves nothing. `parseAmount` returns `null` for blank **or** invalid input, so the caller treats `raw.trim() !== "" && parseAmount(raw) === null` as invalid. |
| Amount format | Commas and surrounding spaces are allowed ("1,250,000"). Up to 2 decimal places (kobo) are kept. A leading "₦" is removed before parsing **(decision)**. |
| Pay date set but no amount | The app saves it, but the status cannot be Closed until there is an amount **(decision)**. |
| Amount set but no pay date | The app saves it, but the status cannot be Closed. |
| Overdue | `isOverdue = lastWorkingDay < today && getStatus(e) !== "Closed"`, comparing `YYYY-MM-DD` strings. Any status except Closed can be overdue. |
| "Today" | `todayISO()` gives the device's **local** calendar date, never a UTC date. HR works in Lagos (WAT, UTC+1), so at 00:30 WAT the date is already the new day. The logic functions take `today` as a parameter so tests can fix the date. |
| Last working day = today | Not overdue. It becomes overdue the next day. |
| Last working day in the future or far past | Allowed. The input must be a real calendar date, so `2026-02-30` is rejected. |
| Editing an employee | `updateDetails` changes only `name`, `department`, `exitType` and `lastWorkingDay`. `id`, `clearances`, `finalPay` and `createdAt` stay as they were, and the edit runs the same validation as Add. |
| Unticking a clearance after Closed | The status is worked out again (for example Closed becomes In Progress). Final pay data is kept, and the status returns to Closed when the clearance is ticked again. |
| Empty list or first visit | No crash. Stats show 0, 0, 0 and ₦0. `#empty-state` shows "No employees yet". A filtered list with no matches also shows `#empty-state`. |
| Corrupt localStorage (invalid JSON, not an array, or blocked storage) | `loadEmployees` returns `[]` and never throws. The app starts empty. |
| Partial records | `normalizeEmployee` repairs what it can. A missing clearance becomes `false`. A missing `finalPay` becomes `{amount:null,payDate:"",note:""}`. An unknown `exitType` becomes "Other" **(decision)**. A bad amount becomes `null`. A missing `createdAt` becomes the current time. The record is dropped (`null`) if it has no name, no department, an invalid `lastWorkingDay` or no `id`. If two records share an `id`, the first is kept **(decision)**. |
| Name containing HTML (`<img onerror=...>`) | The app stores it as typed and always renders it as text (`textContent`), never as HTML. |
| Whitespace-only name or department | Rejected as required. Values are trimmed before saving. |
| Duplicate names | Allowed. Each employee has its own `id` and the app gives no warning **(decision)**. |
| Department filter | Its options are the distinct trimmed departments that exist, sorted A to Z. Matching is exact. |
| List order | Newest `createdAt` first **(decision)**. |

## 4. Dashboard numbers

The numbers are always computed over **all** employees and ignore the current filters and search **(decision)**.

- **Total exits** (`#stat-total`): the number of employees.
- **Fully cleared** (`#stat-cleared`): employees with all 6 clearances Done, which means Ready for Final Pay plus Closed.
- **Overdue** (`#stat-overdue`): employees where `isOverdue(e, today)` is true.
- **Total final pay** (`#stat-final-pay`): the sum of `finalPay.amount` over every employee whose amount is not `null`, whatever their status **(decision)**. It is shown in NGN with thousands separators, for example "₦1,250,000.00".

## 5. Acceptance checklist (browser, http://localhost:8791)

1. With localStorage cleared, the page loads without console errors. Stats show 0 / 0 / 0 / ₦0 and `#empty-state` is visible.
2. Submitting the form with any required field blank (or a name of only spaces) shows an error and adds no employee.
3. Adding "Ada Obi", "Finance", "Resignation" and a future date shows a row with status "Not Started" and makes Total = 1.
4. Ticking Handover gives "In Progress". Ticking all 6 gives "Ready for Final Pay" and makes Fully cleared = 1.
5. With all 6 ticked, saving amount `1,250,000` and a pay date gives "Closed", and Total final pay = ₦1,250,000.00.
6. Saving amount `0` and a pay date with all 6 ticked gives "Closed". Saving a blank amount with a date stays "Ready for Final Pay".
7. Amounts `-500` and `abc` each show an error and change nothing.
8. Unticking one clearance on a Closed employee gives "In Progress", and the amount and date stay filled in.
9. Every final pay section shows "Final pay will be paid when salaries are paid, except where stated otherwise by Management."
10. After a refresh, all employees, clearances and final pay values are still there.
11. An employee with a last working day of yesterday who is not Closed shows `[data-overdue]` and is counted in Overdue. With last working day = today, the employee is not overdue. Once Closed, the employee is no longer overdue.
12. `#filter-status` (including "Overdue"), `#filter-department` and `#search` each narrow the list, combine using AND, and show `#empty-state` when nothing matches. The stats do not change when filters are used.
13. Editing an employee's name and department updates the row, and its clearances and final pay stay the same. `#cancel-edit` leaves the data unchanged.
14. The name `<b>x</b><img src=x onerror=alert(1)>` appears as literal text, and no alert runs.
15. Setting localStorage `offboarding-tracker.v1` to `not json` (and in a second test to `{"a":1}`), then reloading, loads an empty app with no crash, and adding an employee still works.
