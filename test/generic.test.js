// The generic path: any client, not only returns. Routing by the world's
// tools, the model-built mold, adaptive discovery, generic change orders, the
// runtime kit's guarantees, and the coding agent's loop.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { verify } from '../src/frontdoor/auth.js';
import { classify, buildMold, enrichMold } from '../src/factory/mold.js';
import { parseChangeGeneric, applyChange } from '../src/factory/change.js';
import { discover } from '../src/factory/discovery.js';
import { coder } from '../src/builders/coder.js';
import { rulesetAt, approvalLimit, guardWorld, createApp, GuardError } from '../kits/runtime/lib/app-kit.js';
import { WorldClient } from '../kits/runtime/lib/world.js';
import { startFakeWorld } from '../sim/fake-world.js';
import { HaldenWorld } from '../sim/world-model.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'trp2-gen-'));
const fakeGateway = (json, complete) => ({ available: () => true, json: async (o) => ({ value: await json(o), model: 'fake', tokens_in: 1, tokens_out: 1, cost_usd: 0 }), complete });

test('front door: the X-SimHours-Signature scheme from the brief is accepted too', () => {
  const secret = 'whsec_' + Buffer.from('k3y').toString('base64');
  const body = '{"a":1}';
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  assert.equal(verify({ secret, headers: { authorization: `Bearer ${secret}`, 'x-simhours-signature': `t=${t},v1=${v1}` }, rawBody: body }).ok, true);
  assert.equal(verify({ secret, headers: { 'x-simhours-signature': `t=${t},v1=${v1}` }, rawBody: '{"a":2}' }).ok, false, 'tampered body');
  assert.equal(verify({ secret, headers: { authorization: 'Bearer nope', 'x-simhours-signature': `t=${t},v1=${v1}` }, rawBody: body }).ok, false, 'wrong bearer');
  assert.equal(verify({ secret, headers: { 'x-simhours-signature': `t=${t - 3600},v1=${v1}` }, rawBody: body }).ok, false, 'stale');
});

test('routing: the refund kit only when the request is about returns AND the world has its services', () => {
  const kit = ['helpdesk_get_ticket', 'payments_get_order', 'payments_refund'];
  assert.equal(classify('We need help with refunds and returns.', kit), 'refund-desk');
  assert.equal(classify('Our clinic books appointments; late cancellations get a refund of the deposit.', ['calendar_book', 'payments_charge', 'payments_refund']), 'custom');
  assert.equal(classify('Schedule cleaning crews for our offices.', kit), 'custom');
});

test('mold: the model writes rules, parameters, delivery kinds and approvals from everything discovery found', async () => {
  const order = { order_id: 'o', run_id: 'r', client_name: 'Peak Clinic', request_text: 'Book and remind patients; charge no-show fees.' };
  const disc = { people: [], brief: { kinds: ['booking.requested', 'schedule.reminders'] }, view: {}, qa: [{ n: 1, persona_id: 'ana', role: 'ops', question: 'rules?', answer: 'A no-show is charged $40. Fees over $100 need Ana.' }] };
  const base = buildMold({ productId: 'p', order, discovery: disc, kind: 'custom' });
  let seen = '';
  const gw = fakeGateway(async ({ prompt }) => { seen = prompt; return { summary: 'Books visits.', rules: [{ id: 'R1', text: 'A no-show is charged $40.', source: { persona_id: 'ana', question: 1 } }], parameters: { no_show_fee: { value: 40, unit: 'USD', default: false, source: { persona_id: 'ana', question: 1 } }, reminder_hours: { value: 24, default: true, reason: 'nobody said' } }, delivery_kinds: [{ kind: 'schedule.reminders', what: 'send reminders', payload_example: {} }], approval: { limit: 100 }, money_tools: ['payments_charge'] }; });
  const m = await enrichMold(base, { gateway: gw, discovery: disc, tools: [{ name: 'payments_charge', inputSchema: { properties: { amount: {} } } }] });
  assert.match(seen, /booking\.requested/, 'the brief reaches the model');
  assert.match(seen, /payments_charge/, 'the tools reach the model');
  assert.equal(m.rules[0].text, 'A no-show is charged $40.');
  assert.equal(m.parameters.no_show_fee.value, 40);
  assert.equal(m.parameters.reminder_hours.default, true, 'defaults stay marked');
  assert.equal(m.delivery_kinds[0].kind, 'schedule.reminders');
  const broken = await enrichMold(base, { gateway: fakeGateway(async () => { throw new Error('down'); }), discovery: disc });
  assert.deepEqual(broken.rules, base.rules, 'a failed model call keeps the pattern-built mold');
  assert.match(broken.mold_model_error, /down/);
});

test('discovery: with a model, the interview adapts round by round and stops when nothing is left', async () => {
  const fw = await startFakeWorld({ world: new HaldenWorld() });
  const world = new WorldClient({ url: fw.url, token: fw.world.factoryToken, retryBudgetMs: 3000 });
  const dir = tmp();
  let rounds = 0;
  const gw = fakeGateway(async ({ prompt }) => {
    rounds++;
    if (rounds === 1) { assert.match(prompt, /Interview so far/); return [{ persona_id: 'tomas', question: 'What exactly is the approval limit?', why: 'numbers' }, { persona_id: 'nobody', question: 'x' }]; }
    return [];
  });
  try {
    const d = await discover({ world, order: { order_id: 'o1', run_id: 'r', client_name: 'X', request_text: 'anything' }, productId: 'p', recordsDir: dir, gateway: gw });
    assert.equal(rounds, 2, 'stops when the model has nothing left to ask');
    assert.ok(d.qa.some(q => q.asked_by === 'model' && q.persona_id === 'tomas'), 'the planned question went to the right person');
    assert.ok(!d.qa.some(q => q.persona_id === 'nobody'), 'questions to unknown people are dropped');
    assert.ok(d.qa.length <= 60);
  } finally { await world.close(); await fw.close(); }
});

test('change orders for any client: the model patches rules and parameters, applied from the effective time', async () => {
  const mold = { version: 1, decisions: [], rules: [{ id: 'R1', text: 'No-show fee $40.' }, { id: 'R2', text: 'Remind 24h before.' }], parameters: { no_show_fee: { value: 40 }, approval_limit_usd: { value: 100 } }, changes: [] };
  const gw = fakeGateway(async () => ({ parameters: { no_show_fee: 55 }, rules_change: [{ id: 'R1', text: 'No-show fee $55.' }], rules_add: [{ id: 'R3', text: 'Weekend visits need a deposit.' }], rules_remove: ['R2'], understood: ['fee goes to $55'] }));
  const parsed = await parseChangeGeneric('The no-show fee goes to $55, drop reminders, weekend visits need a deposit.', mold, gw);
  const next = applyChange(mold, { order: { order_id: 'c1', virtual_now: '2026-12-18T12:00:00Z' }, parsed });
  const before = rulesetAt(next, '2026-12-18T11:00:00Z');
  const after = rulesetAt(next, '2026-12-18T13:00:00Z');
  assert.equal(before.parameters.no_show_fee, 40, 'work opened before the change keeps the old rules');
  assert.deepEqual(before.rules.map(r => r.id), ['R1', 'R2']);
  assert.equal(after.parameters.no_show_fee, 55);
  assert.deepEqual(after.rules.map(r => r.id).sort(), ['R1', 'R3']);
  assert.equal(after.rules.find(r => r.id === 'R1').text, 'No-show fee $55.');
  assert.equal(approvalLimit(after.parameters), 100);
  assert.equal(approvalLimit({ approval_limit_cents: 15000 }), 150);
  const off = await parseChangeGeneric('x', mold, { available: () => false });
  assert.deepEqual(off.patch.parameters, {}, 'no model: nothing is changed, the text is kept as not understood');
});

test('runtime kit: idempotency keys are added from the business object, and money over the limit needs an approval', async () => {
  const calls = [];
  const fake = { tools: async () => [], has: async () => true, tool: async (n) => ({ name: n, inputSchema: { properties: { amount: {}, idempotency_key: {} } } }), call: async (n, a) => { calls.push([n, a]); return { ok: true }; } };
  const w = guardWorld(fake, { mold: { parameters: { approval_limit_usd: { value: 150 } }, changes: [] }, productId: 'p1' });
  await w.call('payments_refund', { amount: 100 }, { key: 'ticket-7:line-1:refund' });
  assert.equal(calls[0][1].idempotency_key, 'p1:payments_refund:ticket-7:line-1:refund');
  await w.call('payments_refund', { amount: 100 });
  await w.call('payments_refund', { amount: 100 });
  assert.equal(calls[1][1].idempotency_key, calls[2][1].idempotency_key, 'same arguments, same key');
  await assert.rejects(w.call('payments_refund', { amount: 412 }), GuardError);
  await w.call('payments_refund', { amount: 412 }, { approved: true });
  await w.call('payments_refund', { amount: 412, approval_id: 'ap1' });
  await w.call('teamchat_request_approval', { amount: 412 });
  assert.equal(calls.length, 6, 'only the unapproved payment was refused');
});

test('runtime kit app: the same delivery gets the same answer once; a slow one is deferred, then finished', async () => {
  const dir = tmp();
  let n = 0;
  const server = await createApp({
    mold: { product_id: 'p', rules: [], parameters: {}, changes: [] }, deadlineMs: 1000,
    env: { PORT: '0', STATE_DIR: dir, VERSION: 't' },
    handlers: { 'ticket.created': async () => { n++; return { status: 'handled', summary: `done ${n}` }; }, 'schedule.*': async () => { await new Promise(r => setTimeout(r, 1500)); return { status: 'handled', summary: 'report sent' }; } },
  });
  const url = `http://127.0.0.1:${server.address().port}/deliver`;
  const post = (b) => fetch(url, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json());
  try {
    const a = await post({ request_id: '1', kind: 'ticket.created', payload: { ticket_id: 'T1' } });
    const b = await post({ request_id: '2', kind: 'ticket.created', payload: { ticket_id: 'T1' } });
    assert.deepEqual(a, b); assert.equal(n, 1, 'acted on once');
    const s1 = await post({ request_id: '3', kind: 'schedule.nightly', payload: { job_id: 'J1' } });
    assert.equal(s1.status, 'deferred', 'answered before the deadline');
    await new Promise(r => setTimeout(r, 800));
    const s2 = await post({ request_id: '4', kind: 'schedule.nightly', payload: { job_id: 'J1' } });
    assert.equal(s2.summary, 'report sent', 'finished in the background and remembered');
    assert.equal((await post({ request_id: '5', kind: 'unknown', payload: {} })).status, 'rejected');
  } finally { server.close(); }
});

test('coding agent: works in the repo with file tools, runs the app, and finishes only when its own test passes', async () => {
  const repoDir = path.join(tmp(), 'repo');
  const app = `import fs from 'node:fs';\nimport { createApp } from '../lib/app-kit.js';\nconst mold = JSON.parse(fs.readFileSync(new URL('./mold.json', import.meta.url)));\nawait createApp({ mold, handlers: { '*': async (ctx) => ({ status: 'handled', summary: 'ok ' + ctx.d.kind }) } });\n`;
  const script = [
    { action: 'finish', notes: 'too early' },
    { action: 'read_file', path: 'lib/app-kit.js' },
    { action: 'write_file', path: '../escape.js', content: 'x' },
    { cutOff: '{"action":"write_file","path":"app/server.js","content":"import fs' },
    { action: 'write_file', path: 'app/server.js', content: app.slice(0, 60) },
    { action: 'append_file', path: 'app/server.js', content: app.slice(60) },
    { action: 'run_tests' },
    { action: 'finish', notes: 'built' },
  ];
  const results = [];
  const gw = { available: () => true, complete: async ({ messages, maxTokens }) => { results.push(messages.at(-1).content); const s = script.shift(); return s.cutOff ? { text: s.cutOff, model: 'fake', tokens_in: 1, tokens_out: maxTokens, cost_usd: 0 } : { text: JSON.stringify(s), model: 'fake', tokens_in: 1, tokens_out: 1, cost_usd: 0 }; } };
  const mold = { product_id: 'p', client: 'C', rules: [], parameters: {}, changes: [], delivery_kinds: [{ kind: 'schedule.nightly', payload_example: {} }] };
  const out = await coder({ gateway: gw, model: 'm', mold, tools: [], repoDir, root: ROOT, practice: null });
  assert.equal(out.notes, 'built');
  assert.match(results[1], /Not finished|exited|SYNTAX|health/, 'finishing before the app works is refused');
  assert.match(results[2], /createApp/, 'it can read the runtime kit');
  assert.match(results[3], /refused/, 'writes outside app/ are refused');
  assert.match(results[4], /cut off[\s\S]*append_file/, 'a reply cut off at the output limit is explained, not just refused');
  assert.match(results[7], /PASSED[\s\S]*schedule\.nightly -> HTTP 200/, 'the smoke test sends each delivery kind');
  assert.ok(!fs.existsSync(path.join(repoDir, '..', 'escape.js')));
});

test('fallback agent: boots on the runtime kit and, with no model, defers to a person instead of guessing', async () => {
  const { renderKit } = await import('../src/builders/kit-render.js');
  const { linkModules, freePort } = await import('../src/deploy/deployer.js');
  const { spawn } = await import('node:child_process');
  const repoDir = path.join(tmp(), 'repo');
  await renderKit({ kit: 'agent-runtime', root: ROOT, repoDir, mold: { product_id: 'p', client: 'C', rules: [{ id: 'R1', text: 'x' }], parameters: {}, decisions: [], changes: [] }, version: 'v1' });
  await linkModules(repoDir, ROOT);
  const port = await freePort();
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/MODEL_|SIMHOURS_/.test(k)));
  const child = spawn(process.execPath, ['app/server.js'], { cwd: repoDir, env: { ...env, PORT: String(port), STATE_DIR: path.join(repoDir, '.state') }, stdio: 'ignore' });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) { await new Promise(r => setTimeout(r, 250)); up = await fetch(`http://127.0.0.1:${port}/health`).then(r => r.ok, () => false); }
    assert.ok(up, 'health answers');
    const r = await fetch(`http://127.0.0.1:${port}/deliver`, { method: 'POST', body: JSON.stringify({ request_id: '1', kind: 'ticket.created', payload: { ticket_id: 'T1' } }) }).then(x => x.json());
    assert.equal(r.status, 'deferred'); assert.match(r.summary, /No model/);
  } finally { child.kill(); }
});

test('GitHub App: the sign-in JWT is RS256 and verifies with the App key; repo addresses never carry the credential', async () => {
  const { appJwt, githubToken, ProductRepo } = await import('../src/factory/repo.js');
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwt = appJwt('123', privateKey.export({ type: 'pkcs1', format: 'pem' }), 1000);
  const [h, b, sig] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'RS256', typ: 'JWT' });
  assert.deepEqual(JSON.parse(Buffer.from(b, 'base64url')), { iat: 940, exp: 1540, iss: '123' });
  assert.ok(crypto.createVerify('RSA-SHA256').update(`${h}.${b}`).verify(publicKey, Buffer.from(sig, 'base64url')));
  assert.equal(await githubToken({ token: 'tok' }), 'tok', 'without an App the token is used as is');
  const r = new ProductRepo({ dir: '/x', productId: 'p1', author: { name: 'b', email: 'b@x' }, github: { appId: '123', appKey: 'k', owner: 'org' } });
  assert.equal(r.publicUrl(), 'https://github.com/org/p1');
});
