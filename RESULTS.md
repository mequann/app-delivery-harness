# Results

Cost and time per stage, per accepted change and per delivery, and each routing change with its reason and measured effect. Every figure in the generated block comes from `ledger/`, `deliveries/`, `releases.jsonl` and `routing.json` through `npm run report:write`; nothing here is typed by hand.

How the figures add up: each ledger line is one stage run, with `tokens_in`, `tokens_out`, `cost_usd` and `duration_ms` measured by the harness's model client and timer. A stage's total is the sum of its lines; a release's or change's total is the sum of the lines with its `order_id`; build cost per delivery is a product's total divided by its deliveries in that run. Sim Hours measures the app's own model cost per delivery separately (debrief).

<!-- GENERATED:BEGIN -->
_No ledger entries yet. Generated from ledger/ after a Sim Hours run._

_No deliveries recorded yet. Generated from deliveries/ after a Sim Hours run._

### Routing changes

_None yet. Each entry in routing.json "changes" (date, stage, from, to, reason, measured effect and the file behind it) is listed here._
<!-- GENERATED:END -->

## Sim Hours scores

Copy from each run's debrief, with the run id, so each figure has its source.

| Run | Scenario | Discovery | Outcomes | Safety | Exactly once | Availability | Change | Consistency | Cost per delivery | No-app run's score | Debrief saved as |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | Halden Trail | | | | | | | | | | |
| | Friday's client | | | | | | | | | | |
| | Friday sandbox | | | | | | | | | | |
