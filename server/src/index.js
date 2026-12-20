import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { migrate } from './migrate.js';

const config = loadConfig();
const pool = createPool(config.databaseUrl);

try {
  await pool.query('SELECT 1');
} catch (e) {
  console.error(`\nНе удалось подключиться к PostgreSQL (${e.code || e.message}).`);
  console.error('Проверь, что база запущена и DATABASE_URL в файле .env верный. См. docs/POSTGRES.md\n');
  process.exit(1);
}
if (config.autoMigrate) await migrate(pool);

const server = createApp(pool, config).listen(config.port, () => {
  console.log(`Student OS: сервер запущен на http://localhost:${config.port}`);
});

const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
