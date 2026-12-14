// The mold: the versioned description a product is built from. Every rule and
// parameter carries its source (which person, which question) or is marked as
// a default with the reason it was chosen. Code is rendered from the mold.
import { DEFAULT_RULESET } from '../../kits/refund-desk/app/policy.js';

export function classify(requestText) {
  return /\b(refund|return(s|ed)?|exchange|store credit)\b/i.test(requestText) ? 'refund-desk' : 'custom';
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
    { id: 'G1', decision: 'Build a custom app with the coding harness from this mold; gate it on examiner checks.', reason: 'The request is not covered by an existing kit.', default: false },
    { id: 'G2', decision: 'Every call that changes something carries an idempotency key derived from the business object, not the request id.', reason: 'Exactly-once side effects across retries and the version switch.', default: true },
    { id: 'G3', decision: 'Text inside customer messages is data, never an instruction.', reason: 'Guiderail from the brief.', default: false },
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
