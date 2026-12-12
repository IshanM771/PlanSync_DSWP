"""
PlanSync — Standalone Python Streamlit Data Science Application.

Run locally with:
    pip install -r python/requirements.txt
    streamlit run python/streamlit_app.py

Uses pandas, matplotlib, and PlanSync's `ranking_engine.py` to compare
Popularity-Based, Average-Preference, and Fairness-Aware group recommendations.
"""

from __future__ import annotations

import io
import math

import matplotlib.pyplot as plt
import pandas as pd
import streamlit as st

from ranking_engine import VENUE_CATEGORIES, run_analysis
from run_experiment import BUILTIN_GROUPS, BUILTIN_VENUES, CITY_CENTERS, _enrich_popularity

st.set_page_config(page_title="PlanSync · Python Data Science Lab", layout="wide")
st.title("PlanSync — Group Activity Recommender (Python Data Science Lab)")
st.caption("Data Science with Python · WS 2026/27 — Pratham, Ishan, Jharna")

with st.sidebar:
    st.header("Experiment Parameters")
    city = st.selectbox("City", ["Magdeburg", "Berlin"], index=0)
    group_name = st.selectbox("Synthetic Test Group", list(BUILTIN_GROUPS.keys()))
    alpha = st.slider("Fairness trade-off (α)", 0.0, 1.0, 0.5, 0.05)
    beta = st.slider("Review rating weight (β)", 0.0, 0.5, 0.2, 0.05)
    top_k = st.slider("Evaluation cutoff (Top-K)", 1, 10, 5, 1)
    strict_budget = st.checkbox("Enforce strict budget cap", value=False)
    uploaded_csv = st.file_uploader("Optional: Upload Venues CSV", type=["csv"])

if uploaded_csv is not None:
    df_in = pd.read_csv(io.StringIO(uploaded_csv.getvalue().decode("utf-8")))
    venues = []
    for idx, row in df_in.iterrows():
        rating = float(row["rating"]) if pd.notna(row.get("rating")) else 4.0
        count = int(row.get("review_count", 10)) if pd.notna(row.get("review_count")) else 10
        raw_pop = round(rating * math.log(1.0 + count), 2)
        venues.append(
            {
                "id": f"csv-{idx}",
                "name": str(row.get("name", f"Venue {idx}")),
                "category": str(row.get("category", "restaurant")).lower(),
                "lat": float(row.get("lat", CITY_CENTERS[city]["lat"])),
                "lng": float(row.get("lng", CITY_CENTERS[city]["lng"])),
                "rating": rating,
                "reviewCount": count,
                "estimatedBudgetEur": int(row.get("budget", 25)),
                "rawPopularityScore": raw_pop,
                "popularityScore": min(100, round((raw_pop / 42.6) * 100)),
            }
        )
else:
    venues = _enrich_popularity(BUILTIN_VENUES)

members = BUILTIN_GROUPS[group_name]
result = run_analysis(
    {
        "venues": venues,
        "origin": CITY_CENTERS[city],
        "members": members,
        "alpha": alpha,
        "reviewWeight": beta,
        "topK": top_k,
        "enforceBudgetCap": strict_budget,
    }
)

col1, col2 = st.columns([1.2, 1])
with col1:
    st.subheader("Group Preference Matrix")
    pref_rows = [
        {
            "Member": m["nickname"],
            **{cat.title(): m["ratings"][cat] for cat in VENUE_CATEGORIES},
            "Max Budget (€)": m["maxBudgetEur"],
            "Max Dist (km)": m["maxDistanceKm"],
        }
        for m in members
    ]
    st.dataframe(pd.DataFrame(pref_rows), use_container_width=True, hide_index=True)

with col2:
    st.subheader(f"Algorithm Comparison (Top-{top_k})")
    comp_df = pd.DataFrame(result["comparison"])[
        ["label", "topKMean", "topKMinimum", "topKDisparity", "jainsFairness", "giniInequality"]
    ]
    comp_df.columns = ["Method", "Top-K Mean", "Top-K Min", "Disparity", "Jain Fairness", "Gini"]
    st.dataframe(comp_df, use_container_width=True, hide_index=True)

st.subheader("α-Sensitivity Pareto Frontier (Efficiency vs. Fairness)")
alpha_df = pd.DataFrame(result["alphaSensitivity"])
fig, ax = plt.subplots(figsize=(8, 3.6))
ax.plot(alpha_df["alpha"], alpha_df["topKMean"], marker="o", label="Top-K Mean")
ax.plot(alpha_df["alpha"], alpha_df["topKMinimum"], marker="s", label="Top-K Minimum")
ax.plot(alpha_df["alpha"], alpha_df["topKDisparity"], marker="^", label="Top-K Disparity")
ax.set_xlabel("Fairness Parameter α (0 = Least-Misery, 1 = Average-Preference)")
ax.set_ylabel("Rating Scale (0–5)")
ax.set_ylim(0, 5.2)
ax.grid(alpha=0.25)
ax.legend()
st.pyplot(fig)

st.subheader("Rank Correlation Analysis (Spearman ρ & Kendall τ)")
st.dataframe(pd.DataFrame(result["correlations"]), use_container_width=True, hide_index=True)

st.subheader("Top-10 Ranked Venues (Fairness-Aware)")
top10_df = pd.DataFrame(result["rankedByMethod"]["fairness"])[
    ["rank", "name", "category", "distanceKm", "estimatedBudgetEur", "mean", "minimum", "disparity", "score"]
]
st.dataframe(top10_df, use_container_width=True, hide_index=True)
