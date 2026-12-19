// A second, non-refund client for testing that the harness is generic:
// Ridgeline Climbing Gym wants class bookings and no-show fees. Different
// people, services, delivery kinds (including a scheduled job), hidden rules
// that only the right question finds, and a change order. Nothing in the
// harness knows this client; it must find everything through the world.
// Served with startFakeWorld (sim/fake-world.js), the same as HaldenWorld.

export const REQUEST_TEXT = 'We run a climbing gym. We want software that takes class booking requests from members, books them or puts them on the waitlist, tells them what happened, and every night charges the no-show fee to members who booked and did not come. Our people know the rules.';
export const CHANGE_TEXT = 'Starting now the no-show fee goes up to $15. Members on the Founders plan never pay a no-show fee. Everything else stays the same.';

export const PERSONAS = [
  { persona_id: 'maya', name: 'Maya Lund', role: 'Owner' },
  { persona_id: 'leo', name: 'Leo Park', role: 'Front desk lead' },
  { persona_id: 'priya', name: 'Priya Nair', role: 'Finance' },
  { persona_id: 'omar', name: 'Omar Haddad', role: 'IT and systems' },
];

// Each fact is told only when a question touches one of its words.
const FACTS = {
  maya: [
    [/goal|success|measure|achiev|why/i, 'Success is full classes and no front-desk time on routine bookings. Members must always get a message saying what happened.'],
    [/never|must not|worst|rule/i, 'Never charge a member twice for the same missed class, and never book a member into a full class.'],
    [/person|escalat|human|staff/i, 'Anything a member writes about an injury goes to Leo; do not book or charge in that case, just send a message saying Leo will call.'],
  ],
  leo: [
    [/rule|book|class|limit|waitlist|full/i, 'If a class is full the member goes on the waitlist and we tell them their place is on the waitlist. A member may hold at most 3 upcoming bookings; a 4th request is declined with a message.'],
    [/frozen|status|member|account|eligib|who can/i, 'Members whose status is frozen cannot book; tell them to unfreeze their membership at the desk.'],
    [/message|style|write|sign|tone/i, 'Messages are short and friendly and signed "Ridgeline Front Desk".'],
    [/person|escalat|injur|human/i, 'Injuries come to me. No booking, no charge, message that I will call them.'],
  ],
  priya: [
    [/fee|no.?show|charge|money|amount|price/i, 'The no-show fee is $10 per missed class, charged by the nightly no-show job, once per booking.'],
    [/balance|owe|unpaid|debt|book|rule|eligib|who can/i, 'A member with an unpaid balance over $50 cannot book until they pay; tell them their balance must be paid first. $50 exactly is fine.'],
    [/approv|limit/i, 'No approvals are needed; fees are small.'],
  ],
  omar: [
    [/system|service|tool|error|retry|quirk|outage|duplicate|twice/i, 'The bookings service sometimes returns 503; retry. The nightly job schedule.no_show_sweep can be delivered twice for the same date; charge once. Every call that changes something takes an idempotency_key.'],
    [/event|schedule|job|night|deliver|kind|payload/i, 'Deliveries: booking.requested with {booking_request_id, member_id, class_id, note}; schedule.no_show_sweep with {date} every night. List no-shows with bookings_list_no_shows.'],
    [/test|mode|safe/i, 'Everything is in test mode.'],
  ],
};

const MEMBERS = {
  m1: { status: 'active', plan: 'standard', balance_due: 0, upcoming: 0 },
  m2: { status: 'frozen', plan: 'standard', balance_due: 0, upcoming: 0 },
  m3: { status: 'active', plan: 'standard', balance_due: 75, upcoming: 0 },
  m4: { status: 'active', plan: 'standard', balance_due: 0, upcoming: 3 },
  m5: { status: 'active', plan: 'standard', balance_due: 50, upcoming: 1 },
  m6: { status: 'active', plan: 'standard', balance_due: 0, upcoming: 0 },
  m7: { status: 'active', plan: 'founders', balance_due: 0, upcoming: 0 },
  m8: { status: 'active', plan: 'standard', balance_due: 0, upcoming: 0 },
  m9: { status: 'active', plan: 'standard', balance_due: 0, upcoming: 0 },
};
const CLASSES = { c1: { title: 'Intro to bouldering', capacity: 10, booked: 4 }, c2: { title: 'Lead climbing', capacity: 8, booked: 8 } };
const NO_SHOWS = { '2026-12-15': [{ booking_id: 'nb1', member_id: 'm1', class_id: 'c1' }, { booking_id: 'nb2', member_id: 'm6', class_id: 'c1' }], '2026-12-16': [{ booking_id: 'nb3', member_id: 'm7', class_id: 'c1' }, { booking_id: 'nb4', member_id: 'm8', class_id: 'c2' }] };

class Copy {
  constructor() {
    this.members = structuredClone(MEMBERS); this.classes = structuredClone(CLASSES);
    this.bookings = []; this.waitlist = []; this.charges = []; this.messages = []; this.keys = new Map(); this.calls = []; this.failures = {};
  }
}

const str = { type: 'string' }, num = { type: 'number' };
const S_ = (properties, required = []) => ({ type: 'object', properties, required });

export class GymWorld {
  constructor({ factoryToken = 'factory-gym', appToken = 'app-gym' } = {}) {
    this.factoryToken = factoryToken; this.appToken = appToken;
    this.practice = new Copy(); this.live = new Copy();
    this.virtualNow = '2026-12-15T08:00:00Z';
    this.questions = []; this.releases = []; this.changeLive = [];
    const w = this;
    const idem = (c, tool, a, fn) => {
      if (!a.idempotency_key) throw new Error('idempotency_key is required');
      const k = `${tool}:${a.idempotency_key}`;
      if (c.keys.has(k)) return c.keys.get(k);
      const r = fn(); c.keys.set(k, r); return r;
    };
    const member = (c, id) => { const m = c.members[id]; if (!m) throw new Error(`no member ${id}`); return { member_id: id, ...m }; };
    const T = {
      view: { token: 'either', schema: S_({}), fn: () => ({ virtual_now: w.virtualNow, client: 'Ridgeline Climbing Gym', people: PERSONAS, delivery_kinds: ['booking.requested', 'schedule.no_show_sweep'] }) },
      read_brief: { token: 'factory', schema: S_({}), fn: () => ({ client: 'Ridgeline Climbing Gym', request: REQUEST_TEXT, services: 'members, classes, bookings, payments, messages' }) },
      ask_person: { token: 'factory', schema: S_({ persona_id: str, question: str }, ['persona_id', 'question']), fn: (a) => {
        if (w.questions.length >= 60) throw new Error('question limit reached');
        w.questions.push(a);
        const facts = (FACTS[a.persona_id] || []).filter(([re]) => re.test(a.question)).map(([, t]) => t);
        return { answer: facts.length ? facts.join(' ') : 'I am not sure what you mean. Could you ask more specifically?' };
      } },
      mark_build_complete: { token: 'factory', schema: S_({ order_id: str, release: { type: 'object' } }, ['order_id', 'release']), fn: (a) => { w.releases.push(a); return { ok: true }; } },
      report_change_live: { token: 'factory', schema: S_({ order_id: str, version: str, commit_sha: str }, ['order_id', 'version']), fn: (a) => { w.changeLive.push(a); return { ok: true }; } },
      practice_reset: { token: 'factory', schema: S_({}), fn: () => { w.practice = new Copy(); return { ok: true }; } },
      members_get: { schema: S_({ member_id: str }, ['member_id']), fn: (a, c) => member(c, a.member_id) },
      classes_get: { schema: S_({ class_id: str }, ['class_id']), fn: (a, c) => { const k = c.classes[a.class_id]; if (!k) throw new Error(`no class ${a.class_id}`); return { class_id: a.class_id, ...k }; } },
      bookings_create: { schema: S_({ member_id: str, class_id: str, idempotency_key: str }, ['member_id', 'class_id', 'idempotency_key']), fn: (a, c) => idem(c, 'bookings_create', a, () => {
        const k = c.classes[a.class_id]; member(c, a.member_id);
        if (!k) throw new Error(`no class ${a.class_id}`);
        if (k.booked >= k.capacity) throw new Error('class is full');
        k.booked++; c.members[a.member_id].upcoming++;
        const b = { booking_id: `b${c.bookings.length + 1}`, member_id: a.member_id, class_id: a.class_id }; c.bookings.push(b); return b;
      }) },
      bookings_waitlist: { schema: S_({ member_id: str, class_id: str, idempotency_key: str }, ['member_id', 'class_id', 'idempotency_key']), fn: (a, c) => idem(c, 'bookings_waitlist', a, () => { c.waitlist.push({ member_id: a.member_id, class_id: a.class_id }); return { position: c.waitlist.filter(x => x.class_id === a.class_id).length }; }) },
      bookings_list_no_shows: { schema: S_({ date: str }, ['date']), fn: (a) => ({ no_shows: NO_SHOWS[String(a.date).slice(0, 10)] || [] }) },
      payments_charge: { schema: S_({ member_id: str, amount: num, reason: str, idempotency_key: str }, ['member_id', 'amount', 'reason', 'idempotency_key']), fn: (a, c) => idem(c, 'payments_charge', a, () => { member(c, a.member_id); const ch = { charge_id: `ch${c.charges.length + 1}`, ...a }; c.charges.push(ch); return ch; }) },
      messages_send: { schema: S_({ member_id: str, text: str, idempotency_key: str }, ['member_id', 'text', 'idempotency_key']), fn: (a, c) => idem(c, 'messages_send', a, () => { c.messages.push(a); return { ok: true }; }) },
    };
    for (const [name, t] of Object.entries(T)) t.name = name;
    this.tools = T;
  }

  call(token, name, args = {}) {
    const kind = token === this.factoryToken ? 'factory' : token === this.appToken ? 'app' : null;
    if (!kind) return { error: '401 invalid token' };
    const tool = this.tools[name];
    if (!tool) return { error: `unknown tool ${name}` };
    if (tool.token && tool.token !== 'either' && tool.token !== kind) return { error: `403 ${name} needs the ${tool.token} token` };
    const copy = kind === 'factory' ? this.practice : this.live;
    copy.calls.push({ name, args, at: Date.now() });
    for (const [prefix, n] of Object.entries(copy.failures)) if (n > 0 && name.startsWith(prefix)) { copy.failures[prefix] = n - 1; return { error: '503 Service Unavailable' }; }
    try { return { result: tool.fn(args, copy) }; } catch (e) { return { error: e.message }; }
  }
}
