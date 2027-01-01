// Переводы интерфейса: 5 языков площадки.
//
// КЛЮЧ — САМ РУССКИЙ ТЕКСТ. Так сделано намеренно:
//  - код остаётся читаемым: `t("Ширина, мм")` понятно без словаря,
//    в отличие от `t("params.width.label")`;
//  - забытый перевод не ломает экран, а показывает русский текст —
//    для площадки в Узбекистане это допустимая деградация, пустая
//    кнопка недопустима;
//  - список пропущенных строк собирается автоматически (см. `missing`),
//    поэтому дыры видно, а не приходится искать глазами.
//
// Язык хранится в localStorage и уходит в API параметром `lang`:
// названия деталей и предупреждения приходят с сервера уже переведёнными.

import { DICT } from "./dict";

export const LANGS = ["ru", "uz", "tr", "en", "zh"] as const;
export type Lang = (typeof LANGS)[number];

// Как язык называется на самом себе — так его узнают носители
export const LANG_NAMES: Record<Lang, string> = {
  ru: "Русский",
  uz: "O‘zbekcha",
  tr: "Türkçe",
  en: "English",
  zh: "中文",
};

/**
 * Флаг вместо кода языка (правка автор проекта, этап 5).
 *
 * ПОЧЕМУ ФЛАГ. Двухбуквенный код читают глазами и разбирают: «TR — это
 * что?». Флаг узнаётся мгновенно и на любом языке, а название рядом
 * снимает последние сомнения.
 *
 * ⚠️ ФЛАГ — НЕ ЯЗЫК, а страна, и это осознанный компромисс витрины.
 * По-русски говорят далеко не только в России. Но там, где выбор
 * делается за полсекунды, узнаваемость важнее строгости: точный ответ
 * даёт название языка на самом себе, стоящее рядом.
 */
export const LANG_FLAG: Record<Lang, string> = {
  ru: "🇷🇺",
  uz: "🇺🇿",
  tr: "🇹🇷",
  en: "🇬🇧",
  zh: "🇨🇳",
};

export const LANG_SHORT: Record<Lang, string> = {
  ru: "RU", uz: "UZ", tr: "TR", en: "EN", zh: "中文",
};

// ОТКУДА БЕРЁТСЯ ЯЗЫК. Конструктор его НЕ выбирает — он часть сайта и
// обязан говорить на том же языке, что и всё вокруг. Своей кнопки
// переключения у него нет: две кнопки языка на одной странице (сайта и
// конструктора) — это способ показать клиенту шапку на узбекском, а
// мебель на русском.
//
// Порядок источников, от главного к запасному:
//   1. ?lang= в адресе — сайт открывает конструктор уже с языком;
//   2. window.MEBEL_LANG — сайт выставил переменную до загрузки;
//   3. postMessage от родительской страницы — язык переключили на сайте
//      уже после загрузки, перезагружать конструктор не нужно;
//   4. язык браузера — самый первый заход, сайта вокруг ещё нет;
//   5. русский.
const STORAGE_KEY = "lang";

function fromUrl(): Lang | null {
  const value = new URLSearchParams(window.location.search).get("lang");
  return value && LANGS.includes(value as Lang) ? (value as Lang) : null;
}

function fromHost(): Lang | null {
  const value = (window as { MEBEL_LANG?: string }).MEBEL_LANG;
  return value && LANGS.includes(value as Lang) ? (value as Lang) : null;
}

function fromBrowser(): Lang {
  // "zh-CN" -> "zh". Китаец с китайским браузером обязан увидеть
  // китайский с первого экрана, ничего не нажимая
  const nav = navigator.language?.slice(0, 2).toLowerCase();
  return LANGS.find((l) => l === nav) ?? "ru";
}

function detect(): Lang {
  const dictated = fromUrl() ?? fromHost();
  if (dictated) return dictated;
  const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
  if (saved && LANGS.includes(saved)) return saved;
  return fromBrowser();
}

let current: Lang = detect();
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;

export function setLang(lang: Lang): void {
  if (!LANGS.includes(lang) || lang === current) return;
  current = lang;
  localStorage.setItem(STORAGE_KEY, lang);
  document.documentElement.lang = lang;
  listeners.forEach((fn) => fn());
}

/**
 * Приём языка от сайта, внутри которого стоит конструктор.
 * Сайт шлёт: iframe.contentWindow.postMessage({type:"mebel:lang", lang:"uz"})
 *
 * Проверяем тип сообщения, а не источник: конструктор может стоять и на
 * своём домене, и в iframe маркетплейса — жёсткая привязка к origin
 * сломала бы один из этих случаев.
 */
export function listenHostLang(): () => void {
  const onMessage = (e: MessageEvent) => {
    const data = e.data as { type?: string; lang?: string } | null;
    if (data?.type === "mebel:lang" && data.lang) {
      setLang(data.lang as Lang);
    }
  };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

// Язык страницы выставляем сразу: от него зависят переносы и шрифты
document.documentElement.lang = current;

export function onLangChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Строки, для которых не нашлось перевода. Наполняется в рантайме и
// читается тестом/консолью: «покажи, что осталось по-русски»
export const missing = new Set<string>();

/**
 * Перевод строки интерфейса.
 * Русский отдаётся как есть — он и есть ключ, портить нечего.
 */
export function t(ru: string): string {
  if (current === "ru" || !ru) return ru;
  const entry = DICT[ru];
  const value = entry?.[current];
  if (!value) {
    missing.add(ru);
    return ru;
  }
  return value;
}

/** Перевод с подстановкой: t2("Секция {n}", { n: 3 }) */
export function t2(ru: string, params: Record<string, string | number>): string {
  return Object.entries(params).reduce(
    (acc, [key, value]) => acc.replaceAll(`{${key}}`, String(value)),
    t(ru),
  );
}
