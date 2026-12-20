// Чистый редьюсер: все изменения данных проходят здесь.
// Валидация делается раньше (в store.save), сюда попадают уже проверенные записи.

function withoutSubject(state, subjectId) {
  const hwIds = new Set(state.homework.filter((h) => h.subjectId === subjectId).map((h) => h.id));
  const files = state.files
    .filter((f) => !(f.homeworkId && hwIds.has(f.homeworkId)))
    .map((f) => (f.subjectId === subjectId ? { ...f, subjectId: null } : f));
  const fileIds = new Set(files.map((f) => f.id));
  return cleanBookmarks({
    ...state,
    subjects: state.subjects.filter((s) => s.id !== subjectId),
    lessons: state.lessons.filter((l) => l.subjectId !== subjectId),
    homework: state.homework.filter((h) => h.subjectId !== subjectId),
    debts: state.debts.filter((d) => d.subjectId !== subjectId),
    events: state.events.map((e) => (e.subjectId === subjectId ? { ...e, subjectId: null } : e)),
    notes: state.notes.map((n) => (n.subjectId === subjectId ? { ...n, subjectId: null } : n)),
    bookmarks: state.bookmarks.map((b) => (b.subjectId === subjectId ? { ...b, subjectId: null } : b)),
    files,
  }, fileIds);
}

/** Закладка на удалённый файл теряет ссылку на файл; если ссылки нет — закладка удаляется. */
function cleanBookmarks(state, fileIds = new Set(state.files.map((f) => f.id))) {
  const bookmarks = [];
  for (const b of state.bookmarks) {
    const fileId = b.fileId && fileIds.has(b.fileId) ? b.fileId : null;
    if (!b.url && !fileId) continue;
    bookmarks.push(fileId === b.fileId ? b : { ...b, fileId });
  }
  return bookmarks.length === state.bookmarks.length && bookmarks.every((b, i) => b === state.bookmarks[i])
    ? state
    : { ...state, bookmarks };
}

function removeEntity(state, collection, id) {
  if (!state[collection] || !state[collection].some((x) => x.id === id)) return state;
  if (collection === 'subjects') return withoutSubject(state, id);
  if (collection === 'homework') {
    return cleanBookmarks({
      ...state,
      homework: state.homework.filter((h) => h.id !== id),
      files: state.files.filter((f) => f.homeworkId !== id),
    });
  }
  if (collection === 'files') {
    return cleanBookmarks({ ...state, files: state.files.filter((f) => f.id !== id) });
  }
  return { ...state, [collection]: state[collection].filter((x) => x.id !== id) };
}

export function reducer(state, action) {
  switch (action.type) {
    case 'upsert': {
      const { collection, item } = action;
      const list = state[collection];
      if (!Array.isArray(list) || !item || !item.id) return state;
      const idx = list.findIndex((x) => x.id === item.id);
      const next = idx >= 0 ? list.map((x, i) => (i === idx ? item : x)) : [...list, item];
      return { ...state, [collection]: next };
    }
    case 'remove':
      return removeEntity(state, action.collection, action.id);
    case 'setProfile':
      return { ...state, profile: action.profile };
    case 'setSettings':
      return { ...state, settings: action.settings };
    case 'replace':
      return action.state;
    default:
      return state;
  }
}
