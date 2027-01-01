// Пресеты наполнения секции: один клик вместо настройки 5 параметров.
// Простой режим показывает только их; в режиме «Профи» пользователь
// докручивает каждый параметр вручную.
import type { CabinetParams } from "./types";

export interface SectionPreset {
  id: string;
  icon: string;
  label: string;
  hint: string;
  // Для каких типов мебели доступен (пусто = для всех корпусных)
  only?: CabinetParams["product_type"][];
  // Что применяем к секции
  shelves: number;
  drawers: number;
  door: boolean;
  rod: boolean;
}

// Типы без дверей: стеллаж и гардеробная система — открытые
const DOORLESS: string[] = ["shelving", "wardrobe_system"];

export const SECTION_PRESETS: SectionPreset[] = [
  {
    id: "shelves_door", icon: "🚪", label: "Полки за дверцей",
    hint: "3 полки, закрыто дверцей",
    shelves: 3, drawers: 0, door: true, rod: false,
  },
  {
    id: "shelves_open", icon: "📚", label: "Открытые полки",
    hint: "3 полки без дверцы",
    shelves: 3, drawers: 0, door: false, rod: false,
  },
  {
    id: "drawers", icon: "🗄", label: "Ящики",
    hint: "3 ящика на всю секцию",
    shelves: 0, drawers: 3, door: false, rod: false,
  },
  {
    id: "drawers_door", icon: "🗄🚪", label: "Ящики + дверца",
    hint: "Ящики снизу, дверца сверху",
    shelves: 1, drawers: 2, door: true, rod: false,
  },
  {
    id: "rod", icon: "👔", label: "Штанга для одежды",
    hint: "Штанга и полка сверху",
    only: ["wardrobe", "wardrobe_system"],
    shelves: 1, drawers: 0, door: true, rod: true,
  },
  {
    id: "empty", icon: "⬜", label: "Пусто",
    hint: "Открытая ниша без наполнения",
    shelves: 0, drawers: 0, door: false, rod: false,
  },
];

// Пресеты, доступные для конкретного типа мебели
export function presetsFor(type: CabinetParams["product_type"]): SectionPreset[] {
  return SECTION_PRESETS.filter((p) => {
    if (p.only && !p.only.includes(type)) return false;
    // У навесных кухонных шкафов ящиков не бывает (правило ядра)
    if (type === "kitchen_wall" && p.drawers > 0) return false;
    // Стеллаж: тренд 2026 — комбинация открытых и ЗАКРЫТЫХ секций,
    // поэтому дверцы разрешены (раньше стеллаж был всегда открытым)
    return true;
  });
}

// Какой пресет сейчас стоит в секции (для подсветки активной карточки)
export function activePreset(p: CabinetParams, i: number): string | null {
  const shelves = p.shelves_per_section[i] ?? 0;
  const drawers = p.drawers_per_section[i] ?? 0;
  const rod = p.rods.some((r) => r.section === i);
  const door = p.door_per_section
    ? p.door_per_section[i]
    : !DOORLESS.includes(p.product_type) && drawers === 0;
  const match = presetsFor(p.product_type).find((x) =>
    x.rod === rod && x.door === door
    && (x.drawers > 0) === (drawers > 0)
    && (x.shelves > 0) === (shelves > 0));
  return match?.id ?? null;
}

// Применить пресет к секции: возвращает патч параметров
export function applyPreset(
  p: CabinetParams, i: number, preset: SectionPreset,
): Partial<CabinetParams> {
  const shelves = [...p.shelves_per_section];
  const drawers = [...p.drawers_per_section];
  const zone = [...p.drawer_zone_per_section];
  // Массив дверей: до сих пор мог быть null (авто) — разворачиваем
  const doors = p.door_per_section
    ? [...p.door_per_section]
    : p.shelves_per_section.map((_, k) =>
        !DOORLESS.includes(p.product_type)
        && (p.drawers_per_section[k] ?? 0) === 0);
  const heights = p.drawers_per_section.map((_, k) =>
    p.drawer_heights_per_section?.[k] ?? []);
  const onTop = p.drawers_per_section.map((_, k) =>
    p.drawers_on_top_per_section?.[k] ?? false);

  shelves[i] = preset.shelves;
  drawers[i] = preset.drawers;
  zone[i] = 0;          // авто: ядро растянет ящики по свободной зоне
  heights[i] = [];      // сброс индивидуальных высот
  onTop[i] = false;     // пресеты всегда ставят ящики снизу
  doors[i] = preset.door;

  // Штанга — только в шкафу, одна на секцию
  const rods = preset.rod
    ? [...p.rods.filter((r) => r.section !== i), { section: i, below_shelf: 0 }]
    : p.rods.filter((r) => r.section !== i);

  return {
    shelves_per_section: shelves,
    drawers_per_section: drawers,
    drawer_zone_per_section: zone,
    drawer_heights_per_section: heights,
    drawers_on_top_per_section: onTop,
    door_per_section: doors,
    rods,
  };
}
