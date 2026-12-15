export const EXIT_TYPES = ["Resignation", "Termination", "End of Contract", "Other"];

export const CLEARANCES = [
  { key: "handover", label: "Handover" },
  { key: "manager", label: "Manager" },
  { key: "it", label: "IT" },
  { key: "admin", label: "Admin" },
  { key: "finance", label: "Finance" },
  { key: "hr", label: "HR" },
];

export const STATUS = {
  NOT_STARTED: "Not Started",
  IN_PROGRESS: "In Progress",
  READY: "Ready for Final Pay",
  CLOSED: "Closed",
};

export const DEFAULT_PAY_NOTE =
  "Final pay will be paid when salaries are paid, except where stated otherwise by Management.";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function pad(n) {
  return String(n).padStart(2, "0");
}

export function todayISO(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function isValidISODate(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function parseAmount(raw) {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) / 100 : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^₦\s*/, "").replace(/[,\s]/g, "");
  if (cleaned === "" || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

export function validateEmployeeInput(input) {
  const errors = {};
  const source = input || {};
  if (!cleanText(source.name)) errors.name = "Name is required.";
  if (!cleanText(source.department)) errors.department = "Department is required.";
  if (!EXIT_TYPES.includes(source.exitType)) errors.exitType = "Choose an exit type.";
  if (!source.lastWorkingDay) errors.lastWorkingDay = "Last working day is required.";
  else if (!isValidISODate(source.lastWorkingDay)) errors.lastWorkingDay = "Enter a valid date.";
  return { ok: Object.keys(errors).length === 0, errors };
}

function emptyClearances() {
  return Object.fromEntries(CLEARANCES.map(({ key }) => [key, false]));
}

export function createEmployee(input, { id, now }) {
  return {
    id: String(id),
    name: cleanText(input.name),
    department: cleanText(input.department),
    exitType: input.exitType,
    lastWorkingDay: input.lastWorkingDay,
    clearances: emptyClearances(),
    finalPay: { amount: null, payDate: "", note: "" },
    createdAt: (now instanceof Date ? now : new Date(now ?? Date.now())).toISOString(),
  };
}

export function normalizeEmployee(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = typeof raw.id === "string" || typeof raw.id === "number" ? String(raw.id) : "";
  const details = {
    name: cleanText(raw.name),
    department: cleanText(raw.department),
    exitType: EXIT_TYPES.includes(raw.exitType) ? raw.exitType : "Other",
    lastWorkingDay: raw.lastWorkingDay,
  };
  if (!id || !validateEmployeeInput(details).ok) return null;

  const storedClearances = raw.clearances && typeof raw.clearances === "object" ? raw.clearances : {};
  const clearances = Object.fromEntries(
    CLEARANCES.map(({ key }) => [key, storedClearances[key] === true]),
  );

  const pay = raw.finalPay && typeof raw.finalPay === "object" ? raw.finalPay : {};
  const finalPay = {
    amount: parseAmount(pay.amount),
    payDate: isValidISODate(pay.payDate) ? pay.payDate : "",
    note: typeof pay.note === "string" ? pay.note : "",
  };

  const created = new Date(raw.createdAt);
  const createdAt = Number.isNaN(created.getTime()) ? new Date().toISOString() : created.toISOString();

  return { id, ...details, clearances, finalPay, createdAt };
}

export function updateDetails(employee, details) {
  return {
    ...employee,
    name: cleanText(details.name),
    department: cleanText(details.department),
    exitType: details.exitType,
    lastWorkingDay: details.lastWorkingDay,
    clearances: { ...employee.clearances },
    finalPay: { ...employee.finalPay },
  };
}

export function setClearance(employee, key, done) {
  if (!CLEARANCES.some((c) => c.key === key)) return { ...employee };
  return {
    ...employee,
    clearances: { ...employee.clearances, [key]: done === true },
    finalPay: { ...employee.finalPay },
  };
}

export function setFinalPay(employee, { amount, payDate, note }) {
  return {
    ...employee,
    clearances: { ...employee.clearances },
    finalPay: {
      amount: parseAmount(amount),
      payDate: isValidISODate(payDate) ? payDate : "",
      note: typeof note === "string" ? note.trim() : "",
    },
  };
}

function doneCount(employee) {
  return CLEARANCES.filter(({ key }) => employee.clearances?.[key] === true).length;
}

export function isFullyCleared(employee) {
  return doneCount(employee) === CLEARANCES.length;
}

export function getStatus(employee) {
  const done = doneCount(employee);
  if (done === 0) return STATUS.NOT_STARTED;
  if (done < CLEARANCES.length) return STATUS.IN_PROGRESS;
  const pay = employee.finalPay || {};
  if (pay.amount !== null && pay.amount !== undefined && pay.payDate) return STATUS.CLOSED;
  return STATUS.READY;
}

export function isOverdue(employee, today) {
  if (!isValidISODate(employee.lastWorkingDay) || !isValidISODate(today)) return false;
  return employee.lastWorkingDay < today && getStatus(employee) !== STATUS.CLOSED;
}

export function summarize(employees, today) {
  const byStatus = Object.fromEntries(Object.values(STATUS).map((s) => [s, 0]));
  let fullyCleared = 0;
  let overdue = 0;
  let totalFinalPay = 0;
  for (const employee of employees) {
    byStatus[getStatus(employee)] += 1;
    if (isFullyCleared(employee)) fullyCleared += 1;
    if (isOverdue(employee, today)) overdue += 1;
    if (typeof employee.finalPay?.amount === "number") totalFinalPay += employee.finalPay.amount;
  }
  return {
    total: employees.length,
    fullyCleared,
    overdue,
    totalFinalPay: Math.round(totalFinalPay * 100) / 100,
    byStatus,
  };
}

export function filterEmployees(employees, { status = "", department = "", search = "" } = {}, today) {
  const query = cleanText(search).toLowerCase();
  return employees.filter((employee) => {
    if (status === "Overdue") {
      if (!isOverdue(employee, today)) return false;
    } else if (status && getStatus(employee) !== status) {
      return false;
    }
    if (department && employee.department !== department) return false;
    if (
      query &&
      !employee.name.toLowerCase().includes(query) &&
      !employee.department.toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });
}
