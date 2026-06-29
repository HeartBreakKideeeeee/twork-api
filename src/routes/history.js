import { Router } from 'express';
import { query } from '../db/pool.js';
import { authRequired } from '../middleware/auth.js';
import { jobToClient } from '../utils/validation.js';

const router = Router();

router.get('/', authRequired, async (req, res) => {
  try {
    const viewsResult = await query(
      `SELECT j.*, v.viewed_at
       FROM job_views v
       JOIN jobs j ON j.id = v.job_id
       WHERE v.user_id = $1
       ORDER BY v.viewed_at DESC
       LIMIT 50`,
      [req.user.id],
    );

    const responsesResult = await query(
      `SELECT j.*, r.responded_at
       FROM job_responses r
       JOIN jobs j ON j.id = r.job_id
       WHERE r.user_id = $1
       ORDER BY r.responded_at DESC
       LIMIT 50`,
      [req.user.id],
    );

    return res.json({
      views: viewsResult.rows.map((row) => ({
        ...jobToClient(row),
        viewedAt: row.viewed_at,
      })),
      responses: responsesResult.rows.map((row) => ({
        ...jobToClient(row),
        respondedAt: row.responded_at,
      })),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Не удалось загрузить историю' });
  }
});

export default router;
