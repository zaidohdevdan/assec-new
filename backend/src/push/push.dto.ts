import { z } from 'zod';

const IPV4_REGEX = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * Validates that a Web Push subscription endpoint is a public HTTPS URL
 * and cannot target localhost, loopback, link-local, or private network hosts (SSRF defense).
 */
export function isSafePushEndpoint(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (trimmed.length < 12 || trimmed.length > 2048) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || !hostname.includes('.')) return false;
  if (hostname.includes(':')) return false; // IPv6 literal
  if (IPV4_REGEX.test(hostname)) return false; // IPv4 literal

  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localdomain')
  ) {
    return false;
  }

  return true;
}

export const subscribePushSchema = z
  .object({
    endpoint: z
      .string({ message: 'Endpoint de notificação inválido.' })
      .trim()
      .refine(isSafePushEndpoint, {
        message: 'Endpoint de notificação push inválido ou não permitido.',
      }),
    keys: z
      .object({
        p256dh: z.string().trim().min(20).max(512),
        auth: z.string().trim().min(10).max(256),
      })
      .strip(),
  })
  .strip();

export const unsubscribePushSchema = z
  .object({
    endpoint: z.string().trim().min(10).max(2048),
  })
  .strip();

export const broadcastPushSchema = z
  .object({
    title: z
      .string({ message: 'Título é obrigatório.' })
      .trim()
      .min(2, 'O título deve ter pelo menos 2 caracteres.')
      .max(120, 'O título deve ter no máximo 120 caracteres.'),
    body: z
      .string({ message: 'Mensagem é obrigatória.' })
      .trim()
      .min(2, 'A mensagem deve ter pelo menos 2 caracteres.')
      .max(500, 'A mensagem deve ter no máximo 500 caracteres.'),
    url: z
      .string()
      .trim()
      .regex(
        /^\/(?!\/)/,
        'A URL de destino deve ser um caminho relativo interno do portal.',
      )
      .max(256)
      .optional(),
  })
  .strip();

export type SubscribePushDto = z.infer<typeof subscribePushSchema>;
export type UnsubscribePushDto = z.infer<typeof unsubscribePushSchema>;
export type BroadcastPushDto = z.infer<typeof broadcastPushSchema>;
