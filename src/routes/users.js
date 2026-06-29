import { Router } from 'express';
import { query } from '../db/pool.js';
import { authRequired } from '../middleware/auth.js';
import { jobToClient, userToClient } from '../utils/validation.js';

const router = Router();

router.get('/me', authRequired, async (req, res) => {
  try {
    const result = await query(
      `SELECT id, phone, name, city, profile_completed, created_at FROM users WHERE id = $1`,
      [req.user.id],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Пользователь не найден' });
    }
    return res.json(userToClient(result.rows[0]));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Ошибка загрузки профиля' });
  }
});

router.get('/me/jobs', authRequired, async (req, res) => {
  try {
    const result = await query(
      `SELECT * FROM jobs WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.user.id],
    );
    return res.json({
      items: result.rows.map((row) => jobToClient(row, { maskPhoneNumber: false })),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось загрузить ваши объявления' });
  }
});

router.patch('/me', authRequired, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const city = String(req.body?.city || '').trim();

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Укажите ФИО (минимум 2 символа)' });
    }
    if (!city) {
      return res.status(400).json({ error: 'Выберите город' });
    }

    const result = await query(
      `UPDATE users SET
         name = $2,
         city = $3,
         profile_completed = TRUE
       WHERE id = $1
       RETURNING id, phone, name, city, profile_completed, created_at`,
      [req.user.id, name, city],
    );
    return res.json(userToClient(result.rows[0]));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось обновить профиль' });
  }
});

export default router;
