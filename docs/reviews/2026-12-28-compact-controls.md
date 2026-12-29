# Compact controls and returns — 28 December 2026

- Bundled 14 exchange symbols, using the official site favicon or Google favicon cache for the official domain. Source URLs are recorded beside the local images. NYSE Arca/AMEX share the operator icon. Unsupported identities retain text; no exchange identity was invented.
- Asset/currency table symbols are 20px; exchange symbols remain 16px. Shared primitives apply to all holdings views, cash rows and transactions.
- Shared Add menu now uses Split and Upload in Portuguese, with distinct trade/split/dividend/cash/upload icons. Empty-portfolio Add uses the same component.
- Split required fields use the existing red feedback mechanism. Removed the long visible explanation and added compact accessible Ratio help. Dividend and cash forms retain the same feedback mechanism.
- Trailing and monthly returns use matching 32.5px row height (browser measured), smaller padding/minimum widths, compact leading columns, capitalized localized month labels, a single annual-return label and Comparison instead of the long benchmark-difference label. All three monthly views were checked.
- Browser verified local NYSE/Nasdaq/Xetra/B3 images loaded, missing split asset/ratio and dividend asset/amount marked required, three return views selectable, and Jan–Dec labels capitalized. The temporary verification tab was closed; the user's account-settings tab was left intact. No financial records changed.
- Type checking passed. Relevant existing field-feedback, return-comparison, dividend, split and holding-label tests were run. Final lint/check logs retained locally.
