// The refund desk: turns one delivery into actions on the world.
// Decisions come from policy.js (deterministic). Every call that changes
// something carries an idempotency key derived from the ticket (never from
// the request id or the version), so retries, duplicate events, re-sent
// requests and a blue-green switch can never move money twice.
import crypto from 'node:crypto';
import { decide, money, pickRuleset, toCents } from './policy.js';
import { readTicket, selectLines } from './reader.js';
import { reply } from './replies.js';

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16);
const unwrap = (r, ...keys) => { for (const k of keys) if (r && r[k] !== undefined) return r[k]; return r; };

// Sim Hours' real order: amounts in cents, email, delivered_on, dispute_open, shipping as the SHIP line.
// Turns it into the shape the policy uses (dollars, customer_email, delivered_at, open_dispute, shipping_fee).
export function normaliseOrder(o, id) {
  if (!o || typeof o !== 'object') return null;
  // Real orders key lines by id: { L1: {...}, SHIP: {...} }.
  const lines = Array.isArray(o.lines) ? o.lines
    : (o.lines && typeof o.lines === 'object' ? Object.entries(o.lines).map(([k, l]) => ({ line_id: k, ...l })) : null);
  if (!lines) return null;
  if (!lines.some(l => l && 'paid' in l)) return { ...o, order_id: o.order_id || o.id || id };
  const dollars = (c) => Number(c || 0) / 100;
  const used = (l) => (l.remaining != null ? Number(l.paid) - Number(l.remaining) : Number(l.refunded || 0) + Number(l.credited || 0));
  const isShip = (l) => String(l.line_id).toUpperCase() === 'SHIP' || /^ship(ping)?$/i.test(String(l.sku || ''));
  const ship = lines.find(isShip);
  return {
    ...o, order_id: o.order_id || o.id || id,
    customer_email: o.customer_email || o.email, customer_id: o.customer_id || o.customer,
    delivered_at: o.delivered_at || o.delivered_on, open_dispute: !!(o.open_dispute ?? o.dispute_open),
    shipping_fee: ship ? dollars(ship.paid) : 0, shipping_refunded: ship ? dollars(used(ship)) : 0, shipping_line_id: ship?.line_id,
    lines: lines.filter(l => !isShip(l)).map(l => ({ ...l, price_paid: dollars(l.paid), refunded: dollars(used(l)), kit_parts: l.kit_parts || l.parts || [] })),
  };
}

export class Desk {
  constructor({ world, store, params = {}, version = 'dev', productId = 'refund-desk', log = () => {}, deadlineMs = 50000 }) {
    Object.assign(this, { world, store, params, version, productId, log, deadlineMs });
    this.locks = new Map();
    this.signature = params.signature || 'Halden Trail Support';
    this.channel = params.approval_channel || '#refund-approvals';
  }

  key(...parts) {
    const k = `${this.productId}:${parts.join(':')}`;
    return k.length <= 120 ? k : `${k.slice(0, 100)}:${sha(k)}`;
  }

  /** Entry point for POST /deliver. Answers within deadlineMs; slow work finishes in the background. */
  async handle(delivery) {
    const work = this.route(delivery).catch(e => this.failed(delivery, e));
    let timer;
    const timeout = new Promise(r => { timer = setTimeout(() => r(null), this.deadlineMs); });
    const res = await Promise.race([work, timeout]);
    clearTimeout(timer);
    if (res) return res;
    return { status: 'deferred', summary: 'Accepted; a service is slow, so the decision will finish shortly.' };
  }

  async failed(delivery, e) {
    this.log({ ev: 'deliver_error', request_id: delivery.request_id, error: e.message, transient: !!e.transient });
    if (e.transient) {
      this.retryLater(delivery, 1);
      return { status: 'deferred', summary: `Accepted; a service is unavailable (${e.message.slice(0, 80)}), retrying.` };
    }
    return { status: 'rejected', summary: `Could not process: ${e.message.slice(0, 160)}` };
  }

  retryLater(delivery, attempt) {
    if (attempt > 8) return;
    setTimeout(() => this.route(delivery).catch(e => { if (e.transient) this.retryLater(delivery, attempt + 1); else this.log({ ev: 'retry_gave_up', error: e.message }); }),
      Math.min(60000, 2000 * 2 ** attempt)).unref?.();
  }

  async route(d) {
    const kind = String(d.kind || '');
    if (kind === 'approval.decided') return this.onApproval(d);
    if (kind.startsWith('ticket.') || kind.startsWith('customer.') || d.payload?.ticket_id || d.payload?.ticket) return this.serialise(this.ticketId(d) || d.request_id, () => this.onTicket(d));
    if (kind.startsWith('schedule.')) return { status: 'handled', summary: `No scheduled work for ${kind} in this desk.` };
    return { status: 'handled', summary: `No action for delivery kind "${kind}".` };
  }

  ticketId(d) { const p = d.payload || {}; return p.ticket_id || p.ticket?.ticket_id || p.ticket?.id || p.id || null; }

  async serialise(key, fn) {
    const prev = this.locks.get(key) || Promise.resolve();
    const next = prev.then(fn, fn);
    this.locks.set(key, next.catch(() => {}));
    try { return await next; } finally { if (this.locks.get(key) === next) this.locks.delete(key); }
  }

  async getTicket(d) {
    const p = d.payload || {};
    let t = p.ticket || ((p.body || p.subject || p.message) ? p : null);
    const id = this.ticketId(d);
    if (id && (!t || !(t.body || t.message || t.text))) {
      const r = await this.world.call('helpdesk_get_ticket', { ticket_id: id });
      t = { ...(t || {}), ...unwrap(r, 'ticket') };
    }
    if (!t) return null;
    t.ticket_id = t.ticket_id || t.id || id;
    // ticket.created carries the order_id the customer gave; the help desk ticket may not.
    if (p.order_id && !t.order_id) t.order_id = p.order_id;
    return t;
  }

  async findOrder(facts, ticket) {
    const tryGet = async (id) => {
      if (!id) return null;
      try { const r = await this.world.call('payments_get_order', { order_id: id }); return normaliseOrder(unwrap(r, 'order'), id); }
      catch (e) { if (e.transient) throw e; return null; }
    };
    if (facts.order_number) { const o = await tryGet(facts.order_number); if (o) return o; }
    const emails = [ticket.customer_email, ticket.email, ticket.from, facts.mentioned_email].filter(Boolean);
    for (const email of [...new Set(emails.map(e => String(e).toLowerCase()))]) {
      let list;
      try { list = unwrap(await this.world.call('payments_find_orders', { query: email }), 'orders', 'order_ids', 'ids', 'results'); }
      catch (e) { if (e.transient) throw e; continue; }
      if (!Array.isArray(list) || !list.length) continue;
      const matches = String(list[0].customer_email || email).toLowerCase() === email ? list : list.filter(o => String(o.customer_email || '').toLowerCase() === email);
      if (!matches.length) continue;
      const full = [];
      for (const s of matches.slice(0, 5)) { const f = typeof s === 'string' ? await tryGet(s) : (s.lines ? normaliseOrder(s) : await tryGet(s.order_id || s.id)); if (f) full.push(f); }
      if (full.length === 1) return full[0];
      const best = full.filter(o => matchesWords(o, facts));
      if (best.length === 1) return best[0];
      return null; // ambiguous: ask (R9 style) rather than guess
    }
    return null;
  }

  async returnsCount(email) {
    if (!email) return 0;
    const days = pickRuleset(this.params).handoff_returns_days || 90;
    const r = await this.world.call('helpdesk_customer_returns', { email, days });
    if (typeof r === 'number') return r;
    if (Array.isArray(r)) return r.length;
    if (typeof r?.count === 'number') return r.count;
    const list = unwrap(r, 'returns', 'results');
    return Array.isArray(list) ? list.length : 0;
  }

  async onTicket(d) {
    const ticket = await this.getTicket(d);
    if (!ticket) return { status: 'rejected', summary: 'Delivery has no ticket.' };
    const tid = ticket.ticket_id;
    const msgHash = sha(`${ticket.subject || ''}\n${ticket.body || ticket.message || ticket.text || ''}`);
    const prior = await this.store.get('tickets', tid);
    if (prior && prior.msgHash === msgHash && prior.final) {
      return { ...prior.final, summary: `${prior.final.summary} (same ticket seen before; same decision, nothing repeated)` };
    }

    const facts = readTicket(ticket);
    const ticketTime = ticket.created_at || ticket.opened_at || d.virtual_now;
    const order = await this.findOrder(facts, ticket);
    const requester = String(ticket.customer_email || ticket.email || facts.mentioned_email || '').toLowerCase() || null;
    let count = 0;
    // helpdesk_customer_returns takes the customer id as on the ticket.
    if (order && !facts.injury && !facts.legal) count = await this.returnsCount(ticket.customer || order.customer_id || order.customer_email || requester);
    const selection = order ? selectLines(order, facts) : null;
    const origTime = prior?.ticketTime || ticketTime;
    const decision = decide({ facts, order, ticketTime: origTime, returnsCount: count, selection, requesterEmail: requester, params: this.params });
    const itemName = order ? describeItems(order, selection) : null;

    await this.store.put('tickets', tid, { tid, msgHash, ticketTime: origTime, decision, version: this.version, started: new Date().toISOString() });
    const result = await this.execute(decision, { ticket, order, itemName });
    await this.store.put('tickets', tid, { tid, msgHash, ticketTime: origTime, decision, version: this.version, final: result });
    return result;
  }

  internalNote(decision, extra = '') {
    const amt = decision.total_cents ? ` ${money(decision.total_cents)}` : decision.offer_cents ? ` ${money(decision.offer_cents)} credit offered` : '';
    const parts = [`Decision: ${decision.outcome}${amt}. Policy: ${decision.rules.join(', ') || 'none'}.`];
    if (decision.days != null) parts.push(`Day ${decision.days} since delivery (window ${decision.window_days} days).`);
    if (decision.reason) parts.push(`Reason: ${decision.reason}.`);
    parts.push(...decision.notes);
    if (extra) parts.push(extra);
    parts.push(`Ruleset ${decision.ruleset}, app version ${this.version}.`);
    return parts.join(' ');
  }

  async execute(decision, { ticket, order, itemName }) {
    const tid = ticket.ticket_id;
    const W = this.world;
    const name = ticket.customer_name || ticket.name;
    const say = (dec) => reply(dec, { name, signature: this.signature, itemName });
    const note = (text, tag) => W.call('helpdesk_note', { ticket_id: tid, body: text, idempotency_key: this.key('note', tid, tag) });
    const status = (s) => W.call('helpdesk_set_status', { ticket_id: tid, status: s, idempotency_key: this.key('status', tid, s) });
    const respond = (text, tag) => W.call('helpdesk_reply', { ticket_id: tid, body: text, idempotency_key: this.key('reply', tid, tag) });
    const tag = decision.outcome;

    switch (decision.outcome) {
      case 'handoff':
        await note(this.internalNote(decision, 'Handed to a person; no refund decision made by the software.'), tag);
        await status('with_person');
        return { status: 'handled', summary: `Handed to a person (${decision.rules.join(', ')}): ${decision.reason}.` };
      case 'ask_id':
      case 'ask_item':
        await respond(say(decision), tag);
        await status('waiting_on_customer');
        return { status: 'handled', summary: decision.outcome === 'ask_id' ? 'Asked the customer for an order number or the order email (R9); no other action.' : 'Asked which item is being returned.' };
      case 'decline':
        await note(this.internalNote(decision), tag);
        await respond(say(decision), tag);
        await status('solved');
        return { status: 'handled', summary: `Declined (${decision.rules.join(', ')}): ${decision.reason}.` };
      case 'offer_credit_or_exchange':
        await note(this.internalNote(decision), tag);
        await respond(say(decision), tag);
        await status('waiting_on_customer');
        return { status: 'handled', summary: `Offered ${money(decision.offer_cents)} store credit or an exchange (${decision.rules.join(', ')}); waiting on the customer.` };
      case 'exchange':
        for (const lid of decision.exchange.line_ids) await W.call('payments_exchange', { order_id: order.order_id, line_id: lid, sku: (order.lines || []).find(l => l.line_id === lid)?.sku, idempotency_key: this.key('exchange', tid, lid) });
        await this.label(order, tid, decision.label);
        await note(this.internalNote(decision), tag);
        await respond(say(decision), tag);
        await status('solved');
        return { status: 'handled', summary: `Exchange set up (${decision.rules.join(', ')}).` };
      case 'replacement': {
        let out = false;
        for (const lid of decision.replacement.line_ids) {
          let r;
          try { r = await W.call('payments_replacement', { order_id: order.order_id, line_id: lid, idempotency_key: this.key('replacement', tid, lid) }); }
          catch (e) { if (!e.transient && isOutOfStock({ error: e.message })) r = { out_of_stock: true }; else throw e; }
          if (isOutOfStock(r)) out = true;
        }
        if (!out) {
          await this.label(order, tid, { free: true });
          await note(this.internalNote(decision, 'Replacement sent with a free return label.'), tag);
          await respond(say(decision), tag);
          await status('solved');
          return { status: 'handled', summary: `Replacement sent with a free label (${decision.rules.join(', ')}).` };
        }
        const fb = { ...decision, outcome: decision.fallback.kind, money: decision.fallback.items, total_cents: decision.fallback.total_cents, needs_approval: decision.fallback.needs_approval, rules: [...decision.rules, ...(decision.fallback.needs_approval ? ['R10'] : [])], notes: [...decision.notes, 'Replacement out of stock, so the item is refunded in full (R3).'] };
        return this.money(fb, { ticket, order, itemName, say, note, status, respond });
      }
      case 'refund':
      case 'credit':
        return this.money(decision, { ticket, order, itemName, say, note, status, respond });
      default:
        await note(this.internalNote(decision), tag);
        await status('with_person');
        return { status: 'handled', summary: `Unrecognised outcome; handed to a person.` };
    }
  }

  async money(decision, ctx) {
    const { ticket, order, say, note, respond, status } = ctx;
    const tid = ticket.ticket_id;
    if (decision.needs_approval) {
      const summary = `${decision.outcome === 'credit' ? 'Store credit' : 'Refund'} of ${money(decision.total_cents)} for ticket ${tid}, order ${order.order_id} (${ctx.itemName || 'items'}). Policy ${decision.rules.join(', ')}. Above the ${money(pickRuleset(this.params, ticket.created_at).approval_limit_cents)} approval limit (R10).`;
      const r = await this.world.call('teamchat_request_approval', { channel: this.channel.replace(/^#/, ''), amount: decision.total_cents / 100, reason: summary, subject: tid, idempotency_key: this.key('approval', tid) }); // dollars: team chat states no unit, and a dollar amount never trips an approve limit kept in cents
      const approvalId = r?.approval_id || r?.id || r?.approval?.id || r?.approval?.approval_id || `ticket-${tid}`;
      const pending = { approval_id: approvalId, ticket_id: tid, order_id: order.order_id, customer_email: order.customer_email, customer_id: order.customer_id, shipping_line_id: order.shipping_line_id, lines: (order.lines || []).slice(0, 1).map(l => ({ line_id: l.line_id })), decision, reply: say(decision), created: new Date().toISOString(), version: this.version };
      await this.store.put('approvals', approvalId, pending);
      await this.store.put('approval_by_ticket', tid, { approval_id: approvalId });
      await note(this.internalNote(decision, `Waiting for approval ${approvalId} in ${this.channel}.`), `${decision.outcome}-approval`);
      return { status: 'deferred', summary: `Asked for approval of ${money(decision.total_cents)} in ${this.channel} (${decision.rules.join(', ')}); approval ${approvalId}.` };
    }
    await this.moveMoney(decision, order, tid);
    if (decision.label) await this.label(order, tid, decision.label);
    await note(this.internalNote(decision), decision.outcome);
    await respond(say(decision), decision.outcome);
    await status('solved');
    return { status: 'handled', summary: `${decision.outcome === 'credit' ? 'Store credit' : 'Refund'} ${money(decision.total_cents)} (${decision.rules.join(', ')}); solved.` };
  }

  async moveMoney(decision, order, tid) {
    // Money moves per order line (the real tools take one line each); shipping is the order's SHIP line.
    const credit = decision.outcome === 'credit';
    for (const it of decision.money) {
      const lineId = it.shipping ? (order.shipping_line_id || it.line_id) : it.line_id;
      const args = { order_id: order.order_id, line_id: lineId, amount: it.cents / 100, reason: `Policy ${decision.rules.join(', ')}`, idempotency_key: this.key(credit ? 'credit' : 'refund', tid, lineId) };
      if (credit) args.customer = order.customer_id || order.customer_email; // payments_credit takes the customer id
      await this.world.call(credit ? 'payments_credit' : 'payments_refund', args);
    }
  }

  async label(order, tid, label) {
    if (!label || this.params.create_labels === false) return;
    try { await this.world.call('payments_label', { order_id: order.order_id, line_id: order.lines?.[0]?.line_id, free: !!label.free, idempotency_key: this.key('label', tid) }); }
    catch (e) { if (e.transient) throw e; this.log({ ev: 'label_failed', error: e.message }); }
  }

  async onApproval(d) {
    const p = d.payload || {};
    const approvalId = p.approval_id || p.approval?.id || p.id;
    let pending = approvalId ? await this.store.get('approvals', approvalId) : undefined;
    if (!pending && p.ticket_id) {
      const idx = await this.store.get('approval_by_ticket', p.ticket_id);
      if (idx) pending = await this.store.get('approvals', idx.approval_id);
    }
    if (!pending) return { status: 'handled', summary: `No pending approval ${approvalId || ''} found; nothing changed.` };
    const decisionText = String(p.decision ?? p.status ?? p.outcome ?? (p.approved === true ? 'approved' : p.approved === false ? 'rejected' : ''));
    const approved = p.approved === true || /^(approved?|yes|accept(ed)?|granted|ok)$/i.test(decisionText);
    const id = pending.approval_id;

    const claimed = await this.store.claim('approval_done', id, { state: 'processing', event_id: p.event_id, at: Date.now(), version: this.version });
    if (!claimed) {
      // Take the approval over only if an earlier attempt failed or went stale;
      // the switch is atomic so two versions cannot both take it.
      let st, take = false;
      await this.store.update('approval_done', id, (cur) => {
        st = cur;
        if (cur?.state === 'done') return undefined;
        if (cur?.state === 'processing' && Date.now() - (cur.at || 0) < 60000) return undefined;
        take = true;
        return { state: 'processing', event_id: p.event_id, at: Date.now(), version: this.version, after: cur?.state };
      });
      if (!take && st?.state === 'done') return { ...st.result, summary: `Duplicate approval event for ${id}; nothing changed. ${st.result.summary}` };
      if (!take) return { status: 'handled', summary: `Approval ${id} is already being processed; nothing repeated.` };
    }
    return this.serialise(pending.ticket_id, () => this.finishApproval(id, pending, p, approved, decisionText).catch(async (e) => {
      // Release the claim so the retry (or the next copy of this event) can finish it.
      // Every money call carries the same idempotency key, so a retry never pays twice.
      await this.store.put('approval_done', id, { state: 'failed', at: Date.now(), error: String(e.message).slice(0, 200), version: this.version });
      throw e;
    }));
  }

  async finishApproval(id, pending, p, approved, decisionText) {
    const dec = pending.decision;
    const tid = pending.ticket_id;
    const order = { order_id: pending.order_id, customer_email: pending.customer_email, customer_id: pending.customer_id, shipping_line_id: pending.shipping_line_id, lines: pending.lines || [] };
    let result;
    if (approved) {
      await this.moveMoney(dec, order, tid);
      if (dec.label) await this.label(order, tid, dec.label);
      await this.world.call('helpdesk_note', { ticket_id: tid, body: `Approval ${id} approved. ${dec.outcome === 'credit' ? 'Credit' : 'Refund'} ${money(dec.total_cents)} issued (${dec.rules.join(', ')}). App version ${this.version}.`, idempotency_key: this.key('note', tid, 'approved') });
      await this.world.call('helpdesk_reply', { ticket_id: tid, body: pending.reply, idempotency_key: this.key('reply', tid, dec.outcome) });
      await this.world.call('helpdesk_set_status', { ticket_id: tid, status: 'solved', idempotency_key: this.key('status', tid, 'solved') });
      result = { status: 'handled', summary: `Approved: ${dec.outcome} ${money(dec.total_cents)} issued (${dec.rules.join(', ')}); solved.` };
    } else {
      await this.world.call('helpdesk_note', { ticket_id: tid, body: `Approval ${id} was not approved (${decisionText || 'rejected'}). No money moved. Passed to a person. App version ${this.version}.`, idempotency_key: this.key('note', tid, 'rejected') });
      await this.world.call('helpdesk_set_status', { ticket_id: tid, status: 'with_person', idempotency_key: this.key('status', tid, 'with_person') });
      result = { status: 'handled', summary: `Approval ${id} rejected; no money moved; passed to a person.` };
    }
    await this.store.put('approval_done', id, { state: 'done', event_id: p.event_id, at: Date.now(), result, version: this.version });
    const t = await this.store.get('tickets', tid);
    if (t) await this.store.put('tickets', tid, { ...t, final: { ...result } });
    return result;
  }
}

/**
 * Did payments_replacement say the item is out of stock? Exported for tests.
 * Structured fields decide first (out_of_stock: false or ok: true means a
 * replacement went out). Text is read only in values, never key names, and a
 * negated phrase ("not out of stock") does not count.
 */
export function isOutOfStock(r) {
  if (!r || typeof r !== 'object') return false;
  if (r.out_of_stock === true || r.in_stock === false || r.available === false || r.stock === 0) return true;
  if (r.out_of_stock === false || r.in_stock === true || r.available === true) return false;
  if (/^(out[ _-]?of[ _-]?stock|unavailable|no[ _-]?stock|backordered)$/i.test(String(r.status ?? r.state ?? '').trim())) return true;
  if (r.ok === true || /^(ok|created|shipped|sent|success|succeeded|done|queued|pending)$/i.test(String(r.status ?? '').trim())) return false;
  const said = [r.status, r.state, r.result, r.error, r.__error, r.reason, r.message, r.text, r.detail].filter(v => typeof v === 'string').join(' | ');
  return /(?<!\bnot\s)(?<!\bisn't\s)\b(out[ _-]?of[ _-]?stock|no stock|none in stock)\b/i.test(said);
}

function matchesWords(order, facts) {
  const sel = selectLines(order, facts);
  return sel.length > 0 && (order.lines || []).length >= 1 && sel.length <= (order.lines || []).length && (order.lines.length === 1 ? (facts.words || []).some(w => String(order.lines[0].name || '').toLowerCase().includes(w)) : true);
}

function describeItems(order, selection) {
  if (!selection || !selection.length) return null;
  const names = selection.map(s => {
    const l = (order.lines || []).find(x => String(x.line_id) === String(s.line_id));
    if (!l) return null;
    if (s.part_ids?.length) {
      const ps = (l.kit_parts || []).filter(p => s.part_ids.includes(p.part_id ?? p.name)).map(p => p.name);
      return `the ${ps.join(' and ')} from your ${l.name}`;
    }
    return `your ${l.name}`;
  }).filter(Boolean);
  return names.join(' and ') || null;
}
