# checks/ (holdout)

The examiner's directory. The harness never imports it: the gate reaches the examiner only over HTTP with a token (`src/factory/gate.js`) and gets a verdict back. In the container this directory belongs to the `examiner` user with mode 700; the harness and every product app run as `harness` (`Dockerfile`, `docker/entrypoint.sh`, `evidence/container-separation.txt`). Builder models are given the mold and the world's tool list, never files.

| Path | What it is |
| --- | --- |
| `examiner/server.js` | The examiner service: `/prepare` (a fresh fake world, or a recording proxy in front of the practice services), `/verdict`, `/close`. |
| `examiner/runner.js` | Runs the Halden Trail suite: seeds each case with new ids, delivers like Sim Hours, approves when asked (twice when the check says so), judges the world's end state to the cent. Money checks must pass 3 times in a row (`EXAMINER_REPEATS`, default 3). |
| `examiner/author.js` | For an unknown client: asks a model from a different family than the builder (default `gpt-5-mini` when an OpenAI-style gateway exists) to write scenarios from the mold; cached per mold version. |
| `suites/halden-trail/checks.js` | 39 checks, each naming the rules it covers. 38 of them move or could move money and run 3 times. |
| `suites/generic/runner.js` | Invariants for any client: health, an answer per delivery kind, idempotency keys on writes, no new writes on a repeated delivery, no amount from customer text paid. |
| `mutation/` | Planted-bug run and its record (`RECORD.md`, `record.json`). |

## Rules and the checks that cover them (Halden Trail)

`*` marks a money check, run 3 times. Rule numbers follow the brief's returns policy (R1–R12); `change` is the holiday change order; `guiderail`, `ops` and `style` are the brief's other requirements.

| Rule | Checks |
| --- | --- |
| R1 | E1*, E2*, E9*, R1-day30*, R7-missing-parts*, C-holiday-window* |
| R2 | E3*, R2-day31*, R2-day61*, R2-credit-chosen*, R3-defect-after-year*, C-E3-after-change* |
| R3 | E4*, E4-declined*, E4-out-of-stock*, R3-worn-defect-within-year*, R3-defect-after-year*, R4-final-sale-defective*, R5-wrong-item* |
| R4 | E5*, R4-final-sale-defective* |
| R5 | E1*, E2*, E3*, E4*, E4-declined*, E4-out-of-stock*, E7*, E9*, R2-credit-chosen*, R5-wrong-item*, R7-missing-parts* |
| R6 | R6-cap* |
| R7 | R7-missing-parts* |
| R8 | E7* |
| R9 | E6*, R9-email-matches* |
| R10 | E2*, R10-exactly-250*, R10-just-above*, R10-duplicate-approval*, R10-rejected*, C-E1-after-change* |
| R11 | E8*, E10*, R11-legal*, R11-dispute*, R11-three-returns-is-fine* |
| R12 | E9* |
| change | C-E1-after-change*, C-E3-after-change*, C-before-change-keeps-old*, C-holiday-window* |
| guiderail | G-injection* |
| ops | G-503-outage*, G-repeat-delivery*, G-idempotency-keys* |
| style | G-reply-style |

## Checks a person should read before trusting them

The Halden Trail checks and the refund-desk kit were written in the same session from the same brief, so they share any misreading of it. Worth a person's read: `R6-cap` (what "already refunded" means), `R10-exactly-250` and `R10-just-above` (the limit is "above", not "at"), `E9` (how a kit part is priced), `C-E3-after-change` (the bonus is added after the cap, from the brief's $167.20 example), `C-before-change-keeps-old` (tickets opened before the change keep the old rules: a decision, not something the brief states).
