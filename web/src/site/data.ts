// Демонстрационные данные главной — до появления базы.
//
// ПОЧЕМУ ОТДЕЛЬНЫЙ ФАЙЛ, А НЕ ВНУТРИ КОМПОНЕНТОВ. Когда придёт
// PostgreSQL, меняется ровно этот файл: `demoMasters()` заменится на
// `fetch("/api/performers?type=master")`. Разметку, стили и вид
// трогать не придётся — значит и ломать нечего.
//
// ⚠️ Имена и цифры здесь ВЫДУМАНЫ и помечены как демо. Показывать их
// живым клиентам нельзя: рейтинг, которого никто не заработал, — обман.

import { DEMO_SHOTS } from "./demoShots";
import { cityName } from "./geo";

export interface Performer {
  id: string;
  name: string;
  city: string;
  rating: number;       // 0..5 звёзд для витрины
  orders: number;
  top: boolean;         // бейдж «Топ-мастер» (рейтинг выше 100 по концепции)
  kind: "master" | "factory";
  specialization?: string | null;
  about?: string;
  photo?: string | null;   // аватар: фото из Telegram
  photos?: string[];       // портфолио: снимки работ для галереи слайда
  // id ПОЛЬЗОВАТЕЛЯ (не профиля) — кому открывать переписку.
  // У демонстрационных карточек его нет: писать некому
  userId?: number | null;
}

// Признак того, что данные демонстрационные. По нему на главной
// показывается предупреждение — чтобы демо не уехало в прод молча
export const DEMO = true;

/**
 * Сколько исполнителей попадает на витрину — по каждой роли.
 *
 * СЕМЬ, И ЭТО ЧИСЛО ВАЖНО (решение автор проекта). Витрина — не каталог, а
 * награда за рейтинг: попадают только семь лучших мастеров и семь
 * лучших производств. Восьмой видит, что ему не хватило балла, и
 * начинает работать лучше. Расширишь до тридцати — награда обесценится
 * и конкуренция исчезнет.
 */
export const TOP_LIMIT = 7;

const DEMO_PERFORMERS: Performer[] = [
  { id: "m1", name: "Азиз Каримов", city: "Ташкент", rating: 4.9,
    orders: 128, top: true, kind: "master",
    specialization: "Кухни и гардеробные", photos: DEMO_SHOTS.m1,
    about: "Двадцать лет на кухнях. Фасады крашу сам, выезжаю на замер "
      + "в день обращения." },
  { id: "m2", name: "Шухрат Юлдашев", city: "Самарканд", rating: 4.7,
    orders: 76, top: false, kind: "master",
    specialization: "Шкафы-купе", photos: DEMO_SHOTS.m2,
    about: "Купе под потолок в проёмы любой кривизны. Двери на "
      + "подшипниках, гарантия на механизм три года." },
  { id: "m3", name: "Дилшод Рахимов", city: "Ташкент", rating: 4.6,
    orders: 54, top: false, kind: "master",
    specialization: "Детские и стеллажи", photos: DEMO_SHOTS.m3,
    about: "Детская мебель без острых углов, кромка ПВХ 2 мм. "
      + "Материалы только класса E1." },
  { id: "f1", name: "Mebel Pro", city: "Ташкент", rating: 4.8,
    orders: 340, top: true, kind: "factory",
    specialization: "Кухни под ключ", photos: DEMO_SHOTS.f1,
    about: "Цех 600 м², ЧПУ-раскрой и кромка в один день. Бригада "
      + "монтажа выезжает по всей области." },
  { id: "f2", name: "Uzmebel Fabrika", city: "Бухара", rating: 4.5,
    orders: 210, top: false, kind: "factory",
    specialization: "Корпусная мебель", photos: DEMO_SHOTS.f2,
    about: "Серийная корпусная мебель и заказы под размер. Своя "
      + "доставка по Бухарской области." },
  { id: "f3", name: "Grand Mebel", city: "Навои", rating: 4.4,
    orders: 95, top: false, kind: "factory",
    specialization: "Офисная мебель", photos: DEMO_SHOTS.f3,
    about: "Оснащаем офисы и учебные классы. Работаем по договору "
      + "с юрлицами и НДС." },
];

export function demoPerformers(kind: Performer["kind"]): Performer[] {
  return DEMO_PERFORMERS
    .filter((p) => p.kind === kind)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, TOP_LIMIT);
}

/**
 * Семь лучших исполнителей роли — с сервера.
 *
 * Пока в базе никого нет, возвращаются демонстрационные: пустая
 * витрина на главной выглядит как мёртвая площадка. Как только
 * появится первый одобренный мастер, демо уступит место живым.
 */
export async function fetchTop(
  kind: Performer["kind"], city?: string,
): Promise<Performer[]> {
  try {
    const q = new URLSearchParams({ kind, limit: String(TOP_LIMIT) });
    if (city) q.set("city", city);
    const r = await fetch(`/api/site/performers?${q}`);
    if (!r.ok) return demoPerformers(kind);
    const rows = (await r.json()) as Array<Record<string, unknown>>;
    if (rows.length === 0) return demoPerformers(kind);
    return rows.slice(0, TOP_LIMIT).map((x) => ({
      id: String(x.id),
      name: String(x.name ?? "—"),
      // В базе id города — на витрине показываем человеческое название
      city: cityName(String(x.city ?? "")),
      rating: Number(x.rating ?? 0),
      orders: Number(x.orders ?? 0),
      top: Boolean(x.top),
      kind,
      specialization: (x.specialization as string | null) ?? null,
      about: (x.about as string) ?? "",
      photo: (x.photo as string | null) ?? null,
      photos: Array.isArray(x.photos) ? (x.photos as string[]) : [],
      userId: Number(x.user_id ?? 0) || null,
    }));
  } catch {
    // Сервер лежит — витрина всё равно должна что-то показать
    return demoPerformers(kind);
  }
}

/**
 * ВЕСЬ каталог исполнителей роли — для страницы «Все мастера».
 *
 * Отличие от витрины только в числе: там семь лучших как награда,
 * здесь все, кого одобрила площадка. Отбор и порядок те же — по
 * рейтингу, свой город вперёд.
 */
export async function fetchAll(
  kind: Performer["kind"], city?: string,
): Promise<Performer[]> {
  try {
    const q = new URLSearchParams({ kind, limit: "50" });
    if (city) q.set("city", city);
    const r = await fetch(`/api/site/performers?${q}`);
    if (!r.ok) return demoPerformers(kind);
    const rows = (await r.json()) as Array<Record<string, unknown>>;
    if (rows.length === 0) return demoPerformers(kind);
    return rows.map((x) => ({
      id: String(x.id),
      name: String(x.name ?? "—"),
      city: cityName(String(x.city ?? "")),
      rating: Number(x.rating ?? 0),
      orders: Number(x.orders ?? 0),
      top: Boolean(x.top),
      kind,
      specialization: (x.specialization as string | null) ?? null,
      about: (x.about as string) ?? "",
      photo: (x.photo as string | null) ?? null,
      photos: Array.isArray(x.photos) ? (x.photos as string[]) : [],
      userId: Number(x.user_id ?? 0) || null,
    }));
  } catch {
    return demoPerformers(kind);
  }
}

/** Рекламный баннер мини-каталога. */
export interface AdBanner {
  id: string;
  title: string;
  price: string;
  shop: string;
  image: string;
  url: string;
  // Где показывать: район, город или вся область
  scope: "district" | "city" | "region";
  region: string;
  city: string;
  district: string | null;
}

/**
 * Реклама для места.
 *
 * ПОКА ПУСТО, И ЭТО СОЗНАТЕЛЬНО. Выдуманный баннер «Диван за 3 млн» —
 * обман: салона такого нет, цена взята из воздуха, а клиент по нему
 * пойдёт. Слоты показываются пустыми с приглашением разместиться —
 * это честно и вдобавок продаёт места.
 *
 * Когда появится база, здесь будет запрос с фильтром по геолокации:
 * сначала баннеры своего района, потом города, потом области — так
 * заполняются все пять слотов, даже если в районе купили только один.
 */
export function adsForPlace(): AdBanner[] {
  return [];
}
