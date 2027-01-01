// Админка площадки — клиентская часть.
//
// Все ручки требуют роль администратора, и роль сервер читает ИЗ БАЗЫ,
// а не из токена: сняли человеку админа — доступ закрылся в ту же
// секунду, а не через месяц, когда истечёт его токен.

import { authHeaders } from "./auth";

export interface Person {
  id: number;
  tg_id: number;
  tg_username?: string | null;
  name: string;
  photo_url?: string | null;
  role: "client" | "master" | "factory" | "admin";
  wants_role?: "master" | "factory" | null;
  city?: string | null;
  is_active: boolean;
  is_demo: boolean;

  profile_id?: number | null;
  shop_name?: string | null;
  specialization?: string | null;
  is_approved?: boolean | null;
  accepts_orders?: boolean | null;
  portfolio: number;
  rating: number;
  orders: number;
}

export interface Stats {
  users: number;
  clients: number;
  masters: number;
  factories: number;
  admins: number;
  approved: number;
  pending: number;
  blocked: number;
  messages: number;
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

export function fetchPeople(
  opts: { q?: string; role?: string; pending?: boolean } = {},
): Promise<Person[]> {
  const q = new URLSearchParams();
  if (opts.q) q.set("q", opts.q);
  if (opts.role) q.set("role", opts.role);
  if (opts.pending) q.set("pending", "true");
  return call(`/api/site/admin/people?${q}`);
}

export const fetchStats = (): Promise<Stats> =>
  call("/api/site/admin/stats");

export const setRole = (userId: number, role: string): Promise<Person> =>
  call(`/api/site/admin/people/${userId}/role`, {
    method: "PUT", body: JSON.stringify({ role }),
  });

export const setApproved = (
  userId: number, approved: boolean,
): Promise<Person> =>
  call(`/api/site/admin/people/${userId}/approve`, {
    method: "PUT", body: JSON.stringify({ approved }),
  });

export const setActive = (
  userId: number, active: boolean,
): Promise<Person> =>
  call(`/api/site/admin/people/${userId}/active`, {
    method: "PUT", body: JSON.stringify({ active }),
  });
