import {
  addDays,
  addMonths,
  compareDates,
  currentPayPeriod,
  daysBetween,
  eachDate,
  nextRegularPayday,
  type ISODate
} from "./dates";
import { calculatePercent, clampCents, roundRatio, sumCents, type Cents } from "./money";

export type Recurrence =
  | { kind: "weeks"; every: number }
  | { kind: "months"; every: 1 | 3 | 6 }
  | { kind: "years"; every: 1 };

export type Expense = {
  id: string;
  name: string;
  amountCents: Cents;
  nextDueDate: ISODate | string;
  type: "one-off" | "recurring";
  recurrence: Recurrence;
  active: boolean;
};

export type Settings = {
  dailyBudgetCents: Cents;
  taxPercent: number;
  paydays: [number, number];
  accountNames: {
    tax: string;
    daily: string;
    expenses: string;
    holding: string;
  };
  currency: "CAD";
  futureCurrency: "AUD";
  timezone: "America/Vancouver";
};

export type ExpenseContribution = {
  expenseId: string;
  expenseName: string;
  amountCents: Cents;
  dueDate: string;
  explanation: string;
};

export type AllocationRecord = {
  id: string;
  date: string;
  payCents: Cents;
  taxCents: Cents;
  dailySpendingCents: Cents;
  expensesCents: Cents;
  investmentHoldingCents: Cents;
  expenseBreakdown: ExpenseContribution[];
  coveredDailyDates: string[];
  coveredExpenseDates: Record<string, string[]>;
  dailyDateAllocations?: Record<string, Cents>;
  expenseDateAllocations?: Record<string, Record<string, Cents>>;
  shortfall?: Shortfall;
  completedAt: string;
};

export type HoldingTransfer = {
  id: string;
  date: string;
  cadCents: Cents;
  audCents?: Cents;
  exchangeRate?: string;
  wiseFeeCents?: Cents;
};

export type AppState = {
  settings: Settings;
  expenses: Expense[];
  allocations: AllocationRecord[];
  holdingTransfers: HoldingTransfer[];
  preferences: { darkMode: boolean };
};

export type DailySpendingResult = {
  amountCents: Cents;
  coveredDates: string[];
  dateNeeds: Record<string, Cents>;
  coveredRange: { start: string; end: string };
  nextPayday: string;
  explanation: string;
};

export type ExpensePlan = {
  expense: Expense;
  dueDate: string;
  periodStart: string;
  periodEnd: string;
  weeklySavingRateCents: Cents;
  desiredContributionCents: Cents;
  remainingCents: Cents;
  coveredDates: string[];
  dateNeeds: Record<string, Cents>;
};

export type Shortfall = {
  amountCents: Cents;
  message: string;
  underfundedExpenses: Array<{ expenseId: string; expenseName: string; amountCents: Cents }>;
};

export type AllocationResult = {
  payCents: Cents;
  date: string;
  taxCents: Cents;
  dailySpendingCents: Cents;
  expensesCents: Cents;
  investmentHoldingCents: Cents;
  totalAllocatedCents: Cents;
  isBalanced: boolean;
  expenseContributions: ExpenseContribution[];
  shortfall?: Shortfall;
  coveredRange: { start: string; end: string };
  explanations: Record<string, string>;
  record: AllocationRecord;
};

export const defaultSettings = (): Settings => ({
  dailyBudgetCents: 10_000,
  taxPercent: 20,
  paydays: [1, 15],
  accountNames: {
    tax: "Tax Reserve",
    daily: "Daily Spending",
    expenses: "Expenses",
    holding: "Investment Holding"
  },
  currency: "CAD",
  futureCurrency: "AUD",
  timezone: "America/Vancouver"
});

export const calculateTax = (payCents: Cents, taxPercent: number): Cents => calculatePercent(payCents, taxPercent);

const fundedDailyDateSet = (allocations: AllocationRecord[]): Set<string> =>
  new Set(allocations.flatMap((allocation) => allocation.coveredDailyDates ?? []));

const fundedDailyAmounts = (allocations: AllocationRecord[], settingsInput: Settings): Map<string, Cents> => {
  const funded = new Map<string, Cents>();
  for (const allocation of allocations) {
    if (allocation.dailyDateAllocations) {
      for (const [date, amount] of Object.entries(allocation.dailyDateAllocations)) {
        funded.set(date, (funded.get(date) ?? 0) + amount);
      }
    } else {
      for (const date of allocation.coveredDailyDates ?? []) {
        funded.set(date, (funded.get(date) ?? 0) + settingsInput.dailyBudgetCents);
      }
    }
  }
  return funded;
};

export const calculateDailySpending = (
  payDate: string,
  settingsInput: Settings,
  allocations: AllocationRecord[]
): DailySpendingResult => {
  const period = currentPayPeriod(payDate, settingsInput.paydays);
  const funded = fundedDailyDateSet(allocations);
  const fundedAmounts = fundedDailyAmounts(allocations, settingsInput);
  const candidateDates = eachDate(payDate, period.end);
  const coveredDates = candidateDates.filter((date) => !funded.has(date) || (fundedAmounts.get(date) ?? 0) < settingsInput.dailyBudgetCents);
  const dateNeeds = Object.fromEntries(
    coveredDates
      .map((date) => [date, clampCents(settingsInput.dailyBudgetCents - (fundedAmounts.get(date) ?? 0))] as const)
      .filter(([, amount]) => amount > 0)
  );

  return {
    amountCents: sumCents(Object.values(dateNeeds)),
    coveredDates,
    dateNeeds,
    coveredRange: { start: payDate, end: period.end },
    nextPayday: nextRegularPayday(payDate, settingsInput.paydays),
    explanation:
      coveredDates.length === 0
        ? "This spending period has already been funded by completed allocations."
        : `${coveredDates.length} calendar day${coveredDates.length === 1 ? "" : "s"} at the daily budget.`
  };
};

const recurrenceDays = (expense: Expense, referenceDate: string): number => {
  if (expense.recurrence.kind === "weeks") return expense.recurrence.every * 7;
  if (expense.recurrence.kind === "years") return daysBetween(addMonths(referenceDate, -12), referenceDate);
  return daysBetween(addMonths(referenceDate, -expense.recurrence.every), referenceDate);
};

const expenseOccurrenceKey = (expenseId: string, dueDate: string): string => `${expenseId}::${dueDate}`;

const alreadyContributed = (expenseId: string, dueDate: string, allocations: AllocationRecord[]): Cents =>
  sumCents(
    allocations.flatMap((allocation) =>
      allocation.expenseBreakdown
        .filter((item) => item.expenseId === expenseId && item.dueDate === dueDate)
        .map((item) => item.amountCents)
    )
  );

const fundedExpenseDateSet = (expenseId: string, dueDate: string, allocations: AllocationRecord[]): Set<string> => {
  const key = expenseOccurrenceKey(expenseId, dueDate);
  const funded = new Set<string>();

  for (const allocation of allocations) {
    const hasMatchingBreakdown = allocation.expenseBreakdown.some((item) => item.expenseId === expenseId && item.dueDate === dueDate);
    if (!hasMatchingBreakdown) continue;
    for (const date of allocation.coveredExpenseDates[key] ?? allocation.coveredExpenseDates[expenseId] ?? []) {
      funded.add(date);
    }
  }

  return funded;
};

const fundedExpenseAmounts = (expenseId: string, dueDate: string, allocations: AllocationRecord[]): Map<string, Cents> => {
  const key = expenseOccurrenceKey(expenseId, dueDate);
  const funded = new Map<string, Cents>();

  for (const allocation of allocations) {
    if (!allocation.expenseBreakdown.some((item) => item.expenseId === expenseId && item.dueDate === dueDate)) continue;
    const dateAllocations = allocation.expenseDateAllocations?.[key];
    if (dateAllocations) {
      for (const [date, amount] of Object.entries(dateAllocations)) {
        funded.set(date, (funded.get(date) ?? 0) + amount);
      }
    } else {
      for (const date of allocation.coveredExpenseDates[key] ?? allocation.coveredExpenseDates[expenseId] ?? []) {
        funded.set(date, Number.MAX_SAFE_INTEGER);
      }
    }
  }

  return funded;
};

const nextExpenseOccurrence = (expense: Expense, dueDate: string): string => {
  if (expense.recurrence.kind === "weeks") return addDays(dueDate, expense.recurrence.every * 7);
  if (expense.recurrence.kind === "years") return addMonths(dueDate, 12);
  return addMonths(dueDate, expense.recurrence.every);
};

const previousExpenseOccurrence = (expense: Expense, dueDate: string): string => {
  if (expense.recurrence.kind === "weeks") return addDays(dueDate, -expense.recurrence.every * 7);
  if (expense.recurrence.kind === "years") return addMonths(dueDate, -12);
  return addMonths(dueDate, -expense.recurrence.every);
};

const currentExpenseOccurrenceDueDate = (expense: Expense, payDate: string, allocations: AllocationRecord[]): string => {
  if (expense.type === "one-off") return expense.nextDueDate;

  let dueDate = expense.nextDueDate;
  let guard = 0;
  while (compareDates(dueDate, payDate) <= 0 && alreadyContributed(expense.id, dueDate, allocations) >= expense.amountCents) {
    dueDate = nextExpenseOccurrence(expense, dueDate);
    guard += 1;
    if (guard > 240) throw new Error(`Unable to resolve recurring expense occurrence for ${expense.name}`);
  }
  return dueDate;
};

const occurrenceFundingStart = (expense: Expense, dueDate: string, payDate: string, allocations: AllocationRecord[]): string => {
  if (expense.type === "recurring") return previousExpenseOccurrence(expense, dueDate);

  const priorDates = allocations
    .filter((allocation) => allocation.expenseBreakdown.some((item) => item.expenseId === expense.id && item.dueDate === dueDate))
    .map((allocation) => allocation.date)
    .sort(compareDates);

  return priorDates[0] ?? payDate;
};

const distributeAmountAcrossDates = (amountCents: Cents, dates: string[]): Record<string, Cents> => {
  if (amountCents <= 0 || dates.length === 0) return {};
  return Object.fromEntries(
    dates.map((date, index) => {
      const throughToday = roundRatio(amountCents * (index + 1), dates.length);
      const throughYesterday = roundRatio(amountCents * index, dates.length);
      return [date, throughToday - throughYesterday] as const;
    })
  );
};

const allocateAmountToNeeds = (amountCents: Cents, dateNeeds: Record<string, Cents>): Record<string, Cents> => {
  let remaining = amountCents;
  const allocations: Record<string, Cents> = {};
  for (const [date, need] of Object.entries(dateNeeds).sort(([a], [b]) => compareDates(a, b))) {
    if (remaining <= 0) break;
    const amount = Math.min(need, remaining);
    if (amount > 0) allocations[date] = amount;
    remaining -= amount;
  }
  return allocations;
};

export const calculateExpensePlan = (
  expense: Expense,
  payDate: string,
  allocations: AllocationRecord[],
  periodEnd = currentPayPeriod(payDate, defaultSettings().paydays).end
): ExpensePlan => {
  const dueDate = currentExpenseOccurrenceDueDate(expense, payDate, allocations);
  const remainingCents = clampCents(expense.amountCents - alreadyContributed(expense.id, dueDate, allocations));
  const recurrenceLength = Math.max(1, recurrenceDays(expense, dueDate));
  const weeklySavingRateCents = roundRatio(expense.amountCents * 7, recurrenceLength);
  const fundingEnd = compareDates(dueDate, periodEnd) <= 0 ? dueDate : periodEnd;
  const fundingStart = occurrenceFundingStart(expense, dueDate, payDate, allocations);
  const occurrenceDates = compareDates(fundingStart, addDays(dueDate, -1)) <= 0 ? eachDate(fundingStart, addDays(dueDate, -1)) : [payDate];
  const periodDates = compareDates(payDate, fundingEnd) <= 0 ? eachDate(payDate, fundingEnd).filter((date) => compareDates(date, dueDate) < 0) : [];
  const fundedDates = fundedExpenseDateSet(expense.id, dueDate, allocations);
  const fundedAmounts = fundedExpenseAmounts(expense.id, dueDate, allocations);
  const targetByDate = distributeAmountAcrossDates(expense.amountCents, occurrenceDates);
  const dateNeeds = Object.fromEntries(
    periodDates
      .map((date) => {
        const target = targetByDate[date] ?? 0;
        const fundedAmount = fundedAmounts.get(date) ?? (fundedDates.has(date) ? target : 0);
        return [date, clampCents(target - fundedAmount)] as const;
      })
      .filter(([, amount]) => amount > 0)
  );
  const coveredDates = Object.keys(dateNeeds);

  let desiredContributionCents = 0;
  if (remainingCents > 0) {
    if (compareDates(dueDate, periodEnd) <= 0) {
      desiredContributionCents = remainingCents;
    } else {
      desiredContributionCents = Math.min(remainingCents, sumCents(Object.values(dateNeeds)));
    }
  }

  return {
    expense,
    dueDate,
    periodStart: payDate,
    periodEnd: fundingEnd,
    weeklySavingRateCents,
    desiredContributionCents,
    remainingCents,
    coveredDates,
    dateNeeds
  };
};

export const calculateHoldingBalance = (state: AppState): Cents => {
  const allocated = sumCents(state.allocations.map((allocation) => allocation.investmentHoldingCents));
  const transferred = sumCents(state.holdingTransfers.map((transfer) => transfer.cadCents));
  return allocated - transferred;
};

const allocateFromRemaining = (remaining: Cents, desired: Cents): [Cents, Cents] => {
  const allocated = Math.min(Math.max(remaining, 0), Math.max(desired, 0));
  return [allocated, remaining - allocated];
};

export const allocatePay = (state: AppState, payCents: Cents, payDate: string): AllocationResult => {
  if (!Number.isFinite(payCents) || !Number.isInteger(payCents) || payCents <= 0) {
    throw new Error("Pay amount must be a positive integer number of cents.");
  }

  const taxNeed = calculateTax(payCents, state.settings.taxPercent);
  const dailyNeed = calculateDailySpending(payDate, state.settings, state.allocations);
  const period = currentPayPeriod(payDate, state.settings.paydays);
  const expensePlans = state.expenses
    .filter((expense) => expense.active)
    .map((expense) => calculateExpensePlan(expense, payDate, state.allocations, period.end))
    .filter((plan) => plan.desiredContributionCents > 0)
    .sort((a, b) => compareDates(a.dueDate, b.dueDate));

  const fullExpenseNeed = sumCents(expensePlans.map((plan) => plan.desiredContributionCents));
  const fullNeed = taxNeed + dailyNeed.amountCents + fullExpenseNeed;

  let remaining = payCents;
  const [taxCents, afterTax] = allocateFromRemaining(remaining, taxNeed);
  remaining = afterTax;
  const [dailySpendingCents, afterDaily] = allocateFromRemaining(remaining, dailyNeed.amountCents);
  remaining = afterDaily;

  const expenseContributions: ExpenseContribution[] = [];
  const coveredExpenseDates: Record<string, string[]> = {};
  const expenseDateAllocations: Record<string, Record<string, Cents>> = {};
  const underfundedExpenses: Shortfall["underfundedExpenses"] = [];

  for (const plan of expensePlans) {
    const [amountCents, afterExpense] = allocateFromRemaining(remaining, plan.desiredContributionCents);
    remaining = afterExpense;
    if (amountCents > 0) {
      expenseContributions.push({
        expenseId: plan.expense.id,
        expenseName: plan.expense.name,
        amountCents,
        dueDate: plan.dueDate,
        explanation: `For ${plan.expense.name}, due ${plan.dueDate}.`
      });
      const key = expenseOccurrenceKey(plan.expense.id, plan.dueDate);
      expenseDateAllocations[key] = allocateAmountToNeeds(amountCents, plan.dateNeeds);
      coveredExpenseDates[key] = Object.keys(expenseDateAllocations[key]);
    }
    if (amountCents < plan.desiredContributionCents) {
      underfundedExpenses.push({
        expenseId: plan.expense.id,
        expenseName: plan.expense.name,
        amountCents: plan.desiredContributionCents - amountCents
      });
    }
  }

  const expensesCents = sumCents(expenseContributions.map((item) => item.amountCents));
  const investmentHoldingCents = Math.max(0, remaining);
  const totalAllocatedCents = taxCents + dailySpendingCents + expensesCents + investmentHoldingCents;
  const shortAmount = Math.max(0, fullNeed - payCents);
  const shortfall =
    shortAmount > 0
      ? {
          amountCents: shortAmount,
          message: `This payment is short of fully funding the current plan.`,
          underfundedExpenses
        }
      : undefined;

  const dailyDateAllocations = allocateAmountToNeeds(dailySpendingCents, dailyNeed.dateNeeds);
  const priorDailyAmounts = fundedDailyAmounts(state.allocations, state.settings);
  const dailyDatesFunded = Object.entries(dailyDateAllocations)
    .filter(([date, amount]) => (priorDailyAmounts.get(date) ?? 0) + amount >= state.settings.dailyBudgetCents)
    .map(([date]) => date);

  const record: AllocationRecord = {
    id: cryptoId(),
    date: payDate,
    payCents,
    taxCents,
    dailySpendingCents,
    expensesCents,
    investmentHoldingCents,
    expenseBreakdown: expenseContributions,
    coveredDailyDates: dailyDatesFunded,
    coveredExpenseDates,
    dailyDateAllocations,
    expenseDateAllocations,
    shortfall,
    completedAt: new Date().toISOString()
  };

  return {
    payCents,
    date: payDate,
    taxCents,
    dailySpendingCents,
    expensesCents,
    investmentHoldingCents,
    totalAllocatedCents,
    isBalanced: totalAllocatedCents === payCents,
    expenseContributions,
    shortfall,
    coveredRange: dailyNeed.coveredRange,
    explanations: {
      tax: `${state.settings.taxPercent}% of pay.`,
      daily: dailyNeed.explanation,
      expenses: expenseContributions.length ? "Expenses are funded by due date order." : "No expense funding is needed for this allocation.",
      holding: "Everything left after higher priorities."
    },
    record
  };
};

export const cryptoId = (): string => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};
