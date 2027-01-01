import { getLang } from "./i18n";
import type {
  Catalog,
  CatalogAccessory,
  CatalogFitting,
  CatalogMaterial,
  CalculateResponse,
  MasterProfile,
  ProductParams,
  SettingSpec,
} from "./types";

// Каталог материалов и фурнитуры (в будущем — данные из админки)
export async function fetchCatalog(): Promise<Catalog> {
  const res = await fetch("/api/catalog");
  if (!res.ok) throw new Error(`Ошибка каталога: ${res.status}`);
  return res.json();
}

// Полный расчёт любого изделия: геометрия + деталировка + смета
// Профиль мастера, если в конструкторе работает мастер, а не клиент.
// От него зависит, придёт ли в ответе полная смета
export const masterProfile = () =>
  localStorage.getItem("masterProfile") ?? "";

export async function calculate(
  params: ProductParams,
  signal?: AbortSignal,
): Promise<CalculateResponse> {
  const mp = masterProfile();
  // Язык уходит в запрос: названия деталей, предупреждения и название
  // изделия считает и переводит сервер — фронт их не выдумывает
  const res = await fetch(`/api/product/calculate?lang=${getLang()}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(mp ? { "X-Master-Profile": mp } : {}),
    },
    body: JSON.stringify(params),
    signal,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.detail;
    const msg = typeof detail === "string"
      ? detail
      : detail?.[0]?.msg ?? `Ошибка API: ${res.status}`;
    throw new Error(msg);
  }
  return res.json();
}

// Предложения мастеров по проекту: кто и за сколько возьмётся
export interface Quote {
  profile_id: string;
  master_name: string;
  city: string;
  price: number;
}

export async function fetchQuotes(params: ProductParams): Promise<Quote[]> {
  const res = await fetch(`/api/product/quotes?lang=${getLang()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error("Не удалось получить предложения мастеров");
  return res.json();
}

// Скачивание PDF-документации.
// audience=client — то, что покупает клиент (без раскроя и
// себестоимости), master — рабочий комплект цеха
export async function downloadPdf(
  params: ProductParams,
  audience: "client" | "master" = "client",
  profile?: string,
): Promise<void> {
  const q = new URLSearchParams({ audience, lang: getLang() });
  if (profile) q.set("profile", profile);
  // Право на документацию. На площадке она платная: сервер поднимают с
  // MEBEL_DOC_TOKEN, и после оплаты клиент получает этот пропуск.
  // Локально переменной нет — гейт выключен, работает как раньше
  const doc = localStorage.getItem("docAccess");
  const mp = masterProfile();
  const res = await fetch(`/api/product/pdf?${q}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(doc ? { "X-Doc-Access": doc } : {}),
      ...(mp ? { "X-Master-Profile": mp } : {}),
    },
    body: JSON.stringify(params),
  });
  if (res.status === 402 || res.status === 403) {
    // Понятный текст вместо «Ошибка 402»: клиент должен понимать,
    // что 3D и цена бесплатны, а документация — продукт
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Документация доступна после оплаты");
  }
  if (!res.ok) throw new Error(`Ошибка генерации PDF: ${res.status}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${params.product_type}_${params.width}x${params.height}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

// --- Проекты клиента ---
// Сохранённый проект — фундамент платформы: из него создаётся заказ,
// его смотрят мастера, к нему привязана документация.

// Кто владелец проектов. Авторизации пока нет, поэтому браузер один раз
// придумывает себе анонимный id и присылает его с каждым запросом —
// клиент видит СВОИ проекты, а не все проекты площадки.
// Когда появится вход по номеру телефона, здесь встанет id пользователя
// из токена, а эндпоинты и экраны не изменятся.
export function clientId(): string {
  let id = localStorage.getItem("clientId");
  if (!id) {
    id = `anon-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem("clientId", id);
  }
  return id;
}

function clientHeaders(): Record<string, string> {
  // Оба заголовка вместе: сервер предпочтёт вошедшего пользователя, а
  // анонимный id останется нужен для переноса работы, сделанной до входа
  const token = localStorage.getItem("authToken");
  return {
    "Content-Type": "application/json",
    "X-Client-Id": clientId(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/**
 * Передать проекты, нарисованные до входа, вошедшему пользователю.
 *
 * Вызывается сразу после входа. Клиент мог час рисовать кухню гостем —
 * потерять эту работу нельзя, иначе он уйдёт и не вернётся.
 */
export async function adoptProjects(): Promise<number> {
  try {
    const res = await fetch("/api/projects/adopt", {
      method: "POST", headers: clientHeaders(),
    });
    if (!res.ok) return 0;
    const body = await res.json();
    return Number(body.moved ?? 0);
  } catch {
    return 0;
  }
}

// Карточка в списке «Мои проекты» и в ленте заказов — без самой сцены
export interface ProjectCard {
  id: string;
  // Как назвал сам клиент (свободный текст, не переводится)
  name: string;
  // Подпись НА ЯЗЫКЕ СМОТРЯЩЕГО: «Ochiladigan shkaf 1800x2200x560».
  // Собирается сервером из типа и габаритов — поэтому заказ китайца
  // читается узбекским мастером без переводчика
  title: string;
  product_type: string;
  width: number;
  height: number;
  depth: number;
  price: number;
  preview_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedProject extends ProjectCard {
  owner: string;
  // Полное состояние конструктора: изделие, комната, вид, техника
  scene: Record<string, unknown>;
}

export interface ProjectIn {
  name: string;
  // Ключ типа и габариты — то, из чего собирается подпись на любом языке
  product_type: string;
  width: number;
  height: number;
  depth: number;
  price: number;
  scene: Record<string, unknown>;
}

async function projectJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: clientHeaders() });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.detail;
    throw new Error(
      typeof detail === "string" ? detail : `Ошибка ${res.status}`);
  }
  return res.json();
}

export const listProjects = () =>
  projectJson<ProjectCard[]>(`/api/projects?lang=${getLang()}`);

// Лента заказов для мастеров: подписи приходят на языке мастера
export const fetchFeed = () =>
  projectJson<ProjectCard[]>(`/api/projects/feed?lang=${getLang()}`);

export const loadProject = (id: string) =>
  projectJson<SavedProject>(`/api/projects/${id}`);

export const createProject = (body: ProjectIn) =>
  projectJson<SavedProject>("/api/projects", {
    method: "POST", body: JSON.stringify(body),
  });

export const updateProject = (id: string, body: ProjectIn) =>
  projectJson<SavedProject>(`/api/projects/${id}`, {
    method: "PUT", body: JSON.stringify(body),
  });

export const deleteProject = (id: string) =>
  projectJson<{ deleted: string }>(`/api/projects/${id}`,
    { method: "DELETE" });

// --- Дашборд каталога (админ) ---
// Токен лежит в localStorage: на проде сервер поднимают с переменной
// MEBEL_ADMIN_TOKEN, локально её нет и дашборд открыт без пароля.
export const adminToken = () => localStorage.getItem("adminToken") ?? "";

function adminHeaders(): Record<string, string> {
  const t = adminToken();
  return t
    ? { "Content-Type": "application/json", "X-Admin-Token": t }
    : { "Content-Type": "application/json" };
}

async function adminJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: adminHeaders() });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Ошибка ${res.status}`);
  }
  return res.json();
}

export interface AdminCatalog {
  materials: CatalogMaterial[];
  fittings: CatalogFitting[];
  accessories: CatalogAccessory[];
  // Производственные параметры цеха и их описания
  settings: Record<string, number>;
  setting_specs: SettingSpec[];
  // Расценки на работы: [ключ, заголовок, подсказка, единица]
  profiles: MasterProfile[];
  rate_specs: string[][];
}

export const fetchAdminCatalog = () =>
  adminJson<AdminCatalog>("/api/admin/catalog");

export const saveMaterial = (m: CatalogMaterial) =>
  adminJson<CatalogMaterial>(`/api/admin/materials/${m.id}`, {
    method: "PUT", body: JSON.stringify(m),
  });

export const deleteMaterial = (id: string) =>
  adminJson<{ deleted: string }>(`/api/admin/materials/${id}`,
    { method: "DELETE" });

// Фото декора уходит base64 — обычным JSON, без multipart на сервере
export const uploadTexture = (id: string, data: string, filename: string) =>
  adminJson<CatalogMaterial>(`/api/admin/materials/${id}/texture`, {
    method: "POST", body: JSON.stringify({ data, filename }),
  });

export const dropTexture = (id: string) =>
  adminJson<CatalogMaterial>(`/api/admin/materials/${id}/texture`,
    { method: "DELETE" });

export const saveFitting = (f: CatalogFitting) =>
  adminJson<CatalogFitting>(`/api/admin/fittings/${f.id}`, {
    method: "PUT", body: JSON.stringify(f),
  });

export const deleteFitting = (id: string) =>
  adminJson<{ deleted: string }>(`/api/admin/fittings/${id}`,
    { method: "DELETE" });

export const saveAccessory = (a: CatalogAccessory) =>
  adminJson<CatalogAccessory>(`/api/admin/accessories/${a.id}`, {
    method: "PUT", body: JSON.stringify(a),
  });

export const deleteAccessory = (id: string) =>
  adminJson<{ deleted: string }>(`/api/admin/accessories/${id}`,
    { method: "DELETE" });

// Профиль мастера: свои расценки и своя наценка
export const saveMaster = (m: MasterProfile) =>
  adminJson<MasterProfile>(`/api/master/${m.id}`, {
    method: "PUT", body: JSON.stringify(m),
  });

export const deleteMaster = (id: string) =>
  adminJson<{ deleted: string }>(`/api/master/${id}`, { method: "DELETE" });

export const saveSettings = (values: Record<string, number>) =>
  adminJson<Record<string, number>>("/api/admin/settings", {
    method: "PUT", body: JSON.stringify(values),
  });

// Добрать заводские позиции после обновления конструктора
export const syncSection = (section: string) =>
  adminJson<{ section: string; added: number }>(
    `/api/admin/sync/${section}`, { method: "POST" });

export const resetSection = (section: string) =>
  adminJson<{ reset: string }>(`/api/admin/reset/${section}`,
    { method: "POST" });
