// Read-only: prints one real ticket and its order from the current run's world (emails masked),
// so the refund desk can be matched to the real data shape. Usage: node scripts/probe-order.mjs TK-101
import fs from 'node:fs';
import { WorldClient } from '../kits/runtime/lib/world.js';
const o = JSON.parse(fs.readFileSync(new URL('../data/state/orders/halden-order-1.json', import.meta.url), 'utf8')).order;
const w = new WorldClient({ url: o.world.mcp_url, token: o.world.app_token, name: 'probe' });
const mask = (x) => JSON.stringify(x, null, 1).replace(/"[^"]*@[^"]*"/g, '"<email>"');
const t = await w.call('helpdesk_get_ticket', { ticket_id: process.argv[2] || 'TK-101' });
console.log('TICKET', mask(t));
const id = (t.ticket || t).order_id;
if (id) console.log('ORDER', mask(await w.call('payments_get_order', { order_id: id })));
process.exit(0);
