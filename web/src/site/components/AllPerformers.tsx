// Каталог исполнителей: мастера и производители на ОДНОЙ странице.
//
// ПОЧЕМУ ОДНА СТРАНИЦА, А НЕ ДВЕ (решение автор проекта). Разводить «Всех
// мастеров» и «Всех производителей» по разным адресам значит заставить
// клиента ходить туда-сюда, чтобы сравнить цех с частником. А выбор он
// делает именно так: «кому отдать кухню — фабрике или Азизу». Два
// блока рядом отвечают на этот вопрос за один взгляд.
//
// ПОЧЕМУ БЛОКИ ВСТАЮТ РОВНО НА МЕСТО ВИТРИНЫ. Реклама внизу и чат
// справа остаются там же, где были на главной, — переход выглядит не
// как «загрузилась другая страница», а как «на месте конструктора
// появился каталог». Клиент не теряет ориентацию и не ждёт загрузки.

import { useMemo, useState } from "react";

import { useT } from "../../i18n/useT";
import type { Performer } from "../data";

interface Props {
  masters: Performer[];
  factories: Performer[];
  onWrite?: (p: Performer) => void;
}

function stars(rating: number): string {
  const full = Math.round(Math.min(5, Math.max(0, rating)));
  return "★".repeat(full) + "☆".repeat(5 - full);
}

/** Карточка в каталоге: обложка работ, лицо, рейтинг, кнопка. */
function Card({ p, onWrite }: {
  p: Performer; onWrite?: (p: Performer) => void;
}) {
  const { t } = useT();
  const cover = (p.photos ?? [])[0];

  return (
    <article className="cat-card glass-item">
      {cover
        ? <div className="cat-cover"
            style={{ backgroundImage: `url("${cover}")` }} />
        : <div className="cat-cover cat-cover-empty">
            <span aria-hidden="true">◳</span>
          </div>}

      <div className="cat-body">
        <div className="cat-head">
          {p.photo
            ? <img className="cat-avatar" src={p.photo} alt="" />
            : <div className="cat-avatar" aria-hidden="true">
                {p.name.slice(0, 1)}
              </div>}
          <div className="cat-titles">
            <div className="cat-name">
              <span className="pf-nametext">{p.name}</span>
              {p.top && <span className="perf-top">{t("Топ-мастер")}</span>}
            </div>
            <div className="cat-meta">
              <span className="perf-stars">{stars(p.rating)}</span>
              <b>{p.rating.toFixed(1)}</b>
              <span className="pf-city">{p.city}</span>
            </div>
          </div>
        </div>

        {p.specialization && (
          <div className="cat-spec">{p.specialization}</div>
        )}

        <div className="cat-foot">
          <span className="pf-orders">
            <b>{p.orders}</b> {t("заказов")}
          </span>
          {onWrite && (
            <button type="button" className="primary-btn cat-write"
              onClick={() => onWrite(p)}>{t("Написать")}</button>
          )}
        </div>
      </div>
    </article>
  );
}

/** Один блок каталога: заголовок, поиск по имени, сетка карточек. */
function Block({ title, list, onWrite, id }: {
  title: string;
  list: Performer[];
  onWrite?: (p: Performer) => void;
  id: string;
}) {
  const { t } = useT();
  const [q, setQ] = useState("");

  // Поиск по имени, городу и специализации: клиент ищет «кухни» или
  // «Самарканд» одинаково часто, и заставлять его выбирать поле —
  // лишний шаг
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rows = [...list].sort((a, b) => b.rating - a.rating);
    if (!needle) return rows;
    return rows.filter((p) =>
      `${p.name} ${p.city} ${p.specialization ?? ""}`
        .toLowerCase().includes(needle));
  }, [list, q]);

  return (
    <section className="cat-block glass-card" id={id}>
      <header className="cat-block-head">
        <h2 className="col-title">{title}</h2>
        <span className="perf-count">{shown.length}</span>
        <input className="cat-search" value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("Поиск: имя, город, специализация")} />
      </header>

      <div className="cat-list">
        {shown.length === 0 && (
          <div className="col-empty">{t("Никого не нашлось")}</div>
        )}
        {shown.map((p) => (
          <Card key={p.id} p={p} onWrite={onWrite} />
        ))}
      </div>
    </section>
  );
}

export default function AllPerformers({ masters, factories, onWrite }: Props) {
  const { t } = useT();

  return (
    <>
      <Block id="all-factories" title={t("Все производители")}
        list={factories} onWrite={onWrite} />
      <Block id="all-masters" title={t("Все мастера")}
        list={masters} onWrite={onWrite} />
    </>
  );
}
