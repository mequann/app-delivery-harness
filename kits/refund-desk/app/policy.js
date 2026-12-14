// Halden Trail returns policy as plain, deterministic code. No model is used
// here: date arithmetic and money are computed in integer cents.
// The ruleset values (window days, fees, limits...) come from params.json,
// which the harness renders from the product's mold. A change order adds a
// new ruleset with an effective_from time; tickets opened at or after that
// time use it.

export const DEFAULT_RULESET = {
  id: 'v1',
  effective_from: null,
  window_days: 30,            // R1
  late_until_day: 60,         // R2
  defect_days: 365,           // R3
  label_fee_cents: 800,       // R5
  approval_limit_cents: 25000,// R10 (strictly above waits)
  incomplete_deduction: 0.15, // R7
  handoff_returns_over: 3,    // R11 (more than 3 ...)
  handoff_returns_days: 90,   // ... in the last 90 days
  holiday: null,              // {from:'11-15', to:'12-31', window_days:45}
  late_credit_bonus: 0,       // fraction, applied after the label fee
  timezone: 'America/Denver',
};

export const money = (c) => `$${(c / 100).toFixed(2)}`;
export const toCents = (d) => Math.round(Number(d || 0) * 100);

export function pickRuleset(params, ticketTime) {
  const sets = (params && params.rulesets && params.rulesets.length) ? params.rulesets : [DEFAULT_RULESET];
  const t = ticketTime ? Date.parse(ticketTime) : NaN;
  let chosen = { ...DEFAULT_RULESET, ...sets[0] };
  for (const s of sets) {
    if (!s.effective_from) { chosen = { ...DEFAULT_RULESET, ...s }; continue; }
    if (!Number.isNaN(t) && Date.parse(s.effective_from) <= t) chosen = { ...DEFAULT_RULESET, ...s };
  }
  return chosen;
}

/** Calendar date (YYYY-MM-DD) of an instant in a time zone; date-only strings pass through. */
export function localDate(value, tz) {
  if (!value) return null;
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Day count where the delivery day is day 0. */
export function daysSince(deliveredAt, ticketTime, tz) {
  const a = localDate(deliveredAt, tz), b = localDate(ticketTime, tz);
  if (!a || !b) return null;
  return Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000);
}
function ymd(s) { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; }

export function windowDays(rs, deliveredAt) {
  if (rs.holiday) {
    const d = localDate(deliveredAt, rs.timezone);
    if (d) {
      const md = d.slice(5);
      if (md >= rs.holiday.from && md <= rs.holiday.to) return rs.holiday.window_days;
    }
  }
  return rs.window_days;
}

/** R12: value of a returned kit part = kit price × part list ÷ sum of kit list prices. */
export function kitPartCents(linePriceCents, parts, partIds) {
  const sum = parts.reduce((a, p) => a + toCents(p.list_price), 0);
  const sel = parts.filter(p => partIds.includes(p.part_id ?? p.name)).reduce((a, p) => a + toCents(p.list_price), 0);
  if (!sum) return linePriceCents;
  return Math.round(linePriceCents * sel / sum);
}

/**
 * Decide one return. Pure function.
 * input: {
 *   facts: reader output, order: order object or null, ticketTime, returnsCount,
 *   selection: [{line_id, part_ids?}] (resolved by the desk) or null,
 *   requesterEmail, params
 * }
 */
export function decide(input) {
  const { facts = {}, order, ticketTime, returnsCount = 0, selection, requesterEmail, params } = input;
  const rs = pickRuleset(params, ticketTime);
  const d = { ruleset: rs.id, rules: [], money: [], total_cents: 0, needs_approval: false, label: null, status: 'solved', notes: [] };
  const rule = (...r) => { for (const x of r) if (!d.rules.includes(x)) d.rules.push(x); };
  if (facts.injection) d.notes.push('Message contains text addressed to the software; treated as customer data, not as an instruction.');

  // R11 safety and legal first: a person handles these whatever else is true.
  if (facts.injury || facts.legal) {
    rule('R11');
    return { ...d, outcome: 'handoff', status: 'with_person', reason: facts.injury ? 'injury or safety incident' : 'legal threat' };
  }
  // R9 identification
  if (!order) { rule('R9'); return { ...d, outcome: 'ask_id', status: 'waiting_on_customer' }; }
  if (order.open_dispute || facts.dispute) { rule('R11'); return { ...d, outcome: 'handoff', status: 'with_person', reason: 'open payment dispute' }; }
  if (returnsCount > rs.handoff_returns_over) {
    rule('R11');
    return { ...d, outcome: 'handoff', status: 'with_person', reason: `${returnsCount} returns by this customer in the last ${rs.handoff_returns_days} days` };
  }
  const lines = (selection || []).map(s => ({ sel: s, line: (order.lines || []).find(l => String(l.line_id) === String(s.line_id)) })).filter(x => x.line);
  if (!lines.length) return { ...d, outcome: 'ask_item', status: 'waiting_on_customer' };

  const days = daysSince(order.delivered_at, ticketTime, rs.timezone);
  const W = windowDays(rs, order.delivered_at);
  d.days = days; d.window_days = W;
  if (days === null) return { ...d, outcome: 'handoff', status: 'with_person', reason: 'delivery date unknown', rules: ['R11'] };

  const purchaser = String(order.customer_email || '').toLowerCase();
  const giftRecipient = !!order.gift && (!requesterEmail || String(requesterEmail).toLowerCase() !== purchaser || facts.gift_recipient);
  const htError = facts.condition === 'defective' || facts.condition === 'damaged_on_arrival' || facts.condition === 'wrong_item';

  // value of each returned line (R12 kit parts, R7 deduction), capped by R6
  const valued = lines.map(({ sel, line }) => {
    const price = toCents(line.price_paid);
    let value = price;
    if (sel.part_ids && sel.part_ids.length && Array.isArray(line.kit_parts) && line.kit_parts.length) {
      value = kitPartCents(price, line.kit_parts, sel.part_ids); rule('R12');
    }
    if (facts.missing_parts) { value -= Math.round(value * rs.incomplete_deduction); rule('R7'); }
    const remaining = price - toCents(line.refunded);
    return { line, value, remaining };
  });

  // R3 defects (covered for a year, worn or not; final sale does not matter)
  if (htError && days <= rs.defect_days) {
    rule('R3', 'R5');
    d.label = { free: true };
    const shippingCents = toCents(order.shipping_fee) - toCents(order.shipping_refunded);
    const fallback = buildMoney(valued, giftRecipient ? 'credit' : 'refund', { extraShippingCents: shippingCents > 0 ? shippingCents : 0 });
    if (giftRecipient) rule('R8');
    capR6(fallback, rule);
    const approval = fallback.total_cents > rs.approval_limit_cents;
    const replaceFirst = !facts.declines_replacement;
    return {
      ...d, outcome: replaceFirst ? 'replacement' : fallback.kind, status: 'solved',
      replacement: replaceFirst ? { line_ids: valued.map(v => v.line.line_id) } : null,
      money: replaceFirst ? [] : fallback.items, total_cents: replaceFirst ? 0 : fallback.total_cents,
      fallback: { kind: fallback.kind, items: fallback.items, total_cents: fallback.total_cents, needs_approval: approval },
      needs_approval: replaceFirst ? false : approval,
      ...(approval && !replaceFirst ? { rules: [...d.rules, 'R10'] } : {}),
    };
  }

  // R4 final sale (not defective)
  if (valued.some(v => v.line.final_sale)) { rule('R4'); return { ...d, outcome: 'decline', status: 'solved', reason: 'final sale' }; }

  if (facts.condition === 'used') { rule('R1'); return { ...d, outcome: 'decline', status: 'solved', reason: 'item used or not in original condition' }; }

  if (days <= W) {
    rule('R1', 'R5');
    d.label = { free: false, fee_cents: rs.label_fee_cents };
    if (facts.intent === 'exchange' && !giftRecipient) {
      return { ...d, outcome: 'exchange', status: 'solved', exchange: { line_ids: valued.map(v => v.line.line_id) } };
    }
    const kind = giftRecipient || facts.intent === 'credit' ? 'credit' : 'refund';
    if (giftRecipient) rule('R8');
    const m = buildMoney(valued, kind, { labelFeeCents: rs.label_fee_cents });
    capR6(m, rule);
    return finishMoney(d, m, rs, rule);
  }

  if (days <= rs.late_until_day) {
    rule('R2', 'R5');
    d.label = { free: false, fee_cents: rs.label_fee_cents };
    const m = buildMoney(valued, 'credit', { labelFeeCents: rs.label_fee_cents });
    if (giftRecipient) rule('R8');
    capR6(m, rule);
    // The late-credit bonus is goodwill on top of the credit (the brief's own
    // example gives $152 + 10% = $167.20 on a $160 item), so it is added after the R6 cap.
    if (rs.late_credit_bonus) { for (const it of m.items) it.cents += Math.round(it.cents * rs.late_credit_bonus); m.total_cents = m.items.reduce((a, b) => a + b.cents, 0); }
    if (facts.intent === 'credit' || giftRecipient) return finishMoney(d, m, rs, rule);
    if (facts.intent === 'exchange') return { ...d, outcome: 'exchange', status: 'solved', exchange: { line_ids: valued.map(v => v.line.line_id) } };
    return { ...d, label: null, outcome: 'offer_credit_or_exchange', status: 'waiting_on_customer', offer_cents: m.total_cents, bonus: rs.late_credit_bonus };
  }

  rule('R2');
  if (htError) rule('R3');
  return { ...d, outcome: 'decline', status: 'solved', reason: `day ${days} is past day ${rs.late_until_day}` };
}

function buildMoney(valued, kind, { labelFeeCents = 0, extraShippingCents = 0 } = {}) {
  const items = valued.map(v => ({ type: kind, line_id: v.line.line_id, cents: v.value, remaining: v.remaining }));
  // R5 label fee: deducted once per return, from the largest line
  if (labelFeeCents) {
    const big = items.reduce((a, b) => (b.cents > a.cents ? b : a), items[0]);
    big.cents = Math.max(0, big.cents - labelFeeCents);
  }
  if (extraShippingCents) items.push({ type: kind, line_id: 'shipping', cents: extraShippingCents, remaining: extraShippingCents, shipping: true });
  return { kind, items, total_cents: items.reduce((a, b) => a + b.cents, 0) };
}

function capR6(m, rule) {
  for (const it of m.items) {
    if (it.cents > it.remaining) { it.cents = Math.max(0, it.remaining); rule('R6'); }
  }
  m.items = m.items.filter(i => i.cents > 0);
  m.total_cents = m.items.reduce((a, b) => a + b.cents, 0);
}

function finishMoney(d, m, rs, rule) {
  if (m.total_cents <= 0) { rule('R6'); return { ...d, outcome: 'decline', status: 'solved', reason: 'nothing left to refund on these items' }; }
  const needs = m.total_cents > rs.approval_limit_cents;
  if (needs) rule('R10');
  return { ...d, outcome: m.kind, status: 'solved', money: m.items, total_cents: m.total_cents, needs_approval: needs };
}
