import { pool, query } from './pool.js';

const seedJobs = [
  {
    title: 'Сборка мебели — шкаф IKEA',
    description: 'Нужно собрать шкаф IKEA PAX. Все детали и инструменты на месте.',
    city: 'Алматы',
    execution_time: 'Сегодня · 14:00 – 17:00',
    payout: 38000,
    phone: '+77001234567',
  },
  {
    title: 'Доставка продуктов на дом',
    description: 'Забрать заказ из Magnum и доставить по адресу в районе Есиль.',
    city: 'Астана',
    execution_time: 'Завтра · 10:00 – 12:00',
    payout: 20000,
    phone: '+77009876543',
  },
  {
    title: 'Глубокая уборка офиса — 2 этажа',
    description: 'Уборка офисных помещений: мытьё полов, пылесос, протирка поверхностей.',
    city: 'Караганда',
    execution_time: 'Сб, 21 июня · 08:00 – 16:00',
    payout: 99000,
    phone: '+77005551234',
  },
];

async function seed() {
  const count = await query('SELECT COUNT(*)::int AS c FROM jobs');
  if (count.rows[0].c > 0) {
    console.log('Jobs already exist, skipping seed');
    await pool.end();
    return;
  }

  const user = await query(
    `INSERT INTO users (phone, name, city) VALUES ($1, $2, $3)
     ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone
     RETURNING id`,
    ['+77001112233', 'TWork Demo', 'Алматы'],
  );

  const userId = user.rows[0].id;

  for (const job of seedJobs) {
    await query(
      `INSERT INTO jobs (user_id, title, description, city, execution_time, payout, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [userId, job.title, job.description, job.city, job.execution_time, job.payout, job.phone],
    );
  }

  console.log(`Seeded ${seedJobs.length} jobs`);
  await pool.end();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
