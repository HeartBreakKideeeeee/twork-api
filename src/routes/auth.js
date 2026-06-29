import { Router } from 'express';
import { query } from '../db/pool.js';
import { signToken } from '../middleware/auth.js';
import { authCodeLimiter } from '../middleware/rateLimit.js';
import { config } from '../config.js';
import { isValidKzPhone, normalizePhone } from '../utils/validation.js';

const router = Router();

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

router.post('/send-code', authCodeLimiter, async (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    if (!phone || !isValidKzPhone(phone)) {
      return res.status(400).json({ error: 'Введите корректный казахстанский номер (+7 7xx ...)' });
    }

    const code = generateOtp();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await query(
      `INSERT INTO otp_codes (phone, code, expires_at) VALUES ($1, $2, $3)`,
      [phone, code, expiresAt],
    );

    if (config.nodeEnv === 'development') {
      console.log(`[OTP] ${phone} → ${code}`);
    }

    return res.json({ ok: true, message: 'Код отправлен' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось отправить код' });
  }
});

router.post('/verify-code', async (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    const code = String(req.body?.code || '').trim();

    if (!phone || !isValidKzPhone(phone)) {
      return res.status(400).json({ error: 'Некорректный номер телефона' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Код должен содержать 6 цифр' });
    }

    const otpResult = await query(
      `SELECT id FROM otp_codes
       WHERE phone = $1 AND code = $2 AND used = FALSE AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [phone, code],
    );

    if (otpResult.rows.length === 0) {
      return res.status(400).json({ error: 'Неверный или просроченный код' });
    }

    await query(`UPDATE otp_codes SET used = TRUE WHERE id = $1`, [otpResult.rows[0].id]);

    let userResult = await query(`SELECT * FROM users WHERE phone = $1`, [phone]);
    if (userResult.rows.length === 0) {
      userResult = await query(
        `INSERT INTO users (phone) VALUES ($1) RETURNING *`,
        [phone],
      );
    }

    const user = userResult.rows[0];
    const token = signToken(user);

    return res.json({
      token,
      user: {
        id: user.id,
        phone: user.phone,
        name: user.name,
        city: user.city,
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Ошибка авторизации' });
  }
});

export default router;
