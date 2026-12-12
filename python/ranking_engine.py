#!/usr/bin/env python3
"""
PlanSync — Python Data Science Group Recommendation & Fairness Engine.

Implements:
  - Haversine geospatial distance filtering & group constraint aggregation
  - Three group recommendation algorithms:
      1. Popularity-Based baseline
      2. Average-Preference (utilitarian social welfare)
      3. Fairness-Aware hybrid: (1 - beta) * (alpha * mean + (1 - alpha) * min) + beta * rating
  - Statistical evaluation metrics:
      * Top-K Mean, Top-K Minimum, Top-K Disparity (max - min)
      * Jain's Fairness Index across group members
      * Gini Inequality Coefficient of member satisfaction
      * Spearman rank correlation (rho) & Kendall's tau between ranking methods
      * Alpha-sensitivity Pareto sweep (alpha in {0.0, 0.1, ..., 1.0})

Works with zero third-party dependencies (Python 3.9+ stdlib) so it executes live
inside the web server, and is also imported directly by the standalone Python CLI
(`run_experiment.py`) and Streamlit app (`streamlit_app.py`).
"""

from __future__ import annotations

import json
import math
import sys
from typing import Any, Dict, List, Optional, Tuple

EARTH_RADIUS_KM = 6371.0
VENUE_CATEGORIES = ("restaurant", "cafe", "nightclub", "bar", "pub")


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in kilometers between two WGS84 coordinates."""
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lng / 2.0) ** 2
    )
    return 2.0 * EARTH_RADIUS_KM * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def _time_to_minutes(hhmm: str) -> int:
    parts = str(hhmm).split(":")
    if len(parts) != 2:
        return 0
    try:
        return int(parts[0]) * 60 + int(parts[1])
    except ValueError:
        return 0


def _minutes_to_time(total_minutes: int) -> str:
    wrapped = total_minutes % (24 * 60)
    return f"{wrapped // 60:02d}:{wrapped % 60:02d}"


def compute_group_constraints(members: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Compute strictest distance, strictest budget, and overlapping availability."""
    if not members:
        return {
            "strictestDistanceKm": 10.0,
            "strictestBudgetEur": 50,
            "overlapWindow": None,
        }

    strictest_dist = min(float(m.get("maxDistanceKm", 5.0)) for m in members)
    strictest_budget = min(int(round(float(m.get("maxBudgetEur", 50)))) for m in members)

    latest_start = -1
    earliest_end = 24 * 60 * 2
    for m in members:
        start = _time_to_minutes(m.get("availableFrom", "18:00"))
        end = _time_to_minutes(m.get("availableTo", "23:00"))
        if end <= start:
            end += 24 * 60
        latest_start = max(latest_start, start)
        earliest_end = min(earliest_end, end)

    overlap_window = (
        f"{_minutes_to_time(latest_start)}–{_minutes_to_time(earliest_end)}"
        if latest_start < earliest_end
        else None
    )

    return {
        "strictestDistanceKm": round(strictest_dist, 2),
        "strictestBudgetEur": strictest_budget,
        "overlapWindow": overlap_window,
    }


def filter_candidates(
    venues: List[Dict[str, Any]],
    origin: Dict[str, float],
    members: List[Dict[str, Any]],
    enforce_budget_cap: bool = False,
) -> Dict[str, Any]:
    """Filter candidate venues by strictest Haversine distance and optional budget cap."""
    constraints = compute_group_constraints(members)
    o_lat = float(origin["lat"])
    o_lng = float(origin["lng"])

    all_with_distance: List[Dict[str, Any]] = []
    candidates: List[Dict[str, Any]] = []
    excluded_dist = 0
    excluded_budget = 0

    for v in venues:
        dist = round(haversine_km(o_lat, o_lng, float(v["lat"]), float(v["lng"])), 2)
        item = dict(v)
        item["distanceKm"] = dist
        all_with_distance.append(item)

        if dist > constraints["strictestDistanceKm"]:
            excluded_dist += 1
            continue
        if enforce_budget_cap and float(v.get("estimatedBudgetEur", 0)) > constraints["strictestBudgetEur"]:
            excluded_budget += 1
            continue
        candidates.append(item)

    return {
        "constraints": constraints,
        "allWithDistance": all_with_distance,
        "candidates": candidates,
        "excludedByDistance": excluded_dist,
        "excludedByBudget": excluded_budget,
    }


def _score_venue(
    venue: Dict[str, Any],
    members: List[Dict[str, Any]],
    method: str,
    alpha: float,
    review_weight: float,
) -> Dict[str, Any]:
    category = venue.get("category", "restaurant")
    member_ratings = [
        {
            "nickname": str(m.get("nickname", "Member")),
            "rating": float(m.get("ratings", {}).get(category, 3)),
        }
        for m in members
    ]
    values = [mr["rating"] for mr in member_ratings]

    if values:
        mean_val = sum(values) / len(values)
        min_val = min(values)
        max_val = max(values)
        disparity = max_val - min_val
    else:
        mean_val = 0.0
        min_val = 0.0
        max_val = 0.0
        disparity = 0.0

    pop_score = float(venue.get("popularityScore", 0.0))
    raw_pop = float(venue.get("rawPopularityScore", pop_score))
    ext_rating = venue.get("rating")

    if method == "popularity":
        score = pop_score
    elif method == "average":
        score = mean_val
    else:
        fair_base = alpha * mean_val + (1.0 - alpha) * min_val
        if review_weight > 0.0 and ext_rating is not None:
            score = (1.0 - review_weight) * fair_base + review_weight * float(ext_rating)
        else:
            score = fair_base

    enriched = dict(venue)
    enriched.update(
        {
            "mean": round(mean_val, 4),
            "minimum": round(min_val, 4),
            "maximum": round(max_val, 4),
            "disparity": round(disparity, 4),
            "score": round(score, 4),
            "rawPopularityScore": raw_pop,
            "memberRatings": member_ratings,
        }
    )
    return enriched


def rank_candidates(
    candidates: List[Dict[str, Any]],
    members: List[Dict[str, Any]],
    method: str,
    alpha: float,
    review_weight: float = 0.0,
) -> List[Dict[str, Any]]:
    """Score and rank candidate venues deterministically for a given method."""
    scored = [_score_venue(v, members, method, alpha, review_weight) for v in candidates]

    def sort_key(item: Dict[str, Any]) -> Tuple[float, float, float, float, str]:
        if method == "popularity":
            return (
                -item["rawPopularityScore"],
                -item["popularityScore"],
                item["distanceKm"],
                -item["mean"],
                str(item.get("name", "")),
            )
        return (
            -item["score"],
            -item["popularityScore"],
            item["distanceKm"],
            -item["minimum"],
            str(item.get("name", "")),
        )

    scored.sort(key=sort_key)
    for idx, item in enumerate(scored, start=1):
        item["rank"] = idx
    return scored


def jains_fairness_index(values: List[float]) -> float:
    """
    Jain's Fairness Index: J(x) = (sum(x_i))^2 / (n * sum(x_i^2)) in (0, 1].
    1.0 means every group member receives identical average satisfaction.
    """
    n = len(values)
    if n == 0:
        return 0.0
    sq_sum = sum(v * v for v in values)
    if sq_sum <= 1e-12:
        return 0.0
    total = sum(values)
    return (total * total) / (n * sq_sum)


def gini_coefficient(values: List[float]) -> float:
    """
    Gini inequality coefficient of member satisfaction in [0, 1].
    0.0 indicates complete equality across members; higher means greater inequality.
    """
    n = len(values)
    if n <= 1:
        return 0.0
    sorted_vals = sorted(max(0.0, v) for v in values)
    total = sum(sorted_vals)
    if total <= 1e-12:
        return 0.0
    weighted = sum((2 * (i + 1) - n - 1) * val for i, val in enumerate(sorted_vals))
    return weighted / (n * total)


def _member_topk_satisfaction(
    ranked_list: List[Dict[str, Any]], members: List[Dict[str, Any]], top_k: int
) -> List[float]:
    """Average satisfaction received by each individual member across the Top-K venues."""
    subset = ranked_list[: max(1, top_k)]
    if not subset or not members:
        return []
    totals = [0.0 for _ in members]
    for venue in subset:
        m_ratings = venue.get("memberRatings", [])
        for i, mr in enumerate(m_ratings):
            if i < len(totals):
                totals[i] += float(mr["rating"])
    return [t / len(subset) for t in totals]


def _average_ranks(order_ids: List[str], universe: List[str]) -> List[float]:
    pos = {vid: idx + 1.0 for idx, vid in enumerate(order_ids)}
    return [pos[vid] for vid in universe]


def spearman_rho(ranked_a: List[Dict[str, Any]], ranked_b: List[Dict[str, Any]]) -> Optional[float]:
    """Spearman rank correlation coefficient between two rankings over the same venues."""
    ids_a = [str(v["id"]) for v in ranked_a]
    ids_b = [str(v["id"]) for v in ranked_b]
    common = [vid for vid in ids_a if vid in set(ids_b)]
    n = len(common)
    if n < 2:
        return None
    ra = _average_ranks(ids_a, common)
    rb = _average_ranks(ids_b, common)
    mean_a = sum(ra) / n
    mean_b = sum(rb) / n
    num = sum((a - mean_a) * (b - mean_b) for a, b in zip(ra, rb))
    den_a = math.sqrt(sum((a - mean_a) ** 2 for a in ra))
    den_b = math.sqrt(sum((b - mean_b) ** 2 for b in rb))
    if den_a <= 1e-12 or den_b <= 1e-12:
        return 0.0
    return round(num / (den_a * den_b), 3)


def kendall_tau(ranked_a: List[Dict[str, Any]], ranked_b: List[Dict[str, Any]]) -> Optional[float]:
    """Kendall's tau-b rank correlation between two strict rankings over the same venues."""
    ids_a = [str(v["id"]) for v in ranked_a]
    ids_b = [str(v["id"]) for v in ranked_b]
    common = [vid for vid in ids_a if vid in set(ids_b)]
    n = len(common)
    if n < 2:
        return None
    pos_a = {vid: i for i, vid in enumerate(ids_a)}
    pos_b = {vid: i for i, vid in enumerate(ids_b)}
    concordant = 0
    discordant = 0
    for i in range(n):
        for j in range(i + 1, n):
            vi, vj = common[i], common[j]
            da = pos_a[vi] - pos_a[vj]
            db = pos_b[vi] - pos_b[vj]
            if da * db > 0:
                concordant += 1
            elif da * db < 0:
                discordant += 1
    total_pairs = n * (n - 1) / 2.0
    return round((concordant - discordant) / total_pairs, 3)


def summarize_method(
    method: str,
    ranked_list: List[Dict[str, Any]],
    members: List[Dict[str, Any]],
    top_k: int,
    alpha: float,
    review_weight: float,
) -> Dict[str, Any]:
    """Compute Top-K Mean, Minimum, Disparity, Jain's Fairness Index, and Gini Inequality."""
    subset = ranked_list[: max(1, top_k)]
    count = len(subset)
    if count == 0:
        top_mean = top_min = top_disp = jain = gini = 0.0
    else:
        top_mean = sum(v["mean"] for v in subset) / count
        top_min = sum(v["minimum"] for v in subset) / count
        top_disp = sum(v["disparity"] for v in subset) / count
        member_avgs = _member_topk_satisfaction(ranked_list, members, top_k)
        jain = jains_fairness_index(member_avgs)
        gini = gini_coefficient(member_avgs)

    if method == "popularity":
        label = "Popularity-Based"
        desc = "General popularity (rating × ln(1+reviews) or OSM richness); ignores group preferences."
    elif method == "average":
        label = "Average-Preference"
        desc = "Maximizes group mean preference rating across all members (score = mean)."
    else:
        label = f"Fairness-Aware (α={alpha:.2f})" if review_weight <= 0 else f"Fairness-Aware (α={alpha:.2f}, β={review_weight:.2f})"
        desc = (
            f"Balances group mean and least-satisfied member: {alpha:.2f}·mean + {1 - alpha:.2f}·min."
            if review_weight <= 0
            else f"Blends fairness ({1 - review_weight:.2f}) with external star rating ({review_weight:.2f})."
        )

    return {
        "method": method,
        "label": label,
        "description": desc,
        "topKMean": round(top_mean, 2),
        "topKMinimum": round(top_min, 2),
        "topKDisparity": round(top_disp, 2),
        "jainsFairness": round(jain, 3),
        "giniInequality": round(gini, 3),
        "topKCount": count,
    }


def compute_alpha_sensitivity(
    candidates: List[Dict[str, Any]],
    members: List[Dict[str, Any]],
    top_k: int,
    review_weight: float,
) -> List[Dict[str, Any]]:
    """Sweep alpha in {0.0, 0.1, ..., 1.0} to trace the Pareto efficiency-fairness frontier."""
    curve: List[Dict[str, Any]] = []
    for step in range(11):
        a = round(step / 10.0, 1)
        ranked = rank_candidates(candidates, members, "fairness", a, review_weight)
        summary = summarize_method("fairness", ranked, members, top_k, a, review_weight)
        curve.append(
            {
                "alpha": a,
                "topKMean": summary["topKMean"],
                "topKMinimum": summary["topKMinimum"],
                "topKDisparity": summary["topKDisparity"],
                "jainsFairness": summary["jainsFairness"],
                "giniInequality": summary["giniInequality"],
            }
        )
    return curve


def run_analysis(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Full end-to-end Python Data Science evaluation pipeline."""
    venues = payload.get("venues", [])
    origin = payload.get("origin", {"lat": 52.1205, "lng": 11.6276})
    members = payload.get("members", [])
    alpha = max(0.0, min(1.0, float(payload.get("alpha", 0.5))))
    review_weight = max(0.0, min(0.5, float(payload.get("reviewWeight", 0.0))))
    top_k = max(1, min(10, int(payload.get("topK", 5))))
    enforce_budget_cap = bool(payload.get("enforceBudgetCap", False))

    filtered = filter_candidates(venues, origin, members, enforce_budget_cap)
    candidates = filtered["candidates"]

    ranked_by_method = {
        "popularity": rank_candidates(candidates, members, "popularity", alpha, review_weight),
        "average": rank_candidates(candidates, members, "average", alpha, review_weight),
        "fairness": rank_candidates(candidates, members, "fairness", alpha, review_weight),
    }

    comparison = [
        summarize_method(m, ranked_by_method[m], members, top_k, alpha, review_weight)
        for m in ("popularity", "average", "fairness")
    ]

    correlations = [
        {
            "pair": "Popularity vs. Average-Preference",
            "spearmanRho": spearman_rho(ranked_by_method["popularity"], ranked_by_method["average"]),
            "kendallTau": kendall_tau(ranked_by_method["popularity"], ranked_by_method["average"]),
        },
        {
            "pair": "Popularity vs. Fairness-Aware",
            "spearmanRho": spearman_rho(ranked_by_method["popularity"], ranked_by_method["fairness"]),
            "kendallTau": kendall_tau(ranked_by_method["popularity"], ranked_by_method["fairness"]),
        },
        {
            "pair": "Average-Preference vs. Fairness-Aware",
            "spearmanRho": spearman_rho(ranked_by_method["average"], ranked_by_method["fairness"]),
            "kendallTau": kendall_tau(ranked_by_method["average"], ranked_by_method["fairness"]),
        },
    ]

    alpha_curve = compute_alpha_sensitivity(candidates, members, top_k, review_weight)

    return {
        "engine": f"Python {sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
        "constraints": filtered["constraints"],
        "totalVenues": len(filtered["allWithDistance"]),
        "eligibleVenues": len(candidates),
        "excludedByDistance": filtered["excludedByDistance"],
        "excludedByBudget": filtered["excludedByBudget"],
        "comparison": comparison,
        "correlations": correlations,
        "alphaSensitivity": alpha_curve,
        "rankedByMethod": {
            m: ranked_by_method[m][:10] for m in ("popularity", "average", "fairness")
        },
    }


def main() -> None:
    raw = sys.stdin.read()
    if not raw.strip():
        sys.stderr.write("Empty JSON payload on stdin\n")
        sys.exit(1)
    payload = json.loads(raw)
    result = run_analysis(payload)
    sys.stdout.write(json.dumps(result))


if __name__ == "__main__":
    main()
