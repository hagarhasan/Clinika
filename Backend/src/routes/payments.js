'use strict';
// نقاط الدفع العامة: كولباك Paymob (موقّع)، الرجوع من صفحة الدفع، حالة العملية، والبوابة التجريبية.
const express = require('express');
const settings = require('../config');
const { HttpError } = require('../errors');
const { one } = require('../db');
const { ah } = require('../middleware/auth');
const { parseBody } = require('../utils/validate');
const S = require('../schemas');
const { verifyHmac, evaluateCallback } = require('../services/paymobCore');
const { expireUnpaidAppointments } = require('../services/holds');
const { REF_RE, returnUrlFor, findPaymentForCallback, applyPaymentResult } = require('../services/payments');

const router = express.Router();

/**
 * Transaction Processed Callback من Paymob (POST + ?hmac=...).
 * الدفع بيتأكد من هنا بس: التوقيع لازم يتطابق، والمبلغ والعملة لازم يطابقوا اللي طلبناه. مفيش ثقة في الـ redirect.
 */
router.post('/paymob/webhook', ah(async (req, res) => {
  if (!settings.PAYMOB_HMAC_SECRET) throw new HttpError(503, 'Payment webhook is not configured');
  const body = req.body || {};
  if (body.type !== 'TRANSACTION' || !body.obj) return res.json({ received: true, ignored: 'not a transaction callback' });
  if (!verifyHmac(body.obj, req.query.hmac, settings.PAYMOB_HMAC_SECRET)) throw new HttpError(401, 'Invalid signature');

  const payment = await findPaymentForCallback(body.obj);
  if (!payment) {
    console.warn('Paymob webhook: no matching payment for order', body.obj.order && body.obj.order.id);
    return res.json({ received: true, ignored: 'unknown payment' });
  }
  const ev = evaluateCallback(payment, body.obj);
  if (ev.outcome === 'paid' || ev.outcome === 'failed') {
    await applyPaymentResult(payment.id, ev.outcome, { transactionId: String(body.obj.id), raw: JSON.stringify(body).slice(0, 20000) });
  } else {
    console.warn(`Paymob webhook for ${payment.reference}: ${ev.outcome} (${ev.reason})`);
  }
  res.json({ received: true, outcome: ev.outcome }); // لازم 200 عشان Paymob ميعيدش الإرسال
}));

// المستخدم بيرجع هنا من صفحة الدفع. بنوجّهه للفرونت بالحالة اللي في الداتابيز (مش من الـ query).
router.get('/return', ah(async (req, res) => {
  const ref = String(req.query.ref || '');
  if (!REF_RE.test(ref)) throw new HttpError(400, 'Invalid payment reference');
  const p = await one('SELECT status FROM payments WHERE reference = $1', [ref]);
  res.redirect(302, returnUrlFor(ref, p ? p.status : 'unknown'));
}));

// الفرونت بيسأل هنا بعد الرجوع لحد ما الحالة تبقى paid أو failed (المرجع unguessable فمفيش داعي لتسجيل دخول)
router.get('/status/:reference', ah(async (req, res) => {
  if (!REF_RE.test(req.params.reference)) throw new HttpError(404, 'Payment not found');
  await expireUnpaidAppointments();
  const p = await one('SELECT reference, purpose, plan, amount_cents, currency, status, paid_at FROM payments WHERE reference = $1', [req.params.reference]);
  if (!p) throw new HttpError(404, 'Payment not found');
  res.json({ reference: p.reference, purpose: p.purpose, plan: p.plan, amount: p.amount_cents / 100, currency: p.currency, status: p.status, paid_at: p.paid_at });
}));

// ================= بوابة تجريبية (PAYMENT_PROVIDER=mock) للديمو بدون حساب Paymob =================
// تنبيه: دي بتخلي أي حد "يدفع" ببلاش. متفعّلهاش على موقع حقيقي.
const mockOnly = (_req, _res, next) => (settings.PAYMENT_PROVIDER === 'mock' ? next() : next(new HttpError(404, 'Not Found')));

router.get('/mock/checkout/:reference', mockOnly, ah(async (req, res) => {
  if (!REF_RE.test(req.params.reference)) throw new HttpError(404, 'Payment not found');
  const p = await one('SELECT reference, purpose, plan, amount_cents, currency, status FROM payments WHERE reference = $1', [req.params.reference]);
  if (!p) throw new HttpError(404, 'Payment not found');
  const what = p.purpose === 'subscription' ? `${p.plan} subscription` : p.purpose === 'appointment' ? 'consultation booking' : 'commission dues';
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Clinika test payment</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:60px auto;padding:0 16px;color:#1f2937}
.card{border:1px solid #e5e7eb;border-radius:12px;padding:24px}button{width:100%;padding:12px;margin-top:10px;border:0;border-radius:8px;font-size:16px;cursor:pointer}
.ok{background:#16a34a;color:#fff}.no{background:#e5e7eb}.warn{background:#fef3c7;border-radius:8px;padding:10px;font-size:13px}</style></head>
<body><div class="card"><h2>Clinika test payment</h2>
<p class="warn">Test gateway: no real money is charged.</p>
<p><b>${what}</b><br>Amount: <b>${p.amount_cents / 100} ${p.currency}</b><br>Status: ${p.status}</p>
${p.status === 'pending' ? `<button class="ok" onclick="go('success')">Pay (simulate success)</button><button class="no" onclick="go('fail')">Fail (simulate decline)</button>` : '<p>This payment is already finished.</p>'}
</div><script>
function go(outcome){fetch('/payments/mock/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference:'${p.reference}',outcome})})
.then(function(){location.href='/payments/return?ref=${p.reference}'});}
</script></body></html>`);
}));

router.post('/mock/complete', mockOnly, ah(async (req, res) => {
  const b = parseBody(S.MockCompleteIn, req.body);
  if (!REF_RE.test(b.reference)) throw new HttpError(404, 'Payment not found');
  const p = await one('SELECT id, provider FROM payments WHERE reference = $1', [b.reference]);
  if (!p || p.provider !== 'mock') throw new HttpError(404, 'Payment not found');
  const r = await applyPaymentResult(p.id, b.outcome === 'success' ? 'paid' : 'failed', { transactionId: `MOCK-${Date.now()}` });
  res.json({ status: r.payment ? r.payment.status : 'unknown' });
}));

module.exports = router;
