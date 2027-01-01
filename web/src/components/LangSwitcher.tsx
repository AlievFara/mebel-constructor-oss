// Переключатель языка — ДЛЯ ШАПКИ САЙТА, не для конструктора.
//
// В самом конструкторе он НЕ смонтирован намеренно: язык задаёт сайт
// (см. i18n/index.ts). Две кнопки языка на одной странице — прямой путь
// к тому, что шапка маркетплейса будет на узбекском, а мебель на
// русском. Компонент оставлен готовым: когда появится оболочка сайта,
// она поставит его у себя и вызовет `setLang` — конструктор подхватит.
//
// ПОЧЕМУ ЯЗЫК НАПИСАН НА САМОМ СЕБЕ («O‘zbekcha», а не «Узбекский»):
// человек ищет глазами родное слово. Список из русских названий
// бесполезен тому, кто по-русски не читает — а ради него всё и делалось.
//
// ФЛАГ ВМЕСТО КОДА (правка автор проекта, этап 5). Двухбуквенный код надо
// прочитать и разобрать, флаг узнаётся мгновенно. Флаг — это страна, а
// не язык, и это осознанный компромисс: точность даёт название языка,
// стоящее рядом.
//
// ⚠️ ФЛАГИ РИСОВАННЫЕ (components/Flag.tsx), а НЕ эмодзи. В Windows
// глифов флагов нет: эмодзи 🇷🇺 показывается как две буквы «RU» — ровно
// это автор проекта и увидел вместо картинки. На телефоне работало, поэтому
// ошибку легко пропустить.

import { useEffect, useRef, useState } from "react";

import Flag from "./Flag";
import { LANGS, LANG_NAMES, getLang, setLang } from "../i18n";
import { useT } from "../i18n/useT";

export default function LangSwitcher() {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Клик мимо списка закрывает его: на телефоне выпадашка иначе
  // перекрывает пол-экрана и её нечем убрать
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <div className="lang-switch" ref={box}>
      <button className="theme-btn" title={t("Язык")}
        onClick={() => setOpen((v) => !v)}>
        {/* Флаг вместо кода: узнаётся мгновенно и не требует чтения.
            Рисованный, а не эмодзи — в Windows эмодзи-флагов нет
            вообще, и вместо картинки показывались буквы «RU» */}
        <Flag code={lang} />
        <span className="lang-current">{LANG_NAMES[lang]}</span>
      </button>
      {open && (
        <div className="lang-drop panel">
          {LANGS.map((code) => (
            <button key={code}
              className={`lang-item${code === getLang() ? " current" : ""}`}
              onClick={() => { setLang(code); setOpen(false); }}>
              <Flag code={code} />
              <span>{LANG_NAMES[code]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
