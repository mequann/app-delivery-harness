// Customer replies: plain and short, name the policy clause, signed.
import { money } from './policy.js';

const clause = (rules) => rules && rules.length ? ` (returns policy ${rules.join(', ')})` : '';

export function reply(decision, { name, signature = 'Halden Trail Support', itemName } = {}) {
  const hi = name ? `Hi ${String(name).split(/\s+/)[0]},` : 'Hi,';
  const it = itemName || 'your item';
  const r = decision.rules;
  let body;
  switch (decision.outcome) {
    case 'refund':
      body = `We've refunded ${money(decision.total_cents)} to your original payment method for ${it}${clause(r)}.` +
        (decision.label?.free ? ' Your return label is free.' : decision.label ? ` This is the amount paid less the ${money(decision.label.fee_cents)} return label fee.` : '');
      break;
    case 'credit':
      body = `We've added ${money(decision.total_cents)} in store credit for ${it}${clause(r)}.` +
        (r.includes('R8') ? ' Gifts are returned for store credit.' : '') +
        (decision.label && !decision.label.free ? ` This is after the ${money(decision.label.fee_cents)} return label fee.` : '');
      break;
    case 'offer_credit_or_exchange':
      body = `${it[0].toUpperCase() + it.slice(1)} is past the ${decision.window_days}-day refund window, so we can't refund it, but we can offer ${money(decision.offer_cents)} in store credit or an exchange${clause(r)}. Reply with which you'd like.`;
      break;
    case 'exchange':
      body = `We've set up an exchange for ${it}${clause(r)}. We'll email your return label.`;
      break;
    case 'replacement':
      body = `Sorry about ${it}. We're sending a replacement, and your return label is free${clause(r)}.`;
      break;
    case 'decline':
      body = r.includes('R4') ? `${it[0].toUpperCase() + it.slice(1)} was a final-sale item, so we can't accept a return unless it's defective${clause(r)}.`
        : r.includes('R6') ? `Everything paid for ${it} has already been refunded, so there is nothing more we can return${clause(r)}.`
        : r.includes('R2') ? `${it[0].toUpperCase() + it.slice(1)} is past our ${decision.days > 60 ? '60' : String(decision.window_days)}-day return period, so we can't accept the return${clause(r)}.`
        : `We can only accept unused items in their original condition for a return${clause(r)}.`;
      break;
    case 'ask_id':
      body = `We'd be glad to help. Please reply with your order number, or the email address used on the order${clause(r)}.`;
      break;
    case 'ask_item':
      body = `Which item from your order would you like to return? Please reply with its name.`;
      break;
    case 'approved_refund':
      body = `We've refunded ${money(decision.total_cents)} to your original payment method for ${it}${clause(r)}.`;
      break;
    default:
      body = `Thanks for your message. A member of our team will follow up.`;
  }
  return `${hi}\n\n${body}\n\n${signature}`;
}
