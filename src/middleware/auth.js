import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, phone: user.phone },
    config.jwtSecret,
    { expiresIn: '30d' },
  );
}

export function authRequired(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Требуется авторизация' });
  }

  try {
    const payload = jwt.verify(header.slice(7), config.jwtSecret);
    req.user = { id: payload.sub, phone: payload.phone };
    return next();
  } catch {
    return res.status(401).json({ error: 'Сессия истекла, войдите снова' });
  }
}

export function authOptional(req, _res, next) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(header.slice(7), config.jwtSecret);
      req.user = { id: payload.sub, phone: payload.phone };
    } catch {
      req.user = null;
    }
  }
  next();
}
