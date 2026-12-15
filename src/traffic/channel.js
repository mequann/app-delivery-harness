// The traffic channel: deliver -> product's live version, within the deadline.
// A repeated request_id returns the first result and changes nothing (the
// result is stored before it is returned; concurrent repeats share one
// promise). Every delivery is recorded under deliveries/<run_id>.jsonl with
// its request id, the version that served it, its status and its time.
import path from 'node:path';
import { appendJsonl, nowIso } from '../core/util.js';

export class TrafficChannel {
  constructor({ deployer, store, recordsDir, runOf, log = () => {}, timeoutMs = 55000 }) {
    Object.assign(this, { deployer, store, recordsDir, runOf, log, timeoutMs });
    this.inflight = new Map();
  }

  async deliver(args) {
    const { product_id: pid, request_id: rid } = args;
    if (!pid || !rid) return { request_id: String(rid ?? ''), status: 'rejected', summary: 'product_id and request_id are required' };
    const key = `${pid}/${rid}`;
    const received = Date.now();
    // The in-flight promise is registered before any await, so concurrent
    // repeats of one request_id always share a single attempt.
    if (this.inflight.has(key)) { const r = await this.inflight.get(key); await this.record(args, r, received, true); return r; }
    const p = (async () => {
      const prior = await this.store.get('requests', key);
      if (prior?.result) return { result: prior.result, duplicate: true };
      const result = await this.serve(args);
      await this.store.put('requests', key, { result, at: nowIso() });
      return { result, duplicate: false };
    })();
    const shared = p.then(x => x.result); shared.catch(() => {});
    this.inflight.set(key, shared);
    try { const { result, duplicate } = await p; await this.record(args, result, received, duplicate); return result; }
    catch (e) {
      // Not stored: Sim Hours retries once with the same request_id, and that retry gets a fresh attempt.
      await this.record(args, { status: 'error', served_by_version: null, summary: e.message }, received, false);
      throw e;
    } finally { this.inflight.delete(key); }
  }

  async serve(args) {
    if (!this.deployer.live(args.product_id)) return { request_id: args.request_id, status: 'rejected', summary: `No live version of product ${args.product_id}.` };
    const body = { request_id: args.request_id, kind: args.kind, virtual_now: args.virtual_now, payload: args.payload || {} };
    const { version, body: out } = await this.deployer.forward(args.product_id, body, this.timeoutMs);
    const status = ['handled', 'deferred', 'rejected'].includes(out.status) ? out.status : 'handled';
    return { request_id: args.request_id, status, served_by_version: version, summary: String(out.summary || '').slice(0, 1000) };
  }

  async record(args, result, received, duplicate) {
    const run = (await this.runOf(args.product_id)) || 'unknown-run';
    await appendJsonl(path.join(this.recordsDir, 'deliveries', `${run}.jsonl`), {
      request_id: args.request_id, product_id: args.product_id, kind: args.kind, virtual_now: args.virtual_now,
      served_by_version: result.served_by_version, status: result.status, duplicate,
      received_at: new Date(received).toISOString(), answered_at: nowIso(), latency_ms: Date.now() - received, summary: result.summary,
    });
  }
}
