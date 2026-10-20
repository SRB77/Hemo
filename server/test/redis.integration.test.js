import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import { createOtpService } from '../src/services/otp-service.js';

const redisUrl = process.env.TEST_REDIS_URL;

test('Redis OTP has a TTL, limits attempts and is consumed atomically', { skip: !redisUrl }, async () => {
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: 1 });
  const phone = `test-${randomUUID()}`;
  const key = `otp:${phone}`;
  const service = createOtpService({ redis, secret: 'integration-test-secret' });

  try {
    const code = await service.send(phone);
    const ttl = await redis.ttl(key);
    assert.ok(ttl > 0 && ttl <= 300);

    const wrongCode = code === '0000' ? '0001' : '0000';
    await assert.rejects(service.verify(phone, wrongCode), /Invalid or expired code/);
    assert.ok(await redis.ttl(key) > 0, 'an incorrect attempt retains the expiry');
    const results = await Promise.allSettled([service.verify(phone, code), service.verify(phone, code)]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter((result) => result.status === 'rejected').length, 1);

    const secondCode = await service.send(phone);
    const secondWrongCode = secondCode === '0000' ? '0001' : '0000';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await assert.rejects(service.verify(phone, secondWrongCode), /Invalid or expired code/);
    }
    await assert.rejects(service.verify(phone, secondCode), /Invalid or expired code/);

    const thirdCode = await service.send(phone);
    await redis.del(key); // Simulate Redis removing the key at expiration.
    await assert.rejects(service.verify(phone, thirdCode), /Invalid or expired code/);
  } finally {
    await redis.del(key);
    await redis.quit();
  }
});
