// Вход через Telegram на стороне браузера.
//
// ПОЧЕМУ ЧЕРЕЗ БОТА, А НЕ ВИДЖЕТОМ. Официальный виджет Telegram требует
// ДОМЕН: на `127.0.0.1:8100` он логин не отдаёт. Поэтому сайт просит
// у сервера код, показывает ссылку `t.me/бот?start=КОД`, человек жмёт
// «Start» — и сервер узнаёт его id от самого Telegram, минуя браузер.
//
// Токен сессии храним в localStorage. Он подписан сервером, внутри
// только id и роль — красть в нём нечего, а подделать нельзя.

const KEY = "authToken";

export interface Me {
  id: number;
  name: string;
  role: "client" | "master" | "factory" | "admin" | string;
  username?: string | null;
  photo_url?: string | null;
  region?: string | null;
  city?: string | null;
  district?: string | null;
  token?: string | null;
  // Подана ли заявка на роль исполнителя и какая. Кабинет показывает
  // «заявка на рассмотрении» вместо кнопки: человек не должен жать её
  // по второму разу и думать, что его не услышали
  wants_role?: "master" | "factory" | null;
}

/** Сохранить своё имя и место. Роль сюда не входит: её выдаёт админ. */
export async function saveMe(patch: {
  full_name: string;
  region?: string | null;
  city?: string | null;
  district?: string | null;
}): Promise<Me> {
  const res = await fetch("/api/site/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({
      full_name: patch.full_name,
      region: patch.region ?? null,
      city: patch.city ?? null,
      district: patch.district ?? null,
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Не удалось сохранить");
  }
  return (await res.json()) as Me;
}

/** Заявка «хочу принимать заказы». Роль выдаёт администратор. */
export async function applyForRole(
  role: "master" | "factory",
): Promise<Me> {
  const res = await fetch("/api/site/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Не удалось отправить заявку");
  }
  return (await res.json()) as Me;
}

export const getToken = (): string | null => localStorage.getItem(KEY);

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(KEY, token);
  else localStorage.removeItem(KEY);
}

/** Заголовок авторизации для запросов. Гостю — пусто. */
export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Кто вошёл. Гость — null (это не ошибка: сайт работает без входа). */
export async function fetchMe(): Promise<Me | null> {
  if (!getToken()) return null;
  try {
    const res = await fetch("/api/site/me", { headers: authHeaders() });
    if (!res.ok) return null;
    return (await res.json()) as Me | null;
  } catch {
    return null;
  }
}

export interface TgStart {
  code: string;
  link: string;
  bot: string;
}

export async function startTelegramLogin(): Promise<TgStart> {
  const res = await fetch("/api/site/auth/tg-start", { method: "POST" });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Вход недоступен");
  }
  return res.json();
}

export type PollResult =
  | { status: "waiting" }
  | { status: "expired" }
  | { status: "ready"; user: Me };

export async function pollTelegramLogin(code: string): Promise<PollResult> {
  const res = await fetch(
    `/api/site/auth/tg-poll?code=${encodeURIComponent(code)}`);
  if (!res.ok) return { status: "expired" };
  const body = await res.json();
  if (body.status === "ready" && body.user?.token) {
    setToken(body.user.token);
    return { status: "ready", user: body.user as Me };
  }
  return { status: body.status === "expired" ? "expired" : "waiting" };
}

export function signOut(): void {
  setToken(null);
}
