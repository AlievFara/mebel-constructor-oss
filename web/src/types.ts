// Типы, зеркалящие API (api/main.py)

export interface RodSpec {
  section: number;
  below_shelf: number; // 0 = под крышей, k = под k-й полкой снизу
  // Ручная высота оси штанги от пола, мм. Задана — главнее below_shelf.
  // В гардеробной в одной секции висят две-три штанги на разной высоте.
  y?: number | null;
}

export type CabinetType =
  | "wardrobe" | "dresser" | "trumo" | "kitchen_base" | "kitchen_wall"
  | "shelving" | "wardrobe_system";
export type TableType =
  | "table_dining" | "bar_counter" | "stool" | "chair"
  | "office_desk" | "computer_desk";
// kitchen_set — составной тип фронта: напольный + навесной ряды
// считаются двумя запросами к ядру и рисуются вместе
export type ProductType = CabinetType | TableType | "kitchen_set";

export interface KitchenSetState {
  baseOn: boolean;
  wallOn: boolean;
  base: CabinetParams;  // product_type = kitchen_base
  wall: CabinetParams;  // product_type = kitchen_wall
  edit: "base" | "wall"; // какой ряд сейчас настраивается
  // Угловой (Г-образный) гарнитур: перпендикулярное крыло у смежной стены
  corner: boolean;
  cornerWidth: number;   // длина крыла вдоль перпендикулярной стены, мм
  cornerSide: "left" | "right"; // с какой стороны угол
}

export interface CabinetParams {
  product_type: CabinetType;
  width: number;
  height: number;
  depth: number;
  sections: number;
  shelves_per_section: number[];
  section_widths: number[] | null;
  rods: RodSpec[];
  drawers_per_section: number[];
  drawer_zone_per_section: number[];  // высота зоны ящиков в секции, мм (0=авто)
  // Индивидуальные высоты фасадов ящиков: [] = равные (авто)
  drawer_heights_per_section: number[][];
  // Ящики вверху секции (дверца снизу): [] = все внизу
  drawers_on_top_per_section: boolean[];
  door_per_section: boolean[] | null; // дверца в верхней зоне секции
  doors: number;                      // устарело, оставлено для совместимости
  base_height: number;
  body_material: string;   // id из каталога
  facade_material: string; // id из каталога
  worklight: boolean;      // LED-подсветка (навесные кухонные)
  mirror_shape: "rect" | "oval" | "arch" | "round";   // трюмо
  // Вид фасада (тренд 2026) и механизм открывания
  facade_kind:
    | "solid" | "glass" | "mirror"      // безрамочные
    | "frame" | "frame_glass" | "lattice"; // классика: рамка + вставка
  // swing распашной · lift вверх (верхняя зона) · drop вниз
  // (нижняя зона) · sliding купе (весь корпус)
  open_kind: "swing" | "lift" | "drop" | "sliding";
  // Отделка фасада: на раскрой не влияет, на цену — да
  // slatted — реечный фасад (фрезеровка, не раскрой)
  facade_finish: "plain" | "patina" | "gloss" | "slatted";
  // Раскладка витража: переплёт делит стекло на ячейки
  glass_grid: {
    cols: number; rows: number; arch: boolean;
    // Рисунок переплёта: прямая сетка — модерн, дуги и готика — классика
    style: "grid" | "arch" | "hourglass" | "cross_arcs" | "gothic" | "diamond";
  };
  // Карниз сверху и пилястры между секциями — ПОГОНАЖ, не раскрой
  cornice: "none" | "simple" | "carved" | "dentil";
  pilasters: boolean;
  // Механизм открывания ПО СЕКЦИЯМ (null = у всех open_kind)
  open_kind_per_section: ("swing" | "lift" | "drop")[] | null;
  // Цвет алюминиевого профиля вокруг стекла
  frame_color: "none" | "silver" | "black" | "gold";
  // Секции с радиусными угловыми полками (открытый скруглённый модуль)
  corner_shelf_sections: number[];
  // Секции-карго: выкатной стоячий модуль (бутылочница, специи)
  cargo_sections: number[];
  // Узор решётчатой вставки фасада
  lattice_pattern: "mesh" | "diagonal" | "slats" | "rattan";
  // Классический декор
  facade_decor: "none" | "rosette" | "cartouche" | "carving";
  pilaster_style: "plain" | "fluted" | "carved";
  hood_portal: boolean;
  // Стекло и формы
  glass_tint: "clear" | "bronze" | "graphite" | "matte";
  curved_facade_sections: number[];
  sliding_dividers: number;
  // Отдельный материал столешницы (null = как корпус)
  countertop_material: string | null;
  mirror_width: number | null;     // null = 70% ширины корпуса
  mirror_height: number;
  niche_sections: number[];        // секции-ниши под встроенную технику
  sink_sections: number[];         // секции под мойку (без полок/ящиков)
  // Наполнение каждой секции: id из каталога (сушилка, карго, брючница)
  accessories_per_section: string[][];
  // Высота установки наполнения от пола, мм. Ключ: "секция:id".
  // Пусто = авто по эргономике. Пользователь может подвинуть сам.
  accessory_y: Record<string, number>;
  // Техника под столешницу (посудомойка, стиралка): столешница цела
  undercounter_sections: number[];
  // Высота проёма ниши по секциям (0 = на всю высоту секции).
  // Если задана — над техникой строится антресоль
  niche_height_per_section: number[];
  // Навесные секции со встроенной вытяжкой
  hood_sections: number[];
  hood_height: number;
  // Гардеробная: своя глубина каждой секции, мм ([] = все p.depth)
  depth_per_section: number[];
  // Подсветка КАЖДОЙ полки секции (не одна лента на секцию)
  led_shelves_per_section: boolean[];
  // Ящики без фасада (открытый короб)
  open_drawers_per_section: boolean[];
}

export interface TableParams {
  product_type: TableType;
  width: number;
  depth: number;
  height: number;
  body_material: string;
  facade_material: string;
  // Встроенная тумба (офисный/компьютерный стол), висит под столешницей
  pedestal: "none" | "left" | "right";
  pedestal_width: number;
  pedestal_height: number;
  pedestal_drawers: number;
  // Дверца тумбы: занимает свободную зону над ящиками (ящики её
  // не выгоняют — то же правило, что в корпусной мебели)
  pedestal_door: boolean;
  keyboard_tray: boolean; // только компьютерный стол
}

export type ProductParams = CabinetParams | TableParams;

export const CABINET_TYPES: CabinetType[] = [
  "wardrobe", "dresser", "trumo", "kitchen_base", "kitchen_wall", "shelving",
  "wardrobe_system",
];

export function isCabinet(p: ProductParams): p is CabinetParams {
  return (CABINET_TYPES as string[]).includes(p.product_type);
}

// --- Каталог (в будущем наполняется из админ-панели) ---

export interface CatalogMaterial {
  id: string;
  name: string;
  type: "ldsp" | "hdf" | "mdf" | "stone";
  thickness: number;
  sheet_length: number;
  sheet_width: number;
  price_per_sheet: number;
  color_hex: string;
  texture_url: string | null;
}

// Позиция прайса фурнитуры (правится в дашборде)
export interface CatalogFitting {
  id: string;
  name: string;
  price_per_unit: number;
  unit: string;
}

export interface CatalogOption {
  id: string;
  name: string;
  color_hex: string;
}

// Наполнение секции: ставится внутрь и идёт в смету отдельной строкой
export interface CatalogAccessory {
  id: string;
  name: string;
  hint: string;
  icon: string;
  zone: "under_top" | "shelf" | "drawer" | "pullout" | "door";
  price: number;
  unit: string;
  product_types: string[];
  min_width: number;
  max_width: number;
  min_height: number;
  needs_drawer: boolean;
  // Эргономика: высота установки от пола и габарит по вертикали
  mount_y: number;
  height: number;
}

// Производственный параметр цеха: описание для дашборда
export interface SettingSpec {
  key: string;
  title: string;
  hint: string;
  group: string;
  unit: string;
  minimum: number;
  maximum: number;
}

export interface Catalog {
  materials: CatalogMaterial[];
  accessories: CatalogAccessory[];
  handle_models: CatalogOption[];
  handle_finishes: CatalogOption[];
}

// Ряд кухонного гарнитура. Одиночная мебель считается "base".
export type RowId = "base" | "wall";

// Выбранная секция: ряд + номер. Без ряда средняя секция навесного
// шкафа выбиралась бы заодно с напольным — это разные секции.
export interface SectionRef {
  row: RowId;
  section: number;
}

export type BoxType =
  | "panel" | "door" | "back" | "base" | "rod"
  | "drawer" | "top" | "mirror" | "light" | "sink" | "accessory"
  | "zone" | "trim";

// --- Бытовая техника (виртуальная, для проектирования мебели под неё) ---

export type ApplianceType =
  | "fridge" | "stove" | "hood" | "dishwasher" | "washer";

export interface ApplianceState {
  type: ApplianceType;
  enabled: boolean;
  width: number;   // мм
  height: number;
  depth: number;
  x: number;       // позиция в комнате, мм от центра
  z: number;
  mountY: number;  // высота от пола (вытяжка висит, остальные 0)
  color: string;   // цвет техники — можно подобрать мебель под неё
  // Поворот вокруг вертикальной оси, град. У противоположной стены
  // технику надо развернуть лицом в комнату
  rot: 0 | 90 | 180 | 270;
}

// Мойка со смесителем: ставится на столешницу, передвигается.
// Под ней всегда пустая секция без полок/ящиков (правило).
export interface SinkState {
  enabled: boolean;
  width: number;   // мм (размер секции зависит от мойки)
  depth: number;
  x: number;
  z: number;
}

export interface Box3D {
  name: string;
  type: BoxType;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  // Для распашных — сторона петель; для купе — плоскость полотна
  hinge?: "left" | "right" | "front" | "back" | null;
  shape?: "rect" | "oval" | "arch" | "round" | null; // зеркало
  section?: number | null;         // номер секции (клик по 3D)
  kind?: string | null;            // id наполнения (сушилка, корзина...)
  // Номер ящика, ВНУТРИ которого лежит наполнение (лоток, разделитель).
  // Такой элемент выезжает вместе с ящиком.
  in_drawer?: number | null;
  // Ряд гарнитура, которому принадлежит деталь: "base" (напольный)
  // или "wall" (навесной). У одиночной мебели — "base".
  row?: RowId;
}

// Размерная цепочка чертежа: считается в ядре, рисуется и в 3D,
// и в PDF — цифры обязаны совпадать до миллиметра
export interface DimSegment {
  start: number;
  size: number;
  label: string;
}

export interface DimChain {
  axis: "x" | "y" | "z";
  level: number;              // 0 — вплотную, 1 — следующей строкой
  section?: number | null;    // цепочка ярусов конкретной секции
  segments: DimSegment[];
  row?: RowId | null;
}

export interface PanelOut {
  name: string;
  material: string;
  length: number;
  width: number;
  saw_length: number;
  saw_width: number;
  quantity: number;
  edges: string;
}

export interface FittingOut {
  name: string;
  quantity: number;
  unit: string;
}

export interface SheetOut {
  material: string;
  used_pct: number;
}

export interface EstimateItem {
  name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  cost: number;
}

export interface EstimateOut {
  items: EstimateItem[];
  materials: number;
  fittings: number;
  // Работы цеха: распил, кромление, присадка, сборка, доставка
  works: EstimateItem[];
  works_total: number;
  cost: number;        // себестоимость: материалы + фурнитура + работы
  margin_pct: number;
  margin: number;
  total: number;       // цена для клиента
}

// Виртуальная комната (мм)
export interface RoomState {
  width: number;  // по X
  depth: number;  // по Z
}

// Положение шкафа в комнате (мм, центр основания; rot по часовой)
export interface Placement {
  x: number;
  z: number;
  rot: 0 | 90 | 180 | 270;
}

// --- Внешний вид (обрабатывается только на фронте) ---

export type HandleModel =
  | "skoba" | "railing" | "knob" | "profile" | "edge" | "shell";
export type HandleFinish =
  | "chrome" | "nickel" | "black" | "brass" | "bronze" | "gold" | "white";
export type FloorType = "board" | "parquet" | "tile" | "laminate";
export type LampType = "none" | "pendant" | "plate";
export type WallSide = "back" | "front" | "left" | "right";

export interface LampState {
  type: LampType;
  x: number;      // мм от центра комнаты
  z: number;
  size: number;   // диаметр, мм
  height: number; // подвесная: высота НИЗА люстры от пола, мм
}

export interface WindowState {
  enabled: boolean;
  wall: WallSide;
  width: number;   // мм
  height: number;
  offsetH: number; // смещение по горизонтали от центра стены, мм
  offsetV: number; // высота низа окна от пола, мм
}

// Дверь в комнату: проём в стене со створкой и наличником
export interface DoorwayState {
  enabled: boolean;
  wall: WallSide;
  width: number;   // мм, стандарт 800-900
  height: number;  // мм, стандарт 2000-2100
  offsetH: number; // смещение по горизонтали от центра стены
  open: number;    // 0..1 — насколько открыта створка
  hinge: "left" | "right";
}

// Телевизор на стене: габариты из диагонали (16:9 + рамка)
export interface TvState {
  enabled: boolean;
  wall: WallSide;
  diagonal: number; // дюймы: 24/32/43/50/55/65/75
  offsetH: number;  // мм от центра стены
  height: number;   // мм, центр экрана от пола
}

// Внутренний блок кондиционера (стандартный сплит 800x300x230)
export interface AcState {
  enabled: boolean;
  wall: WallSide;
  offsetH: number;
}

export interface Appearance {
  // Цвета корпуса/фасада приходят из каталога по выбранному материалу
  bodyColorHex: string;
  facadeColorHex: string;
  bodyTextureUrl: string | null;
  facadeTextureUrl: string | null;
  // Кастомные цвета: null = цвет из каталога/пресета.
  // Тип материала и цвет выбираются ОТДЕЛЬНО (доска и столешница тоже)
  bodyColorOverride: string | null;
  facadeColorOverride: string | null;
  countertopColor: string | null;
  // Цвет и фактура столешницы из ВЫБРАННОГО материала каталога.
  // countertopColor (кастом) перекрывает их
  countertopColorHex: string | null;
  countertopTextureUrl: string | null;
  countertopStone: boolean;   // камень полируют — он глаже ЛДСП
  handleModel: HandleModel;
  handleFinish: HandleFinish;
  handleColor: string | null; // кастомный цвет ручек поверх finish
  wallColor: string;
  floorType: FloorType;
  floorTint: string;
  lamp: LampState;
  windows: WindowState[]; // до 3 окон, каждое со своими настройками
  doorway: DoorwayState;  // входная дверь комнаты
  tv: TvState;
  ac: AcState;
  doorOpen: number; // 0..1 — насколько открыты двери
  appliances: ApplianceState[];
  sink: SinkState;
  secondRow: boolean; // кухня: превью второго ряда (навесной/напольный)
}

// Цена на витрине: клиент видит итог и вилку по мастерам,
// себестоимость ему не показывается принципиально
export interface PublicPrice {
  price: number;
  price_from: number;
  price_to: number;
  masters: number;
  currency: string;
}

// Профиль мастера площадки
export interface MasterProfile {
  id: string;
  master_name: string;
  active: boolean;
  city: string;
  rates: Record<string, number>;
}

export interface CalculateResponse {
  product_name: string;
  warnings: string[]; // советы по правилам мебелестроения
  geometry: Box3D[];
  dimensions: DimChain[];
  panels: PanelOut[];
  fittings: FittingOut[];
  sheets: SheetOut[];
  sheets_by_material: Record<string, number>;
  price: PublicPrice;
  // Полная смета приходит ТОЛЬКО мастеру (X-Master-Profile)
  estimate: EstimateOut | null;
}
