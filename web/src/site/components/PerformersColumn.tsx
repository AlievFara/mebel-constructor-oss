// Витрина исполнителей: ДВА СЛАЙДЕРА — производители и мастера.
//
// ПОЧЕМУ СЛАЙДЫ, А НЕ СПИСОК (правка автор проекта, этап 5). Строчка с
// именем и звёздами ничего не продаёт: клиент выбирает мебель глазами.
// В слайде помещается то, ради чего к мастеру и приходят, — его РАБОТЫ:
// галерея фото, лицо, город, специализация, число заказов.
//
// ПОЧЕМУ РОВНО СЕМЬ. Витрина — награда, а не каталог. Семь мест на
// каждую роль, и попадают в них только семь лучших по рейтингу.
// Восьмой видит, что до витрины ему не хватило балла, — и это честный
// способ заставить работать лучше. Список «все подряд» такого не даёт:
// там место достаётся просто за регистрацию. Полный перечень никуда не
// делся — он по ссылке «Все мастера».
//
// ПОЧЕМУ ПРОИЗВОДИТЕЛИ СВЕРХУ. Клиент читает сверху вниз, и первым он
// видит тех, кто берёт крупные заказы: кухню целиком, гардеробную под
// потолок. Частный мастер сильнее в мелком и срочном — он идёт вторым,
// но на том же экране, без прокрутки.
//
// ВИТРИНА КРУТИТСЯ САМА (правка автор проекта). Это рекламный щит: клиент
// не обязан ничего нажимать, чтобы увидеть всех семерых. Но карточка,
// уехавшая из-под руки, — потерянный заказ, поэтому:
//   · наведи мышь (или коснись) — прокрутка ЗАМИРАЕТ, пока не уйдёшь;
//   · пролистал руками — отсчёт начинается заново, а не дёргает через
//     полсекунды;
//   · вкладка спрятана — прокрутка стоит: крутить невидимое незачем;
//   · система просит «меньше движения» (укачивает, слабое железо) —
//     не крутим вовсе, это уважение, а не мелочь.
// Два блока смещены по времени: одновременная смена обеих карточек
// читается как рябь.

import { useCallback, useEffect, useMemo, useState } from "react";

import { useT } from "../../i18n/useT";
import { TOP_LIMIT, type Performer } from "../data";

interface Props {
  factories: Performer[];
  masters: Performer[];
  onWrite?: (p: Performer) => void;
}

// Карточка мастера держится столько, чтобы успеть прочитать имя,
// рейтинг и специализацию, но не столько, чтобы клиент заскучал
const SLIDE_MS = 6500;
// Фото внутри карточки меняются чаще: за время показа мастера клиент
// должен увидеть несколько его работ, а не одну
const SHOT_MS = 3200;
// Сколько работ видно в полосе одновременно
const VISIBLE = 3;

// Система просит «меньше движения» — крутить нельзя. Кого-то от
// автопрокрутки укачивает, у кого-то слабое железо
const SLOW_MOTION =
  typeof window !== "undefined"
  && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

// Звёзды рейтинга: заполненные + пустые до пяти
function stars(rating: number): string {
  const full = Math.round(Math.min(5, Math.max(0, rating)));
  return "★".repeat(full) + "☆".repeat(5 - full);
}

/**
 * Полоса работ: три снимка в ряд, как на настоящей витрине.
 *
 * ПОЧЕМУ ПОЛОСА, А НЕ ОДНО БОЛЬШОЕ ФОТО. Одна картинка не показывает
 * широту: клиент не понимает, делает мастер только кухни или ещё и
 * гардеробные. Три кадра рядом читаются за секунду и сразу отвечают
 * на этот вопрос. Раз в несколько секунд окно съезжает — за время
 * показа карточки клиент видит всё портфолио.
 */
function Strip({ photos, name, paused, onOpen }: {
  photos: string[];
  name: string;
  paused: boolean;
  onOpen: (i: number) => void;
}) {
  const { t } = useT();
  const [from, setFrom] = useState(0);

  // Сменился мастер — полоса начинается с его первой работы
  useEffect(() => { setFrom(0); }, [name]);

  useEffect(() => {
    if (paused || photos.length <= VISIBLE || SLOW_MOTION) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setFrom((k) => (k + 1) % photos.length);
    }, SHOT_MS);
    return () => window.clearInterval(id);
  }, [paused, photos.length, name]);

  if (photos.length === 0) {
    // Пустая витрина — приглашение, а не дырка. Чужое фото из интернета
    // было бы обманом: клиент закажет то, чего мастер не делал
    return (
      <div className="pf-strip pf-strip-empty">
        <span className="pf-camera" aria-hidden="true">◳</span>
        <span>{t("Работы появятся здесь")}</span>
      </div>
    );
  }

  // Окно из трёх кадров по кругу: конец ленты продолжается началом,
  // и в полосе никогда не бывает пустых мест
  const shown = Array.from(
    { length: Math.min(VISIBLE, photos.length) },
    (_, k) => (from + k) % photos.length,
  );

  return (
    <div className="pf-strip">
      {shown.map((idx) => (
        <button key={idx} type="button" className="pf-shot"
          style={{ backgroundImage: `url("${photos[idx]}")` }}
          onClick={() => onOpen(idx)}
          title={t("Посмотреть работу")}
          aria-label={`${t("Работа")} ${idx + 1}`} />
      ))}
    </div>
  );
}

/** Работа во весь экран: клиент хочет разглядеть фасады и стыки. */
function Lightbox({ photos, index, name, onClose }: {
  photos: string[]; index: number; name: string; onClose: () => void;
}) {
  const { t } = useT();
  const [i, setI] = useState(index);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((k) => (k + 1) % photos.length);
      if (e.key === "ArrowLeft") {
        setI((k) => (k - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photos.length, onClose]);

  return (
    <div className="lightbox" onClick={onClose}>
      <figure className="lightbox-frame" onClick={(e) => e.stopPropagation()}>
        <img src={photos[i]} alt={name} />
        <figcaption>
          <button type="button" className="pf-arrow"
            onClick={() => setI((k) => (k - 1 + photos.length) % photos.length)}
            disabled={photos.length < 2} aria-label={t("Назад")}>‹</button>
          <span>{name} · {i + 1}/{photos.length}</span>
          <button type="button" className="pf-arrow"
            onClick={() => setI((k) => (k + 1) % photos.length)}
            disabled={photos.length < 2} aria-label={t("Вперёд")}>›</button>
        </figcaption>
      </figure>
      <button type="button" className="lightbox-close" onClick={onClose}
        aria-label={t("Закрыть")}>✕</button>
    </div>
  );
}

/** Один слайд: визитка исполнителя и полоса его работ. */
function Slide({ p, onWrite, paused }: {
  p: Performer; onWrite?: (p: Performer) => void; paused: boolean;
}) {
  const { t } = useT();
  const photos = p.photos ?? [];
  const [zoom, setZoom] = useState<number | null>(null);

  return (
    <article className="pf-slide">
      {/* Верхняя строка: КТО слева, ЧТО СДЕЛАЛ справа. Именно в таком
          порядке читает клиент: сначала лицо и рейтинг, потом работы */}
      <div className="pf-top">
        <div className="pf-card">
          {p.photo
            ? <img className="pf-avatar" src={p.photo} alt="" />
            : <div className="pf-avatar" aria-hidden="true">
                {p.name.slice(0, 1)}
              </div>}
          <div className="pf-titles">
            <div className="pf-name">
              <span className="pf-nametext">{p.name}</span>
              {p.top && <span className="perf-top">{t("Топ-мастер")}</span>}
            </div>
            <div className="pf-meta">
              <span className="perf-stars" title={String(p.rating)}>
                {stars(p.rating)}
              </span>
              <b>{p.rating.toFixed(1)}</b>
              <span className="pf-city">{p.city}</span>
            </div>
          </div>
        </div>

        <Strip photos={photos} name={p.name} paused={paused}
          onOpen={setZoom} />
      </div>

      {p.specialization && <div className="pf-spec">{p.specialization}</div>}
      {p.about && <p className="pf-about">{p.about}</p>}

      <div className="pf-foot">
        <span className="pf-orders">
          <b>{p.orders}</b> {t("заказов")}
        </span>
        {onWrite && (
          <button type="button" className="primary-btn pf-write"
            onClick={() => onWrite(p)}>{t("Написать")}</button>
        )}
      </div>

      {zoom !== null && photos.length > 0 && (
        <Lightbox photos={photos} index={zoom} name={p.name}
          onClose={() => setZoom(null)} />
      )}
    </article>
  );
}

/** Слайдер одной роли: семь лучших, листается стрелками и точками. */
function TopSlider({ title, list, more, link, onWrite, delay = 0 }: {
  title: string;
  list: Performer[];
  more: string;
  link: string;              // куда ведёт «Все мастера»
  onWrite?: (p: Performer) => void;
  // Смещение старта: производители и мастера не должны перещёлкиваться
  // в один и тот же миг — две карточки, сменившиеся разом, читаются
  // как рябь, а не как витрина
  delay?: number;
}) {
  const { t } = useT();
  const [i, setI] = useState(0);
  // Мышь на блоке (или пальцем коснулись) — прокрутка замирает
  const [held, setHeld] = useState(false);
  // Счётчик перезапускается после ручного листания: дёрнуть карточку
  // через полсекунды после того, как её выбрали руками, — грубость
  const [tick, setTick] = useState(0);

  // Ровно семь лучших по рейтингу. Отбор ЗДЕСЬ, а не только в данных:
  // когда придёт база, сервер тоже вернёт лучших, и лишняя карточка
  // из-за рассинхронизации на витрину не пролезет
  const top = useMemo(
    () => [...list].sort((a, b) => b.rating - a.rating).slice(0, TOP_LIMIT),
    [list],
  );

  // Список поредел (мастера сняли с публикации) — не показываем пустоту
  useEffect(() => {
    setI((cur) => (cur >= top.length ? 0 : cur));
  }, [top.length]);

  // По кругу: с последнего вперёд — снова на первого. Тупик в конце
  // ленты читается как поломка
  const step = useCallback((d: number) => {
    setI((cur) => (top.length === 0
      ? 0 : (cur + d + top.length) % top.length));
  }, [top.length]);

  // Ручное листание: то же движение плюс сброс отсчёта
  const stepByHand = useCallback((d: number) => {
    step(d);
    setTick((n) => n + 1);
  }, [step]);

  const pickByHand = useCallback((k: number) => {
    setI(k);
    setTick((n) => n + 1);
  }, []);

  // Сама прокрутка
  useEffect(() => {
    if (held || SLOW_MOTION || top.length < 2) return;
    let id = 0;
    const start = window.setTimeout(() => {
      id = window.setInterval(() => {
        // Вкладка спрятана — крутить некому
        if (document.hidden) return;
        setI((cur) => (cur + 1) % top.length);
      }, SLIDE_MS);
    }, delay);
    return () => {
      window.clearTimeout(start);
      if (id) window.clearInterval(id);
    };
  }, [held, top.length, delay, tick]);

  return (
    <section className="pf-block"
      // Прокрутка замирает, пока клиент рядом с карточкой: и мышью,
      // и пальцем, и клавиатурой (кто ходит табом — тоже человек)
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onTouchStart={() => setHeld(true)}
      onTouchEnd={() => setHeld(false)}
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={() => setHeld(false)}>
      <header className="pf-block-head">
        <h2 className="col-title">{title}</h2>
        <div className="pf-nav">
          <button type="button" className="pf-arrow"
            onClick={() => stepByHand(-1)}
            disabled={top.length < 2} aria-label={t("Назад")}>‹</button>
          <span className="perf-count">
            {top.length === 0 ? 0 : i + 1}/{top.length}
          </span>
          <button type="button" className="pf-arrow"
            onClick={() => stepByHand(1)}
            disabled={top.length < 2} aria-label={t("Вперёд")}>›</button>
        </div>
      </header>

      <div className="pf-viewport">
        {top.length === 0
          ? <div className="col-empty">{t("Пока никого нет")}</div>
          : <Slide key={top[i].id} p={top[i]} onWrite={onWrite}
              paused={held || SLOW_MOTION} />}
      </div>

      <footer className="pf-block-foot">
        <div className="pf-dots">
          {top.map((p, k) => (
            <button key={p.id} type="button"
              className={`pf-dot${k === i ? " active" : ""}`}
              onClick={() => pickByHand(k)} aria-label={String(k + 1)} />
          ))}
        </div>
        <a className="col-more" href={link}>{more} →</a>
      </footer>
    </section>
  );
}

export default function PerformersColumn({
  factories, masters, onWrite,
}: Props) {
  const { t } = useT();

  return (
    <div className="performers glass-card">
      <TopSlider title={t("Производители с высоким рейтингом")}
        list={factories} more={t("Все производители")}
        link="#all-factories" onWrite={onWrite} />
      <div className="perf-divider" />
      <TopSlider title={t("Мастера с высоким рейтингом")}
        list={masters} more={t("Все мастера")}
        link="#all-masters" onWrite={onWrite}
        delay={SLIDE_MS / 2} />
    </div>
  );
}
