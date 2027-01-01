// Хук перевода: компонент перерисовывается при смене языка.
//
// ПОЧЕМУ НЕ КОНТЕКСТ REACT. Строки нужны и вне компонентов (в
// пресетах, в подписях сцены), а оборачивать всё приложение
// провайдером ради одной переменной — лишний слой. Здесь простая
// подписка: `setLang` дёргает слушателей, хук перерисовывает.

import { useEffect, useState } from "react";

import { getLang, onLangChange, t, t2, type Lang } from "./index";

export function useT(): {
  t: (ru: string) => string;
  t2: (ru: string, params: Record<string, string | number>) => string;
  lang: Lang;
} {
  const [lang, setLangState] = useState<Lang>(getLang);
  useEffect(() => onLangChange(() => setLangState(getLang())), []);
  return { t, t2, lang };
}
