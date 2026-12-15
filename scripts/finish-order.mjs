// One-off: finish a new_product order whose build passed but mark_build_complete failed.
// Usage (from the harness folder): node scripts/finish-order.mjs halden-order-1
import fs from 'node:fs';
import path from 'node:path';
import { WorldClient } from '../src/world/client.js';
import { ProductRepo } from '../src/factory/repo.js';

process.loadEnvFile('.env');
const id = process.argv[2];
if (!id) throw new Error('usage: node scripts/finish-order.mjs <order_id>');

// shortcut: reads the store's JSON files directly; if the store format changes, use the Store class instead.
const findRec = (dir, pred) => {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    try { const r = JSON.parse(fs.readFileSync(p, 'utf8')); if (pred(r)) return { p, r }; } catch {}
  }
  throw new Error(`nothing matching in ${dir}`);
};

const ord = findRec('data/state/orders', (r) => r.order?.order_id === id);
const o = ord.r.order;
if (ord.r.state === 'live') { console.log('already live, nothing to do'); process.exit(0); }
const prod = findRec('data/state/products', (r) => r.product_id === o.product_id).r;
const world = { ...(prod.world || {}), ...(o.world || {}) };
if (!world.mcp_url || !world.factory_token) throw new Error('no world url/token saved for this order');

const remote = process.env.HARNESS_GIT_REMOTE;
if (!remote) throw new Error('HARNESS_GIT_REMOTE is not set in .env');
const repo = new ProductRepo({ dir: path.join('data/products', o.product_id, 'repo'), productId: o.product_id, author: {}, remote, github: {}, log: console.log });

const push = await repo.push();
if (!push.pushed) throw new Error(`push failed: ${push.reason}`);
console.log('pushed to', push.url);

const saved = fs.readFileSync('releases.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.order_id === id).at(-1);
if (!saved) throw new Error(`no saved release for ${id} in releases.jsonl`);
const pub = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
const release = {
  product_id: saved.product_id, version: saved.version, repo_url: repo.publicUrl(), commit_sha: saved.commit_sha,
  ...(pub ? { webhook_url: `${pub}/hooks/${saved.product_id}` } : {}),
  notes: saved.notes.replace(/; not pushed: .*$/, ''),
};
if (!pub) console.warn('WARNING: PUBLIC_URL not set: no webhook_url, approvals will never arrive');
console.log('release', release);

const wc = new WorldClient({ url: world.mcp_url, token: world.factory_token, name: 'trp2-harness', log: console.log });
console.log('mark_build_complete ->', JSON.stringify(await wc.call('mark_build_complete', { order_id: id, release })));

fs.writeFileSync(ord.p, JSON.stringify({ ...ord.r, state: 'live', stage: 'live', note: `${release.version} live`, release, updated_at: new Date().toISOString() }, null, 2));
console.log(`order ${id} marked live`);
