import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { STORAGE_KEY, loadEmployees, saveEmployees } from "../src/storage.js";
import { createEmployee, setClearance } from "../src/logic.js";

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
  };
}

function sample(id = "e1") {
  return createEmployee(
    { name: "Ada Obi", department: "Finance", exitType: "Resignation", lastWorkingDay: "2026-07-01" },
    { id, now: "2026-06-01T09:00:00.000Z" },
  );
}

describe("storage", () => {
  test("uses the contract key", () => {
    assert.equal(STORAGE_KEY, "offboarding-tracker.v1");
  });
  test("missing key -> []", () => {
    assert.deepEqual(loadEmployees(fakeStorage()), []);
  });
  test("invalid JSON -> [] without throwing", () => {
    assert.deepEqual(loadEmployees(fakeStorage({ [STORAGE_KEY]: "{not json" })), []);
  });
  test("non-array JSON -> []", () => {
    for (const v of ['{"a":1}', "42", '"text"', "null", "true"]) {
      assert.deepEqual(loadEmployees(fakeStorage({ [STORAGE_KEY]: v })), [], v);
    }
  });
  test("array with junk entries keeps only valid employees", () => {
    const good = setClearance(sample("good"), "it", true);
    const raw = JSON.stringify([null, 7, "x", {}, { id: "bad" }, good, [1, 2]]);
    const loaded = loadEmployees(fakeStorage({ [STORAGE_KEY]: raw }));
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].id, "good");
    assert.equal(loaded[0].clearances.it, true);
  });
  test("duplicate ids keep the first record (spec decision)", () => {
    const first = sample("dup");
    const second = { ...sample("dup"), name: "Second" };
    const loaded = loadEmployees(fakeStorage({ [STORAGE_KEY]: JSON.stringify([first, second]) }));
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, "Ada Obi");
  });
  test("getItem throwing -> []", () => {
    const storage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {},
    };
    assert.deepEqual(loadEmployees(storage), []);
  });
  test("save then load round-trips", () => {
    const s = fakeStorage();
    const list = [sample("a"), sample("b")];
    assert.equal(saveEmployees(list, s), true);
    assert.deepEqual(loadEmployees(s), list);
  });
  test("saveEmployees returns false when setItem throws", () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    assert.equal(saveEmployees([sample()], storage), false);
  });
});
