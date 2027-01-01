# Mebel Constructor

A parametric furniture design and visualization tool. The project includes a Python geometry and manufacturing engine, board cutting optimization, PDF documentation, FastAPI endpoints, and an interactive React/Three.js interface.

## License

The original code in this standalone edition is available under the MIT License (see LICENSE). Third-party dependencies retain their own licenses. This project is an independently maintained early-stage release; production usage and adoption metrics have not been established.

## Local evaluation

This is an extracted development snapshot. Use it only on a trusted local machine until its authentication, authorization, dependencies, and deployment configuration have undergone a release review. The sample configuration deliberately binds the demo web service to loopback. Do not expose the development admin interface or the sample database credentials to the Internet.

```bash
cp .env.example .env
docker compose up --build
```

Then visit http://127.0.0.1:8100. The Compose file uses its own database and volumes; it does not depend on an existing shared server.

The operational catalog, client projects, photos and internal runbooks are not distributed. Built-in material defaults in the source are illustrative. Verify furniture production dimensions, prices and hardware with a qualified manufacturer before use.

The source includes tests under tests/. Runtime behavior of this extracted snapshot has not been independently verified.

## Russian documentation

# mebel-core — ядро конструктора мебели

Параметрическое ядро: **параметры → деталировка → раскрой → PDF**.

## Структура

```
core/
├── models/
│   ├── material.py   # материалы (ЛДСП, ХДФ) и кромки
│   ├── panel.py      # панель: размеры, кромка, пильный размер
│   ├── product.py    # изделие: панели + фурнитура
│   └── wardrobe.py   # параметрическая модель распашного шкафа
├── cutting/
│   ├── optimizer.py  # раскрой (rectpack, перебор стратегий)
│   └── svg_map.py    # SVG-карты листов
└── pdf/
    └── generator.py  # PDF: деталировка, фурнитура, карты, смета
tests/                # pytest, правила деталировки зафиксированы
demo.py               # полный пайплайн одной командой
```

## Запуск

```bash
pip install -e .[dev]
python demo.py          # деталировка + раскрой + SVG + PDF в output/
pytest tests/ -q        # тесты
```

## Конструктивные правила (проверить с мебельщиком!)

- Корпус ЛДСП 16мм, крыша/дно вкладные
- Задник ХДФ 4мм накладной (−2мм с каждой стороны), режется частями если шире листа
- Двери накладные, не закрывают цоколь, зазор 2мм
- Кромка: фасады 2мм по кругу, лицевые торцы корпуса 0.4мм
- Полки: глубина −20мм от корпуса
- Пропил пилы 4мм, лист 2800×2070

## API + 3D-конструктор

```bash
# бэкенд (порт 8000)
python -m uvicorn api.main:app --reload --port 8000

# фронтенд (порт 5173, проксирует /api на бэк)
cd web && npm install && npm run dev
```

- `api/main.py` — POST `/api/wardrobe/calculate` (геометрия + деталировка +
  раскрой + смета одним ответом), POST `/api/wardrobe/pdf` (скачивание PDF)
- `web/` — React + TypeScript + react-three-fiber: панель параметров,
  живой 3D-вид (вращение, наведение, прозрачные двери), деталировка,
  смета, кнопка PDF
- `core/geometry/wardrobe3d.py` — позиции панелей в 3D; фронт только
  рендерит боксы, вся геометрия считается в ядре

## Дорожная карта

- [x] Модель шкафа + деталировка
- [x] Оптимизатор раскроя
- [x] SVG-карты
- [x] PDF-документация
- [x] 3D-геометрия + API (FastAPI)
- [x] 3D-конструктор (React + Three.js)
- [ ] Другие типы мебели (комод, гардеробная, кухня)
- [ ] Присадка (координаты отверстий)
- [ ] Drag-редактирование в 3D (перетаскивание полок)
- [ ] Сайт: роли, заказы, эскроу (по ТЗ, фазы 1-3)

