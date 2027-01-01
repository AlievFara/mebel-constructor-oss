// Кабинет исполнителя — клиентская часть.
//
// Мастер правит ТОЛЬКО своё: сервер берёт его id из токена и никакого
// «id профиля» не принимает. Поэтому здесь нет ни одного параметра,
// которым можно было бы указать на чужой профиль, — дыру нельзя
// использовать, если её нечем открыть.

import { authHeaders } from "./auth";

export interface MyProfile {
  id: number;
  role: string;
  shop_name: string;
  about: string;
  specialization: string | null;
  region: string | null;
  city: string | null;
  district: string | null;
  portfolio: string[];
  rating: number;
  orders: number;
  is_approved: boolean;
  accepts_orders: boolean;
  limit: number;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { ...authHeaders(), ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Ошибка ${res.status}`);
  }
  return (await res.json()) as T;
}

export const fetchMyProfile = (): Promise<MyProfile> =>
  call("/api/site/profile/me");

export const saveMyProfile = (
  patch: Partial<MyProfile>,
): Promise<MyProfile> =>
  call("/api/site/profile/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      shop_name: patch.shop_name ?? "",
      about: patch.about ?? "",
      specialization: patch.specialization ?? null,
      region: patch.region ?? null,
      city: patch.city ?? null,
      district: patch.district ?? null,
      accepts_orders: patch.accepts_orders ?? true,
    }),
  });

/**
 * Загрузить одну работу.
 *
 * ПО ОДНОМУ ФАЙЛУ ЗА РАЗ. Мастер грузит с телефона по мобильному
 * интернету; оборвавшаяся отправка пачки из десяти фото не должна
 * терять все десять.
 */
export function uploadShot(file: File): Promise<MyProfile> {
  const form = new FormData();
  form.append("file", file);
  // ⚠️ Content-Type НЕ ставим руками: браузер сам допишет границу
  // (boundary) формы. Поставишь — сервер не разберёт тело
  return call("/api/site/profile/portfolio", { method: "POST", body: form });
}

export const deleteShot = (url: string): Promise<MyProfile> =>
  call(`/api/site/profile/portfolio?url=${encodeURIComponent(url)}`,
    { method: "DELETE" });
