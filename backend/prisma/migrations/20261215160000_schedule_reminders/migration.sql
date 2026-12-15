-- Additive and idempotent migration for automatic appointment reminder tracking
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "reminder24hSentAt" TIMESTAMP(3);
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "reminder1hSentAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Schedule_status_date_idx" ON "Schedule"("status", "date");
