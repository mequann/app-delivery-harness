// The shared runtime every product app is built on: the store, the world
// client, the HTTP shell and the model gateway helpers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store, safeKey } from '../kits/runtime/lib/store.js';
import { WorldClient, WorldError, parseResult, isTransientText, resolveToolName } from '../kits/runtime/lib/world.js';
import { serveApp } from '../kits/runtime/lib/http.js';
import { Gateway, extractJson } from '../kits/runtime/lib/gateway.js';
import { startFakeWorld } from '../sim/fake-world.js';
import { HaldenWorld } from '../sim/world-model.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'trp2-rt-'));

test('store: keys with slashes or dots cannot escape the store directory, and distinct keys stay distinct', async () => {
  const dir = tmp();
  const s = new Store(dir);
  await s.put('ns', '../../evil', { a: 1 });
  await s.put('ns', '.._.._evil', { b: 2 });
  assert.deepEqual(await s.get('ns', '../../evil'), { a: 1 });
  assert.deepEqual(await s.get('ns', '.._.._evil'), { b: 2 });
  assert.equal(fs.existsSync(path.join(dir, '..', 'evil.json')), false);
  assert.notEqual(safeKey('a/b'), safeKey('a_b'));
  assert.equal(safeKey('plain-key_1.x'), 'plain-key_1.x');
  assert.equal(await s.get('ns', 'missing'), undefined);
  assert.deepEqual(await s.list('nothing-here'), []);
});

test('store: update serialises read-modify-write so no increment is lost', async () => {
  const s = new Store(tmp());
  await Promise.all(Array.from({ length: 25 }, () => s.update('c', 'n', async (cur) => { const v = (cur?.v || 0); await new Promise(r => setTimeout(r, 2)); return { v: v + 1 }; })));
  assert.equal((await s.get('c', 'n')).v, 25);
});

test('store: a stale lock left by a dead process is taken over; a live one times out', async () => {
  const dir = tmp();
  const s = new Store(dir);
  const lock = s.file('c', 'k') + '.lock';
  fs.mkdirSync(lock, { recursive: true });
  await assert.rejects(s.update('c', 'k', () => ({ v: 1 }), { timeoutMs: 200 }), /lock timeout/);
  const old = new Date(Date.now() - 60000);
  fs.utimesSync(lock, old, old);
  await s.update('c', 'k', () => ({ v: 2 }), { timeoutMs: 2000 });
  assert.equal((await s.get('c', 'k')).v, 2);
  assert.equal(fs.existsSync(lock), false, 'lock released');
});

test('world: result parsing and which errors count as transient', () => {
  assert.deepEqual(parseResult({ structuredContent: { a: 1 }, content: [{ type: 'text', text: '{"a":2}' }] }), { a: 1 });
  assert.deepEqual(parseResult({ content: [{ type: 'text', text: '{"a":2}' }] }), { a: 2 });
  assert.deepEqual(parseResult({ content: [{ type: 'text', text: 'plain words' }] }), { text: 'plain words' });
  for (const t of ['503 Service Unavailable', 'request timed out', 'fetch failed', 'ECONNRESET', '429 too many']) assert.equal(isTransientText(t), true, t);
  for (const t of ['ticket T-9 not found', '409 idempotency_key reused', 'refund exceeds the remaining amount']) assert.equal(isTransientText(t), false, t);
  assert.equal(resolveToolName('payments_refund', ['helpdesk_reply', 'billing_refund']), null, 'no guessing across services');
});

test('world client: retries 503s, does not retry a real error, and names a missing tool', async () => {
  const fw = await startFakeWorld({ world: new HaldenWorld() });
  const w = new WorldClient({ url: fw.url, token: fw.world.appToken, retryBudgetMs: 8000 });
  try {
    fw.world.live.failNext('payments_get_order', 2);
    const r = await w.call('payments_get_order', { order_id: 'HT-1001' });
    assert.equal(r.order.order_id, 'HT-1001');
    assert.equal(fw.world.live.calls.filter(c => c.name === 'payments_get_order').length, 3);

    const before = fw.world.live.calls.length;
    const e = await w.call('payments_get_order', { order_id: 'NOPE' }).catch(x => x);
    assert.ok(e instanceof WorldError);
    assert.equal(e.transient, false);
    assert.equal(fw.world.live.calls.length - before, 1, 'a not-found is asked once');

    await assert.rejects(w.call('payments_teleport', {}), /no tool like "payments_teleport"/);
    await assert.rejects(w.call('helpdesk_reply', { ticket_id: 'T-E1', body: 'x' }), /missing required idempotency_key/);

    fw.world.live.failNext('payments_get_order', 50);
    const t0 = Date.now();
    const gone = await new WorldClient({ url: fw.url, token: fw.world.appToken, retryBudgetMs: 1500 }).call('payments_get_order', { order_id: 'HT-1001' }).catch(x => x);
    assert.equal(gone.transient, true, 'the caller learns it was an outage');
    assert.ok(Date.now() - t0 < 5000, 'gives up inside its budget');
  } finally { await w.close(); await fw.close(); }
});

test('world client: a wrong token is refused, not retried', async () => {
  const fw = await startFakeWorld({ world: new HaldenWorld() });
  const w = new WorldClient({ url: fw.url, token: 'not-a-token', retryBudgetMs: 3000 });
  try {
    const e = await w.call('payments_get_order', { order_id: 'HT-1001' }).catch(x => x);
    assert.match(e.message, /401/);
    assert.equal(e.transient, false);
  } finally { await w.close(); await fw.close(); }
});

test('http shell: /health reports version and in-flight count, /deliver answers JSON, errors become 500 with a message', async () => {
  let release;
  const server = await serveApp({ port: 0, version: 'v7', onDeliver: async (d) => {
    if (d.boom) throw new Error('boom');
    if (d.wait) await new Promise(r => { release = r; });
    return { status: 'handled', summary: `got ${d.request_id}` };
  } });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const h = await (await fetch(`${base}/health`)).json();
    assert.equal(h.ok, true); assert.equal(h.version, 'v7'); assert.equal(h.inflight, 0);
    const d = await fetch(`${base}/deliver`, { method: 'POST', body: JSON.stringify({ request_id: 'r1' }) });
    assert.equal(d.status, 200); assert.equal((await d.json()).summary, 'got r1');
    const slow = fetch(`${base}/deliver`, { method: 'POST', body: JSON.stringify({ request_id: 'r2', wait: true }) });
    for (let i = 0; i < 50 && !release; i++) await new Promise(r => setTimeout(r, 10));
    assert.equal((await (await fetch(`${base}/health`)).json()).inflight, 1);
    release(); await slow;
    assert.equal((await (await fetch(`${base}/health`)).json()).inflight, 0);
    const bad = await fetch(`${base}/deliver`, { method: 'POST', body: JSON.stringify({ boom: true }) });
    assert.equal(bad.status, 500); assert.equal((await bad.json()).error, 'boom');
    const junk = await fetch(`${base}/deliver`, { method: 'POST', body: '{not json' });
    assert.equal(junk.status, 500);
    assert.equal((await (await fetch(`${base}/health`)).json()).inflight, 0, 'a bad body does not leak an in-flight count');
    assert.equal((await fetch(`${base}/nope`)).status, 404);
  } finally { server.close(); }
});

test('gateway helpers: JSON from fenced or chatty answers, model fallback to the same family, prefix prices', async () => {
  assert.deepEqual(extractJson('Sure!\n```json\n{"a":[1,2]}\n```\nDone.'), { a: [1, 2] });
  assert.deepEqual(extractJson('Here you go: [{"q":"x"}] hope that helps'), [{ q: 'x' }]);
  assert.deepEqual(extractJson('{"action":"write_file","content":"a\n\tb"}'), { action: 'write_file', content: 'a\n\tb' }, 'raw newlines and tabs inside strings');
  assert.deepEqual(extractJson('```json\n{"action":"write_file","content":"x ```js y```"}\n```'), { action: 'write_file', content: 'x ```js y```' }, 'a fence inside the content');
  assert.equal(extractJson('no json here'), null);
  assert.equal(extractJson('{broken'), null);
  const g = new Gateway({ anthropicBase: 'http://127.0.0.1:9', openaiBase: 'http://127.0.0.1:9', apiKey: 'k', prices: { 'claude-haiku': { in: 1, out: 5 } } });
  g.modelCache.anthropic = ['claude-haiku-4-9', 'claude-sonnet-4-9'];
  g.modelCache.openai = ['gpt-5-mini'];
  assert.deepEqual(await g.resolveModel('claude-haiku-5-5'), { provider: 'anthropic', model: 'claude-haiku-4-9' });
  assert.deepEqual(await g.resolveModel('gpt-5-mini'), { provider: 'openai', model: 'gpt-5-mini' });
  assert.deepEqual(g.price('claude-haiku-5-5'), { in: 1, out: 5 });
  // OpenRouter: one OpenAI-style base, vendor-prefixed dotted ids.
  const o = new Gateway({ openaiBase: 'http://127.0.0.1:9', apiKey: 'k', prices: { 'claude-haiku-5-5': { in: 1, out: 5 } } });
  o.modelCache.openai = ['openai/gpt-5-mini', 'anthropic/claude-sonnet-4.5', 'anthropic/claude-haiku-5.5'];
  assert.deepEqual(await o.resolveModel('claude-haiku-5-5'), { provider: 'openai', model: 'anthropic/claude-haiku-5.5' });
  assert.deepEqual(await o.resolveModel('claude-sonnet-5-5'), { provider: 'openai', model: 'anthropic/claude-sonnet-4.5' });
  assert.deepEqual(await o.resolveModel('gpt-5-mini'), { provider: 'openai', model: 'openai/gpt-5-mini' });
  assert.deepEqual(o.price('anthropic/claude-haiku-5.5'), { in: 1, out: 5 });
  assert.equal(new Gateway({}).available(), false);
  assert.equal(new Gateway({}).remaining(), Infinity);
});

test('world: a stale session ("MCP error 0", empty) reconnects and retries instead of failing the call', async () => {
  const w = new WorldClient({ url: 'http://127.0.0.1:1/mcp', retryBudgetMs: 5000 });
  w.toolList = [{ name: 'mark_build_complete', inputSchema: { type: 'object', properties: {} } }];
  let calls = 0, connects = 0;
  const client = { callTool: async () => { calls++; if (calls === 1) throw new Error('MCP error 0: '); return { content: [{ type: 'text', text: '{"ok":true}' }] }; }, close: async () => {} };
  w.connect = async () => { connects++; return client; };
  const r = await w.call('mark_build_complete', {});
  assert.deepEqual(r, { ok: true });
  assert.equal(calls, 2, 'retried once');
  assert.equal(connects, 2, 'reconnected before the retry');
});
