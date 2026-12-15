import { PrismaClient } from '@prisma/client';
import { StorageService } from './storage.service';
import { UploadCategory } from './storage.types';

const isDryRun = process.argv.includes('--dry-run');

async function migrateTable(
  label: string,
  category: UploadCategory,
  storage: StorageService,
  fetchRows: () => Promise<Array<{ id: string; value: string | null }>>,
  updateRow: (id: string, newUrl: string) => Promise<void>,
) {
  const rows = await fetchRows();
  let migrated = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    if (!row.value || !row.value.startsWith('data:')) {
      skipped += 1;
      continue;
    }

    if (isDryRun) {
      migrated += 1;
      continue;
    }

    try {
      const saved = await storage.saveDataUrl(row.value, category);
      await updateRow(row.id, saved.url);
      migrated += 1;
    } catch (error) {
      failed += 1;
      const message =
        error instanceof Error ? error.message : 'Erro desconhecido';
      console.error(
        `[${label}] Falha ao migrar registro ${row.id}: ${message}`,
      );
    }
  }

  console.log(
    `[${label}] processados=${rows.length} migrados=${migrated} ignorados=${skipped} falhas=${failed}${isDryRun ? ' (dry-run)' : ''}`,
  );

  return failed;
}

async function main() {
  const prisma = new PrismaClient();
  const storage = new StorageService();

  console.log(
    `Iniciando migração de imagens Base64 para disco em ${storage.getBaseDir()}${isDryRun ? ' [DRY-RUN]' : ''}`,
  );

  let totalFailures = 0;

  try {
    totalFailures += await migrateTable(
      'Notice.coverImage',
      'notices',
      storage,
      async () => {
        const rows = await prisma.notice.findMany({
          where: { coverImage: { startsWith: 'data:' } },
          select: { id: true, coverImage: true },
        });
        return rows.map((r) => ({ id: r.id, value: r.coverImage }));
      },
      async (id, newUrl) => {
        await prisma.notice.update({
          where: { id },
          data: { coverImage: newUrl },
        });
      },
    );

    totalFailures += await migrateTable(
      'Benefit.image',
      'benefits',
      storage,
      async () => {
        const rows = await prisma.benefit.findMany({
          where: { image: { startsWith: 'data:' } },
          select: { id: true, image: true },
        });
        return rows.map((r) => ({ id: r.id, value: r.image }));
      },
      async (id, newUrl) => {
        await prisma.benefit.update({
          where: { id },
          data: { image: newUrl },
        });
      },
    );

    totalFailures += await migrateTable(
      'User.avatarUrl',
      'avatars',
      storage,
      async () => {
        const rows = await prisma.user.findMany({
          where: { avatarUrl: { startsWith: 'data:' } },
          select: { id: true, avatarUrl: true },
        });
        return rows.map((r) => ({ id: r.id, value: r.avatarUrl }));
      },
      async (id, newUrl) => {
        await prisma.user.update({
          where: { id },
          data: { avatarUrl: newUrl },
        });
      },
    );

    totalFailures += await migrateTable(
      'User.photoUrl',
      'photos',
      storage,
      async () => {
        const rows = await prisma.user.findMany({
          where: { photoUrl: { startsWith: 'data:' } },
          select: { id: true, photoUrl: true },
        });
        return rows.map((r) => ({ id: r.id, value: r.photoUrl }));
      },
      async (id, newUrl) => {
        await prisma.user.update({
          where: { id },
          data: { photoUrl: newUrl },
        });
      },
    );

    if (totalFailures > 0) {
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
