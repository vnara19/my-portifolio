ALTER TABLE "users" ADD COLUMN "reporting_currency" TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE "users" ADD CONSTRAINT "users_reporting_currency_check" CHECK ("reporting_currency" IN ('USD', 'EUR', 'BRL'));
