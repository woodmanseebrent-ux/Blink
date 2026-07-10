# Blink — Personal Pay Allocation App

Build a complete mobile-first Progressive Web App called **Blink**.

Blink is a simple personal finance tool made for one person. It is not a commercial product and does not need enterprise architecture, user accounts, a backend server or complicated security features.

The app’s main purpose is to answer:

> I just received this amount of money. Exactly how much should I transfer into each account?

The normal workflow should be:

1. Open Blink.
2. Enter the amount of pay received.
3. Press **Allocate Pay**.
4. See exactly how much to transfer into each account.
5. Mark the allocation as completed.
6. Close the app.

The interface must be clean, fast and designed primarily for use on an iPhone saved to the Home Screen.

Before writing code:

1. Inspect the current project directory.
2. Create a concise implementation plan in `PLAN.md`.
3. Build the application in logical stages.
4. Run the linter, type checker, tests and production build.
5. Fix errors before declaring the work complete.
6. Do not stop after creating a mock-up or scaffold.

# 1. Technical requirements

Use a simple static frontend architecture:

* React
* TypeScript
* Vite
* Tailwind CSS
* A lightweight component library if useful
* Vitest for calculation tests
* Vite PWA support

Do not use:

* Next.js
* Supabase
* Firebase
* A backend server
* A database
* Authentication
* Login screens
* Bank connections
* Wise API connections
* Cloud synchronization
* Analytics
* Advertising

The application should be deployable as a static website using Vercel, Netlify or GitHub Pages.

Use:

* Currency: CAD
* Future investment currency: AUD
* Timezone: America/Vancouver
* Date format appropriate for Canada
* Integer cents for all money calculations

Never use floating-point arithmetic directly for currency calculations.

# 2. Local data storage

Store all application data locally on the device.

Use browser local storage to store one structured JSON application state containing:

* Settings
* Expenses
* Completed allocation records
* Investment holding transfers
* App preferences

No financial data should be sent to a server.

The app must continue to remember its information after being closed and reopened.

Provide:

* Export all data as a JSON backup file
* Import data from a JSON backup file
* Clear allocation log
* Clear all app data
* Confirmation before destructive actions

Validate imported files before replacing existing data.

Explain in Settings that deleting the browser data or removing the app may erase locally stored information unless a backup has been exported.

# 3. Account structure

Each pay entry is allocated between four destinations:

1. Tax Reserve
2. Daily Spending
3. Expenses
4. Investment Holding

These account names can be changed in Settings, but these are the defaults.

The normal allocation priority is:

1. Tax Reserve
2. Daily Spending
3. Expenses
4. Investment Holding

Every cent of the entered pay must be allocated.

The total of the four allocations must always exactly match the pay entered.

# 4. Main Home screen

The Home screen must remain extremely simple.

The primary card should contain:

* Heading: `Allocate Pay`
* Large pay amount input
* Date defaulting to today
* Small calendar button for changing the date
* Main button: `Allocate Pay`

The pay amount should be the only required input.

Do not require account balances, spending records or expense updates during normal use.

After pressing **Allocate Pay**, show four clear allocation rows:

* Tax Reserve
* Daily Spending
* Expenses
* Investment Holding

Each row should display:

* Account name
* Exact transfer amount
* Short explanation
* Expandable detailed breakdown

Example:

| Destination        | Transfer |
| ------------------ | -------: |
| Tax Reserve        |   $1,000 |
| Daily Spending     |   $1,400 |
| Expenses           |   $1,375 |
| Investment Holding |   $1,225 |
| Total              |   $5,000 |

Below the result, show simple instructions:

* Transfer $1,000 to Tax Reserve
* Transfer $1,400 to Daily Spending
* Transfer $1,375 to Expenses
* Transfer $1,225 to Investment Holding

Provide these buttons:

* `Mark Allocation Complete`
* `Edit Pay`
* `Cancel`

Only completed allocations should affect future calculations.

A preview that is cancelled must not be stored or counted.

# 5. Tax calculation

Tax is a simple percentage of every pay entry.

Default tax rate:

`20%`

Formula:

`tax allocation = pay amount × tax percentage`

Allow the tax percentage to be changed in Settings.

Do not implement:

* Tax brackets
* Deductions
* Credits
* Tax filing
* Contractor expense calculations
* Complex tax estimates

Round the tax allocation to the nearest cent.

# 6. Daily Spending calculation

The default daily spending budget is:

`$100 per calendar day`

The user is normally paid on:

* The 1st of each month
* The 15th of each month

The two normal spending periods are:

* 1st through 14th
* 15th through the final day of the month

Examples at $100 per day:

* 1st through 14th: $1,400
* 15th through the 30th: $1,600
* 15th through the 31st: $1,700
* February 15th through February 28th: $1,400
* February 15th through February 29th: $1,500

When pay is entered on the 1st or 15th, calculate the number of calendar days until the next regular payday.

Include the date the pay is received and exclude the next payday.

Examples:

* Pay entered July 1 covers July 1 through July 14
* Pay entered July 15 covers July 15 through July 31

Formula:

`daily spending allocation = number of covered days × daily budget`

## Income entered on another day

The app must also work when pay is entered on another date.

When income is entered off-cycle:

* Determine the current normal spending period.
* Check whether that spending period has already been funded by a completed allocation.
* If it has already been fully funded, allocate $0 to Daily Spending.
* If it has not been funded, allocate enough for the remaining calendar days until the next regular payday.

Example:

* Pay entered July 4
* Next regular payday is July 15
* Covered dates are July 4 through July 14
* Eleven calendar days are covered
* At $100 per day, the Daily Spending allocation is $1,100

Do not allocate the same calendar days twice.

Track which spending dates have already been funded through completed allocations.

If additional income is entered during a spending period that is already funded, that additional income should move past Daily Spending and continue to Expenses and Investment Holding.

## Rollover limitation

The app does not track purchases or connect to the bank.

Therefore, it cannot know:

* How much has actually been spent
* The real balance of the Daily Spending account
* How much unused budget remains
* The real amount available today

Do not show a fake or estimated `Available Today` amount.

Unused Daily Spending money will remain in the actual bank account and roll over naturally.

Blink only calculates planned transfers.

# 7. Simple Expenses system

Create an Expenses section.

Keep expense creation very simple.

Every expense should contain:

* Name
* Amount
* Next due date
* One-off or recurring
* Active or paused

For recurring expenses, also show one small recurrence control:

* Every week
* Every 2 weeks
* Every month
* Every 3 months
* Every 6 months
* Every year
* Custom number of weeks

Do not require categories, notes, account numbers, merchants, receipt uploads or complicated rules.

## One-off expense calculation

For a one-off expense, divide the amount evenly across the remaining time before its due date.

Display a simple weekly saving rate.

Example:

* Expense amount: $1,000
* Due in five weeks
* Weekly saving rate: $200

When calculating a pay allocation, fund the number of weeks or partial weeks covered by that pay period.

Use an exact daily rate internally:

`daily expense rate = remaining expense amount ÷ remaining calendar days`

Then calculate:

`expense contribution = daily expense rate × calendar days covered by this allocation`

Use integer-cent rounding and adjust the final contribution so the exact expense amount is reached by its due date.

Example:

* Weekly saving rate: $200
* Current pay allocation covers two weeks
* Expense contribution from this pay: approximately $400

## Recurring expense calculation

For a recurring expense, spread the amount evenly across its recurrence period.

Example:

* Expense: $1,000 every five weeks
* Weekly saving rate: $200

Example:

* Expense: $1,550 every two weeks
* Weekly saving rate: $775

Use actual calendar dates internally instead of assuming every month has four weeks.

For monthly recurring expenses, calculate the next due date using calendar months.

For an expense that repeats monthly:

* Create the next occurrence after the current occurrence is completed or passes its due date.
* Begin funding the next occurrence over the next recurrence period.

## Expense funding state

Track how much Blink has already allocated to each expense occurrence.

The app does not know the real bank account balance. It only tracks what it previously instructed the user to transfer.

Do not fund the same expense dates twice.

If an additional pay is entered during a period where the expected expense contribution has already been funded, do not repeat it.

If an expense is behind schedule, catch it up before sending money to Investment Holding.

Order expense funding by:

1. Earliest due date
2. Later due dates

Provide a detailed breakdown showing how much of the Expenses allocation is intended for each expense.

Example:

| Expense        | Contribution |
| -------------- | -----------: |
| Rent           |         $775 |
| Insurance      |         $120 |
| Course payment |         $200 |
| Total Expenses |       $1,095 |

## Expense controls

Allow the user to:

* Add expense
* Edit expense
* Pause expense
* Resume expense
* Delete expense
* Mark a one-off expense as completed
* Change its amount
* Change its due date

Deleting or changing an expense should not silently modify old completed allocation records.

Historical records should continue showing what the app recommended at that time.

# 8. Investment Holding

Everything left after Tax, Daily Spending and Expenses goes into Investment Holding.

Formula:

`investment holding = pay - tax - daily spending - expenses`

Investment Holding represents CAD waiting to be:

1. Sent to Wise
2. Converted to AUD
3. Sent to Australia
4. Invested

The app does not need to perform any transfer or currency conversion.

Create a simple Investment Holding section showing:

* Total amount Blink has allocated to Investment Holding
* Amount recorded as transferred out
* Estimated amount still waiting
* Recent Investment Holding allocations
* Recent transfers out

Allow the user to record a transfer manually with:

* Date
* CAD amount transferred
* Optional AUD amount received
* Optional exchange rate
* Optional Wise fee

Only the date and CAD amount should be required.

Formula:

`estimated holding balance = completed holding allocations - recorded transfers out`

Clearly label this as an estimated balance based on Blink’s records, not a live bank balance.

# 9. Insufficient pay

If the entered pay is not enough to cover all planned allocations, use this priority:

1. Tax
2. Daily Spending
3. Expenses ordered by due date
4. Investment Holding

Investment Holding should be zero whenever the higher-priority requirements use the entire pay.

Never create negative allocations.

Show a clear warning:

`This payment is $420 short of fully funding the current plan.`

Show which expenses remain underfunded.

The total allocated must still exactly match the entered pay.

# 10. Allocation Log

Create a simple Log section containing every completed pay allocation.

Each log entry should contain:

* Date
* Pay amount
* Tax allocation
* Daily Spending allocation
* Expenses allocation
* Investment Holding allocation
* Expense breakdown
* Any shortfall warning
* Date and time the record was completed

Allow each entry to be expanded.

Do not require a database.

Store the log as part of the local JSON application data.

Provide:

* Delete individual log entry
* Clear entire log
* Confirmation before deletion
* Export log as CSV
* Export all app data as JSON

If a completed entry is deleted, recalculate the relevant planned funding state so future allocations do not continue counting the deleted contribution.

# 11. App navigation

Use a mobile bottom navigation bar with four sections:

* Home
* Expenses
* Holding
* Log

Place Settings behind a small gear button in the Home screen header.

Respect the iPhone safe area at the bottom.

On larger screens, adapt the layout cleanly without making it feel like a desktop administration dashboard.

# 12. Home screen summary

Keep the main Home screen simple.

Above or below the Allocate Pay card, show a compact summary containing:

* Next regular payday
* Daily budget setting
* Upcoming expense amount
* Estimated Investment Holding balance

Do not show:

* Live bank balances
* Available Today
* Spending charts
* Net worth
* Investment performance
* Credit scores
* Unnecessary graphs

Below the main card, show the most recent completed allocation.

Detailed expense calculations should remain inside expandable sections.

# 13. Settings

Settings should contain:

* Daily budget
* Tax percentage
* Regular paydays
* Account names
* Currency
* Timezone
* Export backup
* Import backup
* Clear allocation log
* Clear all app data
* Install on iPhone instructions

Default settings:

* Daily budget: $100
* Tax percentage: 20%
* Payday 1: 1st
* Payday 2: 15th
* Currency: CAD
* Future currency: AUD
* Timezone: America/Vancouver

# 14. Visual design

The app should feel polished but very simple.

Use:

* Mobile-first layout
* Large readable currency amounts
* Clear typography
* Large touch targets
* Generous spacing
* Neutral background
* One restrained accent colour
* Subtle borders
* Minimal shadows
* Clear success and warning states
* Smooth but limited animations
* Light and dark mode
* Expandable detail sections

Avoid:

* Dense tables on mobile
* Excessive gradients
* Glassmorphism
* Large decorative charts
* Multiple competing colours
* Financial jargon
* Oversized dashboard cards
* An obviously AI-generated design
* Desktop-style administration panels

The main allocation result should be understandable in a few seconds.

# 15. Progressive Web App requirements

Make Blink installable from Safari onto an iPhone Home Screen.

Implement:

* Web app manifest
* App name: Blink
* Short name: Blink
* Standalone display mode
* Correct theme and background colours
* Portrait-friendly layout
* Apple touch icon
* 192px icon
* 512px icon
* Maskable icon
* `viewport-fit=cover`
* iPhone safe-area support
* No horizontal overflow
* Standalone app appearance
* Static application-shell caching
* Offline access to the installed application

Create a simple original Blink app icon.

When offline:

* Allow the user to view locally stored data.
* Allow calculations and local writes because all app data is stored locally.
* Do not show unnecessary network error messages.

Add simple instructions in Settings explaining:

1. Open Blink in Safari.
2. Tap the Share button.
3. Tap Add to Home Screen.
4. Open Blink from the new Home Screen icon.

# 16. Calculation architecture

Keep all financial calculations separate from React components.

Create pure TypeScript functions for:

* Tax calculation
* Payday period calculation
* Daily Spending calculation
* One-off expense contribution calculation
* Recurring expense calculation
* Expense shortfall calculation
* Investment Holding calculation
* Currency rounding
* Allocation total validation

The allocation engine should accept:

* Pay amount
* Pay date
* User settings
* Completed allocation history
* Active expenses
* Previous expense contributions

It should return:

* Tax allocation
* Daily Spending allocation
* Individual expense contributions
* Total Expenses allocation
* Investment Holding allocation
* Shortfalls
* Explanations
* Covered date range

The result must be deterministic.

The total result must always exactly equal the entered pay.

# 17. Required tests

Write unit tests covering:

* Pay entered on the 1st
* Pay entered on the 15th
* Pay entered on another day
* Additional pay entered during an already funded period
* 28-day February
* Leap-year February
* 30-day month
* 31-day month
* Tax percentage calculation
* $100 daily budget
* One-off $1,000 expense due in five weeks
* Recurring expense every two weeks
* Monthly recurring expense
* Expense due during the current pay period
* Multiple expenses ordered by due date
* Insufficient pay
* Zero Investment Holding allocation
* Odd-cent rounding
* Exact final expense contribution
* Total allocations exactly matching pay
* Deleted log entry updating future calculations
* Year boundary calculations
* Vancouver timezone date handling

# 18. Demonstration data

In development mode only, provide an optional button to load example data:

* Daily budget: $100
* Tax rate: 20%
* Recurring rent expense
* One-off $1,000 expense due in five weeks
* Annual expense
* Several completed allocations
* One Investment Holding transfer

Do not automatically add example data for a real user.

# 19. Documentation

Create a complete `README.md` containing:

* What Blink does
* Technology used
* Local development setup
* How local data is stored
* How to run tests
* How to create a production build
* How to deploy to Vercel
* How to deploy to Netlify
* How to install Blink on an iPhone
* How to export and import a backup
* Known limitations
* Explanation that Blink does not track purchases or live bank balances

Also create:

* `PLAN.md`
* `.gitignore`
* Test instructions
* Deployment instructions

No environment variables should be required unless the hosting platform itself needs them.

# 20. Completion requirements

Before considering the project complete:

1. Run the linter.
2. Run TypeScript checking.
3. Run all unit tests.
4. Run the production build.
5. Fix all errors.
6. Test the interface at common iPhone screen sizes.
7. Confirm local data persists after refreshing and reopening the app.
8. Confirm the PWA can be installed.
9. Confirm every allocation total exactly equals the entered pay.
10. Confirm additional pay does not duplicate previously funded dates.
11. Confirm JSON export and import work.
12. Summarize what was created and any remaining limitations.

Do not stop after scaffolding.

Do not add authentication, databases, backend services or unnecessary commercial-product features.

Prioritize:

1. Correct calculations
2. Simple iPhone usability
3. Reliable local storage
4. Clear allocation instructions
5. Expense simplicity
6. PWA installation
7. Visual polish

