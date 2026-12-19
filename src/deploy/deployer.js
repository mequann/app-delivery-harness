// Runs product versions as child processes and routes traffic blue-green.
// - start(): a version starts beside the live one on its own port and must
//   pass /health before it can take traffic;
// - switchTo(): new deliveries go to the new version at once; the old one
//   keeps the requests it already holds and stops after they finish;
// - forward(): sends one delivery to the live version, tracks in-flight
//   requests per version, and tries the other healthy version if the live
//   process has died.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { sleep, writeJson, readJson } from '../core/util.js';

export async function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer(); s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

// Product apps (some written by a model) get the harness's environment minus its own secrets:
// the registration secret, git credentials and the examiner's token stay with the harness.
const HARNESS_SECRETS = /^(SIMHOURS_REGISTRATION_SECRET|HARNESS_SECRET|FRONT_DOOR_SECRET|HARNESS_GITHUB_TOKEN|GITHUB_TOKEN|GH_TOKEN|EXAMINER_TOKEN|SIMHOURS_GIT_REMOTE|HARNESS_GIT_REMOTE)$/;
export const appBaseEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !HARNESS_SECRETS.test(k)));

export async function linkModules(dir, root) {
  const target = path.join(root, 'node_modules');
  const link = path.join(dir, 'node_modules');
  try { await fsp.lstat(link); return; } catch {}
  await fsp.symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir');
}

export class Deployer {
  constructor({ workdir, root, log = () => {} }) {
    Object.assign(this, { workdir, root, log });
    this.products = new Map(); // pid -> { live, versions: Map(version -> inst) }
    this.liveFile = path.join(workdir, 'state', 'live.json');
  }

  p(pid) { if (!this.products.has(pid)) this.products.set(pid, { live: null, versions: new Map() }); return this.products.get(pid); }

  async start(pid, version, dir, env = {}, { entry = 'app/server.js', healthTimeoutMs = 30000 } = {}) {
    const prod = this.p(pid);
    const existing = prod.versions.get(version);
    if (existing && existing.state !== 'stopped') return existing;
    await linkModules(dir, this.root);
    const port = await freePort();
    const logDir = path.join(this.workdir, 'logs', pid); fs.mkdirSync(logDir, { recursive: true });
    const out = fs.openSync(path.join(logDir, `${version}.log`), 'a');
    const child = spawn(process.execPath, [entry], { cwd: dir, env: { ...appBaseEnv(), ...env, PORT: String(port), VERSION: version, PRODUCT_ID: pid }, stdio: ['ignore', out, out] });
    const inst = { pid, version, dir, env, entry, port, child, state: 'starting', inflight: 0, started: Date.now(), url: `http://127.0.0.1:${port}` };
    prod.versions.set(version, inst);
    child.on('exit', (code) => {
      this.log({ ev: 'app_exit', pid, version, code });
      if (inst.state !== 'stopping' && inst.state !== 'stopped') { inst.state = 'crashed'; if (prod.live === version) this.restart(inst).catch(() => {}); }
      else inst.state = 'stopped';
    });
    const t0 = Date.now();
    while (Date.now() - t0 < healthTimeoutMs) {
      if (inst.state === 'crashed') break;
      try { const r = await fetch(`${inst.url}/health`, { signal: AbortSignal.timeout(1000) }); if (r.ok) { inst.state = 'healthy'; this.log({ ev: 'app_healthy', pid, version, port, ms: Date.now() - t0 }); return inst; } } catch {}
      await sleep(100);
    }
    try { child.kill(); } catch {}
    inst.state = 'stopped';
    throw new Error(`version ${version} of ${pid} did not become healthy`);
  }

  async restart(inst) {
    this.log({ ev: 'app_restart', pid: inst.pid, version: inst.version });
    const prod = this.p(inst.pid); prod.versions.delete(inst.version);
    await this.start(inst.pid, inst.version, inst.dir, inst.env, { entry: inst.entry });
  }

  async health(pid, version) {
    const inst = this.p(pid).versions.get(version);
    if (!inst) return false;
    try { const r = await fetch(`${inst.url}/health`, { signal: AbortSignal.timeout(2000) }); return r.ok; } catch { return false; }
  }

  /** Switch new traffic to `version`; the previous live version drains and stops. */
  async switchTo(pid, version, { drainGraceMs = 3000 } = {}) {
    const prod = this.p(pid);
    const inst = prod.versions.get(version);
    if (!inst || inst.state !== 'healthy') throw new Error(`cannot switch ${pid} to ${version}: not healthy`);
    if (!(await this.health(pid, version))) throw new Error(`cannot switch ${pid} to ${version}: health check failed`);
    const old = prod.live;
    prod.live = version; // one assignment: every forward() after this line goes to the new version
    await this.persist();
    this.log({ ev: 'switch', pid, from: old, to: version });
    if (old && old !== version) this.drain(pid, old, drainGraceMs);
    return { from: old, to: version };
  }

  async drain(pid, version, graceMs) {
    const inst = this.p(pid).versions.get(version);
    if (!inst) return;
    inst.state = 'draining';
    await sleep(graceMs);
    const t0 = Date.now();
    while (inst.inflight > 0 && Date.now() - t0 < 10 * 60000) await sleep(200);
    inst.state = 'stopping';
    try { inst.child.kill(); } catch {}
    this.log({ ev: 'drained', pid, version });
  }

  live(pid) { const prod = this.products.get(pid); if (!prod || !prod.live) return null; return prod.versions.get(prod.live) || null; }

  /** Forward one delivery. Returns {version, body}. */
  async forward(pid, body, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    let lastErr;
    for (let attempt = 0; attempt < 3 && Date.now() < deadline; attempt++) {
      const prod = this.products.get(pid);
      if (!prod || !prod.live) throw new Error(`no live version for product ${pid}`);
      let inst = prod.versions.get(prod.live);
      if (!inst || !['healthy', 'draining'].includes(inst.state)) {
        inst = [...prod.versions.values()].find(v => v.state === 'healthy') || inst;
        if (!inst || inst.state !== 'healthy') { await sleep(300); continue; }
      }
      inst.inflight++;
      try {
        const r = await fetch(`${inst.url}/deliver`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || `app answered ${r.status}`);
        return { version: inst.version, body: j };
      } catch (e) {
        lastErr = e;
        if (e.name === 'TimeoutError' || e.name === 'AbortError') throw new Error(`version ${inst.version} did not answer within ${timeoutMs} ms`);
        await sleep(200);
      } finally { inst.inflight--; }
    }
    throw lastErr || new Error('no healthy version');
  }

  async persist() {
    const data = {};
    for (const [pid, prod] of this.products) {
      const inst = prod.versions.get(prod.live);
      if (inst) data[pid] = { live: prod.live, dir: inst.dir, env: inst.env, entry: inst.entry };
    }
    await writeJson(this.liveFile, data);
  }

  /** After a restart of the harness, bring every product's live version back. */
  async restore() {
    const data = await readJson(this.liveFile, {});
    for (const [pid, d] of Object.entries(data)) {
      try { await this.start(pid, d.live, d.dir, d.env, { entry: d.entry }); await this.switchTo(pid, d.live); }
      catch (e) { this.log({ ev: 'restore_failed', pid, error: e.message }); }
    }
  }

  async startCandidate(pid, version, dir, env) {
    const key = `${pid}#candidate`;
    const inst = await this.start(key, version, dir, env);
    return { url: inst.url, stop: () => { inst.state = 'stopping'; try { inst.child.kill(); } catch {} } };
  }

  versions(pid) { const prod = this.products.get(pid); return prod ? [...prod.versions.values()].map(v => ({ version: v.version, state: v.state, inflight: v.inflight, live: prod.live === v.version })) : []; }

  async stopAll() {
    for (const prod of this.products.values()) for (const inst of prod.versions.values()) { inst.state = 'stopping'; try { inst.child.kill(); } catch {} }
  }
}
