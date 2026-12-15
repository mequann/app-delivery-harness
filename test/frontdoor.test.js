// The front door over real HTTP: signed MCP calls, refusals, the kill switch,
// and the traffic channel's edge cases.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startHarness } from '../src/server.js';
import { sign } from '../src/frontdoor/auth.js';
import { TrafficChannel } from '../src/traffic/channel.js';
import { Store } from '../kits/runtime/lib/store.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'trp2-fd-'));
const SECRET = 'front-door-secret';

async function harness() {
  const dir = tmp();
  const h = await startHarness({ port: 0, host: '127.0.0.1', secret: SECRET, workdir: dir, recordsDir: dir, spawnExaminer: false, examinerUrl: 'http://127.0.0.1:9', log: () => {} });
  const base = `http://127.0.0.1:${h.port}`;
  let n = 0;
  const post = (p, obj, { secret = SECRET, t, raw } = {}) => {
    const body = raw ?? JSON.stringify(obj);
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...sign(secret, body, t ? { t } : {}) };
    return fetch(base + p, { method: 'POST', headers, body });
  };
  const rpc = async (method, params) => (await (await post('/mcp', { jsonrpc: '2.0', id: ++n, method, params })).json());
  const tool = async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result;
  return { h, dir, base, post, rpc, tool };
}

test('front door: health is open; every other call needs a fresh Standard Webhooks signature over the exact body', async () => {
  const f = await harness();
  try {
    assert.equal((await fetch(`${f.base}/health`)).status, 200);
    const ok = await f.post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.equal(ok.status, 200);
    assert.deepEqual((await ok.json()).result.tools.map(t => t.name), ['describe', 'submit_order', 'order_status', 'deliver']);
    assert.equal((await f.post('/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' }, { secret: 'wrong' })).status, 401);
    assert.equal((await f.post('/mcp', { jsonrpc: '2.0', id: 3, method: 'tools/list' }, { t: Math.floor(Date.now() / 1000) - 600 })).status, 401);
    const body = JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/list' });
    const tampered = await fetch(`${f.base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...sign(SECRET, body) }, body: body.replace('tools/list', 'tools/call') });
    assert.equal(tampered.status, 401);
    const unsigned = await fetch(`${f.base}/admin/kill`, { method: 'POST', body: '{"all":true}' });
    assert.equal(unsigned.status, 401);
    assert.equal(fs.existsSync(path.join(f.dir, 'state', 'kill', 'ALL')), false, 'an unsigned kill does nothing');
  } finally { await f.h.close(); }
});

test('front door: describe, unknown tool, bad body, and the order tools', async () => {
  const f = await harness();
  try {
    const d = (await f.tool('describe')).structuredContent;
    assert.equal(d.contract_version, '1');
    assert.ok(d.harnesses.length >= 2 && d.harnesses.every(x => typeof x === 'string' && x.length > 1));
    assert.ok(d.models.every(x => typeof x === 'string'));
    const unknown = await f.tool('teleport');
    assert.equal(unknown.isError, true);
    assert.match(unknown.content[0].text, /unknown tool teleport/);
    const bad = await f.post('/mcp', null, { raw: '{"jsonrpc":' });
    assert.equal(bad.status, 400);
    assert.equal((await fetch(`${f.base}/health`)).status, 200, 'still up after a bad body');
    const st = (await f.tool('order_status', { order_id: 'never' })).structuredContent;
    assert.equal(st.state, 'failed');
    const ch = (await f.tool('submit_order', { order_id: 'c1', kind: 'change', product_id: 'nope', request_text: 'x' })).structuredContent;
    assert.equal(ch.accepted, true, 'a change is accepted; order_status reports it failed');
    const live = (await f.tool('deliver', { product_id: 'not-live', request_id: 'q1', kind: 'ticket.created', payload: {} }));
    assert.equal(live.isError, undefined, 'no tool error for a product with no live version');
    assert.equal(live.structuredContent.status, 'rejected');
    const del = (await f.tool('deliver', { product_id: 'p', kind: 'ticket.created' })).structuredContent;
    assert.equal(del.status, 'rejected');
  } finally { await f.h.close(); }
});

test('front door: kill and unkill by run id or for all runs', async () => {
  const f = await harness();
  const kill = path.join(f.dir, 'state', 'kill');
  try {
    assert.deepEqual((await (await f.post('/admin/kill', { run_id: 'run-7' })).json()).killed, ['run-7']);
    assert.equal(f.h.orders.killed('run-7'), true);
    assert.equal(f.h.orders.killed('run-8'), false);
    await f.post('/admin/kill', { all: true });
    assert.equal(f.h.orders.killed('run-8'), true);
    await f.post('/admin/unkill', { all: true });
    await f.post('/admin/unkill', { run_id: 'run-7' });
    assert.deepEqual(fs.readdirSync(kill), []);
    assert.equal((await f.post('/admin/kill', {})).status, 400);
    const sneaky = await f.post('/admin/kill', { run_id: '../../evil' });
    assert.equal(sneaky.status, 200);
    assert.deepEqual(fs.readdirSync(kill), ['.._.._evil'], 'a path in run_id stays inside the kill folder');
    for (const dots of ['.', '..']) assert.equal((await f.post('/admin/unkill', { run_id: dots })).status, 400, `run_id "${dots}" is refused`);
    assert.ok(fs.existsSync(path.join(f.dir, 'state')), 'state folder untouched');
  } finally { await f.h.close(); }
});

test('traffic channel: a failed attempt is not stored, so the retry with the same request_id gets a fresh try', async () => {
  const dir = tmp();
  let n = 0;
  const deployer = { live: () => ({}), forward: async () => { n++; if (n === 1) throw new Error('app crashed'); return { version: 'v2', body: { status: 'weird', summary: 'x'.repeat(2000) } }; } };
  const ch = new TrafficChannel({ deployer, store: new Store(path.join(dir, 'state')), recordsDir: dir, runOf: async () => null });
  const args = { product_id: 'p', request_id: 'r1', kind: 'ticket.created', payload: {} };
  await assert.rejects(ch.deliver(args), /app crashed/);
  const r = await ch.deliver(args);
  assert.equal(n, 2);
  assert.equal(r.status, 'handled', 'an unknown status from the app is reported as handled');
  assert.equal(r.summary.length, 1000, 'summary is capped');
  assert.equal(r.served_by_version, 'v2');
  const recs = fs.readFileSync(path.join(dir, 'deliveries', 'unknown-run.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(recs.map(x => x.status), ['error', 'handled']);
});
