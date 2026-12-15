# Employee Offboarding Tracker

A single-page web app for HR to track employee exits, the six clearances, final pay and an auto-computed status, saved in the browser.

Live app: https://offboarding-agents-tracker.vercel.app

## Run

```sh
python3 -m http.server 8791      # from the project root, then open http://localhost:8791
node --test tests/*.test.js      # unit tests (use the glob: `node --test tests/` fails on Node 24)
```

Plain HTML, CSS and JavaScript ES modules. No build step, no npm dependencies.

## Features

1. **Add employee**: Name, Department, Exit Type (Resignation / Termination / End of Contract / Other), Last Working Day. All four required; blank or whitespace-only values show an inline error.
2. **Clearance checklist**: Handover, Manager, IT, Admin, Finance, HR, each a checkbox showing Done / Pending. Saves on tick.
3. **Auto status**: Not Started, In Progress, Ready for Final Pay, Closed. Computed from the data every render, never stored.
4. **Final pay**: amount (NGN), pay date and an optional management override note, saved with "Save final pay". Every employee shows the fixed notice "Final pay will be paid when salaries are paid, except where stated otherwise by Management."
5. **Dashboard and list**: total exits, fully cleared (all 6 clearances Done), overdue and total final pay (₦, thousands separators). Filter by Status (including "Overdue") and Department.
6. **Persistence**: saved to localStorage key `offboarding-tracker.v1` after every change. A warning shows if the browser refuses to save.
7. **Search** (bonus): case-insensitive partial match on name or department, combined with the filters (AND).
8. **Edit** (bonus): "Edit details" reloads the add form for name, department, exit type and last working day; clearances and final pay are untouched. "Cancel edit" discards.
9. **Overdue** (bonus): red "Overdue" badge when the last working day is before today (local date) and the status is not Closed.

## Status rules

`done` = number of clearances ticked (0-6). "Pay recorded" = amount entered (0 or more) **and** pay date set.

| Condition (top to bottom) | Status |
|---|---|
| `done === 6` and pay recorded | Closed |
| `done === 6` | Ready for Final Pay |
| `1 <= done <= 5` | In Progress |
| `done === 0` | Not Started |

## Main edge cases (from docs/SPEC.md)

- Blank amount = "Not entered" (`null`), not 0. An amount of 0 is valid and can close.
- Negative or non-numeric amounts show an error and save nothing. Commas, spaces and a leading ₦ are accepted; kept to 2 decimals.
- Final pay can be saved before clearances finish; status still follows the clearances.
- Unticking a clearance on a Closed employee drops it back to In Progress; final pay is kept.
- Last working day = today is not overdue; it becomes overdue the next day. "Today" is the device's local date (WAT in Lagos), not UTC.
- Dashboard numbers always cover all employees, ignoring filters and search.
- Empty, invalid or non-array localStorage loads as an empty list without crashing. Bad records are repaired or dropped; duplicate ids keep the first.
- Names are always rendered as text, so HTML in a name is shown literally.
- Duplicate names are allowed. List is newest first. Deleting employees is out of scope.

## Project structure

| File | Purpose | Owner |
|---|---|---|
| `index.html` | Page layout: form, dashboard, filters, list | Agent 2 (Build) |
| `styles.css` | Styles, status colours, mobile layout at 375px | Agent 2 (Build) |
| `src/logic.js` | Pure business logic: status, overdue, parsing, summary, filters | Agent 2 (Build) |
| `src/storage.js` | Load/save to localStorage, never throws | Agent 2 (Build) |
| `src/app.js` | DOM rendering and event handling | Agent 2 (Build) |
| `tests/logic.test.js` | Unit tests for logic.js | Agent 3 (QA) |
| `tests/storage.test.js` | Unit tests for storage.js with a fake storage | Agent 3 (QA) |
| `qa/BUG-LOG.md`, `qa/screenshots/` | QA bug log and browser screenshots | Agent 3 (QA) |
| `docs/BRIEF.md` | Product brief, verbatim | Orchestrator |
| `agents/CONTRACT.md` | Shared contract: data model, function names, element ids, ownership | Orchestrator |
| `agents/briefs/*.md` | Each agent's brief, verbatim | Orchestrator |
| `docs/SPEC.md` | Spec: features, status rules, edge cases, acceptance checklist | Agent 1 (Spec) |
| `docs/AGENTS.md` | Agent map and orchestrator notes | Agent 4 (Docs) |
| `README.md` | This file | Agent 4 (Docs) |

QA found 5 bugs, all fixed and re-checked (`qa/BUG-LOG.md`). The agent map is in `docs/AGENTS.md`, agent transcripts are in `agents/logs/`, and screenshots of the agent runs are in `agents/screenshots/`.
