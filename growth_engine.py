"""Dataset contracts and deterministic growth calculations."""
from io import BytesIO
from math import erfc, isfinite, sqrt
import re

import pandas as pd

REQUIRED = ("period", "city", "channel", "spend", "customers", "orders", "revenue")
AGES = tuple(f"m{age}" for age in range(7))
ALIASES = {
    "period": "date month week report_date order_date reporting_period",
    "city": "market geography region location emirate",
    "channel": "source marketing_channel acquisition_channel traffic_source platform",
    "spend": "ad_cost marketing_spend ad_spend cost amount_spent spend_aed",
    "customers": "new_customers signups new_users acquisitions acquired_customers",
    "orders": "purchases transactions order_count total_orders",
    "revenue": "gmv sales gross_sales total_revenue revenue_aed",
    "repeat": "repeat_customers retained_customers returning_customers",
    "net_income": "net_profit profit_after_all_costs",
    "gross_profit": "gross_margin_aed contribution_before_marketing",
    "gross_profit_12m": "cohort_gross_profit_12m realized_12m_contribution",
    "visits": "sessions clicks landing_page_visits",
    "checkouts": "checkout_starts initiated_checkout",
    "returned_within_30d": "repeat_within_30_days repeat_30d",
    "repeat_eligible": "customers_with_30_days_followup mature_customers",
    "late_eligible": "late_customers_with_followup late_customers",
    "late_repeat": "late_customers_who_repeated late_returning_customers",
    "on_time_repeat": "on_time_customers_who_repeated",
    "on_time_eligible": "on_time_customers_with_followup on_time_customers",
    "variant": "ab_group variant_group experiment_group",
    "assigned": "participants exposed sample_size",
    "converted": "conversions successes",
}
ALIASES.update({age: f"month_{i} retention_month_{i} retained_m{i}" for i, age in enumerate(AGES)})
NUMERIC = tuple(key for key in ALIASES if key not in ("period", "city", "channel", "variant"))
COUNT = set(NUMERIC) - {"spend", "revenue", "gross_profit", "gross_profit_12m", "net_income"}


def key(value):
    return re.sub(r"[^a-z0-9]+", "_", str(value).strip().lower()).strip("_")


def read_upload(data, extension, sheet=0):
    source = BytesIO(data)
    if extension == "csv":
        return pd.read_csv(source, sep=None, engine="python", encoding="utf-8-sig")
    if extension in ("xlsx", "xls"):
        return pd.read_excel(source, sheet_name=sheet, engine="xlrd" if extension == "xls" else "openpyxl")
    try:
        return pd.read_json(source)
    except ValueError:
        source.seek(0)
        return pd.read_json(source, lines=True)


def suggest_mapping(columns):
    by_key = {}
    for column in columns:
        by_key.setdefault(key(column), column)
    return {
        field: next((by_key[label] for label in (field, *aliases.split()) if label in by_key), None)
        for field, aliases in ALIASES.items()
    }


def normalize(raw, mapping):
    selected = {field: column for field, column in mapping.items() if column is not None}
    fields = list(selected)
    missing = [field for field in REQUIRED if field not in selected]
    if missing:
        raise ValueError("Map these fields to continue: " + ", ".join(missing))
    if len(set(selected.values())) != len(fields):
        raise ValueError("Assign each source column to only one field.")
    if len(raw) == 0:
        raise ValueError("The file has no data rows.")
    if len(raw) > 200_000:
        raise ValueError("This workspace supports up to 200,000 rows. Export a smaller date range or monthly summary.")
    data = raw[list(selected.values())].copy()
    data.columns = fields
    date_text = data.period.astype("string").str.strip()
    compact = date_text.str.fullmatch(r"\d{6}").fillna(False)
    date_text = date_text.mask(compact, date_text.str.slice(0, 4) + "-" + date_text.str.slice(4, 6))
    numeric_date = date_text.str.fullmatch(r"\d{5}(?:\.0+)?").fillna(False)
    date_text = date_text.mask(numeric_date, pd.to_datetime(
        pd.to_numeric(date_text.where(numeric_date), errors="coerce"), unit="D",
        origin="1899-12-30", errors="coerce").dt.strftime("%Y-%m-%d"))
    data["period"] = pd.to_datetime(date_text, errors="coerce", format="mixed", utc=True).dt.tz_convert("Asia/Dubai").dt.tz_localize(None).dt.to_period("M")
    rejected = data.period.isna()
    for field in ("city", "channel", "variant"):
        if field in data:
            data[field] = data[field].astype("string").str.strip().replace("", pd.NA)
            if field != "variant":
                rejected |= data[field].isna()
    for field in NUMERIC:
        if field not in data:
            continue
        original = data[field].astype("string").str.strip().replace("", pd.NA)
        clean = original.str.replace(r"(?i)\bAED\b|[,\s]", "", regex=True)
        values = pd.to_numeric(clean, errors="coerce")
        valid = values.notna() & values.map(lambda value: isfinite(value) and abs(value) <= 1e15 if pd.notna(value) else False).astype(bool)
        if field not in {"gross_profit", "gross_profit_12m", "net_income"}:
            valid &= values.ge(0)
        if field in COUNT:
            valid &= values.mod(1).eq(0)
        data[field] = values.where(valid)
        if field in REQUIRED:
            rejected |= ~valid
        elif (original.notna() & ~valid).any():
            raise ValueError(f"{field} contains invalid values. Use numbers and leave unknown values blank.")
    if rejected.all():
        raise ValueError("No usable rows. Check dates, city, channel, and required numeric fields.")
    data = data.loc[~rejected].copy()
    return data, int(rejected.sum())


def demo_data():
    rows = []
    for index, month in enumerate(pd.period_range("2024-01", periods=18, freq="M")):
        for market, scale in (("Dubai", 1.0), ("Abu Dhabi", .67), ("Sharjah", .43), ("Ajman", .25)):
            for channel, base, cac, repeat_rate in (
                ("Paid Search", 540, 47, .46), ("Paid Social", 620, 66, .32),
                ("Referral", 330, 29, .53), ("CRM", 240, 38, .40),
            ):
                customers = round(base * scale * (1 + index * .023 + ((index % 4) - 1) * .033))
                orders = round(customers * (2.05 + repeat_rate))
                visits = round(customers / (.07 + repeat_rate * .075))
                late = round(customers * (.12 if market == "Sharjah" else .075))
                on_time = customers - late
                for variant in ("Control", "Treatment"):
                    is_treatment = variant == "Treatment"
                    acquired = customers // 2 + (customers % 2 if is_treatment else 0)
                    assigned = visits // 2
                    row = dict(period=str(month), city=market, channel=channel, variant=variant,
                               spend=round(acquired * cac * (1 + (index % 5 - 2) * .017), 2),
                               customers=acquired, orders=orders // 2, revenue=round((orders // 2) * (53 + (index % 5) * 1.2), 2),
                               repeat=round(acquired * repeat_rate), visits=assigned, checkouts=round(assigned * .25),
                               assigned=assigned, converted=round(assigned * (.088 if is_treatment else .080)),
                               repeat_eligible=acquired if index < 17 else None,
                               returned_within_30d=round(acquired * repeat_rate) if index < 17 else None,
                               late_eligible=late // 2 if index < 17 else None,
                               late_repeat=round((late // 2) * repeat_rate * .66) if index < 17 else None,
                               on_time_eligible=on_time // 2 if index < 17 else None,
                               on_time_repeat=round((on_time // 2) * repeat_rate) if index < 17 else None)
                    row["gross_profit"] = round(row["revenue"] * (.30 + repeat_rate * .1), 2)
                    row.update({field: (round(acquired * (repeat_rate ** .60) ** age) if index + age < 18 else None)
                                for age, field in enumerate(AGES)})
                    row["net_income"] = round(row["gross_profit"] - row["spend"] - row["revenue"] * .04, 2)
                    row["gross_profit_12m"] = round(row["gross_profit"] * sum((repeat_rate ** .60) ** age for age in range(12)), 2) if index + 11 < 18 else None
                    rows.append(row)
    return pd.DataFrame(rows)


def ratio(a, b):
    if pd.isna(a) or pd.isna(b) or b <= 0:
        return None
    value = float(a) / float(b)
    return value if isfinite(value) else None


def paired(data, numerator, denominator):
    if {numerator, denominator}.difference(data.columns):
        return None, 0
    valid = data[[numerator, denominator]].dropna()
    valid = valid.loc[valid[numerator].le(valid[denominator])]
    return ratio(valid[numerator].sum(), valid[denominator].sum()), int(valid[denominator].sum())


def retention(data, as_of):
    rows = []
    for period, group in data.groupby("period", sort=True):
        row = {"Cohort": str(period)}
        for age, field in enumerate(AGES):
            label = f"Month {age}"
            if period + age > as_of:
                row[label] = None
            elif field in group:
                row[label], _ = paired(group, field, "customers")
            else:
                row[label] = 1.0 if age == 0 and group.customers.sum() else None
        rows.append(row)
    return pd.DataFrame(rows).set_index("Cohort")


def economics(data, margin_override=None, as_of=None):
    totals = data.select_dtypes("number").sum(min_count=len(data))
    spend, revenue, customers, orders = (totals[k] for k in ("spend", "revenue", "customers", "orders"))
    gross = totals.get("gross_profit")
    margin = ratio(gross, revenue)
    if margin is None and margin_override is not None:
        margin = margin_override
    cac = ratio(spend, customers)
    aov = ratio(revenue, orders)
    base_value = ratio(revenue, customers)
    mature = data[data.period + 1 <= as_of] if as_of is not None else data
    retention_rate, eligible = paired(mature, "m1", "customers")
    complete = data[data.period + 11 <= as_of] if as_of is not None else data.iloc[:0]
    observed = None
    if "gross_profit_12m" in complete:
        complete = complete.dropna(subset=["gross_profit_12m"])
        observed = ratio(complete.gross_profit_12m.sum(), complete.customers.sum())
    cltv = revenue_ltv = None
    payback = None
    if retention_rate is not None and eligible and base_value is not None:
        revenue_ltv = base_value * sum(retention_rate ** month for month in range(12))
        revenue_ltv = revenue_ltv if isfinite(revenue_ltv) else None
        if margin is not None and revenue_ltv is not None:
            cltv = revenue_ltv * margin
            cltv = cltv if isfinite(cltv) else None
            if cac is not None:
                cumulative = 0.0
                for month in range(12):
                    cumulative += base_value * margin * retention_rate ** month
                    if cumulative >= cac:
                        payback = month + 1
                        break
    return dict(spend=float(spend), revenue=float(revenue), customers=int(customers), orders=int(orders),
                cac=cac,aov=aov,net_margin=ratio(totals.get("net_income"), revenue),roas=ratio(revenue,spend),frequency=ratio(orders,customers),margin=margin,
                roas_profit=ratio(gross if pd.notna(gross) else revenue*margin,spend) if margin is not None else None,
                retention_rate=retention_rate, revenue_ltv=revenue_ltv, cltv=cltv, observed_cltv=observed,
                ltv_cac=ratio(cltv,cac), payback=payback)


def experiment(data):
    if {"variant", "assigned", "converted"}.difference(data.columns):
        return None
    groups = data.assign(variant=data.variant.str.lower()).dropna(subset=["variant"])
    if set(groups.variant) != {"control", "treatment"} or groups[["assigned","converted"]].isna().any().any():
        return None
    if groups.converted.gt(groups.assigned).any():
        return None
    totals = groups.groupby("variant")[["assigned", "converted"]].sum()
    n0, n1 = int(totals.loc["control","assigned"]), int(totals.loc["treatment","assigned"])
    c, t = int(totals.loc["control","converted"]), int(totals.loc["treatment","converted"])
    if min(n0, n1) <= 0:
        return None
    p0, p1 = c/n0, t/n1
    pooled = (c+t)/(n0+n1)
    adequate = min(c, t, n0-c, n1-t, n0*pooled, n1*pooled, n0*(1-pooled), n1*(1-pooled)) >= 10
    se = sqrt(pooled*(1-pooled)*(1/n0+1/n1))
    p_value = erfc(abs(p1-p0)/se/sqrt(2)) if adequate and se else None
    interval_se = sqrt(p0*(1-p0)/n0 + p1*(1-p1)/n1)
    return dict(control=p0, treatment=p1, n0=n0, n1=n1, p=p_value, lift=ratio(p1-p0,p0),
                low=p1-p0-1.96*interval_se, high=p1-p0+1.96*interval_se)


def best_shift(channels, share, discount):
    candidates = [(name, metrics) for name, metrics in channels.items() if metrics["roas_profit"] is not None and metrics["spend"] > 0]
    if len(candidates) < 2:
        return None
    worst = min(candidates, key=lambda pair: pair[1]["roas_profit"])
    best = max(candidates, key=lambda pair: pair[1]["roas_profit"])
    if worst[0] == best[0]:
        return None
    donor, target = worst[1], best[1]
    amount = min(donor["spend"] * share, target["spend"] * .2)
    revenue_delta = amount * (target["roas"] * discount - donor["roas"])
    profit_delta = amount * (target["roas_profit"] * discount - donor["roas_profit"])
    return dict(donor=worst[0], target=best[0], amount=amount, revenue=revenue_delta, profit=profit_delta)


CHANNEL_PROFILE = {  # channel: (base customers, CAC AED, repeat propensity) shared with demo_data
    "Paid Search": (540, 47, .46), "Paid Social": (620, 66, .32),
    "Referral": (330, 29, .53), "CRM": (240, 38, .40),
}
FEATURES = ("orders_30d", "late_share", "first_discount", "days_to_second", "aov", "support_contacts")


def customer_panel(size=6000, seed=7):
    """Synthetic customer-level records for the retention model. Not real Careem data."""
    import numpy as np

    rng = np.random.default_rng(seed)
    channels = list(CHANNEL_PROFILE)
    weights = np.array([CHANNEL_PROFILE[name][0] for name in channels], dtype=float)
    channel = rng.choice(len(channels), size, p=weights / weights.sum())
    propensity = np.array([CHANNEL_PROFILE[name][2] for name in channels])[channel]
    cohort = rng.integers(0, 18, size)
    city = rng.choice(["Dubai", "Abu Dhabi", "Sharjah", "Ajman"], size, p=[.43, .29, .18, .10])
    orders = rng.poisson(1 + propensity * 3.2)
    late = np.clip(rng.beta(2, 14, size) + (city == "Sharjah") * .06, 0, 1)
    discount = (rng.random(size) < .25 + (channels.index("Paid Social") == channel) * .3).astype(float)
    second = np.where(orders > 1, rng.gamma(2.2, 6 - propensity * 6, size), 45.0)
    aov = rng.normal(58, 13, size).clip(18)
    support = rng.poisson(.35 + late * 2.4)
    logit = (-.35 + .62 * orders - 6.2 * late - .55 * discount - .045 * second
             + .012 * (aov - 58) - .42 * support + 1.6 * propensity)
    retained = (rng.random(size) < 1 / (1 + np.exp(-logit))).astype(int)
    return pd.DataFrame({
        "customer_id": [f"C{index:05d}" for index in range(size)],
        "cohort": [str(pd.Period("2024-01", "M") + int(month)) for month in cohort],
        "city": city, "channel": np.array(channels)[channel], "orders_30d": orders,
        "late_share": late.round(3), "first_discount": discount, "days_to_second": second.round(1),
        "aov": aov.round(2), "support_contacts": support, "retained_90d": retained,
    })


COHORT_SQL = """
SELECT cohort, channel, COUNT(*) AS customers, AVG(retained_90d) AS retention_90d,
       AVG(orders_30d) AS orders_30d, AVG(late_share) AS late_share
FROM customers GROUP BY cohort, channel ORDER BY cohort, channel
"""


def cohort_sql(panel):
    """Run the cohort roll-up in SQL (SQLite in memory) to mirror the warehouse query."""
    import sqlite3

    with sqlite3.connect(":memory:") as connection:
        panel.to_sql("customers", connection, index=False)
        return pd.read_sql_query(COHORT_SQL, connection)


def retention_model(panel, split_cohort="2025-01", steps=900, rate=.25):
    """Logistic regression in NumPy, trained on early cohorts and scored on later ones."""
    import numpy as np

    train = panel.cohort < split_cohort
    x = panel[list(FEATURES)].to_numpy(float)
    mean, scale = x[train].mean(0), x[train].std(0) + 1e-9
    x = np.c_[np.ones(len(x)), (x - mean) / scale]
    y = panel.retained_90d.to_numpy(float)
    weights = np.zeros(x.shape[1])
    for _ in range(steps):
        p = 1 / (1 + np.exp(-x[train] @ weights))
        weights -= rate * (x[train].T @ (p - y[train]) / train.sum() + 1e-3 * np.r_[0, weights[1:]])
    score = 1 / (1 + np.exp(-x[~train] @ weights))
    truth, guess = y[~train].astype(int), (score >= .5).astype(int)
    tp, tn = int(((guess == 1) & (truth == 1)).sum()), int(((guess == 0) & (truth == 0)).sum())
    fp, fn = int(((guess == 1) & (truth == 0)).sum()), int(((guess == 0) & (truth == 1)).sum())
    order = np.argsort(score)
    ranks = np.empty(len(score)); ranks[order] = np.arange(1, len(score) + 1)
    positives = truth.sum()
    auc = (ranks[truth == 1].sum() - positives * (positives + 1) / 2) / max(positives * (len(truth) - positives), 1)
    return {
        "accuracy": (tp + tn) / len(truth), "baseline": max(truth.mean(), 1 - truth.mean()),
        "precision": tp / max(tp + fp, 1), "recall": tp / max(tp + fn, 1), "auc": float(auc),
        "matrix": [[tn, fp], [fn, tp]], "train": int(train.sum()), "test": int((~train).sum()),
        "weights": {name: float(value) for name, value in zip(FEATURES, weights[1:])},
        "scores": score.round(4).tolist(), "truth": truth.tolist(),
    }


RISK_BANDS = (("Low", 0, .25), ("Guarded", .25, .5), ("Elevated", .5, .75), ("Critical", .75, 1.0001))


def risk_segments(model):
    """Band scored customers by predicted churn probability (1 - retention score)."""
    import numpy as np

    churn = 1 - np.asarray(model["scores"], float)
    lapsed = 1 - np.asarray(model["truth"], float)
    bands = []
    for name, low, high in RISK_BANDS:
        mask = (churn >= low) & (churn < high)
        count = int(mask.sum())
        bands.append(dict(name=name, range=f"{low:.0%}–{min(high, 1):.0%}", customers=count,
                          predicted_churn=float(churn[mask].mean()) if count else 0.0,
                          observed_churn=float(lapsed[mask].mean()) if count else 0.0))
    return bands


def scored_customers(panel, model, split_cohort="2025-01"):
    test = panel.loc[panel.cohort >= split_cohort].copy()
    test["retention_score"] = model["scores"]
    test["churn_risk"] = 1 - test.retention_score
    labels = [name for name, *_ in RISK_BANDS]
    test["risk_band"] = pd.cut(test.churn_risk, [band[1] for band in RISK_BANDS] + [1.0001], right=False, labels=labels)
    return test
