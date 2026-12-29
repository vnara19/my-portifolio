-- Optional current-year account profile. Existing annual pension records remain intact.
ALTER TABLE "users" ADD COLUMN "financial_age" INTEGER,
 ADD COLUMN "financial_earnings" TEXT, ADD COLUMN "financial_currency" TEXT,
 ADD COLUMN "financial_year" INTEGER, ADD COLUMN "financial_revision" TEXT;
ALTER TABLE "users" ADD CONSTRAINT "users_financial_profile_complete" CHECK (
 ("financial_age" IS NULL AND "financial_earnings" IS NULL AND "financial_currency" IS NULL AND "financial_year" IS NULL AND "financial_revision" IS NULL)
 OR ("financial_age" BETWEEN 16 AND 100 AND "financial_earnings" ~ '^\d{1,12}(\.\d{1,2})?$'
 AND "financial_currency" IN ('USD','EUR','BRL') AND "financial_year" BETWEEN 2026 AND 2100 AND "financial_revision" IS NOT NULL));
