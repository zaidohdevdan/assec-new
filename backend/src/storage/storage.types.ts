import { Role } from '@prisma/client';

export const UPLOAD_CATEGORIES = [
  'notices',
  'benefits',
  'avatars',
  'photos',
] as const;

export type UploadCategory = (typeof UPLOAD_CATEGORIES)[number];

export const CATEGORY_MAX_BYTES: Record<UploadCategory, number> = {
  notices: 5 * 1024 * 1024, // 5 MB
  benefits: 5 * 1024 * 1024, // 5 MB
  avatars: 2 * 1024 * 1024, // 2 MB
  photos: 2 * 1024 * 1024, // 2 MB
};

export const CATEGORY_ALLOWED_ROLES: Record<UploadCategory, readonly Role[]> = {
  avatars: [
    Role.USER,
    Role.ADMIN,
    Role.PROFESSIONAL,
    Role.PRESIDENT,
    Role.CONTABILIDADE,
    Role.EDITOR,
  ],
  notices: [Role.ADMIN, Role.EDITOR, Role.PRESIDENT],
  benefits: [Role.ADMIN, Role.EDITOR, Role.PRESIDENT],
  photos: [Role.ADMIN],
};

export interface StoredImageResult {
  url: string;
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg';
  size: number;
}
