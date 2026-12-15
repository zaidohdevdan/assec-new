import * as webpush from 'web-push';
import { isSafePushEndpoint } from './push.dto';
import { MAX_SUBSCRIPTIONS_PER_USER, PushService } from './push.service';

jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn(),
}));

describe('PushService & SSRF Endpoint Validation', () => {
  let prisma: {
    pushSubscription: {
      count: jest.Mock;
      upsert: jest.Mock;
      findMany: jest.Mock;
      deleteMany: jest.Mock;
      delete: jest.Mock;
    };
  };
  let service: PushService;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.VAPID_PUBLIC_KEY = 'BTestPublicVapidKey1234567890';
    process.env.VAPID_PRIVATE_KEY = 'TestPrivateVapidKey1234567890';
    process.env.VAPID_SUBJECT = 'mailto:contato@assecce.com.br';

    prisma = {
      pushSubscription: {
        count: jest.fn().mockResolvedValue(0),
        upsert: jest.fn(({ create }) =>
          Promise.resolve({ id: 'sub-1', ...create }),
        ),
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        delete: jest.fn().mockResolvedValue({ id: 'sub-stale' }),
      },
    };

    service = new PushService(prisma as never);
  });

  afterEach(() => {
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_SUBJECT;
  });

  it('rejects internal/private/non-HTTPS endpoints (SSRF defense) and accepts real push services', () => {
    expect(
      isSafePushEndpoint('https://fcm.googleapis.com/fcm/send/abc123'),
    ).toBe(true);
    expect(
      isSafePushEndpoint(
        'https://updates.push.services.mozilla.com/wpush/v2/xyz',
      ),
    ).toBe(true);

    expect(isSafePushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(
      false,
    );
    expect(isSafePushEndpoint('https://localhost:3001/hook')).toBe(false);
    expect(isSafePushEndpoint('https://127.0.0.1/hook')).toBe(false);
    expect(isSafePushEndpoint('https://169.254.169.254/latest/meta-data')).toBe(
      false,
    );
    expect(isSafePushEndpoint('https://10.0.0.5/internal')).toBe(false);
    expect(isSafePushEndpoint('https://backend:3001/internal')).toBe(false);
    expect(isSafePushEndpoint('https://[::1]/hook')).toBe(false);
    expect(
      isSafePushEndpoint('https://user:pass@fcm.googleapis.com/send'),
    ).toBe(false);
  });

  it('trims oldest subscriptions when exceeding MAX_SUBSCRIPTIONS_PER_USER', async () => {
    prisma.pushSubscription.findMany.mockResolvedValue(
      Array.from({ length: MAX_SUBSCRIPTIONS_PER_USER + 2 }, (_, i) => ({
        id: `sub-${i}`,
      })),
    );

    await service.subscribe('user-1', {
      endpoint: 'https://fcm.googleapis.com/fcm/send/new-device',
      keys: { p256dh: 'B'.repeat(40), auth: 'A'.repeat(16) },
    });

    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['sub-5', 'sub-6'] } },
    });
  });

  it('automatically removes expired 404/410 subscriptions during dispatch', async () => {
    prisma.pushSubscription.findMany.mockResolvedValue([
      {
        id: 'sub-ok',
        endpoint: 'https://fcm.googleapis.com/fcm/send/ok',
        p256dh: 'p256-ok',
        auth: 'auth-ok',
      },
      {
        id: 'sub-gone',
        endpoint: 'https://fcm.googleapis.com/fcm/send/gone',
        p256dh: 'p256-gone',
        auth: 'auth-gone',
      },
      {
        id: 'sub-notfound',
        endpoint: 'https://fcm.googleapis.com/fcm/send/404',
        p256dh: 'p256-404',
        auth: 'auth-404',
      },
    ]);

    const sendMock = webpush.sendNotification as jest.Mock;
    sendMock
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce({ statusCode: 410 })
      .mockRejectedValueOnce({ statusCode: 404 });

    const res = await service.broadcastToAll({
      title: 'Teste',
      body: 'Corpo',
      url: '/noticias',
    });

    expect(res).toEqual({ sent: 1, removed: 2, failed: 0 });
    expect(prisma.pushSubscription.delete).toHaveBeenCalledWith({
      where: { id: 'sub-gone' },
    });
    expect(prisma.pushSubscription.delete).toHaveBeenCalledWith({
      where: { id: 'sub-notfound' },
    });
  });
});
