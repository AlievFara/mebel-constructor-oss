"""Панель — базовая единица деталировки.

Любая мебель в ядре — это набор панелей.
Из панелей автоматически получаем: деталировку, раскрой, цену.
"""

from pydantic import BaseModel

from core.models.material import EDGE_THICKNESS, EdgeType, Material


class Edges(BaseModel):
    """Кромка по четырём сторонам детали.

    length_1/length_2 — длинные стороны, width_1/width_2 — короткие.
    """

    length_1: EdgeType = EdgeType.NONE
    length_2: EdgeType = EdgeType.NONE
    width_1: EdgeType = EdgeType.NONE
    width_2: EdgeType = EdgeType.NONE


class Panel(BaseModel):
    """Деталь из листового материала.

    length/width — ПРОЕКТНЫЙ размер (после кромления).
    Размер под распил считается методом saw_size().
    """

    name: str               # "Бок левый", "Полка", ...
    length: int             # мм, вдоль текстуры
    width: int              # мм, поперёк текстуры
    material: Material
    edges: Edges = Edges()
    quantity: int = 1
    grain_along_length: bool = True  # текстура вдоль длины

    def saw_size(self) -> tuple[float, float]:
        """Размер детали под распил: проектный размер минус кромка."""
        length_cut = (
            EDGE_THICKNESS[self.edges.width_1] + EDGE_THICKNESS[self.edges.width_2]
        )
        width_cut = (
            EDGE_THICKNESS[self.edges.length_1] + EDGE_THICKNESS[self.edges.length_2]
        )
        return (self.length - length_cut, self.width - width_cut)

    def area_m2(self) -> float:
        """Площадь детали в м² (для оценки материала)."""
        return self.length * self.width * self.quantity / 1_000_000

    def edge_length_m(self) -> dict[EdgeType, float]:
        """Погонные метры кромки каждого типа (для сметы)."""
        result: dict[EdgeType, float] = {}
        sides = [
            (self.edges.length_1, self.length),
            (self.edges.length_2, self.length),
            (self.edges.width_1, self.width),
            (self.edges.width_2, self.width),
        ]
        for edge, size in sides:
            if edge is EdgeType.NONE:
                continue
            result[edge] = result.get(edge, 0.0) + size * self.quantity / 1000
        return result
