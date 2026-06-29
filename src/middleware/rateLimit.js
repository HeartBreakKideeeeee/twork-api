import rateLimit from 'express-rate-limit';

function createLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message },
  });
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
