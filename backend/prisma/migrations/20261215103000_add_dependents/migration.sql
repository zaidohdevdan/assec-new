-- CreateEnum
CREATE TYPE "public"."DependentRelationship" AS ENUM ('CONJUGE', 'COMPANHEIRO', 'FILHO', 'FILHA', 'ENTEADO', 'PAI', 'MAE', 'OUTRO');

-- CreateEnum
CREATE TYPE "public"."DependentStatus" AS ENUM ('PENDENTE', 'APROVADO', 'REJEITADO');

-- CreateTable
CREATE TABLE "public"."Dependent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "relationship" "public"."DependentRelationship" NOT NULL,
    "birthDate" TIMESTAMP(3) NOT NULL,
    "cpf" TEXT,
    "status" "public"."DependentStatus" NOT NULL DEFAULT 'PENDENTE',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "documentKey" TEXT,
    "documentMimeType" TEXT,
    "reviewNotes" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dependent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Dependent_userId_idx" ON "public"."Dependent"("userId");

-- CreateIndex
CREATE INDEX "Dependent_status_idx" ON "public"."Dependent"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Dependent_userId_cpf_key" ON "public"."Dependent"("userId", "cpf");

-- AddForeignKey
ALTER TABLE "public"."Dependent" ADD CONSTRAINT "Dependent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dependent" ADD CONSTRAINT "Dependent_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
