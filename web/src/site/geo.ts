// География Узбекистана для показа рекламы «по своему району».
//
// ЗАЧЕМ. Реклама мебельного салона из Нукуса бесполезна человеку в
// Ташкенте: мебель не возят через полстраны. Поэтому баннеры
// привязываются к месту — область, город, район — и показываются тем,
// кто рядом. Это и дороже для рекламодателя, и полезнее для клиента.
//
// ТРИ УРОВНЯ, а не один. Салон в Юнусабаде хочет только Юнусабад,
// фабрика — весь Ташкент, поставщик плиты — всю страну. Один и тот же
// слот продаётся по-разному, поэтому уровень выбирает рекламодатель.

export interface Region {
  id: string;
  name: string;
  cities: City[];
}

export interface City {
  id: string;
  name: string;
  // Районы есть не у каждого города — у мелких их не выделяют
  districts?: string[];
}

// Области Узбекистана. Список полный: мастера есть не только в столице,
// и площадка не должна выглядеть «ташкентской»
export const REGIONS: Region[] = [
  {
    id: "tashkent_city", name: "Ташкент",
    cities: [{
      id: "tashkent", name: "Ташкент",
      districts: [
        "Юнусабадский", "Мирзо-Улугбекский", "Чиланзарский",
        "Яшнабадский", "Шайхантахурский", "Алмазарский",
        "Учтепинский", "Сергелийский", "Бектемирский",
        "Мирабадский", "Янгихаётский",
      ],
    }],
  },
  {
    id: "tashkent_region", name: "Ташкентская область",
    cities: [
      { id: "nurafshon", name: "Нурафшон" },
      { id: "chirchiq", name: "Чирчик" },
      { id: "angren", name: "Ангрен" },
      { id: "olmaliq", name: "Алмалык" },
    ],
  },
  {
    id: "samarkand", name: "Самаркандская область",
    cities: [
      { id: "samarkand_city", name: "Самарканд" },
      { id: "kattaqorgon", name: "Каттакурган" },
      { id: "urgut", name: "Ургут" },
    ],
  },
  {
    id: "bukhara", name: "Бухарская область",
    cities: [
      { id: "bukhara_city", name: "Бухара" },
      { id: "gijduvon", name: "Гиждуван" },
      { id: "kogon", name: "Каган" },
    ],
  },
  {
    id: "andijan", name: "Андижанская область",
    cities: [
      { id: "andijan_city", name: "Андижан" },
      { id: "asaka", name: "Асака" },
      { id: "xonobod", name: "Ханабад" },
    ],
  },
  {
    id: "fergana", name: "Ферганская область",
    cities: [
      { id: "fergana_city", name: "Фергана" },
      { id: "margilan", name: "Маргилан" },
      { id: "qoqon", name: "Коканд" },
    ],
  },
  {
    id: "namangan", name: "Наманганская область",
    cities: [
      { id: "namangan_city", name: "Наманган" },
      { id: "chust", name: "Чуст" },
    ],
  },
  {
    id: "qashqadaryo", name: "Кашкадарьинская область",
    cities: [
      { id: "qarshi", name: "Карши" },
      { id: "shahrisabz", name: "Шахрисабз" },
    ],
  },
  {
    id: "surxondaryo", name: "Сурхандарьинская область",
    cities: [
      { id: "termiz", name: "Термез" },
      { id: "denov", name: "Денау" },
    ],
  },
  {
    id: "navoiy", name: "Навоийская область",
    cities: [
      { id: "navoiy_city", name: "Навои" },
      { id: "zarafshon", name: "Зарафшан" },
    ],
  },
  {
    id: "jizzax", name: "Джизакская область",
    cities: [{ id: "jizzax_city", name: "Джизак" }],
  },
  {
    id: "sirdaryo", name: "Сырдарьинская область",
    cities: [{ id: "guliston", name: "Гулистан" }],
  },
  {
    id: "xorazm", name: "Хорезмская область",
    cities: [{ id: "urganch", name: "Ургенч" }, { id: "xiva", name: "Хива" }],
  },
  {
    id: "karakalpak", name: "Каракалпакстан",
    cities: [{ id: "nukus", name: "Нукус" }],
  },
];

export interface Place {
  region: string;          // id области
  city: string;            // id города
  district: string | null; // название района или null
}

export const DEFAULT_PLACE: Place = {
  region: "tashkent_city", city: "tashkent", district: null,
};

const KEY = "place";

/** Где находится посетитель. Пока выбирает сам, потом возьмём из профиля. */
export function getPlace(): Place {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_PLACE;
    const parsed = JSON.parse(raw) as Place;
    // Проверяем, что место существует: список городов мог измениться
    const region = REGIONS.find((r) => r.id === parsed.region);
    const city = region?.cities.find((c) => c.id === parsed.city);
    return city ? parsed : DEFAULT_PLACE;
  } catch {
    return DEFAULT_PLACE;
  }
}

export function setPlace(place: Place): void {
  localStorage.setItem(KEY, JSON.stringify(place));
}

export function regionOf(id: string): Region | undefined {
  return REGIONS.find((r) => r.id === id);
}

export function cityOf(place: Place): City | undefined {
  return regionOf(place.region)?.cities.find((c) => c.id === place.city);
}

/** «Юнусабадский, Ташкент» — короткая подпись места для шапки рекламы. */
export function placeLabel(place: Place): string {
  const city = cityOf(place);
  if (!city) return "";
  return place.district ? `${place.district}, ${city.name}` : city.name;
}

/**
 * Название города по его id.
 *
 * ПОЧЕМУ В БАЗЕ ЛЕЖИТ ID, А НЕ «Ташкент». Название пишется по-разному
 * («Навои», «Navoiy», «Наваи»), и подбор «свои вперёд» по нему
 * разваливается: мастер из своего города не находится из-за буквы.
 * Справочник живёт здесь, на фронте, и он же переводит id в надпись —
 * заодно город на витрине сменит язык вместе с интерфейсом.
 *
 * Неизвестный id возвращаем как есть: лучше показать строку из базы,
 * чем пустое место.
 */
export function cityName(id: string): string {
  if (!id) return "";
  for (const region of REGIONS) {
    const city = region.cities.find((c) => c.id === id);
    if (city) return city.name;
  }
  return id;
}
