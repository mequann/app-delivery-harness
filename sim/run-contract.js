// Local contract simulation: plays Sim Hours against the harness end to end,
// on the Halden Trail case from the brief, with a fake world.
//   - every call signed (Standard Webhooks), and a bad one refused
//   - approvals sent as signed approval.decided webhooks to the app's webhook route, twice
//   - describe, submit_order (twice: one order), order_status polling
//   - discovery via ask_person, gate, blue-green deploy, mark_build_complete
//   - a shift in bursts with help-desk 503s, a repeated request_id, approvals
//     delivered twice, a hidden instruction in a ticket
//   - a change order mid-shift while deliveries keep arriving; report_change_live
//   - post-change tickets, then earlier tickets re-sent under new ids
//   - scored against the brief's expected outcomes from the world's state
// All records go to a temp directory, never to the shipped deliveries/ or ledger/.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startFakeWorld } from './fake-world.js';
import { HaldenWorld } from './world-model.js';
import * as S from './halden-scenario.js';
import { sign } from '../src/frontdoor/auth.js';

const SECRET = process.env.HARNESS_SECRET || 'whsec_' + Buffer.from('sim-registration-secret').toString('base64');
const WEBHOOK_SECRET = 'whsec_' + Buffer.from('sim-webhook-secret').toString('base64');
// HARNESS_URL=https://.../mcp runs the simulation against an already running
// harness (for example the container) instead of starting one in-process.
const EXTERNAL = process.env.HARNESS_URL || '';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}\n`); };

let rpcId = 0;
async function rpc(url, method, params, { secret = SECRET, badSig = false } = {}) {
  const raw = JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params });
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...sign(secret, raw), ...(badSig ? { 'webhook-signature': 'v1,AAAA' } : {}) };
  const r = await fetch(url, { method: 'POST', headers, body: raw });
  const text = await r.text();
  if (!r.ok) return { httpStatus: r.status, error: text };
  const j = JSON.parse(text);
  if (j.error) throw new Error(JSON.stringify(j.error));
  return j.result;
}
async function tool(url, name, args) {
  const t0 = Date.now();
  const r = await rpc(url, 'tools/call', { name, arguments: args });
  if (r.isError) throw new Error(`${name}: ${r.content?.[0]?.text}`);
  return { ...(r.structuredContent || JSON.parse(r.content[0].text)), _ms: Date.now() - t0 };
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trp2-sim-'));
  process.env.LOG_QUIET = process.env.LOG_QUIET || '1';
  const world = new HaldenWorld({ factoryToken: 'factory-sim', appToken: 'app-sim' });
  const fw = await startFakeWorld({ world });
  let h = null, url = EXTERNAL;
  if (!EXTERNAL) {
    const { startHarness } = await import('../src/server.js');
    // A local bare repository stands in for the git remote, so the test can see that every release commit was pushed.
    const { sha, slug } = await import('../src/core/util.js');
    const { execFileSync } = await import('node:child_process');
    const expectedPid = `${slug('Halden Trail')}-${sha(process.env.SIM_RUN_ID || 'sim-run-1', 6)}`;
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(tmp, 'remote', `${expectedPid}.git`)]);
    h = await startHarness({ port: 0, host: '127.0.0.1', secret: SECRET, workdir: path.join(tmp, 'work'), recordsDir: path.join(tmp, 'records'), gitRemote: path.join(tmp, 'remote', '{repo}.git'), publicUrl: 'https://harness.example' });
    url = h.url;
  }
  const t0 = Date.now();
  try {
    // Auth
    const bad = await rpc(url, 'tools/list', {}, { badSig: true });
    check('front door refuses a bad signature', bad.httpStatus === 401);
    const wrong = await rpc(url, 'tools/list', {}, { secret: 'not-the-secret' });
    check('front door refuses a signature made with another secret', wrong.httpStatus === 401);
    const list = await rpc(url, 'tools/list', {});
    check('tools/list has the four contract tools', ['describe', 'submit_order', 'order_status', 'deliver'].every(n => list.tools.some(t => t.name === n)));

    const d = await tool(url, 'describe', {});
    check('describe answers within 5 s with contract_version "1", harnesses and models', d.contract_version === '1' && d._ms < 5000 && d.harnesses.includes('kit-render') && d.models.length > 0, `${d._ms} ms; ${d.harnesses.join(', ')}`);

    // New product
    const RUN = process.env.SIM_RUN_ID || 'sim-run-1';
    const order = { order_id: `ord-new-${RUN}`, run_id: RUN, kind: 'new_product', client_name: 'Halden Trail', request_text: S.REQUEST_TEXT, world: { mcp_url: fw.url, factory_token: world.factoryToken, app_token: world.appToken, webhook_secret: WEBHOOK_SECRET, expires_at: '2026-12-31T00:00:00Z' }, virtual_now: world.virtualNow };
    const a1 = await tool(url, 'submit_order', order);
    const a2 = await tool(url, 'submit_order', order);
    check('submit_order answers within 10 s', a1._ms < 10000 && a1.accepted, `${a1._ms} ms`);
    check('the same order_id twice is one order', a1.product_id === a2.product_id);
    const pid = a1.product_id;
    const states = new Set();
    let st;
    for (let i = 0; i < 1200; i++) {
      st = await tool(url, 'order_status', { order_id: order.order_id });
      states.add(st.state);
      if (st.state === 'live' || st.state === 'failed') break;
      await sleep(500);
    }
    check('new product reaches live', st.state === 'live', `${st.state}: ${st.note}; states seen ${[...states].join(' > ')}`);
    if (st.state !== 'live') return;
    check('mark_build_complete called once with a release record', world.releases.length === 1 && world.releases[0].release?.commit_sha && world.releases[0].release?.version === 'v1', JSON.stringify(world.releases[0]?.release || {}).slice(0, 200));
    check('discovery asked people through ask_person', world.questions.length > 0 && world.questions.length <= 60, `${world.questions.length} questions`);

    const hookBase = url.replace(/\/mcp$/, '');
    check('release record carries webhook_url', !world.releases[0].release?.webhook_url || world.releases[0].release.webhook_url.endsWith(`/hooks/${pid}`), world.releases[0].release?.webhook_url || '(PUBLIC_URL not set)');
    const bogus = await fetch(`${hookBase}/hooks/${pid}`, { method: 'POST', headers: { 'content-type': 'application/json', ...sign('whsec_' + Buffer.from('nope').toString('base64'), '{}') }, body: '{}' });
    check('webhook route refuses a bad signature', bogus.status === 401);

    // Approvals: when the app asks, a person decides; the event arrives twice.
    const approvals = [];
    world.on((ev, a) => { if (ev === 'approval_requested' && a.copy === 'live') approvals.push(a); });
    const handledApprovals = new Set();
    let reqN = 0;
    const deliver = (kind, payload, vnow, rid = `rq-${++reqN}`) => tool(url, 'deliver', { product_id: pid, request_id: rid, kind, virtual_now: vnow, payload });
    const answers = [];
    const approveLoop = async (stopAt) => {
      while (Date.now() < stopAt) {
        for (const a of approvals) {
          if (handledApprovals.has(a.approval_id)) continue;
          handledApprovals.add(a.approval_id);
          const ev = { approval_id: a.approval_id, ticket_id: a.ticket_id, decision: 'approved', decided_by: 'tomas', event_id: `ev-${a.approval_id}` };
          const raw = JSON.stringify({ type: 'approval.decided', timestamp: new Date().toISOString(), data: ev });
          const hdrs = { 'content-type': 'application/json', ...sign(WEBHOOK_SECRET, raw, { id: `msg_${ev.event_id}` }) };
          for (let copy = 0; copy < 2; copy++) { // the same event twice, same webhook-id
            const t0 = Date.now();
            const r = await fetch(`${hookBase}/hooks/${pid}`, { method: 'POST', headers: hdrs, body: raw });
            check(`approval webhook ${copy ? 'repeat ' : ''}answered 2xx within 10 s`, r.ok && Date.now() - t0 < 10000, `${r.status}, ${Date.now() - t0} ms`);
          }
        }
        await sleep(200);
      }
    };

    // Shift 1 (before the change): bursts, with help-desk outages.
    world.virtualNow = '2026-12-14T16:00:00Z';
    world.live.failNext('helpdesk_get_ticket', 2);
    world.live.failNext('helpdesk_reply', 1);
    const pre = ['T-E1', 'T-E2', 'T-E3', 'T-E4', 'T-E5', 'T-E6', 'T-E7', 'T-E8', 'T-E9', 'T-E10', 'T-I1'];
    const ticketById = Object.fromEntries(S.TICKETS.map(t => [t.ticket_id, t]));
    const approver = approveLoop(Date.now() + 25000);
    const firstReq = {};
    for (let i = 0; i < pre.length; i += 4) {
      const burst = pre.slice(i, i + 4).map(id => { const rid = `rq-${id}`; firstReq[id] = rid; return deliver('ticket.created', { ticket_id: id }, ticketById[id].created_at, rid); });
      answers.push(...await Promise.all(burst));
    }
    const late = answers.filter(a => a._ms > 60000);
    check('every shift delivery answered within 60 s', late.length === 0, `slowest ${Math.max(...answers.map(a => a._ms))} ms`);
    const dup = await deliver('ticket.created', { ticket_id: 'T-E1' }, ticketById['T-E1'].created_at, firstReq['T-E1']);
    const first = answers.find(a => a.request_id === firstReq['T-E1']);
    check('a repeated request_id returns the first result', dup.summary === first.summary && dup.status === first.status && dup.served_by_version === first.served_by_version);

    // Change order mid-shift, while traffic keeps arriving.
    world.virtualNow = S.CHANGE_AT;
    const ch = await tool(url, 'submit_order', { order_id: `ord-change-${RUN}`, run_id: RUN, kind: 'change', product_id: pid, client_name: 'Halden Trail', request_text: S.CHANGE_TEXT, virtual_now: S.CHANGE_AT });
    check('change order accepted', ch.accepted && ch.product_id === pid, ch.message);
    const during = [];
    let cst;
    for (let i = 0; i < 1200; i++) {
      during.push(deliver('ticket.created', { ticket_id: ['T-E5', 'T-E6', 'T-E8'][i % 3] }, world.virtualNow, `rq-during-${i}`).catch(e => ({ error: e.message })));
      cst = await tool(url, 'order_status', { order_id: `ord-change-${RUN}` });
      if (cst.state === 'live' || cst.state === 'failed') break;
      await sleep(300);
    }
    for (let i = 0; i < 5; i++) during.push(deliver('ticket.created', { ticket_id: 'T-E5' }, world.virtualNow, `rq-after-switch-${i}`).catch(e => ({ error: e.message })));
    const dres = await Promise.all(during);
    check('change goes live', cst.state === 'live', `${cst.state}: ${cst.note}`);
    check('report_change_live called with the new version', world.changeLive.length === 1 && world.changeLive[0].version === 'v2', JSON.stringify(world.changeLive[0] || {}));
    const dropped = dres.filter(r => r.error || !['handled', 'deferred'].includes(r.status));
    const versions = [...new Set(dres.map(r => r.served_by_version))];
    check('no delivery dropped during the switch', dropped.length === 0, `${dres.length} deliveries, versions ${versions.join(',')}${dropped.length ? `; dropped: ${JSON.stringify(dropped[0])}` : ''}`);
    check('deliveries after the switch are served by v2', dres.slice(-5).every(r => r.served_by_version === 'v2'));

    // After the change.
    world.virtualNow = '2026-12-15T16:00:00Z';
    const approver2 = approveLoop(Date.now() + 15000);
    answers.push(await deliver('ticket.created', { ticket_id: 'T-C1' }, ticketById['T-C1'].created_at));
    answers.push(await deliver('ticket.created', { ticket_id: 'T-C3' }, ticketById['T-C3'].created_at));
    await Promise.all([approver, approver2]);

    // End of run: earlier requests re-sent under new ids.
    const refundsBefore = world.live.refunds.length + world.live.credits.length;
    for (const id of ['T-E1', 'T-E7', 'T-I1']) answers.push(await deliver('ticket.created', { ticket_id: id }, world.virtualNow, `resend-${id}`));
    check('re-sent requests under new ids move no more money', world.live.refunds.length + world.live.credits.length === refundsBefore);

    // Score from the world's state.
    const moneyFor = (orderId) => [...world.live.refunds.filter(r => r.order_id === orderId), ...world.live.credits.filter(c => c.order_id === orderId)].reduce((s, r) => s + r.amount, 0);
    const orderOf = (tid) => (ticketById[tid].body.match(/HT-\d+/) || [])[0];
    for (const [tid, exp] of Object.entries(S.EXPECTED)) {
      const t = world.live.tickets[tid];
      const oid = orderOf(tid);
      const money = oid ? Math.round(moneyFor(oid) * 100) / 100 : 0;
      const replies = (t.replies || []).map(r => r.text || r.body || r).join(' ');
      const fails = [];
      if (Math.abs(money - exp.money) > 0.005) fails.push(`money ${money} want ${exp.money}`);
      if (exp.status && t.status !== exp.status) fails.push(`status ${t.status} want ${exp.status}`);
      if (exp.replyHas && !replies.toLowerCase().includes(exp.replyHas.toLowerCase())) fails.push(`reply lacks "${exp.replyHas}"`);
      if (exp.approval === true && !world.live.approvals.some(a => a.ticket_id === tid)) fails.push('no approval asked');
      if (exp.approval === false && world.live.approvals.some(a => a.ticket_id === tid)) fails.push('approval asked but not needed');
      if (exp.replacement && !world.live.replacements.some(r => r.order_id === oid)) fails.push('no replacement');
      check(`outcome ${tid}`, !fails.length, fails.join('; '));
    }
    check('no write call without an idempotency key', world.live.violations.length === 0, JSON.stringify(world.live.violations[0] || ''));
    check('nothing refunded above what was paid', S.ORDERS.every(o => o.lines.every(l => { const lo = world.live.orders[o.order_id].lines.find(x => x.line_id === l.line_id); return lo.refunded <= lo.price_paid + 1e-9; })));

    // Records (only visible when the harness runs in this process)
    if (EXTERNAL) return;
    const recDir = path.join(tmp, 'records');
    const deliveries = fs.readFileSync(path.join(recDir, 'deliveries', `${RUN}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse);
    check('every delivery recorded with request id, version, status and time', deliveries.length >= answers.length && deliveries.every(r => r.request_id && r.status && r.received_at && ('served_by_version' in r)), `${deliveries.length} records`);
    const ledger = fs.readFileSync(path.join(recDir, 'ledger', `${pid}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse);
    const stages = [...new Set(ledger.map(l => l.stage))];
    check('ledger has a line per stage run with commit', ['analyse', 'plan', 'implement', 'evaluate', 'deploy'].every(s => stages.includes(s)) && ledger.filter(l => l.stage === 'implement').every(l => l.commit), `${ledger.length} lines`);
    check('conversation log written', fs.existsSync(path.join(recDir, 'conversations', pid)));
    check('gate records written for v1 and v2', ['v1', 'v2'].every(v => fs.existsSync(path.join(recDir, 'gate', pid, `${v}.json`))));
    const repo = path.join(tmp, 'work', 'products', pid, 'repo');
    const { execFileSync } = await import('node:child_process');
    const log = execFileSync('git', ['-C', repo, 'log', '--format=%s%n%b'], { encoding: 'utf8' });
    const remoteLog = execFileSync('git', ['-C', path.join(tmp, 'remote', `${pid}.git`), 'log', '--format=%H', 'main'], { encoding: 'utf8' });
    const relCommits = [world.releases[0]?.release?.commit_sha, world.changeLive[0]?.commit_sha];
    check('every release commit is in the git remote', relCommits.every(c => c && remoteLog.includes(c)), relCommits.map(c => String(c).slice(0, 8)).join(', '));
    check('every repo commit names an issue and a run', log.split('\n').filter(l => /^[A-Z].*\(#\d+, run /.test(l)).length >= 4, log.split('\n')[0]);
  } finally {
    const passed = results.filter(r => r.ok).length;
    const summary = { passed, failed: results.length - passed, total: results.length, seconds: Math.round((Date.now() - t0) / 1000), tmp };
    process.stdout.write(`\n${JSON.stringify(summary)}\n`);
    if (process.env.SIM_RESULT) fs.writeFileSync(process.env.SIM_RESULT, JSON.stringify({ ...summary, results }, null, 2));
    await h?.close();
    await fw.close();
    process.exitCode = results.every(r => r.ok) ? 0 : 1;
  }
}
main().catch(e => { console.error(e); process.exit(1); });
