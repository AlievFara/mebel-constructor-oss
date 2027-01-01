// Шапка сайта: название, язык, тема, вход или свой профиль.
//
// ЗДЕСЬ ЖИВЁТ ПЕРЕКЛЮЧАТЕЛЬ ЯЗЫКА — и только здесь. Конструктор своей
// кнопки языка не имеет: он подчиняется сайту (см. src/i18n/index.ts).
// Так исключён случай «шапка на узбекском, мебель на русском».

import LangSwitcher from "../../components/LangSwitcher";
import { BRAND, BRAND_TAGLINE } from "../brand";
import { useT } from "../../i18n/useT";
import type { Me } from "../auth";

interface Props {
  // Выход живёт ВНУТРИ кабинета, а не на чипе с именем: клик по имени
  // теперь открывает кабинет, и случайный выход из аккаунта при
  // попытке зайти в свой профиль — худшее, что может случиться
  // Какая вкладка открыта: активную надо подсветить, иначе человек не
  // понимает, где он находится, и жмёт ту же ссылку по второму разу.
  // Дашборд каталога (`admin`) в меню не подсвечивается вовсе — его в
  // меню и нет: это служебная страница, а не вкладка для клиента
  page: "home" | "all" | "how" | "admin" | "cabinet";
  theme: "light" | "dark";
  onThemeChange: (theme: "light" | "dark") => void;
  user: Me | null;
  onSignIn: () => void;
  // Кабинет: заявка на роль, работы, профиль, у админа — люди
  onCabinet: () => void;
}

// Роль человеческим словом: «клиент» понятнее, чем «client»
const ROLE_LABEL: Record<string, string> = {
  client: "Клиент",
  master: "Мастер",
  factory: "Производитель",
  admin: "Администратор",
};

export default function SiteHeader({
  page, theme, onThemeChange, user, onSignIn, onCabinet,
}: Props) {
  const { t } = useT();
  const dark = theme === "dark";
  // КАБИНЕТ ОТКРЫВАЕТСЯ КЛИКОМ ПО ИМЕНИ (правка автор проекта).
  //
  // Отдельная кнопка «Мой кабинет» рядом с именем — это два элемента
  // об одном и том же, и человек всё равно первым делом жмёт на своё
  // имя. Жал — и получал вопрос «выйти из кабинета?», то есть ровно
  // противоположное тому, чего хотел.
  //
  // Теперь имя — это вход в кабинет, а выход переехал внутрь, к
  // остальным действиям над своей учётной записью.

  return (
    <header className="site-header">
      {/* Название берётся из site/brand.ts — там же и меняется, когда
          придумаем настоящее. Сам бренд НЕ переводится: искать в поиске
          узбек и китаец должны одно и то же слово */}
      <a className="brand" href="#" title={BRAND}>
        {/* Знак: контур шкафа. Логотип нарисуем позже, но место под
            него занимаем сразу — иначе шапка «поедет» при подстановке */}
        <span className="brand-mark" aria-hidden="true">▤</span>
        <span className="brand-text">
          <b>{BRAND}</b>
          <small>{t(BRAND_TAGLINE)}</small>
        </span>
      </a>

      {/* ТРИ ВКЛАДКИ, И БОЛЬШЕ НЕ НУЖНО (решение автор проекта).
          «Все мастера» и «Все производители» были двумя ссылками на
          одно и то же — теперь это одна вкладка с двумя блоками.
          Порядок отражает путь клиента: сначала нарисовал, потом
          выбрал исполнителя, а правила читают, когда возник вопрос */}
      <nav className="site-nav">
        <a href="#" className={page === "home" ? "current" : ""}>
          {t("Конструктор")}
        </a>
        <a href="#all" className={page === "all" ? "current" : ""}>
          {t("Мастера и производители")}
        </a>
        <a href="#how" className={page === "how" ? "current" : ""}>
          {t("Как это работает")}
        </a>
      </nav>

      <div className="header-actions">
        <button className="ghost-btn"
          onClick={() => onThemeChange(dark ? "light" : "dark")}
          title={t(dark ? "Светлая тема" : "Тёмная тема")}>
          {dark ? "☀️" : "🌙"}
        </button>
        <LangSwitcher />

        {user ? (
          <button className="user-chip glass-btn" onClick={onCabinet}
            title={t("Открыть мой кабинет")}>
            {user.photo_url
              ? <img className="user-photo" src={user.photo_url} alt="" />
              : <span className="user-letter">{user.name.slice(0, 1)}</span>}
            <span className="user-info">
              <b>{user.name}</b>
              <small>
                {t(ROLE_LABEL[user.role] ?? user.role)}
                {/* Заявка на виду прямо в шапке: человек должен
                    видеть, что его просьбу приняли, не открывая
                    кабинет по десять раз */}
                {user.wants_role && ` · ${t("заявка отправлена")}`}
              </small>
            </span>
          </button>
        ) : (
          <button className="primary-btn" onClick={onSignIn}>
            {t("Вход в кабинет")}
          </button>
        )}
      </div>
    </header>
  );
}
