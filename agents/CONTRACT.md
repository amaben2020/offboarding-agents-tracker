# Shared contract (written by the orchestrator before any agent started)

Every agent gets this file. It fixes the interfaces so the agents can work in
parallel without waiting on each other. It deliberately does NOT settle the
business rules (status edge cases, overdue, blank pay). Those come from the
brief and from Agent 1's spec, and the orchestrator resolves any disagreement.

## Stack

- Plain HTML + CSS + JavaScript ES modules. No framework, no build step, no npm dependencies.
- Served as static files: `python3 -m http.server 8791` from the project root, then open http://localhost:8791.
- Tests: Node's built-in runner, `node --test tests/*.test.js` (Node 18+). (Corrected after Agent 2 reported that `node --test tests/` fails on Node 24.)

## File ownership (an agent never edits a file it does not own)

| Owner | Files |
|---|---|
| Agent 1 (Spec) | `docs/SPEC.md` |
| Agent 2 (Build) | `index.html`, `styles.css`, `src/logic.js`, `src/storage.js`, `src/app.js` |
| Agent 3 (QA) | `tests/*.test.js`, `qa/BUG-LOG.md`, `qa/screenshots/*` |
| Agent 4 (Polish/Docs) | `README.md`, `docs/AGENTS.md`, and CSS-only changes to `styles.css` after Agent 2 is done |

## Data model

```js
Employee = {
  id: string,                 // unique
  name: string,               // trimmed, required
  department: string,         // trimmed, required
  exitType: "Resignation" | "Termination" | "End of Contract" | "Other",
  lastWorkingDay: string,     // "YYYY-MM-DD", required
  clearances: {               // true = Done, false = Pending
    handover: boolean, manager: boolean, it: boolean,
    admin: boolean, finance: boolean, hr: boolean,
  },
  finalPay: {
    amount: number | null,    // NGN; null = not entered yet
    payDate: string,          // "YYYY-MM-DD" or "" (not set)
    note: string,             // management note, may be ""
  },
  createdAt: string,          // ISO timestamp
}
```

## `src/logic.js` (pure functions, no DOM, no localStorage). Exact exports:

```js
export const EXIT_TYPES      // ["Resignation", "Termination", "End of Contract", "Other"]
export const CLEARANCES      // [{ key: "handover", label: "Handover" }, { key: "manager", label: "Manager" },
                             //  { key: "it", label: "IT" }, { key: "admin", label: "Admin" },
                             //  { key: "finance", label: "Finance" }, { key: "hr", label: "HR" }]
export const STATUS          // { NOT_STARTED: "Not Started", IN_PROGRESS: "In Progress",
                             //   READY: "Ready for Final Pay", CLOSED: "Closed" }
export const DEFAULT_PAY_NOTE // "Final pay will be paid when salaries are paid, except where stated otherwise by Management."

export function todayISO(date = new Date())            // local date "YYYY-MM-DD" (not UTC)
export function parseAmount(raw)                        // -> number | null
export function validateEmployeeInput(input)            // -> { ok: boolean, errors: { [field]: string } }
export function createEmployee(input, { id, now })      // -> Employee (all clearances false, empty finalPay)
export function normalizeEmployee(raw)                  // -> Employee | null  (repairs/rejects stored data)
export function updateDetails(employee, details)        // -> new Employee with name/department/exitType/lastWorkingDay changed
export function setClearance(employee, key, done)       // -> new Employee
export function setFinalPay(employee, { amount, payDate, note }) // -> new Employee
export function getStatus(employee)                     // -> one of STATUS values
export function isOverdue(employee, today)              // -> boolean, today is "YYYY-MM-DD"
export function summarize(employees, today)             // -> { total, fullyCleared, overdue, totalFinalPay,
                                                        //      byStatus: { [STATUS value]: count } }
export function filterEmployees(employees, { status, department, search }, today)
                                                        // status: "" | STATUS value | "Overdue"
                                                        // department: "" | exact department
                                                        // search: case-insensitive match on name or department
```

All functions return new objects; none mutates its input.

## `src/storage.js`

```js
export const STORAGE_KEY = "offboarding-tracker.v1";
export function loadEmployees(storage = globalThis.localStorage)  // -> Employee[]; never throws; bad data -> []
export function saveEmployees(employees, storage = globalThis.localStorage) // -> boolean (false if it failed)
```

## UI (Agent 2), required element ids / attributes so QA can script it

- Add form: `#employee-form` with inputs `name`, `department`, `exitType`, `lastWorkingDay` (the `name` attributes), submit button `#save-employee`. While editing, the same form is reused and `#cancel-edit` appears.
- Dashboard numbers: `#stat-total`, `#stat-cleared`, `#stat-overdue`, `#stat-final-pay`.
- Filters: `#filter-status` (select), `#filter-department` (select), `#search` (input).
- List: `#employee-list`; each employee is `[data-employee-id="<id>"]` containing `[data-status]` (status text), a checkbox `input[data-clearance="<key>"]` per clearance, final pay inputs `[name="amount"]`, `[name="payDate"]`, `[name="note"]`, button `[data-action="save-pay"]`, button `[data-action="edit"]`, and an element `[data-overdue]` that is present only when overdue.
- Empty state: `#empty-state` visible when the filtered list is empty.
