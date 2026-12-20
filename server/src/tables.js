// Описание соответствия «поле в приложении ↔ колонка в таблице».
// Благодаря этому один и тот же код читает и пишет все 8 таблиц.
//
// kind — как преобразовать значение:
//   text      обычная строка                  int / intnull   число / число или NULL
//   date      'YYYY-MM-DD'                    dateopt         '' ↔ NULL
//   time      'ЧЧ:ММ'                         timeopt         '' ↔ NULL
//   ts        момент времени (мс с 1970 г.)   tsnull          то же, но может быть NULL
//   ref       ссылка на другую запись или NULL

export const SPECS = {
  subjects: {
    table: 'subjects',
    cols: [
      ['name', 'name', 'text'],
      ['color', 'color', 'text'],
      ['teacher', 'teacher', 'text'],
      ['teacherContacts', 'teacher_contacts', 'text'],
      ['createdAt', 'created_at', 'ts'],
    ],
  },
  lessons: {
    table: 'lessons',
    cols: [
      ['subjectId', 'subject_id', 'text'],
      ['weekday', 'weekday', 'int'],
      ['pair', 'pair', 'int'],
      ['start', 'start_time', 'time'],
      ['end', 'end_time', 'time'],
      ['room', 'room', 'text'],
      ['teacher', 'teacher', 'text'],
      ['createdAt', 'created_at', 'ts'],
    ],
  },
  homework: {
    table: 'homework',
    cols: [
      ['subjectId', 'subject_id', 'text'],
      ['title', 'title', 'text'],
      ['description', 'description', 'text'],
      ['dueDate', 'due_date', 'date'],
      ['dueTime', 'due_time', 'timeopt'],
      ['status', 'status', 'text'],
      ['completedAt', 'completed_at', 'tsnull'],
      ['createdAt', 'created_at', 'ts'],
    ],
  },
  events: {
    table: 'events',
    cols: [
      ['type', 'type', 'text'],
      ['title', 'title', 'text'],
      ['date', 'event_date', 'date'],
      ['time', 'event_time', 'timeopt'],
      ['subjectId', 'subject_id', 'ref'],
      ['note', 'note', 'text'],
      ['remindBefore', 'remind_before', 'intnull'],
      ['createdAt', 'created_at', 'ts'],
    ],
  },
  debts: {
    table: 'debts',
    cols: [
      ['subjectId', 'subject_id', 'text'],
      ['teacher', 'teacher', 'text'],
      ['reason', 'reason', 'text'],
      ['type', 'type', 'text'],
      ['dueDate', 'due_date', 'dateopt'],
      ['status', 'status', 'text'],
      ['closedAt', 'closed_at', 'tsnull'],
      ['createdAt', 'created_at', 'ts'],
    ],
  },
  notes: {
    table: 'notes',
    cols: [
      ['subjectId', 'subject_id', 'ref'],
      ['title', 'title', 'text'],
      ['body', 'body', 'text'],
      ['createdAt', 'created_at', 'ts'],
      ['updatedAt', 'updated_at', 'ts'],
    ],
  },
  bookmarks: {
    table: 'bookmarks',
    cols: [
      ['subjectId', 'subject_id', 'ref'],
      ['title', 'title', 'text'],
      ['url', 'url', 'text'],
      ['fileId', 'file_id', 'ref'],
      ['createdAt', 'created_at', 'ts'],
    ],
  },
  // Файлы создаются только загрузкой (routes/files.js); через синхронизацию можно лишь переименовать/переместить.
  files: {
    table: 'files',
    cols: [
      ['subjectId', 'subject_id', 'ref'],
      ['homeworkId', 'homework_id', 'ref'],
      ['name', 'name', 'text'],
      ['size', 'size', 'int'],
      ['mime', 'mime', 'text'],
      ['createdAt', 'created_at', 'ts'],
    ],
  },
};

/** Порядок вставки: сначала «родители» (предметы), потом то, что на них ссылается. */
export const UPSERT_ORDER = ['subjects', 'homework', 'lessons', 'events', 'debts', 'notes', 'files', 'bookmarks'];

// ---- SQL-выражения -----------------------------------------------------

function selectExpr(col, kind) {
  switch (kind) {
    case 'ts':
    case 'tsnull':
      return `round(extract(epoch FROM ${col}) * 1000)::double precision`;
    case 'date':
      return `to_char(${col}, 'YYYY-MM-DD')`;
    case 'dateopt':
      return `coalesce(to_char(${col}, 'YYYY-MM-DD'), '')`;
    case 'time':
      return `to_char(${col}, 'HH24:MI')`;
    case 'timeopt':
      return `coalesce(to_char(${col}, 'HH24:MI'), '')`;
    case 'int':
    case 'intnull':
      return `${col}::int`;
    default:
      return col;
  }
}

function paramExpr(n, kind) {
  switch (kind) {
    case 'ts':
    case 'tsnull':
      return `to_timestamp($${n}::double precision / 1000.0)`;
    case 'date':
    case 'dateopt':
      return `$${n}::date`;
    case 'time':
    case 'timeopt':
      return `$${n}::time`;
    case 'int':
    case 'intnull':
      return `$${n}::int`;
    default:
      return `$${n}`;
  }
}

function toParam(value, kind) {
  switch (kind) {
    case 'dateopt':
    case 'timeopt':
      return value === '' || value == null ? null : value;
    case 'tsnull':
    case 'intnull':
    case 'ref':
      return value == null ? null : value;
    default:
      return value;
  }
}

export function selectSql(collection) {
  const { table, cols } = SPECS[collection];
  const list = cols.map(([key, col, kind]) => `${selectExpr(col, kind)} AS "${key}"`).join(', ');
  return `SELECT id, ${list} FROM ${table} WHERE user_id = $1 ORDER BY seq`;
}

/** Возвращает { sql, params } для вставки-или-обновления одной записи. */
export function upsertQuery(collection, userId, item) {
  const { table, cols } = SPECS[collection];
  const names = ['user_id', 'id', ...cols.map((c) => c[1])];
  const exprs = ['$1', '$2', ...cols.map(([, , kind], i) => paramExpr(i + 3, kind))];
  const params = [userId, item.id, ...cols.map(([key, , kind]) => toParam(item[key], kind))];
  const updates = cols.map((c) => `${c[1]} = EXCLUDED.${c[1]}`).join(', ');
  return {
    sql: `INSERT INTO ${table} (${names.join(', ')}) VALUES (${exprs.join(', ')})
          ON CONFLICT (user_id, id) DO UPDATE SET ${updates}`,
    params,
  };
}
