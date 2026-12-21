-- Permit explicit portfolio expenses without rewriting existing money movements.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "cash_movements" DROP CONSTRAINT "cash_movements_values_check";
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_values_check" CHECK (
  "currency" IN ('USD', 'EUR', 'BRL') AND "kind" IN ('DEPOSIT', 'WITHDRAWAL', 'EXCHANGE', 'COUPON', 'REDEMPTION', 'DIVIDEND', 'TAX_FEE')
  AND "amount" >= 0 AND "fee" >= 0 AND "fx_brl" > 0
  AND ("kind" NOT IN ('COUPON', 'REDEMPTION', 'DIVIDEND') OR ("source_transaction_id" IS NOT NULL AND "asset_id" IS NOT NULL AND "account_id" IS NOT NULL AND "scheduled_on" IS NOT NULL AND "source_key" IS NOT NULL))
  AND ("kind" <> 'EXCHANGE' OR (
    "to_currency" IS NOT NULL AND "to_currency" IN ('USD', 'EUR', 'BRL') AND "to_currency" <> "currency"
    AND "to_amount" IS NOT NULL AND "to_amount" > 0 AND "to_fx_brl" IS NOT NULL AND "to_fx_brl" > 0
    AND ("fee" = 0 OR ("fee_currency" IS NOT NULL AND "fee_currency" IN ('USD', 'EUR', 'BRL')))
  ))
);
COMMIT;
