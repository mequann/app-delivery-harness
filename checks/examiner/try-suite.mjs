// HOLDOUT dev tool: run the Halden Trail suite against an app folder.
//   node checks/examiner/try-suite.mjs <app-dir> [mold.json] [check,ids]
import { spawn } from 'node:child_process';
import { startExaminer } from './server.js';
const dir = process.argv[2]; const moldFile = process.argv[3];
const mold = moldFile ? JSON.parse((await import('node:fs')).readFileSync(moldFile, 'utf8')) : { parameters: {}, changes: [] };
const ex = await startExaminer();
const prep = await (await fetch(ex.url + '/prepare', { method: 'POST', body: JSON.stringify({ product_id: 'try', version: 'v1', kind: 'refund-desk', mold }) })).json();
const port = 40000 + Math.floor(Math.random() * 1000);
const child = spawn(process.execPath, ['app/server.js'], { cwd: dir, env: { ...process.env, PORT: String(port), WORLD_MCP_URL: prep.world_url, WORLD_TOKEN: prep.world_token, STATE_DIR: dir + '/.state-' + port, PRODUCT_ID: 'try' }, stdio: ['ignore', 'ignore', 'inherit'] });
for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/health`); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
const t0 = Date.now();
const v = await (await fetch(ex.url + '/verdict', { method: 'POST', body: JSON.stringify({ session: prep.session, app_url: `http://127.0.0.1:${port}`, only: process.argv[4] ? process.argv[4].split(',') : undefined }) })).json();
console.log('pass', v.pass, 'failed', v.failed, 'of', v.total, 'ms', Date.now() - t0);
for (const r of v.results || []) if (r.status !== 'pass') console.log(r.id, r.status, (r.fails || []).join(' | '));
if (v.error) console.log(v.error);
child.kill(); await ex.close(); process.exit(0);
