import pg from 'pg';

/** Пул соединений: сервер держит несколько открытых подключений к базе и переиспользует их. */
export function createPool(databaseUrl) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
  // Ошибка «простаивающего» соединения не должна ронять сервер.
  pool.on('error', (e) => console.error('[db] ошибка соединения:', e.message));
  return pool;
}

/**
 * Выполняет fn внутри транзакции: либо все изменения сохраняются, либо (при любой ошибке)
 * не сохраняется ничего. Так база никогда не остаётся «наполовину обновлённой».
 */
export async function withTransaction(pool, fn, isolation = '') {
  const client = await pool.connect();
  try {
    await client.query(`BEGIN ${isolation}`);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* соединение уже мертво */
    }
    throw e;
  } finally {
    client.release();
  }
}
