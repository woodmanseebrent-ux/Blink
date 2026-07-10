import { describe, expect, it } from "vitest";
import {
  allocatePay,
  calculateDailySpending,
  calculateHoldingBalance,
  calculateTax,
  defaultSettings,
  type AllocationRecord,
  type AppState,
  type Expense,
  type Settings
} from "./allocation";
import { eachDate } from "./dates";
import { cents } from "./money";

const settings = (overrides: Partial<Settings> = {}): Settings => ({
  ...defaultSettings(),
  ...overrides
});

const state = (overrides: Partial<AppState> = {}): AppState => ({
  settings: settings(),
  expenses: [],
  allocations: [],
  holdingTransfers: [],
  preferences: { darkMode: false },
  ...overrides
});

const expense = (overrides: Partial<Expense>): Expense => ({
  id: "expense",
  name: "Expense",
  amountCents: cents("1000"),
  nextDueDate: "2026-08-05",
  type: "one-off",
  recurrence: { kind: "weeks", every: 5 },
  active: true,
  ...overrides
});

const completed = (record: AllocationRecord, id: string): AllocationRecord => ({
  ...record,
  id,
  completedAt: `${record.date}T12:00:00-08:00`
});

const expectBalanced = (result: ReturnType<typeof allocatePay>) => {
  expect(result.totalAllocatedCents).toBe(result.payCents);
  expect(result.isBalanced).toBe(true);
  expect(result.taxCents).toBeGreaterThanOrEqual(0);
  expect(result.dailySpendingCents).toBeGreaterThanOrEqual(0);
  expect(result.expensesCents).toBeGreaterThanOrEqual(0);
  expect(result.investmentHoldingCents).toBeGreaterThanOrEqual(0);
};

describe("adversarial daily spending coverage", () => {
  it("allocates expected Daily Spending for pay on the 1st and 15th", () => {
    expect(calculateDailySpending("2026-07-01", settings(), []).coveredDates).toEqual(eachDate("2026-07-01", "2026-07-14"));
    expect(calculateDailySpending("2026-07-15", settings(), []).coveredDates).toEqual(eachDate("2026-07-15", "2026-07-31"));
  });

  it("covers every possible off-cycle date without duplicating previously funded dates", () => {
    const dates = eachDate("2026-07-02", "2026-07-31").filter((date) => !date.endsWith("-15"));

    for (const payDate of dates) {
      const result = calculateDailySpending(payDate, settings(), []);
      const expectedEnd = payDate < "2026-07-15" ? "2026-07-14" : "2026-07-31";
      expect(result.coveredDates).toEqual(eachDate(payDate, expectedEnd));
      expect(result.amountCents).toBe(result.coveredDates.length * cents("100"));
    }
  });

  it("moves a second pay and multiple additional pays in one funded period past Daily Spending", () => {
    const first = completed(allocatePay(state(), cents("5000"), "2026-07-01").record, "first");
    const second = completed(allocatePay(state({ allocations: [first] }), cents("500"), "2026-07-04").record, "second");
    const third = allocatePay(state({ allocations: [second, first] }), cents("750"), "2026-07-10");

    expect(second.dailySpendingCents).toBe(0);
    expect(third.dailySpendingCents).toBe(0);
    expect(third.investmentHoldingCents).toBe(cents("600"));
    expectBalanced(third);
  });

  it("tracks partial Daily Spending funding across multiple small payments without double-counting cents", () => {
    const first = completed(allocatePay(state(), cents("50"), "2026-07-01").record, "first");
    const second = completed(allocatePay(state({ allocations: [first] }), cents("50"), "2026-07-01").record, "second");
    const third = allocatePay(state({ allocations: [second, first] }), cents("2000"), "2026-07-01");

    expect(first.dailySpendingCents).toBe(cents("40"));
    expect(second.dailySpendingCents).toBe(cents("40"));
    expect(third.dailySpendingCents).toBe(cents("1320"));
    expect(third.record.dailyDateAllocations?.["2026-07-01"]).toBe(cents("20"));
    expect(
      allocatePay(state({ allocations: [completed(third.record, "third"), second, first] }), cents("5000"), "2026-07-01")
        .dailySpendingCents
    ).toBe(0);
    expectBalanced(third);
  });

  it("handles February, leap years, 30-day months, 31-day months, and December-to-January", () => {
    expect(calculateDailySpending("2027-02-15", settings(), []).coveredDates).toHaveLength(14);
    expect(calculateDailySpending("2028-02-15", settings(), []).coveredDates).toHaveLength(15);
    expect(calculateDailySpending("2026-09-15", settings(), []).coveredDates).toHaveLength(16);
    expect(calculateDailySpending("2026-10-15", settings(), []).coveredDates).toHaveLength(17);
    expect(calculateDailySpending("2026-12-15", settings(), []).coveredRange).toEqual({ start: "2026-12-15", end: "2026-12-31" });
    expect(calculateDailySpending("2026-12-31", settings(), []).nextPayday).toBe("2027-01-01");
  });

  it("does not let unconfirmed previews affect future calculations", () => {
    const previewOnly = allocatePay(state(), cents("5000"), "2026-07-01");
    const next = allocatePay(state(), cents("5000"), "2026-07-04");

    expect(previewOnly.dailySpendingCents).toBe(cents("1400"));
    expect(next.dailySpendingCents).toBe(cents("1100"));
  });
});

describe("adversarial pay size and rounding", () => {
  it("rejects zero, negative, non-integer, and non-finite pay inputs", () => {
    expect(() => allocatePay(state(), 0, "2026-07-01")).toThrow("Pay amount must be a positive integer number of cents.");
    expect(() => allocatePay(state(), -1, "2026-07-01")).toThrow("Pay amount must be a positive integer number of cents.");
    expect(() => allocatePay(state(), 10.5, "2026-07-01")).toThrow("Pay amount must be a positive integer number of cents.");
    expect(() => allocatePay(state(), Number.NaN, "2026-07-01")).toThrow("Pay amount must be a positive integer number of cents.");
  });

  it("handles pay smaller than tax plus required budget, exactly equal, and much larger than required", () => {
    const small = allocatePay(state(), cents("100"), "2026-07-01");
    const exact = allocatePay(state(), cents("1750"), "2026-07-01");
    const large = allocatePay(state(), cents("20000"), "2026-07-01");

    expect(small.taxCents).toBe(cents("20"));
    expect(small.dailySpendingCents).toBe(cents("80"));
    expect(small.investmentHoldingCents).toBe(0);
    expect(exact.investmentHoldingCents).toBe(0);
    expect(large.investmentHoldingCents).toBe(cents("14600"));
    [small, exact, large].forEach(expectBalanced);
  });

  it("rounds percentage calculations and odd-cent daily budgets predictably", () => {
    expect(calculateTax(10_001, 12.345)).toBe(1_235);
    const oddBudgetState = state({ settings: settings({ dailyBudgetCents: 10_001 }) });
    const result = allocatePay(oddBudgetState, cents("5000"), "2026-07-01");

    expect(result.dailySpendingCents).toBe(140_014);
    expectBalanced(result);
  });
});

describe("adversarial expense funding", () => {
  it("fully catches up one-off expenses due in fewer than seven days or already overdue before Holding", () => {
    const dueSoon = allocatePay(state({ expenses: [expense({ id: "soon", name: "Soon", amountCents: cents("300"), nextDueDate: "2026-07-04" })] }), cents("5000"), "2026-07-01");
    const overdue = allocatePay(state({ expenses: [expense({ id: "late", name: "Late", amountCents: cents("300"), nextDueDate: "2026-06-20" })] }), cents("5000"), "2026-07-01");

    expect(dueSoon.expenseContributions[0].amountCents).toBe(cents("300"));
    expect(overdue.expenseContributions[0].amountCents).toBe(cents("300"));
    expectBalanced(dueSoon);
    expectBalanced(overdue);
  });

  it("funds a one-off expense due exactly five weeks away at the expected two-week contribution", () => {
    const result = allocatePay(state({ expenses: [expense({ id: "course", amountCents: cents("1000"), nextDueDate: "2026-08-05" })] }), cents("5000"), "2026-07-01");

    expect(result.expenseContributions[0].amountCents).toBe(cents("400"));
    expectBalanced(result);
  });

  it("orders several expenses due on the same date by stable insertion order and preserves the total", () => {
    const result = allocatePay(
      state({
        expenses: [
          expense({ id: "a", name: "A", amountCents: cents("100"), nextDueDate: "2026-07-10" }),
          expense({ id: "b", name: "B", amountCents: cents("200"), nextDueDate: "2026-07-10" }),
          expense({ id: "c", name: "C", amountCents: cents("300"), nextDueDate: "2026-07-10" })
        ]
      }),
      cents("3000"),
      "2026-07-01"
    );

    expect(result.expenseContributions.map((item) => item.expenseId)).toEqual(["a", "b", "c"]);
    expect(result.expensesCents).toBe(cents("600"));
    expectBalanced(result);
  });

  it("advances recurrence across month and year boundaries", () => {
    const monthly = expense({
      id: "month-end",
      name: "Month End",
      amountCents: cents("310"),
      nextDueDate: "2026-12-31",
      type: "recurring",
      recurrence: { kind: "months", every: 1 }
    });
    const annual = expense({
      id: "annual",
      name: "Annual",
      amountCents: cents("1200"),
      nextDueDate: "2026-12-31",
      type: "recurring",
      recurrence: { kind: "years", every: 1 }
    });
    const first = completed(allocatePay(state({ expenses: [monthly, annual] }), cents("10000"), "2026-12-15").record, "first");
    const second = allocatePay(state({ expenses: [monthly, annual], allocations: [first] }), cents("10000"), "2026-12-31");

    expect(second.expenseContributions.find((item) => item.expenseId === "month-end")?.dueDate).toBe("2027-01-31");
    expect(second.expenseContributions.find((item) => item.expenseId === "annual")?.dueDate).toBe("2027-12-31");
    expectBalanced(second);
  });

  it("ignores paused and deleted expenses", () => {
    const active = expense({ id: "active", name: "Active", amountCents: cents("100"), nextDueDate: "2026-07-10" });
    const paused = expense({ id: "paused", name: "Paused", amountCents: cents("999"), nextDueDate: "2026-07-10", active: false });
    const deletedByOmission = expense({ id: "deleted", name: "Deleted", amountCents: cents("999"), nextDueDate: "2026-07-10" });
    const result = allocatePay(state({ expenses: [active, paused] }), cents("5000"), "2026-07-01");

    expect(result.expenseContributions.map((item) => item.expenseId)).toEqual(["active"]);
    expect(result.expenseContributions.map((item) => item.expenseId)).not.toContain(deletedByOmission.id);
    expectBalanced(result);
  });

  it("restores future expense funding when a completed allocation is deleted", () => {
    const bill = expense({ id: "bill", name: "Bill", amountCents: cents("1000"), nextDueDate: "2026-08-05" });
    const first = completed(allocatePay(state({ expenses: [bill] }), cents("5000"), "2026-07-01").record, "first");
    const afterCompleted = allocatePay(state({ expenses: [bill], allocations: [first] }), cents("5000"), "2026-07-04");
    const afterDeleted = allocatePay(state({ expenses: [bill], allocations: [] }), cents("5000"), "2026-07-04");

    expect(afterCompleted.expenseContributions).toEqual([]);
    expect(afterDeleted.expenseContributions[0].amountCents).toBeGreaterThan(0);
    expectBalanced(afterDeleted);
  });

  it("rounds across multiple expenses without breaking total allocation", () => {
    const result = allocatePay(
      state({
        expenses: [
          expense({ id: "one", name: "One", amountCents: cents("333.33"), nextDueDate: "2026-08-03" }),
          expense({ id: "two", name: "Two", amountCents: cents("333.33"), nextDueDate: "2026-08-03" }),
          expense({ id: "three", name: "Three", amountCents: cents("333.34"), nextDueDate: "2026-08-03" })
        ]
      }),
      cents("5000.01"),
      "2026-07-01"
    );

    expect(result.expenseContributions).toHaveLength(3);
    expectBalanced(result);
  });

  it("does not fund any expense occurrence date twice across multiple additional payments", () => {
    const bill = expense({ id: "bill", name: "Bill", amountCents: cents("1000"), nextDueDate: "2026-08-05" });
    const first = completed(allocatePay(state({ expenses: [bill] }), cents("5000"), "2026-07-01").record, "first");
    const second = completed(allocatePay(state({ expenses: [bill], allocations: [first] }), cents("1000"), "2026-07-04").record, "second");
    const third = allocatePay(state({ expenses: [bill], allocations: [second, first] }), cents("1000"), "2026-07-10");

    const fundedDates = [...first.coveredExpenseDates["bill::2026-08-05"], ...(second.coveredExpenseDates["bill::2026-08-05"] ?? [])];
    expect(new Set(fundedDates).size).toBe(fundedDates.length);
    expect(third.expenseContributions).toEqual([]);
  });

  it("tracks partial expense funding by date amount instead of treating all dates as fully funded", () => {
    const bill = expense({ id: "bill", name: "Bill", amountCents: cents("1000"), nextDueDate: "2026-08-05" });
    const first = completed(allocatePay(state({ expenses: [bill] }), cents("1800"), "2026-07-01").record, "first");
    const second = allocatePay(state({ expenses: [bill], allocations: [first] }), cents("5000"), "2026-07-04");

    expect(first.expenseBreakdown[0].amountCents).toBe(cents("40"));
    expect(second.expenseContributions[0].amountCents).toBeGreaterThan(0);
    expect(second.expenseContributions[0].amountCents).toBeLessThan(cents("1000"));
    expectBalanced(second);
  });
});

describe("adversarial holding and history", () => {
  it("allows Investment Holding transfers larger than estimated balance and reports a negative estimate", () => {
    const first = completed(allocatePay(state(), cents("5000"), "2026-07-01").record, "first");
    const result = calculateHoldingBalance(
      state({
        allocations: [first],
        holdingTransfers: [{ id: "transfer", date: "2026-07-02", cadCents: cents("9999") }]
      })
    );

    expect(result).toBe(cents("-7399"));
  });

  it("keeps total allocation equal to entered pay across a range of realistic pays and dates", () => {
    const pays = [1, 2, 99, 10_001, cents("1234.57"), cents("5000"), cents("25000")];
    const dates = ["2026-01-01", "2026-02-15", "2026-03-31", "2026-07-04", "2026-12-31"];

    for (const pay of pays) {
      for (const date of dates) {
        expectBalanced(allocatePay(state(), pay, date));
      }
    }
  });
});
