// Окно входа: ссылка на бота и ожидание подтверждения.
//
// ПОЧЕМУ ТАК, А НЕ КНОПКОЙ-ВИДЖЕТОМ. Виджет Telegram требует домен, а
// у площадки пока адрес в локальной сети. Здесь человек нажимает
// «Открыть Telegram», жмёт у бота «Start» — и страница сама узнаёт его.
//
// ЧЕЛОВЕКУ ВИДНО, ЧТО ПРОИСХОДИТ. Три состояния: ждём — вошли — код
// устарел. Молчащее окно с крутилкой заставляет думать, что всё сломалось.

import { useCallback, useEffect, useRef, useState } from "react";

import { useT } from "../../i18n/useT";
import {
  pollTelegramLogin,
  startTelegramLogin,
  type Me,
  type TgStart,
} from "../auth";

interface Props {
  onSuccess: (user: Me) => void;
  onClose: () => void;
}

// Спрашиваем сервер раз в 2 секунды: чаще — лишняя нагрузка на домашний
// сервер, реже — человек успевает подумать, что вход не сработал
const POLL_MS = 2000;

export default function LoginDialog({ onSuccess, onClose }: Props) {
  const { t } = useT();
  const [start, setStart] = useState<TgStart | null>(null);
  const [state, setState] = useState<"loading" | "waiting" | "expired" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const begin = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const data = await startTelegramLogin();
      setStart(data);
      setState("waiting");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }, []);

  useEffect(() => { void begin(); }, [begin]);

  // Опрос состояния входа. Останавливается сам, когда окно закрыли —
  // иначе запросы продолжали бы идти в пустоту
  useEffect(() => {
    if (state !== "waiting" || !start) return;
    let alive = true;

    const tick = async () => {
      const result = await pollTelegramLogin(start.code);
      if (!alive) return;
      if (result.status === "ready") {
        onSuccess(result.user);
        return;
      }
      if (result.status === "expired") {
        setState("expired");
        return;
      }
      timer.current = window.setTimeout(tick, POLL_MS);
    };
    timer.current = window.setTimeout(tick, POLL_MS);

    return () => {
      alive = false;
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [state, start, onSuccess]);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog login-dialog glass-card"
        onClick={(e) => e.stopPropagation()}>
        <header className="dialog-head">
          <h2>{t("Вход в кабинет")}</h2>
          <button className="glass-btn" onClick={onClose}>✕</button>
        </header>

        {state === "loading" && (
          <p className="dialog-note">{t("Загрузка...")}</p>
        )}

        {state === "error" && (
          <>
            <p className="login-error">{error}</p>
            <button className="glass-btn" onClick={() => void begin()}>
              {t("Попробовать снова")}
            </button>
          </>
        )}

        {state === "expired" && (
          <>
            <p className="dialog-note">{t("Код устарел")}</p>
            <button className="primary-btn" onClick={() => void begin()}>
              {t("Получить новый код")}
            </button>
          </>
        )}

        {state === "waiting" && start && (
          <div className="login-steps">
            <p className="dialog-note">
              {t("Вход занимает несколько секунд и не требует пароля")}
            </p>

            <ol className="login-list">
              <li>{t("Откройте нашего бота в Telegram")}</li>
              <li>{t("Нажмите в нём кнопку «Start»")}</li>
              <li>{t("Вернитесь сюда — страница узнает вас сама")}</li>
            </ol>

            <a className="primary-btn login-tg" href={start.link}
              target="_blank" rel="noopener noreferrer">
              {t("Открыть Telegram")} →
            </a>

            <p className="login-bot">@{start.bot}</p>

            <div className="login-waiting">
              <span className="login-dot" />
              {t("Ждём подтверждения в Telegram")}
            </div>

            {/* Ссылку видно целиком: если Telegram стоит на телефоне,
                а сайт открыт на компьютере, её можно переслать себе */}
            <code className="login-link">{start.link}</code>
          </div>
        )}
      </div>
    </div>
  );
}
