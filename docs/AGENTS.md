# Agent map

Agent transcripts are in `agents/logs/` and screenshots of the agent runs are in `agents/screenshots/`.

One orchestrator and four agents built this app. Each agent's brief is stored verbatim in `agents/briefs/`. Every agent also received `agents/CONTRACT.md` and owned a fixed set of files (see the contract's ownership table).

| Agent | Job | Brief | What it returned |
|---|---|---|---|
| Agent 1: Spec | Turn the product brief into a one-page spec with status rules, edge cases and an acceptance checklist. Writes no code. | [agents/briefs/agent-1-spec.md](../agents/briefs/agent-1-spec.md) | `docs/SPEC.md`: 9 features, status rule table, edge-case table, dashboard definitions, 15-step browser acceptance checklist, with each unsettled rule marked "(decision)". |
| Agent 2: Build | Build the working app against the contract. Writes no tests or docs. | [agents/briefs/agent-2-build.md](../agents/briefs/agent-2-build.md) | `index.html`, `styles.css`, `src/logic.js`, `src/storage.js`, `src/app.js`: all 6 required features plus search, edit and overdue. |
| Agent 3: QA | Write unit tests, run browser checks, log bugs and conflicts. Does not fix the app. | [agents/briefs/agent-3-qa.md](../agents/briefs/agent-3-qa.md) | `tests/logic.test.js`, `tests/storage.test.js` (70 tests; `node --test tests/*.test.js` gives 70 pass, 0 fail), `qa/BUG-LOG.md` (5 bugs, all fixed and re-verified; 4 conflicts), `qa/screenshots/` (6 screenshots). |
| Agent 4: Docs | Write the README and this agent map. Does not change app code, tests or the spec. | [agents/briefs/agent-4-docs.md](../agents/briefs/agent-4-docs.md) | `README.md`, `docs/AGENTS.md`. |

## Orchestrator notes

**Contract first, then parallel agents.** Before spawning anything, the orchestrator wrote `agents/CONTRACT.md` (data model, exact function names, element ids, file ownership) so agents 1-3 could run in parallel instead of waiting on each other. Agents 1, 2 and 3 were spawned in the same message at 11:52 WAT. Agent 4 was spawned at about 11:57 WAT while QA was still running browser checks.

**Conflict resolved: the management note.** The orchestrator's own brief to Agent 2 said the management note should be "stored as the default note", so `createEmployee` set `finalPay.note` to the full management sentence. Agent 3's test "new employee has no management note" expected `""`. Agent 2 flagged the clash instead of picking a side. Decision: QA was right. The note field is for Management's override ("except where stated otherwise by Management"), so it starts empty; the standard sentence is always displayed as fixed text and never stored. Agent 2 changed `createEmployee` (`src/logic.js`) and the textarea (placeholder "Management override (optional)"). Tests went from 69/70 to 70/70.

**Contract error found by an agent.** The contract said `node --test tests/`, which fails on Node 24 (it treats the folder as one file). Agent 2 reported it. The docs use `node --test tests/*.test.js`.

**Spec decisions by Agent 1, accepted by the orchestrator** (the items marked "(decision)" in `docs/SPEC.md`):

1. A management note entered by HR is shown under the fixed notice as "Management note: ...".
2. Out of scope: deleting employees, logging in, exporting data.
3. A pay date in the future still counts towards Closed (it is the scheduled salary-run date).
4. Final pay can be entered before clearances finish; it is stored, but status follows the clearances until all 6 are Done.
5. A leading "₦" is removed before parsing an amount.
6. Pay date set but no amount: saved, but the status cannot be Closed until there is an amount.
7. A stored record with an unknown `exitType` is repaired to "Other".
8. If two stored records share an `id`, the first is kept.
9. Duplicate names are allowed, with no warning.
10. The list is ordered newest `createdAt` first.
11. Dashboard numbers cover all employees and ignore filters and search.
12. Total final pay sums every non-null amount, whatever the employee's status.

## QA results

From `qa/BUG-LOG.md`. Final run: `node --test tests/*.test.js` gives 70 tests, 70 pass, 0 fail (61 in `tests/logic.test.js`, 9 in `tests/storage.test.js`). Every browser check in the log passed, and the re-verify round repeated the main flows. Screenshots `01` to `06` are in `qa/screenshots/`.

**How fixes were handled.** QA logged each bug. The orchestrator sent it to Agent 2. Agent 2 fixed it. QA then checked it again and recorded the evidence in the bug log. QA never edited app code.

Bugs, all **Fixed** and re-checked by QA:

1. (Medium) Final pay that was typed but not saved was wiped whenever the list redrew (clearance tick, another card's save, search or filter). Fix: unsaved values are now kept in memory until Save. They do not survive a page refresh, which is expected.
2. (Low) At 375px the "Total final pay" number broke across two lines. Fix: on mobile the money stat spans a full row. Checked with values up to `₦987,731,321.99` (`06-large-total-mobile-375.png`).
3. (Low) A saved amount showed as `1250000`. Fix: the amount box now shows thousands separators (`1,250,000`), and the stored value is unchanged.
4. (Medium) `createEmployee` stored `DEFAULT_PAY_NOTE` as the note. This is the management-note conflict above, and the unit test now passes.
5. (Low) New, found while re-checking bug 1: after a failed amount save, the error message disappeared when the list redrew, while the invalid value stayed in the box. Fix: the error now survives a redraw, clears when the amount is edited, and comes back on another invalid save.

Conflicts raised by QA, with the orchestrator's ruling:

1. The contract's `node --test tests/` fails on Node 24. Ruling: the test command is `node --test tests/*.test.js` (plain `node --test` also works). No Node version is pinned.
2. "Fully cleared" could mean all 6 clearances Done or only Closed. Ruling: all 6 clearances Done, so Ready for Final Pay plus Closed, as in SPEC section 4. Someone who is fully cleared and waiting on pay is still cleared.
3. The spec's checklist expects an empty total of "₦0", but the app shows "₦0.00". Ruling: "₦0.00" is correct, because it follows the app's money format. The checklist's "₦0" is loose wording.
4. When filters match nothing, `#empty-state` says "No employees match these filters.", which is not the spec's exact wording. Ruling: keep the app's wording.
