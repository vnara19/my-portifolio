# Shared style guide

## Existing identity

Keep the dark theme and current investment layout. Compare equivalent controls
before introducing a component: default, hover, focus, selected, disabled, empty
and error states must remain consistent. Reuse `src/components/ui`,
`src/components/product`, shared finance primitives and `globals.css` tokens.
The legacy spreadsheet informs data and financial rules, not visual styling.

## Semantic colors

- Background: `background`; panels: `card`, `popover`, `metric-card`, `premium-panel`.
- Primary text: `foreground`; secondary and zero values: `muted-foreground` as appropriate.
- Main actions and positive investment movement: `primary`.
- Negative movement and destructive validation: `destructive`.
- Pending/attention states: `warning`; informational qualifiers: `accent`.
- Borders, inputs and focus indicators: `border`, `input`, `ring`.
- Charts: shared `chart-*` tokens and the color-blind-friendly Okabe-Ito category map.

Preserve category color identity when labels are translated. Never rely on color
alone: include signs, labels and accessible names. A withdrawal is not inherently
a loss. Tooltips use a series-color marker and readable neutral text.

## Shared controls

Use one `KpiCard`: label left, optional icon right, value, detail and optional footer.
Icons stay on the right; avoid colored glows or a new visual identity per screen.
Use shared badges, page controls, pickers, timelines and bottom sheets. Declare
atomic variants with `tailwind-variants` rather than duplicating classes.

Use Overview, Positions and Analysis in the top navigation; Settings remains in the account menu. No area sidebar or
family/payroll/pension navigation. Keep Quotes within Positions. Retain narrow-screen
behavior, horizontal overflow within bounded panels, and readable mobile metric cards.

## Accessibility and motion

Preserve keyboard navigation, visible focus, semantic labels, reduced motion and
browser zoom. Respect safe-area insets and small viewports. Calendar/month labels,
forms and validation follow the account language (English or Brazilian Portuguese). Tap targets and mobile sheets must remain
usable. Chart touch tooltips disappear when touch ends; charts do not switch months.

## Language and contracts

Use consistent English financial labels: Fixed income, Equities, Cash, Contributions,
Withdrawals, Opening balance and Automatic accrual. Keep Tesouro Direto, Selic, CDI,
IPCA and tickers. English numeric/date display must not change BRL/USD semantics.
Keep database category keys separate from translated labels and free-form user names.

## Responsive alignment

Overview summary cards share the same content bounds as the heading, reference
strip and charts, including ultrawide monitors. Do not add viewport-width breakout
wrappers around individual sections. Summary cards use one readable column on phones, two columns from 640px and four
columns from 960px to preserve the desktop row for as long as readable. Values wrap
rather than shrinking abruptly on wider monitors. Below 360px the header quote
status is hidden so all three navigation tabs and the account control fit. Full
quote status remains available on the Quotes screen. Verify loaded content, not
loading placeholders, at phone and desktop widths when changing layout.

Overview phone layouts use a three-by-two market strip, single-row chart view controls,
full-width six-option analysis period controls with compact currency amounts, and compact distribution
records with a full-width name and three labeled metrics. Desktop styles are unchanged.

Phone navigation is centered on the viewport, with the profile control on the right;
Quotes is also available in the phone profile menu. Chart mode buttons use intrinsic widths without
stretching. Risk gauges share equal compact row heights. Holdings use a three-column
metric grid (two below 360px), retaining the selected columns. Holding rows open the asset detail page; inline
expansion is not offered. Asset Class is an optional Position column alongside valuation and maturity.
Product Type, Market and Currency remain in the asset subtitle. Only Position has
a USD / Asset Currency selector; USD is the default. Price, Performance and Risk
keep fixed native columns. Total Gain % uses total P&L divided by all purchase costs, including closed lots.
Column choices persist per account; the seven existing columns remain the default.

On phones, Holdings controls use full-width ordered rows: view tabs, Position
currency, sold/columns controls, then sorting. Quick class filters form two columns;
metric labels reserve equal height so money values share baselines. Desktop keeps
its existing flex toolbar.

## Label capitalization

Use title capitalization consistently in both languages for headings, tabs, buttons,
field labels, table columns and compact metric-card details. Capitalize meaningful
words while keeping internal articles, conjunctions and prepositions lowercase:
Asset Classes / Classes de Ativos, Fixed Income Sectors / Setores da Renda Fixa,
Unrealized Gain / Resultado Não Realizado, Total Dividends / Total de Dividendos,
and Last Day / Último Dia. Complete explanations, validation and status sentences
retain sentence capitalization. Preserve acronyms, proper asset names, tickers and
user-entered notes. The Portuguese catalogue and English label overrides store
reviewed display copy; do not apply CSS capitalization or runtime title casing to
arbitrary text, identifiers or interpolated financial data.

Analysis comparison tables retain one row per investment on phones, with a pinned
label column and horizontally scrollable periods. Monthly-return view controls
use three equal compact segments; desktop keeps the full labels. Coverage uses
a collision-aware portaled popover that dismisses on outside interaction or Escape.
Use stable data attributes rather than translated accessible labels as CSS hooks.
Transaction summaries separate trades, cash and dividends. Phone transaction rows
place edit/delete actions beside the date with 40px touch targets, preserving all
financial fields in the compact two-column record grid. These are presentation
changes only; no transaction, cash or performance calculation changes.

Positions filters share a wrapping row in this order: compact position search,
colored asset-class chips, then selectable filters. Phone search/filter controls
retain their own row and the existing chip grid. Quotes has one compact header
link (static circular refresh icon in the primary green color and numeric update age, with a one-minute minimum), with a descriptive hover/focus tooltip;
phone access stays in the account menu. Positions exposes Add without a second
Quotes button. Quote records use one main name/value, concise provider names and
accurate success/failure markers. Update History is a closed native disclosure by
default and remains keyboard accessible.

The Add trigger uses its plus icon and label without a redundant caret. The Cash
submenu selects the movement before opening the form. Cash, conversion and cash
expense forms label Notes and Fee without an optional suffix; required-field
feedback supplies the existing red validation treatment. Conversion notes are
available in the Conversions history alongside the monetary fields.

Transaction edit icons stay foreground-white and delete icons stay destructive-red,
including their idle state. Use Cupom Recebido, Conversão de Moedas and Liquidada /
Liquidadas in Brazilian Portuguese. Funding prompts reuse cash forms rather than
adding a payment currency to the investment form. Conversion instructions are
not repeated above the self-labeled fields.

Required-field feedback appears from the initial render and remains red until
valid, including pretranslated labels, currency/percentage suffixes, dropdowns
and calendars. Optional fields must not acquire required styling. Funding choices
use a primary green Deposit button, a green-outlined Convert Currency button with
foreground text, and a borderless ghost Cancel button. Keep the missing-amount line short. Open the
prefilled deposit directly when no single other currency can cover the shortfall;
never add a loading stage inside the funding popup.

Holdings and Transactions use a primary underlined tab row below the unchanged
cash summary. Their secondary views use compact rounded controls. Keep the search,
class filters and dropdown filters in their existing compact order. Inline
transaction editors show a calendar for dates and small pencils for editable
values; explicit green Save and neutral Cancel controls stay beside the field.
Only red Delete remains at the end of each row. Failed edits remain local to the
field and preserve the saved value. Expanded asset histories have bounded scroll
and render only when requested. Reuse the same table and edit rules in both places.


Inline editing must preserve the read cell's intrinsic footprint: keep the display
content as an invisible sizing layer and position the editor/actions absolutely.
Do not add fixed-width inputs or action buttons to normal table flow while editing.
Main transaction scrolling chains to the page; only expanded histories have bounded
vertical scrolling. On phones the brand mark and quote-age control remain visible
beside compact navigation; Quotes is not duplicated inside the account menu.

Transaction search reserves enough width for its translated placeholder. Movement
and currency filters size to their selected labels instead of fixed character
counts; the toolbar wraps before clipping controls. The All transaction view uses
compact desktop spacing and bounded asset/note labels that wrap to show their full text. Notes use less
width than asset names. Keep every monetary column and inline action.

Settings helper copy is brief and user-facing. Do not explain deployment state or
repeat currency locks already shown by disabled controls and In Use labels. Cash
summaries use USD, EUR, BRL order everywhere. Transaction summaries show Cash,
Trades, then Dividends with content-sized cards and nearby labels/values; avoid
full-width metrics and stretched summary sections with empty space.

Holdings also displays the existing cash ledger as one expandable row per currency,
without creating investment records or adding its value to NAV again. The existing
closed-position control also reveals zero cash balances. Cash rows use the same
valuation-date FX and portfolio-wide weight denominator; unsupported investment
metrics remain unavailable. Expanded currency histories include security cash legs,
receipts and both conversion legs in their respective currencies. Cash accounts
with custom names remain deferred. Asset identities use compact ticker badges,
issuer icons and class dots, with maturity below fixed-income names. Product Type,
Market, Country (when recorded) and Currency are optional columns instead of a
repeated metadata subtitle. Saved names and investment transactions are unchanged.

Holding identity follows icon, ticker badge, then full saved asset name. Currency
rows follow the same structure using the currency name and blue Cash class dot.
Quantity is numeric without a currency prefix; Value retains its currency. Numeric
zero values are neutral gray, including values rounding to zero at display precision.
At the user's request, unavailable numeric cells display zero as a placeholder,
with an accessible label and hover explanation explicitly identifying missing data.
Their source value stays null for calculations, sorting and statistics; missing
country, maturity and other text fields remain unavailable rather than becoming zero.

Positions uses a tighter top rhythm: reduced page padding, a compact title/count,
then cash, record tabs and filters with consistent short gaps. Controls retain their
positions and touch targets. Cash amounts show the currency once. Transaction
summaries fill the available width with responsive grids: native-currency cash and
conversion cards, two trade metrics, and dividend total/payment/asset counts.
All uses balanced summary columns; phone layouts stack without horizontal overflow.
Conversions summarize sold, received and fees separately per currency, never as a
cross-currency grand total.

Cash and security identities share HoldingIdentity and HoldingExpandButton. Use
identical cell padding, a fixed expansion slot, eight-pixel gaps and fixed class-dot
and icon slots. Only the name wraps, preserving icon/ticker alignment on narrow
screens. Holdings cash rows use bundled circular USD/US, EUR/EU and BRL/Brazil flag
icons beside the blue Cash class dot, currency badge and localized currency name.
No external flag provider, database request or account data change is involved.

Transactions uses compact desktop cell padding and inline-control heights; currency
exchange amounts keep two adjacent lines without extra gaps. Notes are limited to
two display lines with their complete text on hover and in the editor; full asset
names continue to wrap. Currency symbols use the same bundled flag icons throughout
transaction tables and summaries. All lays out cash across the full row, trades
alongside dividends, then conversions across the full row, avoiding tall unequal
quadrants. Native currency card grids use the actual currency count so one or two
currencies fill the available width. Price displays use exactly two decimal places
across forms, quotes, history and asset views; quantities, saved prices, inline edit
values and financial arithmetic retain their original precision.

Summary labels use the shared directional movement icons: green incoming funds
and dividends, amber outgoing funds (an outflow is not an investment loss). This
applies to the combined and filtered transaction views. Dates use the same fixed
left-aligned column and left-aligned inline editor footprint in every category;
monetary values remain right-aligned. Payment coverage is a compact name/status
list with a short Available/Unavailable label and the full calendar status on hover.

Period choices follow two deliberate families. Profit, Cash and Dividends retain
1M, 3M, 6M, YTD, 1Y and All; quantitative comparisons, drawdown, risk/return and
volatility retain YTD, 1Y, 3Y, 5Y, 10Y and All. Monthly risk statistics require
contiguous completed observations and full fixed-period history. Do not force
short cash-flow periods into statistical comparisons or silently shorten samples.
Conversion summaries retain all enabled account currencies in USD, EUR, BRL order,
including zero sold/received/fee amounts without creating ledger entries. An explicit
currency filter narrows these cards. One, two or three cards fill the row and stack
on phones. The same rule applies in All and Conversions.

Position offers all columns in the supplied TradingView reference, including
Exchange, Total Dividends and Commission as optional columns. Preserve the existing
seven defaults and account selections. Confirmed dividends exclude coupons and
capitalized income; fees include recorded purchase and sale commissions at their
captured FX. Unknown commissions remain unavailable. Every Price and Risk column,
including dynamic year/day periods, has reviewed English and Portuguese labels.

Transactions upload/download actions sit at the right of the primary Holdings /
Transactions tab row, above the filter panel. They appear only in Transactions;
small screens keep accessible icon buttons and desktop retains their text.
Settings does not repeat this export action. Import preview uses the existing
asset forms without writing incomplete positions. Rows or whole assets can be
excluded; only reviewed complete selections can be committed. Conversion summary
headings omit their count in both All and Conversions; category-tab counts remain.

Transaction file dialogs start as compact centered panels: narrow download actions
and a bounded upload chooser, with an adjacent example link and 25 MB hint. Expand
only the populated preview to accommodate its table. Keep compact typography,
shared footer actions, keyboard focus and the primary-green drop-zone hover state.

The upload drop target uses a short single-line hint and a non-shrinking,
non-wrapping Browse label. Controls may move to their own row on narrow phones;
individual words never wrap within the Browse action.

Overview places Net Contributions between Portfolio Change and Portfolio Distribution.
Its chart/table toggle scrolls to the card boundary, including the bottom padding.
Analysis orders profitability, profit, cash, dividends, risk gauges, period returns,
monthly returns, risk/return, drawdown, volatility, upcoming payments and holdings
performance. The standalone quantitative-metrics table and its table-only calculator
are retired; shared scatter/risk/volatility statistics remain.

Drawdown and Volatility initially show Portfolio and benchmark only. Compare Assets
opens a bounded searchable multi-selection; selected assets retain compact legend
controls and temporary details.
Performance rows share a compact hover/focus tooltip, tighter spacing and a visible
neutral bar track. Display Sold uses an accessible switch and a single-line label.
The Dividends view ranks confirmed received amounts at their recorded FX, not total
price gains. Daily gainers/losers exclude cash, pensions, bank-contract accrual and
bonds valued at cost. Holdings Performance retains all asset classes as total P&L.

Asset pages retain the same navigation/year header height as other pages: no
additional asset-context trail. Shared KPI labels use title case and asset metrics
use compact header/value spacing. New manual pension plans require planned
retirement age; legacy/imported contracts remain compatible. The pension estimate
uses the explicitly labeled 2027 single-person reference band per the December 2026
product decision, including for demo data; historical tax-band definitions remain.

Analysis legend update: Drawdown and Volatility share a collision-aware Compare
Assets popover in the legend row, with outside-click/Escape dismissal and stable
source-order labels. Extra assets are hidden from the legend until selected.
Every series shows temporary details on hover/keyboard focus; selecting visibility
does not pin details. Touch users retain separate explicit details controls.
Risk/Return uses the same compact legend and picker, while all available points
remain plotted regardless of legend selection; Portfolio and benchmark labels are
always present. Asset, currency and exchange identity images use one 20px size
throughout tables and performance rows. Asset monthly-change cards place monetary
change next to the percentage, above the compact best/worst-month control.

Compare Assets has a bordered button, settings icon and caret. Hover opens the
popover and leaving closes it; click, keyboard and touch remain supported.
Chart month ticks use localized capitalized MMM/YYYY, daily ticks DD/MM/YYYY,
and annual ticks YYYY. Pension allowance amounts remain under the bar instead
of duplicate summary cards; employer contributions stay in the breakdown row.
Holding maturities sit beside the name in smaller text, without a separate subtitle.

Compare Assets explicitly controls mouse enter/leave for both trigger and portaled
list, with a short crossing delay. Clicking does not pin the menu open. Leaving
the document or browser focus also dismisses it; keyboard and touch dismissal
remain available. Fixed-income identity rows reserve an inline maturity slot and
ellipsize long names rather than wrapping the date below. Treasury types come
from verified contract metadata (Bill, Note, Bond, TIPS or FRN), shared by position
names, asset headings and chart labels. Missing types are never inferred.

Overview no longer renders a fixed market quote strip. Allocation colors use the original palette and rank order. Cash assets use localized
currency names. Transaction identities share Treasury types and inline maturity;
names stay on one line with horizontal scrolling. Notes are hidden by default
behind Show Notes, preserved and still editable when shown. Overview main amounts
use a small trailing currency code; risk gauges use reduced vertical spacing.

Allocation colors restore the exact original eight-color palette and rank-based
assignment from before the December 29 color experiments. No generated hues or
hash-based colors remain. The approved asset/pension colors are preserved. Asset Classes uses the same vivid ranked palette as the other allocation tabs.
Portfolio Change uses a compact title/filter gap. Holdings Performance All includes
zero-result holdings; daily movers still exclude zero at displayed precision.
Unavailable results remain a dash.

Distribution labels use one line and a measured constant gap from the ring.
Labels and their percentages share visibility: if either cannot fit, both hide,
while hover/focus still reveals the holding. Distribution tooltips have two lines:
name plus inline maturity, then value plus allocation. Long text does not wrap.

Targeted allocation refinements: country rows use Not Classified again. The ring
may abbreviate Information Technology to Technology; full labels remain in the
table, accessible slice label and tooltip. Only Pension Plan in Product Types
uses its ranked palette color instead of the semantic pension override, avoiding
the adjacent purple Stock slice. Approved asset and other category colors stay.

### Compact holding identity (30 December 2026)

All four desktop holdings views reserve a 292px Asset column, including its
controls and padding. Ticker and maturity date keep their own slots; only the
name truncates. A portaled full-name tooltip opens only when the rendered name
is clipped. Short names retain the normal link hover. Mobile cards retain their
existing responsive layout. Brazilian listed symbols use the shared B3 logo
source, including stocks, ETFs and FIIs, with the existing generic fallback when
an image is unavailable. Icon slots remain 20px everywhere.

Overview ends with Daily Gainers/Losers, Upcoming Payments (next 30 days), and
Holdings Performance. Analysis retains the return and risk charts. Moving the
holdings section does not alter its total-gain or dividend calculations.

Follow-up (30 December 2026): fixed Price, Performance and Risk views use compact
metric cells and wrapping headers to fit the normal desktop viewport. Transaction
identities use a 210px column with the same measured full-name tooltip and reserved
maturity slot. Hovering the ticker or icon also reveals a clipped name; font loading
and resize recheck clipping. Notes are permanently visible in All, Cash, Conversions
and Splits, but only eligible cash movements and split rows expose their user note.
Trades, dividends and pension rows do not expose unsupported notes. Stored notes
and internal accounting/import markers are preserved.

The notes control expands note text; it never hides the Notes column.

### Chart help and transaction entry (30 December 2026)

Portfolio Value uses denser horizontal grid lines; Performance retains its existing
linear segments and actual available observations. Class stacks now assign Cash,
Pension and Commodities distinct colors rather than sharing a fallback. Currency
colors and allocation-ring colors are unchanged. Funding summaries use title case,
with no repeated currency subtitle. Analysis help is a discreet 16px information
button; Cash and Dividends include it. TWR/currency methodology belongs in the
localized help, not a standalone subtitle below every chart title.

Add > Pension has Contribute, New plan, Update balance, Withdrawal and Plan fee.
Choosing an action opens that form directly. Notes are offered only for cash
Deposit, Withdrawal, Taxes and Fees, and Conversion. Only Cash and Conversions
show the Notes column; All, Trades, Splits and Dividends do not. No expand-notes
control remains. Existing saved notes/import metadata are preserved. Coupons are
grouped with received dividends in transaction navigation, retaining their Coupon
movement label and original ledger entries. Truncated transaction identities use
the same full-name tooltip as holdings, without an underline.

The Risks > Edit Rate shortcut opens the same Edit Portfolio dialog as the header
portfolio menu, including its existing ownership and unsaved-change checks; it does
not navigate to account settings. Chart help describes meaning briefly. Detailed
window and calculation conventions remain in the methodology documentation.


### Current phone record behavior (30 December 2026)

Holding expansion is supported and appears immediately below its identity on phones;
this supersedes the earlier no-expansion description. Keep selected metrics visible
in a compact grid with natural label height. Transaction records use compact gaps,
a single-line date, and adjacent editable values. Primary icon navigation is centered
on the viewport; year capsules have reduced vertical padding. Portfolio benchmark
and annual risk-free-rate controls align and use small explanatory help buttons.

### Scrollable table presentation (30 December 2026 follow-up)

Holdings and transaction tables retain real table rows on phones and desktops.
The identifier is pinned to the left; transactions place Asset/Currency before
Date. Phone security identities show a ticker where available, otherwise a name
and reserved maturity date, with full-name tooltips. Month and chart data tables
pin their period/identifier column. Distribution retains its approved presentation.
Expanded holdings transactions have an independent, content-sized scroll region
capped at 1120px; selecting many holdings columns must not spread transaction
cells across that full width. Scroll regions support keyboard navigation.

Phone analysis cards use 12px horizontal padding. Risk/return periods share the
title row; drawdown and volatility place the small view toggle and periods on one
row below the title. Risk gauges use equal 108px records with a 10px gap.
Contributions summary cards share one row, with readable multiline labels and
single-line amounts that fit the available width. Desktop chart settings, colors
and calculations remain unchanged. This supersedes earlier phone record-card
layout guidance for these tables.

Verification: type checking and lint passed, as did the existing transaction and
cash-row component tests. Browser checks at 390px confirmed same-row contribution
cards, equal risk-record spacing and aligned compact analysis controls. Keyboard
horizontal scrolling moved both holdings and transaction data while the identifier
remained at x=33px. At 1280px the holdings identifier remained at x=49px while the
other columns scrolled. Page width stayed within the viewport, including 320px.

### Pinned identity readability follow-up

Pinned identifiers have no vertical divider. All transaction cells remain table
cells, including the first phone cell; retired date-card flex rules must not
change its height independently. Phone names without a displayed ticker use up
to two readable lines with maturity below. Full names remain in clipping tooltips.
A phone ticker may replace a name only when the same ticker is actually rendered
in the leading identity (including dividend/coupon cash rows).

Chart periods use 10px phone labels with visible gaps and larger tap regions.
Cash, dividends, profit and profitability headers share a compact responsive
layout. Profitability offers All, 1 Year and the latest three recorded years.
Internal pension balance is titled Recorded Balance; monthly balance-change
periods sit beside its title when space allows. Headers wrap cleanly at 320px.
Browser checks confirmed Treasury names/maturity on separate lines, equal cell
heights and row coordinates, no identifier shadow/divider, and no page overflow
at 390px/320px.

### Content-sized phone columns and consistent icons

Holdings totals are outside the table so their combined intrinsic width cannot
stretch the selected data columns. Phone pinned tables use content-sized widths
with 6px cell padding and compact wrapping column headers. Desktop tables keep
their full-width presentation. The approved identifier width/name handling and
pinning remain unchanged. Transaction filters and summary cards use matching
6px outer padding on phones. Paired conversion amounts use 22px inline-control
rows; no amount, edit action or currency leg is hidden. Asset-icon images occupy
the same 20px square as their wrapper in every table, preventing white backing
from appearing as a rim around a smaller transaction image.

Browser verification at 390px: the five selected holdings columns totalled 504px
(identifier 160px, weight 50px, value 80px); page width remained 390px. Conversion
pairs occupied 44px inside 57px rows. Transaction icon images and wrappers both
measured 20px. Filter and summary bounds used the same padding. The original
value-descending order was restored after the sorting check.

### Percentage headings, totals and table-shell insets

Holdings percentage headings keep the last word and percent sign together with a
nonbreaking space (for example Total % or Dia %). Other word boundaries may wrap
within compact column widths. Totals below the holdings table use one position
count row followed by a balanced two-column phone grid; each currency code appears
once alongside a locale-formatted number. The weight occupies the remaining cell.

Phone holdings and workspace transaction shells do not add another horizontal
padding layer around their existing controls and tables. This brings transaction
filter/summary bounds to x=21px in a 390px viewport, instead of stacking a 12px
card inset. Month-by-month presentation is unchanged. Browser checks confirmed
all percentage signs share their final word's line, totals have no duplicate
currency labels, and page width remains within the viewport.


### Desktop chart and table refinements — 2 January 2027

Period controls share an enclosing pill and subtle separators across Overview,
Analysis and asset detail charts. Preserve each chart's periods, selection,
colors and calculations. Analysis mode switches keep their grid position when
switching to a table; changing views does not scroll the page automatically.

Desktop tables fill their container, while phone tables retain intrinsic widths
and horizontal scrolling with pinned identifiers. Transaction Exchange appears
only in Operations; All, Cash, Dividends and Splits omit it. Distribution gives
slightly more width to the chart, uses tighter desktop cells and shows the shared
20px asset icons in Assets and currency flags in Assets cash rows and Currency.
Other distribution tabs retain their category markers. Empty Upcoming Payments
uses a smaller, shorter message.

### Phone spacing follow-up — 2 January 2027

Portfolio Change places its title and view selector in one responsive header.
Period presets that include monetary or percentage results retain separate cards;
only simple period filters use the enclosing segmented pill. Class stacks use the
shared class palette, with Cash distinct from Equities. Currency stacks keep their
existing colors. Main phone navigation has reduced vertical padding.

Conversion Sold headers and editors align left like other pinned identifiers.
Empty transaction messages sit outside the horizontal scroll region with their
own padding, so short/empty categories do not clip the status text. Price,
Performance and Risk use the full phone row for the closed/zero-balance switch.
Positions ends with a small inset below the month disclosure. Contributions use
one compact label line (Média 12 Meses in Portuguese), and analysis legends use a
slightly smaller phone gap below the chart.


Phone Holdings view and currency buttons use 32px minimum heights and 4px vertical
button padding, with 2px vertical currency-group padding. Keep their existing font
sizes, labels, widths and horizontal spacing.
