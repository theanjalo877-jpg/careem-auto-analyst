# Research roadmap

**1 · Measure growth alongside delivery reliability.** Add hourly market and neighborhood fields, delivery ETA error, cancellations, refunds, promotions and contribution. Segment by Ramadan and daypart, then backtest against a seasonal baseline. Test shared-supply changes by market and time block, and analyze at that assignment grain. [Careem Ramadan delivery trends](https://engineering.careem.com/tech/posts/ramadan-trends-2025) · [DoorDash switchback analysis](https://careersatdoordash.com/blog/experiment-rigor-for-switchback-experiment-analysis/)

**2 · Calibrate budget moves with incremental lift.** Build a consistent city-by-week spend, exposure, and contribution panel. Run a geo or spend holdout, then fit channel response curves with saturation and compare marginal return. Start with the current bounded sensitivity analysis and record which shifts are evidence-backed. [Google Meridian measurement methods](https://developers.google.com/meridian/docs/post-modeling/roi-mroi-response-curves)

**3 · Add a decision ledger.** Save the experiment ID, intended allocation, minimum worthwhile effect, uncertainty interval, cost and delivery guardrails, owner, and follow-up date with each decision. Show data coverage and sample-ratio mismatch before rollout advice. [Microsoft Research on experiment integrity](https://www.microsoft.com/en-us/research/articles/diagnosing-sample-ratio-mismatch-in-a-b-testing/)

**4 · Build a retention radar.** Add pseudonymous order dates for time to second order, segment retention by acquisition cohort and delivery experience, and validate any repeat model on later cohorts. Use randomized holdouts before targeting offers to customers. [Amplitude retention methodology](https://www.amplitude.com/docs/analytics/charts/retention-analysis/retention-analysis-calculation)

### What to build next

| Priority | Decision the feature should improve | Data required | Evidence it works |
| --- | --- | --- | --- |
| P0 | Can we trust this decision? | Export source, reporting grain, latest complete period, duplicate flags, field coverage, experiment assignment plan | Execute a fixed example with intentionally missing, duplicated and imbalanced inputs. Verify the affected recommendations are withheld and the cause is visible. |
| P1 | Where should operations intervene before demand peaks? | City or neighborhood × hour, quoted and actual ETAs, orders, cancellation reasons, promotions, weather and Ramadan calendar | Rolling holdout backtests against seasonal naive forecasts. Report error, interval coverage and alerts by city and daypart. Confirm operational benefit in a switchback. |
| P1 | Which promotion delivers incremental contribution? | Randomized eligibility, redemption, order margin, delivery/discount costs, repeat outcomes, refunds | Compare intent-to-treat contribution plus delivery guardrails. Validate recipient saturation before shifting a larger budget. |
| P2 | Which customers would respond to a retention intervention? | Pseudonymous purchase dates, delivery experience, treatment flag, offer cost and outcomes | A temporal holdout for risk calibration, followed by a randomized holdout for uplift per AED. Distinguish likely churn from customers whose behavior can be changed. |
| P2 | Can executives reproduce the recommendation? | Dataset fingerprint, filter scope, metric formula/version, assumptions and decision owner | Export a decision brief that reproduces the result from the same source data. Show observed, estimated and experimental evidence in the UI. |

### Where the demo stops

The workspace supports one reporting currency and aggregate acquisition cohorts. The supplied sample is synthetic. Attributed ROAS and the budget sensitivity scenario are descriptive and assumption-driven. They cannot determine what would happen without a campaign. The fixed-horizon experiment assumes independent random assignment and a single consistent experiment. Market and channel slices should be prespecified for inference.

The next portfolio milestone is a **market-by-hour delivery and contribution watchlist** with a replayable forecast and one clearly documented switchback experiment. This gives the prototype a food-delivery decision that a finance, growth, and operations team can evaluate together.

<!-- references -->
