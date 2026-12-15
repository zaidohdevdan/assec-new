-- Additive and idempotent migration for Schedule professional snapshot, cancellation audit and indexes
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "professionalId" TEXT;
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "professionalName" TEXT;
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "professionalEmail" TEXT;
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "cancelledBy" TEXT;
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3);

-- Backfill snapshot fields from linked ScheduleSlot + User when missing
UPDATE "Schedule" s
SET
  "professionalId" = sl."professionalId",
  "professionalName" = u."name",
  "professionalEmail" = u."email"
FROM "ScheduleSlot" sl
JOIN "User" u ON u."id" = sl."professionalId"
WHERE s."slotId" = sl."id"
  AND s."professionalId" IS NULL;

CREATE INDEX IF NOT EXISTS "Schedule_userId_date_idx" ON "Schedule"("userId", "date");
CREATE INDEX IF NOT EXISTS "Schedule_status_idx" ON "Schedule"("status");
