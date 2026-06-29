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

function buildJobFilters(queryParams, { publicOnly = true } = {}) {
  const conditions = [];
  const params = [];

  if (publicOnly) {
    conditions.push('is_active = TRUE');
  }

  const city = queryParams.city?.trim() || '';
  const q = queryParams.q?.trim() || '';
  const category = queryParams.category?.trim() || '';
  const employmentType = queryParams.employmentType?.trim() || '';
  const salaryMin = Number(queryParams.salaryMin);
  const salaryMax = Number(queryParams.salaryMax);

  if (city) {
    params.push(city);
    conditions.push(`city = $${params.length}`);
  }
  if (category) {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }
  if (employmentType) {
    params.push(employmentType);
    conditions.push(`employment_type = $${params.length}`);
  }
  if (Number.isFinite(salaryMin) && salaryMin > 0) {
    params.push(salaryMin);
    conditions.push(`payout >= $${params.length}`);
  }
  if (Number.isFinite(salaryMax) && salaryMax > 0) {
    params.push(salaryMax);
    conditions.push(`payout <= $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(title ILIKE $${params.length} OR description ILIKE $${params.length} OR city ILIKE $${params.length})`);
  }

  return { conditions, params };
}

function validateJobBody(body, { partial = false } = {}) {
  const title = body?.title !== undefined ? String(body.title).trim() : undefined;
  const description = body?.description !== undefined ? String(body.description).trim() : undefined;
  const city = body?.city !== undefined ? String(body.city).trim() : undefined;
  const category = body?.category !== undefined ? String(body.category).trim() : undefined;
  const employmentType = body?.employmentType !== undefined ? String(body.employmentType).trim() : undefined;
  const executionTime = body?.executionTime !== undefined ? String(body.executionTime).trim() : undefined;
  const payout = body?.payout !== undefined ? parsePayout(body.payout) : undefined;
  const phone = body?.phone !== undefined ? normalizePhone(body.phone) : undefined;

  if (!partial || title !== undefined) {
    if (!title || title.length < 3) {
      return { error: 'Укажите название работы (минимум 3 символа)' };
    }
  }
  if (!partial || city !== undefined) {
    if (!city) return { error: 'Выберите город' };
  }
  if (!partial || executionTime !== undefined) {
    if (!executionTime) return { error: 'Укажите время выполнения' };
  }
  if (!partial || payout !== undefined) {
    if (!payout) return { error: 'Укажите корректную сумму оплаты' };
  }
  if (!partial || phone !== undefined) {
    if (!phone || !isValidKzPhone(phone)) {
      return { error: 'Введите корректный казахстанский номер' };
    }
  }

  return {
    values: { title, description, city, category, employmentType, executionTime, payout, phone },
  };
}

router.get('/', authOptional, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const { conditions, params } = buildJobFilters(req.query, { publicOnly: true });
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
    const validation = validateJobBody(req.body);
    if (validation.error) {
      return res.status(400).json({ error: validation.error });
    }

    const { title, description, city, category, employmentType, executionTime, payout, phone } = validation.values;

    const result = await query(
      `INSERT INTO jobs (user_id, title, description, city, category, employment_type, execution_time, payout, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [req.user.id, title, description || '', city, category || '', employmentType || '', executionTime, payout, phone],
    );

    return res.status(201).json({ job: jobToClient(result.rows[0], { maskPhoneNumber: false }) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось опубликовать объявление' });
  }
});

router.patch('/:id', authRequired, async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await query(`SELECT * FROM jobs WHERE id = $1 AND user_id = $2`, [id, req.user.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Объявление не найдено' });
    }

    const validation = validateJobBody(req.body, { partial: true });
    if (validation.error) {
      return res.status(400).json({ error: validation.error });
    }

    const current = existing.rows[0];
    const { values } = validation;
    const isActive = req.body?.isActive;

    const result = await query(
      `UPDATE jobs SET
         title = COALESCE($3, title),
         description = COALESCE($4, description),
         city = COALESCE($5, city),
         category = COALESCE($6, category),
         employment_type = COALESCE($7, employment_type),
         execution_time = COALESCE($8, execution_time),
         payout = COALESCE($9, payout),
         phone = COALESCE($10, phone),
         is_active = COALESCE($11, is_active)
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [
        id,
        req.user.id,
        values.title ?? null,
        values.description ?? null,
        values.city ?? null,
        values.category ?? null,
        values.employmentType ?? null,
        values.executionTime ?? null,
        values.payout ?? null,
        values.phone ?? null,
        typeof isActive === 'boolean' ? isActive : null,
      ],
    );

    return res.json({ job: jobToClient(result.rows[0], { maskPhoneNumber: false }) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось обновить объявление' });
  }
});

router.delete('/:id', authRequired, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query(
      `DELETE FROM jobs WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, req.user.id],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Объявление не найдено' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось удалить объявление' });
  }
});

router.post('/:id/connect', authOptional, async (req, res) => {
  try {
    const { id } = req.params;
    const jobResult = await query(`SELECT * FROM jobs WHERE id = $1 AND is_active = TRUE`, [id]);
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
