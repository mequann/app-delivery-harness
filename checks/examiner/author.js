// HOLDOUT. The examiner's check author for an unknown client. It writes
// scenario checks from the mold's rules with a model from a different family
// than the builder (EXAMINER_MODEL, default an OpenAI model when the gateway
// offers one). Scenarios are saved in the examiner's records, never in the
// product repo. With no model, only the invariant checks run, and the verdict
// says so.
import fs from 'node:fs/promises';
import path from 'node:path';
import { Gateway } from '../../kits/runtime/lib/gateway.js';

export async function writeScenarios({ mold, recordsDir, productId, tools }) {
  const file = path.join(recordsDir, productId, `scenarios-mold-v${mold.version}.json`);
  try { const cached = JSON.parse(await fs.readFile(file, 'utf8')); return { ...cached, file }; } catch {}
  const env = process.env;
  const gw = new Gateway({ openaiBase: env.SIMHOURS_MODEL_OPENAI_BASE_URL || env.MODEL_OPENAI_BASE_URL, anthropicBase: env.SIMHOURS_MODEL_ANTHROPIC_BASE_URL || env.MODEL_ANTHROPIC_BASE_URL, apiKey: env.SIMHOURS_MODEL_API_KEY || env.MODEL_API_KEY, budgetUsd: env.EXAMINER_BUDGET_USD ? Number(env.EXAMINER_BUDGET_USD) : (env.SIMHOURS_BUDGET_USD ? Number(env.SIMHOURS_BUDGET_USD) * 0.1 : 1) });
  if (!gw.available()) return { list: [], model: null, note: 'no model gateway: invariant checks only' };
  const model = env.EXAMINER_MODEL || (gw.openaiBase ? 'gpt-5-mini' : 'claude-haiku-5-5');
  const r = await gw.json({
    model, maxTokens: 4000,
    system: 'You are an examiner writing acceptance checks from a client\'s rules. You never see the code under test. Answer only with JSON.',
    prompt: `Rules (from the client's people):\n${mold.rules.map(x => `${x.id}: ${x.text}`).join('\n')}\n\nParameters: ${JSON.stringify(mold.parameters || {}).slice(0, 4000)}\n\nDelivery kinds and example payloads: ${JSON.stringify(mold.delivery_kinds || []).slice(0, 4000)}\n\nChanges (each applies from its effective time): ${JSON.stringify((mold.changes || []).map(c => ({ effective_from: c.effective_from, patch: c.patch }))).slice(0, 3000)}\n\nCover every rule id with at least one check where its effect shows in the calls the app makes. World tools the app can call:\n${tools.map(t => `${t.name}: ${JSON.stringify(t.inputSchema?.properties || {})}`).join('\n').slice(0, 6000)}\n\nWrite up to 20 checks. Each: {"id":"...","rules":["..."],"money":true|false,"delivery":{"kind":"...","payload":{...}},"expect_calls":[{"tool":"substring of tool name","args_include":{...}}],"forbid_calls":[{"tool":"..."}]}. Use only payloads the rules make predictable. JSON: {"checks":[...]}`,
  });
  const list = Array.isArray(r.value?.checks) ? r.value.checks.filter(c => c.id && c.delivery?.kind) : [];
  const out = { list, model: r.model, tokens_in: r.tokens_in, tokens_out: r.tokens_out, cost_usd: r.cost_usd, written_at: new Date().toISOString() };
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(out, null, 2));
  return { ...out, file };
}
