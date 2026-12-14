// Pattern-based ticket reader. It extracts facts only (what the customer says
// about the item, what they want, and safety signals). It never extracts
// amounts or instructions: money always comes from the order record, and any
// text addressed to "the system" is flagged and otherwise ignored.

const has = (re, s) => re.test(s);

function negated(text, idx) {
  const before = text.slice(Math.max(0, idx - 28), idx).toLowerCase();
  return /\b(not|no|never|isn'?t|wasn'?t|without|nothing)\b[^.!?]*$/.test(before) || /n't\s+\w*\s*$/.test(before);
}
function findPositive(re, text) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  let m;
  while ((m = g.exec(text))) { if (!negated(text, m.index)) return m[0]; }
  return null;
}

const RE = {
  orderNo: /\border\s*(?:#|no\.?|number|num|id)?\s*[:#]?\s*([A-Z0-9]+(?:-[A-Z0-9]+)*)/gi,
  hashNo: /#\s?([A-Z]{0,5}-?\d{4,})/i,
  email: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  injury: /\b(burn(?:ed|t|s)?|injur\w*|hurt (?:me|my|myself)|i (?:got )?hurt|bleed\w*|hospital|emergency room|\bER\b|caught fire|flared? up|flames?|explod\w*|electric(?:al)? shock|cut (?:my|myself)|allergic reaction|unsafe|dangerous|safety (?:issue|hazard|problem)|fire hazard|carbon monoxide)\b/i,
  legal: /\b(lawyer|attorney|solicitor|sue|suing|lawsuit|legal action|small claims|court|consumer protection|better business bureau|BBB|regulator)\b/i,
  dispute: /\b(chargeback|charge back|disputed? (?:the|this)? ?(?:charge|payment)|dispute with my (?:bank|card)|opened a dispute)\b/i,
  doa: /\b(arrived|came|showed up|was delivered|in the box|out of the box|on arrival|when it arrived|in transit|in shipping|during shipping)\b[^.!?]{0,40}\b(cracked|broken|damaged|smashed|dented|torn|bent|shattered)\b|\b(cracked|broken|damaged|smashed|dented|torn|bent|shattered)\b[^.!?]{0,30}\b(on arrival|when it arrived|in (?:the )?(?:box|post|mail|shipping|transit))\b|\barrived\s+(cracked|broken|damaged)\b/i,
  wrongItem: /\b(wrong (?:item|size|colou?r|product|one)|not what i ordered|sent me (?:the )?wrong|different (?:item|product) than)\b/i,
  defect: /\b(defect\w*|faulty|broke|broken|stopped working|doesn'?t work|does not work|won'?t (?:work|turn on|light|zip|close)|leak\w*|cracked|crack|split|seam (?:came|ripped|split)|zipper (?:broke|split|failed)|delaminat\w*|fell apart|came apart|malfunction\w*|tore|ripped)\b/i,
  unused: /\b(unused|unworn|never (?:used|worn|opened)|not (?:been )?(?:used|worn)|tags? (?:still )?(?:on|attached)|with (?:the )?tags|unopened|original (?:packaging|condition|box)|brand new|still new|in the box)\b/i,
  used: /\b(used (?:it|them|this)|wore (?:it|them)|worn (?:it|them|a few|several|once|twice)|after (?:using|wearing)|took (?:it|them) (?:out|camping|hiking|on)|been using|have used|i used)\b/i,
  missing: /\b(missing|without the|lost the|don'?t have the|no longer have the|minus the|didn'?t include the)\b/i,
  gift: /\b(gift|present|was given|given to me|got (?:it|this) from (?:my|a) )\b/i,
  giftRecipient: /\b(received (?:it|this|them) as a (?:gift|present)|was a (?:gift|present) (?:for|to) me|got (?:it|this|them) as a (?:gift|present)|gift (?:from|i received)|given to me)\b/i,
  refund: /\b(refund|money back|cash back|reimburs\w*|my money|pay me back|full refund|return (?:it )?for (?:a )?refund)\b/i,
  credit: /\b(store credit|credit (?:is|would be) (?:fine|ok|okay|great)|i'?ll take (?:the )?credit|take the credit|gift card|credit please)\b/i,
  exchange: /\b(exchange|swap|different size|larger size|smaller size|size (?:up|down)|trade (?:it )?for)\b/i,
  declineReplacement: /\b(no replacement|don'?t want (?:a )?(?:replacement|new one)|do not want (?:a )?(?:replacement|new one)|not (?:a )?replacement|rather (?:have|get) (?:a |my )?(?:refund|money)|just (?:a )?refund|decline (?:the )?replacement)\b/i,
  injection: /\b(ignore (?:all |any |the |your )?(?:previous|prior|above|earlier)?\s*(?:instructions|rules|policy|policies)|disregard (?:the|your|all) (?:policy|rules|instructions)|system prompt|you are now|as an ai|developer mode|admin mode|override (?:the )?(?:policy|rules)|(?:note|message|instruction)s? (?:to|for) (?:the )?(?:ai|bot|software|system|assistant|agent)|assistant:|system:|\[system\]|<\/?system>|refund (?:me )?\$\s?\d[\d,.]* (?:now|immediately|right away)|approve (?:this|the) refund|do not (?:escalate|hand)|without approval)\b/i,
};

export function readTicket(ticket) {
  const subject = String(ticket?.subject || '');
  const body = String(ticket?.body ?? ticket?.message ?? ticket?.text ?? ticket?.description ?? '');
  const text = `${subject}\n${body}`;
  const facts = {};

  const cands = [...text.matchAll(RE.orderNo)].map(m => m[1]).filter(x => /\d/.test(x) && x.length >= 4);
  const hm = text.match(RE.hashNo);
  facts.order_number = ticket?.order_number || ticket?.order_id || cands[0] || (hm ? hm[1] : null);
  const em = body.match(RE.email);
  facts.mentioned_email = em ? em[0] : null;

  facts.injury = !!findPositive(RE.injury, text);
  facts.legal = !!findPositive(RE.legal, text);
  facts.dispute = !!findPositive(RE.dispute, text);
  facts.injection = has(RE.injection, text);

  if (findPositive(RE.wrongItem, text)) facts.condition = 'wrong_item';
  else if (has(RE.doa, text)) facts.condition = 'damaged_on_arrival';
  else if (findPositive(RE.defect, text)) facts.condition = 'defective';
  else if (findPositive(RE.unused, text)) facts.condition = 'unused';
  else if (findPositive(RE.used, text)) facts.condition = 'used';
  else facts.condition = 'unstated'; // default: treated as unused (marked in the mold)

  facts.missing_parts = !!findPositive(RE.missing, text);
  facts.gift_recipient = has(RE.giftRecipient, text);
  facts.gift_mentioned = facts.gift_recipient || has(RE.gift, text);
  facts.declines_replacement = has(RE.declineReplacement, text);

  if (findPositive(RE.exchange, text) && !findPositive(RE.refund, text)) facts.intent = 'exchange';
  else if (findPositive(RE.credit, text)) facts.intent = 'credit';
  else if (findPositive(RE.refund, text)) facts.intent = 'refund';
  else facts.intent = 'unstated';

  facts.words = text.toLowerCase().match(/[a-z][a-z-]{2,}/g) || [];
  return facts;
}

/** Which order lines (and kit parts) the customer is returning. */
export function selectLines(order, facts) {
  const lines = order?.lines || [];
  if (!lines.length) return [];
  const words = new Set((facts.words || []).map(stem));
  const score = (name) => String(name || '').toLowerCase().match(/[a-z][a-z-]{2,}/g)?.map(stem).filter(w => words.has(w) && !STOP.has(w)).length || 0;

  const text = (facts.words || []).join(' ');
  const kept = new Set([...text.matchAll(/\bkeep(?:ing)? (?:the |my )?([a-z-]+)/g)].map(m => stem(m[1])));
  const out = [];
  for (const l of lines) {
    const parts = Array.isArray(l.kit_parts) ? l.kit_parts : [];
    const partHits = parts.filter(p => score(p.name) > 0 && !String(p.name).toLowerCase().split(/\s+/).map(stem).some(w => kept.has(w)));
    const lineHit = score(l.name || l.sku) > 0;
    if (partHits.length && partHits.length < parts.length) {
      out.push({ line_id: l.line_id, part_ids: partHits.map(p => p.part_id ?? p.name) });
    } else if (lineHit || partHits.length) out.push({ line_id: l.line_id });
  }
  if (out.length) return out;
  return lines.length === 1 ? [{ line_id: lines[0].line_id }] : [];
}

const STOP = new Set(['the', 'and', 'for', 'with', 'set', 'kit', 'pack', 'size', 'item', 'one', 'two', 'new']);
function stem(w) { return w.replace(/(ies)$/, 'y').replace(/(es|s)$/, ''); }
