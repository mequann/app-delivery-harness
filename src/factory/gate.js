// The gate: a version is released only when the examiner's verdict passes.
// The harness never reads the checks; it starts the candidate wired to the
// examiner's world and asks the examiner for a verdict over HTTP.
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { writeJson } from '../core/util.js';

export class Gate {
  constructor({ examinerUrl, examinerToken, deployer, recordsDir, log = () => {} }) {
    Object.assign(this, { examinerUrl, examinerToken, deployer, recordsDir, log });
  }
  // node:http, not fetch: fetch drops a response whose headers take over 300 s, and a verdict can.
  call(p, body) {
    const data = JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const req = http.request(this.examinerUrl + p, { method: 'POST', timeout: 20 * 60000, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), authorization: `Bearer ${this.examinerToken}` } }, (res) => {
        let s = ''; res.setEncoding('utf8'); res.on('data', c => { s += c; });
        res.on('end', () => {
          let j = {}; try { j = JSON.parse(s || '{}'); } catch {}
          if (res.statusCode >= 400) reject(new Error(`examiner ${p}: ${j.error || res.statusCode}`)); else resolve(j);
        });
      });
      req.on('timeout', () => req.destroy(new Error(`examiner ${p}: no answer in 20 min`)));
      req.on('error', reject);
      req.end(data);
    });
  }
  async evaluate({ productId, version, kind, mold, dir, practice }) {
    const prep = await this.call('/prepare', { product_id: productId, version, kind, mold, practice });
    const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), `cand-${productId}-`));
    let cand;
    try {
      cand = await this.deployer.startCandidate(productId, version, dir, { WORLD_MCP_URL: prep.world_url, WORLD_TOKEN: prep.world_token, STATE_DIR: stateDir });
      const v = await this.call('/verdict', { session: prep.session, app_url: cand.url });
      const rec = { product_id: productId, version, kind, pass: v.pass, total: v.total, failed: v.failed, rules: v.rules, repeats: v.repeats, suite: v.suite, failures: (v.results || []).filter(r => r.status === 'fail').map(r => ({ id: r.id, rules: r.rules, fails: r.fails })), not_applicable: (v.results || []).filter(r => r.status === 'not_applicable').map(r => r.id), ms: v.ms, at: new Date().toISOString(), released: v.pass };
      await writeJson(path.join(this.recordsDir, 'gate', productId, `${version}.json`), rec);
      this.log({ ev: 'gate', product: productId, version, pass: v.pass, failed: v.failed, total: v.total });
      return rec;
    } finally {
      cand?.stop();
      await this.call('/close', { session: prep.session }).catch(() => {});
      await fs.rm(stateDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
