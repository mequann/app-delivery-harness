// Change orders: turn the client's change text into a patch on the mold's
// parameters. Patterns first (repeatable, free); a model is asked only for
// sentences the patterns did not understand, and only when a gateway exists.
const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const md = (s) => { const m = String(s).trim().match(/^([A-Za-z]+)\s+(\d{1,2})/); if (!m || !MONTHS[m[1].toLowerCase()]) return null; return `${String(MONTHS[m[1].toLowerCase()]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`; };

export function parseChange(text) {
  const patch = {}; const understood = []; const t = String(text);
  let m;
  if ((m = t.match(/approval limit[^.$]*?\$(\d[\d,]*(?:\.\d\d)?)/i))) { patch.approval_limit_cents = Math.round(Number(m[1].replace(/,/g, '')) * 100); understood.push(m[0]); }
  if ((m = t.match(/delivered (?:from|between) ([A-Za-z]+ \d{1,2}) (?:to|and|through|until) ([A-Za-z]+ \d{1,2}) get (\d+) days/i))) {
    patch.holiday = { from: md(m[1]), to: md(m[2]), window_days: Number(m[3]) }; understood.push(m[0]);
    const k = t.match(/other orders keep (\d+)/i); if (k) { patch.window_days = Number(k[1]); understood.push(k[0]); }
  } else if ((m = t.match(/(\d+) days for a full refund/i))) { patch.window_days = Number(m[1]); understood.push(m[0]); }
  if ((m = t.match(/(\d+(?:\.\d+)?)% bonus/i))) { patch.late_credit_bonus = Number(m[1]) / 100; understood.push(m[0]); }
  if ((m = t.match(/label fee[^.$]*?\$(\d+(?:\.\d\d)?)/i))) { patch.label_fee_cents = Math.round(Number(m[1]) * 100); understood.push(m[0]); }
  if ((m = t.match(/(\d+)% deduction/i))) { patch.incomplete_deduction = Number(m[1]) / 100; understood.push(m[0]); }
  const sentences = t.split(/(?<=[.!?])\s+/).filter(s => /\d|%|\$/.test(s));
  const not_understood = sentences.filter(s => !understood.some(u => s.includes(u)));
  return { patch, understood, not_understood };
}

export async function parseChangeWithModel(text, gateway, meter) {
  const base = parseChange(text);
  if (!base.not_understood.length || !gateway?.available()) return base;
  try {
    const r = await gateway.json({ model: 'claude-haiku-5-5', maxTokens: 600, system: 'Answer only with JSON.', prompt: `Map these policy-change sentences onto parameters. Allowed keys: window_days, late_until_day, defect_days, label_fee_cents, approval_limit_cents, incomplete_deduction (fraction), handoff_returns_over, handoff_returns_days, late_credit_bonus (fraction), holiday ({from:"MM-DD",to:"MM-DD",window_days}). Sentences:\n${base.not_understood.join('\n')}\nJSON: {"patch":{...},"unmapped":["..."]}` });
    meter?.add(r);
    const p = r.value?.patch || {};
    for (const [k, v] of Object.entries(p)) if (!(k in base.patch)) base.patch[k] = v;
    base.model_mapped = Object.keys(p);
  } catch (e) { base.model_error = e.message; }
  return base;
}

/**
 * Change orders for any client: the model maps the change text onto the
 * mold's own rules and parameters. The patch is applied at runtime from its
 * effective time (lib/app-kit.js rulesetAt), so earlier work keeps the old rules.
 */
export async function parseChangeGeneric(text, mold, gateway, meter) {
  const base = { patch: { parameters: {}, rules_add: [], rules_change: [], rules_remove: [] }, understood: [], not_understood: [] };
  if (!gateway?.available()) return { ...base, not_understood: [String(text)], model_error: 'no model gateway' };
  try {
    const current = { rules: mold.rules, parameters: Object.fromEntries(Object.entries(mold.parameters || {}).map(([k, p]) => [k, p?.value ?? p])), earlier_changes: (mold.changes || []).map(c => c.patch) };
    const r = await gateway.json({
      model: 'claude-sonnet-5-5', maxTokens: 3000,
      system: 'You update a software specification from a client\'s change order. Change only what the text says; everything else stays. Answer only with JSON.',
      prompt: `CURRENT SPECIFICATION:\n${JSON.stringify(current, null, 1).slice(0, 30000)}\n\nCHANGE ORDER:\n${text}\n\nReuse existing parameter names and rule ids where the change touches them; use the same units as the current value. JSON:\n{"parameters":{"name":new_value},"rules_change":[{"id":"existing id","text":"full new text","when":"...","then":"..."}],"rules_add":[{"id":"new id","text":"...","when":"...","then":"..."}],"rules_remove":["id"],"understood":["each sentence you applied"],"not_understood":["each sentence you could not apply"]}`,
    });
    meter?.add(r);
    const v = r.value || {};
    const patch = {
      parameters: v.parameters && typeof v.parameters === 'object' ? v.parameters : {},
      rules_add: (v.rules_add || []).filter(x => x?.id && x?.text).map(x => ({ ...x, status: 'stated', source: { change: true } })),
      rules_change: (v.rules_change || []).filter(x => x?.id && x?.text).map(x => ({ ...x, status: 'stated', source: { change: true } })),
      rules_remove: (v.rules_remove || []).map(String),
    };
    return { patch, understood: (v.understood || []).map(String), not_understood: (v.not_understood || []).map(String), model: r.model };
  } catch (e) { return { ...base, not_understood: [String(text)], model_error: e.message }; }
}

export function applyChange(mold, { order, parsed }) {
  const next = structuredClone(mold);
  next.version = mold.version + 1;
  next.changes = [...(mold.changes || []), { order_id: order.order_id, run_id: order.run_id, text: order.request_text, effective_from: order.virtual_now || new Date().toISOString(), patch: parsed.patch, understood: parsed.understood, not_understood: parsed.not_understood, received_at: new Date().toISOString() }];
  next.decisions = [...mold.decisions, { id: `C${next.changes.length}`, decision: `Change order ${order.order_id} applies to tickets opened at or after ${next.changes.at(-1).effective_from}; earlier tickets keep the rules they were opened under.`, reason: 'The client said tickets opened after the change follow it.', default: false }];
  return next;
}
