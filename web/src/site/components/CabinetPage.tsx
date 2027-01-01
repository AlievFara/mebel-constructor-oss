// КАБИНЕТ — ОТДЕЛЬНАЯ СТРАНИЦА С РАЗДЕЛАМИ ПО РОЛИ (правка автор проекта).
//
// ЧТО БЫЛО НЕ ТАК С ОКНОМ. Кабинет жил в модальном окне: «нажимаю на
// имя, а там окошко — ничего не понял». И правильно, что не понял.
// Окно годится для одного действия («выбрать город», «войти»), а
// кабинет — это рабочее место, куда человек возвращается каждый день:
// у мастера там работы и переписки, у владельца — люди и цены. Такое
// не помещается в окно ни по размеру, ни по смыслу.
//
// ПОЧЕМУ РАЗДЕЛЫ, А НЕ ОДНА ДЛИННАЯ СТРАНИЦА. Роли делают разное:
//   · КЛИЕНТ — его проекты, переписки, заявка «хочу принимать заказы»;
//   · МАСТЕР и ЦЕХ — работы, карточка на витрине, переписки;
//   · ВЛАДЕЛЕЦ — люди, роли, модерация, каталог и цены.
// Показывать всем всё — значит утопить нужное в чужом. Меню слева
// показывает ровно те инструменты, которые у этого человека есть.
//
// ⚠️ РАЗДЕЛЫ СЧИТАЮТСЯ ОТ РОЛИ, А НЕ ПРЯЧУТСЯ CSS-ом. Спрятанная
// кнопка — это всё равно доступная кнопка: любой, кто откроет
// инструменты браузера, до неё доберётся. Сервер отвечает отказом
// каждому чужому запросу, а меню просто не рисует лишнего.

import { useCallback, useEffect, useMemo, useState } from "react";

import { useT } from "../../i18n/useT";
import { listProjects, type ProjectCard } from "../../api";
import { applyForRole, saveMe, type Me } from "../auth";
import { listThreads, type ChatThread } from "../chat";
import {
  deleteShot, fetchMyProfile, saveMyProfile, uploadShot, type MyProfile,
} from "../cabinet";
import { REGIONS } from "../geo";
import PeoplePanel from "./PeoplePanel";

interface Props {
  user: Me;
  onUser: (me: Me) => void;
  onSignOut: () => void;
  // Открыть переписку на главной: чат живёт там, и дублировать его
  // здесь значило бы держать две ленты одного разговора
  onOpenChat: (thread: ChatThread) => void;
}

type Section =
  | "profile" | "works" | "showcase" | "projects" | "chats"
  | "people" | "catalog";

const ROLE_LABEL: Record<string, string> = {
  client: "Клиент",
  master: "Мастер",
  factory: "Производитель",
  admin: "Администратор",
};

export default function CabinetPage({
  user, onUser, onSignOut, onOpenChat,
}: Props) {
  const { t } = useT();
  const performer = user.role === "master" || user.role === "factory";
  const isAdmin = user.role === "admin";

  const sections = useMemo(() => {
    const list: { id: Section; icon: string; title: string }[] = [
      { id: "profile", icon: "👤", title: t("Мой профиль") },
    ];
    if (isAdmin) {
      list.push({ id: "people", icon: "👥", title: t("Люди") });
      list.push({ id: "catalog", icon: "📦", title: t("Каталог и цены") });
    }
    if (performer) {
      list.push({ id: "works", icon: "🖼", title: t("Мои работы") });
      list.push({ id: "showcase", icon: "🏷", title: t("Карточка на витрине") });
    }
    list.push({ id: "projects", icon: "📐", title: t("Мои проекты") });
    list.push({ id: "chats", icon: "💬", title: t("Переписки") });
    return list;
  }, [isAdmin, performer, t]);

  // Владелец заходит сюда за людьми, мастер — за работами, клиент —
  // за своим профилем. Открываем то, зачем пришли
  const [section, setSection] = useState<Section>(
    isAdmin ? "people" : performer ? "works" : "profile");

  // Роль могли выдать, пока страница открыта: раздел, которого больше
  // нет, оставлять нельзя — человек смотрел бы в пустоту
  useEffect(() => {
    if (!sections.some((s) => s.id === section)) setSection("profile");
  }, [sections, section]);

  return (
    <div className="cab-page glass-card">
      <nav className="cab-menu">
        <div className="cab-who">
          {user.photo_url
            ? <img className="cab-face" src={user.photo_url} alt="" />
            : <span className="cab-face">{user.name.slice(0, 1)}</span>}
          <div className="cab-who-text">
            <b>{user.name}</b>
            <small>{t(ROLE_LABEL[user.role] ?? user.role)}</small>
          </div>
        </div>

        {sections.map((s) => (
          <button key={s.id} type="button"
            className={`cab-item${section === s.id ? " active" : ""}`}
            onClick={() => setSection(s.id)}>
            <span className="cab-icon" aria-hidden="true">{s.icon}</span>
            <span>{s.title}</span>
          </button>
        ))}

        <button type="button" className="cab-item cab-exit"
          onClick={onSignOut}>
          <span className="cab-icon" aria-hidden="true">⎋</span>
          <span>{t("Выйти")}</span>
        </button>
      </nav>

      <div className="cab-body">
        {section === "profile" && (
          <ProfileSection user={user} onUser={onUser} />
        )}
        {section === "people" && isAdmin && <PeoplePanel />}
        {section === "catalog" && isAdmin && <CatalogSection />}
        {section === "works" && performer && <WorksSection />}
        {section === "showcase" && performer && <ShowcaseSection />}
        {section === "projects" && <ProjectsSection />}
        {section === "chats" && <ChatsSection onOpen={onOpenChat} />}
      </div>
    </div>
  );
}

/* ================= ПРОФИЛЬ: он есть у любой роли ================= */

function ProfileSection({ user, onUser }: {
  user: Me; onUser: (me: Me) => void;
}) {
  const { t } = useT();
  const [name, setName] = useState(user.name);
  const [region, setRegion] = useState(user.region ?? "");
  const [city, setCity] = useState(user.city ?? "");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cities = REGIONS.find((r) => r.id === region)?.cities ?? [];
  const canApply = user.role === "client";

  const save = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      onUser(await saveMe({
        full_name: name, region: region || null, city: city || null,
      }));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [name, region, city, onUser]);

  const apply = useCallback(async (role: "master" | "factory") => {
    setBusy(true);
    setError(null);
    try {
      onUser(await applyForRole(role));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [onUser]);

  return (
    <section className="cab-section">
      <h2 className="cab-title">{t("Мой профиль")}</h2>

      <div className="cab-form">
        <label className="cabinet-field">
          <span>{t("Как вас зовут")}</span>
          <input value={name} onChange={(e) => {
            setName(e.target.value); setSaved(false);
          }} />
        </label>

        {/* МЕСТО НУЖНО ДАЖЕ КЛИЕНТУ: по нему подбираются мастера и
            реклама. Раньше оно жило только в браузере и терялось при
            смене устройства */}
        <div className="cabinet-row">
          <label className="cabinet-field">
            <span>{t("Область")}</span>
            <select value={region} onChange={(e) => {
              setRegion(e.target.value); setCity(""); setSaved(false);
            }}>
              <option value="">—</option>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </label>
          <label className="cabinet-field">
            <span>{t("Город")}</span>
            <select value={city} onChange={(e) => {
              setCity(e.target.value); setSaved(false);
            }}>
              <option value="">—</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="cab-actions">
          {saved && <span className="cabinet-saved">{t("Сохранено")}</span>}
          <button className="primary-btn" disabled={busy}
            onClick={() => void save()}>{t("Сохранить")}</button>
        </div>
        {error && <p className="login-error">{error}</p>}
      </div>

      {/* ЗАЯВКА НА РОЛЬ — только клиенту. Роль исполнителя это допуск:
          за брак отвечает репутация площадки. Но искать телефон
          владельца человек не должен */}
      {canApply && (
        <div className="cab-apply">
          {user.wants_role ? (
            <>
              <div className="cabinet-warn">
                {t("Заявка отправлена — администратор её посмотрит")}
              </div>
              <p className="dialog-note">
                {t("Ответ придёт в Telegram. Пока можно рисовать мебель "
                  + "и общаться с мастерами — это доступно всем.")}
              </p>
            </>
          ) : (
            <>
              <h3 className="cab-subtitle">{t("Хотите принимать заказы?")}</h3>
              <p className="dialog-note">
                {t("Мастер и производитель — разные роли: у частника "
                  + "цена и гибкость, у цеха сроки и объём. Выберите "
                  + "свою — администратор проверит и откроет кабинет "
                  + "с портфолио.")}
              </p>
              <div className="cabinet-apply-btns">
                <button className="primary-btn" disabled={busy}
                  onClick={() => void apply("master")}>{t("Я мастер")}</button>
                <button className="primary-btn" disabled={busy}
                  onClick={() => void apply("factory")}>
                  {t("Мы производство")}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/* ================= РАБОТЫ ИСПОЛНИТЕЛЯ ================= */

function WorksSection() {
  const { t } = useT();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileInput, setFileInput] = useState<HTMLInputElement | null>(null);

  useEffect(() => {
    void fetchMyProfile().then(setProfile)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const addFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      // По одному: оборвался интернет на третьем фото — первые два
      // всё равно сохранились
      for (const file of Array.from(files)) setProfile(await uploadShot(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (fileInput) fileInput.value = "";
    }
  }, [fileInput]);

  const remove = useCallback(async (url: string) => {
    if (!window.confirm(t("Убрать эту работу?"))) return;
    setBusy(true);
    try {
      setProfile(await deleteShot(url));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [t]);

  if (!profile) {
    return (
      <section className="cab-section">
        <h2 className="cab-title">{t("Мои работы")}</h2>
        {error ? <p className="login-error">{error}</p>
          : <p className="dialog-note">{t("Загружаем…")}</p>}
      </section>
    );
  }

  return (
    <section className="cab-section">
      <h2 className="cab-title">
        {t("Мои работы")}
        <span className="perf-count">
          {profile.portfolio.length}/{profile.limit}
        </span>
      </h2>

      {!profile.is_approved && (
        <div className="cabinet-warn">
          {t("Профиль ждёт проверки — на витрину он попадёт после неё")}
        </div>
      )}
      <p className="dialog-note">
        {t("Первая работа станет главной на витрине")}
      </p>
      {error && <p className="login-error">{error}</p>}

      <div className="shot-grid">
        {profile.portfolio.map((url) => (
          <div key={url} className="shot"
            style={{ backgroundImage: `url("${url}")` }}>
            <button type="button" className="shot-del"
              onClick={() => void remove(url)}
              title={t("Убрать работу")}>✕</button>
          </div>
        ))}
        {profile.portfolio.length < profile.limit && (
          <button type="button" className="shot shot-add" disabled={busy}
            onClick={() => fileInput?.click()}>
            <span className="ad-plus">+</span>
            <span>{t("Добавить фото")}</span>
          </button>
        )}
      </div>

      <input ref={setFileInput} type="file" hidden multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void addFiles(e.target.files)} />
    </section>
  );
}

/* ================= КАРТОЧКА НА ВИТРИНЕ ================= */

function ShowcaseSection() {
  const { t } = useT();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchMyProfile().then(setProfile)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const patch = (next: Partial<MyProfile>) => {
    setProfile((cur) => (cur ? { ...cur, ...next } : cur));
    setSaved(false);
  };

  const save = useCallback(async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      setProfile(await saveMyProfile(profile));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [profile]);

  if (!profile) {
    return (
      <section className="cab-section">
        <h2 className="cab-title">{t("Карточка на витрине")}</h2>
        {error ? <p className="login-error">{error}</p>
          : <p className="dialog-note">{t("Загружаем…")}</p>}
      </section>
    );
  }

  const cities = REGIONS.find((r) => r.id === profile.region)?.cities ?? [];

  return (
    <section className="cab-section">
      <h2 className="cab-title">{t("Карточка на витрине")}</h2>
      <p className="dialog-note">
        {t("Так вас увидит клиент. Рейтинг и число заказов ставит "
          + "площадка — их здесь нет намеренно.")}
      </p>

      <div className="cab-form">
        <label className="cabinet-field">
          <span>{t("Название или имя")}</span>
          <input value={profile.shop_name}
            onChange={(e) => patch({ shop_name: e.target.value })} />
        </label>

        <label className="cabinet-field">
          <span>{t("Специализация")}</span>
          <input value={profile.specialization ?? ""}
            placeholder={t("Кухни, шкафы-купе, гардеробные")}
            onChange={(e) => patch({ specialization: e.target.value })} />
        </label>

        <label className="cabinet-field">
          <span>{t("О себе")}</span>
          <textarea rows={4} value={profile.about}
            placeholder={t("Что делаете, сколько лет в деле, сроки")}
            onChange={(e) => patch({ about: e.target.value })} />
        </label>

        <div className="cabinet-row">
          <label className="cabinet-field">
            <span>{t("Область")}</span>
            <select value={profile.region ?? ""}
              onChange={(e) => patch({
                region: e.target.value || null, city: null,
              })}>
              <option value="">—</option>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </label>
          <label className="cabinet-field">
            <span>{t("Город")}</span>
            <select value={profile.city ?? ""}
              onChange={(e) => patch({ city: e.target.value || null })}>
              <option value="">—</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        </div>

        {/* Отпуск или полная загрузка: честнее выпасть из подбора, чем
            взять заказ и сорвать срок */}
        <label className="cabinet-check">
          <input type="checkbox" checked={profile.accepts_orders}
            onChange={(e) => patch({ accepts_orders: e.target.checked })} />
          <span>{t("Принимаю заказы")}</span>
        </label>

        <div className="cab-actions">
          {saved && <span className="cabinet-saved">{t("Сохранено")}</span>}
          <button className="primary-btn" disabled={busy}
            onClick={() => void save()}>{t("Сохранить")}</button>
        </div>
        {error && <p className="login-error">{error}</p>}
      </div>
    </section>
  );
}

/* ================= МОИ ПРОЕКТЫ ================= */

function ProjectsSection() {
  const { t } = useT();
  const [rows, setRows] = useState<ProjectCard[] | null>(null);

  useEffect(() => {
    void listProjects().then(setRows).catch(() => setRows([]));
  }, []);

  return (
    <section className="cab-section">
      <h2 className="cab-title">{t("Мои проекты")}</h2>
      <p className="dialog-note">
        {t("Нарисованная мебель хранится за вами: открыть её можно с "
          + "любого устройства, войдя в кабинет.")}
      </p>

      {rows === null && <p className="dialog-note">{t("Загружаем…")}</p>}
      {rows !== null && rows.length === 0 && (
        <div className="col-empty">{t("Проектов пока нет")}</div>
      )}

      <div className="cab-projects">
        {(rows ?? []).map((p) => (
          <a key={p.id} className="cab-project glass-item" href="#">
            <b>{p.title || p.name}</b>
            <small>{p.updated_at?.slice(0, 10) ?? ""}</small>
          </a>
        ))}
      </div>
    </section>
  );
}

/* ================= ПЕРЕПИСКИ ================= */

function ChatsSection({ onOpen }: { onOpen: (t: ChatThread) => void }) {
  const { t } = useT();
  const [rows, setRows] = useState<ChatThread[] | null>(null);

  useEffect(() => {
    void listThreads().then(setRows).catch(() => setRows([]));
  }, []);

  return (
    <section className="cab-section">
      <h2 className="cab-title">{t("Переписки")}</h2>

      {rows === null && <p className="dialog-note">{t("Загружаем…")}</p>}
      {rows !== null && rows.length === 0 && (
        <div className="col-empty">{t("Здесь появятся ваши переписки")}</div>
      )}

      <div className="chat-threads">
        {(rows ?? []).map((th) => (
          <button key={th.id} type="button" className="chat-thread"
            onClick={() => onOpen(th)}>
            {th.peer_photo
              ? <img className="chat-face" src={th.peer_photo} alt="" />
              : <span className="chat-face">{th.peer_name.slice(0, 1)}</span>}
            <span className="chat-thread-body">
              <b>{th.peer_name}</b>
              <small>{th.last_text || t("Нет сообщений")}</small>
            </span>
            {!!th.unread && <span className="chat-badge">{th.unread}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

/* ================= КАТАЛОГ И ЦЕНЫ (владельцу) ================= */

function CatalogSection() {
  const { t } = useT();
  return (
    <section className="cab-section">
      <h2 className="cab-title">{t("Каталог и цены")}</h2>
      <p className="dialog-note">
        {t("Материалы, фурнитура, наполнение, нормы цеха и расценки "
          + "мастеров. Это математика конструктора: поменяли цену "
          + "листа — сразу изменилась цена изделия у клиента.")}
      </p>
      <a className="primary-btn cab-link" href="#admin">
        {t("Открыть дашборд каталога")} →
      </a>
      <p className="dialog-note">
        {/* Честно про незакрытую дыру: молчать о ней опаснее */}
        {t("⚠️ Дашборд пока не закрыт паролем: пока сайт доступен "
          + "только по внутренней сети, это терпимо, но до домена "
          + "переменную MEBEL_ADMIN_TOKEN нужно задать.")}
      </p>
    </section>
  );
}
