// Рекламные места внизу главной — мини-каталог баннеров.
//
// ГЕОПРИВЯЗКА (требование автор проекта). Реклама показывается по месту:
// область — город — район. Салон из Нукуса не нужен человеку в
// Ташкенте: мебель не возят через полстраны. Рекламодатель сам выбирает
// охват — свой район дешевле, вся область дороже.
//
// ПЛОЩАДЬ. Слот сделан выше, чтобы уместился настоящий мини-баннер:
// картинка товара, название, цена, имя салона. Узкая полоска работала
// бы как «серый прямоугольник» и никто бы её не купил.
//
// Пока базы нет — слоты пустые, с приглашением разместиться. Показывать
// выдуманную рекламу нельзя: это обман и клиента, и рекламодателя.

import { useT } from "../../i18n/useT";
import { placeLabel, type Place } from "../geo";
import type { AdBanner } from "../data";

interface Props {
  place: Place;
  banners: AdBanner[];
  onChangePlace: () => void;
}

const SLOTS = 5;

export default function AdRow({ place, banners, onChangePlace }: Props) {
  const { t } = useT();

  return (
    <section className="ad-section" aria-label={t("Место для рекламы")}>
      <header className="ad-head">
        <h2 className="col-title">{t("Предложения рядом с вами")}</h2>
        {/* Место видно и меняется одним нажатием: человек должен
            понимать, ПОЧЕМУ ему показывают эти салоны */}
        <button className="place-btn glass-btn" onClick={onChangePlace}>
          <span aria-hidden="true">📍</span>
          <b>{placeLabel(place)}</b>
          <small>{t("изменить")}</small>
        </button>
      </header>

      <div className="ad-row">
        {Array.from({ length: SLOTS }, (_, i) => {
          const ad = banners[i];
          if (!ad) {
            return (
              <a key={i} className="ad-slot ad-empty glass-item" href="#ads"
                style={{ animationDelay: `${i * 70}ms` }}>
                <span className="ad-plus" aria-hidden="true">+</span>
                <span className="ad-label">{t("Место для рекламы")}</span>
                <span className="ad-geo">{placeLabel(place)}</span>
                <span className="ad-cta">{t("Разместить рекламу")} →</span>
              </a>
            );
          }
          return (
            <a key={ad.id} className="ad-slot glass-item" href={ad.url}
              style={{ animationDelay: `${i * 70}ms` }}>
              <span className="ad-image"
                style={{ backgroundImage: `url(${ad.image})` }} />
              <span className="ad-title">{ad.title}</span>
              <span className="ad-price">{ad.price}</span>
              <span className="ad-shop">{ad.shop}</span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
