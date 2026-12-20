// Все настройки сервера берутся из переменных окружения (файл .env).
function int(name, def) {
  const v = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) && v > 0 ? v : def;
}

export function loadConfig(env = process.env) {
  return {
    port: int('PORT', 3001),
    databaseUrl: env.DATABASE_URL || 'postgresql://studentos:studentos@localhost:5432/studentos',
    sessionDays: int('SESSION_DAYS', 30),
    // Откуда разрешены запросы, если фронтенд открыт с другого адреса (например, из iOS-приложения).
    // Пусто = только тот же адрес (так работает режим "один сервер").
    corsOrigin: env.CORS_ORIGIN || '',
    maxUserFilesMb: int('MAX_USER_FILES_MB', 200),
    autoMigrate: env.AUTO_MIGRATE !== 'false',
    isProduction: env.NODE_ENV === 'production',
  };
}
