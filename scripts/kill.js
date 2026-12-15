// Kill switch: stops model spending and new stage runs for one run (or all).
//   node scripts/kill.js <run_id> [--off] [--url http://127.0.0.1:8080] [--secret ...]
//   node scripts/kill.js --all [--off]
// It goes through the front door, so it needs the registration secret.
import { sign } from '../src/frontdoor/auth.js';

import fs from 'node:fs';
const envFile = new URL('../.env', import.meta.url);
if (fs.existsSync(envFile)) process.loadEnvFile(envFile.pathname.replace(/^\/([A-Za-z]:)/, '$1'));

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const url = opt('--url', process.env.HARNESS_URL || 'http://127.0.0.1:8080').replace(/\/mcp$/, '');
const secret = opt('--secret', process.env.SIMHOURS_REGISTRATION_SECRET || process.env.HARNESS_SECRET || '');
const runId = args.find((x, i) => !x.startsWith('--') && !['--url', '--secret'].includes(args[i - 1]));
const body = JSON.stringify(args.includes('--all') ? { all: true } : { run_id: runId });
const r = await fetch(`${url}/admin/${args.includes('--off') ? 'unkill' : 'kill'}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...sign(secret, body) },
  body,
});
console.log(r.status, await r.text());
