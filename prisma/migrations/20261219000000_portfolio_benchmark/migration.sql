ALTER TABLE "users" ADD COLUMN "benchmark" TEXT NOT NULL DEFAULT 'SP500';
ALTER TABLE "users" ADD CONSTRAINT "users_benchmark_check" CHECK ("benchmark" IN ('SP500', 'CDI', 'USD'));
