// Builds the figures for RELEASES.md and RESULTS.md from the records, so every
// number in them follows from a file:
//   ledger/<product>.jsonl, deliveries/<run>.jsonl, releases.jsonl, routing.json
//   node scripts/report.js            print the tables
//   node scripts/report.js --write    replace the GENERATED blocks in RELEASES.md and RESULTS.md
// Only runs you submitted in Sim Hours belong in these records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REC = path.resolve(process.env.HARNESS_RECORDS_DIR || ROOT);
const jsonl = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
const files = (d) => fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.jsonl')).map(f => path.join(d, f)) : [];
const usd = (x) => `$${(x || 0).toFixed(4)}`;
const sec = (ms) => `${((ms || 0) / 1000).toFixed(1)} s`;
const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

const ledger = files(path.join(REC, 'ledger')).flatMap(jsonl);
const deliveries = files(path.join(REC, 'deliveries')).flatMap(f => jsonl(f).map(d => ({ ...d, run: path.basename(f, '.jsonl') })));
const releases = jsonl(path.join(REC, 'releases.jsonl'));
const routing = JSON.parse(fs.readFileSync(path.join(ROOT, 'routing.json'), 'utf8'));

function releasesTable() {
  if (!releases.length) return '_No releases recorded yet. This table is generated from releases.jsonl after a Sim Hours run._';
  return [
    '| Product | Version | Kind | Commit | Time (UTC) | Virtual time | Sim Hours run | Order | Gate checks passed | Pushed |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...releases.map(r => `| ${r.product_id} | ${r.version} | ${r.kind} | \`${String(r.commit_sha).slice(0, 12)}\` | ${r.time} | ${r.virtual_now || ''} | ${r.run_id} | ${r.order_id} | ${r.gate ? `${r.gate.total - r.gate.failed}/${r.gate.total}` : ''} | ${r.pushed ? 'yes' : 'no'} |`),
  ].join('\n');
}

function resultsTables() {
  const out = [];
  if (!ledger.length) out.push('_No ledger entries yet. Generated from ledger/ after a Sim Hours run._', '');
  else {
    out.push('### Per stage', '', '| Product | Stage | Runs | Failed | Tokens in | Tokens out | Cost | Time |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
    const by = {};
    for (const l of ledger) (by[`${l.product}|${l.stage}`] ||= []).push(l);
    for (const [k, ls] of Object.entries(by)) {
      const [p, s] = k.split('|');
      out.push(`| ${p} | ${s} | ${ls.length} | ${ls.filter(l => ['failed', 'fail'].includes(l.outcome)).length} | ${sum(ls, l => l.tokens_in)} | ${sum(ls, l => l.tokens_out)} | ${usd(sum(ls, l => l.cost_usd))} | ${sec(sum(ls, l => l.duration_ms))} |`);
    }
    out.push(`| **all** | | ${ledger.length} | | ${sum(ledger, l => l.tokens_in)} | ${sum(ledger, l => l.tokens_out)} | **${usd(sum(ledger, l => l.cost_usd))}** | **${sec(sum(ledger, l => l.duration_ms))}** |`, '');
    out.push('### Per release and per accepted change', '', '| Product | Order | Kind | Stage runs | Cost | Time |', '| --- | --- | --- | --- | --- | --- |');
    const byOrder = {};
    for (const l of ledger) (byOrder[l.order_id] ||= []).push(l);
    for (const [o, ls] of Object.entries(byOrder)) {
      const rel = releases.find(r => r.order_id === o);
      out.push(`| ${ls[0].product} | ${o} | ${rel ? rel.kind : 'not released'} | ${ls.length} | ${usd(sum(ls, l => l.cost_usd))} | ${sec(sum(ls, l => l.duration_ms))} |`);
    }
    out.push('');
  }
  if (!deliveries.length) out.push('_No deliveries recorded yet. Generated from deliveries/ after a Sim Hours run._', '');
  else {
    out.push('### Per delivery', '', '| Run | Deliveries | Repeats | Handled | Deferred | Rejected or error | Served by | p50 latency | p95 latency | Build cost per delivery |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    const byRun = {};
    for (const d of deliveries) (byRun[d.run] ||= []).push(d);
    for (const [run, ds] of Object.entries(byRun)) {
      const pids = new Set(ds.map(d => d.product_id));
      const cost = sum(ledger.filter(l => pids.has(l.product)), l => l.cost_usd);
      const vs = {};
      for (const d of ds) vs[d.served_by_version] = (vs[d.served_by_version] || 0) + 1;
      const lat = ds.map(d => d.latency_ms || 0);
      out.push(`| ${run} | ${ds.length} | ${ds.filter(d => d.duplicate).length} | ${ds.filter(d => d.status === 'handled').length} | ${ds.filter(d => d.status === 'deferred').length} | ${ds.filter(d => !['handled', 'deferred'].includes(d.status)).length} | ${Object.entries(vs).map(([v, n]) => `${v}: ${n}`).join(', ')} | ${pct(lat, 0.5)} ms | ${pct(lat, 0.95)} ms | ${usd(cost / ds.length)} |`);
    }
    out.push('', 'Build cost per delivery is the product\'s ledger cost divided by its deliveries. Model cost inside the running app (agent-runtime only) is measured by Sim Hours per delivery and shown in the debrief; the refund-desk kit makes no model calls.', '');
  }
  out.push('### Routing changes', '');
  if (!routing.changes || !routing.changes.length) out.push('_None yet. Each entry in routing.json "changes" (date, stage, from, to, reason, measured effect and the file behind it) is listed here._');
  else {
    out.push('| Date | Stage | From | To | Reason | Measured effect | Evidence |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const c of routing.changes) out.push(`| ${c.date} | ${c.stage} | ${c.from} | ${c.to} | ${c.reason} | ${c.effect} | ${c.evidence} |`);
  }
  return out.join('\n');
}

function replaceBlock(file, body) {
  const s = fs.readFileSync(file, 'utf8');
  const a = '<!-- GENERATED:BEGIN -->', b = '<!-- GENERATED:END -->';
  if (!s.includes(a) || !s.includes(b)) throw new Error(`${file} has no GENERATED block`);
  const stamp = `<!-- by scripts/report.js on ${new Date().toISOString()} from ${path.relative(ROOT, REC) || '.'}/ -->`;
  fs.writeFileSync(file, `${s.slice(0, s.indexOf(a) + a.length)}\n${stamp}\n${body}\n${s.slice(s.indexOf(b))}`);
}

if (process.argv.includes('--write')) {
  replaceBlock(path.join(ROOT, 'RELEASES.md'), releasesTable());
  replaceBlock(path.join(ROOT, 'RESULTS.md'), resultsTables());
  console.log('RELEASES.md and RESULTS.md updated');
} else {
  console.log(releasesTable());
  console.log();
  console.log(resultsTables());
}
