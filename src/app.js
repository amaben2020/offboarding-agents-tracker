import {
  EXIT_TYPES,
  CLEARANCES,
  STATUS,
  DEFAULT_PAY_NOTE,
  todayISO,
  parseAmount,
  validateEmployeeInput,
  createEmployee,
  updateDetails,
  setClearance,
  setFinalPay,
  getStatus,
  isOverdue,
  summarize,
  filterEmployees,
} from "./logic.js";
import { loadEmployees, saveEmployees } from "./storage.js";

const STATUS_CLASS = {
  [STATUS.NOT_STARTED]: "status-not-started",
  [STATUS.IN_PROGRESS]: "status-in-progress",
  [STATUS.READY]: "status-ready",
  [STATUS.CLOSED]: "status-closed",
};

const money = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
const amountInputFormat = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

const els = {
  form: document.getElementById("employee-form"),
  formTitle: document.getElementById("form-title"),
  save: document.getElementById("save-employee"),
  cancel: document.getElementById("cancel-edit"),
  exitType: document.getElementById("f-exitType"),
  departmentOptions: document.getElementById("department-options"),
  statTotal: document.getElementById("stat-total"),
  statCleared: document.getElementById("stat-cleared"),
  statOverdue: document.getElementById("stat-overdue"),
  statFinalPay: document.getElementById("stat-final-pay"),
  filterStatus: document.getElementById("filter-status"),
  filterDepartment: document.getElementById("filter-department"),
  search: document.getElementById("search"),
  list: document.getElementById("employee-list"),
  empty: document.getElementById("empty-state"),
  storageWarning: document.getElementById("storage-warning"),
};

let employees = loadEmployees();
let editingId = null;
const payDrafts = new Map();
const AMOUNT_ERROR = "Enter a valid amount of 0 or more, e.g. 1,250,000.";

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "text") node.textContent = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

function option(value, label = value) {
  return el("option", { value, text: label });
}

function formatDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return shortDate.format(new Date(y, m - 1, d));
}

function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function persist() {
  els.storageWarning.hidden = saveEmployees(employees);
}

function replaceEmployee(updated) {
  employees = employees.map((e) => (e.id === updated.id ? updated : e));
  persist();
  render();
}

function departments() {
  return [...new Set(employees.map((e) => e.department))].sort((a, b) => a.localeCompare(b));
}

function setupStaticOptions() {
  els.exitType.append(option("", "Select exit type"), ...EXIT_TYPES.map((t) => option(t)));
  els.filterStatus.append(
    option("", "All statuses"),
    ...Object.values(STATUS).map((s) => option(s)),
    option("Overdue"),
  );
}

function renderDepartmentOptions() {
  const list = departments();
  const current = els.filterDepartment.value;
  els.filterDepartment.replaceChildren(option("", "All departments"), ...list.map((d) => option(d)));
  els.filterDepartment.value = list.includes(current) ? current : "";
  els.departmentOptions.replaceChildren(...list.map((d) => option(d)));
}

function renderStats(today) {
  const stats = summarize(employees, today);
  els.statTotal.textContent = String(stats.total);
  els.statCleared.textContent = String(stats.fullyCleared);
  els.statOverdue.textContent = String(stats.overdue);
  els.statFinalPay.textContent = money.format(stats.totalFinalPay);
}

function renderClearances(employee) {
  const items = CLEARANCES.map(({ key, label }) => {
    const done = employee.clearances[key];
    const checkbox = el("input", { type: "checkbox", checked: done, dataset: { clearance: key } });
    const state = el("span", { className: `clearance-state${done ? " done" : ""}`, text: done ? "Done" : "Pending" });
    return el("li", {}, [el("label", { className: "clearance" }, [checkbox, el("span", { text: label }), state])]);
  });
  return el("div", {}, [el("h3", { text: "Clearance checklist" }), el("ul", { className: "clearances" }, items)]);
}

function payField(labelText, input, wide = false) {
  const id = `${input.name}-${Math.random().toString(36).slice(2, 8)}`;
  input.id = id;
  return el("div", { className: `field${wide ? " field-wide" : ""}` }, [el("label", { htmlFor: id, text: labelText }), input]);
}

function renderFinalPay(employee) {
  const { amount, payDate, note } = employee.finalPay;
  const draft = payDrafts.get(employee.id);
  const summary = el("p", { className: "pay-summary" });
  summary.append(
    el("strong", { text: "Final pay: " }),
    amount === null ? "Not entered" : money.format(amount),
    payDate ? ` · Pay date: ${formatDate(payDate)}` : "",
  );
  const customNote = note ? el("p", { className: "pay-summary", text: `Management note: ${note}` }) : null;

  const amountInput = el("input", {
    name: "amount",
    type: "text",
    inputMode: "decimal",
    className: "hr-input",
    placeholder: "e.g. 1,250,000",
    value: draft ? draft.amount : amount === null ? "" : amountInputFormat.format(amount),
    autocomplete: "off",
  });
  const dateInput = el("input", { name: "payDate", type: "date", className: "hr-input", value: draft ? draft.payDate : payDate });
  const noteInput = el("textarea", {
    name: "note",
    className: "hr-input",
    rows: 2,
    value: draft ? draft.note : note,
    maxLength: 500,
    placeholder: "Management override (optional)",
  });
  const error = el("p", { className: "error", dataset: { errorFor: "amount" }, text: draft?.error ?? "" });
  if (draft?.error) amountInput.setAttribute("aria-invalid", "true");
  const saveButton = el("button", { type: "button", className: "btn btn-primary btn-small", text: "Save final pay", dataset: { action: "save-pay" } });

  const form = el("div", { className: "pay-form" }, [
    payField("Final pay (NGN)", amountInput),
    payField("Pay date", dateInput),
    payField("Management note (optional)", noteInput, true),
    error,
    el("div", { className: "pay-actions" }, [saveButton]),
  ]);

  return el("div", {}, [
    el("h3", { text: "Final pay" }),
    el("p", { className: "pay-note", text: DEFAULT_PAY_NOTE }),
    summary,
    customNote,
    form,
  ]);
}

function renderEmployee(employee, today) {
  const status = getStatus(employee);
  const overdue = isOverdue(employee, today);

  const badges = el("div", { className: "badges" }, [
    el("span", { className: `badge ${STATUS_CLASS[status]}`, text: status, dataset: { status } }),
    overdue ? el("span", { className: "badge badge-overdue", text: "Overdue", dataset: { overdue: "" } }) : null,
  ]);

  const head = el("div", { className: "employee-head" }, [
    el("div", {}, [
      el("p", { className: "employee-name", text: employee.name }),
      el("p", {
        className: "employee-meta",
        text: `${employee.department} · ${employee.exitType} · Last working day: ${formatDate(employee.lastWorkingDay)}`,
      }),
    ]),
    badges,
  ]);

  const editButton = el("button", { type: "button", className: "btn btn-small", text: "Edit details", dataset: { action: "edit" } });

  return el("li", { className: `employee${overdue ? " is-overdue" : ""}`, dataset: { employeeId: employee.id } }, [
    head,
    el("div", { className: "employee-body" }, [renderClearances(employee), renderFinalPay(employee)]),
    el("div", { className: "employee-foot" }, [editButton]),
  ]);
}

function render() {
  const today = todayISO();
  renderStats(today);
  renderDepartmentOptions();

  const visible = filterEmployees(
    employees,
    { status: els.filterStatus.value, department: els.filterDepartment.value, search: els.search.value },
    today,
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  els.list.replaceChildren(...visible.map((e) => renderEmployee(e, today)));
  els.empty.hidden = visible.length > 0;
  els.empty.textContent = employees.length === 0 ? "No employees yet. Add one above." : "No employees match these filters.";
}

function readForm() {
  const data = new FormData(els.form);
  return {
    name: String(data.get("name") ?? ""),
    department: String(data.get("department") ?? ""),
    exitType: String(data.get("exitType") ?? ""),
    lastWorkingDay: String(data.get("lastWorkingDay") ?? ""),
  };
}

function showFormErrors(errors) {
  for (const field of ["name", "department", "exitType", "lastWorkingDay"]) {
    const message = errors[field] || "";
    els.form.querySelector(`[data-error-for="${field}"]`).textContent = message;
    const input = els.form.elements[field];
    if (message) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }
}

function resetForm() {
  editingId = null;
  els.form.reset();
  showFormErrors({});
  els.formTitle.textContent = "Add employee";
  els.save.textContent = "Add employee";
  els.cancel.hidden = true;
}

function startEdit(employee) {
  editingId = employee.id;
  const fields = els.form.elements;
  fields.name.value = employee.name;
  fields.department.value = employee.department;
  fields.exitType.value = employee.exitType;
  fields.lastWorkingDay.value = employee.lastWorkingDay;
  showFormErrors({});
  els.formTitle.textContent = `Edit ${employee.name}`;
  els.save.textContent = "Save changes";
  els.cancel.hidden = false;
  els.form.scrollIntoView({ behavior: "smooth", block: "start" });
  fields.name.focus({ preventScroll: true });
}

function onSubmit(event) {
  event.preventDefault();
  const input = readForm();
  const { ok, errors } = validateEmployeeInput(input);
  showFormErrors(errors);
  if (!ok) {
    const firstInvalid = Object.keys(errors)[0];
    els.form.elements[firstInvalid]?.focus();
    return;
  }

  const existing = editingId && employees.find((e) => e.id === editingId);
  if (existing) {
    employees = employees.map((e) => (e.id === existing.id ? updateDetails(e, input) : e));
  } else {
    employees = [...employees, createEmployee(input, { id: newId(), now: new Date() })];
  }
  persist();
  resetForm();
  render();
}

function readPayFields(card) {
  return {
    amount: card.querySelector('[name="amount"]').value,
    payDate: card.querySelector('[name="payDate"]').value,
    note: card.querySelector('[name="note"]').value,
  };
}

function savePay(card, employee) {
  const fields = readPayFields(card);
  const amountInput = card.querySelector('[name="amount"]');

  const amount = parseAmount(fields.amount);
  if (fields.amount.trim() !== "" && amount === null) {
    payDrafts.set(employee.id, { ...fields, error: AMOUNT_ERROR });
    card.querySelector('[data-error-for="amount"]').textContent = AMOUNT_ERROR;
    amountInput.setAttribute("aria-invalid", "true");
    amountInput.focus();
    return;
  }
  const { payDate, note } = fields;
  payDrafts.delete(employee.id);
  replaceEmployee(setFinalPay(employee, { amount, payDate, note }));
}

function onListClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const card = button.closest("[data-employee-id]");
  const employee = employees.find((e) => e.id === card?.dataset.employeeId);
  if (!employee) return;

  if (button.dataset.action === "edit") startEdit(employee);
  else if (button.dataset.action === "save-pay") savePay(card, employee);
}

function onListInput(event) {
  if (!event.target.matches('[name="amount"], [name="payDate"], [name="note"]')) return;
  const card = event.target.closest("[data-employee-id]");
  if (!card) return;
  const id = card.dataset.employeeId;
  const draft = readPayFields(card);
  const previous = payDrafts.get(id);
  if (previous?.error && previous.amount === draft.amount) {
    draft.error = previous.error;
  } else {
    card.querySelector('[data-error-for="amount"]').textContent = "";
    card.querySelector('[name="amount"]').removeAttribute("aria-invalid");
  }
  payDrafts.set(id, draft);
}

function onListChange(event) {
  const checkbox = event.target.closest("input[data-clearance]");
  if (!checkbox) return;
  const card = checkbox.closest("[data-employee-id]");
  const employee = employees.find((e) => e.id === card?.dataset.employeeId);
  if (!employee) return;
  replaceEmployee(setClearance(employee, checkbox.dataset.clearance, checkbox.checked));
}

setupStaticOptions();
els.form.addEventListener("submit", onSubmit);
els.cancel.addEventListener("click", resetForm);
els.list.addEventListener("click", onListClick);
els.list.addEventListener("input", onListInput);
els.list.addEventListener("change", onListInput);
els.list.addEventListener("change", onListChange);
for (const control of [els.filterStatus, els.filterDepartment]) control.addEventListener("change", render);
els.search.addEventListener("input", render);
render();
