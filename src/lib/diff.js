import { COLLECTIONS } from './schema.js';

/**
 * Сравнивает два состояния и возвращает пачку изменений для сервера
 * { upserts: {раздел: [записи]}, deletes: {раздел: [id]}, profile?, settings? }
 * или null, если различий нет. Записи сравниваются по ссылке: редьюсер создаёт новый объект
 * только для изменённой записи, поэтому сравнение быстрое и точное.
 */
export function diffStates(base, next) {
  const out = { upserts: {}, deletes: {} };
  let changed = false;
  for (const coll of COLLECTIONS) {
    const prev = new Map(base[coll].map((x) => [x.id, x]));
    const seen = new Set();
    for (const item of next[coll]) {
      seen.add(item.id);
      const old = prev.get(item.id);
      if (old !== item && JSON.stringify(old) !== JSON.stringify(item)) {
        (out.upserts[coll] ||= []).push(item);
        changed = true;
      }
    }
    for (const id of prev.keys()) {
      if (!seen.has(id)) {
        (out.deletes[coll] ||= []).push(id);
        changed = true;
      }
    }
  }
  if (base.profile !== next.profile && JSON.stringify(base.profile) !== JSON.stringify(next.profile)) {
    out.profile = next.profile;
    changed = true;
  }
  if (base.settings !== next.settings && JSON.stringify(base.settings) !== JSON.stringify(next.settings)) {
    out.settings = next.settings;
    changed = true;
  }
  return changed ? out : null;
}
