// Живой чат — рабочий, а не заглушка (этап 5).
//
// ПОЧЕМУ ЧАТ ВНУТРИ ПЛОЩАДКИ, А НЕ ТЕЛЕФОН. Это главная защита от
// обхода: пока общение идёт здесь, площадка видит сделку и может
// разобрать спор — кто что обещал, какие размеры согласовали. Отдай
// телефон сразу — стороны уйдут договариваться сами, комиссия
// останется мечтой, а доказательств не будет ни у кого.
//
// ГОСТЮ ЧАТ ЗАКРЫТ, И ЭТО НЕ ВРЕДНОСТЬ. Анонимное сообщение бесполезно
// обеим сторонам: мастер не знает, кому отвечать, а гость не увидит
// ответа, закрыв вкладку. Плюс без входа чат за день забьют спамом.
//
// ОПРОС РАЗ В ТРИ СЕКУНДЫ. Вебсокет через домашний сервер и обратный
// прокси рвётся; опрос выглядит так же живо и переживает разрыв сети.
// Пока вкладка спрятана, опрос СТОИТ: гонять сервер ради невидимого
// окна незачем.

import { useCallback, useEffect, useRef, useState } from "react";

import { useT } from "../../i18n/useT";
import {
  fetchMessages, listThreads, sendMessage,
  type ChatMessage, type ChatThread,
} from "../chat";

interface Props {
  authorized: boolean;
  onSignIn: () => void;
  // Диалог, открытый кнопкой «Написать» в витрине мастеров
  activeThread: ChatThread | null;
  onSelectThread: (t: ChatThread | null) => void;
}

const POLL_MS = 3000;

function timeOf(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function ChatPanel({
  authorized, onSignIn, activeThread, onSelectThread,
}: Props) {
  const { t } = useT();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  // Последний известный id: тянем только НОВОЕ, а не переписку целиком
  const lastId = useRef(0);

  // Список диалогов — при входе и при смене активного
  useEffect(() => {
    if (!authorized) { setThreads([]); return; }
    let alive = true;
    void listThreads()
      .then((rows) => { if (alive) setThreads(rows); })
      .catch(() => {});
    return () => { alive = false; };
  }, [authorized, activeThread?.id]);

  // Сменили собеседника — история начинается заново
  useEffect(() => {
    setMsgs([]);
    lastId.current = 0;
    setError(null);
  }, [activeThread?.id]);

  // Опрос новых сообщений
  useEffect(() => {
    if (!authorized || !activeThread) return;
    let alive = true;

    const pull = async () => {
      // Вкладка спрятана — не дёргаем сервер впустую
      if (document.hidden) return;
      try {
        const rows = await fetchMessages(activeThread.id, lastId.current);
        if (!alive || rows.length === 0) return;
        lastId.current = rows[rows.length - 1].id;
        setMsgs((cur) => [...cur, ...rows]);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    };

    void pull();
    const id = window.setInterval(() => void pull(), POLL_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [authorized, activeThread?.id]);

  // Новое сообщение — сразу вниз, как в любом мессенджере
  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  const submit = useCallback(async () => {
    const text = draft.trim();
    if (!text || !activeThread || busy) return;
    setBusy(true);
    setError(null);
    try {
      const msg = await sendMessage(activeThread.id, text);
      lastId.current = msg.id;
      setMsgs((cur) => [...cur, msg]);
      setDraft("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [draft, activeThread, busy]);

  // --- Гость ---
  if (!authorized) {
    return (
      <aside className="chat-panel glass-card">
        <h2 className="col-title">{t("Живой чат")}</h2>
        <div className="chat-body">
          <div className="chat-locked">
            <div className="chat-lock-icon" aria-hidden="true">🔒</div>
            <p>{t("Чат доступен после входа в кабинет")}</p>
            <p className="chat-why">
              {t("Общение с мастером идёт внутри площадки — так сделка защищена")}
            </p>
            <button className="primary-btn" onClick={onSignIn}>
              {t("Вход в кабинет")}
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // --- Список диалогов: собеседник ещё не выбран ---
  if (!activeThread) {
    return (
      <aside className="chat-panel glass-card">
        <h2 className="col-title">{t("Живой чат")}</h2>
        <div className="chat-threads">
          {threads.length === 0 && (
            <div className="chat-locked">
              <p>{t("Здесь появятся ваши переписки")}</p>
              <p className="chat-why">
                {t("Выберите мастера на витрине и нажмите «Написать»")}
              </p>
            </div>
          )}
          {threads.map((th) => (
            <button key={th.id} type="button" className="chat-thread"
              onClick={() => onSelectThread(th)}>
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
      </aside>
    );
  }

  // --- Открытый диалог ---
  return (
    <aside className="chat-panel glass-card">
      <div className="chat-head">
        <button type="button" className="chat-back"
          onClick={() => onSelectThread(null)}
          title={t("К списку переписок")}>‹</button>
        <h2 className="col-title">{activeThread.peer_name}</h2>
      </div>

      <div className="chat-feed" ref={feedRef}>
        {msgs.length === 0 && (
          <div className="chat-empty">
            {t("Напишите первым — мастер получит уведомление в Telegram")}
          </div>
        )}
        {msgs.map((m) => (
          <div key={m.id} className={`chat-msg${m.mine ? " mine" : ""}`}>
            <span className="chat-text">{m.text}</span>
            <span className="chat-time">{timeOf(m.created_at)}</span>
          </div>
        ))}
      </div>

      {error && <div className="chat-error">{error}</div>}

      <div className="chat-input-row">
        <input className="chat-input" value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter отправляет, Shift+Enter — перенос: привычка любого
            // мессенджера, переучивать человека мы не вправе
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={t("Написать сообщение")} />
        <button className="ghost-btn" onClick={() => void submit()}
          disabled={busy || draft.trim() === ""}>➤</button>
      </div>
    </aside>
  );
}
