import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withTransaction } from './db.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/**
 * Применяет файлы server/migrations/*.sql по порядку имён, каждый — один раз.
 * Что уже применено, хранится в таблице schema_migrations.
 * Чтобы изменить схему в будущем, НЕ правь старые файлы — добавь новый (002_….sql).
 */
export async function migrate(pool, log = console.log) {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await pool.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  let applied = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await withTransaction(pool, async (c) => {
      // advisory lock: два одновременно запущенных сервера не применят миграцию дважды
      await c.query('SELECT pg_advisory_xact_lock(727274)');
      const again = await c.query('SELECT 1 FROM schema_migrations WHERE name = $1', [file]);
      if (again.rowCount) return;
      await c.query(sql);
      await c.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    });
    applied += 1;
    log(`[db] применена миграция ${file}`);
  }
  return applied;
}
