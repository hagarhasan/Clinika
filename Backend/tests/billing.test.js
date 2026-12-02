'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../src/services/billingMath');
const P = require('../src/services/paymobCore');

// ===== مثال رسمي من توثيق Paymob (HMAC Transaction Callback) =====
const OFFICIAL_OBJ = {
  id: 192036465, pending: false, amount_cents: 100000, success: true, is_auth: false, is_capture: false,
  is_standalone_payment: true, is_voided: false, is_refunded: false, is_3d_secure: true, integration_id: 4097558,
  has_parent_transaction: false, order: { id: 217503754 }, created_at: '2024-06-13T11:33:44.592345', currency: 'EGP',
  source_data: { pan: '2346', type: 'card', sub_type: 'MasterCard' }, error_occured: false, owner: 302852,
};
const OFFICIAL_STRING =
  '1000002024-06-13T11:33:44.592345EGPfalsefalse1920364654097558truefalsefalsefalsetruefalse217503754302852false2346MasterCardcardtrue';

test('HMAC string matches the official Paymob sample exactly', () => {
  assert.equal(P.hmacString(OFFICIAL_OBJ), OFFICIAL_STRING);
  assert.equal(P.HMAC_KEYS.length, 20);
});

test('HMAC sign / verify round-trip and tamper detection', () => {
  const secret = 'test-secret';
  const sig = P.computeHmac(OFFICIAL_OBJ, secret);
  assert.equal(sig.length, 128); // sha512 hex
  assert.equal(P.verifyHmac(OFFICIAL_OBJ, sig, secret), true);
  assert.equal(P.verifyHmac(OFFICIAL_OBJ, sig.toUpperCase(), secret), true);
  assert.equal(P.verifyHmac({ ...OFFICIAL_OBJ, amount_cents: 1 }, sig, secret), false, 'changed amount must fail');
  assert.equal(P.verifyHmac({ ...OFFICIAL_OBJ, success: false }, sig, secret), false, 'changed success must fail');
  assert.equal(P.verifyHmac(OFFICIAL_OBJ, sig, 'other-secret'), false);
  assert.equal(P.verifyHmac(OFFICIAL_OBJ, 'abc', secret), false);
  assert.equal(P.verifyHmac(OFFICIAL_OBJ, undefined, secret), false);
  assert.equal(P.verifyHmac(OFFICIAL_OBJ, sig, ''), false, 'no secret configured must fail closed');
  assert.equal(P.verifyHmac(null, sig, secret), false);
});

const pay = { amount_cents: 100000, currency: 'EGP' };
test('evaluateCallback: paid / failed / ignore / mismatch', () => {
  assert.equal(P.evaluateCallback(pay, OFFICIAL_OBJ).outcome, 'paid');
  assert.equal(P.evaluateCallback(pay, { ...OFFICIAL_OBJ, success: false }).outcome, 'failed');
  assert.equal(P.evaluateCallback(pay, { ...OFFICIAL_OBJ, error_occured: true }).outcome, 'failed');
  assert.equal(P.evaluateCallback(pay, { ...OFFICIAL_OBJ, pending: true, success: false }).outcome, 'ignore');
  assert.equal(P.evaluateCallback(pay, { ...OFFICIAL_OBJ, is_refunded: true }).outcome, 'ignore');
  assert.equal(P.evaluateCallback(pay, { ...OFFICIAL_OBJ, is_voided: true }).outcome, 'ignore');
  assert.equal(P.evaluateCallback(pay, { ...OFFICIAL_OBJ, is_auth: true }).outcome, 'ignore');
  // لازم نرفض دفع بمبلغ أقل حتى لو التوقيع سليم (حماية من التلاعب بالـ amount)
  assert.equal(P.evaluateCallback(pay, { ...OFFICIAL_OBJ, amount_cents: 100 }).outcome, 'mismatch');
  assert.equal(P.evaluateCallback(pay, { ...OFFICIAL_OBJ, currency: 'USD' }).outcome, 'mismatch');
  assert.equal(P.evaluateCallback(pay, null).outcome, 'ignore');
});

// ===== الخصم والعمولة =====
test('commissionFor splits fee in cents without float drift', () => {
  assert.deepEqual(B.commissionFor(400, 20), { platform_fee: 80, doctor_net: 320 });
  assert.deepEqual(B.commissionFor(399.99, 20), { platform_fee: 80, doctor_net: 319.99 });
  assert.deepEqual(B.commissionFor(250, 0), { platform_fee: 0, doctor_net: 250 });
  assert.deepEqual(B.commissionFor(0, 20), { platform_fee: 0, doctor_net: 0 });
  assert.deepEqual(B.commissionFor(null, 20), { platform_fee: 0, doctor_net: 0 });
  assert.deepEqual(B.commissionFor(333, 20), { platform_fee: 66.6, doctor_net: 266.4 });
  const r = B.commissionFor(123.45, 20);
  assert.equal(Math.round((r.platform_fee + r.doctor_net) * 100), 12345, 'fee + net must equal the original fee');
});

test('toCents and plan prices', () => {
  assert.equal(B.toCents(150), 15000);
  assert.equal(B.toCents(19.99), 1999);
  assert.equal(B.toCents('500.5'), 50050);
  assert.equal(B.PLAN_DAYS.weekly, 7);
  assert.equal(B.PLAN_DAYS.monthly, 30);
  assert.equal(typeof B.planPrice('weekly'), 'number');
});

test('isBillingActive: commission always, subscription only while valid', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  const future = new Date('2026-12-05T00:00:00Z').toISOString();
  const past = new Date('2026-11-01T00:00:00Z').toISOString();
  assert.equal(B.isBillingActive({ billing_plan: 'commission' }, now), true);
  assert.equal(B.isBillingActive({ billing_plan: undefined }, now), true);
  assert.equal(B.isBillingActive({ billing_plan: 'weekly', subscription_expires_at: future }, now), true);
  assert.equal(B.isBillingActive({ billing_plan: 'monthly', subscription_expires_at: past }, now), false);
  assert.equal(B.isBillingActive({ billing_plan: 'weekly', subscription_expires_at: null }, now), false, 'unpaid subscription = inactive');
  assert.equal(B.isBillingActive(null, now), false);
});

test('extendExpiry renews from the current end date when still valid', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  const still = '2026-12-03T12:00:00Z'; // باقي 3 أيام
  assert.equal(B.extendExpiry(still, 7, now).toISOString(), '2026-12-10T12:00:00.000Z');
  assert.equal(B.extendExpiry('2026-11-01T00:00:00Z', 7, now).toISOString(), '2026-12-07T12:00:00.000Z', 'expired → from now');
  assert.equal(B.extendExpiry(null, 30, now).toISOString(), '2026-12-30T12:00:00.000Z');
});

test('daysLeft rounds up and never goes negative', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  assert.equal(B.daysLeft('2026-12-03T00:00:00Z', now), 3);
  assert.equal(B.daysLeft('2026-11-01T00:00:00Z', now), 0);
  assert.equal(B.daysLeft(null, now), 0);
});

test('listPlans exposes 3 plans with the commission percent', () => {
  const p = B.listPlans();
  assert.deepEqual(p.plans.map((x) => x.id), ['weekly', 'monthly', 'commission']);
  assert.equal(p.plans[2].percent, p.commission_percent);
  assert.equal(p.currency, 'EGP');
});

// ===== عميل Paymob (بـ fetch وهمي) =====
test('Paymob intention request: body, auth header, and checkout URL', async () => {
  process.env.PAYMOB_SECRET_KEY = 'egy_sk_test_x';
  process.env.PAYMOB_PUBLIC_KEY = 'egy_pk_test_y';
  process.env.PAYMOB_INTEGRATION_IDS = '4097558, card';
  delete require.cache[require.resolve('../src/config')];
  delete require.cache[require.resolve('../src/services/paymob')];
  const paymob = require('../src/services/paymob');
  const settings = require('../src/config');
  assert.deepEqual(settings.paymobIntegrationIds, [4097558, 'card']);
  assert.equal(settings.paymobConfigured, true);

  let seen;
  globalThis.fetch = async (url, opts) => {
    seen = { url, opts, body: JSON.parse(opts.body) };
    return { ok: true, status: 201, text: async () => JSON.stringify({ id: 'i1', client_secret: 'egy_csk_test_abc', intention_order_id: 987 }) };
  };
  const r = await paymob.createIntention({
    amountCents: 15000, currency: 'EGP', itemName: 'Clinika weekly subscription',
    user: { first_name: 'Ahmed', last_name: 'Hassan', email: 'a@b.com', phone: '01012345678' },
    reference: 'CLK-SUB-0123456789abcdef', notificationUrl: 'https://api.x/payments/paymob/webhook', redirectionUrl: 'https://api.x/payments/return?ref=r',
  });
  assert.equal(r.client_secret, 'egy_csk_test_abc');
  assert.equal(seen.url, 'https://accept.paymob.com/v1/intention/');
  assert.equal(seen.opts.headers.Authorization, 'Token egy_sk_test_x');
  assert.equal(seen.body.amount, 15000);
  assert.equal(seen.body.items.reduce((a, i) => a + i.amount * i.quantity, 0), seen.body.amount, 'items must sum to amount');
  assert.deepEqual(seen.body.payment_methods, [4097558, 'card']);
  assert.equal(seen.body.billing_data.phone_number, '+201012345678');
  assert.equal(seen.body.special_reference, 'CLK-SUB-0123456789abcdef');
  assert.equal(paymob.checkoutUrl('egy_csk_test_abc'), 'https://accept.paymob.com/unifiedcheckout/?publicKey=egy_pk_test_y&clientSecret=egy_csk_test_abc');
});

test('Paymob errors become a clean 502 (no secrets leaked)', async () => {
  const paymob = require('../src/services/paymob');
  globalThis.fetch = async () => ({ ok: false, status: 401, text: async () => '{"detail":"bad key"}' });
  const log = console.error; console.error = () => {};
  await assert.rejects(paymob.createIntention({ amountCents: 100, currency: 'EGP', itemName: 'x', user: { email: 'a@b.com' }, reference: 'r' }), (e) => e.status === 502 && !/egy_sk/.test(e.message));
  globalThis.fetch = async () => { throw new Error('ECONNRESET'); };
  await assert.rejects(paymob.createIntention({ amountCents: 100, currency: 'EGP', itemName: 'x', user: { email: 'a@b.com' }, reference: 'r' }), (e) => e.status === 502);
  console.error = log;
});

test('normalizePhone', () => {
  const { normalizePhone } = require('../src/services/paymob');
  assert.equal(normalizePhone('01012345678'), '+201012345678');
  assert.equal(normalizePhone('+201012345678'), '+201012345678');
  assert.equal(normalizePhone('201012345678'), '+201012345678');
  assert.equal(normalizePhone('0101 234 5678'), '+201012345678');
  assert.equal(normalizePhone(null), '+201000000000');
  assert.equal(normalizePhone('123'), '+201000000000');
});
