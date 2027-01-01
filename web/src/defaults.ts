// Дефолты и диапазоны размеров для каждого типа мебели.
// Диапазоны зеркалят ограничения ядра (core/models).
import type {
  CabinetParams,
  KitchenSetState,
  ProductParams,
  ProductType,
  TableParams,
} from "./types";

export interface SizeRange {
  width: [number, number];
  height: [number, number];
  depth: [number, number];
}

// Дефолт кухонного гарнитура: оба ряда одной ширины
export const DEFAULT_KITCHEN_SET = (): KitchenSetState => ({
  baseOn: true,
  wallOn: true,
  edit: "base",
  base: {
    product_type: "kitchen_base", width: 2400, height: 812, depth: 560,
    sections: 3, shelves_per_section: [1, 0, 1], section_widths: null,
    rods: [], drawers_per_section: [0, 3, 0],
    drawer_zone_per_section: [0, 0, 0], drawer_heights_per_section: [],
    drawers_on_top_per_section: [],
    door_per_section: null,
    doors: 2, base_height: 100,
    body_material: "ldsp_sonoma", facade_material: "ldsp_white",
    worklight: false, facade_kind: "solid", open_kind: "swing",
    mirror_shape: "rect", mirror_width: null,
    mirror_height: 800, niche_sections: [], sink_sections: [], accessories_per_section: [], accessory_y: {},
    undercounter_sections: [], hood_sections: [], hood_height: 350,
    niche_height_per_section: [],
    depth_per_section: [], led_shelves_per_section: [],
    open_drawers_per_section: [],
    facade_finish: "plain",
    glass_grid: { cols: 1, rows: 1, arch: false, style: "grid" },
    cornice: "none", pilasters: false,
    open_kind_per_section: null, frame_color: "none",
    corner_shelf_sections: [], countertop_material: null,
    cargo_sections: [], lattice_pattern: "mesh",
    facade_decor: "none", pilaster_style: "plain", hood_portal: false,
    glass_tint: "clear", curved_facade_sections: [], sliding_dividers: 0,
  },
  wall: {
    product_type: "kitchen_wall", width: 2400, height: 700, depth: 320,
    sections: 3, shelves_per_section: [1, 1, 1], section_widths: null,
    rods: [], drawers_per_section: [0, 0, 0],
    drawer_zone_per_section: [0, 0, 0], drawer_heights_per_section: [],
    drawers_on_top_per_section: [],
    door_per_section: null,
    doors: 3, base_height: 0,
    body_material: "ldsp_sonoma", facade_material: "ldsp_white",
    worklight: true, facade_kind: "solid", open_kind: "swing",
    mirror_shape: "rect", mirror_width: null,
    mirror_height: 800, niche_sections: [], sink_sections: [], accessories_per_section: [], accessory_y: {},
    undercounter_sections: [], hood_sections: [], hood_height: 350,
    niche_height_per_section: [],
    depth_per_section: [], led_shelves_per_section: [],
    open_drawers_per_section: [],
    facade_finish: "plain",
    glass_grid: { cols: 1, rows: 1, arch: false, style: "grid" },
    cornice: "none", pilasters: false,
    open_kind_per_section: null, frame_color: "none",
    corner_shelf_sections: [], countertop_material: null,
    cargo_sections: [], lattice_pattern: "mesh",
    facade_decor: "none", pilaster_style: "plain", hood_portal: false,
    glass_tint: "clear", curved_facade_sections: [], sliding_dividers: 0,
  },
  corner: false,
  cornerWidth: 1200,
  cornerSide: "left",
});

export const SIZE_RANGES: Record<ProductType, SizeRange> = {
  // Ширина до 8000: длиннее листа — конструктор сам режет панели
  // на части и добавляет материал
  wardrobe: { width: [400, 8000], height: [1000, 2700], depth: [300, 800] },
  dresser: { width: [300, 2400], height: [350, 1200], depth: [300, 600] },
  trumo: { width: [400, 1600], height: [350, 1000], depth: [300, 550] },
  kitchen_base: { width: [300, 8000], height: [700, 950], depth: [450, 700] },
  kitchen_wall: { width: [300, 8000], height: [350, 1000], depth: [300, 400] },
  kitchen_set: { width: [300, 8000], height: [700, 950], depth: [450, 700] },
  shelving: { width: [300, 4000], height: [700, 2700], depth: [300, 500] },
  // Гардеробная: стойки до потолка, глубина под плечики (от 500мм)
  wardrobe_system: { width: [600, 6000], height: [1200, 2700], depth: [350, 800] },
  table_dining: { width: [800, 2400], height: [700, 800], depth: [600, 1100] },
  bar_counter: { width: [900, 3000], height: [1000, 1250], depth: [350, 700] },
  stool: { width: [300, 500], height: [400, 500], depth: [300, 500] },
  chair: { width: [350, 500], height: [420, 500], depth: [350, 500] },
  office_desk: { width: [800, 2200], height: [720, 760], depth: [450, 900] },
  computer_desk: { width: [800, 1600], height: [720, 760], depth: [500, 800] },
};

const cabinet = (over: Partial<CabinetParams>): CabinetParams => {
  const p: CabinetParams = {
    product_type: "wardrobe",
    width: 2000, height: 2400, depth: 600,
    sections: 3,
    shelves_per_section: [1, 5, 5],
    section_widths: null,
    rods: [],
    drawers_per_section: [0, 0, 0],
    drawer_zone_per_section: [0, 0, 0],
    drawer_heights_per_section: [], drawers_on_top_per_section: [],
    door_per_section: null,
    doors: 3,
    base_height: 80,
    body_material: "ldsp_sonoma",
    facade_material: "ldsp_white",
    worklight: false,
    facade_kind: "solid",
    open_kind: "swing",
    mirror_shape: "rect",
    mirror_width: null,
    mirror_height: 800,
    niche_sections: [],
    sink_sections: [],
    accessories_per_section: [], accessory_y: {},
    undercounter_sections: [], hood_sections: [], hood_height: 350,
    niche_height_per_section: [],
    depth_per_section: [], led_shelves_per_section: [],
    open_drawers_per_section: [],
    facade_finish: "plain",
    glass_grid: { cols: 1, rows: 1, arch: false, style: "grid" },
    cornice: "none", pilasters: false,
    open_kind_per_section: null, frame_color: "none",
    corner_shelf_sections: [], countertop_material: null,
    cargo_sections: [], lattice_pattern: "mesh",
    facade_decor: "none", pilaster_style: "plain", hood_portal: false,
    glass_tint: "clear", curved_facade_sections: [], sliding_dividers: 0,
    ...over,
  };
  // Нормализуем длины per-section массивов под число секций
  const fix = (a: number[], fill: number) => {
    const r = [...a];
    while (r.length < p.sections) r.push(fill);
    r.length = p.sections;
    return r;
  };
  p.shelves_per_section = fix(p.shelves_per_section, 1);
  p.drawers_per_section = fix(p.drawers_per_section, 0);
  p.drawer_zone_per_section = fix(p.drawer_zone_per_section, 0);
  return p;
};

// Габариты ТВ по диагонали (16:9 + рамка), мм
export const TV_SIZES: Record<number, { w: number; h: number }> = {
  24: { w: 560, h: 340 },
  32: { w: 730, h: 440 },
  43: { w: 970, h: 580 },
  50: { w: 1120, h: 660 },
  55: { w: 1240, h: 730 },
  65: { w: 1460, h: 850 },
  75: { w: 1680, h: 970 },
};

export const AC_SIZE = { w: 800, h: 300, d: 230 }; // стандартный сплит

// Пресеты бытовой техники (габариты типовые, пользователь подгоняет под свою)
export const APPLIANCE_PRESETS: Record<string, {
  label: string; width: number; height: number; depth: number;
  mountY: number; color: string;
}> = {
  fridge: { label: "Холодильник", width: 600, height: 1850, depth: 650, mountY: 0, color: "#e8ebee" },
  stove: { label: "Плита", width: 600, height: 850, depth: 600, mountY: 0, color: "#d7dbdf" },
  // Встраиваемая: корпус 300мм прячется в навесной шкаф,
  // низ на 650мм над столешницей (стандарт для электроплиты)
  hood: { label: "Вытяжка", width: 600, height: 300, depth: 320, mountY: 1550, color: "#d7dbdf" },
  dishwasher: { label: "Посудомойка", width: 600, height: 850, depth: 600, mountY: 0, color: "#d7dbdf" },
  washer: { label: "Стиральная машина", width: 600, height: 850, depth: 600, mountY: 0, color: "#f2f4f5" },
};

const table = (over: Partial<TableParams>): TableParams => ({
  product_type: "table_dining",
  width: 1600, depth: 900, height: 750,
  body_material: "ldsp_sonoma",
  facade_material: "ldsp_white",
  pedestal: "none",
  pedestal_width: 400,
  pedestal_height: 450,
  pedestal_drawers: 2,
  pedestal_door: false,
  keyboard_tray: false,
  ...over,
});

export const DEFAULTS: Record<ProductType, ProductParams> = {
  // kitchen_set — составной: реальные параметры в DEFAULT_KITCHEN_SET,
  // эта запись — заглушка для унификации типов
  kitchen_set: cabinet({
    product_type: "kitchen_base", width: 2400, height: 812, depth: 560,
    sections: 3, shelves_per_section: [1, 0, 1], section_widths: null,
    drawers_per_section: [0, 3, 0], doors: 2, base_height: 100,
  }),
  wardrobe: cabinet({ rods: [{ section: 0, below_shelf: 1 }] }),
  dresser: cabinet({
    product_type: "dresser", width: 1200, height: 800, depth: 450,
    sections: 2, shelves_per_section: [0, 1], section_widths: null,
    drawers_per_section: [2, 0], doors: 1, base_height: 60,
  }),
  trumo: cabinet({
    product_type: "trumo", width: 1000, height: 750, depth: 400,
    sections: 2, shelves_per_section: [0, 0], section_widths: null,
    drawers_per_section: [2, 2], doors: 0, base_height: 60,
  }),
  kitchen_base: cabinet({
    product_type: "kitchen_base", width: 1200, height: 812, depth: 560,
    sections: 2, shelves_per_section: [1, 0], section_widths: null,
    drawers_per_section: [0, 3], doors: 1, base_height: 100,
  }),
  kitchen_wall: cabinet({
    product_type: "kitchen_wall", width: 800, height: 700, depth: 320,
    sections: 1, shelves_per_section: [2], section_widths: null,
    drawers_per_section: [0], doors: 1, base_height: 0,
  }),
  shelving: cabinet({
    product_type: "shelving", width: 1200, height: 1900, depth: 350,
    sections: 3, shelves_per_section: [4, 4, 4], section_widths: null,
    drawers_per_section: [0, 0, 0], doors: 0, base_height: 60,
  }),
  // Гардеробная: открытая система, секции разной глубины,
  // две штанги в первой секции (длинная + короткая одежда)
  wardrobe_system: cabinet({
    product_type: "wardrobe_system", width: 2400, height: 2400, depth: 600,
    sections: 3, shelves_per_section: [1, 5, 2], section_widths: null,
    drawers_per_section: [0, 0, 2], doors: 0, base_height: 80,
    depth_per_section: [600, 400, 600],
    led_shelves_per_section: [true, true, true],
    open_drawers_per_section: [false, false, true],
    rods: [{ section: 0, below_shelf: 0, y: 1000 },
           { section: 0, below_shelf: 0, y: 1950 }],
  }),
  table_dining: table({}),
  bar_counter: table({
    product_type: "bar_counter", width: 1800, depth: 500, height: 1150,
  }),
  stool: table({ product_type: "stool", width: 400, depth: 400, height: 450 }),
  chair: table({ product_type: "chair", width: 420, depth: 420, height: 450 }),
  office_desk: table({
    product_type: "office_desk", width: 1400, depth: 700, height: 750,
    pedestal: "right",
  }),
  // Оставлен для совместимости: в UI объединён с office_desk
  computer_desk: table({
    product_type: "computer_desk", width: 1200, depth: 600, height: 750,
    pedestal: "right", keyboard_tray: true, pedestal_height: 520,
  }),
};

// Вкладки-комнаты и мебель в них (1-й пункт настроек: тип комнаты)
export const ROOMS: { id: string; name: string; items: { type: ProductType; label: string }[] }[] = [
  {
    id: "bedroom", name: "Спальня",
    items: [
      { type: "wardrobe", label: "Шкаф" },
      { type: "dresser", label: "Тумба" },
      { type: "trumo", label: "Трюмо" },
      { type: "wardrobe_system", label: "Гардеробная" },
    ],
  },
  {
    id: "kitchen", name: "Кухня",
    items: [
      { type: "kitchen_set", label: "Кухонный гарнитур" },
    ],
  },
  {
    id: "office", name: "Офис",
    items: [
      // Один гибкий рабочий стол: рисует и офисный, и компьютерный
      { type: "office_desk", label: "Рабочий стол" },
      { type: "shelving", label: "Стеллаж" },
    ],
  },
];
