// Правила встраивания техники: ФУНКЦИИ. Сами числа сюда не пишутся.
//
// Техника и мебель НИКОГДА не сливаются: вокруг прибора всегда
// технологический зазор, между приборами — перегородка корпуса.
//
// ПОЧЕМУ ЧИСЛА В ДРУГОМ ФАЙЛЕ: раньше зазоры были записаны здесь
// второй копией — рядом с копией в ядре. Две копии разошлись (на
// фронте потерялся выступ фасада `front`), и техника поехала
// относительно мебели. Теперь числа приходят из
// applianceRules.generated.ts, который создаётся из ядра
// скриптом tools/gen_appliance_rules.py. Правило №3 стало
// механическим: руками рассинхронить нельзя.
import type { ApplianceState } from "./types";
import { APPLIANCE_GAPS, DEFAULT_GAP, T } from "./applianceRules.generated";
import type { Gap } from "./applianceRules.generated";

export {
  T,
  WALL_CLEARANCE,
  COUNTERTOP_OVER_STOVE,
  MIN_MEZZANINE_H,
  COUNTER_SURFACE_Y,
  APPLIANCE_GAPS,
  DEFAULT_GAP,
} from "./applianceRules.generated";
export type { Gap } from "./applianceRules.generated";

export function gapFor(type: string): Gap {
  return APPLIANCE_GAPS[type as keyof typeof APPLIANCE_GAPS] ?? DEFAULT_GAP;
}

// Полугабариты прибора с учётом поворота И зазора.
// Половина перегородки добавляется, чтобы два прибора не могли
// встать вплотную — между ними всегда влезает стойка 16мм.
export function applHalf(
  a: Pick<ApplianceState, "width" | "depth" | "rot" | "type">,
  withGap = false,
) {
  const g = withGap ? gapFor(a.type).side + T / 2 : 0;
  return (a.rot ?? 0) % 180 === 0
    ? { hx: a.width / 2 + g, hz: a.depth / 2 + g }
    : { hx: a.depth / 2 + g, hz: a.width / 2 + g };
}

// Единичный вектор «куда смотрит фасад» по углу поворота.
// Система координат сцены (см. clampAndSnap в Scene.tsx):
// rot=0 — задняя стенка у стены −Z, фасад глядит в +Z;
// далее по часовой: 90 → +X, 180 → −Z, 270 → −X.
export function facingDir(rot: number): { dx: number; dz: number } {
  switch (((rot ?? 0) % 360 + 360) % 360) {
    case 90: return { dx: 1, dz: 0 };
    case 180: return { dx: 0, dz: -1 };
    case 270: return { dx: -1, dz: 0 };
    default: return { dx: 0, dz: 1 };
  }
}

// Прямоугольник прибора на полу с учётом выступа фасада вперёд.
//
// ЗАЧЕМ: у холодильника фасад выходит на 10мм за плоскость мебели,
// у плиты — на 5мм (ручки, кромка, петли). Прибор занимает place
// НЕ симметрично: назад он прижат к стене, а вперёд торчит. Если
// считать его габарит симметричным, соседний шкаф встаёт впритык
// и в 3D фасады пересекаются — это и был баг «холодильник лезет
// в навесной шкаф».
//
// Поэтому глубина растёт на front только СПЕРЕДИ, а центр
// прямоугольника уезжает вперёд на половину выступа.
export function applRect(
  a: Pick<ApplianceState, "width" | "depth" | "rot" | "type" | "x" | "z">,
  withGap = false,
): { x: number; z: number; hx: number; hz: number } {
  const { hx, hz } = applHalf(a, withGap);
  const front = gapFor(a.type).front;
  if (!front) return { x: a.x, z: a.z, hx, hz };

  const { dx, dz } = facingDir(a.rot ?? 0);
  // Выступ идёт по оси взгляда: вдоль неё полуразмер +front/2,
  // и на столько же смещается центр — задняя грань остаётся на месте
  return {
    x: a.x + (dx * front) / 2,
    z: a.z + (dz * front) / 2,
    hx: hx + (Math.abs(dx) * front) / 2,
    hz: hz + (Math.abs(dz) * front) / 2,
  };
}

// Ширина проёма под прибор: габарит + зазоры с двух сторон
export function nicheWidth(type: string, width: number): number {
  return width + gapFor(type).side * 2;
}
