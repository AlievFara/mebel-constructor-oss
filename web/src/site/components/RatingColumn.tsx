// Колонка «с высоким рейтингом»: мастера или производители.
//
// ДВЕ РАЗНЫЕ РОЛИ, а не одна с флажком (решение автор проекта). Частник из
// гаража и цех с бригадой — это разные обещания клиенту: у цеха сроки
// и объём, у частника цена и гибкость. Клиент выбирает осознанно,
// поэтому и колонки разные.
//
// Пока авторизации и базы нет — данные приходят демонстрационные.
// Как только появится API, меняется ТОЛЬКО источник: разметка и вид
// остаются.

import { useT } from "../../i18n/useT";
import type { Performer } from "../data";

interface Props {
  title: string;
  performers: Performer[];
  moreLabel: string;
}

// Звёзды рейтинга: заполненные + пустые до пяти
function stars(rating: number): string {
  const full = Math.round(Math.min(5, Math.max(0, rating)));
  return "★".repeat(full) + "☆".repeat(5 - full);
}

export default function RatingColumn({ title, performers, moreLabel }: Props) {
  const { t } = useT();

  return (
    <section className="rating-col">
      <h2 className="col-title">{title}</h2>

      {performers.length === 0 && (
        <div className="col-empty">{t("Пока никого нет")}</div>
      )}

      {performers.map((p) => (
        <article key={p.id} className="perf-card">
          <div className="perf-avatar" aria-hidden="true">
            {p.name.slice(0, 1)}
          </div>
          <div className="perf-body">
            <div className="perf-name">
              {p.name}
              {/* Бейдж «Топ-мастер» по концепции даётся за рейтинг выше
                  сотни — это заметная награда, её видно сразу */}
              {p.top && <span className="perf-top">{t("Топ-мастер")}</span>}
            </div>
            <div className="perf-meta">
              <span className="perf-stars" title={String(p.rating)}>
                {stars(p.rating)}
              </span>
              <span className="perf-city">{p.city}</span>
            </div>
            <div className="perf-orders">
              {p.orders} {t("заказов")}
            </div>
          </div>
        </article>
      ))}

      <a className="col-more" href="#all">{moreLabel} →</a>
    </section>
  );
}
