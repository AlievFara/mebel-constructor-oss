// Готовые схемы стеллажа — тренды 2026: асимметрия, смесь
// открытых и закрытых секций, витрины. Один клик вместо ручной
// настройки каждой секции.
import type { CabinetParams } from "./types";

export interface ShelfLayout {
  id: string;
  icon: string;
  label: string;
  hint: string;
  apply: (p: CabinetParams) => Partial<CabinetParams>;
}

// Разные ширины секций: асимметрия — главный приём 2026 года
function asymWidths(p: CabinetParams, ratios: number[]): number[] {
  const T = 16;
  const usable = p.width - 2 * T - (ratios.length - 1) * T;
  const sum = ratios.reduce((a, b) => a + b, 0);
  const w = ratios.map((r) => Math.max(200, Math.round(usable * r / sum)));
  w[w.length - 1] += usable - w.reduce((a, b) => a + b, 0);
  return w;
}

const base = (p: CabinetParams, n: number) => ({
  sections: n,
  drawers_per_section: Array(n).fill(0),
  drawer_zone_per_section: Array(n).fill(0),
  drawer_heights_per_section: [],
  drawers_on_top_per_section: [],
  accessories_per_section: Array.from({ length: n }, () => [] as string[]),
  rods: [],
  niche_sections: [], sink_sections: [],
  undercounter_sections: [], hood_sections: [],
  niche_height_per_section: [],
});

export const SHELF_LAYOUTS: ShelfLayout[] = [
  {
    id: "open", icon: "📚", label: "Открытый",
    hint: "Классика: все секции открыты, полки на равном шаге",
    apply: (p) => ({
      ...base(p, 3),
      section_widths: null,
      shelves_per_section: [4, 4, 4],
      door_per_section: [false, false, false],
    }),
  },
  {
    id: "mixed", icon: "🚪📚", label: "Открытые + закрытые",
    hint: "Центр закрыт дверцей, по краям открытые полки — "
        + "вещи прячутся, книги на виду",
    apply: (p) => ({
      ...base(p, 3),
      section_widths: null,
      shelves_per_section: [4, 2, 4],
      door_per_section: [false, true, false],
    }),
  },
  {
    id: "asym", icon: "◧", label: "Асимметрия",
    hint: "Секции разной ширины и с разным числом полок — "
        + "стеллаж читается как арт-объект",
    apply: (p) => ({
      ...base(p, 3),
      section_widths: asymWidths(p, [1.4, 1, 1.8]),
      shelves_per_section: [5, 2, 3],
      door_per_section: [false, true, false],
    }),
  },
  {
    id: "showcase", icon: "🪟", label: "Витрина",
    hint: "Стеклянные фасады со стеклянными полками и подсветкой",
    apply: (p) => ({
      ...base(p, 3),
      section_widths: null,
      shelves_per_section: [3, 3, 3],
      door_per_section: [true, true, true],
      facade_kind: "glass" as const,
      accessories_per_section: [["led_shelf"], ["led_shelf"], ["led_shelf"]],
    }),
  },
  {
    id: "storage", icon: "🗄", label: "С ящиками",
    hint: "Внизу закрытая база с ящиками, сверху открытые полки",
    apply: (p) => ({
      ...base(p, 3),
      section_widths: null,
      shelves_per_section: [3, 3, 3],
      drawers_per_section: [2, 0, 2],
      door_per_section: [false, false, false],
    }),
  },
  {
    id: "tall", icon: "▯", label: "Узкие секции",
    hint: "Много узких секций — журналы, папки, коллекции",
    apply: (p) => ({
      ...base(p, 5),
      section_widths: null,
      shelves_per_section: [5, 5, 5, 5, 5],
      door_per_section: [false, false, false, false, false],
    }),
  },
];
