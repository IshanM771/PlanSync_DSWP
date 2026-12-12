#!/usr/bin/env python3
"""
PlanSync — Standalone Python Data Science Experiment Runner.

Runs a reproducible multi-group fairness evaluation experiment using
`ranking_engine.py`, printing statistical tables (Top-K Mean, Minimum, Disparity,
Jain's Fairness Index, Gini Coefficient, Spearman rho, Kendall tau) and exporting
CSV reports ready for pandas / matplotlib / Jupyter analysis.

Usage:
    python3 python/run_experiment.py
    python3 python/run_experiment.py --venues-csv path/to/venues.csv --groups-csv path/to/groups.csv --top-k 5 --alpha 0.5 --beta 0.2
"""

from __future__ import annotations

import argparse
import csv
import math
import os
from pathlib import Path
from typing import Any, Dict, List

from ranking_engine import VENUE_CATEGORIES, run_analysis

CITY_CENTERS = {
    "Magdeburg": {"lat": 52.1205, "lng": 11.6276},
    "Berlin": {"lat": 52.5200, "lng": 13.4050},
}

BUILTIN_VENUES: List[Dict[str, Any]] = [
    {"id": "v1", "name": "Elbterrassen Kitchen", "category": "restaurant", "lat": 52.1247, "lng": 11.6337, "rating": 4.8, "reviewCount": 640, "estimatedBudgetEur": 24},
    {"id": "v2", "name": "Trattoria Domplatz", "category": "restaurant", "lat": 52.1150, "lng": 11.6314, "rating": 4.4, "reviewCount": 410, "estimatedBudgetEur": 22},
    {"id": "v3", "name": "Saffron & Cedar Bistro", "category": "restaurant", "lat": 52.1290, "lng": 11.6204, "rating": 4.9, "reviewCount": 295, "estimatedBudgetEur": 21},
    {"id": "v4", "name": "Atelier Goldener Hirsch", "category": "restaurant", "lat": 52.1360, "lng": 11.6421, "rating": 3.8, "reviewCount": 190, "estimatedBudgetEur": 54},
    {"id": "v5", "name": "Kaffeehaus Hasselbach", "category": "cafe", "lat": 52.1117, "lng": 11.6252, "rating": 4.9, "reviewCount": 520, "estimatedBudgetEur": 13},
    {"id": "v6", "name": "Rösterei Stadtfeld", "category": "cafe", "lat": 52.1273, "lng": 11.6111, "rating": 4.6, "reviewCount": 340, "estimatedBudgetEur": 12},
    {"id": "v7", "name": "Café Elbblick Pavillon", "category": "cafe", "lat": 52.1230, "lng": 11.6388, "rating": 4.2, "reviewCount": 230, "estimatedBudgetEur": 15},
    {"id": "v8", "name": "Campus Express Espresso", "category": "cafe", "lat": 52.1377, "lng": 11.6360, "rating": 3.7, "reviewCount": 95, "estimatedBudgetEur": 10},
    {"id": "v9", "name": "Alte Hopfenhalle Brauhaus", "category": "pub", "lat": 52.1163, "lng": 11.6221, "rating": 4.7, "reviewCount": 780, "estimatedBudgetEur": 19},
    {"id": "v10", "name": "The Copper Kettle Pub", "category": "pub", "lat": 52.1109, "lng": 11.6235, "rating": 4.5, "reviewCount": 465, "estimatedBudgetEur": 18},
    {"id": "v11", "name": "Sudhaus Buckau", "category": "pub", "lat": 52.0960, "lng": 11.6338, "rating": 4.3, "reviewCount": 310, "estimatedBudgetEur": 20},
    {"id": "v12", "name": "Botanica Cocktail Salon", "category": "bar", "lat": 52.1141, "lng": 11.6245, "rating": 4.8, "reviewCount": 890, "estimatedBudgetEur": 28},
    {"id": "v13", "name": "Vino & Vinyl Lounge", "category": "bar", "lat": 52.1236, "lng": 11.6227, "rating": 4.6, "reviewCount": 510, "estimatedBudgetEur": 25},
    {"id": "v14", "name": "Skyline Rooftop Bar", "category": "bar", "lat": 52.1257, "lng": 11.6304, "rating": 4.1, "reviewCount": 1120, "estimatedBudgetEur": 38},
    {"id": "v15", "name": "Nachtwerk Megaclub", "category": "nightclub", "lat": 52.1297, "lng": 11.6394, "rating": 4.7, "reviewCount": 3420, "estimatedBudgetEur": 36},
    {"id": "v16", "name": "Klangfabrik Elbe", "category": "nightclub", "lat": 52.1090, "lng": 11.6362, "rating": 4.6, "reviewCount": 2150, "estimatedBudgetEur": 32},
    {"id": "v17", "name": "Pulse Underground Club", "category": "nightclub", "lat": 52.1126, "lng": 11.6208, "rating": 4.1, "reviewCount": 1280, "estimatedBudgetEur": 26},
    {"id": "v18", "name": "Far Horizon Warehouse", "category": "nightclub", "lat": 52.1650, "lng": 11.6571, "rating": 4.8, "reviewCount": 1890, "estimatedBudgetEur": 45},
]

BUILTIN_GROUPS: Dict[str, List[Dict[str, Any]]] = {
    "Polarized Nightlife vs. Cafe": [
        {"nickname": "Lukas", "ratings": {"restaurant": 3, "cafe": 4, "nightclub": 5, "bar": 5, "pub": 4}, "maxBudgetEur": 44, "maxDistanceKm": 6.0},
        {"nickname": "Ananya", "ratings": {"restaurant": 5, "cafe": 5, "nightclub": 1, "bar": 2, "pub": 3}, "maxBudgetEur": 24, "maxDistanceKm": 4.0},
        {"nickname": "Jonas", "ratings": {"restaurant": 4, "cafe": 4, "nightclub": 5, "bar": 4, "pub": 4}, "maxBudgetEur": 36, "maxDistanceKm": 5.0},
        {"nickname": "Meera", "ratings": {"restaurant": 5, "cafe": 5, "nightclub": 1, "bar": 3, "pub": 4}, "maxBudgetEur": 28, "maxDistanceKm": 4.5},
    ],
    "Tight Student Budget Squad": [
        {"nickname": "Timo", "ratings": {"restaurant": 4, "cafe": 5, "nightclub": 2, "bar": 2, "pub": 5}, "maxBudgetEur": 18, "maxDistanceKm": 3.0},
        {"nickname": "Riya", "ratings": {"restaurant": 5, "cafe": 5, "nightclub": 1, "bar": 3, "pub": 4}, "maxBudgetEur": 20, "maxDistanceKm": 3.5},
        {"nickname": "Felix", "ratings": {"restaurant": 3, "cafe": 4, "nightclub": 4, "bar": 4, "pub": 5}, "maxBudgetEur": 24, "maxDistanceKm": 4.0},
        {"nickname": "Hannah", "ratings": {"restaurant": 4, "cafe": 5, "nightclub": 1, "bar": 2, "pub": 4}, "maxBudgetEur": 22, "maxDistanceKm": 3.0},
        {"nickname": "Dev", "ratings": {"restaurant": 4, "cafe": 4, "nightclub": 3, "bar": 3, "pub": 5}, "maxBudgetEur": 20, "maxDistanceKm": 3.5},
    ],
}


def _enrich_popularity(venues: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    out = []
    for v in venues:
        item = dict(v)
        rating = float(item.get("rating") or 0.0)
        count = int(item.get("reviewCount") or 0)
        raw_pop = round(rating * math.log(1.0 + count), 2)
        item["rawPopularityScore"] = raw_pop
        item["popularityScore"] = min(100, round((raw_pop / 42.6) * 100))
        out.append(item)
    return out


def load_venues_csv(path: str) -> List[Dict[str, Any]]:
    venues: List[Dict[str, Any]] = []
    with open(path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader, start=1):
            venues.append(
                {
                    "id": f"csv-{idx}",
                    "name": row.get("name", f"Venue {idx}").strip(),
                    "category": row.get("category", "restaurant").strip().lower(),
                    "lat": float(row["lat"]),
                    "lng": float(row["lng"]),
                    "rating": float(row["rating"]) if row.get("rating") else None,
                    "reviewCount": int(float(row["review_count"])) if row.get("review_count") else 0,
                    "estimatedBudgetEur": int(float(row.get("budget", 25))),
                }
            )
    return _enrich_popularity(venues)


def load_groups_csv(path: str) -> Dict[str, List[Dict[str, Any]]]:
    groups: Dict[str, List[Dict[str, Any]]] = {}
    with open(path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            gname = row.get("group_name", "Imported Group").strip()
            groups.setdefault(gname, []).append(
                {
                    "nickname": row.get("nickname", "Member").strip(),
                    "ratings": {cat: int(row.get(cat, 3)) for cat in VENUE_CATEGORIES},
                    "maxBudgetEur": int(float(row.get("max_budget_eur", 30))),
                    "maxDistanceKm": float(row.get("max_distance_km", 4.0)),
                    "availableFrom": row.get("available_from", "18:00"),
                    "availableTo": row.get("available_to", "23:00"),
                }
            )
    return groups


def main() -> None:
    parser = argparse.ArgumentParser(description="PlanSync Python Data Science Experiment Runner")
    parser.add_argument("--venues-csv", help="Optional path to venues CSV file")
    parser.add_argument("--groups-csv", help="Optional path to synthetic groups CSV file")
    parser.add_argument("--city", default="Magdeburg", choices=["Magdeburg", "Berlin"])
    parser.add_argument("--alpha", type=float, default=0.5, help="Fairness trade-off alpha in [0, 1]")
    parser.add_argument("--beta", type=float, default=0.2, help="External review rating weight beta in [0, 0.5]")
    parser.add_argument("--top-k", type=int, default=5, help="Evaluation cutoff K (1-10)")
    parser.add_argument("--strict-budget", action="store_true", help="Enforce strictest member budget cap")
    parser.add_argument("--out-dir", default="python/outputs", help="Directory for CSV reports")
    args = parser.parse_args()

    venues = load_venues_csv(args.venues_csv) if args.venues_csv else _enrich_popularity(BUILTIN_VENUES)
    groups = load_groups_csv(args.groups_csv) if args.groups_csv else BUILTIN_GROUPS
    origin = CITY_CENTERS[args.city]

    out_dir = Path(args.out_dir)
    os.makedirs(out_dir, exist_ok=True)
    summary_rows: List[Dict[str, Any]] = []
    alpha_rows: List[Dict[str, Any]] = []

    print(f"PlanSync Python Data Science Evaluation (city={args.city}, alpha={args.alpha}, beta={args.beta}, Top-{args.top_k})")
    print("=" * 96)

    for gname, members in groups.items():
        result = run_analysis(
            {
                "venues": venues,
                "origin": origin,
                "members": members,
                "alpha": args.alpha,
                "reviewWeight": args.beta,
                "topK": args.top_k,
                "enforceBudgetCap": args.strict_budget,
            }
        )
        print(f"\nGroup: {gname} ({len(members)} members | {result['eligibleVenues']}/{result['totalVenues']} eligible venues)")
        print(f"{'Method':<34} {'Mean':>6} {'Min':>6} {'Disp':>6} {'Jain':>7} {'Gini':>7}")
        print("-" * 72)
        for row in result["comparison"]:
            print(
                f"{row['label']:<34} {row['topKMean']:>6.2f} {row['topKMinimum']:>6.2f} "
                f"{row['topKDisparity']:>6.2f} {row['jainsFairness']:>7.3f} {row['giniInequality']:>7.3f}"
            )
            summary_rows.append(
                {
                    "group": gname,
                    "method": row["method"],
                    "alpha": args.alpha,
                    "beta": args.beta,
                    "top_k": args.top_k,
                    "top_k_mean": row["topKMean"],
                    "top_k_min": row["topKMinimum"],
                    "top_k_disparity": row["topKDisparity"],
                    "jains_fairness": row["jainsFairness"],
                    "gini_inequality": row["giniInequality"],
                }
            )

        print("Rank Correlations:")
        for corr in result["correlations"]:
            print(f"  - {corr['pair']}: Spearman rho = {corr['spearmanRho']}, Kendall tau = {corr['kendallTau']}")

        for pt in result["alphaSensitivity"]:
            alpha_rows.append({"group": gname, **pt})

    summary_path = out_dir / "experiment_summary.csv"
    with open(summary_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(summary_rows[0].keys()))
        writer.writeheader()
        writer.writerows(summary_rows)

    alpha_path = out_dir / "alpha_sensitivity.csv"
    with open(alpha_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(alpha_rows[0].keys()))
        writer.writeheader()
        writer.writerows(alpha_rows)

    print(f"\nSaved CSV reports to:\n  - {summary_path}\n  - {alpha_path}")


if __name__ == "__main__":
    main()
