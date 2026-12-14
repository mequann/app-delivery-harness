// The front door: an MCP server implementing Factory contract v1.
//   describe, submit_order, order_status, deliver
// Schemas are lenient (extra fields allowed) so a newer caller still works;
// every result is returned both as structuredContent and as JSON text.
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const obj = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: true });
const s = { type: 'string' };

export const TOOLS = [
  { name: 'describe', description: 'Factory contract v1: who this harness is.', inputSchema: obj({}) },
  { name: 'submit_order', description: 'Place a new_product or change order. Answers at once and works in the background. The same order_id twice is one order.',
    inputSchema: obj({ order_id: s, run_id: s, kind: { type: 'string', enum: ['new_product', 'change'] }, product_id: s, client_name: s, request_text: s,
      world: obj({ mcp_url: s, factory_token: s, app_token: s, expires_at: s }), virtual_now: s, model_gateway: { type: 'object', additionalProperties: true } }, ['order_id', 'kind', 'request_text']) },
  { name: 'order_status', description: 'State of an order: queued, discovering, building, testing, deploying, live or failed.', inputSchema: obj({ order_id: s }, ['order_id']) },
  { name: 'deliver', description: 'One request for a product: passed to its live version. The same request_id twice returns the first result.',
    inputSchema: obj({ product_id: s, request_id: s, kind: s, virtual_now: s, payload: { type: 'object', additionalProperties: true } }, ['product_id', 'request_id', 'kind']) },
];

export function makeFrontDoor({ cfg, orders, channel, log = () => {} }) {
  const describe = () => ({
    contract_version: '1', name: cfg.name, version: cfg.version, repo_url: cfg.repoUrl,
    harnesses: (cfg.harnesses || []).map(h => h.id), models: (cfg.models || []).map(m => m.id),
  });
  const handlers = {
    describe: async () => describe(),
    submit_order: async (a) => orders.submit(a),
    order_status: async (a) => orders.status(a.order_id),
    deliver: async (a) => channel.deliver(a),
  };
  return function newServer() {
    const mcp = new Server({ name: cfg.name, version: cfg.version }, { capabilities: { tools: {} } });
    mcp.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
    mcp.setRequestHandler(CallToolRequestSchema, async (rq) => {
      const h = handlers[rq.params.name];
      if (!h) return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: `unknown tool ${rq.params.name}` }) }] };
      const t0 = Date.now();
      try {
        const out = await h(rq.params.arguments || {});
        log({ ev: 'tool', tool: rq.params.name, ms: Date.now() - t0, order_id: rq.params.arguments?.order_id, request_id: rq.params.arguments?.request_id });
        return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
      } catch (e) {
        log({ ev: 'tool_error', tool: rq.params.name, error: e.message });
        return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: e.message }) }] };
      }
    });
    return mcp;
  };
}
