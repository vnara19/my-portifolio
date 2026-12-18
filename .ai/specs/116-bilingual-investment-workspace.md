# Bilingual investment workspace

Provide English and Português (Brasil) throughout the current investment workspace.
Choose language at registration and change it through Main Language, before the
portfolio currency controls in Settings. Language does not enable markets, change
cash currencies or alter the reporting currency.

Use Brazilian financial terminology: carteira, posições, aporte, retirada,
resultado realizado, resultado não realizado, cupom, vencimento, taxa livre de
risco and retorno ponderado pelo tempo. Keep familiar technical terms such as
Dividend Yield where customary, with Portuguese explanatory copy. Savings means
Aplicações remuneradas rather than a Brazilian savings-account contract.

Preserve proper asset names, user notes, tickers, Tesouro Direto, Selic, CDI, IPCA,
provider fields, API/MCP identifiers, backup keys and routes. Translate at display
boundaries. English remains the default for existing accounts. Browser calendar
labels and visible numeric/date formatting follow the account language; parsers
continue accepting existing English and Brazilian input conventions.

No translation service or paid API is introduced. Session preference is request
scoped. Only additive account metadata is migrated; no transaction, balance,
quote, cost basis, FX reference or performance calculation is modified.

Validation includes the unit suite, catalogue placeholder integrity, runtime error
templates, quote-age labels, TypeScript, lint, a production compilation and isolated
registration/session/constraint checks. Visual review belongs to the user. Changes
remain on the working branch until a separately approved production release.
