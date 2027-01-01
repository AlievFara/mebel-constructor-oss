// Сцена проекта: всё состояние конструктора одним объектом.
//
// ЗАЧЕМ ОТДЕЛЬНЫЙ ФАЙЛ. Сборка и разборка состояния — единственное
// место, где перечислены ВСЕ поля проекта. Держать это в App.tsx
// опасно: добавил настройку, забыл включить в сохранение — клиент
// открывает проект, а окна не на месте. Здесь список на виду.
//
// ПРАВИЛО. Добавил состояние в конструктор — добавь его в `buildScene`
// и `applyScene`. Оба списка обязаны совпадать.

import type {
  Appearance,
  KitchenSetState,
  Placement,
  ProductParams,
  RoomState,
  RowId,
} from "./types";

// Версия формата. Зеркалит SCENE_VERSION ядра (core/models/project.py).
// Поднимать только при НЕСОВМЕСТИМОМ изменении: переименовали поле,
// изменили смысл. Новое поле версию не меняет — старая сцена откроется,
// в новом поле окажется значение по умолчанию.
export const SCENE_VERSION = 1;

export interface CornerState {
  on: boolean;
  width: number;
  side: "left" | "right";
}

// Полное состояние конструктора, которое имеет смысл сохранять.
// Служебное (data, error, pdfBusy, catalog, admin) сюда НЕ входит:
// это результат расчёта и признаки загрузки, они восстановятся сами.
export interface ConstructorState {
  mode: "single" | "set";
  params: ProductParams;
  kitchenSet: KitchenSetState;
  room: RoomState;
  placements: Record<RowId, Placement>;
  appearance: Appearance;
  corner: CornerState;
  uiMode: "simple" | "pro";
  doorsVisible: boolean;
  doorsTransparent: boolean;
}

export interface ProjectScene extends ConstructorState {
  version: number;
}

export function buildScene(state: ConstructorState): ProjectScene {
  return {
    version: SCENE_VERSION,
    mode: state.mode,
    params: state.params,
    kitchenSet: state.kitchenSet,
    room: state.room,
    placements: state.placements,
    appearance: state.appearance,
    corner: state.corner,
    uiMode: state.uiMode,
    doorsVisible: state.doorsVisible,
    doorsTransparent: state.doorsTransparent,
  };
}

// Разворачивание сцены обратно в состояние.
//
// ПОЧЕМУ ПОЛЕ ЗА ПОЛЕМ, А НЕ `{...scene}`. Проект мог быть сохранён
// прошлой версией конструктора, где какого-то поля ещё не было. Прямое
// присваивание положило бы туда undefined, и конструктор упал бы на
// первом же обращении к `appearance.windows`. Поэтому каждое поле
// берётся с запасным значением из текущего состояния.
export function applyScene(
  scene: Record<string, unknown>,
  fallback: ConstructorState,
): ConstructorState {
  const pick = <K extends keyof ConstructorState>(
    key: K,
  ): ConstructorState[K] => {
    const value = scene[key as string];
    return (value === undefined || value === null)
      ? fallback[key]
      : (value as ConstructorState[K]);
  };
  return {
    mode: pick("mode"),
    params: pick("params"),
    kitchenSet: pick("kitchenSet"),
    room: pick("room"),
    placements: pick("placements"),
    appearance: pick("appearance"),
    corner: pick("corner"),
    uiMode: pick("uiMode"),
    doorsVisible: pick("doorsVisible"),
    doorsTransparent: pick("doorsTransparent"),
  };
}

// Название проекта по умолчанию: «Кухня 2400 мм», «Шкаф 1800 мм».
// Клиент сохраняет одним нажатием и не придумывает имя — но потом
// должен узнать свой проект в списке.
const TYPE_NAMES: Record<string, string> = {
  wardrobe: "Шкаф",
  wardrobe_system: "Гардеробная",
  dresser: "Тумба",
  trumo: "Трюмо",
  shelving: "Стеллаж",
  kitchen_base: "Кухня (низ)",
  kitchen_wall: "Кухня (верх)",
  table_dining: "Обеденный стол",
  bar_counter: "Барная стойка",
  office_desk: "Рабочий стол",
  computer_desk: "Компьютерный стол",
  stool: "Табурет",
  chair: "Стул",
};

export function sceneTitle(state: ConstructorState): string {
  if (state.mode === "set") {
    return `Кухонный гарнитур ${state.kitchenSet.base.width} мм`;
  }
  const name = TYPE_NAMES[state.params.product_type]
    ?? state.params.product_type;
  return `${name} ${state.params.width} мм`;
}

// Тип изделия для карточки проекта: у гарнитура своё обозначение,
// иначе в списке он выглядел бы просто «kitchen_base»
export function sceneProductType(state: ConstructorState): string {
  return state.mode === "set" ? "kitchen_set" : state.params.product_type;
}
