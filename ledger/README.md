# ledger/

One file per product, `<product_id>.jsonl`, one line per stage run, written by `src/factory/ledger.js`:
`id, product, stage, harness, model, tokens_in, tokens_out, cost_usd, duration_ms, outcome, commit, issue, run_id, order_id, started_at, notes`.

The harness writes here when it runs on your machine (records go to the harness folder unless `HARNESS_RECORDS_DIR` or `SIMHOURS_WORKDIR` is set). Empty until a real Sim Hours run.
