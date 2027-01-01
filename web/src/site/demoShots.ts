// Картинки для витрины, пока мастера не загрузили свои работы.
//
// ⚠️ ЭТО РИСУНКИ, А НЕ ФОТО. И это принципиально. Взять из интернета
// снимок чужой кухни и подписать его «работы Азиза» — прямой обман:
// клиент закажет то, чего мастер никогда не делал, и получит брак
// ожиданий. Поэтому здесь нарисованные силуэты мебели — они честно
// читаются как заглушка, но витрина при этом живая, а не в серых
// дырах. Как только мастер загрузит своё портфолио, эти рисунки
// уступят место его настоящим работам (`portfolio` в базе).
//
// ПОЧЕМУ SVG ВНУТРИ КОДА, А НЕ ФАЙЛЫ КАРТИНОК. Ни одного лишнего
// запроса к серверу и ни одного мегабайта в репозитории: витрина
// рисуется мгновенно, даже когда интернет у клиента еле дышит.

/**
 * Собрать data-URI из тела SVG.
 *
 * ⚠️ СКОБКИ И АПОСТРОФЫ КОДИРУЕМ ВРУЧНУЮ. `encodeURIComponent` их не
 * трогает, а в CSS `url(...)` без кавычек круглая скобка обрывает
 * значение — браузер молча выбрасывает весь стиль, и на месте картинки
 * остаётся пустой прямоугольник. Ровно на это уже наступили: цвета
 * записаны как `rgba(0,0,0,.13)`, и галерея не показывала ничего.
 */
function shot(w: number, h: number, body: string): string {
  // Размеры проставлены явно: без них браузер берёт свой умолчальный
  // холст, и рисунок в галерее выходит мыльным
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}"`
    + ` height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  const safe = encodeURIComponent(svg)
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/'/g, "%27");
  return `data:image/svg+xml;utf8,${safe}`;
}

/** Стена + пол: сцена, в которой стоит мебель. */
function room(wall: string, floor: string): string {
  return `
    <defs>
      <linearGradient id="w" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${wall}" stop-opacity="1"/>
        <stop offset="1" stop-color="${wall}" stop-opacity="0.72"/>
      </linearGradient>
    </defs>
    <rect width="640" height="420" fill="url(#w)"/>
    <rect y="330" width="640" height="90" fill="${floor}"/>
    <rect y="326" width="640" height="5" fill="rgba(0,0,0,.10)"/>`;
}

// Фасад с ручкой — из таких «кирпичей» собрана вся мебель ниже
function door(
  x: number, y: number, w: number, h: number, c: string, handle = true,
): string {
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${c}"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"
      fill="none" stroke="rgba(0,0,0,.13)"/>
    ${handle ? `<rect x="${x + w - 14}" y="${y + h / 2 - 12}" width="4"
      height="24" rx="2" fill="rgba(15,23,42,.42)"/>` : ""}`;
}

/** Кухонный гарнитур: низ, столешница, верх, фартук. */
function kitchen(low: string, top: string, counter: string): string {
  const base = [0, 1, 2, 3].map((i) => door(60 + i * 118, 210, 110, 118, low))
    .join("");
  const wall = [0, 1, 2].map((i) => door(60 + i * 118, 70, 110, 92, top))
    .join("");
  return `
    ${room("#e8edf3", "#cbb79c")}
    ${wall}
    <rect x="60" y="162" width="472" height="48" fill="rgba(15,23,42,.06)"/>
    ${base}
    <rect x="52" y="198" width="488" height="16" rx="3" fill="${counter}"/>
    <rect x="404" y="70" width="128" height="258" rx="5" fill="#b9c2cc"/>
    <rect x="404" y="70" width="128" height="258" rx="5" fill="none"
      stroke="rgba(0,0,0,.14)"/>`;
}

/** Шкаф-купе: три двери, одна зеркальная. */
function wardrobe(body: string, mirror: string): string {
  return `
    ${room("#eef1f6", "#c9b294")}
    <rect x="88" y="52" width="464" height="278" rx="6" fill="${body}"/>
    ${door(96, 60, 146, 262, body, false)}
    <rect x="250" y="60" width="146" height="262" rx="4" fill="${mirror}"/>
    <path d="M250 322 L396 60" stroke="rgba(255,255,255,.45)" stroke-width="18"
      fill="none"/>
    ${door(404, 60, 140, 262, body, false)}
    <rect x="242" y="60" width="8" height="262" fill="rgba(15,23,42,.28)"/>
    <rect x="396" y="60" width="8" height="262" fill="rgba(15,23,42,.28)"/>`;
}

/** Открытый стеллаж: полки и стойки. */
function shelf(wood: string): string {
  const rows = [90, 152, 214, 276].map((y) =>
    `<rect x="110" y="${y}" width="420" height="12" rx="3" fill="${wood}"/>`,
  ).join("");
  const books = [0, 1, 2, 3, 4, 5].map((i) =>
    `<rect x="${130 + i * 26}" y="${104}" width="16" height="48" rx="2"
      fill="rgba(37,99,235,${0.25 + (i % 3) * 0.2})"/>`,
  ).join("");
  return `
    ${room("#edf0f5", "#c7ae8e")}
    <rect x="110" y="78" width="14" height="252" fill="${wood}"/>
    <rect x="516" y="78" width="14" height="252" fill="${wood}"/>
    <rect x="313" y="78" width="10" height="252" fill="${wood}"/>
    ${rows}
    ${books}
    <rect x="360" y="228" width="90" height="48" rx="4"
      fill="rgba(124,58,237,.35)"/>`;
}

/** Гардеробная: штанга с вешалками и полки. */
function dressing(wood: string): string {
  const hangers = [0, 1, 2, 3, 4, 5, 6].map((i) =>
    `<rect x="${150 + i * 34}" y="150" width="24" height="120" rx="6"
      fill="rgba(15,23,42,${0.18 + (i % 2) * 0.12})"/>`,
  ).join("");
  return `
    ${room("#e9eef4", "#c4ad8f")}
    <rect x="110" y="60" width="420" height="270" rx="6" fill="${wood}"/>
    <rect x="126" y="76" width="388" height="238" rx="4" fill="#f4f1ec"/>
    <rect x="140" y="140" width="360" height="8" rx="4" fill="#8d99a8"/>
    ${hangers}
    <rect x="140" y="286" width="170" height="14" rx="3" fill="${wood}"/>
    <rect x="330" y="286" width="170" height="14" rx="3" fill="${wood}"/>`;
}

/** Цех: верстак, инструмент, листы плиты у стены. */
function workshop(): string {
  return `
    ${room("#e6e9ee", "#b8a184")}
    <rect x="70" y="96" width="120" height="234" rx="4" fill="#d7c3a4"/>
    <rect x="96" y="96" width="120" height="234" rx="4" fill="#c9b295"/>
    <rect x="122" y="96" width="120" height="234" rx="4" fill="#bda587"/>
    <rect x="300" y="218" width="270" height="16" rx="3" fill="#a9743f"/>
    <rect x="316" y="234" width="16" height="96" fill="#8a5c31"/>
    <rect x="538" y="234" width="16" height="96" fill="#8a5c31"/>
    <rect x="352" y="188" width="86" height="30" rx="4" fill="#4b5563"/>
    <rect x="360" y="168" width="18" height="22" rx="3" fill="#6b7280"/>
    <circle cx="482" cy="200" r="19" fill="none" stroke="#6b7280"
      stroke-width="6"/>
    <rect x="300" y="120" width="14" height="70" rx="3" fill="#94a3b8"/>
    <rect x="330" y="120" width="14" height="70" rx="3" fill="#94a3b8"/>`;
}

/** Готовые сцены: у каждой роли свой набор. */
const KITCHEN_WARM = shot(640, 420, kitchen("#e5d3bb", "#f2e9dc", "#6b7280"));
const KITCHEN_GRAY = shot(640, 420, kitchen("#8f9aa8", "#dfe4ea", "#3f4854"));
const KITCHEN_GREEN = shot(640, 420, kitchen("#7f9c86", "#e6ece7", "#4b5563"));
const WARDROBE_OAK = shot(640, 420, wardrobe("#c8ab86", "#dfe7ee"));
const WARDROBE_WENGE = shot(640, 420, wardrobe("#6a544a", "#d9e2ea"));
const SHELF_OAK = shot(640, 420, shelf("#c9a97f"));
const SHELF_WHITE = shot(640, 420, shelf("#e7e3dc"));
const DRESSING = shot(640, 420, dressing("#d8c4a5"));
const WORKSHOP = shot(640, 420, workshop());

/**
 * Набор «работ» для демонстрационной карточки.
 *
 * Разный у каждого исполнителя: одинаковые картинки в семи слайдах
 * подряд читаются как поломка витрины.
 */
export const DEMO_SHOTS: Record<string, string[]> = {
  m1: [KITCHEN_WARM, DRESSING, WARDROBE_OAK, WORKSHOP],
  m2: [WARDROBE_WENGE, WARDROBE_OAK, KITCHEN_GRAY],
  m3: [SHELF_OAK, SHELF_WHITE, DRESSING],
  f1: [KITCHEN_GREEN, KITCHEN_WARM, WORKSHOP, WARDROBE_OAK],
  f2: [WARDROBE_OAK, SHELF_OAK, KITCHEN_GRAY, WORKSHOP],
  f3: [SHELF_WHITE, SHELF_OAK, KITCHEN_GRAY],
};
