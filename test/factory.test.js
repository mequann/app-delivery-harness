// The factory: discovery, the mold, change orders, orders, the product repo
// and the gate. Run against the local world and stub servers.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { planQuestions, normalisePeople, discover, UNIVERSAL } from '../src/factory/discovery.js';
import { classify, buildMold, renderParams, ruleStatements } from '../src/factory/mold.js';
import { parseChange, parseChangeWithModel, applyChange } from '../src/factory/change.js';
import { Orders } from '../src/factory/orders.js';
import { ProductRepo } from '../src/factory/repo.js';
import { Gate } from '../src/factory/gate.js';
import { Store } from '../kits/runtime/lib/store.js';
import { WorldClient } from '../kits/runtime/lib/world.js';
import { DEFAULT_RULESET } from '../kits/refund-desk/app/policy.js';
import { isOutOfStock } from '../kits/refund-desk/app/desk.js';
import { startFakeWorld } from '../sim/fake-world.js';
import { HaldenWorld } from '../sim/world-model.js';
import * as S from '../sim/halden-scenario.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'trp2-fac-'));

// ---------- discovery ----------

test('discovery: people are read from several view shapes; a list with no ids is dropped', () => {
  assert.deepEqual(normalisePeople({ people: [{ persona_id: 'rosa', name: 'Rosa', role: 'Head' }] }), [{ id: 'rosa', name: 'Rosa', role: 'Head' }]);
  assert.deepEqual(normalisePeople({ personas: { a: { id: 'a', display_name: 'A', title: 'IT' } } }), [{ id: 'a', name: 'A', role: 'IT' }]);
  assert.deepEqual(normalisePeople({ world: { brief: 'x', people: [{ persona_id: 'sam', name: 'Sam Okoro', role: 'IT' }] } }), [{ id: 'sam', name: 'Sam Okoro', role: 'IT' }], 'nested people are found');
  assert.deepEqual(normalisePeople({ text: 'no json' }), []);
  assert.deepEqual(normalisePeople({ people: [{ role: 'nobody' }] }), []);
  assert.deepEqual(normalisePeople(undefined), []);
});

test('discovery: a capped plan still gives every person the first universal questions, and role questions go to the right role', () => {
  const people = normalisePeople({ people: S.PERSONAS });
  const plan = planQuestions(people, { max: 12 });
  assert.equal(plan.length, 12);
  for (const p of people) assert.ok(plan.some(q => q.persona.id === p.id && q.purpose === 'goal'), `${p.id} gets the goal question`);
  const full = planQuestions(people, { max: 200 });
  assert.ok(full.some(q => q.persona.id === 'tomas' && q.purpose === 'fees'), 'finance gets the fee question');
  assert.ok(!full.some(q => q.persona.id === 'sam' && q.purpose === 'fees'), 'IT does not');
  assert.ok(full.every(q => q.question.length <= 500));
  const firstNonUniversal = full.findIndex(q => !UNIVERSAL.some(u => u[0] === q.purpose));
  assert.ok(full.slice(firstNonUniversal).every(q => !UNIVERSAL.some(u => u[0] === q.purpose)), 'universal questions come first');
});

test('discovery: asks the world, stays under the 60-question limit, and writes the conversation as JSONL and a readable transcript', async () => {
  const fw = await startFakeWorld({ world: new HaldenWorld() });
  const world = new WorldClient({ url: fw.url, token: fw.world.factoryToken, retryBudgetMs: 3000 });
  const dir = tmp();
  try {
    const order = { order_id: 'o1', run_id: 'run1', client_name: 'Halden Trail', request_text: S.REQUEST_TEXT };
    const d = await discover({ world, order, productId: 'p1', recordsDir: dir, maxQuestions: 200 });
    assert.ok(d.qa.length > 20 && d.qa.length <= 60, `asked ${d.qa.length}`);
    assert.ok(fw.world.questions.length <= 60, 'never asks past the world limit');
    assert.equal(d.people.length, S.PERSONAS.length);
    assert.equal(d.brief.client, 'Halden Trail');
    const lines = fs.readFileSync(d.file, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(lines.length, d.qa.length);
    assert.ok(lines.every(l => l.persona_id && l.question && 'answer' in l && l.order_id === 'o1'));
    const md = fs.readFileSync(d.file.replace(/\.jsonl$/, '.md'), 'utf8');
    assert.match(md, /^# Discovery for order o1 \(Halden Trail\)/);
    assert.match(md, /\*\*A:\*\* R10 Approval/);
  } finally { await world.close(); await fw.close(); }
});

// ---------- mold ----------

const qa = (persona_id, answer, n) => ({ persona_id, answer, n });

test('mold: classify sends return and refund requests to the kit and anything else to custom', () => {
  assert.equal(classify(S.REQUEST_TEXT), 'refund-desk');
  assert.equal(classify('We need a booking calendar for our climbing gym.'), 'custom');
});

test('mold: tagged rules are split by id, untagged answers by rule-like sentences', () => {
  const t = ruleStatements('R1 Return window: 30 days. R2 Late returns: day 31 to day 60 get credit.');
  assert.deepEqual(t.map(x => x.id), ['R1', 'R2']);
  assert.match(t[1].text, /^Late returns/);
  const u = ruleStatements('Thanks for asking. Refunds above $250 always need approval. Have a nice day.');
  assert.deepEqual(u.map(x => x.text), ['Refunds above $250 always need approval.']);
});

test('mold: stated values carry their source; unstated ones are marked defaults with a reason', () => {
  const m = buildMold({ productId: 'p', order: { order_id: 'o', run_id: 'r', client_name: 'Halden Trail', request_text: S.REQUEST_TEXT }, discovery: { people: [], qa: [
    qa('tomas', 'R10 Approval: any single refund or credit above $250 waits for approval in #refund-approvals.', 3),
    qa('ivy', 'Replies are plain and short and sign "Halden Trail Support".', 9),
  ] } });
  assert.equal(m.parameters.approval_limit_cents.value, 25000);
  assert.equal(m.parameters.approval_limit_cents.default, false);
  assert.deepEqual(m.parameters.approval_limit_cents.source, { persona_id: 'tomas', question: 3 });
  assert.equal(m.parameters.approval_channel.value, '#refund-approvals');
  assert.equal(m.parameters.signature.value, 'Halden Trail Support');
  assert.equal(m.parameters.window_days.default, true);
  assert.equal(m.parameters.window_days.value, DEFAULT_RULESET.window_days);
  assert.ok(m.parameters.window_days.reason.length > 10);
  assert.ok(m.rules.some(r => r.id === 'R10' && r.source.persona_id === 'tomas'));
  assert.ok(m.decisions.every(d => typeof d.default === 'boolean' && d.reason));
});

test('mold: renderParams turns each change into a new ruleset that starts at its effective time and keeps earlier values', () => {
  const m = buildMold({ productId: 'p', order: { order_id: 'o', run_id: 'r', client_name: 'X', request_text: S.REQUEST_TEXT }, discovery: { qa: [] } });
  const m2 = applyChange(m, { order: { order_id: 'c1', request_text: 'fee', virtual_now: '2026-12-15T00:00:00Z' }, parsed: { patch: { label_fee_cents: 1000 }, understood: [], not_understood: [] } });
  const m3 = applyChange(m2, { order: { order_id: 'c2', request_text: 'limit', virtual_now: '2026-12-16T00:00:00Z' }, parsed: { patch: { approval_limit_cents: 10000 }, understood: [], not_understood: [] } });
  const p = renderParams(m3);
  assert.equal(p.mold_version, 3);
  assert.deepEqual(p.rulesets.map(r => r.id), ['v1', 'v2', 'v3']);
  assert.equal(p.rulesets[0].effective_from, null);
  assert.equal(p.rulesets[1].label_fee_cents, 1000);
  assert.equal(p.rulesets[2].label_fee_cents, 1000, 'the second change keeps the first');
  assert.equal(p.rulesets[2].approval_limit_cents, 10000);
  assert.equal(p.rulesets[1].approval_limit_cents, DEFAULT_RULESET.approval_limit_cents);
  assert.equal(m.version, 1, 'applyChange does not modify the old mold');
  assert.deepEqual(m3.changes.map(c => c.order_id), ['c1', 'c2']);
});

// ---------- change orders ----------

test('change: other wordings, and sentences with numbers it cannot map are reported, not guessed', () => {
  const a = parseChange('Effective today customers have 45 days for a full refund. The label fee goes up to $10.00. Incomplete returns get a 20% deduction.');
  assert.deepEqual(a.patch, { window_days: 45, label_fee_cents: 1000, incomplete_deduction: 0.2 });
  assert.deepEqual(a.not_understood, []);
  const b = parseChange('Customers with more than 5 returns go to Rosa. Everything else stays the same.');
  assert.deepEqual(b.patch, {});
  assert.deepEqual(b.not_understood, ['Customers with more than 5 returns go to Rosa.']);
});

test('change: a model fills only what the patterns missed and cannot override a parsed value', async () => {
  const text = 'The approval limit drops to $150. Customers with more than 5 returns go to Rosa.';
  let asked = '';
  const gateway = { available: () => true, json: async ({ prompt }) => { asked = prompt; return { value: { patch: { approval_limit_cents: 99999999, handoff_returns_over: 5 } }, tokens_in: 1, tokens_out: 1, cost_usd: 0 }; } };
  const r = await parseChangeWithModel(text, gateway);
  assert.equal(r.patch.approval_limit_cents, 15000);
  assert.equal(r.patch.handoff_returns_over, 5);
  assert.match(asked, /more than 5 returns/);
  assert.doesNotMatch(asked, /\$150/, 'only the sentences it did not understand are sent');
  const off = await parseChangeWithModel(text, { available: () => false });
  assert.deepEqual(off.patch, { approval_limit_cents: 15000 });
  const broken = await parseChangeWithModel(text, { available: () => true, json: async () => { throw new Error('gateway down'); } });
  assert.equal(broken.patch.approval_limit_cents, 15000);
  assert.equal(broken.model_error, 'gateway down');
});

// ---------- orders ----------

function orders() {
  const workdir = tmp();
  const o = new Orders({ cfg: { root: ROOT, workdir, recordsDir: workdir }, store: new Store(path.join(workdir, 'state')), deployer: {}, ledger: {}, gate: {} });
  o.started = [];
  o.start = (id) => { o.started.push(id); };
  return o;
}
const newOrder = (order_id, run_id = 'run-1') => ({ order_id, run_id, kind: 'new_product', client_name: 'Halden Trail', request_text: S.REQUEST_TEXT });

test('orders: the same order_id twice, even at once, is one order and starts once', async () => {
  const o = orders();
  const acks = await Promise.all([o.submit(newOrder('A')), o.submit(newOrder('A')), o.submit(newOrder('A'))]);
  await new Promise(r => setImmediate(r));
  assert.equal(o.started.length, 1);
  assert.ok(acks.every(a => a.accepted && a.product_id === acks[0].product_id));
  const later = await o.submit(newOrder('A'));
  assert.deepEqual(later, acks[0], 'the same order_id later gives exactly the first answer');
  assert.match(acks[0].product_id, /^halden-trail-[0-9a-f]{6}$/);
  assert.deepEqual(await o.status('A'), { state: 'queued', note: 'queued' }, 'no null fields');
});

test('orders: the same order_id from a new run is a new order (Sim Hours reuses order ids)', async () => {
  const o = orders();
  const a1 = await o.submit(newOrder('halden-order-1', 'run-1'));
  const a2 = await o.submit(newOrder('halden-order-1', 'run-2'));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(o.started, ['halden-order-1', 'halden-order-1']);
  assert.notEqual(a2.product_id, a1.product_id);
  assert.deepEqual(await o.submit(newOrder('halden-order-1', 'run-2')), a2, 'a resend within the run is still one order');
});

test('orders: a change is accepted (its failure shows in order_status); an unknown kind and a missing order_id are refused', async () => {
  const o = orders();
  const c = await o.submit({ order_id: 'C', kind: 'change', product_id: 'nope', request_text: 'x' });
  assert.equal(c.accepted, true);
  assert.deepEqual(await o.submit({ order_id: 'C', kind: 'change', product_id: 'nope', request_text: 'x' }), c, 'same answer when sent again');
  assert.equal((await o.submit({ order_id: 'K', kind: 'rebuild', request_text: 'x' })).accepted, false);
  assert.equal((await o.submit({ kind: 'new_product', request_text: 'x' })).accepted, false);
  assert.equal((await o.status('never-sent')).state, 'failed');
  await new Promise(r => setImmediate(r));
  assert.equal(o.started.length, 1, 'only the change started');
});

test('orders: a change for a known product is accepted and keeps the product id', async () => {
  const o = orders();
  await o.store.put('products', 'halden-trail-abc123', { product_id: 'halden-trail-abc123' });
  const c = await o.submit({ order_id: 'C2', kind: 'change', product_id: 'halden-trail-abc123', request_text: S.CHANGE_TEXT });
  assert.equal(c.accepted, true);
  assert.equal(c.product_id, 'halden-trail-abc123');
});

test('orders: the kill switch stops a run by id or all runs', () => {
  const o = orders();
  const dir = path.join(o.cfg.workdir, 'state', 'kill');
  assert.equal(o.killed('run-1'), false);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'run-1'), 'x');
  assert.equal(o.killed('run-1'), true);
  assert.equal(o.killed('run-2'), false);
  fs.writeFileSync(path.join(dir, 'ALL'), 'x');
  assert.equal(o.killed('run-2'), true);
  assert.throws(() => o.stage({ run_id: 'run-2', product_id: 'p' }, 'analyse', {}, async () => {}), /kill switch/);
});

// ---------- product repo ----------

test('repo: issues are numbered, closed in place, and every commit names its issue, run, stage and ledger entry', async () => {
  const dir = tmp();
  const r = new ProductRepo({ dir: path.join(dir, 'repo'), productId: 'p1', author: { name: 'bot', email: 'bot@x.local' } });
  await r.init();
  await r.init(); // a second init leaves the repo alone
  const i1 = await r.openIssue({ title: 'Discovery and mold v1', body: 'b', runId: 'run-9' });
  const i2 = await r.openIssue({ title: 'Implement the app', body: 'b', runId: 'run-9' });
  assert.equal(i1.number, 1); assert.equal(i2.number, 2);
  assert.equal(i1.file, path.join('issues', '0001-discovery-and-mold-v1.md'));
  await r.closeIssue(1, 'done');
  assert.match(fs.readFileSync(path.join(r.dir, i1.file), 'utf8'), /^state: closed$/m);
  assert.match(fs.readFileSync(path.join(r.dir, i2.file), 'utf8'), /^state: open$/m);
  const sha = await r.commit({ title: 'Write mold v1', issue: 1, runId: 'run-9', ledgerId: 'L1', stage: 'analyse' });
  const msg = await r.git('log', '-1', '--format=%B');
  assert.match(msg, /^Write mold v1 \(#1, run run-9\)/);
  for (const l of ['Issue: #1', 'Run: run-9', 'Stage: analyse', 'Ledger: L1']) assert.ok(msg.includes(l), l);
  assert.equal(await r.git('log', '-1', '--format=%an'), 'bot');
  assert.match(sha, /^[0-9a-f]{40}$/);
});

test('repo: a product folder inside another git repo gets its own repo, and Windows remote paths keep their drive letter', async () => {
  const dir = tmp();
  execFileSync('git', ['init', '-q', dir]); // stands in for the harness's own clone
  const inner = path.join(dir, 'data', 'products', 'p1');
  const r = new ProductRepo({ dir: inner, productId: 'p1', author: { name: 'bot', email: 'bot@x.local' } });
  await r.init();
  assert.equal(fs.realpathSync(await r.git('rev-parse', '--show-toplevel')), fs.realpathSync(inner));
  await r.commit({ title: 't', issue: 1, runId: 'r', ledgerId: 'L', stage: 's' });
  assert.throws(() => execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { stdio: 'pipe' })); // nothing landed in the outer repo
  const mk = (remote) => new ProductRepo({ dir: '/x', productId: 'p1', author: { name: 'b', email: 'b@x' }, remote });
  assert.equal(mk('C:\\repos\\fixed.git').publicUrl(), 'C:\\repos\\fixed.git');
});

test('replacement: only a real out-of-stock answer counts, not a key name or a negation', () => {
  for (const r of [{ ok: false, status: 'out_of_stock' }, { out_of_stock: true }, { in_stock: false }, { error: 'payments_replacement: item is out of stock' }, { text: 'Out of stock' }, { status: 'unavailable' }])
    assert.equal(isOutOfStock(r), true, JSON.stringify(r));
  for (const r of [null, {}, { ok: true, status: 'created' }, { replacement_id: 'rp_1', out_of_stock: false }, { status: 'shipped', note: 'was out of stock last week' }, { message: 'Replacement sent; the item is not out of stock' }, { in_stock: true, message: 'out of stock elsewhere' }, { ok: true, text: 'out of stock in blue, sent green' }])
    assert.equal(isOutOfStock(r), false, JSON.stringify(r));
});

test('repo: remote addresses, credentials kept out of the public address, push to a real remote, export without .git', async () => {
  const mk = (remote) => new ProductRepo({ dir: '/x', productId: 'p1', author: { name: 'b', email: 'b@x' }, remote });
  assert.equal(mk('').remoteUrl(), '');
  assert.equal(mk('https://git.example/{repo}.git').remoteUrl(), 'https://git.example/p1.git');
  assert.equal(mk('https://git.example/org/').remoteUrl(), 'https://git.example/org/p1.git');
  assert.equal(mk('https://git.example/org/fixed.git').remoteUrl(), 'https://git.example/org/fixed.git');
  const pub = mk('https://bot:ghp_secret@github.com/org/{repo}.git').publicUrl();
  assert.equal(pub, 'https://github.com/org/p1');
  assert.doesNotMatch(pub, /secret|bot@/);

  const dir = tmp();
  const bare = path.join(dir, 'remote.git');
  execFileSync('git', ['init', '-q', '--bare', bare]);
  const r = new ProductRepo({ dir: path.join(dir, 'repo'), productId: 'p1', author: { name: 'bot', email: 'bot@x.local' }, remote: bare });
  await r.init();
  fs.mkdirSync(path.join(r.dir, 'node_modules'));
  fs.writeFileSync(path.join(r.dir, 'a.txt'), 'hi');
  const sha = await r.commit({ title: 't', issue: 1, runId: 'r', ledgerId: 'L', stage: 's' });
  assert.deepEqual(await r.push(), { pushed: true, url: bare });
  assert.equal(execFileSync('git', ['--git-dir', bare, 'rev-parse', 'main']).toString().trim(), sha);
  assert.deepEqual(await mk('').push(), { pushed: false, reason: 'no git remote configured' });
  const out = path.join(dir, 'export');
  await r.exportTo(out);
  assert.ok(fs.existsSync(path.join(out, 'a.txt')));
  assert.equal(fs.existsSync(path.join(out, '.git')), false);
  assert.equal(fs.existsSync(path.join(out, 'node_modules')), false);
});

// ---------- gate ----------

async function stubExaminer(verdict) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', c => b += c); req.on('end', () => {
      seen.push({ path: req.url, auth: req.headers.authorization, body: JSON.parse(b || '{}') });
      const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (req.url === '/prepare') return send(200, { session: 's1', world_url: 'http://world.local/mcp', world_token: 'exam-app' });
      if (req.url === '/verdict') return typeof verdict === 'function' ? verdict(send) : send(200, verdict);
      if (req.url === '/close') return send(200, { ok: true });
      send(404, { error: 'no' });
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}`, seen, close: () => srv.close() };
}

test('gate: the candidate runs against the examiner\'s world, the verdict is recorded, and failures are listed', async () => {
  const ex = await stubExaminer({ pass: false, total: 3, failed: 1, rules: ['R1'], repeats: 3, suite: 'halden', ms: 5, results: [{ id: 'a', status: 'pass' }, { id: 'b', status: 'fail', rules: ['R6'], fails: ['overpaid'] }, { id: 'c', status: 'not_applicable' }] });
  const dir = tmp();
  let env, stopped = false;
  const deployer = { startCandidate: async (pid, v, d, e) => { env = e; return { url: 'http://cand.local', stop: () => { stopped = true; } }; } };
  const gate = new Gate({ examinerUrl: ex.url, examinerToken: 'tok', deployer, recordsDir: dir });
  try {
    const rec = await gate.evaluate({ productId: 'p1', version: 'v1', kind: 'refund-desk', mold: {}, dir: '/d' });
    assert.equal(rec.released, false);
    assert.deepEqual(rec.failures, [{ id: 'b', rules: ['R6'], fails: ['overpaid'] }]);
    assert.deepEqual(rec.not_applicable, ['c']);
    assert.equal(env.WORLD_MCP_URL, 'http://world.local/mcp');
    assert.equal(env.WORLD_TOKEN, 'exam-app');
    assert.equal(stopped, true);
    assert.ok(ex.seen.every(s => s.auth === 'Bearer tok'));
    assert.equal(ex.seen.find(s => s.path === '/verdict').body.app_url, 'http://cand.local');
    assert.ok(ex.seen.some(s => s.path === '/close'));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'gate', 'p1', 'v1.json'), 'utf8')).failures, rec.failures);
  } finally { ex.close(); }
});

test('gate: when the examiner errors, nothing is released, the candidate stops and the session is closed', async () => {
  const ex = await stubExaminer((send) => send(500, { error: 'checks crashed' }));
  let stopped = false;
  const gate = new Gate({ examinerUrl: ex.url, examinerToken: 'tok', deployer: { startCandidate: async () => ({ url: 'http://c', stop: () => { stopped = true; } }) }, recordsDir: tmp() });
  try {
    await assert.rejects(gate.evaluate({ productId: 'p1', version: 'v2', kind: 'refund-desk', mold: {}, dir: '/d' }), /examiner \/verdict: checks crashed/);
    assert.equal(stopped, true);
    assert.ok(ex.seen.some(s => s.path === '/close'));
  } finally { ex.close(); }
});

test('repo: a failed push does not leak the token in the remote URL', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leak-'));
  const repo = new ProductRepo({ dir, productId: 'p', author: { name: 'bot', email: 'b@x' }, remote: 'https://bot:SECRET123@127.0.0.1:1/{repo}.git' });
  await repo.init();
  await repo.commit({ title: 't', issue: 1, runId: 'r', ledgerId: 'l', stage: 's' });
  const r = await repo.push();
  assert.equal(r.pushed, false);
  assert.ok(!r.reason.includes('SECRET123'), r.reason);
});
