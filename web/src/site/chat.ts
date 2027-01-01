// Живой чат — клиентская часть.
//
// ПОЧЕМУ ОПРОС, А НЕ WEBSOCKET. Сайт стоит за домашним сервером и
// обратным прокси; вебсокет через них рвётся и требует настройки на
// каждом узле. Опрос раз в три секунды выглядит для человека так же
// живо, работает через любой прокси и сам переживает разрыв сети:
// следующий запрос догонит пропущенное. Станет дорого — переедем на
// вебсокет, а этот файл останется единственным, что придётся менять.
//
// ТЯНЕМ ТОЛЬКО НОВОЕ (`after`). Иначе длинная переписка качалась бы
// целиком каждые три секунды — это мегабайты трафика на пустом месте.

import { authHeaders } from "./auth";

export interface ChatMessage {
  id: number;
  thread_id: number;
  author_id: number;
  text: string;
  created_at: string;
  mine: boolean;
}

export interface ChatThread {
  id: number;
  peer_id: number;
  peer_name: string;
  peer_photo?: string | null;
  last_text?: string;
  last_at?: string | null;
  unread?: number;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Ошибка ${res.status}`);
  }
  return (await res.json()) as T;
}

export const listThreads = (): Promise<ChatThread[]> =>
  call("/api/site/chat/threads");

/** Открыть диалог с человеком (или вернуть уже существующий). */
export const openThread = (peerId: number): Promise<ChatThread> =>
  call("/api/site/chat/threads", {
    method: "POST",
    body: JSON.stringify({ peer_id: peerId }),
  });

export const fetchMessages = (
  threadId: number, after = 0,
): Promise<ChatMessage[]> =>
  call(`/api/site/chat/threads/${threadId}/messages?after=${after}`);

export const sendMessage = (
  threadId: number, text: string,
): Promise<ChatMessage> =>
  call(`/api/site/chat/threads/${threadId}/messages`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
