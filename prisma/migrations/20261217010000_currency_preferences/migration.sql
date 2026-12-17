-- Preserve the existing three-currency workspace; new accounts start with USD.
ALTER TABLE "users" ADD COLUMN "enabled_currencies" TEXT[] NOT NULL DEFAULT ARRAY['USD']::TEXT[];
UPDATE "users" SET "enabled_currencies" = ARRAY['USD', 'EUR', 'BRL']::TEXT[];
ALTER TABLE "users" ADD CONSTRAINT "users_enabled_currencies_check" CHECK (
  cardinality("enabled_currencies") > 0 AND "enabled_currencies" <@ ARRAY['USD', 'EUR', 'BRL']::TEXT[]
);
ALTER TABLE "cash_movements" ADD COLUMN "note" TEXT;
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_note_length_check" CHECK ("note" IS NULL OR length("note") <= 128);
