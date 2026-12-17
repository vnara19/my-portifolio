-- CreateTable
CREATE TABLE "cash_books" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_books_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_movements" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "occurred_on" DATE NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(42,20) NOT NULL,
    "fx_brl" DECIMAL(20,8) NOT NULL,
    "usd_rate_brl" DECIMAL(20,8),
    "eur_rate_brl" DECIMAL(20,8),
    "to_currency" TEXT,
    "to_amount" DECIMAL(42,20),
    "to_fx_brl" DECIMAL(20,8),
    "fee_currency" TEXT,
    "fee" DECIMAL(42,20) NOT NULL DEFAULT 0,
    "source_key" TEXT,
    "source_transaction_id" UUID,
    "asset_id" UUID,
    "account_id" UUID,
    "scheduled_on" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cash_books_user_id_key" ON "cash_books"("user_id");

-- CreateIndex
CREATE INDEX "cash_movements_user_id_occurred_on_idx" ON "cash_movements"("user_id", "occurred_on");

-- CreateIndex
CREATE UNIQUE INDEX "cash_movements_user_id_source_key_key" ON "cash_movements"("user_id", "source_key");

-- AddForeignKey
ALTER TABLE "cash_books" ADD CONSTRAINT "cash_books_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_values_check" CHECK (
  "currency" IN ('USD', 'EUR', 'BRL') AND "kind" IN ('DEPOSIT', 'WITHDRAWAL', 'EXCHANGE', 'COUPON', 'REDEMPTION')
  AND "amount" >= 0 AND "fee" >= 0 AND "fx_brl" > 0
  AND ("kind" NOT IN ('COUPON', 'REDEMPTION') OR ("source_transaction_id" IS NOT NULL AND "asset_id" IS NOT NULL AND "account_id" IS NOT NULL AND "scheduled_on" IS NOT NULL AND "source_key" IS NOT NULL))
  AND ("kind" <> 'EXCHANGE' OR (
    "to_currency" IS NOT NULL AND "to_currency" IN ('USD', 'EUR', 'BRL') AND "to_currency" <> "currency"
    AND "to_amount" IS NOT NULL AND "to_amount" > 0 AND "to_fx_brl" IS NOT NULL AND "to_fx_brl" > 0
    AND ("fee" = 0 OR ("fee_currency" IS NOT NULL AND "fee_currency" IN ('USD', 'EUR', 'BRL')))
  ))
);
