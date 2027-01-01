// ВНИМАНИЕ: файл создан автоматически, править руками нельзя.
// Источник — core/models/appliance_gaps.py (правило №3: ядро —
// единственный источник истины по геометрии, фронт только рисует).
// Перегенерация: python tools/gen_appliance_rules.py
// Сверка без записи: python tools/gen_appliance_rules.py --check

import type { ApplianceType } from "./types";

export interface Gap {
  side: number;   // с каждого бока до стойки/соседа
  top: number;    // сверху до полки антресоли (вентиляция)
  front: number;  // выступ фасада прибора от плоскости мебели
}


export const T = 16;                     // толщина ЛДСП, мм
export const WALL_CLEARANCE = 5;        // зазор мебели до стены
export const COUNTERTOP_OVER_STOVE = 10; // нахлёст столешницы на плиту
export const MIN_MEZZANINE_H = 300;      // минимум на антресоль
export const COUNTER_SURFACE_Y = 850;    // верх рабочей поверхности от пола

export const APPLIANCE_GAPS: Record<ApplianceType, Gap> = {
  fridge: { side: 5, top: 50, front: 10 },
  stove: { side: 4, top: 0, front: 5 },
  dishwasher: { side: 3, top: 5, front: 0 },
  washer: { side: 5, top: 10, front: 0 },
  hood: { side: 5, top: 0, front: 0 },
};

export const DEFAULT_GAP: Gap = { side: 5, top: 10, front: 0 };
