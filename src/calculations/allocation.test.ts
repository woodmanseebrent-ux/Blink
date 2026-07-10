import { describe, expect, it } from "vitest";
import {
  allocatePay,
  calculateDailySpending,
  calculateExpensePlan,
  calculateTax,
  defaultSettings,
  type AppState,
  type Expense,
  type Settings
} from "./allocation";
import { cents, formatCurrency } from "./money";

const settings: Settings = defaultSettings();

const baseState = (overrides: Partial<AppState> = {}): AppState => ({
  settings,
  expenses: [],
  allocations: [],
  holdingTransfers: [],
  preferences: { darkMode: false },
  ...overrides
});

const expense = (overrides: Partial<Expense>): Expense => ({
  id: "expense-1",
  name: "Course payment",
  amountCents: cents("1000"),
  nextDueDate: "2026-08-05",
  type: "one-off",
  recurrence: { kind: "weeks", every: 5 },
  active: true,
  ...overrides
});

describe("money helpers", () => {
  it("parses and formats CAD using integer cents", () => {
    expect(cents("1,234.5")).toBe(123450);
    expect(cents("$0.09")).toBe(9);
    expect(formatCurrency(123456)).toBe("$1,234.56");
  });
});

describe("tax calculation", () => {
  it("calculates the default 20 percent tax rate and rounds odd cents", () => {
    expect(calculateTax(cents("5000"), 20)).toBe(cents("1000"));
    expect(calculateTax(10001, 20)).toBe(2000);
  });
});

describe("daily spending calculation", () => {
  it("covers the 1st through the 14th for pay entered on the 1st", () => {
    const result = calculateDailySpending("2026-07-01", settings, []);
    expect(result.amountCents).toBe(cents("1400"));
    expect(result.coveredDates).toHaveLength(14);
    expect(result.coveredRange).toEqual({ start: "2026-07-01", end: "2026-07-14" });
  });

  it("covers the 15th through month end for pay entered on the 15th", () => {
    expect(calculateDailySpending("2026-07-15", settings, []).amountCents).toBe(cents("1700"));
    expect(calculateDailySpending("2026-06-15", settings, []).amountCents).toBe(cents("1600"));
  });

  it("handles 28-day February, leap-year February, 30-day months, and 31-day months", () => {
    expect(calculateDailySpending("2027-02-15", settings, []).amountCents).toBe(cents("1400"));
    expect(calculateDailySpending("2028-02-15", settings, []).amountCents).toBe(cents("1500"));
    expect(calculateDailySpending("2026-04-15", settings, []).amountCents).toBe(cents("1600"));
    expect(calculateDailySpending("2026-05-15", settings, []).amountCents).toBe(cents("1700"));
  });

  it("allocates remaining days for off-cycle income", () => {
    const result = calculateDailySpending("2026-07-04", settings, []);
    expect(result.amountCents).toBe(cents("1100"));
    expect(result.coveredRange).toEqual({ start: "2026-07-04", end: "2026-07-14" });
  });

  it("does not duplicate dates already funded by completed allocations", () => {
    const first = allocatePay(baseState(), cents("5000"), "2026-07-01");
    const completed = [{ ...first.record, id: "a1", completedAt: "2026-07-01T12:00:00-07:00" }];
    const second = calculateDailySpending("2026-07-04", settings, completed);
    expect(second.amountCents).toBe(0);
    expect(second.coveredDates).toEqual([]);
  });

  it("handles year boundary calculations", () => {
    const result = calculateDailySpending("2026-12-15", settings, []);
    expect(result.coveredRange).toEqual({ start: "2026-12-15", end: "2026-12-31" });
    expect(result.nextPayday).toBe("2027-01-01");
  });
});

describe("expense calculations", () => {
  it("calculates a one-off $1,000 expense due in five weeks with a $200 weekly rate", () => {
    const plan = calculateExpensePlan(expense({ nextDueDate: "2026-08-05" }), "2026-07-01", []);
    expect(plan.weeklySavingRateCents).toBe(cents("200"));
  });

  it("funds roughly two weeks for a one-off expense over the current allocation period", () => {
    const result = allocatePay(
      baseState({ expenses: [expense({ id: "course", nextDueDate: "2026-08-05" })] }),
      cents("5000"),
      "2026-07-01"
    );
    expect(result.expenseContributions[0].amountCents).toBe(cents("400"));
  });

  it("does not duplicate one-off expense dates already funded in the same period", () => {
    const course = expense({ id: "course", nextDueDate: "2026-08-05" });
    const first = allocatePay(baseState({ expenses: [course] }), cents("5000"), "2026-07-01").record;
    const second = allocatePay(
      baseState({ expenses: [course], allocations: [{ ...first, id: "first", completedAt: "2026-07-01T12:00:00-07:00" }] }),
      cents("5000"),
      "2026-07-04"
    );

    expect(second.expenseContributions).toEqual([]);
    expect(second.investmentHoldingCents).toBe(cents("4000"));
  });

  it("uses exact final expense contribution by the due date", () => {
    const course = expense({ id: "course", nextDueDate: "2026-07-15" });
    const prior = {
      ...allocatePay(baseState({ expenses: [course] }), cents("5000"), "2026-07-01").record,
      expenseBreakdown: [
        {
          expenseId: "course",
          expenseName: "Course payment",
          amountCents: cents("999.99"),
          dueDate: "2026-07-15",
          explanation: "Previously allocated."
        }
      ]
    };
    const final = allocatePay(
      baseState({ expenses: [course], allocations: [{ ...prior, id: "prior", completedAt: "2026-07-01T12:00:00-07:00" }] }),
      cents("5000"),
      "2026-07-15"
    );
    const funded = prior.expenseBreakdown[0].amountCents + final.expenseContributions[0].amountCents;
    expect(funded).toBe(cents("1000"));
  });

  it("calculates recurring expenses every two weeks", () => {
    const rent = expense({
      id: "rent",
      name: "Rent",
      amountCents: cents("1550"),
      nextDueDate: "2026-07-15",
      type: "recurring",
      recurrence: { kind: "weeks", every: 2 }
    });
    const plan = calculateExpensePlan(rent, "2026-07-01", []);
    expect(plan.weeklySavingRateCents).toBe(cents("775"));
  });

  it("advances recurring expenses to the next occurrence after the current occurrence is funded", () => {
    const rent = expense({
      id: "rent",
      name: "Rent",
      amountCents: cents("1550"),
      nextDueDate: "2026-07-15",
      type: "recurring",
      recurrence: { kind: "weeks", every: 2 }
    });
    const first = allocatePay(baseState({ expenses: [rent] }), cents("5000"), "2026-07-01").record;
    const second = allocatePay(
      baseState({ expenses: [rent], allocations: [{ ...first, id: "first", completedAt: "2026-07-01T12:00:00-07:00" }] }),
      cents("5000"),
      "2026-07-15"
    );

    expect(first.expenseBreakdown[0].dueDate).toBe("2026-07-15");
    expect(second.expenseContributions[0].dueDate).toBe("2026-07-29");
    expect(second.expenseContributions[0].amountCents).toBe(cents("1550"));
  });

  it("calculates monthly recurring expenses using calendar dates", () => {
    const insurance = expense({
      id: "insurance",
      name: "Insurance",
      amountCents: cents("310"),
      nextDueDate: "2026-03-31",
      type: "recurring",
      recurrence: { kind: "months", every: 1 }
    });
    const result = allocatePay(baseState({ expenses: [insurance] }), cents("5000"), "2026-03-15");
    expect(result.expenseContributions[0].amountCents).toBeGreaterThan(cents("160"));
    expect(result.expenseContributions[0].amountCents).toBeLessThanOrEqual(cents("310"));
  });

  it("prioritizes expenses by due date and reports underfunded expenses when pay is short", () => {
    const result = allocatePay(
      baseState({
        expenses: [
          expense({ id: "later", name: "Later", amountCents: cents("500"), nextDueDate: "2026-08-15" }),
          expense({ id: "soon", name: "Soon", amountCents: cents("500"), nextDueDate: "2026-07-10" })
        ]
      }),
      cents("1800"),
      "2026-07-01"
    );
    expect(result.expenseContributions[0].expenseId).toBe("soon");
    expect(result.shortfall?.amountCents).toBeGreaterThan(0);
    expect(result.shortfall?.underfundedExpenses.map((item) => item.expenseId)).toContain("later");
  });
});

describe("allocation engine", () => {
  it("allocates every cent and sends the remainder to Investment Holding", () => {
    const result = allocatePay(baseState(), cents("5000"), "2026-07-01");
    expect(result.taxCents).toBe(cents("1000"));
    expect(result.dailySpendingCents).toBe(cents("1400"));
    expect(result.expensesCents).toBe(0);
    expect(result.investmentHoldingCents).toBe(cents("2600"));
    expect(result.totalAllocatedCents).toBe(cents("5000"));
    expect(result.isBalanced).toBe(true);
  });

  it("sets Investment Holding to zero when higher priorities use the entire payment", () => {
    const result = allocatePay(baseState(), cents("1500"), "2026-07-01");
    expect(result.investmentHoldingCents).toBe(0);
    expect(result.totalAllocatedCents).toBe(cents("1500"));
    expect(result.shortfall?.amountCents).toBe(cents("200"));
  });

  it("keeps total allocations equal to pay for odd-cent inputs", () => {
    const result = allocatePay(baseState(), cents("1234.57"), "2026-07-01");
    expect(result.totalAllocatedCents).toBe(cents("1234.57"));
    expect(result.isBalanced).toBe(true);
  });

  it("recalculates future funding when a log entry is deleted", () => {
    const first = allocatePay(baseState(), cents("5000"), "2026-07-01").record;
    const withLog = baseState({ allocations: [{ ...first, id: "kept", completedAt: "2026-07-01T12:00:00-07:00" }] });
    expect(allocatePay(withLog, cents("5000"), "2026-07-04").dailySpendingCents).toBe(0);
    expect(allocatePay(baseState({ allocations: [] }), cents("5000"), "2026-07-04").dailySpendingCents).toBe(cents("1100"));
  });

  it("uses stable Vancouver date strings without UTC day shifting", () => {
    const result = allocatePay(baseState(), cents("5000"), "2026-01-01");
    expect(result.coveredRange).toEqual({ start: "2026-01-01", end: "2026-01-14" });
    expect(settings.timezone).toBe("America/Vancouver");
  });
});
