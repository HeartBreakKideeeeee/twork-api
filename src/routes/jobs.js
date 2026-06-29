import { Router } from 'express';
import { query } from '../db/pool.js';
import { authRequired, authOptional } from '../middleware/auth.js';
import { createJobLimiter } from '../middleware/rateLimit.js';
import {
  formatPayout,
  isValidKzPhone,
  jobToClient,
  normalizePhone,
  parsePayout,
} from '../utils/validation.js';

const router = Router();

router.get('/', authOptional, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;
    const city = req.query.city?.trim() || '';
    const q = req.query.q?.trim() || '';

    const conditions = [];
    const params = [];

    if (city) {
      params.push(city);
      conditions.push(`city = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conditions.push(`(title ILIKE $${params.length} OR description ILIKE $${params.length} OR city ILIKE $${params.length})`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await query(`SELECT COUNT(*)::int AS total FROM jobs ${where}`, params);
    const total = countResult.rows[0].total;

    params.push(limit, offset);
    const jobsResult = await query(
      `SELECT * FROM jobs ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    if (req.user) {
      for (const row of jobsResult.rows) {
        await query(
          `INSERT INTO job_views (user_id, job_id) VALUES ($1, $2)
           ON CONFLICT (user_id, job_id) DO UPDATE SET viewed_at = NOW()`,
          [req.user.id, row.id],
        );
      }
    }

    return res.json({
      items: jobsResult.rows.map((row) => jobToClient(row)),
      page,
      limit,
      total,
      hasMore: offset + jobsResult.rows.length < total,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось загрузить объявления' });
  }
});

router.post('/', authRequired, createJobLimiter, async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const city = String(req.body?.city || '').trim();
    const executionTime = String(req.body?.executionTime || '').trim();
    const payout = parsePayout(req.body?.payout);
    const phone = normalizePhone(req.body?.phone);

    if (!title || title.length < 3) {
      return res.status(400).json({ error: 'Укажите название работы (минимум 3 символа)' });
    }
    if (!city) {
      return res.status(400).json({ error: 'Выберите город' });
    }
    if (!executionTime) {
      return res.status(400).json({ error: 'Укажите время выполнения' });
    }
    if (!payout) {
      return res.status(400).json({ error: 'Укажите корректную сумму оплаты' });
    }
    if (!phone || !isValidKzPhone(phone)) {
      return res.status(400).json({ error: 'Введите корректный казахстанский номер' });
    }

    const result = await query(
      `INSERT INTO jobs (user_id, title, description, city, execution_time, payout, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [req.user.id, title, description, city, executionTime, payout, phone],
    );

    return res.status(201).json({ job: jobToClient(result.rows[0], { maskPhoneNumber: false }) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось опубликовать объявление' });
  }
});

router.post('/:id/connect', authOptional, async (req, res) => {
  try {
    const { id } = req.params;
    const jobResult = await query(`SELECT * FROM jobs WHERE id = $1`, [id]);
    if (jobResult.rows.length === 0) {
      return res.status(404).json({ error: 'Объявление не найдено' });
    }

    const job = jobResult.rows[0];

    if (req.user) {
      await query(
        `INSERT INTO job_responses (user_id, job_id) VALUES ($1, $2)
         ON CONFLICT (user_id, job_id) DO UPDATE SET responded_at = NOW()`,
        [req.user.id, id],
      );
    }

    return res.json({
      phone: job.phone,
      payout: formatPayout(job.payout),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось получить контакт' });
  }
});

export default router;
