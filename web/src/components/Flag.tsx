// Флаги языков — РИСОВАННЫЕ, а не эмодзи.
//
// ⚠️ ПОЧЕМУ НЕ 🇷🇺 И НЕ 🇺🇿. Эмодзи-флаг — это две буквы-индикатора
// («R»+«U»), которые система обязана склеить в картинку. Windows этого
// НЕ делает: в системе просто нет глифов флагов, и вместо флага
// показываются те самые две буквы. Именно это автор проекта и увидел —
// «RUРусский» вместо флага. На телефоне и на макбуке всё было
// нормально, поэтому ошибку легко не заметить.
//
// Рисованный SVG выглядит одинаково везде: и в Windows, и в Android, и
// в Linux, где эмодзи-шрифт может отсутствовать вовсе.
//
// Флаги упрощённые — это иконка 20×14 пикселей, а не геральдика: мелкие
// детали (герб Узбекистана, звёзды) в этом размере превращаются в грязь.
// Узнаваемость держат цвета и главные фигуры.

interface Props {
  code: string;
  size?: number;
}

export default function Flag({ code, size = 20 }: Props) {
  const h = Math.round((size * 2) / 3);
  const common = {
    width: size, height: h, viewBox: "0 0 30 20",
    className: "flag", "aria-hidden": true as const,
  };

  switch (code) {
    case "ru":
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#fff" />
          <rect y="6.67" width="30" height="6.66" fill="#0039a6" />
          <rect y="13.33" width="30" height="6.67" fill="#d52b1e" />
          <rect width="30" height="20" fill="none"
            stroke="rgba(0,0,0,.15)" strokeWidth="1" />
        </svg>
      );

    case "uz":
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#1eb53a" />
          <rect width="30" height="13.4" fill="#fff" />
          <rect width="30" height="6.4" fill="#0099b5" />
          {/* Тонкие красные полосы-разделители — главная примета флага */}
          <rect y="6.4" width="30" height="0.7" fill="#ce1126" />
          <rect y="12.9" width="30" height="0.7" fill="#ce1126" />
          {/* Полумесяц: два круга, второй «вырезает» первый */}
          <circle cx="6" cy="3.2" r="2.1" fill="#fff" />
          <circle cx="7" cy="3.2" r="2.1" fill="#0099b5" />
          <rect width="30" height="20" fill="none"
            stroke="rgba(0,0,0,.15)" strokeWidth="1" />
        </svg>
      );

    case "tr":
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#e30a17" />
          <circle cx="11.5" cy="10" r="5" fill="#fff" />
          <circle cx="13.2" cy="10" r="4" fill="#e30a17" />
          <path d="M17.6 10 L21.8 8.6 L19.2 12.2 L19.2 7.8 L21.8 11.4 Z"
            fill="#fff" />
          <rect width="30" height="20" fill="none"
            stroke="rgba(0,0,0,.15)" strokeWidth="1" />
        </svg>
      );

    case "en":
      // Британский флаг: английский язык узнают по нему, а не по флагу
      // США, — в Узбекистане это привычнее
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#012169" />
          <path d="M0 0 L30 20 M30 0 L0 20" stroke="#fff" strokeWidth="4" />
          <path d="M0 0 L30 20 M30 0 L0 20" stroke="#c8102e"
            strokeWidth="2" />
          <path d="M15 0 V20 M0 10 H30" stroke="#fff" strokeWidth="6.5" />
          <path d="M15 0 V20 M0 10 H30" stroke="#c8102e" strokeWidth="4" />
          <rect width="30" height="20" fill="none"
            stroke="rgba(0,0,0,.15)" strokeWidth="1" />
        </svg>
      );

    case "zh":
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#de2910" />
          <path d="M5 3.2 L6.1 6.5 L3.3 4.5 L6.7 4.5 L3.9 6.5 Z"
            fill="#ffde00" />
          <circle cx="10" cy="2.4" r="0.9" fill="#ffde00" />
          <circle cx="12" cy="4.4" r="0.9" fill="#ffde00" />
          <circle cx="12" cy="7.2" r="0.9" fill="#ffde00" />
          <circle cx="10" cy="9.2" r="0.9" fill="#ffde00" />
          <rect width="30" height="20" fill="none"
            stroke="rgba(0,0,0,.15)" strokeWidth="1" />
        </svg>
      );

    default:
      // Неизвестный язык — серый прямоугольник вместо пустоты: строка
      // списка не должна «схлопываться»
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#cbd5e1" />
        </svg>
      );
  }
}
