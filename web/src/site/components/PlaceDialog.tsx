// Выбор места: область → город → район.
//
// От места зависит, какую рекламу человек видит и каких мастеров ему
// показывать в первую очередь. Поэтому выбор сделан явным и в три шага,
// а не одним длинным списком из сотни пунктов.
//
// Район необязателен: не в каждом городе их выделяют, и человек может
// хотеть «весь Ташкент», а не только Юнусабад.

import { useState } from "react";

import { useT } from "../../i18n/useT";
import { REGIONS, regionOf, type Place } from "../geo";

interface Props {
  place: Place;
  onApply: (place: Place) => void;
  onClose: () => void;
}

export default function PlaceDialog({ place, onApply, onClose }: Props) {
  const { t } = useT();
  const [region, setRegion] = useState(place.region);
  const [city, setCity] = useState(place.city);
  const [district, setDistrict] = useState<string | null>(place.district);

  const cities = regionOf(region)?.cities ?? [];
  const districts = cities.find((c) => c.id === city)?.districts ?? [];

  const pickRegion = (id: string) => {
    setRegion(id);
    // Город из другой области не подходит — берём первый в новой
    const first = regionOf(id)?.cities[0];
    setCity(first?.id ?? "");
    setDistrict(null);
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog glass-card" onClick={(e) => e.stopPropagation()}>
        <header className="dialog-head">
          <h2>{t("Где вы находитесь")}</h2>
          <button className="glass-btn" onClick={onClose}>✕</button>
        </header>

        <p className="dialog-note">
          {t("Показываем мастеров и предложения рядом с вами")}
        </p>

        <div className="dialog-cols">
          <div className="dialog-col">
            <span className="dialog-label">{t("Область")}</span>
            <div className="dialog-list">
              {REGIONS.map((r) => (
                <button key={r.id}
                  className={`dialog-item${r.id === region ? " active" : ""}`}
                  onClick={() => pickRegion(r.id)}>
                  {r.name}
                </button>
              ))}
            </div>
          </div>

          <div className="dialog-col">
            <span className="dialog-label">{t("Город")}</span>
            <div className="dialog-list">
              {cities.map((c) => (
                <button key={c.id}
                  className={`dialog-item${c.id === city ? " active" : ""}`}
                  onClick={() => { setCity(c.id); setDistrict(null); }}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="dialog-col">
            <span className="dialog-label">{t("Район")}</span>
            <div className="dialog-list">
              <button
                className={`dialog-item${district === null ? " active" : ""}`}
                onClick={() => setDistrict(null)}>
                {t("Весь город")}
              </button>
              {districts.map((d) => (
                <button key={d}
                  className={`dialog-item${d === district ? " active" : ""}`}
                  onClick={() => setDistrict(d)}>
                  {d}
                </button>
              ))}
              {districts.length === 0 && (
                <span className="dialog-empty">{t("Районы не выделены")}</span>
              )}
            </div>
          </div>
        </div>

        <footer className="dialog-foot">
          <button className="glass-btn" onClick={onClose}>{t("Отмена")}</button>
          <button className="primary-btn"
            onClick={() => onApply({ region, city, district })}>
            {t("Готово")}
          </button>
        </footer>
      </div>
    </div>
  );
}
