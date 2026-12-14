// Serves a HaldenWorld over MCP (streamable HTTP), the way Sim Hours serves the
// world: Authorization: Bearer <factory or app token>.
import http from 'node:http';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { HaldenWorld } from './world-model.js';

export async function startFakeWorld({ port = 0, world = new HaldenWorld() } = {}) {
  const server = http.createServer(async (req, res) => {
    if (req.url.startsWith('/admin')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true })); }
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const mcp = new Server({ name: 'fake-simhours-world', version: '1.0.0' }, { capabilities: { tools: {} } });
    mcp.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: Object.values(world.tools).map(t => ({ name: t.name, description: `${t.name} (${t.token || 'either'} token)`, inputSchema: t.schema })),
    }));
    mcp.setRequestHandler(CallToolRequestSchema, async (rq) => {
      const r = world.call(token, rq.params.name, rq.params.arguments || {});
      if (r.error) return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: r.error }) }] };
      return { content: [{ type: 'text', text: JSON.stringify(r.result) }], structuredContent: r.result };
    });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); mcp.close(); });
    await mcp.connect(transport);
    await transport.handleRequest(req, res);
  });
  await new Promise(r => server.listen(port, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/mcp`;
  return { world, url, server, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(r); }) };
}
