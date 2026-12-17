// Friday rehearsal: an order from a client the refund desk does not cover, so the
// implement stage goes to builtin-codegen (a model writes the app), and the
// gate, the deploy and a few deliveries follow. It runs against the local fake
// world with YOUR model key, the way Sim Hours passes its model gateway on Friday.
//
//   PowerShell:
//     $env:MODEL_API_KEY = "<your key>"
//     $env:MODEL_ANTHROPIC_BASE_URL = "https://api.anthropic.com"   # or MODEL_OPENAI_BASE_URL for an OpenAI key
//     $env:MODEL_BUDGET_USD = "3"
//     node sim/friday-check.js
//
// Without a key it still runs, but the app is built by the agent-runtime fallback,
// which is what happened to every unknown client so far. The key goes only to the
// model service you name; it is not written to any file here.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startFakeWorld } from './fake-world.js';
import { HaldenWorld } from './world-model.js';
import { sign } from '../src/frontdoor/auth.js';

const SECRET = 'whsec_' + Buffer.from('friday-check-secret').toString('base64');
const LIMIT_MS = 20 * 60000;
const KEY = (process.env.MODEL_API_KEY || '').trim();
const ANTHROPIC = process.env.MODEL_ANTHROPIC_BASE_URL || (KEY && !process.env.MODEL_OPENAI_BASE_URL ? 'https://api.anthropic.com' : '');
const OPENAI = process.env.MODEL_OPENAI_BASE_URL || '';
const BUDGET = Number(process.env.MODEL_BUDGET_USD || 3);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}\n`); };

let n = 0;
async function tool(url, name, args) {
  const raw = JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } });
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...sign(SECRET, raw) }, body: raw });
  const text = await r.text();
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status} ${text.slice(0, 300)}`);
  const j = JSON.parse(text);
  if (j.error) throw new Error(`${name}: ${JSON.stringify(j.error)}`);
  if (j.result.isError) throw new Error(`${name}: ${j.result.content?.[0]?.text}`);
  return j.result.structuredContent || JSON.parse(j.result.content[0].text);
}

function ledgerRows(dir) {
  const d = path.join(dir, 'ledger');
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).flatMap(f => fs.readFileSync(path.join(d, f), 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } })).filter(Boolean);
}

async function main() {
  const t0 = Date.now();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trp2-friday-'));
  process.env.LOG_QUIET = process.env.LOG_QUIET || '1';
  process.stdout.write(KEY ? `Model: ${ANTHROPIC ? 'Anthropic-style' : 'OpenAI-style'} service, budget $${BUDGET}\n\n` : 'No MODEL_API_KEY set: expect the agent-runtime fallback, not codegen.\n\n');
  const world = new HaldenWorld({ factoryToken: 'factory-fri', appToken: 'app-fri' });
  const fw = await startFakeWorld({ world });
  const { startHarness } = await import('../src/server.js');
  // model: {} so the harness's own settings are not used: the key travels in the order, as on Friday.
  const h = await startHarness({ port: 0, host: '127.0.0.1', secret: SECRET, workdir: path.join(tmp, 'work'), recordsDir: path.join(tmp, 'records'), model: {} });
  try {
    const order = {
      order_id: 'fri-order-1', run_id: 'fri-run-1', kind: 'new_product', client_name: 'Brightwater Bike Hire',
      request_text: 'We hire out bikes. We want software that answers customer tickets about bookings and damage reports: look up the order, answer what policy allows, and pass anything unusual to our staff with a note.',
      world: { mcp_url: fw.url, factory_token: 'factory-fri', app_token: 'app-fri', webhook_secret: 'whsec_' + Buffer.from('friday-webhook').toString('base64'), expires_at: new Date(Date.now() + 3600e3).toISOString() },
      ...(KEY ? { model_gateway: { ...(ANTHROPIC ? { anthropic_base_url: ANTHROPIC } : {}), ...(OPENAI ? { openai_base_url: OPENAI } : {}), api_key: KEY, budget_usd: BUDGET } } : {}),
      virtual_now: '2026-12-18T09:00:00Z',
    };
    const a = await tool(h.url, 'submit_order', order);
    check('submit_order accepts the unknown client', a.accepted && a.product_id, a.product_id || a.message);
    let st, last = '';
    for (;;) {
      st = await tool(h.url, 'order_status', { order_id: order.order_id });
      const line = `${st.state}: ${st.note || ''}`;
      if (line !== last) { process.stdout.write(`      ${Math.round((Date.now() - t0) / 1000)} s  ${line}\n`); last = line; }
      if (['live', 'failed'].includes(st.state) || Date.now() - t0 > LIMIT_MS) break;
      await sleep(2000);
    }
    check('the order goes live', st.state === 'live', `${st.state}: ${st.note} after ${Math.round((Date.now() - t0) / 1000)} s`);
    const rows = ledgerRows(path.join(tmp, 'records'));
    const impl = rows.filter(r => r.stage === 'implement');
    const lastImpl = impl[impl.length - 1];
    const cost = rows.reduce((s, r) => s + Number(r.cost_usd || r.usd || 0), 0);
    check('a model wrote the app (builtin-codegen, not the fallback)', lastImpl?.harness === 'builtin-codegen', `${impl.length} implement attempt(s); last by ${lastImpl?.harness || 'none'}; ${impl.map(r => r.outcome || r.status || '').filter(Boolean).join(', ')}`);
    const gate = rows.filter(r => r.stage === 'evaluate').pop();
    check('the gate passed the built app', gate && /pass/i.test(String(gate.outcome || gate.status || '')), gate?.notes || 'no gate record');
    if (st.state === 'live') {
      const del = { product_id: a.product_id, request_id: 'fri-req-1', kind: 'ticket.created', virtual_now: '2026-12-18T10:00:00Z', payload: { ticket_id: 'TK-101' } };
      const r1 = await tool(h.url, 'deliver', del);
      check('a ticket delivery is answered by the new app', ['handled', 'deferred', 'rejected'].includes(r1.status) && r1.served_by_version, `${r1.status}: ${String(r1.summary || '').slice(0, 160)}`);
      const writes = world.calls ? world.calls.length : null;
      if (writes != null) process.stdout.write(`      world calls so far: ${writes}\n`);
    }
    process.stdout.write(`\nModel spend recorded in the ledger: $${cost.toFixed(2)}\n`);
  } catch (e) {
    check('no tool call failed', false, e.message);
  } finally {
    await h.close(); await fw.close();
  }
  const failed = results.filter(r => !r.ok).length;
  process.stdout.write(`\n${JSON.stringify({ passed: results.length - failed, failed, total: results.length, seconds: Math.round((Date.now() - t0) / 1000), records: path.join(tmp, 'records') })}\n`);
  process.exit(failed ? 1 : 0);
}
main();
