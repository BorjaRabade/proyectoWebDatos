from services.optimizer import Candidate, optimize, rank_values


def ids(chosen):
    return [c.game_id for c in chosen]


def test_rank_values_most_wanted_is_worth_most():
    values = rank_values([Candidate("b", 10, 2), Candidate("a", 10, 1), Candidate("c", 10, 3)])
    assert values == {"a": 3, "b": 2, "c": 1}


def test_picks_everything_when_budget_is_enough():
    chosen = optimize(100, [Candidate("a", 30, 1), Candidate("b", 20, 2), Candidate("c", 40, 3)])
    assert ids(chosen) == ["a", "b", "c"]


def test_prefers_two_wanted_games_over_one_expensive():
    # a (valor 4) cuesta 50; b (3) + c (2) = valor 5 por 50 -> mejor b + c
    candidates = [Candidate("a", 50, 1), Candidate("b", 25, 2), Candidate("c", 25, 3), Candidate("d", 90, 4)]
    assert ids(optimize(50, candidates)) == ["b", "c"]


def test_never_exceeds_budget_and_handles_cents():
    # a + b = 39.98 (valor 5) cabe; añadir c (0.03) supondría 40.01 > 39.99
    candidates = [Candidate("a", 19.99, 1), Candidate("b", 19.99, 2), Candidate("c", 0.03, 3)]
    chosen = optimize(39.99, candidates)
    assert ids(chosen) == ["a", "b"]
    assert round(sum(c.price for c in chosen), 2) <= 39.99


def test_items_over_budget_or_without_price_are_ignored():
    assert optimize(10, [Candidate("a", 50, 1), Candidate("b", 0, 2)]) == []
    assert optimize(0, [Candidate("a", 5, 1)]) == []
