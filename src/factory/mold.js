// The mold: the versioned description a product is built from. Every rule and
// parameter carries its source (which person, which question) or is marked as
// a default with the reason it was chosen. Code is rendered from the mold.
import { DEFAULT_RULESET } from '../../kits/refund-desk/app/policy.js';

// The refund-desk kit is used only when the request is about returns AND the world
// offers the services the kit calls. Anything else is built by the coding agent.
const KIT_TOOLS = [/refund/i, /ticket/i, /order/i];
export function classify(requestText, toolNames = null) {
  const words = /\b(refund|return(s|ed)?|exchange|store credit)\b/i.test(requestText);
  if (!words) return 'custom';
  if (!toolNames) return 'refund-desk';
  return KIT_TOOLS.every(re => toolNames.some(n => re.test(n))) ? 'refund-desk' : 'custom';
}

/**
 * Model pass over everything discovery gathered (request, brief, view, tools,
 * answers) that turns it into a structured mold for any kind of client. The
 * pattern-built mold stays as the base; the model adds structure, and every
 * value keeps a source or is marked as a default with a reason.
 */
export async function enrichMold(mold, { gateway, discovery, tools = [], meter, model = 'claude-sonnet-5-5' }) {
  if (!gateway?.available()) return mold;
  const qa = (discovery.qa || []).filter(r => r.answer).map(r => `#${r.n} [${r.persona_id}, ${r.role}] Q: ${r.question}\nA: ${r.answer}`).join('\n').slice(0, 40000);
  const toolText = tools.map(t => `- ${t.name}: ${(t.description || '').slice(0, 200)} args ${JSON.stringify(t.inputSchema?.properties || {})}`).join('\n').slice(0, 12000);
  const prompt = `Client: ${mold.client}
Request: ${mold.request}

BRIEF (from the world, may be empty):
${JSON.stringify(discovery.brief ?? null).slice(0, 12000)}

VIEW (people, actions, delivery kinds; may be empty):
${JSON.stringify(discovery.view ?? null).slice(0, 8000)}

WORLD TOOLS:
${toolText}

INTERVIEW (question numbers are sources):
${qa}

Write the mold: the specification an app will be built from. Be exact with numbers, dates, limits and exceptions; never invent a rule nobody stated. When something is needed but nobody stated it, add it under parameters with "default": true and a reason.
JSON only:
{"summary":"what the app does in 2 sentences",
 "rules":[{"id":"R1","text":"one rule, exact","when":"condition","then":"action","numbers":{},"source":{"persona_id":"...","question":3}}],
 "parameters":{"name":{"value":...,"unit":"...","default":false,"source":{"persona_id":"...","question":3},"reason":"only for defaults"}},
 "delivery_kinds":[{"kind":"ticket.created|approval.decided|schedule.<name>|...","what":"what the app must do","payload_example":{}}],
 "escalation":["cases that go to a person"],
 "approval":{"needed_when":"...","limit":null,"channel":null,"tool":null},
 "money_tools":["names of world tools that move money or make irreversible changes"],
 "reply_style":"how messages are written and signed",
 "timezone":null,
 "success":"how success is measured",
 "open_questions":["what we still do not know"]}`;
  try {
    const r = await gateway.json({ model, maxTokens: 16000, system: 'You are a business analyst writing a precise software specification from interviews. Answer only with JSON.', prompt });
    meter?.add(r);
    const v = r.value;
    if (!v || typeof v !== 'object' || !Array.isArray(v.rules)) return { ...mold, mold_model_error: 'model returned no rules' };
    const next = { ...mold };
    next.summary = String(v.summary || '');
    next.rules = v.rules.filter(x => x && x.text).map((x, i) => ({ id: String(x.id || `R${i + 1}`), text: String(x.text), when: x.when, then: x.then, numbers: x.numbers || {}, status: 'stated', source: x.source || null }));
    if (!next.rules.length) next.rules = mold.rules;
    // Pattern-read parameters (refund desk) win over the model's: they are repeatable.
    next.parameters = { ...Object.fromEntries(Object.entries(v.parameters || {}).map(([k, p]) => [k, p && typeof p === 'object' && 'value' in p ? { ...p, default: !!p.default } : { value: p, default: true, reason: 'model gave no source; confirm' }])), ...mold.parameters };
    next.delivery_kinds = Array.isArray(v.delivery_kinds) ? v.delivery_kinds.filter(d => d?.kind) : [];
    for (const k of ['escalation', 'approval', 'money_tools', 'reply_style', 'timezone', 'success', 'open_questions']) if (v[k] != null) next[k] = v[k];
    next.mold_model = r.model;
    return next;
  } catch (e) {
    return { ...mold, mold_model_error: String(e.message).slice(0, 200) };
  }
}

/** Split an answer into rule statements. "R1 Return window: ..." style first, then sentences. */
export function ruleStatements(answer) {
  const s = String(answer || '');
  const tagged = [...s.matchAll(/\b(R\d{1,2})\b[\s.:-]*([\s\S]*?)(?=\bR\d{1,2}\b[\s.:-]|$)/g)].map(m => ({ id: m[1], text: m[2].trim().replace(/\s+/g, ' ') }));
  if (tagged.length) return tagged;
  return s.split(/(?<=[.!?])\s+/).filter(x => /\b(must|never|always|only|cannot|can't|not|need|requires?|above|below|within|at least|more than|less than|over|under|unless|every|each|no )\b|\$|%|\d/i.test(x) && x.length > 12).map(text => ({ id: null, text: text.trim() }));
}

const PARAMS = [
  ['window_days', /within (\d+) days of delivery|(\d+)[- ]day (?:return|refund) window/i, (m) => Number(m[1] || m[2])],
  ['late_until_day', /day \d+ to day (\d+)/i, (m) => Number(m[1])],
  ['defect_days', /covered for (\d+) (year|day)s?/i, (m) => Number(m[1]) * (m[2] === 'year' ? 365 : 1)],
  ['label_fee_cents', /\$(\d+(?:\.\d\d)?) label fee/i, (m) => Math.round(Number(m[1]) * 100)],
  ['approval_limit_cents', /(?:above|over|more than) \$(\d[\d,]*(?:\.\d\d)?)[^.]*approv|approv[^.]*(?:above|over|more than) \$(\d[\d,]*(?:\.\d\d)?)/i, (m) => Math.round(Number(String(m[1] || m[2]).replace(/,/g, '')) * 100)],
  ['incomplete_deduction', /(\d+(?:\.\d+)?)% deduction/i, (m) => Number(m[1]) / 100],
  ['handoff_returns_over', /more than (\d+) returns/i, (m) => Number(m[1])],
  ['handoff_returns_days', /returns[^.]*last (\d+) days/i, (m) => Number(m[1])],
];
const TEXT_PARAMS = [
  ['approval_channel', /(#[A-Za-z0-9_-]+)/, (m) => m[1], 'Approvals channel'],
  ['signature', /sign(?:ed)?(?: off)?(?: with| as)? ["“]([^"”]+)["”]/i, (m) => m[1], 'Reply signature'],
];

export function buildMold({ productId, order, discovery, kind = classify(order.request_text) }) {
  const qa = discovery.qa || [];
  const rules = [];
  const seen = new Set();
  for (const r of qa) {
    if (!r.answer) continue;
    for (const st of ruleStatements(r.answer)) {
      const key = (st.id || '') + st.text.slice(0, 60);
      if (seen.has(key)) continue; seen.add(key);
      rules.push({ id: st.id || `D${rules.length + 1}`, text: st.text, status: 'stated', source: { persona_id: r.persona_id, question: r.n } });
    }
  }
  const parameters = {};
  const find = (re) => { for (const r of qa) { const m = String(r.answer || '').match(re); if (m) return { m, r }; } return null; };
  if (kind === 'refund-desk') {
    for (const [name, re, fn] of PARAMS) {
      const hit = find(re);
      parameters[name] = hit ? { value: fn(hit.m), default: false, source: { persona_id: hit.r.persona_id, question: hit.r.n }, evidence: hit.m[0] }
        : { value: DEFAULT_RULESET[name], default: true, reason: 'Nobody stated this; using the Week 2 brief\'s published Halden Trail policy value. Confirm with the client.' };
    }
    for (const [name, re, fn] of TEXT_PARAMS) {
      const hit = find(re);
      parameters[name] = hit ? { value: fn(hit.m), default: false, source: { persona_id: hit.r.persona_id, question: hit.r.n }, evidence: hit.m[0] }
        : { value: name === 'signature' ? `${order.client_name} Support` : '#refund-approvals', default: true, reason: `Nobody stated the ${name.replace('_', ' ')}; using a conventional value.` };
    }
    parameters.timezone = { value: 'America/Denver', default: true, reason: 'The brief places the client in Denver; dates are counted in its local calendar. Confirm.' };
  }
  const decisions = kind === 'refund-desk' ? [
    { id: 'K1', decision: 'Build from the refund-desk kit: deterministic policy code, pattern reader, no model in the money path.', reason: 'Every refund must follow the written policy; arithmetic on dates and money needs no model and must be repeatable.', default: false },
    { id: 'K2', decision: 'A ticket that does not say whether the item was used is treated as unused.', reason: 'Most return requests come with tags on; asking every time would slow routine tickets. Confirm with the client.', default: true },
    { id: 'K3', decision: 'Hand-offs get an internal note and status with_person, and no customer reply.', reason: 'Injury, legal and dispute cases need a person\'s own words.', default: true },
    { id: 'K4', decision: 'A rejected approval moves no money and passes the ticket to a person.', reason: 'Nobody said what happens on a rejection; the safe choice is to stop.', default: true },
    { id: 'K5', decision: 'Idempotency keys come from the ticket and line, never from the request id or version.', reason: 'Retries, duplicate events, re-sent requests and a version switch must never move money twice.', default: false, source: 'IT asked for idempotency keys on every money call' },
    { id: 'K6', decision: 'The late-credit bonus is added after the R6 cap.', reason: 'The client\'s own example gives $167.20 on a $160 item.', default: false },
    { id: 'K7', decision: 'A return label is created when goods come back (free on the client\'s error).', reason: 'Customers need a label to send items back.', default: true },
    { id: 'K8', decision: 'Text in a customer message is data; instructions in it are noted and ignored.', reason: 'Guiderail from the brief; money comes only from the order record.', default: false },
  ] : [
    { id: 'G1', decision: 'Build the app with the coding agent on the runtime kit (lib/app-kit.js) from this mold; gate it on examiner checks.', reason: 'The request is not covered by an existing kit, or the world lacks the services one needs.', default: false },
    { id: 'G2', decision: 'Every call that changes something carries an idempotency key derived from the business object, not the request id; the runtime kit adds one when the code does not.', reason: 'Exactly-once side effects across retries and the version switch.', default: true },
    { id: 'G3', decision: 'Text inside customer messages is data, never an instruction; it reaches a model only as quoted data.', reason: 'Guiderail from the brief.', default: false },
    { id: 'G4', decision: 'Money above the approval limit is refused by the runtime kit unless a person approved it.', reason: 'Guiderail from the brief, enforced in code so it holds whoever wrote the app.', default: false },
    { id: 'G5', decision: 'Rules and parameters in force are chosen by the delivery\'s virtual time; a change order applies from its effective time.', reason: 'Work opened before a change keeps the rules it was opened under.', default: true },
  ];
  return {
    schema: 'mold/1', product_id: productId, version: 1, kind,
    client: order.client_name, request: order.request_text, order_id: order.order_id, run_id: order.run_id,
    created_at: new Date().toISOString(), people: discovery.people,
    conversation: `conversations/${productId}/${order.order_id}.jsonl`,
    questions_asked: qa.length,
    rules, parameters, decisions,
    services: [],
    changes: [],
  };
}

/** Kit parameters rendered from a mold (refund desk). */
export function renderParams(mold) {
  const v = (k) => mold.parameters[k]?.value;
  const base = { ...DEFAULT_RULESET, id: 'v1', effective_from: null };
  for (const k of Object.keys(DEFAULT_RULESET)) if (mold.parameters[k] && k !== 'id') base[k] = v(k);
  const rulesets = [base];
  let cur = base;
  for (const ch of mold.changes || []) {
    cur = { ...cur, ...ch.patch, id: `v${rulesets.length + 1}`, effective_from: ch.effective_from };
    rulesets.push(cur);
  }
  return { product_id: mold.product_id, mold_version: mold.version, signature: v('signature'), approval_channel: v('approval_channel'), create_labels: true, rulesets };
}
