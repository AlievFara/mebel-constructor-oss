// Конструктор мебели: параметры -> живой 3D + деталировка + смета
import { useCallback, useEffect, useRef, useState } from "react";
import Scene from "./components/Scene";
import ParamsPanel from "./components/ParamsPanel";
import AdminPanel from "./components/AdminPanel";
import ProjectsBar from "./components/ProjectsBar";
// `translate` — та же функция перевода, но для кода ВНЕ компонента
// (mergeResponses вызывается из обработчика, хуков там нет)
import { listenHostLang, t as translate } from "./i18n";
import { useT } from "./i18n/useT";
import {
  calculate,
  createProject,
  downloadPdf,
  fetchCatalog,
  loadProject,
  updateProject,
} from "./api";
import {
  applyScene,
  buildScene,
  sceneProductType,
  sceneTitle,
  type ConstructorState,
} from "./projectScene";
import { APPLIANCE_PRESETS, DEFAULT_KITCHEN_SET, DEFAULTS } from "./defaults";
import {
  COUNTERTOP_OVER_STOVE,
  MIN_MEZZANINE_H,
  applHalf,
  gapFor,
} from "./applianceRules";
import {
  isCabinet,
  type Appearance,
  type CabinetParams,
  type Catalog,
  type CalculateResponse,
  type KitchenSetState,
  type Placement,
  type ProductParams,
  type ProductType,
  type RoomState,
  type RowId,
  type SectionRef,
} from "./types";

const DEFAULT_PARAMS: ProductParams = DEFAULTS.wardrobe;

const DEFAULT_APPEARANCE: Appearance = {
  bodyColorHex: "#c9a165",
  facadeColorHex: "#f4f3f0",
  bodyTextureUrl: null,
  facadeTextureUrl: null,
  countertopColorHex: null,
  countertopTextureUrl: null,
  countertopStone: false,
  bodyColorOverride: null,
  facadeColorOverride: null,
  countertopColor: null,
  handleModel: "skoba",
  handleFinish: "chrome",
  handleColor: null,
  wallColor: "#e9ecef",
  floorType: "board",
  floorTint: "#cbb391",
  lamp: { type: "pendant", x: 0, z: 0, size: 400, height: 2000 },
  windows: [0, 1, 2].map((i) => ({
    enabled: false, wall: "right" as const,
    width: 1200, height: 1400, offsetH: -1000 + i * 1000, offsetV: 900,
  })),
  doorway: {
    enabled: false, wall: "front", width: 900, height: 2100,
    offsetH: 0, open: 0, hinge: "left",
  },
  tv: { enabled: false, wall: "front", diagonal: 50, offsetH: 0, height: 1200 },
  ac: { enabled: false, wall: "back", offsetH: 1000 },
  doorOpen: 0,
  secondRow: false,
  appliances: (["fridge", "stove", "hood", "dishwasher", "washer"] as const).map(
    (t, i) => ({
      type: t, enabled: false,
      ...(({ width, height, depth, mountY, color }) =>
        ({ width, height, depth, mountY, color }))(APPLIANCE_PRESETS[t]),
      x: -1200 + i * 700, z: -1200, rot: 0 as const,
    }),
  ),
  sink: { enabled: false, width: 800, depth: 500, x: 400, z: -1200 },
};

// Короткий дебаунс: пересчёт почти в реальном времени при движении ползунка
const DEBOUNCE_MS = 80;

// --- Авто-встраивание: пересборка секций кухонного ряда под технику.
// Возвращает обновлённые параметры или null, если менять нечего.
const WALL_ROW_Y = 1450;    // низ навесного ряда от пола
// Верх столешницы: техника ниже этой отметки заезжает ПОД неё
const COUNTER_TOP_Y = 900;
// Толщина столешницы — зеркалит COUNTERTOP_T ядра
const COUNTERTOP_T = 38;

function computeEmbedded(
  p: CabinetParams,
  placement: Placement,
  appearance: Appearance,
): CabinetParams | null {
  if (p.product_type !== "kitchen_base" && p.product_type !== "kitchen_wall") {
    return null;
  }
  const isWall = p.product_type === "kitchen_wall";
  const rowY = isWall ? WALL_ROW_Y : 0;
  const toLocalX = (ax: number, az: number): number => {
    switch (placement.rot) {
      case 0: return ax - (placement.x - p.width / 2);
      case 180: return (placement.x + p.width / 2) - ax;
      case 90: return az - (placement.z - p.width / 2);
      default: return (placement.z + p.width / 2) - az;
    }
  };
  const he = placement.rot % 180 === 0
    ? { hx: p.width / 2, hz: p.depth / 2 }
    : { hx: p.depth / 2, hz: p.width / 2 };

  // Как техника встраивается в мебель:
  //  niche       — сквозной проём (холодильник, плита): нет ни дна,
  //                ни крыши, ни столешницы сверху
  //  undercounter— задвигается ПОД столешницу (посудомойка, стиралка):
  //                столешница идёт сплошняком поверх
  //  hood        — вытяжка внутри навесного шкафа: дна нет, полки выше
  //  sink        — мойка: столешница цела, вырез делает мастер
  type CutKind = "niche" | "sink" | "undercounter" | "hood";
  const cuts: {
    from: number; to: number; kind: CutKind; nicheH?: number;
  }[] = [];
  const T = 16;

  for (const a of appearance.appliances) {
    if (!a.enabled) continue;
    const top = a.mountY + a.height;
    const isHood = a.type === "hood";
    // Прибор занимает этот ряд по высоте?
    const hitsRow = isWall
      ? top > WALL_ROW_Y            // высокий (холодильник) или вытяжка
      : a.mountY < WALL_ROW_Y && !isHood;
    if (!hitsRow) continue;
    // Повёрнутый прибор занимает по X свою глубину
    const ah = applHalf(a);
    const overlapX = Math.abs(a.x - placement.x) < he.hx + ah.hx;
    const overlapZ = Math.abs(a.z - placement.z) < he.hz + ah.hz;
    if (!overlapX || !overlapZ) continue;
    const lx = toLocalX(a.x, a.z);
    // Проём = габарит прибора + технологический зазор с двух сторон
    // (вентиляция холодильника, нагрев плиты, вибрация стиралки)
    const gap = gapFor(a.type).side;
    const cutW = (placement.rot % 180 === 0 ? ah.hx * 2 : ah.hz * 2)
      + gap * 2;
    // Тип встраивания решается по прибору и его высоте
    let kind: CutKind = "niche";
    if (isHood) {
      kind = "hood";                       // прячется в навесной шкаф
    } else if (!isWall && a.type !== "stove" && top <= COUNTER_TOP_Y) {
      // Посудомойка и стиралка ниже столешницы — заезжают под неё.
      // Плита исключение: над ней столешницы не бывает
      kind = "undercounter";
    }
    // Высота проёма: над невысоким прибором можно сделать
    // антресоль — шкаф «проглатывает» технику, а не оставляет
    // дыру до крыши
    const innerH = p.height - p.base_height - 2 * T;
    const needH = a.height + gapFor(a.type).top;
    const nicheH = (kind === "niche" && innerH - needH - T >= MIN_MEZZANINE_H)
      ? Math.round(needH) : 0;
    cuts.push({
      from: Math.max(T, Math.round(lx - cutW / 2)),
      to: Math.min(p.width - T, Math.round(lx + cutW / 2)),
      kind, nicheH,
    });
  }
  // Мойка — только в напольном ряду, секция под неё без полок/ящиков
  if (!isWall && appearance.sink.enabled) {
    const s = appearance.sink;
    const overlapX = Math.abs(s.x - placement.x) < he.hx + s.width / 2;
    const overlapZ = Math.abs(s.z - placement.z) < he.hz + s.depth / 2;
    if (overlapX && overlapZ) {
      const lx = toLocalX(s.x, s.z);
      cuts.push({
        from: Math.max(T, Math.round(lx - s.width / 2 - 20)),
        to: Math.min(p.width - T, Math.round(lx + s.width / 2 + 20)),
        kind: "sink",
      });
    }
  }
  void rowY;
  cuts.sort((a, b) => a.from - b.from);

  const sig = (sw: number[] | null, ...groups: number[][]) =>
    `${(sw ?? []).join(",")}|${groups.map((g) => g.join(",")).join("|")}`;
  if (cuts.length === 0) {
    return (p.niche_sections.length || p.sink_sections.length
      || p.undercounter_sections.length || p.hood_sections.length)
      ? { ...p, niche_sections: [], sink_sections: [],
          undercounter_sections: [], hood_sections: [],
          niche_height_per_section: [] }
      : null;
  }

  const widths: number[] = [];
  const niches: number[] = [];
  const sinks: number[] = [];
  const under: number[] = [];
  const hoods: number[] = [];
  let cursor = T;
  const pushSegment = (from: number, to: number) => {
    const span = to - from;
    if (span < 220) return;
    const n = Math.max(1, Math.ceil((span - T) / 900));
    const inner = span - (n - 1) * T;
    const base = Math.floor(inner / n);
    for (let k = 0; k < n; k++) {
      widths.push(k === n - 1 ? inner - base * (n - 1) : base);
    }
  };
  const bucket: Record<CutKind, number[]> = {
    niche: niches, sink: sinks, undercounter: under, hood: hoods,
  };
  const nicheHeights: Record<number, number> = {};
  for (const cut of cuts) {
    // Между вырезами всегда перегородка: если приборы встали
    // впритык, сдвигаем вырез — доска 16мм должна влезть
    const from = Math.max(cut.from, cursor);
    if (cut.to - from < 200) continue;   // не осталось места на проём
    pushSegment(cursor, from);
    bucket[cut.kind].push(widths.length);
    if (cut.nicheH) nicheHeights[widths.length] = cut.nicheH;
    widths.push(cut.to - from);
    cursor = cut.to + T;
  }
  pushSegment(cursor, p.width - T);
  if (widths.length === 0) return null;
  const usable = p.width - 2 * T - (widths.length - 1) * T;
  const diff = usable - widths.reduce((a, b) => a + b, 0);
  widths[widths.length - 1] += diff;
  if (widths.some((w) => w < 200 || w > 2700)) return null;

  if (sig(p.section_widths, p.niche_sections, p.sink_sections,
          p.undercounter_sections, p.hood_sections) ===
      sig(widths, niches, sinks, under, hoods)) {
    return null;
  }
  // Пустые внутри: сквозная ниша, мойка, подстолешничная техника.
  // Секция с вытяжкой НЕ пустая — над вытяжкой остаются полки
  const empty = (i: number) =>
    niches.includes(i) || sinks.includes(i) || under.includes(i);
  return {
    ...p,
    sections: widths.length,
    section_widths: widths,
    niche_sections: niches,
    sink_sections: sinks,
    undercounter_sections: under,
    hood_sections: hoods,
    // Высота проёма: 0 = на всю высоту, иначе сверху антресоль
    niche_height_per_section: widths.map((_, i) => nicheHeights[i] ?? 0),
    shelves_per_section: widths.map((_, i) =>
      empty(i) ? 0 : hoods.includes(i) ? 1 : p.shelves_per_section[i] ?? 1),
    drawers_per_section: widths.map((_, i) =>
      empty(i) || hoods.includes(i) ? 0 : p.drawers_per_section[i] ?? 0),
    drawer_zone_per_section: widths.map((_, i) =>
      empty(i) || hoods.includes(i) ? 0 : p.drawer_zone_per_section[i] ?? 0),
    drawer_heights_per_section: [], // сброс: секции пересобраны
    drawers_on_top_per_section: [],
    accessories_per_section: [],
    door_per_section: null,  // авто (над ящиками дверцы нет)
    rods: [],
  };
}

// Объединение расчётов двух рядов гарнитура в один ответ
// rows — какому ряду соответствует каждый ответ (по порядку запросов).
// Ряд проставляется каждой детали: без него секция №2 навесного ряда
// не отличима от секции №2 напольного.
function mergeResponses(
  parts: CalculateResponse[], rows: RowId[],
): CalculateResponse {
  const merged: CalculateResponse = {
    product_name: translate("Кухонный гарнитур"),
    warnings: [],
    geometry: [],
    dimensions: [],
    panels: [],
    fittings: [],
    sheets: [],
    sheets_by_material: {},
    price: {
      price: 0, price_from: 0, price_to: 0, masters: 0,
      currency: translate("сум"),
    },
    estimate: null,
  };
  const rowNames: Record<RowId, string> = {
    base: translate("Напольный"), wall: translate("Навесной"),
  };
  parts.forEach((r, i) => {
    const row = rows[i] ?? "base";
    const tag = parts.length > 1 ? `[${rowNames[row]}] ` : "";
    merged.warnings.push(...r.warnings.map((w) => tag + w));
    merged.geometry.push(...r.geometry.map((b) => ({ ...b, row })));
    // Размеры тоже помечаем рядом: у навесного ряда свои габариты
    merged.dimensions.push(...(r.dimensions ?? []).map((c) => ({ ...c, row })));
    merged.panels.push(...r.panels);
    merged.fittings.push(...r.fittings);
    merged.sheets.push(...r.sheets);
    // Гарнитур = два изделия: цены рядов складываются
    merged.price.price += r.price?.price ?? 0;
    merged.price.price_from += r.price?.price_from ?? 0;
    merged.price.price_to += r.price?.price_to ?? 0;
    merged.price.masters = r.price?.masters ?? merged.price.masters;
    for (const [k, v] of Object.entries(r.sheets_by_material)) {
      merged.sheets_by_material[k] = (merged.sheets_by_material[k] ?? 0) + v;
    }
    // Смета приходит только мастеру — у клиента её попросту нет
    if (r.estimate) {
      merged.estimate ??= {
        items: [], materials: 0, fittings: 0, works: [], works_total: 0,
        cost: 0, margin_pct: 0, margin: 0, total: 0,
      };
      const m = merged.estimate;
      m.items.push(
        ...r.estimate.items.map((it) => ({ ...it, name: tag + it.name })));
      m.works.push(...(r.estimate.works ?? []));
      m.materials += r.estimate.materials;
      m.fittings += r.estimate.fittings;
      m.works_total += r.estimate.works_total ?? 0;
      m.cost += r.estimate.cost ?? 0;
      m.margin += r.estimate.margin ?? 0;
      m.margin_pct = r.estimate.margin_pct ?? 0;
      m.total += r.estimate.total;
    }
  });
  return merged;
}

/**
 * Режимы работы конструктора.
 *
 * `standalone` — как было: своя шапка, своя тема. Так конструктор
 *   открывается по прямому адресу и так его гоняет selfcheck.
 * `embedded` — конструктор стоит внутри сайта: своя шапка ему не нужна,
 *   её роль играет шапка сайта. Тему и язык тоже задаёт сайт.
 * `banner` — витрина на главной: конструктор ВИДЕН, но не трогается
 *   мышью (за ним стоит кнопка «нарисуй себе мебель»). Панель настроек
 *   и футер скрыты — клиент должен увидеть мебель, а не таблицу полей.
 *
 * Правило: ни один режим не удаляет функциональность. Скрытые части
 * возвращаются при раскрытии на весь экран — состояние не теряется,
 * потому что компонент не пересоздаётся.
 */
export interface AppProps {
  // Называется `view`, а не `mode`: `mode` в конструкторе уже занят —
  // им обозначается одиночное изделие или кухонный гарнитур
  view?: "standalone" | "embedded" | "banner";
  // Сайт просит закрыть конструктор (крестик в полноэкранном режиме)
  onExit?: () => void;
}

export default function App({ view = "standalone", onExit }: AppProps = {}) {
  const { t, t2, lang } = useT();
  const embedded = view !== "standalone";
  const banner = view === "banner";
  // Локаль для чисел: у языка площадки свои разделители разрядов
  const numLocale = { ru: "ru-RU", uz: "uz-UZ", tr: "tr-TR",
                      en: "en-US", zh: "zh-CN" }[lang] ?? "ru-RU";
  const [params, setParams] = useState<ProductParams>(DEFAULT_PARAMS);
  // Кухонный гарнитур: составной продукт из двух рядов
  const [kitchenSet, setKitchenSet] = useState<KitchenSetState>(DEFAULT_KITCHEN_SET());
  const [mode, setMode] = useState<"single" | "set">("single");
  const [data, setData] = useState<CalculateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doorsVisible, setDoorsVisible] = useState(true);
  // Двери сразу ВИДНЫ: клиент должен увидеть готовую мебель,
  // а не прозрачный каркас
  const [doorsTransparent, setDoorsTransparent] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  // Открыт ли список советов мастера. Закрыт по умолчанию: клиент
  // пришёл рисовать мебель, а не читать предупреждения
  const [warnOpen, setWarnOpen] = useState(false);
  // Клик мимо списка закрывает его: иначе он висит поверх мебели и
  // мешает ровно тому, ради чего клиент сюда пришёл
  useEffect(() => {
    if (!warnOpen) return;
    const away = (e: PointerEvent) => {
      const box = (e.target as HTMLElement).closest?.(".warn-box");
      if (!box) setWarnOpen(false);
    };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [warnOpen]);
  const abortRef = useRef<AbortController | null>(null);

  // Виртуальная комната и положение мебели в ней
  const [room, setRoom] = useState<RoomState>({ width: 4000, depth: 3200 });
  // Позиции РЯДОВ. Напольный и навесной двигаются НЕЗАВИСИМО:
  // раньше был один placement на оба, и навесной упирался в стену,
  // блокируя напольный.
  const [placements, setPlacements] = useState<Record<RowId, Placement>>({
    base: { x: 0, z: -3200 / 2 + 300, rot: 0 },
    wall: { x: 0, z: -3200 / 2 + 160, rot: 0 },
  });
  // Напольный ряд (и одиночная мебель) — «главный»
  const placement = placements.base;
  const setPlacement = useCallback((p: Placement) => {
    setPlacements((s) => ({ ...s, base: p }));
  }, []);
  const setRowPlacement = useCallback((row: RowId, p: Placement) => {
    setPlacements((s) => ({ ...s, [row]: p }));
  }, []);
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  // Сложность интерфейса: новичок начинает с простого режима
  const [uiMode, setUiMode] = useState<"simple" | "pro">("simple");
  // Дашборд каталога: отдельный экран для админа, клиенту не нужен.
  // Открывается ссылкой #admin — так его не найдут случайно.
  const [admin, setAdmin] = useState(
    () => window.location.hash === "#admin");
  // Секция, выбранная кликом по 3D (простой режим): ряд + номер
  const [selectedSection, setSelectedSection] = useState<SectionRef | null>(null);
  // Угловая (Г-образная) корпусная мебель: шкаф в спальне тоже
  // бывает угловым — крыло вдоль смежной стены
  const [corner, setCorner] = useState({
    on: false, width: 900, side: "left" as "left" | "right",
  });

  // Клик по секции: выбираем её И переключаем настраиваемый ряд —
  // ткнул в навесной шкаф, значит настраиваешь навесной
  const pickSection = useCallback((ref: SectionRef) => {
    setSelectedSection(ref);
    setKitchenSet((s) => (s.edit === ref.row ? s : { ...s, edit: ref.row }));
  }, []);
  // --- Сохранённый проект ---
  // id открытого проекта: пока он есть, «Сохранить» перезаписывает его,
  // а не плодит копии при каждом нажатии
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [projectSaving, setProjectSaving] = useState(false);

  // Угловое крыло Г-образного гарнитура (статичные группы для 3D)
  const [extraGroups, setExtraGroups] =
    useState<{ geometry: CalculateResponse["geometry"]; placement: Placement }[]>([]);

  // Тема применяется через data-атрибут на корне документа
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Язык задаёт САЙТ, а не конструктор: переключили язык в шапке
  // маркетплейса — мебель, размеры и предупреждения меняются следом,
  // без перезагрузки и без второй кнопки языка
  useEffect(() => listenHostLang(), []);

  // --- Авто-встраивание техники: одиночный продукт ---
  useEffect(() => {
    if (mode !== "single" || !isCabinet(params)) return;
    const updated = computeEmbedded(params, placement, appearance);
    if (updated) setParams(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appearance.appliances, appearance.sink, placement, mode,
      isCabinet(params) ? params.width : 0]);

  // --- Авто-встраивание: оба ряда гарнитура ---
  useEffect(() => {
    if (mode !== "set") return;
    const base = kitchenSet.baseOn
      ? computeEmbedded(kitchenSet.base, placements.base, appearance)
      : null;
    const wall = kitchenSet.wallOn
      ? computeEmbedded(kitchenSet.wall, placements.wall, appearance)
      : null;
    if (base || wall) {
      setKitchenSet((s) => ({
        ...s,
        base: base ?? s.base,
        wall: wall ?? s.wall,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appearance.appliances, appearance.sink, placements, mode,
      kitchenSet.base.width, kitchenSet.wall.width,
      kitchenSet.baseOn, kitchenSet.wallOn]);

  // Плита должна стоять ВРОВЕНЬ со столешницей: иначе видна
  // ступенька. Верх столешницы = height ряда + её толщина.
  useEffect(() => {
    if (mode !== "set" && !isCabinet(params)) return;
    const base = mode === "set" ? kitchenSet.base
      : (isCabinet(params) && params.product_type === "kitchen_base"
        ? params : null);
    if (!base) return;
    const surface = base.height + COUNTERTOP_T;
    setAppearance((a) => {
      const i = a.appliances.findIndex((x) => x.type === "stove");
      if (i < 0 || !a.appliances[i].enabled) return a;
      if (Math.abs(a.appliances[i].height - surface) < 2) return a;
      const list = [...a.appliances];
      list[i] = { ...list[i], height: surface };
      return { ...a, appliances: list };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, kitchenSet.base.height,
      isCabinet(params) ? params.height : 0,
      appearance.appliances.find((a) => a.type === "stove")?.enabled]);

  // Каталог материалов/фурнитуры (в будущем — из админки)
  useEffect(() => {
    fetchCatalog().then(setCatalog).catch(() => setCatalog(null));
  }, []);

  // --- Угловой гарнитур: ставим главный ряд в угол и считаем крыло ---
  useEffect(() => {
    if (mode === "set" && !kitchenSet.corner) { setExtraGroups([]); return; }
    if (mode !== "set") return;   // одиночная мебель — свой эффект выше
    const side = kitchenSet.cornerSide;
    // Главный ряд — вдоль задней стены, прижат к углу
    const mainDepth = kitchenSet.base.depth;
    const mainW = kitchenSet.base.width;
    const mainX = side === "left"
      ? -room.width / 2 + mainW / 2
      : room.width / 2 - mainW / 2;
    setPlacements({
      base: { x: Math.round(mainX),
        z: Math.round(-room.depth / 2 + mainDepth / 2), rot: 0 },
      wall: { x: Math.round(mainX),
        z: Math.round(-room.depth / 2 + kitchenSet.wall.depth / 2), rot: 0 },
    });

    // Крыло — перпендикулярно, вдоль боковой стены
    const controller = new AbortController();
    const wingRows: CabinetParams[] = [];
    if (kitchenSet.baseOn) {
      wingRows.push({ ...kitchenSet.base, width: kitchenSet.cornerWidth,
        section_widths: null, niche_sections: [], sink_sections: [] });
    }
    if (kitchenSet.wallOn) {
      wingRows.push({ ...kitchenSet.wall, width: kitchenSet.cornerWidth,
        section_widths: null, niche_sections: [], sink_sections: [] });
    }
    Promise.all(wingRows.map((r) => calculate(r, controller.signal)))
      .then((parts) => {
        const rot = side === "left" ? 90 : 270;
        const wingDepth = kitchenSet.base.depth;
        const px = side === "left"
          ? -room.width / 2 + wingDepth / 2
          : room.width / 2 - wingDepth / 2;
        // Крыло начинается сразу за угловым блоком главного ряда
        const pz = -room.depth / 2 + mainDepth + kitchenSet.cornerWidth / 2;
        setExtraGroups(parts.map((p) => ({
          geometry: p.geometry,
          placement: { x: Math.round(px), z: Math.round(pz),
            rot: rot as Placement["rot"] },
        })));
      })
      .catch(() => { /* ignore */ });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, kitchenSet.corner, kitchenSet.cornerWidth, kitchenSet.cornerSide,
      kitchenSet.baseOn, kitchenSet.wallOn, kitchenSet.base.width,
      kitchenSet.base.depth, room.width, room.depth]);

  // --- Угловое крыло одиночной мебели (шкаф, стеллаж) ---
  useEffect(() => {
    if (mode === "set" || !corner.on || !isCabinet(params)) return;
    const controller = new AbortController();
    // Крыло той же высоты и глубины, но своей ширины
    const wing: CabinetParams = {
      ...params, width: corner.width, sections: 1,
      section_widths: null, shelves_per_section: [3],
      drawers_per_section: [0], drawer_zone_per_section: [0],
      drawer_heights_per_section: [], drawers_on_top_per_section: [],
      accessories_per_section: [], door_per_section: null,
      rods: [], niche_sections: [], sink_sections: [],
      undercounter_sections: [], hood_sections: [],
      niche_height_per_section: [],
    };
    calculate(wing, controller.signal)
      .then((r) => {
        // Главный шкаф — к задней стене в угол, крыло вдоль боковой
        const mainX = corner.side === "left"
          ? -room.width / 2 + params.width / 2 + 5
          : room.width / 2 - params.width / 2 - 5;
        setPlacements((s) => ({
          ...s,
          base: { x: Math.round(mainX),
            z: Math.round(-room.depth / 2 + params.depth / 2), rot: 0 },
        }));
        const px = corner.side === "left"
          ? -room.width / 2 + params.depth / 2
          : room.width / 2 - params.depth / 2;
        const pz = -room.depth / 2 + params.depth + corner.width / 2;
        setExtraGroups([{
          geometry: r.geometry,
          placement: { x: Math.round(px), z: Math.round(pz),
            rot: (corner.side === "left" ? 90 : 270) as Placement["rot"] },
        }]);
      })
      .catch(() => { /* ignore */ });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, corner, isCabinet(params) ? params.width : 0,
      isCabinet(params) ? params.height : 0,
      isCabinet(params) ? params.depth : 0, room.width, room.depth]);

  // Цвет/фото материала в 3D подтягиваются из каталога по выбранному id
  const activeMaterials = mode === "set"
    ? kitchenSet[kitchenSet.edit]
    : params;
  useEffect(() => {
    if (!catalog) return;
    const body = catalog.materials.find(
      (m) => m.id === activeMaterials.body_material);
    const facade = catalog.materials.find(
      (m) => m.id === activeMaterials.facade_material);
    // Столешница: свой материал из каталога (камень/ЛДСП). Без этого
    // она рисовалась «просто серой», как её ни выбирай
    const ctId = "countertop_material" in activeMaterials
      ? (activeMaterials as CabinetParams).countertop_material : null;
    const ct = ctId ? catalog.materials.find((m) => m.id === ctId) : null;
    setAppearance((a) => ({
      ...a,
      bodyColorHex: body?.color_hex ?? a.bodyColorHex,
      facadeColorHex: facade?.color_hex ?? a.facadeColorHex,
      bodyTextureUrl: body?.texture_url ?? null,
      facadeTextureUrl: facade?.texture_url ?? null,
      countertopColorHex: ct?.color_hex ?? body?.color_hex ?? null,
      countertopTextureUrl: ct?.texture_url ?? null,
      countertopStone: ct?.type === "stone",
    }));
  }, [catalog, activeMaterials.body_material, activeMaterials.facade_material,
      (activeMaterials as CabinetParams).countertop_material]);

  // Поворот кнопкой на 90° по часовой
  const rotate = useCallback(() => {
    // Поворачиваем тот ряд, который сейчас настраивается
    const row: RowId = mode === "set" ? kitchenSet.edit : "base";
    setPlacements((s) => ({
      ...s,
      [row]: { ...s[row], rot: ((s[row].rot + 90) % 360) as Placement["rot"] },
    }));
  }, [mode, kitchenSet.edit]);

  // Смена типа мебели: загружаем дефолты типа (материалы сохраняем)
  const changeType = useCallback((t: ProductType) => {
    // Секция прежней мебели больше не существует — снимаем выбор
    setSelectedSection(null);
    setCorner((c) => ({ ...c, on: false }));
    setExtraGroups([]);
    if (t === "kitchen_set") {
      setMode("set");
      return;
    }
    setMode("single");
    setParams((prev) => ({
      ...DEFAULTS[t],
      body_material: prev.body_material,
      facade_material: prev.facade_material,
    }));
  }, []);

  // Пересчёт с дебаунсом при каждом изменении параметров
  useEffect(() => {
    const timer = setTimeout(() => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      // Каждый запрос помечен рядом — метка переезжает в геометрию
      const jobs: { row: RowId; p: ProductParams }[] = mode === "set"
        ? [
            ...(kitchenSet.baseOn
              ? [{ row: "base" as RowId, p: kitchenSet.base }] : []),
            ...(kitchenSet.wallOn
              ? [{ row: "wall" as RowId, p: kitchenSet.wall }] : []),
          ]
        : [{ row: "base" as RowId, p: params }];
      if (jobs.length === 0) {
        setData(null);
        return;
      }
      Promise.all(jobs.map((j) => calculate(j.p, controller.signal)))
        .then((parts) => {
          const rows = jobs.map((j) => j.row);
          setData(parts.length > 1
            ? mergeResponses(parts, rows)
            : { ...parts[0],
                geometry: parts[0].geometry.map(
                  (b) => ({ ...b, row: rows[0] })),
                dimensions: (parts[0].dimensions ?? []).map(
                  (c) => ({ ...c, row: rows[0] })) });
          setError(null);
        })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === "AbortError") return;
          setError(e instanceof Error ? e.message : String(e));
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // lang в зависимостях: названия деталей и предупреждения приходят
    // с сервера, и при смене языка их надо запросить заново — иначе
    // интерфейс уже узбекский, а деталировка ещё русская
  }, [params, mode, kitchenSet, lang]);

  const handlePdf = useCallback(async () => {
    setPdfBusy(true);
    try {
      if (mode === "set") {
        // PDF на каждый включённый ряд гарнитура
        if (kitchenSet.baseOn) await downloadPdf(kitchenSet.base);
        if (kitchenSet.wallOn) await downloadPdf(kitchenSet.wall);
      } else {
        await downloadPdf(params);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPdfBusy(false);
    }
  }, [params, mode, kitchenSet]);

  // --- Проект: собрать всё состояние и сохранить ---
  // Один список полей на сохранение и загрузку живёт в projectScene.ts,
  // здесь только связь с состоянием компонента
  const currentState = useCallback((): ConstructorState => ({
    mode, params, kitchenSet, room, placements, appearance, corner,
    uiMode, doorsVisible, doorsTransparent,
  }), [mode, params, kitchenSet, room, placements, appearance, corner,
      uiMode, doorsVisible, doorsTransparent]);

  const handleSaveProject = useCallback(async (name: string) => {
    setProjectSaving(true);
    try {
      const state = currentState();
      const size = mode === "set" ? kitchenSet.base : params;
      const body = {
        name,
        // Ключ типа и габариты числами: из них собирается подпись на
        // языке того, кто откроет заказ. Мастер в Ташкенте не должен
        // звать переводчика, чтобы понять проект клиента из Китая
        product_type: sceneProductType(state),
        width: size.width, height: size.height, depth: size.depth,
        // Цена-ориентир на момент сохранения — для списка проектов
        // и будущей карточки заказа. Себестоимости здесь нет
        price: data?.price?.price ?? 0,
        scene: buildScene(state) as unknown as Record<string, unknown>,
      };
      const saved = projectId
        ? await updateProject(projectId, body)
        : await createProject(body);
      setProjectId(saved.id);
      setProjectName(saved.name);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProjectSaving(false);
    }
  }, [currentState, data, projectId]);

  const handleOpenProject = useCallback(async (id: string) => {
    try {
      const saved = await loadProject(id);
      const next = applyScene(saved.scene, currentState());
      // Порядок важен: сначала габариты комнаты и вид, потом изделие —
      // авто-встраивание техники считается от placement и комнаты
      setRoom(next.room);
      setPlacements(next.placements);
      setAppearance(next.appearance);
      setCorner(next.corner);
      setUiMode(next.uiMode);
      setDoorsVisible(next.doorsVisible);
      setDoorsTransparent(next.doorsTransparent);
      setKitchenSet(next.kitchenSet);
      setMode(next.mode);
      setParams(next.params);
      // Выбранная секция относится к прежнему изделию — сбрасываем,
      // иначе подсветится секция, которой в открытом проекте нет
      setSelectedSection(null);
      setProjectId(saved.id);
      setProjectName(saved.name);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [currentState]);

  const forgetProject = useCallback((id: string) => {
    setProjectId((cur) => (cur === id ? null : cur));
    setProjectName(null);
  }, []);

  return (
    <div className={`app${embedded ? " app-embedded" : ""}`
      + `${banner ? " app-banner" : ""}`}>
      {/* Своя шапка — только в автономном режиме. Внутри сайта её роль
          играет шапка сайта, две шапки подряд читаются как ошибка */}
      {!embedded && (
        <header>
          <h1>{t("Конструктор мебели")}</h1>
          <span className="subtitle">
            {projectName ? `${projectName} · ` : ""}{data?.product_name ?? ""}
          </span>
          {!admin && (
            <ProjectsBar
              title={projectName ?? sceneTitle(currentState())}
              currentId={projectId}
              saving={projectSaving}
              onSave={(name) => void handleSaveProject(name)}
              onOpen={(id) => void handleOpenProject(id)}
              onForget={forgetProject}
            />
          )}
          <button className="theme-btn"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            title={t("Переключить тему")}>
            {theme === "light" ? "🌙" : "☀️"}
          </button>
          {admin && (
            <button className="theme-btn" title={t("Закрыть каталог")}
              onClick={() => { setAdmin(false); window.location.hash = ""; }}>
              ← {t("Конструктор мебели")}
            </button>
          )}
        </header>
      )}
      {/* Полоса конструктора внутри сайта: название проекта, сохранение
          и выход. Всё, что было в шапке, кроме темы — её держит сайт */}
      {embedded && !banner && (
        <div className="embed-bar">
          <span className="subtitle">
            {projectName ? `${projectName} · ` : ""}{data?.product_name ?? ""}
          </span>
          <ProjectsBar
            title={projectName ?? sceneTitle(currentState())}
            currentId={projectId}
            saving={projectSaving}
            onSave={(name) => void handleSaveProject(name)}
            onOpen={(id) => void handleOpenProject(id)}
            onForget={forgetProject}
          />
          {onExit && (
            <button className="theme-btn embed-close" onClick={onExit}
              title={t("Свернуть конструктор")}>✕</button>
          )}
        </div>
      )}
      {admin ? (
        <main className="admin-main">
          <AdminPanel onClose={() => {
            setAdmin(false);
            window.location.hash = "";
            // Каталог мог измениться — перечитываем, чтобы в
            // конструкторе сразу появились новые декоры
            void fetchCatalog().then(setCatalog).catch(() => {});
          }} />
        </main>
      ) : (
      <main>
        {/* В режиме витрины панель настроек скрыта: на главной клиент
            должен увидеть МЕБЕЛЬ, а не таблицу полей. При раскрытии на
            весь экран панель возвращается — компонент тот же, состояние
            не потеряно */}
        {!banner && (
        <ParamsPanel
          params={params}
          onChange={setParams}
          mode={mode}
          kitchenSet={kitchenSet}
          onKitchenSetChange={setKitchenSet}
          doorsVisible={doorsVisible}
          setDoorsVisible={setDoorsVisible}
          doorsTransparent={doorsTransparent}
          setDoorsTransparent={setDoorsTransparent}
          room={room}
          onRoomChange={setRoom}
          onRotate={rotate}
          appearance={appearance}
          onAppearanceChange={setAppearance}
          catalog={catalog}
          onTypeChange={changeType}
          uiMode={uiMode}
          onUiModeChange={setUiMode}
          selectedSection={selectedSection}
          onSelectSection={setSelectedSection}
          corner={corner}
          onCornerChange={setCorner}
        />
        )}
        <div className="center">
          {error && <div className="error">{error}</div>}
          {/* ПРЕДУПРЕЖДЕНИЯ ЗДЕСЬ БОЛЬШЕ НЕ ЖИВУТ (правка автор проекта).
              Раньше они лежали полосой над сценой, и чем их больше,
              тем ниже уезжал конструктор: на кухне с двумя рядами
              список из восьми строк съедал треть экрана. Теперь они
              собраны в кнопку «!» у цены — счётчик видно всегда,
              текст открывается по нажатию */}
          {data && (
            <Scene
              geometry={data.geometry}
              dimensions={data.dimensions}
              doorsVisible={doorsVisible}
              doorsTransparent={doorsTransparent}
              room={room}
              placements={placements}
              onRowPlacementChange={setRowPlacement}
              appearance={appearance}
              onAppliancesChange={(appliances) =>
                setAppearance((a) => ({ ...a, appliances }))}
              onSinkChange={(sink) => setAppearance((a) => ({ ...a, sink }))}
              extraGroups={extraGroups}
              selectedSection={selectedSection}
              // Витрина на главной стоит неподвижно: камера не «наезжает»
              // сама, панель видов скрыта. Двигается только то, что
              // двигает человек
              still={banner}
              onPickSection={uiMode === "simple" ? pickSection : undefined}
              onAppearanceChange={setAppearance}
              onFacadeModeChange={(visible, transparent) => {
                setDoorsVisible(visible);
                setDoorsTransparent(transparent);
              }}
            />
          )}
        </div>
        {/* Смета убрана из конструктора: полный список материалов
            клиент получает в PDF после покупки. Здесь — только итог. */}
      </main>
      )}
      {/* Цену и кнопку PDF на витрине не показываем: цена без разбора
          того, что заказано, только пугает. Она появится, когда клиент
          откроет конструктор и что-то нарисует */}
      {!admin && data && !banner && (
        <footer className="price-bar">
          {/* Показываем ЦЕНУ, а не себестоимость: в неё уже входят
              работы цеха и наценка предприятия */}
          {/* Клиент видит ЦЕНУ, а не себестоимость: разбор «листы +
              работа» обесценивает труд мастера и ведёт к торгу */}
          <span title={data.price.masters > 1
            ? t2("Предложений мастеров: {n}", { n: data.price.masters })
            : t("Ориентировочная цена площадки")}>
            {t(data.price.masters > 1 ? "Цена от мастеров" : "Цена изделия")}
          </span>
          <b>
            {/* Разделители разрядов по языку: 5 300 000 в Ташкенте и
                5,300,000 в англоязычном интерфейсе читаются по-разному */}
            {data.price.price_from !== data.price.price_to
              ? `${data.price.price_from.toLocaleString(numLocale)} — `
                + `${data.price.price_to.toLocaleString(numLocale)} ${t("сум")}`
              : `${data.price.price.toLocaleString(numLocale)} ${t("сум")}`}
          </b>
          {data.estimate && (
            <span className="master-cost"
              title={t("Видно только вам как мастеру")}>
              {t("себестоимость")} {data.estimate.cost.toLocaleString(numLocale)}
            </span>
          )}
          {/* СОВЕТЫ МАСТЕРА. Это не ошибки: мебель считается и
              заказывается с ними. Но полка, которая провиснет, —
              это возврат и потерянные деньги, поэтому прятать их
              совсем нельзя. Счётчик на кнопке виден всегда, а место
              на экране занимает кнопка, а не восемь строк */}
          {data.warnings.length > 0 && (
            <div className="warn-box">
              <button type="button"
                className={`warn-btn${warnOpen ? " active" : ""}`}
                onClick={() => setWarnOpen((v) => !v)}
                title={t("Советы мастера")}>
                <span className="warn-sign" aria-hidden="true">!</span>
                {data.warnings.length}
              </button>
              {warnOpen && (
                <div className="warn-drop">
                  <div className="warn-head">
                    <b>{t("Советы мастера")}</b>
                    <button type="button" className="warn-close"
                      onClick={() => setWarnOpen(false)}
                      title={t("Закрыть")}>✕</button>
                  </div>
                  {data.warnings.map((w, i) => (
                    <div key={i} className="warn-item">⚠ {w}</div>
                  ))}
                </div>
              )}
            </div>
          )}
          <button className="pdf-btn footer-pdf" onClick={handlePdf}
            disabled={pdfBusy}>
            {t(pdfBusy ? "Генерация..." : "Скачать PDF-документацию")}
          </button>
        </footer>
      )}
    </div>
  );
}
