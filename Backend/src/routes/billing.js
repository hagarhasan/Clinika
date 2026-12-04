'use strict';
// الفوترة من ناحية الدكتور: خطته، اشتراكه، مستحقات العمولة، سجل المدفوعات، والأرباح.
const express = require('express');
const settings = require('../config');
const { HttpError } = require('../errors');
const { query: dbq, one, update, Params } = require('../db');
const { ah, currentDoctor } = require('../middleware/auth');
const { parseBody } = require('../utils/validate');
const { query } = require('../utils/params');
const S = require('../schemas');
const { listPlans, daysLeft, isBillingActive, isSubscriptionPlan } = require('../services/billingMath');
const { checkoutForSubscription, checkoutForDues, publicBaseUrl, publicPayment } = require('../services/payments');
const { nowLocal, addDays } = require('../utils/time');

const router = express.Router();

// الخطط والأسعار (عامة — بتتعرض في صفحة تسجيل الدكتور)
router.get('/plans', (_req, res) => res.json(listPlans()));

// ملخص الفوترة للدكتور
router.get('/me', currentDoctor, ah(async (req, res) => {
  const d = req.doctor;
  const due = await one(`SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM doctor_ledger WHERE doctor_id = $1 AND status = 'due'`, [d.id]);
  const last = await dbq(`SELECT * FROM payments WHERE doctor_id = $1 AND purpose IN ('subscription', 'dues') ORDER BY created_at DESC, id DESC LIMIT 5`, [d.id]);
  // عملية دفع لسه مفتوحة (آخر ساعة) عشان الدكتور يكمّلها من غير ما يبدأ من الأول
  const open = last.find((p) => p.status === 'pending' && p.checkout_url && Date.now() - new Date(p.created_at).getTime() < 3600000);
  res.json({
    plan: d.billing_plan,
    commission_rate: d.commission_rate,
    billing_active: d.billing_active,
    subscription: {
      expires_at: d.subscription_expires_at,
      days_left: daysLeft(d.subscription_expires_at),
      active: isSubscriptionPlan(d.billing_plan) && isBillingActive(d),
    },
    dues: { count: Number(due.n), amount: Number(due.total) },
    pending_payment: open ? publicPayment(open) : null,
    last_payments: last.map((p) => publicPayment(p, p.status === 'pending' ? undefined : null)),
    plans: listPlans(),
  });
}));

// دفع اشتراك (أول مرة، تجديد، أو تغيير من نسبة لاشتراك). بيرجّع checkout_url والفرونت يحوّل المستخدم عليه.
router.post('/subscription/checkout', currentDoctor, ah(async (req, res) => {
  const p = parseBody(S.SubscriptionCheckoutIn, req.body);
  res.status(201).json(await checkoutForSubscription({ doctor: req.doctor, user: req.user, plan: p.plan, baseUrl: publicBaseUrl(req) }));
}));

// التحويل لخطة النسبة. لو لسه عنده أيام اشتراك لازم يأكد إنه هيخسرها.
router.put('/plan', currentDoctor, ah(async (req, res) => {
  const p = parseBody(S.PlanChangeIn, req.body);
  const d = req.doctor;
  if (d.billing_plan === 'commission') throw new HttpError(400, 'You are already on the commission plan');
  if (isBillingActive(d) && !p.confirm) {
    throw new HttpError(400, `Your subscription still has ${daysLeft(d.subscription_expires_at)} day(s) left. Send "confirm": true to switch and forfeit them.`);
  }
  await update('doctors', d.id, { billing_plan: 'commission', commission_rate: settings.PLATFORM_COMMISSION_PERCENT, subscription_expires_at: null });
  res.json({ plan: 'commission', commission_rate: settings.PLATFORM_COMMISSION_PERCENT });
}));

// سداد مستحقات العمولة كلها دفعة واحدة
router.post('/dues/checkout', currentDoctor, ah(async (req, res) => {
  res.status(201).json(await checkoutForDues({ doctor: req.doctor, user: req.user, baseUrl: publicBaseUrl(req) }));
}));

router.get('/payments', currentDoctor, ah(async (req, res) => {
  const q = query(req);
  const limit = q.int('limit', { def: 20, ge: 1, le: 100 });
  const offset = q.int('offset', { def: 0, ge: 0 });
  q.done();
  const total = await one(`SELECT COUNT(*) AS n FROM payments WHERE doctor_id = $1 AND purpose IN ('subscription', 'dues')`, [req.doctor.id]);
  res.set('X-Total-Count', String(total.n));
  const rows = await dbq(`SELECT * FROM payments WHERE doctor_id = $1 AND purpose IN ('subscription', 'dues') ORDER BY created_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`, [req.doctor.id]);
  res.json(rows.map((p) => publicPayment(p, p.status === 'pending' ? undefined : null)));
}));

// دفتر العمولات: كل كشف اتخصم منه كام، وحالته (due = لسه عليك، paid = اتسدد)
router.get('/ledger', currentDoctor, ah(async (req, res) => {
  const q = query(req);
  const status = q.enum('status', ['due', 'paid']);
  const limit = q.int('limit', { def: 20, ge: 1, le: 100 });
  const offset = q.int('offset', { def: 0, ge: 0 });
  q.done();
  const p = new Params();
  const where = [`l.doctor_id = ${p.add(req.doctor.id)}`];
  if (status) where.push(`l.status = ${p.add(status)}`);
  const w = where.join(' AND ');
  const total = await one(`SELECT COUNT(*) AS n FROM doctor_ledger l WHERE ${w}`, p.list);
  res.set('X-Total-Count', String(total.n));
  const rows = await dbq(
    `SELECT l.id, l.kind, l.amount, l.status, l.created_at, l.settled_at, a.id AS appointment_id, a.reference_number,
            a.appointment_date, a.fee_at_booking, pu.full_name AS patient_name
     FROM doctor_ledger l
     LEFT JOIN appointments a ON a.id = l.appointment_id
     LEFT JOIN patients pt ON pt.id = a.patient_id
     LEFT JOIN users pu ON pu.id = pt.user_id
     WHERE ${w} ORDER BY l.id DESC LIMIT ${limit} OFFSET ${offset}`,
    p.list
  );
  res.json(rows.map((r) => ({
    id: r.id, kind: r.kind, amount: Number(r.amount), status: r.status, created_at: r.created_at, settled_at: r.settled_at,
    appointment: r.appointment_id ? { id: r.appointment_id, reference_number: r.reference_number, appointment_date: r.appointment_date, fee: r.fee_at_booking === null ? null : Number(r.fee_at_booking), patient_name: r.patient_name } : null,
  })));
}));

// ملخص الأرباح لفترة (الافتراضي آخر 30 يوم): إجمالي الكشوفات، العمولة، الصافي، والمتوقع من المواعيد الجاية
router.get('/earnings', currentDoctor, ah(async (req, res) => {
  const q = query(req);
  let to = q.date('date_to') || nowLocal().date;
  const from = q.date('date_from') || addDays(to, -29);
  q.done();
  if (from > to) throw new HttpError(400, 'date_from must be before date_to');
  const r = await one(
    `SELECT COUNT(*) FILTER (WHERE status = 'completed') AS completed_count,
            COALESCE(SUM(fee_at_booking) FILTER (WHERE status = 'completed'), 0) AS gross,
            COALESCE(SUM(COALESCE(platform_fee, 0)) FILTER (WHERE status = 'completed'), 0) AS commission,
            COALESCE(SUM(COALESCE(doctor_net, fee_at_booking)) FILTER (WHERE status = 'completed'), 0) AS net,
            COALESCE(SUM(COALESCE(doctor_net, fee_at_booking)) FILTER (WHERE status IN ('pending', 'confirmed')), 0) AS expected_net
     FROM appointments WHERE doctor_id = $1 AND appointment_date BETWEEN $2::date AND $3::date`,
    [req.doctor.id, from, to]
  );
  const due = await one(`SELECT COALESCE(SUM(amount), 0) AS total FROM doctor_ledger WHERE doctor_id = $1 AND status = 'due'`, [req.doctor.id]);
  res.json({
    date_from: from, date_to: to, plan: req.doctor.billing_plan, commission_rate: req.doctor.commission_rate,
    completed_count: Number(r.completed_count), gross: Number(r.gross), commission: Number(r.commission), net: Number(r.net),
    expected_net: Number(r.expected_net), dues_total: Number(due.total),
  });
}));

module.exports = router;
