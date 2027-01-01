// Панель конструктора: вкладки комнат, выбор мебели и настройки,
// сгруппированные по стеклянным аккордеонам.
import { createContext, useContext, useState } from "react";
// Перевод берём функцией, а не хуком: подписи стоят в двух десятках
// мелких компонентов этого файла, вешать хук в каждый — лишний шум.
// Язык меняется в App, панель перерисовывается следом и берёт новый
// текст на месте вызова
import { t } from "../i18n";
import { APPLIANCE_PRESETS, ROOMS, SIZE_RANGES } from "../defaults";
import { activePreset, applyPreset, presetsFor } from "../sectionPresets";
import { WALL_CLEARANCE } from "../applianceRules";
import { SHELF_LAYOUTS } from "../shelfLayouts";
import {
  isCabinet,
  type Appearance,
  type CabinetParams,
  type Catalog,
  type FloorType,
  type HandleFinish,
  type HandleModel,
  type KitchenSetState,
  type LampType,
  type ProductParams,
  type ProductType,
  type RoomState,
  type RowId,
  type SectionRef,
  type WallSide,
} from "../types";

const T = 16; // толщина ЛДСП (для расчёта полезной ширины на фронте)
const MIN_SECTION = 200;

interface Props {
  params: ProductParams;
  onChange: (p: ProductParams) => void;
  mode: "single" | "set";
  kitchenSet: KitchenSetState;
  onKitchenSetChange: (s: KitchenSetState) => void;
  onTypeChange: (t: ProductType) => void;
  doorsVisible: boolean;
  setDoorsVisible: (v: boolean) => void;
  doorsTransparent: boolean;
  setDoorsTransparent: (v: boolean) => void;
  room: RoomState;
  onRoomChange: (r: RoomState) => void;
  onRotate: () => void;
  appearance: Appearance;
  onAppearanceChange: (a: Appearance) => void;
  catalog: Catalog | null;
  // Простой/профи режим и секция, выбранная кликом по 3D
  uiMode: "simple" | "pro";
  onUiModeChange: (m: "simple" | "pro") => void;
  selectedSection: SectionRef | null;
  onSelectSection: (ref: SectionRef | null) => void;
  // Угловая (Г-образная) корпусная мебель: шкаф в спальне
  corner: { on: boolean; width: number; side: "left" | "right" };
  onCornerChange: (c: {
    on: boolean; width: number; side: "left" | "right" }) => void;
}

function NumberField({
  label, value, min, max, step, onChange,
}: {
  label: string; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="field-row">
        <input
          type="range" min={min} max={max} step={step ?? 10} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <NumInput value={value} min={min} max={max} step={step ?? 10}
          onChange={onChange} />
      </div>
    </label>
  );
}

function Select<Value extends string>({ label, value, options, onChange }: {
  label: string;
  value: Value;
  options: [Value, string][];
  onChange: (v: Value) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as Value)}>
        {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </label>
  );
}

// Компактный ползунок с числовым полем (для карточек секций/техники):
// цифры нужны всем — с тачпада точный размер ползунком не поймать
function MiniField({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="mini-field">
      <span>{label}</span>
      <div className="field-row">
        <input type="range" min={min} max={max} step={step ?? 10} value={value}
          onChange={(e) => onChange(Number(e.target.value))} />
        <NumInput value={value} min={min} max={max} step={step ?? 10}
          onChange={onChange} />
      </div>
    </label>
  );
}

// Числовое поле со свободным вводом: пока печатаешь, значение не
// схлопывается в минимум (иначе «1500» набрать невозможно)
function NumInput({ value, min, max, step, onChange, className }: {
  value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (v: number) => Math.min(Math.max(v, min), max);
  return (
    <input type="number" className={className}
      min={min} max={max} step={step}
      value={draft ?? String(value)}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const n = Number(raw);
        if (raw !== "" && Number.isFinite(n) && n >= min && n <= max) {
          onChange(n);
        }
      }}
      onBlur={(e) => {
        setDraft(null);
        const n = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(n)) onChange(clamp(n));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }} />
  );
}

// Поле размера для простого режима: крупное число, кнопки −/+ и
// подпись допустимого диапазона. Без дублирующего ползунка.
function SizeField({ label, value, min, max, step, unit, onChange }: {
  label: string; value: number; min: number; max: number;
  step?: number; unit?: string; onChange: (v: number) => void;
}) {
  const s = step ?? 10;
  const clamp = (v: number) => Math.min(Math.max(v, min), max);
  // Черновик набора: пока печатаешь «1500», поле не должно
  // схлопывать «1» в минимум и мешать вводу с клавиатуры
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(value);

  const commit = (raw: string) => {
    setDraft(null);
    const n = Number(raw);
    if (raw !== "" && Number.isFinite(n)) onChange(clamp(n));
  };

  return (
    <div className="size-field">
      <div className="size-head">
        <span className="size-label">{label}</span>
        <span className="size-range">{min}–{max}</span>
      </div>
      <div className="size-row">
        <button type="button" className="size-btn"
          onClick={() => onChange(clamp(value - s))}
          disabled={value <= min} aria-label={t("Уменьшить")}>−</button>
        <input type="number" className="size-input" value={shown}
          min={min} max={max} step={s}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            // Применяем сразу, если число уже в допустимых границах
            const n = Number(raw);
            if (raw !== "" && Number.isFinite(n) && n >= min && n <= max) {
              onChange(n);
            }
          }}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commit((e.target as HTMLInputElement).value);
              (e.target as HTMLInputElement).blur();
            }
          }} />
        <span className="size-unit">{unit ?? t("мм")}</span>
        <button type="button" className="size-btn"
          onClick={() => onChange(clamp(value + s))}
          disabled={value >= max} aria-label={t("Увеличить")}>+</button>
      </div>
    </div>
  );
}

// Выбор из вариантов крупными кнопками (вместо выпадающего списка)
function ChoiceRow<V extends string>({ label, value, options, onChange }: {
  label: string; value: V; options: [V, string][];
  onChange: (v: V) => void;
}) {
  return (
    <div className="choice-block">
      <span className="choice-label">{label}</span>
      <div className="choice-row">
        {options.map(([v, name]) => (
          <button key={v} type="button"
            className={`choice ${v === value ? "active" : ""}`}
            onClick={() => onChange(v)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

// Выбор декора одной кнопкой: показывает текущий цвет и название,
// по нажатию раскрывается палитра из каталога. Когда админ загрузит
// реальные фото листов — тут же появятся они, без правок кода.
function DecorPicker({ label, value, materials, onChange }: {
  label: string;
  value: string;
  materials: Catalog["materials"];
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = materials.find((m) => m.id === value);
  const short = (n: string) => n.replace("ЛДСП 16мм ", "");

  return (
    <div className="choice-block">
      <span className="choice-label">{label}</span>
      <button type="button" className="decor-btn"
        onClick={() => setOpen(!open)}>
        <span className="decor-swatch big"
          style={{
            background: current?.texture_url
              ? `url(${current.texture_url}) center/cover`
              : current?.color_hex ?? "#ccc",
          }} />
        <span className="decor-btn-name">
          {current ? short(current.name) : t("Выбрать цвет")}
        </span>
        <span className="decor-btn-arrow">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="decor-palette">
          {materials.map((m) => (
            <button key={m.id} type="button" title={m.name}
              className={`decor ${m.id === value ? "active" : ""}`}
              onClick={() => { onChange(m.id); setOpen(false); }}>
              <span className="decor-swatch"
                style={{
                  background: m.texture_url
                    ? `url(${m.texture_url}) center/cover`
                    : m.color_hex,
                }} />
              <span className="decor-name">{short(m.name)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Аккордеон: одновременно открыт ТОЛЬКО ОДИН пункт. Открыл
// следующий — предыдущий сам свернулся, иначе из 5-6 развёрнутых
// групп получается каша.
const AccordionCtx = createContext<{
  openId: string | null;
  setOpenId: (id: string | null) => void;
} | null>(null);

function Group({ title, children, open }: {
  title: string; children: React.ReactNode; open?: boolean;
}) {
  const ctx = useContext(AccordionCtx);
  // Вне аккордеона (или если группа помечена open) — обычное поведение
  const [local, setLocal] = useState(open ?? false);
  // ⚠️ Сравниваем по РУССКОМУ заголовку, а показываем переведённый.
  // Заголовок здесь работает и как подпись, и как идентификатор
  // открытой группы. Если сравнивать по переводу, то при смене языка
  // открытая группа схлопнется: ключ был «Габариты», а стал «O‘lchamlar»
  const isOpen = ctx ? ctx.openId === title : local;
  const toggle = (e: React.MouseEvent) => {
    e.preventDefault();
    if (ctx) ctx.setOpenId(isOpen ? null : title);
    else setLocal(!local);
  };
  return (
    <details className="group" open={isOpen}>
      <summary onClick={toggle}>{t(title)}</summary>
      <div className="group-body">{children}</div>
    </details>
  );
}

// Карточка выбранной секции (простой режим): пресеты наполнения
// в один клик + пара тонких настроек, которые нужны чаще всего.
function SectionCard({
  params, index, rowLabel, sectionWidth, catalog, onChange, onClose,
}: {
  params: CabinetParams;
  index: number;
  rowLabel?: string;   // «Нижние» / «Верхние» для кухни
  sectionWidth: number;
  catalog: Catalog | null;
  onChange: (p: ProductParams) => void;
  onClose: () => void;
}) {
  const presets = presetsFor(params.product_type);
  const active = activePreset(params, index);
  const drawers = params.drawers_per_section[index] ?? 0;
  const shelves = params.shelves_per_section[index] ?? 0;
  const internalH = params.height - params.base_height - 2 * T;

  const set = (patch: Partial<CabinetParams>) =>
    onChange({ ...params, ...patch });

  // Наполнение, подходящее ЭТОЙ секции: по типу мебели и размерам.
  // Секция 200мм не получит сушилку — конструктор не даст ошибиться.
  const fits = (catalog?.accessories ?? []).filter((a) =>
    a.product_types.includes(params.product_type)
    && sectionWidth >= a.min_width && sectionWidth <= a.max_width
    && internalH >= a.min_height
    && (drawers > 0 || !a.needs_drawer));

  const chosen = params.accessories_per_section?.[index] ?? [];
  // Значение по умолчанию в поле: эргономика из каталога, а если
  // её нет — середина секции
  const autoY = (a: Catalog["accessories"][number]) =>
    a.mount_y || Math.round(params.base_height + internalH / 2);
  const toggleAccessory = (id: string) => {
    const all = params.shelves_per_section.map((_, k) =>
      params.accessories_per_section?.[k] ?? []);
    all.length = params.sections;
    for (let k = 0; k < all.length; k++) all[k] = all[k] ?? [];
    all[index] = chosen.includes(id)
      ? chosen.filter((x) => x !== id)
      : [...chosen, id];
    set({ accessories_per_section: all });
  };

  return (
    <div className="section-editor">
      <div className="section-editor-head">
        <b>Секция {index + 1}{rowLabel ? ` · ${rowLabel}` : ""}</b>
        <button type="button" className="close-btn" onClick={onClose}
          aria-label={t("Закрыть")}>×</button>
      </div>
      <div className="preset-grid">
        {presets.map((p) => (
          <button key={p.id} type="button" title={t(p.hint)}
            className={`preset ${p.id === active ? "active" : ""}`}
            onClick={() => set(applyPreset(params, index, p))}>
            <span className="preset-icon">{p.icon}</span>
            <span className="preset-name">{t(p.label)}</span>
          </button>
        ))}
      </div>
      {/* Точная подкрутка того, что чаще всего хотят поменять */}
      {drawers > 0 && (
        <SizeField label={t("Сколько ящиков")} value={drawers}
          min={1} max={6} step={1} unit={t("шт")}
          onChange={(v) => {
            const arr = [...params.drawers_per_section];
            arr[index] = v;
            const zone = [...params.drawer_zone_per_section];
            zone[index] = 0;
            const h = params.drawers_per_section.map((_, k) =>
              params.drawer_heights_per_section?.[k] ?? []);
            h[index] = [];
            set({ drawers_per_section: arr, drawer_zone_per_section: zone,
              drawer_heights_per_section: h });
          }} />
      )}
      {(shelves > 0 || drawers > 0) && (
        <SizeField label={t("Сколько полок")} value={shelves}
          min={0} max={8} step={1} unit={t("шт")}
          onChange={(v) => {
            const arr = [...params.shelves_per_section];
            arr[index] = v;
            set({ shelves_per_section: arr });
          }} />
      )}
      {/* Гардеробная в простом режиме: глубина секции и подсветка —
          то, ради чего эти системы и делают */}
      {params.product_type === "wardrobe_system" && (
        <>
          <SizeField label={t("Глубина секции")} unit={t("мм")}
            value={params.depth_per_section?.[index] ?? params.depth}
            min={200} max={params.depth} step={10}
            onChange={(v) => {
              const arr = Array.from({ length: params.sections }, (_, k) =>
                params.depth_per_section?.[k] ?? params.depth);
              arr[index] = Math.min(v, params.depth);
              set({ depth_per_section: arr });
            }} />
          <label className="check">
            <input type="checkbox"
              checked={params.led_shelves_per_section?.[index] ?? false}
              onChange={(e) => {
                const arr = Array.from({ length: params.sections }, (_, k) =>
                  params.led_shelves_per_section?.[k] ?? false);
                arr[index] = e.target.checked;
                set({ led_shelves_per_section: arr });
              }} />{t("Подсветка каждой полки")}</label>
          {drawers > 0 && (
            <label className="check">
              <input type="checkbox"
                checked={params.open_drawers_per_section?.[index] ?? false}
                onChange={(e) => {
                  const arr = Array.from({ length: params.sections }, (_, k) =>
                    params.open_drawers_per_section?.[k] ?? false);
                  arr[index] = e.target.checked;
                  set({ open_drawers_per_section: arr });
                }} />{t("Ящики без фасада")}</label>
          )}
        </>
      )}
      {/* Наполнение: сушилка, карго, брючница, корзины... */}
      {fits.length > 0 && (
        <div className="accessory-block">
          <span className="choice-label">{t("Что поставить внутрь")}</span>
          <div className="accessory-list">
            {fits.map((a) => (
              <div key={a.id}>
                <button type="button" title={a.hint}
                  className={`accessory ${chosen.includes(a.id) ? "active" : ""}`}
                  onClick={() => toggleAccessory(a.id)}>
                  <span className="accessory-icon">{a.icon}</span>
                  <span className="accessory-text">
                    <b>{a.name}</b>
                    <em>{a.price.toLocaleString("ru-RU")}{t("сум")}</em>
                  </span>
                  <span className="accessory-mark">
                    {chosen.includes(a.id) ? "✓" : "+"}
                  </span>
                </button>
                {/* Высоту ставит ПОЛЬЗОВАТЕЛЬ: авто — только
                    подсказка по эргономике, а не приговор */}
                {chosen.includes(a.id) && a.zone !== "drawer" && (
                  <MiniField label={t("Высота от пола, мм")}
                    value={params.accessory_y?.[`${index}:${a.id}`]
                      ?? autoY(a)}
                    min={100} max={params.height} step={10}
                    onChange={(v) => set({
                      accessory_y: {
                        ...(params.accessory_y ?? {}),
                        [`${index}:${a.id}`]: v,
                      },
                    })} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="hint">{t("Тонкие настройки этой секции — в режиме «Профи».")}</div>
    </div>
  );
}

// Раскладка «без переплёта» — цельное стекло
const DEFAULT_GRID = { cols: 1, rows: 1, arch: false };

const usableWidth = (p: CabinetParams) =>
  p.width - 2 * T - (p.sections - 1) * T;

function equalWidths(usable: number, n: number): number[] {
  const base = Math.floor(usable / n);
  const w = Array(n).fill(base);
  w[n - 1] += usable - base * n;
  return w;
}

export default function ParamsPanel({
  params, onChange, mode, kitchenSet, onKitchenSetChange,
  onTypeChange, doorsVisible, setDoorsVisible,
  doorsTransparent, setDoorsTransparent,
  room, onRoomChange, onRotate, appearance, onAppearanceChange, catalog,
  uiMode, onUiModeChange, selectedSection, onSelectSection,
  corner, onCornerChange,
}: Props) {
  const [roomTab, setRoomTab] = useState("bedroom");
  // Какой пункт настроек развёрнут сейчас (аккордеон)
  const [openId, setOpenId] = useState<string | null>("Размеры");
  const setApp = (patch: Partial<Appearance>) =>
    onAppearanceChange({ ...appearance, ...patch });

  const activeRoom = ROOMS.find((r) => r.id === roomTab) ?? ROOMS[0];

  // Габариты для любого продукта. Ширина мебели ограничена КОМНАТОЙ,
  // не материалом: длиннее листа конструктор строит блочно.
  // При росте ширины секции корпусной мебели добавляются сами.
  const sizeFieldsFor = (
    p: ProductParams, onCh: (p: ProductParams) => void,
  ) => {
    const rng = SIZE_RANGES[p.product_type];
    const wMax = Math.min(rng.width[1], room.width);
    const setW = (v: number) => {
      if (isCabinet(p)) {
        const T = 16;
        let sections = p.sections;
        let usable = v - 2 * T - (sections - 1) * T;
        while (usable / sections > 2500) {
          sections += 1;
          usable = v - 2 * T - (sections - 1) * T;
        }
        if (sections !== p.sections) {
          const shelves = [...p.shelves_per_section];
          const drawers = [...p.drawers_per_section];
          const zone = [...p.drawer_zone_per_section];
          while (shelves.length < sections) shelves.push(2);
          while (drawers.length < sections) drawers.push(0);
          while (zone.length < sections) zone.push(0);
          shelves.length = sections; drawers.length = sections;
          zone.length = sections;
          onCh({
            ...p, width: v, sections,
            shelves_per_section: shelves, drawers_per_section: drawers,
            drawer_zone_per_section: zone, drawer_heights_per_section: [],
            drawers_on_top_per_section: [], accessories_per_section: [],
            door_per_section: null,
            section_widths: null, niche_sections: [],
          });
          return;
        }
        onCh({ ...p, width: v, section_widths: null });
        return;
      }
      onCh({ ...p, width: v } as ProductParams);
    };
    return (
      <>
        <NumberField label={`Ширина: ${p.width} мм`} value={p.width}
          min={rng.width[0]} max={wMax} onChange={setW} />
        <NumberField label={`Высота: ${p.height} мм`} value={p.height}
          min={rng.height[0]} max={rng.height[1]}
          onChange={(v) => onCh({ ...p, height: v } as ProductParams)} />
        <NumberField label={`Глубина: ${p.depth} мм`} value={p.depth}
          min={rng.depth[0]} max={rng.depth[1]}
          onChange={(v) => onCh({ ...p, depth: v } as ProductParams)} />
      </>
    );
  };
  const sizeFields = sizeFieldsFor(params, onChange);

  // Активный набор параметров: одиночный продукт или ряд гарнитура
  const editing: ProductParams = mode === "set"
    ? kitchenSet[kitchenSet.edit] : params;
  const setEditing = (p: ProductParams) => {
    if (mode === "set") {
      onKitchenSetChange({ ...kitchenSet, [kitchenSet.edit]: p as CabinetParams });
    } else {
      onChange(p);
    }
  };

  return (
    <AccordionCtx.Provider value={{ openId, setOpenId }}>
    <div className="panel params-panel">
      {/* Тумблер сложности: новичок видит минимум, мастер — всё */}
      <div className="mode-switch">
        <button type="button"
          className={uiMode === "simple" ? "active" : ""}
          onClick={() => onUiModeChange("simple")}>{t("Просто")}</button>
        <button type="button"
          className={uiMode === "pro" ? "active" : ""}
          onClick={() => { onUiModeChange("pro"); onSelectSection(null); }}>{t("Профи")}</button>
      </div>
      {/* Вкладки комнат */}
      <div className="tabs">
        {ROOMS.map((r) => (
          <button key={r.id}
            className={`tab ${r.id === roomTab ? "active" : ""}`}
            onClick={() => setRoomTab(r.id)}>
            {/* Названия комнат и мебели лежат в defaults.ts по-русски —
                это данные, а не подписи. Переводим В МОМЕНТ ПОКАЗА:
                модуль вычисляется один раз, смена языка его бы не
                пересобрала */}
            {t(r.name)}
          </button>
        ))}
      </div>
      {/* Мебель в комнате */}
      <div className="chips">
        {activeRoom.items.map((it) => {
          const active = mode === "set"
            ? it.type === "kitchen_set"
            : it.type === params.product_type;
          return (
            <button key={it.type}
              className={`chip ${active ? "active" : ""}`}
              onClick={() => onTypeChange(it.type)}>
              {t(it.label)}
            </button>
          );
        })}
      </div>

      {/* ---------- ПРОСТОЙ РЕЖИМ ---------- */}
      {uiMode === "simple" ? (
        <SimpleControls
          params={editing} onChange={setEditing}
          mode={mode} kitchenSet={kitchenSet}
          onKitchenSetChange={onKitchenSetChange}
          room={room} onRotate={onRotate}
          appearance={appearance} setApp={setApp} catalog={catalog}
          selectedSection={selectedSection}
          onSelectSection={onSelectSection}
          editRow={mode === "set" ? kitchenSet.edit : "base"}
          corner={corner} onCornerChange={onCornerChange} />
      ) : mode === "set" ? (
        <KitchenSetControls
          set={kitchenSet} onSetChange={onKitchenSetChange}
          sizeFieldsFor={sizeFieldsFor}
          appearance={appearance} setApp={setApp}
          doorsVisible={doorsVisible} setDoorsVisible={setDoorsVisible}
          doorsTransparent={doorsTransparent}
          setDoorsTransparent={setDoorsTransparent} catalog={catalog} />
      ) : isCabinet(params)
        ? <CabinetControls params={params} onChange={onChange}
            sizeFields={sizeFields} appearance={appearance} setApp={setApp}
            doorsVisible={doorsVisible} setDoorsVisible={setDoorsVisible}
            doorsTransparent={doorsTransparent}
            setDoorsTransparent={setDoorsTransparent} catalog={catalog} />
        : (
          <>
          <Group title="Габариты">
            {sizeFields}
            {catalog && (
              <Select<string> label={t("Материал")} value={params.body_material}
                options={catalog.materials.filter((m) => m.type === "ldsp")
                  .map((m) => [m.id, m.name])}
                onChange={(v) => onChange({ ...params, body_material: v })} />
            )}
          </Group>
          {/* Тумба и полка клавиатуры — только у офисных столов */}
          {(params.product_type === "office_desk" ||
            params.product_type === "computer_desk") && (
            <Group title="Тумба и опции">
              <Select<"none" | "left" | "right"> label={t("Встроенная тумба")}
                value={params.pedestal}
                options={[["none", t("Нет")], ["left", t("Слева")], ["right", t("Справа")]]}
                onChange={(v) => onChange({ ...params, pedestal: v })} />
              {params.pedestal !== "none" && (
                <>
                  <MiniField label={t("Ширина тумбы, мм")} value={params.pedestal_width}
                    min={250} max={600}
                    onChange={(v) => onChange({ ...params, pedestal_width: v })} />
                  <MiniField label={t("Высота тумбы, мм (висит под столешницей)")}
                    value={params.pedestal_height}
                    min={Math.max(200, params.pedestal_drawers * 160)}
                    max={Math.min(650, params.height - 116)}
                    onChange={(v) => onChange({ ...params, pedestal_height: v })} />
                  <MiniField label={t("Ящиков")} value={params.pedestal_drawers}
                    min={1} max={4} step={1}
                    onChange={(v) => onChange({
                      ...params, pedestal_drawers: v,
                      pedestal_height: Math.max(params.pedestal_height, v * 160),
                    })} />
                </>
              )}
              {/* Гибкость: любой рабочий стол может стать компьютерным */}
              {(params.product_type === "office_desk" ||
                params.product_type === "computer_desk") && (
                <label className="check">
                  <input type="checkbox" checked={params.keyboard_tray}
                    onChange={(e) =>
                      onChange({ ...params, keyboard_tray: e.target.checked })} />{t("Выдвижная полка для клавиатуры")}</label>
              )}
            </Group>
          )}
          </>
        )}

      {/* 8. Комната и окна — только в режиме «Профи» */}
      {uiMode === "pro" && (
      <Group title="Комната и окна">
        <NumberField label={`Ширина комнаты: ${room.width} мм`} value={room.width}
          min={2000} max={8000} step={100}
          onChange={(v) => onRoomChange({ ...room, width: v })} />
        <NumberField label={`Глубина комнаты: ${room.depth} мм`} value={room.depth}
          min={2000} max={8000} step={100}
          onChange={(v) => onRoomChange({ ...room, depth: v })} />
        <button className="rotate-btn" onClick={onRotate}>
          ⟳ Повернуть мебель на 90°
        </button>
        <label className="field">
          <span>{t("Цвет стен")}</span>
          <input type="color" value={appearance.wallColor}
            onChange={(e) => setApp({ wallColor: e.target.value })} />
        </label>
        <Select<FloorType> label={t("Покрытие пола")} value={appearance.floorType}
          options={[["board", t("Доска")], ["parquet", t("Паркет ёлочкой")],
            ["tile", t("Плитка")], ["laminate", t("Ламинат")]]}
          onChange={(v) => setApp({ floorType: v })} />
        <label className="field">
          <span>{t("Тон пола")}</span>
          <input type="color" value={appearance.floorTint}
            onChange={(e) => setApp({ floorTint: e.target.value })} />
        </label>
        {/* Входная дверь комнаты */}
        <div className="section-card">
          <label className="check">
            <input type="checkbox" checked={appearance.doorway.enabled}
              onChange={(e) => setApp({
                doorway: { ...appearance.doorway, enabled: e.target.checked },
              })} />
            <b>{t("Дверь в комнату")}</b>
          </label>
          {appearance.doorway.enabled && (() => {
            const d = appearance.doorway;
            const setD = (patch: Partial<typeof d>) =>
              setApp({ doorway: { ...d, ...patch } });
            return (
              <>
                <Select<WallSide> label={t("Стена")} value={d.wall}
                  options={[["back", t("Задняя")], ["left", t("Левая")],
                    ["right", t("Правая")], ["front", t("Передняя")]]}
                  onChange={(v) => setD({ wall: v })} />
                <MiniField label={t("Ширина, мм")} value={d.width}
                  min={600} max={1400} step={10}
                  onChange={(v) => setD({ width: v })} />
                <MiniField label={t("Высота, мм")} value={d.height}
                  min={1800} max={2500} step={10}
                  onChange={(v) => setD({ height: v })} />
                <MiniField label={t("Сдвиг по стене, мм")} value={d.offsetH}
                  min={-3000} max={3000} step={50}
                  onChange={(v) => setD({ offsetH: v })} />
                <MiniField label={t("Открыта, %")}
                  value={Math.round(d.open * 100)}
                  min={0} max={100} step={5}
                  onChange={(v) => setD({ open: v / 100 })} />
                <Select<"left" | "right"> label={t("Петли")} value={d.hinge}
                  options={[["left", t("Слева")], ["right", t("Справа")]]}
                  onChange={(v) => setD({ hinge: v })} />
                <div className="hint">{t("Дверь можно двигать мышкой прямо по стене.")}</div>
              </>
            );
          })()}
        </div>

        {/* Окна — в комнате может быть несколько, каждое настраивается */}
        {appearance.windows.map((win, i) => {
          const setWin = (patch: Partial<typeof win>) => {
            const windows = [...appearance.windows];
            windows[i] = { ...win, ...patch };
            setApp({ windows });
          };
          return (
            <div key={i} className="section-card">
              <label className="check">
                <input type="checkbox" checked={win.enabled}
                  onChange={(e) => setWin({ enabled: e.target.checked })} />
                <b>Окно {i + 1}</b>
              </label>
              {win.enabled && (
                <>
                  <Select<WallSide> label={t("Стена")} value={win.wall}
                    options={[["back", t("Задняя")], ["left", t("Левая")],
                      ["right", t("Правая")], ["front", t("Передняя")]]}
                    onChange={(v) => setWin({ wall: v })} />
                  <MiniField label={t("Ширина, мм")} value={win.width}
                    min={400} max={2400} step={50}
                    onChange={(v) => setWin({ width: v })} />
                  <MiniField label={t("Высота, мм")} value={win.height}
                    min={400} max={2000} step={50}
                    onChange={(v) => setWin({ height: v })} />
                  <MiniField label={t("Сдвиг по стене, мм")} value={win.offsetH}
                    min={-3000} max={3000} step={50}
                    onChange={(v) => setWin({ offsetH: v })} />
                  <MiniField label={t("От пола, мм")} value={win.offsetV}
                    min={0} max={1800} step={50}
                    onChange={(v) => setWin({ offsetV: v })} />
                </>
              )}
            </div>
          );
        })}
      </Group>

      )}

      {/* 9. Бытовая техника, ТВ, кондиционер и люстра — одна группа */}
      {uiMode === "pro" && (
      <Group title="Техника, ТВ и свет">
        {/* Пользователь выставляет габариты СВОЕЙ техники и проектирует
            мебель вокруг; в 3D технику можно таскать мышкой */}
        {appearance.appliances.map((a, i) => {
          const preset = APPLIANCE_PRESETS[a.type];
          const setAppl = (patch: Partial<typeof a>) => {
            const appliances = [...appearance.appliances];
            appliances[i] = { ...a, ...patch };
            setApp({ appliances });
          };
          return (
            <div key={a.type} className="section-card">
              <label className="check">
                <input type="checkbox" checked={a.enabled}
                  onChange={(e) => setAppl({ enabled: e.target.checked })} />
                <b>{t(preset.label)}</b>
              </label>
              {a.enabled && (
                <>
                  <MiniField label={t("Ширина, мм")} value={a.width}
                    min={300} max={1200} onChange={(v) => setAppl({ width: v })} />
                  <MiniField label={t("Высота, мм")} value={a.height}
                    min={200} max={2100} onChange={(v) => setAppl({ height: v })} />
                  <MiniField label={t("Глубина, мм")} value={a.depth}
                    min={300} max={800} onChange={(v) => setAppl({ depth: v })} />
                  {a.type === "hood" && (
                    <MiniField label={t("Низ вытяжки от пола, мм")} value={a.mountY}
                      min={1200} max={1900}
                      onChange={(v) => setAppl({ mountY: v })} />
                  )}
                  {/* Поворот: у противоположной стены техника должна
                      смотреть в комнату, а не в стену */}
                  <ChoiceRow<string> label={t("Развернуть")}
                    value={String(a.rot ?? 0)}
                    options={[["0", "0°"], ["90", "90°"],
                      ["180", "180°"], ["270", "270°"]]}
                    onChange={(v) => setAppl({
                      rot: Number(v) as 0 | 90 | 180 | 270 })} />
                  <label className="mini-field">
                    <span>{t("Цвет техники")}</span>
                    <input type="color" value={a.color}
                      onChange={(e) => setAppl({ color: e.target.value })} />
                  </label>
                </>
              )}
            </div>
          );
        })}
        {/* Мойка со смесителем — ставится на столешницу, передвигается */}
        <div className="section-card">
          <label className="check">
            <input type="checkbox" checked={appearance.sink.enabled}
              onChange={(e) =>
                setApp({ sink: { ...appearance.sink, enabled: e.target.checked } })} />
            <b>{t("Мойка со смесителем")}</b>
          </label>
          {appearance.sink.enabled && (
            <>
              <MiniField label={t("Ширина мойки, мм")} value={appearance.sink.width}
                min={400} max={1200}
                onChange={(v) => setApp({ sink: { ...appearance.sink, width: v } })} />
              <MiniField label={t("Глубина мойки, мм")} value={appearance.sink.depth}
                min={350} max={600}
                onChange={(v) => setApp({ sink: { ...appearance.sink, depth: v } })} />
              <div className="hint">
                Под мойкой всегда пустая секция без полок — мастер
                вырежет отверстие в столешнице.
              </div>
            </>
          )}
        </div>
        <div className="hint">
          Технику и мойку двигай мышкой прямо в 3D (зажми и тащи).
          Внутри шкафа они встраиваются — мебель строится вокруг них.
        </div>
        {/* Полный вид кухни: превью второго ряда шкафов */}
        {isCabinet(params) && (params.product_type === "kitchen_base" ||
          params.product_type === "kitchen_wall") && (
          <label className="check">
            <input type="checkbox" checked={appearance.secondRow}
              onChange={(e) => setApp({ secondRow: e.target.checked })} />
            {params.product_type === "kitchen_base"
              ? t("Показать навесной ряд (превью)")
              : t("Показать напольный ряд (превью)")}
          </label>
        )}

        <div className="hint">
          Телевизор, кондиционер, окна и дверь двигаются мышкой
          прямо по стене — зажми и тащи.
        </div>
        {/* Телевизор на стене */}
        <label className="check">
          <input type="checkbox" checked={appearance.tv.enabled}
            onChange={(e) =>
              setApp({ tv: { ...appearance.tv, enabled: e.target.checked } })} />{t("Телевизор")}</label>
        {appearance.tv.enabled && (
          <>
            <Select<string> label={t("Диагональ")}
              value={String(appearance.tv.diagonal)}
              options={[24, 32, 43, 50, 55, 65, 75].map(
                (d) => [String(d), `${d}"`] as [string, string])}
              onChange={(v) =>
                setApp({ tv: { ...appearance.tv, diagonal: Number(v) } })} />
            <Select<WallSide> label={t("Стена")} value={appearance.tv.wall}
              options={[["back", t("Задняя")], ["left", t("Левая")],
                ["right", t("Правая")], ["front", t("Передняя")]]}
              onChange={(v) => setApp({ tv: { ...appearance.tv, wall: v } })} />
            <MiniField label={t("Сдвиг по стене, мм")} value={appearance.tv.offsetH}
              min={-3000} max={3000} step={50}
              onChange={(v) => setApp({ tv: { ...appearance.tv, offsetH: v } })} />
            <MiniField label={t("Центр экрана от пола, мм")} value={appearance.tv.height}
              min={600} max={2000} step={50}
              onChange={(v) => setApp({ tv: { ...appearance.tv, height: v } })} />
          </>
        )}
        <label className="check">
          <input type="checkbox" checked={appearance.ac.enabled}
            onChange={(e) =>
              setApp({ ac: { ...appearance.ac, enabled: e.target.checked } })} />{t("Кондиционер (сплит 800×300)")}</label>
        {appearance.ac.enabled && (
          <>
            <Select<WallSide> label={t("Стена")} value={appearance.ac.wall}
              options={[["back", t("Задняя")], ["left", t("Левая")],
                ["right", t("Правая")], ["front", t("Передняя")]]}
              onChange={(v) => setApp({ ac: { ...appearance.ac, wall: v } })} />
            <MiniField label={t("Сдвиг по стене, мм")} value={appearance.ac.offsetH}
              min={-3000} max={3000} step={50}
              onChange={(v) => setApp({ ac: { ...appearance.ac, offsetH: v } })} />
          </>
        )}

        {/* Люстра */}
        <Select<LampType> label={t("Люстра")} value={appearance.lamp.type}
          options={[["none", t("Нет")], ["pendant", t("Подвесная")], ["plate", t("Потолочная")]]}
          onChange={(v) => setApp({ lamp: { ...appearance.lamp, type: v } })} />
        {appearance.lamp.type !== "none" && (
          <>
            {appearance.lamp.type === "pendant" && (
              <MiniField
                label={t("Низ люстры от пола, мм")}
                value={appearance.lamp.height} min={1200} max={2600} step={50}
                onChange={(v) => setApp({ lamp: { ...appearance.lamp, height: v } })} />
            )}
            <MiniField label={t("Диаметр, мм")}
              value={appearance.lamp.size} min={200} max={900} step={20}
              onChange={(v) => setApp({ lamp: { ...appearance.lamp, size: v } })} />
            <MiniField label={t("Позиция X, мм")}
              value={appearance.lamp.x}
              min={-room.width / 2 + 300} max={room.width / 2 - 300} step={50}
              onChange={(v) => setApp({ lamp: { ...appearance.lamp, x: v } })} />
            <MiniField label={t("Позиция Z, мм")}
              value={appearance.lamp.z}
              min={-room.depth / 2 + 300} max={room.depth / 2 - 300} step={50}
              onChange={(v) => setApp({ lamp: { ...appearance.lamp, z: v } })} />
          </>
        )}
      </Group>
      )}
    </div>
    </AccordionCtx.Provider>
  );
}

// --- ПРОСТОЙ РЕЖИМ: минимум решений, максимум понятности ---
// Четыре блока: размеры → секции (клик по 3D) → материал → комната.
// Всё остальное живёт в режиме «Профи» и никуда не делось.
function SimpleControls({
  params, onChange, mode, kitchenSet, onKitchenSetChange,
  room, onRotate, appearance, setApp, catalog,
  selectedSection, onSelectSection, editRow, corner, onCornerChange,
}: {
  params: ProductParams;
  onChange: (p: ProductParams) => void;
  mode: "single" | "set";
  kitchenSet: KitchenSetState;
  onKitchenSetChange: (s: KitchenSetState) => void;
  room: RoomState;
  onRotate: () => void;
  appearance: Appearance;
  setApp: (patch: Partial<Appearance>) => void;
  catalog: Catalog | null;
  selectedSection: SectionRef | null;
  onSelectSection: (ref: SectionRef | null) => void;
  // Какой ряд гарнитура настраивается сейчас ("base" у одиночной мебели)
  editRow: RowId;
  corner: { on: boolean; width: number; side: "left" | "right" };
  onCornerChange: (c: {
    on: boolean; width: number; side: "left" | "right" }) => void;
}) {
  const rng = SIZE_RANGES[params.product_type];
  const cab = isCabinet(params) ? params : null;
  // Секция считается выбранной, только если она из НАСТРАИВАЕМОГО
  // ряда: секция 2 навесного шкафа ≠ секция 2 напольного
  const picked = selectedSection && selectedSection.row === editRow
    ? selectedSection.section : null;
  const ldsp = catalog?.materials.filter((m) => m.type === "ldsp") ?? [];

  // Ширина: при росте конструктор сам добавляет секции (правило ядра)
  const setWidth = (v: number) => {
    if (!cab) { onChange({ ...params, width: v } as ProductParams); return; }
    let sections = cab.sections;
    while ((v - 2 * T - (sections - 1) * T) / sections > 2500) sections += 1;
    if (sections !== cab.sections) {
      onChange({ ...cab, width: v, sections, ...resizeSections(cab, sections) });
      return;
    }
    onChange({ ...cab, width: v, section_widths: null });
  };

  const setSections = (n: number) => {
    if (!cab) return;
    onChange({ ...cab, sections: n, ...resizeSections(cab, n) });
    if (picked != null && picked >= n) onSelectSection(null);
  };

  return (
    <>
      {/* Гарнитур: из чего состоит кухня */}
      {mode === "set" && (
        <Group title="Что делаем" open>
          <label className="check">
            <input type="checkbox" checked={kitchenSet.baseOn}
              onChange={(e) => onKitchenSetChange({
                ...kitchenSet, baseOn: e.target.checked,
                edit: e.target.checked ? "base" : "wall",
              })} />{t("Нижние шкафы со столешницей")}</label>
          <label className="check">
            <input type="checkbox" checked={kitchenSet.wallOn}
              onChange={(e) => onKitchenSetChange({
                ...kitchenSet, wallOn: e.target.checked,
                edit: e.target.checked ? "wall" : "base",
              })} />{t("Верхние навесные шкафы")}</label>
          {kitchenSet.baseOn && kitchenSet.wallOn && (
            <ChoiceRow<"base" | "wall"> label={t("Настраиваю сейчас")}
              value={kitchenSet.edit}
              options={[["base", t("Нижние")], ["wall", t("Верхние")]]}
              onChange={(v) => {
                onKitchenSetChange({ ...kitchenSet, edit: v });
                onSelectSection(null);
              }} />
          )}
        </Group>
      )}

      {/* 1. Размеры. Предел габаритов зависит от КОМНАТЫ:
          мебель шире комнаты физически не встанет */}
      <Group title="Размеры" open>
        <SizeField label={t("Ширина")} value={params.width}
          min={rng.width[0]}
          max={Math.min(rng.width[1], room.width - 2 * WALL_CLEARANCE)}
          onChange={setWidth} />
        <SizeField label={t("Высота")} value={params.height}
          min={rng.height[0]} max={Math.min(rng.height[1], 2700)}
          onChange={(v) => onChange({ ...params, height: v } as ProductParams)} />
        <SizeField label={t("Глубина")} value={params.depth}
          min={rng.depth[0]}
          max={Math.min(rng.depth[1], room.depth - 2 * WALL_CLEARANCE)}
          onChange={(v) => onChange({ ...params, depth: v } as ProductParams)} />
      </Group>

      {/* Стеллаж: готовые схемы вместо ручной сборки.
          Тренд 2026 — асимметрия и смесь открытых/закрытых секций */}
      {cab && cab.product_type === "shelving" && (
        <Group title="Схема стеллажа" open>
          <div className="preset-grid">
            {SHELF_LAYOUTS.map((L) => (
              <button key={L.id} type="button" className="preset"
                title={t(L.hint)}
                onClick={() => onChange({ ...cab, ...L.apply(cab) })}>
                <span className="preset-icon">{L.icon}</span>
                <span className="preset-name">{t(L.label)}</span>
              </button>
            ))}
          </div>
        </Group>
      )}

      {/* 2. Секции: число + редактор выбранной кликом по 3D */}
      {cab && (
        <Group title="Что внутри" open>
          <SizeField label={t("Сколько секций")} value={cab.sections}
            min={1} max={6} step={1} unit={t("шт")} onChange={setSections} />
          {picked != null && picked < cab.sections ? (
            <SectionCard params={cab} index={picked}
              rowLabel={mode === "set"
                ? (editRow === "base" ? t("нижние") : t("верхние")) : undefined}
              sectionWidth={
                (cab.section_widths
                  ?? equalWidths(usableWidth(cab), cab.sections))[picked] ?? 0}
              catalog={catalog}
              onChange={onChange}
              onClose={() => onSelectSection(null)} />
          ) : (
            <>
              <div className="pick-hint">
                👆 Нажми на секцию прямо на модели — выберешь,
                что в ней будет: полки, ящики или штанга
              </div>
              {/* Запасной путь: не у всех получается попасть по
                  модели (тачпад, маленький экран) */}
              <div className="section-nums">
                <span>{t("или выбери номером:")}</span>
                {Array.from({ length: cab.sections }, (_, i) => (
                  <button key={i} type="button" className="section-num"
                    onClick={() => onSelectSection({ row: editRow, section: i })}>
                    {i + 1}
                  </button>
                ))}
              </div>
            </>
          )}
        </Group>
      )}

      {/* Стол: тумба одной кнопкой */}
      {!cab && (params.product_type === "office_desk" ||
        params.product_type === "computer_desk") && (
        <Group title="Что внутри" open>
          <ChoiceRow<"none" | "left" | "right"> label={t("Тумба")}
            value={params.pedestal}
            options={[["none", t("Нет")], ["left", t("Слева")], ["right", t("Справа")]]}
            onChange={(v) => onChange({ ...params, pedestal: v })} />
          {params.pedestal !== "none" && (
            <>
              <SizeField label={t("Высота тумбы")} value={params.pedestal_height}
                min={200} max={Math.min(650, params.height - 116)}
                onChange={(v) =>
                  onChange({ ...params, pedestal_height: v })} />
              <SizeField label={t("Ящиков в тумбе")}
                value={params.pedestal_drawers}
                min={0} max={5} step={1} unit={t("шт")}
                onChange={(v) =>
                  onChange({ ...params, pedestal_drawers: v })} />
              <label className="check">
                <input type="checkbox" checked={params.pedestal_door}
                  onChange={(e) =>
                    onChange({ ...params, pedestal_door: e.target.checked })} />{t("Дверца над ящиками")}</label>
            </>
          )}
          <label className="check">
            <input type="checkbox" checked={params.keyboard_tray}
              onChange={(e) =>
                onChange({ ...params, keyboard_tray: e.target.checked })} />{t("Полка для клавиатуры")}</label>
        </Group>
      )}

      {/* 3. Материал: декор корпуса, фасадов и ручки */}
      <Group title="Цвет и материал" open>
        {ldsp.length > 0 ? (
          <>
            <DecorPicker label={t("Корпус")} value={params.body_material}
              materials={ldsp}
              onChange={(v) => onChange({ ...params, body_material: v } as ProductParams)} />
            <DecorPicker label={t("Фасады (двери и ящики)")}
              value={params.facade_material} materials={ldsp}
              onChange={(v) => onChange({ ...params, facade_material: v } as ProductParams)} />
          </>
        ) : <div className="hint">{t("Каталог загружается...")}</div>}
        {/* Столешница красится отдельно от корпуса */}
        {(params.product_type === "kitchen_base"
          || mode === "set") && (
          <label className="field">
            <span>{t("Цвет столешницы")}</span>
            <div className="field-row">
              <input type="color"
                value={appearance.countertopColor ?? "#8a8f96"}
                onChange={(e) =>
                  setApp({ countertopColor: e.target.value })} />
              {appearance.countertopColor && (
                <button className="chip" onClick={() =>
                  setApp({ countertopColor: null })}>{t("Сброс")}</button>
              )}
            </div>
          </label>
        )}
        {cab && (
          <ChoiceRow<CabinetParams["facade_kind"]> label={t("Фасад")}
            value={cab.facade_kind}
            options={[["solid", t("Глухой")], ["glass", t("Витрина")],
              ["mirror", t("Зеркало")]]}
            onChange={(v) => onChange({ ...cab, facade_kind: v })} />
        )}
        <ChoiceRow<HandleModel> label={t("Ручки")}
          value={appearance.handleModel}
          options={[["skoba", t("Скоба")], ["railing", t("Рейлинг")],
            ["knob", t("Кнопка")], ["profile", t("Профиль")]]}
          onChange={(v) => setApp({ handleModel: v })} />
        <ChoiceRow<HandleFinish> label={t("Цвет ручек")}
          value={appearance.handleFinish}
          options={[["chrome", t("Хром")], ["black", t("Чёрный")],
            ["gold", t("Золото")], ["white", t("Белый")]]}
          onChange={(v) => setApp({ handleFinish: v, handleColor: null })} />
      </Group>

      {/* 4. Размещение в комнате */}
      <Group title="Разместить в комнате">
        {/* Угловая мебель: крыло вдоль смежной стены */}
        {cab && mode !== "set" && (
          <>
            <label className="check">
              <input type="checkbox" checked={corner.on}
                onChange={(e) =>
                  onCornerChange({ ...corner, on: e.target.checked })} />{t("Угловой (Г-образный)")}</label>
            {corner.on && (
              <>
                <ChoiceRow<"left" | "right"> label={t("Сторона угла")}
                  value={corner.side}
                  options={[["left", t("Слева")], ["right", t("Справа")]]}
                  onChange={(v) => onCornerChange({ ...corner, side: v })} />
                <SizeField label={t("Длина крыла")} value={corner.width}
                  min={400} max={2400}
                  onChange={(v) => onCornerChange({ ...corner, width: v })} />
              </>
            )}
          </>
        )}
        <button className="rotate-btn" onClick={onRotate}>
          ⟳ {t("Повернуть")} {mode === "set"
            ? (editRow === "base" ? t("нижние шкафы") : t("верхние шкафы"))
            : t("мебель")}
        </button>
        <div className="hint">
          {mode === "set"
            ? t("Нижний и верхний ряды двигаются по отдельности — тащи нужный прямо на модели.")
            : t("Мебель двигается перетаскиванием прямо на модели.")}
          {" "}{t("Размер комнаты, окна, техника и свет — в режиме «Профи».")}
        </div>
      </Group>
    </>
  );
}

// Пересборка per-section массивов под новое число секций
function resizeSections(p: CabinetParams, n: number): Partial<CabinetParams> {
  const grow = <V,>(a: V[], fill: V) => {
    const r = [...a];
    while (r.length < n) r.push(fill);
    r.length = n;
    return r;
  };
  return {
    shelves_per_section: grow(p.shelves_per_section, 2),
    drawers_per_section: grow(p.drawers_per_section, 0),
    drawer_zone_per_section: grow(p.drawer_zone_per_section, 0),
    drawer_heights_per_section: [],
    drawers_on_top_per_section: [],
    accessories_per_section: [],
    door_per_section: null,
    rods: p.rods.filter((r) => r.section < n),
    // Per-section массивы гардеробной тоже подрезаем под новое
    // число секций — иначе ядро вернёт 422
    depth_per_section: [], led_shelves_per_section: [],
    open_drawers_per_section: [], open_kind_per_section: null,
    corner_shelf_sections: (p.corner_shelf_sections ?? []).filter((i) => i < n),
    cargo_sections: (p.cargo_sections ?? []).filter((i) => i < n),
    curved_facade_sections:
      (p.curved_facade_sections ?? []).filter((i) => i < n),
    section_widths: null,
    niche_sections: p.niche_sections.filter((i) => i < n),
    sink_sections: p.sink_sections.filter((i) => i < n),
  };
}

// --- Кухонный гарнитур: два ряда с галочками комплектации ---
function KitchenSetControls({
  set, onSetChange, sizeFieldsFor, appearance, setApp,
  doorsVisible, setDoorsVisible, doorsTransparent, setDoorsTransparent, catalog,
}: {
  set: KitchenSetState;
  onSetChange: (s: KitchenSetState) => void;
  sizeFieldsFor: (p: ProductParams, onCh: (p: ProductParams) => void)
    => React.ReactNode;
  appearance: Appearance;
  setApp: (patch: Partial<Appearance>) => void;
  doorsVisible: boolean;
  setDoorsVisible: (v: boolean) => void;
  doorsTransparent: boolean;
  setDoorsTransparent: (v: boolean) => void;
  catalog: Catalog | null;
}) {
  const editing = set[set.edit];
  const setRow = (p: ProductParams) =>
    onSetChange({ ...set, [set.edit]: p as CabinetParams });
  const editOn = set.edit === "base" ? set.baseOn : set.wallOn;

  return (
    <>
      <Group title="Комплектация гарнитура">
        {/* Пользователь выбирает состав: весь комплект или часть,
            оба ряда рисуются и считаются вместе */}
        <label className="check">
          <input type="checkbox" checked={set.baseOn}
            onChange={(e) => onSetChange({
              ...set, baseOn: e.target.checked,
              edit: e.target.checked ? "base" : "wall",
            })} />{t("Напольный ряд (со столешницей)")}</label>
        <label className="check">
          <input type="checkbox" checked={set.wallOn}
            onChange={(e) => onSetChange({
              ...set, wallOn: e.target.checked,
              edit: e.target.checked ? "wall" : "base",
            })} />{t("Навесной ряд")}</label>
        {(set.baseOn || set.wallOn) && (
          <div className="chips" style={{ marginTop: 6 }}>
            {set.baseOn && (
              <button className={`chip ${set.edit === "base" ? "active" : ""}`}
                onClick={() => onSetChange({ ...set, edit: "base" })}>{t("Настраиваю: напольный")}</button>
            )}
            {set.wallOn && (
              <button className={`chip ${set.edit === "wall" ? "active" : ""}`}
                onClick={() => onSetChange({ ...set, edit: "wall" })}>{t("Настраиваю: навесной")}</button>
            )}
          </div>
        )}
        {/* Угловой (Г-образный): перпендикулярное крыло у смежной стены */}
        <label className="check" style={{ marginTop: 6 }}>
          <input type="checkbox" checked={set.corner}
            onChange={(e) => onSetChange({ ...set, corner: e.target.checked })} />{t("Угловой (Г-образный)")}</label>
        {set.corner && (
          <>
            <Select<"left" | "right"> label={t("Сторона угла")} value={set.cornerSide}
              options={[["left", t("Слева")], ["right", t("Справа")]]}
              onChange={(v) => onSetChange({ ...set, cornerSide: v })} />
            <MiniField label={t("Длина крыла, мм")} value={set.cornerWidth}
              min={600} max={3000}
              onChange={(v) => onSetChange({ ...set, cornerWidth: v })} />
            <div className="hint">
              Главный ряд встаёт в угол автоматически, крыло — вдоль
              смежной стены.
            </div>
          </>
        )}
      </Group>
      {editOn && (
        <CabinetControls
          params={editing}
          onChange={setRow}
          sizeFields={sizeFieldsFor(editing, setRow)}
          appearance={appearance} setApp={setApp}
          doorsVisible={doorsVisible} setDoorsVisible={setDoorsVisible}
          doorsTransparent={doorsTransparent}
          setDoorsTransparent={setDoorsTransparent}
          catalog={catalog} />
      )}
    </>
  );
}

// --- Настройки корпусной мебели (шкаф, тумба, трюмо, кухня) ---
function CabinetControls({
  params, onChange, sizeFields, appearance, setApp,
  doorsVisible, setDoorsVisible, doorsTransparent, setDoorsTransparent, catalog,
}: {
  params: CabinetParams;
  onChange: (p: ProductParams) => void;
  sizeFields: React.ReactNode;
  appearance: Appearance;
  setApp: (patch: Partial<Appearance>) => void;
  doorsVisible: boolean;
  setDoorsVisible: (v: boolean) => void;
  doorsTransparent: boolean;
  setDoorsTransparent: (v: boolean) => void;
  catalog: Catalog | null;
}) {
  const set = (patch: Partial<CabinetParams>) =>
    onChange({ ...params, ...patch });

  // ПРАВИЛО ПРОИЗВОДСТВА: рамочный фасад делают только из МДФ —
  // ЛДСП не держит фрезеровку паза под филёнку. Переключаем декор
  // сами, иначе ядро вернёт 422 и пользователь встанет в тупик.
  const setFacadeKind = (v: CabinetParams["facade_kind"]) => {
    const framed = v === "frame" || v === "frame_glass" || v === "lattice";
    const isMdf = params.facade_material.startsWith("mdf_");
    set({
      facade_kind: v,
      facade_material: framed && !isMdf ? "mdf_white"
        : (!framed && isMdf ? "ldsp_white" : params.facade_material),
    });
  };

  // Механизм открывания конкретной секции (зеркалит ядро).
  // Купе — глобальный режим, per-section его не бывает
  const openKindOf = (i: number): "swing" | "lift" | "drop" =>
    params.open_kind_per_section?.[i]
    ?? (params.open_kind === "sliding" ? "swing" : params.open_kind);
  const setOpenKind = (idx: number, v: "swing" | "lift" | "drop") => {
    const arr = Array.from({ length: params.sections }, (_, i) => openKindOf(i));
    arr[idx] = v;
    set({ open_kind_per_section: arr });
  };
  // ПРАВИЛО ЗОН (зеркалит ядро): вверх — только навесные, вниз —
  // только напольная/нижняя зона, купе — только мебель из списка
  const isWallRow = params.product_type === "kitchen_wall";
  const canSliding = ["wardrobe", "wardrobe_system", "dresser", "shelving"]
    .includes(params.product_type);
  const openOptions: [CabinetParams["open_kind"], string][] = [
    ["swing", t("Распашное")],
    ...(isWallRow ? [["lift", t("Подъёмное ↑")] as [CabinetParams["open_kind"], string]] : []),
    ...(!isWallRow ? [["drop", t("Откидное ↓")] as [CabinetParams["open_kind"], string]] : []),
    ...(canSliding ? [["sliding", t("Купе (раздвижные)")] as [CabinetParams["open_kind"], string]] : []),
  ];
  const isCurved = (i: number) =>
    (params.curved_facade_sections ?? []).includes(i);
  const setCurved = (idx: number, v: boolean) => {
    const cur = params.curved_facade_sections ?? [];
    set({
      curved_facade_sections: v ? [...cur, idx].sort((a, b) => a - b)
        : cur.filter((k) => k !== idx),
    });
  };
  const isCargo = (i: number) => (params.cargo_sections ?? []).includes(i);
  const setCargo = (idx: number, v: boolean) => {
    const cur = params.cargo_sections ?? [];
    set({
      cargo_sections: v ? [...cur, idx].sort((a, b) => a - b)
        : cur.filter((k) => k !== idx),
    });
  };
  const isCornerShelf = (i: number) =>
    (params.corner_shelf_sections ?? []).includes(i);
  const setCornerShelf = (idx: number, v: boolean) => {
    const cur = params.corner_shelf_sections ?? [];
    set({
      corner_shelf_sections: v
        ? [...cur, idx].sort((a, b) => a - b)
        : cur.filter((k) => k !== idx),
    });
  };

  const usable = usableWidth(params);
  const widths = params.section_widths ?? equalWidths(usable, params.sections);
  const isWallCabinet = params.product_type === "kitchen_wall";
  // Гардеробная система — открытая: дверей нет, зато есть штанги
  const isOpenSystem = params.product_type === "wardrobe_system";
  const isWardrobe = params.product_type === "wardrobe" || isOpenSystem;
  const noDoors = params.product_type === "shelving" || isOpenSystem;
  const framedFacade = params.facade_kind === "frame"
    || params.facade_kind === "frame_glass"
    || params.facade_kind === "lattice";

  // --- Гардеробная: глубина секции, подсветка полок, открытые ящики ---
  const perSection = <V,>(get: (i: number) => V): V[] => {
    const arr = Array.from({ length: params.sections }, (_, i) => get(i));
    return arr;
  };
  const sectionDepth = (i: number) =>
    params.depth_per_section?.[i] ?? params.depth;
  const setSectionDepth = (idx: number, v: number) => {
    const arr = perSection(sectionDepth);
    // Глубина секции не может превышать габарит изделия — это правило
    // ядра, дублируем его тут, чтобы не ловить 422 от API
    arr[idx] = Math.min(v, params.depth);
    set({ depth_per_section: arr });
  };
  const ledShelves = (i: number) =>
    params.led_shelves_per_section?.[i] ?? false;
  const setLedShelves = (idx: number, v: boolean) => {
    const arr = perSection(ledShelves);
    arr[idx] = v;
    set({ led_shelves_per_section: arr });
  };
  const openDrawers = (i: number) =>
    params.open_drawers_per_section?.[i] ?? false;
  const setOpenDrawers = (idx: number, v: boolean) => {
    const arr = perSection(openDrawers);
    arr[idx] = v;
    set({ open_drawers_per_section: arr });
  };
  // Штанг в секции может быть несколько — каждая на своей высоте
  const addRod = (idx: number) => set({
    rods: [...params.rods, {
      section: idx, below_shelf: 0,
      y: Math.round((params.height - T) * 0.8),
    }],
  });
  const removeRod = (gi: number) =>
    set({ rods: params.rods.filter((_, k) => k !== gi) });
  const setRodY = (gi: number, v: number) => set({
    rods: params.rods.map((r, k) => (k === gi ? { ...r, y: v } : r)),
  });

  const setWidth = (v: number) => {
    const newUsable = v - 2 * T - (params.sections - 1) * T;
    let sw: number[] | null = null;
    if (params.section_widths) {
      const k = newUsable / usable;
      sw = params.section_widths.map((w) => Math.max(MIN_SECTION, Math.round(w * k)));
      const diff = newUsable - sw.reduce((a, b) => a + b, 0);
      sw[sw.length - 1] += diff;
      if (sw[sw.length - 1] < MIN_SECTION) sw = null;
    }
    set({ width: v, section_widths: sw });
  };

  const setSections = (n: number) => {
    const shelves = [...params.shelves_per_section];
    while (shelves.length < n) shelves.push(2);
    shelves.length = n;
    const drawers = [...params.drawers_per_section];
    while (drawers.length < n) drawers.push(0);
    drawers.length = n;
    const zone = [...params.drawer_zone_per_section];
    while (zone.length < n) zone.push(0);
    zone.length = n;
    const rods = params.rods.filter((r) => r.section < n);
    set({
      sections: n, shelves_per_section: shelves, drawers_per_section: drawers,
      drawer_zone_per_section: zone, drawer_heights_per_section: [],
      drawers_on_top_per_section: [], accessories_per_section: [],
      door_per_section: null,
      // Гардеробная: глубины/подсветка/открытые ящики считаются
      // по числу секций — сбрасываем в авто
      depth_per_section: [], led_shelves_per_section: [],
      open_drawers_per_section: [], open_kind_per_section: null,
      corner_shelf_sections: [], cargo_sections: [],
      curved_facade_sections: [],
      rods, section_widths: null,
    });
  };

  const setSectionWidth = (i: number, v: number) => {
    const sw = [...widths];
    const j = i === sw.length - 1 ? i - 1 : i + 1;
    if (j < 0) return;
    const pair = sw[i] + sw[j];
    const clamped = Math.min(Math.max(v, MIN_SECTION), pair - MIN_SECTION);
    sw[i] = clamped;
    sw[j] = pair - clamped;
    set({ section_widths: sw });
  };

  const setShelves = (idx: number, v: number) => {
    const shelves = [...params.shelves_per_section];
    shelves[idx] = v;
    const rods = params.rods.map((r) =>
      r.section === idx && r.below_shelf > v ? { ...r, below_shelf: 0 } : r,
    );
    set({ shelves_per_section: shelves, rods });
  };

  const internalH = params.height - params.base_height - 2 * T;

  // Высоты ящиков секции: индивидуальные или равные по зоне
  const drawerHeights = (i: number): number[] => {
    const n = params.drawers_per_section[i] ?? 0;
    if (n === 0) return [];
    const custom = params.drawer_heights_per_section?.[i];
    if (custom && custom.length === n) return custom;
    const zone = params.drawer_zone_per_section[i]
      || Math.min(n * 200, internalH);
    const base = Math.floor(zone / n);
    const h = Array(n).fill(base);
    h[n - 1] += zone - base * n;
    return h;
  };

  const normHeights = (): number[][] => {
    const arr = params.drawers_per_section.map((_, i) =>
      params.drawer_heights_per_section?.[i] ?? []);
    arr.length = params.sections;
    return arr;
  };

  const setDrawers = (idx: number, v: number) => {
    const drawers = [...params.drawers_per_section];
    drawers[idx] = v;
    // Сбрасываем зону и высоты в авто — ядро растянет ящики по секции
    const zone = [...params.drawer_zone_per_section];
    zone[idx] = 0;
    const heights = normHeights();
    heights[idx] = [];
    set({ drawers_per_section: drawers, drawer_zone_per_section: zone,
      drawer_heights_per_section: heights });
  };

  const setDrawerHeight = (idx: number, k: number, v: number) => {
    const heights = normHeights();
    heights[idx] = [...drawerHeights(idx)];
    heights[idx][k] = v;
    set({ drawer_heights_per_section: heights });
  };

  // Ящики вверху секции (дверца тогда снизу) или внизу
  const drawersOnTop = (i: number) =>
    params.drawers_on_top_per_section?.[i] ?? false;
  const setDrawersOnTop = (idx: number, v: boolean) => {
    const arr = params.drawers_per_section.map((_, i) => drawersOnTop(i));
    arr.length = params.sections;
    arr[idx] = v;
    set({ drawers_on_top_per_section: arr });
  };

  // Влезет ли дверца рядом с ящиками (ядро режет так же)
  const MIN_DOOR_H = 250;
  const doorFits = (i: number) => {
    const n = params.drawers_per_section[i] ?? 0;
    return n === 0 || internalH - n * 150 >= MIN_DOOR_H + 4;
  };

  // Дверца секции: null = авто. ПРАВИЛО: над ящиками дверца
  // НЕ появляется сама — пользователь включает её вручную.
  const autoDoor = (i: number) =>
    !noDoors
    && (params.drawers_per_section[i] ?? 0) === 0;
  const sectionHasDoor = (i: number) =>
    params.door_per_section ? params.door_per_section[i] : autoDoor(i);
  const setDoor = (idx: number, v: boolean) => {
    const arr = params.door_per_section
      ? [...params.door_per_section]
      : params.shelves_per_section.map((_, i) => autoDoor(i));
    arr[idx] = v;
    set({ door_per_section: arr });
  };

  const setRodPosition = (idx: number, below: number) => {
    set({
      rods: params.rods.map((r) =>
        r.section === idx ? { ...r, below_shelf: below } : r,
      ),
    });
  };

  // Максимум ящиков по высоте секции (минимум 150мм на ящик)
  const maxDrawers = Math.max(0, Math.min(6, Math.floor(internalH / 150)));

  return (
    <>
      {/* 4. Вид дверей */}
      {!noDoors && (
      <Group title="Вид дверей">
        {/* Тренд 2026: витрины со стеклом и зеркальные фасады */}
        <ChoiceRow<CabinetParams["facade_kind"]> label={t("Фасад")}
          value={params.facade_kind}
          options={[["solid", t("Глухой")], ["glass", t("Витрина")],
            ["mirror", t("Зеркало")], ["frame", t("Рамочный")],
            ["frame_glass", t("Рамка+стекло")], ["lattice", t("Решётка")]]}
          onChange={(v) => setFacadeKind(v)} />
        {/* Резной декор на фасаде: классика премиум с референсов */}
        <ChoiceRow<CabinetParams["facade_decor"]> label={t("Резной декор")}
          value={params.facade_decor ?? "none"}
          options={[["none", t("Нет")], ["rosette", t("Розетка")],
            ["cartouche", t("Картуш")], ["carving", t("Резьба по канту")]]}
          onChange={(v) => set({ facade_decor: v })} />
        {/* Тон стекла: бронза и графит — тренд витрин */}
        {(params.facade_kind === "glass"
          || params.facade_kind === "frame_glass"
          || params.facade_kind === "mirror") && (
          <ChoiceRow<CabinetParams["glass_tint"]> label={t("Тон стекла")}
            value={params.glass_tint ?? "clear"}
            options={[["clear", t("Прозрачное")], ["bronze", t("Бронза")],
              ["graphite", t("Графит")], ["matte", t("Матовое")]]}
            onChange={(v) => set({ glass_tint: v })} />
        )}
        {/* Купе: горизонтальные профили делят полотно */}
        {params.open_kind === "sliding" && (
          <MiniField label={t("Профилей на полотне")}
            value={params.sliding_dividers ?? 0} min={0} max={4} step={1}
            onChange={(v) => set({ sliding_dividers: v })} />
        )}
        {/* Узор решётчатой вставки: сетка, ромб, жалюзи, ротанг */}
        {params.facade_kind === "lattice" && (
          <ChoiceRow<CabinetParams["lattice_pattern"]> label={t("Узор решётки")}
            value={params.lattice_pattern ?? "mesh"}
            options={[["mesh", t("Сетка")], ["diagonal", t("Ромб")],
              ["slats", t("Жалюзи")], ["rattan", t("Ротанг")]]}
            onChange={(v) => set({ lattice_pattern: v })} />
        )}
        {/* Патина/глянец — отделка: цена растёт, раскрой тот же */}
        <ChoiceRow<CabinetParams["facade_finish"]> label={t("Отделка фасада")}
          value={params.facade_finish ?? "plain"}
          options={[["plain", t("Матовый")], ["patina", t("Патина")],
            ["gloss", t("Глянец")], ["slatted", t("Реечный")]]}
          onChange={(v) => set({ facade_finish: v })} />
        {/* Алюминиевый профиль вокруг стекла: чёрный — тренд 2026 */}
        {(params.facade_kind === "glass"
          || params.facade_kind === "frame_glass"
          || params.facade_kind === "mirror") && (
          <ChoiceRow<CabinetParams["frame_color"]> label={t("Профиль вокруг стекла")}
            value={params.frame_color ?? "none"}
            options={[["none", t("Без профиля")], ["silver", t("Серебро")],
              ["black", t("Чёрный")], ["gold", t("Золото")]]}
            onChange={(v) => set({ frame_color: v })} />
        )}
        {/* Раскладка витража: переплёт по стеклу, идёт в смету погонажом */}
        {(params.facade_kind === "glass"
          || params.facade_kind === "frame_glass") && (
          <>
            <ChoiceRow<CabinetParams["glass_grid"]["style"]>
              label={t("Рисунок раскладки")}
              value={params.glass_grid?.style ?? "grid"}
              options={[["grid", t("Прямая сетка")], ["arch", t("Арка")],
                ["cross_arcs", t("Дуги ромбом")], ["hourglass", t("Песочные часы")],
                ["gothic", t("Готика")], ["diamond", t("Ромб")]]}
              onChange={(v) => set({
                glass_grid: { ...(params.glass_grid ?? DEFAULT_GRID), style: v },
              })} />
            <MiniField label={t("Раскладка: колонок")}
              value={params.glass_grid?.cols ?? 1} min={1} max={8} step={1}
              onChange={(v) => set({
                glass_grid: { ...(params.glass_grid ?? DEFAULT_GRID), cols: v },
              })} />
            <MiniField label={t("Раскладка: рядов")}
              value={params.glass_grid?.rows ?? 1} min={1} max={8} step={1}
              onChange={(v) => set({
                glass_grid: { ...(params.glass_grid ?? DEFAULT_GRID), rows: v },
              })} />
            <label className="check">
              <input type="checkbox"
                checked={params.glass_grid?.arch ?? false}
                onChange={(e) => set({
                  glass_grid: {
                    ...(params.glass_grid ?? DEFAULT_GRID),
                    arch: e.target.checked,
                  },
                })} />{t("Арочная раскладка (классика)")}</label>
          </>
        )}
        {/* Подъёмные ставят на верхний ряд: дверь уходит вверх */}
        <ChoiceRow<CabinetParams["open_kind"]> label={t("Открывание")}
          value={params.open_kind}
          options={openOptions}
          onChange={(v) => set({
            open_kind: v,
            // Купе несовместимо с per-section механизмами
            open_kind_per_section:
              v === "sliding" ? null : params.open_kind_per_section,
          })} />
        {/* Дверцы включаются per-section в карточках секций ниже */}
        <label className="field">
          <span>Открыть двери: {Math.round(appearance.doorOpen * 100)}%</span>
          <input type="range" min={0} max={1} step={0.01}
            value={appearance.doorOpen}
            onChange={(e) => setApp({ doorOpen: Number(e.target.value) })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={doorsVisible}
            onChange={(e) => setDoorsVisible(e.target.checked)} />{t("Показывать двери")}</label>
        <label className="check">
          <input type="checkbox" checked={doorsTransparent}
            onChange={(e) => setDoorsTransparent(e.target.checked)} />{t("Двери прозрачные")}</label>
      </Group>
      )}

      {/* 5. Габариты */}
      <Group title="Габариты">
        {sizeFields}
        {!isWallCabinet && (
          <NumberField label={`Цоколь: ${params.base_height} мм`}
            value={params.base_height} min={0} max={150}
            onChange={(v) => set({ base_height: v })} />
        )}
        {/* Классика: карниз и пилястры — ПОГОНАЖ, не листовой раскрой */}
        <ChoiceRow<CabinetParams["cornice"]> label={t("Карниз сверху")}
          value={params.cornice ?? "none"}
          options={[["none", t("Нет")], ["simple", t("Гладкий")],
            ["carved", t("Резной")], ["dentil", t("С зубчиками")]]}
          onChange={(v) => set({ cornice: v })} />
        {params.sections > 1 && (
          <label className="check">
            <input type="checkbox" checked={params.pilasters ?? false}
              onChange={(e) => set({ pilasters: e.target.checked })} />{t("Пилястры между секциями")}</label>
        )}
        {params.pilasters && params.sections > 1 && (
          <ChoiceRow<CabinetParams["pilaster_style"]> label={t("Вид пилястры")}
            value={params.pilaster_style ?? "plain"}
            options={[["plain", t("Гладкая")], ["fluted", t("Каннелюры")],
              ["carved", t("С капителью")]]}
            onChange={(v) => set({ pilaster_style: v })} />
        )}
        {/* Портал строится ВОКРУГ встроенной вытяжки */}
        {(params.hood_sections ?? []).length > 0 && (
          <label className="check">
            <input type="checkbox" checked={params.hood_portal ?? false}
              onChange={(e) => set({ hood_portal: e.target.checked })} />{t("Портал над вытяжкой (арка)")}</label>
        )}
        {isWallCabinet && (
          <label className="check">
            <input type="checkbox" checked={params.worklight}
              onChange={(e) => set({ worklight: e.target.checked })} />
            LED-подсветка рабочей зоны
          </label>
        )}
      </Group>

      {params.product_type === "trumo" && (
        <Group title="Зеркало">
          <ChoiceRow<CabinetParams["mirror_shape"]> label={t("Форма зеркала")}
            value={params.mirror_shape}
            options={[["rect", t("Прямоуг.")], ["oval", t("Овал")],
              ["arch", t("Арка")], ["round", t("Круг")]]}
            onChange={(v) => set({ mirror_shape: v })} />
          <MiniField label={t("Ширина, мм")}
            value={params.mirror_width ?? Math.round(params.width * 0.7)}
            min={200} max={params.width}
            onChange={(v) => set({ mirror_width: v })} />
          <MiniField label={t("Высота, мм")} value={params.mirror_height}
            min={300} max={1500}
            onChange={(v) => set({ mirror_height: v })} />
        </Group>
      )}

      <Group title="Секции и наполнение">
        <label className="field">
          <span>Число секций: {params.sections}</span>
          <input type="range" min={1} max={6} step={1} value={params.sections}
            onChange={(e) => setSections(Number(e.target.value))} />
        </label>
        <div className="sections-grid">
          {widths.map((w, i) => {
            const shelfCount = params.shelves_per_section[i] ?? 0;
            const drawerCount = params.drawers_per_section[i] ?? 0;
            return (
              <div key={i} className="section-card">
                <b>Секция {i + 1}</b>
                {params.sections > 1 && (
                  <MiniField label={t("Ширина, мм")} value={w}
                    min={MIN_SECTION}
                    max={Math.min(2700, usable - MIN_SECTION * (params.sections - 1))}
                    onChange={(v) => setSectionWidth(i, v)} />
                )}
                {!isWallCabinet && (
                  <MiniField label={t("Ящики, шт")}
                    value={Math.min(drawerCount, maxDrawers)}
                    min={0} max={maxDrawers} step={1}
                    onChange={(v) => setDrawers(i, v)} />
                )}
                {/* Где стоят ящики: дверца занимает вторую половину */}
                {!isWallCabinet && drawerCount > 0 && (
                  <Select<"bottom" | "top"> label={t("Ящики в секции")}
                    value={drawersOnTop(i) ? "top" : "bottom"}
                    options={[["bottom", t("Снизу")], ["top", t("Сверху")]]}
                    onChange={(v) => setDrawersOnTop(i, v === "top")} />
                )}
                {/* Высота КАЖДОГО ящика отдельно: где-то высокий,
                    где-то низкий — пользователь рисует под себя */}
                {!isWallCabinet && drawerCount > 0 &&
                  drawerHeights(i).map((h, k) => (
                    <MiniField key={k} label={`Ящик ${k + 1}: высота, мм`}
                      value={h} min={150} max={internalH} step={10}
                      onChange={(v) => setDrawerHeight(i, k, v)} />
                  ))}
                {/* Дверца живёт вместе с ящиками: занимает свободную
                    зону секции (сверху или снизу от ящиков) */}
                {!noDoors && (
                  <label className="check">
                    <input type="checkbox" checked={sectionHasDoor(i)}
                      disabled={!doorFits(i)}
                      onChange={(e) => setDoor(i, e.target.checked)} />
                    {drawerCount > 0
                      ? (drawersOnTop(i) ? t("Дверца снизу") : t("Дверца сверху"))
                      : t("Дверца")}
                  </label>
                )}
                {!doorFits(i) && (
                  <div className="hint">{t("Ящики заняли всю высоту — убавь их, чтобы поставить дверцу.")}</div>
                )}
                <MiniField
                  label={sectionHasDoor(i) ? t("Полки за дверцей") : t("Полки (открыто)")}
                  value={shelfCount} min={0} max={8} step={1}
                  onChange={(v) => setShelves(i, v)} />
                {/* Механизм ПО СЕКЦИЯМ: над вытяжкой подъёмный,
                    рядом распашные — как на живых кухнях */}
                {!noDoors && sectionHasDoor(i)
                  && params.open_kind !== "sliding" && (
                  <Select<"swing" | "lift" | "drop"> label={t("Открывание")}
                    value={openKindOf(i)}
                    options={isWallRow
                      ? [["swing", t("Распашное")], ["lift", t("Подъёмное ↑")]]
                      : [["swing", t("Распашное")], ["drop", t("Откидное ↓")]]}
                    onChange={(v) => setOpenKind(i, v)} />
                )}
                {/* Гнутый радиусный фасад: угловые шкафы классики */}
                {sectionHasDoor(i) && !framedFacade && w <= 900 && (
                  <label className="check">
                    <input type="checkbox" checked={isCurved(i)}
                      onChange={(e) => setCurved(i, e.target.checked)} />{t("Гнутый (радиусный) фасад")}</label>
                )}
                {/* Карго: узкая секция целиком выкатывается вперёд.
                    Только напольные модули 130-500мм */}
                {params.product_type !== "kitchen_wall"
                  && w >= 130 && w <= 500 && (
                  <label className="check">
                    <input type="checkbox" checked={isCargo(i)}
                      onChange={(e) => setCargo(i, e.target.checked)} />{t("Карго (выкатной модуль)")}</label>
                )}
                {/* Радиусный угловой модуль: полки — четверть круга.
                    Дверцы на скруглённый торец не вешают */}
                <label className="check">
                  <input type="checkbox" checked={isCornerShelf(i)}
                    onChange={(e) => setCornerShelf(i, e.target.checked)} />{t("Радиусные угловые полки")}</label>
                {/* Гардеробная: у каждой секции своя глубина —
                    под пальто 600мм, под бельё хватает 400мм */}
                {isOpenSystem && (
                  <MiniField label={t("Глубина секции, мм")}
                    value={sectionDepth(i)} min={200} max={params.depth}
                    step={10} onChange={(v) => setSectionDepth(i, v)} />
                )}
                {/* Подсветка КАЖДОЙ полки и штанги этой секции */}
                <label className="check">
                  <input type="checkbox" checked={ledShelves(i)}
                    onChange={(e) => setLedShelves(i, e.target.checked)} />{t("Подсветка каждой полки")}</label>
                {/* Открытый короб без фасада — приём гардеробных систем */}
                {drawerCount > 0 && (
                  <label className="check">
                    <input type="checkbox" checked={openDrawers(i)}
                      onChange={(e) => setOpenDrawers(i, e.target.checked)} />{t("Ящики без фасада (открытые)")}</label>
                )}
                {isWardrobe && (
                  <>
                    {/* Штанг в секции может быть несколько: длинная
                        одежда внизу, короткая двумя ярусами */}
                    {params.rods.map((r, gi) => (r.section !== i ? null : (
                      <div key={gi} className="field-row">
                        {r.y != null ? (
                          <MiniField label={`Штанга: высота от пола, мм`}
                            value={r.y} min={200} max={params.height}
                            step={10} onChange={(v) => setRodY(gi, v)} />
                        ) : (
                          <select value={r.below_shelf}
                            onChange={(e) =>
                              setRodPosition(i, Number(e.target.value))}>
                            <option value={0}>{t("под крышей")}</option>
                            {Array.from({ length: shelfCount }, (_, k) => (
                              <option key={k + 1} value={k + 1}>
                                под полкой {k + 1} (снизу)
                              </option>
                            ))}
                          </select>
                        )}
                        <button type="button" className="chip"
                          onClick={() => removeRod(gi)}>×</button>
                      </div>
                    )))}
                    <button type="button" className="chip"
                      onClick={() => addRod(i)}>+ Штанга</button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </Group>

      {/* 7. Материалы: тип отдельно, цвет отдельно */}
      <Group title="Материалы">
        {catalog ? (
          <>
            {/* Тип материала — селект, декор/цвет — отдельные селекты */}
            <Select<string> label={t("Тип материала (корпус и фасады)")}
              value="ldsp"
              options={[["ldsp", t("ЛДСП 16мм")]]}
              onChange={() => { /* МДФ/массив появятся в каталоге админки */ }} />
            <Select<string> label={t("Декор корпуса (доска)")}
              value={params.body_material}
              options={catalog.materials.filter((m) => m.type === "ldsp")
                .map((m) => [m.id, m.name.replace("ЛДСП 16мм ", "")])}
              onChange={(v) => set({ body_material: v })} />
            {/* Рамочный фасад — только МДФ, обычный — и ЛДСП, и МДФ */}
            <Select<string> label={t("Декор фасадов")}
              value={params.facade_material}
              options={catalog.materials
                .filter((m) => m.type === "mdf"
                  || (m.type === "ldsp" && !framedFacade))
                .map((m) => [m.id, m.name
                  .replace("ЛДСП 16мм ", "").replace("МДФ 19мм ", "МДФ ")])}
              onChange={(v) => set({ facade_material: v })} />
          </>
        ) : (
          <div className="hint">{t("Каталог материалов загружается...")}</div>
        )}
        {/* Столешница — отдельный материал: камень/дерево не обязаны
            совпадать с корпусом (референсы 2 и 3) */}
        {catalog && params.product_type === "kitchen_base" && (
          <Select<string> label={t("Материал столешницы")}
            value={params.countertop_material ?? params.body_material}
            options={catalog.materials.filter((m) => m.type !== "hdf")
              .map((m) => [m.id, m.name
                .replace("ЛДСП 16мм ", "").replace("МДФ 19мм ", "МДФ ")])}
            onChange={(v) => set({ countertop_material: v })} />
        )}
        {/* Кастомный тон в 3D: доска и столешница НЕЗАВИСИМО */}
        <label className="field">
          <span>{t("Цвет доски (3D-превью)")}</span>
          <div className="field-row">
            <input type="color"
              value={appearance.bodyColorOverride ?? appearance.bodyColorHex}
              onChange={(e) => setApp({ bodyColorOverride: e.target.value })} />
            {appearance.bodyColorOverride && (
              <button className="chip" onClick={() =>
                setApp({ bodyColorOverride: null })}>{t("Сброс")}</button>
            )}
          </div>
        </label>
        {params.product_type === "kitchen_base" && (
          <label className="field">
            <span>{t("Цвет столешницы")}</span>
            <div className="field-row">
              <input type="color"
                value={appearance.countertopColor ?? "#8a8f96"}
                onChange={(e) => setApp({ countertopColor: e.target.value })} />
              {appearance.countertopColor && (
                <button className="chip" onClick={() =>
                  setApp({ countertopColor: null })}>{t("Сброс")}</button>
              )}
            </div>
          </label>
        )}
        {/* Ручки: модель отдельно, цвет отдельно */}
        <Select<HandleModel> label={t("Модель ручек")} value={appearance.handleModel}
          options={catalog
            ? catalog.handle_models.map(
                (h) => [h.id as HandleModel, h.name] as [HandleModel, string])
            : [["skoba", t("Скоба")], ["railing", t("Рейлинг")], ["knob", t("Кнопка")]]}
          onChange={(v) => setApp({ handleModel: v })} />
        <Select<HandleFinish> label={t("Покрытие ручек")} value={appearance.handleFinish}
          options={catalog
            ? catalog.handle_finishes.map(
                (h) => [h.id as HandleFinish, h.name] as [HandleFinish, string])
            : [["chrome", t("Хром")], ["black", t("Чёрный")], ["brass", t("Латунь")]]}
          onChange={(v) => setApp({ handleFinish: v, handleColor: null })} />
        <label className="field">
          <span>{t("Свой цвет ручек")}</span>
          <div className="field-row">
            <input type="color" value={appearance.handleColor ?? "#c9ced4"}
              onChange={(e) => setApp({ handleColor: e.target.value })} />
            {appearance.handleColor && (
              <button className="chip" onClick={() =>
                setApp({ handleColor: null })}>{t("Сброс")}</button>
            )}
          </div>
        </label>
      </Group>
    </>
  );
}
