// 3D-сцена: виртуальная комната с настраиваемой отделкой, люстрой и
// окном; шкаф перетаскивается по полу, двери открываются на петлях.
import {
  Component,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
// Студийная «комната» для отражений — входит в состав three,
// интернет не нужен. Без неё металл, стекло и глянец выглядят
// плоской краской: отражать им попросту нечего
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// Перевод подписей сцены. Берём функцию, а не хук: часть подписей
// рисуется вне React (спрайты, tooltip)
import { t } from "../i18n";
import {
  ContactShadows,
  Edges,
  OrbitControls,
  RoundedBox,
} from "@react-three/drei";
import * as THREE from "three";
import { TV_SIZES } from "../defaults";
import { WALL_CLEARANCE, applHalf, applRect } from "../applianceRules";
import type {
  Appearance,
  DimChain,
  Box3D,
  FloorType,
  Placement,
  RoomState,
  RowId,
  SectionRef,
  WallSide,
} from "../types";

const MM = 0.001; // мм -> метры
// Угол открытого подъёмного фасада (Aventos HK): ~92°, фасад встаёт
// чуть выше горизонтали над шкафом — как на фото производителя
const LIFT_ANGLE = 1.6;
const SNAP = 150; // прилипание к стене, мм
const WALL_H = 2700; // высота стен, мм
const MAX_DOOR_ANGLE = Math.PI * 0.55; // ~100° при полном открытии

// Оттенки волокон считаем от базового цвета материала из каталога
function shade(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

const HANDLE_FINISHES: Record<string,
  { color: string; metalness: number; roughness: number }> = {
  chrome: { color: "#c9ced4", metalness: 0.9, roughness: 0.2 },
  nickel: { color: "#b8bcc0", metalness: 0.85, roughness: 0.35 },
  black: { color: "#2b2e31", metalness: 0.6, roughness: 0.5 },
  brass: { color: "#c9a227", metalness: 1.0, roughness: 0.28 },
  bronze: { color: "#7a5c3e", metalness: 0.9, roughness: 0.4 },
  gold: { color: "#d4af37", metalness: 1.0, roughness: 0.22 },
  white: { color: "#f2f2f2", metalness: 0.3, roughness: 0.45 },
};

// --- Текстура ЛДСП: фото листа из каталога (если админ загрузил)
// или процедурные волокна от базового цвета ---
function makeWoodTexture(baseHex: string, textureUrl: string | null): THREE.Texture {
  if (textureUrl) {
    // Фото реального листа из каталога (загружается админом)
    const tex = new THREE.TextureLoader().load(textureUrl);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const base = baseHex;
  const streak = shade(baseHex, 0.9);
  const dark = shade(baseHex, 0.68);
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * size;
    ctx.strokeStyle = Math.random() < 0.75 ? streak : dark;
    ctx.globalAlpha = 0.05 + Math.random() * 0.12;
    ctx.lineWidth = 0.5 + Math.random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 + (Math.random() - 0.5) * 2);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Камень для столешницы: прожилки по светлому фону. Мрамор без
// прожилок читается как крашеный пластик — а именно это и смущало
function makeStoneTexture(baseHex: string): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  // Крупные разводы
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = 0.05 + Math.random() * 0.05;
    ctx.fillStyle = shade(baseHex, 0.82);
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size,
      size * 0.35, size * 0.18, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Прожилки: ломаные линии разной толщины
  for (let i = 0; i < 22; i++) {
    ctx.globalAlpha = 0.1 + Math.random() * 0.25;
    ctx.strokeStyle = shade(baseHex, i % 3 === 0 ? 0.55 : 0.75);
    ctx.lineWidth = 0.4 + Math.random() * 2.2;
    ctx.beginPath();
    let x = Math.random() * size;
    let y = -10;
    ctx.moveTo(x, y);
    while (y < size) {
      x += (Math.random() - 0.5) * 60;
      y += 20 + Math.random() * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Текстура пола: рисуем в светло-серых тонах, тонируется material.color
function makeFloorTexture(type: FloorType): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#d8d8d8";
  ctx.fillRect(0, 0, size, size);

  const seam = "rgba(60,60,60,0.35)";
  if (type === "board" || type === "laminate") {
    const rows = type === "board" ? 8 : 5;
    const plank = size / rows;
    for (let i = 0; i < rows; i++) {
      ctx.fillStyle = i % 2 ? "#d2d2d2" : "#dedede";
      ctx.fillRect(0, i * plank, size, plank - 2);
      ctx.fillStyle = seam;
      ctx.fillRect(0, i * plank + plank - 2, size, 2);
      // Поперечные стыки со сдвигом
      ctx.fillRect(((i * 173) % size), i * plank, 2, plank);
    }
  } else if (type === "tile") {
    const n = 4;
    const tile = size / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = (i + j) % 2 ? "#dadada" : "#e2e2e2";
        ctx.fillRect(i * tile + 2, j * tile + 2, tile - 4, tile - 4);
      }
    }
    ctx.strokeStyle = seam;
    ctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * tile, 0); ctx.lineTo(i * tile, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * tile); ctx.lineTo(size, i * tile); ctx.stroke();
    }
  } else {
    // Паркет «ёлочкой» (упрощённо — плетёнка 2x2)
    const n = 8;
    const cell = size / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const horizontal = (i + j) % 2 === 0;
        ctx.fillStyle = horizontal ? "#dcdcdc" : "#d0d0d0";
        ctx.fillRect(i * cell + 1, j * cell + 1, cell - 2, cell - 2);
        ctx.strokeStyle = seam;
        ctx.lineWidth = 1;
        // Направление плашек
        for (let k = 1; k < 3; k++) {
          ctx.beginPath();
          if (horizontal) {
            ctx.moveTo(i * cell, j * cell + (cell / 3) * k);
            ctx.lineTo((i + 1) * cell, j * cell + (cell / 3) * k);
          } else {
            ctx.moveTo(i * cell + (cell / 3) * k, j * cell);
            ctx.lineTo(i * cell + (cell / 3) * k, (j + 1) * cell);
          }
          ctx.stroke();
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// Материалы пересобираются при смене внешнего вида
function useMaterials(a: Appearance) {
  return useMemo(() => {
    // Кастомный цвет (кнопочка) сильнее цвета из каталога
    const bodyHex = a.bodyColorOverride ?? a.bodyColorHex;
    const facadeHex = a.facadeColorOverride ?? a.facadeColorHex;
    const wood = makeWoodTexture(bodyHex, a.bodyTextureUrl);
    const doorTex = makeWoodTexture(facadeHex, a.facadeTextureUrl);
    // Камень рисуем прожилками, дерево — волокном: одна процедурная
    // текстура на оба случая выглядела бы одинаково
    const counterTex = a.countertopStone
      ? makeStoneTexture(a.countertopColor ?? a.countertopColorHex ?? "#e8e8e6")
      : makeWoodTexture(a.countertopColor ?? a.countertopColorHex ?? "#8a8f96",
                        a.countertopTextureUrl);
    const floorTex = makeFloorTexture(a.floorType);
    floorTex.repeat.set(4, 4);
    const base = HANDLE_FINISHES[a.handleFinish] ?? HANDLE_FINISHES.chrome;
    const hf = a.handleColor ? { ...base, color: a.handleColor } : base;

    return {
      panel: new THREE.MeshStandardMaterial({ map: wood, roughness: 0.65, metalness: 0.03 }),
      base: new THREE.MeshStandardMaterial({ map: wood, color: "#b9a888", roughness: 0.7 }),
      back: new THREE.MeshStandardMaterial({ map: wood, color: "#cfc0a5", roughness: 0.9 }),
      door: new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.45, metalness: 0.02 }),
      doorGhost: new THREE.MeshStandardMaterial({
        map: doorTex, roughness: 0.45, transparent: true, opacity: 0.3, depthWrite: false,
      }),
      // Металл без карты окружения выглядит серой пластмассой:
      // envMapIntensity заставляет его ловить блики студии
      rod: new THREE.MeshStandardMaterial({
        ...HANDLE_FINISHES.chrome, envMapIntensity: 1.8,
      }),
      handle: new THREE.MeshStandardMaterial({
        ...hf, envMapIntensity: 1.9,
      }),
      hover: new THREE.MeshStandardMaterial({ color: "#ffb84d", roughness: 0.6 }),
      floor: new THREE.MeshStandardMaterial({
        map: floorTex, color: a.floorTint, roughness: 0.9,
      }),
      wall: new THREE.MeshStandardMaterial({
        color: a.wallColor, roughness: 1, side: THREE.DoubleSide,
      }),
      ceiling: new THREE.MeshStandardMaterial({ color: "#f6f7f8", roughness: 1 }),
      plinth: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8 }),
      // Настоящее стекло: свет проходит НАСКВОЗЬ (transmission),
      // преломляется (ior 1.5) и бликует по краям. Прозрачность
      // через opacity давала «мутный целлофан»
      glass: new THREE.MeshPhysicalMaterial({
        color: "#eaf3fa", metalness: 0, roughness: 0.04,
        transmission: 0.94, thickness: 6, ior: 1.5,
        transparent: true, envMapIntensity: 1.6,
        specularIntensity: 1,
      }),
      // Зеркало — почти идеальный металл: чем ниже roughness,
      // тем чётче отражение комнаты
      mirror: new THREE.MeshStandardMaterial({
        color: "#f2f6fa", metalness: 1, roughness: 0.02,
        envMapIntensity: 2.2,
      }),
      // Тонированное стекло: бронза и графит — тренд витрин 2026,
      // матовое (сатинато) прячет содержимое и не собирает отпечатки
      glassBronze: new THREE.MeshPhysicalMaterial({
        color: "#c89a5c", metalness: 0, roughness: 0.06,
        transmission: 0.82, thickness: 8, ior: 1.52,
        transparent: true, envMapIntensity: 1.5,
      }),
      glassGraphite: new THREE.MeshPhysicalMaterial({
        color: "#6d757e", metalness: 0, roughness: 0.07,
        transmission: 0.76, thickness: 8, ior: 1.52,
        transparent: true, envMapIntensity: 1.4,
      }),
      // Сатинато: свет проходит, но рассеивается — содержимое
      // угадывается силуэтом, отражений почти нет
      glassMatte: new THREE.MeshPhysicalMaterial({
        color: "#e8edf1", metalness: 0, roughness: 0.62,
        transmission: 0.86, thickness: 8, ior: 1.5,
        transparent: true, envMapIntensity: 0.5,
      }),
      // Столешница: фактура и цвет — из ВЫБРАННОГО материала
      // (камень, ЛДСП), кастомный тон перекрывает его. Камень
      // полируют, поэтому он заметно глаже корпуса
      countertop: new THREE.MeshStandardMaterial({
        map: counterTex,
        color: a.countertopColor ?? a.countertopColorHex ?? "#8a8f96",
        roughness: a.countertopStone ? 0.18 : 0.4,
        metalness: a.countertopStone ? 0.12 : 0.06,
        envMapIntensity: a.countertopStone ? 1.4 : 0.8,
      }),
      frame: new THREE.MeshStandardMaterial({ color: "#fbfbfb", roughness: 0.6 }),
      // Алюминиевый профиль вокруг стекла: чёрный — тренд 2026
      profileBlack: new THREE.MeshStandardMaterial({
        color: "#23262a", metalness: 0.9, roughness: 0.22,
        envMapIntensity: 1.7,
      }),
      profileSilver: new THREE.MeshStandardMaterial({
        color: "#c6cbd1", metalness: 0.95, roughness: 0.16,
        envMapIntensity: 2,
      }),
      profileGold: new THREE.MeshStandardMaterial({
        color: "#c9a227", metalness: 0.95, roughness: 0.18,
        envMapIntensity: 2,
      }),
      // Тень во фрезерованной канавке реечного фасада
      slat: new THREE.MeshStandardMaterial({
        color: "#00000055", transparent: true, opacity: 0.35,
        roughness: 0.9,
      }),
      // Корзины, сушилки, рейлинги — хромированный пруток
      accessory: new THREE.MeshStandardMaterial({
        color: "#c4cbd2", metalness: 0.92, roughness: 0.18,
        envMapIntensity: 1.8,
      }),
      // Заливка выбранной секции: подсвечивает ИМЕННО её объём,
      // а не красит все детали подряд
      zone: new THREE.MeshBasicMaterial({
        color: "#2563eb", transparent: true, opacity: 0.16,
        depthWrite: false, side: THREE.DoubleSide,
      }),
      swing: new THREE.MeshBasicMaterial({
        color: "#ff9f43", transparent: true, opacity: 0.25,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    };
  }, [a.bodyColorHex, a.facadeColorHex, a.bodyTextureUrl, a.facadeTextureUrl,
      a.bodyColorOverride, a.facadeColorOverride, a.countertopColor,
      a.countertopColorHex, a.countertopTextureUrl, a.countertopStone,
      a.handleFinish, a.handleColor, a.wallColor, a.floorType, a.floorTint]);
}

type Materials = ReturnType<typeof useMaterials>;

// Уникальный ключ детали: имя уникально внутри ряда, ряд различает
// напольный и навесной шкафы кухни
export function partKey(box: Box3D): string {
  return `${box.row ?? "base"}|${box.name}`;
}

// Плавное доведение значения к цели (как доводчик у петли Blum):
// быстро стартует, мягко останавливается
function useSmooth(target: number, speed = 6): { current: number } {
  const ref = useRef(target);
  useFrame((_, dt) => {
    const k = 1 - Math.exp(-speed * Math.min(dt, 0.1));
    ref.current += (target - ref.current) * k;
    if (Math.abs(target - ref.current) < 0.001) ref.current = target;
  });
  return ref;
}

// Короб выдвижного ящика: дно + бока + задняя стенка.
// Без него выезжает «голый фасад» и непонятно, что это ящик.
function DrawerBox({ box, mats }: { box: Box3D; mats: Materials }) {
  const w = box.sx * MM;
  const h = box.sy * MM;
  const d = Math.max(box.sz * 18, 380) * MM;  // глубина короба
  const t = 16 * MM;
  const inner = Math.max(h - t * 2, 0.04);
  return (
    <group>
      {/* Дно */}
      <mesh position={[0, -h / 2 + t, -d / 2]} material={mats.back}>
        <boxGeometry args={[w - t, t, d]} />
      </mesh>
      {/* Бока */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 2 - t / 2), 0, -d / 2]}
          material={mats.panel}>
          <boxGeometry args={[t, inner, d]} />
        </mesh>
      ))}
      {/* Задняя стенка */}
      <mesh position={[0, 0, -d + t / 2]} material={mats.panel}>
        <boxGeometry args={[w - t, inner, t]} />
      </mesh>
    </group>
  );
}

interface PartProps {
  box: Box3D;
  mats: Materials;
  onHover: (name: string | null) => void;
  // Клик по секции: выбор секции для редактирования (простой режим)
  onPickSection?: (ref: SectionRef) => void;
  sectionActive?: boolean;   // секция выбрана или под курсором
  // Открывание ящика кликом (как в мебельных САПР)
  open?: number;             // 0..1
  onToggleOpen?: (key: string) => void;
  travel?: number;           // на сколько мм выдвигается ящик
}

// Деталь: ящики выделены в отдельный компонент — только им нужна
// покадровая анимация выдвижения, остальные детали статичны
function Part(props: PartProps & { inside?: Box3D[] }) {
  // Карго выезжает целиком: ход больше обычного ящика
  if (props.box.kind === "cargo" && props.onToggleOpen) {
    return <DrawerPart {...props} travel={520} />;
  }
  if (props.box.type === "drawer" && props.onToggleOpen) {
    return <DrawerPart {...props} />;
  }
  return <StaticPart {...props} />;
}

// Статичная деталь корпуса (полка, бок, перегородка, штанга)
function StaticPart({
  box, mats, onHover, onPickSection, sectionActive,
}: PartProps) {
  const [hovered, setHovered] = useState(false);
  const pickable = onPickSection && box.section != null;

  const cx = (box.x + box.sx / 2) * MM;
  const cy = (box.y + box.sy / 2) * MM;
  const cz = (box.z + box.sz / 2) * MM;

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    onHover(box.name);
    document.body.style.cursor = pickable ? "pointer" : "grab";
  };
  const out = () => {
    setHovered(false);
    onHover(null);
    document.body.style.cursor = "auto";
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!pickable) return;
    e.stopPropagation();
    onPickSection!({ row: box.row ?? "base", section: box.section! });
  };
  // Красим только при наведении: выбор секции показывает
  // подсвеченный ОБЪЁМ (тип zone), а не все детали разом
  const lit = hovered;

  if (box.type === "rod") {
    return (
      <mesh position={[cx, cy, cz]} rotation={[0, 0, Math.PI / 2]}
        material={lit ? mats.hover : mats.rod}
        onPointerOver={over} onPointerOut={out} onClick={click}>
        <cylinderGeometry args={[(box.sy / 2) * MM, (box.sy / 2) * MM, box.sx * MM, 24]} />
      </mesh>
    );
  }

  // Радиусная угловая полка: четверть круга (kind = "radius:450").
  // Габарит R×R из ядра — это заготовка под раскрой, а скругление
  // рисуем цилиндрическим сектором, чтобы полка выглядела как в жизни
  if (box.kind?.startsWith("radius:")) {
    const r = box.sx * MM;
    return (
      <mesh
        position={[box.x * MM, (box.y + box.sy / 2) * MM,
          (box.z + box.sz) * MM]}
        material={lit ? mats.hover : mats.panel} castShadow receiveShadow
        onPointerOver={over} onPointerOut={out} onClick={click}>
        <cylinderGeometry
          args={[r, r, box.sy * MM, 32, 1, false, -Math.PI / 2, Math.PI / 2]} />
      </mesh>
    );
  }

  // Объём секции: невидимая кликабельная зона. Именно она ловит
  // клик (работает и в пустой секции без полок) и подсвечивается
  // при выборе — вместо покраски всех деталей подряд.
  if (box.type === "zone") {
    return (
      <mesh position={[cx, cy, cz]}
        onPointerOver={over} onPointerOut={out} onClick={click}>
        <boxGeometry args={[box.sx * MM, box.sy * MM, box.sz * MM]} />
        <meshBasicMaterial transparent
          opacity={sectionActive ? 0.16 : 0}
          depthWrite={false} color="#2563eb"
          side={THREE.DoubleSide} />
        {sectionActive && (
          <Edges linewidth={2} threshold={15} color="#2563eb" />
        )}
      </mesh>
    );
  }

  // Наполнение секции рисуется своей моделью, а не прямоугольником
  if (box.type === "accessory") {
    return (
      <group position={[cx, cy, cz]}
        onPointerOver={over} onPointerOut={out} onClick={click}>
        <AccessoryModel box={box} mats={mats} />
      </group>
    );
  }

  if (box.type === "light") {
    // LED-планка: светящийся короб + точечный свет на столешницу
    return (
      <group position={[cx, cy, cz]}>
        <mesh>
          <boxGeometry args={[box.sx * MM, box.sy * MM, box.sz * MM]} />
          <meshStandardMaterial color="#fffbe8" emissive="#ffedb0"
            emissiveIntensity={1.6} />
        </mesh>
        <pointLight position={[0, -0.05, 0.05]} intensity={0.7}
          distance={2.2} decay={1.8} color="#fff3cf" />
      </group>
    );
  }

  // Зеркало трюмо: овал, круг или арка. Рама из материала корпуса —
  // «голое» зеркало выглядит дёшево.
  if (box.type === "mirror" && box.shape && box.shape !== "rect") {
    const rx = (box.sx / 2) * MM;
    const th = box.sz * MM;
    if (box.shape === "arch") {
      // Арка: прямоугольник снизу + полукруг сверху (тренд 2026)
      const h = box.sy * MM;
      const straight = Math.max(h - rx, 0.02);
      return (
        <group position={[cx, cy - box.sy / 2 * MM, cz]}
          onPointerOver={over} onPointerOut={out} onClick={click}>
          <mesh position={[0, straight / 2, 0]} material={mats.mirror}>
            <boxGeometry args={[rx * 2, straight, th]} />
          </mesh>
          <mesh position={[0, straight, 0]} rotation={[Math.PI / 2, 0, 0]}
            material={mats.mirror}>
            <cylinderGeometry args={[rx, rx, th, 40, 1, false, 0, Math.PI]} />
          </mesh>
        </group>
      );
    }
    // Овал и круг: сплюснутый цилиндр + тонкая рама
    const scaleY = box.shape === "round" ? 1 : box.sy / box.sx;
    return (
      <group position={[cx, cy, cz]} scale={[1, scaleY, 1]}
        onPointerOver={over} onPointerOut={out} onClick={click}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.mirror}>
          <cylinderGeometry args={[rx, rx, th, 48]} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.004]}
          material={mats.panel}>
          <cylinderGeometry args={[rx * 1.05, rx * 1.05, th * 0.6, 48]} />
        </mesh>
      </group>
    );
  }

  // Погонаж классики со своим рисунком: каннелюры, капитель,
  // зубчатый пояс, портал вытяжки
  const trimKind = box.type === "trim" ? (box.kind ?? "") : "";
  if (trimKind.startsWith("pilaster:") || trimKind === "capital"
      || trimKind === "dentil" || trimKind === "portal") {
    return (
      <TrimPart box={box} mats={mats} kind={trimKind}
        onHover={onHover} lit={lit} over={over} out={out} click={click} />
    );
  }

  const material = lit ? mats.hover
    : box.type === "back" ? mats.back
    : box.type === "base" ? mats.base
    // Открытый ящик гардеробной: фасада нет, спереди корпусная
    // стенка короба — она и по цвету корпусная, а не фасадная
    : box.type === "drawer" ? (box.kind === "open" ? mats.panel : mats.door)
    // Карниз и пилястры — декор фасадной группы, цвет фасада
    : box.type === "trim" ? mats.door
    : box.type === "top" ? mats.countertop
    : box.type === "mirror" ? mats.mirror
    : mats.panel;

  return (
    <group>
      <mesh position={[cx, cy, cz]} castShadow receiveShadow material={material}
        onPointerOver={over} onPointerOut={out} onClick={click}>
        <boxGeometry args={[box.sx * MM, box.sy * MM, box.sz * MM]} />
        <Edges linewidth={1} threshold={20} color="#00000022" />
      </mesh>
    </group>
  );
}

// Выдвижной ящик: фасад + короб, выезжает кликом с доводчиком.
// Наполнение ВНУТРИ ящика (лоток, разделитель) едет вместе с ним —
// иначе оно висит в воздухе, а в закрытом ящике его не видно.
function DrawerPart({
  box, mats, onHover, sectionActive,
  open = 0, onToggleOpen, travel = 400, inside = [],
}: PartProps & { inside?: Box3D[] }) {
  const [hovered, setHovered] = useState(false);
  const cx = (box.x + box.sx / 2) * MM;
  const cy = (box.y + box.sy / 2) * MM;
  const cz = (box.z + box.sz / 2) * MM;

  const slide = useSmooth(open);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) group.current.position.z = slide.current * travel * MM;
  });

  const lit = hovered;
  return (
    <group ref={group}>
      <mesh position={[cx, cy, cz]} castShadow receiveShadow
        material={lit ? mats.hover : mats.door}
        onPointerOver={(e) => {
          e.stopPropagation(); setHovered(true);
          onHover(`${box.name} — нажми, чтобы открыть`);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false); onHover(null);
          document.body.style.cursor = "auto";
        }}
        onClick={(e) => { e.stopPropagation(); onToggleOpen!(partKey(box)); }}>
        <boxGeometry args={[box.sx * MM, box.sy * MM, box.sz * MM]} />
        <Edges linewidth={1} threshold={20} color="#00000022" />
      </mesh>
      {/* Короб виден, когда ящик выдвинут */}
      <group position={[cx, cy, cz]}>
        <DrawerBox box={box} mats={mats} />
      </group>
      {/* Наполнение внутри ящика: едет вместе с ним */}
      {inside.map((a, i) => (
        <group key={i} position={[
          (a.x + a.sx / 2) * MM, (a.y + a.sy / 2) * MM,
          (a.z + a.sz / 2) * MM - 0.18,
        ]}>
          <AccessoryModel box={a} mats={mats} />
        </group>
      ))}
      {/* Горизонтальная ручка на фасаде */}
      <mesh
        position={[cx, cy + (box.sy / 2 - 30) * MM,
          cz + (box.sz / 2) * MM + 0.014]}
        rotation={[0, 0, Math.PI / 2]} material={mats.handle}>
        <cylinderGeometry
          args={[5 * MM, 5 * MM, Math.min(box.sx * 0.4, 250) * MM, 10]} />
      </mesh>
    </group>
  );
}

// --- Модели наполнения секции ---
// Каждое наполнение рисуется узнаваемо: сушилка — решёткой,
// корзина — сеткой, подсветка — светящейся полосой со светом.
// Иначе в шкафу появляется безликий прямоугольник и непонятно,
// что это вообще такое.
function AccessoryModel({ box, mats }: { box: Box3D; mats: Materials }) {
  const w = box.sx * MM, h = box.sy * MM, d = box.sz * MM;
  const steel = { color: "#b8bec6", metalness: 0.8, roughness: 0.3 };
  const kind = box.kind ?? "";

  // Стеклянная полка: прозрачное полотно с тонкой кромкой
  if (kind === "glass_shelf") {
    return (
      <group>
        <mesh material={mats.glass}>
          <boxGeometry args={[w * 0.98, 0.008, d * 0.92]} />
        </mesh>
        {/* Кромка полки — иначе стекло не читается */}
        <mesh position={[0, 0, d * 0.46]}>
          <boxGeometry args={[w * 0.98, 0.01, 0.004]} />
          <meshStandardMaterial color="#cfd8de" metalness={0.5}
            roughness={0.2} />
        </mesh>
      </group>
    );
  }

  // Подсветка: светящаяся полоса + реальный источник света
  if (kind === "led_shelf" || kind === "mirror_light" || kind === "lift_up") {
    if (kind === "led_shelf" || kind === "mirror_light") {
      // Подсветка зеркала светит ВПЕРЁД (на лицо), а не вниз
      const forMirror = kind === "mirror_light";
      return (
        <group position={forMirror ? [0, 0, d * 0.3] : [0, 0, 0]}>
          <mesh>
            <boxGeometry args={[w * (forMirror ? 0.7 : 0.94), 0.016, 0.026]} />
            <meshStandardMaterial color="#fffbe8" emissive="#ffedb0"
              emissiveIntensity={forMirror ? 2.2 : 1.8} />
          </mesh>
          <pointLight position={[0, -0.06, forMirror ? 0.12 : 0.04]}
            intensity={forMirror ? 0.8 : 0.55}
            distance={1.8} decay={1.8} color="#fff3cf" />
        </group>
      );
    }
    // Подъёмный механизм: два газовых лифта по бокам
    return (
      <group>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * w * 0.42, 0, 0]}
            rotation={[0, 0, Math.PI / 3]}>
            <cylinderGeometry args={[0.011, 0.011, h * 0.9, 10]} />
            <meshStandardMaterial {...steel} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === "cargo_basket") {
    // Проволочная корзина карго: дно-решётка + бортики из прутка
    const bars = Math.max(3, Math.round(d / 0.06));
    return (
      <group>
        <mesh material={mats.accessory} position={[0, -h * 0.45, 0]}>
          <boxGeometry args={[w, 0.006, d]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} material={mats.accessory}
            position={[0, h * 0.28, (s * d) / 2]}>
            <boxGeometry args={[w, 0.006, 0.006]} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`x${s}`} material={mats.accessory}
            position={[(s * w) / 2, h * 0.28, 0]}>
            <boxGeometry args={[0.006, 0.006, d]} />
          </mesh>
        ))}
        {Array.from({ length: bars }, (_, i) => (
          <mesh key={i} material={mats.accessory}
            position={[0, h * 0.14, -d / 2 + (d * (i + 0.5)) / bars]}>
            <boxGeometry args={[w, 0.004, 0.004]} />
          </mesh>
        ))}
      </group>
    );
  }

  // Сушилка: два яруса вертикальных прутьев + поддон
  if (kind === "dish_rack") {
    const bars = Math.max(6, Math.round(w / 0.045));
    return (
      <group>
        {[0.03, -0.06].map((lvl, li) => (
          <group key={li} position={[0, lvl, 0]}>
            {Array.from({ length: bars }, (_, k) => (
              <mesh key={k}
                position={[-w / 2 + (w / (bars - 1)) * k, 0, 0]}
                rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.004, 0.004, d * 0.8, 6]} />
                <meshStandardMaterial {...steel} />
              </mesh>
            ))}
            {/* Продольные связи решётки */}
            {[-0.3, 0.3].map((zz, j) => (
              <mesh key={j} position={[0, 0, zz * d]}
                rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.005, 0.005, w, 6]} />
                <meshStandardMaterial {...steel} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Поддон для стекающей воды */}
        <mesh position={[0, -0.115, 0]}>
          <boxGeometry args={[w * 0.96, 0.008, d * 0.85]} />
          <meshStandardMaterial color="#8d949c" metalness={0.4}
            roughness={0.5} transparent opacity={0.75} />
        </mesh>
      </group>
    );
  }

  // Рейлинг: труба вдоль секции + крючки
  if (kind === "railing") {
    return (
      <group>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.008, 0.008, w * 0.92, 12]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        {[-0.3, -0.1, 0.1, 0.3].map((fx, k) => (
          <mesh key={k} position={[fx * w, -0.028, 0]}>
            <torusGeometry args={[0.016, 0.0035, 8, 14, Math.PI * 1.4]} />
            <meshStandardMaterial {...steel} />
          </mesh>
        ))}
      </group>
    );
  }

  // Корзины и выкатные механизмы: сетчатый короб из прутьев
  if (kind === "pull_basket" || kind === "linen_basket"
      || kind === "bottle_cargo" || kind === "waste_bin") {
    const n = Math.max(4, Math.round(w / 0.05));
    const isBin = kind === "waste_bin";
    return (
      <group>
        {/* Дно */}
        <mesh position={[0, -h / 2, 0]}>
          <boxGeometry args={[w, 0.008, d]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        {isBin ? (
          // Ведро: сплошной пластиковый корпус
          <mesh position={[0, 0, 0]}>
            <cylinderGeometry args={[Math.min(w, d) * 0.42,
              Math.min(w, d) * 0.36, h, 18]} />
            <meshStandardMaterial color="#5d646b" roughness={0.6} />
          </mesh>
        ) : (
          <>
            {/* Вертикальные прутья по периметру */}
            {Array.from({ length: n }, (_, k) => {
              const x = -w / 2 + (w / (n - 1)) * k;
              return [-1, 1].map((sz) => (
                <mesh key={`${k}-${sz}`} position={[x, 0, (sz * d) / 2]}>
                  <cylinderGeometry args={[0.0035, 0.0035, h, 6]} />
                  <meshStandardMaterial {...steel} />
                </mesh>
              ));
            })}
            {/* Обвязка сверху */}
            <mesh position={[0, h / 2, 0]}>
              <boxGeometry args={[w, 0.007, d]} />
              <meshStandardMaterial {...steel} />
            </mesh>
          </>
        )}
      </group>
    );
  }

  // Штанговые: брючница, галстучница, пантограф
  if (kind === "trouser_rack" || kind === "tie_rack"
      || kind === "pantograph") {
    const rows = kind === "tie_rack" ? 2 : 4;
    return (
      <group>
        {Array.from({ length: rows }, (_, k) => (
          <mesh key={k}
            position={[0, h / 2 - (h / rows) * k - 0.01, 0]}
            rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.006, 0.006, w * 0.9, 8]} />
            <meshStandardMaterial {...steel} />
          </mesh>
        ))}
        {/* Направляющие по бокам */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[(s * w) / 2, 0, 0]}>
            <boxGeometry args={[0.008, h, d * 0.9]} />
            <meshStandardMaterial {...steel} />
          </mesh>
        ))}
      </group>
    );
  }

  // Обувница: наклонные полки
  if (kind === "shoe_rack") {
    return (
      <group>
        {[0, 1, 2].map((k) => (
          <mesh key={k} position={[0, h / 2 - k * (h / 3) - 0.02, 0]}
            rotation={[-0.35, 0, 0]}>
            <boxGeometry args={[w, 0.012, d * 0.75]} />
            <meshStandardMaterial map={mats.panel.map} roughness={0.6} />
          </mesh>
        ))}
      </group>
    );
  }

  // Лоток для приборов и разделители: перегородки внутри ящика
  if (kind === "cutlery_tray" || kind === "drawer_divider") {
    const cells = 5;
    return (
      <group>
        <mesh>
          <boxGeometry args={[w, 0.006, d]} />
          <meshStandardMaterial color="#8a8f96" roughness={0.7} />
        </mesh>
        {Array.from({ length: cells - 1 }, (_, k) => (
          <mesh key={k}
            position={[-w / 2 + (w / cells) * (k + 1), 0.018, 0]}>
            <boxGeometry args={[0.005, 0.036, d * 0.95]} />
            <meshStandardMaterial color="#9aa0a6" roughness={0.6} />
          </mesh>
        ))}
      </group>
    );
  }

  // Угловая карусель: круглые вращающиеся полки
  if (kind === "corner_carousel") {
    const r = Math.min(w, d) * 0.45;
    return (
      <group>
        <mesh rotation={[0, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, h, 10]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, (s * h) / 3, 0]}>
            <cylinderGeometry args={[r, r, 0.014, 28, 1, false,
              0, Math.PI * 1.5]} />
            <meshStandardMaterial color="#c7ccd2" metalness={0.5}
              roughness={0.45} />
          </mesh>
        ))}
      </group>
    );
  }

  // Органайзер под мойку: полка вокруг сифона
  return (
    <group>
      <mesh>
        <boxGeometry args={[w, 0.012, d]} />
        <meshStandardMaterial color="#a8aeb5" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[w * 0.9, 0.006, d * 0.85]} />
        <meshStandardMaterial color="#b6bcc3" roughness={0.55} />
      </mesh>
    </group>
  );
}

// Ручка выбранной модели; координаты локальные относительно двери
function Handle({ model, mats, doorH, x, z }: {
  model: Appearance["handleModel"];
  mats: Materials;
  doorH: number;
  x: number; // мм, локальный X на двери
  z: number; // мм, наружная поверхность двери
}) {
  const r = 7 * MM;
  // Ракушка и кнопка рендерятся круглой ручкой
  if (model === "knob" || model === "shell") {
    return (
      <group position={[x * MM, (doorH / 2) * MM, z * MM + 0.02]}>
        <mesh material={mats.handle} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[16 * MM, 12 * MM, 0.028, 16]} />
        </mesh>
      </group>
    );
  }
  // Профиль-ручка длиннее рейлинга, торцевая — короткая планка
  const len = model === "railing" ? 320 * MM
    : model === "profile" ? 420 * MM
    : model === "edge" ? 140 * MM
    : 180 * MM;
  return (
    <group position={[x * MM, (doorH / 2) * MM, z * MM + 0.018]}>
      <mesh material={mats.handle}>
        <cylinderGeometry args={[r, r, len, 12]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.handle}
          position={[0, s * (len / 2 - r), -0.009]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r * 0.7, r * 0.7, 0.018, 10]} />
        </mesh>
      ))}
    </group>
  );
}

// Дверь на петлях: поворот вокруг вертикальной оси у края
function HingedDoor({
  box, mats, open, transparent, appearance, onHover,
  onPickSection, sectionActive, onToggleOpen,
}: {
  box: Box3D;
  mats: Materials;
  open: number; // 0..1
  transparent: boolean;
  appearance: Appearance;
  onHover: (name: string | null) => void;
  onPickSection?: (ref: SectionRef) => void;
  sectionActive?: boolean;
  onToggleOpen?: (key: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  // ПРАВИЛО: фасад открывается кликом, секцию выбирают по корпусу
  const openable = !!onToggleOpen;
  const pickable = !openable && onPickSection && box.section != null;
  // Сторона петель приходит из ядра: петли всегда на стойке
  const hingeOnLeft = box.hinge !== "right";
  const hx = hingeOnLeft ? box.x : box.x + box.sx;

  // Плавное открывание с доводчиком, как у настоящей петли
  // Вид фасада и механизм приходят из ядра одной строкой
  const kindParts = (box.kind ?? "solid:swing").split(":");
  const facadeKind = kindParts[0];
  const openKind = kindParts[1] ?? "swing";
  // Раскладка витража приходит из ядра строкой "3x2" (или "3x2a" — арка)
  // Раскладка приходит как "3x2@cross_arcs"
  const gridSpec = (kindParts[2] ?? "1x1").split("@")[0];
  const gridStyle = (kindParts[2] ?? "").split("@")[1] ?? "grid";
  // Цвет алюминиевого профиля, отделка фасада и узор решётки
  const frameColor = kindParts[3] ?? "none";
  const facadeFinish = kindParts[4] ?? "plain";
  const latticePattern = kindParts[5] ?? "mesh";
  const glassTint = kindParts[6] ?? "clear";
  const isCurved = kindParts[7] === "curved";
  const facadeDecor = kindParts[8] ?? "none";
  const slidingDividers = Number(kindParts[9] ?? 0);
  const gridArch = gridStyle === "arch" || gridStyle === "gothic";
  const [gridCols, gridRows] = gridSpec.split("x")
    .map((n) => Math.max(1, Number(n) || 1));
  // Классика: рамка + вставка (филёнка/стекло/решётка)
  const isFramed = facadeKind === "frame" || facadeKind === "frame_glass"
    || facadeKind === "lattice";
  const isLift = openKind === "lift";
  // Откидной вниз: ось на НИЖНЕЙ кромке, фасад ложится горизонтально
  const isDrop = openKind === "drop";
  // Купе: полотно едет вбок по рельсам, ничего не вращается
  const isSliding = openKind === "sliding";

  const smooth = useSmooth(open);
  const pivot = useRef<THREE.Group>(null);
  // Ось подъёмного фасада — ВЕРХНЯЯ КРОМКА проёма, там стоит петля.
  // У навесного шкафа это ~1450мм от пола, и она НЕ ДВИГАЕТСЯ.
  const liftBaseY = (box.y + box.sy) * MM;
  // БАЗОВЫЕ координаты оси для каждого механизма — те же, что в JSX.
  // useFrame всегда пишет position ОТ НИХ, а не от нуля: однажды
  // фасады уже улетали, когда анимация затирала позицию из JSX
  const baseX = isLift || isDrop ? (box.x + box.sx / 2) * MM
    : isSliding ? 0 : hx * MM;
  // Куда едет полотно купе: чередуем стороны, чтобы соседние
  // полотна разъезжались в разные стороны и открывали проём
  const slideDir = box.hinge === "front" ? 1 : -1;
  useFrame(() => {
    if (!pivot.current) return;
    if (isSliding) {
      pivot.current.rotation.x = 0;
      pivot.current.rotation.y = 0;
      pivot.current.position.y = 0;
      pivot.current.position.x = baseX + smooth.current * slideDir
        * box.sx * 0.92 * MM;
      return;
    }
    pivot.current.position.x = baseX;
    if (isDrop) {
      // Секретер/бар: фасад откидывается ВНИЗ на нижней петле
      // и ложится почти горизонтально (ограничители держат ~85°)
      pivot.current.rotation.y = 0;
      pivot.current.rotation.x = smooth.current * 1.48;
      pivot.current.position.y = box.y * MM;
      return;
    }
    if (isLift) {
      // Подъёмный (Blum Aventos HK): фасад ПОВОРАЧИВАЕТСЯ на верхней
      // петле и встаёт горизонтально над шкафом, открывая проём.
      // Петля при этом остаётся на месте — механизм не поднимает
      // фасад целиком. Раньше к повороту добавлялся подъём всей оси,
      // и фасад срывался со шкафа и улетал в воздух.
      pivot.current.rotation.y = 0;
      pivot.current.rotation.x = -smooth.current * LIFT_ANGLE;
      pivot.current.position.y = liftBaseY;
    } else {
      // Распашной: ось стоит на полу (y=0), наклона нет. Сбрасываем
      // обе величины — иначе фасад помнит позу от подъёмного режима
      pivot.current.rotation.x = 0;
      pivot.current.position.y = 0;
      pivot.current.rotation.y =
        smooth.current * MAX_DOOR_ANGLE * (hingeOnLeft ? -1 : 1);
    }
  });

  const lit = hovered;
  const material = lit ? mats.hover
    : transparent ? mats.doorGhost
    : (facadeKind === "glass" || facadeKind === "frame_glass")
      ? (glassTint === "bronze" ? mats.glassBronze
        : glassTint === "graphite" ? mats.glassGraphite
        : glassTint === "matte" ? mats.glassMatte : mats.glass)
    : facadeKind === "mirror" ? mats.mirror
    : mats.door;

  return (
    // Имя детали переносим в объект сцены: по нему деталь можно
    // найти в 3D и проверить её положение числами
    <group ref={pivot} name={box.name}
      // Низ и высота проёма — для самопроверки сцены: по ним видно,
      // что фасад не уехал со своего места после анимации
      userData={{ baseY: box.y, h: box.sy, lift: isLift,
        baseX, sliding: isSliding }}
      position={[
        isLift || isDrop ? (box.x + box.sx / 2) * MM
          : isSliding ? 0 : hx * MM,
        isLift ? (box.y + box.sy) * MM : isDrop ? box.y * MM : 0,
        box.z * MM,
      ]}>
      <mesh
        position={isLift
          ? [0, -(box.sy / 2) * MM, (box.sz / 2) * MM]
          : isDrop
          ? [0, (box.sy / 2) * MM, (box.sz / 2) * MM]
          : isSliding
          ? [(box.x + box.sx / 2) * MM, (box.y + box.sy / 2) * MM,
             (box.sz / 2) * MM]
          : [(hingeOnLeft ? box.sx / 2 : -box.sx / 2) * MM,
             (box.y + box.sy / 2) * MM, (box.sz / 2) * MM]}
        castShadow material={material}
        onPointerOver={(e) => {
          e.stopPropagation(); setHovered(true);
          onHover(openable ? `${box.name} — нажми, чтобы открыть` : box.name);
          document.body.style.cursor = openable || pickable ? "pointer" : "grab";
        }}
        onPointerOut={() => {
          setHovered(false); onHover(null);
          document.body.style.cursor = "auto";
        }}
        onClick={(e) => {
          if (openable) {
            e.stopPropagation();
            onToggleOpen(partKey(box));
            return;
          }
          if (!pickable) return;
          e.stopPropagation();
          onPickSection!({ row: box.row ?? "base", section: box.section! });
        }}
      >
        {isCurved ? (
          // Гнутый радиусный фасад: сектор цилиндра. Радиус берём
          // от ширины створки — так гнут на вакуумном прессе
          <cylinderGeometry args={[
            (box.sx * MM) / 1.3, (box.sx * MM) / 1.3, box.sy * MM,
            24, 1, true, -0.65, 1.3,
          ]} />
        ) : (
          <boxGeometry args={[box.sx * MM, box.sy * MM, box.sz * MM]} />
        )}
        <Edges linewidth={1} threshold={20} color="#00000033" />
      </mesh>
      {/* Резной декор на фасаде: розетка/картуш по центру */}
      {!transparent && facadeDecor !== "none" && facadeDecor !== "carving" && (
        <FacadeDecor kind={facadeDecor} w={box.sx * MM} h={box.sy * MM}
          mat={mats.door}
          pos={isLift ? [0, -(box.sy / 2) * MM, (box.sz / 2) * MM + 0.004]
            : isDrop ? [0, (box.sy / 2) * MM, (box.sz / 2) * MM + 0.004]
            : isSliding
            ? [(box.x + box.sx / 2) * MM, (box.y + box.sy / 2) * MM,
               (box.sz / 2) * MM + 0.004]
            : [(hingeOnLeft ? box.sx / 2 : -box.sx / 2) * MM,
               (box.y + box.sy / 2) * MM, (box.sz / 2) * MM + 0.004]} />
      )}
      {/* Купе: горизонтальные профили делят полотно (фото-референс) */}
      {!transparent && isSliding && slidingDividers > 0 && (
        <group position={[(box.x + box.sx / 2) * MM,
          (box.y + box.sy / 2) * MM, (box.sz / 2) * MM + 0.003]}>
          {Array.from({ length: slidingDividers }, (_, k) => (
            <mesh key={k} material={mats.profileBlack}
              position={[0, -box.sy * MM / 2
                + (box.sy * MM * (k + 1)) / (slidingDividers + 1), 0]}>
              <boxGeometry args={[box.sx * MM, 0.016, 0.006]} />
            </mesh>
          ))}
        </group>
      )}
      {/* Рамка фасада. У рамочного (классика) бруски настоящие —
          80мм, как в деталировке ядра; у безрамочной витрины это
          узкий алюминиевый профиль вокруг стекла */}
      {!transparent && facadeKind !== "solid" && (() => {
        const fw = (isFramed ? 80 : 30) * MM;
        const iw = Math.max(box.sx * MM - 2 * fw, 0.01); // просвет вставки
        const ih = Math.max(box.sy * MM - 2 * fw, 0.01);
        const th = box.sz * MM * 0.9;
        // Чёрный/золотой алюминий вокруг стекла — тренд витрин
        const frameMat = frameColor === "black" ? mats.profileBlack
          : frameColor === "gold" ? mats.profileGold
          : frameColor === "silver" ? mats.profileSilver
          : mats.door;
        // Переплёт рисуем только там, где есть стекло
        const hasGlass = facadeKind === "glass"
          || facadeKind === "frame_glass";
        return (
          <group position={isLift
            ? [0, -(box.sy / 2) * MM, (box.sz / 2) * MM + 0.002]
            : isDrop
            ? [0, (box.sy / 2) * MM, (box.sz / 2) * MM + 0.002]
            : isSliding
            ? [(box.x + box.sx / 2) * MM, (box.y + box.sy / 2) * MM,
               (box.sz / 2) * MM + 0.002]
            : [(hingeOnLeft ? box.sx / 2 : -box.sx / 2) * MM,
               (box.y + box.sy / 2) * MM, (box.sz / 2) * MM + 0.002]}>
            {/* Рамка выступает ВПЕРЁД, филёнка утоплена — только так
                видно, что фасад рамочный, а не крашеная плита */}
            {[1, -1].map((sy) => (
              <mesh key={`h${sy}`}
                position={[0, sy * (box.sy * MM - fw) / 2, th * 0.35]}
                material={frameMat} castShadow>
                <boxGeometry args={[box.sx * MM, fw, th * 0.7]} />
              </mesh>
            ))}
            {[1, -1].map((sx) => (
              <mesh key={`v${sx}`}
                position={[sx * (box.sx * MM - fw) / 2, 0, th * 0.35]}
                material={frameMat} castShadow>
                <boxGeometry args={[fw, box.sy * MM, th * 0.7]} />
              </mesh>
            ))}
            {/* Фаска вокруг филёнки: узкий скос ловит свет и даёт
                ту самую «тень по канту», по которой узнают классику */}
            {isFramed && facadeKind === "frame" && (
              <group>
                {[1, -1].map((sy) => (
                  <mesh key={`bh${sy}`}
                    position={[0, sy * (ih / 2 + 0.008), th * 0.15]}
                    rotation={[sy * 0.6, 0, 0]} material={mats.door}>
                    <boxGeometry args={[iw, 0.018, 0.004]} />
                  </mesh>
                ))}
                {[1, -1].map((sx) => (
                  <mesh key={`bv${sx}`}
                    position={[sx * (iw / 2 + 0.008), 0, th * 0.15]}
                    rotation={[0, sx * 0.6, 0]} material={mats.door}>
                    <boxGeometry args={[0.018, ih, 0.004]} />
                  </mesh>
                ))}
              </group>
            )}
            {/* Раскладка: вертикальные и горизонтальные планки */}
            {hasGlass && Array.from({ length: gridCols - 1 }, (_, k) => (
              <mesh key={`gc${k}`} material={frameMat}
                position={[-iw / 2 + (iw * (k + 1)) / gridCols, 0, 0]}>
                <boxGeometry args={[0.014, ih, th * 0.8]} />
              </mesh>
            ))}
            {hasGlass && Array.from({ length: gridRows - 1 }, (_, k) => (
              <mesh key={`gr${k}`} material={frameMat}
                position={[0, -ih / 2 + (ih * (k + 1)) / gridRows, 0]}>
                <boxGeometry args={[iw, 0.014, th * 0.8]} />
              </mesh>
            ))}
            {/* Арочная раскладка: гнутая планка по полуокружности */}
            {hasGlass && gridArch && (
              <mesh material={frameMat}
                position={[0, ih / 2 - iw / 2, th * 0.4]}>
                <ringGeometry args={[iw / 2 - 0.014, iw / 2, 48, 1, 0, Math.PI]} />
              </mesh>
            )}
            {/* Криволинейные раскладки классики: встречные дуги.
                «Песочные часы» — две дуги вершинами внутрь, «дуги
                крест-накрест» — четыре дуги ромбом, «ромб» — сетка
                под 45°. Именно так выглядят витражи на референсах */}
            {hasGlass && (gridStyle === "hourglass"
              || gridStyle === "cross_arcs") && (
              <ArcTracery w={iw} h={ih} z={th * 0.4} mat={frameMat}
                style={gridStyle} />
            )}
            {hasGlass && gridStyle === "diamond" && (
              <DiamondTracery w={iw} h={ih} z={th * 0.4} mat={frameMat} />
            )}
            {/* Решётчатая вставка: узор задаётся отдельно от типа */}
            {facadeKind === "lattice" && (
              <LatticeInsert w={iw} h={ih} z={th * 0.45}
                pattern={latticePattern} mat={frameMat} />
            )}
          </group>
        );
      })()}
      {/* Реечный фасад: вертикальные фрезерованные рейки шагом 50мм.
          На раскрой не влияют — это фрезеровка, но видеть их надо */}
      {!transparent && facadeFinish === "slatted" && (
        <group position={isLift
          ? [0, -(box.sy / 2) * MM, (box.sz / 2) * MM + 0.002]
          : isDrop
          ? [0, (box.sy / 2) * MM, (box.sz / 2) * MM + 0.002]
          : isSliding
          ? [(box.x + box.sx / 2) * MM, (box.y + box.sy / 2) * MM,
             (box.sz / 2) * MM + 0.002]
          : [(hingeOnLeft ? box.sx / 2 : -box.sx / 2) * MM,
             (box.y + box.sy / 2) * MM, (box.sz / 2) * MM + 0.002]}>
          {Array.from(
            { length: Math.max(1, Math.floor(box.sx / 50)) - 1 },
            (_, k) => (
              <mesh key={k} material={mats.slat}
                position={[(-box.sx / 2 + (k + 1) * 50) * MM, 0, 0]}>
                <boxGeometry args={[0.008, box.sy * MM, 0.004]} />
              </mesh>
            ))}
        </group>
      )}
      {!transparent && !isLift && !isDrop && !isSliding && (
        <group position={[0, box.y * MM, 0]}>
          <Handle
            model={appearance.handleModel} mats={mats} doorH={box.sy}
            x={hingeOnLeft ? box.sx - 45 : -(box.sx - 45)}
            z={box.sz}
          />
        </group>
      )}
      {/* Сектор поворота на полу: сколько места занимает открытая дверь.
          У подъёмного фасада его нет — он уходит вверх, а не вбок */}
      {open > 0.02 && !isLift && !isDrop && !isSliding && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} material={mats.swing}>
          <ringGeometry args={[
            0, box.sx * MM, 24, 1,
            hingeOnLeft ? Math.PI / 2 : Math.PI / 2 - MAX_DOOR_ANGLE,
            MAX_DOOR_ANGLE,
          ]} />
        </mesh>
      )}
    </group>
  );
}

// Бытовая техника: габаритные макеты, чтобы проектировать мебель вокруг
const APPLIANCE_COLORS: Record<string, string> = {
  fridge: "#e7eaee",
  stove: "#3a3f45",
  hood: "#aeb6bd",
  dishwasher: "#d5d9de",
  washer: "#f0f1f3",
};

const APPLIANCE_LABELS: Record<string, string> = {
  fridge: "Холодильник", stove: "Плита", hood: "Вытяжка",
  dishwasher: "Посудомойка", washer: "Стиральная машина",
  // Переводится при показе (см. applianceLabel ниже)
};

// Детализированные модели техники: узнаваемые, не «просто коробки».
// Все размеры — от габаритов пользователя (w/h/d в метрах).
function ApplianceModel({ type, w, h, d, tint }: {
  type: string; w: number; h: number; d: number; tint: string | null;
}) {
  const steel = tint ?? "#d7dbdf";
  const dark = "#22262b";

  if (type === "fridge") {
    const split = h * 0.62; // граница холодильник/морозилка
    return (
      <group>
        <RoundedBox castShadow position={[0, h / 2, 0]}
          args={[w, h, d]} radius={Math.min(0.018, w * 0.06)} smoothness={4}>
          <meshStandardMaterial color={tint ?? "#e8ebee"}
            metalness={0.55} roughness={0.3} />
        </RoundedBox>
        {/* Линия между дверями */}
        <mesh position={[0, split, d / 2 + 0.002]}>
          <boxGeometry args={[w, 0.008, 0.004]} />
          <meshStandardMaterial color="#9aa0a6" />
        </mesh>
        {/* Ручки обеих дверей */}
        {[split + (h - split) / 2, split / 2 + 0.05].map((hy, k) => (
          <mesh key={k} position={[-w / 2 + 0.05, hy, d / 2 + 0.025]}>
            <cylinderGeometry args={[0.012, 0.012, Math.min(0.35, h * 0.2), 10]} />
            <meshStandardMaterial color="#aeb4ba" metalness={0.9} roughness={0.2} />
          </mesh>
        ))}
      </group>
    );
  }

  if (type === "stove") {
    const burners: [number, number][] = [
      [-w / 4, -d / 4], [w / 4, -d / 4], [-w / 4, d / 5], [w / 4, d / 5],
    ];
    return (
      <group>
        <RoundedBox castShadow position={[0, h / 2, 0]}
          args={[w, h, d]} radius={Math.min(0.016, w * 0.05)} smoothness={4}>
          <meshStandardMaterial color={steel} metalness={0.6} roughness={0.35} />
        </RoundedBox>
        {/* Варочная поверхность */}
        <mesh position={[0, h + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.96, d * 0.96]} />
          <meshStandardMaterial color="#15181c" roughness={0.25} metalness={0.4} />
        </mesh>
        {/* Конфорки */}
        {burners.map(([bx, bz], k) => (
          <mesh key={k} position={[bx, h + 0.007, bz]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[Math.min(w, d) * 0.14, 24]} />
            <meshStandardMaterial color="#000" roughness={0.5} />
          </mesh>
        ))}
        {/* Дверца духовки со стеклом и ручкой */}
        <mesh position={[0, h * 0.42, d / 2 + 0.003]}>
          <planeGeometry args={[w * 0.8, h * 0.42]} />
          <meshStandardMaterial color={dark} roughness={0.2} metalness={0.5} />
        </mesh>
        <mesh position={[0, h * 0.68, d / 2 + 0.02]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, w * 0.7, 10]} />
          <meshStandardMaterial color="#aeb4ba" metalness={0.9} roughness={0.2} />
        </mesh>
        {/* Ручки-регуляторы */}
        {[-0.3, -0.1, 0.1, 0.3].map((fx, k) => (
          <mesh key={k} position={[fx * w, h * 0.86, d / 2 + 0.012]}
            rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.014, 0.014, 0.02, 12]} />
            <meshStandardMaterial color={dark} roughness={0.4} />
          </mesh>
        ))}
      </group>
    );
  }

  if (type === "hood") {
    // Встраиваемая вытяжка: плоский корпус, который прячется
    // в навесной шкаф. Снаружи видна только нижняя панель с
    // фильтрами и выдвижным козырьком — так они и ставятся.
    return (
      <group>
        {/* Корпус, уходящий в шкаф */}
        <RoundedBox castShadow position={[0, h / 2, 0]}
          args={[w * 0.94, h, d * 0.8]} radius={0.012} smoothness={4}>
          <meshStandardMaterial color={steel} metalness={0.6} roughness={0.35} />
        </RoundedBox>
        {/* Нижняя панель с жировыми фильтрами */}
        <mesh position={[0, 0.004, 0]}>
          <boxGeometry args={[w, 0.02, d * 0.9]} />
          <meshStandardMaterial color="#9aa1a8" metalness={0.75}
            roughness={0.3} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * w * 0.24, -0.008, 0]}
            rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[w * 0.4, d * 0.7]} />
            <meshStandardMaterial color="#7f868d" metalness={0.85}
              roughness={0.25} />
          </mesh>
        ))}
        {/* Выдвижной козырёк спереди */}
        <mesh position={[0, h * 0.28, d * 0.5]}>
          <boxGeometry args={[w, h * 0.42, 0.03]} />
          <meshStandardMaterial color={steel} metalness={0.6}
            roughness={0.35} />
        </mesh>
        {/* Кнопки управления на козырьке */}
        {[-0.3, -0.15, 0, 0.15].map((fx, k) => (
          <mesh key={k} position={[fx * w, h * 0.28, d * 0.5 + 0.018]}>
            <cylinderGeometry args={[0.008, 0.008, 0.006, 10]} />
            <meshStandardMaterial color="#2b3036" roughness={0.5} />
          </mesh>
        ))}
        {/* Воздуховод вверх, к потолку */}
        <mesh position={[0, h * 1.4, -d * 0.15]}>
          <boxGeometry args={[0.12, h * 1.6, 0.12]} />
          <meshStandardMaterial color={steel} metalness={0.7}
            roughness={0.35} transparent opacity={0.55} />
        </mesh>
      </group>
    );
  }

  if (type === "washer") {
    return (
      <group>
        <RoundedBox castShadow position={[0, h / 2, 0]}
          args={[w, h, d]} radius={Math.min(0.02, w * 0.06)} smoothness={4}>
          <meshStandardMaterial color={tint ?? "#f2f4f5"}
            metalness={0.15} roughness={0.4} />
        </RoundedBox>
        {/* Люк: кольцо + тёмное стекло */}
        <mesh position={[0, h * 0.45, d / 2 + 0.004]}>
          <torusGeometry args={[Math.min(w, h) * 0.28, 0.02, 12, 32]} />
          <meshStandardMaterial color="#c7ccd1" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0, h * 0.45, d / 2 + 0.005]}>
          <circleGeometry args={[Math.min(w, h) * 0.26, 32]} />
          <meshStandardMaterial color="#171b20" roughness={0.15} metalness={0.5} />
        </mesh>
        {/* Панель управления */}
        <mesh position={[0, h * 0.9, d / 2 + 0.003]}>
          <planeGeometry args={[w * 0.9, h * 0.1]} />
          <meshStandardMaterial color="#dde1e4" roughness={0.5} />
        </mesh>
        <mesh position={[-w * 0.3, h * 0.9, d / 2 + 0.012]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.015, 16]} />
          <meshStandardMaterial color="#8f959b" metalness={0.6} roughness={0.3} />
        </mesh>
      </group>
    );
  }

  // dishwasher и прочее: стальной фасад с полосой управления и ручкой
  return (
    <group>
      <RoundedBox castShadow position={[0, h / 2, 0]}
        args={[w, h, d]} radius={Math.min(0.016, w * 0.05)} smoothness={4}>
        <meshStandardMaterial color={steel} metalness={0.6} roughness={0.35} />
      </RoundedBox>
      <mesh position={[0, h * 0.93, d / 2 + 0.003]}>
        <planeGeometry args={[w * 0.96, h * 0.1]} />
        <meshStandardMaterial color="#3a4046" roughness={0.3} metalness={0.5} />
      </mesh>
      <mesh position={[0, h * 0.82, d / 2 + 0.02]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, w * 0.7, 10]} />
        <meshStandardMaterial color="#aeb4ba" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

function Appliances({
  appliances, onHover, onStartDrag, onRotate, collisions,
}: {
  appliances: Appearance["appliances"];
  onHover: (name: string | null) => void;
  onStartDrag: (index: number, e: ThreeEvent<PointerEvent>) => void;
  onRotate: (index: number) => void;
  collisions: Set<number>;
}) {
  return (
    <>
      {appliances.map((a, i) => a.enabled && (
        <group key={a.type}
          position={[a.x * MM, a.mountY * MM, a.z * MM]}
          // Поворот: у противоположной стены техника разворачивается
          // лицом в комнату, а не в стену
          rotation={[0, ((a.rot ?? 0) * Math.PI) / 180, 0]}
          onPointerDown={(e) => onStartDrag(i, e)}
          onDoubleClick={(e) => { e.stopPropagation(); onRotate(i); }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "grab";
            onHover(`${t(APPLIANCE_LABELS[a.type])} ${a.width}×${a.height}×${a.depth}`
              + " " + t("— двойной клик развернёт"));
          }}
          onPointerOut={() => { document.body.style.cursor = "auto"; onHover(null); }}
        >
          <ApplianceModel type={a.type}
            w={a.width * MM} h={a.height * MM} d={a.depth * MM}
            tint={collisions.has(i) ? "#e8734a" : a.color} />
        </group>
      ))}
    </>
  );
}

// Мойка со смесителем: чаша, врезанная в столешницу, + изогнутый кран.
// Ставится на столешницу, передвигается мышкой.
function SinkModel({ w, d }: { w: number; d: number }) {
  const bowlW = w * 0.72, bowlD = d * 0.6;
  const rim = 0.012;              // бортик накладной мойки над столешницей
  const steel = { color: "#c2c8cf", metalness: 0.88, roughness: 0.22 };
  return (
    <group>
      {/* Бортик мойки: приподнят над столешницей, иначе выглядел
          бы пятном на ней (мойка накладная) */}
      <mesh position={[0, rim / 2, 0]}>
        <boxGeometry args={[bowlW + 0.06, rim, bowlD + 0.06]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      {/* Чаша: тёмное нутро видно сверху */}
      <mesh position={[0, -0.085, 0]}>
        <boxGeometry args={[bowlW, 0.17, bowlD]} />
        <meshStandardMaterial color="#7d848b" metalness={0.85} roughness={0.35} />
      </mesh>
      <mesh position={[0, rim + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[bowlW - 0.02, bowlD - 0.02]} />
        <meshStandardMaterial color="#5c646c" metalness={0.7} roughness={0.4} />
      </mesh>
      {/* Слив */}
      <mesh position={[0, rim + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.035, 20]} />
        <meshStandardMaterial color="#3a4046" metalness={0.9} roughness={0.3} />
      </mesh>
      {/* Смеситель: высокий, с рычагом — виден издалека */}
      <group position={[0, rim, -bowlD / 2 - 0.04]}>
        <mesh position={[0, 0.018, 0]}>
          <cylinderGeometry args={[0.026, 0.034, 0.036, 20]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        {/* Стойка */}
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.017, 0.019, 0.28, 16]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        {/* Изогнутый излив над чашей */}
        <mesh position={[0, 0.30, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.07, 0.016, 14, 20, Math.PI]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        {/* Аэратор на конце излива */}
        <mesh position={[0, 0.245, 0.14]}>
          <cylinderGeometry args={[0.018, 0.015, 0.03, 14]} />
          <meshStandardMaterial color="#aeb4ba" metalness={0.9} roughness={0.2} />
        </mesh>
        {/* Рычаг управления */}
        <mesh position={[0, 0.055, -0.045]} rotation={[0.5, 0, 0]}>
          <boxGeometry args={[0.022, 0.018, 0.09]} />
          <meshStandardMaterial {...steel} />
        </mesh>
      </group>
    </group>
  );
}

// Стандартные виды, как в мебельных САПР: клиенту не надо
// крутить мышкой, чтобы посмотреть фасад «в лоб».
export type ViewMode = "iso" | "front" | "top" | "side";

/**
 * КАДР СТРОИТСЯ ПО МЕБЕЛИ, А НЕ ПО КОМНАТЕ (правка автор проекта, этап 5).
 *
 * ЧТО БЫЛО СЛОМАНО И ПОЧЕМУ «НЕКОМФОРТНО, ЧТО НИ НАЖМИ». Камера
 * смотрела в центр КОМНАТЫ (0, 0, 0) и вокруг него же вращалась. А
 * мебель стоит у стены — на полтора метра в стороне. Из-за этого:
 *   · шкаф был не в центре кадра, а сбоку, и половину картинки занимал
 *     пустой пол;
 *   · при вращении мышью мебель уезжала по кругу, как на карусели, —
 *     вращалась-то не она, а точка посреди комнаты;
 *   · колесо приближало к центру комнаты, то есть «мимо» мебели;
 *   · чем больше комната, тем дальше улетала камера, хотя шкаф тот же.
 * Никакой настройкой это не лечилось: клиент крутил и не мог поймать
 * нормальный ракурс. Это и есть «непрофессионально».
 *
 * КАК ПРАВИЛЬНО (так делают все мебельные САПР). Считаем габаритный
 * ящик самой мебели, ставим точку вращения в его ЦЕНТР и отводим
 * камеру ровно настолько, чтобы изделие заполнило кадр с небольшим
 * полем. Тогда:
 *   · мебель всегда в центре экрана и занимает его целиком;
 *   · вращение идёт ВОКРУГ изделия — оно остаётся на месте, поворачивается;
 *   · приближение идёт К изделию;
 *   · шкаф на 4 метра и тумба на 40 сантиметров смотрятся одинаково
 *     хорошо: расстояние считается от их размера.
 */

// Ракурс «три четверти» — стандарт мебельной подачи: видно фасад и
// боковину сразу, изделие читается объёмным, а не плоской картинкой
const ISO_AZIMUTH = 32 * Math.PI / 180;
/**
 * Наклон камеры к горизонту ЗАВИСИТ ОТ ВЫСОТЫ ИЗДЕЛИЯ.
 *
 * Один угол на всё не годится, и это не вкусовщина:
 *   · шкаф под потолок с большого угла разворачивается крышкой к
 *     зрителю и врёт по высоте — кажется приземистее, чем он есть;
 *   · стол с малого угла показывает только торец столешницы: главную
 *     свою поверхность, ради которой его и заказывают, он прячет.
 * Поэтому высокая мебель снимается почти в лоб (13°), низкая — сверху
 * (28°), между ними плавный переход. Так работает любая мебельная
 * фотосъёмка: камера поднимается тем выше, чем ниже предмет.
 */
function isoElevation(height: number): number {
  const LOW = 0.5, HIGH = 2.0;        // метры
  const k = Math.min(1, Math.max(0, (height - LOW) / (HIGH - LOW)));
  return ((28 - k * 15) * Math.PI) / 180;
}
// Поле вокруг изделия: 8% воздуха. Без запаса углы шкафа режутся
// кромкой экрана, с большим — мебель мельчает
const FIT_MARGIN = 1.08;

/** Габаритный ящик мебели в МЕТРАХ (мировые координаты сцены). */
export interface Frame {
  cx: number; cy: number; cz: number;   // центр
  w: number; h: number; d: number;      // габариты
  /**
   * КУДА СМОТРИТ ФАСАД, в радианах (разворот мебели в комнате).
   *
   * Камера обязана стоять СО СТОРОНЫ ФАСАДА — у противоположной стены,
   * лицом к мебели. Это не украшение: у шкафа лицо одно, и показывать
   * клиенту его затылок бессмысленно, а если мебель развёрнута к
   * другой стене, фиксированный угол в мировых координатах уводит
   * камеру ровно за неё.
   */
  face: number;
}

/**
 * Насколько отвести камеру, чтобы изделие заполнило кадр.
 *
 * Считаем ЧЕСТНО по проекции: сколько градусов займёт высота изделия и
 * сколько — его ширина с учётом разворота на три четверти. Берём
 * большее из двух и добавляем половину глубины, чтобы передний угол не
 * упирался в стекло экрана.
 *
 * ПОЧЕМУ НЕ ПО ОПИСАННОЙ СФЕРЕ (так проще, и так делают многие). Сфера
 * вокруг шкафа 1,8 × 2,2 м имеет радиус почти полтора метра, и камера
 * уезжает на лишний метр: изделие висит в кадре маленьким, вокруг
 * воздух. На широком экране это особенно заметно — по бокам пустота.
 *
 * ПОЧЕМУ УЧИТЫВАЕМ ФОРМУ ОКНА. У широкого баннера вертикальное поле
 * зрения узкое, у телефона — наоборот. Кадр, посчитанный по одному
 * только вертикальному полю, на телефоне обрежет шкаф по бокам.
 */
function fitDistance(frame: Frame, camera: THREE.PerspectiveCamera): number {
  const fovV = (camera.fov * Math.PI) / 180;
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * camera.aspect);

  // Ширина изделия, какой её видно с ракурса «три четверти»:
  // фасад под углом плюс выглянувшая боковина
  const seenW = frame.w * Math.cos(ISO_AZIMUTH)
    + frame.d * Math.sin(ISO_AZIMUTH);

  const byHeight = (frame.h / 2) / Math.tan(fovV / 2);
  const byWidth = (seenW / 2) / Math.tan(fovH / 2);

  // Половина глубины — запас на ближний угол: он ближе к камере, чем
  // центр, и без запаса срезается кромкой кадра
  const dist = Math.max(byHeight, byWidth) * FIT_MARGIN + frame.d / 2;
  // Ближе 0,7 м не подходим даже к табурету: перспектива начинает
  // ломать пропорции, ножки «разъезжаются»
  return Math.max(dist, 0.7);
}

/** Камера: держит мебель в центре кадра и вращается вокруг неё. */
function CameraRig({
  view, frame, controls, busy, reset, instant = false, frozen = false,
}: {
  view: ViewMode;
  frame: Frame;
  /**
   * Клиент СЕЙЧАС тащит мебель по комнате. Пока тащит — камеру за ней
   * не ведём. Иначе изделие на экране стоит как вкопанное, а едет вся
   * комната: ощущение, что двигаешь не шкаф, а стены вокруг него.
   */
  frozen?: boolean;
  /**
   * Идёт ли перелёт. Флаг ОБЩИЙ с орбитой: как только клиент взялся за
   * мышь, орбита сбрасывает его, и камера мгновенно отдаётся в руки.
   * Без этого перелёт каждый кадр тянет камеру к своей цели и гасит
   * колесо — со стороны это «камера упёрлась и не реагирует».
   */
  busy: React.MutableRefObject<boolean>;
  /**
   * Счётчик «посадить кадр заново». Клиент мог утащить мебель за край
   * панорамированием и не знать, как вернуть, — повторный клик по
   * кнопке вида пересаживает камеру. Кнопка вида должна работать
   * ВСЕГДА, а не только когда вид меняется на другой.
   */
  reset: number;
  controls: React.MutableRefObject<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
  } | null>;
  // Витрина на главной: камеру ставим СРАЗУ, без перелёта. Клиент не
  // должен видеть, как ракурс сам наезжает, — он в этот момент жмёт
  // «открыть конструктор» и ловит случайный кадр
  instant?: boolean;
}) {
  const { camera, size } = useThree();
  const goal = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const active = busy;
  // Когда начался перелёт. Он ОБЯЗАН закончиться: незавершённый
  // перелёт каждый кадр возвращает камеру к цели и перебивает колесо —
  // со стороны это выглядит как «камера упёрлась и не крутится»
  const flightStart = useRef(0);
  const first = useRef(true);
  const wasInstant = useRef(instant);
  // Кадр ещё не посчитан: до первого расчёта трогать камеру нельзя,
  // иначе она встанет в нулевую точку сцены — то есть в пол
  const ready = useRef(false);
  // Где стоял центр мебели в прошлый раз: по смещению двигаем камеру
  // следом, не трогая ракурс
  const lastCenter = useRef<THREE.Vector3 | null>(null);

  // РАЗМЕР изделия изменился (сменили шкаф на тумбу, потянули ширину)
  // — пересобираем кадр. ПОЛОЖЕНИЕ в комнате сюда не входит намеренно:
  // клиент двигает мебель мышью, и дёргать камеру на каждый пиксель
  // перетаскивания — верный способ вызвать тошноту
  const sizeKey = `${Math.round(frame.w * 1000)}:${Math.round(frame.h * 1000)}`
    + `:${Math.round(frame.d * 1000)}`;

  useEffect(() => {
    const dist = fitDistance(frame, camera as THREE.PerspectiveCamera);
    look.current.set(frame.cx, frame.cy, frame.cz);

    // ВСЕ ВИДЫ ОТСЧИТЫВАЮТСЯ ОТ ЛИЦА МЕБЕЛИ, а не от осей комнаты.
    // «Спереди» — это спереди изделия, а не со стороны южной стены:
    // развернули шкаф к другой стене — вид «спереди» остался фасадом
    const put = (azimuth: number, elevation: number) => {
      const a = frame.face + azimuth;
      const flat = Math.cos(elevation) * dist;
      goal.current.set(
        frame.cx + Math.sin(a) * flat,
        frame.cy + Math.sin(elevation) * dist,
        frame.cz + Math.cos(a) * flat,
      );
    };

    switch (view) {
      case "front":
        put(0, 0);
        break;
      case "side":
        put(Math.PI / 2, 0);
        break;
      case "top":
        // Крошечный сдвиг: строго вертикальный взгляд вырождает
        // матрицу камеры, и сцена мигает чёрным
        goal.current.set(frame.cx, frame.cy + dist, frame.cz + 0.001);
        break;
      default:
        put(ISO_AZIMUTH, isoElevation(frame.h));
    }

    // Пределы колеса — от размера ИЗДЕЛИЯ: в маленькую тумбу можно
    // подойти вплотную, от большого шкафа нужно отойти дальше
    const c = controls.current;
    if (c) {
      c.minDistance = dist * 0.35;
      c.maxDistance = dist * 3.5;
    }

    ready.current = true;
    const jump = instant || first.current || wasInstant.current !== instant;
    first.current = false;
    wasInstant.current = instant;
    lastCenter.current = look.current.clone();

    if (jump) {
      camera.position.copy(goal.current);
      if (c) { c.target.copy(look.current); c.update(); }
      active.current = false;
      return;
    }
    active.current = true;
  }, [view, sizeKey, instant, reset, camera, controls]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ОКНО ПОМЕНЯЛО ФОРМУ: раскрыли витрину на весь экран, повернули
  // телефон, потянули край браузера. Кадр надо подтянуть — но НЕ
  // трогая ракурс, который выбрал клиент: двигаем камеру вдоль
  // текущего луча взгляда, меняя только расстояние. Мебель остаётся с
  // той же стороны и под тем же углом, просто снова заполняет кадр
  useEffect(() => {
    const c = controls.current;
    if (!c || active.current) return;
    const dist = fitDistance(frame, camera as THREE.PerspectiveCamera);
    c.minDistance = dist * 0.35;
    c.maxDistance = dist * 3.5;

    const dir = camera.position.clone().sub(c.target);
    const now = dir.length();
    if (now < 1e-4) return;
    // Подстраиваем, только если кадр заметно разъехался: иначе камера
    // будет дёргаться на каждый пиксель перетаскивания окна
    if (Math.abs(now - dist) / dist < 0.06) return;
    camera.position.copy(c.target).add(dir.multiplyScalar(dist / now));
    c.update();
  }, [size.width, size.height]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Свежее значение frozen внутри эффекта: сам эффект просыпается по
  // сдвигу мебели, а не по флагу, и через замыкание мог бы увидеть
  // устаревшее «драга нет»
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;

  // Мебель ПЕРЕЕХАЛА по комнате: сдвигаем следом и точку вращения, и
  // камеру — на одну и ту же дельту. Ракурс и расстояние сохраняются,
  // клиент не видит рывка, но вращение снова идёт вокруг изделия, а не
  // вокруг места, где оно стояло раньше
  useEffect(() => {
    const c = controls.current;
    const prev = lastCenter.current;
    if (!c || !prev) return;
    const dx = frame.cx - prev.x;
    const dy = frame.cy - prev.y;
    const dz = frame.cz - prev.z;
    if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4 && Math.abs(dz) < 1e-4) {
      return;
    }
    prev.set(frame.cx, frame.cy, frame.cz);
    look.current.copy(prev);
    // ТАЩАТ РУКОЙ — КАМЕРА СТОИТ. Смысл перетаскивания в том, чтобы
    // увидеть, как шкаф встаёт в угол комнаты. Если вести камеру
    // следом, шкаф остаётся в центре экрана, а комната уезжает — и
    // поставить мебель на место становится нечем. Точку вращения
    // всё же переносим: отпустит — и вертеть будет вокруг изделия
    // на новом месте, а не вокруг угла, где оно стояло раньше.
    if (!frozenRef.current) {
      goal.current.set(goal.current.x + dx, goal.current.y + dy,
                       goal.current.z + dz);
      if (!active.current) {
        camera.position.set(camera.position.x + dx, camera.position.y + dy,
                            camera.position.z + dz);
      }
    }
    c.target.set(frame.cx, frame.cy, frame.cz);
    c.update();
  }, [frame.cx, frame.cy, frame.cz, camera, controls]);

  /**
   * СТРАХОВОЧНЫЙ ТРОС. Каждый кадр проверяем: камера не ближе
   * допустимого к изделию, не дальше и не под полом. Вышла за
   * пределы — возвращаем на место по тому же направлению взгляда.
   *
   * ЗАЧЕМ ЭТО, ЕСЛИ ПРЕДЕЛЫ УЖЕ ЗАДАНЫ ОРБИТЕ. Затем, что орбита —
   * не единственный, кто двигает камеру: есть перелёт к видам,
   * инерция затухания, подстройка под размер окна, а завтра появится
   * что-то ещё. Достаточно одной ошибки в любом из них — и камера
   * оказывается ВНУТРИ шкафа. Изнутри коробки не видно ничего: грани
   * отсечены, и клиент получает пустой белый экран, который не
   * лечится ни прокруткой, ни F5. Именно это автор проекта и ловил трижды.
   *
   * Проверка стоит копейки (одно вычитание векторов на кадр), а
   * закрывает целый класс поломок раз и навсегда: где бы ни завелась
   * ошибка, до пустого экрана она больше не доводит.
   */
  useFrame(() => {
    const c = controls.current;
    if (!c || !ready.current) return;

    /**
     * ВИТРИНА: КАМЕРА ПРИБИТА ГВОЗДЯМИ.
     *
     * На главной клиент камеру не трогает — она ему недоступна
     * (сцена не ловит мышь). Значит любое её движение там — это чужая
     * ошибка: недоведённый перелёт, инерция орбиты, подстройка под
     * размер холста. Именно так конструктор «сам приближался», пока
     * не заезжал внутрь шкафа, и клиент, открыв его, получал пустой
     * экран.
     *
     * Поэтому в витрине мы не «ставим камеру и надеемся», а ДЕРЖИМ её
     * каждый кадр. Это одна проверка на кадр — и целый класс поломок
     * закрыт: витрина физически не может уехать.
     */
    if (instant) {
      if (camera.position.distanceToSquared(goal.current) > 1e-8) {
        camera.position.copy(goal.current);
      }
      if (c.target.distanceToSquared(look.current) > 1e-8) {
        c.target.copy(look.current);
        c.update();
      }
      return;
    }

    if (active.current) return;            // перелёт к виду не трогаем

    const dist = fitDistance(frame, camera as THREE.PerspectiveCamera);
    // Ближнюю границу для КОЛЕСА держит сама орбита (minDistance) —
    // она останавливает мягко и не спорит с рукой. Трос ловит только
    // катастрофу: камеру, оказавшуюся ВНУТРИ габарита изделия. Отсюда
    // запас 0.8 — трогаем лишь тогда, когда клиент уже смотрит в
    // пустоту, а не когда он просто подъехал близко
    const inside = 0.5 * Math.hypot(frame.w, frame.h, frame.d);
    const minR = inside * 0.8;
    const maxR = dist * 8;

    const dir = camera.position.clone().sub(c.target);
    const r = dir.length();
    if (r < 1e-5) {
      // Камера ровно в центре мебели — восстановить направление
      // неоткуда, ставим стандартный ракурс
      const el = isoElevation(frame.h);
      const flat = Math.cos(el) * dist;
      camera.position.set(
        c.target.x + Math.sin(ISO_AZIMUTH) * flat,
        c.target.y + Math.sin(el) * dist,
        c.target.z + Math.cos(ISO_AZIMUTH) * flat,
      );
      c.update();
      return;
    }
    let fixed = false;
    // Спасая камеру, отводим её сразу на рабочее расстояние: вернуть
    // ровно на границу габарита — значит оставить клиента упёршимся
    // носом в фасад
    if (r < minR) { dir.multiplyScalar(dist / r); fixed = true; }
    else if (r > maxR) { dir.multiplyScalar(maxR / r); fixed = true; }
    // Под полом смотреть не на что, а сцена оттуда выглядит сломанной
    if (c.target.y + dir.y < 0.12) { dir.y = 0.12 - c.target.y; fixed = true; }
    if (fixed) {
      camera.position.copy(c.target).add(dir);
      c.update();
    }
  });

  // ДИАГНОСТИКА РАКУРСА. Пишем положение камеры прямо в DOM-атрибут:
  // так его видно и в инструментах браузера, и автопроверкой, не
  // открывая консоль. Ловили этим камеру, уехавшую внутрь шкафа
  const probe = useRef(0);
  useFrame(() => {
    if (probe.current++ % 15) return;
    const el = document.querySelector(".scene-wrap") as HTMLElement | null;
    const c = controls.current;
    if (!el || !c) return;
    const d = camera.position.distanceTo(c.target);
    el.dataset.cam = [camera.position.x, camera.position.y, camera.position.z]
      .map((v) => v.toFixed(2)).join(",");
    el.dataset.target = [c.target.x, c.target.y, c.target.z]
      .map((v) => v.toFixed(2)).join(",");
    el.dataset.dist = d.toFixed(2);
    el.dataset.frame = `${frame.w.toFixed(2)}x${frame.h.toFixed(2)}`
      + `x${frame.d.toFixed(2)} @ ${frame.cx.toFixed(2)},`
      + `${frame.cy.toFixed(2)},${frame.cz.toFixed(2)}`;
  });

  useFrame((_, dt) => {
    if (!active.current) return;
    // ПРЕДОХРАНИТЕЛЬ ПО ВРЕМЕНИ. Перелёт идёт полсекунды; если за
    // полторы он не сошёлся (мешает инерция орбиты, цель уехала,
    // кадры проседают) — ставим камеру на место и отпускаем управление
    // клиенту. Вечный перелёт — это мёртвое колесо мыши
    if (performance.now() - flightStart.current > 1500) {
      camera.position.copy(goal.current);
      const c0 = controls.current;
      if (c0) { c0.target.copy(look.current); c0.update(); }
      active.current = false;
      return;
    }
    const k = 1 - Math.exp(-5 * Math.min(dt, 0.1));
    camera.position.lerp(goal.current, k);
    const c = controls.current;
    if (c) {
      c.target.lerp(look.current, k);
      c.update();
    }
    if (camera.position.distanceTo(goal.current) < 0.01) active.current = false;
  });
  return null;
}

// Подпись размера — спрайт с текстом, нарисованным на канвасе.
// Спрайт всегда развёрнут к камере и попадает в скриншот,
// в отличие от HTML-оверлея.
function makeLabelTexture(text: string, color: string): THREE.CanvasTexture {
  const pad = 14, fs = 44;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = `700 ${fs}px "Segoe UI", system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  c.width = w;
  c.height = fs + pad * 2;
  const g = c.getContext("2d")!;
  g.font = `700 ${fs}px "Segoe UI", system-ui, sans-serif`;
  g.fillStyle = color;
  // Скруглённая плашка под текст
  const r = 12;
  g.beginPath();
  g.moveTo(r, 0);
  g.arcTo(c.width, 0, c.width, c.height, r);
  g.arcTo(c.width, c.height, 0, c.height, r);
  g.arcTo(0, c.height, 0, 0, r);
  g.arcTo(0, 0, c.width, 0, r);
  g.fill();
  g.fillStyle = "#ffffff";
  g.textBaseline = "middle";
  g.fillText(text, pad, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Размерная линия с засечками и подписью (как на чертеже)
function Dimension({ from, to, label, offset = 0.06, color = "#2563eb" }: {
  from: [number, number, number];
  to: [number, number, number];
  label: string;
  offset?: number;
  color?: string;
}) {
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setFromPoints([
      new THREE.Vector3(...from), new THREE.Vector3(...to),
    ]);
    return g;
  }, [from[0], from[1], from[2], to[0], to[1], to[2]]);

  const lineMat = useMemo(
    () => new THREE.LineBasicMaterial({ color }), [color]);
  const line = useMemo(
    () => new THREE.Line(geom, lineMat), [geom, lineMat]);

  const tex = useMemo(() => makeLabelTexture(label, color), [label, color]);
  const spriteMat = useMemo(() => new THREE.SpriteMaterial({
    map: tex, depthTest: false, transparent: true,
  }), [tex]);

  const mid: [number, number, number] = [
    (from[0] + to[0]) / 2,
    (from[1] + to[1]) / 2 + offset,
    (from[2] + to[2]) / 2,
  ];
  // Масштаб спрайта в метрах: подпись читаемая, но не гигантская
  const aspect = tex.image.width / tex.image.height;
  const h = 0.055;

  return (
    // raycast=null: размерные линии НЕ ловят мышь, иначе клик по
    // ним попадал в мебель и вращение камеры тащило шкаф
    <group raycast={() => null}>
      <primitive object={line} raycast={() => null} />
      {/* Засечки на концах — чтобы линия читалась как размерная */}
      {[from, to].map((p, i) => (
        <mesh key={i} position={p} raycast={() => null}>
          <sphereGeometry args={[0.008, 8, 6]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}
      <sprite position={mid} scale={[h * aspect, h, 1]}
        material={spriteMat} renderOrder={999} raycast={() => null} />
    </group>
  );
}

// Погонаж классики с рисунком: каннелюры на пилястре, резная
// капитель, зубчатый пояс карниза, портал вытяжки. Габариты берём
// из ядра — рисуем только фактуру поверх
function TrimPart({ box, mats, kind, lit, over, out, click }: {
  box: Box3D; mats: Materials; kind: string; lit: boolean;
  onHover: (n: string | null) => void;
  over: (e: ThreeEvent<PointerEvent>) => void;
  out: () => void;
  click: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const cx = (box.x + box.sx / 2) * MM;
  const cy = (box.y + box.sy / 2) * MM;
  const cz = (box.z + box.sz / 2) * MM;
  const w = box.sx * MM;
  const h = box.sy * MM;
  const d = box.sz * MM;
  const mat = lit ? mats.hover : mats.door;

  const extras: React.ReactNode[] = [];
  if (kind === "pilaster:fluted") {
    // Каннелюры: вертикальные фрезерованные желобки
    const n = 4;
    for (let i = 0; i < n; i++) {
      extras.push(
        <mesh key={i} material={mats.slat}
          position={[-w / 2 + (w * (i + 0.5)) / n, 0, d / 2 + 0.001]}>
          <boxGeometry args={[w / n * 0.35, h * 0.98, 0.004]} />
        </mesh>,
      );
    }
  }
  if (kind === "capital") {
    // Капитель: ступенчатый абак + завитки-волюты по углам
    extras.push(
      <mesh key="abacus" material={mat} position={[0, h * 0.42, 0]}>
        <boxGeometry args={[w * 1.12, h * 0.16, d * 1.2]} />
      </mesh>,
    );
    [-1, 1].forEach((sgn) => extras.push(
      <mesh key={`v${sgn}`} material={mat}
        position={[(sgn * w) / 2.6, h * 0.12, d / 2]}
        rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[h * 0.16, h * 0.05, 8, 16]} />
      </mesh>,
    ));
  }
  if (kind === "dentil") {
    // Зубчатый пояс: кубики с равным шагом (классика премиум)
    const n = Math.max(6, Math.round(box.sx / 70));
    for (let i = 0; i < n; i++) {
      extras.push(
        <mesh key={`d${i}`} material={mat}
          position={[-w / 2 + (w * (i + 0.5)) / n, 0, d / 2 + 0.008]}>
          <boxGeometry args={[(w / n) * 0.55, h * 0.7, 0.018]} />
        </mesh>,
      );
    }
  }
  if (kind === "portal") {
    // Портал: две стойки + арочная перемычка вокруг вытяжки
    const jamb = Math.min(w * 0.12, 0.09);
    [-1, 1].forEach((sgn) => extras.push(
      <mesh key={`j${sgn}`} material={mat}
        position={[(sgn * (w - jamb)) / 2, 0, 0]}>
        <boxGeometry args={[jamb, h, d]} />
      </mesh>,
    ));
    extras.push(
      <mesh key="arch" material={mat} position={[0, h / 2 - h * 0.09, 0]}>
        <boxGeometry args={[w, h * 0.18, d]} />
      </mesh>,
    );
    extras.push(
      <mesh key="ring" material={mat}
        position={[0, h / 2 - h * 0.2, d / 2]}>
        <ringGeometry args={[w * 0.3, w * 0.36, 32, 1, 0, Math.PI]} />
      </mesh>,
    );
    // У портала своего «тела» нет — это рама вокруг вытяжки
    return (
      <group position={[cx, cy, cz]} onPointerOver={over}
        onPointerOut={out} onClick={click}>
        {extras}
      </group>
    );
  }

  return (
    <group position={[cx, cy, cz]}>
      <mesh castShadow receiveShadow material={mat}
        onPointerOver={over} onPointerOut={out} onClick={click}>
        <boxGeometry args={[w, h, d]} />
        <Edges linewidth={1} threshold={20} color="#00000022" />
      </mesh>
      {extras}
    </group>
  );
}

// Резной декор на фасаде: розетка (круглая) или картуш (щит с
// растительным орнаментом). Штучная накладка, клеится по центру
function FacadeDecor({ kind, w, h, mat, pos }: {
  kind: string; w: number; h: number;
  mat: THREE.Material; pos: [number, number, number];
}) {
  const r = Math.min(w, h) * 0.22;
  if (kind === "rosette") {
    return (
      <group position={pos}>
        <mesh material={mat}>
          <cylinderGeometry args={[r, r * 0.92, 0.012, 24]} />
        </mesh>
        {/* Лепестки розетки по кругу */}
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} material={mat}
            position={[Math.cos((i / 8) * Math.PI * 2) * r * 0.6,
              Math.sin((i / 8) * Math.PI * 2) * r * 0.6, 0.008]}
            rotation={[0, 0, (i / 8) * Math.PI * 2]}>
            <boxGeometry args={[r * 0.5, r * 0.18, 0.008]} />
          </mesh>
        ))}
      </group>
    );
  }
  // Картуш: горизонтальный щит с завитками по краям
  return (
    <group position={pos}>
      <mesh material={mat}>
        <boxGeometry args={[w * 0.5, h * 0.22, 0.014]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mat}
          position={[s * w * 0.28, 0, 0.006]}
          rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[h * 0.07, h * 0.022, 8, 18]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`v${s}`} material={mat}
          position={[0, s * h * 0.14, 0.006]}>
          <boxGeometry args={[w * 0.34, h * 0.035, 0.01]} />
        </mesh>
      ))}
    </group>
  );
}

// Дуга переплёта: тонкая гнутая планка. Строим из отрезков —
// TubeGeometry на такую мелочь избыточна, а ломаная из 24 сегментов
// на фасаде читается как гладкая дуга
function Arc({ from, to, bulge, mat, z }: {
  from: [number, number]; to: [number, number];
  bulge: number; mat: THREE.Material; z: number;
}) {
  const pts = useMemo(() => {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = from[0] + (to[0] - from[0]) * t;
      const y = from[1] + (to[1] - from[1]) * t;
      // Смещение по нормали даёт выпуклость дуги
      const nx = -(to[1] - from[1]);
      const ny = to[0] - from[0];
      const len = Math.hypot(nx, ny) || 1;
      const k = Math.sin(Math.PI * t) * bulge;
      out.push(new THREE.Vector3(x + (nx / len) * k, y + (ny / len) * k, z));
    }
    return out;
  }, [from[0], from[1], to[0], to[1], bulge, z]);

  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setFromPoints(pts);
    return g;
  }, [pts]);
  const line = useMemo(() => new THREE.Line(
    geom, new THREE.LineBasicMaterial({
      color: (mat as THREE.MeshStandardMaterial).color ?? "#ffffff",
    })), [geom, mat]);
  return <primitive object={line} raycast={() => null} />;
}

// Криволинейная раскладка классики: «песочные часы» и дуги ромбом
function ArcTracery({ w, h, z, mat, style }: {
  w: number; h: number; z: number; mat: THREE.Material; style: string;
}) {
  const b = Math.min(w, h) * 0.22;   // выпуклость дуг
  if (style === "hourglass") {
    // Две встречные дуги от угла к углу: силуэт песочных часов
    return (
      <group>
        <Arc from={[-w / 2, h / 2]} to={[-w / 2, -h / 2]} bulge={-b}
          mat={mat} z={z} />
        <Arc from={[w / 2, h / 2]} to={[w / 2, -h / 2]} bulge={b}
          mat={mat} z={z} />
      </group>
    );
  }
  // cross_arcs: четыре дуги от середин сторон — классический ромб
  return (
    <group>
      <Arc from={[0, h / 2]} to={[-w / 2, 0]} bulge={b} mat={mat} z={z} />
      <Arc from={[-w / 2, 0]} to={[0, -h / 2]} bulge={b} mat={mat} z={z} />
      <Arc from={[0, -h / 2]} to={[w / 2, 0]} bulge={b} mat={mat} z={z} />
      <Arc from={[w / 2, 0]} to={[0, h / 2]} bulge={b} mat={mat} z={z} />
    </group>
  );
}

// Ромбовидная раскладка: сетка под 45° по всему стеклу
function DiamondTracery({ w, h, z, mat }: {
  w: number; h: number; z: number; mat: THREE.Material;
}) {
  const step = Math.min(w, h) / 3;
  const n = Math.ceil((w + h) / step);
  const bars: React.ReactNode[] = [];
  for (let k = -n; k <= n; k++) {
    for (const dir of [1, -1]) {
      bars.push(
        <mesh key={`${k}${dir}`} material={mat}
          position={[k * step * 0.7, 0, z]}
          rotation={[0, 0, (dir * Math.PI) / 4]}>
          <boxGeometry args={[0.01, Math.hypot(w, h), 0.004]} />
        </mesh>,
      );
    }
  }
  // Обрезаем сетку рамкой вставки: лишнее прячем за плоскостью фасада
  return <group>{bars}</group>;
}

// Решётчатая вставка: сетка, диагональ, жалюзи-планки, ротанг
function LatticeInsert({ w, h, z, pattern, mat }: {
  w: number; h: number; z: number; pattern: string; mat: THREE.Material;
}) {
  const bars: React.ReactNode[] = [];
  if (pattern === "slats") {
    // Горизонтальные планки-жалюзи (вентиляционная решётка)
    const n = Math.max(3, Math.floor(h / 0.045));
    for (let i = 1; i < n; i++) {
      bars.push(
        <mesh key={`s${i}`} material={mat}
          position={[0, -h / 2 + (h * i) / n, z]}
          rotation={[0.35, 0, 0]}>
          <boxGeometry args={[w, h / n * 0.75, 0.005]} />
        </mesh>,
      );
    }
    return <group>{bars}</group>;
  }
  // mesh / rattan — прямая сетка (ротанг гуще), diagonal — под 45°
  const step = pattern === "rattan" ? 0.022 : 0.038;
  const rot = pattern === "diagonal" ? Math.PI / 4 : 0;
  const nv = Math.max(2, Math.floor(w / step));
  const nh = Math.max(2, Math.floor(h / step));
  for (let i = 1; i < nv; i++) {
    bars.push(
      <mesh key={`v${i}`} material={mat}
        position={[-w / 2 + (w * i) / nv, 0, z]} rotation={[0, 0, rot]}>
        <boxGeometry args={[0.006, h, 0.004]} />
      </mesh>,
    );
  }
  for (let i = 1; i < nh; i++) {
    bars.push(
      <mesh key={`h${i}`} material={mat}
        position={[0, -h / 2 + (h * i) / nh, z]} rotation={[0, 0, rot]}>
        <boxGeometry args={[w, 0.006, 0.004]} />
      </mesh>,
    );
  }
  return <group>{bars}</group>;
}

// Отражения сцены. PMREM превращает студийную комнату в карту
// окружения: хром начинает бликовать, стекло — пропускать свет,
// глянцевый фасад — отражать потолок. Один раз на сцену.
function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    return () => {
      scene.environment = null;
      env.texture.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

// Дев-хук проверки 3D. Поведение сцены (куда уехал фасад, что с чем
// пересеклось) невозможно проверить по картинке — а именно там и
// живут баги вроде «подъёмная дверь падает на пол». Выкладываем
// сцену в window ТОЛЬКО в режиме разработки: в прод-сборке
// import.meta.env.DEV = false и код вырезается сборщиком.
function DevSceneProbe() {
  const { scene } = useThree();
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as {
      __scene?: THREE.Scene;
      __sceneCheck?: () => unknown;
    };
    w.__scene = scene;
    // Самопроверка сцены: возвращает нарушения инвариантов, которые
    // видно ТОЛЬКО после анимации. Расчёт в ядре про них не знает —
    // именно так уехали подъёмные фасады на пол.
    w.__sceneCheck = () => {
      const doors: {
        name: string; baseY: number; worldY: number; lift: boolean;
        hingeY: number; hingeShift: number; ok: boolean;
      }[] = [];
      let minY = Infinity;
      const p = new THREE.Vector3();
      scene.traverse((o) => {
        const ud = o.userData as {
          baseY?: number; h?: number; lift?: boolean;
          baseX?: number; sliding?: boolean;
        };
        if (ud && typeof ud.baseY === "number") {
          const mesh = o.children.find((c) => (c as THREE.Mesh).isMesh);
          if (!mesh) return;
          mesh.getWorldPosition(p);
          const worldY = Math.round(p.y * 1000);
          // Петля подъёмного фасада прибита к верхней кромке проёма
          // и НЕ ЕЗДИТ: механизм только поворачивает фасад. Если ось
          // уехала — фасад в 3D оторвётся от шкафа
          o.getWorldPosition(p);
          const hingeY = Math.round(p.y * 1000);
          const wantHinge = Math.round((ud.baseY ?? 0) + (ud.h ?? 0));
          const hingeShift = ud.lift ? Math.abs(hingeY - wantHinge) : 0;
          // Ось по X: у распашных/подъёмных/откидных она ПРИБИТА
          // (localX == baseX), у купе полотно вправе уехать на свою
          // ширину. Однажды useFrame затирал baseX нулём — двери
          // «разъезжались» со своих мест, ловим это навсегда
          const xShift = typeof ud.baseX === "number"
            ? Math.abs(o.position.x - ud.baseX) * 1000 : 0;
          const xLimit = ud.sliding ? 2000 : 5;
          doors.push({
            name: o.name, baseY: Math.round(ud.baseY),
            worldY, lift: !!ud.lift, hingeY, hingeShift,
            // Фасад не может оказаться НИЖЕ низа своего проёма:
            // распашной остаётся на месте, подъёмный уходит вверх
            ok: worldY >= Math.round(ud.baseY) - 50 && hingeShift <= 5
              && xShift <= xLimit,
          });
        }
        if ((o as THREE.Mesh).isMesh) {
          mesh_min: {
            const m = o as THREE.Mesh;
            if (!m.geometry) break mesh_min;
            m.getWorldPosition(p);
            if (p.y < minY) minY = p.y;
          }
        }
      });
      const badDoors = doors.filter((d) => !d.ok);
      return {
        objects: scene.children.length,
        doors,
        problems: [
          ...badDoors.map((d) => d.hingeShift > 5
            ? `${d.name}: петля уехала на ${d.hingeShift}мм от кромки проёма`
            : `${d.name}: ось/центр не на месте (центр ${d.worldY}мм, `
              + `низ проёма ${d.baseY}мм)`),
          ...(minY < -0.05 ? [`деталь ушла под пол: ${Math.round(minY * 1000)}мм`] : []),
        ],
      };
    };
  }, [scene]);
  return null;
}

// Все размерные цепочки одного ряда мебели.
// Раскладка как на чертеже и на рыночных конструкторах: ширины
// секций идут НАД изделием, высоты ярусов — СПРАВА, глубина — снизу
// справа. Уровень 0 вплотную, габарит — следующей строкой.
function DimChains({ chains, row, dims, section }: {
  chains: DimChain[];
  row: RowId;
  dims: { w: number; h: number; d: number };
  section: number | null;
}) {
  const mine = chains.filter((c) => (c.row ?? "base") === row);
  // Цепочку ярусов рисуем для ВЫБРАННОЙ секции, иначе для первой:
  // все сразу — нечитаемая каша из одинаковых чисел
  const tierSection = section
    ?? mine.find((c) => c.axis === "y" && c.section != null)?.section ?? 0;
  const STEP = 110;   // расстояние между уровнями цепочек, мм
  const GAP = 70;     // отступ первой цепочки от изделия, мм
  const out: React.ReactNode[] = [];

  mine.forEach((c, ci) => {
    if (c.axis === "y" && c.section != null && c.section !== tierSection) {
      return;
    }
    c.segments.forEach((seg, si) => {
      const key = `${ci}-${si}`;
      const off = GAP + c.level * STEP;
      if (c.axis === "x") {
        const y = (dims.h + off) * MM;
        out.push(<Dimension key={`x${key}`} label={seg.label} offset={0.03}
          color={c.level === 0 ? "#7c3aed" : "#2563eb"}
          from={[seg.start * MM, y, dims.d * MM]}
          to={[(seg.start + seg.size) * MM, y, dims.d * MM]} />);
      } else if (c.axis === "y") {
        const x = (dims.w + off) * MM;
        out.push(<Dimension key={`y${key}`} label={seg.label} offset={0}
          color={c.level === 0 ? "#7c3aed" : "#2563eb"}
          from={[x, seg.start * MM, dims.d * MM]}
          to={[x, (seg.start + seg.size) * MM, dims.d * MM]} />);
      } else {
        // Глубина: линия по полу вдоль правого бока
        const x = (dims.w + GAP) * MM;
        out.push(<Dimension key={`z${key}`} label={seg.label} offset={0.03}
          color="#2563eb"
          from={[x, 0.01, seg.start * MM]}
          to={[x, 0.01, (seg.start + seg.size) * MM]} />);
      }
    });
  });
  return <group>{out}</group>;
}

// Номер ящика в секции из имени детали: «Ящик 2 секции 1» -> 1
// (0-based, как in_drawer в ядре)
function drawerIndex(box: Box3D): number {
  const m = /Ящик\s+(\d+)/.exec(box.name);
  return m ? Number(m[1]) - 1 : 0;
}

// Деталь принадлежит выбранной секции? Сравниваем И ряд, И номер:
// секция 2 навесного ряда — не то же самое, что секция 2 напольного
function isPicked(box: Box3D, sel: SectionRef | null): boolean {
  return sel != null && box.section === sel.section
    && (box.row ?? "base") === sel.row;
}

// Пересечение прямоугольников на полу (мм, центры и полуразмеры)
function rectsOverlap(
  ax: number, az: number, ahx: number, ahz: number,
  bx: number, bz: number, bhx: number, bhz: number,
): boolean {
  return Math.abs(ax - bx) < ahx + bhx && Math.abs(az - bz) < ahz + bhz;
}

// Люстра: подвесная или потолочная тарелка + источник света
function Lamp({ lamp, mats }: { lamp: Appearance["lamp"]; mats: Materials }) {
  if (lamp.type === "none") return null;
  const x = lamp.x * MM;
  const z = lamp.z * MM;
  const r = (lamp.size / 2) * MM;
  const H = WALL_H * MM;

  if (lamp.type === "plate") {
    return (
      <group position={[x, H, z]}>
        <mesh position={[0, -0.04, 0]} material={mats.frame}>
          <cylinderGeometry args={[r, r * 0.92, 0.08, 32]} />
        </mesh>
        <mesh position={[0, -0.085, 0]}>
          <cylinderGeometry args={[r * 0.9, r * 0.9, 0.012, 32]} />
          <meshStandardMaterial color="#fff8e0" emissive="#ffedb0" emissiveIntensity={1.2} />
        </mesh>
        <pointLight position={[0, -0.25, 0]} intensity={0.9} distance={7} decay={1.6} />
      </group>
    );
  }
  // Подвесная: низ плафона на заданной высоте от пола,
  // длина подвеса считается от потолка автоматически
  const body = r * 1.1;                       // высота плафона, м
  const bottomY = (lamp.height * MM);         // низ люстры от пола
  const topY = Math.min(bottomY + body, H - 0.02); // верх плафона
  const wire = Math.max(H - topY, 0.02);      // трос до потолка
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, H - wire / 2, 0]} material={mats.handle}>
        <cylinderGeometry args={[0.006, 0.006, wire, 8]} />
      </mesh>
      <mesh position={[0, bottomY + r * 0.65, 0]} material={mats.frame}>
        <sphereGeometry args={[r, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
      </mesh>
      <mesh position={[0, bottomY + r * 0.55, 0]}>
        <sphereGeometry args={[r * 0.45, 16, 12]} />
        <meshStandardMaterial color="#fff6d8" emissive="#ffe9a8" emissiveIntensity={1.4} />
      </mesh>
      <pointLight position={[0, bottomY + r * 0.4, 0]} intensity={1.0} distance={7} decay={1.6} />
    </group>
  );
}

// Дверь комнаты: коробка, наличник и створка на петлях.
// Створка открывается внутрь комнаты, как в жизни.
function DoorwayOnWall({ door, wallLen, mats, onDrag }: {
  door: Appearance["doorway"];
  wallLen: number;
  mats: Materials;
  onDrag?: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const w = door.width * MM;
  const h = door.height * MM;
  const cx = Math.min(Math.max(door.offsetH * MM, -wallLen / 2 + w / 2 + 0.05),
    wallLen / 2 - w / 2 - 0.05);
  const jamb = 0.05;              // ширина коробки
  const leafW = w - jamb * 2;
  const hingeLeft = door.hinge === "left";
  const angle = door.open * (Math.PI * 0.5) * (hingeLeft ? 1 : -1);

  return (
    <group position={[cx, 0, 0.012]}
      onPointerDown={onDrag}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = onDrag ? "grab" : "auto";
      }}
      onPointerOut={() => { document.body.style.cursor = "auto"; }}>
      {/* Проём: тёмный, чтобы читался как выход из комнаты */}
      <mesh position={[0, h / 2, -0.02]}>
        <planeGeometry args={[leafW, h - jamb]} />
        <meshStandardMaterial color="#2c3138" roughness={0.9} />
      </mesh>
      {/* Коробка + наличник */}
      <mesh position={[0, h, 0.006]} material={mats.frame}>
        <boxGeometry args={[w + 0.06, jamb, 0.05]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * w) / 2, h / 2, 0.006]}
          material={mats.frame}>
          <boxGeometry args={[jamb, h + jamb, 0.05]} />
        </mesh>
      ))}
      {/* Створка на петлях */}
      <group
        position={[hingeLeft ? -leafW / 2 : leafW / 2, 0, 0.02]}
        rotation={[0, angle, 0]}>
        <mesh position={[(hingeLeft ? leafW / 2 : -leafW / 2),
          (h - jamb) / 2, 0]} castShadow material={mats.door}>
          <boxGeometry args={[leafW, h - jamb, 0.04]} />
          <Edges linewidth={1} threshold={20} color="#00000022" />
        </mesh>
        {/* Ручка */}
        <mesh
          position={[(hingeLeft ? leafW - 0.07 : -(leafW - 0.07)), 1.05, 0.035]}
          rotation={[Math.PI / 2, 0, 0]} material={mats.handle}>
          <cylinderGeometry args={[0.014, 0.014, 0.11, 12]} />
        </mesh>
      </group>
    </group>
  );
}

// Окно: рама + стекло на внутренней поверхности стены (локальные координаты стены)
function WindowOnWall({ win, wallLen, mats, onDrag }: {
  win: Appearance["windows"][number];
  wallLen: number; // м
  mats: Materials;
  onDrag?: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const w = win.width * MM;
  const h = win.height * MM;
  const cx = Math.min(Math.max(win.offsetH * MM, -wallLen / 2 + w / 2 + 0.05),
    wallLen / 2 - w / 2 - 0.05);
  const cy = win.offsetV * MM + h / 2;
  const t = 0.06; // ширина рамы
  return (
    <group position={[cx, cy, 0.012]}
      onPointerDown={onDrag}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = onDrag ? "grab" : "auto";
      }}
      onPointerOut={() => { document.body.style.cursor = "auto"; }}>
      {/* Стекло */}
      <mesh material={mats.glass}>
        <planeGeometry args={[w - t, h - t]} />
      </mesh>
      {/* Рама: 4 планки + перемычка */}
      <mesh position={[0, h / 2, 0.004]} material={mats.frame}>
        <boxGeometry args={[w, t, 0.04]} />
      </mesh>
      <mesh position={[0, -h / 2, 0.004]} material={mats.frame}>
        <boxGeometry args={[w, t, 0.04]} />
      </mesh>
      <mesh position={[-w / 2, 0, 0.004]} material={mats.frame}>
        <boxGeometry args={[t, h, 0.04]} />
      </mesh>
      <mesh position={[w / 2, 0, 0.004]} material={mats.frame}>
        <boxGeometry args={[t, h, 0.04]} />
      </mesh>
      <mesh position={[0, 0, 0.004]} material={mats.frame}>
        <boxGeometry args={[t / 2, h, 0.03]} />
      </mesh>
      {/* Подоконник */}
      <mesh position={[0, -h / 2 - t / 2, 0.03]} material={mats.frame}>
        <boxGeometry args={[w + 0.1, 0.03, 0.12]} />
      </mesh>
    </group>
  );
}

// Граница ошибок: показывает текст ошибки 3D прямо в интерфейсе
class SceneErrorBoundary extends Component<
  { children: ReactNode },
  { message: string | null }
> {
  state = { message: null as string | null };

  static getDerivedStateFromError(e: unknown) {
    return { message: e instanceof Error ? e.message : String(e) };
  }

  render() {
    if (this.state.message) {
      return <div className="error scene-error">Ошибка 3D: {this.state.message}</div>;
    }
    return this.props.children;
  }
}

// Комната: пол, 4 стены с плинтусом, потолок, окно.
// Стены/потолок со стороны камеры скрываются («кукольный домик»).
function Room({ mats, room, appearance, onWallDrag }: {
  mats: Materials;
  room: RoomState;
  appearance: Appearance;
  onWallDrag?: (
    what: "window" | "tv" | "ac" | "door", idx: number,
    wall: WallSide, e: ThreeEvent<PointerEvent>,
  ) => void;
}) {
  const W = room.width * MM;
  const D = room.depth * MM;
  const H = WALL_H * MM;
  const refs = {
    back: useRef<THREE.Group>(null),
    front: useRef<THREE.Group>(null),
    left: useRef<THREE.Group>(null),
    right: useRef<THREE.Group>(null),
    ceiling: useRef<THREE.Mesh>(null),
  };

  useFrame(({ camera }) => {
    if (refs.back.current) refs.back.current.visible = camera.position.z > -D / 2;
    if (refs.front.current) refs.front.current.visible = camera.position.z < D / 2;
    if (refs.left.current) refs.left.current.visible = camera.position.x > -W / 2;
    if (refs.right.current) refs.right.current.visible = camera.position.x < W / 2;
    if (refs.ceiling.current) refs.ceiling.current.visible = camera.position.y < H;
  });

  const tv = appearance.tv;
  const ac = appearance.ac;
  const tvSize = TV_SIZES[tv.diagonal] ?? TV_SIZES[50];
  const wall = (
    key: keyof typeof refs,
    pos: [number, number, number],
    rotY: number,
    len: number,
  ) => (
    <group ref={refs[key] as React.MutableRefObject<THREE.Group | null>}
      position={pos} rotation={[0, rotY, 0]}>
      <mesh position={[0, H / 2, 0]} receiveShadow material={mats.wall}>
        <planeGeometry args={[len, H]} />
      </mesh>
      <mesh position={[0, 0.04, 0.006]} material={mats.plinth}>
        <boxGeometry args={[len, 0.08, 0.012]} />
      </mesh>
      {appearance.windows.map((win, i) =>
        win.enabled && win.wall === key && (
          <WindowOnWall key={i} win={win} wallLen={len} mats={mats}
            onDrag={(e) => onWallDrag?.("window", i, key as WallSide, e)} />
        ))}
      {/* Дверь комнаты */}
      {appearance.doorway.enabled && appearance.doorway.wall === key && (
        <DoorwayOnWall door={appearance.doorway} wallLen={len} mats={mats}
          onDrag={(e) => onWallDrag?.("door", 0, key as WallSide, e)} />
      )}
      {/* Телевизор: чёрная панель на стене */}
      {tv.enabled && tv.wall === key && (
        <group position={[tv.offsetH * MM, tv.height * MM, 0.03]}
          onPointerDown={(e) => onWallDrag?.("tv", 0, key as WallSide, e)}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = onWallDrag ? "grab" : "auto";
          }}
          onPointerOut={() => { document.body.style.cursor = "auto"; }}>
          <mesh>
            <boxGeometry args={[tvSize.w * MM, tvSize.h * MM, 0.04]} />
            <meshStandardMaterial color="#101318" roughness={0.3} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.021]}>
            <planeGeometry args={[(tvSize.w - 30) * MM, (tvSize.h - 30) * MM]} />
            <meshStandardMaterial color="#1c2c3f" roughness={0.15}
              metalness={0.6} emissive="#0e1a28" emissiveIntensity={0.4} />
          </mesh>
        </group>
      )}
      {/* Кондиционер: сплит-блок со скруглённым низом и жалюзи */}
      {ac.enabled && ac.wall === key && (
        <group position={[ac.offsetH * MM, H - 0.25, 0.115]}
          onPointerDown={(e) => onWallDrag?.("ac", 0, key as WallSide, e)}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = onWallDrag ? "grab" : "auto";
          }}
          onPointerOut={() => { document.body.style.cursor = "auto"; }}>
          <mesh castShadow>
            <boxGeometry args={[0.8, 0.24, 0.21]} />
            <meshStandardMaterial color="#f4f6f7" roughness={0.35} />
          </mesh>
          {/* Скруглённый низ корпуса */}
          <mesh position={[0, -0.12, -0.02]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.09, 0.09, 0.8, 20, 1, false, Math.PI, Math.PI]} />
            <meshStandardMaterial color="#f4f6f7" roughness={0.35} />
          </mesh>
          {/* Жалюзи выпуска воздуха */}
          {[0, 1, 2].map((k) => (
            <mesh key={k} position={[0, -0.145 - k * 0.018, 0.075 - k * 0.012]}
              rotation={[0.5, 0, 0]}>
              <boxGeometry args={[0.72, 0.006, 0.03]} />
              <meshStandardMaterial color="#dfe3e6" roughness={0.5} />
            </mesh>
          ))}
          {/* Индикатор */}
          <mesh position={[0.3, 0, 0.108]}>
            <circleGeometry args={[0.012, 12]} />
            <meshStandardMaterial color="#3ddc84" emissive="#3ddc84"
              emissiveIntensity={0.8} />
          </mesh>
        </group>
      )}
    </group>
  );

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mats.floor}>
        <planeGeometry args={[W, D]} />
      </mesh>
      <mesh ref={refs.ceiling} rotation={[Math.PI / 2, 0, 0]} position={[0, H, 0]}
        material={mats.ceiling}>
        <planeGeometry args={[W, D]} />
      </mesh>
      {wall("back", [0, 0, -D / 2], 0, W)}
      {wall("front", [0, 0, D / 2], Math.PI, W)}
      {wall("left", [-W / 2, 0, 0], Math.PI / 2, D)}
      {wall("right", [W / 2, 0, 0], -Math.PI / 2, D)}
      <Lamp lamp={appearance.lamp} mats={mats} />
    </group>
  );
}

// Габариты шкафа с учётом поворота (мм)
function halfExtents(rot: number, w: number, d: number) {
  return rot % 180 === 0 ? { hx: w / 2, hz: d / 2 } : { hx: d / 2, hz: w / 2 };
}

const SNAP_GAP = 10; // <1см до соседа — примагничивание встык

// Прямоугольник на полу (центр + полуразмеры), мм
interface Rect { x: number; z: number; hx: number; hz: number }

// Примагничивание встык к соседям: если по одной оси прямоугольники
// перекрываются, а по другой зазор <SNAP_GAP — придвигаем вплотную.
// Так техника встаёт ровно рядом, без наложений и щелей.
function snapToNeighbours(r: Rect, obstacles: Rect[]): { x: number; z: number } {
  let { x, z } = r;
  for (const o of obstacles) {
    const overlapZ = Math.abs(z - o.z) < r.hz + o.hz + SNAP_GAP;
    const overlapX = Math.abs(x - o.x) < r.hx + o.hx + SNAP_GAP;
    if (!overlapZ && !overlapX) continue;
    // Зазоры/наложения по каждой стороне
    const gapRight = (o.x - o.hx) - (x + r.hx);   // сосед справа
    const gapLeft = (x - r.hx) - (o.x + o.hx);    // сосед слева
    const gapFront = (o.z - o.hz) - (z + r.hz);   // сосед спереди
    const gapBack = (z - r.hz) - (o.z + o.hz);    // сосед сзади
    if (overlapZ) {
      if (Math.abs(gapRight) < SNAP_GAP) x = o.x - o.hx - r.hx;
      else if (Math.abs(gapLeft) < SNAP_GAP) x = o.x + o.hx + r.hx;
      else if (gapRight < 0 && gapLeft < 0) {
        // Наложение — выталкиваем в ближнюю сторону
        x += Math.abs(gapRight) < Math.abs(gapLeft)
          ? gapRight : -gapLeft;
      }
    }
    if (overlapX) {
      if (Math.abs(gapFront) < SNAP_GAP) z = o.z - o.hz - r.hz;
      else if (Math.abs(gapBack) < SNAP_GAP) z = o.z + o.hz + r.hz;
      else if (gapFront < 0 && gapBack < 0) {
        z += Math.abs(gapFront) < Math.abs(gapBack)
          ? gapFront : -gapBack;
      }
    }
  }
  return { x, z };
}

// Жёсткое разведение: приборы — твёрдые тела и НЕ проникают друг
// в друга. Выталкиваем по оси наименьшего проникновения, потом
// прижимаем к стенам. Несколько проходов — на случай цепочки.
function resolveOverlaps(
  r: Rect, obstacles: Rect[], room: RoomState,
): { x: number; z: number } {
  let { x, z } = r;
  const clampWalls = () => {
    x = Math.min(Math.max(x, -room.width / 2 + r.hx), room.width / 2 - r.hx);
    z = Math.min(Math.max(z, -room.depth / 2 + r.hz), room.depth / 2 - r.hz);
  };
  clampWalls();
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const o of obstacles) {
      const dx = x - o.x, dz = z - o.z;
      const overlapX = r.hx + o.hx - Math.abs(dx);
      const overlapZ = r.hz + o.hz - Math.abs(dz);
      if (overlapX <= 0 || overlapZ <= 0) continue;  // не пересекаются
      // Выталкиваем по той оси, где перекрытие меньше
      if (overlapX < overlapZ) {
        x += dx >= 0 ? overlapX : -overlapX;
      } else {
        z += dz >= 0 ? overlapZ : -overlapZ;
      }
      moved = true;
    }
    clampWalls();
    if (!moved) break;
  }
  return { x, z };
}

// Прижать позицию к границам комнаты + прилипание к стенам с поворотом
function clampAndSnap(
  p: Placement, room: RoomState, w: number, d: number, snap: boolean,
): Placement {
  let { x, z, rot } = p;
  const C = WALL_CLEARANCE;   // зазор до стены (кроме задней)
  const { hx, hz } = halfExtents(rot, w, d);
  const minX = -room.width / 2 + hx + C, maxX = room.width / 2 - hx - C;
  const minZ = -room.depth / 2 + hz + C, maxZ = room.depth / 2 - hz - C;
  x = Math.min(Math.max(x, minX), maxX);
  z = Math.min(Math.max(z, minZ), maxZ);

  if (snap) {
    // К той стене, к которой прижались, мебель встаёт ЗАДНЕЙ
    // стенкой вплотную; с остальных сторон остаётся зазор C
    const dists: [number, () => void][] = [
      [z - minZ, () => { rot = 0; z = -room.depth / 2 + halfExtents(0, w, d).hz; }],
      [maxZ - z, () => { rot = 180; z = room.depth / 2 - halfExtents(180, w, d).hz; }],
      [x - minX, () => { rot = 90; x = -room.width / 2 + halfExtents(90, w, d).hx; }],
      [maxX - x, () => { rot = 270; x = room.width / 2 - halfExtents(270, w, d).hx; }],
    ];
    dists.sort((a, b) => a[0] - b[0]);
    if (dists[0][0] < SNAP) dists[0][1]();
    const he = halfExtents(rot, w, d);
    // Вдоль стены — с зазором, поперёк (к задней стенке) — вплотную
    if (rot % 180 === 0) {
      x = Math.min(Math.max(x, -room.width / 2 + he.hx + C),
                   room.width / 2 - he.hx - C);
      z = Math.min(Math.max(z, -room.depth / 2 + he.hz),
                   room.depth / 2 - he.hz);
    } else {
      x = Math.min(Math.max(x, -room.width / 2 + he.hx),
                   room.width / 2 - he.hx);
      z = Math.min(Math.max(z, -room.depth / 2 + he.hz + C),
                   room.depth / 2 - he.hz - C);
    }
  }
  return { x, z, rot: rot as Placement["rot"] };
}

function WardrobeScene({
  geometry, doorsVisible, doorsTransparent, onHover,
  room, placements, onRowPlacementChange, appearance,
  onAppliancesChange, onSinkChange, onCollisionChange, extraGroups,
  selectedSection, onPickSection, openParts, onToggleOpen,
  view, showDims, dimensions, onAppearanceChange, still, reset,
}: {
  geometry: Box3D[];
  doorsVisible: boolean;
  doorsTransparent: boolean;
  onHover: (name: string | null) => void;
  room: RoomState;
  // Позиции рядов: напольный и навесной двигаются независимо
  placements: Record<RowId, Placement>;
  onRowPlacementChange: (row: RowId, p: Placement) => void;
  appearance: Appearance;
  onAppliancesChange: (a: Appearance["appliances"]) => void;
  onSinkChange: (s: Appearance["sink"]) => void;
  onCollisionChange: (has: boolean) => void;
  extraGroups: { geometry: Box3D[]; placement: Placement }[];
  // Выбор секции кликом по модели (простой режим)
  selectedSection: SectionRef | null;
  onPickSection?: (ref: SectionRef) => void;
  // Открытые кликом фасады: ключ детали -> 0..1
  openParts: Record<string, number>;
  onToggleOpen: (key: string) => void;
  view: ViewMode;        // текущий стандартный вид камеры
  reset: number;         // счётчик «вернуть кадр» (клик по виду)
  showDims: boolean;     // показывать размерные линии
  dimensions: DimChain[];  // цепочки из ядра (общие для всех рядов)
  // Настенные объекты (окна, ТВ, кондиционер, дверь) двигаются мышкой
  onAppearanceChange: (a: Appearance) => void;
  // Витрина: камера стоит на месте, ничего не «наезжает» само
  still: boolean;
}) {
  const mats = useMaterials(appearance);
  const { camera, gl } = useThree();

  // Геометрия разбивается по РЯДАМ: у каждого своя позиция,
  // свои габариты и свои размерные линии
  const rows = useMemo(() => {
    const byRow = new Map<RowId, Box3D[]>();
    for (const b of geometry) {
      const r = (b.row ?? "base") as RowId;
      const list = byRow.get(r);
      if (list) list.push(b); else byRow.set(r, [b]);
    }
    return [...byRow.entries()].map(([row, boxes]) => {
      const w = Math.max(...boxes.map((b) => b.x + b.sx), 1);
      const h = Math.max(...boxes.map((b) => b.y + b.sy), 1);
      const dMin = Math.min(...boxes.map((b) => b.z), 0);
      const dMax = Math.max(...boxes.map((b) => b.z + b.sz), 1);
      // Ширины секций для размерных линий этого ряда
      const bySection = new Map<number, { x0: number; x1: number }>();
      for (const b of boxes) {
        if (b.section == null) continue;
        // Зона — точная граница секции; полки/ящики как запасной вариант
        if (b.type !== "zone" && b.type !== "panel"
            && b.type !== "drawer") continue;
        const cur = bySection.get(b.section);
        if (b.type === "zone") {
          bySection.set(b.section, { x0: b.x, x1: b.x + b.sx });
          continue;
        }
        if (!cur) bySection.set(b.section, { x0: b.x, x1: b.x + b.sx });
        else {
          cur.x0 = Math.min(cur.x0, b.x);
          cur.x1 = Math.max(cur.x1, b.x + b.sx);
        }
      }
      return {
        row,
        place: placements[row] ?? placements.base,
        dims: { w, h, d: dMax - dMin, zOff: -dMin },
        doors: boxes.filter((b) => b.type === "door"),
        // Мойку из ядра не рисуем — её показывает SinkModel.
        // Наполнение ВНУТРИ ящиков тоже исключаем: его рисует
        // сам ящик, чтобы оно выезжало вместе с ним
        solids: boxes.filter(
          (b) => b.type !== "door" && b.type !== "sink"
            && b.in_drawer == null),
        // Что лежит внутри каждого ящика: ключ "секция:номер"
        insides: boxes.reduce((acc, b) => {
          if (b.in_drawer == null || b.section == null) return acc;
          const key = `${b.section}:${b.in_drawer}`;
          (acc[key] ??= []).push(b);
          return acc;
        }, {} as Record<string, Box3D[]>),
        spans: [...bySection.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([i, sp]) => ({ i, ...sp, w: Math.round(sp.x1 - sp.x0) })),
      };
    });
  }, [geometry, placements]);

  // Что тащим: мебель или технику (индекс). null = ничего.
  const [dragging, setDragging] = useState(false);
  // Активный драг храним в ref — свежие данные в оконных слушателях
  const dragRef = useRef<{
    kind: "furn" | "appl" | "sink" | "wall";
    idx: number;
    row?: RowId;          // какой ряд мебели тащим
    dx: number; dz: number;
    // Для настенных объектов: что тащим и по какой стене
    what?: "window" | "tv" | "ac" | "door";
    wall?: WallSide;
  } | null>(null);
  const raycaster = useRef(new THREE.Raycaster());
  const floorPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));

  /**
   * ПЛОСКОСТЬ, ПО КОТОРОЙ ЕДЕТ МЕБЕЛЬ. Горизонтальная, но проходит
   * через ту точку, за которую взялись, а не через пол.
   *
   * Почему не пол. Луч от курсора пересекает пол, только когда
   * смотрит ВНИЗ. Клиент же берётся за шкаф там, где удобно, — за
   * середину фасада, а она выше линии горизонта. Луч уходит вверх,
   * пересечения с полом нет, драг молча не начинается — и мышь
   * достаётся орбите, которая крутит камеру. Со стороны это выглядит
   * как «тяну шкаф, а едет вся комната»: именно на это и жаловались.
   */
  const dragPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));

  // Габариты шкафа в мм
  // Габариты ГЛАВНОГО ряда (напольного) — для камеры и коллизий
  const dims = useMemo(() => {
    const w = Math.max(...geometry.map((b) => b.x + b.sx), 1);
    const h = Math.max(...geometry.map((b) => b.y + b.sy), 1);
    const dMin = Math.min(...geometry.map((b) => b.z), 0);
    const dMax = Math.max(...geometry.map((b) => b.z + b.sz), 1);
    return { w, h, d: dMax - dMin, zOff: -dMin };
  }, [geometry]);

  // Свежие значения для оконных слушателей
  // «Главный» ряд для камеры, орбиты и коллизий с техникой
  const placement = placements.base ?? rows[0]?.place
    ?? { x: 0, z: 0, rot: 0 as const };
  const rowDims = useMemo(() => Object.fromEntries(
    rows.map((r) => [r.row, r.dims])) as Record<RowId, typeof dims>,
    [rows]);
  const latest = useRef({
    placement, room, dims, appearance, placements, rowDims,
  });
  latest.current = { placement, room, dims, appearance, placements, rowDims };

  // OrbitControls: нужен ссылкой, чтобы перелетать к стандартным видам
  // и подстраивать пределы колеса под размер изделия
  const orbitRef = useRef<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
    enabled: boolean;
  } | null>(null);

  // Замок орбиты. Прописан РУКАМИ, а не через prop `enabled={!dragging}`:
  // состояние React применяется только на следующем кадре, а OrbitControls
  // слушает тот же самый pointerdown на канвасе. Пока состояние доедет,
  // орбита уже схватила указатель — и клиент, потянув шкаф, тащил комнату.
  // Ставим флаг синхронно, в том же обработчике, до того как до события
  // доберётся OrbitControls.
  const lockOrbit = () => { if (orbitRef.current) orbitRef.current.enabled = false; };
  const unlockOrbit = () => { if (orbitRef.current) orbitRef.current.enabled = true; };

  // Идёт ли перелёт камеры. Общий для CameraRig и орбиты: рука
  // клиента всегда главнее любой анимации
  const camBusy = useRef(false);

  /**
   * ГАБАРИТНЫЙ ЯЩИК ВСЕЙ МЕБЕЛИ в мировых координатах, метры.
   *
   * Именно он, а не комната, задаёт кадр: камера смотрит в его центр,
   * вокруг этого центра вращается и от его размера считает расстояние.
   *
   * Каждый ряд стоит в своей группе: сама группа сдвинута в точку
   * `place`, а мебель внутри отцентрована по X и Z. Поэтому центр ряда
   * в мире — это ровно `(place.x, h/2, place.z)`. При повороте на 90°
   * ширина и глубина меняются местами — это единственное, что нужно
   * учесть.
   */
  const frame = useMemo<Frame>(() => {
    const parts: { cx: number; cy: number; cz: number;
                   w: number; h: number; d: number }[] = [];

    for (const r of rows) {
      const turned = Math.abs(r.place.rot % 180) === 90;
      parts.push({
        cx: r.place.x * MM, cy: (r.dims.h / 2) * MM, cz: r.place.z * MM,
        w: (turned ? r.dims.d : r.dims.w) * MM,
        h: r.dims.h * MM,
        d: (turned ? r.dims.w : r.dims.d) * MM,
      });
    }
    // Крылья углового шкафа — часть того же изделия, кадр обязан
    // включать и их, иначе половина мебели окажется за краем экрана
    for (const g of extraGroups) {
      if (g.geometry.length === 0) continue;
      const gw = Math.max(...g.geometry.map((b) => b.x + b.sx), 1);
      const gh = Math.max(...g.geometry.map((b) => b.y + b.sy), 1);
      const gdMin = Math.min(...g.geometry.map((b) => b.z), 0);
      const gdMax = Math.max(...g.geometry.map((b) => b.z + b.sz), 1);
      const gd = gdMax - gdMin;
      const turned = Math.abs(g.placement.rot % 180) === 90;
      parts.push({
        cx: g.placement.x * MM, cy: (gh / 2) * MM, cz: g.placement.z * MM,
        w: (turned ? gd : gw) * MM, h: gh * MM,
        d: (turned ? gw : gd) * MM,
      });
    }

    // Лицо изделия задаёт ГЛАВНЫЙ (напольный) ряд: навесной висит над
    // ним и смотрит туда же. Мебель стоит у стены, повёрнутая от неё, —
    // значит камера, встав перед фасадом, автоматически оказывается у
    // противоположной стены, как и должно быть
    const main = rows.find((r) => r.row === "base") ?? rows[0];
    const face = ((main?.place.rot ?? 0) * Math.PI) / 180;

    if (parts.length === 0) {
      // Пустая сцена (расчёт ещё не пришёл) — кадр по умолчанию, чтобы
      // камера не встала в ноль и не показала пустоту вплотную
      return { cx: 0, cy: 1, cz: 0, w: 2, h: 2, d: 0.6, face };
    }

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const b of parts) {
      minX = Math.min(minX, b.cx - b.w / 2);
      maxX = Math.max(maxX, b.cx + b.w / 2);
      minY = Math.min(minY, b.cy - b.h / 2);
      maxY = Math.max(maxY, b.cy + b.h / 2);
      minZ = Math.min(minZ, b.cz - b.d / 2);
      maxZ = Math.max(maxZ, b.cz + b.d / 2);
    }
    return {
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      cz: (minZ + maxZ) / 2,
      w: Math.max(maxX - minX, 0.3),
      h: Math.max(maxY - minY, 0.3),
      d: Math.max(maxZ - minZ, 0.3),
      face,
    };
  }, [rows, extraGroups]);

  // При смене размеров шкафа/комнаты — заново вписываем в границы
  useEffect(() => {
    for (const r of rows) {
      const fixed = clampAndSnap(r.place, room, r.dims.w, r.dims.d, false);
      if (fixed.x !== r.place.x || fixed.z !== r.place.z) {
        onRowPlacementChange(r.row, fixed);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dims.w, dims.d, room.width, room.depth]);

  // Экранная точка -> координата на полу (мм). Плавно и свободно,
  // без «прыжков»: луч из камеры в плоскость пола.
  const pointerToFloor = (
    clientX: number, clientY: number,
    plane: THREE.Plane = floorPlane.current,
  ) => {
    const rect = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.current.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.current.ray.intersectPlane(plane, hit)) return null;
    return { x: hit.x / MM, z: hit.z / MM };
  };

  // Экранная точка -> координата НА СТЕНЕ: h — вдоль стены от её
  // центра (мм), y — высота от пола (мм). Нужно, чтобы окна, ТВ,
  // кондиционер и дверь двигались мышкой прямо по стене.
  const pointerToWall = (
    wall: WallSide, clientX: number, clientY: number,
  ): { h: number; y: number } | null => {
    const rm = latest.current.room;
    const W = rm.width * MM, D = rm.depth * MM;
    // Нормаль стены смотрит внутрь комнаты
    const spec: Record<WallSide, { n: THREE.Vector3; c: number }> = {
      back:  { n: new THREE.Vector3(0, 0, 1), c: D / 2 },
      front: { n: new THREE.Vector3(0, 0, -1), c: D / 2 },
      left:  { n: new THREE.Vector3(1, 0, 0), c: W / 2 },
      right: { n: new THREE.Vector3(-1, 0, 0), c: W / 2 },
    };
    const { n, c } = spec[wall];
    const rect = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.current.setFromCamera(ndc, camera);
    const plane = new THREE.Plane(n, c);
    const hit = new THREE.Vector3();
    if (!raycaster.current.ray.intersectPlane(plane, hit)) return null;
    // Локальная горизонталь стены (совпадает с поворотом стены в Room)
    const h = wall === "back" ? hit.x
      : wall === "front" ? -hit.x
      : wall === "left" ? hit.z
      : -hit.z;
    return { h: h / MM, y: hit.y / MM };
  };

  // Препятствия для стыковки: вся техника, кроме перетаскиваемой
  const applianceRects = (skipIdx: number): Rect[] =>
    latest.current.appearance.appliances
      .map((a, i) => ({ a, i }))
      .filter(({ a, i }) => a.enabled && a.mountY === 0 && i !== skipIdx)
      // true = учитываем зазор и половину перегородки: приборы
      // не могут встать вплотную друг к другу.
      // applRect (а не applHalf) — чтобы учесть выступ фасада
      // вперёд: у холодильника он 10мм, и сосед, поставленный
      // впритык по «чистому» габариту, налезал на этот выступ
      .map(({ a }) => applRect(a, true));

  // Поворот прибора на 90° по часовой (двойной клик)
  const rotateAppliance = (idx: number) => {
    const list = [...latest.current.appearance.appliances];
    const a = list[idx];
    list[idx] = { ...a, rot: (((a.rot ?? 0) + 90) % 360) as 0 | 90 | 180 | 270 };
    onAppliancesChange(list);
  };

  // Начало драга: захватываем указатель (событие не потеряется)
  const beginDrag = (kind: "furn" | "appl" | "sink", idx: number,
    e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    // Только основная кнопка (левый клик/тап)
    if (e.button !== undefined && e.button !== 0) return;
    // Плоскость ставим по высоте точки, за которую взялись
    dragPlane.current.set(new THREE.Vector3(0, 1, 0), -(e.point?.y ?? 0));
    const p = pointerToFloor(e.clientX, e.clientY, dragPlane.current);
    if (!p) return;
    const cur = latest.current;
    const base = kind === "furn"
      ? { x: cur.placement.x, z: cur.placement.z }
      : kind === "sink"
      ? { x: cur.appearance.sink.x, z: cur.appearance.sink.z }
      : { x: cur.appearance.appliances[idx].x, z: cur.appearance.appliances[idx].z };
    dragRef.current = { kind, idx, dx: base.x - p.x, dz: base.z - p.z };
    lockOrbit();
    setDragging(true);
    document.body.style.cursor = "grabbing";
    try { gl.domElement.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  // Оконные слушатели: драг живёт, пока зажата кнопка. Отпустили
  // где угодно (даже вне сцены) — драг корректно завершается.
  useEffect(() => {
    if (!dragging) return;

    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      // Кнопка отпущена вне окна — завершаем
      if ((ev.buttons & 1) === 0) { finish(); return; }
      const p = pointerToFloor(ev.clientX, ev.clientY, dragPlane.current);
      if (!p) return;
      const { room: rm, dims: dm } = latest.current;
      if (d.kind === "furn") {
        const row = d.row ?? "base";
        const cur = latest.current.placements[row]
          ?? latest.current.placements.base;
        // Габариты именно этого ряда: у навесного своя глубина
        const rd = latest.current.rowDims[row] ?? dm;
        onRowPlacementChange(row, clampAndSnap(
          { x: p.x + d.dx, z: p.z + d.dz, rot: cur.rot },
          rm, rd.w, rd.d, true,
        ));
      } else if (d.kind === "wall") {
        const pt = pointerToWall(d.wall!, ev.clientX, ev.clientY);
        if (!pt) return;
        const a = latest.current.appearance;
        // Длина стены ограничивает сдвиг объекта вдоль неё
        const wallLen = (d.wall === "back" || d.wall === "front")
          ? rm.width : rm.depth;
        const h = Math.round(pt.h + d.dx);
        const y = Math.round(pt.y + d.dz);
        const clampH = (halfW: number) =>
          Math.min(Math.max(h, -wallLen / 2 + halfW), wallLen / 2 - halfW);
        if (d.what === "window") {
          const win = a.windows[d.idx];
          const windows = [...a.windows];
          const half = win.width / 2 + 50;
          // Дотащил до угла — окно ПЕРЕХОДИТ на соседнюю стену.
          // Иначе его невозможно перенести, не открывая настройки.
          const over = Math.abs(h) - (wallLen / 2 - half);
          if (over > 150) {
            const order: WallSide[] = ["back", "right", "front", "left"];
            const idx = order.indexOf(d.wall!);
            // По часовой, если тянем вправо; против — если влево
            const next = order[(idx + (h > 0 ? 1 : 3)) % 4];
            const nextLen = (next === "back" || next === "front")
              ? rm.width : rm.depth;
            windows[d.idx] = {
              ...win, wall: next,
              // Заходим с того края новой стены, откуда пришли
              offsetH: Math.round(h > 0 ? -(nextLen / 2 - half)
                                        : (nextLen / 2 - half)),
              offsetV: Math.min(Math.max(y, 0), 2700 - win.height - 100),
            };
            // Перетаскивание продолжается уже по новой стене
            d.wall = next;
            d.dx = windows[d.idx].offsetH - pt.h;
            onAppearanceChange({ ...a, windows });
            return;
          }
          windows[d.idx] = {
            ...win,
            offsetH: clampH(half),
            offsetV: Math.min(Math.max(y, 0), 2700 - win.height - 100),
          };
          onAppearanceChange({ ...a, windows });
        } else if (d.what === "tv") {
          const size = TV_SIZES[a.tv.diagonal] ?? TV_SIZES[50];
          onAppearanceChange({ ...a, tv: {
            ...a.tv,
            offsetH: clampH(size.w / 2 + 50),
            height: Math.min(Math.max(y, 400), 2400),
          } });
        } else if (d.what === "ac") {
          // Кондиционер всегда под потолком — двигается только вбок
          onAppearanceChange({ ...a, ac: { ...a.ac, offsetH: clampH(450) } });
        } else {
          // Дверь стоит на полу — только вдоль стены
          onAppearanceChange({ ...a, doorway: {
            ...a.doorway, offsetH: clampH(a.doorway.width / 2 + 60),
          } });
        }
      } else if (d.kind === "sink") {
        const s = latest.current.appearance.sink;
        const hx = s.width / 2, hz = s.depth / 2;
        const x = Math.min(Math.max(p.x + d.dx, -rm.width / 2 + hx), rm.width / 2 - hx);
        const z = Math.min(Math.max(p.z + d.dz, -rm.depth / 2 + hz), rm.depth / 2 - hz);
        onSinkChange({ ...s, x: Math.round(x), z: Math.round(z) });
      } else {
        const a = latest.current.appearance.appliances[d.idx];
        // Считаем по прямоугольнику С выступом фасада. Его центр
        // смещён вперёд относительно центра прибора, поэтому
        // запоминаем смещение и в конце возвращаемся к координатам
        // самого прибора — иначе техника уползала бы на front/2
        // за каждое перетаскивание.
        const want = { x: p.x + d.dx, z: p.z + d.dz };
        const r0 = applRect({ ...a, ...want }, true);
        const offX = r0.x - want.x, offZ = r0.z - want.z;
        const { hx, hz } = r0;
        const others = applianceRects(d.idx);
        // Приборы — твёрдые тела: сначала стык, потом жёсткое
        // разведение, чтобы они не «сливались» друг с другом
        const snapped = snapToNeighbours(
          { x: r0.x, z: r0.z, hx, hz }, others);
        const solved = resolveOverlaps(
          { x: snapped.x, z: snapped.z, hx, hz }, others, rm);
        const appliances = [...latest.current.appearance.appliances];
        appliances[d.idx] = {
          ...a,
          x: Math.round(solved.x - offX),
          z: Math.round(solved.z - offZ),
        };
        onAppliancesChange(appliances);
      }
    };
    const finish = () => {
      dragRef.current = null;
      setDragging(false);
      unlockOrbit();
      document.body.style.cursor = "auto";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging]);

  // Драг настенного объекта: окно, ТВ, кондиционер, дверь
  const beginWallDrag = (
    what: "window" | "tv" | "ac" | "door", idx: number, wall: WallSide,
    e: ThreeEvent<PointerEvent>,
  ) => {
    e.stopPropagation();
    if (e.button !== undefined && e.button !== 0) return;
    const pt = pointerToWall(wall, e.clientX, e.clientY);
    if (!pt) return;
    const a = latest.current.appearance;
    const cur = what === "window" ? { h: a.windows[idx].offsetH, y: a.windows[idx].offsetV }
      : what === "tv" ? { h: a.tv.offsetH, y: a.tv.height }
      : what === "ac" ? { h: a.ac.offsetH, y: 0 }
      : { h: a.doorway.offsetH, y: 0 };
    dragRef.current = {
      kind: "wall", idx, what, wall,
      dx: cur.h - pt.h, dz: cur.y - pt.y,
    };
    lockOrbit();
    setDragging(true);
    document.body.style.cursor = "grabbing";
    try { gl.domElement.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  // Драг ряда мебели: каждый ряд двигается сам по себе
  const startRowDrag = (row: RowId, e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.button !== undefined && e.button !== 0) return;
    dragPlane.current.set(new THREE.Vector3(0, 1, 0), -(e.point?.y ?? 0));
    const pt = pointerToFloor(e.clientX, e.clientY, dragPlane.current);
    if (!pt) return;
    const cur = placements[row] ?? placements.base;
    dragRef.current = {
      kind: "furn", idx: -1, row,
      dx: cur.x - pt.x, dz: cur.z - pt.z,
    };
    lockOrbit();
    setDragging(true);
    document.body.style.cursor = "grabbing";
    try { gl.domElement.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const startApplianceDrag = (idx: number, e: ThreeEvent<PointerEvent>) =>
    beginDrag("appl", idx, e);

  // Техника, пересекающаяся с мебелью, подсвечивается —
  // пользователь настраивает под неё секцию-нишу
  const collisions = useMemo(() => {
    const set = new Set<number>();
    const he = halfExtents(placement.rot, dims.w, dims.d);
    appearance.appliances.forEach((a, i) => {
      if (!a.enabled || a.mountY > 0) return; // вытяжка висит — не мешает
      // С выступом фасада: холодильник, стоящий вплотную к шкафу,
      // физически перекрывает его на 10мм — это столкновение,
      // и клиент должен увидеть подсветку, а не узнать о нём
      // от мастера при монтаже
      const ar = applRect(a, false);
      if (rectsOverlap(
        placement.x, placement.z, he.hx, he.hz,
        ar.x, ar.z, ar.hx, ar.hz,
      )) set.add(i);
    });
    return set;
  }, [appearance.appliances, placement, dims]);

  useEffect(() => {
    onCollisionChange(collisions.size > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collisions.size]);

  return (
    <>
      {/* Свет приглушён: основную заливку теперь даёт карта
          окружения (StudioEnvironment). Прежние значения поверх неё
          пересвечивали фасады и убивали блики */}
      <ambientLight intensity={0.18} />
      <directionalLight
        position={[3.5, 5, 4.5]} intensity={1.05} castShadow
        shadow-mapSize-width={2048} shadow-mapSize-height={2048}
        shadow-camera-left={-4} shadow-camera-right={4}
        shadow-camera-top={4} shadow-camera-bottom={-1}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-3, 2.5, 2]} intensity={0.22} />
      <hemisphereLight args={["#ffffff", "#b0a290", 0.18]} />

      <Room mats={mats} room={room} appearance={appearance}
        onWallDrag={beginWallDrag} />
      <Appliances appliances={appearance.appliances} onHover={onHover}
        onStartDrag={startApplianceDrag} onRotate={rotateAppliance}
        collisions={collisions} />
      {/* Мойка на столешнице (высота ~888мм), перетаскивается */}
      {appearance.sink.enabled && (
        <group
          position={[appearance.sink.x * MM, 0.888, appearance.sink.z * MM]}
          onPointerDown={(e) => beginDrag("sink", -1, e)}
          onPointerOver={(e) => {
            e.stopPropagation(); document.body.style.cursor = "grab";
            onHover(`Мойка ${appearance.sink.width}x${appearance.sink.depth}`);
          }}
          onPointerOut={() => { document.body.style.cursor = "auto"; onHover(null); }}
        >
          <SinkModel w={appearance.sink.width * MM} d={appearance.sink.depth * MM} />
        </group>
      )}

      {/* Угловые крылья: статичные перпендикулярные ряды (Г-образный) */}
      {extraGroups.map((g, gi) => {
        const gw = Math.max(...g.geometry.map((b) => b.x + b.sx), 1);
        const gdMin = Math.min(...g.geometry.map((b) => b.z), 0);
        const gdMax = Math.max(...g.geometry.map((b) => b.z + b.sz), 1);
        return (
          <group key={`extra-${gi}`}
            position={[g.placement.x * MM, 0, g.placement.z * MM]}
            rotation={[0, (g.placement.rot * Math.PI) / 180, 0]}>
            <group position={[-gw / 2 * MM, 0, (-(gdMax - gdMin) / 2 - gdMin) * MM]}>
              {g.geometry.filter((b) => b.type !== "sink").map((box, i) => (
                box.type === "door"
                  ? <HingedDoor key={i} box={box} mats={mats}
                      open={appearance.doorOpen} transparent={doorsTransparent}
                      appearance={appearance} onHover={onHover} />
                  : <Part key={i} box={box} mats={mats} onHover={onHover} />
              ))}
            </group>
          </group>
        );
      })}

      {/* Мебель по РЯДАМ: напольный и навесной двигаются отдельно.
          Раньше была одна группа на оба — навесной упирался в стену
          и блокировал напольный. */}
      {rows.map((r) => (
        <group key={r.row}
          position={[r.place.x * MM, 0, r.place.z * MM]}
          rotation={[0, (r.place.rot * Math.PI) / 180, 0]}
          onPointerDown={(e) => startRowDrag(r.row, e)}
        >
          <group position={[-r.dims.w / 2 * MM, 0,
            (-r.dims.d / 2 + r.dims.zOff) * MM]}>
            {r.solids.map((box, i) => (
              <Part key={`${box.name}-${i}`} box={box} mats={mats}
                onHover={onHover} onPickSection={onPickSection}
                sectionActive={isPicked(box, selectedSection)}
                open={openParts[partKey(box)] ?? 0}
                onToggleOpen={onToggleOpen}
                travel={Math.round(r.dims.d * 0.72)}
                inside={box.type === "drawer" && box.section != null
                  ? r.insides[`${box.section}:${drawerIndex(box)}`]
                  : undefined} />
            ))}
            {doorsVisible && r.doors.map((d, i) => (
              <HingedDoor key={`door-${i}`} box={d}
                mats={mats}
                open={openParts[partKey(d)] ?? appearance.doorOpen}
                transparent={doorsTransparent} appearance={appearance}
                onHover={onHover} onPickSection={onPickSection}
                sectionActive={isPicked(d, selectedSection)}
                onToggleOpen={onToggleOpen} />
            ))}
            {/* Размерные цепочки из ядра — те же цифры уйдут в PDF */}
            {showDims && !still && (
              <DimChains chains={dimensions} row={r.row} dims={r.dims}
                section={selectedSection?.row === r.row
                  ? selectedSection.section : null} />
            )}
          </group>
        </group>
      ))}

      <CameraRig view={view} frame={frame} busy={camBusy} reset={reset}
        controls={orbitRef} instant={still} frozen={dragging} />
      <ContactShadows position={[0, 0.001, 0]} opacity={0.3}
        scale={Math.max(room.width, room.depth) * MM * 1.2} blur={2.4} far={2.2} />
      {/* ВРАЩЕНИЕ ВОКРУГ МЕБЕЛИ, А НЕ ВОКРУГ КОМНАТЫ.
          Точка вращения — центр изделия: мебель остаётся на месте и
          поворачивается, а не улетает по кругу. Пределы колеса ставит
          CameraRig от размера изделия — к тумбе можно подойти вплотную,
          от кухни надо отойти.

          ЗАТУХАНИЕ (damping) — не украшение: без него камера
          останавливается рывком, и глазу кажется, что сцена дёргается.
          Скорости приглушены: на быстрой мыши шкаф иначе «улетает» с
          одного щелчка колеса. */}
      <OrbitControls
        ref={orbitRef as never}
        enabled={!dragging}
        // Клиент взялся за мышь — перелёт немедленно прекращается.
        // Управление всегда важнее анимации: иначе колесо «не работает»
        onStart={() => { camBusy.current = false; }}
        target={[frame.cx, frame.cy, frame.cz]}
        makeDefault
        enableDamping
        dampingFactor={0.09}
        rotateSpeed={0.65}
        zoomSpeed={0.7}
        panSpeed={0.6}
        // Ниже горизонта камеру не пускаем: смотреть на мебель
        // из-под пола незачем, а сцена оттуда выглядит сломанной
        maxPolarAngle={Math.PI / 2 - 0.03}
        minPolarAngle={0.18}
      />
    </>
  );
}

interface SceneProps {
  geometry: Box3D[];
  // Размерные цепочки из ядра: габариты, ширины секций, высоты ярусов
  dimensions?: DimChain[];
  doorsVisible: boolean;
  doorsTransparent: boolean;
  room: RoomState;
  placements: Record<RowId, Placement>;
  onRowPlacementChange: (row: RowId, p: Placement) => void;
  appearance: Appearance;
  onAppliancesChange: (a: Appearance["appliances"]) => void;
  onSinkChange: (s: Appearance["sink"]) => void;
  extraGroups?: { geometry: Box3D[]; placement: Placement }[];
  // Простой режим: секция выбирается кликом прямо по модели
  selectedSection?: SectionRef | null;
  onPickSection?: (ref: SectionRef) => void;
  // Режим показа фасадов (общий с панелью настроек)
  onFacadeModeChange?: (visible: boolean, transparent: boolean) => void;
  // Окна, ТВ, кондиционер и дверь двигаются мышкой по стене
  onAppearanceChange: (a: Appearance) => void;
  // Режим витрины на главной: панель видов и подсказки не нужны,
  // камера не летает. Живая мебель вместо картинки-заглушки, но
  // без движения, которое сбивает клиента с толку
  still?: boolean;
}

export default function Scene({
  geometry, dimensions = [], doorsVisible, doorsTransparent,
  room, placements, onRowPlacementChange, appearance, onAppliancesChange,
  onSinkChange, extraGroups = [],
  selectedSection = null, onPickSection, onFacadeModeChange,
  onAppearanceChange, still = false,
}: SceneProps) {
  const [hoverName, setHoverName] = useState<string | null>(null);
  const [hasCollision, setHasCollision] = useState(false);
  // Какие фасады открыты кликом (как в мебельных САПР).
  // Живёт в сцене: это состояние просмотра, не параметр изделия.
  const [openParts, setOpenParts] = useState<Record<string, number>>({});
  const toggleOpen = useCallback((key: string) => {
    setOpenParts((s) => ({ ...s, [key]: (s[key] ?? 0) > 0.5 ? 0 : 1 }));
  }, []);
  const closeAll = useCallback(() => setOpenParts({}), []);
  const anyOpen = Object.values(openParts).some((v) => v > 0.5);
  // Стандартные виды и размерные линии — как в мебельных САПР
  const [view, setView] = useState<ViewMode>("iso");
  // Счётчик посадки кадра: растёт на каждый клик по кнопке вида,
  // включая повторный по уже активной — это и есть «вернуть как было»
  const [reset, setReset] = useState(0);
  const pickView = useCallback((v: ViewMode) => {
    setView(v);
    setReset((n) => n + 1);
  }, []);
  // Размеры показываем СРАЗУ: клиент должен видеть, что он заказывает,
  // не нажимая ничего — так сделано у сильных рыночных конструкторов
  const [showDims, setShowDims] = useState(true);

  // ПОТЕРЯ WEBGL-КОНТЕКСТА — И ЕСТЬ ТОТ САМЫЙ «БЕЛЫЙ ЭКРАН».
  // Браузер отбирает контекст у 3D сам: когда меняется размер холста
  // (а раскрытие витрины на весь экран — это именно он), когда видеокарта
  // перегружена или когда открыто много вкладок с 3D. После этого холст
  // остаётся пустым навсегда, и обновление страницы не помогает — карта
  // ещё не отпустила память.
  //
  // ЛЕЧЕНИЕ ДВУМЯ СТРОКАМИ. `preventDefault()` в обработчике — это
  // обязательное условие: без него браузер вообще НЕ станет
  // восстанавливать контекст. Дальше пересобираем холст новым ключом:
  // сцена собирается заново из тех же параметров, клиент теряет только
  // ракурс, а не свою мебель.
  const [glKey, setGlKey] = useState(0);
  const [glLost, setGlLost] = useState(false);

  const handleCreated = useCallback(({ gl }: { gl: THREE.WebGLRenderer }) => {
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      setGlLost(true);
    });
    canvas.addEventListener("webglcontextrestored", () => setGlLost(false));
  }, []);

  useEffect(() => {
    if (!glLost) return;
    // Полсекунды паузы: пересобрать холст в тот же кадр, когда карта
    // ещё занята, — верный способ потерять контекст повторно
    const id = window.setTimeout(() => {
      setGlKey((k) => k + 1);
      setGlLost(false);
    }, 500);
    return () => window.clearTimeout(id);
  }, [glLost]);

  // Режим фасадов одной кнопкой вместо двух галок в настройках
  const facadeMode = !doorsVisible ? "off"
    : doorsTransparent ? "ghost" : "on";
  const setFacadeMode = (m: "on" | "ghost" | "off") => {
    onFacadeModeChange?.(m !== "off", m === "ghost");
  };

  return (
    <div className="scene-wrap">
      {hoverName && <div className="hover-label">{hoverName}</div>}
      {hasCollision && (
        <div className="collision-hint">
          Техника пересекается с мебелью — отрегулируй ширину секции
          под нишу или сдвинь технику
        </div>
      )}

      {/* Панель просмотра: виды, фасады, размеры — как в САПР.
          На витрине её нет: там клиент видит мебель, а не кнопки */}
      {!still && (
      <div className="view-bar">
        <div className="view-group" role="group" aria-label={t("Вид")}>
          {([["iso", "3D"], ["front", t("Спереди")],
             ["side", t("Сбоку")], ["top", t("Сверху")]] as [ViewMode, string][])
            .map(([v, name]) => (
              <button key={v} type="button"
                className={view === v ? "active" : ""}
                onClick={() => pickView(v)}
                title={t("Вернуть кадр")}>{name}</button>
            ))}
        </div>
        {onFacadeModeChange && (
          <div className="view-group" role="group" aria-label={t("Фасады")}>
            {([["on", t("Фасады")], ["ghost", t("Прозрачные")],
               ["off", t("Без фасадов")]] as ["on" | "ghost" | "off", string][])
              .map(([m, name]) => (
                <button key={m} type="button"
                  className={facadeMode === m ? "active" : ""}
                  onClick={() => setFacadeMode(m)}>{name}</button>
              ))}
          </div>
        )}
        <div className="view-group">
          <button type="button" className={showDims ? "active" : ""}
            onClick={() => setShowDims(!showDims)}
            title={t("Показать размеры на модели")}>{t("Размеры")}</button>
          {anyOpen && (
            <button type="button" onClick={closeAll}
              title={t("Закрыть все открытые фасады")}>{t("Закрыть всё")}</button>
          )}
        </div>
      </div>
      )}

      {!still && (
      <div className="scene-hint">
        {t("Нажми на дверцу или ящик — откроется.")}
        {onPickSection && " " + t("Нажми на полку — настроишь секцию.")}
      </div>
      )}
      <SceneErrorBoundary>
        {glLost && (
          <div className="scene-restoring">{t("Восстанавливаем 3D…")}</div>
        )}
        <Canvas
          key={glKey}
          onCreated={handleCreated}
          shadows
          // Стартовая точка близка к рабочему ракурсу «три четверти»:
          // первый же расчёт CameraRig посадит камеру точно по мебели,
          // и никакого наезда клиент не увидит.
          // fov 42° — «портретный» объектив: не растягивает углы, как
          // широкоугольник, и не сплющивает глубину, как телевик
          camera={{ position: [1.7, 1.4, 2.2], fov: 42 }}
          // touchAction:none — перетаскивание пальцем на сенсорных
          // экранах не скроллит страницу; dpr ограничен для плавности
          dpr={[1, 2]}
          gl={{
            antialias: true, powerPreference: "high-performance",
            // ACES — киношная тональная кривая: блики не выгорают
            // в белые пятна, тени не проваливаются в чёрный
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          style={{
            background: "linear-gradient(#f0f3f6, #dfe5ea)",
            touchAction: "none",
          }}
        >
          <StudioEnvironment />
          <DevSceneProbe />
          <WardrobeScene
            geometry={geometry}
            dimensions={dimensions}
            doorsVisible={doorsVisible}
            doorsTransparent={doorsTransparent}
            onHover={setHoverName}
            room={room}
            placements={placements}
            onRowPlacementChange={onRowPlacementChange}
            appearance={appearance}
            onAppliancesChange={onAppliancesChange}
            onSinkChange={onSinkChange}
            onCollisionChange={setHasCollision}
            extraGroups={extraGroups}
            selectedSection={selectedSection}
            onPickSection={onPickSection}
            openParts={openParts}
            onToggleOpen={toggleOpen}
            view={view}
            reset={reset}
            still={still}
            showDims={showDims}
            onAppearanceChange={onAppearanceChange}
          />
        </Canvas>
      </SceneErrorBoundary>
    </div>
  );
}
