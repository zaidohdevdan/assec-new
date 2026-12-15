import { HttpException } from '@nestjs/common';
import { UploadThrottleService } from './upload-throttle.service';

describe('UploadThrottleService (Anti-DoS)', () => {
  let throttle: UploadThrottleService;

  beforeEach(() => {
    throttle = new UploadThrottleService();
  });

  it('blocks more than 5 dependent document uploads per user within 15 minutes (429)', () => {
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 5; i++) {
      expect(() =>
        throttle.consume('dependent-doc', 'user-1', '10.0.0.1', t0 + i * 1000),
      ).not.toThrow();
    }

    try {
      throttle.consume('dependent-doc', 'user-1', '10.0.0.1', t0 + 6000);
      fail('Expected HttpException 429');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(429);
    }

    // Recovers after 15 minutes
    expect(() =>
      throttle.consume(
        'dependent-doc',
        'user-1',
        '10.0.0.1',
        t0 + 16 * 60 * 1000,
      ),
    ).not.toThrow();
  });

  it('enforces the 24-hour quota of 15 dependent document uploads per user', () => {
    const t0 = 1_700_000_000_000;

    // 3 batches of 5 spaced by 20 minutes = 15 uploads inside 1 hour (< 24h)
    for (let batch = 0; batch < 3; batch++) {
      const batchTime = t0 + batch * 20 * 60 * 1000;
      for (let i = 0; i < 5; i++) {
        throttle.consume(
          'dependent-doc',
          'user-daily',
          `10.0.1.${batch}`,
          batchTime + i,
        );
      }
    }

    // 16th upload even 20 minutes later still exceeds 24h cap of 15
    expect(() =>
      throttle.consume(
        'dependent-doc',
        'user-daily',
        '10.0.1.99',
        t0 + 65 * 60 * 1000,
      ),
    ).toThrow(HttpException);

    // Recovers cleanly after 24h
    expect(() =>
      throttle.consume(
        'dependent-doc',
        'user-daily',
        '10.0.1.99',
        t0 + 25 * 60 * 60 * 1000,
      ),
    ).not.toThrow();
  });

  it('enforces IP-level throttling across distinct user accounts', () => {
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 15; i++) {
      throttle.consume(
        'dependent-doc',
        `attacker-${i}`,
        '198.51.100.77',
        t0 + i,
      );
    }

    expect(() =>
      throttle.consume(
        'dependent-doc',
        'attacker-16',
        '198.51.100.77',
        t0 + 20,
      ),
    ).toThrow(HttpException);
  });
});
