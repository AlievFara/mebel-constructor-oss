// Главная витрина: конструктор стоит ЗА прозрачной кнопкой.
//
// ЗАДУМКА автор проекта. На главной конструктор выглядит баннером: клиент
// видит настоящую мебель, а не картинку-заглушку. На наведение баннер
// отвечает мягко, по кнопке раскрывается на весь браузер.
//
// ПОЧЕМУ ЭТО ОДИН И ТОТ ЖЕ КОМПОНЕНТ, А НЕ ДВА.
// Конструктор монтируется ОДИН раз и живёт дальше. Раскрытие — это
// только смена классов и размеров контейнера. Поэтому:
//   - раскрытие мгновенное: сцена уже собрана, 3D не грузится заново;
//   - шаги клиента не теряются: он мог покрутить мебель в баннере,
//     нажать «открыть» и продолжить с того же места.
// Если бы витрина и полный режим были разными компонентами, React
// пересоздал бы сцену — и всё, что клиент успел сделать, обнулилось бы.
//
// ЧТО С НАГРУЗКОЙ. 3D на главной — это GPU. Поэтому в режиме баннера
// сцена не ловит мышь (`pointer-events: none`) и не перерисовывается
// без причины. Тяжёлая интерактивность включается только при раскрытии.

import { useCallback, useEffect, useState } from "react";

import Constructor from "../../App";
import { useT } from "../../i18n/useT";

export default function ConstructorBanner() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);

  const close = useCallback(() => setOpen(false), []);

  // РАСКРЫТИЕ МЕНЯЕТ РАЗМЕР ХОЛСТА СКАЧКОМ: рамка из строки сетки
  // становится окном во весь браузер. Движок 3D ловит это сам, но
  // делает это по наблюдателю за размером, а тот срабатывает не в тот
  // же кадр. Подгоняем: сообщаем о смене размера на следующем кадре,
  // когда новая раскладка уже посчитана. Иначе сцена рисуется в
  // старый буфер — мыльно, с неверными пропорциями кадра
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  // Escape закрывает — привычка любого полноэкранного режима.
  // Плюс убираем прокрутку страницы под раскрытым конструктором:
  // иначе колесо мыши крутит сайт вместо камеры
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close]);

  return (
    <div className={`cb${open ? " cb-open" : ""}${hover ? " cb-hover" : ""}`}>
      {/* Подложка: затемняет сайт под раскрытым конструктором */}
      {open && <div className="cb-backdrop" onClick={close} />}

      <div className="cb-frame"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}>
        {/* Сам конструктор. `view` меняется, компонент — нет */}
        <div className="cb-stage">
          <Constructor view={open ? "embedded" : "banner"} onExit={close} />
        </div>

        {/* Прозрачная кнопка поверх витрины. В раскрытом виде её нет —
            иначе она перекрывала бы мебель */}
        {!open && (
          <button className="cb-cta" onClick={() => setOpen(true)}>
            <span className="cb-cta-title">{t("Нарисуй себе мебель")}</span>
            <span className="cb-cta-sub">
              {t("Шкафы · Кухни · Гардеробные · Стеллажи")}
            </span>
            <span className="cb-cta-note">
              {t("Бесплатно, без регистрации — платите только за документацию")}
            </span>
            <span className="cb-cta-go">{t("Открыть конструктор")} →</span>
          </button>
        )}
      </div>
    </div>
  );
}
