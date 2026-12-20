import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { migrate } from './migrate.js';

const config = loadConfig();
const pool = createPool(config.databaseUrl);
try {
  const n = await migrate(pool);
  console.log(n ? `Готово: применено миграций — ${n}.` : 'База уже в актуальном состоянии.');
} catch (e) {
  console.error('Не удалось применить миграции:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
