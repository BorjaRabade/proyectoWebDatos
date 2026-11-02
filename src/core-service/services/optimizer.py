"""
Optimizador de presupuesto (problema de la mochila 0/1).

Dado un presupuesto y la wishlist con su mejor precio actual, elige el conjunto de juegos
que maximiza el "valor" total sin superar el presupuesto. El valor de cada juego depende de
su posición en la wishlist: el más deseado vale n, el siguiente n-1, ..., el último 1.
Programación dinámica en céntimos: O(n · presupuesto).
"""
from dataclasses import dataclass


@dataclass
class Candidate:
    game_id: str
    price: float
    priority: int


def rank_values(candidates: list[Candidate]) -> dict[str, int]:
    ordered = sorted(candidates, key=lambda c: c.priority)
    return {c.game_id: len(ordered) - index for index, c in enumerate(ordered)}


def optimize(budget: float, candidates: list[Candidate]) -> list[Candidate]:
    capacity = int(round(budget * 100))
    # El valor se calcula sobre toda la wishlist, aunque luego haya juegos que no quepan
    values = rank_values(candidates)
    items = [c for c in candidates if 0 < c.price and int(round(c.price * 100)) <= capacity]
    if capacity <= 0 or not items:
        return []

    costs = [int(round(c.price * 100)) for c in items]
    # best[w] = valor máximo con coste <= w ; keep[i][w] = si el item i se usa para alcanzarlo
    best = [0] * (capacity + 1)
    keep = [bytearray(capacity + 1) for _ in items]
    for i, item in enumerate(items):
        cost, value = costs[i], values[item.game_id]
        for w in range(capacity, cost - 1, -1):
            candidate_value = best[w - cost] + value
            if candidate_value > best[w]:
                best[w] = candidate_value
                keep[i][w] = 1

    chosen, w = [], capacity
    for i in range(len(items) - 1, -1, -1):
        if keep[i][w]:
            chosen.append(items[i])
            w -= costs[i]
    return sorted(chosen, key=lambda c: c.priority)
