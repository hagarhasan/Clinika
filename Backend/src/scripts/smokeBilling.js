'use strict';
// اختبار دورة الدفع والاشتراكات كاملة على سيرفر شغّال بالبوابة التجريبية:
//   1) شغّلي السيرفر بـ PAYMENT_PROVIDER=mock   (في .env أو في تيرمنال)
//   2) npm run smoke:billing
// بيعمل أطباء ومريض تجريبيين (وبيوقف حسابات الأطباء في الآخر).
const BASE = process.env.BASE_URL || 'http://localhost:8000';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@clinika.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@12345';
const RUN = Date.now().toString(36);

let passed = 0;
const failures = [];
async function call(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  return { status: r.status, data, headers: r.headers };
}
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  ✓ ${name}`); } else {
    failures.push(name);
    console.log(`  ✗ ${name}${extra ? `  →  ${JSON.stringify(extra).slice(0, 300)}` : ''}`);
  }
}
const login = async (email, password) => (await call('POST', '/auth/login', { body: { email, password } })).data;
const SCHEDULE = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ day_of_week: d, start_time: '08:00', end_time: '22:00', is_active: true }));

async function registerDoctor(tag, plan) {
  const email = `smoke.dr.${tag}.${RUN}@example.com`;
  const r = await call('POST', '/auth/register/doctor', {
    body: { full_name: `Smoke ${tag}${RUN} Doctor`, email, password: 'Smoke@12345', specialty_id: (await call('GET', '/specialties')).data[0].id, license_number: `LIC-${tag}-${RUN}`, consultation_fee: 400, billing_plan: plan },
  });
  return { email, name: `Smoke ${tag}${RUN}`, res: r };
}
async function approveAndSetUp(admin, doctor) {
  const a = await call('PATCH', `/admin/doctors/${doctor.res.data.doctor_id}/review`, { token: admin, body: { action: 'approve' } });
  const tok = (await login(doctor.email, 'Smoke@12345')).access_token;
  await call('PUT', `/doctors/${doctor.res.data.doctor_id}`, { token: tok, body: { consultation_fee: 400 } });
  await call('PUT', `/doctors/${doctor.res.data.doctor_id}/schedules`, { token: tok, body: SCHEDULE });
  return { approve: a, token: tok };
}
const visible = async (name) => (await call('GET', `/doctors?q=${encodeURIComponent(name)}`)).data;

(async () => {
  console.log(`Billing smoke test against ${BASE}\n`);

  console.log('Plans');
  let r = await call('GET', '/billing/plans');
  check('GET /billing/plans → weekly, monthly, commission', r.status === 200 && r.data.plans.map((p) => p.id).join() === 'weekly,monthly,commission', r);
  check('commission percent is exposed', typeof r.data.commission_percent === 'number', r.data);
  r = await call('GET', '/payments/status/CLK-SUB-0000000000000000');
  check('unknown payment reference → 404', r.status === 404, r);

  const admin = (await login(ADMIN_EMAIL, ADMIN_PASSWORD)).access_token;
  check('admin login', !!admin);

  console.log('\nWeekly subscription: register → pay → approve');
  const weekly = await registerDoctor('w', 'weekly');
  check('register weekly doctor → 201 + checkout_url', weekly.res.status === 201 && !!weekly.res.data.billing.checkout_url, weekly.res);
  const isMock = /\/payments\/mock\/checkout\//.test(weekly.res.data.billing.checkout_url || '');
  if (!isMock) {
    console.log(`  (PAYMENT_PROVIDER is not "mock": open this link to pay manually:\n   ${weekly.res.data.billing.checkout_url})\n  Skipping the automatic payment steps.`);
  } else {
    const ref = weekly.res.data.billing.payment_reference;
    check('payment starts as pending', (await call('GET', `/payments/status/${ref}`)).data.status === 'pending');
    const { data: before } = await call('GET', `/admin/doctors/${weekly.res.data.doctor_id}`, { token: admin });
    check('unpaid subscription → billing_active=false', before.billing && before.billing.billing_active === false, before.billing);

    r = await call('POST', '/payments/mock/complete', { body: { reference: ref, outcome: 'success' } });
    check('mock payment success', r.status === 200 && r.data.status === 'paid', r);
    check('payment status → paid', (await call('GET', `/payments/status/${ref}`)).data.status === 'paid');
    r = await call('POST', '/payments/mock/complete', { body: { reference: ref, outcome: 'success' } });
    check('paying twice is harmless (idempotent)', r.status === 200 && r.data.status === 'paid', r);

    const setup = await approveAndSetUp(admin, weekly);
    check('admin approves the paid doctor', setup.approve.status === 200 && setup.approve.data.billing.billing_active === true, setup.approve.data);
    check('plan=weekly, ~7 days left', setup.approve.data.billing.plan === 'weekly' && setup.approve.data.billing.days_left >= 6, setup.approve.data.billing);
    r = await call('GET', '/billing/me', { token: setup.token });
    check('GET /billing/me → subscription active', r.status === 200 && r.data.subscription.active === true && r.data.dues.amount === 0, r.data);
    check('paid doctor appears in search', (await visible(weekly.name)).length === 1);

    console.log('\nSwitching plans');
    r = await call('PUT', '/billing/plan', { token: setup.token, body: { plan: 'commission' } });
    check('switching with days left needs confirm → 400', r.status === 400, r);
    r = await call('PUT', '/billing/plan', { token: setup.token, body: { plan: 'commission', confirm: true } });
    check('switch to commission with confirm → 200', r.status === 200 && r.data.plan === 'commission', r);
    r = await call('POST', '/billing/subscription/checkout', { token: setup.token, body: { plan: 'monthly' } });
    check('doctor can start a new subscription checkout', r.status === 201 && r.data.amount > 0, r);
    await call('POST', '/payments/mock/complete', { body: { reference: r.data.reference, outcome: 'success' } });
    r = await call('GET', '/billing/me', { token: setup.token });
    check('after paying monthly: plan=monthly', r.data.plan === 'monthly' && r.data.subscription.days_left >= 29, r.data);
  }

  console.log('\nUnpaid subscription stays hidden');
  const unpaid = await registerDoctor('u', 'monthly');
  const setupU = await approveAndSetUp(admin, unpaid);
  check('approved but unpaid doctor is NOT in search', (await visible(unpaid.name)).length === 0);
  r = await call('GET', '/billing/me', { token: setupU.token });
  check('billing/me says inactive', r.status === 200 && r.data.billing_active === false && r.data.pending_payment !== undefined, r.data);
  if (isMock) {
    const c = await call('POST', '/billing/subscription/checkout', { token: setupU.token, body: { plan: 'monthly' } });
    await call('POST', '/payments/mock/complete', { body: { reference: c.data.reference, outcome: 'fail' } });
    check('failed payment keeps the doctor hidden', (await visible(unpaid.name)).length === 0);
    const c2 = await call('POST', '/billing/subscription/checkout', { token: setupU.token, body: { plan: 'monthly' } });
    await call('POST', '/payments/mock/complete', { body: { reference: c2.data.reference, outcome: 'success' } });
    check('after a successful payment the doctor appears', (await visible(unpaid.name)).length === 1);
  }

  console.log('\nCommission plan (20%)');
  const comm = await registerDoctor('c', 'commission');
  check('register commission doctor → no checkout needed', comm.res.status === 201 && !comm.res.data.billing.checkout_url && comm.res.data.billing.commission_percent > 0, comm.res.data);
  const setupC = await approveAndSetUp(admin, comm);
  const found = (await visible(comm.name))[0];
  check('commission doctor is visible immediately', !!found && !!found.next_available, found);
  if (found && found.next_available) {
    const patient = (await call('POST', '/auth/register', { body: { full_name: 'Smoke Billing Patient', email: `smoke.pt.${RUN}@example.com`, password: 'Smoke@12345' } })).data.access_token;
    const na = found.next_available;
    r = await call('POST', '/appointments', { token: patient, body: { doctor_id: found.id, appointment_date: na.appointment_date, start_time: na.start_time } });
    check('patient books the commission doctor', r.status === 201, r);
    check('patient does NOT see commission fields', r.data && !('platform_fee' in r.data) && !('doctor_net' in r.data), r.data);
    const apptId = r.data && r.data.id;
    const d = await call('GET', `/appointments/${apptId}`, { token: setupC.token });
    const rate = d.data.commission_rate;
    check('doctor sees the commission rate (20%)', rate === 20, d.data);
    check('platform_fee = 80 and doctor_net = 320 for a 400 fee', d.data.platform_fee === 80 && d.data.doctor_net === 320, d.data);
    check('GET /billing/earnings works', (await call('GET', '/billing/earnings', { token: setupC.token })).status === 200);
    check('GET /billing/ledger works', (await call('GET', '/billing/ledger', { token: setupC.token })).status === 200);
    r = await call('POST', '/billing/dues/checkout', { token: setupC.token });
    check('no dues yet → 400', r.status === 400, r);
    await call('PATCH', `/appointments/${apptId}/cancel`, { token: setupC.token, body: { reason: 'smoke cleanup' } });

    await call('PUT', `/doctors/${comm.res.data.doctor_id}`, { token: setupC.token, body: { offers_online: true } });
    r = await call('POST', '/appointments', { token: patient, body: { doctor_id: found.id, appointment_date: na.appointment_date, start_time: na.start_time, consultation_type: 'online' } });
    check('patient starts an online appointment payment', r.status === 201 && r.data.payment?.status === 'pending', r);
    const billing = await call('GET', '/billing/me', { token: setupC.token });
    check('patient unfinished payment is not shown as doctor pending payment', billing.status === 200 && billing.data.pending_payment === null, billing.data);
    r = await call('GET', '/billing/payments', { token: setupC.token });
    check('patient appointment payment is excluded from doctor payment history', r.status === 200 && !r.data.some((p) => p.purpose === 'appointment'), r.data);
    console.log('  (the commission is charged when a visit is marked completed, which is only possible after its start time)');
  }

  console.log('\nAdmin billing');
  for (const p of ['/admin/billing/overview', '/admin/billing/payments', '/admin/billing/ledger']) {
    check(`GET ${p} → 200`, (await call('GET', p, { token: admin })).status === 200);
  }
  r = await call('POST', `/admin/doctors/${comm.res.data.doctor_id}/subscription`, { token: admin, body: { plan: 'weekly', note: 'smoke grant' } });
  check('admin can grant a subscription manually', r.status === 200 && r.data.billing.plan === 'weekly' && r.data.billing.billing_active === true, r.data);

  // تنضيف: وقف حسابات الأطباء التجريبية
  for (const d of [weekly, unpaid, comm]) {
    const det = await call('GET', `/admin/doctors/${d.res.data.doctor_id}`, { token: admin });
    if (det.data && det.data.user_id) await call('PATCH', `/admin/users/${det.data.user_id}/status`, { token: admin, body: { is_active: false } });
  }

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log('Failed:\n - ' + failures.join('\n - ')); process.exit(1); }
})().catch((e) => { console.error('Billing smoke crashed:', e.message); process.exit(1); });
