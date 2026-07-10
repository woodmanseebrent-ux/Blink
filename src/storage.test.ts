import { describe, expect, it } from "vitest";
import { cents } from "./calculations/money";
import { allocatePay } from "./calculations/allocation";
import { createDefaultState, demoState, exportLogCsv, exportStateJson, importStateJson } from "./storage";

describe("local JSON app state", () => {
  it("exports and imports a validated structured backup", () => {
    const state = createDefaultState();
    state.settings.dailyBudgetCents = cents("125");
    state.expenses.push({
      id: "rent",
      name: "Rent",
      amountCents: cents("1550"),
      nextDueDate: "2026-07-15",
      type: "recurring",
      recurrence: { kind: "weeks", every: 2 },
      active: true
    });

    const imported = importStateJson(exportStateJson(state));
    expect(imported.ok).toBe(true);
    expect(imported.ok && imported.state.expenses[0].name).toBe("Rent");
    expect(imported.ok && imported.state.settings.dailyBudgetCents).toBe(cents("125"));
  });

  it("rejects invalid backup files before replacing existing data", () => {
    const imported = importStateJson(JSON.stringify({ settings: { dailyBudgetCents: "bad" } }));
    expect(imported.ok).toBe(false);
  });

  it("exports log CSV with expense breakdown detail", () => {
    const state = createDefaultState();
    state.expenses.push({
      id: "rent",
      name: "Rent",
      amountCents: cents("1550"),
      nextDueDate: "2026-07-15",
      type: "recurring",
      recurrence: { kind: "weeks", every: 2 },
      active: true
    });
    const allocation = allocatePay(state, cents("5000"), "2026-07-01").record;
    const csv = exportLogCsv([{ ...allocation, id: "allocation", completedAt: "2026-07-01T12:00:00-07:00" }]);

    expect(csv).toContain("Expense Breakdown");
    expect(csv).toContain("Rent:155000");
  });

  it("development demo data includes several completed allocations", () => {
    const state = demoState();
    expect(state.allocations.length).toBeGreaterThanOrEqual(2);
    expect(state.holdingTransfers).toHaveLength(1);
  });
});
