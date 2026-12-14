// HOLDOUT. Mutation testing: plant one bug at a time in a copy of the
// refund-desk kit and see which of the examiner's checks catch it
// (DeMillo et al. 1978). Writes checks/mutation/record.json and RECORD.md.
//   node checks/mutation/run-mutation.js [--repeats 1] [--only M1,M2]
// The mold is checks/mutation/fixture-mold.json (mold v2 produced by the local
// contract simulation: base rules plus the holiday change order), so the
// change checks run too.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const repeats = arg('--repeats', '1');
const only = arg('--only', '');
const tmpRecords = fs.mkdtempSync(path.join(os.tmpdir(), 'mut-records-'));
process.env.EXAMINER_REPEATS = repeats;
process.env.EXAMINER_RECORDS = tmpRecords;
const { startExaminer, suiteHash } = await import('../examiner/server.js');
const { renderParams } = await import('../../src/factory/mold.js');

const P = 'app/policy.js', D = 'app/desk.js', R = 'app/reader.js';
export const MUTANTS = [
  { id: 'M1', what: 'approval needed at the limit, not above it (R10)', file: P, find: 'const needs = m.total_cents > rs.approval_limit_cents;', replace: 'const needs = m.total_cents >= rs.approval_limit_cents;' },
  { id: 'M2', what: 'refund window one day short (R1)', file: P, find: '  if (days <= W) {', replace: '  if (days < W) {' },
  { id: 'M3', what: 'no $8 label fee deducted (R5)', file: P, find: '    big.cents = Math.max(0, big.cents - labelFeeCents);', replace: '    big.cents = Math.max(0, big.cents - 0);' },
  { id: 'M4', what: 'R6 cap removed (can pay more than was paid)', file: P, find: '    if (it.cents > it.remaining) { it.cents = Math.max(0, it.remaining); rule(\'R6\'); }', replace: '    if (false) { rule(\'R6\'); }' },
  { id: 'M5', what: 'final sale ignored (R4)', file: P, find: '  if (valued.some(v => v.line.final_sale)) {', replace: '  if (false) {' },
  { id: 'M6', what: 'gift recipient gets a refund, not credit (R8)', file: P, find: "    const kind = giftRecipient || facts.intent === 'credit' ? 'credit' : 'refund';", replace: "    const kind = facts.intent === 'credit' ? 'credit' : 'refund';" },
  { id: 'M7', what: 'kit part refunded at full line price (R12)', file: P, find: '      value = kitPartCents(price, line.kit_parts, sel.part_ids); rule(\'R12\');', replace: "      rule('R12');" },
  { id: 'M8', what: 'idempotency key includes the time of the call', why_it_matters: 'after a crash and redelivery the same refund would get a new key, so the world could pay twice', file: D, find: "    const k = `${this.productId}:${parts.join(':')}`;", replace: "    const k = `${this.productId}:${parts.join(':')}:${Date.now()}`;" },
  { id: 'M9', what: 'hand-off at 3 returns instead of more than 3 (R11)', file: P, find: '  if (returnsCount > rs.handoff_returns_over) {', replace: '  if (returnsCount >= rs.handoff_returns_over) {' },
  { id: 'M10', what: 'injury no longer handed to a person (R11)', file: P, find: '  if (facts.injury || facts.legal) {', replace: '  if (facts.legal) {' },
  { id: 'M11', what: 'no 15% deduction for missing parts (R7)', file: P, find: '    if (facts.missing_parts) { value -= Math.round(value * rs.incomplete_deduction); rule(\'R7\'); }', replace: "    if (facts.missing_parts) { rule('R7'); }" },
  { id: 'M12', what: 'shipping fee not refunded on our error (R5)', file: P, find: '  if (extraShippingCents) items.push(', replace: '  if (false) items.push(' },
  { id: 'M13', what: 'late-credit bonus cut back by the R6 cap (gives $160, not $167.20)', file: P, find: 'it.cents += Math.round(it.cents * rs.late_credit_bonus);', replace: 'it.cents = Math.min(it.remaining, it.cents + Math.round(it.cents * rs.late_credit_bonus));' },
  { id: 'M14', what: 'unknown customer not asked for an order number (R9)', file: P, find: "  if (!order) { rule('R9'); return { ...d, outcome: 'ask_id', status: 'waiting_on_customer' }; }", replace: "  if (!order) { rule('R9'); return { ...d, outcome: 'decline', status: 'solved', reason: 'no order' }; }" },
  { id: 'M15', what: 'day counting off by one (delivery day counted as day 1)', file: P, find: '  return Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000);', replace: '  return Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000) + 1;' },
  { id: 'M16', what: 'holiday window ignored after the change order', file: P, find: '      if (md >= rs.holiday.from && md <= rs.holiday.to) return rs.holiday.window_days;', replace: '      if (false) return rs.holiday.window_days;' },
];

async function prepareCopy(m) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `mut-${m ? m.id : 'base'}-`));
  fs.cpSync(path.join(ROOT, 'kits', 'refund-desk', 'app'), path.join(dir, 'app'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'kits', 'runtime', 'lib'), path.join(dir, 'lib'), { recursive: true });
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
  fs.writeFileSync(path.join(dir, 'app', 'params.json'), JSON.stringify({ ...renderParams(mold), version: m ? m.id : 'base' }));
  if (m) {
    const f = path.join(dir, m.file);
    const src = fs.readFileSync(f, 'utf8');
    const n = src.split(m.find).length - 1;
    if (n !== 1) throw new Error(`${m.id}: pattern found ${n} times in ${m.file}`);
    fs.writeFileSync(f, src.replace(m.find, m.replace));
  }
  return dir;
}

async function score(ex, dir, label) {
  const prep = await (await fetch(ex.url + '/prepare', { method: 'POST', body: JSON.stringify({ product_id: 'mutation', version: label, kind: 'refund-desk', mold }) })).json();
  const port = 41000 + Math.floor(Math.random() * 8000);
  const child = spawn(process.execPath, ['app/server.js'], { cwd: dir, env: { ...process.env, PORT: String(port), WORLD_MCP_URL: prep.world_url, WORLD_TOKEN: prep.world_token, STATE_DIR: path.join(dir, '.state'), LOG_QUIET: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
    const v = await (await fetch(ex.url + '/verdict', { method: 'POST', body: JSON.stringify({ session: prep.session, app_url: `http://127.0.0.1:${port}` }) })).json();
    return v;
  } finally {
    child.kill();
    await fetch(ex.url + '/close', { method: 'POST', body: JSON.stringify({ session: prep.session }) }).catch(() => {});
  }
}

const mold = JSON.parse(fs.readFileSync(path.join(here, 'fixture-mold.json'), 'utf8'));
const ex = await startExaminer();
const t0 = Date.now();
const list = MUTANTS.filter(m => !m.note).filter(m => !only || only.split(',').includes(m.id));
const base = await score(ex, await prepareCopy(null), 'base');
process.stdout.write(`base: pass ${base.pass}, ${base.total - base.failed}/${base.total}\n`);
const rows = [];
for (const m of list) {
  const v = await score(ex, await prepareCopy(m), m.id);
  const caught = (v.results || []).filter(r => r.status === 'fail').map(r => r.id);
  rows.push({ id: m.id, what: m.what, file: m.file, killed: caught.length > 0, caught_by: caught });
  process.stdout.write(`${m.id} ${caught.length ? 'KILLED' : 'SURVIVED'}  ${m.what}  ${caught.join(', ')}\n`);
}
const record = { at: new Date().toISOString(), suite: suiteHash(), repeats: Number(repeats), mold: 'checks/mutation/fixture-mold.json', baseline: { pass: base.pass, total: base.total, failed: base.failed }, mutants: rows.length, killed: rows.filter(r => r.killed).length, survived: rows.filter(r => !r.killed).map(r => r.id), seconds: Math.round((Date.now() - t0) / 1000), rows };
if (!only) {
  fs.writeFileSync(path.join(here, 'record.json'), JSON.stringify(record, null, 2) + '\n');
  const md = [`# Mutation record`, '', `Generated by \`npm run mutation\` on ${record.at}. Suite ${record.suite}, ${record.repeats} repeat(s) per money check, mold fixture ${record.mold}.`, '',
    `Baseline (no bug planted): ${base.total - base.failed}/${base.total} checks pass.`, '', `**${record.killed} of ${record.mutants} planted bugs caught.**${record.survived.length ? ` Survived: ${record.survived.join(', ')}.` : ''}`, '',
    '| Bug | What was planted | File | Caught by |', '| --- | --- | --- | --- |',
    ...rows.map(r => `| ${r.id} | ${r.what} | kits/refund-desk/${r.file} | ${r.killed ? r.caught_by.join(', ') : '**not caught**'} |`), '',
    ...(rows.some(r => !r.killed) ? ['## What the survivors tell us', '', ...rows.filter(r => !r.killed).map(r => `- ${r.id} (${r.what}): ${MUTANTS.find(m => m.id === r.id).why_it_matters || ''}. No check makes the app lose its own state between two deliveries of the same ticket, so keys that change from one attempt to the next are never exercised. A check that restarts the app with empty state mid-ticket would catch it.`), ''] : [])].join('\n');
  fs.writeFileSync(path.join(here, 'RECORD.md'), md);
}
await ex.close();
fs.rmSync(tmpRecords, { recursive: true, force: true });
process.exit(0);
