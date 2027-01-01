"""Тесты деталировки распашного шкафа.

Фиксируют конструктивные правила: если правило меняется осознанно —
тест обновляется вместе с ним.
"""

import pytest

from core.models.material import EdgeType, MaterialType
from core.models.wardrobe import T, WardrobeParams, build_wardrobe


def make(**kwargs) -> WardrobeParams:
    """Базовый шкаф 1600x2200x600, 2 секции, 2 двери."""
    defaults = dict(
        width=1600, height=2200, depth=600,
        sections=2, shelves_per_section=[3, 3],
        rods=[], doors=2, base_height=80,
    )
    defaults.update(kwargs)
    return WardrobeParams(**defaults)


class TestCorpus:
    def test_sides(self):
        product = build_wardrobe(make())
        sides = [p for p in product.panels if p.name == "Бок"]
        assert len(sides) == 1
        assert sides[0].quantity == 2
        assert sides[0].length == 2200
        assert sides[0].width == 600

    def test_top_bottom_inset(self):
        """Крыша и дно вкладные: ширина минус два бока."""
        product = build_wardrobe(make())
        top = next(p for p in product.panels if p.name == "Крыша")
        assert top.length == 1600 - 2 * T

    def test_partition_count(self):
        product = build_wardrobe(make(sections=3, shelves_per_section=[2, 2, 2]))
        part = next(p for p in product.panels if p.name == "Перегородка")
        assert part.quantity == 2

    def test_no_partition_single_section(self):
        product = build_wardrobe(make(sections=1, shelves_per_section=[3]))
        assert not any(p.name == "Перегородка" for p in product.panels)

    def test_partition_height(self):
        """Перегородка = высота − цоколь − крыша − дно."""
        product = build_wardrobe(make())
        part = next(p for p in product.panels if p.name == "Перегородка")
        assert part.length == 2200 - 80 - 2 * T

    def test_no_base(self):
        product = build_wardrobe(make(base_height=0))
        assert not any(p.name == "Цоколь" for p in product.panels)


class TestShelves:
    def test_section_widths_sum(self):
        """Сумма ширин секций + перегородки = внутренняя ширина."""
        product = build_wardrobe(make(sections=3, shelves_per_section=[1, 1, 1]))
        shelves = [p for p in product.panels if p.name.startswith("Полка")]
        internal = 1600 - 2 * T
        total = sum(p.length for p in shelves) + 2 * T
        assert total == internal

    def test_shelf_depth_setback(self):
        product = build_wardrobe(make())
        shelf = next(p for p in product.panels if p.name.startswith("Полка"))
        assert shelf.width == 600 - 20


class TestDoors:
    def test_no_auto_door_above_drawers(self):
        """ПРАВИЛО: над ящиками дверца НЕ появляется автоматически."""
        from core.models.wardrobe import door_layout, _section_widths
        p = make(width=1200, height=2200, sections=2,
                 shelves_per_section=[1, 0], drawers_per_section=[0, 3],
                 drawer_zone_per_section=[0, 600])
        slots = door_layout(p, _section_widths(p))
        assert any(s.section == 0 for s in slots)      # обычная секция с дверцей
        assert all(s.section != 1 for s in slots)      # над ящиками — нет

    def test_door_survives_full_height_drawers(self):
        """Ящики не выгоняют дверцу: под неё резервируется место."""
        from core.models.wardrobe import MIN_DOOR_H, door_layout, _section_widths
        # Секция без полок: раньше ящики занимали ВСЮ высоту и дверца
        # молча исчезала — теперь ящики ужимаются под дверцу
        p = make(width=800, height=2400, sections=1, shelves_per_section=[0],
                 drawers_per_section=[3], door_per_section=[True])
        assert p.door_per_section == [True]              # дверца выжила
        slots = door_layout(p, _section_widths(p))
        assert slots and all(s.height >= MIN_DOOR_H for s in slots)
        # Ящики не залезают в зону дверцы
        internal_h = p.height - p.base_height - 2 * 16
        assert p.drawer_zone_per_section[0] < internal_h

    def test_drawers_on_top_door_below(self):
        """Ящики сверху — дверца встаёт ПОД ними, а не пропадает."""
        from core.models.wardrobe import door_layout, _section_widths, T, DOOR_GAP
        p = make(width=800, height=2400, sections=1, shelves_per_section=[0],
                 drawers_per_section=[3], door_per_section=[True],
                 drawers_on_top_per_section=[True])
        slots = door_layout(p, _section_widths(p))
        assert slots
        # Дверца начинается у дна секции, ящики — выше
        assert slots[0].y == p.base_height + T + DOOR_GAP

    def test_drawers_win_when_section_too_low(self):
        """Секция слишком низкая для «ящики+дверца» — ящики главнее."""
        p = make(width=800, height=800, base_height=60, sections=1,
                 shelves_per_section=[0], drawers_per_section=[4],
                 door_per_section=[True])
        assert p.door_per_section == [False]   # честно сняли дверцу
        from core.models.wardrobe import collect_warnings
        assert any("дверц" in w.lower() for w in collect_warnings(p))

    def test_door_above_drawers_if_user_enabled(self):
        """Пользователь сам включил дверцу — она начинается над ящиками."""
        from core.models.wardrobe import door_layout, _section_widths, T, DOOR_GAP
        p = make(width=1200, height=2200, sections=2,
                 shelves_per_section=[1, 0], drawers_per_section=[0, 3],
                 drawer_zone_per_section=[0, 600],
                 door_per_section=[True, True])
        slots = door_layout(p, _section_widths(p))
        s0 = next(s for s in slots if s.section == 0)
        s1 = next(s for s in slots if s.section == 1)
        assert s0.y == p.base_height + T + 0 + DOOR_GAP       # без ящиков
        assert s1.y == p.base_height + T + 600 + DOOR_GAP     # над зоной ящиков
        assert s0.height > s1.height                          # разные высоты

    def test_sections_independent(self):
        """Секция НЕ влияет на дверь соседней секции (правило)."""
        from core.models.wardrobe import door_layout, _section_widths
        a = make(width=1200, sections=2, shelves_per_section=[1, 0],
                 drawers_per_section=[0, 3], drawer_zone_per_section=[0, 600])
        b = make(width=1200, sections=2, shelves_per_section=[1, 1],
                 drawers_per_section=[0, 0])
        sa = next(s for s in door_layout(a, _section_widths(a)) if s.section == 0)
        sb = next(s for s in door_layout(b, _section_widths(b)) if s.section == 0)
        assert sa.y == sb.y and sa.height == sb.height

    def test_full_drawer_section_no_door(self):
        """Секция целиком из ящиков — без дверцы, без пустот."""
        from core.models.wardrobe import door_layout, _section_widths, T
        internal = 850 - 100 - 2 * T
        p = make(width=1200, height=850, base_height=100, sections=2,
                 shelves_per_section=[1, 0], drawers_per_section=[0, 4],
                 drawer_zone_per_section=[0, internal])
        slots = door_layout(p, _section_widths(p))
        assert all(s.section != 1 for s in slots)  # у секции 1 дверцы нет

    def test_equal_leaf_widths(self):
        """ПРАВИЛО СИММЕТРИИ: створки ≤650мм и максимально равные."""
        from core.models.wardrobe import (
            STD_MAX_DOOR_WIDTH, door_layout, _section_widths)
        p = make(width=1600, sections=1, shelves_per_section=[2])  # ~1568мм
        slots = door_layout(p, _section_widths(p))
        assert len(slots) >= 2
        widths = [s.width for s in slots]
        assert max(widths) <= STD_MAX_DOOR_WIDTH   # не тяжелее стандарта
        assert max(widths) - min(widths) <= 2      # почти одинаковые
        assert slots[0].hinge == "left" and slots[-1].hinge == "right"

    def test_narrow_section_single_door(self):
        """Узкая секция (<600мм) — одностворка."""
        from core.models.wardrobe import door_layout, _section_widths
        p = make(width=1200, sections=2, shelves_per_section=[1, 1])  # ~576мм
        slots = door_layout(p, _section_widths(p))
        assert len(slots) == 2  # по одной двери на секцию

    def test_door_edges_thick(self):
        """Фасад кромится 2мм по кругу."""
        product = build_wardrobe(make())
        door = next(p for p in product.panels if p.name == "Дверь")
        assert door.edges.length_1 is EdgeType.THICK
        assert door.edges.width_2 is EdgeType.THICK

    def test_no_doors(self):
        product = build_wardrobe(make(door_per_section=[False, False]))
        assert not any(p.name == "Дверь" for p in product.panels)
        assert not any("Петля" in f.name for f in product.fittings)


class TestBack:
    def test_back_single_when_fits(self):
        product = build_wardrobe(make())
        backs = [p for p in product.panels if "Задник" in p.name]
        assert len(backs) == 1
        assert backs[0].quantity == 1

    def test_back_split_when_too_wide(self):
        """Широкий шкаф — задник частями, каждая ≤ листа ХДФ."""
        product = build_wardrobe(make(
            width=2400, sections=3, shelves_per_section=[2, 2, 2], doors=4,
        ))
        backs = [p for p in product.panels if p.name == "Задник ХДФ (часть)"]
        assert len(backs) >= 2
        assert all(b.width <= 2070 for b in backs)

    def test_long_cabinet_splits_horizontals(self):
        """Шкаф длиннее листа: крыша/дно из нескольких кусков."""
        product = build_wardrobe(make(
            width=4400, sections=4, shelves_per_section=[2, 2, 2, 2], doors=5,
        ))
        tops = [p for p in product.panels if p.name == "Крыша"]
        assert len(tops) >= 2
        assert all(t.length <= 2700 for t in tops)
        assert sum(t.length for t in tops) == 4400 - 32

    def test_back_material(self):
        product = build_wardrobe(make())
        back = next(p for p in product.panels if "Задник" in p.name)
        assert back.material.type is MaterialType.HDF


class TestSawSize:
    def test_saw_size_subtracts_edges(self):
        """Пильный размер = проектный минус кромка."""
        product = build_wardrobe(make())
        door = next(p for p in product.panels if p.name == "Дверь")
        saw_l, saw_w = door.saw_size()
        assert saw_l == door.length - 4.0   # 2мм с двух сторон
        assert saw_w == door.width - 4.0

    def test_saw_size_no_edges(self):
        product = build_wardrobe(make())
        back = next(p for p in product.panels if "Задник" in p.name)
        assert back.saw_size() == (back.length, back.width)


class TestValidation:
    def test_shelves_mismatch(self):
        with pytest.raises(ValueError):
            WardrobeParams(
                width=1600, height=2200, depth=600,
                sections=3, shelves_per_section=[1, 1],
            )

    def test_rod_section_out_of_range(self):
        with pytest.raises(ValueError):
            make(rods=[{"section": 5}])

    def test_rod_below_missing_shelf(self):
        with pytest.raises(ValueError):
            make(rods=[{"section": 0, "below_shelf": 4}],
                 shelves_per_section=[3, 3])

    def test_size_limits(self):
        with pytest.raises(ValueError):
            make(width=100)  # меньше минимума 400

    def test_section_widths_wrong_sum(self):
        with pytest.raises(ValueError):
            make(section_widths=[500, 500])  # сумма != полезной ширине

    def test_section_widths_too_narrow(self):
        usable = 1600 - 2 * 16 - 16
        with pytest.raises(ValueError):
            make(section_widths=[100, usable - 100])

    def test_section_widths_custom_ok(self):
        usable = 1600 - 2 * 16 - 16  # 1552
        p = make(section_widths=[600, usable - 600])
        product = build_wardrobe(p)
        shelves = [pl for pl in product.panels if pl.name.startswith("Полка")]
        assert shelves[0].length == 600
        assert shelves[1].length == usable - 600


class TestFittings:
    def test_hinges_by_height(self):
        """Число петель растёт с высотой дверцы (одностворка)."""
        # Узкая секция → 1 дверь; высокая → 5 петель (>2000мм)
        tall = build_wardrobe(make(width=1200, height=2600, sections=2,
                                   shelves_per_section=[1, 1]))
        hinges = next(f for f in tall.fittings if "Петля" in f.name)
        # 2 двери (по секции), каждая >2000мм → 5 петель
        assert hinges.quantity == 2 * 5

        low = build_wardrobe(make(width=1200, height=900, base_height=100,
                                  sections=2, shelves_per_section=[1, 1]))
        hinges = next(f for f in low.fittings if "Петля" in f.name)
        # дверь ~752мм ≤ 900 → 2 петли; 2 двери
        assert hinges.quantity == 2 * 2

    def test_rod_fittings(self):
        product = build_wardrobe(make(
            rods=[{"section": 0, "below_shelf": 2}],
            shelves_per_section=[5, 3],  # лимита полок больше нет
        ))
        assert any("Штанга" in f.name for f in product.fittings)


class TestWardrobeSystem:
    """Гардеробная система: открытые стойки, штанги, разная глубина."""

    def base(self, **kw) -> WardrobeParams:
        d = dict(
            product_type="wardrobe_system", width=2400, height=2400,
            depth=600, sections=3, shelves_per_section=[1, 4, 2],
            base_height=80,
        )
        d.update(kw)
        return WardrobeParams(**d)

    def test_no_back_no_doors(self):
        """Открытая система: без задней стенки и без дверей."""
        p = self.base()
        assert p.door_per_section == [False, False, False]
        product = build_wardrobe(p)
        assert not any("Задник" in pl.name for pl in product.panels)
        assert not any(pl.name == "Дверь" for pl in product.panels)

    def test_several_rods_in_one_section(self):
        """Несколько штанг в одной секции на разной высоте."""
        from core.geometry.wardrobe3d import build_geometry
        p = self.base(rods=[{"section": 0, "y": 1000},
                            {"section": 0, "y": 2000}])
        rods = [b for b in build_geometry(p) if b.type == "rod"]
        assert len(rods) == 2
        assert {round(b.y) for b in rods} == {1000, 2000}
        product = build_wardrobe(p)
        assert sum(1 for f in product.fittings if "Штанга" in f.name) == 2

    def test_depth_per_section_in_cutting(self):
        """Разная глубина секций попадает в РАЗМЕР полки."""
        p = self.base(depth_per_section=[600, 400, 600])
        product = build_wardrobe(p)
        shallow = next(pl for pl in product.panels
                       if pl.name == "Полка секции 2")
        deep = next(pl for pl in product.panels if pl.name == "Полка секции 1")
        assert shallow.width == 400 - 20
        assert deep.width == 600 - 20

    def test_depth_over_gabarit_rejected(self):
        """Секция глубже габарита — ошибка, а не молчаливая подгонка."""
        with pytest.raises(ValueError):
            self.base(depth_per_section=[700, 400, 600])

    def test_open_drawer_has_no_facade(self):
        """Открытый ящик: фасада нет ни в 3D, ни в раскрое."""
        p = self.base(drawers_per_section=[0, 0, 2],
                      open_drawers_per_section=[False, False, True])
        product = build_wardrobe(p)
        assert not any("Фасад ящика" in pl.name for pl in product.panels)
        assert any("Бок ящика" in pl.name for pl in product.panels)

    def test_led_per_shelf(self):
        """Подсветка каждой полки: погонаж считается по числу полок."""
        p = self.base(led_shelves_per_section=[False, True, False])
        product = build_wardrobe(p)
        led = next(f for f in product.fittings if "LED" in f.name)
        assert "секция 2" in led.name
        assert led.quantity >= 1

    def test_low_rod_warning(self):
        """Под штангой меньше 900мм — предупреждаем по стандарту."""
        from core.models.wardrobe import collect_warnings
        p = self.base(rods=[{"section": 0, "y": 700}])
        assert any("900" in w for w in collect_warnings(p))


class TestClassicFacades:
    """Классика: рамочный фасад, витраж с раскладкой, погонаж."""

    def framed(self, **kw) -> WardrobeParams:
        d = dict(
            width=1600, height=2200, depth=600, sections=2,
            shelves_per_section=[3, 3], base_height=80,
            facade_kind="frame", facade_material="mdf_ivory",
        )
        d.update(kw)
        return WardrobeParams(**d)

    def test_frame_facade_is_five_parts(self):
        """Рамочный фасад = 2 вертикали + 2 горизонтали + филёнка."""
        from core.models.wardrobe import FRAME_GROOVE, FRAME_W
        product = build_wardrobe(self.framed())
        assert not any(p.name == "Дверь" for p in product.panels)
        v = next(p for p in product.panels
                 if p.name == "Брусок рамы фасада вертикальный")
        h = next(p for p in product.panels
                 if p.name == "Брусок рамы фасада горизонтальный")
        f = next(p for p in product.panels if p.name == "Филёнка фасада")
        assert v.width == FRAME_W and h.width == FRAME_W
        # Горизонталь встаёт МЕЖДУ вертикалями (ширина минус две стойки)
        assert h.length == f.width - 2 * FRAME_GROOVE
        # Филёнка заходит в паз рамы с каждой стороны
        assert f.length == v.length - 2 * FRAME_W + 2 * FRAME_GROOVE
        # На каждый фасад по 2 бруска каждого вида
        assert v.quantity == h.quantity == 2 * f.quantity

    def test_frame_needs_mdf(self):
        """Рамочный фасад из ЛДСП не делают — явная ошибка."""
        with pytest.raises(ValueError):
            self.framed(facade_material="ldsp_white")

    def test_frame_glass_has_no_panel_insert(self):
        """Рамка + стекло: филёнки в раскрое нет, стекло в смете."""
        product = build_wardrobe(self.framed(facade_kind="frame_glass"))
        assert not any(p.name == "Филёнка фасада" for p in product.panels)
        assert any("Стекло" in f.name for f in product.fittings)

    def test_glass_grid_is_linear_meters(self):
        """Раскладка витража идёт ПОГОНАЖОМ, а не листовым раскроем."""
        product = build_wardrobe(self.framed(
            facade_kind="frame_glass", glass_grid={"cols": 3, "rows": 2}))
        grid = next(f for f in product.fittings if "Раскладка" in f.name)
        assert grid.unit == "пог.м" and grid.quantity > 0
        assert not any("Раскладка" in p.name for p in product.panels)

    def test_arch_adds_length(self):
        """Арочная раскладка длиннее прямой на дугу."""
        plain = build_wardrobe(self.framed(
            facade_kind="frame_glass", glass_grid={"cols": 2, "rows": 2}))
        arch = build_wardrobe(self.framed(
            facade_kind="frame_glass",
            glass_grid={"cols": 2, "rows": 2, "arch": True}))
        a = next(f for f in plain.fittings if "Раскладка" in f.name).quantity
        b = next(f for f in arch.fittings if "Раскладка" in f.name).quantity
        assert b > a

    def test_cornice_and_pilasters_are_linear(self):
        """Карниз и пилястры — погонаж, в листовой раскрой не попадают."""
        product = build_wardrobe(self.framed(cornice="carved", pilasters=True))
        corn = next(f for f in product.fittings if "Карниз" in f.name)
        pil = next(f for f in product.fittings if "Пилястра" in f.name)
        assert corn.unit == "пог.м" and pil.unit == "пог.м"
        assert not any("Карниз" in p.name or "Пилястра" in p.name
                       for p in product.panels)

    def test_patina_priced_by_area(self):
        product = build_wardrobe(self.framed(facade_finish="patina"))
        pat = next(f for f in product.fittings if "Патина" in f.name)
        assert pat.unit == "м2" and pat.quantity >= 1

    def test_narrow_facade_stays_solid(self):
        """Узкая створка: рамка не влезает — фасад цельный + предупреждение."""
        from core.models.wardrobe import collect_warnings
        # Две секции по ~256мм: на рамку 80+80 просвета не остаётся
        p = self.framed(width=560, sections=2, shelves_per_section=[2, 2])
        product = build_wardrobe(p)
        assert any(pl.name == "Дверь" for pl in product.panels)
        assert any("Рамочный фасад" in w for w in collect_warnings(p))

    def test_cornice_in_geometry(self):
        from core.geometry.wardrobe3d import build_geometry
        boxes = build_geometry(self.framed(cornice="simple", pilasters=True))
        trims = [b.name for b in boxes if b.type == "trim"]
        assert "Карниз" in trims
        assert any("Пилястра" in n for n in trims)


class TestStyleDetails:
    """Блок 3: радиусные полки, рейки, механизм по секциям, столешница."""

    def kitchen(self, **kw) -> WardrobeParams:
        d = dict(
            product_type="kitchen_base", width=1800, height=812, depth=560,
            sections=3, shelves_per_section=[1, 1, 1], base_height=100,
        )
        d.update(kw)
        return WardrobeParams(**d)

    def test_corner_shelf_is_square_blank_with_radius(self):
        """Радиусная полка: заготовка R×R, радиус указан в названии."""
        p = self.kitchen(corner_shelf_sections=[2])
        product = build_wardrobe(p)
        rad = next(pl for pl in product.panels
                   if pl.name.startswith("Полка радиусная"))
        assert rad.length == rad.width          # квадратная заготовка
        assert f"R{rad.length}" in rad.name     # радиус виден мастеру
        # Скруглённый торец на виду — кромка 2мм
        assert rad.edges.length_1 is EdgeType.THICK
        # Дверцу на скруглённый торец не вешают
        assert p.door_per_section[2] is False

    def test_corner_shelf_geometry_marked(self):
        from core.geometry.wardrobe3d import build_geometry
        boxes = build_geometry(self.kitchen(corner_shelf_sections=[2]))
        rad = [b for b in boxes if (b.kind or "").startswith("radius:")]
        assert rad and rad[0].sx == rad[0].sz   # четверть круга R×R

    def test_open_kind_per_section(self):
        """В одном ряду: подъёмный над вытяжкой, рядом распашные."""
        p = self.kitchen(product_type="kitchen_wall", height=700,
                         base_height=0, depth=320,
                         open_kind_per_section=["swing", "lift", "swing"])
        product = build_wardrobe(p)
        lifts = next(f for f in product.fittings if "Подъёмный" in f.name)
        hinges = next(f for f in product.fittings if "Петля" in f.name)
        # Средняя секция с полкой = 2 проёма = 2 подъёмника
        assert lifts.quantity == 2
        assert hinges.quantity > 0      # остальные на петлях

    def test_slatted_facade_is_milling_not_panels(self):
        """Реечный фасад: погонаж фрезеровки, раскрой не меняется."""
        plain = build_wardrobe(self.kitchen())
        slat = build_wardrobe(self.kitchen(facade_finish="slatted"))
        assert len(plain.panels) == len(slat.panels)
        mill = next(f for f in slat.fittings if "Фрезеровка" in f.name)
        assert mill.unit == "пог.м" and mill.quantity > 0

    def test_alu_profile_by_perimeter(self):
        p = self.kitchen(product_type="kitchen_wall", height=700,
                         base_height=0, depth=320,
                         facade_kind="glass", frame_color="black")
        product = build_wardrobe(p)
        alu = next(f for f in product.fittings if "профиль" in f.name)
        assert alu.unit == "пог.м" and alu.quantity > 0

    def test_countertop_own_material(self):
        """Столешница из своего материала, корпус остаётся своим."""
        p = self.kitchen(body_material="ldsp_white",
                         countertop_material="ldsp_wenge")
        product = build_wardrobe(p)
        top = next(pl for pl in product.panels if pl.name == "Столешница")
        body = next(pl for pl in product.panels if pl.name == "Бок")
        assert "Венге" in top.material.name
        assert top.material.id != body.material.id

    def test_empty_niche_in_wall_row(self):
        """Открытая ниша в навесном ряду: без фасада, полки на месте."""
        p = self.kitchen(product_type="kitchen_wall", height=700,
                         base_height=0, depth=320,
                         door_per_section=[True, False, True])
        product = build_wardrobe(p)
        doors = [pl for pl in product.panels if pl.name == "Дверь"]
        assert sum(d.quantity for d in doors) == 2   # средняя открыта
        assert any(pl.name == "Полка секции 2" for pl in product.panels)


class TestDimensions:
    """Размерные цепочки: одни и те же цифры в 3D и в PDF."""

    def chains(self, p):
        from core.geometry.dimensions import build_dimensions
        from core.geometry.wardrobe3d import build_geometry
        return build_dimensions(build_geometry(p))

    def shelf_unit(self, **kw) -> WardrobeParams:
        d = dict(product_type="shelving", width=1075, height=1428, depth=300,
                 sections=3, shelves_per_section=[3, 3, 3], base_height=0,
                 door_per_section=[False, False, False])
        d.update(kw)
        return WardrobeParams(**d)

    def test_equal_tiers(self):
        """ПРОСВЕТЫ между полками равны — 337, а не 341/333/333/341."""
        chains = self.chains(self.shelf_unit())
        tiers = next(c for c in chains if c.axis == "y" and c.section == 0)
        sizes = [s.size for s in tiers.segments]
        assert len(sizes) == 4
        assert max(sizes) - min(sizes) <= 1     # одинаковые ярусы
        assert sum(sizes) + 3 * T == 1428 - 2 * T   # сходится с габаритом

    def test_section_widths_chain(self):
        chains = self.chains(self.shelf_unit())
        widths = next(c for c in chains if c.axis == "x" and c.level == 0)
        assert [s.size for s in widths.segments] == [337, 337, 337]
        total = next(c for c in chains if c.axis == "x" and c.level == 1)
        assert total.segments[0].size == 1075

    def test_depth_shows_back_thickness(self):
        """Глубина пишется составом «4+300»: задник отдельно от корпуса."""
        chains = self.chains(self.shelf_unit())
        depth = next(c for c in chains if c.axis == "z")
        assert depth.segments[0].label == "4+300"

    def test_drawers_measured_one_by_one(self):
        """Зона ящиков разбита по ящикам, а не одним куском."""
        p = make(width=2000, height=2400, sections=3,
                 shelves_per_section=[1, 5, 5],
                 drawers_per_section=[0, 0, 3], base_height=80)
        tiers = next(c for c in self.chains(p)
                     if c.axis == "y" and c.section == 2)
        sizes = [s.size for s in tiers.segments]
        assert sizes[:3] == [200, 200, 200]   # три фасада ящиков

    def test_chain_sums_match_gabarit(self):
        """Сумма цепочки ярусов + полки = внутренняя высота. Без этого
        мастер получит на чертеже размеры, которые не сходятся."""
        p = self.shelf_unit(height=2000, shelves_per_section=[4, 4, 4])
        tiers = next(c for c in self.chains(p)
                     if c.axis == "y" and c.section == 1)
        assert sum(s.size for s in tiers.segments) + 4 * T == 2000 - 2 * T

    def test_table_has_only_gabarits(self):
        """У изделий без секций цепочек по секциям нет — и не падаем."""
        from core.geometry.dimensions import build_dimensions
        from core.models.table import TableParams, build_table_geometry
        chains = build_dimensions(build_table_geometry(
            TableParams(product_type="table_dining",
                        width=1600, depth=900, height=750)))
        assert chains and all(c.section is None for c in chains)


class TestIndustryStandards:
    """Стандарты мебелестроения: фурнитура и безопасность."""

    def test_slide_standard_lengths(self):
        """Направляющие только стандартного ряда 250-550/50."""
        from core.models.wardrobe import slide_length
        assert slide_length(560) == 500   # 560-60=500 — ровно
        assert slide_length(450) == 350   # 450-60=390 -> вниз до 350
        assert slide_length(300) == 250
        # Короб ящика равен направляющей
        p = make(width=1200, height=800, depth=560, sections=2,
                 shelves_per_section=[1, 0], drawers_per_section=[0, 3])
        side = next(pl for pl in build_wardrobe(p).panels
                    if pl.name.startswith("Бок ящика"))
        assert side.length == 500
        slide = next(f for f in build_wardrobe(p).fittings
                     if "Направляющие" in f.name)
        assert "500мм" in slide.name

    def test_drawer_handles_in_estimate(self):
        """Ручки ящиков попадают в смету (раньше — только дверные)."""
        p = make(width=1200, sections=2, shelves_per_section=[1, 0],
                 drawers_per_section=[0, 3])
        handles = [f for f in build_wardrobe(p).fittings if "Ручка" in f.name]
        assert sum(h.quantity for h in handles if "ящика" in h.name) == 3

    def test_shelves_on_holders_not_confirmats(self):
        """Полки на полкодержателях: 4 шт на полку."""
        p = make(shelves_per_section=[3, 3])
        holders = next(f for f in build_wardrobe(p).fittings
                       if "Полкодержатель" in f.name)
        assert holders.quantity == 6 * 4

    def test_feet_scale_with_width(self):
        """Ножки по паре на каждые 600мм — не «4 всегда»."""
        wide = build_wardrobe(make(width=3000, sections=4,
                                   shelves_per_section=[1, 1, 1, 1]))
        feet = next(f for f in wide.fittings if "Подпятник" in f.name)
        assert feet.quantity == 10   # ceil(3000/600)*2

    def test_tall_furniture_wall_anchor(self):
        """EN 14749: высокая мебель крепится к стене."""
        tall = build_wardrobe(make(height=2400))
        low = build_wardrobe(make(height=1200, shelves_per_section=[2, 2]))
        assert any("анти-опрокидывание" in f.name for f in tall.fittings)
        assert not any("анти-опрокидывание" in f.name for f in low.fittings)

    def test_wardrobe_system_always_anchored(self):
        """Гардеробная без задника держится ТОЛЬКО на стене."""
        p = WardrobeParams(
            product_type="wardrobe_system", width=2400, height=1600,
            depth=500, sections=3, shelves_per_section=[2, 2, 2],
            base_height=80)
        assert any("анти-опрокидывание" in f.name
                   for f in build_wardrobe(p).fittings)

    def test_wall_mounts_per_section(self):
        """Навесы — на каждую секцию, а не одна пара на весь ряд."""
        p = make(width=2400, height=700, base_height=0, sections=3,
                 shelves_per_section=[1, 1, 1],
                 product_type="kitchen_wall", drawers_per_section=[0, 0, 0])
        mounts = next(f for f in build_wardrobe(p).fittings
                      if "Навес" in f.name)
        assert mounts.quantity == 3

    def test_wide_drawer_gets_thick_bottom(self):
        """Ящик шире 800мм — дно ЛДСП 16 вкладное, не ХДФ 4."""
        wide = make(width=1000, sections=1, shelves_per_section=[0],
                    drawers_per_section=[3], door_per_section=[False])
        bottom = next(pl for pl in build_wardrobe(wide).panels
                      if pl.name.startswith("Дно ящика"))
        assert "усиленное" in bottom.name
        assert bottom.material.type is MaterialType.LDSP
        narrow = make(width=700, sections=1, shelves_per_section=[0],
                      drawers_per_section=[3], door_per_section=[False])
        bottom = next(pl for pl in build_wardrobe(narrow).panels
                      if pl.name.startswith("Дно ящика"))
        assert bottom.material.type is MaterialType.HDF

    def test_lift_facade_full_width(self):
        """Подъёмный фасад не делится на створки по горизонтали.

        Раньше широкая lift-секция резалась на створки по 650 и в 3D
        выглядела как распашные двери, открытые в стороны.
        """
        from core.models.wardrobe import door_layout, _section_widths
        p = make(width=2400, height=700, base_height=0, sections=2,
                 shelves_per_section=[0, 0], drawers_per_section=[0, 0],
                 product_type="kitchen_wall", open_kind="lift")
        slots = door_layout(p, _section_widths(p))
        assert len(slots) == 2                      # по одной на секцию
        assert all(s.width > 1000 for s in slots)   # во всю ширину секции
        lifts = next(f for f in build_wardrobe(p).fittings
                     if "Подъёмный" in f.name)
        assert lifts.quantity == 2

    def test_lift_facade_per_opening(self):
        """КАЖДОМУ ПРОЁМУ — свой подъёмный фасад (референс Blum).

        Секция с полкой = два проёма = два независимых фасада,
        граница между ними — середина полки, зазор 4мм.
        """
        from core.models.wardrobe import door_layout, _section_widths
        p = make(width=1600, height=700, base_height=0, sections=2,
                 shelves_per_section=[1, 1], drawers_per_section=[0, 0],
                 product_type="kitchen_wall", open_kind="lift")
        slots = door_layout(p, _section_widths(p))
        assert len(slots) == 4          # 2 секции × 2 проёма
        sec0 = sorted((s for s in slots if s.section == 0),
                      key=lambda s: s.y)
        # Зазор между ярусами 4мм (2+2), высоты равные
        assert sec0[1].y - (sec0[0].y + sec0[0].height) == 4
        assert abs(sec0[0].height - sec0[1].height) <= 1
        # Механизм — на каждый фасад
        lifts = next(f for f in build_wardrobe(p).fittings
                     if "Подъёмный" in f.name)
        assert lifts.quantity == 4

    def test_lift_tiny_openings_merge(self):
        """Проёмы мельче минимальной дверцы — фасад один на секцию."""
        from core.models.wardrobe import door_layout, _section_widths
        p = make(width=800, height=700, base_height=0, sections=1,
                 shelves_per_section=[2], drawers_per_section=[0],
                 product_type="kitchen_wall", open_kind="lift")
        slots = door_layout(p, _section_widths(p))
        assert len(slots) == 1          # проёмы по ~215мм — не дробим

    def test_lift_too_wide_warning(self):
        """Aventos держит до 1800мм — шире предупреждаем."""
        from core.models.wardrobe import collect_warnings
        p = make(width=2000, height=700, base_height=0, sections=1,
                 shelves_per_section=[2], drawers_per_section=[0],
                 product_type="kitchen_wall", open_kind="lift")
        assert any("Подъёмный фасад" in w for w in collect_warnings(p))

    def test_swing_still_splits(self):
        """Распашные по-прежнему делятся на створки ≤650."""
        from core.models.wardrobe import door_layout, _section_widths
        p = make(width=2400, height=700, base_height=0, sections=2,
                 shelves_per_section=[1, 1], drawers_per_section=[0, 0],
                 product_type="kitchen_wall", open_kind="swing")
        slots = door_layout(p, _section_widths(p))
        assert len(slots) == 4                     # двустворки
        assert all(s.width <= 650 for s in slots)


class TestOpeningZones:
    """Правило зон: вверх — верхняя зона, вниз — нижняя, купе — купе."""

    def test_lift_forbidden_low_zone(self):
        """Подъёмный на напольной тумбе (зона внизу) — ошибка."""
        with pytest.raises(ValueError):
            make(product_type="dresser", width=1200, height=800,
                 base_height=60, sections=2, shelves_per_section=[1, 1],
                 drawers_per_section=[0, 0], open_kind="lift")

    def test_lift_ok_on_wall_cabinet(self):
        p = make(product_type="kitchen_wall", width=800, height=700,
                 base_height=0, sections=1, shelves_per_section=[0],
                 drawers_per_section=[0], open_kind="lift")
        assert p.open_kind == "lift"

    def test_lift_ok_above_middle(self):
        """Высокий шкаф: зона над ящиками выше середины — вверх можно."""
        p = make(width=800, height=2400, sections=1,
                 shelves_per_section=[0], drawers_per_section=[4],
                 drawer_zone_per_section=[1400],
                 door_per_section=[True],
                 open_kind_per_section=["lift"])
        assert p.door_per_section == [True]

    def test_drop_forbidden_on_wall(self):
        """Откидной вниз на навесном — фасад повиснет на уровне лица."""
        with pytest.raises(ValueError):
            make(product_type="kitchen_wall", width=800, height=700,
                 base_height=0, sections=1, shelves_per_section=[0],
                 drawers_per_section=[0], open_kind="drop")

    def test_drop_ok_on_low_dresser(self):
        """Тумба 800мм целиком в нижней зоне — откидной вниз годится."""
        p = make(product_type="dresser", width=1200, height=800,
                 base_height=60, sections=2, shelves_per_section=[1, 1],
                 drawers_per_section=[0, 0], open_kind="drop")
        product = build_wardrobe(p)
        assert any("Откидной" in f.name for f in product.fittings)
        # Один цельный фасад на секцию, без ручек-створок
        from core.models.wardrobe import door_layout, _section_widths
        assert len(door_layout(p, _section_widths(p))) == 2

    def test_drop_forbidden_high_zone(self):
        """Откидной вниз в верхней половине высокого шкафа — ошибка."""
        with pytest.raises(ValueError):
            make(width=800, height=2400, sections=1,
                 shelves_per_section=[3], drawers_per_section=[0],
                 open_kind="drop")

    def test_sliding_only_for_proper_types(self):
        """Купе на кухне не делают — рельсы забиваются."""
        with pytest.raises(ValueError):
            make(product_type="kitchen_base", width=1800, height=812,
                 base_height=100, open_kind="sliding")

    def test_sliding_leaves_overlap(self):
        """Купе: полотна на весь корпус, перекрытие 30мм, две плоскости."""
        from core.models.wardrobe import (
            SLIDING_OVERLAP, door_layout, _section_widths)
        p = make(width=1600, height=2200, open_kind="sliding")
        slots = door_layout(p, _section_widths(p))
        assert len(slots) == 2
        assert {s.hinge for s in slots} == {"front", "back"}
        # Полотна перекрываются, сумма покрывает проём
        s0, s1 = sorted(slots, key=lambda s: s.x)
        assert s0.x + s0.width - s1.x == SLIDING_OVERLAP
        # Фурнитура: рельсы и ролики, без петель и ручек
        f = build_wardrobe(p).fittings
        assert any("купе" in x.name for x in f)
        assert not any("Петля" in x.name for x in f)
        assert not any(x.name == "Ручка" for x in f)

    def test_sliding_wide_gets_three_leaves(self):
        from core.models.wardrobe import door_layout, _section_widths
        p = make(width=2700, height=2200, sections=3,
                 shelves_per_section=[3, 3, 3], open_kind="sliding")
        slots = door_layout(p, _section_widths(p))
        assert len(slots) == 3
        assert all(s.width <= 1100 for s in slots)

    def test_sliding_per_section_forbidden(self):
        with pytest.raises(ValueError):
            make(open_kind_per_section=["sliding", "swing"])


class TestLightMounting:
    """ПРАВИЛО: подсветка крепится только к горизонтальной доске."""

    def lights(self, p):
        from core.geometry.wardrobe3d import build_geometry
        return [b for b in build_geometry(p) if b.type == "light"]

    def led_accessory(self, p):
        """Светильник из каталога наполнения (рисуется как accessory)."""
        from core.geometry.wardrobe3d import build_geometry
        return next(b for b in build_geometry(p) if b.kind == "led_shelf")

    def boards(self, p, section):
        from core.geometry.wardrobe3d import build_geometry
        return sorted(b.y for b in build_geometry(p)
                      if b.type == "panel" and b.sy <= 32
                      and b.section == section)

    def test_light_never_on_rod(self):
        """Над штангой лента не висит — её не к чему крепить."""
        p = WardrobeParams(
            product_type="wardrobe_system", width=2400, height=2400,
            depth=600, sections=3, shelves_per_section=[0, 5, 2],
            base_height=80, led_shelves_per_section=[True, True, True],
            rods=[{"section": 0, "y": 1000}, {"section": 0, "y": 1950}])
        # Штанги в секции 0 — там полок нет, значит и лент быть
        # может только одна: под крышей
        sec0 = [b for b in self.lights(p) if b.section == 0]
        assert len(sec0) == 1
        for ry in (1000, 1950):
            assert abs(sec0[0].y - ry) > 300, (
                f"{sec0[0].name} висит на уровне штанги {ry}")

    def test_light_sits_under_board(self):
        """Каждая лента — ровно под доской (полкой или крышей)."""
        from core.geometry.wardrobe3d import LED_DROP, build_geometry
        p = make(shelves_per_section=[3, 3],
                 led_shelves_per_section=[True, True])
        boxes = build_geometry(p)
        board_ys = {round(b.y) for b in boxes
                    if b.type == "panel" and b.sy <= 32}
        for light in [b for b in boxes if b.type == "light"]:
            assert round(light.y + LED_DROP) in board_ys, (
                f"{light.name} не под доской")

    def test_no_shelves_light_under_top(self):
        """Полок нет — единственная лента под крышей."""
        p = make(sections=1, shelves_per_section=[0],
                 led_shelves_per_section=[True])
        lights = self.lights(p)
        assert len(lights) == 1
        assert lights[0].y > p.height - 200      # у самой крыши

    def test_no_board_no_light(self):
        """Сквозная ниша: ни полки, ни крыши — подсветки нет вообще."""
        p = make(product_type="kitchen_base", width=1800, height=812,
                 base_height=100, sections=3,
                 shelves_per_section=[1, 0, 1], niche_sections=[1],
                 led_shelves_per_section=[True, True, True])
        assert not any(b.section == 1 for b in self.lights(p))

    def test_manual_height_snaps_to_board(self):
        """Ручная высота ВЫБИРАЕТ доску, а не вешает ленту в воздух."""
        from core.geometry.wardrobe3d import LED_DROP
        p = make(sections=1, shelves_per_section=[3],
                 accessories_per_section=[["led_shelf"]],
                 accessory_y={"0:led_shelf": 1000})
        light = self.led_accessory(p)
        boards = self.boards(p, 0) + [p.height - T]
        nearest = min(boards, key=lambda y: abs(y - 1000))
        assert abs(light.y - (nearest - LED_DROP)) < 2

    def test_estimate_matches_scene(self):
        """Лент в смете столько же, сколько в 3D."""
        p = make(sections=2, shelves_per_section=[2, 0],
                 led_shelves_per_section=[True, True])
        scene = len(self.lights(p))
        assert scene == 4        # (2 полки + крыша) + (крыша)
        led = [f for f in build_wardrobe(p).fittings if "LED" in f.name]
        assert len(led) == 2     # по строке на секцию


class TestCargoAndPatterns:
    """Карго-модуль, узоры решёток и криволинейные раскладки."""

    def kitchen(self, **kw) -> WardrobeParams:
        d = dict(product_type="kitchen_base", width=1800, height=812,
                 depth=560, sections=4, section_widths=[200, 500, 500, 520],
                 shelves_per_section=[0, 1, 0, 1],
                 drawers_per_section=[0, 0, 3, 0], base_height=100)
        d.update(kw)
        return WardrobeParams(**d)

    def test_cargo_facade_in_cutting(self):
        """Карго: в раскрое ТОЛЬКО фасад — каркас металлический."""
        p = self.kitchen(cargo_sections=[0])
        product = build_wardrobe(p)
        facade = next(pl for pl in product.panels if "карго" in pl.name)
        # Накладной фасад считается ТОЙ ЖЕ формулой, что и двери:
        # перекрывает свою стойку до стыка с соседним фасадом
        from core.models.wardrobe import facade_span, _section_widths
        assert facade.width == facade_span(p, _section_widths(p), 0)[1]
        assert facade.edges.length_1 is EdgeType.THICK
        # Полок и дверей в карго-секции нет
        assert p.shelves_per_section[0] == 0
        assert p.door_per_section[0] is False

    def test_cargo_fittings(self):
        """Механизм + корзины по ярусам + ручка."""
        product = build_wardrobe(self.kitchen(cargo_sections=[0]))
        mech = next(f for f in product.fittings if "Механизм карго" in f.name)
        baskets = next(f for f in product.fittings if "Корзина карго" in f.name)
        assert mech.quantity == 1 and "200мм" in mech.name
        assert baskets.quantity >= 2

    def test_cargo_width_limits(self):
        """Карго шире 500мм не бывает — это уже шкаф с полками."""
        with pytest.raises(ValueError):
            self.kitchen(section_widths=[700, 400, 400, 220],
                         cargo_sections=[0])

    def test_cargo_not_on_wall(self):
        """Тяжёлый выкатной модуль над головой не вешают."""
        with pytest.raises(ValueError):
            WardrobeParams(
                product_type="kitchen_wall", width=800, height=700,
                depth=320, sections=2, section_widths=[200, 552],
                shelves_per_section=[0, 1], base_height=0,
                cargo_sections=[0])

    def test_cargo_baskets_ride_with_module(self):
        """Корзины едут ВМЕСТЕ с карго (in_drawer=0), а не висят."""
        from core.geometry.wardrobe3d import build_geometry
        boxes = build_geometry(self.kitchen(cargo_sections=[0]))
        cargo = next(b for b in boxes if b.kind == "cargo")
        baskets = [b for b in boxes if b.kind == "cargo_basket"]
        assert cargo.type == "drawer"
        assert baskets and all(b.in_drawer == 0 for b in baskets)
        assert all(b.section == 0 for b in baskets)

    def test_glass_style_arch_compat(self):
        """Старый флаг arch=true = стиль «арка» (совместимость)."""
        p = self.kitchen(facade_kind="glass",
                         glass_grid={"cols": 2, "rows": 1, "arch": True})
        assert p.glass_grid.style == "arch"

    def test_curved_tracery_costs_more(self):
        """Криволинейная раскладка длиннее прямой — погонаж больше."""
        straight = build_wardrobe(self.kitchen(
            facade_kind="glass", glass_grid={"cols": 2, "rows": 2}))
        curved = build_wardrobe(self.kitchen(
            facade_kind="glass",
            glass_grid={"cols": 2, "rows": 2, "style": "cross_arcs"}))
        a = next(f for f in straight.fittings if "Раскладка" in f.name)
        b = next(f for f in curved.fittings if "Раскладка" in f.name)
        assert b.quantity > a.quantity

    def test_lattice_pattern_kept(self):
        p = self.kitchen(facade_kind="lattice", facade_material="mdf_white",
                         lattice_pattern="rattan")
        assert p.lattice_pattern == "rattan"
        product = build_wardrobe(p)
        assert any("Решётка" in f.name for f in product.fittings)


class TestClassicDecorAndForms:
    """Блоки B и C: резной декор, портал, гнутые фасады, стекло."""

    def wall(self, **kw) -> WardrobeParams:
        d = dict(product_type="kitchen_wall", width=1800, height=700,
                 depth=320, sections=3, shelves_per_section=[1, 0, 1],
                 base_height=0)
        d.update(kw)
        return WardrobeParams(**d)

    def test_dentil_cornice_extra_belt(self):
        """Зубчатый пояс идёт ДОПОЛНИТЕЛЬНО к карнизу."""
        product = build_wardrobe(self.wall(cornice="dentil"))
        assert any("Карниз" in f.name for f in product.fittings)
        dent = next(f for f in product.fittings if "Зубчатый" in f.name)
        assert dent.unit == "пог.м" and dent.quantity > 0
        from core.geometry.wardrobe3d import build_geometry
        boxes = build_geometry(self.wall(cornice="dentil"))
        assert any(b.kind == "dentil" for b in boxes)

    def test_pilaster_styles(self):
        """Каннелюры — погонаж, капитель — штучно на каждую пилястру."""
        fluted = build_wardrobe(self.wall(pilasters=True,
                                          pilaster_style="fluted"))
        carved = build_wardrobe(self.wall(pilasters=True,
                                          pilaster_style="carved"))
        f = next(x for x in fluted.fittings if "Каннелюры" in x.name)
        c = next(x for x in carved.fittings if "Капитель" in x.name)
        assert f.unit == "пог.м"
        assert c.quantity == 2        # секций 3 -> пилястр 2

    def test_portal_needs_hood(self):
        """Портал строится вокруг вытяжки — без неё ошибка."""
        with pytest.raises(ValueError):
            self.wall(hood_portal=True)
        p = self.wall(hood_sections=[1], hood_portal=True)
        product = build_wardrobe(p)
        assert any("Портал" in f.name for f in product.fittings)

    def test_facade_decor_billing(self):
        """Розетка/картуш — штучно, резьба по канту — погонажом."""
        ros = build_wardrobe(self.wall(facade_decor="rosette"))
        car = build_wardrobe(self.wall(facade_decor="carving"))
        r = next(f for f in ros.fittings if "розетка" in f.name.lower())
        c = next(f for f in car.fittings if "Резьба" in f.name)
        assert r.unit == "шт" and c.unit == "пог.м"

    def test_curved_facade_separate_line(self):
        """Гнутый фасад — отдельная строка раскроя + прессование."""
        p = self.wall(curved_facade_sections=[0])
        product = build_wardrobe(p)
        assert any(pl.name == "Дверь гнутая (радиусная)"
                   for pl in product.panels)
        assert any(pl.name == "Дверь" for pl in product.panels)
        assert any("Гнутый" in f.name for f in product.fittings)

    def test_curved_not_for_frame(self):
        """Рамочный фасад не гнут — рамка не встаёт на радиус."""
        with pytest.raises(ValueError):
            self.wall(facade_kind="frame", facade_material="mdf_white",
                      curved_facade_sections=[0])

    def test_glass_tint_billed(self):
        p = self.wall(facade_kind="glass", glass_tint="bronze")
        product = build_wardrobe(p)
        tint = next(f for f in product.fittings if "Тонировка" in f.name)
        assert tint.unit == "м2" and tint.quantity >= 1

    def test_sliding_dividers_only_for_sliding(self):
        with pytest.raises(ValueError):
            make(sliding_dividers=2)
        p = make(open_kind="sliding", sliding_dividers=2)
        product = build_wardrobe(p)
        div = next(f for f in product.fittings if "разделитель" in f.name)
        assert div.unit == "пог.м"


class TestProductionSettings:
    """Производственные параметры цеха правятся из дашборда."""

    def teardown_method(self):
        from core.models.settings import reset_settings
        reset_settings()

    def test_door_gap_changes_cutting(self):
        """Зазор фасада влияет на РАЗМЕР двери в деталировке."""
        from core.models.settings import ProductionSettings, save_settings
        before = next(pl for pl in build_wardrobe(make()).panels
                      if pl.name == "Дверь")
        save_settings(ProductionSettings(DOOR_GAP=4))
        after = next(pl for pl in build_wardrobe(make()).panels
                     if pl.name == "Дверь")
        assert after.width < before.width
        assert after.length < before.length

    def test_setting_reaches_geometry(self):
        """Настройка долетает и до 3D, а не только до раскроя."""
        from core.geometry.wardrobe3d import build_geometry
        from core.models.settings import ProductionSettings, save_settings
        p = make(product_type="kitchen_wall", height=700, base_height=0,
                 depth=320, shelves_per_section=[1, 1],
                 drawers_per_section=[0, 0])
        low = min(b.y for b in build_geometry(p))
        save_settings(ProductionSettings(KITCHEN_WALL_Y=1600))
        high = min(b.y for b in build_geometry(p))
        assert high - low == 150

    def test_limits_guard_nonsense(self):
        """Диапазоны не дают ввести чушь вроде зазора 50мм."""
        from core.models.settings import ProductionSettings
        with pytest.raises(ValueError):
            ProductionSettings(DOOR_GAP=50)
        with pytest.raises(ValueError):
            ProductionSettings(STD_MAX_SHELF_SPAN=100)

    def test_reset_returns_factory(self):
        from core.models.settings import (
            SETTINGS, ProductionSettings, reset_settings, save_settings)
        save_settings(ProductionSettings(DOOR_GAP=5))
        reset_settings()
        import core.models.wardrobe as w
        assert w.DOOR_GAP == 2

    def test_specs_cover_all_values(self):
        """У каждой настройки есть описание для дашборда."""
        from core.models.settings import SPECS, ProductionSettings
        keys = set(ProductionSettings().model_dump())
        assert {s.key for s in SPECS} == keys
        assert all(s.hint and s.group for s in SPECS)

    def test_stone_countertop(self):
        """Камень доступен для столешницы и идёт своим листом."""
        p = make(product_type="kitchen_base", height=812, base_height=100,
                 shelves_per_section=[1, 0], drawers_per_section=[0, 3],
                 countertop_material="stone_carrara")
        top = next(pl for pl in build_wardrobe(p).panels
                   if pl.name == "Столешница")
        assert "Мрамор" in top.material.name
        assert top.material.sheet_length == 3050


class TestMarketplacePricing:
    """Маркетплейс: у каждого мастера свои цены, клиент видит итог."""

    def teardown_method(self):
        from core.models.pricing import reset_profiles
        reset_profiles()

    def product(self):
        return build_wardrobe(make(width=2000, height=2400, sections=3,
                                   shelves_per_section=[1, 5, 5],
                                   drawers_per_section=[0, 0, 3]))

    def test_all_works_counted(self):
        """Распил, кромка, присадка, сборка, доставка — всё в смете."""
        from core.models.pricing import work_lines
        lines = work_lines(self.product(), 2_000_000, 600_000)
        names = " ".join(w.name.lower() for w in lines)
        for must in ("распил", "кромление 0.4", "кромление 2",
                     "присадка", "сборка", "доставка"):
            assert must in names, f"нет работы: {must}"
        assert all(w.cost > 0 for w in lines)

    def test_edges_split_by_thickness(self):
        """Кромка 0.4 и 2мм считаются РАЗДЕЛЬНО: разная цена и лента."""
        from core.models.pricing import work_lines
        lines = {w.name: w for w in work_lines(self.product(), 0, 0)}
        assert lines["Кромление 2мм"].unit_price >             lines["Кромление 0.4мм"].unit_price

    def test_zero_rate_removes_line(self):
        """Ноль в расценке = мастер эту работу отдельно не продаёт."""
        from core.models.pricing import WorkRates, work_lines
        r = WorkRates(cut_per_m=0, delivery=0)
        names = [w.name for w in work_lines(self.product(), 0, 0, r)]
        assert not any("Распил" in n for n in names)
        assert not any("Доставка" in n for n in names)

    def test_each_master_has_own_price(self):
        """Один проект — разная цена у разных мастеров."""
        from core.models.pricing import (
            PriceProfile, WorkRates, full_estimate, save_profile)
        prod = self.product()
        cheap = save_profile(PriceProfile(
            id="m1", master_name="Дешёвый",
            rates=WorkRates(margin_pct=10, delivery=0)))
        rich = save_profile(PriceProfile(
            id="m2", master_name="Дорогой",
            rates=WorkRates(margin_pct=60, cut_per_m=15_000)))
        a = full_estimate(prod, 2_000_000, 600_000, cheap)
        b = full_estimate(prod, 2_000_000, 600_000, rich)
        assert b.total > a.total
        assert a.master_name == "Дешёвый"

    def test_material_markup(self):
        """Мастер может закупать материалы дороже или дешевле каталога."""
        from core.models.pricing import PriceProfile, WorkRates, full_estimate
        prod = self.product()
        base = full_estimate(prod, 1_000_000, 0, PriceProfile(
            id="x", master_name="x", rates=WorkRates(material_markup_pct=0)))
        up = full_estimate(prod, 1_000_000, 0, PriceProfile(
            id="y", master_name="y", rates=WorkRates(material_markup_pct=20)))
        assert up.materials == 1_200_000
        assert up.total > base.total

    def test_public_price_hides_cost(self):
        """Витрина отдаёт только цену и вилку — без себестоимости."""
        from core.models.pricing import (
            PriceProfile, WorkRates, public_price, save_profile)
        save_profile(PriceProfile(id="m1", master_name="A",
                                  rates=WorkRates(margin_pct=10)))
        save_profile(PriceProfile(id="m2", master_name="B",
                                  rates=WorkRates(margin_pct=60)))
        pp = public_price(self.product(), 2_000_000, 600_000)
        assert pp.price_from < pp.price_to
        assert pp.masters >= 2
        # В публичной модели нет ни одного поля себестоимости
        fields = set(pp.model_dump())
        assert not (fields & {"materials", "fittings", "cost", "works"})

    def test_inactive_master_not_in_range(self):
        """Мастер «не на связи» не участвует в вилке цен."""
        from core.models.pricing import (
            PriceProfile, WorkRates, active_profiles, save_profile)
        save_profile(PriceProfile(id="off", master_name="Отпуск",
                                  active=False, rates=WorkRates()))
        assert all(p.id != "off" for p in active_profiles())

    def test_default_profile_protected(self):
        """Профиль площадки удалить нельзя — по нему считается витрина."""
        from core.models.pricing import DEFAULT_PROFILE_ID, delete_profile
        assert delete_profile(DEFAULT_PROFILE_ID) is False
