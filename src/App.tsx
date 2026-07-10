import { useEffect, useMemo, useState } from "react";
import {
  allocatePay,
  calculateHoldingBalance,
  cryptoId,
  type AllocationRecord,
  type AppState,
  type Expense,
  type HoldingTransfer,
  type Recurrence,
  type Settings
} from "./calculations/allocation";
import { nextRegularPayday, todayISO } from "./calculations/dates";
import { cents, formatCurrency } from "./calculations/money";
import {
  createDefaultState,
  demoState,
  downloadTextFile,
  exportLogCsv,
  exportStateJson,
  importStateJson,
  loadState,
  saveState
} from "./storage";

type Tab = "home" | "expenses" | "holding" | "log";

const nav: Array<{ id: Tab; label: string; icon: string }> = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "expenses", label: "Expenses", icon: "$" },
  { id: "holding", label: "Holding", icon: "⇄" },
  { id: "log", label: "Log", icon: "≡" }
];

const nowCompleted = (record: AllocationRecord): AllocationRecord => ({
  ...record,
  id: cryptoId(),
  completedAt: new Date().toISOString()
});

const parseMoneyInput = (value: string) => cents(value || "0");

function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [tab, setTab] = useState<Tab>("home");
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    saveState(state);
    document.documentElement.classList.toggle("dark", state.preferences.darkMode);
  }, [state]);

  const updateState = (updater: (current: AppState) => AppState) => setState((current) => updater(current));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">
        <header className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-blink-700 dark:text-teal-300">Blink - Brent Woodmansee</p>
            <h1 className="text-2xl font-semibold tracking-normal">Pay allocation</h1>
          </div>
          <button className="icon-button" aria-label="Settings" onClick={() => setSettingsOpen(true)}>
            ⚙
          </button>
        </header>

        {tab === "home" && <HomeScreen state={state} updateState={updateState} />}
        {tab === "expenses" && <ExpensesScreen state={state} updateState={updateState} />}
        {tab === "holding" && <HoldingScreen state={state} updateState={updateState} />}
        {tab === "log" && <LogScreen state={state} updateState={updateState} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto grid max-w-3xl grid-cols-4 gap-1 px-3">
          {nav.map((item) => (
            <button key={item.id} className={`nav-button ${tab === item.id ? "nav-button-active" : ""}`} onClick={() => setTab(item.id)}>
              <span className="text-lg">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {settingsOpen && <SettingsPanel state={state} setState={setState} onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

function HomeScreen({ state, updateState }: { state: AppState; updateState: (updater: (current: AppState) => AppState) => void }) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [preview, setPreview] = useState<ReturnType<typeof allocatePay> | null>(null);
  const [error, setError] = useState("");
  const nextPayday = nextRegularPayday(date, state.settings.paydays);
  const holdingBalance = calculateHoldingBalance(state);
  const upcomingExpenses = useMemo(
    () =>
      state.expenses
        .filter((expense) => expense.active)
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
        .slice(0, 3),
    [state.expenses]
  );
  const recent = state.allocations[0];

  const submit = () => {
    const payCents = parseMoneyInput(amount);
    if (payCents <= 0) {
      setError("Enter a pay amount greater than $0.00.");
      setPreview(null);
      return;
    }
    try {
      setPreview(allocatePay(state, payCents, date));
      setError("");
    } catch (allocationError) {
      setError(allocationError instanceof Error ? allocationError.message : "This pay amount could not be allocated.");
      setPreview(null);
    }
  };

  const complete = () => {
    if (!preview) return;
    const record = nowCompleted(preview.record);
    updateState((current) => ({ ...current, allocations: [record, ...current.allocations] }));
    setPreview(null);
    setAmount("");
  };

  return (
    <section className="space-y-4">
      <div className="summary-grid">
        <Summary label="Next payday" value={nextPayday} />
        <Summary label="Daily budget" value={formatCurrency(state.settings.dailyBudgetCents)} />
        <Summary label="Upcoming expenses" value={formatCurrency(upcomingExpenses.reduce((sum, expense) => sum + expense.amountCents, 0))} />
        <Summary label="Estimated holding" value={formatCurrency(holdingBalance)} />
      </div>

      <div className="panel">
        <h2 className="text-xl font-semibold">Allocate Pay</h2>
        <label className="field">
          <span>Pay amount</span>
          <input className="money-input" inputMode="decimal" placeholder="$0.00" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} />
        </label>
        <label className="field">
          <span>Date</span>
          <div className="flex gap-2">
            <input className="input flex-1" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            <button className="icon-button" aria-label="Use today" onClick={() => setDate(todayISO())}>
              ◴
            </button>
          </div>
        </label>
        <button className="primary-button w-full" onClick={submit}>
          Allocate Pay
        </button>
        {error && <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100">{error}</p>}
      </div>

      {preview && (
        <div className="panel space-y-4">
          {preview.shortfall && (
            <div className="warning space-y-2">
              This payment is {formatCurrency(preview.shortfall.amountCents)} short of fully funding the current plan.
              {preview.shortfall.underfundedExpenses.length > 0 && (
                <ul className="list-disc pl-5">
                  {preview.shortfall.underfundedExpenses.map((item) => (
                    <li key={item.expenseId}>
                      {item.expenseName} remains short by {formatCurrency(item.amountCents)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <AllocationRows state={state} result={preview} />
          <div className="rounded border border-slate-200 p-3 dark:border-slate-800">
            <h3 className="mb-2 font-semibold">Transfer instructions</h3>
            <ul className="space-y-1 text-sm">
              <li>Transfer {formatCurrency(preview.taxCents)} to {state.settings.accountNames.tax}</li>
              <li>Transfer {formatCurrency(preview.dailySpendingCents)} to {state.settings.accountNames.daily}</li>
              <li>Transfer {formatCurrency(preview.expensesCents)} to {state.settings.accountNames.expenses}</li>
              <li>Transfer {formatCurrency(preview.investmentHoldingCents)} to {state.settings.accountNames.holding}</li>
            </ul>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button className="primary-button" onClick={complete}>Mark Allocation Complete</button>
            <button className="secondary-button" onClick={() => setPreview(null)}>Edit Pay</button>
            <button className="secondary-button" onClick={() => { setPreview(null); setAmount(""); }}>Cancel</button>
          </div>
        </div>
      )}

      {recent && (
        <div className="panel">
          <h2 className="mb-2 text-lg font-semibold">Most recent allocation</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {recent.date}: {formatCurrency(recent.payCents)} allocated, with {formatCurrency(recent.investmentHoldingCents)} to Holding.
          </p>
        </div>
      )}
    </section>
  );
}

function AllocationRows({ state, result }: { state: AppState; result: ReturnType<typeof allocatePay> }) {
  const rows = [
    { name: state.settings.accountNames.tax, amount: result.taxCents, detail: result.explanations.tax },
    { name: state.settings.accountNames.daily, amount: result.dailySpendingCents, detail: result.explanations.daily },
    { name: state.settings.accountNames.expenses, amount: result.expensesCents, detail: result.explanations.expenses },
    { name: state.settings.accountNames.holding, amount: result.investmentHoldingCents, detail: result.explanations.holding }
  ];
  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <details key={row.name} className="allocation-row">
          <summary>
            <span className="min-w-0 pr-3">{row.name}</span>
            <strong className="shrink-0 tabular-nums">{formatCurrency(row.amount)}</strong>
          </summary>
          <p>{row.detail}</p>
          {row.name === state.settings.accountNames.expenses && result.expenseContributions.length > 0 && (
            <div className="mt-2 space-y-1">
              {result.expenseContributions.map((item) => (
                <div key={item.expenseId} className="flex justify-between text-sm">
                  <span>{item.expenseName}</span>
                  <span>{formatCurrency(item.amountCents)}</span>
                </div>
              ))}
            </div>
          )}
        </details>
      ))}
      <div className="flex justify-between border-t border-slate-200 pt-3 font-semibold dark:border-slate-800">
        <span>Total</span>
        <span>{formatCurrency(result.totalAllocatedCents)}</span>
      </div>
    </div>
  );
}

function ExpensesScreen({ state, updateState }: { state: AppState; updateState: (updater: (current: AppState) => AppState) => void }) {
  const [draft, setDraft] = useState({ name: "", amount: "", nextDueDate: todayISO(), type: "recurring", recurrence: "month", customWeeks: "5" });
  const [editingId, setEditingId] = useState<string | null>(null);
  const saveExpense = () => {
    const recurrence = recurrenceFromDraft(draft.recurrence, draft.customWeeks);
    const expense: Expense = {
      id: cryptoId(),
      name: draft.name || "Expense",
      amountCents: parseMoneyInput(draft.amount),
      nextDueDate: draft.nextDueDate,
      type: draft.type as Expense["type"],
      recurrence,
      active: true
    };
    updateState((current) => ({ ...current, expenses: [expense, ...current.expenses] }));
    setDraft({ name: "", amount: "", nextDueDate: todayISO(), type: "recurring", recurrence: "month", customWeeks: "5" });
  };

  return (
    <section className="space-y-4">
      <div className="panel space-y-3">
        <h2 className="text-xl font-semibold">Expenses</h2>
        <input className="input" aria-label="Expense name" placeholder="Name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        <input className="input" aria-label="Expense amount" inputMode="decimal" placeholder="Amount" value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} />
        <input className="input" aria-label="Expense due date" type="date" value={draft.nextDueDate} onChange={(event) => setDraft({ ...draft, nextDueDate: event.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <select className="input" aria-label="Expense type" value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value })}>
            <option value="one-off">One-off</option>
            <option value="recurring">Recurring</option>
          </select>
          <select className="input" aria-label="Expense recurrence" value={draft.recurrence} onChange={(event) => setDraft({ ...draft, recurrence: event.target.value })}>
            <option value="week">Every week</option>
            <option value="2weeks">Every 2 weeks</option>
            <option value="month">Every month</option>
            <option value="3months">Every 3 months</option>
            <option value="6months">Every 6 months</option>
            <option value="year">Every year</option>
            <option value="custom">Custom number of weeks</option>
          </select>
        </div>
        {draft.recurrence === "custom" && (
          <label className="field">
            <span>Custom weeks</span>
            <input className="input" type="number" min="1" value={draft.customWeeks} onChange={(event) => setDraft({ ...draft, customWeeks: event.target.value })} />
          </label>
        )}
        <button className="primary-button" onClick={saveExpense}>Add expense</button>
      </div>

      {state.expenses.length === 0 && (
        <div className="empty-state">
          <h3>No expenses yet</h3>
          <p>Add only the bills or one-off payments you want Blink to plan for.</p>
        </div>
      )}

      {state.expenses.map((expense) => (
        <ExpenseCard
          key={expense.id}
          expense={expense}
          isEditing={editingId === expense.id}
          onEdit={() => setEditingId(expense.id)}
          onCancelEdit={() => setEditingId(null)}
          updateState={updateState}
        />
      ))}
    </section>
  );
}

function recurrenceFromDraft(recurrence: string, customWeeks: string): Recurrence {
  return (
      recurrence === "week"
        ? { kind: "weeks", every: 1 }
        : recurrence === "2weeks"
          ? { kind: "weeks", every: 2 }
          : recurrence === "3months"
            ? { kind: "months", every: 3 }
            : recurrence === "6months"
              ? { kind: "months", every: 6 }
              : recurrence === "year"
                ? { kind: "years", every: 1 }
                : recurrence === "custom"
                  ? { kind: "weeks", every: Math.max(1, Number(customWeeks) || 1) }
                  : { kind: "months", every: 1 }
  );
}

function ExpenseCard({
  expense,
  isEditing,
  onEdit,
  onCancelEdit,
  updateState
}: {
  expense: Expense;
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  updateState: (updater: (current: AppState) => AppState) => void;
}) {
  const [editDraft, setEditDraft] = useState({
    name: expense.name,
    amount: String(expense.amountCents / 100),
    nextDueDate: expense.nextDueDate
  });

  const saveEdit = () => {
    updateState((current) => ({
      ...current,
      expenses: current.expenses.map((item) =>
        item.id === expense.id
          ? {
              ...item,
              name: editDraft.name || "Expense",
              amountCents: parseMoneyInput(editDraft.amount),
              nextDueDate: editDraft.nextDueDate
            }
          : item
      )
    }));
    onCancelEdit();
  };

  return (
    <div className="panel">
      {isEditing ? (
        <div className="space-y-3">
          <input className="input" aria-label={`Edit ${expense.name} name`} value={editDraft.name} onChange={(event) => setEditDraft({ ...editDraft, name: event.target.value })} />
          <input className="input" aria-label={`Edit ${expense.name} amount`} inputMode="decimal" value={editDraft.amount} onChange={(event) => setEditDraft({ ...editDraft, amount: event.target.value })} />
          <input className="input" aria-label={`Edit ${expense.name} due date`} type="date" value={editDraft.nextDueDate} onChange={(event) => setEditDraft({ ...editDraft, nextDueDate: event.target.value })} />
          <div className="flex gap-2">
            <button className="primary-button" onClick={saveEdit}>Save expense</button>
            <button className="secondary-button" onClick={onCancelEdit}>Cancel edit</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="font-semibold">{expense.name}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {formatCurrency(expense.amountCents)} due {expense.nextDueDate}
            </p>
            <p className="text-xs uppercase tracking-wide text-slate-500">{expense.active ? "Active" : "Paused"}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <button className="small-button" onClick={onEdit}>Edit</button>
            <button className="small-button" onClick={() => updateState((current) => ({ ...current, expenses: current.expenses.map((item) => item.id === expense.id ? { ...item, active: !item.active } : item) }))}>
              {expense.active ? "Pause" : "Resume"}
            </button>
            {expense.type === "one-off" && (
              <button className="small-button" onClick={() => updateState((current) => ({ ...current, expenses: current.expenses.filter((item) => item.id !== expense.id) }))}>
                Complete
              </button>
            )}
            <button className="small-button danger" onClick={() => confirm("Delete this expense?") && updateState((current) => ({ ...current, expenses: current.expenses.filter((item) => item.id !== expense.id) }))}>
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function HoldingScreen({ state, updateState }: { state: AppState; updateState: (updater: (current: AppState) => AppState) => void }) {
  const [draft, setDraft] = useState({ date: todayISO(), cad: "", aud: "", rate: "", fee: "" });
  const allocated = state.allocations.reduce((sum, allocation) => sum + allocation.investmentHoldingCents, 0);
  const transferred = state.holdingTransfers.reduce((sum, transfer) => sum + transfer.cadCents, 0);
  const balance = calculateHoldingBalance(state);
  const addTransfer = () => {
    const transfer: HoldingTransfer = {
      id: cryptoId(),
      date: draft.date,
      cadCents: parseMoneyInput(draft.cad),
      audCents: draft.aud ? parseMoneyInput(draft.aud) : undefined,
      exchangeRate: draft.rate || undefined,
      wiseFeeCents: draft.fee ? parseMoneyInput(draft.fee) : undefined
    };
    updateState((current) => ({ ...current, holdingTransfers: [transfer, ...current.holdingTransfers] }));
    setDraft({ date: todayISO(), cad: "", aud: "", rate: "", fee: "" });
  };
  return (
    <section className="space-y-4">
      <div className="summary-grid">
        <Summary label="Allocated" value={formatCurrency(allocated)} />
        <Summary label="Transferred" value={formatCurrency(transferred)} />
        <Summary label="Estimated waiting" value={formatCurrency(balance)} />
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300">Estimated balance is based on Blink records, not a live bank balance.</p>
      <div className="panel space-y-3">
        <h2 className="text-xl font-semibold">Record transfer out</h2>
        <input className="input" type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
        <input className="input" inputMode="decimal" placeholder="CAD amount" value={draft.cad} onChange={(event) => setDraft({ ...draft, cad: event.target.value })} />
        <input className="input" inputMode="decimal" placeholder="AUD received (optional)" value={draft.aud} onChange={(event) => setDraft({ ...draft, aud: event.target.value })} />
        <input className="input" placeholder="Exchange rate (optional)" value={draft.rate} onChange={(event) => setDraft({ ...draft, rate: event.target.value })} />
        <input className="input" inputMode="decimal" placeholder="Wise fee (optional)" value={draft.fee} onChange={(event) => setDraft({ ...draft, fee: event.target.value })} />
        <button className="primary-button" onClick={addTransfer}>Record transfer</button>
      </div>
      <RecordList title="Recent Holding allocations" records={state.allocations.slice(0, 5).map((item) => `${item.date}: ${formatCurrency(item.investmentHoldingCents)}`)} />
      <RecordList title="Recent transfers out" records={state.holdingTransfers.slice(0, 5).map((item) => `${item.date}: ${formatCurrency(item.cadCents)}`)} />
    </section>
  );
}

function LogScreen({ state, updateState }: { state: AppState; updateState: (updater: (current: AppState) => AppState) => void }) {
  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button className="secondary-button" onClick={() => downloadTextFile("blink-log.csv", exportLogCsv(state.allocations), "text/csv")}>Export CSV</button>
        <button className="secondary-button danger" onClick={() => confirm("Clear the entire allocation log?") && updateState((current) => ({ ...current, allocations: [] }))}>Clear log</button>
      </div>
      {state.allocations.length === 0 && (
        <div className="empty-state">
          <h2>No completed allocations</h2>
          <p>Completed pay allocations will appear here after you mark them complete.</p>
        </div>
      )}
      {state.allocations.map((allocation) => (
        <details key={allocation.id} className="panel">
          <summary className="flex cursor-pointer justify-between gap-3">
            <span>{allocation.date}</span>
            <strong>{formatCurrency(allocation.payCents)}</strong>
          </summary>
          <div className="mt-3 space-y-2 text-sm">
            <p>Tax: {formatCurrency(allocation.taxCents)}</p>
            <p>Daily Spending: {formatCurrency(allocation.dailySpendingCents)}</p>
            <p>Expenses: {formatCurrency(allocation.expensesCents)}</p>
            <p>Investment Holding: {formatCurrency(allocation.investmentHoldingCents)}</p>
            {allocation.shortfall && <p className="text-amber-700 dark:text-amber-300">Shortfall: {formatCurrency(allocation.shortfall.amountCents)}</p>}
            {allocation.expenseBreakdown.map((item) => (
              <p key={item.expenseId}>{item.expenseName}: {formatCurrency(item.amountCents)}</p>
            ))}
            <button className="small-button danger" onClick={() => confirm("Delete this log entry?") && updateState((current) => ({ ...current, allocations: current.allocations.filter((item) => item.id !== allocation.id) }))}>
              Delete entry
            </button>
          </div>
        </details>
      ))}
    </section>
  );
}

function SettingsPanel({ state, setState, onClose }: { state: AppState; setState: (state: AppState) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(state);
  const save = () => {
    setState(draft);
    onClose();
  };
  const importFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = importStateJson(String(reader.result));
      if (result.ok) {
        setDraft(result.state);
        setState(result.state);
        onClose();
      } else {
        alert(result.error);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="settings-backdrop" role="presentation">
      <div className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="settings-title" className="text-xl font-semibold">Settings</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close settings">×</button>
        </div>
        <div className="space-y-3">
          <label className="field"><span>Daily budget</span><input className="input" value={draft.settings.dailyBudgetCents / 100} onChange={(event) => setDraft({ ...draft, settings: { ...draft.settings, dailyBudgetCents: cents(event.target.value) } })} /></label>
          <label className="field"><span>Tax percentage</span><input className="input" type="number" value={draft.settings.taxPercent} onChange={(event) => setDraft({ ...draft, settings: { ...draft.settings, taxPercent: Number(event.target.value) } })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="field"><span>Payday 1</span><input className="input" type="number" value={draft.settings.paydays[0]} onChange={(event) => setDraft({ ...draft, settings: { ...draft.settings, paydays: [Number(event.target.value), draft.settings.paydays[1]] } })} /></label>
            <label className="field"><span>Payday 2</span><input className="input" type="number" value={draft.settings.paydays[1]} onChange={(event) => setDraft({ ...draft, settings: { ...draft.settings, paydays: [draft.settings.paydays[0], Number(event.target.value)] } })} /></label>
          </div>
          {(["tax", "daily", "expenses", "holding"] as const).map((key) => (
            <label className="field" key={key}>
              <span>{accountLabel(key)}</span>
              <input className="input" value={draft.settings.accountNames[key]} onChange={(event) => setDraft({ ...draft, settings: { ...draft.settings, accountNames: { ...draft.settings.accountNames, [key]: event.target.value } } })} />
            </label>
          ))}
          <div className="rounded border border-slate-200 p-3 text-sm dark:border-slate-800">
            <p>Currency: CAD. Future investment currency: AUD. Timezone: America/Vancouver.</p>
            <p className="mt-2">Blink data is stored only on this device. Export a backup before clearing browser data, removing the app or changing devices.</p>
            <p className="mt-2">Different devices do not automatically share Blink data.</p>
            <p className="mt-2">Install on iPhone: open the production Blink URL in Safari, tap Share, select Add to Home Screen, confirm the name Blink, tap Add, then open Blink from the new Home Screen icon.</p>
            <p className="mt-2">Use the installed Home Screen version consistently so the same local browser storage is used.</p>
          </div>
          <label className="toggle-row"><input className="toggle-checkbox" type="checkbox" checked={draft.preferences.darkMode} onChange={(event) => setDraft({ ...draft, preferences: { darkMode: event.target.checked } })} /> Dark mode</label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button className="secondary-button" onClick={() => downloadTextFile("blink-backup.json", exportStateJson(state), "application/json")}>Export backup</button>
            <label className="secondary-button cursor-pointer text-center">Import backup<input className="hidden" type="file" accept="application/json" onChange={(event) => importFile(event.target.files?.[0])} /></label>
            <button className="secondary-button danger" onClick={() => confirm("Clear allocation log?") && setDraft({ ...draft, allocations: [] })}>Clear allocation log</button>
            <button className="secondary-button danger" onClick={() => confirm("Clear all Blink data?") && setState(createDefaultState())}>Clear all app data</button>
            {import.meta.env.DEV && <button className="secondary-button" onClick={() => setState(demoState())}>Load example data</button>}
          </div>
          <button className="primary-button w-full" onClick={save}>Save settings</button>
        </div>
      </div>
    </div>
  );
}

function accountLabel(key: keyof Settings["accountNames"]): string {
  return {
    tax: "Tax account name",
    daily: "Daily account name",
    expenses: "Expenses account name",
    holding: "Holding account name"
  }[key];
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function RecordList({ title, records }: { title: string; records: string[] }) {
  return (
    <div className="panel">
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      {records.length === 0 ? <p className="text-sm text-slate-500">No records yet.</p> : records.map((record) => <p className="text-sm" key={record}>{record}</p>)}
    </div>
  );
}

export default App;
