import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { StorageService } from './storage.service';

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_HEADER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
]);
const WEBP_HEADER = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x14, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]);

describe('StorageService', () => {
  let tempDir: string;
  let service: StorageService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'assec-storage-test-'));
    process.env.UPLOAD_DIR = tempDir;
    service = new StorageService();
  });

  afterEach(async () => {
    delete process.env.UPLOAD_DIR;
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('persists valid PNG, JPEG and WebP images with UUID filenames and safe permissions', async () => {
    const pngRes = await service.saveDataUrl(
      `data:image/png;base64,${PNG_HEADER.toString('base64')}`,
      'notices',
    );
    const jpgRes = await service.saveDataUrl(
      `data:image/jpeg;base64,${JPEG_HEADER.toString('base64')}`,
      'benefits',
    );
    const webpRes = await service.saveDataUrl(
      `data:image/webp;base64,${WEBP_HEADER.toString('base64')}`,
      'avatars',
    );

    expect(pngRes.url).toMatch(/^\/uploads\/notices\/[0-9a-f-]{36}\.png$/);
    expect(jpgRes.url).toMatch(/^\/uploads\/benefits\/[0-9a-f-]{36}\.jpg$/);
    expect(webpRes.url).toMatch(/^\/uploads\/avatars\/[0-9a-f-]{36}\.webp$/);

    const writtenPath = path.join(
      tempDir,
      webpRes.url.replace('/uploads/', ''),
    );
    const stat = await fs.stat(writtenPath);
    expect(stat.isFile()).toBe(true);
    expect(stat.mode & 0o777).toBe(0o640);
  });

  it('rejects SVG XSS payloads', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>`;
    const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

    await expect(service.saveDataUrl(dataUrl, 'notices')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects spoofed MIME headers when magic bytes are HTML/JS or mismatched', async () => {
    const htmlSpoof = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
    const mismatch = `data:image/png;base64,${JPEG_HEADER.toString('base64')}`;

    await expect(service.saveDataUrl(htmlSpoof, 'avatars')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.saveDataUrl(mismatch, 'avatars')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects oversized uploads exceeding category limit (DoS protection)', async () => {
    const oversizedAvatar = Buffer.concat([
      PNG_HEADER,
      Buffer.alloc(2 * 1024 * 1024 + 1024, 0x41),
    ]);
    const dataUrl = `data:image/png;base64,${oversizedAvatar.toString('base64')}`;

    await expect(service.saveDataUrl(dataUrl, 'avatars')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('blocks path traversal, null bytes, invalid categories, and prefix bypasses in resolveSafeFile', () => {
    const validUuid = '123e4567-e89b-12d3-a456-426614174000';

    expect(() =>
      service.resolveSafeFile('notices', `../${validUuid}.png`),
    ).toThrow(BadRequestException);
    expect(() =>
      service.resolveSafeFile('notices', `..\\${validUuid}.png`),
    ).toThrow(BadRequestException);
    expect(() =>
      service.resolveSafeFile('notices', `%2e%2e/${validUuid}.png`),
    ).toThrow(BadRequestException);
    expect(() =>
      service.resolveSafeFile('notices', `${validUuid}.png\0.jpg`),
    ).toThrow(BadRequestException);
    expect(() =>
      service.resolveSafeFile('notices-evil', `${validUuid}.png`),
    ).toThrow(BadRequestException);
    expect(() =>
      service.resolveSafeFile('notices', `${validUuid}.svg`),
    ).toThrow(BadRequestException);

    const safe = service.resolveSafeFile('notices', `${validUuid}.webp`);
    expect(safe.filePath).toBe(
      path.join(tempDir, 'notices', `${validUuid}.webp`),
    );
    expect(safe.mimeType).toBe('image/webp');
  });

  it('rejects unsafe image URL schemes like javascript: in persistIfDataUrl', async () => {
    await expect(
      service.persistIfDataUrl('javascript:alert(1)', 'notices'),
    ).rejects.toThrow(BadRequestException);
  });

  it('deletes valid stored upload URLs and ignores external/traversal URLs safely', async () => {
    const saved = await service.saveDataUrl(
      `data:image/png;base64,${PNG_HEADER.toString('base64')}`,
      'notices',
    );
    const fullPath = path.join(tempDir, saved.url.replace('/uploads/', ''));

    await expect(fs.stat(fullPath)).resolves.toBeDefined();
    await service.deleteByUrl(saved.url);
    await expect(fs.stat(fullPath)).rejects.toThrow();

    // Non-matching or external paths should be safely ignored
    await expect(
      service.deleteByUrl('https://cdn.example.com/test.png'),
    ).resolves.toBeUndefined();
    await expect(
      service.deleteByUrl('/uploads/../../etc/passwd'),
    ).resolves.toBeUndefined();
  });

  it('saves valid private documents (PDF/PNG) outside public uploads with 0640 mode and deletes safely', async () => {
    const pdfPayload = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj', 'ascii');
    const savedPdf = await service.savePrivateDocument(
      `data:application/pdf;base64,${pdfPayload.toString('base64')}`,
    );

    expect(savedPdf.key).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(savedPdf.mimeType).toBe('application/pdf');

    const { filePath, mimeType, ext } = service.resolveSafePrivateDocument(
      savedPdf.key,
    );
    expect(mimeType).toBe('application/pdf');
    expect(ext).toBe('pdf');
    expect(filePath).toBe(
      path.join(tempDir, 'private', 'dependent-docs', savedPdf.key),
    );

    const stat = await fs.stat(filePath);
    expect(stat.isFile()).toBe(true);
    expect(stat.mode & 0o777).toBe(0o640);

    await service.deletePrivateDocument(savedPdf.key);
    await expect(fs.stat(filePath)).rejects.toThrow();
  });

  it('rejects spoofed PDFs, SVGs, oversized documents (>5 MB), and traversal keys on private docs', async () => {
    const htmlSpoofedPdf = `data:application/pdf;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
    const svg = `data:image/svg+xml;base64,${Buffer.from('<svg onload="alert(1)"/>').toString('base64')}`;
    const zipBytes = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const zipSpoofed = `data:application/pdf;base64,${zipBytes.toString('base64')}`;
    const oversizedPdf = Buffer.concat([
      Buffer.from('%PDF-1.7\n', 'ascii'),
      Buffer.alloc(5 * 1024 * 1024 + 1024, 0x41),
    ]);

    await expect(service.savePrivateDocument(htmlSpoofedPdf)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.savePrivateDocument(svg)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.savePrivateDocument(zipSpoofed)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.savePrivateDocument(
        `data:application/pdf;base64,${oversizedPdf.toString('base64')}`,
      ),
    ).rejects.toThrow(BadRequestException);

    const validUuid = '123e4567-e89b-12d3-a456-426614174000';
    expect(() =>
      service.resolveSafePrivateDocument(`../${validUuid}.pdf`),
    ).toThrow(BadRequestException);
    expect(() =>
      service.resolveSafePrivateDocument(`${validUuid}.svg`),
    ).toThrow(BadRequestException);
  });
});
