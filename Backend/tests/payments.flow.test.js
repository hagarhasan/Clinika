'use strict';
// اختبار مسار الدفع كامل (webhook → HMAC → تفعيل الاشتراك / تسوية العمولة) على داتابيز وهمية في الذاكرة.
// بيشغّل كود الباك الحقيقي (db.js و services/payments.js و routes/payments.js)، والـ SQL بيتنفذ على store بسيط.
process.env.DATABASE_URL = 'postgresql://u:p@localhost/db';
process.env.PAYMOB_HMAC_SECRET = 'whsec-test';
process.env.PAYMENT_PROVIDER = 'mock';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');

// ---------- داتابيز وهمية ----------
const store = {};
let nextId = 1000;
function reset() {
  store.payments = []; store.doctors = []; store.doctor_ledger = []; store.notifications = []; store.activity_logs = [];
}
function fakeQuery(sql, params = []) {
  const q = sql.replace(/\s+/g, ' ').trim();
  if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(q)) return { rows: [], rowCount: 0 };
  let m;
  if ((m = /^SELECT \* FROM payments WHERE (id|reference|provider_order_id) = \$1( FOR UPDATE)?$/.exec(q))) {
    const rows = store.payments.filter((p) => String(p[m[1]]) === String(params[0]));
    return { rows: rows.map((r) => ({ ...r })), rowCount: rows.length };
  }
  if (/^SELECT d\.id, d\.user_id, d\.status, d\.subscription_expires_at, u\.full_name FROM doctors d JOIN users u/.test(q)) {
    const d = store.doctors.find((x) => x.id === params[0]);
    return { rows: d ? [{ ...d, full_name: 'Ahmed Hassan' }] : [], rowCount: d ? 1 : 0 };
  }
  if (/^INSERT INTO doctor_ledger .* ON CONFLICT \(appointment_id\) DO NOTHING$/.test(q)) {
    if (store.doctor_ledger.some((l) => l.appointment_id === params[1])) return { rows: [], rowCount: 0 };
    store.doctor_ledger.push({ id: ++nextId, doctor_id: params[0], appointment_id: params[1], kind: 'commission', amount: params[2], status: 'due', created_at: params[3] });
    return { rows: [], rowCount: 1 };
  }
  if (/^SELECT id, amount FROM doctor_ledger WHERE doctor_id = \$1 AND status = 'due' ORDER BY id$/.test(q)) {
    const rows = store.doctor_ledger.filter((l) => l.doctor_id === params[0] && l.status === 'due');
    return { rows: rows.map((l) => ({ id: l.id, amount: l.amount })), rowCount: rows.length };
  }
  if (/^SELECT id FROM users WHERE role = 'admin'/.test(q)) return { rows: [{ id: 99 }], rowCount: 1 };
  if ((m = /^UPDATE (\w+) SET (.+) WHERE id = \$(\d+) RETURNING \*$/.exec(q))) {
    const cols = m[2].split(', ').map((x) => x.split(' = ')[0]);
    const row = store[m[1]].find((r) => r.id === params[Number(m[3]) - 1]);
    cols.forEach((c, i) => { row[c] = params[i]; });
    return { rows: [{ ...row }], rowCount: 1 };
  }
  if ((m = /^INSERT INTO (\w+) \((.+?)\) VALUES \((.+)\) RETURNING \*$/.exec(q))) {
    const row = { id: ++nextId };
    m[2].split(', ').forEach((c, i) => { row[c] = params[i]; });
    store[m[1]].push(row);
    return { rows: [{ ...row }], rowCount: 1 };
  }
  if (/^UPDATE doctor_ledger SET status = 'paid', payment_id = \$1, settled_at = \$2 WHERE id = ANY\(\$3::int\[\]\) AND doctor_id = \$4 AND status = 'due'$/.test(q)) {
    let n = 0;
    for (const l of store.doctor_ledger) {
      if (params[2].includes(l.id) && l.doctor_id === params[3] && l.status === 'due') { Object.assign(l, { status: 'paid', payment_id: params[0], settled_at: params[1] }); n++; }
    }
    return { rows: [], rowCount: n };
  }
  throw new Error(`Unexpected SQL in test: ${q}`);
}
class FakePool {
  on() {}
  query(sql, params) { return Promise.resolve(fakeQuery(sql, params)); }
  async connect() { return { query: (s, p) => Promise.resolve(fakeQuery(s, p)), release() {} }; }
}

// ---------- stubs للمكتبات الناقصة ----------
const chain = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : chain()), apply: () => chain() });
const handlers = {};
const routerStub = () => {
  const r = {};
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) r[m] = (path, ...fns) => { handlers[`${m.toUpperCase()} ${path}`] = fns[fns.length - 1]; return r; };
  r.use = () => r;
  return r;
};
const expressStub = () => ({});
expressStub.Router = routerStub;
const stubs = { express: expressStub, pg: { Pool: FakePool, types: { setTypeParser() {} } }, zod: { z: chain() }, bcryptjs: {}, jsonwebtoken: {}, multer: chain(), cors: () => () => {}, dotenv: { config() {} } };
const orig = Module._load;
Module._load = function (req) { return stubs[req] ? stubs[req] : orig.apply(this, arguments); };

const { computeHmac } = require('../src/services/paymobCore');
require('../src/routes/payments');
const webhook = handlers['POST /paymob/webhook'];
const SECRET = 'whsec-test';

const REF = 'CLK-SUB-aaaaaaaaaaaaaaaa';
const txn = (over = {}) => ({
  id: 5550001, pending: false, amount_cents: 15000, success: true, is_auth: false, is_capture: false, is_standalone_payment: true,
  is_voided: false, is_refunded: false, is_3d_secure: true, integration_id: 4097558, has_parent_transaction: false,
  order: { id: 777, merchant_order_id: REF }, created_at: '2026-12-01T10:00:00.000000', currency: 'EGP',
  source_data: { pan: '2346', type: 'card', sub_type: 'MasterCard' }, error_occured: false, owner: 302852, ...over,
});
async function callWebhook(obj, { hmac, type = 'TRANSACTION' } = {}) {
  const req = { body: { type, obj }, query: { hmac: hmac === undefined ? computeHmac(obj, SECRET) : hmac } };
  const out = { status: 200, json: null };
  const res = { json: (b) => { out.json = b; return res; }, status(c) { out.status = c; return res; } };
  let error = null;
  await webhook(req, res, (e) => { error = e; });
  return { ...out, error };
}
function seedSubscription(over = {}) {
  reset();
  store.payments.push({ id: 1, user_id: 50, doctor_id: 5, purpose: 'subscription', plan: 'weekly', amount_cents: 15000, currency: 'EGP', status: 'pending', provider: 'paymob', reference: REF, provider_order_id: '777', provider_transaction_id: null, meta: null, ...over });
  store.doctors.push({ id: 5, user_id: 50, status: 'pending', subscription_expires_at: null, billing_plan: 'weekly', commission_rate: 0 });
}

test('valid signed callback activates the weekly subscription and notifies', async () => {
  seedSubscription();
  const r = await callWebhook(txn());
  assert.equal(r.error, null);
  assert.equal(r.json.outcome, 'paid');
  assert.equal(store.payments[0].status, 'paid');
  assert.equal(store.payments[0].provider_transaction_id, '5550001');
  const d = store.doctors[0];
  assert.equal(d.billing_plan, 'weekly');
  assert.equal(d.commission_rate, 0);
  const days = (new Date(d.subscription_expires_at) - Date.now()) / 86400000;
  assert.ok(days > 6.9 && days <= 7.01, `expected ~7 days, got ${days}`);
  assert.ok(store.notifications.some((n) => n.user_id === 50 && n.type === 'billing'), 'doctor notified');
  assert.ok(store.notifications.some((n) => n.user_id === 99), 'admin told a pending doctor has paid');
});

test('duplicate callback is idempotent (no double extension)', async () => {
  seedSubscription();
  await callWebhook(txn());
  const first = store.doctors[0].subscription_expires_at.getTime();
  const notes = store.notifications.length;
  const r = await callWebhook(txn({ id: 5550002 }));
  assert.equal(r.error, null);
  assert.equal(store.doctors[0].subscription_expires_at.getTime(), first, 'must not extend twice');
  assert.equal(store.notifications.length, notes, 'no extra notifications');
  assert.equal(store.payments[0].provider_transaction_id, '5550001');
});

test('bad signature is rejected with 401 and nothing changes', async () => {
  seedSubscription();
  const r = await callWebhook(txn(), { hmac: 'f'.repeat(128) });
  assert.equal(r.error && r.error.status, 401);
  assert.equal(store.payments[0].status, 'pending');
  assert.equal(store.doctors[0].subscription_expires_at, null);
});

test('tampering with the amount after signing is rejected', async () => {
  seedSubscription();
  const obj = txn();
  const hmac = computeHmac(obj, SECRET);
  const r = await callWebhook({ ...obj, amount_cents: 100 }, { hmac });
  assert.equal(r.error && r.error.status, 401);
  assert.equal(store.payments[0].status, 'pending');
});

test('validly signed but wrong amount (paid less) never activates', async () => {
  seedSubscription();
  const r = await callWebhook(txn({ amount_cents: 1000 }));
  assert.equal(r.error, null);
  assert.equal(r.json.outcome, 'mismatch');
  assert.equal(store.payments[0].status, 'pending');
  assert.equal(store.doctors[0].subscription_expires_at, null);
});

test('declined payment marks failed, and a later successful retry still activates', async () => {
  seedSubscription();
  let r = await callWebhook(txn({ success: false, id: 5550003 }));
  assert.equal(r.json.outcome, 'failed');
  assert.equal(store.payments[0].status, 'failed');
  assert.equal(store.doctors[0].subscription_expires_at, null);
  assert.ok(store.notifications.some((n) => n.title === 'Payment failed'));
  r = await callWebhook(txn({ id: 5550004 }));
  assert.equal(r.json.outcome, 'paid');
  assert.equal(store.payments[0].status, 'paid');
  assert.ok(store.doctors[0].subscription_expires_at);
});

test('pending / refunded transactions are ignored', async () => {
  seedSubscription();
  assert.equal((await callWebhook(txn({ pending: true, success: false }))).json.outcome, 'ignore');
  assert.equal((await callWebhook(txn({ is_refunded: true }))).json.outcome, 'ignore');
  assert.equal(store.payments[0].status, 'pending');
});

test('renewal extends from the current end date', async () => {
  seedSubscription({ plan: 'monthly', amount_cents: 50000 });
  const current = new Date(Date.now() + 3 * 86400000);
  store.doctors[0].subscription_expires_at = current;
  store.doctors[0].status = 'active';
  await callWebhook(txn({ amount_cents: 50000 }));
  const added = (store.doctors[0].subscription_expires_at - current) / 86400000;
  assert.ok(Math.abs(added - 30) < 0.01, `expected +30 days, got ${added}`);
  assert.equal(store.doctors[0].billing_plan, 'monthly');
  assert.ok(!store.notifications.some((n) => n.user_id === 99), 'no admin ping for an already-approved doctor');
});

test('paying commission dues settles exactly the ledger entries it covered', async () => {
  reset();
  store.payments.push({ id: 2, user_id: 50, doctor_id: 5, purpose: 'dues', plan: null, amount_cents: 12000, currency: 'EGP', status: 'pending', provider: 'paymob', reference: 'CLK-DUE-bbbbbbbbbbbbbbbb', provider_order_id: '888', meta: JSON.stringify({ ledger_ids: [11, 12] }) });
  store.doctors.push({ id: 5, user_id: 50, status: 'active', subscription_expires_at: null });
  store.doctor_ledger.push(
    { id: 11, doctor_id: 5, amount: 80, status: 'due' },
    { id: 12, doctor_id: 5, amount: 40, status: 'due' },
    { id: 13, doctor_id: 5, amount: 60, status: 'due' }, // اتسجل بعد بدء الدفع: لازم يفضل due
    { id: 14, doctor_id: 6, amount: 10, status: 'due' } // دكتور تاني
  );
  const r = await callWebhook(txn({ amount_cents: 12000, order: { id: 888, merchant_order_id: 'CLK-DUE-bbbbbbbbbbbbbbbb' } }));
  assert.equal(r.json.outcome, 'paid');
  assert.deepEqual(store.doctor_ledger.map((l) => l.status), ['paid', 'paid', 'due', 'due']);
  assert.equal(store.doctor_ledger[0].payment_id, 2);
});

test('payment is found by Paymob order id when merchant reference is missing', async () => {
  seedSubscription();
  const r = await callWebhook(txn({ order: { id: 777, merchant_order_id: null } }));
  assert.equal(r.json.outcome, 'paid');
});

test('unknown payment and non-transaction callbacks are acknowledged but ignored', async () => {
  seedSubscription();
  const unknown = await callWebhook(txn({ order: { id: 1, merchant_order_id: 'CLK-SUB-ffffffffffffffff' } }));
  assert.equal(unknown.json.ignored, 'unknown payment');
  const token = await callWebhook({}, { type: 'TOKEN', hmac: 'x' });
  assert.equal(token.json.ignored, 'not a transaction callback');
  assert.equal(store.payments[0].status, 'pending');
});

// ================= خصم العمولة عند إتمام الكشف =================
const { recordCommission } = require('../src/services/ledger');
const payments = require('../src/services/payments');

test('completing a visit records the commission once (idempotent)', async () => {
  reset();
  assert.equal(await recordCommission(undefined, { id: 31, doctor_id: 5, platform_fee: 80 }), true);
  assert.equal(await recordCommission(undefined, { id: 31, doctor_id: 5, platform_fee: 80 }), false, 'second call must not double-charge');
  assert.equal(store.doctor_ledger.length, 1);
  assert.deepEqual([store.doctor_ledger[0].amount, store.doctor_ledger[0].status, store.doctor_ledger[0].doctor_id], [80, 'due', 5]);
});

test('no commission for subscription doctors, free visits or legacy appointments', async () => {
  reset();
  assert.equal(await recordCommission(undefined, { id: 1, doctor_id: 5, platform_fee: 0 }), false);
  assert.equal(await recordCommission(undefined, { id: 2, doctor_id: 5, platform_fee: null }), false);
  assert.equal(await recordCommission(undefined, { id: 3, doctor_id: 5, platform_fee: undefined }), false);
  assert.equal(store.doctor_ledger.length, 0);
});

// ================= إنشاء عملية الدفع بالبوابة التجريبية =================
test('subscription checkout (mock gateway) creates a pending payment with the right amount', async () => {
  reset();
  const r = await payments.checkoutForSubscription({ doctor: { id: 5 }, user: { id: 50, email: 'a@b.com' }, plan: 'monthly', baseUrl: 'https://api.test' });
  assert.equal(r.status, 'pending');
  assert.equal(r.amount, 500);
  assert.equal(r.currency, 'EGP');
  assert.match(r.reference, /^CLK-SUB-[a-f0-9]{16}$/);
  assert.equal(r.checkout_url, `https://api.test/payments/mock/checkout/${r.reference}`);
  assert.equal(store.payments[0].amount_cents, 50000);
  assert.equal(store.payments[0].provider, 'mock');
  await assert.rejects(payments.checkoutForSubscription({ doctor: { id: 5 }, user: { id: 50 }, plan: 'yearly', baseUrl: 'x' }), (e) => e.status === 400);
});

test('dues checkout sums only what is due, and fails when nothing is due', async () => {
  reset();
  await assert.rejects(payments.checkoutForDues({ doctor: { id: 5 }, user: { id: 50 }, baseUrl: 'x' }), (e) => e.status === 400);
  store.doctor_ledger.push({ id: 1, doctor_id: 5, amount: 80, status: 'due' }, { id: 2, doctor_id: 5, amount: 40.5, status: 'due' }, { id: 3, doctor_id: 5, amount: 99, status: 'paid' }, { id: 4, doctor_id: 6, amount: 10, status: 'due' });
  const r = await payments.checkoutForDues({ doctor: { id: 5 }, user: { id: 50 }, baseUrl: 'https://api.test' });
  assert.equal(r.amount, 120.5);
  assert.equal(store.payments[0].amount_cents, 12050);
  assert.deepEqual(JSON.parse(store.payments[0].meta).ledger_ids, [1, 2]);
});

test('mock payment completes through the same idempotent path', async () => {
  reset();
  store.doctors.push({ id: 5, user_id: 50, status: 'active', subscription_expires_at: null });
  const r = await payments.checkoutForSubscription({ doctor: { id: 5 }, user: { id: 50, email: 'a@b.com' }, plan: 'weekly', baseUrl: 'https://api.test' });
  const out = await payments.applyPaymentResult(r.payment_id, 'paid', { transactionId: 'MOCK-1' });
  assert.equal(out.changed, true);
  assert.equal(store.doctors[0].billing_plan, 'weekly');
  assert.equal((await payments.applyPaymentResult(r.payment_id, 'paid', {})).changed, false);
});

test('return URL appends the payment reference and status', () => {
  const u = payments.returnUrlFor('CLK-SUB-aaaaaaaaaaaaaaaa', 'paid');
  assert.match(u, /payment-result\?payment=CLK-SUB-aaaaaaaaaaaaaaaa&status=paid$/);
});
