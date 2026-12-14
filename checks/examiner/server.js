// HOLDOUT. The examiner service. Builders never get this directory: the harness
// only reaches it over HTTP, with a token, and gets verdicts back. In the
// container it runs as its own user and the checks directory is readable only
// by that user (see docker/entrypoint.sh).
//
//   POST /prepare {product_id, version, kind, mold, practice?:{url, token}} -> {session, world_url, world_token}
//   POST /verdict {session, app_url}  -> verdict (also written to records/)
//   POST /close   {session}
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { startFakeWorld } from '../../sim/fake-world.js';
import { HaldenWorld } from '../../sim/world-model.js';
import { runSuite } from './runner.js';
import { checks as haldenChecks } from '../suites/halden-trail/checks.js';
import { startRecordingProxy, runGeneric } from '../suites/generic/runner.js';
import { writeScenarios } from './author.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const CHECKS_ROOT = path.resolve(here, '..');
const RECORDS = process.env.EXAMINER_RECORDS || path.join(CHECKS_ROOT, 'records');
const TOKEN = process.env.EXAMINER_TOKEN || '';
const sessions = new Map();

export function suiteHash() {
  return crypto.createHash('sha256').update(JSON.stringify(haldenChecks.map(c => ({ id: c.id, rules: c.rules, case: c.case, expect: typeof c.expect === 'function' ? c.expect.toString() : c.expect })))).digest('hex').slice(0, 16);
}

async function prepare(b) {
  const id = crypto.randomBytes(8).toString('hex');
  if (b.kind === 'refund-desk') {
    const world = new HaldenWorld({ factoryToken: `f-${id}`, appToken: `a-${id}`, seed: { orders: [], tickets: [], returns: {}, outOfStock: [] } });
    const fw = await startFakeWorld({ world });
    sessions.set(id, { ...b, fw, world, created: Date.now() });
    return { session: id, world_url: fw.url, world_token: world.appToken };
  }
  if (!b.practice?.url) throw new Error('custom products need the practice world (url, token) to be checked');
  const proxy = await startRecordingProxy({ upstreamUrl: b.practice.url, upstreamToken: b.practice.token });
  sessions.set(id, { ...b, proxy, created: Date.now() });
  return { session: id, world_url: proxy.url, world_token: proxy.token };
}

async function verdict(b) {
  const s = sessions.get(b.session);
  if (!s) throw new Error('unknown session');
  const t0 = Date.now();
  let v;
  if (s.kind === 'refund-desk') {
    v = await runSuite({ checks: haldenChecks, world: s.world, appUrl: b.app_url, mold: s.mold, repeats: Number(process.env.EXAMINER_REPEATS || 3), tag: s.version, only: b.only });
    v.suite = { name: 'halden-trail', hash: suiteHash(), checks: haldenChecks.length };
  } else {
    const scenarios = await writeScenarios({ mold: s.mold, recordsDir: RECORDS, productId: s.product_id, tools: await s.proxy.upstream.tools().catch(() => []) });
    v = await runGeneric({ appUrl: b.app_url, proxy: s.proxy, mold: s.mold, scenarios: scenarios.list });
    v.suite = { name: 'generic', scenarios_file: scenarios.file, author_model: scenarios.model, checks: v.total };
  }
  v.product_id = s.product_id; v.version = s.version; v.ms = Date.now() - t0; v.at = new Date().toISOString();
  await fs.mkdir(path.join(RECORDS, s.product_id), { recursive: true });
  await fs.writeFile(path.join(RECORDS, s.product_id, `${s.version}-${Date.now()}.json`), JSON.stringify(v, null, 2));
  return v;
}

async function close(b) {
  const s = sessions.get(b.session); if (!s) return { ok: true };
  sessions.delete(b.session);
  await s.fw?.close(); await s.proxy?.close();
  return { ok: true };
}

export async function startExaminer({ port = Number(process.env.EXAMINER_PORT || 0), host = '127.0.0.1' } = {}) {
  const server = http.createServer(async (req, res) => {
    const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true, suite: suiteHash() });
    if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: 'unauthorised' });
    const chunks = []; for await (const c of req) chunks.push(c);
    let b = {}; try { b = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { return send(400, { error: 'bad json' }); }
    try {
      if (req.url === '/prepare') return send(200, await prepare(b));
      if (req.url === '/verdict') return send(200, await verdict(b));
      if (req.url === '/close') return send(200, await close(b));
      send(404, { error: 'not found' });
    } catch (e) { send(500, { error: e.message }); }
  });
  await new Promise(r => server.listen(port, host, r));
  return { server, url: `http://${host}:${server.address().port}`, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(r); }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ex = await startExaminer();
  process.stdout.write(JSON.stringify({ ev: 'examiner_listening', url: ex.url }) + '\n');
}
