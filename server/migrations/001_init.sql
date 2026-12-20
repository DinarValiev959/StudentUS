-- =====================================================================
--  Student OS — схема базы данных PostgreSQL (миграция 001)
-- =====================================================================
--  Как читать этот файл:
--    CREATE TABLE имя (...)  — создать таблицу (как лист в Excel).
--    Строка таблицы          — одна запись (один предмет, одно задание…).
--    PRIMARY KEY             — уникальный «номер» строки.
--    FOREIGN KEY / REFERENCES— связь «эта строка принадлежит той строке».
--    ON DELETE CASCADE       — при удалении «родителя» удалить и «детей».
--    ON DELETE SET NULL      — при удалении «родителя» просто обнулить ссылку.
--    NOT NULL                — поле обязательно.  DEFAULT — значение по умолчанию.
--    CHECK (...)             — база сама отклонит данные, если условие нарушено.
--
--  ВАЖНАЯ ИДЕЯ: у каждой таблицы с данными есть user_id — чей это ряд.
--  Первичный ключ составной: (user_id, id). Поэтому у двух пользователей
--  могут быть одинаковые id, и один пользователь физически не может
--  прицепить свою запись к чужому предмету.
--
--  Требуется PostgreSQL 15 или новее (нужен синтаксис SET NULL (колонка)).
-- =====================================================================

-- ---------- Пользователи и сессии ----------

CREATE TABLE users (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text        NOT NULL,
  password_hash text        NOT NULL,          -- НЕ пароль, а его «отпечаток» (scrypt)
  created_at    timestamptz NOT NULL DEFAULT now()
);
-- Почта уникальна без учёта регистра: Ivan@mail.ru и ivan@mail.ru — один человек.
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

-- Сессия = «я уже вошёл». В базе лежит не сам токен, а его хэш:
-- даже если базу украдут, войти по ней нельзя.
CREATE TABLE sessions (
  token_hash text        PRIMARY KEY,
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- ---------- Профиль и настройки (по одной строке на пользователя) ----------

CREATE TABLE profiles (
  user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL DEFAULT '',
  university text NOT NULL DEFAULT '',
  faculty    text NOT NULL DEFAULT '',
  program    text NOT NULL DEFAULT '',
  group_name text NOT NULL DEFAULT '',        -- "group" — зарезервированное слово SQL
  course     text NOT NULL DEFAULT ''
);

CREATE TABLE user_settings (
  user_id               uuid    PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  reminders_enabled     boolean NOT NULL DEFAULT true,
  browser_notifications boolean NOT NULL DEFAULT false,
  hw_remind_hours       integer NOT NULL DEFAULT 24 CHECK (hw_remind_hours BETWEEN 1 AND 168)
);

-- ---------- Предметы ----------

CREATE TABLE subjects (
  user_id          uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq        bigint      GENERATED ALWAYS AS IDENTITY,   -- порядок добавления (для стабильной сортировки)
  id               text        NOT NULL,
  name             text        NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  color            text        NOT NULL,
  teacher          text        NOT NULL DEFAULT '',
  teacher_contacts text        NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);
-- Названия предметов не повторяются (без учёта регистра) у одного пользователя.
CREATE UNIQUE INDEX subjects_name_unique ON subjects (user_id, lower(name));

-- ---------- Расписание (занятия) ----------
-- Удалили предмет — его занятия удалятся сами (CASCADE).

CREATE TABLE lessons (
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq        bigint      GENERATED ALWAYS AS IDENTITY,   -- порядок добавления (для стабильной сортировки)
  id         text        NOT NULL,
  subject_id text        NOT NULL,
  weekday    smallint    NOT NULL CHECK (weekday BETWEEN 1 AND 7),   -- 1 = понедельник
  pair       smallint    NOT NULL CHECK (pair BETWEEN 1 AND 12),
  start_time time        NOT NULL,
  end_time   time        NOT NULL,
  room       text        NOT NULL DEFAULT '',
  teacher    text        NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, subject_id) REFERENCES subjects (user_id, id) ON DELETE CASCADE,
  CHECK (start_time < end_time)
);
CREATE INDEX lessons_subject_idx ON lessons (user_id, subject_id);

-- ---------- Домашние задания ----------

CREATE TABLE homework (
  user_id      uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq        bigint      GENERATED ALWAYS AS IDENTITY,   -- порядок добавления (для стабильной сортировки)
  id           text        NOT NULL,
  subject_id   text        NOT NULL,
  title        text        NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  description  text        NOT NULL DEFAULT '',
  due_date     date        NOT NULL,
  due_time     time,                                     -- NULL = время не указано
  status       text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done')),
  completed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, subject_id) REFERENCES subjects (user_id, id) ON DELETE CASCADE
);
CREATE INDEX homework_subject_idx ON homework (user_id, subject_id);
CREATE INDEX homework_due_idx ON homework (user_id, due_date);

-- ---------- Календарь (события: контрольные, зачёты, экзамены, личное) ----------
-- Удалили предмет — событие остаётся, просто без предмета (SET NULL).

CREATE TABLE events (
  user_id       uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq        bigint      GENERATED ALWAYS AS IDENTITY,   -- порядок добавления (для стабильной сортировки)
  id            text        NOT NULL,
  type          text        NOT NULL,
  title         text        NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  event_date    date        NOT NULL,
  event_time    time,
  subject_id    text,
  note          text        NOT NULL DEFAULT '',
  remind_before integer     CHECK (remind_before BETWEEN 0 AND 10080),  -- за сколько минут напомнить
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, subject_id) REFERENCES subjects (user_id, id) ON DELETE SET NULL (subject_id)
);
CREATE INDEX events_date_idx ON events (user_id, event_date);

-- ---------- Учебные задолженности и комментарии к ним ----------

CREATE TABLE debts (
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq        bigint      GENERATED ALWAYS AS IDENTITY,   -- порядок добавления (для стабильной сортировки)
  id         text        NOT NULL,
  subject_id text        NOT NULL,
  teacher    text        NOT NULL DEFAULT '',
  reason     text        NOT NULL DEFAULT '',
  type       text        NOT NULL,
  due_date   date,
  status     text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'closed')),
  closed_at  timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, subject_id) REFERENCES subjects (user_id, id) ON DELETE CASCADE
);

-- Комментарии вынесены в отдельную таблицу: у одного долга их может быть много
-- (связь «один ко многим»).
CREATE TABLE debt_comments (
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id         text        NOT NULL,
  debt_id    text        NOT NULL,
  body       text        NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, debt_id) REFERENCES debts (user_id, id) ON DELETE CASCADE
);
CREATE INDEX debt_comments_debt_idx ON debt_comments (user_id, debt_id);

-- ---------- Заметки ----------

CREATE TABLE notes (
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq        bigint      GENERATED ALWAYS AS IDENTITY,   -- порядок добавления (для стабильной сортировки)
  id         text        NOT NULL,
  subject_id text,
  title      text        NOT NULL DEFAULT '',
  body       text        NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, subject_id) REFERENCES subjects (user_id, id) ON DELETE SET NULL (subject_id)
);

-- ---------- Файлы (метаданные + сами байты) ----------
-- content bytea — содержимое файла прямо в базе. Для прототипа это удобно:
-- одна резервная копия базы = все данные. Для больших объёмов позже
-- переносят файлы в облачное хранилище (S3), а здесь оставляют ссылку.

CREATE TABLE files (
  user_id     uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq        bigint      GENERATED ALWAYS AS IDENTITY,   -- порядок добавления (для стабильной сортировки)
  id          text        NOT NULL,
  subject_id  text,
  homework_id text,
  name        text        NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 255),
  size        integer     NOT NULL CHECK (size >= 0),
  mime        text        NOT NULL DEFAULT '',
  content     bytea       NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, subject_id)  REFERENCES subjects (user_id, id) ON DELETE SET NULL (subject_id),
  FOREIGN KEY (user_id, homework_id) REFERENCES homework (user_id, id) ON DELETE CASCADE
);

-- ---------- Закладки (ссылка или файл) ----------

CREATE TABLE bookmarks (
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq        bigint      GENERATED ALWAYS AS IDENTITY,   -- порядок добавления (для стабильной сортировки)
  id         text        NOT NULL,
  subject_id text,
  title      text        NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  url        text        NOT NULL DEFAULT '',
  file_id    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, subject_id) REFERENCES subjects (user_id, id) ON DELETE SET NULL (subject_id),
  FOREIGN KEY (user_id, file_id)    REFERENCES files (user_id, id)    ON DELETE SET NULL (file_id)
);
