// Оболочка сайта ПриветМакет: главная страница.
//
// РАСКЛАДКА (по правкам автор проекта):
//   шапка:  название · язык · тема · вход или свой профиль
//   линия:  [ конструктор ] [ производители / мастера ] [ живой чат ]
//           — три блока РОВНО одной высоты, выровнены по одной линии
//   низ:    мини-каталог рекламы по своему району
//
// ПОЧЕМУ КОНСТРУКТОР ЗАНИМАЕТ ГЛАВНОЕ МЕСТО. Это единственное, чего нет
// у конкурентов. Клиент должен увидеть свою мебель в первые пять секунд,
// до всякой регистрации — иначе уйдёт к тем, у кого просто каталог.

import { useCallback, useEffect, useMemo, useState } from "react";

import "./i18n";                    // подмешивает тексты сайта в словарь
import Constructor from "../App";
import AdRow from "./components/AdRow";
import AllPerformers from "./components/AllPerformers";
import CabinetPage from "./components/CabinetPage";
import HowItWorks from "./components/HowItWorks";
import ChatPanel from "./components/ChatPanel";
import ConstructorBanner from "./components/ConstructorBanner";
import LoginDialog from "./components/LoginDialog";
import PerformersColumn from "./components/PerformersColumn";
import PlaceDialog from "./components/PlaceDialog";
import SiteHeader from "./components/SiteHeader";
import { adoptProjects } from "../api";
import { fetchMe, signOut, type Me } from "./auth";
import { openThread, type ChatThread } from "./chat";
import {
  DEMO, adsForPlace, fetchAll, fetchTop, type Performer,
} from "./data";
import { getPlace, setPlace, type Place } from "./geo";
import { useT } from "../i18n/useT";
import "./site.css";

/** Какая вкладка стоит за адресом. Всё незнакомое — главная. */
function pageOfHash(
  hash: string,
): "home" | "all" | "how" | "admin" | "cabinet" {
  if (hash.startsWith("#all")) return "all";
  if (hash.startsWith("#how")) return "how";
  // Кабинет — полноценная СТРАНИЦА, а не окно поверх сайта: это
  // рабочее место, куда человек возвращается каждый день, и у него
  // должен быть свой адрес, своя кнопка «назад» и своя ссылка
  if (hash.startsWith("#cabinet")) return "cabinet";
  // Дашборд каталога. Отдельной СТРАНИЦЕЙ, а не внутри витрины: он
  // открывался в окошке баннера 617×373, где таблицу цен не то что
  // править — прочитать нельзя. Клиенту эта страница не показывается
  // никак: о её адресе надо знать
  if (hash.startsWith("#admin")) return "admin";
  return "home";
}

export default function SiteApp() {
  const { t } = useT();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [user, setUser] = useState<Me | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [place, setPlaceState] = useState<Place>(getPlace);
  const [placeOpen, setPlaceOpen] = useState(false);
  // Витрина исполнителей: семь лучших каждой роли
  const [factories, setFactories] = useState<Performer[]>([]);
  const [masters, setMasters] = useState<Performer[]>([]);
  // Открытая переписка. Живёт ЗДЕСЬ, а не в панели чата: «Написать» на
  // витрине мастеров и сама панель — разные ветки дерева, общий им
  // только этот экран
  const [thread, setThread] = useState<ChatThread | null>(null);

  // Весь каталог — грузится только когда клиент туда зашёл: на главной
  // он не нужен, а тянуть полсотни карточек с фотографиями ради
  // страницы, которую могут и не открыть, — впустую жечь мобильный
  // интернет клиента
  const [allMasters, setAllMasters] = useState<Performer[]>([]);
  const [allFactories, setAllFactories] = useState<Performer[]>([]);

  /**
   * КАКАЯ СТРАНИЦА ОТКРЫТА — из адреса, а не из состояния кнопки.
   *
   * Так работает «назад» в браузере и так ссылку можно отправить в
   * Telegram. Страница одна, меняется только середина: реклама внизу и
   * чат справа остаются на своих местах, и переход читается как
   * «на месте конструктора появился каталог», а не как перезагрузка.
   */
  const [page, setPage] = useState<
    "home" | "all" | "how" | "admin" | "cabinet">(
    () => pageOfHash(window.location.hash));

  useEffect(() => {
    const onHash = () => setPage(pageOfHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Каталог тянем при первом заходе на страницу и при смене города
  useEffect(() => {
    if (page !== "all") return;
    let alive = true;
    void fetchAll("master", place.city ?? undefined)
      .then((rows) => { if (alive) setAllMasters(rows); });
    void fetchAll("factory", place.city ?? undefined)
      .then((rows) => { if (alive) setAllFactories(rows); });
    return () => { alive = false; };
  }, [page, place.city]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Кто пришёл: токен мог остаться с прошлого раза
  useEffect(() => { void fetchMe().then(setUser); }, []);

  const applyPlace = useCallback((next: Place) => {
    setPlaceState(next);
    setPlace(next);              // запоминаем, чтобы не спрашивать снова
    setPlaceOpen(false);
  }, []);

  const banners = useMemo(() => adsForPlace(), [place]);

  // Семёрки лучших. Свой город вперёд: мебель не возят через полстраны
  useEffect(() => {
    let alive = true;
    void fetchTop("factory", place.city ?? undefined)
      .then((rows) => { if (alive) setFactories(rows); });
    void fetchTop("master", place.city ?? undefined)
      .then((rows) => { if (alive) setMasters(rows); });
    return () => { alive = false; };
  }, [place.city]);

  // «Написать» на карточке мастера: гостя ведём на вход, вошедшему
  // сразу открываем переписку — лишний шаг тут теряет заказ
  const writeTo = useCallback((p: Performer) => {
    if (!user) { setLoginOpen(true); return; }
    const peer = Number(p.userId ?? 0);
    if (!peer) return;           // демо-карточка: писать некому
    void openThread(peer).then(setThread).catch(() => {});
  }, [user]);

  const handleSignOut = useCallback(() => {
    if (!window.confirm(t("Выйти из кабинета?"))) return;
    signOut();
    setUser(null);
  }, [t]);

  return (
    <div className="site">
      {/* Мягкие цветные пятна на фоне: сквозь матовое стекло они дают
          глубину. Без них стекло не читается как стекло — нечего
          размывать */}
      <div className="site-aurora" aria-hidden="true">
        <span className="aurora a1" />
        <span className="aurora a2" />
        <span className="aurora a3" />
      </div>

      <SiteHeader theme={theme} onThemeChange={setTheme} user={user}
        page={page}
        onSignIn={() => setLoginOpen(true)}
        onCabinet={() => { window.location.hash = "#cabinet"; }} />

      {DEMO && page !== "how" && page !== "admin"
        && page !== "cabinet" && (
        <div className="demo-note glass-item">
          {t("Мастера и производители на этой странице — демонстрационные")}
        </div>
      )}

      {/* СЕРЕДИНА МЕНЯЕТСЯ, КРАЯ — НЕТ. Чат стоит третьей колонкой на
          обеих страницах и не сдвигается ни на пиксель: клиент,
          переходя в каталог, не теряет открытую переписку из виду */}
      <main className={`site-main site-main-${page}`}>
        {page === "all" && (
          <AllPerformers masters={allMasters} factories={allFactories}
            onWrite={writeTo} />
        )}
        {page === "how" && <HowItWorks />}
        {/* КАБИНЕТ ТОЛЬКО ВОШЕДШЕМУ. Гость, попавший сюда по ссылке,
            видит приглашение войти, а не пустой экран и не ошибку */}
        {page === "cabinet" && (user ? (
          <CabinetPage user={user} onUser={setUser}
            onSignOut={handleSignOut}
            onOpenChat={(th) => {
              setThread(th);
              window.location.hash = "";
            }} />
        ) : (
          <div className="how-page glass-card">
            <div className="how-scroll">
              <h1>{t("Мой кабинет")}</h1>
              <p className="dialog-note">
                {t("Кабинет открывается после входа")}
              </p>
              <button className="primary-btn cab-link"
                onClick={() => setLoginOpen(true)}>
                {t("Вход в кабинет")}
              </button>
            </div>
          </div>
        ))}
        {/* Дашборд каталога занимает всю ширину: это рабочий стол
            администратора с таблицами цен, а не карточка на витрине */}
        {page === "admin" && <Constructor view="embedded" />}
        {page === "home" && (
          <>
            <ConstructorBanner />
            <PerformersColumn
              factories={factories}
              masters={masters}
              onWrite={writeTo}
            />
          </>
        )}
        {/* На странице правил чата нет: там нечего обсуждать, а место
            нужно тексту. На остальных он стоит третьей колонкой и не
            сдвигается ни на пиксель при переходе */}
        {page !== "how" && page !== "admin" && page !== "cabinet" && (
          <ChatPanel authorized={user !== null}
            onSignIn={() => setLoginOpen(true)}
            activeThread={thread}
            onSelectThread={setThread} />
        )}
      </main>

      {page !== "admin" && page !== "cabinet" && (
        <AdRow place={place} banners={banners}
          onChangePlace={() => setPlaceOpen(true)} />
      )}

      {placeOpen && (
        <PlaceDialog place={place} onApply={applyPlace}
          onClose={() => setPlaceOpen(false)} />
      )}

      {loginOpen && (
        <LoginDialog
          onSuccess={(me) => {
            setUser(me);
            setLoginOpen(false);
            // Проекты, нарисованные до входа, переезжают к пользователю:
            // час работы гостем не должен пропасть при входе
            void adoptProjects();
          }}
          onClose={() => setLoginOpen(false)}
        />
      )}
    </div>
  );
}
