# Agent 1 — Research / Spec

- Agent ID: `aagent-1-spec-13f5b366c6445648`
- Parent session: `89a9c7c5-4af2-4c8f-aeb6-1722d7d8616d`
- Active: 11:52:18 – 11:53:19 WAT
- Tool calls: 3
- Messages received from the orchestrator: 1

## Transcript (tool output omitted)

**11:52:18 ❯ orchestrator →**

```
You are Agent 1 — RESEARCH / SPEC. Your one job: turn the product brief into a 1-page spec. You write no code.

Project root: /Users/uzochukwuamara/Code/dokitami-agents-tracker
Read first: docs/BRIEF.md (the product brief) and agents/CONTRACT.md (data model and function names, already fixed by the orchestrator; do not change them).
You own exactly one file: docs/SPEC.md. Do not create or edit any other file. Two other agents are working in parallel (a builder and a QA tester) and will read your spec as soon as it exists, so write it quickly (aim for under 10 minutes) and in one go.

docs/SPEC.md must fit on about one page and contain these sections:
1. Features: the 6 required features + the 3 bonus features (search, edit, overdue), one or two lines each, written as checkable statements ("HR can ...").
2. Status rules: an exact rule table mapping clearance + final pay state to Not Started / In Progress / Ready for Final Pay / Closed, using the field names from CONTRACT.md. State exactly what must be true for Closed.
3. Edge cases, each with the expected behaviour as a one-line rule. Must cover at least: blank final pay amount (is it 0 or "not entered"?), amount of 0, negative or non-numeric amount, pay date set but no amount, overdue (exact comparison with today, which statuses can be overdue, what "today" means in Lagos time), last working day = today, editing an employee must not overwrite clearances or final pay, unticking a clearance after Closed, empty list / first visit, corrupt or partial localStorage data, a name containing HTML, duplicate names.
4. Dashboard numbers: the exact definition of total exits, fully cleared count, overdue count and total final pay (which employees' amounts are summed).
5. Acceptance checklist: 10-15 numbered pass/fail checks QA can run in a browser.

Where the brief is ambiguous, pick the most sensible rule for an HR user, state it, and mark it "(decision)" so the orchestrator can review it. When done, reply with: the path of the file, and a bullet list of every "(decision)" you made.
```

`11:52:21` ⎿ Bash(cat /Users/uzochukwuamara/Code/dokitami-agents-tracker/docs/BRIEF.md; echo ----; cat /Users/uzochukwuamara/Code/dokitami-agents-tracker/agents/CONTRAC…)

`11:53:08` ⎿ Write(docs/SPEC.md)

`11:53:15` ⎿ SendMessage(to team-lead: Spec written, decisions listed)

**11:53:19 ● agent:** I wrote the spec to `/Users/uzochukwuamara/Code/dokitami-agents-tracker/docs/SPEC.md` and sent the team lead the full list of rules I chose. It has the five sections asked for, including all 12 required edge cases and a 15-step acceptance checklist QA can run in a browser. I didn't create or change any other file.

The decisions most likely to need your review:
- **Closed:** needs all 6 clearances Done, an amount entered (0 counts) and a pay date. A pay date in the future still counts.
- **Blank amount:** stored as null and shown as "Not entered". It is not treated as 0.
- **Invalid amounts:** the contract has `parseAmount` return null for both blank and invalid input. So the code that calls it must treat a non-blank input that comes back null as an error.
- **Dashboard numbers:** they count all employees and ignore filters and search. Total final pay adds up every amount entered, whatever the employee's status.
- **Not included:** deleting employees, logging in and exporting.

Overdue isn't one of my decisions; it follows the brief. An employee is overdue when their last working day is before today, using the device's local (Lagos) date, and they aren't Closed. A last working day of today is not overdue.
