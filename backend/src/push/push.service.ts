import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type * as WebPushLib from 'web-push';
import { PrismaService } from '../prisma/prisma.service';
import { SubscribePushDto } from './push.dto';

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
}

export const MAX_SUBSCRIPTIONS_PER_USER = 5;

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly configured: boolean;
  private readonly publicKey: string | null;
  private readonly privateKey: string | null;
  private readonly subject: string;
  private webPushPromise: Promise<typeof WebPushLib> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configService?: ConfigService,
  ) {
    const pub = (
      this.configService?.get<string>('VAPID_PUBLIC_KEY') ||
      process.env.VAPID_PUBLIC_KEY ||
      ''
    ).trim();
    const priv = (
      this.configService?.get<string>('VAPID_PRIVATE_KEY') ||
      process.env.VAPID_PRIVATE_KEY ||
      ''
    ).trim();
    this.subject = (
      this.configService?.get<string>('VAPID_SUBJECT') ||
      process.env.VAPID_SUBJECT ||
      'mailto:contato@assecce.com.br'
    ).trim();

    if (pub && priv) {
      this.configured = true;
      this.publicKey = pub;
      this.privateKey = priv;
    } else {
      this.configured = false;
      this.publicKey = null;
      this.privateKey = null;
    }
  }

  private async getWebPush(): Promise<typeof WebPushLib> {
    if (!this.webPushPromise) {
      this.webPushPromise = (async () => {
        let mod: unknown;
        try {
          // Works with Jest mocks and Node 22.12+ CJS/ESM require(esm)
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          mod = require('web-push');
        } catch {
          mod = await import('web-push');
        }
        const lib =
          (mod as { default?: typeof WebPushLib }).default ??
          (mod as typeof WebPushLib);
        if (this.publicKey && this.privateKey) {
          lib.setVapidDetails(this.subject, this.publicKey, this.privateKey);
        }
        return lib;
      })();
    }
    return this.webPushPromise;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  async getStatusForUser(userId: string) {
    const subscribedCount = await this.prisma.pushSubscription.count({
      where: { userId },
    });

    return {
      configured: this.configured,
      publicKey: this.publicKey,
      subscribedCount,
    };
  }

  async subscribe(userId: string, dto: SubscribePushDto, userAgent?: string) {
    const subscription = await this.prisma.pushSubscription.upsert({
      where: { endpoint: dto.endpoint },
      create: {
        userId,
        endpoint: dto.endpoint,
        p256dh: dto.keys.p256dh,
        auth: dto.keys.auth,
        userAgent: userAgent ? userAgent.slice(0, 300) : null,
      },
      update: {
        userId,
        p256dh: dto.keys.p256dh,
        auth: dto.keys.auth,
        userAgent: userAgent ? userAgent.slice(0, 300) : null,
      },
    });

    // Enforce per-user device limit by pruning oldest subscriptions
    const userSubs = await this.prisma.pushSubscription.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });

    if (userSubs.length > MAX_SUBSCRIPTIONS_PER_USER) {
      const staleIds = userSubs
        .slice(MAX_SUBSCRIPTIONS_PER_USER)
        .map((s) => s.id);
      await this.prisma.pushSubscription.deleteMany({
        where: { id: { in: staleIds } },
      });
    }

    return {
      id: subscription.id,
      endpoint: subscription.endpoint,
    };
  }

  async unsubscribe(userId: string, endpoint: string) {
    const result = await this.prisma.pushSubscription.deleteMany({
      where: { userId, endpoint },
    });
    return { removed: result.count };
  }

  private async dispatchSingle(
    sub: { id: string; endpoint: string; p256dh: string; auth: string },
    serializedPayload: string,
  ): Promise<'sent' | 'removed' | 'failed'> {
    try {
      const webpush = await this.getWebPush();
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        serializedPayload,
      );
      return 'sent';
    } catch (error) {
      const statusCode = (error as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await this.prisma.pushSubscription
          .delete({ where: { id: sub.id } })
          .catch(() => {});
        return 'removed';
      }
      this.logger.warn(
        `Falha ao enviar Web Push para inscrição ${sub.id}: status=${statusCode ?? 'unknown'}`,
      );
      return 'failed';
    }
  }

  async sendToUser(userId: string, payload: PushNotificationPayload) {
    if (!this.configured) {
      return { sent: 0, removed: 0, failed: 0 };
    }

    const subs = await this.prisma.pushSubscription.findMany({
      where: { userId },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });

    if (subs.length === 0) {
      return { sent: 0, removed: 0, failed: 0 };
    }

    const serialized = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url ?? '/portal',
    });

    let sent = 0;
    let removed = 0;
    let failed = 0;

    const results = await Promise.all(
      subs.map((sub) => this.dispatchSingle(sub, serialized)),
    );
    for (const outcome of results) {
      if (outcome === 'sent') sent += 1;
      else if (outcome === 'removed') removed += 1;
      else failed += 1;
    }

    return { sent, removed, failed };
  }

  async broadcastToAll(payload: PushNotificationPayload) {
    if (!this.configured) {
      return { sent: 0, removed: 0, failed: 0 };
    }

    const subs = await this.prisma.pushSubscription.findMany({
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });

    if (subs.length === 0) {
      return { sent: 0, removed: 0, failed: 0 };
    }

    const serialized = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url ?? '/noticias',
    });

    let sent = 0;
    let removed = 0;
    let failed = 0;

    const BATCH_SIZE = 20;
    for (let i = 0; i < subs.length; i += BATCH_SIZE) {
      const chunk = subs.slice(i, i + BATCH_SIZE);
      const outcomes = await Promise.all(
        chunk.map((sub) => this.dispatchSingle(sub, serialized)),
      );
      for (const outcome of outcomes) {
        if (outcome === 'sent') sent += 1;
        else if (outcome === 'removed') removed += 1;
        else failed += 1;
      }
    }

    return { sent, removed, failed };
  }
}
