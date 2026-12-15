import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  EXIT_TYPES,
  CLEARANCES,
  STATUS,
  DEFAULT_PAY_NOTE,
  todayISO,
  parseAmount,
  validateEmployeeInput,
  createEmployee,
  normalizeEmployee,
  updateDetails,
  setClearance,
  setFinalPay,
  getStatus,
  isOverdue,
  summarize,
  filterEmployees,
} from "../src/logic.js";

const TODAY = "2026-06-15";
const KEYS = ["handover", "manager", "it", "admin", "finance", "hr"];

let seq = 0;
function make(overrides = {}) {
  seq += 1;
  return createEmployee(
    {
      name: overrides.name ?? `Person ${seq}`,
      department: overrides.department ?? "Engineering",
      exitType: overrides.exitType ?? "Resignation",
      lastWorkingDay: overrides.lastWorkingDay ?? "2026-07-01",
    },
    { id: overrides.id ?? `id-${seq}`, now: "2026-06-01T09:00:00.000Z" },
  );
}

function tick(employee, keys = KEYS) {
  return keys.reduce((e, k) => setClearance(e, k, true), employee);
}

function closed(overrides = {}) {
  return setFinalPay(tick(make(overrides)), {
    amount: overrides.amount ?? 250000,
    payDate: "2026-07-25",
    note: DEFAULT_PAY_NOTE,
  });
}

describe("constants", () => {
  test("exit types match the brief", () => {
    assert.deepEqual(EXIT_TYPES, ["Resignation", "Termination", "End of Contract", "Other"]);
  });
  test("clearances are handover + 5, in contract order", () => {
    assert.deepEqual(
      CLEARANCES.map((c) => c.key),
      KEYS,
    );
    assert.deepEqual(
      CLEARANCES.map((c) => c.label),
      ["Handover", "Manager", "IT", "Admin", "Finance", "HR"],
    );
  });
  test("status labels match the brief", () => {
    assert.deepEqual(STATUS, {
      NOT_STARTED: "Not Started",
      IN_PROGRESS: "In Progress",
      READY: "Ready for Final Pay",
      CLOSED: "Closed",
    });
  });
  test("default pay note is the brief's exact sentence", () => {
    assert.equal(
      DEFAULT_PAY_NOTE,
      "Final pay will be paid when salaries are paid, except where stated otherwise by Management.",
    );
  });
});

describe("todayISO", () => {
  test("uses the local date, not UTC", () => {
    const d = new Date(2026, 0, 5, 23, 59);
    assert.equal(todayISO(d), "2026-01-05");
    const early = new Date(2026, 11, 31, 0, 1);
    assert.equal(todayISO(early), "2026-12-31");
  });
});

describe("createEmployee / validateEmployeeInput", () => {
  test("new employee has all clearances pending and empty final pay", () => {
    const e = make({ name: "  Ada Obi  ", department: " Finance " });
    assert.equal(e.name, "Ada Obi");
    assert.equal(e.department, "Finance");
    assert.deepEqual(e.clearances, {
      handover: false,
      manager: false,
      it: false,
      admin: false,
      finance: false,
      hr: false,
    });
    assert.equal(e.finalPay.amount, null);
    assert.equal(e.finalPay.payDate, "");
    assert.equal(typeof e.createdAt, "string");
    assert.ok(e.id);
  });
  test("new employee has no management note (contract: note may be \"\"; spec: missing finalPay -> note \"\")", () => {
    assert.deepEqual(make().finalPay, { amount: null, payDate: "", note: "" });
  });
  test("valid input passes", () => {
    const r = validateEmployeeInput({
      name: "Ada",
      department: "IT",
      exitType: "Termination",
      lastWorkingDay: "2026-07-01",
    });
    assert.equal(r.ok, true);
    assert.deepEqual(r.errors, {});
  });
  test("blank required fields fail with per-field errors", () => {
    const r = validateEmployeeInput({ name: "   ", department: "", exitType: "", lastWorkingDay: "" });
    assert.equal(r.ok, false);
    for (const f of ["name", "department", "exitType", "lastWorkingDay"]) {
      assert.ok(r.errors[f], `expected an error for ${f}`);
    }
  });
  test("impossible calendar date fails (spec: 2026-02-30 rejected)", () => {
    const r = validateEmployeeInput({
      name: "Ada",
      department: "IT",
      exitType: "Other",
      lastWorkingDay: "2026-02-30",
    });
    assert.equal(r.ok, false);
    assert.ok(r.errors.lastWorkingDay);
  });
  test("unknown exit type and malformed date fail", () => {
    const r = validateEmployeeInput({
      name: "Ada",
      department: "IT",
      exitType: "Fired",
      lastWorkingDay: "01/07/2026",
    });
    assert.equal(r.ok, false);
    assert.ok(r.errors.exitType);
    assert.ok(r.errors.lastWorkingDay);
  });
});

describe("getStatus transitions", () => {
  test("no clearances done -> Not Started", () => {
    assert.equal(getStatus(make()), STATUS.NOT_STARTED);
  });
  test("one clearance done -> In Progress", () => {
    assert.equal(getStatus(tick(make(), ["it"])), STATUS.IN_PROGRESS);
  });
  test("five of six done -> In Progress", () => {
    assert.equal(getStatus(tick(make(), KEYS.slice(0, 5))), STATUS.IN_PROGRESS);
  });
  test("all six done, no final pay -> Ready for Final Pay", () => {
    assert.equal(getStatus(tick(make())), STATUS.READY);
  });
  test("all six done + final pay saved -> Closed", () => {
    assert.equal(getStatus(closed()), STATUS.CLOSED);
  });
  test("final pay saved but clearances incomplete -> not Closed", () => {
    const e = setFinalPay(tick(make(), ["handover", "hr"]), {
      amount: 100000,
      payDate: "2026-07-25",
      note: "",
    });
    assert.equal(getStatus(e), STATUS.IN_PROGRESS);
  });
  test("all six done + amount 0 + pay date -> Closed (spec: 0 counts as entered)", () => {
    const e = setFinalPay(tick(make()), { amount: 0, payDate: "2026-07-25", note: "" });
    assert.equal(getStatus(e), STATUS.CLOSED);
  });
  test("all six done + amount but no pay date -> Ready for Final Pay (spec)", () => {
    const e = setFinalPay(tick(make()), { amount: 250000, payDate: "", note: "" });
    assert.equal(getStatus(e), STATUS.READY);
  });
  test("all six done + pay date but no amount -> Ready for Final Pay (spec)", () => {
    const e = setFinalPay(tick(make()), { amount: null, payDate: "2026-07-25", note: "" });
    assert.equal(getStatus(e), STATUS.READY);
  });
  test("unticking a clearance after Closed -> In Progress", () => {
    const e = setClearance(closed(), "finance", false);
    assert.equal(getStatus(e), STATUS.IN_PROGRESS);
  });
  test("unticking every clearance after Closed -> Not Started", () => {
    const e = KEYS.reduce((acc, k) => setClearance(acc, k, false), closed());
    assert.equal(getStatus(e), STATUS.NOT_STARTED);
  });
  test("re-ticking after unticking returns to Closed (final pay kept)", () => {
    const e = setClearance(setClearance(closed(), "it", false), "it", true);
    assert.equal(getStatus(e), STATUS.CLOSED);
  });
});

describe("setClearance / setFinalPay immutability", () => {
  test("setClearance does not mutate its input", () => {
    const e = make();
    const snapshot = structuredClone(e);
    const next = setClearance(e, "hr", true);
    assert.deepEqual(e, snapshot);
    assert.equal(next.clearances.hr, true);
    assert.notEqual(next, e);
  });
  test("setFinalPay does not mutate its input and stores values", () => {
    const e = tick(make());
    const snapshot = structuredClone(e);
    const next = setFinalPay(e, { amount: 500000, payDate: "2026-07-28", note: "Paid early" });
    assert.deepEqual(e, snapshot);
    assert.equal(next.finalPay.amount, 500000);
    assert.equal(next.finalPay.payDate, "2026-07-28");
    assert.equal(next.finalPay.note, "Paid early");
  });
});

describe("parseAmount", () => {
  const cases = [
    ["", null],
    [null, null],
    [undefined, null],
    ["abc", null],
    ["-5", null],
    ["0", 0],
    ["250000", 250000],
    ["1,500,000", 1500000],
    ["  250000  ", 250000],
    ["12.50", 12.5],
    ["₦1,250,000", 1250000],
    ["NaN", null],
    ["Infinity", null],
  ];
  for (const [raw, expected] of cases) {
    test(`parseAmount(${JSON.stringify(raw)}) -> ${expected}`, () => {
      assert.equal(parseAmount(raw), expected);
    });
  }
});

describe("isOverdue", () => {
  test("past last working day, not Closed -> overdue", () => {
    assert.equal(isOverdue(make({ lastWorkingDay: "2026-06-14" }), TODAY), true);
  });
  test("last working day is today -> not overdue (has not passed)", () => {
    assert.equal(isOverdue(make({ lastWorkingDay: TODAY }), TODAY), false);
  });
  test("future last working day -> not overdue", () => {
    assert.equal(isOverdue(make({ lastWorkingDay: "2026-06-16" }), TODAY), false);
  });
  test("past last working day but Closed -> not overdue", () => {
    assert.equal(isOverdue(closed({ lastWorkingDay: "2026-01-01" }), TODAY), false);
  });
  test("past and Ready for Final Pay (not Closed) -> overdue", () => {
    assert.equal(isOverdue(tick(make({ lastWorkingDay: "2026-01-01" })), TODAY), true);
  });
});

describe("updateDetails", () => {
  test("changes details but keeps clearances, finalPay, id and createdAt", () => {
    const original = setFinalPay(tick(make(), ["handover", "it", "hr"]), {
      amount: 120000,
      payDate: "2026-07-25",
      note: "Note",
    });
    const snapshot = structuredClone(original);
    const next = updateDetails(original, {
      name: "Renamed",
      department: "Sales",
      exitType: "Other",
      lastWorkingDay: "2026-08-01",
    });
    assert.deepEqual(original, snapshot, "input must not be mutated");
    assert.equal(next.name, "Renamed");
    assert.equal(next.department, "Sales");
    assert.equal(next.exitType, "Other");
    assert.equal(next.lastWorkingDay, "2026-08-01");
    assert.deepEqual(next.clearances, original.clearances);
    assert.deepEqual(next.finalPay, original.finalPay);
    assert.equal(next.id, original.id);
    assert.equal(next.createdAt, original.createdAt);
  });
});

describe("summarize", () => {
  test("empty list -> zeros", () => {
    const s = summarize([], TODAY);
    assert.equal(s.total, 0);
    assert.equal(s.fullyCleared, 0);
    assert.equal(s.overdue, 0);
    assert.equal(s.totalFinalPay, 0);
  });
  test("totals across mixed statuses", () => {
    const list = [
      make({ lastWorkingDay: "2026-06-01" }), // not started, overdue
      tick(make(), ["it"]), // in progress
      tick(make({ lastWorkingDay: "2026-06-10" })), // ready, overdue
      closed({ amount: 250000 }), // closed
      closed({ amount: 1500000, lastWorkingDay: "2026-01-01" }), // closed, not overdue
    ];
    const s = summarize(list, TODAY);
    assert.equal(s.total, 5);
    // "fully cleared" = all 6 clearances done (Ready + Closed)
    assert.equal(s.fullyCleared, 3);
    assert.equal(s.overdue, 2);
    assert.equal(s.totalFinalPay, 1750000);
    assert.deepEqual(s.byStatus, {
      [STATUS.NOT_STARTED]: 1,
      [STATUS.IN_PROGRESS]: 1,
      [STATUS.READY]: 1,
      [STATUS.CLOSED]: 2,
    });
  });
  test("total final pay counts amounts on non-Closed employees too (spec decision)", () => {
    const partial = setFinalPay(tick(make(), ["it"]), { amount: 40000, payDate: "", note: "" });
    const s = summarize([partial, closed({ amount: 60000 })], TODAY);
    assert.equal(s.totalFinalPay, 100000);
  });
  test("does not mutate the input array", () => {
    const list = [make(), closed()];
    const snapshot = structuredClone(list);
    summarize(list, TODAY);
    assert.deepEqual(list, snapshot);
  });
});

describe("filterEmployees", () => {
  const a = make({ name: "Ada Obi", department: "Finance", lastWorkingDay: "2026-06-01" });
  const b = tick(make({ name: "Bola Ade", department: "IT" }), ["it"]);
  const c = closed({ name: "Chidi Eze", department: "Finance", lastWorkingDay: "2026-01-01" });
  const d = tick(make({ name: "Dayo Bello", department: "HR" }));
  const all = [a, b, c, d];
  const ids = (list) => list.map((e) => e.id).sort();

  test("no filters -> everything", () => {
    assert.deepEqual(ids(filterEmployees(all, { status: "", department: "", search: "" }, TODAY)), ids(all));
  });
  test("by each status", () => {
    const f = (status) => ids(filterEmployees(all, { status, department: "", search: "" }, TODAY));
    assert.deepEqual(f(STATUS.NOT_STARTED), [a.id]);
    assert.deepEqual(f(STATUS.IN_PROGRESS), [b.id]);
    assert.deepEqual(f(STATUS.READY), [d.id]);
    assert.deepEqual(f(STATUS.CLOSED), [c.id]);
  });
  test('by "Overdue" (past day and not Closed only)', () => {
    assert.deepEqual(ids(filterEmployees(all, { status: "Overdue", department: "", search: "" }, TODAY)), [a.id]);
  });
  test("by department (exact)", () => {
    assert.deepEqual(
      ids(filterEmployees(all, { status: "", department: "Finance", search: "" }, TODAY)),
      [a.id, c.id],
    );
  });
  test("search is case-insensitive on name", () => {
    assert.deepEqual(ids(filterEmployees(all, { status: "", department: "", search: "bOLa" }, TODAY)), [b.id]);
  });
  test("search matches department too", () => {
    assert.deepEqual(ids(filterEmployees(all, { status: "", department: "", search: "hr" }, TODAY)), [d.id]);
  });
  test("search ignores surrounding whitespace", () => {
    assert.deepEqual(ids(filterEmployees(all, { status: "", department: "", search: "  chidi " }, TODAY)), [c.id]);
  });
  test("filters combine", () => {
    assert.deepEqual(
      ids(filterEmployees(all, { status: STATUS.CLOSED, department: "Finance", search: "chi" }, TODAY)),
      [c.id],
    );
    assert.deepEqual(
      ids(filterEmployees(all, { status: STATUS.CLOSED, department: "IT", search: "" }, TODAY)),
      [],
    );
  });
});

describe("normalizeEmployee", () => {
  test("a valid stored employee round-trips", () => {
    const e = closed();
    assert.deepEqual(normalizeEmployee(structuredClone(e)), e);
  });
  test("repairs partial records (spec)", () => {
    const n = normalizeEmployee({
      id: "p1",
      name: "Ada",
      department: "IT",
      exitType: "Sacked",
      lastWorkingDay: "2026-07-01",
      clearances: { it: true },
    });
    assert.ok(n);
    assert.equal(n.exitType, "Other");
    assert.deepEqual(n.clearances, {
      handover: false,
      manager: false,
      it: true,
      admin: false,
      finance: false,
      hr: false,
    });
    assert.deepEqual(n.finalPay, { amount: null, payDate: "", note: "" });
    assert.equal(typeof n.createdAt, "string");
    assert.ok(n.createdAt.length > 0);
  });
  test("bad stored amount becomes null (spec)", () => {
    const raw = structuredClone(closed());
    raw.finalPay.amount = "lots";
    assert.equal(normalizeEmployee(raw).finalPay.amount, null);
  });
  test("drops records with no name, no department, bad date or no id (spec)", () => {
    const base = structuredClone(make());
    for (const [field, value] of [
      ["name", "  "],
      ["department", ""],
      ["lastWorkingDay", "2026-02-30"],
      ["id", ""],
    ]) {
      assert.equal(normalizeEmployee({ ...base, [field]: value }), null, `${field}=${JSON.stringify(value)}`);
    }
  });
  test("junk values are rejected", () => {
    for (const junk of [null, undefined, 42, "str", [], {}, { id: "x" }, { name: "No id" }]) {
      assert.equal(normalizeEmployee(junk), null, `expected null for ${JSON.stringify(junk)}`);
    }
  });
});
