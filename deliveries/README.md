# deliveries/

One file per Sim Hours run, `<run_id>.jsonl`, one line per `deliver` call the front door answered, written by `src/traffic/channel.js`:
`request_id, product_id, kind, virtual_now, served_by_version, status, duplicate, received_at, answered_at, latency_ms, summary`.

Only runs you submitted belong here. Local simulations write to a temporary folder. Empty until a real Sim Hours run.
