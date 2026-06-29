import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import Redis from 'ioredis';
import { config } from '../config.js';

let redis = null;
if (config.redisUrl) {
  try {
    redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
    redis.connect().catch(() => {
      redis = null;
    });
  } catch {
    redis = null;
  }
}

function createLimiter({ windowMs, max, message }) {
  const options = {
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message },
  };

  if (redis) {
    options.store = new RedisStore({
      sendCommand: (...args) => redis.call(...args),
    });
  }

  return rateLimit(options);
}

export const authCodeLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Слишком много запросов кода. Попробуйте через 15 минут.',
});

export const createJobLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Лимит публикаций: не более 10 объявлений в час.',
});

export const apiLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: 'Слишком много запросов. Подождите немного.',
});
