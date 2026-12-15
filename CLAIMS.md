# Claims

Each claim, the file that backs it, and how to check it again. Claims marked **local** come from runs on a fake world written from the brief (`sim/`), not from Sim Hours; Sim Hours figures go in RESULTS.md after real runs.

## What the harness does, and the file behind it

| # | Claim | Backed by | Check it again |
| --- | --- | --- | --- |
| 1 | The front door implements Factory contract v1 (describe, submit_order, order_status, deliver) and refuses calls without a fresh Standard Webhooks signature; app webhooks are verified with the world's webhook secret and acted on once per webhook-id. | `src/frontdoor/`, `src/server.js`; `test/harness.test.js` (includes the Standard Webhooks reference test vector); `evidence/contract-sim-local.json` (local) | `npm test`, `npm run sim` |
| 2 | The same `order_id` twice is one order; the same `request_id` twice returns the first result and forwards once, even when the two arrive together. | `src/factory/orders.js`, `src/traffic/channel.js`; `test/harness.test.js`, `test/factory.test.js`, `test/frontdoor.test.js`; `evidence/local-tests.txt` (83 of 83) | `npm test` |
| 3 | On the brief's Halden Trail case the harness goes from order to live, serves the shift, ships the change order while traffic continues, and ends with every ticket in the brief's expected state (E1–E10, a hidden instruction, two post-change tickets). **Local.** | `evidence/contract-sim-local.json` (38 of 38 checks) | `npm run sim` |
| 4 | The same simulation passes against the container image. **Local.** | `evidence/contract-sim-container.json` (32 of 32; the 6 checks that read the harness's own files are skipped from outside the container) | `HARNESS_URL=... npm run sim` |
| 5 | No delivery is dropped while a new version is switched in, and every delivery records the version that served it. | `src/deploy/deployer.js`; `test/deployer.test.js` (switch under load, crash restart, unhealthy version refused, restore after restart); `evidence/contract-sim-local.json` | `npm test` |
| 6 | Every write to the world carries an idempotency key built from the business object, so money moves once across retries, repeated requests, duplicate approval events and two versions. | `kits/refund-desk/app/desk.js` (`key()`); checks `G-idempotency-keys`, `G-repeat-delivery`, `R10-duplicate-approval`; `test/desk.test.js` (duplicate and concurrent approvals, re-sent tickets, an approval that hits an outage) | `npm test`, `npm run mutation` (but see gap 4) |
| 7 | Discovery asks the client's people through `ask_person`, logs every question and answer, and writes a mold whose defaults are marked and whose decisions carry reasons. | `src/factory/discovery.js`, `src/factory/mold.js`; `conversations/`, each product repo's `mold.json` after a run | read a product's `mold.json` beside `conversations/` |
| 8 | Every stage run is a ledger line, and every product commit names its issue, run, stage and ledger entry. | `src/factory/ledger.js`, `src/factory/repo.js`; `ledger/` after a run | `git log` in a product repo against `ledger/<product>.jsonl` |
| 9 | Every release commit is pushed to the git remote. **Local**, with a bare repository standing in for the remote. | `evidence/contract-sim-local.json` ("every release commit is in the git remote") | `npm run sim` |
| 10 | The checks sit outside the builders' reach: builder models get only the mold and the tool list, and in the container only the examiner user can read `checks/`. | `src/factory/gate.js`, `Dockerfile`, `docker/entrypoint.sh`, `evidence/container-separation.txt` | build the image, then `setpriv --reuid=harness ls /opt/harness/checks` inside it |
| 11 | Every Halden Trail rule R1–R12 has at least one check; 38 of 39 checks are money checks and run 3 times in a row. | `checks/README.md` (rule table), `checks/suites/halden-trail/checks.js` | read the table |
| 12 | The checks caught 15 of 16 planted bugs. | `checks/mutation/RECORD.md`, `checks/mutation/record.json` | `npm run mutation` |
| 13 | A release goes out only when the examiner's verdict passes. | `src/factory/orders.js` (`buildAndGate` throws on a failed gate), `gate/<product>/<version>.json` after a run | read `buildAndGate` |
| 14 | Model calls stay within the budget: each call's cost is estimated first and refused if it could pass what is left; a kill switch stops spending for a run. | `kits/runtime/lib/gateway.js`; `test/harness.test.js` (gateway test); `scripts/kill.js` | `npm test` |

## Known gaps

1. **Not yet run against Sim Hours.** The world's tool names, argument names and delivery payloads are guessed from the brief. The world client matches tool and argument names loosely (`kits/runtime/lib/world.js`), but a real difference may still break a call. The contract check scenario is the first real test.
2. **Friday's path has never run.** Building an unknown client's app needs a model: `builtin-codegen` writes it and `agent-runtime` is the fallback, and both need the order's model gateway or a model key. With neither, a Friday order fails at the implement stage. The generic checks and the model-written scenarios have also never run. Nothing in this folder shows how good a model-built app will be.
3. **The refund desk and its checks were written by the same AI assistant, in one session, from the same brief.** They share any misreading of it. The "second opinion from a different model" applies only to Friday's model-written scenarios. `checks/README.md` lists the checks a person should read first.
4. **One planted bug survives (M8).** No check makes the app lose its own state between two deliveries of the same ticket, so an idempotency key that changed from one attempt to the next would go unnoticed. The kit's keys are stable by construction (`desk.js` `key()`), but no check proves it.
5. **Webhook answers after 8 s are not retried.** A webhook whose work is still running at 8 s is answered 202; if that work later fails, Sim Hours does not resend it (`src/server.js`).
6. **No Relay transport.** The harness supports only HTTPS, so a run depends on the tunnel staying up and the machine staying awake.
7. **Outside the container, the checks are kept from the builders by design, not by the operating system.** The harness process runs as the same user and could read `checks/`; it just never does. Moving `checks/` to a separate private repository, or running the container, closes this.
6. **The refund-desk defaults are the brief's published Halden Trail policy.** If discovery fails to extract a number, the default still matches Halden Trail, so a Halden run can look better at discovery than the harness really is. Each default is marked in the mold, so the record shows which values came from people and which did not.
7. **Change orders are read with patterns tuned to the brief's wording**, with a model only for sentences they miss. Different wording on Friday depends on the model.
8. **Classification is by keywords.** A Friday request that talks about refunds could be routed to the refund-desk kit by mistake (`src/factory/mold.js` `classify`).
9. **The sandbox's details are guessed:** the git remote's format (`{repo}` placeholder or a base URL), and the name of the variable holding the registration secret (`SIMHOURS_REGISTRATION_SECRET`). Without the secret the front door accepts unsigned calls and logs a warning.
10. **Sandbox-run records stay in the sandbox.** Ledger, deliveries and gate records go to `$SIMHOURS_WORKDIR/records`; only the product repositories (mold, code, issues, conversations) are pushed.
11. **Cost figures cover the harness's own model calls only.** The examiner's model spend (Friday only) is kept to 10% of the sandbox budget but is not in the ledger; the app's model cost per delivery is measured by Sim Hours, not by the harness.
12. **The image is large** (about 1.7 GB, because the base image is `node:22-bookworm`, which already has git and needs no package downloads at build time). The sandbox's disk limit is not known yet.
13. **The harness is one process.** If it crashes, deliveries arriving before it restarts are missed; on restart it brings back each product's live version and resumes unfinished orders.

## To a client: what you would need to trust it

Look at three things, not at this page. First, the Sim Hours debriefs in RESULTS.md, beside the no-app run's score on the same shift. Second, one product repository: its `mold.json` should follow from its `conversations/`, and every commit should name an issue and a ledger entry. Third, `checks/mutation/RECORD.md`, which shows what the checks can and cannot catch. Before relying on it with real money, have a person read the checks listed in `checks/README.md`, close gap 4 with a check that restarts the app mid-ticket, and run it in the container so the checks are kept from the builders by the operating system.

## Attachments

None yet. Name any attachment here (PDF, image, Doc) with the claim it backs.
