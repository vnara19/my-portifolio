# Pension consistency and net contribution presentation

## Final behavior

Pension has its own blue quick filter and an armchair retirement icon, shared between the Add menu and asset identity. It no longer inherits the commodity fallback color or uses a piggy bank. The fictional local plan is named Demo Irish Pension; its creation ID, contribution history and cash balances are unchanged.

The Exchange column is blank for cryptocurrencies and other non-listed products. Actual listing exchanges retain their verified identity. Tesouro Direto and U.S. Treasury remain the explicit government-issuer exceptions requested by Victor, rather than being represented as a crypto exchange. The U.S. Treasury uses its official bundled seal; provenance is in public/asset-icons/SOURCES.md.

The asset detail page shows statistics and read-only plan/profile information. Contribution, valuation, withdrawal, fee, profile and settings actions remain under Positions > Add > Pension. The duplicate Plan records table and its action toolbar have been removed. The standard Transactions section below the charts now uses the same editable source-row table as the main Positions transaction workspace, including green edit controls, literal notes, date, monetary amount, applicable fee and deletion. Monetary pensions do not manufacture unit quantities or fund prices. The header includes a separately confirmed, revision-checked Remove action for the owned plan. It removes the plan's recorded history only from the selected portfolio; it neither withdraws provider money nor changes cash or copied plans.

Valuation Commission explicitly means a fee **already included in the reported provider balance**. Editing it does not subtract it again. The fee is included in recorded fee totals and the before-fee result; captured event FX converts it for reporting. CSV export/import preserve that same convention in the existing seven columns. Separate fee records remain for independently recorded charges; the same fee should not be entered twice.

Net Contributions retains monthly bars, with a quiet hover band, high-contrast tooltip and exact two-decimal currency values. Its only summary cards are selected-year net funding, monthly average and last-12-month average. Inflow, outflow and previous-year cards and explanatory paragraphs are removed. Table cells show the reporting currency and cents. The underlying net-funding calculation is unchanged.

## Fiscal certainty

The app calculates recorded contributions, valuations, fees and the standard age/eligible-earnings cap. It does not infer a person's marital assessment, transferable rate band, tax credits, other taxable income, plan approval or actual tax withheld. Contributions within the standard cap are not labeled verified tax eligibility. Conditional 20%/40% illustrations are collapsed under a clearly named scenario disclosure; they are not actual Income Tax savings. Revenue confirms that employee pension contributions do not reduce USC or PRSI.

A minimal future refinement would collect the individual's annual standard-rate band and annual tax-credit total from their Tax Credit Certificate, confirm complete taxable earnings and the plan's qualifying status, and distinguish liability from tax already withheld. It does not require inventing credits or asking users to enumerate every possible credit. Actual refunds require tax paid and assessment information. Retirement access additionally requires the plan's terms and the relevant eligibility conditions. No new fiscal input fields were added without agreeing this scope with Victor.

Sources checked 29 December 2026:
- https://www.revenue.ie/en/jobs-and-pensions/pension/relief/index.aspx
- https://www.revenue.ie/en/jobs-and-pensions/pension/relief/tax-relief-limits.aspx
- https://www.revenue.ie/en/jobs-and-pensions/calculating-your-income-tax/how-income-tax-is-calculated.aspx
- https://home.treasury.gov/themes/custom/hamilton/logo.svg

## Verification

The complete unit suite passed (658 tests), along with isolated Docker pension integration covering editable valuation fees, captured FX, CSV round trips, optimistic revisions, owned plan removal, copied-plan preservation and unchanged cash. Integrated browser checks verified the dedicated filter, blue category, blank crypto exchange, official Treasury image references, the normal editable transaction table, removal confirmation, three funding cards, two-decimal currency table cells and readable tooltip contrast with no console errors on the inspected pages. No destructive tests used the demonstration portfolio; no production/Neon changes were made.
