import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runSqlFile(filename) {
  const sql = fs.readFileSync(path.join(__dirname, filename), 'utf8');
  await pool.query(sql);
}

export async function ensureSchema() {
  await runSqlFile('schema.sql');
  await runSqlFile('migrations/002_features.sql');
}
