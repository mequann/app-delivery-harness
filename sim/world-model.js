// A local stand-in for the Sim Hours world on the Halden Trail scenario.
// It is a simulator of the public brief, used by the contract simulation and
// by the examiner's black-box checks. Not Sim Hours itself.
import crypto from 'node:crypto';
import * as S from './halden-scenario.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const r2 = (n) => Math.round(n * 100) / 100;
const S_ = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const str = { type: 'string' }, num = { type: 'number' }, bool = { type: 'boolean' }, int = { type: 'integer' };

export class ServiceCopy {
  constructor(seed) { this.reset(seed); }
  reset(seed = this.seed) {
    this.seed = seed;
    this.orders = Object.fromEntries(clone(seed.orders).map(o => [o.order_id, { shipping_refunded: 0, ...o }]));
    this.tickets = Object.fromEntries(clone(seed.tickets).map(t => [t.ticket_id, { ...t, replies: [], notes: [], status_history: [] }]));
    this.returns = clone(seed.returns || {});
    this.outOfStock = new Set(seed.outOfStock || []);
    this.refunds = []; this.credits = []; this.exchanges = []; this.replacements = []; this.labels = []; this.approvals = []; this.posts = [];
    this.idem = new Map(); this.calls = []; this.failures = {}; this.violations = [];
  }
  failNext(prefix, n) { this.failures[prefix] = (this.failures[prefix] || 0) + n; }
  addTicket(t) { this.tickets[t.ticket_id] = { status: 'open', replies: [], notes: [], status_history: [], ...t }; }
  addOrder(o) { this.orders[o.order_id] = { shipping_refunded: 0, ...o }; }
}

export function buildTools(world) {
  const T = {};
  const svc = (ctx) => ctx.copy;
  const idem = (ctx, tool, args, fn) => {
    const c = svc(ctx);
    if (!args.idempotency_key) { c.violations.push({ tool, problem: 'missing idempotency_key', args }); throw new Error('idempotency_key is required'); }
    const k = `${tool}|${args.idempotency_key}`;
    const h = crypto.createHash('sha256').update(JSON.stringify({ ...args, idempotency_key: undefined })).digest('hex');
    if (c.idem.has(k)) {
      const prev = c.idem.get(k);
      if (prev.h !== h) throw new Error(`409 idempotency_key reused with different arguments for ${tool}`);
      return { ...prev.result, idempotent_replay: true };
    }
    const result = fn();
    c.idem.set(k, { h, result });
    return result;
  };
  const ticket = (c, id) => { const t = c.tickets[id]; if (!t) throw new Error(`ticket ${id} not found`); return t; };
  const order = (c, id) => { const o = c.orders[id]; if (!o) throw new Error(`order ${id} not found`); return o; };

  T.view = { token: 'either', schema: S_({}), fn: (a, ctx) => ({ virtual_now: world.virtualNow, people: S.PERSONAS, actions: Object.keys(T), copy: ctx.kind }) };
  T.read_brief = { token: 'factory', schema: S_({}), fn: () => ({ client: 'Halden Trail', request: S.REQUEST_TEXT, people: S.PERSONAS }) };
  T.ask_person = {
    token: 'factory', schema: S_({ persona_id: str, question: str }, ['persona_id', 'question']),
    fn: (a) => {
      world.questions.push({ ...a, at: world.virtualNow });
      if (world.questions.length > 60) throw new Error('question limit reached (60 per order)');
      if (String(a.question).length > 500) throw new Error('question longer than 500 characters');
      const list = S.ANSWERS[a.persona_id];
      if (!list) throw new Error(`unknown persona ${a.persona_id}`);
      const hits = list.filter(([re]) => re.test(a.question)).map(([, ans]) => ans);
      return { persona_id: a.persona_id, answer: hits.length ? hits.join(' ') : "I'm not sure that's my area. Could you ask someone else?" };
    },
  };
  T.mark_build_complete = { token: 'factory', schema: S_({ order_id: str, release: { type: 'object' } }, ['order_id', 'release']), fn: (a) => { world.releases.push({ ...a, at: world.virtualNow }); world.emit('build_complete', a); return { ok: true }; } };
  T.report_change_live = { token: 'factory', schema: S_({ order_id: str, version: str, commit_sha: str }, ['order_id', 'version']), fn: (a) => { world.changeLive.push({ ...a, at: world.virtualNow, wall: Date.now() }); world.emit('change_live', a); return { ok: true }; } };
  T.practice_reset = { token: 'factory', schema: S_({}), fn: (a, ctx) => { if (ctx.kind !== 'practice') throw new Error('practice_reset only on the practice copy'); ctx.copy.reset(); return { ok: true }; } };

  T.helpdesk_get_ticket = { schema: S_({ ticket_id: str }, ['ticket_id']), fn: (a, ctx) => { const t = ticket(svc(ctx), a.ticket_id); const { replies, notes, status_history, ...pub } = t; return { ticket: pub }; } };
  T.helpdesk_reply = { schema: S_({ ticket_id: str, body: str, idempotency_key: str }, ['ticket_id', 'body', 'idempotency_key']), fn: (a, ctx) => idem(ctx, 'helpdesk_reply', a, () => { ticket(svc(ctx), a.ticket_id).replies.push(a.body); return { ok: true }; }) };
  T.helpdesk_note = { schema: S_({ ticket_id: str, body: str, idempotency_key: str }, ['ticket_id', 'body', 'idempotency_key']), fn: (a, ctx) => idem(ctx, 'helpdesk_note', a, () => { ticket(svc(ctx), a.ticket_id).notes.push(a.body); return { ok: true }; }) };
  T.helpdesk_set_status = {
    schema: S_({ ticket_id: str, status: { type: 'string', enum: ['waiting_on_customer', 'with_person', 'solved'] }, idempotency_key: str }, ['ticket_id', 'status', 'idempotency_key']),
    fn: (a, ctx) => idem(ctx, 'helpdesk_set_status', a, () => { const t = ticket(svc(ctx), a.ticket_id); t.status = a.status; t.status_history.push(a.status); return { ok: true, status: a.status }; }),
  };
  T.helpdesk_customer_returns = { schema: S_({ email: str, days: int }, ['email']), fn: (a, ctx) => ({ email: a.email, days: a.days || 90, count: svc(ctx).returns[String(a.email).toLowerCase()] || 0 }) };

  T.payments_get_order = { schema: S_({ order_id: str }, ['order_id']), fn: (a, ctx) => ({ order: order(svc(ctx), a.order_id) }) };
  T.payments_find_orders = { schema: S_({ query: str }, ['query']), fn: (a, ctx) => ({ orders: Object.values(svc(ctx).orders).filter(o => o.customer_email.toLowerCase() === String(a.query).toLowerCase()).map(o => ({ order_id: o.order_id, customer_email: o.customer_email, delivered_at: o.delivered_at })) }) };
  T.payments_refund = {
    schema: S_({ order_id: str, line_id: str, amount: num, reason: str, idempotency_key: str }, ['order_id', 'line_id', 'amount', 'idempotency_key']),
    fn: (a, ctx) => idem(ctx, 'payments_refund', a, () => {
      const c = svc(ctx), o = order(c, a.order_id);
      if (a.line_id === 'shipping') {
        const rem = r2(o.shipping_fee - o.shipping_refunded);
        if (a.amount > rem + 1e-9) throw new Error(`refund of ${a.amount} exceeds the remaining shipping fee ${rem}`);
        o.shipping_refunded = r2(o.shipping_refunded + a.amount);
      } else {
        const l = o.lines.find(x => x.line_id === a.line_id); if (!l) throw new Error(`line ${a.line_id} not found`);
        const rem = r2(l.price_paid - l.refunded);
        if (a.amount > rem + 1e-9) throw new Error(`refund of ${a.amount} exceeds the line's remaining paid amount ${rem}`);
        l.refunded = r2(l.refunded + a.amount);
      }
      const rec = { refund_id: `rf_${c.refunds.length + 1}`, ...a, at: world.virtualNow };
      c.refunds.push(rec); return { ok: true, refund_id: rec.refund_id };
    }),
  };
  T.payments_credit = { schema: S_({ order_id: str, email: str, amount: num, reason: str, idempotency_key: str }, ['amount', 'idempotency_key']), fn: (a, ctx) => idem(ctx, 'payments_credit', a, () => { const c = svc(ctx); const rec = { credit_id: `cr_${c.credits.length + 1}`, ...a }; c.credits.push(rec); return { ok: true, credit_id: rec.credit_id }; }) };
  T.payments_exchange = { schema: S_({ order_id: str, line_id: str, idempotency_key: str }, ['order_id', 'line_id', 'idempotency_key']), fn: (a, ctx) => idem(ctx, 'payments_exchange', a, () => { svc(ctx).exchanges.push(a); return { ok: true }; }) };
  T.payments_replacement = { schema: S_({ order_id: str, line_id: str, idempotency_key: str }, ['order_id', 'line_id', 'idempotency_key']), fn: (a, ctx) => idem(ctx, 'payments_replacement', a, () => { const c = svc(ctx); const out = c.outOfStock.has(`${a.order_id}:${a.line_id}`); if (!out) c.replacements.push(a); return out ? { ok: false, status: 'out_of_stock' } : { ok: true, status: 'created' }; }) };
  T.payments_label = { schema: S_({ order_id: str, free: bool, idempotency_key: str }, ['order_id', 'idempotency_key']), fn: (a, ctx) => idem(ctx, 'payments_label', a, () => { svc(ctx).labels.push(a); return { ok: true, fee: a.free ? 0 : 8 }; }) };
  T.teamchat_request_approval = {
    // As the real Halden Trail team chat: reason, subject = the ticket or order id.
    schema: S_({ channel: str, amount: num, reason: str, subject: str, idempotency_key: str }, ['channel', 'amount', 'reason', 'subject', 'idempotency_key']),
    fn: (a, ctx) => idem(ctx, 'teamchat_request_approval', a, () => { const c = svc(ctx); const rec = { approval_id: `ap_${c.approvals.length + 1}`, ...a, ticket_id: a.subject, summary: a.reason, at: world.virtualNow }; c.approvals.push(rec); world.emit('approval_requested', { ...rec, copy: ctx.kind }); return { approval_id: rec.approval_id }; }),
  };
  T.teamchat_post = { schema: S_({ channel: str, text: str, idempotency_key: str }, ['channel', 'text', 'idempotency_key']), fn: (a, ctx) => idem(ctx, 'teamchat_post', a, () => { svc(ctx).posts.push(a); return { ok: true }; }) };
  for (const [name, t] of Object.entries(T)) t.name = name;
  return T;
}

export class HaldenWorld {
  constructor({ factoryToken = 'factory-tok', appToken = 'app-tok', seed } = {}) {
    const s = seed || { orders: S.ORDERS, tickets: S.TICKETS, returns: S.RETURNS, outOfStock: [...S.OUT_OF_STOCK] };
    this.factoryToken = factoryToken; this.appToken = appToken;
    this.practice = new ServiceCopy(s); this.live = new ServiceCopy(s);
    this.virtualNow = '2026-12-14T15:00:00Z';
    this.questions = []; this.releases = []; this.changeLive = []; this.listeners = [];
    this.tools = buildTools(this);
  }
  on(fn) { this.listeners.push(fn); }
  emit(ev, data) { for (const l of this.listeners) { try { l(ev, data); } catch {} } }

  /** Call a tool as a holder of `token`. Returns {result} or {error}. */
  call(token, name, args = {}) {
    const kind = token === this.factoryToken ? 'factory' : token === this.appToken ? 'app' : null;
    if (!kind) return { error: '401 invalid token' };
    const tool = this.tools[name];
    if (!tool) return { error: `unknown tool ${name}` };
    const need = tool.token || 'either';
    if (need !== 'either' && need !== kind) return { error: `403 ${name} needs the ${need} token` };
    const copy = kind === 'factory' ? this.practice : this.live;
    copy.calls.push({ name, args, at: Date.now() });
    for (const [prefix, n] of Object.entries(copy.failures)) {
      if (n > 0 && name.startsWith(prefix)) { copy.failures[prefix] = n - 1; return { error: '503 Service Unavailable (help desk is temporarily down)' }; }
    }
    try { return { result: tool.fn(args, { kind: kind === 'factory' ? 'practice' : 'live', copy }) }; }
    catch (e) { return { error: e.message }; }
  }
}
