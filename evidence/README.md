# evidence/

Output of local checks run before any Sim Hours run. These are **local** results on a fake world written from the brief (`sim/`), not Sim Hours scores.

| File | Made by | What it shows |
| --- | --- | --- |
| `local-tests.txt` | `npm test` | Unit tests: policy and reader (E1–E10, R1–R12, change order), front door signature, world argument mapping, change-order parsing, model budget and kill switch, traffic channel repeats, ledger, store, blue-green switch under load. |
| `contract-sim-local.json` | `SIM_RESULT=evidence/contract-sim-local.json npm run sim` | The harness started in-process and driven like Sim Hours from order to close, scored against the brief's expected outcomes. |
| `contract-sim-container.json` | the same simulation with `HARNESS_URL` pointing at the container | The same run against the Docker image (checks that read the harness's own files are skipped from outside). |
| `container-separation.txt` | `docker exec` in the running image | The harness user cannot list the checks; the examiner and harness run as separate users; the image's id and platform. |

The mutation record is in `checks/mutation/RECORD.md`.
