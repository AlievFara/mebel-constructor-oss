// Дашборд каталога: материалы (с фото декоров от поставщика),
// прайс фурнитуры.
//
// ПОЧЕМУ отдельный экран, а не настройки внутри конструктора:
// каталог правит администратор раз в месяц, клиент его не видит.
// Смешивать эти два интерфейса — путать две разные роли.
//
// Все правки уходят в data/catalog.json на сервере и подхватываются
// расчётом сразу: поменял цену листа — следующая смета уже новая.
import { useEffect, useRef, useState } from "react";

import {
  deleteAccessory,
  deleteFitting,
  deleteMaterial,
  dropTexture,
  fetchAdminCatalog,
  resetSection,
  saveAccessory,
  saveFitting,
  saveMaterial,
  deleteMaster,
  saveMaster,
  saveSettings,
  syncSection,
  uploadTexture,
} from "../api";
import type {
  CatalogAccessory,
  CatalogFitting,
  CatalogMaterial,
  MasterProfile,
  SettingSpec,
} from "../types";

// Пустой бланк нового декора: заполняется в форме
const BLANK: CatalogMaterial = {
  id: "",
  name: "",
  type: "ldsp",
  thickness: 16,
  sheet_length: 2800,
  sheet_width: 2070,
  price_per_sheet: 450_000,
  color_hex: "#c9a165",
  texture_url: null,
};

const TYPE_LABEL: Record<string, string> = {
  ldsp: "ЛДСП (корпус, фасады)",
  mdf: "МДФ (рамочные и фрезерованные фасады)",
  hdf: "ХДФ (задняя стенка)",
  stone: "Камень (столешницы)",
};

// Файл -> base64. Отправляем строкой, чтобы серверу не понадобился
// multipart и отдельное файловое хранилище.
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
    reader.readAsDataURL(file);
  });
}

function MaterialCard({ item, onChange, onRemove, onError }: {
  item: CatalogMaterial;
  onChange: (m: CatalogMaterial) => void;
  onRemove: (id: string) => void;
  onError: (e: string) => void;
}) {
  const [draft, setDraft] = useState(item);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(item), [item]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(item);

  const wrap = async (fn: () => Promise<CatalogMaterial>) => {
    setBusy(true);
    try {
      onChange(await fn());
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    // Крупные фото листа тормозят 3D и раздувают трафик: 2000px
    // хватает с запасом даже на весь фасад
    if (file.size > 6 * 1024 * 1024) {
      onError(`«${file.name}» тяжелее 6МБ — сожми фото до 2000px`);
      return;
    }
    const data = await readAsDataUrl(file);
    await wrap(() => uploadTexture(item.id, data, file.name));
  };

  return (
    <div className="admin-card">
      <div className="admin-preview"
        style={{
          background: draft.texture_url
            ? `center/cover url(${draft.texture_url})`
            : draft.color_hex,
        }}
        title={draft.texture_url ? "Фото декора" : "Базовый цвет (фото нет)"} />
      <div className="admin-fields">
        <label className="field">
          <span>Название (как у поставщика)</span>
          <input value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <div className="admin-row">
          <label className="field">
            <span>Тип</span>
            <select value={draft.type}
              onChange={(e) => setDraft({
                ...draft, type: e.target.value as CatalogMaterial["type"],
              })}>
              {Object.entries(TYPE_LABEL).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Толщина, мм</span>
            <input type="number" value={draft.thickness}
              onChange={(e) => setDraft({
                ...draft, thickness: Number(e.target.value),
              })} />
          </label>
        </div>
        <div className="admin-row">
          <label className="field">
            <span>Лист: длина, мм</span>
            <input type="number" value={draft.sheet_length}
              onChange={(e) => setDraft({
                ...draft, sheet_length: Number(e.target.value),
              })} />
          </label>
          <label className="field">
            <span>Лист: ширина, мм</span>
            <input type="number" value={draft.sheet_width}
              onChange={(e) => setDraft({
                ...draft, sheet_width: Number(e.target.value),
              })} />
          </label>
        </div>
        <div className="admin-row">
          <label className="field">
            <span>Цена листа, сум</span>
            <input type="number" value={draft.price_per_sheet}
              onChange={(e) => setDraft({
                ...draft, price_per_sheet: Number(e.target.value),
              })} />
          </label>
          <label className="field">
            <span>Базовый цвет</span>
            <input type="color" value={draft.color_hex}
              onChange={(e) => setDraft({
                ...draft, color_hex: e.target.value,
              })} />
          </label>
        </div>
        <div className="admin-actions">
          <input ref={fileRef} type="file" hidden
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => pickFile(e.target.files?.[0])} />
          <button type="button" disabled={busy}
            onClick={() => fileRef.current?.click()}>
            {draft.texture_url ? "Заменить фото" : "Загрузить фото"}
          </button>
          {draft.texture_url && (
            <button type="button" disabled={busy}
              onClick={() => wrap(() => dropTexture(item.id))}>
              Убрать фото
            </button>
          )}
          <button type="button" className="primary" disabled={!dirty || busy}
            onClick={() => wrap(() => saveMaterial(draft))}>
            Сохранить
          </button>
          <button type="button" className="danger" disabled={busy}
            onClick={() => {
              // Декор исчезнет из выбора у клиентов — спрашиваем
              if (confirm(`Удалить «${item.name}» из каталога?`)) {
                onRemove(item.id);
              }
            }}>
            Удалить
          </button>
        </div>
        <div className="admin-id">id: {item.id}</div>
      </div>
    </div>
  );
}

export default function AdminPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] =
    useState<"materials" | "fittings" | "accessories" | "settings"
      | "rates">("materials");
  const [materials, setMaterials] = useState<CatalogMaterial[]>([]);
  const [fittings, setFittings] = useState<CatalogFitting[]>([]);
  const [accessories, setAccessories] = useState<CatalogAccessory[]>([]);
  const [settings, setSettings] = useState<Record<string, number>>({});
  const [specs, setSpecs] = useState<SettingSpec[]>([]);
  const [profiles, setProfiles] = useState<MasterProfile[]>([]);
  const [rateSpecs, setRateSpecs] = useState<string[][]>([]);
  const [openMaster, setOpenMaster] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<CatalogMaterial | null>(null);
  const [query, setQuery] = useState("");

  const load = async () => {
    try {
      const c = await fetchAdminCatalog();
      setMaterials(c.materials);
      setFittings(c.fittings);
      setAccessories(c.accessories ?? []);
      setSettings(c.settings ?? {});
      setSpecs(c.setting_specs ?? []);
      setProfiles(c.profiles ?? []);
      setRateSpecs(c.rate_specs ?? []);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => { void load(); }, []);

  const replace = (m: CatalogMaterial) =>
    setMaterials((all) => all.map((x) => (x.id === m.id ? m : x)));

  const remove = async (id: string) => {
    try {
      await deleteMaterial(id);
      setMaterials((all) => all.filter((x) => x.id !== id));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const createMaterial = async () => {
    if (!adding) return;
    // id — латиницей: он попадает в имя файла фото и в ссылки
    const id = adding.id.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
    if (!id || !adding.name.trim()) {
      setError("Заполни id и название декора");
      return;
    }
    if (materials.some((m) => m.id === id)) {
      setError(`Декор с id «${id}» уже есть`);
      return;
    }
    try {
      const saved = await saveMaterial({ ...adding, id });
      setMaterials((all) => [...all, saved]);
      setAdding(null);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const shown = materials.filter((m) =>
    (typeFilter === "all" || m.type === typeFilter)
    && (m.name + m.id).toLowerCase().includes(query.trim().toLowerCase()));

  // «Добрать заводские» — после обновления конструктора приезжают
  // новые декоры, а цены администратора остаются на месте
  const sync = async (section: string) => {
    try {
      const r = await syncSection(section);
      setSaved(r.added ? `Добавлено позиций: ${r.added}`
        : "Всё уже на месте");
      void load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="admin">
      <header className="admin-head">
        <h2>Каталог поставщика</h2>
        <div className="admin-tabs">
          <button className={tab === "materials" ? "active" : ""}
            onClick={() => setTab("materials")}>
            Материалы ({materials.length})
          </button>
          <button className={tab === "fittings" ? "active" : ""}
            onClick={() => setTab("fittings")}>
            Фурнитура ({fittings.length})
          </button>
          <button className={tab === "accessories" ? "active" : ""}
            onClick={() => setTab("accessories")}>
            Наполнение ({accessories.length})
          </button>
          <button className={tab === "settings" ? "active" : ""}
            onClick={() => setTab("settings")}>
            Производство
          </button>
          <button className={tab === "rates" ? "active" : ""}
            onClick={() => setTab("rates")}>
            Мастера ({profiles.length})
          </button>
        </div>
        <button className="close-btn" onClick={onClose} title="Закрыть">×</button>
      </header>

      {error && <div className="error">{error}</div>}
      {saved && <div className="admin-saved">{saved}</div>}

      {tab === "materials" && (
        <>
          <div className="admin-toolbar">
            <input placeholder="Поиск по названию или артикулу"
              value={query} onChange={(e) => setQuery(e.target.value)} />
            <select value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">Все типы</option>
              {Object.entries(TYPE_LABEL).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            <button className="primary"
              onClick={() => setAdding({ ...BLANK })}>
              + Добавить декор
            </button>
            <button onClick={() => sync("materials")}
              title="Добрать заводские декоры после обновления">
              Добрать заводские
            </button>
            <button onClick={async () => {
              // Страховка: вернуть заводской каталог, если правки
              // ушли не туда. Фото декоров при этом останутся на диске.
              if (!confirm("Вернуть заводской список материалов?")) return;
              await resetSection("materials");
              void load();
            }}>Сбросить к заводскому</button>
          </div>
          <div className="admin-hint">
            Фото листа становится текстурой в 3D. Без фото деталь
            красится базовым цветом — так работает и сейчас.
          </div>

          {adding && (
            <div className="admin-card admin-new">
              <div className="admin-preview"
                style={{ background: adding.color_hex }} />
              <div className="admin-fields">
                <div className="admin-row">
                  <label className="field">
                    <span>id (латиницей, без пробелов)</span>
                    <input value={adding.id} placeholder="ldsp_egger_h3398"
                      onChange={(e) => setAdding({
                        ...adding, id: e.target.value,
                      })} />
                  </label>
                  <label className="field">
                    <span>Название</span>
                    <input value={adding.name}
                      placeholder="ЛДСП 16мм Дуб Кендал коньяк H3398 (EGGER)"
                      onChange={(e) => setAdding({
                        ...adding, name: e.target.value,
                      })} />
                  </label>
                </div>
                <div className="admin-row">
                  <label className="field">
                    <span>Тип</span>
                    <select value={adding.type}
                      onChange={(e) => setAdding({
                        ...adding,
                        type: e.target.value as CatalogMaterial["type"],
                      })}>
                      {Object.entries(TYPE_LABEL).map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Цена листа, сум</span>
                    <input type="number" value={adding.price_per_sheet}
                      onChange={(e) => setAdding({
                        ...adding, price_per_sheet: Number(e.target.value),
                      })} />
                  </label>
                  <label className="field">
                    <span>Базовый цвет</span>
                    <input type="color" value={adding.color_hex}
                      onChange={(e) => setAdding({
                        ...adding, color_hex: e.target.value,
                      })} />
                  </label>
                </div>
                <div className="admin-actions">
                  <button className="primary" onClick={createMaterial}>
                    Создать
                  </button>
                  <button onClick={() => setAdding(null)}>Отмена</button>
                  <span className="admin-id">
                    Фото загрузишь сразу после создания
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="admin-list">
            {shown.map((m) => (
              <MaterialCard key={m.id} item={m} onChange={replace}
                onRemove={remove} onError={setError} />
            ))}
          </div>
        </>
      )}

      {/* --- НАПОЛНЕНИЕ: сушилки, карго, брючницы, подсветка --- */}
      {tab === "accessories" && (
        <>
          <div className="admin-toolbar">
            <button onClick={() => sync("accessories")}>
              Добрать заводские
            </button>
            <button onClick={async () => {
              if (!confirm("Вернуть заводское наполнение?")) return;
              await resetSection("accessories");
              void load();
            }}>Сбросить к заводскому</button>
          </div>
          <div className="admin-hint">
            Ограничения по ширине секции — защита от ошибки: конструктор
            не даст поставить сушилку 900мм в секцию 300мм.
            «Высота от пола» — эргономика по умолчанию, клиент может
            подвинуть.
          </div>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Позиция</th><th>Цена, сум</th>
                <th>Ширина секции, мм</th><th>Высота</th><th />
              </tr>
            </thead>
            <tbody>
              {accessories.map((a) => (
                <tr key={a.id}>
                  <td>
                    <input value={a.name}
                      onChange={(e) => setAccessories((all) => all.map((x) =>
                        x.id === a.id ? { ...x, name: e.target.value } : x))} />
                    <div className="admin-id">{a.icon} {a.id}</div>
                  </td>
                  <td className="narrow">
                    <input type="number" value={a.price}
                      onChange={(e) => setAccessories((all) => all.map((x) =>
                        x.id === a.id
                          ? { ...x, price: Number(e.target.value) } : x))} />
                  </td>
                  <td className="narrow2">
                    <div className="admin-row">
                      <input type="number" value={a.min_width}
                        onChange={(e) => setAccessories((all) => all.map((x) =>
                          x.id === a.id
                            ? { ...x, min_width: Number(e.target.value) }
                            : x))} />
                      <input type="number" value={a.max_width}
                        onChange={(e) => setAccessories((all) => all.map((x) =>
                          x.id === a.id
                            ? { ...x, max_width: Number(e.target.value) }
                            : x))} />
                    </div>
                  </td>
                  <td className="narrow">
                    <input type="number" value={a.mount_y}
                      onChange={(e) => setAccessories((all) => all.map((x) =>
                        x.id === a.id
                          ? { ...x, mount_y: Number(e.target.value) } : x))} />
                  </td>
                  <td className="narrow">
                    <button onClick={async () => {
                      try {
                        await saveAccessory(a);
                        setSaved(`«${a.name}» сохранено`);
                      } catch (e) { setError((e as Error).message); }
                    }}>Сохранить</button>
                    <button className="danger" onClick={async () => {
                      if (!confirm(`Удалить «${a.name}»?`)) return;
                      try {
                        await deleteAccessory(a.id);
                        setAccessories((all) =>
                          all.filter((x) => x.id !== a.id));
                      } catch (e) { setError((e as Error).message); }
                    }}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* --- ПРОИЗВОДСТВО: зазоры, стандарты, эргономика цеха --- */}
      {tab === "settings" && (
        <>
          <div className="admin-toolbar">
            <button className="primary" onClick={async () => {
              try {
                await saveSettings(settings);
                setSaved("Параметры сохранены — расчёт уже по новым");
              } catch (e) { setError((e as Error).message); }
            }}>Сохранить параметры</button>
            <button onClick={async () => {
              if (!confirm("Вернуть заводские параметры цеха?")) return;
              await resetSection("settings");
              void load();
            }}>Сбросить к заводским</button>
          </div>
          <div className="admin-hint">
            Это правила ВАШЕГО цеха: зазоры, свесы, предельные размеры.
            Поменяли — следующий расчёт и вся деталировка идут по новым
            числам, перезапуск не нужен. Меняйте по одному параметру и
            проверяйте изделие: они влияют на КАЖДУЮ деталь.
          </div>
          {[...new Set(specs.map((sp) => sp.group))].map((group) => (
            <div key={group} className="admin-settings-group">
              <h3>{group}</h3>
              {specs.filter((sp) => sp.group === group).map((sp) => (
                <label key={sp.key} className="admin-setting">
                  <span className="admin-setting-title">
                    {sp.title}
                    <em>{sp.hint}</em>
                  </span>
                  <span className="admin-setting-input">
                    <input type="number" value={settings[sp.key] ?? 0}
                      min={sp.minimum} max={sp.maximum}
                      onChange={(e) => setSettings((v) => ({
                        ...v, [sp.key]: Number(e.target.value),
                      }))} />
                    <b>{sp.unit}</b>
                  </span>
                </label>
              ))}
            </div>
          ))}
        </>
      )}

      {/* --- МАСТЕРА ПЛОЩАДКИ: у каждого свои цены --- */}
      {tab === "rates" && (
        <>
          <div className="admin-toolbar">
            <button className="primary" onClick={async () => {
              const id = prompt("id мастера латиницей, например master_ali");
              if (!id) return;
              const clean = id.trim().toLowerCase()
                .replace(/[^a-z0-9_]/g, "_");
              try {
                const created = await saveMaster({
                  id: clean, master_name: "Новый мастер", active: true,
                  city: "", rates: Object.fromEntries(
                    rateSpecs.map(([k]) => [k, 0])),
                });
                setProfiles((all) => [...all, created]);
                setOpenMaster(clean);
              } catch (e) { setError((e as Error).message); }
            }}>+ Добавить мастера</button>
            <button onClick={async () => {
              if (!confirm("Убрать всех мастеров и вернуть профиль площадки?"))
                return;
              await resetSection("profiles");
              void load();
            }}>Сбросить к заводским</button>
          </div>
          <div className="admin-hint">
            У каждого мастера СВОИ расценки и наценка — клиент видит
            вилку «от и до» и выбирает исполнителя. Себестоимость
            клиенту не показывается: он видит только цену.
            Профиль «default» — ориентир площадки, его нельзя удалить.
          </div>
          {profiles.map((m) => (
            <div key={m.id} className="admin-card admin-master">
              <div className="admin-fields">
                <div className="admin-row">
                  <label className="field">
                    <span>Мастер / мастерская</span>
                    <input value={m.master_name}
                      onChange={(e) => setProfiles((all) => all.map((x) =>
                        x.id === m.id
                          ? { ...x, master_name: e.target.value } : x))} />
                  </label>
                  <label className="field">
                    <span>Город</span>
                    <input value={m.city}
                      onChange={(e) => setProfiles((all) => all.map((x) =>
                        x.id === m.id ? { ...x, city: e.target.value } : x))} />
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={m.active}
                      onChange={(e) => setProfiles((all) => all.map((x) =>
                        x.id === m.id
                          ? { ...x, active: e.target.checked } : x))} />
                    Принимает заказы
                  </label>
                </div>
                <div className="admin-actions">
                  <button onClick={() => setOpenMaster(
                    openMaster === m.id ? null : m.id)}>
                    {openMaster === m.id ? "Свернуть расценки"
                      : "Расценки и наценка"}
                  </button>
                  <button className="primary" onClick={async () => {
                    try {
                      await saveMaster(m);
                      setSaved(`Профиль «${m.master_name}» сохранён`);
                    } catch (e) { setError((e as Error).message); }
                  }}>Сохранить</button>
                  {m.id !== "default" && (
                    <button className="danger" onClick={async () => {
                      if (!confirm(`Убрать мастера «${m.master_name}»?`))
                        return;
                      try {
                        await deleteMaster(m.id);
                        setProfiles((all) => all.filter((x) => x.id !== m.id));
                      } catch (e) { setError((e as Error).message); }
                    }}>Удалить</button>
                  )}
                  <span className="admin-id">id: {m.id}</span>
                </div>
                {openMaster === m.id && (
                  <div className="admin-settings-group">
                    {rateSpecs.map(([key, title, hint, unit]) => (
                      <label key={key} className="admin-setting">
                        <span className="admin-setting-title">
                          {title}
                          <em>{hint}</em>
                        </span>
                        <span className="admin-setting-input">
                          <input type="number" value={m.rates[key] ?? 0}
                            onChange={(e) => setProfiles((all) =>
                              all.map((x) => x.id === m.id
                                ? { ...x, rates: {
                                    ...x.rates,
                                    [key]: Number(e.target.value),
                                  } } : x))} />
                          <b>{unit}</b>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </>
      )}

      {tab === "fittings" && (
        <>
          <div className="admin-toolbar">
            <button onClick={() => sync("fittings")}>Добрать заводские</button>
            <button onClick={async () => {
              if (!confirm("Вернуть заводской прайс фурнитуры?")) return;
              await resetSection("fittings");
              void load();
            }}>Сбросить к заводскому</button>
          </div>
          <div className="admin-hint">
            Цены идут прямо в смету. Позиции, которые использует ядро
            (петли, конфирматы, направляющие), удалять не стоит —
            расчёт возьмёт заводскую цену.
          </div>
          <table className="admin-table">
            <thead>
              <tr><th>Позиция</th><th>Ед.</th><th>Цена, сум</th><th /></tr>
            </thead>
            <tbody>
              {fittings.map((f) => (
                <tr key={f.id}>
                  <td>
                    <input value={f.name}
                      onChange={(e) => setFittings((all) => all.map((x) =>
                        x.id === f.id ? { ...x, name: e.target.value } : x))} />
                  </td>
                  <td className="narrow">
                    <input value={f.unit}
                      onChange={(e) => setFittings((all) => all.map((x) =>
                        x.id === f.id ? { ...x, unit: e.target.value } : x))} />
                  </td>
                  <td className="narrow">
                    <input type="number" value={f.price_per_unit}
                      onChange={(e) => setFittings((all) => all.map((x) =>
                        x.id === f.id
                          ? { ...x, price_per_unit: Number(e.target.value) }
                          : x))} />
                  </td>
                  <td className="narrow">
                    <button onClick={async () => {
                      try {
                        await saveFitting(f);
                      } catch (e) { setError((e as Error).message); }
                    }}>Сохранить</button>
                    <button className="danger" onClick={async () => {
                      if (!confirm(`Удалить «${f.name}»?`)) return;
                      try {
                        await deleteFitting(f.id);
                        setFittings((all) => all.filter((x) => x.id !== f.id));
                      } catch (e) { setError((e as Error).message); }
                    }}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
