// Orders: submit_order and order_status, and the pipeline behind them.
// new_product: discovery -> mold -> repo/issues -> analyse, plan, implement,
//              evaluate (gate) -> deploy (blue-green) -> mark_build_complete.
// change:      parse change -> mold v+1 -> implement -> gate -> start beside
//              live -> switch -> report_change_live.
// Every stage run is written to the ledger; every commit names its issue, run
// and ledger entry.
import fs from 'node:fs';
import path from 'node:path';
import { WorldClient } from '../world/client.js';
import { Gateway, KilledError } from '../models/gateway.js';
import { discover } from './discovery.js';
import { buildMold, classify, enrichMold } from './mold.js';
import { parseChangeWithModel, parseChangeGeneric, applyChange } from './change.js';
import { ProductRepo } from './repo.js';
import { renderKit } from '../builders/kit-render.js';
import { coder } from '../builders/coder.js';
import { appendJsonl, slug, sha, nowIso, writeJson, readJson } from '../core/util.js';

const TERMINAL = new Set(['live', 'failed']);

export class Orders {
  constructor({ cfg, store, deployer, ledger, gate, log = () => {} }) {
    Object.assign(this, { cfg, store, deployer, ledger, gate, log });
    this.running = new Map();
    this.routing = JSON.parse(fs.readFileSync(path.join(cfg.root, 'routing.json'), 'utf8'));
  }

  killed(runId) { return fs.existsSync(path.join(this.cfg.workdir, 'state', 'kill', 'ALL')) || (runId && fs.existsSync(path.join(this.cfg.workdir, 'state', 'kill', String(runId)))); }

  async submit(o) {
    const orderId = o.order_id;
    if (!orderId) return { accepted: false, message: 'order_id is required' };
    const prior = await this.store.get('orders', orderId);
    // Sim Hours reuses order ids (halden-order-1) in every run: the same id from another run is a new order.
    if (prior && (!o.run_id || prior.order?.run_id === o.run_id)) return prior.ack;
    const kind = o.kind || 'new_product';
    let productId = o.product_id;
    if (kind === 'change') {
      // Accepted even if the product is not live; runChange reports the failure through order_status.
    } else if (kind === 'new_product') {
      productId = `${slug(o.client_name || 'product')}-${sha(o.run_id || orderId, 6)}`;
    } else {
      return { accepted: false, message: `unknown kind ${kind}` };
    }
    const ack = { accepted: true, ...(productId ? { product_id: productId } : {}), message: kind === 'change' ? 'Change accepted; building, checking and switching it in while traffic continues.' : 'Order accepted; discovery starts now.' };
    const rec = { order: { ...o, product_id: productId, kind }, ack, state: 'queued', stage: null, note: 'queued', release: null, received_at: nowIso() };
    const won = prior ? !!(await this.store.put('orders', orderId, rec)) : await this.store.claim('orders', orderId, rec);
    if (!won) return (await this.store.get('orders', orderId)).ack;
    setImmediate(() => this.start(orderId));
    return ack;
  }

  async status(orderId) {
    const s = await this.store.get('orders', orderId);
    if (!s) return { state: 'failed', note: `unknown order ${orderId}` };
    const release = s.release?.version ?? s.release;
    return { state: s.state, ...(s.stage ? { stage: String(s.stage) } : {}), ...(s.note ? { note: String(s.note) } : {}), ...(release ? { release: String(release) } : {}) };
  }

  async set(orderId, fields) { return this.store.update('orders', orderId, (cur) => ({ ...cur, ...fields, updated_at: nowIso() })); }

  start(orderId) {
    if (this.running.has(orderId)) return this.running.get(orderId);
    const p = this.run(orderId).catch(async (e) => {
      this.log({ ev: 'order_failed', order_id: orderId, error: e.stack || e.message });
      await this.set(orderId, { state: 'failed', note: String(e.message).slice(0, 500) });
    }).finally(() => this.running.delete(orderId));
    this.running.set(orderId, p);
    return p;
  }

  /** Resume orders that were in progress when the harness stopped. */
  async resume() {
    for (const s of await this.store.list('orders')) if (s.order && !TERMINAL.has(s.state)) this.start(s.order.order_id);
  }

  async run(orderId) {
    const rec = await this.store.get('orders', orderId);
    const o = rec.order;
    if (o.kind === 'change') return this.runChange(o);
    return this.runNew(o);
  }

  ctx(o) {
    const world = new WorldClient({ url: o.world.mcp_url, token: o.world.factory_token, name: 'trp2-harness', log: (x) => this.log({ ...x, order_id: o.order_id }) });
    const gateway = Gateway.fromOrder(o, this.cfg, { killed: () => this.killed(o.run_id), log: (x) => this.log({ ...x, order_id: o.order_id }) });
    const productDir = path.join(this.cfg.workdir, 'products', o.product_id);
    const repo = new ProductRepo({ dir: path.join(productDir, 'repo'), productId: o.product_id, author: this.cfg.gitAuthor, remote: this.cfg.gitRemote, github: this.cfg.github, log: this.log });
    return { world, gateway, productDir, repo };
  }

  stage(o, stage, route, fn) {
    if (this.killed(o.run_id)) throw new KilledError('kill switch is on for this run');
    return this.ledger.run({ product: o.product_id, stage, harness: route.harness, model: route.model, run_id: o.run_id, order_id: o.order_id }, fn);
  }

  async runNew(o) {
    const { world, gateway, productDir, repo } = this.ctx(o);
    const id = o.order_id;
    const R = this.routing.stages;
    await this.set(id, { state: 'discovering', stage: 'analyse', note: 'asking the client\'s people' });
    await repo.init();

    // ANALYSE: discovery and the mold
    let mold, issue1;
    await this.stage(o, 'analyse', R.analyse, async (m) => {
      let tl = [];
      try { tl = await world.tools(); } catch (e) { this.log({ ev: 'tools_failed', error: e.message }); }
      const disc = await discover({ world, order: o, productId: o.product_id, gateway, recordsDir: this.cfg.recordsDir, log: this.log, meter: m });
      mold = buildMold({ productId: o.product_id, order: o, discovery: disc, kind: classify(o.request_text, tl.length ? tl.map(t => t.name) : null) });
      mold = await enrichMold(mold, { gateway, discovery: disc, tools: tl, meter: m, model: R.analyse.mold_model || R.implement.custom.model });
      mold.services = tl.map(t => ({ tool: t.name, description: t.description || '' }));
      issue1 = await repo.openIssue({ title: 'Discovery and mold v1', body: `Ask the client's people what the request leaves out and write the mold.\n\nRequest: ${o.request_text}`, runId: o.run_id, labels: ['analyse'] });
      await writeJson(path.join(repo.dir, 'mold.json'), mold);
      fs.mkdirSync(path.join(repo.dir, 'conversations'), { recursive: true });
      for (const f of [disc.file, disc.file.replace(/\.jsonl$/, '.md')]) if (fs.existsSync(f)) fs.copyFileSync(f, path.join(repo.dir, 'conversations', path.basename(f)));
      await repo.closeIssue(issue1.number, `mold v1 written from ${disc.qa.length} answers`);
      const commit = await repo.commit({ title: 'Write mold v1 from discovery', issue: issue1.number, runId: o.run_id, ledgerId: m.id, stage: 'analyse' });
      m.set({ commit, issue: issue1.number, notes: `${disc.qa.length} questions; kind ${mold.kind}; ${Object.values(mold.parameters).filter(p => p.default).length} defaults marked` });
    });

    // PLAN: issues from the mold
    await this.set(id, { state: 'building', stage: 'plan', note: 'planning issues' });
    let buildIssue;
    await this.stage(o, 'plan', R.plan, async (m) => {
      const groups = mold.rules.length ? mold.rules.map(r => `- ${r.id}: ${r.text.slice(0, 140)}`).join('\n') : '- (no rules stated; see mold decisions)';
      buildIssue = await repo.openIssue({ title: 'Implement the app from mold v1', body: `Implement every rule in mold.json with a check-able behaviour:\n${groups}`, runId: o.run_id, labels: ['implement'] });
      await repo.openIssue({ title: 'Release v1 behind the gate', body: 'Release only when the examiner\'s checks pass; deploy blue-green.', runId: o.run_id, labels: ['release'] });
      const commit = await repo.commit({ title: 'Plan issues for v1', issue: buildIssue.number, runId: o.run_id, ledgerId: m.id, stage: 'plan' });
      m.set({ commit, issue: buildIssue.number });
    });

    const version = 'v1';
    const built = await this.buildAndGate(o, { mold, repo, version, issue: buildIssue.number, world, gateway, productDir });
    await this.releaseAndSwitch(o, { mold, repo, version, built, productDir, first: true });
  }

  async buildAndGate(o, { mold, repo, version, issue, world, gateway, productDir, routeOverride = null }) {
    const id = o.order_id;
    const R = this.routing.stages;
    const kind = mold.kind;
    let route = routeOverride || (kind === 'refund-desk' ? R.implement['refund-desk'] : R.implement.custom);
    if (route.harness === 'builtin-coder' && !gateway.available()) route = R.implement.fallback;
    let tools = [];
    try { tools = await world.tools(); } catch {}
    let feedback = null, gateRec = null, commit = null;
    const maxTries = route.harness === 'builtin-coder' ? 3 : 1;
    for (let attempt = 1; attempt <= maxTries + 1; attempt++) {
      if (attempt > maxTries) { route = R.implement.fallback; feedback = null; }
      await this.set(id, { state: 'building', stage: 'implement', note: `${route.harness} attempt ${attempt}` });
      try { await this.stage(o, 'implement', route, async (m) => {
        if (route.harness === 'kit-render') await renderKit({ kit: 'refund-desk', root: this.cfg.root, repoDir: repo.dir, mold, version });
        else if (route.harness === 'agent-runtime') { await renderKit({ kit: 'agent-runtime', root: this.cfg.root, repoDir: repo.dir, mold, version }); }
        else {
          const c = await coder({ gateway, model: route.model, mold, tools, repoDir: repo.dir, root: this.cfg.root, practice: { url: o.world.mcp_url, token: o.world.factory_token }, feedback, meter: m, log: (x) => this.log({ ...x, order_id: id }) });
          m.set({ notes: `coder: ${c.steps} steps; ${c.notes.slice(0, 200)}` });
        }
        await writeJson(path.join(repo.dir, 'mold.json'), mold);
        commit = await repo.commit({ title: `Implement ${version} with ${route.harness}${attempt > 1 ? ` (attempt ${attempt})` : ''}`, issue, runId: o.run_id, ledgerId: m.id, stage: 'implement' });
        m.set({ commit, issue, notes: `attempt ${attempt}` });
      }); } catch (e) {
        // A coding attempt that could not finish (its own tests fail, budget spent) moves on; the fallback is the last resort.
        if (e instanceof KilledError || route.harness !== 'builtin-coder') throw e;
        this.log({ ev: 'coder_failed', order_id: id, attempt, error: String(e.message).slice(0, 300) });
        feedback = `Your last attempt did not finish: ${String(e.message).slice(0, 600)}`;
        if (e.name === 'BudgetError') attempt = maxTries;
        continue;
      }
      const candDir = path.join(productDir, 'releases', `${version}-candidate`);
      await repo.exportTo(candDir);
      await this.set(id, { state: 'testing', stage: 'evaluate', note: 'examiner checks running' });
      try {
        await this.stage(o, 'evaluate', R.evaluate, async (m) => {
          gateRec = await this.gate.evaluate({ productId: o.product_id, version, kind, mold, dir: candDir, practice: { url: o.world.mcp_url, token: o.world.factory_token } });
          m.set({ commit, issue, outcome: gateRec.pass ? 'pass' : 'fail', notes: `${gateRec.total - gateRec.failed}/${gateRec.total} checks passed; suite ${gateRec.suite?.hash || gateRec.suite?.name}` });
        });
      } catch (e) {
        // The examiner itself failing (it hung on this candidate, a network error) refuses this candidate; the next attempt or the fallback still runs.
        if (e instanceof KilledError || route.harness !== 'builtin-coder') throw e;
        this.log({ ev: 'gate_error', order_id: id, attempt, error: String(e.message).slice(0, 300) });
        gateRec = { pass: false, failed: 1, total: 1, failures: [{ id: 'examiner', rules: [], fails: [String(e.message).slice(0, 200)] }] };
      }
      if (gateRec.pass) return { commit, gate: gateRec, harness: route.harness, candDir };
      feedback = gateRec.failures.map(f => `${f.id} [${f.rules.join(',')}]: ${(f.fails || []).join('; ').slice(0, 200)}`).join('\n');
      if (route.harness === 'kit-render' || route.harness === 'agent-runtime') break;
    }
    throw new Error(`gate refused ${version}: ${gateRec.failed} of ${gateRec.total} checks failed (${gateRec.failures.map(f => f.id).join(', ')})`);
  }

  appEnv(o, prev = {}) {
    const g = o.model_gateway || {};
    return {
      WORLD_MCP_URL: o.world?.mcp_url || prev.WORLD_MCP_URL,
      WORLD_TOKEN: o.world?.app_token || prev.WORLD_TOKEN,
      STATE_DIR: path.join(this.cfg.workdir, 'products', o.product_id, 'state'),
      APP_DEADLINE_MS: String(this.cfg.appDeadlineMs),
      ...(g.anthropic_base_url ? { MODEL_ANTHROPIC_BASE_URL: g.anthropic_base_url } : {}),
      ...(g.openai_base_url ? { MODEL_OPENAI_BASE_URL: g.openai_base_url } : {}),
      ...(g.api_key ? { MODEL_API_KEY: g.api_key } : {}),
    };
  }

  async releaseAndSwitch(o, { mold, repo, version, built, productDir, first }) {
    const id = o.order_id;
    const { world } = this.ctx(o);
    await this.set(id, { state: 'deploying', stage: 'deploy', note: `starting ${version} beside the live version` });
    const relDir = path.join(productDir, 'releases', version);
    fs.rmSync(relDir, { recursive: true, force: true });
    fs.renameSync(built.candDir, relDir);
    const prodRec = await this.store.get('products', o.product_id);
    const env = this.appEnv(o, prodRec?.env);
    let switched;
    await this.stage(o, 'deploy', this.routing.stages.deploy, async (m) => {
      await this.deployer.start(o.product_id, version, relDir, env);
      switched = await this.deployer.switchTo(o.product_id, version);
      m.set({ commit: built.commit, notes: `switched ${switched.from || '(none)'} -> ${version}` });
    });
    const push = await repo.push();
    const release = { product_id: o.product_id, version, repo_url: repo.publicUrl(), commit_sha: built.commit, ...(this.cfg.publicUrl ? { webhook_url: `${this.cfg.publicUrl}/hooks/${o.product_id}` } : {}), ...(process.env.HARNESS_IMAGE_DIGEST ? { image_digest: process.env.HARNESS_IMAGE_DIGEST } : {}), notes: `${built.harness}; gate ${built.gate.total - built.gate.failed}/${built.gate.total} checks passed (money checks x${built.gate.repeats || 1}); mold v${mold.version}${push.pushed ? '' : `; not pushed: ${push.reason}`}` };
    await this.store.put('products', o.product_id, { product_id: o.product_id, client_name: o.client_name || prodRec?.client_name, kind: mold.kind, harness: built.harness, run_id: o.run_id || prodRec?.run_id, mold_version: mold.version, live_version: version, env, world: o.world, model_gateway: o.model_gateway || prodRec?.model_gateway, repo_dir: repo.dir, orders: [...(prodRec?.orders || []), o.order_id] });
    await appendJsonl(path.join(this.cfg.recordsDir, 'releases.jsonl'), { ...release, order_id: id, run_id: o.run_id, kind: first ? 'new_product' : 'change', time: nowIso(), virtual_now: o.virtual_now, gate: { pass: built.gate.pass, total: built.gate.total, failed: built.gate.failed }, pushed: push.pushed });
    // The version is already live and serving: a report that cannot get through is retried, and never turns the order into "failed".
    let reported = true;
    try {
      if (first) await world.call('mark_build_complete', { order_id: id, release }, { budgetMs: 5 * 60000 });
      else await world.call('report_change_live', { order_id: id, version, commit_sha: built.commit }, { budgetMs: 5 * 60000 });
    } catch (e) {
      if (e instanceof KilledError) throw e;
      reported = false;
      this.log({ ev: 'report_failed', order_id: id, tool: first ? 'mark_build_complete' : 'report_change_live', error: String(e.message).slice(0, 300) });
    }
    await this.set(id, { state: 'live', stage: 'live', note: `${first ? `${version} live` : `change live as ${version}`}${reported ? '' : '; the world was not told (report failed): see the log'}`, release });
    this.log({ ev: first ? 'build_complete' : 'change_live', order_id: id, product: o.product_id, version, commit: built.commit });
  }

  async runChange(o) {
    const id = o.order_id;
    const prod = await this.store.get('products', o.product_id);
    if (!prod?.live_version) throw new Error(`product ${o.product_id || '(none)'} has no live version to change`);
    // A change order may come without the world; use the one the product was built with.
    o.world = { ...(prod?.world || {}), ...(o.world || {}) };
    o.model_gateway = o.model_gateway || prod?.model_gateway;
    o.run_id = o.run_id || prod.run_id;
    const { world, gateway, productDir, repo } = this.ctx(o);
    await this.set(id, { state: 'discovering', stage: 'analyse', note: 'reading the change' });
    const old = await readJson(path.join(repo.dir, 'mold.json'));
    let mold, issue;
    await this.stage(o, 'analyse', this.routing.stages.analyse, async (m) => {
      const parsed = old.kind === 'refund-desk' ? await parseChangeWithModel(o.request_text, gateway, m) : await parseChangeGeneric(o.request_text, old, gateway, m);
      mold = applyChange(old, { order: o, parsed });
      issue = await repo.openIssue({ title: `Change order ${id}`, body: `${o.request_text}\n\nUnderstood: ${parsed.understood.join(' | ') || 'nothing'}\nNot understood: ${parsed.not_understood.join(' | ') || 'nothing'}\nEffective from (virtual time): ${mold.changes.at(-1).effective_from}`, runId: o.run_id, labels: ['change'] });
      await writeJson(path.join(repo.dir, 'mold.json'), mold);
      await appendJsonl(path.join(this.cfg.recordsDir, 'conversations', o.product_id, `${id}.jsonl`), { n: 1, at: nowIso(), virtual_now: o.virtual_now, order_id: id, persona_id: 'client', purpose: 'change_order', question: null, answer: o.request_text, parsed });
      const commit = await repo.commit({ title: `Mold v${mold.version} from change order`, issue: issue.number, runId: o.run_id, ledgerId: m.id, stage: 'analyse' });
      m.set({ commit, issue: issue.number, notes: `patch ${JSON.stringify(parsed.patch)}` });
    });
    const n = Number(String(prod.live_version).replace(/^v/, '')) + 1;
    const version = `v${n}`;
    // The agent-runtime app reads the rules in force from its mold at run time, so a change to it needs only the new
    // mold: re-render it (minutes) instead of a coding run (tens of minutes, while the old rules keep serving).
    const routeOverride = prod.harness === 'agent-runtime' ? this.routing.stages.implement.fallback : null;
    const built = await this.buildAndGate(o, { mold, repo, version, issue: issue.number, world, gateway, productDir, routeOverride });
    await repo.closeIssue(issue.number, `released as ${version}`);
    await this.releaseAndSwitch(o, { mold, repo, version, built, productDir, first: false });
  }
}
