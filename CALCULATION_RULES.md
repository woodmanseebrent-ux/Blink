# Blink Calculation Rules

These rules document edge-case decisions used by the pure calculation engine.

## Money Input

- `allocatePay` accepts only positive integer cents.
- Zero, negative, fractional, `NaN`, and infinite pay values are invalid calculation inputs.
- UI parsing should convert user-entered currency text into integer cents before calling the engine.

## Daily Spending

- Each Daily Spending date has a target equal to the configured daily budget.
- Completed allocations store the amount funded for each spending date.
- A later payment funds only the remaining cents for any date in the current pay period.
- A date is not considered fully funded until completed allocations for that date reach the daily budget.
- Preview allocations do not affect future calculations because only completed allocation records are passed back into the engine.

## Expenses

- Expense funding is tracked per expense occurrence, identified by expense id and due date.
- For recurring expenses, the funding window starts one recurrence period before the occurrence due date.
- For one-off expenses, the funding window starts on the first completed allocation that contributes to that occurrence; if there is no completed contribution yet, it starts on the current pay date.
- Expense funding is stored by date amount. Later payments fund only the remaining target amount for dates in the current allocation period.
- Overdue expenses and expenses due inside the current allocation period are caught up immediately before Investment Holding receives money.
- When several expenses have the same due date, Blink keeps their existing order from the expenses list.
- Paused expenses are ignored. Deleted expenses are omitted from future calculations, while historical allocation records keep their old breakdowns.

## Rounding

- Percentage calculations round to the nearest cent.
- Daily and expense date funding uses cumulative rounding so a window of dates sums to the same rounded total as the equivalent daily-rate formula.
- The allocation engine always assigns any remainder after Tax, Daily Spending, and Expenses to Investment Holding.
- The total of Tax Reserve, Daily Spending, Expenses, and Investment Holding must equal the entered pay exactly.

## Investment Holding

- Estimated Holding can be negative if manually recorded transfers exceed completed Holding allocations.
- Negative Holding is an estimate from Blink records, not a live account balance.
