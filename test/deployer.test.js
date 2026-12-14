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
