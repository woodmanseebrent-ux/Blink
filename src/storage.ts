import { defaultSettings, type AllocationRecord, type AppState, type Expense, type HoldingTransfer } from "./calculations/allocation";
import { allocatePay } from "./calculations/allocation";
import { cents } from "./calculations/money";
import { addDays, todayISO } from "./calculations/dates";

const STORAGE_KEY = "blink-app-state-v1";

export const createDefaultState = (): AppState => ({
  settings: defaultSettings(),
  expenses: [],
  allocations: [],
  holdingTransfers: [],
  preferences: { darkMode: false }
});

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const validateExpense = (value: unknown): value is Expense => {
  if (!isRecord(value)) return false;
  return (
    isString(value.id) &&
    isString(value.name) &&
    isNumber(value.amountCents) &&
    isString(value.nextDueDate) &&
    (value.type === "one-off" || value.type === "recurring") &&
    typeof value.active === "boolean" &&
    isRecord(value.recurrence)
  );
};

const validateAllocation = (value: unknown): value is AllocationRecord => {
  if (!isRecord(value)) return false;
  return (
    isString(value.id) &&
    isString(value.date) &&
    isNumber(value.payCents) &&
    isNumber(value.taxCents) &&
    isNumber(value.dailySpendingCents) &&
    isNumber(value.expensesCents) &&
    isNumber(value.investmentHoldingCents) &&
    Array.isArray(value.expenseBreakdown) &&
    Array.isArray(value.coveredDailyDates) &&
    isRecord(value.coveredExpenseDates) &&
    isString(value.completedAt)
  );
};

const validateHoldingTransfer = (value: unknown): value is HoldingTransfer => {
  if (!isRecord(value)) return false;
  return isString(value.id) && isString(value.date) && isNumber(value.cadCents);
};

export const validateState = (value: unknown): value is AppState => {
  if (!isRecord(value) || !isRecord(value.settings)) return false;
  const settings = value.settings;
  return (
    isNumber(settings.dailyBudgetCents) &&
    isNumber(settings.taxPercent) &&
    Array.isArray(settings.paydays) &&
    settings.paydays.length === 2 &&
    isRecord(settings.accountNames) &&
    settings.currency === "CAD" &&
    settings.futureCurrency === "AUD" &&
    settings.timezone === "America/Vancouver" &&
    Array.isArray(value.expenses) &&
    value.expenses.every(validateExpense) &&
    Array.isArray(value.allocations) &&
    value.allocations.every(validateAllocation) &&
    Array.isArray(value.holdingTransfers) &&
    value.holdingTransfers.every(validateHoldingTransfer) &&
    isRecord(value.preferences)
  );
};

export const loadState = (): AppState => {
  const fallback = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return validateState(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

export const saveState = (state: AppState): void => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
};

export const exportStateJson = (state: AppState): string => JSON.stringify(state, null, 2);

export const importStateJson = (raw: string): { ok: true; state: AppState } | { ok: false; error: string } => {
  try {
    const parsed = JSON.parse(raw);
    if (!validateState(parsed)) {
      return { ok: false, error: "The selected file is not a valid Blink backup." };
    }
    return { ok: true, state: parsed };
  } catch {
    return { ok: false, error: "The selected file could not be read as JSON." };
  }
};

export const exportLogCsv = (allocations: AllocationRecord[]): string => {
  const header = [
    "Date",
    "Pay",
    "Tax Reserve",
    "Daily Spending",
    "Expenses",
    "Investment Holding",
    "Completed At",
    "Shortfall",
    "Expense Breakdown"
  ];
  const rows = allocations.map((allocation) =>
    [
      allocation.date,
      allocation.payCents,
      allocation.taxCents,
      allocation.dailySpendingCents,
      allocation.expensesCents,
      allocation.investmentHoldingCents,
      allocation.completedAt,
      allocation.shortfall?.amountCents ?? 0,
      allocation.expenseBreakdown.map((item) => `${item.expenseName}:${item.amountCents}`).join(";")
    ].map(csvCell).join(",")
  );
  return [header.join(","), ...rows].join("\n");
};

const csvCell = (value: string | number): string => {
  const text = String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const downloadTextFile = (filename: string, text: string, type: string): void => {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

export const demoState = (): AppState => {
  const base = createDefaultState();
  const today = todayISO();
  base.expenses = [
    {
      id: "rent",
      name: "Rent",
      amountCents: cents("1550"),
      nextDueDate: addDays(today, 14),
      type: "recurring",
      recurrence: { kind: "weeks", every: 2 },
      active: true
    },
    {
      id: "course",
      name: "Course payment",
      amountCents: cents("1000"),
      nextDueDate: addDays(today, 35),
      type: "one-off",
      recurrence: { kind: "weeks", every: 5 },
      active: true
    },
    {
      id: "annual",
      name: "Annual renewal",
      amountCents: cents("600"),
      nextDueDate: addDays(today, 120),
      type: "recurring",
      recurrence: { kind: "years", every: 1 },
      active: true
    }
  ];
  base.holdingTransfers = [
    {
      id: "transfer-demo",
      date: today,
      cadCents: cents("500"),
      audCents: cents("560"),
      exchangeRate: "1.12",
      wiseFeeCents: cents("4.50")
    }
  ];
  const first = allocatePay(base, cents("5000"), today).record;
  const firstCompleted = { ...first, id: "demo-allocation-1", completedAt: `${today}T12:00:00-08:00` };
  const second = allocatePay({ ...base, allocations: [firstCompleted] }, cents("2200"), addDays(today, 14)).record;
  base.allocations = [
    { ...second, id: "demo-allocation-2", completedAt: `${addDays(today, 14)}T12:00:00-08:00` },
    firstCompleted
  ];
  return base;
};
