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

const UUID_IMAGE_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg)$/;

const LOCAL_UPLOAD_URL_REGEX =
  /^\/uploads\/(notices|benefits|avatars|photos)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg))$/;

const EXT_TO_MIME: Record<
  'webp' | 'png' | 'jpg',
  'image/webp' | 'image/png' | 'image/jpeg'
> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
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

    await fs.mkdir(categoryDir, { recursive: true, mode: 0o750 });
    await fs.writeFile(targetPath, buffer, { mode: 0o640 });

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
    return {
      filePath: resolved,
      mimeType: EXT_TO_MIME[ext],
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
}
