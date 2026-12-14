// Product app entry point. Serves GET /health and POST /deliver on $PORT.
// Environment (set by the harness deployer):
//   PORT, PRODUCT_ID, VERSION, WORLD_MCP_URL, WORLD_TOKEN (the app token),
//   STATE_DIR (shared by all versions of this product), PARAMS_FILE.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveApp } from '../lib/http.js';
import { Store } from '../lib/store.js';
import { WorldClient } from '../lib/world.js';
import { Desk } from './desk.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const paramsFile = process.env.PARAMS_FILE || path.join(here, 'params.json');
const params = JSON.parse(fs.readFileSync(paramsFile, 'utf8'));
const version = process.env.VERSION || params.version || 'dev';
const log = (o) => process.stdout.write(JSON.stringify({ t: new Date().toISOString(), v: version, ...o }) + '\n');

const world = new WorldClient({ url: process.env.WORLD_MCP_URL, token: process.env.WORLD_TOKEN, name: `${process.env.PRODUCT_ID}-${version}`, retryBudgetMs: Number(process.env.WORLD_RETRY_MS || 40000), log });
const store = new Store(process.env.STATE_DIR || path.join(here, '..', '.state'));
const desk = new Desk({ world, store, params, version, productId: process.env.PRODUCT_ID || 'refund-desk', log, deadlineMs: Number(process.env.APP_DEADLINE_MS || 50000) });

await serveApp({
  port: Number(process.env.PORT || 0), version,
  onDeliver: async (d) => { const t0 = Date.now(); const r = await desk.handle(d); log({ ev: 'deliver', request_id: d.request_id, kind: d.kind, status: r.status, ms: Date.now() - t0 }); return r; },
});
log({ ev: 'listening', port: process.env.PORT });
