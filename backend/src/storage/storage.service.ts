import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import {
  CATEGORY_MAX_BYTES,
  StoredImageResult,
  UPLOAD_CATEGORIES,
  UploadCategory,
} from './storage.types';

const DATA_URL_REGEX =
  /^data:(image\/(?:webp|png|jpeg|jpg));base64,([A-Za-z0-9+/=]+)$/;

const PRIVATE_DOC_DATA_URL_REGEX =
  /^data:(application\/pdf|image\/(?:webp|png|jpeg|jpg));base64,([A-Za-z0-9+/=]+)$/;

const UUID_IMAGE_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg)$/;

const PRIVATE_DOC_KEY_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|webp|png|jpg)$/;

const LOCAL_UPLOAD_URL_REGEX =
  /^\/uploads\/(notices|benefits|avatars|photos)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg))$/;

const PRIVATE_DOC_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const EXT_TO_MIME: Record<
  'webp' | 'png' | 'jpg' | 'pdf',
  'image/webp' | 'image/png' | 'image/jpeg' | 'application/pdf'
> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  pdf: 'application/pdf',
};

@Injectable()
export class StorageService {
  private readonly baseDir: string;

  constructor(@Optional() private readonly configService?: ConfigService) {
    const configuredDir =
      this.configService?.get<string>('UPLOAD_DIR') ||
      process.env.UPLOAD_DIR ||
      path.join(process.cwd(), 'uploads');
    this.baseDir = path.resolve(configuredDir);
  }

  getBaseDir(): string {
    return this.baseDir;
  }

  detectImageSignature(buffer: Buffer): {
    mimeType: 'image/webp' | 'image/png' | 'image/jpeg';
    ext: 'webp' | 'png' | 'jpg';
  } | null {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return { mimeType: 'image/png', ext: 'png' };
    }

    // JPEG: FF D8 FF
    if (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      return { mimeType: 'image/jpeg', ext: 'jpg' };
    }

    // WebP: RIFF....WEBP
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { mimeType: 'image/webp', ext: 'webp' };
    }

    return null;
  }

  async saveDataUrl(
    dataUrl: string,
    category: UploadCategory,
  ): Promise<StoredImageResult> {
    if (!UPLOAD_CATEGORIES.includes(category)) {
      throw new BadRequestException('Categoria de upload inválida.');
    }

    if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
      throw new BadRequestException('Imagem inválida ou vazia.');
    }

    const trimmed = dataUrl.trim();
    const maxBytes = CATEGORY_MAX_BYTES[category];
    const maxEncodedLength = Math.ceil(maxBytes * 1.4) + 64;

    if (trimmed.length > maxEncodedLength) {
      throw new BadRequestException(
        `A imagem excede o limite máximo permitido (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      );
    }

    const match = trimmed.match(DATA_URL_REGEX);
    if (!match) {
      throw new BadRequestException(
        'Formato não permitido. Envie apenas imagens PNG, JPEG ou WebP em Base64.',
      );
    }

    const declaredMime =
      match[1] === 'image/jpg'
        ? 'image/jpeg'
        : (match[1] as 'image/webp' | 'image/png' | 'image/jpeg');
    const base64Payload = match[2];

    const buffer = Buffer.from(base64Payload, 'base64');
    if (buffer.length === 0 || buffer.length > maxBytes) {
      throw new BadRequestException(
        `Tamanho de arquivo inválido. Limite máximo: ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      );
    }

    const detected = this.detectImageSignature(buffer);
    if (!detected) {
      throw new BadRequestException(
        'Conteúdo de arquivo inválido. A assinatura binária não corresponde a PNG, JPEG ou WebP.',
      );
    }

    if (detected.mimeType !== declaredMime) {
      throw new BadRequestException(
        'Tipo MIME declarado não corresponde ao conteúdo real do arquivo.',
      );
    }

    // TODO(security): Integrate optional ClamAV antivirus scanning or server-side
    // image re-encoding (e.g. sharp) when container RAM budget allows; client
    // canvas already re-encodes new uploads into clean WebP/JPEG streams.

    const filename = `${randomUUID()}.${detected.ext}`;
    const categoryDir = path.resolve(this.baseDir, category);
    if (!categoryDir.startsWith(this.baseDir + path.sep)) {
      throw new BadRequestException('Diretório de destino inválido.');
    }

    const targetPath = path.resolve(categoryDir, filename);
    if (!targetPath.startsWith(categoryDir + path.sep)) {
      throw new BadRequestException('Caminho de arquivo inválido.');
    }

    await fs.mkdir(categoryDir, { recursive: true, mode: 0o755 });
    await fs.chmod(categoryDir, 0o755);
    await fs.writeFile(targetPath, buffer, { mode: 0o644 });
    await fs.chmod(targetPath, 0o644);

    return {
      url: `/uploads/${category}/${filename}`,
      mimeType: detected.mimeType,
      size: buffer.length,
    };
  }

  async persistIfDataUrl(
    value: string | null | undefined,
    category: UploadCategory,
  ): Promise<string | null | undefined> {
    if (value === undefined) return undefined;
    if (value === null) return null;

    const trimmed = value.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('data:')) {
      const stored = await this.saveDataUrl(trimmed, category);
      return stored.url;
    }

    if (
      (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://')
    ) {
      if (trimmed.includes('..') || trimmed.includes('\\')) {
        throw new BadRequestException('URL de imagem inválida.');
      }
      return trimmed;
    }

    throw new BadRequestException(
      'URL de imagem inválida. Utilize upload de imagem ou endereço HTTP(S).',
    );
  }

  resolveSafeFile(
    category: string,
    filename: string,
  ): {
    filePath: string;
    mimeType: 'image/webp' | 'image/png' | 'image/jpeg';
  } {
    if (!UPLOAD_CATEGORIES.includes(category as UploadCategory)) {
      throw new BadRequestException('Categoria de arquivo inválida.');
    }

    const cleanName = path.basename(filename);
    if (cleanName !== filename || !UUID_IMAGE_FILENAME_REGEX.test(cleanName)) {
      throw new BadRequestException('Nome de arquivo inválido.');
    }

    const categoryDir = path.resolve(this.baseDir, category);
    const resolved = path.resolve(categoryDir, cleanName);

    if (!resolved.startsWith(categoryDir + path.sep)) {
      throw new BadRequestException('Caminho de arquivo não permitido.');
    }

    const ext = cleanName.split('.').pop() as 'webp' | 'png' | 'jpg';
    const mimeType =
      ext === 'webp'
        ? 'image/webp'
        : ext === 'png'
          ? 'image/png'
          : 'image/jpeg';
    return {
      filePath: resolved,
      mimeType,
    };
  }

  async deleteByUrl(url: string | null | undefined): Promise<void> {
    if (!url || typeof url !== 'string') return;
    const match = url.trim().match(LOCAL_UPLOAD_URL_REGEX);
    if (!match) return;

    const category = match[1];
    const filename = match[2];
    const { filePath } = this.resolveSafeFile(category, filename);

    try {
      await fs.unlink(filePath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        throw error;
      }
    }
  }

  detectDocumentSignature(buffer: Buffer): {
    mimeType: 'application/pdf' | 'image/webp' | 'image/png' | 'image/jpeg';
    ext: 'pdf' | 'webp' | 'png' | 'jpg';
  } | null {
    // PDF: %PDF-
    if (
      buffer.length >= 5 &&
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46 &&
      buffer[4] === 0x2d
    ) {
      return { mimeType: 'application/pdf', ext: 'pdf' };
    }

    return this.detectImageSignature(buffer);
  }

  async savePrivateDocument(dataUrl: string): Promise<{
    key: string;
    mimeType: 'application/pdf' | 'image/webp' | 'image/png' | 'image/jpeg';
    size: number;
  }> {
    if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
      throw new BadRequestException('Documento comprobatório inválido.');
    }

    const trimmed = dataUrl.trim();
    const maxEncodedLength = Math.ceil(PRIVATE_DOC_MAX_BYTES * 1.4) + 64;
    if (trimmed.length > maxEncodedLength) {
      throw new BadRequestException(
        'O documento excede o limite máximo permitido (5 MB).',
      );
    }

    const match = trimmed.match(PRIVATE_DOC_DATA_URL_REGEX);
    if (!match) {
      throw new BadRequestException(
        'Formato não permitido. Envie apenas PDF, PNG, JPEG ou WebP.',
      );
    }

    const declaredMime =
      match[1] === 'image/jpg'
        ? 'image/jpeg'
        : (match[1] as
            | 'application/pdf'
            | 'image/webp'
            | 'image/png'
            | 'image/jpeg');
    const buffer = Buffer.from(match[2], 'base64');

    if (buffer.length === 0 || buffer.length > PRIVATE_DOC_MAX_BYTES) {
      throw new BadRequestException(
        'Tamanho do documento inválido. Limite máximo: 5 MB.',
      );
    }

    const detected = this.detectDocumentSignature(buffer);
    if (!detected) {
      throw new BadRequestException(
        'Assinatura binária inválida. Envie um arquivo PDF, PNG, JPEG ou WebP legítimo.',
      );
    }

    if (detected.mimeType !== declaredMime) {
      throw new BadRequestException(
        'O tipo de arquivo declarado não corresponde ao conteúdo real do documento.',
      );
    }

    // TODO(security): Add optional ClamAV/CDR pipeline when container RAM budget allows.
    const key = `${randomUUID()}.${detected.ext}`;
    const privateDir = path.resolve(this.baseDir, 'private', 'dependent-docs');
    if (!privateDir.startsWith(this.baseDir + path.sep)) {
      throw new BadRequestException('Diretório privado inválido.');
    }

    const targetPath = path.resolve(privateDir, key);
    if (!targetPath.startsWith(privateDir + path.sep)) {
      throw new BadRequestException('Caminho de documento inválido.');
    }

    await fs.mkdir(privateDir, { recursive: true, mode: 0o750 });
    await fs.writeFile(targetPath, buffer, { mode: 0o640 });

    return {
      key,
      mimeType: detected.mimeType,
      size: buffer.length,
    };
  }

  resolveSafePrivateDocument(key: string): {
    filePath: string;
    mimeType: 'application/pdf' | 'image/webp' | 'image/png' | 'image/jpeg';
    ext: 'pdf' | 'webp' | 'png' | 'jpg';
  } {
    const cleanKey = path.basename(key);
    if (cleanKey !== key || !PRIVATE_DOC_KEY_REGEX.test(cleanKey)) {
      throw new BadRequestException('Identificador de documento inválido.');
    }

    const privateDir = path.resolve(this.baseDir, 'private', 'dependent-docs');
    const resolved = path.resolve(privateDir, cleanKey);
    if (!resolved.startsWith(privateDir + path.sep)) {
      throw new BadRequestException('Caminho de documento não permitido.');
    }

    const ext = cleanKey.split('.').pop() as 'pdf' | 'webp' | 'png' | 'jpg';
    return {
      filePath: resolved,
      mimeType: EXT_TO_MIME[ext],
      ext,
    };
  }

  async deletePrivateDocument(key: string | null | undefined): Promise<void> {
    if (!key || typeof key !== 'string') return;
    const cleanKey = path.basename(key.trim());
    if (cleanKey !== key.trim() || !PRIVATE_DOC_KEY_REGEX.test(cleanKey)) {
      return;
    }

    const { filePath } = this.resolveSafePrivateDocument(cleanKey);
    try {
      await fs.unlink(filePath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        throw error;
      }
    }
  }
}
