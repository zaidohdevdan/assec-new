-- CreateEnum
CREATE TYPE "public"."DependentRelationship" AS ENUM ('CONJUGE', 'COMPANHEIRO', 'FILHO', 'FILHA', 'ENTEADO', 'PAI', 'MAE', 'OUTRO');

-- CreateTable
CREATE TABLE "public"."Dependent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "relationship" "public"."DependentRelationship" NOT NULL,
    "birthDate" TIMESTAMP(3) NOT NULL,
    "cpf" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dependent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Dependent_userId_idx" ON "public"."Dependent"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Dependent_userId_cpf_key" ON "public"."Dependent"("userId", "cpf");

-- AddForeignKey
ALTER TABLE "public"."Dependent" ADD CONSTRAINT "Dependent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
