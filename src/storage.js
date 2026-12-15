import { normalizeEmployee } from "./logic.js";

export const STORAGE_KEY = "offboarding-tracker.v1";

export function loadEmployees(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    const employees = [];
    for (const item of parsed) {
      const employee = normalizeEmployee(item);
      if (employee && !seen.has(employee.id)) {
        seen.add(employee.id);
        employees.push(employee);
      }
    }
    return employees;
  } catch {
    return [];
  }
}

export function saveEmployees(employees, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(employees));
    return true;
  } catch {
    return false;
  }
}
