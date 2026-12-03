'use strict';
// دورة حياة الدفع: إنشاء عملية → صفحة الدفع → تأكيد (من كولباك موقّع بس) → تفعيل الاشتراك / تسوية العمولة.
const crypto = require('crypto');
const settings = require('../config');
const { HttpError } = require('../errors');
const { one, query, exec, tx, insert, update, isUniqueViolation } = require('../db');
const { toCents, planPrice, PLAN_DAYS, extendExpiry } = require('./billingMath');
const paymob = require('./paymob');
const { notify, logActivity, notifyAdmins } = require('./notifications');

const REF_RE = /^CLK-(SUB|DUE|MAN|APT)-[a-f0-9]{16}$/;
const newReference = (kind) => `CLK-${kind}-${crypto.randomBytes(8).toString('hex')}`;

/** الدومين العام للباك (للـ webhook والـ return). BACKEND_PUBLIC_URL أو بنستنتجه من الطلب. */
function publicBaseUrl(req) {
  if (settings.BACKEND_PUBLIC_URL) return settings.BACKEND_PUBLIC_URL.replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

/** صفحة الفرونت اللي المستخدم بيرجعلها (بنضيف عليها ?payment=<reference>&status=<status>) */
function returnUrlFor(reference, status) {
  const base = settings.PAYMENT_RETURN_URL || `${settings.frontendBaseUrl}/payment-result`;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}payment=${encodeURIComponent(reference)}&status=${encodeURIComponent(status)}`;
}

function createPayment(c, { user, doctor, purpose, plan, amountCents, meta, appointmentId }) {
  return insert(
    'payments',
    {
      user_id: user.id,
      doctor_id: doctor ? doctor.id : null,
      purpose,
      plan: plan || null,
      amount_cents: amountCents,
      currency: settings.PAYMENT_CURRENCY,
      status: 'pending',
      provider: settings.PAYMENT_PROVIDER,
      reference: newReference(purpose === 'subscription' ? 'SUB' : purpose === 'appointment' ? 'APT' : 'DUE'),
      appointment_id: appointmentId || null,
      meta: meta ? JSON.stringify(meta) : null,
      created_at: new Date(),
    },
    c
  );
}

/** بيجهّز رابط الدفع عند البوابة. لو البوابة فشلت بنعلّم العملية failed ونرمي خطأ واضح. */
async function startCheckout(payment, { user, baseUrl, itemName }) {
  try {
    let url;
    let providerOrderId = null;
    if (payment.provider === 'mock') {
      url = `${baseUrl}/payments/mock/checkout/${payment.reference}`;
    } else {
      if (!settings.paymobConfigured) throw new HttpError(503, 'Online payments are not configured yet');
      const intention = await paymob.createIntention({
        amountCents: payment.amount_cents,
        currency: payment.currency,
        itemName,
        user,
        reference: payment.reference,
        notificationUrl: `${baseUrl}/payments/paymob/webhook`,
        redirectionUrl: `${baseUrl}/payments/return?ref=${payment.reference}`,
        extras: { payment_id: payment.id, purpose: payment.purpose },
      });
      url = paymob.checkoutUrl(intention.client_secret);
      providerOrderId = intention.intention_order_id !== undefined && intention.intention_order_id !== null ? String(intention.intention_order_id) : null;
    }
    await update('payments', payment.id, { checkout_url: url, provider_order_id: providerOrderId });
    return url;
  } catch (e) {
    await update('payments', payment.id, { status: 'failed' }).catch(() => { });
    throw e;
  }
}

const publicPayment = (p, url) => ({
  payment_id: p.id,
  reference: p.reference,
  purpose: p.purpose,
  plan: p.plan,
  amount: p.amount_cents / 100,
  currency: p.currency,
  status: p.status,
  provider: p.provider,
  appointment_id: p.appointment_id || null,
  checkout_url: url !== undefined ? url : p.checkout_url,
  created_at: p.created_at,
  paid_at: p.paid_at,
});

async function checkoutForSubscription({ doctor, user, plan, baseUrl }) {
  if (!PLAN_DAYS[plan]) throw new HttpError(400, 'Unknown subscription plan');
  const payment = await createPayment(undefined, { user, doctor, purpose: 'subscription', plan, amountCents: toCents(planPrice(plan)) });
  const url = await startCheckout(payment, { user, baseUrl, itemName: `Clinika ${plan} subscription` });
  return publicPayment(payment, url);
}

/** دفع كشف: المبلغ = سعر الكشف وقت الحجز (رسوم المنصة جزء منه). بيرجّع { reference, amount, checkout_url, expires_at } */
async function checkoutForAppointment({ appt, user, baseUrl }) {
  const cents = toCents(appt.fee_at_booking);
  if (!(cents > 0)) throw new HttpError(400, 'This appointment does not need an online payment');
  const payment = await createPayment(undefined, { user, doctor: { id: appt.doctor_id }, purpose: 'appointment', amountCents: cents, appointmentId: appt.id });
  const kind = appt.consultation_type === 'online' ? 'online consultation' : 'clinic consultation';
  const url = await startCheckout(payment, { user, baseUrl, itemName: `Clinika ${kind} ${appt.reference_number || ''}`.trim() });
  return { ...publicPayment(payment, url), expires_at: appt.payment_expires_at };
}

async function dueLedger(doctorId, c) {
  const rows = await query(`SELECT id, amount FROM doctor_ledger WHERE doctor_id = $1 AND status = 'due' ORDER BY id`, [doctorId], c);
  return { ids: rows.map((r) => r.id), cents: rows.reduce((a, r) => a + toCents(r.amount), 0) };
}

async function checkoutForDues({ doctor, user, baseUrl }) {
  const due = await dueLedger(doctor.id);
  if (!due.ids.length || due.cents <= 0) throw new HttpError(400, 'You have no commission dues to pay');
  const payment = await createPayment(undefined, { user, doctor, purpose: 'dues', amountCents: due.cents, meta: { ledger_ids: due.ids } });
  const url = await startCheckout(payment, { user, baseUrl, itemName: 'Clinika commission dues' });
  return publicPayment(payment, url);
}

/** الكولباك بيدلّنا على العملية بـ special_reference، أو برقم الـ order عند Paymob */
async function findPaymentForCallback(obj) {
  const ref = obj && obj.order && obj.order.merchant_order_id;
  if (ref && REF_RE.test(String(ref))) {
    const p = await one('SELECT * FROM payments WHERE reference = $1', [String(ref)]);
    if (p) return p;
  }
  const orderId = obj && obj.order && obj.order.id;
  if (orderId !== undefined && orderId !== null) return one('SELECT * FROM payments WHERE provider_order_id = $1', [String(orderId)]);
  return null;
}

/**
 * بيطبّق نتيجة الدفع مرة واحدة بس (idempotent): الكولباك ممكن يتكرر، فبنقفل الصف وبنتجاهل المكرر.
 * outcome: 'paid' | 'failed'
 */
async function applyPaymentResult(paymentId, outcome, info = {}) {
  return tx(async (c) => {
    const p = await one('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [paymentId], c);
    if (!p) return { payment: null, changed: false };
    if (p.status === 'paid') return { payment: p, changed: false }; // اتأكد قبل كده
    if (p.purpose === 'appointment') return applyAppointmentPayment(c, p, outcome, info);

    const doctor = p.doctor_id
      ? await one(
        'SELECT d.id, d.user_id, d.status, d.subscription_expires_at, u.full_name FROM doctors d JOIN users u ON u.id = d.user_id WHERE d.id = $1 FOR UPDATE OF d',
        [p.doctor_id],
        c
      )
      : null;

    if (outcome !== 'paid') {
      if (p.status !== 'pending') return { payment: p, changed: false };
      const failed = await update('payments', p.id, { status: 'failed', provider_transaction_id: info.transactionId || null, raw_callback: info.raw || null }, c);
      if (doctor) await notify(c, doctor.user_id, 'Payment failed', 'Your payment was not completed. You can try again from the billing page.', 'billing');
      return { payment: failed, changed: true };
    }

    const paid = await update('payments', p.id, { status: 'paid', paid_at: new Date(), provider_transaction_id: info.transactionId || null, raw_callback: info.raw || null }, c);

    if (doctor && p.purpose === 'subscription') {
      const expires = extendExpiry(doctor.subscription_expires_at, PLAN_DAYS[p.plan]);
      await update('doctors', doctor.id, { billing_plan: p.plan, commission_rate: 0, subscription_expires_at: expires }, c);
      await notify(c, doctor.user_id, 'Subscription active', `Your ${p.plan} subscription is active until ${expires.toISOString().slice(0, 10)}.`, 'billing');
      if (doctor.status === 'pending') {
        await notifyAdmins(c, 'Doctor subscription paid', `Dr. ${doctor.full_name} paid the ${p.plan} subscription and is waiting for approval.`, 'doctor_request');
      }
      await logActivity(c, doctor.user_id, 'subscription_paid', 'payment', p.id, `Dr. ${doctor.full_name} paid the ${p.plan} subscription`);
    } else if (doctor && p.purpose === 'dues') {
      const ids = (JSON.parse(p.meta || '{}').ledger_ids || []).map(Number);
      if (ids.length) {
        await exec(`UPDATE doctor_ledger SET status = 'paid', payment_id = $1, settled_at = $2 WHERE id = ANY($3::int[]) AND doctor_id = $4 AND status = 'due'`, [p.id, new Date(), ids, doctor.id], c);
      }
      await notify(c, doctor.user_id, 'Dues settled', 'Your commission dues were paid. Thank you!', 'billing');
      await logActivity(c, doctor.user_id, 'dues_paid', 'payment', p.id, `Dr. ${doctor.full_name} settled commission dues`);
    }
    return { payment: paid, changed: true };
  });
}

/** نتيجة دفع كشف أونلاين: نجاح ← الموعد يتأكد ويظهر للدكتور. فشل/انتهاء وقت ← الموعد يتلغي والميعاد يفضى. */
async function applyAppointmentPayment(c, p, outcome, info) {
  const a = p.appointment_id
    ? await one(
      `SELECT a.*, d.user_id AS d_user_id, du.full_name AS d_name, pt.user_id AS p_user_id, pu.full_name AS p_name
         FROM appointments a JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id
         JOIN patients pt ON pt.id = a.patient_id JOIN users pu ON pu.id = pt.user_id
         WHERE a.id = $1 FOR UPDATE OF a`,
      [p.appointment_id],
      c
    )
    : null;
  const when = a ? `${String(a.appointment_date).slice(0, 10)} ${String(a.start_time).slice(0, 5)}` : '';

  if (outcome !== 'paid') {
    if (p.status !== 'pending') return { payment: p, changed: false };
    const failed = await update('payments', p.id, { status: 'failed', provider_transaction_id: info.transactionId || null, raw_callback: info.raw || null }, c);
    if (a && a.status === 'awaiting_payment') {
      await update('appointments', a.id, { status: 'cancelled', payment_status: 'failed', cancelled_by: 'system', cancellation_reason: 'Payment failed', updated_at: new Date() }, c);
      await notify(c, a.p_user_id, 'Payment failed', 'Your payment was not completed, so the visit was not booked. You can book again.', 'appointment');
    }
    return { payment: failed, changed: true };
  }

  const paid = await update('payments', p.id, { status: 'paid', paid_at: new Date(), provider_transaction_id: info.transactionId || null, raw_callback: info.raw || null }, c);
  if (!a) return { payment: paid, changed: true };

  let active = a.status === 'awaiting_payment';
  if (!active && a.status === 'cancelled' && ['expired', 'failed'].includes(a.payment_status)) {
    // الدفع وصل بعد انتهاء المهلة: لو الميعاد لسه فاضي نرجّعه، وإلا لازم استرداد
    await exec('SAVEPOINT revive_appt', [], c);
    try {
      await update('appointments', a.id, { status: 'awaiting_payment', cancelled_by: null, cancellation_reason: null }, c);
      await exec('RELEASE SAVEPOINT revive_appt', [], c);
      active = true;
    } catch (e) {
      await exec('ROLLBACK TO SAVEPOINT revive_appt', [], c);
      if (!isUniqueViolation(e)) throw e;
    }
  }

  if (active) {
    const status = settings.AUTO_CONFIRM_APPOINTMENTS ? 'confirmed' : 'pending';
    await update('appointments', a.id, { status, payment_status: 'paid', payment_expires_at: null, updated_at: new Date() }, c);
    await notify(c, a.d_user_id, 'New appointment', `${a.p_name} booked a visit on ${when} (${a.reference_number}). Paid online.`, 'appointment');
    await notify(c, a.p_user_id, 'Payment received', `Your visit with Dr. ${a.d_name} on ${when} is booked (${a.reference_number}).${a.consultation_type === 'online' ? ' The meeting link is in your appointments.' : ''}`, 'appointment');
    await logActivity(c, a.p_user_id, 'appointment_paid', 'appointment', a.id, `${a.p_name} paid for ${a.reference_number}`);
  } else {
    await update('appointments', a.id, { payment_status: 'refund_due', updated_at: new Date() }, c);
    await notify(c, a.p_user_id, 'Refund needed', `Your payment for ${a.reference_number} arrived after the slot was released. We will refund you.`, 'appointment');
    await notifyAdmins(c, 'Refund needed', `A payment for ${a.reference_number} (${p.reference}) arrived after the slot was released. Please refund it.`, 'billing');
  }
  return { payment: paid, changed: true };
}

module.exports = {
  checkoutForAppointment,
  REF_RE, publicBaseUrl, returnUrlFor, createPayment, startCheckout, publicPayment,
  checkoutForSubscription, checkoutForDues, dueLedger, findPaymentForCallback, applyPaymentResult,
};