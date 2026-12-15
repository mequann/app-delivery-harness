// Harness entry point. Serves the front door (MCP over streamable HTTP) on $PORT.
//   POST /, /mcp   MCP (every call checked: Standard Webhooks signature with the registration secret)
//   GET  /health   liveness
//   POST /hooks/<product_id>   app webhooks (approval.decided, refund.settled), signed with the world's webhook_secret
//   POST /admin/kill {run_id|all}, /admin/unkill   kill switch (needs the secret as Bearer)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { loadConfig } from './config.js';
import { verify } from './frontdoor/auth.js';
import { makeFrontDoor } from './frontdoor/mcp.js';
import { Store, makeLogger } from './core/util.js';
import { Deployer } from './deploy/deployer.js';
import { TrafficChannel } from './traffic/channel.js';
import { Ledger } from './factory/ledger.js';
import { Gate } from './factory/gate.js';
import { Orders } from './factory/orders.js';

const readRaw = (req, limit = 5e6) => new Promise((resolve, reject) => {
  const chunks = []; let n = 0;
  req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', reject);
});
const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };

export async function startHarness(over = {}) {
  const cfg = loadConfig(over);
  fs.mkdirSync(cfg.workdir, { recursive: true });
  const log = over.log || makeLogger(path.join(cfg.workdir, 'logs', 'harness.jsonl'));
  if (!cfg.secret) log({ ev: 'warning', msg: 'no registration secret set: front door accepts unsigned calls (local use only)' });

  let examiner = null;
  if (!cfg.examinerUrl && cfg.spawnExaminer) {
    // The examiner is a separate process with its own token. In the container it
    // runs as another user (docker/entrypoint.sh sets EXAMINER_URL and we skip this).
    const { spawn } = await import('node:child_process');
    const token = crypto.randomBytes(16).toString('hex');
    const port = 20000 + crypto.randomInt(20000);
    examiner = spawn(process.execPath, [path.join(cfg.checksDir, 'examiner', 'server.js')], { env: { ...process.env, EXAMINER_TOKEN: token, EXAMINER_PORT: String(port) }, stdio: ['ignore', 'inherit', 'inherit'] });
    cfg.examinerUrl = `http://127.0.0.1:${port}`; cfg.examinerToken = token;
    for (let i = 0; i < 100; i++) { try { if ((await fetch(cfg.examinerUrl + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
  }

  const store = new Store(path.join(cfg.workdir, 'state'));
  const deployer = new Deployer({ workdir: cfg.workdir, root: cfg.root, log });
  const ledger = new Ledger(cfg.recordsDir);
  const gate = new Gate({ examinerUrl: cfg.examinerUrl, examinerToken: cfg.examinerToken, deployer, recordsDir: cfg.recordsDir, log });
  const orders = new Orders({ cfg, store, deployer, ledger, gate, log });
  const channel = new TrafficChannel({ deployer, store, recordsDir: cfg.recordsDir, runOf: async (pid) => (await store.get('products', pid))?.run_id, log, timeoutMs: cfg.forwardTimeoutMs });
  const newServer = makeFrontDoor({ cfg, orders, channel, log });

  await deployer.restore();
  await orders.resume();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { ok: true, name: cfg.name, version: cfg.version });
      const raw = await readRaw(req);
      const hook = req.method === 'POST' && url.pathname.match(/^\/hooks\/([\w.-]+)$/);
      if (hook) {
        const prod = await store.get('products', hook[1]);
        if (!prod) return json(res, 404, { error: 'unknown product' });
        const v = verify({ secret: prod.world?.webhook_secret, headers: req.headers, rawBody: raw, toleranceS: cfg.signatureToleranceS });
        if (!v.ok) { log({ ev: 'webhook_refused', reason: v.reason, product: hook[1] }); return json(res, v.code, { error: v.reason }); }
        const ev = JSON.parse(raw || '{}');
        const wid = String(req.headers['webhook-id'] || crypto.randomUUID());
        // Through the traffic channel: the same webhook-id twice is one delivery, recorded with the version that served it.
        const work = channel.deliver({ product_id: hook[1], request_id: `wh-${wid}`, kind: ev.type, virtual_now: ev.timestamp, payload: { ...(ev.data || {}), event_id: wid } });
        work.catch(e => log({ ev: 'webhook_error', product: hook[1], webhook_id: wid, error: e.message }));
        // Answer within the 10 s limit. A failure answers 500 so Sim Hours retries.
        // shortcut: work still running at 8 s is answered 202 and not retried if it fails later; persist a retry queue if that shows up in logs.
        const code = await Promise.race([work.then(() => 200, () => 500), new Promise(r => setTimeout(() => r(202), 8000).unref())]);
        return json(res, code, { ok: code !== 500 });
      }
      const auth = verify({ secret: cfg.secret, headers: req.headers, rawBody: raw, toleranceS: cfg.signatureToleranceS });
      if (!auth.ok) { log({ ev: 'auth_refused', reason: auth.reason, path: url.pathname, shape: auth.shape }); return json(res, auth.code, { error: auth.reason }); }
      if (url.pathname.startsWith('/admin/')) {
        const b = raw ? JSON.parse(raw) : {};
        const dir = path.join(cfg.workdir, 'state', 'kill'); fs.mkdirSync(dir, { recursive: true });
        const name = b.all ? 'ALL' : String(b.run_id || '').replace(/[^\w.-]/g, '_');
        if (!name) return json(res, 400, { error: 'run_id or all' });
        if (url.pathname === '/admin/kill') fs.writeFileSync(path.join(dir, name), new Date().toISOString());
        else if (url.pathname === '/admin/unkill') fs.rmSync(path.join(dir, name), { force: true });
        log({ ev: url.pathname.slice(7), target: name });
        return json(res, 200, { ok: true, killed: fs.readdirSync(dir) });
      }
      if (req.method !== 'POST' || !['/', '/mcp'].includes(url.pathname)) return json(res, 404, { error: 'not found' });
      const body = raw ? JSON.parse(raw) : undefined;
      const mcp = newServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => { transport.close(); mcp.close(); });
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      log({ ev: 'http_error', error: e.message });
      if (!res.headersSent) json(res, 400, { error: e.message });
    }
  });
  await new Promise(r => server.listen(cfg.port, cfg.host, r));
  const port = server.address().port;
  log({ ev: 'listening', port, examiner: cfg.examinerUrl });
  const close = async () => {
    await new Promise(r => { server.closeAllConnections?.(); server.close(r); });
    await deployer.stopAll();
    examiner?.kill();
  };
  return { cfg, server, port, url: `http://127.0.0.1:${port}/mcp`, orders, channel, deployer, store, close };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const h = await startHarness();
  const stop = async () => { await h.close(); process.exit(0); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
