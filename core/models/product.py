"""Продукт — готовое изделие: набор панелей + фурнитура."""

from pydantic import BaseModel

from core.models.material import EdgeType
from core.models.panel import Panel


class Fitting(BaseModel):
    """Единица фурнитуры (петля, штанга, конфирмат...)."""

    name: str
    quantity: int
    unit: str = "шт"
    price_per_unit: int = 0  # сум


class Product(BaseModel):
    """Готовое изделие."""

    name: str
    width: int
    height: int
    depth: int
    panels: list[Panel]
    fittings: list[Fitting]

    def total_area_m2(self) -> float:
        """Суммарная площадь всех деталей, м²."""
        return sum(p.area_m2() for p in self.panels)

    def total_edges_m(self) -> dict[EdgeType, float]:
        """Суммарные погонные метры кромки по типам."""
        totals: dict[EdgeType, float] = {}
        for panel in self.panels:
            for edge, meters in panel.edge_length_m().items():
                totals[edge] = totals.get(edge, 0.0) + meters
        return totals
