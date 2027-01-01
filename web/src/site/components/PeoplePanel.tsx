// Управление людьми: роли, модерация, блокировка.
//
// ЭТО ГЛАВНЫЙ ЭКРАН ВЛАДЕЛЬЦА. До него площадка не могла принять ни
// одного живого мастера: роль менялась только руками в SQL, и флаг
// «одобрен» тоже. Человек регистрировался, заполнял кабинет — и
// упирался в стену, а владелец не мог помочь, не открыв базу.
//
// ПОРЯДОК РАБОТЫ ЗАДАН ЭКРАНОМ. Сверху — «ждут решения»: заявки на
// роль и профили без одобрения. С них начинается рабочий день, и
// искать их глазами в общем списке владелец не должен.
//
// ⚠️ ЧЕГО ЗДЕСЬ НЕТ. Удаления людей. За человеком стоят его проекты,
// переписка и заказы: удалить его — значит оборвать чужие сделки и
// стереть доказательства в возможном споре. Есть блокировка.

import { useCallback, useEffect, useState } from "react";

import { useT } from "../../i18n/useT";
import {
  fetchPeople, fetchStats, setActive, setApproved, setRole,
  type Person, type Stats,
} from "../admin";

const ROLE_LABEL: Record<string, string> = {
  client: "Клиент",
  master: "Мастер",
  factory: "Производитель",
  admin: "Администратор",
};

export default function PeoplePanel() {
  const { t } = useT();
  const [people, setPeople] = useState<Person[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [q, setQ] = useState("");
  const [role, setRoleFilter] = useState("");
  const [onlyPending, setOnlyPending] = useState(true);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [rows, s] = await Promise.all([
        fetchPeople({ q, role, pending: onlyPending }),
        fetchStats(),
      ]);
      setPeople(rows);
      setStats(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [q, role, onlyPending]);

  useEffect(() => { void reload(); }, [reload]);

  // Любое действие возвращает обновлённого человека — подменяем его в
  // списке, а не перезагружаем всё: список на триста строк моргал бы
  // на каждый клик
  const act = useCallback(async (
    id: number, fn: () => Promise<Person>,
  ) => {
    setBusy(id);
    setError(null);
    try {
      const updated = await fn();
      setPeople((cur) => cur.map((p) => (p.id === id ? updated : p)));
      setStats(await fetchStats());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(0);
    }
  }, []);

  const card = (p: Person) => {
    const performer = p.role === "master" || p.role === "factory";
    return (
      <article key={p.id}
        className={`ppl-card glass-item${p.is_active ? "" : " blocked"}`}>
        <div className="ppl-head">
          {p.photo_url
            ? <img className="ppl-face" src={p.photo_url} alt="" />
            : <span className="ppl-face">{(p.name || "?").slice(0, 1)}</span>}
          <div className="ppl-titles">
            <div className="ppl-name">
              {p.name || t("Без имени")}
              {p.is_demo && <span className="ppl-tag demo">{t("демо")}</span>}
              {!p.is_active && (
                <span className="ppl-tag blocked">{t("заблокирован")}</span>
              )}
            </div>
            <div className="ppl-meta">
              <span className="ppl-role">{t(ROLE_LABEL[p.role] ?? p.role)}</span>
              {p.tg_username && <span>@{p.tg_username}</span>}
              {p.city && <span>{p.city}</span>}
              {performer && (
                <span>
                  {p.portfolio} {t("работ")} · {p.rating.toFixed(1)} ★
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Заявка — самое важное на карточке: человек ждёт ответа */}
        {p.wants_role && (
          <div className="ppl-apply">
            {t("Просит роль")}: <b>{t(ROLE_LABEL[p.wants_role])}</b>
          </div>
        )}

        {performer && p.is_approved === false && (
          <div className="ppl-warn">
            {t("Профиль не одобрен — на витрине его нет")}
          </div>
        )}

        <div className="ppl-actions">
          <label className="ppl-select">
            <span>{t("Роль")}</span>
            <select value={p.role} disabled={busy === p.id}
              onChange={(e) => void act(p.id,
                () => setRole(p.id, e.target.value))}>
              <option value="client">{t("Клиент")}</option>
              <option value="master">{t("Мастер")}</option>
              <option value="factory">{t("Производитель")}</option>
              <option value="admin">{t("Администратор")}</option>
            </select>
          </label>

          {performer && p.profile_id != null && (
            <button type="button"
              className={p.is_approved ? "ghost-btn" : "primary-btn"}
              disabled={busy === p.id}
              onClick={() => void act(p.id,
                () => setApproved(p.id, !p.is_approved))}>
              {t(p.is_approved ? "Снять с витрины" : "Одобрить на витрину")}
            </button>
          )}

          <button type="button" className="ghost-btn ppl-block"
            disabled={busy === p.id}
            onClick={() => {
              const ask = p.is_active
                ? t("Заблокировать этого человека?")
                : t("Вернуть доступ?");
              if (window.confirm(ask)) {
                void act(p.id, () => setActive(p.id, !p.is_active));
              }
            }}>
            {t(p.is_active ? "Заблокировать" : "Вернуть")}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="ppl-panel">
      {stats && (
        <div className="ppl-stats">
          <span><b>{stats.users}</b> {t("человек")}</span>
          <span><b>{stats.masters}</b> {t("мастеров")}</span>
          <span><b>{stats.factories}</b> {t("производств")}</span>
          <span><b>{stats.approved}</b> {t("на витрине")}</span>
          <span className={stats.pending ? "hot" : ""}>
            <b>{stats.pending}</b> {t("ждут решения")}
          </span>
          {stats.blocked > 0 && (
            <span><b>{stats.blocked}</b> {t("заблокировано")}</span>
          )}
        </div>
      )}

      <div className="ppl-filters">
        <input className="cat-search" value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("Поиск: имя или @username")} />
        <select className="cat-search ppl-role-filter" value={role}
          onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">{t("Все роли")}</option>
          <option value="client">{t("Клиент")}</option>
          <option value="master">{t("Мастер")}</option>
          <option value="factory">{t("Производитель")}</option>
          <option value="admin">{t("Администратор")}</option>
        </select>
        <label className="cabinet-check">
          <input type="checkbox" checked={onlyPending}
            onChange={(e) => setOnlyPending(e.target.checked)} />
          <span>{t("Только ждущие решения")}</span>
        </label>
      </div>

      {error && <p className="login-error">{error}</p>}

      <div className="ppl-list">
        {people.length === 0 && (
          <div className="col-empty">
            {onlyPending
              ? t("Никто не ждёт решения — всё разобрано")
              : t("Никого не нашлось")}
          </div>
        )}
        {people.map(card)}
      </div>
    </div>
  );
}
