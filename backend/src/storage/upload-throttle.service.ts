import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

export type UploadThrottleScope = 'dependent-doc' | 'public-image';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * In-memory per-user and per-IP sliding-window rate limiter to mitigate DoS /
 * storage-exhaustion attacks on file upload endpoints.
 *
 * TODO(security): Move this state to Redis/Postgres before running more than
 * one backend replica.
 */
@Injectable()
export class UploadThrottleService {
  private readonly MAX_ENTRIES = 10_000;
  private readonly buckets = new Map<string, number[]>();

  consume(
    scope: UploadThrottleScope,
    userId: string,
    ip: string,
    now = Date.now(),
  ): void {
    this.prune(now);

    const normalizedUser = userId.trim() || 'anonymous';
    const normalizedIp = ip.trim() || 'unknown';

    if (scope === 'dependent-doc') {
      const userKey = `doc:user:${normalizedUser}`;
      const ipKey = `doc:ip:${normalizedIp}`;

      const userTimestamps = this.getActiveTimestamps(
        userKey,
        TWENTY_FOUR_HOURS_MS,
        now,
      );
      const userBurstCount = userTimestamps.filter(
        (ts) => now - ts < FIFTEEN_MINUTES_MS,
      ).length;

      if (userBurstCount >= 5) {
        throw new HttpException(
          'Limite de envios atingido (máximo 5 documentos a cada 15 minutos). Aguarde antes de tentar novamente.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (userTimestamps.length >= 15) {
        throw new HttpException(
          'Cota diária de envio de documentos atingida (máximo 15 por 24h). Tente novamente mais tarde.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const ipTimestamps = this.getActiveTimestamps(
        ipKey,
        FIFTEEN_MINUTES_MS,
        now,
      );
      if (ipTimestamps.length >= 15) {
        throw new HttpException(
          'Muitos envios originados desta rede. Aguarde alguns minutos e tente novamente.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      this.buckets.set(userKey, [...userTimestamps, now]);
      this.buckets.set(ipKey, [...ipTimestamps, now]);
      return;
    }

    const userKey = `img:user:${normalizedUser}`;
    const ipKey = `img:ip:${normalizedIp}`;

    const userTimestamps = this.getActiveTimestamps(
      userKey,
      FIFTEEN_MINUTES_MS,
      now,
    );
    if (userTimestamps.length >= 20) {
      throw new HttpException(
        'Limite de envios de imagem atingido. Aguarde alguns minutos antes de tentar novamente.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const ipTimestamps = this.getActiveTimestamps(
      ipKey,
      FIFTEEN_MINUTES_MS,
      now,
    );
    if (ipTimestamps.length >= 40) {
      throw new HttpException(
        'Muitos envios de imagem desta rede. Aguarde alguns minutos antes de tentar novamente.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.buckets.set(userKey, [...userTimestamps, now]);
    this.buckets.set(ipKey, [...ipTimestamps, now]);
  }

  reset(): void {
    this.buckets.clear();
  }

  private getActiveTimestamps(
    key: string,
    windowMs: number,
    now: number,
  ): number[] {
    const existing = this.buckets.get(key);
    if (!existing) return [];
    const active = existing.filter((ts) => now - ts < windowMs);
    if (active.length === 0) {
      this.buckets.delete(key);
    }
    return active;
  }

  private prune(now: number): void {
    if (this.buckets.size < this.MAX_ENTRIES) return;
    for (const [key, timestamps] of this.buckets) {
      const fresh = timestamps.filter((ts) => now - ts < TWENTY_FOUR_HOURS_MS);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, fresh);
      }
    }
  }
}
