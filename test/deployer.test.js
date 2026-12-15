// Blue-green: a steady stream of deliveries while v1 -> v2 switches; none dropped.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Deployer } from '../src/deploy/deployer.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function app(dir) {
  fs.mkdirSync(path.join(dir, 'app'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'kits', 'runtime', 'lib'), path.join(dir, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(dir, 'app', 'server.js'), `import { serveApp } from '../lib/http.js';
serveApp({ port: Number(process.env.PORT), version: process.env.VERSION, onDeliver: async (d) => { await new Promise(r => setTimeout(r, 150)); return { status: 'handled', summary: 'ok ' + d.request_id }; } });`);
}

test('switch under load drops no delivery and the old version drains', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-'));
  const d1 = path.join(work, 'v1'), d2 = path.join(work, 'v2'); app(d1); app(d2);
  const dep = new Deployer({ workdir: work, root: ROOT });
  try {
    await dep.start('p', 'v1', d1, {}); await dep.switchTo('p', 'v1');
    let n = 0, stop = false;
    const results = [];
    const pump = (async () => { while (!stop) { const id = `r${n++}`; results.push(dep.forward('p', { request_id: id }, 5000).then(r => r.version, e => 'ERR ' + e.message)); await new Promise(r => setTimeout(r, 10)); } })();
    await new Promise(r => setTimeout(r, 300));
    await dep.start('p', 'v2', d2, {});
    await dep.switchTo('p', 'v2', { drainGraceMs: 200 });
    await new Promise(r => setTimeout(r, 500));
    stop = true; await pump;
    const v = await Promise.all(results);
    assert.equal(v.filter(x => x.startsWith('ERR')).length, 0, v.find(x => x.startsWith('ERR')));
    assert.ok(v.includes('v1') && v.includes('v2'));
    const firstV2 = v.indexOf('v2');
    assert.ok(v.slice(firstV2 + 5).every(x => x === 'v2'), 'traffic stays on v2 after the switch');
    await new Promise(r => setTimeout(r, 800));
    assert.equal(dep.versions('p').find(x => x.version === 'v1').state === 'stopped' || dep.versions('p').find(x => x.version === 'v1').state === 'stopping', true);
  } finally { await dep.stopAll(); }
});

function appWith(dir, body) {
  fs.mkdirSync(path.join(dir, 'app'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'kits', 'runtime', 'lib'), path.join(dir, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(dir, 'app', 'server.js'), body);
}
const crashy = `import { serveApp } from '../lib/http.js';
serveApp({ port: Number(process.env.PORT), version: process.env.VERSION, onDeliver: async (d) => { if (d.crash) setTimeout(() => process.exit(1), 5); return { status: 'handled', summary: 'pid ' + process.pid }; } });`;

test('a live version that crashes is restarted and keeps serving', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-'));
  const d1 = path.join(work, 'v1'); appWith(d1, crashy);
  const dep = new Deployer({ workdir: work, root: ROOT });
  try {
    await dep.start('p', 'v1', d1, {}); await dep.switchTo('p', 'v1');
    const before = (await dep.forward('p', { request_id: 'a', crash: true }, 5000)).body.summary;
    let after;
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 100));
      try { after = (await dep.forward('p', { request_id: 'b' }, 3000)).body.summary; if (after !== before) break; } catch {}
    }
    assert.ok(after && after !== before, `a new process serves (${before} -> ${after})`);
    assert.equal(dep.live('p').version, 'v1');
  } finally { await dep.stopAll(); }
});

test('a version that never becomes healthy is refused, and traffic cannot be switched to it', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-'));
  const bad = path.join(work, 'bad'); appWith(bad, `process.exit(3);`);
  const good = path.join(work, 'good'); app(good);
  const dep = new Deployer({ workdir: work, root: ROOT });
  try {
    await dep.start('p', 'v1', good, {}); await dep.switchTo('p', 'v1');
    const t0 = Date.now();
    await assert.rejects(dep.start('p', 'v2', bad, {}, { healthTimeoutMs: 10000 }), /did not become healthy/);
    assert.ok(Date.now() - t0 < 5000, 'a crash is noticed without waiting out the timeout');
    await assert.rejects(dep.switchTo('p', 'v2'), /not healthy/);
    await assert.rejects(dep.switchTo('p', 'v9'), /not healthy/);
    assert.equal((await dep.forward('p', { request_id: 'x' }, 3000)).version, 'v1', 'v1 still live');
    await assert.rejects(dep.forward('unknown', { request_id: 'x' }, 1000), /no live version/);
  } finally { await dep.stopAll(); }
});

test('after a harness restart the live version comes back from the saved state', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-'));
  const d1 = path.join(work, 'v1'); app(d1);
  const a = new Deployer({ workdir: work, root: ROOT });
  await a.start('p', 'v1', d1, { EXTRA: '1' }); await a.switchTo('p', 'v1');
  await a.stopAll();
  const b = new Deployer({ workdir: work, root: ROOT });
  try {
    await b.restore();
    assert.equal(b.live('p').version, 'v1');
    assert.equal(b.live('p').env.EXTRA, '1');
    assert.equal((await b.forward('p', { request_id: 'r' }, 5000)).body.summary, 'ok r');
  } finally { await b.stopAll(); }
});
