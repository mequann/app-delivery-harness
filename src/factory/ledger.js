// The ledger: one JSON line per stage run, per product, under ledger/.
// Fields: id, product, stage, harness, model, tokens_in, tokens_out, cost_usd,
// duration_ms, outcome, commit, issue, run_id, order_id, started_at, notes.
import path from 'node:path';
import { appendJsonl, readJsonl, id as newId, nowIso } from '../core/util.js';

export class Ledger {
  constructor(recordsDir) { this.dir = path.join(recordsDir, 'ledger'); }
  file(pid) { return path.join(this.dir, `${pid}.jsonl`); }
  newId() { return newId('L'); }

  /** Run fn inside a ledger entry. fn receives a meter {add(modelResult), set(fields)} and returns the outcome fields. */
  async run(base, fn) {
    const entry = { id: base.id || this.newId(), started_at: nowIso(), tokens_in: 0, tokens_out: 0, cost_usd: 0, model: base.model || 'none', commit: null, issue: null, notes: '', ...base };
    const models = new Set(entry.model && entry.model !== 'none' ? [entry.model] : []);
    const meter = {
      add(r) { if (!r) return; entry.tokens_in += r.tokens_in || 0; entry.tokens_out += r.tokens_out || 0; entry.cost_usd += r.cost_usd || 0; if (r.model) models.add(r.model); },
      set(f) { Object.assign(entry, f); },
      id: entry.id,
    };
    const t0 = Date.now();
    try {
      const out = await fn(meter);
      entry.outcome = entry.outcome || 'ok';
      return out;
    } catch (e) {
      entry.outcome = 'failed'; entry.notes = (entry.notes ? entry.notes + ' ' : '') + String(e.message).slice(0, 300);
      throw e;
    } finally {
      entry.duration_ms = Date.now() - t0;
      entry.cost_usd = Math.round(entry.cost_usd * 1e6) / 1e6;
      if (models.size) entry.model = [...models].join('+');
      await appendJsonl(this.file(entry.product), entry);
    }
  }

  async entries(pid) { return readJsonl(this.file(pid)); }
}
