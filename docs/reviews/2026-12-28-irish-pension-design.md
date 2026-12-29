# Irish pension asset — confirmed inputs and remaining boundaries

The requested pension is an asset in the existing workspace, not a separate dashboard. The first example is a workplace arrangement with employee contributions, AVCs and employer contributions. Its precise legal product may remain unconfirmed; do not silently classify an unknown workplace plan as a PRSA.

## Minimal annual profile

Ask for age and annual gross eligible employment earnings before employee pension deductions. The annual figure is editable. Do not require tax credits, an employer name or a guessed marginal rate. A bonus is included in gross earnings when received; an AVC funded by that bonus is also a separate pension contribution. Never infer additional earnings from an AVC amount: it may be funded from savings, or the bonus may already be included in the annual total.

Employee ordinary contributions and AVCs consume the shared personal relief capacity. Employer contributions remain separate. Multiple plans do not multiply a person's annual allowance. Multiple employment or self-employment sources require source-specific handling rather than indiscriminate aggregation. Do not label an implementation as covering these cases until that handling is verified.

## Display boundaries

Age and eligible earnings support a contribution-cap calculation, progress, remaining capacity, excess and contributions by source. Apply the annual earnings ceiling and age-related percentages from Revenue, with rules identified by tax year. Record actual contributions independently of their eligibility for relief.

Gross earnings and age do not establish an individual's standard-rate band or credits. Therefore these inputs alone must not produce an exact tax payable, net salary, refund or actual tax-saving claim. A potential relief illustration must identify its assumptions. Personal pension relief does not reduce USC or PRSI. Optional tax refinements are deferred; do not prefill all personal credits as if universally applicable.

Sources checked 28 December 2026:
- https://www.revenue.ie/en/jobs-and-pensions/pension/relief/tax-relief-limits.aspx
- https://www.revenue.ie/en/jobs-and-pensions/pension/relief/index.aspx
- https://www.revenue.ie/en/jobs-and-pensions/overtime-bonuses/index.aspx
- https://www.revenue.ie/en/jobs-and-pensions/calculating-your-income-tax/tax-rate-band.aspx

The implementation status and explicit first-version boundaries are recorded below.

## Implemented workflow

- Pension is an asset in the existing Positions workspace. Creation accepts an unconfirmed workplace plan, occupational DC, PRSA or PRSA AVC. The current supported jurisdiction/currency is Ireland/EUR, with an annual age and eligible employment-income profile. Optional retirement age records the user's plan, not an automatic right to access benefits.
- Employee ordinary contributions, AVCs and employer money are separate source rows. Contributions, fees, withdrawals and provider valuations can be corrected or deleted under optimistic revision checks. Editing one source row's date or note does not change the other contribution sources. Same-day provider valuations use revision order.
- Provider updates replace the monetary balance; they are not funding, quoted unit prices or security units. A zero valuation records a loss, not an unavailable asset. Prior contributions already reflected in an opening balance affect the annual allowance without increasing NAV again. Opening balances establish the tracking baseline, not new annual savings.
- Personal/AVC amounts share one user-level annual allowance across plans and both portfolios; employer amounts remain separate. Copied records preserve fiscal identities. Corrections and tombstones propagate to owned fiscal copies; financial positions remain scoped to the selected portfolio. Multiple unrelated employments, self-employment, special professional limits, prior-year elections and employer BIK require further rules and are not represented as fully supported.
- A received gross bonus increases annual eligible earnings only when explicitly marked as not already included. Its AVC is entered separately. Deleting the AVC does not reverse income that was actually received.
- Payroll pension money does not enter spendable portfolio cash. Gross contributions and actual withdrawals enter portfolio funding once; valuations and fees affect returns rather than becoming external funding. Reporting uses captured dated FX and existing monthly observation conventions.
- The pension section retains the asset page layout and adds plan-history totals, fund result before/after recorded fees, annual contributions by source, eligible capacity, remaining/excess amounts, progress, conditional relief at 20%/40%, remaining potential relief and a monthly amount to use the current allowance.
- Age/income alone do not establish marital assessment, transferable rate bands, credits or tax already paid. Relief is clearly marked as potential. Exact tax liability/refund, USC/PRSI relief and withdrawal taxation are not claimed. Normal/early access remains subject to plan/provider rules.

## Seven-column files and atomic import

The existing seven headers remain unchanged. `PENSION:Plan name` identifies a monetary pension. Qty contains EUR money, Fill Price is 1, Commission contains its recorded fee, and Notes contains only literal user notes. Supported sides include opening balance, employee, AVC, employer, already-included contributions, provider valuation, withdrawal and fee. No salary, fiscal identity, account identifiers or JSON are hidden in Notes.

Export and example follow this convention. Upload asks only for missing plan metadata and an annual profile if one does not exist. Existing profiles are reused. The same locked transaction runs for review and confirmation; review deliberately rolls back all source rows, positions, fiscal JSON and cross-portfolio fiscal updates. Confirmation checks the signed preview, portfolio fingerprint and user ownership. Full replacement handles pension and ordinary investment histories together. Backup retains the full contract and was restored in an isolated test.

## Analysis contributions

The final Analysis section shows monthly external net funding, a chart, annual totals, monthly averages, last year's total, last-12-month average and a month/year table. The cash chart remains. Cash deposits/withdrawals and direct pension funding are counted once. Internal purchases, sales, currency conversions, valuations and investment income are excluded. Missing dated FX stays unavailable. Zero months and the current partial month enter averages; unrecorded months do not. This measures recorded investment funding, not household savings or take-home-pay savings rate.

## Validation and local example

Relevant unit checks cover age thresholds, earnings ceiling, role aggregation, copied/revised/deleted events, fees, withdrawals, zero valuations, seven-column files, splits, FX and monthly averages. Disposable Docker schemas verify creation, replay protection, edits/deletes, stale revisions, shared profiles, ownership, cash isolation, full backup/restore, CSV append/replacement, new-plan metadata and rollback of financial and fiscal preview writes. Browser checks cover rendered pension fields, compact pending imports, cancel/reopen reset and the Analysis section.

An explicitly fictional local example was added to My Portfolio after a local backup: age 35, annual base earnings EUR 50,000, monthly personal EUR 208.33 / AVC EUR 50 / employer EUR 250, a received EUR 2,000 bonus with EUR 1,500 extra AVC, and a provider closing balance of EUR 8,200. Its resulting annual earnings are EUR 52,000; personal contributions EUR 4,599.96, employer EUR 3,000, cap EUR 10,400 and remaining capacity EUR 5,800.04. Existing USD/EUR/BRL cash balances were verified unchanged. Neon and production are untouched.

Final verification: 124 selected unit/rendering tests passed. The three disposable-schema integration programs (pension, transaction import, multiple portfolios) passed. Lint, TypeScript, production build and whitespace checks passed. Integrated browser verification confirmed a 560 × 527 px pension contribution dialog with no internal overflow at the tested viewport, visible Cancel/Save buttons, no movement filter in Split/Dividends/Conversions, no invented pension unit price, and no render errors after the final key correction. Upload cancel/reopen restored an empty form. Financial mutation tests did not use the demonstration portfolio; the explicitly requested seed was separately backed up and checked for unchanged cash.
