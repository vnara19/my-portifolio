BEGIN;
-- DropForeignKey
ALTER TABLE "accounts" DROP CONSTRAINT "accounts_institution_id_user_id_fkey";

-- DropForeignKey
ALTER TABLE "positions" DROP CONSTRAINT "positions_portfolio_month_id_user_id_fkey";

-- DropForeignKey
ALTER TABLE "positions" DROP CONSTRAINT "positions_account_id_user_id_fkey";

-- DropForeignKey
ALTER TABLE "positions" DROP CONSTRAINT "positions_asset_id_user_id_fkey";

-- DropForeignKey
ALTER TABLE "position_transactions" DROP CONSTRAINT "position_transactions_position_id_user_id_fkey";

-- DropForeignKey
ALTER TABLE "position_allocations" DROP CONSTRAINT "position_allocations_position_id_user_id_fkey";

-- DropForeignKey
ALTER TABLE "allocation_targets" DROP CONSTRAINT "allocation_targets_plan_id_user_id_fkey";

-- DropIndex
DROP INDEX "institutions_user_id_normalized_name_key";

-- DropIndex
DROP INDEX "assets_user_id_normalized_key_key";

-- DropIndex
DROP INDEX "portfolio_months_user_id_reference_date_key";

-- DropIndex
DROP INDEX "cash_books_user_id_key";

-- DropIndex
DROP INDEX "cash_movements_user_id_source_key_key";

-- DropIndex
DROP INDEX "manual_quotes_user_id_reference_date_symbol_key";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "portfolio_name" TEXT NOT NULL DEFAULT 'My Portfolio';

-- AlterTable
ALTER TABLE "data_imports" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "institutions" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "assets" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "portfolio_months" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "positions" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "position_transactions" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "cash_books" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "cash_movements" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "manual_quotes" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "position_allocations" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "target_plans" ADD COLUMN     "portfolio_id" UUID;

-- AlterTable
ALTER TABLE "allocation_targets" ADD COLUMN     "portfolio_id" UUID;

-- CreateTable
CREATE TABLE "portfolios" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "reporting_currency" TEXT NOT NULL DEFAULT 'USD',
    "enabled_currencies" TEXT[] DEFAULT ARRAY['USD']::TEXT[],
    "benchmark" TEXT NOT NULL DEFAULT 'SP500',
    "risk_free_rate" DECIMAL(5,2) NOT NULL DEFAULT 2,
    "mcp_enabled" BOOLEAN NOT NULL DEFAULT false,
    "position_columns" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "portfolios_pkey" PRIMARY KEY ("id")
);

-- Preserve every existing user's financial records in their first portfolio.
INSERT INTO "portfolios" (id,user_id,name,reporting_currency,enabled_currencies,benchmark,risk_free_rate,mcp_enabled,position_columns,created_at,updated_at)
SELECT id,id,portfolio_name,reporting_currency,enabled_currencies,benchmark,risk_free_rate,mcp_enabled,position_columns,created_at,updated_at FROM "users";
UPDATE "data_imports" SET portfolio_id=user_id;
ALTER TABLE "data_imports" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "institutions" SET portfolio_id=user_id;
ALTER TABLE "institutions" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "accounts" SET portfolio_id=user_id;
ALTER TABLE "accounts" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "assets" SET portfolio_id=user_id;
ALTER TABLE "assets" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "portfolio_months" SET portfolio_id=user_id;
ALTER TABLE "portfolio_months" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "positions" SET portfolio_id=user_id;
ALTER TABLE "positions" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "position_transactions" SET portfolio_id=user_id;
ALTER TABLE "position_transactions" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "cash_books" SET portfolio_id=user_id;
ALTER TABLE "cash_books" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "cash_movements" SET portfolio_id=user_id;
ALTER TABLE "cash_movements" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "manual_quotes" SET portfolio_id=user_id;
ALTER TABLE "manual_quotes" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "position_allocations" SET portfolio_id=user_id;
ALTER TABLE "position_allocations" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "target_plans" SET portfolio_id=user_id;
ALTER TABLE "target_plans" ALTER COLUMN portfolio_id SET NOT NULL;
UPDATE "allocation_targets" SET portfolio_id=user_id;
ALTER TABLE "allocation_targets" ALTER COLUMN portfolio_id SET NOT NULL;

-- CreateIndex
CREATE INDEX "portfolios_user_id_created_at_idx" ON "portfolios"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "portfolios_id_user_id_key" ON "portfolios"("id", "user_id");

-- CreateIndex
CREATE INDEX "data_imports_user_id_portfolio_id_idx" ON "data_imports"("user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "institutions_user_id_portfolio_id_idx" ON "institutions"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "institutions_portfolio_id_normalized_name_key" ON "institutions"("portfolio_id", "normalized_name");

-- CreateIndex
CREATE UNIQUE INDEX "institutions_id_user_id_portfolio_id_key" ON "institutions"("id", "user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "accounts_user_id_portfolio_id_idx" ON "accounts"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_id_user_id_portfolio_id_key" ON "accounts"("id", "user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "assets_user_id_portfolio_id_idx" ON "assets"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "assets_portfolio_id_normalized_key_key" ON "assets"("portfolio_id", "normalized_key");

-- CreateIndex
CREATE UNIQUE INDEX "assets_id_user_id_portfolio_id_key" ON "assets"("id", "user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "portfolio_months_user_id_portfolio_id_idx" ON "portfolio_months"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_months_portfolio_id_reference_date_key" ON "portfolio_months"("portfolio_id", "reference_date");

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_months_id_user_id_portfolio_id_key" ON "portfolio_months"("id", "user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "positions_user_id_portfolio_id_idx" ON "positions"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "positions_id_user_id_portfolio_id_key" ON "positions"("id", "user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "position_transactions_user_id_portfolio_id_idx" ON "position_transactions"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "position_transactions_id_user_id_portfolio_id_key" ON "position_transactions"("id", "user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_books_portfolio_id_key" ON "cash_books"("portfolio_id");

-- CreateIndex
CREATE INDEX "cash_books_user_id_portfolio_id_idx" ON "cash_books"("user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "cash_movements_user_id_portfolio_id_idx" ON "cash_movements"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_movements_portfolio_id_source_key_key" ON "cash_movements"("portfolio_id", "source_key");

-- CreateIndex
CREATE INDEX "manual_quotes_user_id_portfolio_id_idx" ON "manual_quotes"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "manual_quotes_portfolio_id_reference_date_symbol_key" ON "manual_quotes"("portfolio_id", "reference_date", "symbol");

-- CreateIndex
CREATE INDEX "position_allocations_user_id_portfolio_id_idx" ON "position_allocations"("user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "target_plans_user_id_portfolio_id_idx" ON "target_plans"("user_id", "portfolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "target_plans_id_user_id_portfolio_id_key" ON "target_plans"("id", "user_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "allocation_targets_user_id_portfolio_id_idx" ON "allocation_targets"("user_id", "portfolio_id");

-- AddForeignKey
ALTER TABLE "portfolios" ADD CONSTRAINT "portfolios_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_imports" ADD CONSTRAINT "data_imports_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_institution_id_user_id_portfolio_id_fkey" FOREIGN KEY ("institution_id", "user_id", "portfolio_id") REFERENCES "institutions"("id", "user_id", "portfolio_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portfolio_months" ADD CONSTRAINT "portfolio_months_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_portfolio_month_id_user_id_portfolio_id_fkey" FOREIGN KEY ("portfolio_month_id", "user_id", "portfolio_id") REFERENCES "portfolio_months"("id", "user_id", "portfolio_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_account_id_user_id_portfolio_id_fkey" FOREIGN KEY ("account_id", "user_id", "portfolio_id") REFERENCES "accounts"("id", "user_id", "portfolio_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_asset_id_user_id_portfolio_id_fkey" FOREIGN KEY ("asset_id", "user_id", "portfolio_id") REFERENCES "assets"("id", "user_id", "portfolio_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_transactions" ADD CONSTRAINT "position_transactions_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_transactions" ADD CONSTRAINT "position_transactions_position_id_user_id_portfolio_id_fkey" FOREIGN KEY ("position_id", "user_id", "portfolio_id") REFERENCES "positions"("id", "user_id", "portfolio_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_books" ADD CONSTRAINT "cash_books_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_quotes" ADD CONSTRAINT "manual_quotes_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_allocations" ADD CONSTRAINT "position_allocations_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_allocations" ADD CONSTRAINT "position_allocations_position_id_user_id_portfolio_id_fkey" FOREIGN KEY ("position_id", "user_id", "portfolio_id") REFERENCES "positions"("id", "user_id", "portfolio_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "target_plans" ADD CONSTRAINT "target_plans_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "allocation_targets" ADD CONSTRAINT "allocation_targets_portfolio_id_user_id_fkey" FOREIGN KEY ("portfolio_id", "user_id") REFERENCES "portfolios"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "allocation_targets" ADD CONSTRAINT "allocation_targets_plan_id_user_id_portfolio_id_fkey" FOREIGN KEY ("plan_id", "user_id", "portfolio_id") REFERENCES "target_plans"("id", "user_id", "portfolio_id") ON DELETE CASCADE ON UPDATE CASCADE;


-- New accounts receive one named, empty portfolio. Legacy local import/seed tools
-- that omit a portfolio are assigned to their owner's first portfolio.
CREATE FUNCTION create_initial_portfolio() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
 INSERT INTO portfolios(id,user_id,name,reporting_currency,enabled_currencies,benchmark,risk_free_rate,mcp_enabled,position_columns,created_at,updated_at)
 VALUES(NEW.id,NEW.id,NEW.portfolio_name,NEW.reporting_currency,NEW.enabled_currencies,NEW.benchmark,NEW.risk_free_rate,NEW.mcp_enabled,NEW.position_columns,NEW.created_at,NEW.updated_at);
 RETURN NEW;
END $$;
CREATE TRIGGER initial_portfolio AFTER INSERT ON users FOR EACH ROW EXECUTE FUNCTION create_initial_portfolio();
CREATE FUNCTION assign_initial_portfolio() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
 IF NEW.portfolio_id IS NULL THEN
  SELECT id INTO NEW.portfolio_id FROM portfolios WHERE user_id=NEW.user_id ORDER BY created_at,id LIMIT 1;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER default_portfolio BEFORE INSERT ON "data_imports" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "institutions" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "accounts" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "assets" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "portfolio_months" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "positions" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "position_transactions" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "cash_books" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "cash_movements" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "manual_quotes" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "position_allocations" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "target_plans" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
CREATE TRIGGER default_portfolio BEFORE INSERT ON "allocation_targets" FOR EACH ROW EXECUTE FUNCTION assign_initial_portfolio();
UPDATE oauth_consent SET "referenceId"="userId"::text WHERE "referenceId" IS NULL AND scopes @> ARRAY['portfolio:read'];
UPDATE oauth_access_token SET "referenceId"="userId"::text WHERE "referenceId" IS NULL AND scopes @> ARRAY['portfolio:read'];
UPDATE oauth_refresh_token SET "referenceId"="userId"::text WHERE "referenceId" IS NULL AND scopes @> ARRAY['portfolio:read'];

COMMIT;
