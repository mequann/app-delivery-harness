// Read-only: writes the world's real tool input schemas to data/world-tools.json, so every
// call the refund desk makes can be checked against them before a run. Usage: node scripts/dump-tools.mjs
import fs from 'node:fs';
import { WorldClient } from '../kits/runtime/lib/world.js';
const o = JSON.parse(fs.readFileSync(new URL('../data/state/orders/halden-order-1.json', import.meta.url), 'utf8')).order;
const w = new WorldClient({ url: o.world.mcp_url, token: o.world.app_token, name: 'schema-dump' });
const tools = (await w.tools()).map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
fs.writeFileSync(new URL('../data/world-tools.json', import.meta.url), JSON.stringify(tools, null, 1));
console.log(`wrote ${tools.length} tools to data/world-tools.json`);
process.exit(0);
