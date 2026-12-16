// Discovery: ask the client's people questions through the world's ask_person
// tool until there is enough to build, logging every question and answer under
// conversations/<product>/<order>.jsonl (and a readable .md beside it).
import path from 'node:path';
import fs from 'node:fs/promises';
import { appendJsonl, nowIso } from '../core/util.js';

export const UNIVERSAL = [
  ['goal', 'What should this software achieve for you, and how will you measure whether it works?'],
  ['rules', 'What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.'],
  ['escalation', 'Which cases should always go to a person instead of being decided by the software?'],
  ['approval', 'When does money or a decision need approval: who approves, in which channel, and above what amount?'],
  ['systems', 'Which systems will it use, and what errors, retries, duplicate events or other quirks should it expect?'],
  ['style', 'How should messages to customers be written and signed?'],
  ['edge', 'What edge cases or past mistakes should we know about, and has anything changed recently?'],
];

// Extra questions by role keyword. Each is asked only of people whose role matches.
export const BY_ROLE = [
  [/financ|account|billing|payment/i, [
    ['fees', 'What fees, shipping costs or deductions apply, and when are they waived?'],
    ['caps', 'Is there a cap on how much can be paid back, and how should repeat or partial refunds be handled?'],
    ['payment_method', 'Where should money go back to: the original payment method, credit, or something else?'],
  ]],
  [/support|service|lead|agent|desk/i, [
    ['window', 'What is the time window for this, how are days counted, and what happens when a request is late?'],
    ['defects', 'How do you handle defective or damaged items, and for how long are they covered?'],
    ['final_sale', 'Are there items that cannot be returned, such as final sale or clearance?'],
    ['missing', 'What happens when something comes back incomplete or missing parts?'],
    ['gifts', 'How are gifts handled?'],
    ['identification', 'How do we identify the customer and their order, and what if we cannot?'],
    ['late', 'A return asked for after the return window: until which day after delivery do we still accept it, and what do we offer then (refund, store credit, exchange)?'],
    ['kits', 'How are kits, bundles or sets handled when only part comes back?'],
  ]],
  [/\bIT\b|tech|engineer|system|platform|ops/i, [
    ['events', 'How do approvals or other decisions reach the software, and can events arrive twice?'],
    ['mode', 'Are we in test mode, and what safeguards should every call that changes something have?'],
  ]],
  [/head|director|manager|owner|ceo|chief|vp/i, [
    ['success', 'What numbers would tell you this succeeded, and what must never happen?'],
  ]],
];

// The first array of person-like objects anywhere in view (people may sit under world, brief, ...).
function findPeople(v, depth = 0) {
  if (!v || typeof v !== 'object' || depth > 5) return [];
  for (const k of ['people', 'personas', 'persons', 'contacts']) {
    const l = v[k]; const arr = Array.isArray(l) ? l : (l && typeof l === 'object' ? Object.values(l) : null);
    if (arr?.length) return arr;
  }
  if (Array.isArray(v) && v.length && v.every(x => x && typeof x === 'object' && (x.persona_id || (x.name && (x.role || x.title))))) return v;
  for (const x of Object.values(v)) { const r = findPeople(x, depth + 1); if (r.length) return r; }
  return [];
}

export function normalisePeople(view) {
  const list = findPeople(view);
  return list.map(p => ({
    id: p.persona_id || p.id || p.handle || p.name,
    name: p.name || p.display_name || p.persona_id || p.id,
    role: p.role || p.title || p.description || '',
  })).filter(p => p.id);
}

export function planQuestions(people, { max = 48 } = {}) {
  const plan = [];
  for (const p of people) {
    for (const [purpose, q] of UNIVERSAL) plan.push({ persona: p, purpose, question: q });
    for (const [re, qs] of BY_ROLE) if (re.test(`${p.role} ${p.name}`)) for (const [purpose, q] of qs) plan.push({ persona: p, purpose, question: q });
  }
  // Interleave so a cap still covers everyone's universal questions first.
  plan.sort((a, b) => rank(a) - rank(b));
  return plan.slice(0, max);
}
const rank = (x) => (UNIVERSAL.findIndex(u => u[0] === x.purpose) >= 0 ? UNIVERSAL.findIndex(u => u[0] === x.purpose) : 10);

export async function discover({ world, order, productId, gateway, recordsDir, log = () => {}, meter, maxQuestions = 48, followUps = 8 }) {
  const file = path.join(recordsDir, 'conversations', productId, `${order.order_id}.jsonl`);
  let view = {};
  try { view = await world.call('view', {}); } catch (e) { log({ ev: 'view_failed', error: e.message }); }
  let brief = null;
  for (const name of ['read_brief', 'brief', 'get_brief']) {
    try { if (await world.has(name)) { brief = await world.call(name, {}); break; } } catch (e) { log({ ev: 'brief_failed', error: e.message }); }
  }
  const people = normalisePeople(view);
  if (!people.length) log({ ev: 'no_people_in_view', keys: Object.keys(view || {}), sample: JSON.stringify(view).slice(0, 600) });
  const qa = [];
  const ask = async (persona, question, purpose, by = 'template') => {
    if (qa.length >= 60) return null;
    let answer;
    try { const r = await world.call('ask_person', { persona_id: persona.id, question: question.slice(0, 500) }); answer = typeof r === 'string' ? r : (r.answer ?? r.text ?? r.reply ?? JSON.stringify(r)); }
    catch (e) { answer = null; log({ ev: 'ask_failed', persona: persona.id, error: e.message }); if (/limit/i.test(e.message)) return null; }
    const rec = { n: qa.length + 1, at: nowIso(), virtual_now: view?.virtual_now || order.virtual_now, order_id: order.order_id, persona_id: persona.id, persona_name: persona.name, role: persona.role, purpose, asked_by: by, question, answer };
    qa.push(rec);
    await appendJsonl(file, rec);
    return rec;
  };

  for (const item of planQuestions(people, { max: maxQuestions })) await ask(item.persona, item.question, item.purpose);

  if (gateway?.available() && followUps > 0) {
    try {
      const transcript = qa.map(r => `#${r.n} [${r.persona_id}] Q: ${r.question}\nA: ${r.answer}`).join('\n');
      const r = await gateway.json({
        model: 'claude-haiku-5-5', maxTokens: 1200,
        system: 'You plan discovery interviews for a software build. Answer only with JSON.',
        prompt: `Client request:\n${order.request_text}\n\nPeople: ${JSON.stringify(people)}\n\nInterview so far:\n${transcript}\n\nList up to ${followUps} follow-up questions that would uncover rules, numbers, exceptions or edge cases the request does not state and the answers have not settled. Address each to the person most likely to know. JSON: [{"persona_id":"...","question":"...","why":"..."}]`,
      });
      meter?.add(r);
      for (const f of (Array.isArray(r.value) ? r.value : []).slice(0, followUps)) {
        const p = people.find(x => x.id === f.persona_id); if (p && f.question) await ask(p, String(f.question), `follow_up: ${String(f.why || '').slice(0, 120)}`, 'model');
      }
    } catch (e) { log({ ev: 'followups_failed', error: e.message }); }
  }
  await writeTranscript(file.replace(/\.jsonl$/, '.md'), order, people, qa);
  return { people, brief, view, qa, file };
}

async function writeTranscript(file, order, people, qa) {
  const lines = [`# Discovery for order ${order.order_id} (${order.client_name})`, '', `Run: ${order.run_id}`, '', `Request: ${order.request_text}`, '', `People: ${people.map(p => `${p.name} (${p.id}, ${p.role})`).join('; ')}`, ''];
  for (const r of qa) lines.push(`## Q${r.n} to ${r.persona_name} (${r.purpose}, asked by ${r.asked_by})`, '', `**Q:** ${r.question}`, '', `**A:** ${r.answer ?? '(no answer)'}`, '');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, lines.join('\n'));
}
