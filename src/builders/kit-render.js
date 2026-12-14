// Deterministic "coding harness": renders a pre-written kit into the product
// repo from the mold. No model. The refund-desk kit's policy values all come
// from the mold (params.json), so a change order is a re-render.
import fs from 'node:fs/promises';
import path from 'node:path';
import { renderParams } from '../factory/mold.js';

export async function renderKit({ kit, root, repoDir, mold, version }) {
  const src = path.join(root, 'kits', kit, 'app');
  await fs.rm(path.join(repoDir, 'app'), { recursive: true, force: true });
  await fs.cp(src, path.join(repoDir, 'app'), { recursive: true });
  await fs.cp(path.join(root, 'kits', 'runtime', 'lib'), path.join(repoDir, 'lib'), { recursive: true });
  const params = kit === 'refund-desk' ? renderParams(mold) : { product_id: mold.product_id, mold_version: mold.version, mold };
  params.version = version;
  await fs.writeFile(path.join(repoDir, 'app', 'params.json'), JSON.stringify(params, null, 2) + '\n');
  await writeProductPackage(repoDir, mold, kit);
  return { files: ['app/', 'lib/', 'app/params.json', 'package.json'], params };
}

export async function writeProductPackage(repoDir, mold, kit) {
  const sdk = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url), 'utf8')).dependencies['@modelcontextprotocol/sdk'];
  await fs.writeFile(path.join(repoDir, 'package.json'), JSON.stringify({ name: mold.product_id, private: true, type: 'module', scripts: { start: 'node app/server.js' }, dependencies: { '@modelcontextprotocol/sdk': sdk } }, null, 2) + '\n');
  await fs.writeFile(path.join(repoDir, 'README.md'), `# ${mold.client}: ${mold.product_id}\n\nBuilt by the TRP2 delivery harness from \`mold.json\` (version ${mold.version}).\nKit/harness: ${kit}. The app serves \`GET /health\` and \`POST /deliver\` on \`$PORT\`.\n\n- \`mold.json\`: what the app does, its rules with sources, defaults marked, decisions with reasons.\n- \`issues/\`: the issues the harness opened; every commit names one.\n- \`app/\`: the code. \`lib/\`: the shared world client and store.\n`);
}
